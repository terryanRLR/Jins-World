// 거짓말 카드 (확장안 3-2): 52장을 다 나누고, A → 2 → … → K → A 순서로 그 숫자를 1~4장 엎어서 낸다.
// 진짜든 거짓이든 「7 두 장」처럼 말한다. 누구든 「거짓말!」을 외치면 뒤집어서 틀린 쪽이 쌓인 카드를 다 가져간다.
// 손패를 먼저 다 내고 안 잡히면 이긴다.
// 바닐라 = 52장, 20초, 거짓말! 받는 시간 5초, 모두 외칠 수 있음, 1판, 남은 카드 1장당 배틀칩 10 을 1등에게 (설계안 7-6).
// 스위치: 누가 외치나(다음 사람만) · 조커 두 장 만능 · 받는 시간 · 판 수 · 1장당.
// 숨은 정보: 손패 · 더미 카드는 공개하지 않는다. 「거짓말!」로 뒤집힌 카드만 공개.
import { type Card, BW_JOKER, COLOR_JOKER, FULL_52 } from './cards';
import { rngInt, shuffle } from './rng';
import { MAX_PLAY, allTrue, isTrue, npcCall, npcPlay, type CallView } from './liarMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface LiarSettings {
  time: 15 | 20 | 30;
  /** 거짓말! 받는 시간 (초) */
  callTime: 3 | 5 | 8;
  /** 누가 외치나: all = 모두 · next = 다음 사람만 (룰 카드) */
  callers: 'all' | 'next';
  /** 조커 두 장을 넣고 만능으로 */
  jokers: OnOff;
  perCard: 5 | 10 | 20;
  rounds: 1 | 3 | 5;
}

export const LIAR_DEFAULTS: LiarSettings = { time: 20, callTime: 5, callers: 'all', jokers: 'off', perCard: 10, rounds: 1 };

export const RESULT_MS = 6_000;
/** 거짓말! 뒤집은 카드를 보여 주는 시간 (다음 사람 NPC 가 이만큼 기다린다) */
export const REVEAL_MS = 2_500;
/** 혹시 끝나지 않는 판을 막는 낸 횟수 상한 */
export const MAX_PLAYS = 2_000;

export const RANK_NAME = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export interface Claim { seat: string; rank: number; n: number; at: number }
export interface Reveal { caller: string; seat: string; rank: number; cards: Card[]; lie: boolean; taker: string; n: number; at: number }

export interface LiarState extends BaseState {
  game: 'liar';
  s: LiarSettings;
  round: number;
  phase: 'wait' | 'play' | 'call' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 손패 (숨은 정보) */
  hands: Record<string, Card[]>;
  /** 엎어 쌓인 카드 (숨은 정보). pileBy 는 장마다 낸 사람 */
  pile: Card[];
  pileBy: string[];
  /** 지금 말할 숫자 0 = A … 12 = K */
  rank: number;
  turn: string;
  /** 방금 낸 것 (공개: 누가 · 무슨 숫자 · 몇 장) */
  claim: Claim | null;
  /** 지금 더미에 쌓인 말들 (공개: 모두 들었다). 거짓말! 로 누가 가져가면 비운다 */
  pileClaims: Claim[];
  /** 자리별로 마지막으로 더미를 가져간 뒤 말한 숫자들 (공개) */
  said: Record<string, number[]>;
  /** 거짓말! 받는 마감 */
  callEnd: number;
  /** 이번에 안 외치기로 한 사람 */
  passed: string[];
  /** NPC 가 거짓말! 을 누를 시각 (숨은 정보) */
  callNpc: Record<string, number>;
  /** 마지막으로 뒤집은 것 (공개) */
  reveal: Reveal | null;
  plays: number;
  winners: string[];
  ranking: string[];
  payout: Record<string, number>;
  lastLoser: string;
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type LiarAction =
  | { type: 'play'; cards: Card[] }
  | { type: 'call' }
  | { type: 'pass' };

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

export function nextOf(st: Pick<LiarState, 'participants'>, seat: string, k = 1): string {
  const ring = st.participants;
  const i = ring.indexOf(seat);
  return i < 0 ? seat : ring[(i + k) % ring.length];
}

/** 이번에 거짓말! 을 외칠 수 있는 사람 */
export function callersOf(st: Pick<LiarState, 'participants' | 'claim' | 's'>): string[] {
  if (!st.claim) return [];
  if (st.s.callers === 'next') return [nextOf(st, st.claim.seat)];
  return st.participants.filter((x) => x !== st.claim!.seat);
}

function ensureBank(st: LiarState, ctx: Ctx, seat: string): LiarState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function pay(st: LiarState, from: string, to: string, amount: number, now: number): LiarState {
  if (amount <= 0) return st;
  const bank = { ...st.bank };
  let log = st.log;
  let b = bank[from] ?? { n: 0, debt: 0 };
  while (b.n < amount) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    log = pushLog(log, { at: now, kind: 'loan', seats: [from], n: LOAN });
  }
  bank[from] = { ...b, n: b.n - amount };
  const w = bank[to] ?? { n: 0, debt: 0 };
  bank[to] = { ...w, n: w.n + amount };
  return { ...st, bank, log };
}

