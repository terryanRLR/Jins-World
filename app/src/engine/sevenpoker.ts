// 세븐 포커 (오빠 요청 2026-12-21): 한국식 7장 포커. 4장을 받아 1장 버리고 1장을 보이고,
// 4 · 5 · 6번째 카드는 보이게, 7번째는 숨겨서 받으며 카드마다 배틀칩을 건다. 가장 좋은 5장 족보가 이긴다.
// 바닐라 = 기본 판돈 10, 베팅: 체크 · 삥 · 콜 · 따당 · 하프 · 다이, 한 바퀴에 한 사람 한 번만 올림, 백스트레이트는 마운틴 다음.
// 배틀칩은 가짜 돈이다 (모자라면 가족 대출 500, 설계안 7-6).
// 숨은 정보: 숨긴 카드 (처음 2장 · 7번째) · 버린 카드 · 덱. 보인 카드 · 판돈 · 누가 얼마 걸었나는 공개.
import { type Card, FULL_52 } from './cards';
import { rngInt, shuffle } from './rng';
import {
  type BetKind, type HandOpts, type HandValue, SIMS, compareHands, equity, evalHand, npcBet, npcPick,
} from './pokerMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface SevenSettings {
  rounds: 1 | 3 | 5;
  /** 기본 판돈 (처음에 모두 내고, 삥 = 이만큼) */
  ante: 10 | 20 | 50;
  time: 15 | 20 | 30;
  /** 처음에 4장 받고 1장 버리기 (끄면 3장 받고 바로 1장 보이기) */
  four: OnOff;
  /** 하프 베팅 */
  half: OnOff;
  /** 한 바퀴에 한 사람이 올릴 수 있는 횟수 */
  raises: 1 | 2;
  /** 백스트레이트를 마운틴 다음으로 높게 */
  backHigh: OnOff;
  /** 같은 족보면 무늬로 가리기 (♠ > ◆ > ♥ > ♣) */
  suitTie: OnOff;
  /** 한 바퀴에 거는 돈 상한: 기본 판돈의 몇 배 (0 = 없음). 하프가 겹쳐 판돈이 끝없이 커지는 것을 막는다 */
  cap: 0 | 8 | 20;
}

export const SEVEN_DEFAULTS: SevenSettings = { rounds: 3, ante: 10, time: 20, four: 'on', half: 'on', raises: 1, backHigh: 'on', suitTie: 'off', cap: 8 };

/** 4장으로 시작하면 한 사람이 8장을 받아서 여섯 명까지, 3장이면 일곱 명까지 (52장) */
export const maxPlayers = (s: Pick<SevenSettings, 'four'>) => (s.four === 'on' ? 6 : 7);
export const RESULT_MS = 7_000;
/** 마지막에 가질 장수 */
export const TOTAL = 7;

export interface SevenState extends BaseState {
  game: 'sevenpoker';
  s: SevenSettings;
  round: number;
  phase: 'wait' | 'pick' | 'bet' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 가진 카드 모두 (숨은 정보) */
  hands: Record<string, Card[]>;
  /** 보인 카드 (공개) */
  open: Record<string, Card[]>;
  /** 버린 카드 (숨은 정보) */
  dropped: Record<string, Card[]>;
  deck: Card[];
  /** 처음에 고르기 끝낸 사람 (공개) */
  picked: Record<string, boolean>;
  /** 지금 몇 장씩 가졌나 */
  street: number;
  folded: Record<string, boolean>;
  /** 이번 바퀴에 건 돈 · 이번 판에 건 돈 */
  bets: Record<string, number>;
  inPot: Record<string, number>;
  pot: number;
  /** 이번 바퀴 맞춰야 할 돈 */
  curBet: number;
  /** 이번 바퀴에 올린 횟수 */
  raised: Record<string, number>;
  /** 마지막으로 올린 뒤 말한 사람 */
  acted: string[];
  turn: string;
  last: { seat: string; kind: BetKind; amount: number; at: number } | null;
  /** 판 끝: 족보 (공개) */
  shown: Record<string, { name: string; cat: number; best: Card[] }>;
  winners: string[];
  ranking: string[];
  payout: Record<string, number>;
  lastWinner: string;
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type SevenAction =
  | { type: 'pick'; discard?: Card; open: Card }
  | { type: 'bet'; kind: BetKind };

export const optsOf = (s: SevenSettings): HandOpts => ({ backHigh: s.backHigh === 'on', suitTie: s.suitTie === 'on' });

// ── 작은 도우미 ──
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}

