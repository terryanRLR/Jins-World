// 인디언 포커 (오빠 요청 2026-12-21, 확장안 3-2): 카드 한 장을 이마에 붙인다 — 내 카드만 안 보이고 남의 것은 보인다.
// 모두 기본 판돈을 내고 한 장씩 받은 뒤 한 바퀴 건다. 끝까지 남은 사람 중 숫자가 가장 높은 사람이 판돈을 가져간다.
// 바닐라 = 52장 (A 가 가장 높음, 무늬는 상관없음), 기본 판돈 10, 체크 · 콜 · 레이즈(두 배) · 하프 · 폴드,
// 한 사람 두 번까지 올림, 상한 기본 판돈 10배, 같으면 나눔. 판마다 말하는 사람이 한 자리씩 돈다.
// 숨은 정보: 「내 카드」. 그래서 privateView 가 「나 빼고 모두의 카드」를 준다 (확장안 3-1). 폰 하나 모드는 안 된다.
// 배틀칩은 가짜 돈이라 올인이 없다: 모자라면 가족 대출 500.
import { type Card, FULL_52, rankOf } from './cards';
import { rngInt, rngNext, shuffle } from './rng';
import { npcBet } from './pokerMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface IndianSettings {
  rounds: 5 | 10 | 20;
  ante: 10 | 20 | 50;
  time: 15 | 20 | 30;
  /** 카드: 52장 (A 가 가장 높음) · A~10 만 40장 (A = 1 이 가장 낮음) */
  deck: 'full' | 'ten';
  raises: 1 | 2;
  /** 한 바퀴 상한: 기본 판돈의 몇 배 (0 = 없음) */
  cap: 0 | 10 | 30;
  /** 가장 높은 카드(52장이면 A, 40장이면 10)를 들고 폴드하면 기본 판돈 × 5 벌금을 이긴 사람에게 */
  penalty: OnOff;
}

export const INDIAN_DEFAULTS: IndianSettings = { rounds: 10, ante: 10, time: 20, deck: 'full', raises: 2, cap: 10, penalty: 'off' };
export const MAX_INDIAN = 8;
export const RESULT_MS = 6_000;
export const PENALTY_X = 5;

export type IndianBet = 'check' | 'call' | 'raise' | 'half' | 'fold';

export interface IndianState extends BaseState {
  game: 'indian';
  s: IndianSettings;
  round: number;
  phase: 'wait' | 'bet' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 이번 판에 먼저 말하는 사람 */
  starter: string;
  /** 각자 이마의 카드 (숨은 정보: 본인에게만 숨긴다) */
  cards: Record<string, Card>;
  folded: Record<string, boolean>;
  bets: Record<string, number>;
  pot: number;
  curBet: number;
  raised: Record<string, number>;
  acted: string[];
  turn: string;
  last: { seat: string; kind: IndianBet; amount: number; at: number } | null;
  winners: string[];
  payout: Record<string, number>;
  /** 가장 높은 카드를 들고 폴드해서 벌금을 낸 사람 */
  fined: string[];
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type IndianAction = { type: 'bet'; kind: IndianBet };

export const alive = (st: Pick<IndianState, 'participants' | 'folded'>) => st.participants.filter((x) => !st.folded[x]);

/** 카드 숫자 값: 52장이면 2 … K = 13, A = 14. 40장(A~10)이면 A = 1 … 10 */
export const cardValue = (c: Card, deck: IndianSettings['deck']) => (deck === 'ten' ? rankOf(c) + 1 : rankOf(c) === 0 ? 14 : rankOf(c) + 1);
export const deckOf = (deck: IndianSettings['deck']): Card[] => (deck === 'ten' ? FULL_52.filter((c) => rankOf(c) <= 9) : [...FULL_52]);
export const topValue = (deck: IndianSettings['deck']) => (deck === 'ten' ? 10 : 14);

// ── 작은 도우미 ──
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}

function ensureBank(st: IndianState, ctx: Ctx, seat: string): IndianState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

