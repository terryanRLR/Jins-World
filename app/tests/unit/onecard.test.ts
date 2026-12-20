import { describe, expect, it } from 'vitest';
import {
  onecard, ONECARD_DEFAULTS, CALL_MS, RESULT_MS, dealSize, npcView, nextFrom, aliveOf,
  type OnecardSettings, type OnecardState,
} from '../../src/engine/onecard';
import {
  BW_JOKER, COLOR_JOKER, DECK_SIZE, VANILLA_RULES, canPlay, canPlayMany, attackOf, npcDecide, legalPlays,
  type Card, type OcRules,
} from '../../src/engine/onecardMath';
import { rngInt } from '../../src/engine/rng';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const three = [seat('a'), seat('b'), seat('c')];

/** 카드 이름으로: '♠A' '♥7' 'BW' 'CJ' */
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function c(name: string): Card {
  if (name === 'BW') return BW_JOKER;
  if (name === 'CJ') return COLOR_JOKER;
  return SUITS.indexOf(name[0]) * 13 + RANKS.indexOf(name.slice(1));
}
const cs = (...names: string[]) => names.map(c);

function ok(r: ReturnType<typeof onecard.apply>): OnecardState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
function start(s: Partial<OnecardSettings> = {}, seats = three, seed = 7, chips?: Ctx['chips']) {
  return onecard.init(s, ctx(0, seats, chips), seed);
}
/** 시험용: 손패 · 바닥을 정해 둔다. 남은 카드는 덱으로 (카드 수가 맞게) */
function setup(st: OnecardState, hands: Record<string, string[]>, top: string, turn = 'a'): OnecardState {
  const h: Record<string, Card[]> = {};
  for (const x of st.participants) h[x] = cs(...(hands[x] ?? []));
  const all = [...Object.values(h).flat(), c(top)];
  const used = new Set(all);
  if (used.size !== all.length) throw new Error('같은 카드를 두 번 썼어요');
  const deck = Array.from({ length: DECK_SIZE }, (_, i) => i).filter((x) => !used.has(x));
  const t = c(top);
  return { ...st, hands: h, deck, pile: [t], suit: t >= 52 ? -1 : Math.floor(t / 13), attack: 0, turn, dir: 1 };
}
const play = (st: OnecardState, who: string, names: string[], suit?: number, now = 1000, seats = three) =>
  ok(onecard.apply(st, who, { type: 'play', cards: cs(...names), ...(suit === undefined ? {} : { suit }) }, ctx(now, seats)));
const draw = (st: OnecardState, who: string, now = 1000, seats = three) => ok(onecard.apply(st, who, { type: 'draw' }, ctx(now, seats)));
const cardTotal = (st: OnecardState) => Object.values(st.hands).reduce((a, h) => a + h.length, 0) + st.deck.length + st.pile.length;
const chipSum = (st: OnecardState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0);

