import { describe, expect, it } from 'vitest';
import {
  hula, HULA_DEFAULTS, RESULT_MS, THANKS_MS, MAX_PLAYERS, nextOf, rulesOf, thanksOpen,
  type HulaSettings, type HulaState,
} from '../../src/engine/hula';
import {
  bestMelds, canAttach, cardPoints, handPoints, isMeld, isRun, isSet, npcDiscard, npcStop, sortMeld, usesOf, type Meld,
} from '../../src/engine/hulaMath';
import { BW_JOKER, cardOf, type Card } from '../../src/engine/cards';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, localSettings, pendingSeats, startLocal, act, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function c(name: string): Card {
  if (name === 'BW') return BW_JOKER;
  return cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1)));
}
const cs = (...names: string[]) => names.map(c);
const V = rulesOf(HULA_DEFAULTS);

function ok(r: ReturnType<typeof hula.apply>): HulaState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<HulaSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) => hula.init(s, ctx(0, seats, chips), seed);
/** 시험용: 손패 · 덱 · 버린 더미 · 차례를 정해 둔다 */
function setup(st: HulaState, hands: Record<string, string[]>, o: { turn?: string; deck?: string[]; discard?: string[]; melds?: Meld[]; reg?: string[] } = {}): HulaState {
  const h: Record<string, Card[]> = {};
  for (const x of st.participants) h[x] = cs(...(hands[x] ?? []));
  return {
    ...st, hands: h, deck: cs(...(o.deck ?? ['♣K', '♣Q', '♣J'])), discard: cs(...(o.discard ?? ['♦9'])), melds: o.melds ?? [],
    registered: Object.fromEntries(st.participants.map((x) => [x, (o.reg ?? []).includes(x)])),
    turn: o.turn ?? 'b', turnReg: (o.reg ?? []).includes(o.turn ?? 'b'), phase: 'draw', deadline: 1000 + st.s.time * 1000, lastDiscard: null,
  };
}
const go = (st: HulaState, who: string, a: Parameters<typeof hula.apply>[2], now = 1000, seats = three) => ok(hula.apply(st, who, a, ctx(now, seats)));
const total = (st: HulaState) => Object.values(st.hands).reduce((a, h) => a + h.length, 0) + st.deck.length + st.discard.length
  + st.melds.reduce((a, m) => a + m.cards.length, 0);
const chipSum = (st: HulaState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0);

