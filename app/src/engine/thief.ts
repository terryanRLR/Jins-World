// 도둑잡기 (확장안 3-3): 조커 한 장 넣은 53장을 다 나누고, 같은 숫자 두 장씩 버린 뒤
// 앞사람 카드를 한 장씩 뽑는다. 짝이 맞으면 버린다. 마지막에 짝 없는 카드(조커)를 든 사람이 도둑.
// 바닐라 = 52장 + 조커 1장, 같은 숫자면 짝, 15초, 1판, 도둑이 남은 사람마다 배틀칩 20 (설계안 7-6).
// 스위치: 서양식(조커 대신 ♣Q 빼기) · 같은 색만 짝 · 도둑 둘 · 손가락 올리기(누구 카드에 손이 갔는지 보이기).
// 숨은 정보: 손패는 privateView 로만. publicView 에는 장수와 「방금 짝 없이 들어온 카드」 자리만 넣는다
// (실제로 앉아서 하면 누구나 보는 것: 카드가 손 오른쪽 끝에 들어가는 것 · 짝을 버렸는지).
import { type Card } from './cards';
import { rngInt, shuffle } from './rng';
import {
  type PairMode, type Variant, anyPair, discardPairs, isPair, isThiefCandidate, npcPick, npcShuffle, thiefDeck,
} from './thiefMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface ThiefSettings {
  variant: Variant;
  pair: PairMode;
  /** 도둑 카드 수 (룰 카드 「도둑 둘」) */
  thieves: 1 | 2;
  /** 뽑는 사람이 카드에 손가락을 올리면 들고 있는 사람에게 보인다 */
  peek: OnOff;
  time: 10 | 15 | 20 | 30;
  /** 도둑이 남은 사람마다 내는 배틀칩 */
  per: 10 | 20 | 50;
  rounds: 1 | 3 | 5;
}

export const THIEF_DEFAULTS: ThiefSettings = {
  variant: 'joker', pair: 'rank', thieves: 1, peek: 'on', time: 15, per: 20, rounds: 1,
};

export const RESULT_MS = 6_000;
/** 같은 사람이 손을 다시 섞으려면 기다리는 시간 */
export const SHUFFLE_GAP_MS = 800;
/** 혹시 끝나지 않는 판을 막는 뽑기 횟수 상한 */
export const MAX_DRAWS = 3_000;

