import { describe, expect, it } from 'vitest';
import { minigames, GRACE_MS, INTRO_MS, MINI_DEFAULTS, allowedKinds, type MiniSettings, type MiniState } from '../../src/engine/minigames';
import {
  COLOR_N, COURSE, COURSE_KINDS, FAKE_MS, MATH_N, ODD_N, STACK_N, STOP_NONE, TOUCH_UNFINISHED, type CourseKind, cakesOf, clampResult, colorAnswer, colorScore,
  colorsOf, courseDetail, courseMs, courseValue, flagPack, flagsOf, layoutOf, npcCourse, oddOf, quizzesOf, signalsOf, slideX, stackDrop, stackGrow,
  stackL0, stackSnap, stackW0, targetOf, touchMs, touchN,
} from '../../src/engine/miniCourse';
import { MINI_LEVELS, REACTION_TRIES, SOLO_KINDS, alternate, howOf, makeQuiz, quizAnswer, quizText, quizTotal, reactionAvg, withFever, type MiniLevel } from '../../src/engine/miniMath';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const ctx = (now: number, seats: SeatInfo[]): Ctx => ({ now, seats });
const four = [seat('a'), seat('b'), seat('c'), seat('d')];
const ok = (r: ReturnType<typeof minigames.apply>): MiniState => {
  if (isError(r)) throw new Error(r.error);
  return r;
};
function go(kind: CourseKind, seats = four, seed = 7, s: Partial<MiniSettings> = {}): MiniState {
  const st = minigames.init({ twist: 'off', pick: kind, ...s }, ctx(0, seats), seed);
  return minigames.tick(st, ctx(INTRO_MS, seats))!;
}
const act = (st: MiniState, who: string, v: number, now: number, seats = four) => minigames.apply(st, who, { type: 'result', v }, ctx(now, seats));
const seeds = Array.from({ length: 120 }, (_, i) => i * 977 + 1);

