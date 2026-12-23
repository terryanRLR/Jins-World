// 🎴 화투 사천성: 길 찾기 · 늘 다 없앨 수 있는 판 · 막히면 섞기 · 내려오기 · 점수 · NPC.
import { describe, expect, it } from 'vitest';
import { monthOf } from '../../src/engine/gostopMath';
import { picker } from '../../src/engine/mini/pick';
import {
  SC_CLEAR, SC_COMBO_MS, SC_HINT, SC_MS, SC_POINT, helpSachun, lay, nextSachun, pathOf, sachunGain, sachunMax, sachunMoves, sachunPack, sachunPlan, sachunSet, startSachun, tapTile, type ScBoard, type ScRun, type Tiles,
} from '../../src/engine/mini/sachun';
import { clampResult, courseMs, courseValue, npcCourse, sachunOf } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';

/** 그림으로 판을 만든다: 숫자 = 달 (같은 달은 차례로 다른 장), . = 빈칸 */
const draw = (...rows: string[]): ScBoard => { const seen: Record<string, number> = {}; const tiles = rows.join('').split('').map((c) => { if (c === '.') return -1; const m = Number(c) - 1; seen[c] = (seen[c] ?? -1) + 1; return m * 4 + seen[c]; }); return { w: rows[0].length, h: rows.length, tiles, drop: false }; };
const path = (b: ScBoard, a: number, c: number) => pathOf(b.tiles, b.w, b.h, a, c);
/** 길이 맞는지 다시 걸어 본다: 두 번까지 꺾이고 빈칸만 지난다 */
function walk(t: Tiles, w: number, h: number, a: number, b: number, p: [number, number][]) {
  expect(p[0]).toEqual([a % w, Math.floor(a / w)]); expect(p.at(-1)).toEqual([b % w, Math.floor(b / w)]); expect(p.length).toBeLessThanOrEqual(4);
  for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1]; const [x1, y1] = p[i]; expect(x0 === x1 || y0 === y1).toBe(true); const n = Math.abs(x0 - x1) + Math.abs(y0 - y1); for (let k = 1; k < n || (k === n && i < p.length - 1); k++) { const x = x0 + Math.sign(x1 - x0) * k; const y = y0 + Math.sign(y1 - y0) * k; if (x >= 0 && y >= 0 && x < w && y < h) expect(t[y * w + x]).toBe(-1); } }
}

describe('🎴 길', () => {
  it('붙어 있으면 바로, 빈칸으로 두 번까지 꺾어서, 판 바깥으로도 이어진다', () => {
    const b = draw('1123', '3.42', '5.45'); expect(path(b, 0, 1)).toEqual([[0, 0], [1, 0]]); expect(path(b, 8, 11)).toEqual([[0, 2], [0, 3], [3, 3], [3, 2]]); expect(path(b, 6, 10)).toEqual([[2, 1], [2, 2]]); expect(path(b, 3, 4)).toBeNull(); // 세 번 꺾어야 한다
    const shut = draw('2345', '6178', '9213', '4561'); expect(path(shut, 5, 10)).toBeNull(); expect(path(shut, 0, 0)).toBeNull();
    const zig = draw('..123', '4.5.6', '789..'); expect(path(zig, 2, 13)).toBeNull();
  });
  it('찾은 길은 모두 맞다', () => { const p = picker(4); for (let k = 0; k < 200; k++) { const w = p.int(3, 8); const h = p.int(3, 6); const t = Array.from({ length: w * h }, () => (p.chance(0.55) ? 0 : -1)); const full = t.flatMap((x, i) => (x < 0 ? [] : [i])); if (full.length < 2) continue; const a = p.of(full); const b = p.of(full.filter((x) => x !== a)); const r = pathOf(t, w, h, a, b); if (r) walk(t, w, h, a, b, r); expect(!!pathOf(t, w, h, b, a)).toBe(!!r); } });
});

