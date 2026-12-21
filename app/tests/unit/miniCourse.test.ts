import { describe, expect, it } from 'vitest';
import { minigames, GRACE_MS, INTRO_MS, MINI_DEFAULTS, allowedKinds, type MiniState } from '../../src/engine/minigames';
import {
  COLOR_N, COURSE_KINDS, FLAG_N, STOP_NONE, TOUCH_MS, TOUCH_N, TOUCH_UNFINISHED, type CourseKind,
  clampResult, colorScore, courseDetail, courseMs, courseValue, flagWindow, makeColors, makeFlags, makeLayout, makeTarget,
  npcCourse,
} from '../../src/engine/miniCourse';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const four = [seat('a'), seat('b'), seat('c'), seat('d')];
const ok = (r: ReturnType<typeof minigames.apply>): MiniState => {
  if (isError(r)) throw new Error(r.error);
  return r;
};
function go(kind: CourseKind, seats = four, seed = 7): MiniState {
  const st = minigames.init({ pick: kind }, ctx(0, seats), seed);
  return minigames.tick(st, ctx(INTRO_MS, seats))!;
}
const act = (st: MiniState, who: string, v: number, now: number, seats = four) =>
  minigames.apply(st, who, { type: 'result', v }, ctx(now, seats));

describe('미니게임 코스 · 문제 만들기 (같은 시드면 모두 같은 문제)', () => {
  it('스톱워치 목표는 5 · 5.5 · … · 9초, 같은 시드면 같다', () => {
    const seen = new Set<number>();
    for (let s = 1; s < 300; s++) {
      const t = makeTarget(s).target;
      expect(t % 500).toBe(0);
      expect(t).toBeGreaterThanOrEqual(5000);
      expect(t).toBeLessThanOrEqual(9000);
      seen.add(t);
    }
    expect(seen.size).toBe(9);
    expect(makeTarget(42)).toEqual(makeTarget(42));
  });
  it('숫자 터치 판은 1~25 가 한 번씩', () => {
    const { layout } = makeLayout(5);
    expect([...layout].sort((a, b) => a - b)).toEqual(Array.from({ length: TOUCH_N }, (_, i) => i + 1));
    expect(makeLayout(5)).toEqual(makeLayout(5));
    expect(makeLayout(6).layout).not.toEqual(layout);
  });
  it('청기 백기: 명령대로 깃발을 바꾸면 want 와 같고, 「~하지 마」는 그대로 둔다', () => {
    for (let s = 1; s < 200; s++) {
      const { flags } = makeFlags(s);
      expect(flags).toHaveLength(FLAG_N);
      let cur: [boolean, boolean] = [false, false];
      for (const f of flags) {
        const changed = [f.want[0] !== cur[0], f.want[1] !== cur[1]].filter(Boolean).length;
        if (f.text.endsWith('마!')) expect(changed).toBe(0);
        else if (f.text.includes('고 ')) expect(changed).toBe(2);
        else expect(changed).toBe(1);
        // 문장이 말하는 깃발 상태와 같은지
        if (f.text.startsWith('청기 올려') || f.text.startsWith('청기 올리고')) expect(f.want[0]).toBe(true);
        if (f.text.startsWith('백기 내려') || f.text.startsWith('백기 내리고')) expect(f.want[1]).toBe(false);
        cur = f.want;
      }
    }
  });
  it('청기 백기 명령 칸은 1초 뒤부터 이어 붙는다', () => {
    expect(flagWindow(0).to).toBe(flagWindow(1).from);
    expect(courseMs('flags', 0, FLAG_N)).toBe(flagWindow(FLAG_N - 1).to);
  });
  it('색깔 함정: 글자와 색이 다른 문제가 더 많다. 점수는 0 아래로 안 내려간다', () => {
    const { colors } = makeColors(9);
    expect(colors).toHaveLength(COLOR_N);
    const tricky = colors.filter((c) => c.word !== c.ink).length;
    expect(tricky).toBeGreaterThan(COLOR_N / 2);
    expect(colorScore([false, false, true, true, true])).toBe(3);
    expect(colorScore([true, false, false, true])).toBe(1);
  });
});

