// 경쟁 게임 첫 묶음: 🧱 벽돌 깨기 · 🍱 반찬 맞추기 · 🔲 꼬마 스도쿠의 셈.
import { describe, expect, it } from 'vitest';
import { BAR_Y, BR_MS, BR_W, ITEM_INFO, STEEL, barWidth, bricksMax, bricksStage, startBricks, stepBricks, type BricksRun } from '../../src/engine/mini/bricks';
import { DISHES, adjacent, canSwap, hintOf, playSide, runsOf, sideMax, sidePlan, startSide, unstick, type Dish } from '../../src/engine/mini/sidedish';
import { SK_POINT, countSolutions, sudokuMax, sudokuSet } from '../../src/engine/mini/sudoku';
import { MINI_LEVELS, type MiniLevel } from '../../src/engine/miniMath';

/** 공을 따라가는 손. off = 가운데에서 비껴 받는 만큼 */
function follow(seed: number, lv: MiniLevel, off = 4, chunk = 16): BricksRun {
  const r = startBricks(seed, lv); let k = 0;
  for (let t = 0; t <= BR_MS; t += chunk) { const b = [...r.balls].filter((q) => q.vy > 0).sort((x, y) => y.y - x.y)[0]; stepBricks(r, seed, lv, b ? b.x + (k++ % 40 < 20 ? off : -off) : r.bar, t); }
  return r;
}

describe('🧱 벽돌 깨기', () => {
  it('판 모양은 시드마다 모두에게 같고, 쇠벽돌은 어려움에만 나온다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s < 30; s++) for (const n of [0, 1, 2]) {
      const a = bricksStage(s, lv, n); expect(bricksStage(s, lv, n)).toEqual(a);
      expect(a.filter((b) => b.hp !== STEEL).length).toBeGreaterThan(20);
      if (lv !== 'hard') expect(a.some((b) => b.hp === STEEL)).toBe(false);
      expect(new Set(a.map((b) => `${b.c}:${b.r}`)).size).toBe(a.length);
    }
  });
  it('화면이 얼마나 자주 그려지든 같은 손이면 결과가 같다', () => {
    const a = startBricks(5, 'normal'); const b = startBricks(5, 'normal');
    for (let t = 0; t <= 20_000; t += 16) stepBricks(a, 5, 'normal', 50, t);
    for (let t = 0; t <= 20_000; t += 80) stepBricks(b, 5, 'normal', 50, t);
    expect(b).toEqual(a);
  });
  it('잘 받으면 판을 넘기고, 가만히 있으면 놓쳐도 끝까지 새 공이 나온다', () => {
    for (const lv of MINI_LEVELS) {
      const good = follow(3, lv); expect(good.score).toBeGreaterThan(300); expect(good.score).toBeLessThan(bricksMax(BR_MS));
      const still = startBricks(3, lv); const got: string[] = []; for (let t = 0; t <= BR_MS; t += 50) got.push(...stepBricks(still, 3, lv, 0, t).map((e) => e.type));
      expect(got.filter((x) => x === 'lost').length).toBeGreaterThan(3); expect(got.filter((x) => x === 'serve').length).toBeGreaterThanOrEqual(got.filter((x) => x === 'lost').length - 1);
    }
  });
  it('공은 판 밖으로 새지 않고 막대도 판 안에 있다', () => {
    for (let s = 1; s <= 6; s++) { const r = startBricks(s, 'hard'); for (let t = 0; t <= BR_MS; t += 24) { stepBricks(r, s, 'hard', r.balls[0]?.x ?? 50, t); for (const b of r.balls) { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x).toBeLessThanOrEqual(BR_W); expect(b.y).toBeGreaterThan(0); } const w = barWidth(r, 'hard'); expect(r.bar - w / 2).toBeGreaterThanOrEqual(-0.01); expect(r.bar + w / 2).toBeLessThanOrEqual(BR_W + 0.01); } }
  });
  it('아이템: 긴 막대 · 관통 · 공 셋이 말한 대로 된다', () => {
    const give = (item: 'long' | 'pierce' | 'multi') => { const r = startBricks(1, 'normal'); stepBricks(r, 1, 'normal', 50, 1_000); r.drops = [{ x: r.bar, y: BAR_Y - 1, item }]; const before = { w: barWidth(r, 'normal'), n: r.balls.length }; stepBricks(r, 1, 'normal', r.bar, 1_100); return { r, before }; };
    const a = give('long'); expect(barWidth(a.r, 'normal')).toBeGreaterThan(a.before.w * 1.4); expect(a.r.until.long! - a.r.t).toBeGreaterThan(ITEM_INFO.long.ms - 200);
    const m = give('multi'); expect(m.r.balls.length).toBe(m.before.n + 2);
    // 관통하는 공은 벽돌에서 안 튕긴다
    const p = give('pierce'); p.r.balls = [{ x: 55, y: 70, vx: 0, vy: -100 }]; p.r.bricks = [0, 1, 2, 3, 4, 5].map((r) => ({ c: 5, r, hp: 2, k: 0 })).concat([0, 1, 2].map((c) => ({ c, r: 0, hp: 1, k: 1 })));
    stepBricks(p.r, 1, 'normal', 0, p.r.t + 700); expect(p.r.bricks.some((b) => b.c === 5)).toBe(false);
  });
});