export interface ThiefState extends BaseState {
  game: 'thief';
  s: ThiefSettings;
  round: number;
  phase: 'wait' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 이번 판에 하는 사람 (앉은 순서) */
  participants: string[];
  /** 손패 (숨은 정보). 순서가 곧 뽑는 사람이 보는 뒷면 자리 */
  hands: Record<string, Card[]>;
  /** 손패를 다 턴 순서 (먼저 턴 사람이 1등) */
  out: string[];
  /** 뽑는 사람 · 뽑히는 사람 (뽑는 사람 바로 앞의 아직 카드 있는 사람) */
  turn: string;
  from: string;
  /** 뽑는 사람이 손가락을 올린 자리 (−1 이면 없음) */
  aim: number;
  /** 자리별로 짝 없이 들어와 아직 안 섞은 카드 (숨은 정보: 공개 화면에는 자리 번호만) */
  tag: Record<string, Card>;
  /** 버린 짝 (공개) */
  discards: Card[];
  /** 방금 뽑은 사람 · 뽑힌 사람 · 그 자리 · 버린 짝 (화면용, 공개) */
  lastSeat: string;
  lastFrom: string;
  lastIdx: number;
  lastPair: Card[];
  lastAt: number;
  /** 자리별 마지막으로 섞은 시각 (화면 연출) */
  shuffledAt: Record<string, number>;
  /** 이번 판 도둑 (판이 끝나야 정해진다) */
  thieves: string[];
  /** 도둑이 아닌 사람 (결과 소리용) */
  winners: string[];
  ranking: string[];
  payout: Record<string, number>;
  lastThief: string;
  proxy: Record<string, boolean>;
  draws: number;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type ThiefAction =
  | { type: 'aim'; i: number }
  | { type: 'draw'; i: number }
  | { type: 'shuffle' };

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

const hasCards = (st: Pick<ThiefState, 'hands'>, x: string) => (st.hands[x]?.length ?? 0) > 0;

export const aliveOf = (st: Pick<ThiefState, 'participants' | 'hands'>) => st.participants.filter((x) => hasCards(st, x));

/** seat 에서 dir 방향으로 가장 가까운, 아직 카드가 있는 사람 (seat 자신은 빼고). 없으면 '' */
export function nearAlive(st: Pick<ThiefState, 'participants' | 'hands'>, seat: string, dir: 1 | -1): string {
  const ring = st.participants;
  const n = ring.length;
  const i = ring.indexOf(seat);
  if (i < 0) return '';
  for (let k = 1; k < n; k++) {
    const x = ring[(i + dir * k + n * k) % n];
    if (hasCards(st, x)) return x;
  }
  return '';
}

/** 그 자리 손에서 표시된 카드의 자리 번호 (없으면 −1) */
export function tagIndex(st: Pick<ThiefState, 'hands' | 'tag'>, seat: string): number {
  const t = st.tag[seat];
  if (t === undefined || t < 0) return -1;
  return (st.hands[seat] ?? []).indexOf(t);
}

function ensureBank(st: ThiefState, ctx: Ctx, seat: string): ThiefState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function pay(st: ThiefState, from: string, to: string, amount: number, now: number): ThiefState {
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

function thinkAt(st: ThiefState, now: number, lo = 900, hi = 1800): ThiefState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

// ── 판 시작 · 끝 ──
/** 손패가 빈 사람을 「다 턴 사람」에 앉은 순서대로 더한다 */
function markOut(st: ThiefState, seats: string[], now: number): ThiefState {
  let out = st.out;
  let log = st.log;
  for (const x of seats) {
    if (out.includes(x) || hasCards(st, x)) continue;
    out = [...out, x];
    log = pushLog(log, { at: now, kind: 'tout', seats: [x], n: out.length });
  }
  return { ...st, out, log };
}

function allCards(st: Pick<ThiefState, 'participants' | 'hands'>): Card[] {
  return st.participants.flatMap((x) => st.hands[x] ?? []);
}

function endRound(st0: ThiefState, now: number): ThiefState {
  let st = st0;
  const thieves = aliveOf(st);
  const rest = st.participants.filter((x) => !thieves.includes(x));
  const payout: Record<string, number> = {};
  for (const x of st.participants) payout[x] = 0;
  for (const t of thieves) {
    // 도둑 카드 한 장마다, 남은 사람 모두에게
    const amount = st.s.per * (st.hands[t]?.length ?? 1);
    for (const x of rest) {
      st = pay(st, t, x, amount, now);
      payout[t] -= amount;
      payout[x] += amount;
    }
  }
  const ranking = [...st.out, ...thieves];
  let log = st.log;
  if (st.out[0]) log = pushLog(log, { at: now, kind: 'twin', seats: [st.out[0]] });
  log = pushLog(log, { at: now, kind: 'tthief', seats: thieves, n: rest.length * st.s.per });
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, aim: -1, thieves, winners: rest, ranking, payout,
    lastThief: thieves[0] ?? st.lastThief, log,
  };
}

/** 뽑기 다음: 끝났나 보고, 아니면 다음 사람 차례 */
function nextTurn(st0: ThiefState, after: string, now: number): ThiefState {
  const st = st0;
  if (st.draws >= MAX_DRAWS || !anyPair(allCards(st), st.s.pair) || aliveOf(st).length < 2) return endRound(st, now);
  // 다음 차례 = 뽑은 사람 다음의 아직 카드 있는 사람. 그 사람은 바로 앞사람(대개 방금 뽑은 사람)에게서 뽑는다
  const turn = nearAlive(st, after, 1);
  const from = nearAlive(st, turn, -1);
  return thinkAt({ ...st, turn, from, aim: -1, deadline: now + st.s.time * 1000 }, now);
}

function startRound(st0: ThiefState, ctx: Ctx): ThiefState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);

  const sh = shuffle(thiefDeck(st.s.variant, st.s.thieves), st.rng);
  // 첫 판은 방 만든 사람 다음 사람이 먼저 뽑는다. 다음 판은 지난 판 도둑부터
  const first = st.round === 0
    ? participants[1 % participants.length]
    : participants.includes(st.lastThief) ? st.lastThief : participants[0];
  // 나누기는 먼저 뽑는 사람부터 한 장씩 (남는 장수는 앞사람부터 한 장 더)
  const fi = participants.indexOf(first);
  const order = [...participants.slice(fi), ...participants.slice(0, fi)];
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  sh.items.forEach((c, i) => hands[order[i % order.length]].push(c));
  // 나누자마자 짝을 버린다
  const discards: Card[] = [];
  for (const x of participants) {
    const d = discardPairs(hands[x], st.s.pair);
    hands[x] = d.hand;
    for (const p of d.pairs) discards.push(...p);
  }
  const round = st.round + 1;
  st = {
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, hands, out: [], turn: '', from: '', aim: -1, tag: {}, discards,
    lastSeat: '', lastFrom: '', lastIdx: -1, lastPair: [], lastAt: 0, shuffledAt: {},
    thieves: [], winners: [], ranking: [], payout: {}, proxy: {}, draws: 0,
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  st = markOut(st, participants, ctx.now);
  if (!anyPair(allCards(st), st.s.pair) || aliveOf(st).length < 2) return endRound(st, ctx.now);
  const turn = hasCards(st, first) ? first : nearAlive(st, first, 1);
  return thinkAt({ ...st, turn, from: nearAlive(st, turn, -1) }, ctx.now);
}

