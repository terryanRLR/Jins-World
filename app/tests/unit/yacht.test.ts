import { describe, expect, it } from 'vitest';
import { yacht, YACHT_DEFAULTS, TURNS, MAX_ROLLS, totalWith, type YachtSettings, type YachtState } from '../../src/engine/yacht';
import { CATS, BONUS, npcHold, openCats, outcomes, pickCat, scoreOf, totalOf, upperSum } from '../../src/engine/yachtMath';
import { GAMES, catOf } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { describe as say } from '../../src/ui/summary';
import { roundWinners } from '../../src/engine/streak';
import { LOCAL_GAMES, pendingSeats, startLocal } from '../../src/local/session';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];

function ok(r: ReturnType<typeof yacht.apply>): YachtState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
const start = (s: Partial<YachtSettings> = {}, seats = two, seed = 3, chips?: Ctx['chips']) => yacht.init(s, ctx(0, seats, chips), seed);
const withDice = (st: YachtState, who: string, dice: number[], rolls = 1): YachtState =>
  ({ ...st, players: { ...st.players, [who]: { ...st.players[who], dice, rolls } } });
const chipSum = (st: YachtState) => Object.values(st.bank).reduce((x, b) => x + b.n - b.debt, 0) + st.pot;

describe('요트 주사위 · 칸 점수', () => {
  it('1~6 · 초이스 · 포카드 · 풀하우스 · 줄 · 요트', () => {
    expect(scoreOf('threes', [3, 3, 1, 3, 6])).toBe(9);
    expect(scoreOf('choice', [3, 3, 1, 3, 6])).toBe(16);
    expect(scoreOf('four', [2, 2, 2, 2, 6])).toBe(14);
    expect(scoreOf('four', [2, 2, 2, 5, 6])).toBe(0);
    expect(scoreOf('full', [2, 2, 3, 3, 3])).toBe(13);
    expect(scoreOf('full', [4, 4, 4, 4, 4])).toBe(20); // 다섯 개 같아도 풀하우스
    expect(scoreOf('full', [2, 2, 3, 3, 4])).toBe(0);
    expect(scoreOf('small', [1, 2, 3, 4, 6])).toBe(15);
    expect(scoreOf('small', [3, 4, 5, 6, 6])).toBe(15);
    expect(scoreOf('small', [1, 2, 4, 5, 6])).toBe(0);
    expect(scoreOf('large', [2, 3, 4, 5, 6])).toBe(30);
    expect(scoreOf('large', [1, 2, 3, 4, 6])).toBe(0);
    expect(scoreOf('yacht', [5, 5, 5, 5, 5])).toBe(50);
  });
  it('위쪽 합 63 이상이면 보너스 35 (스위치로 끔)', () => {
    const sh = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, choice: 20 };
    expect(upperSum(sh)).toBe(63);
    expect(totalOf(sh, true)).toBe(63 + 20 + BONUS);
    expect(totalOf(sh, false)).toBe(83);
  });
  it('k 개를 굴린 묶음 확률의 합은 1', () => {
    for (let k = 1; k <= 5; k++) expect(outcomes(k).reduce((a, o) => a + o.p, 0)).toBeCloseTo(1, 10);
    expect(outcomes(5)).toHaveLength(252);
  });
});

