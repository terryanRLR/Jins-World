// 🛩️ 종이비행기 대작전의 셈: 모두 같은 코스 · 폰이 느려도 같은 결과 · 맞고 다시 날기 · 대장 · 말이 안 되는 결과 자르기.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_AT, CHAIN_STEP, DOWN_MS, FOE, PLANE_START, POWER_MAX, SAFE_MS, SKY_H, SKY_MS, SKY_W, TIGER, bossOf, chainMult, foeAt, makeSky, skipSky, skyCourse, skyMax, skyPack, skyPlan, startSky, stepSky, tigerAt,
  type Foe, type SkyCourse, type SkyRun,
} from '../../src/engine/mini/sky';
import { clampResult, courseDetail, courseValue, npcCourse } from '../../src/engine/miniCourse';
import { MINI_LEVELS, type MiniLevel } from '../../src/engine/miniMath';

const seeds = Array.from({ length: 40 }, (_, i) => i * 77 + 1);
const foe = (o: Partial<Foe>): Foe => ({ id: 0, k: 'moth', t: 0, x: 50, y: 40, m: 'wave', vx: 0, vy: 0, amp: 0, w: 0, ph: 0, stay: 0, c: 0, ...o });
const course = (...foes: Foe[]): SkyCourse => ({ foes: foes.map((f, id) => ({ ...f, id })), waves: [], ms: 60_000, life: false });
/** 가까운 먹물을 피하면서 친구들 밑으로 가는 손 */
export function fly(seed: number, lv: MiniLevel, lag = 208): SkyRun {
  const c = skyCourse(seed, lv); const r = startSky(lv); let goal = { ...PLANE_START };
  for (let t = 0; t <= SKY_MS; t += lag) {
    let best = -1e9; const from = goal;
    for (const dx of [-22, -9, 0, 9, 22]) for (const dy of [-10, 0, 10]) {
      const x = Math.max(4, Math.min(96, r.x + dx)); const y = Math.max(70, Math.min(120, r.y + dy)); let v = -Math.abs(y - 104) * 0.15 - (from.x === x ? 0 : 0.1);
      for (const b of r.ink) for (const h of [0.12, 0.35]) { const d = Math.hypot(b.x + b.vx * h - x, b.y + b.vy * h - y); if (d < 5.5) v -= (5.5 - d) * 8; }
      for (const q of r.live) if (q.y > 0) v += Math.max(0, 9 - Math.abs(q.x - x)) - (Math.hypot(q.x - x, q.y - y) < FOE[q.f.k].r + 5 ? 40 : 0);
      for (const d of r.drops) v += Math.max(0, 20 - Math.hypot(d.x - x, d.y - y)) * 0.4;
      if (v > best) { best = v; goal = { x, y }; }
    }
    stepSky(r, c, lv, goal, Math.min(SKY_MS, t + lag));
  }
  return r;
}

