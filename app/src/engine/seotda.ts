// 섯다 (오빠 요청 2026-12-24, 카드 묶음): 화투 스무 장으로 두 장씩 받아 족보를 겨룬다.
// 바닐라 = 두 장을 한꺼번에 받고 한 바퀴 걸기, 삥 · 따당 · 하프, 특수패(땡잡이 · 암행어사 · 구사) 있음, 비기거나 구사가 나오면 판돈을 둔 채 다시.
// 스위치로 「한 장 받고 걸고, 또 한 장 받고 걸기」도 된다. 먼저 말하는 사람은 앞 판을 이긴 사람.
// 숨은 정보: 남의 두 장 · 덱. 끝까지 둘 이상 남았을 때만 남은 사람들 패를 펼친다 (다이한 사람 것은 안 보인다).
// 배틀칩은 가짜 돈이라 올인이 없다: 모자라면 가족 대출 500.
import { DECK, type Hwatu, R, type Special, handOf, judge, oddsOf } from './seotdaMath';
import { type BetKind, npcBet } from './pokerMath';
import { rngInt, rngNext, shuffle } from './rng';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export interface SeotdaSettings {
  rounds: 5 | 10 | 20;
  ante: 10 | 20 | 50;
  time: 15 | 20 | 30 | number;
  /** both 두 장 받고 한 바퀴 · one 한 장 받고 걸고, 또 한 장 받고 걸기 */
  deal: 'both' | 'one';
  special: 'on' | 'off';
  /** 비기면: 다시 하기 · 나눠 갖기 */
  tie: 'again' | 'split';
  raises: 1 | 2;
  /** 한 바퀴 상한: 기본 판돈의 몇 배 (0 = 없음) */
  cap: 0 | 10 | 30;
}
export const SEOTDA_DEFAULTS: SeotdaSettings = { rounds: 10, ante: 10, time: 20, deal: 'both', special: 'on', tie: 'again', raises: 2, cap: 10 };
export const MAX_SEOTDA = 8;
export const RESULT_MS = 7_000;
/** 다시 하기 전에 펼친 패를 보여 주는 시간 */
export const AGAIN_MS = 4_500;
/** 한 판에서 다시 하는 것은 이만큼까지. 그 뒤로는 나눠 갖는다 */
export const AGAIN_MAX = 3;

