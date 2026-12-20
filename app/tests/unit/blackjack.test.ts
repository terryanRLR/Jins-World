import { describe, expect, it } from 'vitest';
import {
  blackjack, BLACKJACK_DEFAULTS, BET_MS, PLAY_MS, RESULT_MS, TIMED_MS, npcInput,
  type BlackjackSettings, type BlackjackState,
} from '../../src/engine/blackjack';
import {
  type Card, basicMove, countedMove, easyMove, handValue, hiLo, isBlackjack, npcBet, npcMove, trueCount,
} from '../../src/engine/blackjackMath';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];

// 카드 만들기: 무늬는 ♠ 로. A=0, 2=1 … 10=9, J=10, Q=11, K=12
const R: Record<string, number> = { A: 0, J: 10, Q: 11, K: 12 };
const c = (label: string | number): Card => (typeof label === 'number' ? label - 1 : R[label]);
const cs = (...l: (string | number)[]) => l.map(c);
const opts = { canDouble: true, canSplit: true, canSurrender: false, h17: false };

function ok(r: ReturnType<typeof blackjack.apply>): BlackjackState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
function start(s: Partial<BlackjackSettings> = {}, seats = two, seed = 7, chips?: Ctx['chips']) {
  return blackjack.init(s, ctx(0, seats, chips), seed);
}
/** 시험용: 다음에 나올 카드를 정해 둔다 (사람 순서대로 한 장씩, 딜러, 다시 한 장씩, 딜러 엎은 카드, 그다음 뽑을 카드) */
function stack(st: BlackjackState, cards: Card[]): BlackjackState {
  return { ...st, shoe: [...cards, ...st.shoe] };
}
function betAll(st0: BlackjackState, amount = 10, seats = two, now = 100): BlackjackState {
  let st = st0;
  for (const x of seats) st = ok(blackjack.apply(st, x.id, { type: 'bet', amount }, ctx(now, seats)));
  return st;
}
const chips = (st: BlackjackState, x: string) => st.bank[x].n - st.bank[x].debt;

describe('블랙잭 · 점수', () => {
  it('A 는 11, 넘치면 1', () => {
    expect(handValue(cs('A', 6))).toEqual({ total: 17, soft: true });
    expect(handValue(cs('A', 6, 9))).toEqual({ total: 16, soft: false });
    expect(handValue(cs('A', 'A', 9))).toEqual({ total: 21, soft: true });
    expect(handValue(cs('K', 'Q', 5)).total).toBe(25);
  });
  it('블랙잭은 처음 두 장으로 21', () => {
    expect(isBlackjack(cs('A', 'K'))).toBe(true);
    expect(isBlackjack(cs('A', 5, 5))).toBe(false);
  });
  it('하이로우 셈과 진짜 셈', () => {
    expect(cs(2, 6, 7, 9, 10, 'K', 'A').map(hiLo)).toEqual([1, 1, 0, 0, -1, -1, -1]);
    expect(trueCount(4, 104)).toBe(2);
    expect(trueCount(4, 10)).toBe(8); // 반 벌 아래는 반 벌로
  });
  it('여러 벌이어도 카드 모양은 같다', () => {
    expect(handValue([0, 52, 104]).total).toBe(13); // A 세 장
  });
});

