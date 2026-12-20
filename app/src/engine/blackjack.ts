// 블랙잭 (설계안 1-3): 모두가 AI 딜러 한 명과 동시에 대결한다.
// 진행: 배틀칩 걸기(10초) → 카드 2장씩 → 모두 동시에 히트 / 스탠드 / 더블 (20초) → 딜러 공개 → 정산
// 배틀칩: 건 만큼 딜러(은행)와 주고받고, 블랙잭은 1.5배 (설계안 7-6).
// 숨은 정보: 신발(덱 순서)과 딜러 두 번째 카드. 덱은 publicView 에 넣지 않고, 딜러 두 번째 카드는 딜러 차례 전까지 가린다.
// 내 패는 모두에게 공개라서 privateView 는 없다.
import { rngInt } from './rng';
import {
  type Card, type MoveOptions, BETS, MIN_BET, fitBet, handValue, hiLo, isBlackjack, newShoe, npcBet,
  npcInsure, npcMove, pointOf, basicMove,
} from './blackjackMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface BlackjackSettings {
  decks: 1 | 2 | 4 | 6;
  /** 딜러가 소프트 17에서: stand 멈춤 · hit 받기 */
  soft17: 'stand' | 'hit';
  bjPay: '3:2' | '6:5' | '1:1';
  double: OnOff;
  /** 스플릿 몇 번까지 (0 이면 끔) */
  split: 0 | 1 | 3;
  surrender: OnOff;
  insurance: OnOff;
  /** 판 수. 0 이면 시간제 (15분) */
  rounds: 0 | 5 | 10 | 20;
}

export const BLACKJACK_DEFAULTS: BlackjackSettings = {
  decks: 2, soft17: 'stand', bjPay: '3:2', double: 'on', split: 1, surrender: 'off', insurance: 'off', rounds: 10,
};

export const BET_MS = 10_000;
export const INSURANCE_MS = 8_000;
export const PLAY_MS = 20_000;
export const DEALER_STEP_MS = 800;
export const RESULT_MS = 4_000;
export const TIMED_MS = 15 * 60_000;
/** 덱을 이만큼 쓰면 다음 판 전에 다시 섞는다 (설계안 13장) */
export const RESHUFFLE_AT = 0.75;

export type Outcome = 'bj' | 'win' | 'push' | 'lose' | 'bust' | 'surrender';

export interface BjHand {
  cards: Card[];
  bet: number;
  done: boolean;
  doubled?: boolean;
  /** 스플릿으로 생긴 손 (21이 돼도 블랙잭이 아니다) */
  fromSplit?: boolean;
  surrender?: boolean;
  outcome?: Outcome;
  /** 이 손으로 늘거나 준 배틀칩 */
  net?: number;
}

export interface BjPlayer {
  /** 이번 판에 건 배틀칩 (0 이면 아직) */
  bet: number;
  hands: BjHand[];
  /** 지금 고르는 손 */
  active: number;
  /** 보험으로 낸 배틀칩 (−1 이면 안 하기로 함, 0 이면 아직) */
  insured: number;
  net: number;
  proxy?: boolean;
  npcAt?: number;
}

export interface BlackjackState extends BaseState {
  game: 'blackjack';
  s: BlackjackSettings;
  round: number;
  phase: 'wait' | 'bet' | 'insurance' | 'play' | 'dealer' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 시간제일 때 첫 판 시작 시각 */
  startedAt: number;
  participants: string[];
  players: Record<string, BjPlayer>;
  dealer: Card[];
  /** 딜러 두 번째 카드를 열었나 */
  holeShown: boolean;
  /** 신발 (숨은 정보) */
  shoe: Card[];
  shoeSize: number;
  /** 지금까지 공개된 카드의 하이로우 셈 (공개된 카드만으로 셈한 것) */
  rc: number;
  lastBet: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type BlackjackAction =
  | { type: 'bet'; amount: number }
  | { type: 'insure'; yes: boolean }
  | { type: 'hit' }
  | { type: 'stand' }
  | { type: 'double' }
  | { type: 'split' }
  | { type: 'surrender' };

const PAY: Record<BlackjackSettings['bjPay'], number> = { '3:2': 1.5, '6:5': 1.2, '1:1': 1 };

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

function ensureBank(st: BlackjackState, ctx: Ctx, seat: string): BlackjackState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function addChips(st: BlackjackState, seat: string, amount: number): BlackjackState {
  const b = st.bank[seat] ?? { n: 0, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { ...b, n: b.n + amount } } };
}

