// 훌라 (확장안 3-4): 7장씩 받고, 차례마다 덱이나 버린 더미에서 한 장 가져와 등록 · 붙이기를 하고 한 장 버린다.
// 같은 숫자 3~4장 · 같은 모양 이어진 3장 이상을 등록, 7은 한 장만으로도 등록. 손패를 먼저 다 내면 이긴다.
// 한 번도 등록 안 하고 한 차례에 다 내면 「훌라」 (배틀칩 1.5배).
// 바닐라 = 가장 널리 쓰는 기본 규칙, 하우스룰은 꺼진 스위치 (오빠 정함, 2026-12-20).
// 숨은 정보: 손패 · 덱 순서 · NPC 땡큐 시각. 버린 더미 · 등록 묶음 · 손패 장수는 공개.
import { type Card, BW_JOKER, COLOR_JOKER, FULL_52 } from './cards';
import { rngInt, shuffle } from './rng';
import {
  type Meld, type MeldRules, type UseCard, bestMelds, canAttach, cardPoints, handPoints, isMeld, npcDiscard, npcStop,
  npcTake, npcThanks, sortMeld, usesOf, attachMoves,
} from './hulaMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface HulaSettings {
  rounds: 1 | 3 | 5;
  time: 20 | 30 | 60;
  /** 남은 점수 1점당 배틀칩 */
  perPoint: 1 | 2 | 5;
  /** 버린 카드를 가져오면 그 카드로 바로 등록해야 한다 (끄면 그냥 가져와도 됨) */
  takeMeld: OnOff;
  /** 7은 한 장만으로도 등록 (끄면 7은 남의 묶음에만 붙인다) */
  seven: OnOff;
  /** 땡큐: 남 차례에 방금 버린 카드로 바로 등록할 수 있으면 가져간다 */
  thanks: OnOff;
  /** 붙이기: after = 내가 한 번 등록한 뒤에만 · any = 처음부터 */
  attach: 'after' | 'any';
  /** Q-K-A 도 이어진 것으로 */
  wrap: OnOff;
  /** 둘이 하면 10장씩 */
  duo10: OnOff;
  // ── 하우스룰 (기본 끔) ──
  /** 훌라로 이기면 2배 (바닐라 1.5배) */
  hula2x: OnOff;
  /** 스톱: 내 차례 처음에 「스톱!」, 모두 공개해서 점수가 가장 낮은 사람이 이김. 틀리면 2배로 낸다 */
  stop: OnOff;
  /** 조커 두 장을 넣고 아무 카드 대신 */
  jokers: OnOff;
  /** 처음 등록은 묶음 하나가 30점 이상 */
  firstMin: 0 | 30;
}

export const HULA_DEFAULTS: HulaSettings = {
  rounds: 1, time: 30, perPoint: 1, takeMeld: 'on', seven: 'on', thanks: 'on', attach: 'after', wrap: 'off', duo10: 'off',
  hula2x: 'off', stop: 'off', jokers: 'off', firstMin: 0,
};

export const MAX_PLAYERS = 5;
export const HAND = 7;
export const THANKS_MS = 3_000;
export const RESULT_MS = 7_000;
/** 혹시 끝나지 않는 판을 막는 차례 수 상한 */
export const MAX_TURNS = 400;

export type HowEnd = 'out' | 'hula' | 'deck' | 'stop';

