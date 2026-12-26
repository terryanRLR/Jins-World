// 🥔 새총 와르르: 탑은 가만히 서 있고, 맞으면 무너지고, 점수는 나올 수 있는 만큼만.
import { describe, expect, it } from 'vitest';
import { DT, addBall, addBox, newWorld, step, wake } from '../../src/engine/mini/phys';
import { picker } from '../../src/engine/mini/pick';
import {
  AMMO, BLOCK_POINT, IMP_POINT, LEFT_POINT, SL_MS, SX, SY, TOWERS, botAim, impsLeft, pop, poppable, shoot, slingEnd, slingMax, slingPeek, slingPlan, slingSet, speedOf, startSling, stepSling, type SlRun, type Tower,
} from '../../src/engine/mini/sling';
import { clampResult, courseDetail, courseMs, courseValue, npcCourse, slingOf } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';

const run = (set: Tower[], r: SlRun, ms: number, lv: (typeof MINI_LEVELS)[number] = 'normal') => { const out: string[] = []; for (let t = 0; t < ms; t += DT * 1000) for (const e of stepSling(set, r, lv)) out.push(e.type); return out; };

describe('물리 (phys.ts)', () => {
  it('떨어진 상자는 바닥 위에 서고, 쌓아 둔 것은 흔들리지 않는다', () => {
    const w = newWorld(80); addBox(w, 200, 20, { x: 0, y: -10, heavy: 0 }); const a = addBox(w, 6, 6, { x: 0, y: 12 }); const pile = Array.from({ length: 5 }, (_, i) => addBox(w, 6, 6, { x: 40, y: 3 + i * 6 })); wake(w); for (let i = 0; i < 600; i++) step(w);
    expect(a.y).toBeGreaterThan(2.8); expect(a.y).toBeLessThan(3.1); expect(w.zz).toBe(true); pile.forEach((b, i) => { expect(Math.abs(b.x - 40)).toBeLessThan(0.1); expect(Math.abs(b.y - (3 + i * 6))).toBeLessThan(0.3); });
  });
  it('날아온 공이 닿을 때까지 잠들어 있다가, 닿으면 깨어나 밀려난다', () => {
    const w = newWorld(0); const box = addBox(w, 6, 6, { x: 30, y: 0 }); const ball = addBall(w, 2, { x: 0, y: 0, heavy: 4, shot: true }); ball.vx = 60; for (let i = 0; i < 40; i++) step(w); expect(w.zz).toBe(true); expect(box.x).toBe(30); for (let i = 0; i < 60; i++) step(w); expect(box.vx).toBeGreaterThan(20); expect(ball.vx).toBeLessThan(60);
    // 부딪히기 전과 뒤의 움직임의 양이 같다
    expect(box.vx / box.im + ball.vx / ball.im).toBeCloseTo(60 / ball.im, 0);
  });
});