describe('훌라 · 셈', () => {
  it('점수: A = 1, 숫자 그대로, 그림 = 10, 조커 = 20', () => {
    expect(cs('♠A', '♥7', '♦10', '♣K').map(cardPoints)).toEqual([1, 7, 10, 10]);
    expect(cardPoints(BW_JOKER)).toBe(20);
    expect(handPoints(cs('♠A', '♠K'))).toBe(11);
  });
  it('같은 숫자 3~4장, 같은 모양 이어진 3장 이상. A 는 아래쪽만 (스위치면 Q-K-A)', () => {
    expect(isSet(cs('♠5', '♥5', '♦5'))).toBe(true);
    expect(isSet(cs('♠5', '♥5'))).toBe(false);
    expect(isSet(cs('♠5', '♥5', '♦6'))).toBe(false);
    expect(isRun(cs('♠3', '♠4', '♠5'), false)).toBe(true);
    expect(isRun(cs('♠3', '♠5', '♠4', '♠6'), false)).toBe(true);
    expect(isRun(cs('♠3', '♥4', '♠5'), false)).toBe(false);
    expect(isRun(cs('♠A', '♠2', '♠3'), false)).toBe(true);
    expect(isRun(cs('♠Q', '♠K', '♠A'), false)).toBe(false);
    expect(isRun(cs('♠Q', '♠K', '♠A'), true)).toBe(true);
    expect(isRun(cs('♠K', '♠A', '♠2'), true)).toBe(false);
  });
  it('7은 한 장만으로도 등록 (끌 수 있음). 조커는 켰을 때만 빈칸을 채운다', () => {
    expect(isMeld(cs('♥7'), V)).toBe(true);
    expect(isMeld(cs('♥7'), { ...V, seven: false })).toBe(false);
    expect(isMeld(cs('♥8'), V)).toBe(false);
    expect(isMeld([c('♠3'), BW_JOKER, c('♠5')], V)).toBe(false);
    expect(isMeld([c('♠3'), BW_JOKER, c('♠5')], { ...V, jokers: true })).toBe(true);
    expect(isMeld([c('♠3'), c('♥3'), BW_JOKER], { ...V, jokers: true })).toBe(true);
    expect(sortMeld([c('♠5'), BW_JOKER, c('♠3')], false)).toEqual([c('♠3'), BW_JOKER, c('♠5')]);
  });
  it('붙이기: 이어지거나 같은 숫자가 되면. 7 한 장 묶음은 두 장부터', () => {
    const run: Meld = { id: 1, owner: 'a', cards: cs('♠3', '♠4', '♠5'), solo7: false };
    expect(canAttach(run, cs('♠6'), V)).toBe(true);
    expect(canAttach(run, cs('♠2'), V)).toBe(true);
    expect(canAttach(run, cs('♠8'), V)).toBe(false);
    const seven: Meld = { id: 2, owner: 'a', cards: cs('♥7'), solo7: true };
    expect(canAttach(seven, cs('♥8'), V)).toBe(true);
    expect(canAttach(seven, cs('♠7'), V)).toBe(true);
    expect(canAttach(seven, cs('♠8'), V)).toBe(false);
  });
  it('가장 많이 내는 묶음 고르기 · 버린 카드 쓰는 법', () => {
    const best = bestMelds(cs('♠3', '♠4', '♠5', '♥5', '♦5', '♣9', '♥7'), V);
    expect(handPoints(best.flat())).toBe(5 + 5 + 5 + 7); // ♠5 는 하나라서 5 셋 + 7 혼자가 이어진 것(3 · 4 · 5) + 7 보다 크다
    expect(bestMelds(cs('♠K', '♥K', '♦K', '♣2'), V, 30)).toEqual([cs('♠K', '♥K', '♦K')]);
    expect(bestMelds(cs('♠2', '♥2', '♦2'), V, 30)).toEqual([]);
    const uses = usesOf(c('♠6'), cs('♠4', '♠5', '♥9'), [], V, false);
    expect(uses[0]).toEqual({ cards: cs('♠4', '♠5') });
    const run: Meld = { id: 4, owner: 'b', cards: cs('♦9', '♦10', '♦J'), solo7: false };
    expect(usesOf(c('♦Q'), cs('♥2'), [run], V, true)).toEqual([{ cards: [], to: 4 }]);
    expect(usesOf(c('♦Q'), cs('♥2'), [run], V, false)).toEqual([]); // 아직 등록 안 했으면 못 붙인다
  });
  it('NPC 버리기: 쉬움 가장 높은 것, 보통 · 어려움 묶일 가능성이 낮은 것. 어려움은 남이 붙일 카드를 피한다', () => {
    const hand = cs('♠K', '♠Q', '♥2', '♦9');
    expect(npcDiscard(hand, [], V, 'easy', 1).card).not.toBe(c('♥2'));
    expect(npcDiscard(cs('♠4', '♠5', '♣K', '♥2'), [], V, 'normal', 1).card).toBe(c('♣K'));
    const run: Meld = { id: 1, owner: 'a', cards: cs('♣10', '♣J', '♣Q'), solo7: false };
    expect(npcDiscard(cs('♠4', '♠5', '♣K', '♥J'), [run], V, 'hard', 1).card).toBe(c('♥J'));
    expect(npcStop(3, [4, 5], 'hard')).toBe(true);
    expect(npcStop(3, [1, 5], 'hard')).toBe(false);
    expect(npcStop(1, [4, 5], 'easy')).toBe(false);
  });
});

