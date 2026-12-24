// 세븐 · 7 늘어놓기 (확장안 3-2 표): 카드를 다 나누고, 7 넷을 판에 놓고, 모양마다 7부터 위아래로 이어서 낸다.
// 낼 카드가 없으면 패스 (일부러 패스해도 된다). 패스는 3번까지, 그다음에도 못 내면 빠지고 손패를 판에 놓는다.
// 손패를 먼저 다 낸 사람부터 순위. 배틀칩은 순위가 위인 사람에게 한 사람마다 낸다 (바닐라 10).
// 숨은 정보: 손패. 판 · 손패 장수 · 패스 횟수 · 빠진 사람은 공개.
import { type Card, FULL_52, cardOf, rankOf, suitOf } from './cards';
import { type Hinder, fixHinder, hinderSwitch } from './hinder';
import { rngInt, shuffle } from './rng';
import { SEVEN, canPlay, npcPlay } from './sevensMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export interface SevensSettings {
  rounds: 1 | 3 | 5;
  time: 15 | 20 | 30;
  /** 패스할 수 있는 횟수 (0 = 끝없이, 1 은 룰 카드) */
  passes: 1 | 3 | 5 | 0;
  /** 순위 하나 차이마다 내는 배틀칩 */
  perRank: 5 | 10 | 20;
  /** 상대 방해: 끄면 낼 수 있을 때 일부러 패스하지 못한다 */
  hinder: Hinder;
}

export const SEVENS_DEFAULTS: SevensSettings = { rounds: 1, time: 20, passes: 3, perRank: 10, hinder: 'on' };
export const MAX_PLAYERS = 8;
export const RESULT_MS = 7_000;
/** 7 넷 중 맨 처음 차례를 정하는 카드: ♦7 */
export const FIRST_CARD = cardOf(2, SEVEN);

export interface SevensState extends BaseState {
  game: 'sevens';
  s: SevensSettings;
  round: number;
  phase: 'wait' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 손패 (숨은 정보) */
  hands: Record<string, Card[]>;
  /** 판에 놓인 카드 (공개) */
  board: Card[];
  turn: string;
  /** 쓴 패스 수 (공개) */
  passes: Record<string, number>;
  /** 손패를 다 낸 순서 · 빠진 순서 (공개) */
  done: string[];
  out: string[];
  last: { seat: string; card: Card | null; at: number } | null;
  plays: number;
  ranking: string[];
  payout: Record<string, number>;
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type SevensAction = { type: 'play'; card: Card } | { type: 'pass' };

// ── 작은 도우미 ──
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}

/** 아직 하는 사람 (다 내지도 빠지지도 않은) */
export const active = (st: Pick<SevensState, 'participants' | 'done' | 'out'>) => st.participants.filter((x) => !st.done.includes(x) && !st.out.includes(x));
export const passLeft = (st: Pick<SevensState, 's' | 'passes'>, seat: string) => (st.s.passes === 0 ? 99 : st.s.passes - (st.passes[seat] ?? 0));

function ensureBank(st: SevensState, ctx: Ctx, seat: string): SevensState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function pay(st: SevensState, from: string, to: string, amount: number, now: number): SevensState {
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

function thinkAt(st: SevensState, now: number, lo = 800, hi = 1800): SevensState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

const sortHand = (h: Card[]) => [...h].sort((a, b) => suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b));

// ── 판 시작 · 끝 ──
function startRound(st0: SevensState, ctx: Ctx): SevensState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const sh = shuffle([...FULL_52], st.rng);
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  sh.items.forEach((c, i) => hands[participants[i % participants.length]].push(c));
  // 7 넷은 판에 놓는다. ♦7 을 가졌던 사람부터
  const sevens = [0, 1, 2, 3].map((s) => cardOf(s, SEVEN));
  const first = participants.find((x) => hands[x].includes(FIRST_CARD)) ?? participants[0];
  for (const x of participants) hands[x] = sortHand(hands[x].filter((c) => !sevens.includes(c)));
  const round = st.round + 1;
  st = {
    ...st, round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, hands, board: sevens, turn: first, passes: {}, done: [], out: [], last: null, plays: 0, ranking: [], payout: {}, proxy: {},
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  // 7만 받아서 손이 빈 사람은 바로 다 낸 것으로
  for (const x of participants) if (st.hands[x].length === 0) st = { ...st, done: [...st.done, x] };
  return thinkAt(advanceIfStuck(st, ctx.now), ctx.now);
}

