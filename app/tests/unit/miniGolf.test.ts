// ⛳ 미니 골프: 홀마다 넣을 수 있나 · 벽과 물과 모래 · 같은 시드 같은 홀 · 점수.
import { describe, expect, it } from 'vitest';
import { BALL, GH, GRASS, GW, HOLES, SHOT_MAX, SPEED, WALL, gateAt, golfPack, golfPlan, golfSet, golfShots, golfStep, golfTotal, inOval, mirrorHole, peekPath, rollOut, shotName, shove, type Ball, type Hole } from '../../src/engine/mini/golf';
import { clampResult, courseDetail, courseMs, courseValue, golfOf, npcCourse } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';

const open: Hole = { name: '빈 판', par: 2, tee: [50, 120], cup: [50, 20] };
const seeds = Array.from({ length: 40 }, (_, i) => i * 97 + 3);
const way = (a: number): [number, number] => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
/** 파 안에 넣을 수 있나: 거친 방향으로 쳐서 갈 수 있는 자리를 넓혀 간다 */
function solve(h: Hole, lv: 'easy' | 'normal' | 'hard', max: number): number {
  const key = (q: { x: number; y: number }) => `${Math.floor(q.x / 12)}:${Math.floor(q.y / 12)}`; const seen = new Set<string>(); let list = [{ x: h.tee[0], y: h.tee[1] }];
  for (let n = 1; n <= max; n++) { const next: typeof list = []; for (const q of list) for (let a = 0; a < 360; a += 6) for (const pow of [30, 50, 72, 100]) { const r = rollOut(h, lv, q, ...way(a), pow, a * 53 + n * 700); if (r.in) return n; if (!r.wet && !seen.has(key(r))) { seen.add(key(r)); next.push({ x: r.x, y: r.y }); } } list = next; }
  return 99;
}

describe('⛳ 홀', () => {
  // 홀이 많아서 하나씩 따로 (느린 컴퓨터에서도 시간이 모자라지 않게)
  it.each(MINI_LEVELS.flatMap((lv) => HOLES[lv].map((h) => [lv, h.name, h] as const)))('%s 「%s」 은 파 안에 들어간다', (lv, _n, h) => { expect(solve(h, lv, h.par)).toBeLessThanOrEqual(h.par); }, 40_000);
  it('시작 자리와 구멍은 벽 · 물 · 모래 위에 있지 않고, 이름이 겹치지 않는다', () => {
    for (const lv of MINI_LEVELS) { expect(HOLES[lv].length).toBeGreaterThanOrEqual(golfPlan(lv).n + 2); for (const h of HOLES[lv]) for (const [x, y] of [h.tee, h.cup]) {
      expect(x > 8 && x < GW - 8 && y > 8 && y < GH - 8, h.name).toBe(true); for (const o of [...(h.water ?? []), ...(h.sand ?? [])]) expect(inOval([o[0], o[1], o[2] + 4, o[3] + 4], x, y), h.name).toBe(false); for (const [a, b, r] of h.dots ?? []) expect(Math.hypot(a - x, b - y), h.name).toBeGreaterThan(r + 6);
      const b: Ball = { x, y, vx: 0, vy: 0 }; for (let t = 0; t < 4_000; t += 50) expect(shove(h, b, t), h.name).toBe(false); } }
    const names = MINI_LEVELS.flatMap((lv) => HOLES[lv].map((h) => h.name)); expect(new Set(names).size).toBe(names.length);
  });
  it('같은 시드면 모두 같은 홀이고, 좌우를 뒤집은 홀은 뒤집은 대로 굴러간다', () => {
    for (const lv of MINI_LEVELS) for (const s of seeds) { const a = golfSet(s, lv); expect(golfSet(s, lv)).toEqual(a); expect(a).toHaveLength(golfPlan(lv).n); expect(new Set(a.map((h) => h.name)).size).toBe(a.length); }
    for (const h of [...HOLES.easy, ...HOLES.normal.filter((q) => !q.gates?.some((g) => g.k === 'spin'))]) { const m = mirrorHole(h); expect(mirrorHole(m)).toEqual(h); for (const a of [-80, -110, -60]) { const [dx, dy] = way(a); const r = rollOut(h, 'normal', { x: h.tee[0], y: h.tee[1] }, dx, dy, 70, 500); const q = rollOut(m, 'normal', { x: m.tee[0], y: m.tee[1] }, -dx, dy, 70, 500); expect(q.x, h.name).toBeCloseTo(GW - r.x, 3); expect(q.y).toBeCloseTo(r.y, 3); expect(q.in).toBe(r.in); } }
  });
});