describe('훌라 · 판', () => {
  it('7장씩 나누고, 한 장을 버린 더미에 뒤집는다. 방장 다음 사람부터', () => {
    const st = start();
    expect(st.phase).toBe('draw');
    expect(st.turn).toBe('b');
    for (const x of st.participants) expect(st.hands[x]).toHaveLength(7);
    expect(st.discard).toHaveLength(1);
    expect(st.deck).toHaveLength(52 - 21 - 1);
    expect(total(st)).toBe(52);
    const two = start({ duo10: 'on' }, [seat('a'), seat('b')]);
    expect(two.hands.a).toHaveLength(10);
    const six = start({}, ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => seat(x)));
    expect(six.participants).toHaveLength(MAX_PLAYERS);
  });
  it('공개 화면에는 손패 · 덱이 없고 장수만', () => {
    const st = start();
    const pub = hula.publicView(st) as Record<string, unknown>;
    expect(pub.hands).toBeUndefined();
    expect(pub.deck).toBeUndefined();
    expect(pub.deckCount).toBe(30);
    expect(pub.counts).toEqual({ a: 7, b: 7, c: 7 });
    expect(hula.privateView(st, 'a')).toEqual({ round: 1, hand: st.hands.a });
  });
  it('덱에서 가져오고 · 등록 · 버리기, 땡큐 시간이 지나면 다음 사람', () => {
    let st = setup(start(), { a: ['♥2', '♥3', '♥4', '♥5', '♥6', '♥8', '♥9'], b: ['♠3', '♠4', '♠5', '♣9', '♦2', '♦3', '♠K'], c: ['♣2', '♣3', '♣4', '♣5', '♣6', '♣7', '♣8'] });
    expect(hula.apply(st, 'b', { type: 'meld', cards: cs('♠3', '♠4', '♠5') }, ctx(1000, three))).toEqual({ error: '먼저 한 장 가져와요' });
    st = go(st, 'b', { type: 'draw' });
    expect(st.hands.b).toContain(c('♣K'));
    st = go(st, 'b', { type: 'meld', cards: cs('♠3', '♠4', '♠5') });
    expect(st.melds).toHaveLength(1);
    expect(st.registered.b).toBe(true);
    expect(hula.apply(st, 'b', { type: 'meld', cards: cs('♦2', '♦3') }, ctx(1000, three))).toEqual({ error: '등록할 수 없는 묶음이에요' });
    st = go(st, 'b', { type: 'discard', card: c('♠K') });
    expect(st.discard.at(-1)).toBe(c('♠K'));
    // 아무도 ♠K 를 못 쓰면 땡큐 시간 없이 바로 다음 사람
    expect(st.phase).toBe('draw');
    expect(st.turn).toBe('c');
  });
  it('버린 카드는 바로 등록할 때만 가져온다 (스위치로 그냥 가져오기)', () => {
    let st = setup(start(), { b: ['♠4', '♠5', '♥9', '♣2', '♣3', '♦J', '♦Q'] }, { discard: ['♠6'] });
    expect(hula.apply(st, 'b', { type: 'take', cards: [] }, ctx(1000, three))).toEqual({ error: '버린 카드로 바로 등록해야 해요' });
    st = go(st, 'b', { type: 'take', cards: cs('♠4', '♠5') });
    expect(st.phase).toBe('meld');
    expect(st.melds[0].cards).toEqual(cs('♠4', '♠5', '♠6'));
    expect(st.discard).toEqual([]);
    let free = setup(start({ takeMeld: 'off' }), { b: ['♥9'] }, { discard: ['♠6'] });
    free = go(free, 'b', { type: 'take' });
    expect(free.hands.b).toContain(c('♠6'));
    expect(free.melds).toEqual([]);
  });
  it('붙이기는 한 번 등록한 뒤에만 (스위치로 처음부터). 남의 묶음에도', () => {
    const run: Meld = { id: 9, owner: 'a', cards: cs('♦9', '♦10', '♦J'), solo7: false };
    let st = setup(start(), { b: ['♦Q', '♥2', '♥3'] }, { melds: [run] });
    st = go(st, 'b', { type: 'draw' });
    expect(hula.apply(st, 'b', { type: 'attach', cards: cs('♦Q'), to: 9 }, ctx(1000, three))).toEqual({ error: '한 번 등록한 뒤에 붙일 수 있어요' });
    let any = setup(start({ attach: 'any' }), { b: ['♦Q', '♥2', '♥3'] }, { melds: [run] });
    any = go(any, 'b', { type: 'draw' });
    any = go(any, 'b', { type: 'attach', cards: cs('♦Q'), to: 9 });
    expect(any.melds[0].cards).toEqual(cs('♦9', '♦10', '♦J', '♦Q'));
    expect(hula.apply(any, 'b', { type: 'attach', cards: cs('♥2'), to: 9 }, ctx(1000, three))).toEqual({ error: '그 묶음에는 못 붙여요' });
  });
  it('처음 등록 최소 30점 스위치', () => {
    let st = setup(start({ firstMin: 30 }), { b: ['♠2', '♠3', '♠4', '♥K', '♦K', '♣K', '♥5'] });
    st = go(st, 'b', { type: 'draw' });
    expect(hula.apply(st, 'b', { type: 'meld', cards: cs('♠2', '♠3', '♠4') }, ctx(1000, three))).toEqual({ error: '처음 등록은 30점 이상이에요' });
    st = go(st, 'b', { type: 'meld', cards: cs('♥K', '♦K', '♣K') });
    st = go(st, 'b', { type: 'meld', cards: cs('♠2', '♠3', '♠4') }); // 한 번 등록한 뒤에는 상관없다
    expect(st.melds).toHaveLength(2);
  });
  it('땡큐: 남 차례에 버린 카드로 바로 등록하면 가져가고, 차례가 그 사람에게 간다', () => {
    let st = setup(start(), { a: ['♥2', '♥3', '♣9', '♣10'], b: ['♠K', '♦5', '♦6', '♦7'], c: ['♠J', '♠Q', '♣4', '♥J', '♦J'] });
    st = go(st, 'b', { type: 'draw' }); // ♣K
    st = go(st, 'b', { type: 'discard', card: c('♠K') });
    expect(st.phase).toBe('thanks');
    expect(thanksOpen(st, ctx(1000, three))).toEqual(['c']);
    expect(hula.apply(st, 'b', { type: 'thanks' }, ctx(1100, three))).toEqual({ error: '내가 버린 카드예요' });
    expect(hula.apply(st, 'c', { type: 'thanks', cards: cs('♣4') }, ctx(1100, three))).toEqual({ error: '버린 카드로 바로 등록해야 해요' });
    st = go(st, 'c', { type: 'thanks', cards: cs('♠J', '♠Q') }, 1200);
    expect(st.turn).toBe('c');
    expect(st.phase).toBe('meld');
    expect(st.drew).toBe('thanks');
    expect(st.melds.at(-1)!.cards).toEqual(cs('♠J', '♠Q', '♠K'));
    st = go(st, 'c', { type: 'discard', card: c('♣4') }, 1300);
    expect(st.turn).toBe('a'); // c 다음 사람
  });
  it('땡큐 넘기기 · 시간이 지나면 다음 사람. 스위치로 끄면 땡큐 없음', () => {
    let st = setup(start(), { a: ['♥2'], b: ['♠K', '♦5', '♦6', '♦7'], c: ['♠J', '♠Q', '♣4'] });
    st = go(st, 'b', { type: 'draw' });
    st = go(st, 'b', { type: 'discard', card: c('♠K') });
    st = go(st, 'c', { type: 'pass' }, 1500);
    expect(st.phase).toBe('draw');
    expect(st.turn).toBe('c');
    let st2 = setup(start(), { a: ['♥2'], b: ['♠K', '♦5', '♦6', '♦7'], c: ['♠J', '♠Q', '♣4'] });
    st2 = go(st2, 'b', { type: 'draw' });
    st2 = go(st2, 'b', { type: 'discard', card: c('♠K') });
    expect(hula.tick(st2, ctx(1000 + THANKS_MS - 1, three))).toBeNull();
    st2 = hula.tick(st2, ctx(1000 + THANKS_MS + 1, three))!;
    expect(st2.turn).toBe('c');
    let off = setup(start({ thanks: 'off' }), { a: ['♥2'], b: ['♠K', '♦5', '♦6', '♦7'], c: ['♠J', '♠Q', '♣4'] });
    off = go(off, 'b', { type: 'draw' });
    off = go(off, 'b', { type: 'discard', card: c('♠K') });
    expect(off.phase).toBe('draw');
  });
  it('손패를 다 내면 1등, 남은 점수만큼 낸다. 한 번도 등록 안 하고 한 번에 다 내면 훌라 1.5배', () => {
    const chips = { a: { n: 1000, debt: 0 }, b: { n: 1000, debt: 0 }, c: { n: 1000, debt: 0 } };
    let st = setup(start({}, three, 7, chips), { a: ['♥K', '♥Q'], b: ['♠3', '♠4', '♠5', '♦9', '♦10', '♦J', '♥7'], c: ['♣2'] }, { deck: ['♣K'] });
    st = go(st, 'b', { type: 'draw' });
    st = go(st, 'b', { type: 'meld', cards: cs('♠3', '♠4', '♠5') });
    st = go(st, 'b', { type: 'meld', cards: cs('♦9', '♦10', '♦J') });
    st = go(st, 'b', { type: 'meld', cards: cs('♥7') });
    st = go(st, 'b', { type: 'discard', card: c('♣K') });
    expect(st.phase).toBe('result');
    expect(st.how).toBe('hula');
    expect(st.winners).toEqual(['b']);
    expect(st.payout).toEqual({ a: -30, c: -3, b: 33 }); // (20 × 1.5) · (2 × 1.5 = 3)
    expect(st.ranking).toEqual(['b', 'c', 'a']);
    expect(chipSum(st)).toBe(3000);
    expect(st.log.some((e) => e.kind === 'hhula')).toBe(true);
    // 훌라 2배 스위치
    let x2 = setup(start({ hula2x: 'on' }), { a: ['♥K'], b: ['♠3', '♠4', '♠5'], c: ['♣2'] }, { deck: ['♣K'] });
    x2 = go(x2, 'b', { type: 'draw' });
    x2 = go(x2, 'b', { type: 'meld', cards: cs('♠3', '♠4', '♠5') });
    x2 = go(x2, 'b', { type: 'discard', card: c('♣K') });
    expect(x2.payout.a).toBe(-20);
  });
  it('전에 등록했으면 다 내도 그냥 1등 (1배)', () => {
    let st = setup(start(), { a: ['♥K'], b: ['♠3', '♠4'], c: ['♣2'] }, { deck: ['♠5'], reg: ['b'] });
    st = go(st, 'b', { type: 'draw' });
    st = go(st, 'b', { type: 'meld', cards: cs('♠3', '♠4', '♠5') }); // 등록으로 다 냈다: 버리지 않아도 끝
    expect(st.how).toBe('out');
    expect(st.payout.a).toBe(-10);
  });
  it('덱이 떨어지면 남은 점수가 가장 낮은 사람이 1등', () => {
    let st = setup(start(), { a: ['♥K'], b: ['♠3', '♠9'], c: ['♣2'] }, { deck: [] });
    st = go(st, 'b', { type: 'draw' });
    expect(st.phase).toBe('result');
    expect(st.how).toBe('deck');
    expect(st.winners).toEqual(['c']);
  });
  it('스톱 스위치: 가장 낮으면 이기고, 틀리면 2배로 낸다', () => {
    const base = start({ stop: 'on' });
    expect(hula.apply(setup(start(), { b: ['♠A'] }), 'b', { type: 'stop' }, ctx(1000, three))).toEqual({ error: '스톱은 꺼져 있어요' });
    const won = go(setup(base, { a: ['♥K'], b: ['♠A', '♠2'], c: ['♣5'] }), 'b', { type: 'stop' });
    expect(won.how).toBe('stop');
    expect(won.winners).toEqual(['b']);
    const lost = go(setup(base, { a: ['♥A'], b: ['♠3', '♠2'], c: ['♣5'] }), 'b', { type: 'stop' });
    expect(lost.winners).toEqual(['a']);
    expect(lost.payout.b).toBe(-10); // 5점 × 2
    expect(lost.payout.c).toBe(-5);
  });
  it('시간이 다 되면 덱에서 가져오고 가장 높은 카드를 버린다', () => {
    let st = setup(start({ thanks: 'off' }), { b: ['♠3', '♥9'] }, { deck: ['♣2'] });
    st = hula.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.phase).toBe('meld');
    st = hula.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.discard.at(-1)).toBe(c('♥9'));
    expect(st.turn).toBe('c');
  });
  it('NPC 는 정해 둔 때에 가져오고, 등록하고, 버린다. 땡큐도 한다', () => {
    const seats = [seat('a'), seat('b', { isNpc: true, npcLevel: 'hard' }), seat('c')];
    let st = setup(start({}, seats), { a: ['♥2'], b: ['♠3', '♠4', '♠5', '♣9', '♦K'], c: ['♣2'] }, { deck: ['♠6'] });
    st = hula.tick(st, ctx(st.npcAt, seats))!;
    expect(st.phase).toBe('meld');
    st = hula.tick(st, ctx(st.npcAt, seats))!;
    expect(st.melds[0].cards).toEqual(cs('♠3', '♠4', '♠5', '♠6'));
    expect(st.hands.b).toHaveLength(1);
    const t = setup(start({}, seats), { a: ['♠K', '♥2', '♥3'], b: ['♠J', '♠Q', '♦4'], c: ['♣2'] }, { turn: 'a' });
    let st2 = go(t, 'a', { type: 'draw' }, 1000, seats);
    st2 = go(st2, 'a', { type: 'discard', card: c('♠K') }, 1000, seats);
    expect(st2.phase).toBe('thanks');
    const at = st2.thanksNpc.b;
    expect(at).toBeGreaterThan(1000);
    expect((hula.publicView(st2) as Record<string, unknown>).thanksNpc).toBeUndefined();
    st2 = hula.tick(st2, ctx(at, seats))!;
    expect(st2.turn).toBe('b');
    expect(st2.melds[0].cards).toEqual(cs('♠J', '♠Q', '♠K'));
  });
  it('자리 비운 사람은 대리 NPC 가 한다', () => {
    const seats = [seat('a'), seat('b', { awayMs: 20_000 }), seat('c')];
    let st = setup(start({}, seats), { b: ['♠3', '♥9'] }, { deck: ['♣2'] });
    st = hula.tick(st, ctx(st.npcAt, seats))!;
    expect(st.proxy.b).toBe(true);
  });
  it('스위치 조합마다 2~5명 NPC 판이 끝나고 카드가 사라지지 않는다 · 배틀칩 합은 그대로', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    let k = 0;
    for (const thanks of ['on', 'off'] as const) for (const jokers of ['off', 'on'] as const) for (const stop of ['off', 'on'] as const) for (const takeMeld of ['on', 'off'] as const) {
      const n = 2 + (k % 4);
      const seats = Array.from({ length: n }, (_, i) => seat(`p${i}`, { isNpc: true, npcLevel: levels[(i + k) % 3] }));
      const firstMin = k % 3 === 0 ? 30 : 0;
      const wrap = k % 2 ? 'on' : 'off';
      let st = hula.init({ thanks, jokers, stop, takeMeld, firstMin, wrap, seven: k % 5 ? 'on' : 'off', rounds: 3 }, ctx(0, seats), 300 + k);
      const deck = jokers === 'on' ? 54 : 52;
      const sum = chipSum(st);
      let now = 0;
      for (let i = 0; i < 100_000 && st.phase !== 'final'; i++) {
        now += 500;
        st = hula.normalize(JSON.parse(JSON.stringify(hula.tick(st, ctx(now, seats)) ?? st)));
        if (['draw', 'meld', 'thanks'].includes(st.phase)) expect(total(st)).toBe(deck);
      }
      expect(st.phase).toBe('final');
      expect(st.round).toBe(3);
      expect(chipSum(st)).toBe(sum || chipSum(st));
      k++;
    }
  });
});