function endRound(st0: SevensState, now: number): SevensState {
  let st = st0;
  const rest = active(st);
  // 순위: 다 낸 순서 → 아직 남은 사람(손패 적은 순) → 빠진 사람(늦게 빠진 사람이 위)
  const ranking = [...st.done, ...rest.sort((a, b) => (st.hands[a]?.length ?? 0) - (st.hands[b]?.length ?? 0)), ...[...st.out].reverse()];
  const payout: Record<string, number> = Object.fromEntries(ranking.map((x) => [x, 0]));
  for (let i = 0; i < ranking.length; i++) {
    for (let j = i + 1; j < ranking.length; j++) {
      st = pay(st, ranking[j], ranking[i], st.s.perRank, now);
      payout[ranking[j]] -= st.s.perRank;
      payout[ranking[i]] += st.s.perRank;
    }
  }
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, ranking, payout,
    log: pushLog(st.log, { at: now, kind: 'swin', seats: [ranking[0]], n: payout[ranking[0]] }),
  };
}

/** 다음 사람 (아직 하는 사람 중) */
function nextActive(st: SevensState, seat: string): string {
  const ring = st.participants;
  const i = ring.indexOf(seat);
  for (let k = 1; k <= ring.length; k++) {
    const x = ring[(i + k) % ring.length];
    if (!st.done.includes(x) && !st.out.includes(x)) return x;
  }
  return seat;
}

/** 한 사람만 남으면 끝. 지금 차례인 사람이 이미 끝났으면 다음 사람으로 */
function advanceIfStuck(st: SevensState, now: number): SevensState {
  if (active(st).length <= 1) return endRound(st, now);
  if (!active(st).includes(st.turn)) return { ...st, turn: nextActive(st, st.turn) };
  return st;
}

