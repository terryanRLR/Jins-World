// 텍사스 홀덤 (오빠 요청 2026-12-21, 확장안 3-2): 내 카드 2장 + 가운데 카드 5장 중 가장 좋은 5장 족보.
// 딜러 버튼이 판마다 돌고, 버튼 왼쪽이 스몰 블라인드 · 그다음이 빅 블라인드 (둘이면 버튼이 스몰).
// 카드 전(프리플랍) → 3장(플랍) → 1장(턴) → 1장(리버), 바퀴마다 배틀칩을 건다.
// 바닐라 = 빅 블라인드 20 (스몰 10), 체크 · 콜 · 레이즈(두 배) · 하프 · 팟 · 폴드, 한 바퀴 한 사람 두 번까지 올림,
// 한 바퀴 상한 빅 블라인드 10배, 백스트레이트는 가장 낮은 스트레이트.
// 배틀칩은 가짜 돈이라 올인 · 사이드 팟이 없다: 모자라면 가족 대출 500 (세븐 포커와 같다, 설계안 7-6).
// 숨은 정보: 내 카드 2장 · 덱. 가운데 카드 · 판돈 · 누가 얼마 걸었나는 공개.
import { type Card, FULL_52 } from './cards';
import { rngInt, shuffle } from './rng';
import { type HandOpts, type HandValue, SIMS, boardEquity, compareHands, evalHand, npcBet } from './pokerMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface HoldemSettings {
  rounds: 3 | 5 | 10;
  /** 빅 블라인드 (스몰은 반) */
  blind: 10 | 20 | 50;
  time: 15 | 20 | 30;
  /** 한 바퀴에 한 사람이 올릴 수 있는 횟수 */
  raises: 1 | 2;
  /** 한 바퀴에 거는 돈 상한: 빅 블라인드의 몇 배 (0 = 없음) */
  cap: 0 | 10 | 30;
  /** 백스트레이트(A-2-3-4-5)를 마운틴 다음으로 높게 (한국식). 바닐라는 가장 낮음 */
  backHigh: OnOff;
  /** 같은 족보면 무늬로 가리기 (♠ > ◆ > ♥ > ♣) */
  suitTie: OnOff;
}

export const HOLDEM_DEFAULTS: HoldemSettings = { rounds: 5, blind: 20, time: 20, raises: 2, cap: 10, backHigh: 'off', suitTie: 'off' };

export const MAX_HOLDEM = 8;
export const RESULT_MS = 7_000;
export const STREET_NAME: Record<number, string> = { 0: '카드 전 (프리플랍)', 3: '플랍', 4: '턴', 5: '리버' };

export type HoldemBet = 'check' | 'call' | 'raise' | 'half' | 'pot' | 'fold';

export interface HoldemState extends BaseState {
  game: 'holdem';
  s: HoldemSettings;
  round: number;
  phase: 'wait' | 'bet' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  button: string;
  sb: string;
  bb: string;
  /** 내 카드 2장 (숨은 정보) */
  hands: Record<string, Card[]>;
  /** 가운데 카드 (공개) */
  board: Card[];
  deck: Card[];
  folded: Record<string, boolean>;
  /** 이번 바퀴에 건 돈 · 이번 판에 건 돈 */
  bets: Record<string, number>;
  inPot: Record<string, number>;
  pot: number;
  curBet: number;
  raised: Record<string, number>;
  /** 마지막으로 올린 뒤 말한 사람 */
  acted: string[];
  turn: string;
  last: { seat: string; kind: HoldemBet; amount: number; at: number } | null;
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

export type HoldemAction = { type: 'bet'; kind: HoldemBet };

export const optsOf = (s: HoldemSettings): HandOpts => ({ backHigh: s.backHigh === 'on', suitTie: s.suitTie === 'on' });
export const alive = (st: Pick<HoldemState, 'participants' | 'folded'>) => st.participants.filter((x) => !st.folded[x]);
export const smallBlind = (s: HoldemSettings) => Math.floor(s.blind / 2);

// ── 작은 도우미 ──
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}

function ensureBank(st: HoldemState, ctx: Ctx, seat: string): HoldemState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