/** 내 배틀칩에서 뺀다 (모자라면 가족 대출). toPot 이면 판돈에, 이번 바퀴 건 돈에도 더한다 */
function pay(st: IndianState, seat: string, amount: number, now: number, toPot = true): IndianState {
  if (amount <= 0) return st;
  const bank = { ...st.bank };
  let log = st.log;
  let b = bank[seat] ?? { n: 0, debt: 0 };
  while (b.n < amount) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    log = pushLog(log, { at: now, kind: 'loan', seats: [seat], n: LOAN });
  }
  bank[seat] = { ...b, n: b.n - amount };
  if (!toPot) return { ...st, bank, log };
  return { ...st, bank, log, pot: st.pot + amount, bets: { ...st.bets, [seat]: (st.bets[seat] ?? 0) + amount } };
}

function thinkAt(st: IndianState, now: number, lo = 900, hi = 2200): IndianState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

function nextAlive(st: IndianState, seat: string): string {
  const ring = st.participants;
  const i = ring.indexOf(seat);
  for (let k = 1; k <= ring.length; k++) {
    const x = ring[(i + k) % ring.length];
    if (!st.folded[x]) return x;
  }
  return seat;
}

export function raiseTo(st: Pick<IndianState, 's' | 'curBet' | 'pot' | 'bets'>, seat: string, kind: 'raise' | 'half'): number {
  const a = st.s.ante;
  const toCall = st.curBet - (st.bets[seat] ?? 0);
  let to = kind === 'raise'
    ? (st.curBet === 0 ? a : Math.max(st.curBet * 2, st.curBet + a))
    : st.curBet + Math.max(a, Math.ceil((st.pot + toCall) / 2));
  if (st.s.cap > 0) to = Math.min(to, a * st.s.cap);
  return to;
}

// ── 판 시작 · 끝 ──
function startRound(st0: IndianState, ctx: Ctx): IndianState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_INDIAN);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const sh = shuffle(deckOf(st.s.deck), st.rng);
  const cards: Record<string, Card> = {};
  participants.forEach((x, i) => { cards[x] = sh.items[i]; });
  const round = st.round + 1;
  const starter = participants[(round - 1) % participants.length];
  st = {
    ...st, round, phase: 'bet', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, starter, cards, folded: {}, bets: {}, pot: 0, curBet: 0, raised: {}, acted: [], turn: starter, last: null,
    winners: [], payout: {}, fined: [], proxy: {}, rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  for (const x of participants) st = pay(st, x, st.s.ante, ctx.now);
  return thinkAt({ ...st, bets: {} }, ctx.now);
}

function finishHand(st0: IndianState, now: number): IndianState {
  let st = st0;
  const live = alive(st);
  const v = (x: string) => cardValue(st.cards[x], st.s.deck);
  const best = Math.max(...live.map(v));
  const winners = live.filter((x) => v(x) === best);
  const payout: Record<string, number> = {};
  for (const x of st.participants) payout[x] = 0;
  // 벌금: 가장 높은 카드를 들고 폴드한 사람이 이긴 사람에게
  let fined: string[] = [];
  let fine = 0;
  if (st.s.penalty === 'on') {
    fined = st.participants.filter((x) => st.folded[x] && v(x) === topValue(st.s.deck));
    for (const x of fined) {
      st = pay(st, x, st.s.ante * PENALTY_X, now, false);
      payout[x] -= st.s.ante * PENALTY_X;
      fine += st.s.ante * PENALTY_X;
    }
  }
  const total = st.pot + fine;
  const share = Math.floor(total / winners.length);
  let rest = total - share * winners.length;
  const bank = { ...st.bank };
  for (const w of st.participants.filter((x) => winners.includes(x))) {
    const get = share + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
    bank[w] = { ...bank[w], n: (bank[w]?.n ?? 0) + get };
    payout[w] += get;
  }
  let log = st.log;
  for (const x of fined) log = pushLog(log, { at: now, kind: 'ifine', seats: [x], n: st.s.ante * PENALTY_X });
  log = pushLog(log, { at: now, kind: 'iwin', seats: winners, n: total });
  return { ...st, bank, phase: 'result', phaseAt: now, deadline: 0, turn: '', winners, payout: addPaid(st0, payout), fined, log };
}

/** payout 에 각자 판에 낸 돈을 빼서 「이번 판 얼마 벌었나」로 */
function addPaid(st: IndianState, payout: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of st.participants) out[x] = (payout[x] ?? 0) - st.s.ante - (st.bets[x] ?? 0);
  return out;
}

