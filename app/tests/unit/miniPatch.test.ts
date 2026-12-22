// 🧵 조각보 맞추기의 셈: 돌리기 · 뒤집기 · 문제마다 답이 있나 · 착 붙기 · 도와줘 · 점수.
import { describe, expect, it } from 'vitest';
import {
  CUTS, PT_MS, PT_POINT, besides, bitsOf, doneScore, edgesOf, helpOne, isDone, keysAt, makePuzzle, partScore, patchMax, patchPack, patchPlan, patchSet, sizeOf, snapTo, startPieces, turned,
  type Bit, type Cut, type Piece, type Puzzle,
} from '../../src/engine/mini/patch';
import { clampResult, courseDetail, courseValue, npcCourse, patchOf } from '../../src/engine/miniCourse';
import { MINI_LEVELS } from '../../src/engine/miniMath';

const ALL = Object.keys(CUTS) as Cut[]; const str = (b: readonly Bit[]) => b.join('|'); const seeds = Array.from({ length: 14 }, (_, i) => i * 991 + 3);
const solved = (q: Puzzle): Piece[] => q.answer.map((a) => ({ rot: a.rot, flip: a.flip, at: { x: a.x, y: a.y } }));

describe('🧵 조각보 맞추기', () => {
  it('네 번 돌리면 제자리, 두 번 뒤집으면 제자리. 넓이와 이어짐은 그대로', () => {
    for (const c of ALL) {
      expect(str(turned(c, 4, false))).toBe(str(turned(c, 0, false))); expect(str(turned(c, -1, true))).toBe(str(turned(c, 3, true)));
      for (const f of [false, true]) for (let r = 0; r < 4; r++) {
        const b = turned(c, r, f); expect(new Set(b.map(String)).size).toBe(CUTS[c].length); expect(Math.min(...b.map((x) => x[0]), ...b.map((x) => x[1]))).toBe(0);
        const z = sizeOf(b); const y = sizeOf(turned(c, r + 1, f)); expect([y.w, y.h]).toEqual([z.h, z.w]);
        // 한 덩어리로 이어져 있다
        const all = new Set(b.map(String)); const seen = new Set([String(b[0])]); const go = [b[0]]; while (go.length) for (const n of besides(go.pop()!)) if (all.has(String(n)) && !seen.has(String(n))) { seen.add(String(n)); go.push(n); } expect(seen.size).toBe(b.length);
        // 보이는 모양을 좌우로 뒤집는 셈 (화면의 뒤집기 단추): rot → 4 − rot
        const m = b.map(([x, y2, q]): Bit => [z.w - 1 - x, y2, q === 1 ? 3 : q === 3 ? 1 : q]).map(String).sort(); expect(turned(c, (4 - r) % 4, !f).map(String).sort()).toEqual(m);
      }
    }
  });
  it('테두리 길이가 맞다: 네모 한 칸은 네 변, 반쪽 세모는 두 변과 빗변', () => {
    const len = (c: Cut) => edgesOf(turned(c, 0, false)).reduce((s, [a, b, x, y]) => s + Math.hypot(x - a, y - b), 0);
    expect(len('square')).toBeCloseTo(4); expect(len('half')).toBeCloseTo(2 + Math.SQRT2); expect(len('two')).toBeCloseTo(6); expect(len('gem')).toBeCloseTo(4 * Math.SQRT2);
  });
  it('문제마다 답이 있고(겹치지 않고 빈틈없이), 시드마다 모두 같다. 어려울수록 조각이 많다', () => {
    for (const lv of MINI_LEVELS) for (const s of seeds) { const set = patchSet(s, lv); expect(patchSet(s, lv)).toEqual(set); expect(set).toHaveLength(patchPlan(lv).counts.length);
      for (const q of set) {
        const ps = solved(q); const keys = ps.flatMap((p, i) => keysAt(bitsOf(q, ps, i), p.at!.x, p.at!.y)); expect(new Set(keys).size).toBe(keys.length); expect([...keys].sort()).toEqual([...keysAt(q.goal, 0, 0)].sort());
        expect(isDone(q, ps)).toBe(true); expect(q.cuts.length).toBeGreaterThanOrEqual(3); expect(q.w).toBeLessThanOrEqual(patchPlan(lv).w); expect(q.h).toBeLessThanOrEqual(patchPlan(lv).h); expect(new Set(q.cloth).size).toBe(q.cuts.length); expect(isDone(q, startPieces(q))).toBe(false);
      } }
    const many = MINI_LEVELS.map((lv) => patchSet(1, lv).slice(0, 5).reduce((n, q) => n + q.cuts.length, 0)); expect(many[1]).toBeGreaterThan(many[0]); expect(many[2]).toBeGreaterThan(many[1]);
  });
  it('쉬움은 돌릴 필요가 없고, 보통은 돌리기만으로, 어려움은 뒤집기까지로 풀린다', () => {
    for (const s of seeds) {
      for (const q of patchSet(s, 'easy')) q.start.forEach((a, i) => expect(str(turned(q.cuts[i], a.rot, a.flip))).toBe(str(turned(q.cuts[i], q.answer[i].rot, q.answer[i].flip))));
      for (const q of patchSet(s, 'normal')) q.start.forEach((a, i) => expect([0, 1, 2, 3].some((r) => str(turned(q.cuts[i], r, a.flip)) === str(turned(q.cuts[i], q.answer[i].rot, q.answer[i].flip)))).toBe(true));
    }
    expect(seeds.some((s) => patchSet(s, 'hard').some((q) => q.start.some((a, i) => a.flip !== q.answer[i].flip)))).toBe(true);
  });
  it('가까이 놓으면 착 붙고, 멀거나 삐져나오거나 겹치면 안 붙는다', () => {
    const q = makePuzzle(77, 'easy', 4); const ps = startPieces(q); const a = q.answer[0]; ps[0] = { ...ps[0], rot: a.rot, flip: a.flip };
    expect(snapTo(q, ps, 0, a.x + 0.4, a.y - 0.3)).toEqual({ x: a.x, y: a.y }); expect(snapTo(q, ps, 0, a.x + 9, a.y)).toBeNull();
    const full = solved(q); const other = { ...full[0], at: null }; full[0] = other; for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) { const s = snapTo(q, full, 0, x, y); if (s) { const p = full.map((v, i) => (i === 0 ? { ...v, at: s } : v)); expect(isDone(q, p)).toBe(true); } }
  });
  it('아무렇게나 놓아도 겹치거나 삐져나오지 않고, 「도와줘」만 눌러도 조각 수만큼이면 꼭 끝난다', () => {
    let r = 5; const rnd = (n: number) => { r = (r * 16807) % 2147483647; return r % n; };
    for (const lv of MINI_LEVELS) for (const q of patchSet(8, lv)) {
      let ps = startPieces(q);
      for (let k = 0; k < 40; k++) { const i = rnd(ps.length); ps = ps.map((s, j) => (j === i ? { ...s, at: null, rot: rnd(4) } : s)); const at = snapTo(q, ps, i, rnd(6) - 0.4, rnd(6) - 0.4); ps = ps.map((s, j) => (j === i ? { ...s, at } : s)); const keys = ps.flatMap((s, j) => (s.at ? keysAt(bitsOf(q, ps, j), s.at.x, s.at.y) : [])); expect(new Set(keys).size).toBe(keys.length); const goal = new Set(keysAt(q.goal, 0, 0)); expect(keys.every((x) => goal.has(x))).toBe(true); }
      let n = 0; while (!isDone(q, ps)) { const h = helpOne(q, ps)!; expect(h.pieces[h.i].lock).toBe(true); ps = h.pieces; n++; } expect(n).toBeLessThanOrEqual(q.cuts.length);
      expect(doneScore(q, ps)).toBe((q.cuts.length - n) * PT_POINT);
    }
  });
  it('점수: 다 덮은 장은 조각마다 30, 덜 덮은 장은 5. 같으면 먼저 끝낸 사람이 위', () => {
    const q = makePuzzle(5, 'normal', 5); expect(doneScore(q, solved(q))).toBe(150); expect(partScore(startPieces(q))).toBe(0);
    expect(patchPack(300, 40_000)).toBeGreaterThan(patchPack(300, 41_000)); expect(patchPack(305, 89_000)).toBeGreaterThan(patchPack(300, 1_000)); expect(patchPack(0, 0)).toBe(0); expect(patchPack(300, 0)).toBeLessThan(301_000);
    expect(courseDetail('patch', patchPack(450, 60_000), 1, 'normal')).toBe('450점'); expect(clampResult('patch', 1e12, 3, 'normal')).toBe(patchMax(patchOf(3, 'normal')));
    for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((a, s) => { const x = npcCourse('patch', n, s * 7, s, lv); expect(clampResult('patch', x.v, s, lv)).toBe(x.v); expect(x.at).toBeGreaterThan(PT_MS); return a + courseValue('patch', x.v); }, 0)); expect(mean[1]).toBeGreaterThan(mean[0] * 1.2); expect(mean[2]).toBeGreaterThan(mean[1] * 1.2); }
  });
});