export interface HulaState extends BaseState {
  game: 'hula';
  s: HulaSettings;
  round: number;
  phase: 'wait' | 'draw' | 'meld' | 'thanks' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 손패 (숨은 정보) */
  hands: Record<string, Card[]>;
  /** 덱 (숨은 정보) */
  deck: Card[];
  /** 버린 더미 (공개, 마지막이 맨 위) */
  discard: Card[];
  /** 방금 버린 것 (공개) */
  lastDiscard: { seat: string; card: Card; at: number } | null;
  melds: Meld[];
  nextMeldId: number;
  /** 한 번이라도 등록했나 (공개) */
  registered: Record<string, boolean>;
  turn: string;
  /** 이번 차례가 시작될 때 등록한 적이 있었나 (훌라 판정) */
  turnReg: boolean;
  /** 이번 차례에 어디서 가져왔나 (공개) */
  drew: 'deck' | 'discard' | 'thanks' | null;
  turns: number;
  /** 땡큐 받는 마감 · 안 하기로 한 사람 */
  thanksEnd: number;
  thanksPassed: string[];
  /** NPC 가 땡큐를 누를 시각 (숨은 정보) */
  thanksNpc: Record<string, number>;
  /** 판 끝: 남은 점수 · 어떻게 끝났나 · 스톱한 사람 */
  pts: Record<string, number>;
  how: HowEnd | '';
  stopBy: string;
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

export type HulaAction =
  | { type: 'draw' }
  /** 버린 카드 가져오기: cards = 같이 등록할 손패 카드, to = 붙일 묶음 */
  | { type: 'take'; cards?: Card[]; to?: number }
  | { type: 'meld'; cards: Card[] }
  | { type: 'attach'; cards: Card[]; to: number }
  | { type: 'discard'; card: Card }
  | { type: 'thanks'; cards?: Card[]; to?: number }
  | { type: 'pass' }
  | { type: 'stop' };

export const rulesOf = (s: HulaSettings): MeldRules => ({ jokers: s.jokers === 'on', wrap: s.wrap === 'on', seven: s.seven === 'on' });

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  const auto = npc || !info || needsProxy(info);
  return { auto, npc, level: npc ? levelOf(ctx, seat) : 'normal' };
}

export function nextOf(st: Pick<HulaState, 'participants'>, seat: string): string {
  const i = st.participants.indexOf(seat);
  return i < 0 ? seat : st.participants[(i + 1) % st.participants.length];
}

const sortHand = (h: Card[]) => [...h].sort((a, b) => (a >= 52 ? 99 : a % 13) - (b >= 52 ? 99 : b % 13) || a - b);

function ensureBank(st: HulaState, ctx: Ctx, seat: string): HulaState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function pay(st: HulaState, from: string, to: string, amount: number, now: number): HulaState {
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

function thinkAt(st: HulaState, now: number, lo = 900, hi = 2000): HulaState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

const deckOf = (s: HulaSettings): Card[] => (s.jokers === 'on' ? [...FULL_52, BW_JOKER, COLOR_JOKER] : [...FULL_52]);
const canAttachNow = (st: HulaState, seat: string) => st.s.attach === 'any' || !!st.registered[seat];
const minFor = (st: HulaState, seat: string) => (st.registered[seat] ? 0 : st.s.firstMin);

// ── 판 시작 · 끝 ──
function startRound(st0: HulaState, ctx: Ctx): HulaState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  // 첫 판은 방장 다음 사람부터, 다음 판은 지난 판 꼴찌부터
  const first = st.round === 0
    ? participants[1 % participants.length]
    : participants.includes(st.lastLoser) ? st.lastLoser : participants[0];
  const sh = shuffle(deckOf(st.s), st.rng);
  const deck = [...sh.items];
  const n = participants.length === 2 && st.s.duo10 === 'on' ? 10 : HAND;
  const hands: Record<string, Card[]> = {};
  for (const x of participants) hands[x] = [];
  for (let k = 0; k < n; k++) for (const x of participants) hands[x].push(deck.shift()!);
  for (const x of participants) hands[x] = sortHand(hands[x]);
  const discard = [deck.shift()!];
  const round = st.round + 1;
  return thinkAt({
    ...st,
    round, phase: 'draw', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, hands, deck, discard, lastDiscard: null, melds: [], nextMeldId: 1,
    registered: Object.fromEntries(participants.map((x) => [x, false])),
    turn: first, turnReg: false, drew: null, turns: 0, thanksEnd: 0, thanksPassed: [], thanksNpc: {},
    pts: {}, how: '', stopBy: '', winners: [], ranking: [], payout: {}, proxy: {},
    rng: sh.state, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  }, ctx.now);
}