export const alive = (st: Pick<SevenState, 'participants' | 'folded'>) => st.participants.filter((x) => !st.folded[x]);

function ensureBank(st: SevenState, ctx: Ctx, seat: string): SevenState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

/** 판돈에 넣는다 (모자라면 가족 대출) */
function putIn(st: SevenState, seat: string, amount: number, now: number): SevenState {
  if (amount <= 0) return st;
  const bank = { ...st.bank };
  let log = st.log;
  let b = bank[seat] ?? { n: 0, debt: 0 };
  while (b.n < amount) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    log = pushLog(log, { at: now, kind: 'loan', seats: [seat], n: LOAN });
  }
  bank[seat] = { ...b, n: b.n - amount };
  return {
    ...st, bank, log, pot: st.pot + amount,
    bets: { ...st.bets, [seat]: (st.bets[seat] ?? 0) + amount },
    inPot: { ...st.inPot, [seat]: (st.inPot[seat] ?? 0) + amount },
  };
}

function thinkAt(st: SevenState, now: number, lo = 900, hi = 2200): SevenState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

/** 보인 카드로 먼저 말할 사람 (가장 좋은 보인 패, 같으면 자리 순서) */
export function bossOf(st: Pick<SevenState, 'participants' | 'folded' | 'open' | 's'>): string {
  const o = optsOf(st.s);
  const live = alive(st);
  let best = live[0];
  let bv: HandValue | null = null;
  for (const x of live) {
    const v = evalHand(st.open[x] ?? [], o);
    if (!bv || compareHands(v, bv) > 0) { bv = v; best = x; }
  }
  return best;
}

function nextAlive(st: SevenState, seat: string): string {
  const ring = st.participants;
  const i = ring.indexOf(seat);
  for (let k = 1; k <= ring.length; k++) {
    const x = ring[(i + k) % ring.length];
    if (!st.folded[x]) return x;
  }
  return seat;
}

// ── 판 시작 · 끝 ──
function startRound(st0: SevenState, ctx: Ctx): SevenState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, maxPlayers(st.s));
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const sh = shuffle([...FULL_52], st.rng);
  const deck = [...sh.items];
  const n = st.s.four === 'on' ? 4 : 3;
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  for (let k = 0; k < n; k++) for (const x of participants) hands[x].push(deck.shift()!);
  const round = st.round + 1;
  st = {
    ...st, round, phase: 'pick', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, hands, open: Object.fromEntries(participants.map((x) => [x, []])), dropped: Object.fromEntries(participants.map((x) => [x, []])),
    deck, picked: {}, street: 3, folded: {}, bets: {}, inPot: {}, pot: 0, curBet: 0, raised: {}, acted: [], turn: '', last: null,
    shown: {}, winners: [], ranking: [], payout: {}, proxy: {},
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  // 기본 판돈
  for (const x of participants) st = putIn(st, x, st.s.ante, ctx.now);
  return { ...st, bets: {} };
}