describe('🛩️ 종이비행기 대작전', () => {
  it('같은 시드면 모두 같은 친구들이 같은 때 온다. 차례로 나오고, 어려울수록 많다', () => {
    const n = MINI_LEVELS.map((lv) => seeds.reduce((s, x) => {
      const c = makeSky(x, lv); expect(makeSky(x, lv)).toEqual(c);
      c.foes.forEach((f, i) => { expect(f.id).toBe(i); if (i) expect(f.t).toBeGreaterThanOrEqual(c.foes[i - 1].t); expect(f.t).toBeLessThan(SKY_MS); });
      expect(c.foes.filter((f) => f.k === 'boss')).toHaveLength(1); expect(c.foes.find((f) => f.item)!.item).toBe('power');
      return s + c.foes.filter((f) => !f.party).length;
    }, 0));
    expect(n[1]).toBeGreaterThan(n[0] * 1.15); expect(n[2]).toBeGreaterThan(n[1] * 1.15);
  });
  it('모든 친구는 판 밖에서 들어와서 판 안을 지나간다 (쏠 수 없는 친구는 없다)', () => {
    for (const lv of MINI_LEVELS) for (const s of seeds) for (const f of makeSky(s, lv).foes) {
      const r = FOE[f.k].r; const a = foeAt(f, f.t)!; expect(a.y < 0 || a.x < 0 || a.x > SKY_W, `${f.k}`).toBe(true);
      let inside = 0; for (let t = f.t; t < f.t + 16_000; t += 100) { const p = foeAt(f, t); if (p && p.x > r * 0.4 && p.x < SKY_W - r * 0.4 && p.y > 4 && p.y < SKY_H - 30) inside++; }
      expect(inside, `${lv} ${s} ${f.k} ${f.t}`).toBeGreaterThan(8);
    }
  });
  it('화면이 얼마나 자주 그려지든 같은 손이면 결과가 같다', () => {
    const c = skyCourse(7, 'hard'); const a = startSky('hard'); const b = startSky('hard');
    for (let t = 16; t <= 50_000; t += 16) stepSky(a, c, 'hard', { x: 40, y: 100 }, t);
    for (let t = 100; t <= 50_000; t += 100) stepSky(b, c, 'hard', { x: 40, y: 100 }, t);
    expect(b).toEqual(a);
  });
  it('쏴서 맞히면 점수. 이어서 맞히면 배수가 다섯 배까지 오르고, 쉬면 풀린다', () => {
    const c = course(...Array.from({ length: 10 }, (_, i) => foe({ t: i * 60, y: 60 - i })));
    const r = startSky('normal'); const ev = stepSky(r, c, 'normal', PLANE_START, 3_000); const kills = ev.filter((e) => e.type === 'kill');
    expect(kills).toHaveLength(10); expect(kills.map((e) => e.n)).toEqual([5, 5, 5, 5, 5, 5, 5, 10, 10, 10]); expect(r.score).toBe(65); expect(r.best).toBe(10);
    stepSky(r, c, 'normal', PLANE_START, 6_500); expect(r.chain).toBe(0); expect([0, CHAIN_STEP, CHAIN_STEP * 4, 999].map(chainMult)).toEqual([1, 2, 5, 5]);
  });
  it('맞으면 하트와 힘이 줄고 잠깐 안 맞는다. 다 잃어도 쉬었다가 하트를 채워 다시 난다', () => {
    const c = course(); const r = startSky('normal'); r.power = 3; const drop = () => { r.ink.push({ x: r.x, y: r.y - 1, vx: 0, vy: 0, r: 1.6, c: 0 }); };
    const types: string[] = []; const go = (ms: number) => { types.push(...stepSky(r, c, 'normal', PLANE_START, r.t + ms).map((e) => e.type).filter((x) => x !== 'shot')); };
    drop(); go(64); expect(r.hp).toBe(2); expect(r.power).toBe(2); drop(); go(500); expect(r.hp).toBe(2);
    r.ink = []; go(SAFE_MS); drop(); go(64); r.ink = []; go(SAFE_MS); drop(); go(64); expect(r.down).toBeGreaterThan(0); expect(r.crashes).toBe(1);
    go(DOWN_MS + 64); expect(r.down).toBe(0); expect(r.hp).toBe(skyPlan('normal').hearts); expect(types).toEqual(['hurt', 'hurt', 'crash', 'back']);
  });
  it('방패는 한 번 막고, 쉬움에서는 폭죽이 저절로 지켜 준다', () => {
    const c = course(); const r = startSky('normal'); r.shield = true; r.ink.push({ x: r.x, y: r.y, vx: 0, vy: 0, r: 1.6, c: 0 });
    expect(stepSky(r, c, 'normal', PLANE_START, 48).some((e) => e.type === 'block')).toBe(true); expect(r.hp).toBe(3); expect(r.shield).toBe(false);
    const e = startSky('easy'); e.ink.push({ x: e.x, y: e.y, vx: 0, vy: 0, r: 1.6, c: 0 }); expect(stepSky(e, c, 'easy', PLANE_START, 48).some((x) => x.type === 'boom')).toBe(true); expect(e.hp).toBe(4); expect(e.bombs).toBe(1); expect(e.ink).toEqual([]);
  });
  it('폭죽은 먹물을 지우고 하나만 쓴다. 없으면 안 터진다', () => {
    const c = course(foe({ k: 'crane', y: 30 })); const r = startSky('normal'); stepSky(r, c, 'normal', { x: 8, y: 108 }, 320); r.ink.push({ x: 90, y: 20, vx: 0, vy: 0, r: 2, c: 0 });
    const ev = stepSky(r, c, 'normal', { x: 8, y: 108 }, 400, true); expect(ev.filter((x) => x.type === 'boom')).toHaveLength(1); expect(ev.some((x) => x.type === 'kill')).toBe(true); expect(r.bombs).toBe(0); expect(r.ink).toEqual([]);
    expect(stepSky(r, c, 'normal', { x: 8, y: 108 }, 480, true).some((x) => x.type === 'boom')).toBe(false);
  });
  it('힘은 네 단계까지, 힘이 세면 총알이 늘어난다. 가득이면 점수로', () => {
    const c = course(); const r = startSky('normal'); const n: number[] = [];
    for (let i = 0; i < 4; i++) { r.shots = []; r.fireAt = 0; stepSky(r, c, 'normal', PLANE_START, r.t + 16); n.push(r.shots.length); r.drops = [{ k: 'power', x: r.x, y: r.y, vx: 0, vy: 0 }]; stepSky(r, c, 'normal', PLANE_START, r.t + 16); }
    expect(n).toEqual([2, 3, 5, 7]); expect(r.power).toBe(POWER_MAX); expect(r.score).toBe(50);
  });
  it('대장은 셋이고 씨앗으로 정해진다. 나타난다는 글도 그 대장 이름이다', () => {
    for (const b of [0, 1, 2] as const) { const c = makeSky(30 + b, 'normal'); expect(bossOf(30 + b)).toBe(b); expect(c.foes.find((f) => f.k === 'boss')!.b).toBe(b); expect(c.waves.at(-1)!.name).toContain(BOSSES[b].name); } expect(makeSky(31, 'normal').waves.at(-1)!.name).toBe('대장 종이문어가 나타났다!');
  });
  it('세 대장 모두 다른 길로 움직이고, 뚝 끊기지 않고, 판 밖으로 안 나간다', () => {
    const path = (b: number) => { const f = makeSky(30 + b, 'normal').foes.find((x) => x.k === 'boss')!; const list: { x: number; y: number }[] = []; for (let t = BOSS_AT + 1_200; t < SKY_MS; t += 16) { const p = foeAt(f, t)!; expect(p.x).toBeGreaterThan(8); expect(p.x).toBeLessThan(92); expect(p.y).toBeGreaterThan(8); expect(p.y).toBeLessThan(TIGER.floor + 1); const q = list.at(-1); if (q) expect(Math.hypot(p.x - q.x, p.y - q.y), `${b} ${t}`).toBeLessThan(6); list.push(p); } return list; };
    const [d, o, t] = [0, 1, 2].map(path); const high = (l: { y: number }[]) => Math.max(...l.map((p) => p.y)); expect(high(d)).toBeLessThan(35); expect(high(o)).toBeGreaterThan(38); expect(high(t)).toBeGreaterThan(TIGER.floor - 1);
  });
  it('종이호랑이는 웅크린 자리로 그대로 뛰어내린다. 그 자리만 피하면 안 부딪힌다', () => {
    const f = makeSky(32, 'normal').foes.find((x) => x.k === 'boss')!; let spot = -1; let leaps = 0; for (let t = BOSS_AT; t < SKY_MS; t += 16) { const s = tigerAt(f, t).step; const p = foeAt(f, t)!; if (s === 'crouch') { if (spot < 0) { spot = p.x; leaps++; } expect(p.x).toBeCloseTo(spot, 5); } else if (s === 'leap' || s === 'land') expect(p.x).toBeCloseTo(spot, 5); else if (s === 'prowl') spot = -1; } expect(leaps).toBeGreaterThanOrEqual(2); expect(TIGER.crouch - TIGER.prowl).toBeGreaterThanOrEqual(0.8);
  });
  it('종이문어의 먹물 커튼에는 비행기가 지나갈 틈이 꼭 하나 있다. 큰 방울은 흩어진다', () => {
    for (const lv of MINI_LEVELS) { const c = course(foe({ k: 'boss', b: 1, m: 'hold', y: -18, vy: 32, stay: 99 })); const r = startSky(lv); r.fireAt = 1e9; const rows: number[][] = []; let was = 0; for (let t = 16; t < 14_000; t += 16) { r.safe = t + 500; stepSky(r, c, lv, PLANE_START, t); const top = r.ink.filter((b) => b.y < 2.2 && b.vx < 1 && b.vx > -1).map((b) => b.x); if (top.length > 3 && !was) rows.push(top); was = top.length > 3 ? 1 : 0; }
      expect(rows.length, lv).toBeGreaterThan(3); for (const row of rows) { const all = [-5, ...row.sort((a, b) => a - b), 105]; const gaps = all.slice(1).map((x, i) => x - all[i]).filter((g) => g > 12); expect(gaps, lv).toHaveLength(1); expect(gaps[0]).toBeGreaterThan(18); }
      const q = r.live[0]; q.hp = skyPlan(lv).boss * 0.5; const ev: string[] = []; for (let t = 14_000; t < 20_000; t += 16) { r.safe = t + 500; ev.push(...stepSky(r, c, lv, PLANE_START, t).map((e) => e.type)); } expect(ev, lv).toContain('split'); }
  });
  it('세 대장이 비슷하게 어렵다 (어느 대장이 나와도 점수가 크게 다르지 않다)', () => {
    for (const lv of MINI_LEVELS) { const mean = [0, 1, 2].map((b) => { let v = 0; for (let s = 0; s < 8; s++) v += fly(300 + s * 3 + b, lv).score; return v / 8; }); expect(Math.max(...mean) / Math.min(...mean), lv).toBeLessThan(1.3); }
  }, 60_000);
  it('대장을 이기면 먹물이 사라지고 축하 손님이 오는데, 쏘지 않고 부딪혀도 안 다친다', () => {
    const r = fly(3, 'easy'); expect(r.boss).toBe('down'); expect(r.over).toBe(true); expect(skyPack(r) % 2).toBe(1); expect(r.ink).toEqual([]);
    const c = course(foe({ party: true, y: PLANE_START.y })); const q = startSky('normal'); q.boss = 'down'; q.fireAt = 1e9; expect(stepSky(q, c, 'normal', PLANE_START, 800).some((e) => e.type === 'hurt')).toBe(false);
  });
  it('가만히 있어도 끝까지 가고, 잘 피하는 손은 훨씬 많이 얻는다. 가장 큰 값을 넘지 않는다', () => {
    for (const lv of MINI_LEVELS) {
      let good = 0; let still = 0;
      for (let s = 1; s <= 5; s++) { const a = fly(s, lv); const b = startSky(lv); stepSky(b, skyCourse(s, lv), lv, PLANE_START, SKY_MS); expect(a.over && b.over).toBe(true); good += a.score; still += b.score; expect(skyPack(a)).toBeLessThan(skyMax(skyCourse(s, lv), lv, SKY_MS)); expect(clampResult('sky', skyPack(a), s, lv)).toBe(skyPack(a)); }
      expect(good).toBeGreaterThan(still * 1.5);
    }
  }, 30_000);
  it('다시 들어온 폰은 지금부터 하고, 지난 먹물을 한꺼번에 맞지 않는다', () => {
    const c = skyCourse(5, 'hard'); const r = startSky('hard'); skipSky(r, c, 45_000); const ev = stepSky(r, c, 'hard', PLANE_START, 45_500);
    expect(r.boss).toBe('here'); expect(r.live.some((q) => q.f.k === 'boss')).toBe(true); expect(ev.some((e) => e.type === 'hurt' || e.type === 'crash')).toBe(false); expect(BOSS_AT).toBeLessThan(45_000);
  });
  it('말이 안 되는 결과는 자르고, 결과 한 줄과 NPC 순서가 맞다', () => {
    expect(clampResult('sky', 9_999_999, 1, 'normal', 5_000)).toBe(skyMax(skyCourse(1, 'normal'), 'normal', 6_500)); expect(clampResult('sky', -5, 1, 'normal')).toBe(0);
    expect(courseDetail('sky', 2_469, 1, 'normal')).toBe('1234점 · 👑 대장 물리침'); expect(courseDetail('sky', 2_468, 1, 'normal')).toBe('1234점');
    for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((s, x) => { const r = npcCourse('sky', n, x * 13, x, lv); expect(clampResult('sky', r.v, x, lv)).toBe(r.v); return s + courseValue('sky', r.v); }, 0) / seeds.length); expect(mean[1]).toBeGreaterThan(mean[0]); expect(mean[2]).toBeGreaterThan(mean[1]); }
  });
});