function nextTurn(st: SevensState, seat: string, now: number): SevensState {
  if (active(st).length <= 1) return endRound(st, now);
  return thinkAt({ ...st, turn: nextActive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function doPlay(st0: SevensState, seat: string, card: Card, now: number): SevensState {
  const hand = (st0.hands[seat] ?? []).filter((c) => c !== card);
  let st: SevensState = {
    ...st0, hands: { ...st0.hands, [seat]: hand }, board: [...st0.board, card], last: { seat, card, at: now }, plays: st0.plays + 1,
  };
  if (hand.length === 0) {
    st = { ...st, done: [...st.done, seat], log: pushLog(st.log, { at: now, kind: 'sout', seats: [seat], n: st.done.length + 1 }) };
  }
  return nextTurn(st, seat, now);
}

function doPass(st0: SevensState, seat: string, now: number): SevensState {
  const used = (st0.passes[seat] ?? 0) + 1;
  let st: SevensState = { ...st0, passes: { ...st0.passes, [seat]: used }, last: { seat, card: null, at: now } };
  if (st.s.passes !== 0 && used > st.s.passes) {
    // 패스를 다 썼는데 또 패스: 빠지고 손패를 판에 놓는다 (줄이 닿으면 이어진다)
    st = {
      ...st, out: [...st.out, seat], board: [...st.board, ...(st.hands[seat] ?? [])], hands: { ...st.hands, [seat]: [] },
      log: pushLog(st.log, { at: now, kind: 'sbust', seats: [seat] }),
    };
  }
  return nextTurn(st, seat, now);
}

function markProxy(st: SevensState, seat: string, now: number): SevensState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
export const sevens: GameRules<SevensState, SevensAction, Partial<SevensSettings>> = {
  id: 'sevens',
  title: '세븐',
  rulesVersion: 2,
  defaultSettings: SEVENS_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 3, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'time', label: '제한시간', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'passes', label: '패스', help: '이만큼 패스하고도 또 못 내면 빠져요', options: [{ value: 3, label: '3번까지' }, { value: 5, label: '5번까지' }, { value: 0, label: '끝없이' }] },
    hinderSwitch('끄면 낼 카드가 있을 때는 꼭 내야 해요. 일부러 패스해서 길을 막지 못해요'),
    { key: 'perRank', label: '순위 하나당', help: '나보다 위인 사람마다 내요', options: [10, 5, 20].map((v) => ({ value: v, label: `🪙 ${v}` })) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: SevensSettings = { ...SEVENS_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: SevensState = {
      game: 'sevens', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {}, board: [], turn: '',
      passes: {}, done: [], out: [], last: null, plays: 0, ranking: [], payout: {}, proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (st.phase !== 'play') return { error: '지금은 낼 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    if (a?.type === 'pass') {
      // 패스를 다 썼으면 낼 수 있는 카드가 있을 때는 내야 한다 (못 낼 때만 빠진다)
      if (st.s.hinder === 'off' && (st.hands[seat] ?? []).some((c) => canPlay(c, st.board))) return { error: '낼 수 있는 카드가 있으면 내야 해요' };
      if (passLeft(st, seat) <= 0 && (st.hands[seat] ?? []).some((c) => canPlay(c, st.board))) return { error: '패스를 다 썼어요. 낼 수 있는 카드를 내요' };
      return doPass(st, seat, now);
    }
    if (a?.type !== 'play') return { error: '모르는 행동이에요' };
    const card = Number(a.card);
    if (!(st.hands[seat] ?? []).includes(card)) return { error: '내 손에 없는 카드예요' };
    if (!canPlay(card, st.board)) return { error: '아직 이어지지 않는 카드예요' };
    return doPlay(st, seat, card, now);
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
    const late = now >= st.deadline;
    if ((a.auto && now >= st.npcAt) || late) {
      // NPC · 대리 · 시간이 다 된 사람은 보통 NPC 처럼 (시간이 다 되면 일부러 패스는 안 한다)
      const base = a.auto && !a.npc ? markProxy(st, actor, now) : st;
      const level = a.auto ? a.level : 'normal';
      // 일부러 하는 패스는 끝없이 패스할 수 있어도 세 번까지만 (모두 버티기만 하면 안 끝나서)
      const budget = base.s.passes === 0 ? Math.max(0, 3 - (base.passes[actor] ?? 0)) : passLeft(base, actor);
      const d = npcPlay(base.hands[actor] ?? [], base.board, late || base.s.hinder === 'off' ? 0 : budget, level, base.rng);
      const s2 = { ...base, rng: d.rng };
      return d.card === null ? doPass(s2, actor, now) : doPlay(s2, actor, d.card, now);
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const x of st.participants) counts[x] = hands[x]?.length ?? 0;
    const open = st.phase === 'result' || st.phase === 'final';
    return { ...rest, counts, ...(open ? { hands } : {}) };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || st.phase !== 'play') return null;
    return { round: st.round, hand: h };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<SevensState>;
    const s: SevensSettings = { ...SEVENS_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = (Number(s.rounds) || SEVENS_DEFAULTS.rounds) as SevensSettings['rounds'];
    s.time = (Number(s.time) || SEVENS_DEFAULTS.time) as SevensSettings['time'];
    s.perRank = (Number(s.perRank) || SEVENS_DEFAULTS.perRank) as SevensSettings['perRank'];
    s.passes = ([0, 1, 3, 5].includes(Number(s.passes)) ? Number(s.passes) : SEVENS_DEFAULTS.passes) as SevensSettings['passes'];
    s.hinder = fixHinder(s.hinder);
    const participants = r.participants ?? [];
    const hands: Record<string, Card[]> = {};
    for (const seat of participants) hands[seat] = [...(r.hands?.[seat] ?? [])];
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const l = r.last;
    return {
      game: 'sevens',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands,
      board: r.board ?? [],
      turn: r.turn ?? '',
      passes: r.passes ?? {},
      done: r.done ?? [],
      out: r.out ?? [],
      last: l ? { seat: l.seat ?? '', card: l.card ?? null, at: l.at ?? 0 } : null,
      plays: r.plays ?? 0,
      ranking: r.ranking ?? [],
      payout: r.payout ?? {},
      proxy: r.proxy ?? {},
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
