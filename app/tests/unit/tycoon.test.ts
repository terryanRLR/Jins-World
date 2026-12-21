// 대부호 (오빠 요청 2026-12-21)
import { describe, expect, it } from 'vitest';
import {
  tycoon, TYCOON_DEFAULTS, FIRST_CARD, RESULT_MS, active, titleOf,
  type TycoonAction, type TycoonSettings, type TycoonState,
} from '../../src/engine/tycoon';
import { beats, legalPlays, npcPlay, playOf, power } from '../../src/engine/tycoonMath';
import { BW_JOKER, cardOf, type Card } from '../../src/engine/cards';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, pendingSeats, startLocal, type LocalSeat } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const three = [seat('a'), seat('b'), seat('c')];
const four = [...three, seat('d')];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const c = (name: string): Card => (name === 'JK' ? BW_JOKER : cardOf(SUITS.indexOf(name[0]), RANKS.indexOf(name.slice(1))));
const cs = (...names: string[]) => names.map(c);

function ok(r: ReturnType<typeof tycoon.apply>): TycoonState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<TycoonSettings> = {}, seats = three, seed = 7) => tycoon.init(s, ctx(0, seats), seed);
const doIt = (st: TycoonState, a: TycoonAction, who = st.turn, seats = three) => ok(tycoon.apply(st, who, a, ctx(1000, seats)));
/** 시험용: 손패를 정해 두고 a 차례로 */
const setHands = (st: TycoonState, hands: Record<string, string[]>, turn = 'a'): TycoonState =>
  ({ ...st, phase: 'play', hands: Object.fromEntries(Object.entries(hands).map(([k, v]) => [k, cs(...v)])), turn, table: null, lastBy: '', passed: [], out: [], rev: false });

describe('대부호 · 세기 · 묶음', () => {
  it('3 < … < K < A < 2 < 조커', () => {
    const order = cs('♠3', '♠4', '♠10', '♠K', '♠A', '♠2', 'JK').map(power);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });
  it('같은 숫자 묶음만, 조커는 묶음에서 아무 숫자 · 한 장이면 가장 셈', () => {
    expect(playOf(cs('♠5', '♥5'))).toEqual({ power: power(c('♠5')), count: 2 });
    expect(playOf(cs('♠5', 'JK'))).toEqual({ power: power(c('♠5')), count: 2 });
    expect(playOf(cs('♠5', '♥6'))).toBeNull();
    const jk = playOf(cs('JK'))!;
    expect(beats(jk, playOf(cs('♠2'))!, false)).toBe(true);
    expect(beats(playOf(cs('♠2'))!, jk, false)).toBe(false);
    expect(beats(jk, playOf(cs('♠3'))!, true)).toBe(true); // 혁명 중에도 조커 한 장은 가장 셈
  });
  it('같은 장수 · 더 센 숫자만. 혁명이면 거꾸로', () => {
    const k = playOf(cs('♠K'))!;
    expect(beats(playOf(cs('♠A'))!, k, false)).toBe(true);
    expect(beats(playOf(cs('♠Q'))!, k, false)).toBe(false);
    expect(beats(playOf(cs('♠Q'))!, k, true)).toBe(true);
    expect(beats(playOf(cs('♠A', '♥A'))!, k, false)).toBe(false);
    const plays = legalPlays(cs('♠4', '♥4', '♦9', 'JK'), playOf(cs('♠5', '♥5')), false);
    expect(plays.map((p) => p.length)).toEqual(plays.map(() => 2));
    expect(plays.some((p) => p.includes(c('♦9')))).toBe(true); // 9 + 조커
  });
  it('계급: 넷 이상이면 대부호 · 부호 · … · 빈민 · 대빈민, 셋이면 대부호 · 평민 · 대빈민', () => {
    expect([0, 1, 2, 3].map((i) => titleOf(i, 4))).toEqual(['king', 'rich', 'poor', 'beggar']);
    expect([0, 1, 2, 3, 4].map((i) => titleOf(i, 5))).toEqual(['king', 'rich', 'common', 'poor', 'beggar']);
    expect([0, 1, 2].map((i) => titleOf(i, 3))).toEqual(['king', 'common', 'beggar']);
  });
});

