// 미니게임 다섯 더: 🔍 다른 색깔 찾기 · 🧮 암산 레이스 · ☄️ 운석 피하기 · 🍰 시루떡 쌓기 · 🧨 폭탄 낱말 돌리기
import { describe, expect, it } from 'vitest';
import { minigames, INTRO_MS, JUDGE_MS, MINI_DEFAULTS, WORD_MAX_MS, allowedKinds, type MiniState } from '../../src/engine/minigames';
import {
  HIT_Y0, MATH_N, METEOR_MS, ODD_N, SHIP_R, SHIP_SPEED, STACK_L0, STACK_SNAP, STACK_W0, clampResult, courseDetail, courseValue,
  makeCakes, makeMath, makeMeteors, makeOdd, meteorHit, meteorY, moveShip, slideX, stackDrop,
} from '../../src/engine/miniCourse';
import { HUMAN_ONLY, SOLO_KINDS, quizAnswer } from '../../src/engine/miniMath';
import { WORD_TOPICS } from '../../src/data/questions';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const four = [seat('a'), seat('b'), seat('c'), seat('d')];
const ok = (r: ReturnType<typeof minigames.apply>): MiniState => {
  if (isError(r)) throw new Error(r.error);
  return r;
};
function go(kind: string, seats = four, seed = 7): MiniState {
  const st = minigames.init({ pick: kind as never }, ctx(0, seats), seed);
  return minigames.tick(st, ctx(INTRO_MS, seats))!;
}
const result = (st: MiniState, who: string, v: number, now: number, seats = four) =>
  minigames.apply(st, who, { type: 'result', v }, ctx(now, seats));

describe('🔍 다른 색깔 찾기', () => {
  it('2×2 에서 7×7 까지 커지고, 색 차이는 작아진다. 같은 시드면 같다', () => {
    const { odd } = makeOdd(11);
    expect(odd).toHaveLength(ODD_N);
    expect(odd[0].n).toBe(2);
    expect(odd[ODD_N - 1].n).toBe(7);
    for (let i = 1; i < odd.length; i++) {
      expect(odd[i].n).toBeGreaterThanOrEqual(odd[i - 1].n);
      expect(Math.abs(odd[i].d)).toBeLessThanOrEqual(Math.abs(odd[i - 1].d));
    }
    for (const o of odd) {
      expect(o.at).toBeGreaterThanOrEqual(0);
      expect(o.at).toBeLessThan(o.n * o.n);
      expect(Math.abs(o.d)).toBeGreaterThanOrEqual(4);
    }
    expect(makeOdd(11)).toEqual(makeOdd(11));
  });
  it('끝나기 전에는 결과를 안 받고, 많이 찾은 사람이 1등', () => {
    let st = go('oddcolor');
    expect(st.odd).toHaveLength(ODD_N);
    expect(result(st, 'a', 9, st.goAt + 5000)).toEqual({ error: '아직 끝나지 않았어요' });
    st = ok(result(st, 'a', 9, st.endAt));
    st = ok(result(st, 'b', 14, st.endAt));
    st = ok(result(st, 'c', 999, st.endAt));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.res.c).toBe(ODD_N);
    expect(st.rank).toMatchObject({ c: 1, b: 2, a: 3, d: 4 });
    expect(courseDetail('oddcolor', 9, 0)).toBe('9개 찾음');
  });
});

describe('🧮 암산 레이스', () => {
  it('문제 마흔 개, 답이 보기에 있다', () => {
    const { quizzes } = makeMath(5);
    expect(quizzes).toHaveLength(MATH_N);
    for (const q of quizzes) {
      expect(q.choices).toHaveLength(4);
      expect(q.choices).toContain(quizAnswer(q));
    }
    expect(makeMath(5)).toEqual(makeMath(5));
  });
  it('모두 같은 문제를 받고, 끝난 뒤 점수를 낸다', () => {
    let st = go('mathrace');
    expect(st.quizzes).toHaveLength(MATH_N);
    expect(result(st, 'a', 3, st.goAt + 1000)).toEqual({ error: '아직 끝나지 않았어요' });
    st = ok(result(st, 'a', 7, st.endAt));
    st = ok(result(st, 'b', 11, st.endAt));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank.b).toBe(1);
    expect(clampResult('mathrace', -3, 0)).toBe(0);
  });
});