describe('미니게임 코스 만들기 (같은 시드면 모두 같은 문제)', () => {
  it('어느 폰에서나 같다: 같은 시드와 난이도면 같은 코스, 다른 시드면 다른 코스', () => {
    const make = (s: number, lv: MiniLevel) => JSON.stringify([signalsOf(s, lv), targetOf(s, lv), layoutOf(s, lv), flagsOf(s, lv), colorsOf(s, lv), oddOf(s, lv), quizzesOf(s, lv), cakesOf(s, lv)]);
    for (const lv of MINI_LEVELS) { const a = make(5, lv); const b = make(6, lv); expect(make(5, lv)).toBe(a); expect(b).not.toBe(a); }
  });
  it('신호등: 세 번, 속임수 불은 쉬움에 없고 초록과 겹치지 않는다', () => {
    let fakes = 0;
    for (const s of seeds) for (const lv of MINI_LEVELS) {
      const list = signalsOf(s, lv);
      expect(list).toHaveLength(REACTION_TRIES);
      let from = 0;
      for (const x of list) {
        expect(x.green - from).toBeGreaterThanOrEqual(1_500);
        for (const f of x.fakes) { expect(f.t).toBeGreaterThanOrEqual(from); expect(f.t + FAKE_MS).toBeLessThan(x.green - 200); }
        if (lv === 'easy') expect(x.fakes).toEqual([]); else fakes += x.fakes.length;
        if (lv === 'normal') expect(x.fakes.every((f) => f.c === 'yellow')).toBe(true);
        from = x.end;
      }
      expect(courseMs('reaction', s, lv)).toBeLessThan(20_000);
    }
    expect(fakes).toBeGreaterThan(200);
    expect(reactionAvg([200, 300, 400])).toBe(300);
    expect(reactionAvg([200, -1])).toBe(Math.round((200 + 1000 + 1000) / 3)); // 부정출발과 안 누른 번은 1초
  });
  it('스톱워치 목표: 쉬움 1초씩 4~7, 보통 0.5초씩 5~10, 어려움 0.1초씩 5~12', () => {
    for (const s of seeds) {
      expect(targetOf(s, 'easy') % 1000).toBe(0); expect(targetOf(s, 'normal') % 500).toBe(0); expect(targetOf(s, 'hard') % 100).toBe(0);
      for (const lv of MINI_LEVELS) { expect(targetOf(s, lv)).toBeGreaterThanOrEqual(4000); expect(targetOf(s, lv)).toBeLessThanOrEqual(12_000); }
    }
  });
  it('숫자 터치 판은 1~16 · 1~25 · 1~36 이 한 번씩', () => {
    expect(MINI_LEVELS.map(touchN)).toEqual([16, 25, 36]);
    for (const lv of MINI_LEVELS) expect([...layoutOf(5, lv)].sort((a, b) => a - b)).toEqual(Array.from({ length: touchN(lv) }, (_, i) => i + 1));
  });
  it('색깔 함정: 어려울수록 글자와 색이 다르고, 「글자」를 묻는 문제는 어려움에만 있다. 점수는 0 아래로 안 간다', () => {
    const tricky = MINI_LEVELS.map((lv) => seeds.reduce((n, s) => n + colorsOf(s, lv).filter((c) => c.word !== c.ink).length, 0));
    expect(tricky[0]).toBeLessThan(tricky[1]); expect(tricky[1]).toBeLessThan(tricky[2]);
    for (const s of seeds) { expect(colorsOf(s, 'normal')).toHaveLength(COLOR_N); expect(colorsOf(s, 'normal').every((c) => c.ask === 'ink')).toBe(true); expect(colorsOf(s, 'hard').some((c) => c.ask === 'word')).toBe(true); }
    expect(colorAnswer({ word: 1, ink: 2, ask: 'word' })).toBe(1); expect(colorAnswer({ word: 1, ink: 2, ask: 'ink' })).toBe(2);
    expect(colorScore([false, false, true, true, true])).toBe(3);
    expect(colorScore([true, false, false, true])).toBe(1);
  });
  it('다른 하나 찾기 (색 판): 칸은 늘고 색 차이는 줄어든다. 어려울수록 차이가 작다', () => {
    for (const lv of MINI_LEVELS) {
      const odd = oddOf(12, lv);
      expect(odd).toHaveLength(ODD_N);
      for (let i = 0; i < odd.length; i++) {
        if (i) { expect(odd[i].n).toBeGreaterThanOrEqual(odd[i - 1].n); expect(Math.abs(odd[i].d)).toBeLessThanOrEqual(Math.abs(odd[i - 1].d)); }
        expect(odd[i].at).toBeGreaterThanOrEqual(0); expect(odd[i].at).toBeLessThan(odd[i].n ** 2); expect(Math.abs(odd[i].d)).toBeGreaterThanOrEqual(3);
      }
    }
    const last = MINI_LEVELS.map((lv) => oddOf(6, lv)[ODD_N - 1]);
    expect(last.map((o) => o.n)).toEqual([5, 7, 8]);
    expect(Math.abs(last[0].d)).toBeGreaterThan(Math.abs(last[1].d)); expect(Math.abs(last[1].d)).toBeGreaterThan(Math.abs(last[2].d));
  });
  it('셈 문제: 보기 넷 중에 답이 하나 있고, 나누기는 딱 떨어지고, 음수가 없다', () => {
    let rng = 1; const seen = new Set<string>();
    for (const lv of MINI_LEVELS) for (let i = 0; i < 800; i++) {
      const r = makeQuiz(rng, lv); rng = r.rng; const q = r.quiz; const a = quizAnswer(q);
      expect(new Set(q.choices).size).toBe(4); expect(q.choices).toContain(a);
      for (const v of [...q.choices, quizTotal(q), q.b]) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
      if (lv === 'easy') { expect(a).toBeLessThanOrEqual(45); expect(q.hole).toBeUndefined(); expect(q.op2).toBeUndefined(); }
      seen.add(`${lv}${q.op}${q.op2 ?? ''}${q.hole ?? ''}`);
      expect(quizText(q)).toContain(q.hole ? '□' : '?');
    }
    for (const k of ['normal÷', 'normal×b', 'hard×+', 'hard×-', 'hard-a', 'easy×']) expect(seen).toContain(k);
    expect(quizText({ a: 7, op: '+', b: 5, hole: 'b' })).toBe('7 + □ = 12');
    expect(quizAnswer({ a: 3, op: '×', b: 4, op2: '-', c: 5 })).toBe(7);
    expect(quizzesOf(9, 'normal')).toHaveLength(MATH_N);
  });
  it('시루떡: 어려울수록 좁고 빠르다. 층마다 빨라진다', () => {
    const avg = MINI_LEVELS.map((lv) => cakesOf(8, lv).slice(0, 15).reduce((a, b) => a + b, 0) / 15);
    expect(avg[0]).toBeGreaterThan(avg[1]); expect(avg[1]).toBeGreaterThan(avg[2]);
    for (const lv of MINI_LEVELS) { const c = cakesOf(8, lv); expect(c[0]).toBeGreaterThan(c[STACK_N - 1]); expect(Math.min(...c)).toBeGreaterThan(400); }
    expect(stackW0('easy')).toBeGreaterThan(stackW0('hard'));
  });
  it('떡은 한쪽 옆에서 반대쪽 옆까지 갔다가 돌아오고, 삐져나온 만큼 잘리고, 딱 맞으면 안 잘리고, 안 겹치면 끝', () => {
    const L = 20, w = 60, p = 1600;
    expect(slideX(L, w, p, 0, 0)).toBeCloseTo(L - w); expect(slideX(L, w, p, p / 4, 0)).toBeCloseTo(L); expect(slideX(L, w, p, p / 2, 0)).toBeCloseTo(L + w);
    expect(slideX(L, w, p, p, 0)).toBeCloseTo(L - w); expect(slideX(L, w, p, 0, 1)).toBeCloseTo(L + w);
    expect(stackDrop(20, 60, 20 + stackSnap('normal'), stackSnap('normal'))).toEqual({ L: 20, w: 60, perfect: true });
    expect(stackDrop(20, 60, 30)).toEqual({ L: 30, w: 50, perfect: false }); expect(stackDrop(20, 60, 5)).toEqual({ L: 20, w: 45, perfect: false });
    expect(stackDrop(20, 60, 80)).toBeNull(); expect(stackDrop(20, 60, -40)).toBeNull();
    // 커져도 첫 떡보다 커지지 않고 판 밖으로 안 나간다
    expect(stackGrow(40, 10, 'normal').w).toBe(16); expect(stackGrow(stackL0('normal'), stackW0('normal'), 'normal').w).toBe(stackW0('normal')); expect(stackGrow(0, 10, 'easy').L).toBe(0);
  });
  it('연타: 어려움은 번갈아 누른 것만, 피버는 쉬움에 없다', () => {
    expect(alternate([{ t: 0, side: 0 }, { t: 1, side: 0 }, { t: 2, side: 1 }, { t: 3, side: 0 }])).toEqual([0, 2, 3]);
    expect(withFever(50, 15, 'easy')).toBe(50); expect(withFever(50, 15, 'normal')).toBe(65);
  });
  it('하는 법 글이 난이도마다 있다. 한 명씩 하는 게임은 모두 코스가 있다', () => {
    expect([...COURSE_KINDS].sort()).toEqual([...SOLO_KINDS].sort());
    for (const k of COURSE_KINDS) for (const lv of MINI_LEVELS) expect(howOf(k, lv).length).toBeGreaterThan(10);
  });
});