// ── 뽑기 · 섞기 ──
function doDraw(st0: ThiefState, i: number, now: number): ThiefState {
  const drawer = st0.turn;
  const from = st0.from;
  const src = [...(st0.hands[from] ?? [])];
  const card = src.splice(i, 1)[0];
  if (card === undefined) return st0;
  const tag = { ...st0.tag };
  if (tag[from] === card) tag[from] = -1;
  const mine = [...(st0.hands[drawer] ?? [])];
  const j = mine.findIndex((c) => isPair(c, card, st0.s.pair));
  let lastPair: Card[] = [];
  let discards = st0.discards;
  if (j >= 0) {
    // 짝이 맞으면 둘 다 버린다
    lastPair = [mine[j], card];
    if (tag[drawer] === mine[j]) tag[drawer] = -1;
    mine.splice(j, 1);
    discards = [...discards, ...lastPair];
  } else {
    // 짝이 없으면 손 오른쪽 끝에 들어간다. 누구나 그걸 본다
    mine.push(card);
    tag[drawer] = card;
  }
  let st: ThiefState = {
    ...st0,
    hands: { ...st0.hands, [from]: src, [drawer]: mine },
    tag, discards, aim: -1, draws: st0.draws + 1,
    lastSeat: drawer, lastFrom: from, lastIdx: i, lastPair, lastAt: now,
  };
  // 뽑힌 사람이 먼저 비었으면 먼저 턴 것으로 친다 (같이 비면 뽑힌 사람이 앞)
  st = markOut(st, [from, drawer], now);
  return nextTurn(st, drawer, now);
}

function doShuffle(st: ThiefState, seat: string, now: number): ThiefState {
  const h = st.hands[seat] ?? [];
  const s = shuffle(h, st.rng);
  return {
    ...st,
    hands: { ...st.hands, [seat]: s.items },
    tag: { ...st.tag, [seat]: -1 },
    aim: st.from === seat ? -1 : st.aim,
    shuffledAt: { ...st.shuffledAt, [seat]: now },
    rng: s.state,
  };
}