export interface SeotdaState extends BaseState {
  game: 'seotda';
  s: SeotdaSettings;
  round: number;
  phase: 'wait' | 'bet' | 'again' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 사람마다 받은 패 (숨은 정보) · 남은 덱 (숨은 정보) */
  hands: Record<string, Hwatu[]>;
  deck: Hwatu[];
  /** 지금 몇 장씩 받았나 */
  street: number;
  /** 이번 판에서 몇 번째 다시 하는 중인가 (0 = 처음) */
  redo: number;
  /** 다시 하는 까닭 · 다시 할 사람 */
  again: '' | Special | 'tie';
  who: string[];
  /** 이긴 까닭이 특수패면 */
  by: '' | Special;
  folded: Record<string, boolean>;
  bets: Record<string, number>;
  inPot: Record<string, number>;
  pot: number;
  curBet: number;
  raised: Record<string, number>;
  acted: string[];
  turn: string;
  last: { seat: string; kind: BetKind; amount: number; at: number } | null;
  /** again · result: 펼친 족보 */
  shown: Record<string, { name: string; rank: number }>;
  winners: string[];
  payout: Record<string, number>;
  lastWinner: string;
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type SeotdaAction = { type: 'bet'; kind: BetKind };

export const alive = (st: Pick<SeotdaState, 'participants' | 'folded'>) => st.participants.filter((x) => !st.folded[x]);

function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function ensureBank(st: SeotdaState, ctx: Ctx, seat: string): SeotdaState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) } };
}
/** 판돈에 넣는다 (모자라면 가족 대출) */
function putIn(st: SeotdaState, seat: string, amount: number, now: number): SeotdaState {
  if (amount <= 0) return st;
  let log = st.log; let b = st.bank[seat] ?? { n: 0, debt: 0 };
  while (b.n < amount) { b = { n: b.n + LOAN, debt: b.debt + LOAN }; log = pushLog(log, { at: now, kind: 'loan', seats: [seat], n: LOAN }); }
  return { ...st, log, bank: { ...st.bank, [seat]: { ...b, n: b.n - amount } }, pot: st.pot + amount, bets: { ...st.bets, [seat]: (st.bets[seat] ?? 0) + amount }, inPot: { ...st.inPot, [seat]: (st.inPot[seat] ?? 0) + amount } };
}
function thinkAt(st: SeotdaState, now: number, lo = 900, hi = 2_200): SeotdaState { const d = rngInt(st.rng, lo, hi); return { ...st, rng: d.state, npcAt: now + d.value }; }
/** seat 다음으로 살아 있는 사람 (seat 가 자리에 없으면 첫 사람부터) */
function nextAlive(st: Pick<SeotdaState, 'participants' | 'folded'>, seat: string): string {
  const P = st.participants; const i = P.indexOf(seat);
  for (let k = 1; k <= P.length; k++) { const x = P[(i + k + P.length) % P.length]; if (!st.folded[x]) return x; }
  return P[0] ?? '';
}
const firstOf = (st: SeotdaState): string => (alive(st).includes(st.lastWinner) ? st.lastWinner : nextAlive(st, st.lastWinner || st.participants[(st.round - 1) % st.participants.length]));
/** 새 바퀴: 앞 판을 이긴 사람부터 말한다 */
const openBets = (st: SeotdaState, now: number, wait = 0): SeotdaState =>
  thinkAt({ ...st, phase: 'bet', bets: {}, curBet: 0, raised: {}, acted: [], last: null, turn: firstOf(st), deadline: now + wait + st.s.time * 1000 }, now + wait);

/** 살아 있는 사람에게 새로 섞은 패를 나눠 준다 */
function dealTo(st: SeotdaState, who: string[], now: number): SeotdaState {
  const sh = shuffle(DECK, st.rng); const n = st.s.deal === 'one' ? 1 : 2; const deck = [...sh.items]; const hands: Record<string, Hwatu[]> = Object.fromEntries(who.map((x) => [x, []]));
  for (let k = 0; k < n; k++) for (const x of who) hands[x].push(deck.shift()!);
  return openBets({ ...st, hands, deck, street: n, phaseAt: now, again: '', who: [], by: '', shown: {}, rng: sh.state }, now, 700);
}

function startRound(st0: SeotdaState, ctx: Ctx): SeotdaState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'final' }) };
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_SEOTDA);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  const round = st.round + 1;
  st = { ...st, round, participants, redo: 0, folded: {}, bets: {}, inPot: {}, pot: 0, winners: [], payout: {}, proxy: {}, log: pushLog(st.log, { at: now, kind: 'round', n: round }) };
  for (const x of participants) st = putIn(st, x, st.s.ante, now);
  return dealTo(st, participants, now);
}