describe('🎴 판', () => {
  it('같은 시드면 같은 판이고, 달마다 넉 장씩 있다. 어려움만 내려온다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s < 12; s++) { const set = sachunSet(s, lv); expect(sachunSet(s, lv)).toEqual(set); set.forEach((b, k) => { expect([b.w, b.h]).toEqual(sachunPlan(lv).size[k]); expect(b.tiles.every((t) => t >= 0)).toBe(true); expect(new Set(b.tiles).size).toBe(b.w * b.h); const m: Record<number, number> = {}; for (const t of b.tiles) m[monthOf(t)] = (m[monthOf(t)] ?? 0) + 1; expect(Object.values(m).every((n) => n === 4)).toBe(true); expect(b.drop).toBe(lv === 'hard'); expect(b.w).toBeLessThanOrEqual(8); }); }
    expect(sachunSet(1, 'normal')).not.toEqual(sachunSet(2, 'normal'));
  });
  /** 다 없앨 수 있나: 모든 길을 뒤진다 (작은 판만) */
  const solve = (t: Tiles, w: number, h: number, seen = new Set<string>()): boolean => { if (t.every((x) => x < 0)) return true; const key = t.map((x) => (x < 0 ? '.' : monthOf(x))).join(); if (seen.has(key)) return false; seen.add(key); return sachunMoves(t, w, h).some(([a, b]) => { const n = [...t]; n[a] = -1; n[b] = -1; return solve(n, w, h, seen); }); };
  it('늘 다 없앨 수 있게 놓는다. 듬성듬성 남은 자리에도', () => {
    const p = picker(9); for (let k = 0; k < 60; k++) { const w = 4; const h = 4; const spots = p.shuffle(Array.from({ length: 16 }, (_, i) => i)).slice(0, 2 * p.int(1, 6)); const cards = Array.from({ length: spots.length / 2 }, (_, i) => [i * 4, i * 4 + 1]).flat(); const t = lay(w, h, spots, cards, false, p); expect(t.flatMap((x, i) => (x >= 0 ? [i] : [])).sort((a, b) => a - b)).toEqual([...spots].sort((a, b) => a - b)); expect(solve(t, w, h)).toBe(true); }
    // 한 줄만 남아도
    expect(solve(lay(4, 4, [0, 4, 8, 12], [0, 1, 4, 5], false, p), 4, 4)).toBe(true);
  });
  it.each(MINI_LEVELS)('%s: 아무렇게나 해도 막히지 않고 끝까지 간다 (막히면 섞는다)', (lv) => {
    let mixes = 0; for (let s = 1; s <= 25; s++) { const set = sachunSet(s, lv); const r = startSachun(set); const p = picker(s); let t = 0;
      for (;;) { const { w, h } = set[r.k]; const left = r.tiles.filter((x) => x >= 0); if (!left.length) { if (!nextSachun(set, r)) break; continue; } const m = sachunMoves(r.tiles, w, h); expect(m.length).toBeGreaterThan(0); const [a, b] = p.of(m); tapTile(set, r, s, a, (t += 300)); const ev = tapTile(set, r, s, b, t); expect(ev[0].type).toBe('match'); if (ev.some((e) => e.type === 'mix')) { mixes++; expect(r.tiles.filter((x) => x >= 0).sort((x, y) => x - y)).toEqual(left.filter((x) => x !== (ev[0] as { cards: number[] }).cards[0] && x !== (ev[0] as { cards: number[] }).cards[1]).sort((x, y) => x - y)); } if (set[r.k].drop) for (let i = 0; i < w * (h - 1); i++) if (r.tiles[i] >= 0) expect(r.tiles[i + w]).toBeGreaterThanOrEqual(0); }
      expect(r.score).toBeLessThanOrEqual(sachunMax(lv, SC_MS)); }
    expect(mixes).toBeGreaterThan(0); // 섞는 일이 진짜로 있었다
  });
});