function endRound(st0: HulaState, winner: string, how: HowEnd, now: number, stopBy = ''): HulaState {
  let st = st0;
  const pts: Record<string, number> = {};
  for (const x of st.participants) pts[x] = handPoints(st.hands[x] ?? []);
  const mult = how === 'hula' ? (st.s.hula2x === 'on' ? 2 : 1.5) : 1;
  const payout: Record<string, number> = {};
  let gain = 0;
  for (const x of st.participants) {
    if (x === winner) continue;
    // 스톱이 틀리면 스톱한 사람이 2배로 낸다
    const k = how === 'stop' && stopBy && stopBy !== winner && x === stopBy ? 2 : 1;
    const amount = Math.ceil(pts[x] * st.s.perPoint * mult * k);
    st = pay(st, x, winner, amount, now);
    payout[x] = -amount;
    gain += amount;
  }
  payout[winner] = gain;
  const rest = st.participants.filter((x) => x !== winner).sort((a, b) => pts[a] - pts[b]);
  const ranking = [winner, ...rest];
  let log = st.log;
  if (how === 'hula') log = pushLog(log, { at: now, kind: 'hhula', seats: [winner] });
  if (how === 'stop') log = pushLog(log, { at: now, kind: 'hstop', seats: [stopBy, winner], n: stopBy === winner ? 1 : 0 });
  log = pushLog(log, { at: now, kind: 'hwin', seats: [winner], n: gain });
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, thanksEnd: 0, thanksPassed: [], thanksNpc: {},
    pts, how, stopBy, winners: [winner], ranking, payout, lastLoser: ranking[ranking.length - 1], log,
  };
}

/** 점수가 가장 낮은 사람 (같으면 지금 차례에 가까운 사람) */
function lowest(st: HulaState, from: string): string {
  const i = st.participants.indexOf(from);
  const order = [...st.participants.slice(i), ...st.participants.slice(0, i)];
  return [...order].sort((a, b) => handPoints(st.hands[a] ?? []) - handPoints(st.hands[b] ?? []))[0];
}

function startTurn(st: HulaState, seat: string, now: number): HulaState {
  if (st.turns >= MAX_TURNS) return endRound(st, lowest(st, seat), 'deck', now);
  return thinkAt({
    ...st, phase: 'draw', turn: seat, turnReg: !!st.registered[seat], drew: null, turns: st.turns + 1,
    deadline: now + st.s.time * 1000, thanksEnd: 0, thanksPassed: [], thanksNpc: {},
  }, now);
}

/** 손패를 다 냈으면 이긴다 */
function checkOut(st: HulaState, seat: string, now: number): HulaState {
  if ((st.hands[seat] ?? []).length > 0) return st;
  return endRound(st, seat, st.turnReg ? 'out' : 'hula', now);
}

// ── 등록 · 붙이기 ──
function addMeld(st: HulaState, seat: string, cards: Card[], now: number): HulaState {
  const solo7 = cards.length === 1;
  const meld: Meld = { id: st.nextMeldId, owner: seat, cards: sortMeld(cards, st.s.wrap === 'on'), solo7 };
  return {
    ...st,
    hands: { ...st.hands, [seat]: (st.hands[seat] ?? []).filter((c) => !cards.includes(c)) },
    melds: [...st.melds, meld], nextMeldId: st.nextMeldId + 1,
    registered: { ...st.registered, [seat]: true },
    log: pushLog(st.log, { at: now, kind: 'hmeld', seats: [seat], n: cards.length }),
  };
}

function addAttach(st: HulaState, seat: string, cards: Card[], to: number): HulaState {
  return {
    ...st,
    hands: { ...st.hands, [seat]: (st.hands[seat] ?? []).filter((c) => !cards.includes(c)) },
    melds: st.melds.map((m) => (m.id === to ? { ...m, cards: sortMeld([...m.cards, ...cards], st.s.wrap === 'on') } : m)),
  };
}

/** 버린 카드를 손에 넣고 바로 쓴다 (가져오기 · 땡큐 공통). 틀리면 오류 글 */
function useDiscard(st: HulaState, seat: string, use: UseCard, mustUse: boolean, now: number): HulaState | { error: string } {
  const top = st.discard[st.discard.length - 1];
  if (top === undefined) return { error: '버린 카드가 없어요' };
  const hand = st.hands[seat] ?? [];
  const cards = (Array.isArray(use.cards) ? use.cards : []).map(Number);
  if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return { error: '내 손에 없는 카드예요' };
  const r = rulesOf(st.s);
  let next: HulaState = { ...st, discard: st.discard.slice(0, -1), hands: { ...st.hands, [seat]: [...hand, top] } };
  if (use.to !== undefined && use.to !== null) {
    const m = st.melds.find((x) => x.id === Number(use.to));
    if (!m) return { error: '그런 묶음이 없어요' };
    if (!canAttachNow(st, seat)) return { error: '한 번 등록한 뒤에 붙일 수 있어요' };
    if (!canAttach(m, [top, ...cards], r)) return { error: '그 묶음에는 못 붙여요' };
    next = addAttach(next, seat, [top, ...cards], m.id);
  } else if (cards.length > 0 || mustUse) {
    const all = [top, ...cards];
    if (!isMeld(all, r)) return { error: '버린 카드로 바로 등록해야 해요' };
    if (handPoints(all) < minFor(st, seat)) return { error: `처음 등록은 ${st.s.firstMin}점 이상이에요` };
    next = addMeld(next, seat, all, now);
  }
  return next;
}

