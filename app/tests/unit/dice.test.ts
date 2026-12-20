import { describe, expect, it } from 'vitest';
import { dice, PLAY_MS, RESULT_MS, TIE_MS, type DiceState, type DiceSettings } from '../../src/engine/dice';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[], chips?: Ctx['chips']): Ctx => ({ now, seats, chips });
const two = [seat('a'), seat('b')];

function ok(r: ReturnType<typeof dice.apply>): DiceState {
  if (isError(r)) throw new Error(r.error);
  return r;
}
function start(s: Partial<DiceSettings>, seats = two, seed = 7, chips?: Ctx['chips']) {
  return dice.init(s, ctx(0, seats, chips), seed);
}
const total = (st: DiceState) => Object.values(st.bank).reduce((x, c) => x + c.n, 0) + st.pot + st.carry;

describe('주사위 마당 · 공통', () => {
  it('시작하면 1라운드, 모두 10씩 걸어 판돈 20', () => {
    const st = start({});
    expect(st.round).toBe(1);
    expect(st.phase).toBe('play');
    expect(st.pot).toBe(20);
    expect(st.bank.a.n).toBe(990);
  });
  it('방에 저장된 배틀칩을 이어 쓴다', () => {
    const st = start({}, two, 7, { a: { n: 300, debt: 0 }, b: { n: 1000, debt: 0 } });
    expect(st.bank.a.n).toBe(290);
  });
  it('배틀칩이 모자라면 가족 대출 500', () => {
    const st = start({ bet: 100 }, two, 7, { a: { n: 40, debt: 0 }, b: { n: 1000, debt: 0 } });
    expect(st.bank.a).toEqual({ n: 440, debt: 500 });
    expect(st.log.some((l) => l.kind === 'loan')).toBe(true);
  });
  it('배틀칩은 새로 생기지도 없어지지도 않는다 (라운드를 여러 번 돌아도)', () => {
    let st = start({ rounds: 10 });
    const before = 2000;
    let now = 0;
    for (let i = 0; i < 40 && st.phase !== 'final'; i++) {
      now += PLAY_MS.big + RESULT_MS + TIE_MS * 4;
      st = dice.tick(st, ctx(now, two)) ?? st;
      expect(total(st)).toBe(before);
    }
  });
  it('정한 라운드가 끝나면 final', () => {
    let st = start({ rounds: 3 });
    let now = 0;
    for (let i = 0; i < 30 && st.phase !== 'final'; i++) {
      now += 60_000;
      st = dice.tick(st, ctx(now, two)) ?? st;
    }
    expect(st.phase).toBe('final');
    expect(st.round).toBe(3);
  });
});

describe('큰 수 대결', () => {
  it('굴리고 → 골라서 다시 굴리고 → 다 하면 결과', () => {
    let st = start({ rerolls: 1, tie: 'split' });
    st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(10, two)));
    expect(st.players.a.dice).toHaveLength(2);
    const keep0 = st.players.a.dice[0];
    st = ok(dice.apply(st, 'a', { type: 'reroll', keep: [true, false] }, ctx(20, two)));
    expect(st.players.a.dice[0]).toBe(keep0);
    expect(st.players.a.done).toBe(true); // 다시 굴리기를 다 썼다
    expect(dice.apply(st, 'a', { type: 'stand' }, ctx(30, two))).toEqual({ error: '이번 라운드는 벌써 끝냈어요' });
    st = ok(dice.apply(st, 'b', { type: 'roll' }, ctx(40, two)));
    st = ok(dice.apply(st, 'b', { type: 'stand' }, ctx(50, two)));
    expect(st.phase).toBe('result');
    expect(st.winners.length).toBeGreaterThan(0);
  });
  it('잘못된 행동은 막는다', () => {
    const st = start({});
    expect(dice.apply(st, 'a', { type: 'stand' }, ctx(1, two))).toEqual({ error: '먼저 굴려 주세요' });
    expect(dice.apply(st, 'a', { type: 'pick', choice: 'odd' }, ctx(1, two))).toEqual({ error: '이 모드에서는 고르지 않아요' });
    const r = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
    expect(dice.apply(r, 'a', { type: 'reroll', keep: [true, true] }, ctx(2, two))).toEqual({ error: '다시 굴릴 주사위를 골라 주세요' });
  });
  it('1등 동점이면 그 사람들끼리 다시 굴려서 한 명이 다 가져간다', () => {
    // 동점이 나오는 시드를 찾는다
    for (let seed = 1; seed < 500; seed++) {
      let st = start({ rerolls: 0, ops: 'sum' }, two, seed);
      st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
      st = ok(dice.apply(st, 'b', { type: 'roll' }, ctx(2, two)));
      if (st.phase !== 'tiebreak') continue;
      expect(st.tie.sort()).toEqual(['a', 'b']);
      let now = 2;
      for (let i = 0; i < 5 && st.phase === 'tiebreak'; i++) { now += TIE_MS; st = dice.tick(st, ctx(now, two)) ?? st; }
      expect(st.phase).toBe('result');
      expect(total(st)).toBe(2000);
      return;
    }
    throw new Error('동점 시드를 못 찾음');
  });
});