const board = (rows: string[]): (Dish | null)[] => rows.join('').split('').map((x, i) => ({ id: 1000 + i, k: Number(x) }));

describe('🍱 반찬 맞추기', () => {
  it('첫 판에는 맞아 있는 것이 없고 할 수 있는 것이 있다. 시드마다 모두 같다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s <= 60; s++) {
      const r = startSide(s, lv); const { n, kinds } = sidePlan(lv);
      expect(runsOf(r.cells, n)).toEqual([]); expect(hintOf(r.cells, n)).not.toBeNull(); expect(startSide(s, lv)).toEqual(r);
      expect(r.cells.every((d) => d && d.k >= 0 && d.k < kinds)).toBe(true); expect(kinds).toBeLessThanOrEqual(DISHES.length);
    }
  });
  it('셋이 안 되는 바꾸기는 안 되고, 되면 먹고 채운다', () => {
    const r = startSide(4, 'normal'); const n = 7; const [a, b] = hintOf(r.cells, n)!;
    let bad: [number, number] | null = null; for (let i = 0; i < n * n - 1 && !bad; i++) if (i % n < n - 1 && !canSwap(r.cells, i, i + 1, n)) bad = [i, i + 1];
    const before = JSON.stringify(r); expect(playSide(r, 4, 'normal', ...bad!)).toBeNull(); expect(JSON.stringify(r)).toBe(before);
    expect(playSide(r, 4, 'normal', 0, 20)).toBeNull(); expect(adjacent(6, 7, n)).toBe(false); // 줄 끝과 다음 줄 처음은 이웃이 아니다
    const steps = playSide(r, 4, 'normal', a, b)!; expect(steps.length).toBeGreaterThan(0); expect(steps[0].eat.length).toBeGreaterThanOrEqual(3);
    expect(r.cells.every((d) => d)).toBe(true); expect(runsOf(r.cells, n)).toEqual([]); expect(r.score).toBe(steps.reduce((s, x) => s + x.gain, 0)); expect(steps[steps.length - 1].after).toEqual(r.cells);
    expect(new Set(r.cells.map((d) => d!.id)).size).toBe(n * n);
  });
  it('넷이면 젓가락(한 줄), 다섯이면 도시락(같은 반찬 모두)이 나온다', () => {
    const four = startSide(1, 'easy'); four.cells = board(['110112', '221334', '334423', '443312', '223341', '334412']);
    // 2번 칸의 0 과 아래 1 을 바꾸면 1 이 다섯
    const s5 = playSide(four, 1, 'easy', 2, 8)!; expect(s5[0].made.map((m) => m.dish.pow)).toEqual(['all']); expect(s5[0].eat.length).toBe(5);
    const r = startSide(1, 'easy'); r.cells = board(['110122', '221334', '334423', '443312', '223341', '334412']);
    const s4 = playSide(r, 1, 'easy', 2, 8)!; expect(s4[0].made.map((m) => m.dish.pow)).toEqual(['h']); expect(s4[0].made[0].at).toBe(2);
    const all = startSide(1, 'easy'); all.cells = board(['012340', '123401', '234012', '340123', '401234', '012341']); all.cells[0] = { id: 9, k: 0, pow: 'all' }; const ones = all.cells.filter((d) => d!.k === 1).length;
    expect(playSide(all, 1, 'easy', 0, 1)![0].eat.length).toBe(ones + 1);
    const line = startSide(1, 'easy'); line.cells = board(['110341', '241334', '334423', '443312', '223341', '334412']); line.cells[0]!.pow = 'h';
    expect(playSide(line, 1, 'easy', 2, 8)![0].eat).toEqual(expect.arrayContaining([0, 1, 2, 3, 4, 5]));
  });
  it('막히면 섞어서 다시 할 수 있게 하고, 오래 해도 판이 온전하다', () => {
    const r = startSide(2, 'easy'); r.cells = board(['012012', '340340', '201201', '034034', '120120', '403403']); expect(hintOf(r.cells, 6)).toBeNull();
    expect(unstick(r, 2, 'easy')).toBe(true); expect(hintOf(r.cells, 6)).not.toBeNull(); expect(runsOf(r.cells, 6)).toEqual([]);
    for (const lv of MINI_LEVELS) { const q = startSide(9, lv); const { n } = sidePlan(lv); for (let i = 0; i < 80; i++) { const [a, b] = hintOf(q.cells, n)!; expect(playSide(q, 9, lv, a, b)).not.toBeNull(); unstick(q, 9, lv); expect(q.cells.filter(Boolean).length).toBe(n * n); } expect(q.score).toBeLessThan(sideMax(60_000)); }
  });
});

