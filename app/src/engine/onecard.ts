// 원카드 (설계안 1-4): 돌아가며 같은 모양이나 같은 숫자를 낸다. 손패를 먼저 다 내면 이긴다.
// 바닐라 = 한국식 기본: 공격 A 3장 · 2 2장 · 흑백 조커 5장 · 컬러 조커 7장, 막기(2 → A → 조커),
//          J 건너뛰기 · Q 방향 바꾸기 · K 한 장 더 · 7 모양 바꾸기, 원카드 외치기, 20장 넘으면 파산, 20초.
// 하우스룰(♠A 특별 공격 · 3으로 막기 · 같은 숫자 한꺼번에 · 조커 막기 금지)은 꺼진 스위치.
// 배틀칩: 판이 끝나면 각자 남은 카드 1장당 10을 1등에게 낸다. 파산한 사람은 100 (설계안 7-6).
// 숨은 정보: 손패는 privateView 로만, 덱은 secret 에만. publicView 에는 장수만 넣는다.
import { rngInt } from './rng';
import {
  type Card, type NpcView, type OcRules, type Table,
  canPlayMany, effectOf, isJoker, legalPlays, newDeck, npcCallDelay, npcDecide, rankOf, suitOf,
} from './onecardMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';
import { shuffle } from './rng';
import { type Hinder, fixHinder, hinderSwitch } from './hinder';

type OnOff = 'off' | 'on';

export interface OnecardSettings {
  /** 공격 장수: light 약하게 · basic 기본(A 3 · 2 2 · 조커 5/7) · double 2배 */
  atk: 'light' | 'basic' | 'double' | 'none';
  /** 상대 방해: 끄면 공격 · 건너뛰기 · 「원카드!」 벌칙이 없다 (quiet) */
  hinder: Hinder;
  j: OnOff;
  q: OnOff;
  k: OnOff;
  seven: OnOff;
  /** 원카드 외치기 버튼. 끄면 자동 */
  call: OnOff;
  /** 이만큼 넘게 들면 파산 (0 이면 없음) */
  bust: 0 | 15 | 20 | 25;
  time: 10 | 20 | 30 | 40;
  spadeA: OnOff;
  block3: OnOff;
  multi: OnOff;
  noJokerBlock: OnOff;
  /** 남은 카드 1장당 1등에게 내는 배틀칩. 파산은 그 10배 */
  perCard: 5 | 10 | 20;
  rounds: 1 | 3 | 5;
}

export const ONECARD_DEFAULTS: OnecardSettings = {
  atk: 'basic', j: 'on', q: 'on', k: 'on', seven: 'on', call: 'on', bust: 20, time: 20,
  spadeA: 'off', block3: 'off', multi: 'off', noJokerBlock: 'off', perCard: 10, rounds: 1, hinder: 'on',
};
/** 상대 방해를 끄면 남을 괴롭히는 스위치가 모두 꺼진 것과 같다. 2 · A 는 보통 카드, 조커는 아무 때나 내는 카드 */
const quiet = (s: OnecardSettings): OnecardSettings => (s.hinder === 'off' ? { ...s, atk: 'none', j: 'off', call: 'off', spadeA: 'off', block3: 'off', noJokerBlock: 'off' } : s);
const meddles = (s: Record<string, unknown>) => s.hinder !== 'off';

export const ATK: Record<OnecardSettings['atk'], [number, number, number, number]> = {
  light: [2, 1, 3, 5],
  basic: [3, 2, 5, 7],
  double: [6, 4, 10, 14],
  none: [0, 0, 0, 0],
};

/** 원카드 외치기 · 잡기를 받는 시간 */
export const CALL_MS = 5_000;
export const RESULT_MS = 6_000;
/** 처음에 나누는 장수 (7명 이상이면 카드가 모자라서 5장) */
export const dealSize = (n: number) => (n <= 6 ? 7 : 5);