describe('☄️ 운석 피하기', () => {
  it('운석은 시간 순서로, 갈수록 자주 떨어진다', () => {
    const { meteors } = makeMeteors(3);
    for (let i = 1; i < meteors.length; i++) expect(meteors[i].t).toBeGreaterThan(meteors[i - 1].t);
    expect(meteors[meteors.length - 1].t).toBeLessThan(METEOR_MS);
    const first = meteors.filter((m) => m.t < METEOR_MS / 2).length;
    const second = meteors.length - first;
    expect(second).toBeGreaterThan(first);
    for (const m of meteors) {
      expect(m.x).toBeGreaterThanOrEqual(4);
      expect(m.x).toBeLessThanOrEqual(96);
      expect(m.v).toBeGreaterThan(1000);
    }
  });
  it('바로 밑에 있으면 맞고, 멀리 있으면 안 맞는다', () => {
    const m = { t: 1000, x: 50, v: 2000, r: 6 };
    const t = m.t + m.v * (HIT_Y0 + 0.05);
    expect(meteorY(m, t)).toBeCloseTo(HIT_Y0 + 0.05);
    expect(meteorHit([m], t, 50)).toBe(true);
    expect(meteorHit([m], t, 50 + m.r + SHIP_R + 1)).toBe(false);
    expect(meteorHit([m], m.t + m.v * 0.5, 50)).toBe(false); // 아직 위에 있다
    expect(meteorHit([m], m.t + m.v * 1.2, 50)).toBe(false); // 지나갔다
  });
  it('우주선은 정해진 빠르기로만 움직이고 판 밖으로 안 나간다', () => {
    expect(moveShip(50, 100, 1000)).toBe(Math.min(50 + SHIP_SPEED, 100 - SHIP_R));
    expect(moveShip(50, 60, 100)).toBeCloseTo(50 + SHIP_SPEED / 10);
    expect(moveShip(50, 51, 1000)).toBe(51);
    expect(moveShip(10, 0, 1000)).toBe(SHIP_R);
  });
  it('공정하다: 어느 코스든 끝까지 피할 길이 있다 (갈 수 있는 자리를 20ms 마다 따라가 본다)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { meteors } = makeMeteors(seed);
      const dt = 20;
      const step = (SHIP_SPEED * dt) / 1000;
      const xs: number[] = [];
      for (let x = SHIP_R; x <= 100 - SHIP_R + 1e-9; x += step) xs.push(x);
      let alive = xs.map((x) => Math.abs(x - 50) < step);
      for (let t = 0; t < METEOR_MS; t += dt) {
        alive = xs.map((x, i) => (alive[i] || alive[i - 1] || alive[i + 1]) && !meteorHit(meteors, t, x));
        expect(alive.some(Boolean)).toBe(true);
      }
    }
  });
  it('지난 시간보다 오래 버텼다고 할 수는 없다. 맞으면 바로 내도 된다', () => {
    let st = go('meteor');
    expect(st.meteors.length).toBeGreaterThan(20);
    expect(result(st, 'a', 20_000, st.goAt + 5_000)).toEqual({ error: '아직 끝나지 않았어요' });
    st = ok(result(st, 'a', 4_000, st.goAt + 4_100));
    st = ok(result(st, 'b', METEOR_MS, st.endAt));
    st = ok(result(st, 'c', 12_000, st.goAt + 12_200));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toMatchObject({ b: 1, c: 2, a: 3, d: 4 });
    expect(courseDetail('meteor', METEOR_MS, 0)).toBe('끝까지 버팀!');
    expect(courseValue('meteor', 9_000)).toBeGreaterThan(courseValue('meteor', 8_000));
  });
});

describe('🍰 시루떡 쌓기', () => {
  it('떡은 아래 떡 한쪽 옆에서 시작해 반대쪽 옆까지 갔다가 돌아온다', () => {
    const L = STACK_L0, w = STACK_W0, p = 1600;
    expect(slideX(L, w, p, 0, 0)).toBeCloseTo(L - w);
    expect(slideX(L, w, p, p / 4, 0)).toBeCloseTo(L);
    expect(slideX(L, w, p, p / 2, 0)).toBeCloseTo(L + w);
    expect(slideX(L, w, p, p, 0)).toBeCloseTo(L - w);
    expect(slideX(L, w, p, 0, 1)).toBeCloseTo(L + w);
  });
  it('삐져나온 만큼 잘리고, 딱 맞으면 안 잘리고, 안 겹치면 끝', () => {
    expect(stackDrop(20, 60, 20 + STACK_SNAP)).toEqual({ L: 20, w: 60, perfect: true });
    expect(stackDrop(20, 60, 30)).toEqual({ L: 30, w: 50, perfect: false });
    expect(stackDrop(20, 60, 5)).toEqual({ L: 20, w: 45, perfect: false });
    expect(stackDrop(20, 60, 80)).toBeNull();
    expect(stackDrop(20, 60, -40)).toBeNull();
  });
  it('층마다 빨라진다 (두 번 왔다 갔다 하는 시간이 줄어든다)', () => {
    const { cakes } = makeCakes(8);
    expect(cakes[0]).toBeGreaterThan(cakes[cakes.length - 1]);
    for (const c of cakes) expect(c).toBeGreaterThanOrEqual(550);
  });
  it('떨어지면 바로 내도 되고, 높이 쌓은 사람이 1등', () => {
    let st = go('stack');
    expect(st.cakes.length).toBeGreaterThan(0);
    st = ok(result(st, 'a', 3, st.goAt + 6_000));
    st = ok(result(st, 'b', 12, st.endAt));
    st = ok(result(st, 'c', 999, st.endAt));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toMatchObject({ c: 1, b: 2, a: 3, d: 4 });
    expect(courseDetail('stack', 12, 0)).toBe('12층');
  });
});