/** 판돈에 넣는다 (모자라면 가족 대출) */
function putIn(st: HoldemState, seat: string, amount: number, now: number): HoldemState {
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

function thinkAt(st: HoldemState, now: number, lo = 900, hi = 2200): HoldemState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

function nextIn(ring: string[], seat: string, skip: (x: string) => boolean = () => false): string {
  const i = ring.indexOf(seat);
  for (let k = 1; k <= ring.length; k++) {
    const x = ring[(i + k) % ring.length];
    if (!skip(x)) return x;
  }
  return seat;
}
const nextAlive = (st: HoldemState, seat: string) => nextIn(st.participants, seat, (x) => !!st.folded[x]);

/** 버튼 · 스몰 · 빅 블라인드 자리 (둘이면 버튼이 스몰) */
export function blindsOf(ring: string[], button: string): { sb: string; bb: string } {
  if (ring.length === 2) return { sb: button, bb: nextIn(ring, button) };
  const sb = nextIn(ring, button);
  return { sb, bb: nextIn(ring, sb) };
}

/** 이번 바퀴에 맞춰야 할 돈을 올리는 행동의 목표 금액 (상한 적용) */
export function raiseTo(st: Pick<HoldemState, 's' | 'curBet' | 'pot' | 'bets'>, seat: string, kind: 'raise' | 'half' | 'pot'): number {
  const bb = st.s.blind;
  const toCall = st.curBet - (st.bets[seat] ?? 0);
  let to = kind === 'raise'
    ? (st.curBet === 0 ? bb : Math.max(st.curBet * 2, st.curBet + bb))
    : kind === 'half'
      ? st.curBet + Math.max(bb, Math.ceil((st.pot + toCall) / 2))
      : st.curBet + Math.max(bb, st.pot + toCall);
  if (st.s.cap > 0) to = Math.min(to, bb * st.s.cap);
  return to;
}

// ── 판 시작 · 끝 ──
function startRound(st0: HoldemState, ctx: Ctx): HoldemState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_HOLDEM);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  // 버튼은 지난 버튼 다음 사람 (처음이거나 빠졌으면 첫 사람)
  const button = st.button && participants.includes(st.button) ? nextIn(participants, st.button)
    : st.button ? participants.find((x) => st.participants.indexOf(x) > st.participants.indexOf(st.button)) ?? participants[0]
      : participants[0];
  const { sb, bb } = blindsOf(participants, button);
  const sh = shuffle([...FULL_52], st.rng);
  const deck = [...sh.items];
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  // 스몰 블라인드부터 한 장씩 두 바퀴
  const order = [...participants.slice(participants.indexOf(sb)), ...participants.slice(0, participants.indexOf(sb))];
  for (let k = 0; k < 2; k++) for (const x of order) hands[x].push(deck.shift()!);
  const round = st.round + 1;
  st = {
    ...st, round, phase: 'bet', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, button, sb, bb, hands, board: [], deck, folded: {}, bets: {}, inPot: {}, pot: 0, curBet: 0, raised: {}, acted: [],
    turn: '', last: null, shown: {}, winners: [], ranking: [], payout: {}, proxy: {},
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  st = putIn(st, sb, smallBlind(st.s), ctx.now);
  st = putIn(st, bb, st.s.blind, ctx.now);
  // 빅 블라인드 다음 사람부터 (둘이면 버튼 = 스몰부터)
  return thinkAt({ ...st, curBet: st.s.blind, turn: nextIn(participants, bb) }, ctx.now);
}

function finishHand(st0: HoldemState, now: number): HoldemState {
  const st = st0;
  const o = optsOf(st.s);
  const live = alive(st);
  const shown: HoldemState['shown'] = {};
  let winners: string[];
  if (live.length === 1) {
    winners = live;
  } else {
    const vals: Record<string, HandValue> = {};
    for (const x of live) {
      vals[x] = evalHand([...(st.hands[x] ?? []), ...st.board], o);
      shown[x] = { name: vals[x].name, cat: vals[x].cat, best: vals[x].best };
    }
    const sorted = [...live].sort((a, b) => compareHands(vals[b], vals[a]));
    winners = sorted.filter((x) => compareHands(vals[x], vals[sorted[0]]) === 0);
  }
  // 판돈 나누기 (나머지는 버튼 왼쪽부터)
  const share = Math.floor(st.pot / winners.length);
  let rest = st.pot - share * winners.length;
  const bank = { ...st.bank };
  const payout: Record<string, number> = {};
  for (const x of st.participants) payout[x] = -(st.inPot[x] ?? 0);
  const fromButton = [...st.participants.slice(st.participants.indexOf(st.button) + 1), ...st.participants.slice(0, st.participants.indexOf(st.button) + 1)];
  for (const w of fromButton.filter((x) => winners.includes(x))) {
    const get = share + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
    bank[w] = { ...bank[w], n: (bank[w]?.n ?? 0) + get };
    payout[w] += get;
  }
  const others = st.participants.filter((x) => !winners.includes(x))
    .sort((a, b) => (st.folded[a] ? 1 : 0) - (st.folded[b] ? 1 : 0) || (payout[b] ?? 0) - (payout[a] ?? 0));
  let log = st.log;
  for (const x of live) if (shown[x] && shown[x].cat >= 6) log = pushLog(log, { at: now, kind: 'pbig', seats: [x], n: shown[x].cat });
  log = pushLog(log, { at: now, kind: 'pwin', seats: winners, n: st.pot });
  return {
    ...st, bank, phase: 'result', phaseAt: now, deadline: 0, turn: '', shown, winners, ranking: [...winners, ...others], payout,
    lastWinner: winners[0], log,
  };
}