function finishHand(st0: SevenState, now: number): SevenState {
  let st = st0;
  const o = optsOf(st.s);
  const live = alive(st);
  const shown: SevenState['shown'] = {};
  let winners: string[];
  if (live.length === 1) {
    winners = live;
  } else {
    const vals: Record<string, HandValue> = {};
    for (const x of live) {
      vals[x] = evalHand(st.hands[x] ?? [], o);
      shown[x] = { name: vals[x].name, cat: vals[x].cat, best: vals[x].best };
    }
    const sorted = [...live].sort((a, b) => compareHands(vals[b], vals[a]));
    winners = sorted.filter((x) => compareHands(vals[x], vals[sorted[0]]) === 0);
  }
  // 판돈 나누기 (나머지는 자리 순서로 앞사람)
  const share = Math.floor(st.pot / winners.length);
  let rest = st.pot - share * winners.length;
  const bank = { ...st.bank };
  const payout: Record<string, number> = {};
  for (const x of st.participants) payout[x] = -(st.inPot[x] ?? 0);
  for (const w of st.participants.filter((x) => winners.includes(x))) {
    const get = share + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
    bank[w] = { ...bank[w], n: (bank[w]?.n ?? 0) + get };
    payout[w] += get;
  }
  const others = st.participants.filter((x) => !winners.includes(x)).sort((a, b) => (st.folded[a] ? 1 : 0) - (st.folded[b] ? 1 : 0) || (payout[b] ?? 0) - (payout[a] ?? 0));
  let log = st.log;
  for (const x of live) if (shown[x] && shown[x].cat >= 6) log = pushLog(log, { at: now, kind: 'pbig', seats: [x], n: shown[x].cat });
  log = pushLog(log, { at: now, kind: 'pwin', seats: winners, n: st.pot });
  st = {
    ...st, bank, phase: 'result', phaseAt: now, deadline: 0, turn: '', shown, winners, ranking: [...winners, ...others], payout,
    lastWinner: winners[0], log,
  };
  return st;
}

/** 다음 카드를 나눠 주고 새 바퀴 */
function nextStreet(st0: SevenState, now: number): SevenState {
  let st = st0;
  if (st.street >= TOTAL) return finishHand(st, now);
  const street = st.street + 1;
  const hands = { ...st.hands };
  const open = { ...st.open };
  const deck = [...st.deck];
  for (const x of alive(st)) {
    const c = deck.shift()!;
    hands[x] = [...(hands[x] ?? []), c];
    if (street < TOTAL) open[x] = [...(open[x] ?? []), c]; // 7번째는 숨긴다
  }
  st = { ...st, hands, open, deck, street, bets: {}, curBet: 0, raised: {}, acted: [], last: null, phase: 'bet', deadline: now + st.s.time * 1000 };
  return thinkAt({ ...st, turn: bossOf(st) }, now);
}

/** 바퀴가 끝났나: 살아 있는 사람 모두 말했고 같은 돈을 걸었다 */
function roundDone(st: SevenState): boolean {
  const live = alive(st);
  return live.every((x) => st.acted.includes(x) && (st.bets[x] ?? 0) === st.curBet);
}