describe('대부호 · 판', () => {
  it('53장을 다 나누고 ◆3 가진 사람부터', () => {
    const st = start();
    expect(Object.values(st.hands).flat()).toHaveLength(53);
    expect(st.hands[st.turn]).toContain(FIRST_CARD);
    expect(st.phase).toBe('play');
  });
  it('모두 패스하면 판을 치우고 마지막에 낸 사람이 새로', () => {
    let st = setHands(start(), { a: ['♠5', '♠9'], b: ['♠3', '♠4'], c: ['♥3', '♥4'] });
    st = doIt(st, { type: 'play', cards: cs('♠5') });
    expect(isError(tycoon.apply(st, 'b', { type: 'play', cards: cs('♠4') }, ctx(1000, three)))).toBe(true);
    st = doIt(st, { type: 'pass' });
    st = doIt(st, { type: 'pass' });
    expect(st.table).toBeNull();
    expect(st.turn).toBe('a');
    expect(isError(tycoon.apply(st, 'a', { type: 'pass' }, ctx(1000, three)))).toBe(true); // 처음엔 패스 못 함
  });
  it('조커 한 장은 아무도 못 이겨서 바로 판이 끝나고 낸 사람이 또 낸다', () => {
    let st = setHands(start(), { a: ['JK', '♠9'], b: ['♠3'], c: ['♥3'] });
    st = doIt(st, { type: 'play', cards: cs('JK') });
    expect(st.table).toBeNull();
    expect(st.turn).toBe('a');
  });
  it('4장 이상이면 혁명, 혁명 중에는 약한 숫자가 이긴다', () => {
    let st = setHands(start(), { a: ['♠7', '♥7', '♦7', '♣7', '♠K'], b: ['♠3', '♠4'], c: ['♥2', '♥A'] });
    st = doIt(st, { type: 'play', cards: cs('♠7', '♥7', '♦7', '♣7') });
    expect(st.rev).toBe(true);
    expect(st.log.some((e) => e.kind === 'dfrev')).toBe(true);
    st = doIt(st, { type: 'pass' }); st = doIt(st, { type: 'pass' });
    st = doIt(st, { type: 'play', cards: cs('♠K') });
    expect(isError(tycoon.apply(st, 'b', { type: 'play', cards: cs('♠4') }, ctx(1000, three)))).toBe(false); // 4 < K 이니 혁명 중엔 이김
    expect(isError(tycoon.apply(setHands({ ...start(), rev: true } as TycoonState, { a: ['♠K'], b: ['♥2'], c: ['♥3'] }), 'a', { type: 'play', cards: cs('♠K') }, ctx(1000, three)))).toBe(false);
  });
  it('8 자르기 스위치: 8 이 들면 판이 끊긴다', () => {
    let st = setHands(start({ eight: 'on' }), { a: ['♠8', '♠9'], b: ['♠3'], c: ['♥3'] });
    st = doIt(st, { type: 'play', cards: cs('♠8') });
    expect(st.table).toBeNull();
    expect(st.turn).toBe('a');
  });
  it('다 낸 순서로 계급과 배틀칩, 나머지 한 사람은 대빈민', () => {
    let st = setHands(start(), { a: ['♠2'], b: ['♠A'], c: ['♠3', '♥3'] });
    const net = (s: TycoonState) => Object.values(s.bank).reduce((x, b) => x + b.n - b.debt, 0);
    const before = net(st);
    st = doIt(st, { type: 'play', cards: cs('♠2') }); // a 다 냄
    expect(st.out).toEqual(['a']);
    st = doIt(st, { type: 'pass' }); // b
    st = doIt(st, { type: 'pass' }); // c → 판 치움, a 가 나갔으니 다음 사람 b
    expect(st.turn).toBe('b');
    st = doIt(st, { type: 'play', cards: cs('♠A') }); // b 다 냄 → 끝
    expect(st.phase).toBe('result');
    expect(st.titles).toEqual({ a: 'king', b: 'common', c: 'beggar' });
    expect(st.payout).toEqual({ a: 40, b: 0, c: -40 });
    expect(net(st)).toBe(before);
    expect(say(st.log.find((e) => e.kind === 'dfwin')!, { a: '아빠' })).toBe('👑 아빠 대부호!');
  });
  it('다음 판: 대빈민이 가장 센 2장을 대부호에게, 대부호는 아무 2장을 돌려주고, 대빈민부터', () => {
    let st = setHands(start({ rounds: 3 }), { a: ['♠2'], b: ['♠A'], c: ['♠3', '♥3'] });
    st = doIt(st, { type: 'play', cards: cs('♠2') });
    st = doIt(st, { type: 'pass' }); st = doIt(st, { type: 'pass' });
    st = doIt(st, { type: 'play', cards: cs('♠A') });
    const before = st;
    st = tycoon.tick(st, ctx(before.phaseAt + RESULT_MS + 1, three))!;
    expect(st.phase).toBe('trade');
    expect(st.owe).toEqual({ a: 2 });
    expect(st.got.a).toHaveLength(2);
    expect(st.hands.a).toHaveLength(18 + 2);
    expect(st.hands.c).toHaveLength(17 - 2);
    const maxC = Math.max(...st.hands.c.map(power));
    for (const g of st.got.a) expect(power(g)).toBeGreaterThanOrEqual(maxC);
    // 다른 사람 카드는 못 돌려준다 · 장수가 맞아야 한다
    expect(isError(tycoon.apply(st, 'a', { type: 'give', cards: st.hands.a.slice(0, 1) }, ctx(2000, three)))).toBe(true);
    const back = st.hands.a.slice(0, 2);
    st = ok(tycoon.apply(st, 'a', { type: 'give', cards: back }, ctx(2000, three)));
    expect(st.phase).toBe('play');
    expect(st.turn).toBe('c');
    for (const b of back) expect(st.hands.c).toContain(b);
    expect((tycoon.publicView(st) as Record<string, unknown>).got).toBeUndefined();
  });
  it('시간이 다 되면: 판이 있으면 패스, 처음 낼 차례면 가장 약한 한 장', () => {
    let st = setHands(start(), { a: ['♠9', '♠4'], b: ['♠3'], c: ['♥3'] });
    st = { ...st, deadline: 1000 };
    st = tycoon.tick(st, ctx(1001, three))!;
    expect(st.table?.cards).toEqual(cs('♠4'));
    st = tycoon.tick(st, ctx(st.deadline + 1, three))!;
    expect(st.passed).toContain('b');
  });
});