describe('🎴 누르기와 점수', () => {
  const set = [draw('1122', '3434')]; const go = (): ScRun => startSachun(set);
  it('같은 달을 이으면 사라지고, 다른 달을 누르면 그 패로 바뀌고, 막힌 길은 안 된다', () => {
    const r = go(); expect(tapTile(set, r, 1, 0, 0)).toEqual([{ type: 'up', i: 0 }]); expect(tapTile(set, r, 1, 2, 0)).toEqual([{ type: 'up', i: 2 }]); expect(tapTile(set, r, 1, 2, 0)).toEqual([{ type: 'down' }]); tapTile(set, r, 1, 0, 0); expect(tapTile(set, r, 1, 1, 500)[0]).toMatchObject({ type: 'match', gain: SC_POINT, combo: 1 }); expect(r.tiles.slice(0, 2)).toEqual([-1, -1]); expect(tapTile(set, r, 1, 0, 600)).toEqual([]);
    const shut = [draw('2345', '6178', '9213', '4561')]; const q = startSachun(shut); tapTile(shut, q, 1, 5, 0); expect(tapTile(shut, q, 1, 10, 0)).toEqual([{ type: 'blocked', a: 5, b: 10 }]); expect(q.up).toBe(10); expect(q.score).toBe(0);
  });
  it('빨리 이을수록 점수가 커지고, 다 비우면 더 준다. 도와줘는 점수를 깎지만 0 밑으로는 안 간다', () => {
    expect(sachunGain(1)).toBe(10); expect(sachunGain(3)).toBe(14); expect(sachunGain(99)).toBe(20); const r = go(); tapTile(set, r, 1, 0, 0); tapTile(set, r, 1, 1, 1_000); tapTile(set, r, 1, 2, 1_000); expect(tapTile(set, r, 1, 3, 1_000 + SC_COMBO_MS)[0]).toMatchObject({ combo: 2 }); const at = 1_000 + SC_COMBO_MS; const m = helpSachun(set, r)!; expect(r.score).toBe(22 - SC_HINT); tapTile(set, r, 1, m[0], at); expect(tapTile(set, r, 1, m[1], at + 100)[0]).toMatchObject({ combo: 1 });
    const rest = sachunMoves(r.tiles, 4, 2)[0]; tapTile(set, r, 1, rest[0], at + 200); expect(tapTile(set, r, 1, rest[1], at + 300).at(-1)).toEqual({ type: 'clear' }); expect(r.score).toBe(17 + 10 + 12 + SC_CLEAR); expect(nextSachun(set, r)).toBe(false); const z = go(); helpSachun(set, z); expect(z.score).toBe(0);
  });
  it('경쟁 갈래에 있고 폰 하나 모드에서도 된다. 같은 점수면 먼저 끝낸 사람이 위, 말이 안 되는 결과는 자른다', () => {
    expect(KINDS).toContain('sachun'); expect(groupOf('sachun')).toBe('race'); expect(SOLO_KINDS).toContain('sachun'); expect(courseMs('sachun', 1, 'easy')).toBe(SC_MS); expect(courseValue('sachun', sachunPack(100, 20_000))).toBeGreaterThan(courseValue('sachun', sachunPack(100, 40_000))); expect(sachunPack(110, 99_000)).toBeGreaterThan(sachunPack(100, 0)); expect(sachunPack(0, 0)).toBe(0);
    expect(clampResult('sachun', 1e12, 3, 'normal')).toBe(sachunMax('normal') * 1000 + 999); expect(sachunMax('normal', 3_000)).toBeLessThan(sachunMax('normal', 9_000)); expect(clampResult('sachun', -5, 3, 'normal')).toBe(0); expect(sachunOf(3, 'normal')).toEqual(sachunSet(3, 'normal'));
  });
  it('NPC 는 진짜로 이어서 없애고, 난이도 순서대로 잘한다', () => {
    const seeds = Array.from({ length: 24 }, (_, i) => i + 1); for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((a, s) => { const x = npcCourse('sachun', n, s * 7, s, lv); expect(clampResult('sachun', x.v, s, lv)).toBe(x.v); return a + x.v / 1000; }, 0) / seeds.length); expect(mean[0]).toBeLessThan(mean[1]); expect(mean[1]).toBeLessThan(mean[2]); expect(mean[0]).toBeGreaterThan(80); }
  });
});