function doDiscard(st0: HulaState, seat: string, card: Card, ctx: Ctx): HulaState {
  const now = ctx.now;
  let st: HulaState = {
    ...st0,
    hands: { ...st0.hands, [seat]: (st0.hands[seat] ?? []).filter((c) => c !== card) },
    discard: [...st0.discard, card],
    lastDiscard: { seat, card, at: now },
  };
  if ((st.hands[seat] ?? []).length === 0) return endRound(st, seat, st.turnReg ? 'out' : 'hula', now);
  if (st.s.thanks !== 'on') return startTurn(st, nextOf(st, seat), now);
  // 땡큐 받는 시간: NPC 는 누를 시각을 정해 둔다
  let rng = st.rng;
  const thanksNpc: Record<string, number> = {};
  const r = rulesOf(st.s);
  for (const x of st.participants) {
    if (x === seat) continue;
    const a = autoOf(ctx, x);
    if (!a.auto) continue;
    const d = npcThanks(card, st.hands[x] ?? [], canAttachNow(st, x) ? st.melds : [], r, canAttachNow(st, x), minFor(st, x), a.level, rng);
    rng = d.rng;
    if (d.use) thanksNpc[x] = now + d.ms;
  }
  st = { ...st, rng, phase: 'thanks', phaseAt: now, thanksEnd: now + THANKS_MS, thanksPassed: [], thanksNpc, deadline: 0 };
  return closeThanks(st, ctx);
}

/** 땡큐할 수 있는 사람 (사람은 손패로 쓸 수 있을 때만, NPC 는 누르기로 한 것만) */
export function thanksOpen(st: HulaState, ctx: Ctx): string[] {
  const card = st.lastDiscard?.card;
  if (card === undefined || st.phase !== 'thanks') return [];
  const r = rulesOf(st.s);
  return st.participants.filter((x) => {
    if (x === st.lastDiscard!.seat || st.thanksPassed.includes(x)) return false;
    if (autoOf(ctx, x).auto) return st.thanksNpc[x] !== undefined;
    return usesOf(card, st.hands[x] ?? [], canAttachNow(st, x) ? st.melds : [], r, canAttachNow(st, x), minFor(st, x)).length > 0;
  });
}

function closeThanks(st: HulaState, ctx: Ctx): HulaState {
  if (st.phase !== 'thanks') return st;
  if (thanksOpen(st, ctx).length > 0 && ctx.now <= st.thanksEnd) return st;
  return startTurn(st, nextOf(st, st.lastDiscard?.seat ?? st.turn), ctx.now);
}

function doThanks(st0: HulaState, seat: string, use: UseCard, now: number): HulaState | { error: string } {
  const st1: HulaState = { ...st0, turn: seat, turnReg: !!st0.registered[seat], turns: st0.turns + 1 };
  const r = useDiscard(st1, seat, use, true, now);
  if ('error' in r) return r;
  const st: HulaState = {
    ...r, phase: 'meld', drew: 'thanks', thanksEnd: 0, thanksPassed: [], thanksNpc: {},
    deadline: now + st0.s.time * 1000,
    log: pushLog(r.log, { at: now, kind: 'hthanks', seats: [seat] }),
  };
  return checkOut(thinkAt(st, now), seat, now);
}

function doStop(st: HulaState, seat: string, now: number): HulaState {
  const low = lowest(st, seat);
  const mine = handPoints(st.hands[seat] ?? []);
  const winner = handPoints(st.hands[low] ?? []) === mine ? seat : low;
  return endRound(st, winner, 'stop', now, seat);
}