function thinkAt(st: LiarState, now: number, lo = 1000, hi = 2200): LiarState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

const deckOf = (s: LiarSettings): Card[] => (s.jokers === 'on' ? [...FULL_52, BW_JOKER, COLOR_JOKER] : [...FULL_52]);

// ── 판 시작 · 끝 ──
function startRound(st0: LiarState, ctx: Ctx): LiarState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  // 첫 판은 방장 다음 사람부터, 다음 판은 지난 판 꼴찌부터
  const first = st.round === 0
    ? participants[1 % participants.length]
    : participants.includes(st.lastLoser) ? st.lastLoser : participants[0];
  const sh = shuffle(deckOf(st.s), st.rng);
  const fi = participants.indexOf(first);
  const order = [...participants.slice(fi), ...participants.slice(0, fi)];
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  sh.items.forEach((c, i) => hands[order[i % order.length]].push(c));
  for (const x of participants) hands[x].sort((a, b) => (a % 13) - (b % 13) || a - b);
  const round = st.round + 1;
  return thinkAt({
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, hands, pile: [], pileBy: [], pileClaims: [], said: {}, rank: 0, turn: first, claim: null, callEnd: 0, passed: [], callNpc: {},
    reveal: null, plays: 0, winners: [], ranking: [], payout: {}, proxy: {},
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  }, ctx.now);
}

function endRound(st0: LiarState, winner: string, now: number): LiarState {
  let st = st0;
  const payout: Record<string, number> = {};
  let gain = 0;
  for (const x of st.participants) {
    if (x === winner) continue;
    const amount = st.s.perCard * (st.hands[x]?.length ?? 0);
    st = pay(st, x, winner, amount, now);
    payout[x] = -amount;
    gain += amount;
  }
  payout[winner] = gain;
  const rest = st.participants.filter((x) => x !== winner).sort((a, b) => (st.hands[a]?.length ?? 0) - (st.hands[b]?.length ?? 0));
  const ranking = [winner, ...rest];
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, callEnd: 0, passed: [], callNpc: {},
    winners: [winner], ranking, payout, lastLoser: ranking[ranking.length - 1],
    log: pushLog(st.log, { at: now, kind: 'lwin', seats: [winner], n: gain }),
  };
}

/** 다음 사람 차례로 (숫자는 하나 올라간다) */
function nextTurn(st: LiarState, now: number): LiarState {
  const by = st.claim?.seat ?? st.turn;
  if (st.plays >= MAX_PLAYS) {
    const fewest = [...st.participants].sort((a, b) => (st.hands[a]?.length ?? 0) - (st.hands[b]?.length ?? 0))[0];
    return endRound(st, fewest, now);
  }
  // 방금 뒤집었으면 그 카드를 볼 시간을 더 준다
  const extra = st.reveal && st.reveal.at === now ? REVEAL_MS : 0;
  return thinkAt({
    ...st, phase: 'play', turn: nextOf(st, by), rank: ((st.claim?.rank ?? st.rank) + 1) % 13,
    callEnd: 0, passed: [], callNpc: {}, deadline: now + extra + st.s.time * 1000,
  }, now, 1000 + extra, 2200 + extra);
}