describe('🧨 폭탄 낱말 돌리기', () => {
  const withNpc = [seat('a'), seat('b'), seat('c'), seat('n', { isNpc: true, npcLevel: 'hard' })];
  const say = (st: MiniState, who: string, text: string, now: number, seats = withNpc) => minigames.apply(st, who, { type: 'word', text }, ctx(now, seats));
  const judge = (st: MiniState, who: string, okv: boolean, now: number, seats = withNpc) => minigames.apply(st, who, { type: 'judge', ok: okv }, ctx(now, seats));
  const others = (st: MiniState) => st.participants.filter((x) => x !== st.holder);

  it('사람만 하고, 주제가 있다', () => {
    const st = go('wordbomb', withNpc);
    expect(HUMAN_ONLY).toContain('wordbomb');
    expect(SOLO_KINDS).not.toContain('wordbomb');
    expect(st.participants).toEqual(['a', 'b', 'c']);
    expect(WORD_TOPICS).toContain(st.topic);
    expect(st.participants).toContain(st.holder);
    expect(minigames.apply(st, 'n', { type: 'judge', ok: true }, ctx(st.goAt, withNpc))).toEqual({ error: '이번 게임은 사람만 해요' });
    expect(allowedKinds(MINI_DEFAULTS, 1)).not.toContain('wordbomb');
    expect(allowedKinds(MINI_DEFAULTS, 2)).toContain('wordbomb');
  });
  it('👍 가 많거나 같으면 다음 사람에게 넘어간다. 심사하는 동안 폭탄 시계는 멈춘다', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    const [j1, j2] = others(st);
    const boom = st.explodeAt;
    expect(say(st, j1, '사과', st.goAt)).toEqual({ error: '폭탄을 든 사람만 써요' });
    st = ok(say(st, h, '  사과  ', st.goAt + 1000));
    expect(st.word).toBe('사과');
    expect(st.explodeAt).toBe(boom + JUDGE_MS);
    expect(say(st, h, '배', st.goAt + 1100)).toEqual({ error: '심사하고 있어요' });
    expect(judge(st, h, true, st.goAt + 1100)).toEqual({ error: '자기 낱말은 심사하지 않아요' });
    st = ok(judge(st, j1, true, st.goAt + 1200));
    expect(minigames.tick(st, ctx(st.goAt + 1300, withNpc))).toBeNull(); // 아직 한 명 남음
    st = ok(judge(st, j2, false, st.goAt + 1400));
    st = minigames.tick(st, ctx(st.goAt + 1500, withNpc))!;
    expect(st.words).toEqual(['사과']);
    expect(st.passes).toBe(1);
    expect(st.holder).not.toBe(h);
    expect(st.word).toBe('');
    // 이미 나온 낱말은 안 된다
    expect(say(st, st.holder, '사 과', st.goAt + 1600)).toEqual({ error: '벌써 나온 낱말이에요' });
  });
  it('👎 가 많으면 폭탄이 그대로 있고 다시 써야 한다', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    const [j1, j2] = others(st);
    st = ok(say(st, h, '자동차', st.goAt + 500));
    st = ok(judge(st, j1, false, st.goAt + 600));
    st = ok(judge(st, j2, false, st.goAt + 700));
    st = minigames.tick(st, ctx(st.goAt + 800, withNpc))!;
    expect(st.holder).toBe(h);
    expect(st.words).toEqual([]);
    expect(st.log.some((e) => e.kind === 'mnope' && e.seats?.[0] === h)).toBe(true);
  });
  it('아무도 심사하지 않으면 3초 뒤 통과', () => {
    let st = go('wordbomb', withNpc);
    const h = st.holder;
    st = ok(say(st, h, '바나나', st.goAt + 500));
    expect(minigames.tick(st, ctx(st.goAt + 500 + JUDGE_MS - 1, withNpc))).toBeNull();
    st = minigames.tick(st, ctx(st.goAt + 500 + JUDGE_MS, withNpc))!;
    expect(st.words).toEqual(['바나나']);
    expect(st.holder).not.toBe(h);
  });
  it('터지면 들고 있던 사람이 꼴찌. 터지는 시각은 숨긴다', () => {
    let st = go('wordbomb', withNpc);
    expect(st.explodeAt - st.goAt).toBeLessThanOrEqual(WORD_MAX_MS);
    const pub = minigames.publicView(st) as Record<string, unknown>;
    expect(pub.explodeAt).toBeUndefined();
    const h = st.holder;
    st = minigames.tick(st, ctx(st.explodeAt, withNpc))!;
    expect(st.phase).toBe('result');
    expect(st.loser).toBe(h);
    expect(st.rank[h]).toBe(3);
    expect(st.log.some((e) => e.kind === 'mboom')).toBe(true);
  });
  it('Firebase 를 거쳐도 그대로', () => {
    let st = go('wordbomb', withNpc);
    st = ok(say(st, st.holder, '수박', st.goAt + 500));
    st = ok(judge(st, others(st)[0], true, st.goAt + 600));
    expect(minigames.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    const back = minigames.normalize({ game: 'minigames', phase: 'go' });
    expect(back.words).toEqual([]);
    expect(back.judge).toEqual({});
    expect(back.odd).toEqual([]);
    expect(back.meteors).toEqual([]);
  });
});