function roundDone(st: IndianState): boolean {
  return alive(st).every((x) => st.acted.includes(x) && (st.bets[x] ?? 0) === st.curBet);
}

function afterBet(st: IndianState, seat: string, now: number): IndianState {
  if (alive(st).length === 1 || roundDone(st)) return finishHand(st, now);
  return thinkAt({ ...st, turn: nextAlive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function doBet(st: IndianState, seat: string, kind: IndianBet, now: number): IndianState | { error: string } {
  const mine = st.bets[seat] ?? 0;
  const toCall = st.curBet - mine;
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises;
  let next: IndianState = st;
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
      next = pay(st, seat, amount, now);
      break;
    case 'raise':
    case 'half': {
      if (!canRaise) return { error: '이번 판에는 더 못 올려요' };
      const to = raiseTo(st, seat, kind);
      if (to <= st.curBet) return { error: '상한이라 더 못 올려요' };
      amount = to - mine;
      next = { ...pay(st, seat, amount, now), curBet: to };
      next = { ...next, raised: { ...next.raised, [seat]: (next.raised[seat] ?? 0) + 1 } };
      break;
    }
    default:
      return { error: '모르는 행동이에요' };
  }
  const up = kind === 'raise' || kind === 'half';
  next = { ...next, acted: up ? [seat] : [...next.acted.filter((x) => x !== seat), seat], last: { seat, kind, amount, at: now } };
  return afterBet(next, seat, now);
}

// ── NPC ──
/**
 * 남의 카드는 다 보이고 내 카드만 모른다: 아직 안 보인 카드 중 하나가 내 카드라 치고, 끝까지 남은 사람 모두를 이길 확률 (같으면 반).
 * 이건 정확히 셀 수 있다.
 */
export function seenEquity(st: Pick<IndianState, 'participants' | 'folded' | 'cards' | 's'>, seat: string): number {
  const others = st.participants.filter((x) => x !== seat);
  const seen = new Set(others.map((x) => st.cards[x]));
  const pool = deckOf(st.s.deck).filter((c) => !seen.has(c));
  const rivals = others.filter((x) => !st.folded[x]).map((x) => cardValue(st.cards[x], st.s.deck));
  if (rivals.length === 0) return 1;
  const top = Math.max(...rivals);
  const ties = rivals.filter((v) => v === top).length;
  let win = 0;
  for (const c of pool) {
    const v = cardValue(c, st.s.deck);
    if (v > top) win += 1;
    else if (v === top) win += 1 / (ties + 1);
  }
  return win / pool.length;
}

function npcAct(st: IndianState, seat: string, level: NpcLevel, now: number): IndianState {
  let eq = seenEquity(st, seat);
  let rng = st.rng;
  if (level === 'easy') {
    // 쉬움: 남의 카드를 잘 못 읽는다 (어림이 크게 흔들린다)
    const r = rngNext(rng);
    rng = r.state;
    eq = Math.min(1, Math.max(0, eq + (r.value - 0.5) * 0.8));
  } else if (level === 'hard') {
    // 어려움: 남이 올렸으면 「그 사람 눈에 내 카드가 낮아 보이나 보다」 하고 낮춰 잡는다
    const ups = Object.entries(st.raised).filter(([x, n]) => x !== seat && n > 0 && !st.folded[x]).reduce((a, [, n]) => a + n, 0);
    eq *= Math.pow(0.8, ups);
  }
  const toCall = st.curBet - (st.bets[seat] ?? 0);
  const canRaise = (st.raised[seat] ?? 0) < st.s.raises && raiseTo(st, seat, 'raise') > st.curBet;
  const d = npcBet({
    equity: eq, toCall, pot: st.pot, canRaise, open: toCall === 0,
    cat: eq >= 0.7 ? 2 : eq >= 0.45 ? 1 : 0, last: true,
  }, level === 'easy' ? 'normal' : level, rng);
  let kind: IndianBet = d.kind === 'die' ? 'fold' : d.kind === 'bbing' || d.kind === 'ddadang' ? 'raise' : d.kind === 'half' ? 'half' : d.kind;
  if ((kind === 'raise' || kind === 'half') && !canRaise) kind = toCall > 0 ? 'call' : 'check';
  if (kind === 'fold' && toCall === 0) kind = 'check';
  const r = doBet({ ...st, rng: d.rng }, seat, kind, now);
  if ('error' in r) {
    const r2 = doBet({ ...st, rng: d.rng }, seat, toCall > 0 ? 'call' : 'check', now);
    return 'error' in r2 ? st : r2;
  }
  return r;
}

function markProxy(st: IndianState, seat: string, now: number): IndianState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
export const indian: GameRules<IndianState, IndianAction, Partial<IndianSettings>> = {
  id: 'indian',
  title: '인디언 포커',
  rulesVersion: 1,
  defaultSettings: INDIAN_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [10, 5, 20].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'ante', label: '기본 판돈', help: '판마다 모두 내요', options: [10, 20, 50].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'time', label: '제한시간', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'deck', label: '카드', options: [{ value: 'full', label: '52장 (A 가 가장 높음)' }, { value: 'ten', label: 'A~10 만 (A = 1)' }] },
    { key: 'raises', label: '한 사람 올리기', options: [{ value: 2, label: '두 번' }, { value: 1, label: '한 번' }] },
    { key: 'cap', label: '상한', help: '한 판에 거는 돈이 기본 판돈의 이 배를 넘지 않아요', options: [{ value: 10, label: '10배' }, { value: 30, label: '30배' }, { value: 0, label: '없음' }] },
    { key: 'penalty', label: '가장 높은 카드 폴드 벌금', help: `가장 높은 카드를 들고 폴드하면 기본 판돈 × ${PENALTY_X} 를 이긴 사람에게`, options: [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: IndianSettings = { ...INDIAN_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: IndianState = {
      game: 'indian', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], starter: '', cards: {},
      folded: {}, bets: {}, pot: 0, curBet: 0, raised: {}, acted: [], turn: '', last: null, winners: [], payout: {}, fined: [],
      proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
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
    if (now >= st.deadline) {
      const toCall = st.curBet - (st.bets[actor] ?? 0);
      const r = doBet(st, actor, toCall > 0 ? 'fold' : 'check', now);
      return 'error' in r ? null : r;
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, cards, ...rest } = st;
    // 걸고 있는 동안에는 카드를 아무도 「공개 상태」로 받지 않는다 (각자 privateView 로 남의 카드만)
    return st.phase === 'result' || st.phase === 'final' ? { ...rest, cards } : rest;
  },

  privateView(st, seat) {
    if (st.phase !== 'bet') return null;
    const others = Object.fromEntries(st.participants.filter((x) => x !== seat).map((x) => [x, st.cards[x]]));
    return { round: st.round, others };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<IndianState>;
    const s: IndianSettings = { ...INDIAN_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = ([5, 10, 20].includes(Number(s.rounds)) ? Number(s.rounds) : INDIAN_DEFAULTS.rounds) as IndianSettings['rounds'];
    s.ante = (Number(s.ante) || INDIAN_DEFAULTS.ante) as IndianSettings['ante'];
    s.time = (Number(s.time) || INDIAN_DEFAULTS.time) as IndianSettings['time'];
    s.raises = (Number(s.raises) === 1 ? 1 : 2) as IndianSettings['raises'];
    s.cap = ([0, 10, 30].includes(Number(s.cap)) ? Number(s.cap) : INDIAN_DEFAULTS.cap) as IndianSettings['cap'];
    if (s.deck !== 'ten') s.deck = 'full';
    if (s.penalty !== 'on') s.penalty = 'off';
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const l = r.last;
    return {
      game: 'indian',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      starter: r.starter ?? '',
      cards: r.cards ?? {},
      folded: r.folded ?? {},
      bets: r.bets ?? {},
      pot: r.pot ?? 0,
      curBet: r.curBet ?? 0,
      raised: r.raised ?? {},
      acted: r.acted ?? [],
      turn: r.turn ?? '',
      last: l ? { seat: l.seat ?? '', kind: l.kind ?? 'check', amount: l.amount ?? 0, at: l.at ?? 0 } : null,
      winners: r.winners ?? [],
      payout: r.payout ?? {},
      fined: r.fined ?? [],
      proxy: r.proxy ?? {},
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