function payOut(st: SeotdaState, W: string[], now: number): SeotdaState {
  const share = Math.floor(st.pot / W.length); let rest = st.pot - share * W.length; const bank = { ...st.bank }; const payout: Record<string, number> = {};
  for (const x of st.participants) payout[x] = -(st.inPot[x] ?? 0) || 0;
  for (const x of st.participants.filter((y) => W.includes(y))) { const get = share + (rest-- > 0 ? 1 : 0); bank[x] = { ...bank[x], n: (bank[x]?.n ?? 0) + get }; payout[x] += get; }
  let log = st.log; for (const x of W) if ((st.shown[x]?.rank ?? 0) >= R.jang) log = pushLog(log, { at: now, kind: 'gbig', seats: [x], n: st.shown[x].rank });
  return { ...st, bank, payout, phase: 'result', phaseAt: now, deadline: 0, turn: '', winners: W, lastWinner: W[0], again: '', who: [], log: pushLog(log, { at: now, kind: 'pwin', seats: W, n: st.pot }) };
}
/** 걸기가 끝났다: 펼치고 승부. 비기거나 구사면 판돈을 둔 채 다시 */
function showdown(st0: SeotdaState, now: number): SeotdaState {
  const live = alive(st0); if (live.length === 1) return payOut({ ...st0, shown: {}, by: '' }, live, now);
  const on = st0.s.special === 'on'; const v = judge(Object.fromEntries(live.map((x) => [x, st0.hands[x]])), on);
  const shown = Object.fromEntries(live.map((x) => { const h = handOf(st0.hands[x], on); return [x, { name: h.name, rank: h.rank }]; })); const st: SeotdaState = { ...st0, shown, by: v.by ?? '' };
  const go = v.again !== '' && st.redo < AGAIN_MAX && !(v.again === 'tie' && st.s.tie === 'split');
  if (!go) return payOut(st, v.winners, now);
  return { ...st, phase: 'again', phaseAt: now, deadline: 0, turn: '', again: v.again, who: v.who, log: pushLog(st.log, { at: now, kind: 'gagain', seats: v.who, n: v.again === 'tie' ? 0 : 1 }) };
}
function replay(st: SeotdaState, now: number): SeotdaState {
  const folded = Object.fromEntries(st.participants.filter((x) => !st.who.includes(x)).map((x) => [x, true])); return dealTo({ ...st, folded, redo: st.redo + 1 }, st.who, now);
}
/** 한 장 더 받고 새 바퀴 */
function nextStreet(st: SeotdaState, now: number): SeotdaState {
  if (st.street >= 2) return showdown(st, now);
  const deck = [...st.deck]; const hands = { ...st.hands }; for (const x of alive(st)) hands[x] = [...hands[x], deck.shift()!];
  return openBets({ ...st, deck, hands, street: 2 }, now, 500);
}

/** 이만큼까지 올린다 (따당 = 두 배, 하프 = 콜하고 판돈의 반을 더). 상한 안에서 */
export function raiseTo(st: Pick<SeotdaState, 's' | 'curBet' | 'pot' | 'bets'>, seat: string, kind: 'ddadang' | 'half'): number {
  const a = st.s.ante; const call = st.curBet - (st.bets[seat] ?? 0); const to = kind === 'ddadang' ? Math.max(st.curBet * 2, a * 2) : st.curBet + Math.max(a, Math.ceil((st.pot + call) / 2));
  return st.s.cap > 0 ? Math.min(to, a * st.s.cap) : to;
}
function doBet(st: SeotdaState, seat: string, kind: BetKind, now: number): SeotdaState | { error: string } {
  const mine = st.bets[seat] ?? 0; const toCall = st.curBet - mine; let next = st; let amount = 0;
  if (kind === 'die') next = { ...st, folded: { ...st.folded, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'pdie', seats: [seat] }) };
  else if (kind === 'check') { if (toCall > 0) return { error: '체크는 아무도 안 걸었을 때만 해요' }; }
  else if (kind === 'call') { if (toCall <= 0) return { error: '맞출 돈이 없어요. 체크해요' }; amount = toCall; next = putIn(st, seat, amount, now); }
  else if (kind === 'bbing') { if (st.curBet > 0) return { error: '삥은 처음 걸 때만 해요' }; amount = st.s.ante; next = { ...putIn(st, seat, amount, now), curBet: amount }; }
  else if (kind === 'ddadang' || kind === 'half') {
    if ((st.raised[seat] ?? 0) >= st.s.raises) return { error: '이번 바퀴에는 더 못 올려요' };
    const to = raiseTo(st, seat, kind); if (to <= st.curBet) return { error: '이번 바퀴 상한이라 더 못 올려요' };
    amount = to - mine; next = { ...putIn(st, seat, amount, now), curBet: to, raised: { ...st.raised, [seat]: (st.raised[seat] ?? 0) + 1 } };
  } else return { error: '모르는 행동이에요' };
  const up = kind === 'bbing' || kind === 'ddadang' || kind === 'half';
  next = { ...next, acted: up ? [seat] : [...next.acted.filter((x) => x !== seat), seat], last: { seat, kind, amount, at: now } };
  const live = alive(next); if (live.length === 1) return showdown(next, now);
  if (live.every((x) => next.acted.includes(x) && (next.bets[x] ?? 0) === next.curBet)) return nextStreet(next, now);
  return thinkAt({ ...next, turn: nextAlive(next, seat), deadline: now + st.s.time * 1000 }, now);
}