// ── NPC · 대리 ──
function pickFor(st: ThiefState, seat: string, level: NpcLevel): { i: number; rng: number } {
  const mine = st.hands[seat] ?? [];
  // 서양식은 어느 Q 가 도둑인지 끝까지 모르니 「다 내 손에」는 없다고 본다
  const mineThief = st.s.variant === 'joker' ? mine.filter((c) => isThiefCandidate(c, st.s.variant, st.s.thieves)).length : 0;
  const others = st.participants.filter((x) => x !== seat).reduce((a, x) => a + (st.hands[x]?.length ?? 0), 0);
  return npcPick({
    count: st.hands[st.from]?.length ?? 0,
    tag: tagIndex(st, st.from),
    allMine: st.s.variant === 'joker' && mineThief >= st.s.thieves,
    risk: (st.s.thieves - mineThief) / Math.max(1, others),
  }, level, st.rng);
}

function npcStep(st0: ThiefState, seat: string, level: NpcLevel, ctx: Ctx): ThiefState {
  const now = ctx.now;
  if (st0.s.peek === 'on' && st0.aim < 0) {
    // 먼저 손가락을 올리고, 조금 뒤에 뽑는다
    const p = pickFor(st0, seat, level);
    return thinkAt({ ...st0, aim: p.i, rng: p.rng }, now, 600, 1300);
  }
  let st = st0;
  let i = st.aim;
  if (i < 0 || i >= (st.hands[st.from]?.length ?? 0)) {
    const p = pickFor(st, seat, level);
    st = { ...st, rng: p.rng };
    i = p.i;
  }
  st = doDraw(st, i, now);
  // 짝 없이 들어온 카드가 표시됐으면 섞을지 고른다
  const t = st.tag[seat] ?? -1;
  if (t >= 0 && hasCards(st, seat)) {
    const d = npcShuffle(t, level, isThiefCandidate(t, st.s.variant, st.s.thieves), st.rng);
    st = { ...st, rng: d.rng };
    if (d.yes && (st.hands[seat]?.length ?? 0) > 1) st = doShuffle(st, seat, now);
  }
  return st;
}