export interface OnecardState extends BaseState {
  game: 'onecard';
  s: OnecardSettings;
  round: number;
  phase: 'wait' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 이번 판에 하는 사람 (앉은 순서) */
  participants: string[];
  /** 이번 판에 파산한 순서 */
  out: string[];
  /** 손패 (숨은 정보: 판이 끝나야 공개) */
  hands: Record<string, Card[]>;
  /** 덱 (숨은 정보). 끝에서부터 뽑는다 */
  deck: Card[];
  /** 낸 카드 더미. 끝이 맨 위 */
  pile: Card[];
  /** 지금 내야 하는 모양 (−1 이면 아무거나: 조커 위) */
  suit: number;
  /** 쌓인 공격 장수 */
  attack: number;
  turn: string;
  dir: 1 | -1;
  /** 방금 낸 사람과 카드 (화면용) */
  lastSeat: string;
  lastCards: Card[];
  /** 원카드 외치기를 기다리는 사람 (없으면 '') */
  callSeat: string;
  callAt: number;
  /** NPC 가 원카드 버튼을 누를 시각 (숨은 정보) */
  callNpc: Record<string, number>;
  /** 자리별로 지금까지 낸 모양 장수 [♠, ♥, ♦, ♣] (공개된 것) */
  played: Record<string, number[]>;
  /** 자리별로 그 모양 앞에서 카드를 먹은 적이 있으면 1 (공개된 것. 그 모양을 내면 0) */
  lacks: Record<string, number[]>;
  winners: string[];
  /** 판 결과 순위 (1등부터) */
  ranking: string[];
  payout: Record<string, number>;
  lastLoser: string;
  proxy: Record<string, boolean>;
  /** 덱이 다 떨어져서 아무도 못 먹고 넘긴 횟수 (모두 한 번씩 그러면 판을 끝낸다) */
  stuck: number;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type OnecardAction =
  | { type: 'play'; cards: Card[]; suit?: number }
  | { type: 'draw' }
  | { type: 'onecard' };

export const ocRules = (s: OnecardSettings): OcRules => ({
  atk: ATK[s.atk] ?? ATK.basic,
  spadeA: s.spadeA === 'on',
  block3: s.block3 === 'on',
  multi: s.multi === 'on',
  noJokerBlock: s.noJokerBlock === 'on',
  j: s.j === 'on',
  q: s.q === 'on',
  k: s.k === 'on',
  seven: s.seven === 'on',
});

export const tableOf = (st: Pick<OnecardState, 'pile' | 'suit' | 'attack'>): Table => ({
  top: st.pile[st.pile.length - 1] ?? 0,
  suit: st.suit,
  attack: st.attack,
});

export const aliveOf = (st: Pick<OnecardState, 'participants' | 'out'>) => st.participants.filter((x) => !st.out.includes(x));

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

function ensureBank(st: OnecardState, ctx: Ctx, seat: string): OnecardState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function thinkAt(st: OnecardState, now: number): OnecardState {
  const d = rngInt(st.rng, 900, 2000);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

/** seat 에서 dir 방향으로 steps 칸 (파산한 사람은 건너뛴다) */
export function nextFrom(st: Pick<OnecardState, 'participants' | 'out'>, seat: string, steps: number, dir: 1 | -1): string {
  const ring = st.participants;
  const n = ring.length;
  let i = ring.indexOf(seat);
  if (i < 0 || aliveOf(st).length === 0) return seat;
  let left = steps;
  while (left > 0) {
    i = (i + dir + n) % n;
    if (!st.out.includes(ring[i])) left--;
  }
  return ring[i];
}

/** 덱에서 n장. 덱이 비면 바닥 더미(맨 위만 남기고)를 섞어 덱으로 만든다 */
function drawCards(st0: OnecardState, seat: string, n: number, now: number): OnecardState {
  let st = st0;
  let deck = [...st.deck];
  let pile = st.pile;
  let rng = st.rng;
  let log = st.log;
  const got: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (deck.length === 0 && pile.length > 1) {
      const s = shuffle(pile.slice(0, -1), rng);
      deck = s.items;
      rng = s.state;
      pile = pile.slice(-1);
      log = pushLog(log, { at: now, kind: 'oshuffle' });
    }
    const c = deck.pop();
    if (c === undefined) break; // 모두 손에 있으면 더 못 먹는다
    got.push(c);
  }
  st = { ...st, deck, pile, rng, log, hands: { ...st.hands, [seat]: [...(st.hands[seat] ?? []), ...got] } };
  if (st.callSeat === seat && (st.hands[seat]?.length ?? 0) !== 1) st = { ...st, callSeat: '', callAt: 0, callNpc: {} };
  return st;
}

function pay(st: OnecardState, from: string, to: string, amount: number, now: number): OnecardState {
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

// ── 판 시작 · 끝 ──
function startRound(st0: OnecardState, ctx: Ctx): OnecardState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);