// ── 내기 · 외치기 ──
/** NPC 가 거짓말! 을 판단할 때 보는 것 (자기 손 · 자기가 넣은 카드 · 공개된 말만) */
export function npcView(st: LiarState, seat: string, level: NpcLevel = 'hard'): CallView {
  const c = st.claim!;
  const rank = c.rank;
  const mine = (st.hands[seat] ?? []).filter((x) => isTrue(x, rank)).length;
  const mineIdx = st.pileBy.map((b, i) => (b === seat ? i : -1)).filter((i) => i >= 0);
  const minePile = mineIdx.filter((i) => isTrue(st.pile[i], rank)).length;
  // 어려움은 더미에 먼저 쌓인 말을 기억한다: 남이 「7」이라고 넣은 카드는 낸 사람 손에 없다
  const earlier = st.pileClaims.slice(0, -1).filter((x) => x.seat !== seat && x.rank === rank).reduce((a, x) => a + x.n, 0);
  return {
    n: c.n,
    before: (st.hands[c.seat]?.length ?? 0) + c.n,
    last: (st.hands[c.seat]?.length ?? 0) === 0,
    ofRank: 4 + (st.s.jokers === 'on' ? 2 : 0),
    mine,
    minePile,
    pileOthers: level === 'hard' ? earlier : 0,
    again: level === 'hard' && (st.said[c.seat] ?? []).slice(0, -1).includes(rank),
  };
}

function openCall(st0: LiarState, ctx: Ctx): LiarState {
  let st = st0;
  let rng = st.rng;
  const callNpc: Record<string, number> = {};
  const passed: string[] = [];
  for (const x of callersOf(st)) {
    const info = ctx.seats.find((y) => y.id === x);
    const auto = !!info?.isNpc || (!!info && needsProxy(info)) || !info;
    if (!auto) continue;
    const lv = info?.isNpc ? levelOf(ctx, x) : 'normal';
    const d = npcCall(npcView(st, x, lv), lv, rng);
    rng = d.rng;
    if (d.ms > 0 && d.ms < st.s.callTime * 1000) callNpc[x] = ctx.now + d.ms;
    else passed.push(x);
  }
  st = { ...st, rng, callNpc, passed };
  return st;
}

function doPlay(st0: LiarState, seat: string, cards: Card[], ctx: Ctx): LiarState {
  const now = ctx.now;
  const hand = (st0.hands[seat] ?? []).filter((c) => !cards.includes(c));
  let st: LiarState = {
    ...st0,
    hands: { ...st0.hands, [seat]: hand },
    pile: [...st0.pile, ...cards],
    pileBy: [...st0.pileBy, ...cards.map(() => seat)],
    claim: { seat, rank: st0.rank, n: cards.length, at: now },
    pileClaims: [...st0.pileClaims, { seat, rank: st0.rank, n: cards.length, at: now }],
    said: { ...st0.said, [seat]: [...(st0.said[seat] ?? []), st0.rank] },
    phase: 'call', callEnd: now + st0.s.callTime * 1000, deadline: 0, plays: st0.plays + 1,
  };
  st = openCall(st, ctx);
  return closeIfDone(st, now);
}

/** 외칠 사람이 모두 안 외치기로 했으면 바로 넘어간다 */
function closeIfDone(st: LiarState, now: number): LiarState {
  if (st.phase !== 'call') return st;
  const open = callersOf(st).filter((x) => !st.passed.includes(x));
  if (open.length > 0) return st;
  return finishCall(st, now);
}