describe('블랙잭 · 기본 전략표', () => {
  it('하드', () => {
    expect(basicMove(cs(10, 6), c(7), opts)).toBe('hit');
    expect(basicMove(cs(10, 6), c(6), opts)).toBe('stand');
    expect(basicMove(cs(10, 2), c(3), opts)).toBe('hit');
    expect(basicMove(cs(10, 2), c(4), opts)).toBe('stand');
    expect(basicMove(cs(6, 5), c(10), opts)).toBe('double');
    expect(basicMove(cs(6, 5), c('A'), opts)).toBe('hit');
    expect(basicMove(cs(6, 5), c('A'), { ...opts, h17: true })).toBe('double');
    expect(basicMove(cs(5, 4), c(2), opts)).toBe('hit');
    expect(basicMove(cs(5, 4), c(3), opts)).toBe('double');
    expect(basicMove(cs(4, 3, 4), c(6), opts)).toBe('hit'); // 세 장이면 더블 대신 받기
  });
  it('소프트', () => {
    expect(basicMove(cs('A', 7), c(2), opts)).toBe('stand');
    expect(basicMove(cs('A', 7), c(4), opts)).toBe('double');
    expect(basicMove(cs('A', 7), c(9), opts)).toBe('hit');
    expect(basicMove(cs('A', 7), c(4), { ...opts, canDouble: false })).toBe('stand');
    expect(basicMove(cs('A', 2), c(5), opts)).toBe('double');
    expect(basicMove(cs('A', 8), c(6), opts)).toBe('stand');
  });
  it('짝 나누기', () => {
    expect(basicMove(cs(8, 8), c(10), opts)).toBe('split');
    expect(basicMove(cs('A', 'A'), c(6), opts)).toBe('split');
    expect(basicMove(cs(10, 'K'), c(6), opts)).toBe('stand');
    expect(basicMove(cs(9, 9), c(7), opts)).toBe('stand');
    expect(basicMove(cs(5, 5), c(6), opts)).toBe('double');
    expect(basicMove(cs(8, 8), c(10), { ...opts, canSplit: false })).toBe('hit');
  });
  it('항복은 켰을 때만', () => {
    expect(basicMove(cs(10, 6), c(10), { ...opts, canSurrender: true })).toBe('surrender');
    expect(basicMove(cs(10, 6), c(10), opts)).toBe('hit');
  });
  it('쉬움은 15 이하면 받는다', () => {
    expect(easyMove(cs(10, 5))).toBe('hit');
    expect(easyMove(cs(10, 6))).toBe('stand');
  });
  it('어려움은 셈이 높으면 16 대 10 에서 멈춘다', () => {
    expect(countedMove(cs(10, 6), c(10), opts, 1)).toBe('stand');
    expect(countedMove(cs(10, 6), c(10), opts, -1)).toBe('hit');
    expect(countedMove(cs(10, 2), c(3), opts, 3)).toBe('stand');
  });
  it('어려움은 남은 덱이 유리할수록 크게 건다', () => {
    expect(npcBet('hard', 0, 104, 1000, 1).bet).toBe(10);
    expect(npcBet('hard', 10, 104, 1000, 1).bet).toBe(200);
    expect(npcBet('hard', 10, 104, 60, 1).bet).toBe(50); // 가진 것 안에서
    expect(npcBet('normal', 10, 104, 1000, 1).bet).toBe(50);
  });
});