describe('미니게임 코스 · 결과 받기', () => {
  it('너무 크거나 작은 숫자는 자른다', () => {
    expect(clampResult('stopwatch', -5, 0)).toBe(0);
    expect(clampResult('stopwatch', 1e9, 0)).toBe(STOP_NONE);
    expect(clampResult('touch', 10, 0)).toBe(1000);
    expect(clampResult('touch', 50_000, 0)).toBe(TOUCH_MS);
    expect(clampResult('touch', TOUCH_UNFINISHED + 99, 0)).toBe(TOUCH_UNFINISHED + TOUCH_N);
    expect(clampResult('flags', 99, 10)).toBe(10);
    expect(clampResult('colors', 999, 0)).toBe(COLOR_N);
  });
  it('순위 값: 스톱워치 · 숫자 터치는 작을수록, 청기 백기 · 색깔은 클수록 위. 못 끝낸 터치는 다 한 사람 아래', () => {
    expect(courseValue('stopwatch', 100)).toBeGreaterThan(courseValue('stopwatch', 300));
    expect(courseValue('touch', 29_000)).toBeGreaterThan(courseValue('touch', TOUCH_UNFINISHED + 1));
    expect(courseValue('touch', TOUCH_UNFINISHED + 1)).toBeGreaterThan(courseValue('touch', TOUCH_UNFINISHED + 5));
    expect(courseValue('flags', 8)).toBeGreaterThan(courseValue('flags', 7));
    expect(courseValue('colors', undefined)).toBeLessThan(courseValue('colors', 0));
    expect(courseDetail('touch', TOUCH_UNFINISHED + 3, 0)).toBe('22까지');
    expect(courseDetail('stopwatch', 120, 0)).toBe('0.12초 차이');
  });
  it('스톱워치: 모두 같은 목표, 시작 뒤 언제든 내고 차이가 작은 사람이 1등', () => {
    let st = go('stopwatch');
    expect(st.target).toBeGreaterThanOrEqual(5000);
    expect(st.endAt).toBe(st.goAt + st.target + 5000);
    st = ok(act(st, 'a', 120, st.goAt + st.target));
    st = ok(act(st, 'b', 40, st.goAt + st.target + 50));
    st = ok(act(st, 'c', 900, st.goAt + st.target + 900));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toEqual({ b: 1, a: 2, c: 3, d: 4 });
  });
  it('숫자 터치: 다 누른 시간이 짧은 사람이 위, 못 끝내면 많이 누른 사람이 위', () => {
    let st = go('touch');
    expect(st.layout).toHaveLength(TOUCH_N);
    st = ok(act(st, 'a', 18_000, st.goAt + 18_000));
    st = ok(act(st, 'b', 12_000, st.goAt + 12_000));
    st = ok(act(st, 'c', TOUCH_UNFINISHED + 2, st.endAt));
    st = ok(act(st, 'd', TOUCH_UNFINISHED + 9, st.endAt + 100));
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toEqual({ b: 1, a: 2, c: 3, d: 4 });
  });
  it('청기 백기 · 색깔 함정은 끝나기 전에 낸 결과를 안 받는다', () => {
    for (const kind of ['flags', 'colors'] as const) {
      let st = go(kind);
      expect(act(st, 'a', 5, st.goAt + 3000)).toEqual({ error: '아직 끝나지 않았어요' });
      st = ok(act(st, 'a', 5, st.endAt));
      st = ok(act(st, 'b', 9, st.endAt + 200));
      expect(act(st, 'c', 3, st.endAt + GRACE_MS + 1)).toEqual({ error: '시간이 지났어요' });
      st = minigames.tick(st, ctx(st.deadline, four))!;
      expect(st.rank.b).toBe(1);
      expect(st.rank.a).toBe(2);
    }
  });
  it('문제는 화면에 보이고, NPC 결과는 숨긴다. Firebase 를 거쳐도 그대로', () => {
    const seats = [seat('a'), seat('n', { isNpc: true, npcLevel: 'hard' })];
    for (const kind of COURSE_KINDS) {
      const st = go(kind, seats);
      const pub = minigames.publicView(st) as { res: Record<string, number>; flags: unknown[]; colors: unknown[] };
      expect(Object.keys(pub.res)).toEqual([]);
      if (kind === 'flags') expect(pub.flags).toHaveLength(FLAG_N);
      if (kind === 'colors') expect(pub.colors).toHaveLength(COLOR_N);
      expect(minigames.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    }
    const back = minigames.normalize({ game: 'minigames', s: { rounds: '3' }, phase: 'go' });
    expect(back.layout).toEqual([]);
    expect(back.flags).toEqual([]);
  });
  it('연속 모드에도 나온다', () => {
    for (const k of COURSE_KINDS) expect(allowedKinds(MINI_DEFAULTS, 4)).toContain(k);
  });
});

describe('미니게임 코스 · NPC', () => {
  it('난이도대로 잘한다 (1000번 평균)', () => {
    const levels: NpcLevel[] = ['easy', 'normal', 'hard'];
    for (const kind of COURSE_KINDS) {
      const avg = levels.map((lv) => {
        let rng = 123, sum = 0;
        for (let i = 0; i < 1000; i++) {
          const r = npcCourse(kind, lv, rng);
          rng = r.rng;
          sum += courseValue(kind, r.v);
        }
        return sum / 1000;
      });
      expect(avg[0]).toBeLessThan(avg[1]);
      expect(avg[1]).toBeLessThan(avg[2]);
    }
  });
  it('NPC 끼리 해도 판이 끝나고, 결과는 정한 시각에 낸다', () => {
    const seats = ['easy', 'normal', 'hard'].map((lv) => seat(lv, { isNpc: true, npcLevel: lv as NpcLevel }));
    for (const kind of COURSE_KINDS) {
      let st = go(kind, seats);
      expect(Object.keys(st.res).every((k) => k.startsWith('~'))).toBe(true); // 아직 숨겨 둔 결과만
      let now = st.goAt;
      for (let i = 0; i < 200 && st.phase === 'go'; i++) { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; }
      expect(st.phase).toBe('result');
      expect(Object.keys(st.res).filter((k) => !k.startsWith('~')).sort()).toEqual(['easy', 'hard', 'normal']);
    }
  });
});