describe('⛳ 공', () => {
  it('곧게 치면 들어가고, 너무 세면 지나치고, 쉬움은 구멍이 너그럽다', () => {
    expect(rollOut(open, 'normal', { x: 50, y: 120 }, 0, -1, 80, 0).in).toBe(true); expect(rollOut(open, 'hard', { x: 50, y: 40 }, 0, -1, 100, 0).ms).toBeGreaterThan(400); expect(rollOut(open, 'hard', { x: 50, y: 40 }, 0, -1, 45, 0).ms).toBeLessThan(500); expect(golfPlan('easy').cup).toBeGreaterThan(golfPlan('hard').cup); expect(rollOut(open, 'normal', { x: 50, y: 120 }, 0, -1, 30, 0).in).toBe(false);
  });
  it('벽에 튕기고, 어떤 세기로 쳐도 판이나 벽을 뚫지 않는다', () => {
    const h: Hole = { ...open, cup: [90, 20], walls: [[0, 70, 100, 70]] }; for (let a = 0; a < 360; a += 5) for (const pow of [40, 100]) { const r = rollOut(h, 'normal', { x: 50, y: 120 }, ...way(a), pow, 0); expect(r.y).toBeGreaterThan(70 + WALL + BALL - 0.1); expect(r.x).toBeGreaterThan(BALL - 0.1); expect(r.x).toBeLessThan(GW - BALL + 0.1); expect(r.y).toBeLessThan(GH - BALL + 0.1); }
    for (const lv of MINI_LEVELS) for (const g of HOLES[lv]) for (let a = 0; a < 360; a += 15) { const r = rollOut(g, lv, { x: g.tee[0], y: g.tee[1] }, ...way(a), 100, a * 91); expect(Number.isFinite(r.x + r.y), g.name).toBe(true); expect(r.x > 0 && r.x < GW && r.y > 0 && r.y < GH, g.name).toBe(true); expect(r.ms, g.name).toBeLessThan(12_000); }
  });
  it('물에 빠지면 치던 자리로, 모래에서는 금방 선다', () => {
    const wet = rollOut({ ...open, water: [[50, 80, 15, 10]] }, 'normal', { x: 50, y: 120 }, 0, -1, 80, 0); expect(wet).toMatchObject({ wet: true, in: false, x: 50, y: 120 });
    const far = (h: Hole) => 120 - rollOut({ ...h, cup: [90, 130] }, 'normal', { x: 50, y: 120 }, 0, -1, 70, 0).y; expect(far({ ...open, sand: [[50, 95, 20, 14]] })).toBeLessThan(far(open) * 0.7); expect(far(open)).toBeCloseTo((SPEED * 0.7) ** 2 / (2 * GRASS), 0);
  });
  it('비탈은 옆으로 밀고, 움직이는 문은 서 있는 공을 밀어낸다', () => {
    const s = rollOut({ ...open, cup: [10, 10], slopes: [[0, 60, 100, 40, 30, 0]] }, 'normal', { x: 50, y: 120 }, 0, -1, 80, 0); expect(s.x).toBeGreaterThan(58);
    const g = { k: 'slide' as const, at: [20, 70, 40, 70] as [number, number, number, number], dx: 40, dy: 0, ms: 2_000 }; expect(gateAt(g, 0)).toEqual([20, 70, 40, 70]); expect(gateAt(g, 1_000)[0]).toBeCloseTo(60, 6); expect(gateAt(g, 5_000)).toEqual(gateAt(g, 1_000)); const b: Ball = { x: 46, y: 71, vx: 0, vy: 0 }; let moved = false; for (let t = 0; t < 1_000; t += 4) moved = shove({ ...open, gates: [g] }, b, t) || moved; expect(moved).toBe(true); expect(Math.abs(b.y - 70)).toBeGreaterThan(WALL);
  });
  it('미리 보이는 길은 난이도만큼 짧아지고, 진짜로 굴러가는 길 위에 있다', () => {
    const len = (lv: 'easy' | 'normal' | 'hard') => peekPath(open, lv, { x: 20, y: 120 }, 0.4, -1, 80, 0).length; expect(len('easy')).toBeGreaterThan(len('normal')); expect(len('normal')).toBeGreaterThan(len('hard'));
    const h = HOLES.easy[1]; const b: Ball = { x: h.tee[0], y: h.tee[1], vx: 0, vy: 0 }; const [dx, dy] = way(-50); const v = SPEED * 0.8; b.vx = dx * v; b.vy = dy * v; const real: [number, number][] = [[b.x, b.y]]; const sink = { sand: false, rim: 0 }; for (let t = 0; t < 4_000; t += 4) { golfStep(h, 'easy', b, t, sink); real.push([b.x, b.y]); }
    for (const [x, y] of peekPath(h, 'easy', { x: h.tee[0], y: h.tee[1] }, dx, dy, 80, 0)) expect(Math.min(...real.map(([a, c]) => Math.hypot(a - x, c - y)))).toBeLessThan(0.6);
  });
});