function setPlayer(st: BlackjackState, seat: string, patch: Partial<BjPlayer>): BlackjackState {
  return { ...st, players: { ...st.players, [seat]: { ...st.players[seat], ...patch } } };
}

function setHand(st: BlackjackState, seat: string, i: number, patch: Partial<BjHand>): BlackjackState {
  const p = st.players[seat];
  const hands = p.hands.map((h, j) => (j === i ? { ...h, ...patch } : h));
  return setPlayer(st, seat, { hands });
}

function thinkAt(st: BlackjackState, seat: string, now: number): BlackjackState {
  const d = rngInt(st.rng, 900, 2200);
  return setPlayer({ ...st, rng: d.state }, seat, { npcAt: now + d.value });
}

/** 카드 한 장 뽑기. 신발이 비면 (한 벌로 사람이 많을 때) 테이블에 없는 카드로 새로 섞는다 */
function draw(st0: BlackjackState, now: number, visible = true): { card: Card; st: BlackjackState } {
  let st = st0;
  if (st.shoe.length === 0) {
    const onTable = new Set<number>([...st.dealer, ...Object.values(st.players).flatMap((p) => p.hands.flatMap((h) => h.cards))]);
    const fresh = newShoe(st.s.decks, st.rng);
    st = {
      ...st, rng: fresh.rng, shoe: fresh.shoe.filter((c) => !onTable.has(c)), shoeSize: st.s.decks * 52, rc: 0,
      log: pushLog(st.log, { at: now, kind: 'shuffle' }),
    };
  }
  const [card, ...shoe] = st.shoe;
  return { card, st: { ...st, shoe, rc: visible ? st.rc + hiLo(card) : st.rc } };
}

const handDone = (h: BjHand) => h.done;
const playerDone = (p: BjPlayer | undefined) => !!p && p.hands.length > 0 && p.hands.every(handDone);
const allBet = (st: BlackjackState) => st.participants.every((x) => (st.players[x]?.bet ?? 0) > 0);
const allInsured = (st: BlackjackState) => st.participants.every((x) => (st.players[x]?.insured ?? 0) !== 0);
const allPlayed = (st: BlackjackState) => st.participants.every((x) => playerDone(st.players[x]));

export const isNatural = (h: BjHand) => !h.fromSplit && isBlackjack(h.cards);

export function moveOptions(st: Pick<BlackjackState, 's' | 'bank'>, seat: string, p: BjPlayer, h: BjHand): MoveOptions {
  const have = st.bank[seat]?.n ?? 0;
  const two = h.cards.length === 2;
  const splitAces = !!h.fromSplit && pointOf(h.cards[0]) === 11;
  return {
    canDouble: st.s.double === 'on' && two && !splitAces && have >= h.bet,
    canSplit: st.s.split > 0 && two && pointOf(h.cards[0]) === pointOf(h.cards[1]) && p.hands.length <= st.s.split && have >= h.bet,
    canSurrender: st.s.surrender === 'on' && two && p.hands.length === 1 && !h.fromSplit,
    h17: st.s.soft17 === 'hit',
  };
}

// ── 판 ──
function finished(st: BlackjackState, now: number): boolean {
  if (st.s.rounds === 0) return st.round > 0 && now >= st.startedAt + TIMED_MS;
  return st.round >= st.s.rounds;
}