describe('미니게임 코스 · 결과 받기', () => {
  it('말이 안 되는 숫자는 자른다', () => {
    const c = (k: CourseKind, v: number, passed?: number) => clampResult(k, v, 5, 'normal', passed);
    expect(c('reaction', 3)).toBe(100); expect(c('reaction', 9999)).toBe(1000);
    expect(c('mash', 9999)).toBe(325); expect(c('stopwatch', -5)).toBe(0); expect(c('stopwatch', 1e9)).toBe(STOP_NONE);
    expect(c('touch', 10)).toBe(1000); expect(c('touch', 50_000)).toBe(touchMs('normal')); expect(c('touch', TOUCH_UNFINISHED + 99)).toBe(TOUCH_UNFINISHED + 25);
    expect(c('touch', 20_000, 5_000)).toBe(TOUCH_UNFINISHED + 25); // 5초밖에 안 지났는데 20초 걸렸다고 할 수는 없다
    const n = flagsOf(5, 'normal').length;
    expect(c('flags', flagPack(99_999, 99))).toBe(flagPack(n * 15, n));
    expect(c('colors', 999)).toBe(COLOR_N); expect(c('mathrace', -3)).toBe(0); expect(c('stack', 999)).toBe(STACK_N);
  });
  it('순위 값: 반응속도 · 스톱워치 · 숫자 터치 · 미니 골프는 작을수록, 나머지는 클수록 위. 안 낸 사람은 맨 아래', () => {
    for (const k of COURSE_KINDS) {
      const low = COURSE[k].low;
      expect(!!low).toBe(['reaction', 'stopwatch', 'touch', 'golf'].includes(k));
      expect(courseValue(k, 10) > courseValue(k, 20)).toBe(!!low);
      expect(courseValue(k, undefined)).toBeLessThan(courseValue(k, STOP_NONE)); expect(courseValue(k, undefined)).toBeLessThan(courseValue(k, 0));
    }
    expect(courseValue('touch', 29_000)).toBeGreaterThan(courseValue('touch', TOUCH_UNFINISHED + 1));
    expect(courseDetail('touch', TOUCH_UNFINISHED + 3, 1, 'normal')).toBe('22칸까지'); expect(courseDetail('stopwatch', 120, 1, 'normal')).toBe('0.12초 차이');
    expect(courseDetail('flags', flagPack(104, 9), 1, 'normal')).toBe('104점 · 9/12'); expect(courseDetail('reaction', 312, 1, 'easy')).toBe('평균 312ms');
  });
  it('끝난 뒤에 내는 게임은 그 전 결과를 안 받고, 마감 뒤에도 안 받는다', () => {
    for (const kind of COURSE_KINDS) {
      const st = go(kind);
      if (COURSE[kind].end) expect(act(st, 'a', 5, st.goAt + 1000), kind).toEqual({ error: '아직 끝나지 않았어요' });
      else expect(isError(act(st, 'a', 5, st.goAt + 1000)), kind).toBe(false);
      expect(act(st, 'c', 3, st.endAt + GRACE_MS + 1)).toEqual({ error: '시간이 지났어요' });
    }
  });
  it('늦게 와도 · 순서가 바뀌어도 숫자로 순위를 매긴다', () => {
    let st = go('touch');
    st = ok(act(st, 'a', 18_000, st.goAt + 20_900)); // 인터넷이 느려 늦게 왔다
    st = ok(act(st, 'c', TOUCH_UNFINISHED + 2, st.endAt));
    st = ok(act(st, 'b', 12_000, st.endAt + 2_000));
    expect(act(st, 'b', 11_000, st.endAt + 2_100)).toEqual({ error: '이미 냈어요' });
    st = minigames.tick(st, ctx(st.deadline, four))!;
    expect(st.rank).toEqual({ b: 1, a: 2, c: 3, d: 4 });
  });
  it('시드와 난이도는 보이고 NPC 결과는 숨긴다. Firebase 를 거쳐도 그대로', () => {
    const seats = [seat('a'), seat('n', { isNpc: true, npcLevel: 'hard' })];
    for (const kind of COURSE_KINDS) for (const level of MINI_LEVELS) {
      const st = go(kind, seats, 7, { level });
      const pub = minigames.publicView(st) as MiniState;
      expect(Object.keys(pub.res)).toEqual([]); expect(pub.seed).toBeGreaterThan(0); expect(pub.s.level).toBe(level);
      expect(st.endAt - st.goAt).toBe(courseMs(kind, st.seed, level));
      expect(minigames.normalize(JSON.parse(JSON.stringify(st)))).toEqual(st);
    }
  });
  it('연속 모드에도 나온다', () => { for (const k of COURSE_KINDS) expect(allowedKinds(MINI_DEFAULTS, 4)).toContain(k); });
});