  const d = newDeck(st.rng);
  const deck = d.deck;
  const hands: Record<string, Card[]> = {};
  const size = dealSize(participants.length);
  for (const seat of participants) hands[seat] = deck.splice(deck.length - size, size);
  // 처음 뒤집는 카드: 조커면 덱 밑으로 넣고 다시. 공격 · 특수 카드는 효과 없이 시작 (설계안 13장)
  let top = deck.pop()!;
  while (isJoker(top)) {
    deck.unshift(top);
    top = deck.pop()!;
  }
  const played: Record<string, number[]> = {};
  const lacks: Record<string, number[]> = {};
  for (const seat of participants) {
    played[seat] = [0, 0, 0, 0];
    lacks[seat] = [0, 0, 0, 0];
  }

  // 첫 판은 방 만든 사람 다음 사람부터 (첫 자리가 방 만든 사람), 다음 판은 지난 판 꼴찌부터
  const turn = st.round === 0
    ? participants[1 % participants.length]
    : participants.includes(st.lastLoser) ? st.lastLoser : participants[0];
  const round = st.round + 1;
  return thinkAt({
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, out: [], hands, deck, pile: [top], suit: suitOf(top), attack: 0, turn, dir: 1,
    lastSeat: '', lastCards: [], callSeat: '', callAt: 0, callNpc: {}, played, lacks,
    winners: [], ranking: [], payout: {}, proxy: {}, stuck: 0,
    rng: d.rng, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  }, ctx.now);
}

function endRound(st0: OnecardState, winner: string, now: number): OnecardState {
  let st = st0;
  const payout: Record<string, number> = {};
  let gain = 0;
  for (const x of st.participants) {
    if (x === winner) continue;
    const amount = st.out.includes(x) ? st.s.perCard * 10 : st.s.perCard * (st.hands[x]?.length ?? 0);
    st = pay(st, x, winner, amount, now);
    payout[x] = -amount;
    gain += amount;
  }
  payout[winner] = gain;
  const stay = st.participants.filter((x) => x !== winner && !st.out.includes(x))
    .sort((a, b) => (st.hands[a]?.length ?? 0) - (st.hands[b]?.length ?? 0));
  const ranking = [winner, ...stay, ...[...st.out].reverse()];
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, winners: [winner], ranking, payout,
    lastLoser: ranking[ranking.length - 1], callSeat: '', callAt: 0, callNpc: {},
    log: pushLog(st.log, { at: now, kind: 'owin', seats: [winner], n: gain }),
  };
}

/** 너무 많이 들었으면 파산. 남은 사람이 하나면 그 사람이 1등 */
function checkBust(st0: OnecardState, seat: string, now: number): OnecardState {
  let st = st0;
  const n = st.hands[seat]?.length ?? 0;
  if (st.s.bust === 0 || n <= st.s.bust || st.out.includes(seat)) return st;
  const cards = st.hands[seat] ?? [];
  st = {
    ...st,
    out: [...st.out, seat],
    hands: { ...st.hands, [seat]: [] },
    deck: [...cards, ...st.deck], // 파산한 사람 카드는 덱 밑으로
    log: pushLog(st.log, { at: now, kind: 'obust', seats: [seat], n }),
  };
  if (st.callSeat === seat) st = { ...st, callSeat: '', callAt: 0, callNpc: {} };
  const alive = aliveOf(st);
  if (alive.length === 1) return endRound(st, alive[0], now);
  if (st.turn === seat) st = { ...st, turn: nextFrom(st, seat, 1, st.dir) };
  return st;
}

// ── 내기 · 먹기 · 원카드 ──
function openCall(st: OnecardState, seat: string, ctx: Ctx): OnecardState {
  let rng = st.rng;
  const callNpc: Record<string, number> = {};
  for (const x of aliveOf(st)) {
    const info = ctx.seats.find((y) => y.id === x);
    const auto = !!info?.isNpc || (!!info && needsProxy(info));
    if (!auto) continue;
    const d = npcCallDelay(x === seat, info?.isNpc ? levelOf(ctx, x) : 'normal', rng);
    rng = d.rng;
    if (d.ms > 0) callNpc[x] = ctx.now + d.ms;
  }
  return { ...st, rng, callSeat: seat, callAt: ctx.now, callNpc };
}