describe('새총 와르르', () => {
  it('어느 탑도 건드리기 전에는 저절로 무너지지 않는다', () => {
    for (const t of TOWERS) for (const lv of MINI_LEVELS) { const r = startSling([t], lv); const was = r.w.list.map((b) => ({ b, x: b.x, y: b.y })); wake(r.w); expect(run([t], r, 3_000, lv), t.name).toEqual([]); expect(r.w.zz, t.name).toBe(true); for (const o of was) expect(Math.hypot(o.b.x - o.x, o.b.y - o.y), t.name).toBeLessThan(0.4); expect(r.score).toBe(0); }
  });
  it('어느 탑도 가진 것만으로 다 쫓아낼 수 있다', () => {
    for (const t of TOWERS) { let ok = false; for (let s = 1; s <= 30 && !ok; s++) { const p = picker(s); const r = startSling([t], 'hard'); while (r.mode === 'play' && r.t < 60_000) { const a = r.ready && botAim(r, p, 0.03); if (a) shoot(r, a.dx, a.dy, a.pow); stepSling([t], r, 'hard'); } ok = r.cleared === 1; } expect(ok, t.name).toBe(true); }
  });
  it('탑은 서른 가지이고 이름이 다 다르다. 난이도마다 뽑고도 남을 만큼 있어서 할 때마다 많이 바뀐다', () => {
    expect(TOWERS).toHaveLength(30); expect(new Set(TOWERS.map((t) => t.name)).size).toBe(30); for (const lv of MINI_LEVELS) { slingPlan(lv).tiers.forEach((n, i) => expect(TOWERS.filter((t) => t.tier === i + 1).length, `${lv} ${i + 1}`).toBeGreaterThanOrEqual(n * 1.6)); let same = 0; for (let s = 1; s <= 60; s++) { const a = slingSet(s, lv).map((t) => t.name); same += slingSet(s + 500, lv).filter((t) => a.includes(t.name)).length / a.length; } expect(same / 60).toBeLessThan(0.55); }
  });
  it('조각과 도깨비는 처음부터 겹쳐 있지 않다', () => { for (const t of TOWERS) { const b = [...t.blocks.map(([, x, y, w, h]) => [x - w / 2, y, x + w / 2, y + h]), ...t.imps.map(([x, y]) => [x - 3.1, y, x + 3.1, y + 6.2])]; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const w = Math.min(b[i][2], b[j][2]) - Math.max(b[i][0], b[j][0]); const h = Math.min(b[i][3], b[j][3]) - Math.max(b[i][1], b[j][1]); expect(Math.min(w, h), `${t.name} ${i} ${j}`).toBeLessThan(0.35); } } });
  it('같은 시드면 모두 같은 탑이고, 쉬운 것부터 나온다. 난이도마다 받는 감자가 다르다', () => {
    for (const lv of MINI_LEVELS) { const set = slingSet(7, lv); expect(slingSet(7, lv)).toEqual(set); expect(set.length).toBe(slingPlan(lv).n); expect(new Set(set.map((t) => t.name)).size).toBe(set.length); expect(set.map((t) => t.tier)).toEqual([...set.map((t) => t.tier)].sort()); expect(slingOf(7, lv)).toEqual(set); for (const t of set) expect([...t.ammo].every((c) => c in AMMO)).toBe(true); }
    const n = (lv: (typeof MINI_LEVELS)[number]) => slingSet(7, lv).reduce((a, t) => a + t.ammo.length, 0) / slingSet(7, lv).length; expect(n('easy')).toBeGreaterThan(n('normal')); expect(n('normal')).toBeGreaterThan(n('hard')); expect(slingSet(1, 'normal')).not.toEqual(slingSet(2, 'normal'));
  });
  it('쏘면 하나 줄고, 다음 것이 얹힐 때까지는 못 쏜다', () => {
    const set = [TOWERS[0]]; const r = startSling(set, 'normal'); const n = r.ammo.length; expect(shoot(r, 1, 0.3, 1)).toBe(true); expect(r.ammo.length).toBe(n - 1); expect(shoot(r, 1, 0.3, 1)).toBe(false); expect(run(set, r, 3_000)).toContain('load'); expect(r.ready).toBe(true);
  });
  it('도깨비는 100점, 무너진 조각은 10점, 다 쫓아내고 남은 것은 하나에 50점', () => {
    const set: Tower[] = [{ name: '시험', tier: 1, ammo: 'ppp', blocks: [['w', 60, 0, 6, 6]], imps: [[60, 6]] }]; const p = picker(3); const r = startSling(set, 'normal'); let left = -1; while (r.mode === 'play') { const a = r.ready && botAim(r, p, 0); if (a) shoot(r, a.dx, a.dy, a.pow); for (const e of stepSling(set, r, 'normal')) if (e.type === 'clear') left = e.left; }
    expect(left).toBeGreaterThanOrEqual(0); expect([IMP_POINT + left * LEFT_POINT, IMP_POINT + BLOCK_POINT + left * LEFT_POINT]).toContain(r.score); expect(r.cleared).toBe(1);
  });
  it('뻥튀기는 날아가다 누르면 터지고, 안 눌러도 닿으면 터진다', () => {
    const set: Tower[] = [{ name: '시험', tier: 1, ammo: 'bb', blocks: [['g', 60, 0, 6, 14]], imps: [[70, 0]] }]; const r = startSling(set, 'normal'); expect(poppable(r)).toBeUndefined(); expect(pop(r)).toEqual([]); shoot(r, 1, 1, 0.5); run(set, r, 200); expect(poppable(r)).toBeTruthy(); expect(pop(r)[0].type).toBe('bang'); expect(poppable(r)).toBeUndefined(); run(set, r, 2_600); shoot(r, 1, 0.25, 1); expect(run(set, r, 1_500)).toContain('bang'); expect(r.w.list.length).toBeLessThan(3);
  });
  it('다 쏘고도 남았으면 다음 탑으로, 마지막 탑까지 끝나면 끝난다', () => {
    const set = slingSet(3, 'normal').slice(0, 2); const r = startSling(set, 'normal'); while (r.k === 0 && r.t < 60_000) { if (r.ready) shoot(r, -1, 1, 0.3); stepSling(set, r, 'normal'); } expect(r.k).toBe(1); expect(r.score).toBe(0); expect(impsLeft(r)).toBe(set[1].imps.length); while (r.mode !== 'end' && r.t < 120_000) { if (r.ready) shoot(r, -1, 1, 0.3); stepSling(set, r, 'normal'); } expect(r.mode).toBe('end'); expect(shoot(r, 1, 1, 1)).toBe(false);
  });
  it('미리 보이는 길은 진짜 날아가는 길과 같고, 어려울수록 짧다', () => {
    const r = startSling([TOWERS[0]], 'easy'); shoot(r, 1, 1, 0.4); const path = slingPeek('easy', 1, 1, 0.4); const b = r.w.list.find((x) => x.shot)!; let worst = 0; for (let i = 1; i < 60; i++) { stepSling([TOWERS[0]], r, 'easy'); const near = Math.min(...path.map(([x, y]) => Math.hypot(x - b.x, y - b.y))); if (b.x > path[0][0] && b.x < path.at(-1)![0]) worst = Math.max(worst, near); } expect(worst).toBeLessThan(2.4);
    expect(path[0][0]).toBeGreaterThan(SX); expect(path[0][1]).toBeGreaterThan(SY); const n = MINI_LEVELS.map((lv) => slingPeek(lv, 1, 1, 0.8).length); expect(n[0]).toBeGreaterThan(n[1]); expect(n[1]).toBeGreaterThan(n[2]); expect(speedOf(2)).toBe(speedOf(1));
  });
  it('경쟁 갈래에 있고 폰 하나 모드에서도 된다. 나올 수 없는 점수는 고친다', () => {
    expect(KINDS).toContain('sling'); expect(groupOf('sling')).toBe('race'); expect(SOLO_KINDS).toContain('sling'); expect(courseMs('sling', 1, 'easy')).toBe(SL_MS); expect(courseDetail('sling', 1_230, 1, 'normal')).toBe('1,230점'); expect(courseValue('sling', 500)).toBeGreaterThan(courseValue('sling', 400));
    for (const lv of MINI_LEVELS) { const top = slingMax(slingOf(3, lv), SL_MS); expect(clampResult('sling', 9e9, 3, lv)).toBe(top); expect(clampResult('sling', -4, 3, lv)).toBe(0); expect(clampResult('sling', 9e9, 3, lv, 3_000)).toBeLessThan(top); } expect(slingEnd(1_000, 12_900)).toBe(1_060);
  });
  it('NPC 는 난이도 순서대로 잘한다', () => {
    const seeds = Array.from({ length: 40 }, (_, i) => i + 1); for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((a, s) => { const x = npcCourse('sling', n, s * 7, s, lv); expect(clampResult('sling', x.v, s, lv)).toBe(x.v); return a + x.v; }, 0) / seeds.length); expect(mean[0]).toBeLessThan(mean[1]); expect(mean[1]).toBeLessThan(mean[2]); }
  });
});