describe('미니게임 코스 · NPC', () => {
  it('어느 난이도에서도 쉬움 < 보통 < 어려움 순서로 잘한다 (600번 평균)', () => {
    for (const kind of COURSE_KINDS) for (const lv of MINI_LEVELS) {
      const avg = (['easy', 'normal', 'hard'] as NpcLevel[]).map((n) => {
        let rng = 123, sum = 0;
        for (let i = 0; i < 600; i++) {
          const r = npcCourse(kind, n, rng, 77, lv);
          rng = r.rng; sum += courseValue(kind, r.v);
          expect(clampResult(kind, r.v, 77, lv, r.at), `${kind} ${lv} ${n}`).toBe(r.v); // NPC 도 사람과 같은 범위 안에서
        }
        return sum / 600;
      });
      expect(avg[0], `${kind} ${lv}`).toBeLessThan(avg[1]); expect(avg[1], `${kind} ${lv}`).toBeLessThan(avg[2]);
    }
  });
  it('NPC 끼리 해도 판이 끝나고, 결과는 정한 시각에 낸다', () => {
    const seats = ['easy', 'normal', 'hard'].map((lv) => seat(lv, { isNpc: true, npcLevel: lv as NpcLevel }));
    for (const kind of COURSE_KINDS) {
      let st = go(kind, seats);
      expect(Object.keys(st.res).every((k) => k.startsWith('~'))).toBe(true);
      let now = st.goAt;
      for (let i = 0; i < 280 && st.phase === 'go'; i++) { now += 500; st = minigames.tick(st, ctx(now, seats)) ?? st; } // 제일 긴 미니 골프가 120초
      expect(st.phase).toBe('result');
      expect(Object.keys(st.res).filter((k) => !k.startsWith('~')).sort()).toEqual(['easy', 'hard', 'normal']);
    }
  });
});