describe('🔲 꼬마 스도쿠', () => {
  it('답이 늘 하나뿐이고, 줄 · 칸 · 굵은 네모에 숫자가 한 번씩이다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s <= 12; s++) for (const q of sudokuSet(s, lv)) {
      expect(countSolutions(q.given, q.n, q.bw, q.bh)).toBe(1);
      const full = (l: number[]) => expect([...l].sort()).toEqual(Array.from({ length: q.n }, (_, i) => i + 1));
      for (let i = 0; i < q.n; i++) { full(q.answer.slice(i * q.n, i * q.n + q.n)); full(Array.from({ length: q.n }, (_, r) => q.answer[r * q.n + i])); const r0 = Math.floor(i / (q.n / q.bw)) * q.bh; const c0 = (i % (q.n / q.bw)) * q.bw; full(Array.from({ length: q.n }, (_, x) => q.answer[(r0 + Math.floor(x / q.bw)) * q.n + c0 + (x % q.bw)])); }
      q.given.forEach((v, i) => { if (v) expect(v).toBe(q.answer[i]); });
    }
  });
  it('갈수록 빈칸이 늘고, 어려움은 처음부터 6칸이다', () => {
    const sizes = (lv: MiniLevel) => sudokuSet(7, lv).map((q) => q.n);
    expect(sizes('easy').every((n) => n === 4)).toBe(true); expect(sizes('normal')[0]).toBe(4); expect(sizes('normal')[1]).toBe(6); expect(sizes('hard').every((n) => n === 6)).toBe(true);
    const list = sudokuSet(7, 'hard'); const blank = list.map((q) => q.given.filter((v) => !v).length); expect(blank[blank.length - 1]).toBeGreaterThan(blank[0]);
    expect(sudokuMax(list)).toBe(blank.reduce((a, b) => a + b, 0) * SK_POINT.cell + list.length * SK_POINT.clear);
  });
});