describe('요트 주사위 · 한 판', () => {
  it('시작하면 모두 배틀칩을 걸고 1번째 차례', () => {
    const st = start();
    expect(st.phase).toBe('play');
    expect(st.turn).toBe(1);
    expect(st.pot).toBe(100);
    expect(st.bank.a.n).toBe(950);
  });
  it('굴리기는 세 번까지, 남긴 주사위는 그대로', () => {
    let st = start();
    st = ok(yacht.apply(st, 'a', { type: 'roll' }, ctx(1000, two)));
    expect(st.players.a.dice).toHaveLength(5);
    const first = st.players.a.dice;
    st = ok(yacht.apply(st, 'a', { type: 'roll', hold: [true, true, false, false, false] }, ctx(1100, two)));
    expect(st.players.a.dice.slice(0, 2)).toEqual(first.slice(0, 2));
    st = ok(yacht.apply(st, 'a', { type: 'roll', hold: [true, false, false, false, false] }, ctx(1200, two)));
    expect(st.players.a.rolls).toBe(MAX_ROLLS);
    expect(yacht.apply(st, 'a', { type: 'roll', hold: [] }, ctx(1300, two))).toEqual({ error: '세 번 다 굴렸어요. 칸을 골라요' });
  });
  it('모두 남기고 다시 굴리기는 안 되고, 굴리기 전에는 칸을 못 고른다', () => {
    let st = start();
    expect(yacht.apply(st, 'a', { type: 'score', cat: 'choice' }, ctx(1000, two))).toEqual({ error: '먼저 굴려요' });
    st = ok(yacht.apply(st, 'a', { type: 'roll' }, ctx(1000, two)));
    expect(yacht.apply(st, 'a', { type: 'roll', hold: [true, true, true, true, true] }, ctx(1100, two))).toEqual({ error: '다시 굴릴 주사위를 골라요' });
  });
  it('칸을 고르면 점수를 적고, 모두 고르면 다음 차례', () => {
    let st = start();
    st = withDice(st, 'a', [6, 6, 6, 6, 6]);
    st = ok(yacht.apply(st, 'a', { type: 'score', cat: 'yacht' }, ctx(1000, two)));
    expect(st.players.a.sheet.yacht).toBe(50);
    expect(st.log.some((e) => e.kind === 'yyacht')).toBe(false); // 다 고르기 전에는 알리지 않는다
    expect(yacht.apply(st, 'a', { type: 'roll' }, ctx(1000, two))).toEqual({ error: '이번 차례는 칸을 골랐어요. 다른 사람을 기다려요' });
    st = withDice(st, 'b', [1, 2, 3, 4, 5]);
    st = ok(yacht.apply(st, 'b', { type: 'score', cat: 'large' }, ctx(1100, two)));
    expect(st.turn).toBe(2);
    expect(st.players.a.done).toBe(false);
    expect(st.players.a.rolls).toBe(0);
    st = withDice(st, 'a', [6, 6, 6, 6, 6]);
    expect(yacht.apply(st, 'a', { type: 'score', cat: 'yacht' }, ctx(1200, two))).toEqual({ error: '이미 쓴 칸이에요' });
  });
  it('요트 100점 스위치', () => {
    let st = withDice(start({ yachtPts: 100 }), 'a', [2, 2, 2, 2, 2]);
    st = ok(yacht.apply(st, 'a', { type: 'score', cat: 'yacht' }, ctx(1000, two)));
    expect(st.players.a.sheet.yacht).toBe(100);
  });
  it('시간이 다 되면 안 굴린 사람도 굴리고 칸을 고른다', () => {
    let st = start();
    st = yacht.tick(st, ctx(st.deadline, two))!;
    expect(st.turn).toBe(2);
    expect(Object.keys(st.players.a.sheet)).toHaveLength(1);
  });
  it('12차례가 끝나면 합계 순위대로 판돈을 나눈다 (꼴찌 0)', () => {
    const seats = [seat('a'), seat('b'), seat('c')];
    let st = start({}, seats);
    const before = chipSum(st);
    let now = 1000;
    for (let t = 0; t < TURNS; t++) {
      for (const [x, d] of [['a', [6, 6, 6, 6, 6]], ['b', [1, 2, 3, 4, 5]], ['c', [1, 1, 2, 2, 3]]] as const) {
        st = withDice(st, x, [...d]);
        st = ok(yacht.apply(st, x, { type: 'score', cat: openCats(st.players[x].sheet)[0] }, ctx(now++, seats)));
      }
    }
    expect(st.phase).toBe('final');
    expect(st.ranking[0]).toBe('a');
    expect(st.winners).toEqual(['a']);
    expect(st.totals.a).toBe(totalWith(st.players.a.sheet, st.s));
    expect(st.payout.c).toBe(-50);
    expect(st.payout.a).toBeGreaterThan(st.payout.b);
    expect(chipSum(st)).toBe(before);
    expect(st.log.some((e) => e.kind === 'ywin')).toBe(true);
  });
});