/** 가운데 카드를 펴고 새 바퀴. 리버까지 끝나면 족보 비교 */
function nextStreet(st0: HoldemState, now: number): HoldemState {
  const st = st0;
  if (st.board.length >= 5) return finishHand(st, now);
  const deck = [...st.deck];
  deck.shift(); // 한 장 버리고 (번 카드)
  const n = st.board.length === 0 ? 3 : 1;
  const board = [...st.board, ...deck.splice(0, n)];
  const next: HoldemState = { ...st, board, deck, bets: {}, curBet: 0, raised: {}, acted: [], last: null, deadline: now + st.s.time * 1000 };
  // 버튼 다음 살아 있는 사람부터
  return thinkAt({ ...next, turn: nextAlive(next, next.button) }, now);
}

function roundDone(st: HoldemState): boolean {
  return alive(st).every((x) => st.acted.includes(x) && (st.bets[x] ?? 0) === st.curBet);
}

function afterBet(st: HoldemState, seat: string, now: number): HoldemState {
  if (alive(st).length === 1) return finishHand(st, now);
  if (roundDone(st)) return nextStreet(st, now);
  return thinkAt({ ...st, turn: nextAlive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function doBet(st: HoldemState, seat: string, kind: HoldemBet, now: number): HoldemState | { error: string } {
  const mine = st.bets[seat] ?? 0;
  const toCall = st.curBet - mine;
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises;
  let next: HoldemState = st;
  let amount = 0;
  switch (kind) {
    case 'fold':
      next = { ...st, folded: { ...st.folded, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'pdie', seats: [seat] }) };
      break;
    case 'check':
      if (toCall > 0) return { error: '체크는 맞출 돈이 없을 때만 해요' };
      break;
    case 'call':
      if (toCall <= 0) return { error: '맞출 돈이 없어요. 체크해요' };
      amount = toCall;
      next = putIn(st, seat, amount, now);
      break;
    case 'raise':
    case 'half':
    case 'pot': {
      if (!canRaise) return { error: '이번 바퀴에는 더 못 올려요' };
      const to = raiseTo(st, seat, kind);
      if (to <= st.curBet) return { error: '이번 바퀴 상한이라 더 못 올려요' };
      amount = to - mine;
      next = { ...putIn(st, seat, amount, now), curBet: to };
      next = { ...next, raised: { ...next.raised, [seat]: (next.raised[seat] ?? 0) + 1 } };
      break;
    }
    default:
      return { error: '모르는 행동이에요' };
  }
  const up = kind === 'raise' || kind === 'half' || kind === 'pot';
  next = {
    ...next,
    acted: up ? [seat] : [...next.acted.filter((x) => x !== seat), seat],
    last: { seat, kind, amount, at: now },
  };
  return afterBet(next, seat, now);
}

// ── NPC ──
/** NPC 가 보는 것: 내 카드 2장 · 가운데 카드 · 남은 상대 수 */
export function npcEquity(st: HoldemState, seat: string, level: NpcLevel): number {
  const sims = SIMS[level];
  if (sims === 0) return 0;
  return boardEquity({ hole: st.hands[seat] ?? [], board: st.board, opps: alive(st).length - 1 }, sims, (st.rng ^ (st.board.length * 7919 + 17)) >>> 0, optsOf(st.s));
}

function npcAct(st: HoldemState, seat: string, level: NpcLevel, now: number): HoldemState {
  const eq = npcEquity(st, seat, level);
  const toCall = st.curBet - (st.bets[seat] ?? 0);
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises && raiseTo(st, seat, 'raise') > st.curBet;
  const d = npcBet({
    equity: eq, toCall, pot: st.pot, canRaise, open: toCall === 0,
    cat: evalHand([...(st.hands[seat] ?? []), ...st.board], optsOf(st.s)).cat, last: st.board.length >= 5,
  }, level, st.rng);
  // 세븐 포커의 말을 홀덤 말로: 삥 · 따당 = 레이즈, 하프 = 하프 (어려움이 아주 좋으면 팟), 다이 = 폴드
  let kind: HoldemBet = d.kind === 'die' ? 'fold' : d.kind === 'bbing' || d.kind === 'ddadang' ? 'raise'
    : d.kind === 'half' ? (level === 'hard' && eq >= 0.85 ? 'pot' : 'half') : d.kind;
  if ((kind === 'raise' || kind === 'half' || kind === 'pot') && !canRaise) kind = toCall > 0 ? 'call' : 'check';
  if (kind === 'fold' && toCall === 0) kind = 'check';
  const r = doBet({ ...st, rng: d.rng }, seat, kind, now);
  if ('error' in r) {
    const r2 = doBet({ ...st, rng: d.rng }, seat, toCall > 0 ? 'call' : 'check', now);
    return 'error' in r2 ? st : r2;
  }
  return r;
}

function markProxy(st: HoldemState, seat: string, now: number): HoldemState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const holdem: GameRules<HoldemState, HoldemAction, Partial<HoldemSettings>> = {
  id: 'holdem',
  title: '텍사스 홀덤',
  rulesVersion: 1,
  defaultSettings: HOLDEM_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [5, 3, 10].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'blind', label: '빅 블라인드', help: '스몰 블라인드는 반. 판마다 돌아가며 내요', options: [20, 10, 50].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'time', label: '제한시간', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'raises', label: '한 바퀴에 올리기', options: [{ value: 2, label: '두 번' }, { value: 1, label: '한 번' }] },
    { key: 'cap', label: '한 바퀴 상한', help: '한 바퀴에 거는 돈이 빅 블라인드의 이 배를 넘지 않아요', options: [{ value: 10, label: '10배' }, { value: 30, label: '30배' }, { value: 0, label: '없음' }] },
    { key: 'backHigh', label: '백스트레이트', help: 'A-2-3-4-5', options: [{ value: 'off', label: '가장 낮음' }, { value: 'on', label: '마운틴 다음' }] },
    { key: 'suitTie', label: '같으면 무늬로', help: '♠ > ◆ > ♥ > ♣ (끄면 나눠 가져요)', options: onOff },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: HoldemSettings = { ...HOLDEM_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: HoldemState = {
      game: 'holdem', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], button: '', sb: '', bb: '',
      hands: {}, board: [], deck: [], folded: {}, bets: {}, inPot: {}, pot: 0, curBet: 0, raised: {}, acted: [], turn: '', last: null,
      shown: {}, winners: [], ranking: [], payout: {}, lastWinner: '', proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type !== 'bet') return { error: '모르는 행동이에요' };
    if (st.phase !== 'bet') return { error: '지금은 걸 때가 아니에요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    return doBet(st, seat, a.kind, ctx.now);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    const actor = st.turn;
    const a = autoOf(ctx, actor);
    if (a.auto && now >= st.npcAt) {
      const base = a.npc ? st : markProxy(st, actor, now);
      return npcAct(base, actor, a.level, now);
    }
    // 시간이 다 되면: 맞출 돈이 없으면 체크, 있으면 폴드
    if (now >= st.deadline) {
      const toCall = st.curBet - (st.bets[actor] ?? 0);
      const r = doBet(st, actor, toCall > 0 ? 'fold' : 'check', now);
      return 'error' in r ? null : r;
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, deck, ...rest } = st;
    // 판이 끝나면 끝까지 남은 사람 카드를 공개한다 (폴드한 사람은 안 보인다)
    const open = st.phase === 'result' || st.phase === 'final';
    const revealed = open && alive(st).length > 1 ? Object.fromEntries(alive(st).map((x) => [x, hands[x] ?? []])) : undefined;
    return { ...rest, deckCount: deck.length, ...(revealed ? { hands: revealed } : {}) };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || st.phase !== 'bet') return null;
    return { round: st.round, hand: h };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<HoldemState>;
    const s: HoldemSettings = { ...HOLDEM_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = ([3, 5, 10].includes(Number(s.rounds)) ? Number(s.rounds) : HOLDEM_DEFAULTS.rounds) as HoldemSettings['rounds'];
    s.blind = (Number(s.blind) || HOLDEM_DEFAULTS.blind) as HoldemSettings['blind'];
    s.time = (Number(s.time) || HOLDEM_DEFAULTS.time) as HoldemSettings['time'];
    s.raises = (Number(s.raises) === 1 ? 1 : 2) as HoldemSettings['raises'];
    s.cap = ([0, 10, 30].includes(Number(s.cap)) ? Number(s.cap) : HOLDEM_DEFAULTS.cap) as HoldemSettings['cap'];
    if (s.backHigh !== 'on') s.backHigh = 'off';
    if (s.suitTie !== 'on') s.suitTie = 'off';
    const participants = r.participants ?? [];
    const hands = Object.fromEntries(participants.map((x) => [x, [...(r.hands?.[x] ?? [])]]));
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const shown: HoldemState['shown'] = {};
    for (const [k, v] of Object.entries(r.shown ?? {})) shown[k] = { name: v?.name ?? '', cat: v?.cat ?? 0, best: [...(v?.best ?? [])] };
    const l = r.last;
    return {
      game: 'holdem',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      button: r.button ?? '',
      sb: r.sb ?? '',
      bb: r.bb ?? '',
      hands,
      board: [...(r.board ?? [])],
      deck: r.deck ?? [],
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