/** NPC 는 제 패와 남은 사람 수만 본다 */
export function npcOdds(st: Pick<SeotdaState, 'participants' | 'folded' | 'hands' | 's'>, seat: string): number { return oddsOf(st.hands[seat] ?? [], alive(st).length - 1, st.s.special === 'on'); }
function npcAct(st: SeotdaState, seat: string, level: NpcLevel, now: number): SeotdaState {
  let eq = npcOdds(st, seat); let rng = st.rng; const toCall = st.curBet - (st.bets[seat] ?? 0);
  // 쉬움은 제 패를 잘 못 재고, 어려움은 남이 올리면 좋은 패로 보고 낮춰 잡는다
  if (level === 'easy') { const r = rngNext(rng); rng = r.state; eq = Math.min(1, Math.max(0, eq + (r.value - 0.5) * 0.7)); }
  else if (level === 'hard') eq *= 0.86 ** Object.entries(st.raised).filter(([x, n]) => x !== seat && n > 0 && !st.folded[x]).reduce((a, [, n]) => a + n, 0);
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises && raiseTo(st, seat, 'ddadang') > st.curBet;
  const d = npcBet({ equity: eq, toCall, pot: st.pot, canRaise, open: st.curBet === 0, cat: eq >= 0.7 ? 2 : eq >= 0.45 ? 1 : 0, last: st.street >= 2 }, level === 'easy' ? 'normal' : level, rng);
  let kind = d.kind; if (!canRaise && (kind === 'ddadang' || kind === 'half')) kind = toCall > 0 ? 'call' : 'check';
  const base = { ...st, rng: d.rng }; const r = doBet(base, seat, kind, now); if (!('error' in r)) return r;
  const r2 = doBet(base, seat, toCall > 0 ? 'call' : 'check', now); return 'error' in r2 ? st : r2;
}
function markProxy(st: SeotdaState, seat: string, now: number): SeotdaState {
  return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const seotda: GameRules<SeotdaState, SeotdaAction, Partial<SeotdaSettings>> = {
  id: 'seotda',
  title: '섯다',
  rulesVersion: 1,
  defaultSettings: SEOTDA_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: opt([[10, '10판'], [5, '5판'], [20, '20판']]) },
    { key: 'deal', label: '패 받기', help: '한 장씩은 첫 장을 보고 걸고, 둘째 장을 받고 또 걸어요', options: opt([['both', '두 장 한꺼번에'], ['one', '한 장씩 두 번']]) },
    { key: 'special', label: '특수패', help: '땡잡이, 암행어사, 구사', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'tie', label: '비기면', options: opt([['again', '판돈 두고 다시'], ['split', '나눠 갖기']]) },
    { key: 'ante', label: '기본 판돈', help: '판마다 모두 내요. 삥도 이만큼', options: opt([[10, '🪙 10'], [20, '🪙 20'], [50, '🪙 50']]) },
    { key: 'raises', label: '한 사람 올리기', options: opt([[2, '두 번'], [1, '한 번']]) },
    { key: 'cap', label: '한 바퀴 상한', help: '한 바퀴에 거는 돈이 기본 판돈의 이 배를 넘지 않아요', options: opt([[10, '10배'], [30, '30배'], [0, '없음']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: SeotdaSettings = { ...SEOTDA_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'seotda', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {}, deck: [], street: 2, redo: 0, again: '', who: [], by: '', folded: {}, bets: {}, inPot: {}, pot: 0, curBet: 0, raised: {}, acted: [],
      turn: '', last: null, shown: {}, winners: [], payout: {}, lastWinner: '', proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type !== 'bet') return { error: '모르는 행동이에요' };
    if (st.phase !== 'bet') return { error: '지금은 걸 때가 아니에요' };
    return seat !== st.turn ? { error: '내 차례가 아니에요' } : doBet(st, seat, a.kind, ctx.now);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'again') return now >= st.phaseAt + AGAIN_MS ? replay(st, now) : null;
    const a = autoOf(ctx, st.turn); if (a.auto && now >= st.npcAt) return npcAct(a.npc ? st : markProxy(st, st.turn, now), st.turn, a.level, now);
    if (now < st.deadline) return null;
    const r = doBet(st, st.turn, st.curBet > (st.bets[st.turn] ?? 0) ? 'die' : 'check', now); return 'error' in r ? null : r;
  },

  publicView(st) {
    const { rng: _r, npcAt: _n, hands, deck: _d, ...rest } = st; const live = alive(st); const counts = Object.fromEntries(st.participants.map((x) => [x, hands[x]?.length ?? 0]));
    // 끝까지 둘 이상 남았을 때만 남은 사람 패를 펼친다
    const open = (st.phase === 'again' || st.phase === 'result') && live.length > 1; return { ...rest, counts, ...(open ? { hands: Object.fromEntries(live.map((x) => [x, hands[x] ?? []])) } : {}) };
  },
  privateView(st, seat) { return st.phase !== 'wait' && st.phase !== 'final' && st.hands[seat]?.length ? { round: st.round, redo: st.redo, hand: st.hands[seat] } : null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<SeotdaState>; const D = SEOTDA_DEFAULTS; const s: SeotdaSettings = { ...D, ...(r.s ?? {}) }; const pick = <T,>(v: unknown, list: T[], d: T): T => list.find((x) => x === v || x === (Number(v) as unknown)) ?? d;
    s.rounds = pick(s.rounds, [5, 10, 20], D.rounds) as SeotdaSettings['rounds']; s.ante = pick(s.ante, [10, 20, 50], D.ante) as SeotdaSettings['ante']; s.time = Number(s.time) || D.time; s.deal = s.deal === 'one' ? 'one' : 'both'; s.special = s.special === 'off' ? 'off' : 'on';
    s.tie = s.tie === 'split' ? 'split' : 'again'; s.raises = Number(s.raises) === 1 ? 1 : 2; s.cap = pick(s.cap, [0, 10, 30], D.cap) as SeotdaSettings['cap'];
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 }; const l = r.last;
    return {
      game: 'seotda', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], hands: Object.fromEntries(Object.entries(r.hands ?? {}).map(([k, v]) => [k, [...(v ?? [])]])), deck: r.deck ?? [],
      street: r.street ?? 2, redo: r.redo ?? 0, again: r.again ?? '', who: r.who ?? [], by: r.by ?? '', folded: r.folded ?? {}, bets: r.bets ?? {}, inPot: r.inPot ?? {}, pot: r.pot ?? 0, curBet: r.curBet ?? 0, raised: r.raised ?? {}, acted: r.acted ?? [], turn: r.turn ?? '',
      last: l ? { seat: l.seat ?? '', kind: l.kind ?? 'check', amount: l.amount ?? 0, at: l.at ?? 0 } : null, shown: r.shown ?? {}, winners: r.winners ?? [], payout: r.payout ?? {}, lastWinner: r.lastWinner ?? '', proxy: r.proxy ?? {}, npcAt: r.npcAt ?? 0,
      bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