function afterBet(st: SevenState, seat: string, now: number): SevenState {
  if (alive(st).length === 1) return finishHand(st, now);
  if (roundDone(st)) return nextStreet(st, now);
  return thinkAt({ ...st, turn: nextAlive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

/** 베팅 하나. 틀리면 오류 글 */
function doBet(st0: SevenState, seat: string, kind: BetKind, now: number): SevenState | { error: string } {
  const st = st0;
  const mine = st.bets[seat] ?? 0;
  const toCall = st.curBet - mine;
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises;
  let next: SevenState = st;
  let amount = 0;
  switch (kind) {
    case 'die':
      next = { ...st, folded: { ...st.folded, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'pdie', seats: [seat] }) };
      break;
    case 'check':
      if (toCall > 0) return { error: '체크는 아무도 안 걸었을 때만 해요' };
      break;
    case 'call':
      if (toCall <= 0) return { error: '맞출 돈이 없어요. 체크해요' };
      amount = toCall;
      next = putIn(st, seat, amount, now);
      break;
    case 'bbing':
      if (st.curBet > 0) return { error: '삥은 처음 걸 때만 해요' };
      amount = st.s.ante;
      next = { ...putIn(st, seat, amount, now), curBet: st.s.ante };
      break;
    case 'ddadang':
    case 'half': {
      if (!canRaise) return { error: '이번 바퀴에는 더 못 올려요' };
      if (kind === 'half' && st.s.half !== 'on') return { error: '하프는 꺼져 있어요' };
      // 따당 = 지금 건 돈의 두 배, 하프 = 콜하고 판돈의 반을 더
      let to = kind === 'ddadang'
        ? Math.max(st.curBet * 2, st.s.ante * 2)
        : st.curBet + Math.max(st.s.ante, Math.ceil((st.pot + toCall) / 2));
      if (st.s.cap > 0) to = Math.min(to, st.s.ante * st.s.cap);
      if (to <= st.curBet) return { error: '이번 바퀴 상한이라 더 못 올려요' };
      amount = to - mine;
      next = { ...putIn(st, seat, amount, now), curBet: to };
      next = { ...next, raised: { ...next.raised, [seat]: (next.raised[seat] ?? 0) + 1 } };
      break;
    }
    default:
      return { error: '모르는 행동이에요' };
  }
  const raisedNow = (kind === 'ddadang' || kind === 'half' || kind === 'bbing');
  next = {
    ...next,
    acted: raisedNow ? [seat] : [...next.acted.filter((x) => x !== seat), seat],
    last: { seat, kind, amount, at: now },
  };
  return afterBet(next, seat, now);
}

/** 고르기 한 사람 */
function doPick(st: SevenState, seat: string, a: { discard?: Card; open: Card }): SevenState | { error: string } {
  const hand = st.hands[seat] ?? [];
  const open = Number(a.open);
  if (!hand.includes(open)) return { error: '내 손에 없는 카드예요' };
  let keep = hand;
  let dropped: Card[] = [];
  if (st.s.four === 'on') {
    const d = Number(a.discard);
    if (!hand.includes(d)) return { error: '버릴 카드를 골라요' };
    if (d === open) return { error: '버릴 카드와 보일 카드는 달라야 해요' };
    keep = hand.filter((c) => c !== d);
    dropped = [d];
  }
  // 보일 카드를 맨 뒤에 (숨긴 카드 먼저)
  keep = [...keep.filter((c) => c !== open), open];
  return {
    ...st,
    hands: { ...st.hands, [seat]: keep },
    open: { ...st.open, [seat]: [open] },
    dropped: { ...st.dropped, [seat]: dropped },
    picked: { ...st.picked, [seat]: true },
  };
}

function closePick(st: SevenState, now: number): SevenState {
  if (!st.participants.every((x) => st.picked[x])) return st;
  return nextStreet({ ...st, street: 3 }, now);
}

// ── NPC ──
/** NPC 가 보는 것: 내 카드 · 내가 버린 카드 · 남의 보인 카드 */
export function npcEquity(st: SevenState, seat: string, level: NpcLevel): number {
  const sims = SIMS[level];
  if (sims === 0) return 0;
  const opens = alive(st).filter((x) => x !== seat).map((x) => st.open[x] ?? []);
  // 남의 숨긴 카드 수만큼 덜 아는 채로 7장까지 뽑아 본다
  return equity({ mine: st.hands[seat] ?? [], opens, dead: st.dropped[seat] ?? [], total: TOTAL }, sims, (st.rng ^ (st.street * 7919)) >>> 0, optsOf(st.s));
}

function npcAct(st: SevenState, seat: string, level: NpcLevel, now: number): SevenState {
  const eq = npcEquity(st, seat, level);
  const toCall = st.curBet - (st.bets[seat] ?? 0);
  const d = npcBet({
    equity: eq, toCall, pot: st.pot, canRaise: (st.raised[seat] ?? 0) < st.s.raises, open: st.curBet === 0,
    cat: evalHand(st.hands[seat] ?? [], optsOf(st.s)).cat, last: st.street >= TOTAL,
  }, level, st.rng);
  let kind = d.kind;
  if (kind === 'half' && st.s.half !== 'on') kind = 'ddadang';
  if (kind === 'bbing' && st.curBet > 0) kind = toCall > 0 ? 'call' : 'check';
  if ((kind === 'ddadang' || kind === 'half') && (st.raised[seat] ?? 0) >= st.s.raises) kind = toCall > 0 ? 'call' : 'check';
  const r = doBet({ ...st, rng: d.rng }, seat, kind, now);
  if ('error' in r) {
    const r2 = doBet({ ...st, rng: d.rng }, seat, toCall > 0 ? 'call' : 'check', now);
    return 'error' in r2 ? st : r2;
  }
  return r;
}

function markProxy(st: SevenState, seat: string, now: number): SevenState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];
const offOn = [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }];