describe('원카드 · 낼 수 있는 카드', () => {
  const r = VANILLA_RULES;
  const t = (top: string, attack = 0, suit?: number) => ({ top: c(top), suit: suit ?? (c(top) >= 52 ? -1 : Math.floor(c(top) / 13)), attack });
  it('같은 모양이나 같은 숫자, 조커는 언제나', () => {
    expect(canPlay(c('♥5'), t('♥9'), r)).toBe(true);
    expect(canPlay(c('♠9'), t('♥9'), r)).toBe(true);
    expect(canPlay(c('♠5'), t('♥9'), r)).toBe(false);
    expect(canPlay(BW_JOKER, t('♥9'), r)).toBe(true);
    expect(canPlay(c('♣4'), t('BW'), r)).toBe(true); // 조커 위에는 아무거나
  });
  it('7 로 바꾼 모양을 따른다 (같은 숫자 7 도 된다)', () => {
    expect(canPlay(c('♦3'), t('♥7', 0, 2), r)).toBe(true);
    expect(canPlay(c('♥3'), t('♥7', 0, 2), r)).toBe(false);
    expect(canPlay(c('♣7'), t('♥7', 0, 2), r)).toBe(true);
  });
  it('공격을 받으면 같은 숫자나 더 센 공격 카드로만 막는다 (2 → A → 조커)', () => {
    expect(canPlay(c('♠2'), t('♥2', 2), r)).toBe(true);
    expect(canPlay(c('♥A'), t('♥2', 2), r)).toBe(true); // 같은 모양 A
    expect(canPlay(c('♠A'), t('♥2', 2), r)).toBe(false);
    expect(canPlay(c('♥5'), t('♥2', 2), r)).toBe(false); // 같은 모양이어도 공격 카드가 아니면 못 막는다
    expect(canPlay(c('♣A'), t('♥A', 3), r)).toBe(true);
    expect(canPlay(c('♥2'), t('♥A', 3), r)).toBe(false); // 약한 것으로는 못 막는다
    expect(canPlay(BW_JOKER, t('♥A', 3), r)).toBe(true);
    expect(canPlay(COLOR_JOKER, t('BW', 5), r)).toBe(true);
    expect(canPlay(BW_JOKER, t('CJ', 7), r)).toBe(false);
  });
  it('하우스룰: 3으로 막기 · 조커 막기 금지 · ♠A 특별 공격', () => {
    const r2: OcRules = { ...r, block3: true, noJokerBlock: true, spadeA: true };
    expect(canPlay(c('♥3'), t('♥2', 2), r)).toBe(false);
    expect(canPlay(c('♥3'), t('♥2', 2), r2)).toBe(true);
    expect(canPlay(c('♠3'), t('♥2', 2), r2)).toBe(false);
    expect(canPlay(COLOR_JOKER, t('BW', 5), r2)).toBe(false);
    expect(attackOf(c('♠A'), r)).toBe(3);
    expect(attackOf(c('♠A'), r2)).toBe(5);
    expect(attackOf(c('♥A'), r2)).toBe(3);
  });
  it('같은 숫자 한꺼번에는 켰을 때만', () => {
    const r2 = { ...r, multi: true };
    expect(canPlayMany(cs('♥5', '♠5'), t('♥9'), r)).toBe(false);
    expect(canPlayMany(cs('♥5', '♠5'), t('♥9'), r2)).toBe(true);
    expect(canPlayMany(cs('♠5', '♥5'), t('♥9'), r2)).toBe(false); // 첫 장이 낼 수 있어야
    expect(canPlayMany(cs('♥5', '♠6'), t('♥9'), r2)).toBe(false);
    expect(legalPlays(cs('♥5', '♠5', '♣2'), t('♥9'), r2)).toContainEqual(cs('♥5', '♠5'));
  });
});