describe('족보 대결', () => {
  it('주사위는 늘 3개', () => {
    let st = start({ mode: 'hand', dice: 2 });
    st = ok(dice.apply(st, 'a', { type: 'roll' }, ctx(1, two)));
    expect(st.players.a.dice).toHaveLength(3);
  });
});

describe('목표 숫자 만들기', () => {
  it('같은 주사위로 식을 내고, 가장 가까운 사람이 이긴다', () => {
    let st = start({ mode: 'target' });
    expect(st.shared).toHaveLength(2);
    expect(st.target).toBeGreaterThanOrEqual(10);
    const [x, y] = st.shared;
    expect(isError(dice.apply(st, 'a', { type: 'submit', expr: [x, '+', 9] }, ctx(1, two)))).toBe(true);
    st = ok(dice.apply(st, 'a', { type: 'submit', expr: [x, '×', y] }, ctx(1, two)));
    st = ok(dice.apply(st, 'b', { type: 'submit', expr: [x, '+', y] }, ctx(2, two)));
    const da = Math.abs(x * y - st.target);
    const db = Math.abs(x + y - st.target);
    expect(st.winners).toEqual(da <= db ? ['a'] : ['b']);
  });
  it('식을 결과 전에는 남에게 숨긴다', () => {
    let st = start({ mode: 'target' });
    const [x, y] = st.shared;
    st = ok(dice.apply(st, 'a', { type: 'submit', expr: [x, '+', y] }, ctx(1, two)));
    const pub = dice.publicView(st) as DiceState;
    expect(pub.players.a.expr).toBeUndefined();
    expect(pub.players.a.value).toBeUndefined();
    expect(dice.privateView(st, 'a')).toMatchObject({ expr: [x, '+', y] });
    expect(pub).not.toHaveProperty('rng');
  });
});

describe('홀짝 · 높낮이', () => {
  it('고른 답은 결과 전까지 숨기고, 맞힌 사람끼리 나눈다. 아무도 못 맞히면 이월', () => {
    let st = start({ mode: 'guess' });
    const q = st.question;
    const choices = q === 'oddeven' ? ['odd', 'even'] : ['high', 'low'];
    st = ok(dice.apply(st, 'a', { type: 'pick', choice: choices[0] }, ctx(1, two)));
    expect((dice.publicView(st) as DiceState).players.a.pick).toBe('hidden');
    st = ok(dice.apply(st, 'b', { type: 'pick', choice: choices[0] }, ctx(2, two)));
    expect(st.phase).toBe('result');
    expect(st.shared).toHaveLength(2);
    if (st.winners.length === 0) expect(st.carry).toBe(20);
    else expect(st.payout).toEqual({ a: 10, b: 10 });
  });
});

describe('NPC · 대리 · 쉬기', () => {
  it('NPC 와 자리 비운 사람은 스스로 끝낸다', () => {
    const seats = [seat('a', { awayMs: 20_000 }), seat('n', { isNpc: true, npcLevel: 'hard' })];
    let st = dice.init({ mode: 'hand' }, ctx(0, seats), 3);
    let now = 0;
    for (let i = 0; i < 20 && st.phase === 'play'; i++) { now += 1000; st = dice.tick(st, ctx(now, seats)) ?? st; }
    expect(['result', 'tiebreak']).toContain(st.phase);
    expect(st.players.a.proxy).toBe(true);
    expect(st.log.filter((l) => l.kind === 'proxy' && l.seats?.[0] === 'a')).toHaveLength(1);
  });
  it('🚽 누른 사람은 다음 라운드부터 빠지고, 배틀칩도 안 건다', () => {
    let st = start({ tie: 'split' });
    st = dice.tick(st, ctx(PLAY_MS.big, two))!;
    const away = [seat('a', { brb: true }), seat('b')];
    const before = st.bank.a.n;
    st = dice.tick(st, ctx(PLAY_MS.big + RESULT_MS, away))!;
    expect(st.participants).toEqual(['b']);
    expect(st.bank.a.n).toBe(before);
  });
  it('Firebase 가 빈칸을 지워도 normalize 가 채운다', () => {
    const st = start({});
    const back = dice.normalize(JSON.parse(JSON.stringify({ ...st, tie: undefined, players: { a: { left: 1, done: false } } })));
    expect(back.tie).toEqual([]);
    expect(back.players.a.dice).toEqual([]);
  });
});