export const sevenpoker: GameRules<SevenState, SevenAction, Partial<SevenSettings>> = {
  id: 'sevenpoker',
  title: '세븐 포커',
  rulesVersion: 1,
  defaultSettings: SEVEN_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [3, 1, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'ante', label: '기본 판돈', help: '처음에 모두 내요. 삥도 이만큼', options: [10, 20, 50].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'time', label: '제한시간', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'four', label: '4장 받고 1장 버리기', help: '끄면 3장 받고 바로 1장 보여요', options: offOn },
    { key: 'half', label: '하프', help: '판돈의 반만큼 올리기', options: offOn },
    { key: 'raises', label: '한 바퀴에 올리기', options: [{ value: 1, label: '한 번' }, { value: 2, label: '두 번' }] },
    { key: 'backHigh', label: '백스트레이트', help: 'A-2-3-4-5', options: [{ value: 'on', label: '마운틴 다음' }, { value: 'off', label: '가장 낮음' }] },
    { key: 'cap', label: '한 바퀴 상한', help: '한 바퀴에 거는 돈이 기본 판돈의 이 배를 넘지 않아요', options: [{ value: 8, label: '8배' }, { value: 20, label: '20배' }, { value: 0, label: '없음' }] },
    { key: 'suitTie', label: '같으면 무늬로', help: '♠ > ◆ > ♥ > ♣ (끄면 나눠 가져요)', options: onOff },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: SevenSettings = { ...SEVEN_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: SevenState = {
      game: 'sevenpoker', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {}, open: {}, dropped: {},
      deck: [], picked: {}, street: 3, folded: {}, bets: {}, inPot: {}, pot: 0, curBet: 0, raised: {}, acted: [], turn: '', last: null,
      shown: {}, winners: [], ranking: [], payout: {}, lastWinner: '', proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'pick') {
      if (st.phase !== 'pick') return { error: '지금은 고를 때가 아니에요' };
      if (st.picked[seat]) return { error: '이미 골랐어요' };
      const r = doPick(st, seat, a);
      if ('error' in r) return r;
      return closePick(r, now);
    }
    if (a?.type === 'bet') {
      if (st.phase !== 'bet') return { error: '지금은 걸 때가 아니에요' };
      if (seat !== st.turn) return { error: '내 차례가 아니에요' };
      return doBet(st, seat, a.kind, now);
    }
    return { error: '모르는 행동이에요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'pick') {
      // NPC · 대리 · 시간이 다 된 사람은 보통 NPC 처럼 고른다
      let s = st;
      let changed = false;
      const late = now >= st.deadline;
      for (const x of st.participants) {
        if (s.picked[x]) continue;
        const a = autoOf(ctx, x);
        if (!a.auto && !late) continue;
        if (a.auto && !a.npc) s = markProxy(s, x, now);
        const d = npcPick(s.hands[x] ?? [], a.auto ? a.level : 'normal', s.rng, optsOf(s.s));
        const r = doPick({ ...s, rng: d.rng }, x, { discard: d.discard, open: d.open });
        if (!('error' in r)) { s = r; changed = true; }
      }
      if (!changed) return null;
      return closePick(s, now);
    }
    // 베팅
    const actor = st.turn;
    const a = autoOf(ctx, actor);
    if (a.auto && now >= st.npcAt) {
      const base = a.npc ? st : markProxy(st, actor, now);
      return npcAct(base, actor, a.level, now);
    }
    // 시간이 다 되면: 맞출 돈이 없으면 체크, 있으면 다이
    if (now >= st.deadline) {
      const toCall = st.curBet - (st.bets[actor] ?? 0);
      const r = doBet(st, actor, toCall > 0 ? 'die' : 'check', now);
      return 'error' in r ? null : r;
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, deck, dropped: _d, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const x of st.participants) counts[x] = hands[x]?.length ?? 0;
    // 판이 끝나면 끝까지 남은 사람 카드를 공개한다 (다이한 사람은 안 보인다)
    const open = st.phase === 'result' || st.phase === 'final';
    const revealed = open && alive(st).length > 1 ? Object.fromEntries(alive(st).map((x) => [x, hands[x] ?? []])) : undefined;
    // 고르는 동안에는 보일 카드를 아직 안 보인다 (모두 고르면 한꺼번에)
    const shownOpen = st.phase === 'pick' ? Object.fromEntries(st.participants.map((x) => [x, []])) : st.open;
    return { ...rest, open: shownOpen, counts, deckCount: deck.length, ...(revealed ? { hands: revealed } : {}) };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || (st.phase !== 'pick' && st.phase !== 'bet')) return null;
    return { round: st.round, hand: h };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<SevenState>;
    const s: SevenSettings = { ...SEVEN_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = (Number(s.rounds) || SEVEN_DEFAULTS.rounds) as SevenSettings['rounds'];
    s.ante = (Number(s.ante) || SEVEN_DEFAULTS.ante) as SevenSettings['ante'];
    s.time = (Number(s.time) || SEVEN_DEFAULTS.time) as SevenSettings['time'];
    s.raises = (Number(s.raises) === 2 ? 2 : 1) as SevenSettings['raises'];
    s.cap = ([0, 8, 20].includes(Number(s.cap)) ? Number(s.cap) : SEVEN_DEFAULTS.cap) as SevenSettings['cap'];
    for (const k of ['four', 'half', 'backHigh'] as const) if (s[k] !== 'off') s[k] = 'on';
    if (s.suitTie !== 'on') s.suitTie = 'off';
    const participants = r.participants ?? [];
    const per = <T>(src: Record<string, T[]> | undefined) => Object.fromEntries(participants.map((x) => [x, [...(src?.[x] ?? [])]]));
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const shown: SevenState['shown'] = {};
    for (const [k, v] of Object.entries(r.shown ?? {})) shown[k] = { name: v?.name ?? '', cat: v?.cat ?? 0, best: [...(v?.best ?? [])] };
    const l = r.last;
    return {
      game: 'sevenpoker',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands: per(r.hands),
      open: per(r.open),
      dropped: per(r.dropped),
      deck: r.deck ?? [],
      picked: r.picked ?? {},
      street: r.street ?? 3,
      folded: r.folded ?? {},
      bets: r.bets ?? {},
      inPot: r.inPot ?? {},
      pot: r.pot ?? 0,
      curBet: r.curBet ?? 0,
      raised: r.raised ?? {},
      acted: r.acted ?? [],
      turn: r.turn ?? '',
      last: l ? { seat: l.seat ?? '', kind: l.kind ?? 'check', amount: l.amount ?? 0, at: l.at ?? 0 } : null,
      shown,
      winners: r.winners ?? [],
      ranking: r.ranking ?? [],
      payout: r.payout ?? {},
      lastWinner: r.lastWinner ?? '',
      proxy: r.proxy ?? {},
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