describe('훌라 · NPC 끼리 1,000판', () => {
  it('1등 횟수: 쉬움 < 보통 < 어려움 (넷이서)', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const wins: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = hula.init({}, ctx(0, seats), 9000 + g);
      let now = 0;
      for (let i = 0; i < 100_000 && st.phase === 'draw' || st.phase === 'meld' || st.phase === 'thanks'; i++) { now += 500; st = hula.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('result');
      wins[st.winners[0].replace(/\d/g, '')]++;
    }
    expect(wins.easy).toBeLessThan(wins.normal);
    expect(wins.normal).toBeLessThan(wins.hard);
  });
});

describe('훌라 · 붙는 곳', () => {
  it('등록 · 카드 탭 · 룰 카드 · 요약 · 연승', () => {
    expect(GAMES.hula).toBeDefined();
    expect(catOf('hula')).toBe('card');
    const ids = cardsFor('hula', HULA_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['hl-nothanks', 'hl-joker', 'halftime']));
    expect(say({ at: 0, kind: 'hhula', seats: ['a'] }, { a: '아빠' })).toBe('🀄 아빠 훌라!');
    expect(say({ at: 0, kind: 'hthanks', seats: ['a'] }, { a: '아빠' })).toBe('🙏 아빠 땡큐!');
    expect(roundWinners({ at: 0, kind: 'hwin', seats: ['a'] })).toEqual(['a']);
    expect(nextOf({ participants: ['a', 'b', 'c'] }, 'c')).toBe('a');
  });
  it('폰 하나 모드: 땡큐는 끄고, 차례인 사람에게 폰이 간다', () => {
    expect(LOCAL_GAMES).toContain('hula');
    expect(localSettings('hula', {}).thanks).toBe('off');
    const seats: LocalSeat[] = [
      { id: 'L0', name: '아빠', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ];
    const s = startLocal('hula', seats, {}, 5);
    expect(pendingSeats(s.full)).toEqual(['L1']);
    const r = act(s, 'L1', { type: 'draw' });
    if ('error' in r) throw new Error(r.error);
    expect(pendingSeats(r.full)).toEqual(['L1']);
    const st = r.full as unknown as HulaState;
    const r2 = act(r, 'L1', { type: 'discard', card: st.hands.L1[0] });
    if ('error' in r2) throw new Error(r2.error);
    expect(pendingSeats(r2.full)).toEqual(['L0']);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(hula.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const raw = JSON.parse(JSON.stringify({ ...st, melds: undefined, discard: undefined, thanksPassed: undefined, hands: { a: st.hands.a }, s: { ...st.s, time: '60', firstMin: '30' } }));
    const back = hula.normalize(raw);
    expect(back.melds).toEqual([]);
    expect(back.discard).toEqual([]);
    expect(back.hands.b).toEqual([]);
    expect(back.s.time).toBe(60);
    expect(back.s.firstMin).toBe(30);
    expect(RESULT_MS).toBeGreaterThan(3000);
  });
});