/** 아무도 안 외치고 끝났다 */
function finishCall(st: LiarState, now: number): LiarState {
  const c = st.claim!;
  if ((st.hands[c.seat]?.length ?? 0) === 0) return endRound(st, c.seat, now);
  return nextTurn(st, now);
}

function doCall(st0: LiarState, caller: string, now: number): LiarState {
  const c = st0.claim!;
  const cards = st0.pile.slice(-c.n);
  const lie = !allTrue(cards, c.rank);
  const taker = lie ? c.seat : caller;
  const n = st0.pile.length;
  let st: LiarState = {
    ...st0,
    hands: { ...st0.hands, [taker]: [...(st0.hands[taker] ?? []), ...st0.pile].sort((a, b) => (a % 13) - (b % 13) || a - b) },
    pile: [], pileBy: [], pileClaims: [], said: { ...st0.said, [taker]: [] },
    reveal: { caller, seat: c.seat, rank: c.rank, cards, lie, taker, n, at: now },
    log: pushLog(st0.log, { at: now, kind: 'lcall', seats: [caller, c.seat], n: lie ? 1 : 0 }),
  };
  st = { ...st, log: pushLog(st.log, { at: now, kind: 'ltake', seats: [taker], n }) };
  if (!lie && (st.hands[c.seat]?.length ?? 0) === 0) return endRound(st, c.seat, now);
  return nextTurn(st, now);
}

// ── NPC · 대리 ──
function npcTurn(st0: LiarState, seat: string, level: NpcLevel, ctx: Ctx): LiarState {
  const n = st0.participants.length;
  const d = npcPlay({ hand: st0.hands[seat] ?? [], rank: st0.rank, myNext: (st0.rank + n) % 13, players: n }, level, st0.rng);
  return doPlay({ ...st0, rng: d.rng }, seat, d.cards, ctx);
}