describe('블랙잭 · 판 흐름', () => {
  it('걸기 → 두 장씩 → 동시에 고르기, 딜러 두 번째 카드와 덱은 안 보인다', () => {
    let st = start();
    expect(st.phase).toBe('bet');
    expect(st.deadline).toBe(BET_MS);
    st = stack(st, cs(10, 9, 5, 7, 8, 'K'));
    st = betAll(st, 50);
    expect(st.phase).toBe('play');
    expect(st.players.a.hands[0].cards).toEqual(cs(10, 7));
    expect(st.players.b.hands[0].cards).toEqual(cs(9, 8));
    expect(st.dealer).toEqual(cs(5, 'K'));
    expect(chips(st, 'a')).toBe(950);
    const pub = blackjack.publicView(st) as { dealer: Card[]; shoe?: unknown; cardsLeft: number; rc?: unknown };
    expect(pub.dealer).toEqual(cs(5));
    expect(pub.shoe).toBeUndefined();
    expect(pub.rc).toBeUndefined();
    expect(pub.cardsLeft).toBe(st.shoe.length);
    expect(JSON.stringify(pub)).not.toContain('"shoe"');
    expect(blackjack.privateView(st, 'a')).toBeNull();
  });
  it('엎은 카드는 셈에 넣지 않다가 딜러 차례에 넣는다', () => {
    let st = stack(start(), cs(10, 9, 5, 7, 8, 'K'));
    st = betAll(st);
    // 10(−1) 9(0) 5(+1) 7(0) 8(0) → 0, K 는 아직
    expect(st.rc).toBe(0);
    st = ok(blackjack.apply(st, 'a', { type: 'stand' }, ctx(200, two)));
    st = ok(blackjack.apply(st, 'b', { type: 'stand' }, ctx(200, two)));
    expect(st.phase).toBe('dealer');
    expect(st.rc).toBe(-1);
    expect((blackjack.publicView(st) as { dealer: Card[] }).dealer).toHaveLength(2);
  });
  it('딜러는 16 이하면 받고 17 이상이면 멈춘다. 이기면 2배, 비기면 돌려받기', () => {
    let st = stack(start(), cs(10, 10, 6, 'K', 7, 'Q', 3, 9));
    st = betAll(st, 100);
    // a: 10 K = 20, b: 10 7 = 17, 딜러 6 Q = 16
    st = ok(blackjack.apply(st, 'a', { type: 'stand' }, ctx(200, two)));
    st = ok(blackjack.apply(st, 'b', { type: 'stand' }, ctx(200, two)));
    let now = 200;
    for (let i = 0; i < 10 && st.phase === 'dealer'; i++) { now += 1000; st = blackjack.tick(st, ctx(now, two)) ?? st; }
    expect(st.phase).toBe('result');
    expect(st.dealer).toEqual(cs(6, 'Q', 3)); // 19 에서 멈춤
    expect(st.players.a.hands[0].outcome).toBe('win');
    expect(st.players.b.hands[0].outcome).toBe('lose');
    expect(chips(st, 'a')).toBe(1100);
    expect(chips(st, 'b')).toBe(900);
  });
  it('블랙잭은 1.5배, 6:5 면 1.2배', () => {
    for (const [pay, gain] of [['3:2', 150], ['6:5', 120]] as const) {
      let st = stack(start({ bjPay: pay }), cs('A', 9, 5, 'K', 9, 'Q', 4));
      st = betAll(st, 100);
      expect(st.players.a.hands[0].done).toBe(true); // 블랙잭은 바로 끝
      st = ok(blackjack.apply(st, 'b', { type: 'stand' }, ctx(200, two)));
      let now = 200;
      for (let i = 0; i < 10 && st.phase === 'dealer'; i++) { now += 1000; st = blackjack.tick(st, ctx(now, two)) ?? st; }
      expect(st.players.a.hands[0].outcome).toBe('bj');
      expect(chips(st, 'a')).toBe(1000 + gain);
      expect(st.players.b.hands[0].outcome).toBe('lose'); // 18 대 19
    }
  });
  it('딜러가 A · 10 을 보이고 블랙잭이면 바로 열고 끝난다. 내 블랙잭과는 비김', () => {
    let st = stack(start(), cs('A', 10, 'A', 'K', 5, 'K'));
    st = betAll(st, 50);
    expect(st.phase).toBe('result');
    expect(st.holeShown).toBe(true);
    expect(st.players.a.hands[0].outcome).toBe('push');
    expect(st.players.b.hands[0].outcome).toBe('lose');
    expect(chips(st, 'a')).toBe(1000);
    expect(chips(st, 'b')).toBe(950);
    expect(st.log.some((e) => e.kind === 'dbj')).toBe(true);
  });
  it('버스트하면 딜러를 기다리지 않고 진다. 모두 버스트면 딜러는 더 안 받는다', () => {
    let st = stack(start(), cs(10, 10, 6, 'K', 'Q', 10, 'Q', 2));
    st = betAll(st);
    st = ok(blackjack.apply(st, 'a', { type: 'hit' }, ctx(200, two)));
    expect(st.players.a.hands[0].done).toBe(true);
    expect(handValue(st.players.a.hands[0].cards).total).toBe(30);
    st = ok(blackjack.apply(st, 'b', { type: 'hit' }, ctx(200, two)));
    expect(st.phase).toBe('dealer');
    st = blackjack.tick(st, ctx(2000, two))!;
    expect(st.phase).toBe('result');
    expect(st.dealer).toHaveLength(2);
    expect(st.players.a.hands[0].outcome).toBe('bust');
  });
  it('더블: 한 번 더 걸고 딱 한 장', () => {
    let st = stack(start(), cs(6, 10, 9, 'K', 7, 'Q', 'K'));
    st = betAll(st, 100);
    // a: 6 K = 16
    expect(handValue(st.players.a.hands[0].cards).total).toBe(16);
    const bad = blackjack.apply(st, 'a', { type: 'split' }, ctx(200, two));
    expect(isError(bad)).toBe(true);
    st = ok(blackjack.apply(st, 'a', { type: 'double' }, ctx(200, two)));
    const h = st.players.a.hands[0];
    expect(h.cards).toHaveLength(3);
    expect(h.bet).toBe(200);
    expect(h.done).toBe(true);
    expect(st.bank.a.n).toBe(800);
    const off = stack(start({ double: 'off' }), cs(6, 10, 9, 'K', 7, 'Q', 'K'));
    expect(isError(blackjack.apply(betAll(off), 'a', { type: 'double' }, ctx(200, two)))).toBe(true);
  });
  it('스플릿: 두 손으로 나누고, 바닐라는 1번까지. A 를 나누면 한 장씩만', () => {
    let st = stack(start(), cs(8, 10, 9, 8, 10, 'K', 3, 2));
    st = betAll(st, 50);
    st = ok(blackjack.apply(st, 'a', { type: 'split' }, ctx(200, two)));
    expect(st.players.a.hands.map((h) => h.cards)).toEqual([cs(8, 3), cs(8, 2)]);
    expect(st.bank.a.n).toBe(900);
    st = ok(blackjack.apply(st, 'a', { type: 'stand' }, ctx(200, two)));
    expect(st.players.a.active).toBe(1);
    st = ok(blackjack.apply(st, 'a', { type: 'stand' }, ctx(200, two)));
    expect(st.players.a.hands.every((h) => h.done)).toBe(true);

    let aces = stack(start(), cs('A', 10, 9, 'A', 10, 'K', 'K', 5));
    aces = betAll(aces, 50);
    aces = ok(blackjack.apply(aces, 'a', { type: 'split' }, ctx(200, two)));
    expect(aces.players.a.hands.every((h) => h.done && h.cards.length === 2)).toBe(true);
    expect(aces.players.a.hands[0].fromSplit).toBe(true); // A+K 는 21 이지만 블랙잭이 아니다

    let again = stack(start(), cs(8, 10, 9, 8, 10, 'K', 8, 2));
    again = ok(blackjack.apply(betAll(again), 'a', { type: 'split' }, ctx(200, two)));
    expect(isError(blackjack.apply(again, 'a', { type: 'split' }, ctx(200, two)))).toBe(true); // 8 8 이 또 나와도 1번까지
  });
  it('항복은 켰을 때 처음 두 장에서만, 반을 돌려받는다', () => {
    let st = stack(start({ surrender: 'on' }), cs(10, 10, 'K', 6, 7, 7, 2));
    st = betAll(st, 100);
    st = ok(blackjack.apply(st, 'a', { type: 'surrender' }, ctx(200, two)));
    st = ok(blackjack.apply(st, 'b', { type: 'stand' }, ctx(200, two)));
    let now = 200;
    for (let i = 0; i < 10 && st.phase === 'dealer'; i++) { now += 1000; st = blackjack.tick(st, ctx(now, two)) ?? st; }
    expect(st.players.a.hands[0].outcome).toBe('surrender');
    expect(chips(st, 'a')).toBe(950);
    const off = betAll(stack(start(), cs(10, 10, 'K', 6, 7, 7)));
    expect(isError(blackjack.apply(off, 'a', { type: 'surrender' }, ctx(200, two)))).toBe(true);
  });
  it('보험: 켰을 때 딜러가 A 를 보이면 묻고, 딜러 블랙잭이면 2배', () => {
    let st = stack(start({ insurance: 'on' }), cs(10, 9, 'A', 9, 8, 'K'));
    st = betAll(st, 100);
    expect(st.phase).toBe('insurance');
    st = ok(blackjack.apply(st, 'a', { type: 'insure', yes: true }, ctx(200, two)));
    st = ok(blackjack.apply(st, 'b', { type: 'insure', yes: false }, ctx(200, two)));
    expect(st.phase).toBe('result');
    expect(chips(st, 'a')).toBe(1000); // 본판 −100, 보험 +100
    expect(chips(st, 'b')).toBe(900);
    const off = betAll(stack(start(), cs(10, 9, 'A', 9, 8, 5)));
    expect(off.phase).toBe('play'); // 꺼져 있으면 묻지 않는다
  });
  it('걸 수 있는 크기 · 모자라면 못 건다 · 0 이면 가족 대출', () => {
    const st = start({}, two, 7, { a: { n: 30, debt: 0 }, b: { n: 0, debt: 500 } });
    expect(isError(blackjack.apply(st, 'a', { type: 'bet', amount: 50 }, ctx(100, two)))).toBe(true);
    expect(isError(blackjack.apply(st, 'a', { type: 'bet', amount: 15 }, ctx(100, two)))).toBe(true);
    const lent = ok(blackjack.apply(st, 'b', { type: 'bet', amount: 10 }, ctx(100, two)));
    expect(lent.bank.b).toEqual({ n: 490, debt: 1000 });
    expect(lent.log.some((e) => e.kind === 'loan' && e.seats?.[0] === 'b')).toBe(true);
  });
  it('시간이 다 되면 지난번 크기(처음엔 10)로 대신 걸고, 고르기는 기본 전략표로 받기 · 멈춤만', () => {
    let st = stack(start(), cs(10, 2, 9, 'K', 3, 10, 5, 5));
    st = blackjack.tick(st, ctx(BET_MS, two))!;
    expect(st.phase).toBe('play');
    expect(st.players.a.bet).toBe(10);
    st = blackjack.tick(st, ctx(BET_MS + PLAY_MS, two))!;
    // a: 10 K = 20 멈춤. b: 2 3 = 5 → 받기, 딜러 9 를 보면 16 될 때까지
    expect(st.players.a.hands[0].cards).toHaveLength(2);
    expect(st.players.b.hands[0].cards.length).toBeGreaterThan(2);
    expect(['dealer', 'result']).toContain(st.phase);
  });
  it('이번 판에 없는 사람 · 다른 사람 차례는 막는다', () => {
    const st = start();
    expect(isError(blackjack.apply(st, 'zz', { type: 'bet', amount: 10 }, ctx(100, two)))).toBe(true);
    expect(isError(blackjack.apply(st, 'a', { type: 'hit' }, ctx(100, two)))).toBe(true);
  });
  it('10판이면 끝, 사람 셋이 아무것도 안 해도 15분 안에 끝난다', () => {
    const seats = [seat('a'), seat('b'), seat('c')];
    let st = blackjack.init({}, ctx(0, seats), 11);
    let now = 0;
    for (let i = 0; i < 4000 && st.phase !== 'final'; i++) { now += 500; st = blackjack.tick(st, ctx(now, seats)) ?? st; }
    expect(st.phase).toBe('final');
    expect(st.round).toBe(10);
    expect(now).toBeLessThan(15 * 60_000);
    expect(now).toBeGreaterThan(10 * (BET_MS + PLAY_MS + RESULT_MS) - 1);
  });
  it('시간제(15분)는 15분이 지나면 그 판까지 하고 끝', () => {
    const seats = [seat('n', { isNpc: true, npcLevel: 'normal' })];
    let st = blackjack.init({ rounds: 0 }, ctx(0, seats), 3);
    let now = 0;
    for (let i = 0; i < 20000 && st.phase !== 'final'; i++) { now += 500; st = blackjack.tick(st, ctx(now, seats)) ?? st; }
    expect(st.phase).toBe('final');
    expect(now).toBeGreaterThanOrEqual(TIMED_MS);
    expect(st.round).toBeGreaterThan(10);
  });
  it('덱을 75% 쓰면 다음 판 전에 다시 섞는다', () => {
    const seats = [seat('n', { isNpc: true, npcLevel: 'normal' }), seat('m', { isNpc: true, npcLevel: 'hard' })];
    let st = blackjack.init({ decks: 1, rounds: 20 }, ctx(0, seats), 5);
    let now = 0;
    let shuffles = 0;
    let minLeft = 52;
    for (let i = 0; i < 20000 && st.phase !== 'final'; i++) {
      now += 500;
      const next = blackjack.tick(st, ctx(now, seats)) ?? st;
      if (next.phase === 'bet' && st.phase !== 'bet') minLeft = Math.min(minLeft, next.shoe.length);
      if (next.shoe.length > st.shoe.length) shuffles++;
      st = next;
    }
    expect(shuffles).toBeGreaterThan(0);
    expect(minLeft).toBeGreaterThan(13); // 판 시작 때는 늘 4분의 1 넘게 남아 있다
    expect(st.log.some((e) => e.kind === 'shuffle')).toBe(true);
  });
});