describe('원카드 · 시작과 숨은 정보', () => {
  it('7장씩 나누고, 처음 카드는 조커가 아니고, 첫 판은 첫 자리 다음 사람부터', () => {
    for (let seed = 1; seed < 40; seed++) {
      const st = start({}, three, seed);
      expect(st.phase).toBe('play');
      for (const x of ['a', 'b', 'c']) expect(st.hands[x]).toHaveLength(7);
      expect(st.pile).toHaveLength(1);
      expect(st.pile[0]).toBeLessThan(52);
      expect(st.attack).toBe(0); // 처음 뒤집힌 공격 카드는 효과 없음
      expect(st.turn).toBe('b');
      expect(cardTotal(st)).toBe(DECK_SIZE);
    }
  });
  it('7명 이상이면 5장씩', () => {
    expect(dealSize(6)).toBe(7);
    expect(dealSize(8)).toBe(5);
    const eight = 'abcdefgh'.split('').map((x) => seat(x));
    const st = start({}, eight);
    expect(st.hands.h).toHaveLength(5);
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
  it('남의 손패와 덱은 안 보이고 장수만 보인다. 내 손패는 나에게만', () => {
    const st = start();
    const pub = onecard.publicView(st) as Record<string, unknown>;
    expect(pub.hands).toBeUndefined();
    expect(pub.deck).toBeUndefined();
    expect(pub.callNpc).toBeUndefined();
    expect(pub.rng).toBeUndefined();
    expect(pub.counts).toEqual({ a: 7, b: 7, c: 7 });
    expect(pub.deckLeft).toBe(st.deck.length);
    const json = JSON.stringify(pub);
    expect(json).not.toContain(JSON.stringify(st.hands.a));
    expect(onecard.privateView(st, 'a')).toEqual({ round: 1, hand: st.hands.a });
    expect(onecard.privateView(st, 'zz')).toBeNull();
  });
});

describe('원카드 · 한 판', () => {
  it('맞는 카드를 내면 다음 사람 차례, 안 맞으면 막는다', () => {
    let st = setup(start(), { a: ['♥5', '♠K', '♣3'], b: ['♥8', '♥10'], c: ['♦4', '♦5'] }, '♥9');
    expect(onecard.apply(st, 'a', { type: 'play', cards: cs('♣3') }, ctx(1, three))).toEqual({ error: '같은 모양이나 같은 숫자만 낼 수 있어요' });
    expect(onecard.apply(st, 'b', { type: 'play', cards: cs('♥10') }, ctx(1, three))).toEqual({ error: '내 차례가 아니에요' });
    expect(onecard.apply(st, 'a', { type: 'play', cards: cs('♦4') }, ctx(1, three))).toEqual({ error: '내 손에 없는 카드예요' });
    st = play(st, 'a', ['♥5']);
    expect(st.turn).toBe('b');
    expect(st.hands.a).toEqual(cs('♠K', '♣3'));
    expect(st.pile[st.pile.length - 1]).toBe(c('♥5'));
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
  it('낼 카드가 없으면 1장 먹고 넘긴다', () => {
    let st = setup(start(), { a: ['♣3'], b: ['♥10'], c: ['♦4'] }, '♥9');
    const top = st.deck[st.deck.length - 1];
    st = draw(st, 'a');
    expect(st.hands.a).toEqual([c('♣3'), top]);
    expect(st.turn).toBe('b');
    expect(st.lacks.a[1]).toBe(1); // ♥ 앞에서 먹었다 (공개된 것)
  });
  it('공격: A 를 받으면 막거나 3장 먹는다. 막으면 쌓인다', () => {
    let st = setup(start(), { a: ['♥A', '♠5', '♠6'], b: ['♣A', '♠7', '♠8'], c: ['♦4', '♦6', '♦7'] }, '♥9');
    st = play(st, 'a', ['♥A']);
    expect(st.attack).toBe(3);
    expect(onecard.apply(st, 'b', { type: 'play', cards: cs('♠7') }, ctx(1, three))).toEqual({ error: '공격을 막을 카드가 아니에요. 막거나 3장 먹어요' });
    st = play(st, 'b', ['♣A']);
    expect(st.attack).toBe(6);
    expect(st.turn).toBe('c');
    st = draw(st, 'c');
    expect(st.hands.c).toHaveLength(9);
    expect(st.attack).toBe(0);
    expect(st.turn).toBe('a');
    // 공격이 끝나면 맨 위 카드(♣A) 에 맞춰 보통대로 낸다
    expect(onecard.apply(st, 'a', { type: 'play', cards: cs('♠5') }, ctx(1, three))).toEqual({ error: '같은 모양이나 같은 숫자만 낼 수 있어요' });
    expect(st.log.some((e) => e.kind === 'otake' && e.n === 6)).toBe(true);
  });
  it('조커 공격 5 · 7장, 흑백 조커는 컬러 조커로만 막는다', () => {
    let st = setup(start(), { a: ['BW', '♠5'], b: ['CJ', '♠7'], c: ['♦4', '♦6'] }, '♥9');
    st = play(st, 'a', ['BW']);
    expect(st.attack).toBe(5);
    expect(st.suit).toBe(-1);
    st = play(st, 'b', ['CJ']);
    expect(st.attack).toBe(12);
    st = draw(st, 'c');
    expect(st.hands.c).toHaveLength(14);
  });
  it('J 는 다음 사람을 건너뛰고, Q 는 방향을 바꾸고, K 는 한 번 더', () => {
    let st = setup(start(), { a: ['♥J', '♥Q', '♥K', '♥3', '♠2'], b: ['♣3', '♣4'], c: ['♦4', '♦6', '♥8'] }, '♥9');
    st = play(st, 'a', ['♥J']);
    expect(st.turn).toBe('c');
    st = play(st, 'c', ['♥8']);
    expect(st.turn).toBe('a');
    st = play(st, 'a', ['♥Q']);
    expect(st.dir).toBe(-1);
    expect(st.turn).toBe('c');
    st = { ...st, turn: 'a' };
    st = play(st, 'a', ['♥K']);
    expect(st.turn).toBe('a');
    st = play(st, 'a', ['♥3']);
    expect(st.turn).toBe('c'); // 거꾸로 도는 중
  });
  it('7 로 모양을 바꾼다. 스위치를 끄면 그냥 카드', () => {
    let st = setup(start(), { a: ['♥7', '♠5'], b: ['♣3', '♦4'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥7'], 3);
    expect(st.suit).toBe(3);
    expect(onecard.apply(st, 'b', { type: 'play', cards: cs('♦4') }, ctx(1, three))).toEqual({ error: '같은 모양이나 같은 숫자만 낼 수 있어요' });
    st = play(st, 'b', ['♣3']);
    expect(st.turn).toBe('c');
    let off = setup(start({ seven: 'off', j: 'off', q: 'off', k: 'off' }), { a: ['♥7', '♥J', '♠5'], b: ['♥3', '♥Q', '♥K', '♣3'], c: ['♦6'] }, '♥9');
    off = play(off, 'a', ['♥7'], 3);
    expect(off.suit).toBe(1);
    off = play(off, 'b', ['♥Q']);
    expect(off.dir).toBe(1);
    expect(off.turn).toBe('c');
  });
  it('하우스룰: 같은 숫자 한꺼번에 (공격은 더해진다) · 3으로 막기', () => {
    let st = setup(start({ multi: 'on', block3: 'on' }), { a: ['♥2', '♠2', '♣9'], b: ['♠3', '♥4'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥2', '♠2']);
    expect(st.attack).toBe(4);
    expect(st.suit).toBe(0);
    st = play(st, 'b', ['♠3']); // 맨 위 ♠2 와 같은 모양 3
    expect(st.attack).toBe(0);
    expect(st.turn).toBe('c');
  });
  it('다 내면 이기고, 남은 카드 1장당 10을 1등에게 낸다', () => {
    let st = setup(start(), { a: ['♥5'], b: ['♣3', '♦4'], c: ['♦6', '♦7', '♦8'] }, '♥9');
    const before = chipSum(st);
    st = play(st, 'a', ['♥5']);
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']);
    expect(st.ranking).toEqual(['a', 'b', 'c']);
    expect(st.payout).toEqual({ a: 50, b: -20, c: -30 });
    expect(st.bank.a.n).toBe(1050);
    expect(chipSum(st)).toBe(before);
    const pub = onecard.publicView(st) as { hands?: Record<string, Card[]> };
    expect(pub.hands?.c).toHaveLength(3); // 판이 끝나면 손패 공개
    const next = onecard.tick(st, ctx(1000 + RESULT_MS, three))!;
    expect(next.phase).toBe('final'); // 바닐라는 1판
  });
  it('여러 판이면 다음 판은 지난 판 꼴찌부터', () => {
    let st = setup(start({ rounds: 3 }), { a: ['♥5'], b: ['♣3', '♦4'], c: ['♦6', '♦7', '♦8'] }, '♥9');
    st = play(st, 'a', ['♥5']);
    st = onecard.tick(st, ctx(1000 + RESULT_MS, three))!;
    expect(st.round).toBe(2);
    expect(st.phase).toBe('play');
    expect(st.turn).toBe('c');
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
  it('20장 넘게 들면 파산 (100 을 1등에게), 한 사람만 남으면 그 사람이 1등', () => {
    const two = [seat('a'), seat('b')];
    let st = setup(start({}, two), { a: ['CJ', '♠4'], b: [...RANKS.map((x) => `♣${x}`), '♦K'] }, '♥9');
    st = play(st, 'a', ['CJ'], undefined, 1000, two);
    st = draw(st, 'b', 1000, two); // 14 + 7 = 21장
    expect(st.out).toEqual(['b']);
    expect(st.phase).toBe('result');
    expect(st.winners).toEqual(['a']);
    expect(st.payout).toEqual({ a: 100, b: -100 });
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
  it('덱이 떨어지면 바닥 더미를 섞어서 쓴다', () => {
    let st = setup(start(), { a: ['♣3'], b: ['♥10'], c: ['♦4'] }, '♥9');
    st = { ...st, pile: [...st.deck.slice(0, -2), c('♥9')], deck: st.deck.slice(-2), attack: 5 };
    expect(cardTotal(st)).toBe(DECK_SIZE);
    st = draw(st, 'a');
    expect(st.hands.a).toHaveLength(6);
    expect(st.log.some((e) => e.kind === 'oshuffle')).toBe(true);
    expect(st.pile).toEqual([c('♥9')]);
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
});

describe('원카드 · 덱이 바닥날 때', () => {
  it('카드가 모두 손에 있어서 아무도 못 먹고 한 바퀴 돌면, 손패가 가장 적은 사람이 1등', () => {
    // 사람 셋이 아무것도 안 하고 파산도 없으면 카드가 바닥난다
    let st = start({ bust: 0 });
    let now = 0;
    for (let i = 0; i < 5000 && st.phase === 'play'; i++) { now += 1000; st = onecard.tick(st, ctx(now, three)) ?? st; }
    expect(st.phase).toBe('result');
    expect(st.log.some((e) => e.kind === 'ostuck')).toBe(true);
    const fewest = Math.min(...['a', 'b', 'c'].map((x) => st.hands[x].length));
    expect(st.hands[st.winners[0]]).toHaveLength(fewest);
    expect(cardTotal(st)).toBe(DECK_SIZE);
  });
});

describe('원카드 · 원카드 외치기', () => {
  it('1장 남으면 내가 먼저 누르면 괜찮고, 남이 먼저 누르면 1장 벌칙', () => {
    let st = setup(start(), { a: ['♥5', '♥6'], b: ['♣3', '♥4'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥5']);
    expect(st.callSeat).toBe('a');
    const safe = ok(onecard.apply(st, 'a', { type: 'onecard' }, ctx(1500, three)));
    expect(safe.callSeat).toBe('');
    expect(safe.hands.a).toHaveLength(1);
    expect(safe.log.some((e) => e.kind === 'ocall')).toBe(true);
    const caught = ok(onecard.apply(st, 'c', { type: 'onecard' }, ctx(1500, three)));
    expect(caught.hands.a).toHaveLength(2);
    expect(caught.log.some((e) => e.kind === 'ocatch')).toBe(true);
    expect(cardTotal(caught)).toBe(DECK_SIZE);
    // 차례가 아니어도 누를 수 있지만, 시간이 지나면 닫힌다
    expect(onecard.apply(st, 'b', { type: 'onecard' }, ctx(1000 + CALL_MS + 1, three))).toEqual({ error: '지금은 원카드가 아니에요' });
    const closed = onecard.tick(st, ctx(1000 + CALL_MS + 1, three))!;
    expect(closed.callSeat).toBe('');
  });
  it('끄면 버튼이 없다 (자동)', () => {
    let st = setup(start({ call: 'off' }), { a: ['♥5', '♥6'], b: ['♣3'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥5']);
    expect(st.callSeat).toBe('');
  });
  it('NPC 는 정해 둔 시각에 누른다 (어려움은 내 것을 빨리 외친다)', () => {
    const seats = [seat('a', { isNpc: true, npcLevel: 'hard' }), seat('b'), seat('c')];
    let st = setup(start({}, seats), { a: ['♥5', '♥6'], b: ['♣3', '♥4'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥5'], undefined, 1000, seats);
    expect(st.callNpc.a).toBeGreaterThan(1000);
    expect(st.callNpc.a).toBeLessThanOrEqual(1000 + 900);
    let now = 1000;
    while (st.callSeat && now < 1000 + CALL_MS) { now += 100; st = onecard.tick(st, ctx(now, seats)) ?? st; }
    expect(st.log.some((e) => e.kind === 'ocall' && e.seats?.[0] === 'a')).toBe(true);
  });
});

describe('원카드 · 시간 · NPC · 대리', () => {
  it('시간이 다 되면 1장 먹고 넘긴다 (공격이면 그 장수)', () => {
    let st = setup(start(), { a: ['♥A', '♠5'], b: ['♣3'], c: ['♦6'] }, '♥9');
    st = play(st, 'a', ['♥A']);
    const t = onecard.tick(st, ctx(st.deadline, three))!;
    expect(t.hands.b).toHaveLength(4);
    expect(t.turn).toBe('c');
  });
  it('NPC 와 자리 비운 사람은 스스로 낸다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('n', { isNpc: true, npcLevel: 'hard' }), seat('m', { isNpc: true, npcLevel: 'easy' })];
    let st = onecard.init({}, ctx(0, seats), 3);
    let now = 0;
    for (let i = 0; i < 3000 && st.phase === 'play'; i++) { now += 500; st = onecard.tick(st, ctx(now, seats)) ?? st; }
    expect(st.phase).toBe('result');
    expect(st.proxy.a).toBe(true);
    expect(st.log.some((e) => e.kind === 'proxy')).toBe(true);
  });
  it('NPC 는 남의 손패와 덱을 보지 않는다', () => {
    const st = start({}, three, 11);
    const v = npcView(st, 'b');
    const other = npcView({ ...st, deck: [...st.deck].reverse(), hands: { ...st.hands, c: [...st.hands.c].reverse() } }, 'b');
    for (const lv of ['easy', 'normal', 'hard'] as NpcLevel[]) expect(npcDecide(v, lv, 5)).toEqual(npcDecide(other, lv, 5));
    expect(Object.keys(v).sort()).toEqual(['hand', 'nextCount', 'nextLacks', 'nextPlayed', 'rules', 'table']);
  });
  it('어려움은 다음 사람이 1장이면 공격한다', () => {
    const v = { hand: cs('♥5', '♥2', '♠9'), table: { top: c('♥9'), suit: 1, attack: 0 }, rules: VANILLA_RULES, nextCount: 1, nextPlayed: [0, 0, 0, 0], nextLacks: [0, 0, 0, 0] };
    expect(npcDecide(v, 'hard', 1).choice).toEqual({ type: 'play', cards: cs('♥2') });
    expect(npcDecide({ ...v, nextCount: 6 }, 'normal', 1).choice).toEqual({ type: 'play', cards: cs('♥5') });
  });
  it('공격을 받으면 막을 수 있으면 막는다', () => {
    const v = { hand: cs('♥5', '♣2', '♠9'), table: { top: c('♥2'), suit: 1, attack: 2 }, rules: VANILLA_RULES, nextCount: 5, nextPlayed: [0, 0, 0, 0], nextLacks: [0, 0, 0, 0] };
    for (const lv of ['normal', 'hard'] as NpcLevel[]) expect(npcDecide(v, lv, 1).choice).toEqual({ type: 'play', cards: cs('♣2') });
  });
});

describe('원카드 · 스위치 조합 20가지 자동 시험 (설계안 11장 완료 기준)', () => {
  const keys: { key: keyof OnecardSettings; values: unknown[] }[] = [
    { key: 'atk', values: ['light', 'basic', 'double'] },
    { key: 'j', values: ['on', 'off'] },
    { key: 'q', values: ['on', 'off'] },
    { key: 'k', values: ['on', 'off'] },
    { key: 'seven', values: ['on', 'off'] },
    { key: 'call', values: ['on', 'off'] },
    { key: 'bust', values: [20, 15, 25, 0] },
    { key: 'spadeA', values: ['off', 'on'] },
    { key: 'block3', values: ['off', 'on'] },
    { key: 'multi', values: ['off', 'on'] },
    { key: 'noJokerBlock', values: ['off', 'on'] },
    { key: 'perCard', values: [10, 5, 20] },
    { key: 'rounds', values: [1, 3] },
  ];
  // 첫째는 바닐라, 둘째는 하우스룰 다 켬, 나머지 18개는 시드 난수로 고른다
  const combos: Partial<OnecardSettings>[] = [{}, { spadeA: 'on', block3: 'on', multi: 'on', noJokerBlock: 'on', atk: 'double', bust: 15 }];
  let rng = 2026;
  while (combos.length < 20) {
    const s: Record<string, unknown> = {};
    for (const k of keys) {
      const r = rngInt(rng, 0, k.values.length - 1);
      rng = r.state;
      s[k.key] = k.values[r.value];
    }
    combos.push(s as Partial<OnecardSettings>);
  }
  const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
  combos.forEach((combo, i) => {
    it(`조합 ${i + 1}: ${JSON.stringify(combo)}`, () => {
      const n = 2 + (i % 7); // 2~8명
      const seats = Array.from({ length: n }, (_, k) => seat(`s${k}`, { isNpc: k > 0 || i % 2 === 0, npcLevel: levels[(k + i) % 3], awayMs: k === 0 ? 20_000 : 0 }));
      let st = onecard.init(combo, ctx(0, seats), 100 + i);
      const total = chipSum(st);
      let now = 0;
      let rounds = 0;
      for (let t = 0; t < 20_000 && st.phase !== 'final'; t++) {
        now += 700;
        const prev = st.phase;
        st = onecard.tick(st, ctx(now, seats)) ?? st;
        // 카드는 늘 54장, 배틀칩은 늘 같은 합 (대출은 빚으로 같이 센다)
        expect(cardTotal(st)).toBe(DECK_SIZE);
        expect(chipSum(st)).toBe(total);
        if (st.phase === 'play') {
          expect(aliveOf(st)).toContain(st.turn);
          const pub = JSON.stringify(onecard.publicView(st));
          expect(pub).not.toContain('"deck"');
          expect(pub).not.toContain('"hands"');
          if (st.s.bust > 0) for (const x of aliveOf(st)) expect(st.hands[x].length).toBeLessThanOrEqual(st.s.bust);
        }
        if (st.phase === 'result' && prev !== 'result') {
          rounds++;
          // 다 내서 이겼거나, 나머지가 모두 파산했다
          expect(st.hands[st.winners[0]].length === 0 || aliveOf(st).length === 1).toBe(true);
          expect(Object.values(st.payout).reduce((a, x) => a + x, 0)).toBe(0);
        }
      }
      expect(st.phase).toBe('final');
      expect(rounds).toBe(st.s.rounds);
      // Firebase 를 거쳐도 그대로
      const back = onecard.normalize(JSON.parse(JSON.stringify(st)));
      expect(back).toEqual(st);
    });
  });
});

describe('원카드 · NPC 끼리 1,000판', () => {
  it('1등 비율: 쉬움 < 보통 < 어려움', () => {
    // 한 판 = 바닐라 한 게임. 셋이 자리를 돌려 앉는다.
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const wins: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const order = levels.map((_, i) => levels[(i + g) % 3]);
      const seats = order.map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = onecard.init({}, ctx(0, seats), 5000 + g);
      let now = 0;
      for (let i = 0; i < 5000 && st.phase !== 'final'; i++) { now += 1000; st = onecard.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('final');
      wins[st.winners[0]]++;
    }
    expect(wins.easy).toBeLessThan(wins.normal);
    expect(wins.normal).toBeLessThan(wins.hard);
  });
});

describe('원카드 · normalize', () => {
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, out: undefined, lastCards: undefined, hands: { a: st.hands.a }, played: undefined, s: { ...st.s, bust: '0', rounds: '3' } }));
    const back = onecard.normalize(raw);
    expect(back.out).toEqual([]);
    expect(back.lastCards).toEqual([]);
    expect(back.hands.b).toEqual([]);
    expect(back.played.c).toEqual([0, 0, 0, 0]);
    expect(back.s.bust).toBe(0);
    expect(back.s.rounds).toBe(3);
    expect(ONECARD_DEFAULTS.bust).toBe(20);
    expect(nextFrom({ participants: ['a', 'b', 'c'], out: ['b'] }, 'a', 1, 1)).toBe('c');
  });
});