function drawDeck(st: HulaState, seat: string, now: number): HulaState {
  if (st.deck.length === 0) return endRound(st, lowest(st, seat), 'deck', now);
  const [c, ...deck] = st.deck;
  return thinkAt({ ...st, deck, hands: { ...st.hands, [seat]: [...(st.hands[seat] ?? []), c] }, phase: 'meld', drew: 'deck' }, now, 700, 1600);
}

// ── NPC · 대리 ──
/** NPC 가 고르는 버린 카드 쓰는 법 (내 차례) */
function npcDrawStep(st: HulaState, seat: string, level: NpcLevel, now: number): HulaState {
  const r = rulesOf(st.s);
  const hand = st.hands[seat] ?? [];
  if (st.s.stop === 'on') {
    const others = st.participants.filter((x) => x !== seat).map((x) => st.hands[x]?.length ?? 0);
    if (npcStop(handPoints(hand), others, level)) return doStop(st, seat, now);
  }
  const top = st.discard[st.discard.length - 1];
  if (top !== undefined) {
    const use = npcTake(top, hand, canAttachNow(st, seat) ? st.melds : [], r, canAttachNow(st, seat), minFor(st, seat), level);
    if (use) {
      const next = useDiscard(st, seat, use, st.s.takeMeld === 'on', now);
      if (!('error' in next)) return checkOut(thinkAt({ ...next, phase: 'meld', drew: 'discard' }, now, 700, 1600), seat, now);
    }
  }
  return drawDeck(st, seat, now);
}

/** NPC 등록 · 붙이기 · 버리기 */
function npcMeldStep(st0: HulaState, seat: string, level: NpcLevel, ctx: Ctx): HulaState {
  const now = ctx.now;
  const r = rulesOf(st0.s);
  let st = st0;
  for (const m of bestMelds(st.hands[seat] ?? [], r, minFor(st, seat))) {
    // 마지막 한 장은 버려야 하니 손을 다 비우는 등록은 그래도 한다 (다 내면 이긴다)
    st = addMeld(st, seat, m, now);
  }
  if (canAttachNow(st, seat) && level !== 'easy') {
    for (let k = 0; k < 8; k++) {
      const mv = attachMoves(st.hands[seat] ?? [], st.melds, r)[0];
      if (!mv) break;
      st = addAttach(st, seat, [mv.card], mv.to);
    }
  } else if (canAttachNow(st, seat)) {
    const mv = attachMoves(st.hands[seat] ?? [], st.melds, r)[0];
    if (mv) st = addAttach(st, seat, [mv.card], mv.to);
  }
  const hand = st.hands[seat] ?? [];
  if (hand.length === 0) return endRound(st, seat, st.turnReg ? 'out' : 'hula', now);
  const seen = new Set<Card>([...st.discard, ...st.melds.flatMap((m) => m.cards)]);
  const d = npcDiscard(hand, st.melds, r, level, st.rng, seen);
  return doDiscard({ ...st, rng: d.rng }, seat, d.card, ctx);
}

function markProxy(st: HulaState, seat: string, now: number): HulaState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];
const offOn = [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }];