function doPlay(st0: OnecardState, seat: string, cards: Card[], pick: number | undefined, ctx: Ctx): OnecardState {
  const now = ctx.now;
  const r = ocRules(st0.s);
  const eff = effectOf(cards, tableOf(st0), r);
  const hand = (st0.hands[seat] ?? []).filter((c) => !cards.includes(c));
  const played = { ...st0.played, [seat]: [...(st0.played[seat] ?? [0, 0, 0, 0])] };
  const lacks = { ...st0.lacks, [seat]: [...(st0.lacks[seat] ?? [0, 0, 0, 0])] };
  for (const c of cards) if (!isJoker(c)) {
    played[seat][suitOf(c)]++;
    lacks[seat][suitOf(c)] = 0;
  }
  const last = cards[cards.length - 1];
  const suit = isJoker(last) ? -1
    : eff.pickSuit ? (Number.isInteger(pick) && pick! >= 0 && pick! <= 3 ? pick! : suitOf(last))
      : suitOf(last);
  let log = st0.log;
  if (eff.attack > 0 && eff.attack !== st0.attack) log = pushLog(log, { at: now, kind: 'oatk', seats: [seat], n: eff.attack });
  if (st0.attack > 0 && eff.attack === 0) log = pushLog(log, { at: now, kind: 'oblock', seats: [seat] });
  let st: OnecardState = {
    ...st0,
    hands: { ...st0.hands, [seat]: hand },
    pile: [...st0.pile, ...cards],
    played, lacks, suit, attack: eff.attack, lastSeat: seat, lastCards: cards, log, stuck: 0,
  };
  if (st.callSeat && st.callSeat !== seat && (st.hands[st.callSeat]?.length ?? 0) !== 1) st = { ...st, callSeat: '', callAt: 0, callNpc: {} };
  if (hand.length === 0) return endRound(st, seat, now);
  const dir: 1 | -1 = eff.reverse ? (st.dir === 1 ? -1 : 1) : st.dir;
  const turn = eff.again ? seat : nextFrom(st, seat, eff.steps, dir);
  st = { ...st, dir, turn, deadline: now + st.s.time * 1000 };
  if (st.s.call === 'on' && hand.length === 1) st = openCall(st, seat, ctx);
  return thinkAt(st, now);
}

function doDraw(st0: OnecardState, seat: string, now: number): OnecardState {
  const n = st0.attack > 0 ? st0.attack : 1;
  let st: OnecardState = st0.attack > 0
    ? { ...st0, attack: 0, log: pushLog(st0.log, { at: now, kind: 'otake', seats: [seat], n }) }
    : st0;
  if (st0.attack === 0 && st0.suit >= 0) {
    const l = [...(st.lacks[seat] ?? [0, 0, 0, 0])];
    l[st0.suit] = 1;
    st = { ...st, lacks: { ...st.lacks, [seat]: l } };
  }
  const before = st.hands[seat]?.length ?? 0;
  st = drawCards(st, seat, n, now);
  const got = (st.hands[seat]?.length ?? 0) - before;
  st = { ...st, lastSeat: seat, lastCards: [], stuck: got > 0 ? 0 : st.stuck + 1 };
  st = checkBust(st, seat, now);
  if (st.phase !== 'play') return st;
  // 카드가 모두 손에 있어서 아무도 못 먹고 한 바퀴 돌면, 손패가 가장 적은 사람이 1등 (차례 순서로 앞선 사람)
  const alive = aliveOf(st);
  if (st.stuck >= alive.length) {
    const fewest = Math.min(...alive.map((x) => st.hands[x]?.length ?? 0));
    const order = [seat, ...alive.map((_, i) => nextFrom(st, seat, i + 1, st.dir))];
    const winner = order.find((x) => (st.hands[x]?.length ?? 0) === fewest)!;
    return endRound({ ...st, log: pushLog(st.log, { at: now, kind: 'ostuck' }) }, winner, now);
  }
  if (st.turn === seat) st = { ...st, turn: nextFrom(st, seat, 1, st.dir) };
  return thinkAt({ ...st, deadline: now + st.s.time * 1000 }, now);
}

function doCall(st0: OnecardState, presser: string, now: number): OnecardState {
  const owner = st0.callSeat;
  let st: OnecardState = { ...st0, callSeat: '', callAt: 0, callNpc: {} };
  if (presser === owner) return { ...st, log: pushLog(st.log, { at: now, kind: 'ocall', seats: [owner] }) };
  st = { ...st, log: pushLog(st.log, { at: now, kind: 'ocatch', seats: [presser, owner] }) };
  st = drawCards(st, owner, 1, now);
  return checkBust(st, owner, now);
}

// ── NPC · 대리 ──
export function npcView(st: OnecardState, seat: string): NpcView {
  const next = nextFrom(st, seat, 1, st.dir);
  return {
    hand: st.hands[seat] ?? [],
    table: tableOf(st),
    rules: ocRules(st.s),
    nextCount: st.hands[next]?.length ?? 0,
    nextPlayed: st.played[next] ?? [0, 0, 0, 0],
    nextLacks: st.lacks[next] ?? [0, 0, 0, 0],
  };
}