describe('⛳ 점수', () => {
  it('경쟁 갈래에 있고, 폰 하나 모드에서도 된다', () => { expect(KINDS).toContain('golf'); expect(groupOf('golf')).toBe('race'); expect(SOLO_KINDS).toContain('golf'); });
  it('적게 친 사람이 위, 같으면 빨리 끝낸 사람. 못 넣은 홀은 여덟 타', () => {
    expect(golfTotal([2, 3], 4)).toBe(5 + SHOT_MAX * 2); expect(golfTotal([2, 12, 1, 1], 4)).toBe(2 + SHOT_MAX + 2); const v = (n: number, ms: number) => courseValue('golf', golfPack(n, ms)); expect(v(9, 100_000)).toBeGreaterThan(v(10, 20_000)); expect(v(9, 40_000)).toBeGreaterThan(v(9, 50_000)); expect(courseValue('golf', undefined)).toBeLessThan(v(40, 120_000));
    expect(shotName(1, 3)).toBe('홀인원!'); expect(shotName(2, 3)).toBe('버디!'); expect(shotName(3, 3)).toBe('파!'); expect(shotName(2, 4)).toBe('이글!'); const par = golfOf(3, 'normal').reduce((a, h) => a + h.par, 0); expect(courseDetail('golf', golfPack(par, 1), 3, 'normal')).toBe(`${par}타 (파)`); expect(courseDetail('golf', golfPack(par + 2, 1), 3, 'normal')).toContain('+2');
  });
  it('나올 수 없는 결과는 고친다', () => { for (const lv of MINI_LEVELS) { const { n, ms } = golfPlan(lv); expect(golfShots(clampResult('golf', 0, 3, lv))).toBe(n); expect(golfShots(clampResult('golf', 9e9, 3, lv))).toBe(n * SHOT_MAX); expect(clampResult('golf', golfPack(9, ms), 3, lv, 5_000)).toBe(golfPack(9, 6_500)); expect(courseMs('golf', 3, lv)).toBe(ms); } });
  it('NPC: 어려울수록 적게 치고, 늘 받을 수 있는 결과를 낸다', () => {
    for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((a, s) => { const x = npcCourse('golf', n, s * 7, s, lv); expect(clampResult('golf', x.v, s, lv)).toBe(x.v); expect(x.at).toBeLessThanOrEqual(golfPlan(lv).ms + 500); return a + golfShots(x.v); }, 0) / seeds.length); expect(mean[0]).toBeGreaterThan(mean[1]); expect(mean[1]).toBeGreaterThan(mean[2]); }
  });
});