export const hula: GameRules<HulaState, HulaAction, Partial<HulaSettings>> = {
  id: 'hula',
  title: '훌라',
  rulesVersion: 1,
  defaultSettings: HULA_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 3, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'time', label: '제한시간', options: [30, 20, 60].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'perPoint', label: '남은 점수 1점당', help: '판이 끝나면 1등에게 내요', options: [1, 2, 5].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'thanks', label: '땡큐', help: '남 차례에도 방금 버린 카드로 바로 등록할 수 있으면 가져가요', options: offOn },
    { key: 'seven', label: '7은 혼자 등록', help: '끄면 7도 다른 카드와 묶어야 해요', options: offOn },
    { key: 'takeMeld', label: '버린 카드는 바로 등록', help: '끄면 버린 카드를 그냥 가져와도 돼요', options: offOn },
    { key: 'attach', label: '붙이기', options: [{ value: 'after', label: '등록한 뒤에' }, { value: 'any', label: '처음부터' }] },
    { key: 'wrap', label: 'Q-K-A 이어짐', options: onOff },
    { key: 'duo10', label: '둘이면 10장씩', options: onOff },
    { key: 'hula2x', label: '훌라 2배', help: '훌라로 이기면 2배 (바닐라는 1.5배)', options: onOff },
    { key: 'stop', label: '스톱', help: '내 차례 처음에 「스톱!」. 점수가 가장 낮은 사람이 이기고, 틀리면 2배로 내요', options: onOff },
    { key: 'jokers', label: '조커', help: '조커 두 장을 넣고 아무 카드 대신 써요 (남으면 20점)', options: onOff },
    { key: 'firstMin', label: '처음 등록 최소 점수', options: [{ value: 0, label: '없음' }, { value: 30, label: '30점' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: HulaSettings = { ...HULA_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: HulaState = {
      game: 'hula', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {}, deck: [], discard: [],
      lastDiscard: null, melds: [], nextMeldId: 1, registered: {}, turn: '', turnReg: false, drew: null, turns: 0,
      thanksEnd: 0, thanksPassed: [], thanksNpc: {}, pts: {}, how: '', stopBy: '', winners: [], ranking: [], payout: {},
      lastLoser: '', proxy: {}, npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    const r = rulesOf(st.s);
    if (a?.type === 'thanks' || a?.type === 'pass') {
      if (st.phase !== 'thanks' || now > st.thanksEnd) return { error: '지금은 땡큐 할 때가 아니에요' };
      if (st.lastDiscard?.seat === seat) return { error: '내가 버린 카드예요' };
      if (st.thanksPassed.includes(seat)) return { error: '이번에는 넘기기로 했어요' };
      if (a.type === 'pass') return closeThanks({ ...st, thanksPassed: [...st.thanksPassed, seat] }, ctx);
      return doThanks(st, seat, { cards: a.cards ?? [], to: a.to }, now);
    }
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    const hand = st.hands[seat] ?? [];
    switch (a?.type) {
      case 'stop':
        if (st.s.stop !== 'on') return { error: '스톱은 꺼져 있어요' };
        if (st.phase !== 'draw') return { error: '스톱은 차례 처음에만 해요' };
        return doStop(st, seat, now);
      case 'draw':
        if (st.phase !== 'draw') return { error: '이미 가져왔어요' };
        return drawDeck(st, seat, now);
      case 'take': {
        if (st.phase !== 'draw') return { error: '이미 가져왔어요' };
        const next = useDiscard(st, seat, { cards: a.cards ?? [], to: a.to }, st.s.takeMeld === 'on', now);
        if ('error' in next) return next;
        return checkOut({ ...next, phase: 'meld', drew: 'discard' }, seat, now);
      }
      case 'meld': {
        if (st.phase !== 'meld') return { error: '먼저 한 장 가져와요' };
        const cards = (Array.isArray(a.cards) ? a.cards : []).map(Number);
        if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return { error: '내 손에 없는 카드예요' };
        if (!isMeld(cards, r)) return { error: '등록할 수 없는 묶음이에요' };
        if (handPoints(cards) < minFor(st, seat)) return { error: `처음 등록은 ${st.s.firstMin}점 이상이에요` };
        return checkOut(addMeld(st, seat, cards, now), seat, now);
      }
      case 'attach': {
        if (st.phase !== 'meld') return { error: '먼저 한 장 가져와요' };
        if (!canAttachNow(st, seat)) return { error: '한 번 등록한 뒤에 붙일 수 있어요' };
        const cards = (Array.isArray(a.cards) ? a.cards : []).map(Number);
        if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return { error: '내 손에 없는 카드예요' };
        const m = st.melds.find((x) => x.id === Number(a.to));
        if (!m) return { error: '그런 묶음이 없어요' };
        if (!canAttach(m, cards, r)) return { error: '그 묶음에는 못 붙여요' };
        return checkOut(addAttach(st, seat, cards, m.id), seat, now);
      }
      case 'discard': {
        if (st.phase !== 'meld') return { error: '먼저 한 장 가져와요' };
        const card = Number(a.card);
        if (!hand.includes(card)) return { error: '내 손에 없는 카드예요' };
        return doDiscard(st, seat, card, ctx);
      }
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
    if (st.phase === 'thanks') {
      const due = Object.entries(st.thanksNpc).filter(([x, t]) => t <= now && !st.thanksPassed.includes(x)).sort((a, b) => a[1] - b[1])[0];
      if (due && now <= st.thanksEnd) {
        const x = due[0];
        const card = st.lastDiscard!.card;
        const use = usesOf(card, st.hands[x] ?? [], canAttachNow(st, x) ? st.melds : [], rulesOf(st.s), canAttachNow(st, x), minFor(st, x))[0];
        const base = autoOf(ctx, x).npc ? st : markProxy(st, x, now);
        const r = use ? doThanks(base, x, use, now) : null;
        if (r && !('error' in r)) return r;
        return closeThanks({ ...st, thanksPassed: [...st.thanksPassed, x] }, ctx);
      }
      const closed = closeThanks(st, ctx);
      return closed === st ? null : closed;
    }
    const actor = st.turn;
    const a = autoOf(ctx, actor);
    if (a.auto && now >= st.npcAt) {
      const base = a.npc ? st : markProxy(st, actor, now);
      return st.phase === 'draw' ? npcDrawStep(base, actor, a.level, now) : npcMeldStep(base, actor, a.level, ctx);
    }
    // 시간이 다 되면: 덱에서 한 장, 그다음 가장 높은 카드를 버린다
    if (now >= st.deadline) {
      if (st.phase === 'draw') {
        const d = drawDeck(st, actor, now);
        return d.phase === 'meld' ? { ...d, deadline: now + 1500 } : d;
      }
      const hand = st.hands[actor] ?? [];
      const card = [...hand].sort((x, y) => cardPoints(y) - cardPoints(x) || y - x)[0];
      return doDiscard(st, actor, card, ctx);
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, deck, thanksNpc: _t, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const x of st.participants) counts[x] = hands[x]?.length ?? 0;
    // 판이 끝나면 남은 손패를 모두 공개한다
    const open = st.phase === 'result' || st.phase === 'final';
    return { ...rest, counts, deckCount: deck.length, ...(open ? { hands } : {}) };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || !['draw', 'meld', 'thanks'].includes(st.phase)) return null;
    return { round: st.round, hand: h };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<HulaState>;
    const s: HulaSettings = { ...HULA_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = (Number(s.rounds) || HULA_DEFAULTS.rounds) as HulaSettings['rounds'];
    s.time = (Number(s.time) || HULA_DEFAULTS.time) as HulaSettings['time'];
    s.perPoint = (Number(s.perPoint) || HULA_DEFAULTS.perPoint) as HulaSettings['perPoint'];
    s.firstMin = (Number(s.firstMin) === 30 ? 30 : 0) as HulaSettings['firstMin'];
    for (const k of ['takeMeld', 'seven', 'thanks'] as const) if (s[k] !== 'off') s[k] = 'on';
    for (const k of ['wrap', 'duo10', 'hula2x', 'stop', 'jokers'] as const) if (s[k] !== 'on') s[k] = 'off';
    if (s.attach !== 'any') s.attach = 'after';
    const participants = r.participants ?? [];
    const hands: Record<string, Card[]> = {};
    for (const seat of participants) hands[seat] = [...(r.hands?.[seat] ?? [])];
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const ld = r.lastDiscard;
    return {
      game: 'hula',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands,
      deck: r.deck ?? [],
      discard: r.discard ?? [],
      lastDiscard: ld ? { seat: ld.seat ?? '', card: ld.card ?? 0, at: ld.at ?? 0 } : null,
      melds: (r.melds ?? []).map((m) => ({ id: m?.id ?? 0, owner: m?.owner ?? '', cards: [...(m?.cards ?? [])], solo7: !!m?.solo7 })),
      nextMeldId: r.nextMeldId ?? 1,
      registered: Object.fromEntries(participants.map((x) => [x, !!r.registered?.[x]])),
      turn: r.turn ?? '',
      turnReg: !!r.turnReg,
      drew: r.drew ?? null,
      turns: r.turns ?? 0,
      thanksEnd: r.thanksEnd ?? 0,
      thanksPassed: r.thanksPassed ?? [],
      thanksNpc: r.thanksNpc ?? {},
      pts: r.pts ?? {},
      how: r.how ?? '',
      stopBy: r.stopBy ?? '',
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