describe('요트 주사위 · NPC', () => {
  it('칸 고르기: 요트가 나오면 요트, 쉬움은 지금 점수가 가장 큰 칸', () => {
    expect(pickCat([4, 4, 4, 4, 4], {}, 'normal', true)).toBe('yacht');
    expect(pickCat([1, 1, 2, 5, 6], {}, 'easy', true)).toBe('choice');
  });
  it('어려움: 큰 줄이 하나 모자라면 그 하나만 굴린다', () => {
    const h = npcHold([2, 3, 4, 5, 5], {}, 1, 'hard', true, 1).hold;
    expect(h.filter(Boolean)).toHaveLength(4);
  });
  it('NPC 는 정해 둔 때에 굴리고 칸을 고른다', () => {
    const seats = [seat('a'), seat('b', { isNpc: true, npcLevel: 'hard' })];
    let st = start({}, seats);
    let now = 0;
    while (!st.players.b.done && now < 30_000) { now += 500; st = yacht.tick(st, ctx(now, seats)) ?? st; }
    expect(st.players.b.done).toBe(true);
    expect(Object.keys(st.players.b.sheet)).toHaveLength(1);
    expect(st.players.a.done).toBe(false);
  });
  it('NPC 끼리 1,000판: 1등 횟수 쉬움 < 보통 < 어려움', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    const wins: Record<string, number> = { easy: 0, normal: 0, hard: 0 };
    for (let g = 0; g < 1000; g++) {
      const seats = levels.map((lv) => seat(lv, { isNpc: true, npcLevel: lv }));
      let st = yacht.init({}, ctx(0, seats), 500 + g);
      let now = 0;
      for (let i = 0; i < 10_000 && st.phase !== 'final'; i++) { now += 500; st = yacht.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('final');
      for (const x of st.winners) wins[x]++;
    }
    expect(wins.easy).toBeLessThan(wins.normal);
    expect(wins.normal).toBeLessThan(wins.hard);
  }, 120_000);
  it('스위치 조합마다 끝까지 간다 (Firebase 모양으로 저장했다 읽어도)', () => {
    for (const bonus of ['on', 'off'] as const) for (const yachtPts of [50, 100] as const) {
      const seats = [seat('p0', { isNpc: true, npcLevel: 'easy' }), seat('p1', { isNpc: true, npcLevel: 'hard' })];
      let st = yacht.init({ bonus, yachtPts }, ctx(0, seats), 77);
      let now = 0;
      for (let i = 0; i < 10_000 && st.phase !== 'final'; i++) { now += 500; st = yacht.normalize(JSON.parse(JSON.stringify(yacht.tick(st, ctx(now, seats)) ?? st))); }
      expect(st.phase).toBe('final');
      for (const x of st.participants) expect(Object.keys(st.players[x].sheet)).toHaveLength(CATS.length);
    }
  });
});

describe('요트 주사위 · 붙는 곳', () => {
  it('등록 · 주사위 탭 · 룰 카드 · 요약 · 연승 · 폰 하나 모드', () => {
    expect(GAMES.yacht).toBeDefined();
    expect(catOf('yacht')).toBe('dice');
    const ids = cardsFor('yacht', YACHT_DEFAULTS as unknown as Record<string, unknown>).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['yc-100', 'yc-nobonus', 'halftime']));
    expect(say({ at: 0, kind: 'yyacht', seats: ['a'], n: 50 }, { a: '할머니' })).toBe('⛵ 할머니 요트! (50점)');
    expect(roundWinners({ at: 0, kind: 'ywin', seats: ['a'] })).toEqual(['a']);
    expect(LOCAL_GAMES).toContain('yacht');
    const s = startLocal('yacht', [
      { id: 'L0', name: '나', face: '🐻', bg: '#fff', color: '#000', isNpc: false },
      { id: 'L1', name: '엄마', face: '🐰', bg: '#fff', color: '#000', isNpc: false },
    ], {}, 2);
    expect(pendingSeats(s.full)).toEqual(['L0', 'L1']);
  });
  it('normalize: 빈칸을 채운다', () => {
    const st = start();
    const raw = JSON.parse(JSON.stringify({ ...st, players: { a: { rolls: 1 } }, s: { ...st.s, time: '90', yachtPts: '100' } }));
    const back = yacht.normalize(raw);
    expect(back.players.a.dice).toEqual([]);
    expect(back.players.a.held).toEqual([false, false, false, false, false]);
    expect(back.players.b.sheet).toEqual({});
    expect(back.s.time).toBe(90);
    expect(back.s.yachtPts).toBe(100);
    expect(yacht.privateView(st, 'a')).toMatchObject({ turn: 1, dice: [], rolls: 0 });
    expect(yacht.privateView(st, '없는 자리')).toBeNull();
  });
});