describe('블랙잭 · NPC · 대리', () => {
  it('NPC 와 자리 비운 사람은 스스로 걸고 고른다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('n', { isNpc: true, npcLevel: 'hard' }), seat('m', { isNpc: true, npcLevel: 'easy' })];
    let st = blackjack.init({}, ctx(0, seats), 3);
    let now = 0;
    for (let i = 0; i < 200 && st.phase !== 'result'; i++) { now += 500; st = blackjack.tick(st, ctx(now, seats)) ?? st; }
    expect(st.phase).toBe('result');
    expect(now).toBeLessThan(BET_MS + PLAY_MS); // 시간이 다 되기 전에 스스로
    expect(st.players.a.proxy).toBe(true);
    expect(st.log.some((e) => e.kind === 'proxy')).toBe(true);
  });
  it('NPC 는 덱 순서를 보지 않는다: 남은 덱이 달라도 같은 선택', () => {
    let st = stack(start({}, [seat('a'), seat('b')]), cs(10, 9, 5, 6, 8, 'K'));
    st = betAll(st);
    const a = npcInput(st, 'a');
    const other = npcInput({ ...st, shoe: [...st.shoe].reverse(), dealer: [st.dealer[0], c('A')] }, 'a');
    for (const lv of ['easy', 'normal', 'hard'] as NpcLevel[]) expect(npcMove(a, lv)).toBe(npcMove(other, lv));
  });
  it('NPC 끼리 1,000판: 쉬움 < 보통 < 어려움', () => {
    // 한 판 = 10판(라운드) 한 게임. 셋이 자리를 돌려 앉는다.
    // 블랙잭은 모두 같은 딜러와 하는 게임이라, 「건 배틀칩에 비해 얼마나 따는가(수익률)」로 승률을 잰다.
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const net: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    const bet: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    const won: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    const hands: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const order = levels.map((_, i) => levels[(i + g) % 3]);
      const seats = order.map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = blackjack.init({}, ctx(0, seats), 5000 + g);
      let now = 0;
      for (let i = 0; i < 2000 && st.phase !== 'final'; i++) {
        now += 2500;
        const prev = st.phase;
        st = blackjack.tick(st, ctx(now, seats)) ?? st;
        if (st.phase === 'result' && prev !== 'result') {
          for (const lv of levels) for (const h of st.players[lv].hands) {
            hands[lv]++;
            bet[lv] += h.bet;
            if ((h.net ?? 0) > 0) won[lv]++;
          }
        }
      }
      expect(st.phase).toBe('final');
      for (const lv of levels) net[lv] += st.bank[lv].n - st.bank[lv].debt - st.startNet[lv];
    }
    const roi = (lv: string) => net[lv] / bet[lv];
    expect(roi('easy')).toBeLessThan(roi('normal'));
    expect(roi('normal')).toBeLessThan(roi('hard'));
    // 이긴 손 비율도 쉬움이 가장 낮다 (보통과 어려움은 고르는 법이 거의 같아서 비슷하다)
    expect(won.easy / hands.easy).toBeLessThan(won.normal / hands.normal);
    expect(won.easy / hands.easy).toBeLessThan(won.hard / hands.hard);
  });
});

describe('블랙잭 · normalize', () => {
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, dealer: undefined, lastBet: undefined, players: { a: { bet: 10 } }, s: { ...st.s, decks: '4', rounds: '0' } }));
    const back = blackjack.normalize(raw);
    expect(back.dealer).toEqual([]);
    expect(back.lastBet).toEqual({});
    expect(back.players.a.hands).toEqual([]);
    expect(back.s.decks).toBe(4);
    expect(back.s.rounds).toBe(0);
    expect(BLACKJACK_DEFAULTS.decks).toBe(2);
  });
});