function startRound(st0: BlackjackState, ctx: Ctx): BlackjackState {
  let st = st0;
  const now = ctx.now;
  if (finished(st, now)) {
    return { ...st, phase: 'final', phaseAt: now, log: pushLog(st.log, { at: now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length === 0) return { ...st, phase: 'wait', phaseAt: now, participants: [] };

  // 덱을 75% 넘게 썼으면 다시 섞는다
  let log = st.log;
  if (st.shoe.length <= st.shoeSize * (1 - RESHUFFLE_AT)) {
    const fresh = newShoe(st.s.decks, st.rng);
    st = { ...st, rng: fresh.rng, shoe: fresh.shoe, shoeSize: fresh.shoe.length, rc: 0 };
    log = pushLog(log, { at: now, kind: 'shuffle' });
  }
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const players: Record<string, BjPlayer> = {};
  for (const seat of participants) players[seat] = { bet: 0, hands: [], active: 0, insured: 0, net: 0 };
  st = {
    ...st, participants, players, dealer: [], holeShown: false,
    round: st.round + 1, phase: 'bet', phaseAt: now, deadline: now + BET_MS,
    startedAt: st.round === 0 ? now : st.startedAt,
    log: pushLog(log, { at: now, kind: 'round', n: st.round + 1 }),
  };
  for (const seat of participants) st = thinkAt(st, seat, now);
  return st;
}

function placeBet(st0: BlackjackState, seat: string, amount: number, now: number): BlackjackState {
  let st = st0;
  let b = st.bank[seat] ?? { n: 0, debt: 0 };
  if (b.n < MIN_BET) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    st = { ...st, log: pushLog(st.log, { at: now, kind: 'loan', seats: [seat], n: LOAN }) };
  }
  const bet = Math.min(amount, b.n);
  st = { ...st, bank: { ...st.bank, [seat]: { ...b, n: b.n - bet } }, lastBet: { ...st.lastBet, [seat]: bet } };
  return setPlayer(st, seat, { bet });
}

/** 카드 나누기: 사람마다 한 장씩, 딜러 한 장, 다시 사람마다 한 장, 딜러 엎은 카드 */
function deal(st0: BlackjackState, now: number): BlackjackState {
  let st = st0;
  const hands: Record<string, Card[]> = Object.fromEntries(st.participants.map((x) => [x, []]));
  const dealer: Card[] = [];
  for (let k = 0; k < 2; k++) {
    for (const seat of st.participants) {
      const d = draw(st, now);
      st = d.st;
      hands[seat].push(d.card);
    }
    const d = draw(st, now, k === 0); // 두 번째 카드는 엎어 둔다 (셈에 넣지 않는다)
    st = d.st;
    dealer.push(d.card);
  }
  const players = { ...st.players };
  let log = st.log;
  const naturals: string[] = [];
  for (const seat of st.participants) {
    const h: BjHand = { cards: hands[seat], bet: players[seat].bet, done: false };
    if (isNatural(h)) {
      h.done = true;
      naturals.push(seat);
    }
    players[seat] = { ...players[seat], hands: [h], active: 0 };
  }
  if (naturals.length > 0) log = pushLog(log, { at: now, kind: 'bjnat', seats: naturals });
  st = { ...st, players, dealer, holeShown: false, log };
  if (st.s.insurance === 'on' && pointOf(dealer[0]) === 11) {
    st = { ...st, phase: 'insurance', phaseAt: now, deadline: now + INSURANCE_MS };
    for (const seat of st.participants) st = thinkAt(st, seat, now);
    return st;
  }
  return peek(st, now);
}

/** 딜러가 A · 10 을 보이면 몰래 블랙잭인지 본다. 블랙잭이면 바로 열고 정산 */
function peek(st0: BlackjackState, now: number): BlackjackState {
  let st = st0;
  const up = pointOf(st.dealer[0]);
  if ((up === 11 || up === 10) && isBlackjack(st.dealer)) {
    st = { ...st, holeShown: true, rc: st.rc + hiLo(st.dealer[1]), log: pushLog(st.log, { at: now, kind: 'dbj' }) };
    return settle(st, now);
  }
  st = { ...st, phase: 'play', phaseAt: now, deadline: now + PLAY_MS };
  for (const seat of st.participants) st = thinkAt(st, seat, now);
  return allPlayed(st) ? startDealer(st, now) : st;
}

/** 다음에 고를 손으로 넘어간다 */
function advance(st: BlackjackState, seat: string): BlackjackState {
  const p = st.players[seat];
  const next = p.hands.findIndex((h) => !h.done);
  return setPlayer(st, seat, { active: next < 0 ? p.hands.length - 1 : next });
}

function doMove(st0: BlackjackState, seat: string, move: BlackjackAction['type'], now: number): BlackjackState | { error: string } {
  let st = st0;
  const p = st.players[seat];
  const i = p.active;
  const h = p.hands[i];
  if (!h || h.done) return { error: '이번 판은 벌써 끝냈어요' };
  const o = moveOptions(st, seat, p, h);
  switch (move) {
    case 'hit': {
      const d = draw(st, now);
      st = d.st;
      const cards = [...h.cards, d.card];
      const t = handValue(cards).total;
      st = setHand(st, seat, i, { cards, done: t >= 21 });
      break;
    }
    case 'stand':
      st = setHand(st, seat, i, { done: true });
      break;
    case 'double': {
      if (st.s.double !== 'on') return { error: '더블은 꺼져 있어요' };
      if (h.cards.length !== 2) return { error: '더블은 처음 두 장일 때만 해요' };
      if (!o.canDouble) return { error: '배틀칩이 모자라서 더블을 못 해요' };
      st = addChips(st, seat, -h.bet);
      const d = draw(st, now);
      st = setHand(d.st, seat, i, { cards: [...h.cards, d.card], bet: h.bet * 2, doubled: true, done: true });
      break;
    }
    case 'split': {
      if (st.s.split === 0) return { error: '스플릿은 꺼져 있어요' };
      if (h.cards.length !== 2 || pointOf(h.cards[0]) !== pointOf(h.cards[1])) return { error: '같은 숫자 두 장일 때만 나눠요' };
      if (p.hands.length > st.s.split) return { error: '더는 나눌 수 없어요' };
      if (!o.canSplit) return { error: '배틀칩이 모자라서 못 나눠요' };
      st = addChips(st, seat, -h.bet);
      const aces = pointOf(h.cards[0]) === 11;
      const a = draw(st, now);
      const b = draw(a.st, now);
      st = b.st;
      const mk = (c0: Card, c1: Card): BjHand => {
        const cards = [c0, c1];
        // A 를 나누면 한 장씩만 받는다. 21 이 되면 자동으로 멈춤
        return { cards, bet: h.bet, fromSplit: true, done: aces || handValue(cards).total >= 21 };
      };
      const hands = [...p.hands];
      hands.splice(i, 1, mk(h.cards[0], a.card), mk(h.cards[1], b.card));
      st = setPlayer(st, seat, { hands });
      break;
    }
    case 'surrender':
      if (!o.canSurrender) return { error: st.s.surrender !== 'on' ? '항복은 꺼져 있어요' : '항복은 처음 두 장일 때만 해요' };
      st = setHand(st, seat, i, { surrender: true, done: true });
      break;
    default:
      return { error: '모르는 행동이에요' };
  }
  return advance(st, seat);
}

// ── 딜러 · 정산 ──
const liveHands = (st: BlackjackState) => st.participants.some((x) =>
  (st.players[x]?.hands ?? []).some((h) => !h.surrender && !isNatural(h) && handValue(h.cards).total <= 21));

function startDealer(st: BlackjackState, now: number): BlackjackState {
  return { ...st, phase: 'dealer', phaseAt: now, deadline: 0, holeShown: true, rc: st.rc + hiLo(st.dealer[1]) };
}

function dealerWants(st: BlackjackState): boolean {
  if (!liveHands(st)) return false;
  const v = handValue(st.dealer);
  return v.total < 17 || (v.total === 17 && v.soft && st.s.soft17 === 'hit');
}

function settle(st0: BlackjackState, now: number): BlackjackState {
  let st = st0;
  const dv = handValue(st.dealer).total;
  const dealerBj = isBlackjack(st.dealer);
  const players = { ...st.players };
  const winners: string[] = [];
  for (const seat of st.participants) {
    const p = players[seat];
    let net = 0;
    let back = 0;
    const hands = p.hands.map((h) => {
      const t = handValue(h.cards).total;
      let outcome: Outcome;
      let ret = 0;
      if (h.surrender) { outcome = 'surrender'; ret = Math.floor(h.bet / 2); }
      else if (isNatural(h)) {
        if (dealerBj) { outcome = 'push'; ret = h.bet; }
        else { outcome = 'bj'; ret = h.bet + Math.floor(h.bet * PAY[st.s.bjPay]); }
      } else if (t > 21) outcome = 'bust';
      else if (dealerBj) outcome = 'lose';
      else if (dv > 21 || t > dv) { outcome = 'win'; ret = h.bet * 2; }
      else if (t === dv) { outcome = 'push'; ret = h.bet; }
      else outcome = 'lose';
      back += ret;
      net += ret - h.bet;
      return { ...h, done: true, outcome, net: ret - h.bet };
    });
    if (p.insured > 0) {
      if (dealerBj) { back += p.insured * 3; net += p.insured * 2; } else net -= p.insured;
    }
    if (back > 0) st = addChips(st, seat, back);
    players[seat] = { ...p, hands, net };
    if (net > 0) winners.push(seat);
  }
  return {
    ...st, players, holeShown: true, phase: 'result', phaseAt: now, deadline: 0,
    log: pushLog(st.log, { at: now, kind: 'bjres', seats: winners, n: dealerBj ? 0 : dv }),
  };
}

// ── NPC · 대리 ──
/** NPC 가 보는 것 (모두 공개 정보): 내 패 · 딜러 보이는 카드 · 공개된 카드 셈 · 남은 카드 수 */
export function npcInput(st: BlackjackState, seat: string) {
  const p = st.players[seat];
  const h = p.hands[p.active];
  return { cards: h.cards, up: st.dealer[0], rc: st.rc, cardsLeft: st.shoe.length, options: moveOptions(st, seat, p, h) };
}

function markProxy(st: BlackjackState, seat: string, now: number): BlackjackState {
  const p = st.players[seat];
  if (!p || p.proxy) return st;
  return { ...setPlayer(st, seat, { proxy: true }), log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

function npcBetStep(st: BlackjackState, seat: string, level: NpcLevel, now: number): BlackjackState {
  const have = st.bank[seat]?.n ?? 0;
  const b = npcBet(level, st.rc, st.shoe.length, have < MIN_BET ? have + LOAN : have, st.rng);
  return placeBet({ ...st, rng: b.rng }, seat, b.bet, now);
}

function insure(st: BlackjackState, seat: string, yes: boolean): BlackjackState {
  const p = st.players[seat];
  const half = Math.floor(p.bet / 2);
  if (yes && (st.bank[seat]?.n ?? 0) >= half && half > 0) return setPlayer(addChips(st, seat, -half), seat, { insured: half });
  return setPlayer(st, seat, { insured: -1 });
}

/** 시간이 다 되면: 더블 · 스플릿 없이 기본 전략표대로 받기 · 멈춤만 해서 마무리한다 */
function autoFinish(st0: BlackjackState, seat: string, now: number): BlackjackState {
  let st = st0;
  for (let guard = 0; guard < 30 && !playerDone(st.players[seat]); guard++) {
    const p = st.players[seat];
    const h = p.hands[p.active];
    const move = basicMove(h.cards, st.dealer[0], { canDouble: false, canSplit: false, canSurrender: false, h17: st.s.soft17 === 'hit' });
    const r = doMove(st, seat, move === 'hit' ? 'hit' : 'stand', now);
    if ('error' in r) break;
    st = r;
  }
  return st;
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const blackjack: GameRules<BlackjackState, BlackjackAction, Partial<BlackjackSettings>> = {
  id: 'blackjack',
  title: '블랙잭',
  rulesVersion: 1,
  defaultSettings: BLACKJACK_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [{ value: 5, label: '5' }, { value: 10, label: '10' }, { value: 20, label: '20' }, { value: 0, label: '15분' }] },
    { key: 'decks', label: '덱 수', options: [1, 2, 4, 6].map((v) => ({ value: v, label: `${v}벌` })) },
    { key: 'double', label: '더블다운', help: '처음 두 장일 때 건 만큼 더 걸고 딱 한 장만 받아요', options: onOff },
    { key: 'split', label: '스플릿', help: '같은 숫자 두 장이면 두 손으로 나눠요', options: [{ value: 0, label: '끔' }, { value: 1, label: '1번' }, { value: 3, label: '3번' }] },
    { key: 'surrender', label: '항복', help: '처음 두 장을 보고 포기하면 건 것의 반을 돌려받아요', options: onOff },
    { key: 'insurance', label: '보험', help: '딜러가 A 를 보이면 건 것의 반을 더 걸어요. 딜러가 블랙잭이면 2배로 받아요', options: onOff },
    { key: 'soft17', label: '딜러 소프트 17', help: 'A 가 들어간 17에서 딜러가', options: [{ value: 'stand', label: '멈춤' }, { value: 'hit', label: '받음' }] },
    { key: 'bjPay', label: '블랙잭 배당', options: [{ value: '3:2', label: '3:2' }, { value: '6:5', label: '6:5' }, { value: '1:1', label: '1:1' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s = normSettings(settings);
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const fresh = newShoe(s.decks, seed >>> 0);
    const st: BlackjackState = {
      game: 'blackjack', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, startedAt: ctx.now,
      participants: [], players: {}, dealer: [], holeShown: false,
      shoe: fresh.shoe, shoeSize: fresh.shoe.length, rc: 0, lastBet: {},
      bank, startNet, rng: fresh.rng, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    const p = st.players[seat];
    if (!st.participants.includes(seat) || !p) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'bet') {
      if (st.phase !== 'bet') return { error: '지금은 걸 수 없어요' };
      if (p.bet > 0) return { error: '벌써 걸었어요' };
      const amount = Number(a.amount);
      if (!BETS.includes(amount)) return { error: '걸 수 없는 크기예요' };
      const have = st.bank[seat]?.n ?? 0;
      if (have >= MIN_BET && amount > have) return { error: '배틀칩이 모자라요' };
      const next = placeBet(st, seat, have < MIN_BET ? MIN_BET : amount, now);
      return allBet(next) ? deal(next, now) : next;
    }
    if (a?.type === 'insure') {
      if (st.phase !== 'insurance') return { error: '지금은 보험을 할 수 없어요' };
      if (p.insured !== 0) return { error: '벌써 골랐어요' };
      const next = insure(st, seat, !!a.yes);
      return allInsured(next) ? peek(next, now) : next;
    }
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    const r = doMove(st, seat, a?.type, now);
    if ('error' in r) return r;
    return allPlayed(r) ? startDealer(r, now) : r;
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'dealer') {
      if (now < st.phaseAt + DEALER_STEP_MS) return null;
      if (!dealerWants(st)) return settle(st, now);
      const d = draw(st, now);
      return { ...d.st, dealer: [...st.dealer, d.card], phaseAt: now };
    }

    // bet · insurance · play: NPC 와 자리 비운 사람은 생각하는 척한 뒤 스스로, 시간이 다 되면 대신 마무리
    let next = st;
    const timeUp = now >= st.deadline;
    for (const seat of st.participants) {
      const p = next.players[seat];
      if (!p) continue;
      const waiting = st.phase === 'bet' ? p.bet === 0 : st.phase === 'insurance' ? p.insured === 0 : !playerDone(p);
      if (!waiting) continue;
      const info = ctx.seats.find((x) => x.id === seat);
      const isNpc = !!info?.isNpc;
      const proxy = !isNpc && (!info || needsProxy(info));
      const level = isNpc ? levelOf(ctx, seat) : 'normal';
      if ((isNpc || proxy) && now >= (p.npcAt ?? 0)) {
        if (proxy) next = markProxy(next, seat, now);
        if (st.phase === 'bet') {
          next = proxy ? placeBet(next, seat, fitBet(next.lastBet[seat] ?? MIN_BET, next.bank[seat]?.n ?? 0), now)
            : npcBetStep(next, seat, level, now);
        } else if (st.phase === 'insurance') {
          next = insure(next, seat, npcInsure(level, next.rc, next.shoe.length));
        } else {
          const r = doMove(next, seat, npcMove(npcInput(next, seat), level), now);
          next = 'error' in r ? autoFinish(next, seat, now) : thinkAt(r, seat, now);
        }
      } else if (timeUp) {
        if (st.phase === 'bet') next = placeBet(next, seat, fitBet(next.lastBet[seat] ?? MIN_BET, next.bank[seat]?.n ?? 0), now);
        else if (st.phase === 'insurance') next = insure(next, seat, false);
        else next = autoFinish(next, seat, now);
      }
    }
    if (next.phase === 'bet' && allBet(next)) return deal(next, now);
    if (next.phase === 'insurance' && allInsured(next)) return peek(next, now);
    if (next.phase === 'play' && allPlayed(next)) return startDealer(next, now);
    return next === st ? null : next;
  },

  publicView(st) {
    const { rng: _rng, shoe, rc: _rc, ...rest } = st;
    // 딜러 두 번째 카드는 딜러 차례 전까지 가린다. 덱은 남은 장수만
    const dealer = st.holeShown ? st.dealer : st.dealer.slice(0, 1);
    return { ...rest, dealer, cardsLeft: shoe.length };
  },

  privateView() {
    return null;
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<BlackjackState>;
    const players: Record<string, BjPlayer> = {};
    for (const [seat, p] of Object.entries(r.players ?? {})) {
      players[seat] = {
        ...p,
        bet: p?.bet ?? 0,
        hands: (p?.hands ?? []).map((h) => ({ ...h, cards: h?.cards ?? [], bet: h?.bet ?? 0, done: !!h?.done })),
        active: p?.active ?? 0,
        insured: p?.insured ?? 0,
        net: p?.net ?? 0,
      };
    }
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'blackjack',
      s: normSettings(r.s),
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      startedAt: r.startedAt ?? 0,
      participants: r.participants ?? [],
      players,
      dealer: r.dealer ?? [],
      holeShown: !!r.holeShown,
      shoe: r.shoe ?? [],
      shoeSize: r.shoeSize ?? 0,
      rc: r.rc ?? 0,
      lastBet: r.lastBet ?? {},
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};

function normSettings(raw: Partial<BlackjackSettings> | undefined): BlackjackSettings {
  const s = { ...BLACKJACK_DEFAULTS, ...(raw ?? {}) };
  const num = <T extends number>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(Number(v) as T) ? (Number(v) as T) : d);
  return {
    ...s,
    decks: num(s.decks, [1, 2, 4, 6] as const, BLACKJACK_DEFAULTS.decks),
    split: num(s.split, [0, 1, 3] as const, BLACKJACK_DEFAULTS.split),
    rounds: num(s.rounds, [0, 5, 10, 20] as const, BLACKJACK_DEFAULTS.rounds),
  };
}