function npcTurn(st0: OnecardState, seat: string, level: NpcLevel, ctx: Ctx): OnecardState {
  const d = npcDecide(npcView(st0, seat), level, st0.rng);
  const st = { ...st0, rng: d.rng };
  const c = d.choice;
  if (c.type === 'play' && canPlayMany(c.cards, tableOf(st), ocRules(st.s))) return doPlay(st, seat, c.cards, c.suit, ctx);
  return doDraw(st, seat, ctx.now);
}

function markProxy(st: OnecardState, seat: string, now: number): OnecardState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const onecard: GameRules<OnecardState, OnecardAction, Partial<OnecardSettings>> = {
  id: 'onecard',
  title: '원카드',
  rulesVersion: 2,
  defaultSettings: ONECARD_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 3, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'time', label: '제한시간', options: [10, 20, 30, 40].map((v) => ({ value: v, label: `${v}초` })) },
    hinderSwitch('끄면 2, A, 조커로 공격하지 않고, J 건너뛰기와 「원카드!」 벌칙도 없어요'),
    { key: 'atk', showIf: meddles, label: '공격 장수', help: '기본: A 3장 · 2 2장 · 흑백 조커 5장 · 컬러 조커 7장', options: [
      { value: 'light', label: '약하게' }, { value: 'basic', label: '기본' }, { value: 'double', label: '2배' },
    ] },
    { key: 'bust', label: '파산', help: '이만큼 넘게 들면 탈락해요', options: [
      { value: 15, label: '15장' }, { value: 20, label: '20장' }, { value: 25, label: '25장' }, { value: 0, label: '없음' },
    ] },
    { key: 'perCard', label: '남은 카드 1장당', help: '판이 끝나면 1등에게 내요. 파산은 10배', options: [5, 10, 20].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'call', showIf: meddles, label: '원카드 외치기', help: '1장 남으면 「원카드!」 버튼. 남이 먼저 누르면 1장 벌칙. 끄면 자동', options: onOff },
    { key: 'j', showIf: meddles, label: 'J 건너뛰기', options: onOff },
    { key: 'q', label: 'Q 방향 바꾸기', options: onOff },
    { key: 'k', label: 'K 한 장 더', options: onOff },
    { key: 'seven', label: '7 모양 바꾸기', options: onOff },
    { key: 'spadeA', showIf: meddles, label: '♠A 특별 공격', help: '♠A 는 5장', options: onOff },
    { key: 'block3', showIf: meddles, label: '3으로 막기', help: '같은 모양 3으로 2 공격을 막아요', options: onOff },
    { key: 'multi', label: '같은 숫자 한꺼번에', help: '같은 숫자 여러 장을 한 번에 내요', options: onOff },
    { key: 'noJokerBlock', showIf: meddles, label: '조커 막기 금지', help: '조커 공격은 막을 수 없어요', options: onOff },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: OnecardSettings = quiet({ ...ONECARD_DEFAULTS, ...(settings ?? {}) });
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: OnecardState = {
      game: 'onecard', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], out: [], hands: {}, deck: [], pile: [], suit: -1, attack: 0, turn: '', dir: 1,
      lastSeat: '', lastCards: [], callSeat: '', callAt: 0, callNpc: {}, played: {}, lacks: {},
      winners: [], ranking: [], payout: {}, lastLoser: '', proxy: {}, stuck: 0, npcAt: 0,
      bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (st.out.includes(seat)) return { error: '파산해서 구경하는 중이에요' };
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    if (a?.type === 'onecard') {
      if (!st.callSeat || now > st.callAt + CALL_MS) return { error: '지금은 원카드가 아니에요' };
      return doCall(st, seat, now);
    }
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    switch (a?.type) {
      case 'play': {
        const cards = (Array.isArray(a.cards) ? a.cards : []).map(Number);
        const hand = st.hands[seat] ?? [];
        if (cards.length === 0 || !cards.every((c) => hand.includes(c))) return { error: '내 손에 없는 카드예요' };
        if (!canPlayMany(cards, tableOf(st), ocRules(st.s))) {
          if (cards.length > 1) return { error: '같은 숫자만, 한꺼번에 내기가 켜져 있을 때만 여러 장을 내요' };
          return { error: st.attack > 0 ? `공격을 막을 카드가 아니에요. 막거나 ${st.attack}장 먹어요` : '같은 모양이나 같은 숫자만 낼 수 있어요' };
        }
        return doPlay(st, seat, cards, a.suit === undefined ? undefined : Number(a.suit), ctx);
      }
      case 'draw':
        return doDraw(st, seat, now);
      default:
        return { error: '모르는 행동이에요' };
    }
  },

  tick(st0, ctx) {
    const now = ctx.now;
    let st = st0;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;

    // 원카드 외치기: 시간이 지나면 닫고, NPC 는 정해 둔 시각에 누른다
    if (st.callSeat && now > st.callAt + CALL_MS) st = { ...st, callSeat: '', callAt: 0, callNpc: {} };
    if (st.callSeat) {
      const due = Object.entries(st.callNpc).filter(([x, t]) => t <= now && aliveOf(st).includes(x)).sort((a, b) => a[1] - b[1])[0];
      if (due) return doCall(st, due[0], now);
    }

    const actor = st.turn;
    const info = ctx.seats.find((x) => x.id === actor);
    const isNpc = !!info?.isNpc;
    const proxy = !isNpc && (!info || needsProxy(info));
    if ((isNpc || proxy) && now >= st.npcAt) {
      const base = proxy ? markProxy(st, actor, now) : st;
      return npcTurn(base, actor, isNpc ? levelOf(ctx, actor) : 'normal', ctx);
    }
    // 시간이 다 되면 1장 먹고 넘긴다 (공격을 받았으면 그 장수만큼)
    if (now >= st.deadline) return doDraw(st, actor, now);
    return st === st0 ? null : st;
  },

  publicView(st) {
    const { rng: _rng, deck, hands, callNpc: _c, pile, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const [seat, h] of Object.entries(hands)) counts[seat] = h.length;
    // 판이 끝나면 남은 손패를 모두 공개한다 (몇 장 냈는지 세려고)
    const open = st.phase === 'result' || st.phase === 'final';
    return { ...rest, counts, deckLeft: deck.length, pile: pile.slice(-5), ...(open ? { hands } : {}) };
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
    const r = (raw ?? {}) as Partial<OnecardState>;
    const s = quiet({ ...ONECARD_DEFAULTS, ...(r.s ?? {}), hinder: fixHinder(r.s?.hinder) });
    s.bust = Number(s.bust) as OnecardSettings['bust'];
    s.time = (Number(s.time) || ONECARD_DEFAULTS.time) as OnecardSettings['time'];
    s.perCard = (Number(s.perCard) || ONECARD_DEFAULTS.perCard) as OnecardSettings['perCard'];
    s.rounds = (Number(s.rounds) || ONECARD_DEFAULTS.rounds) as OnecardSettings['rounds'];
    const participants = r.participants ?? [];
    const hands: Record<string, Card[]> = {};
    const played: Record<string, number[]> = {};
    const lacks: Record<string, number[]> = {};
    for (const seat of participants) {
      hands[seat] = [...(r.hands?.[seat] ?? [])];
      const p = r.played?.[seat] ?? [];
      played[seat] = [0, 1, 2, 3].map((i) => p[i] ?? 0);
      const l = r.lacks?.[seat] ?? [];
      lacks[seat] = [0, 1, 2, 3].map((i) => l[i] ?? 0);
    }
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'onecard',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      out: r.out ?? [],
      hands,
      deck: r.deck ?? [],
      pile: r.pile ?? [],
      suit: r.suit ?? -1,
      attack: r.attack ?? 0,
      turn: r.turn ?? '',
      dir: r.dir === -1 ? -1 : 1,
      lastSeat: r.lastSeat ?? '',
      lastCards: r.lastCards ?? [],
      callSeat: r.callSeat ?? '',
      callAt: r.callAt ?? 0,
      callNpc: r.callNpc ?? {},
      played,
      lacks,
      winners: r.winners ?? [],
      ranking: r.ranking ?? [],
      payout: r.payout ?? {},
      lastLoser: r.lastLoser ?? '',
      proxy: r.proxy ?? {},
      stuck: r.stuck ?? 0,
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};

/** 화면용: 지금 낼 수 있는 카드 (한 장씩) */
export function playableCards(st: Pick<OnecardState, 'pile' | 'suit' | 'attack' | 's'>, hand: Card[]): Card[] {
  const r = ocRules(st.s);
  return legalPlays(hand, tableOf(st), r).filter((p) => p.length === 1).map((p) => p[0]);
}

export { rankOf, suitOf };