function markProxy(st: ThiefState, seat: string, now: number): ThiefState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const thief: GameRules<ThiefState, ThiefAction, Partial<ThiefSettings>> = {
  id: 'thief',
  title: '도둑잡기',
  rulesVersion: 1,
  defaultSettings: THIEF_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 3, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'time', label: '제한시간', help: '시간이 다 되면 아무 카드나 뽑아요', options: [10, 15, 20, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'per', label: '도둑 벌칙', help: '도둑이 남은 사람마다 내요', options: [10, 20, 50].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'peek', label: '손가락 올리기', help: '뽑기 전에 손가락을 올린 카드가 들고 있는 사람에게 보여요. 표정 연기!', options: onOff },
    { key: 'variant', label: '도둑 카드', help: '서양식: 조커 대신 Q 한 장을 빼요. 남은 Q 한 장이 도둑', options: [
      { value: 'joker', label: '조커' }, { value: 'queen', label: '서양식 (Q)' },
    ] },
    { key: 'pair', label: '짝', options: [
      { value: 'rank', label: '같은 숫자' }, { value: 'color', label: '같은 숫자 · 같은 색' },
    ] },
    { key: 'thieves', label: '도둑 수', help: '둘이면 조커 두 장 (서양식은 K 도 한 장 빼요)', options: [
      { value: 1, label: '하나' }, { value: 2, label: '둘' },
    ] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: ThiefSettings = { ...THIEF_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: ThiefState = {
      game: 'thief', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], hands: {}, out: [], turn: '', from: '', aim: -1, tag: {}, discards: [],
      lastSeat: '', lastFrom: '', lastIdx: -1, lastPair: [], lastAt: 0, shuffledAt: {},
      thieves: [], winners: [], ranking: [], payout: {}, lastThief: '', proxy: {}, draws: 0, npcAt: 0,
      bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    if (a?.type === 'shuffle') {
      if ((st.hands[seat]?.length ?? 0) < 2) return { error: '섞을 카드가 없어요' };
      if (now < (st.shuffledAt[seat] ?? 0) + SHUFFLE_GAP_MS) return { error: '조금 있다가 다시 섞어요' };
      return doShuffle(st, seat, now);
    }
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    const n = st.hands[st.from]?.length ?? 0;
    const i = Number((a as { i?: unknown })?.i);
    switch (a?.type) {
      case 'aim':
        if (st.s.peek !== 'on') return { error: '손가락 올리기가 꺼져 있어요' };
        if (!Number.isInteger(i) || i < 0 || i >= n) return { error: '없는 카드예요' };
        return { ...st, aim: i };
      case 'draw':
        if (!Number.isInteger(i) || i < 0 || i >= n) return { error: '없는 카드예요' };
        return doDraw(st, i, now);
      default:
        return { error: '모르는 행동이에요' };
    }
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
    const info = ctx.seats.find((x) => x.id === actor);
    const isNpc = !!info?.isNpc;
    const proxy = !isNpc && (!info || needsProxy(info));
    if ((isNpc || proxy) && now >= st.npcAt) {
      const base = proxy ? markProxy(st, actor, now) : st;
      return npcStep(base, actor, isNpc ? levelOf(ctx, actor) : 'normal', ctx);
    }
    // 시간이 다 되면: 손가락을 올린 카드, 없으면 아무거나
    if (now >= st.deadline) {
      const n = st.hands[st.from]?.length ?? 0;
      if (st.aim >= 0 && st.aim < n) return doDraw(st, st.aim, now);
      const r = rngInt(st.rng, 0, Math.max(0, n - 1));
      return doDraw({ ...st, rng: r.state }, r.value, now);
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, tag: _tag, ...rest } = st;
    const counts: Record<string, number> = {};
    const tags: Record<string, number> = {};
    for (const x of st.participants) {
      counts[x] = hands[x]?.length ?? 0;
      tags[x] = tagIndex(st, x);
    }
    // 판이 끝나면 도둑 손을 공개한다
    const open = st.phase === 'result' || st.phase === 'final';
    return { ...rest, counts, tags, ...(open ? { hands } : {}) };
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
    const r = (raw ?? {}) as Partial<ThiefState>;
    const s: ThiefSettings = { ...THIEF_DEFAULTS, ...(r.s ?? {}) };
    s.time = (Number(s.time) || THIEF_DEFAULTS.time) as ThiefSettings['time'];
    s.per = (Number(s.per) || THIEF_DEFAULTS.per) as ThiefSettings['per'];
    s.rounds = (Number(s.rounds) || THIEF_DEFAULTS.rounds) as ThiefSettings['rounds'];
    s.thieves = Number(s.thieves) === 2 ? 2 : 1;
    if (s.variant !== 'queen') s.variant = 'joker';
    if (s.pair !== 'color') s.pair = 'rank';
    if (s.peek !== 'off') s.peek = 'on';
    const participants = r.participants ?? [];
    const hands: Record<string, Card[]> = {};
    const tag: Record<string, Card> = {};
    for (const seat of participants) {
      hands[seat] = [...(r.hands?.[seat] ?? [])];
      tag[seat] = r.tag?.[seat] ?? -1;
    }
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'thief',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands,
      out: r.out ?? [],
      turn: r.turn ?? '',
      from: r.from ?? '',
      aim: r.aim ?? -1,
      tag,
      discards: r.discards ?? [],
      lastSeat: r.lastSeat ?? '',
      lastFrom: r.lastFrom ?? '',
      lastIdx: r.lastIdx ?? -1,
      lastPair: r.lastPair ?? [],
      lastAt: r.lastAt ?? 0,
      shuffledAt: r.shuffledAt ?? {},
      thieves: r.thieves ?? [],
      winners: r.winners ?? [],
      ranking: r.ranking ?? [],
      payout: r.payout ?? {},
      lastThief: r.lastThief ?? '',
      proxy: r.proxy ?? {},
      draws: r.draws ?? 0,
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