function markProxy(st: LiarState, seat: string, now: number): LiarState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const liar: GameRules<LiarState, LiarAction, Partial<LiarSettings>> = {
  id: 'liar',
  title: '거짓말 카드',
  rulesVersion: 1,
  defaultSettings: LIAR_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 3, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'time', label: '제한시간', options: [15, 20, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'callTime', label: '거짓말! 받는 시간', help: '카드를 낸 뒤 이 시간 안에 외쳐요', options: [3, 5, 8].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'callers', label: '누가 외치나', options: [{ value: 'all', label: '모두' }, { value: 'next', label: '다음 사람만' }] },
    { key: 'jokers', label: '조커 만능', help: '조커 두 장을 넣어요. 조커는 어떤 숫자로 내도 진짜예요', options: onOff },
    { key: 'perCard', label: '남은 카드 1장당', help: '판이 끝나면 1등에게 내요', options: [5, 10, 20].map((v) => ({ value: v, label: `🪙 ${v}` })) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: LiarSettings = { ...LIAR_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: LiarState = {
      game: 'liar', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {},
      pile: [], pileBy: [], pileClaims: [], said: {}, rank: 0, turn: '', claim: null, callEnd: 0, passed: [], callNpc: {}, reveal: null, plays: 0,
      winners: [], ranking: [], payout: {}, lastLoser: '', proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'call' || a?.type === 'pass') {
      if (st.phase !== 'call' || now > st.callEnd) return { error: '지금은 외칠 때가 아니에요' };
      if (!callersOf(st).includes(seat)) return { error: st.claim?.seat === seat ? '내가 낸 카드예요' : '다음 사람만 외칠 수 있어요' };
      if (st.passed.includes(seat)) return { error: '이번에는 안 외치기로 했어요' };
      if (a.type === 'pass') return closeIfDone({ ...st, passed: [...st.passed, seat] }, now);
      return doCall(st, seat, now);
    }
    if (st.phase !== 'play') return { error: '지금은 낼 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    if (a?.type !== 'play') return { error: '모르는 행동이에요' };
    const cards = (Array.isArray(a.cards) ? a.cards : []).map(Number);
    const hand = st.hands[seat] ?? [];
    if (cards.length === 0 || cards.length > MAX_PLAY) return { error: `1~${MAX_PLAY}장을 내요` };
    if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return { error: '내 손에 없는 카드예요' };
    return doPlay(st, seat, cards, ctx);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'call') {
      const due = Object.entries(st.callNpc).filter(([, t]) => t <= now).sort((a, b) => a[1] - b[1])[0];
      if (due && now <= st.callEnd) return doCall(st, due[0], now);
      if (now > st.callEnd) return finishCall(st, now);
      return null;
    }
    // 내기
    const actor = st.turn;
    const info = ctx.seats.find((x) => x.id === actor);
    const isNpc = !!info?.isNpc;
    const proxy = !isNpc && (!info || needsProxy(info));
    if ((isNpc || proxy) && now >= st.npcAt) {
      const base = proxy ? markProxy(st, actor, now) : st;
      return npcTurn(base, actor, isNpc ? levelOf(ctx, actor) : 'normal', ctx);
    }
    // 시간이 다 되면: 진짜 카드가 있으면 그것을, 없으면 한 장 (보통 NPC 처럼)
    if (now >= st.deadline) return npcTurn(st, actor, 'normal', ctx);
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, pile, pileBy: _by, callNpc: _c, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const x of st.participants) counts[x] = hands[x]?.length ?? 0;
    // 판이 끝나면 남은 손패를 모두 공개한다
    const open = st.phase === 'result' || st.phase === 'final';
    return { ...rest, counts, pileCount: pile.length, ...(open ? { hands } : {}) };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || (st.phase !== 'play' && st.phase !== 'call')) return null;
    return { round: st.round, hand: h };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<LiarState>;
    const s: LiarSettings = { ...LIAR_DEFAULTS, ...(r.s ?? {}) };
    s.time = (Number(s.time) || LIAR_DEFAULTS.time) as LiarSettings['time'];
    s.callTime = (Number(s.callTime) || LIAR_DEFAULTS.callTime) as LiarSettings['callTime'];
    s.perCard = (Number(s.perCard) || LIAR_DEFAULTS.perCard) as LiarSettings['perCard'];
    s.rounds = (Number(s.rounds) || LIAR_DEFAULTS.rounds) as LiarSettings['rounds'];
    if (s.callers !== 'next') s.callers = 'all';
    if (s.jokers !== 'on') s.jokers = 'off';
    const participants = r.participants ?? [];
    const hands: Record<string, Card[]> = {};
    for (const seat of participants) hands[seat] = [...(r.hands?.[seat] ?? [])];
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const rv = r.reveal;
    return {
      game: 'liar',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands,
      pile: r.pile ?? [],
      pileBy: r.pileBy ?? [],
      rank: r.rank ?? 0,
      turn: r.turn ?? '',
      claim: r.claim ? { seat: r.claim.seat ?? '', rank: r.claim.rank ?? 0, n: r.claim.n ?? 0, at: r.claim.at ?? 0 } : null,
      said: Object.fromEntries(participants.map((x) => [x, [...(r.said?.[x] ?? [])]])),
      pileClaims: (r.pileClaims ?? []).map((x) => ({ seat: x?.seat ?? '', rank: x?.rank ?? 0, n: x?.n ?? 0, at: x?.at ?? 0 })),
      callEnd: r.callEnd ?? 0,
      passed: r.passed ?? [],
      callNpc: r.callNpc ?? {},
      reveal: rv ? { caller: rv.caller ?? '', seat: rv.seat ?? '', rank: rv.rank ?? 0, cards: rv.cards ?? [], lie: !!rv.lie, taker: rv.taker ?? '', n: rv.n ?? 0, at: rv.at ?? 0 } : null,
      plays: r.plays ?? 0,
      winners: r.winners ?? [],
      ranking: r.ranking ?? [],
      payout: r.payout ?? {},
      lastLoser: r.lastLoser ?? '',
      proxy: r.proxy ?? {},
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