describe('대부호 · NPC', () => {
  it('보통은 가장 약한 묶음을 깨지 않고 내고, 조커는 아낀다', () => {
    const r = npcPlay({ hand: cs('♠4', '♥4', '♠5', 'JK', '♠9', '♠10', '♠J', '♠Q'), table: null, rev: false, others: [5] }, 'normal', 1);
    expect(r.cards).toEqual(cs('♠4', '♥4')); // 4 두 장을 깨지 않고 함께
    const r2 = npcPlay({ hand: cs('♠4', '♥4', 'JK', '♠9', '♠10', '♠J', '♠Q'), table: playOf(cs('♠3')), rev: false, others: [5] }, 'normal', 1);
    expect(r2.cards).toEqual(cs('♠9'));
  });
  it('NPC 셋 600판 번 배틀칩: 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const gain: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 600; g++) {
      const seats = Array.from({ length: 4 }, (_, i) => levels[(i + g) % 3]).map((lv, i) => seat(`${lv}${i}`, { isNpc: true, npcLevel: lv }));
      let st = tycoon.init({ rounds: 1 }, ctx(0, seats), 900 + g);
      let now = 0;
      for (let i = 0; i < 20_000 && st.phase !== 'result'; i++) { now += 500; st = tycoon.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('result');
      for (const x of st.participants) gain[x.replace(/\d/g, '')] += st.payout[x];
    }
    expect(gain.easy).toBeLessThan(gain.normal);
    expect(gain.normal).toBeLessThan(gain.hard);
  }, 60_000);
  it('바치기가 있는 3판도 NPC 끼리 끝까지 간다 (배틀칩 합이 맞다)', () => {
    const seats = four.map((x, i) => ({ ...x, isNpc: true, npcLevel: (['easy', 'normal', 'hard', 'normal'] as NpcLevel[])[i] }));
    let st = tycoon.init({ rounds: 3 }, ctx(0, seats), 5);
    const net = (s: TycoonState) => Object.values(s.bank).reduce((x, b) => x + b.n - b.debt, 0);
    const before = net(st);
    let now = 0;
    let trades = 0;
    for (let i = 0; i < 50_000 && st.phase !== 'final'; i++) {
      now += 500;
      st = tycoon.tick(st, ctx(now, seats)) ?? st;
      if (st.phase === 'trade') trades++;
    }
    expect(st.phase).toBe('final');
    expect(trades).toBeGreaterThan(0);
    expect(net(st)).toBe(before);
  });
});

describe('대부호 · 붙는 곳', () => {
  it('카드 탭 · 룰 카드 · 요약 · 연승 · 폰 하나 모드', () => {
    expect(GAMES.tycoon).toBeDefined();
    expect(catOf('tycoon')).toBe('card');
    const ids = cardsFor('tycoon', TYCOON_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['df-eight', 'df-norev', 'halftime']));
    expect(roundWinners({ at: 0, kind: 'dfwin', seats: ['a'] })).toEqual(['a']);
    expect(LOCAL_GAMES).toContain('tycoon');
    const seats: LocalSeat[] = ['L0', 'L1', 'L2'].map((id) => ({ id, name: id, face: '🐻', bg: '#fff', color: '#000', isNpc: false }));
    const s = startLocal('tycoon', seats, {}, 5);
    const st = s.full as unknown as TycoonState;
    expect(pendingSeats(s.full)).toEqual([st.turn]);
    expect(active(st)).toHaveLength(3);
  });
  it('Firebase 가 빈칸을 지워도 채운다', () => {
    const st = start();
    expect(tycoon.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = tycoon.normalize(JSON.parse(JSON.stringify({ ...st, table: undefined, passed: undefined, out: undefined, hands: { a: st.hands.a }, s: { ...st.s, bet: '50', eight: 'x' } })));
    expect(back.table).toBeNull();
    expect(back.passed).toEqual([]);
    expect(back.out).toEqual([]);
    expect(back.hands.b).toEqual([]);
    expect(back.s.bet).toBe(50);
    expect(back.s.eight).toBe('off');
  });
});
