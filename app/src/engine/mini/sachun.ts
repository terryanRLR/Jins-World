// 🎴 화투 사천성 (2026-12-24): 같은 달 화투 두 장을 길로 이어 없앤다. 길은 빈칸으로만 가고 두 번까지 꺾인다. 판 바깥으로 돌아가도 된다.
// 각자 폰에서 한다. 같은 시드면 모두 같은 판이다. 그림은 섯다 · 고스톱의 우리 화투(ui/hwatuArt.ts).
// 판은 「끝에서부터」 짝을 놓아 만들어서 늘 다 없앨 수 있다. 하다가 막히면 남은 패를 저절로 섞는데, 그때도 다 없앨 수 있게 놓는다.
import { monthOf } from '../gostopMath';
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, tailOf, type Span } from './span';

export const SC_MS = 100_000;
/** 짝 하나 · 이어서 맞힐 때마다 더 · 많아야 · 판을 다 비우면 · 도와줘 */
export const SC_POINT = 10;
export const SC_COMBO = 2;
export const SC_COMBO_MAX = 10;
export const SC_CLEAR = 30;
export const SC_HINT = 5;
/** 이 안에 또 맞히면 「연속」 */
export const SC_COMBO_MS = 5_000;
/** 다 비우고 새 판이 깔릴 때까지 */
export const SC_NEXT_MS = 900;

/** 빈칸은 −1, 나머지는 화투 번호 (engine/gostopMath.ts) */
export type Tiles = number[];
export interface ScBoard { w: number; h: number; tiles: Tiles; /** 어려움: 없앤 자리로 위의 패가 내려온다 */ drop: boolean }
const PLAN: Record<MiniLevel, { size: [number, number][]; drop: boolean }> = {
  easy: { size: [[4, 4], [6, 4], [6, 4], [8, 4], [8, 4], [8, 4]], drop: false },
  normal: { size: [[6, 4], [8, 6], [8, 6], [8, 6]], drop: false },
  hard: { size: [[8, 6], [8, 6], [8, 6], [8, 6]], drop: true },
};
export const sachunPlan = (lv: MiniLevel) => PLAN[lv];

/** 두 칸을 잇는 가장 짧은 길 (꺾이는 곳들의 [x, y], 판 바깥은 −1 · w · h). 두 번 넘게 꺾여야 하면 null */
export function pathOf(tiles: Tiles, w: number, h: number, a: number, b: number): [number, number][] | null {
  if (a === b) return null; const ax = a % w; const ay = Math.floor(a / w); const bx = b % w; const by = Math.floor(b / w);
  const open = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || (x === ax && y === ay) || (x === bx && y === by) || tiles[y * w + x] < 0;
  const row = (y: number, x0: number, x1: number) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (!open(x, y)) return false; return true; };
  const col = (x: number, y0: number, y1: number) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (!open(x, y)) return false; return true; };
  let best: [number, number][] | null = null; let len = Infinity;
  const take = (d: number, p: [number, number][]) => { if (d < len) { len = d; best = p.filter((q, i) => i === 0 || q[0] !== p[i - 1][0] || q[1] !== p[i - 1][1]); } };
  for (let y = -1; y <= h; y++) { const d = Math.abs(ay - y) + Math.abs(by - y) + Math.abs(ax - bx); if (d < len && col(ax, ay, y) && row(y, ax, bx) && col(bx, y, by)) take(d, [[ax, ay], [ax, y], [bx, y], [bx, by]]); }
  for (let x = -1; x <= w; x++) { const d = Math.abs(ax - x) + Math.abs(bx - x) + Math.abs(ay - by); if (d < len && row(ay, ax, x) && col(x, ay, by) && row(by, x, bx)) take(d, [[ax, ay], [x, ay], [x, by], [bx, by]]); }
  return best;
}
const same = (a: number, b: number) => a >= 0 && b >= 0 && monthOf(a) === monthOf(b);
/** 지금 없앨 수 있는 짝들 */
export function sachunMoves(tiles: Tiles, w: number, h: number, first = false): [number, number][] {
  const out: [number, number][] = [];
  for (let a = 0; a < tiles.length; a++) if (tiles[a] >= 0) for (let b = a + 1; b < tiles.length; b++) if (same(tiles[a], tiles[b]) && pathOf(tiles, w, h, a, b)) { out.push([a, b]); if (first) return out; }
  return out;
}
/** 빈자리로 위의 패가 내려온다 */
export function settle<T>(tiles: T[], w: number, h: number, empty: (t: T) => boolean, none: T): T[] {
  const out = Array<T>(w * h).fill(none);
  for (let x = 0; x < w; x++) { let y = h - 1; for (let k = h - 1; k >= 0; k--) { const t = tiles[k * w + x]; if (!empty(t)) { out[y * w + x] = t; y--; } } }
  return out;
}
/**
 * 자리(spots)에 패를 놓는다. 다 놓인 판에서 이을 수 있는 두 자리를 아무렇게나 골라 한 짝을 주고 걷어 내기를 되풀이하니, 그 순서대로 하면 꼭 다 없어진다.
 * 두 자리는 늘 있다: 세로줄마다 맨 윗자리 둘은 판 위로 돌아서 이어지고, 한 줄만 남으면 위아래로 붙어 있다.
 */
export function lay(w: number, h: number, spots: number[], cards: number[], drop: boolean, p: Pick): Tiles {
  const out: Tiles = Array(w * h).fill(-1); const byMonth = new Map<number, number[]>();
  for (const c of p.shuffle(cards)) byMonth.set(monthOf(c), [...(byMonth.get(monthOf(c)) ?? []), c]);
  const twos = p.shuffle([...byMonth.values()].flatMap((l) => Array.from({ length: l.length >> 1 }, (_, i) => [l[i * 2], l[i * 2 + 1]])));
  // left[자리] = 처음 자리 (내려와도 누구인지 안다)
  let left: number[] = Array(w * h).fill(-1); for (const s of spots) left[s] = s;
  for (const [c, d] of twos) {
    const at = p.shuffle(left.flatMap((v, i) => (v >= 0 ? [i] : []))); const found: [number, number, number][] = [];
    // 몇 짝을 찾아 그중 멀리 떨어진 것: 붙어 있는 짝만 나오면 싱겁다
    for (let i = 0; i < at.length && found.length < 5; i++) for (let k = i + 1; k < at.length; k++) if (pathOf(left, w, h, at[i], at[k])) { found.push([at[i], at[k], Math.abs((at[i] % w) - (at[k] % w)) + Math.abs(Math.floor(at[i] / w) - Math.floor(at[k] / w))]); break; }
    const [a, b] = found.reduce((x, y) => (y[2] > x[2] ? y : x)); out[left[a]] = c; out[left[b]] = d; left[a] = -1; left[b] = -1;
    if (drop) left = settle(left, w, h, (t) => t < 0, -1);
  }
  return out;
}
/** 판들의 크기: 긴 판이면 뒤쪽 셋을 돌아가며 잇는다 */
const sizesOf = (lv: MiniLevel, sp: Span): [number, number][] => { const { size } = PLAN[lv]; const tail = size.slice(-3); return Array.from({ length: manyFor(size.length, SC_MS, sp) }, (_, i) => size[i] ?? tail[i % 3]); };
export function sachunSet(seed: number, lv: MiniLevel, sp: Span = PLAIN): ScBoard[] {
  const p = picker(seed); const { drop } = PLAN[lv]; const size = sizesOf(lv, sp);
  return size.map(([w, h]) => {
    const months = p.shuffle(Array.from({ length: 12 }, (_, i) => i)).slice(0, (w * h) / 4); const cards = months.flatMap((m) => [0, 1, 2, 3].map((i) => m * 4 + i));
    return { w, h, drop, tiles: lay(w, h, Array.from({ length: w * h }, (_, i) => i), cards, drop, p) };
  });
}

export interface ScRun { k: number; tiles: Tiles; /** 골라 둔 패 (없으면 −1) */ up: number; combo: number; found: number; score: number; /** 마지막으로 맞힌 때 */ last: number; mixes: number }
export const startSachun = (set: ScBoard[]): ScRun => ({ k: 0, tiles: [...set[0].tiles], up: -1, combo: 0, found: 0, score: 0, last: 0, mixes: 0 });
export type ScEvent =
  | { type: 'up'; i: number } | { type: 'down' }
  /** 같은 달인데 길이 막혔다 */
  | { type: 'blocked'; a: number; b: number }
  | { type: 'match'; a: number; b: number; cards: [number, number]; path: [number, number][]; gain: number; combo: number }
  /** 막혀서 남은 패를 섞었다 */
  | { type: 'mix' } | { type: 'clear' };
export const sachunGain = (combo: number) => SC_POINT + Math.min(SC_COMBO_MAX, Math.max(0, combo - 1) * SC_COMBO);

/** 패 i 를 누른다. t 는 go 시작부터 ms */
export function tapTile(set: ScBoard[], r: ScRun, seed: number, i: number, t: number): ScEvent[] {
  if (r.k >= set.length || !(r.tiles[i] >= 0)) return []; const { w, h, drop } = set[r.k];
  if (r.up === i) { r.up = -1; return [{ type: 'down' }]; }
  if (r.up < 0 || !same(r.tiles[r.up], r.tiles[i])) { r.up = i; return [{ type: 'up', i }]; }
  const a = r.up; const path = pathOf(r.tiles, w, h, a, i);
  if (!path) { r.up = i; r.combo = 0; return [{ type: 'blocked', a, b: i }]; }
  r.combo = r.combo > 0 && t - r.last <= SC_COMBO_MS ? r.combo + 1 : 1; const gain = sachunGain(r.combo); const cards: [number, number] = [r.tiles[a], r.tiles[i]];
  r.up = -1; r.found++; r.score += gain; r.last = t; r.tiles[a] = -1; r.tiles[i] = -1; if (drop) r.tiles = settle(r.tiles, w, h, (x) => x < 0, -1);
  const out: ScEvent[] = [{ type: 'match', a, b: i, cards, path, gain, combo: r.combo }];
  if (r.tiles.every((x) => x < 0)) { r.score += SC_CLEAR; out.push({ type: 'clear' }); } else if (!sachunMoves(r.tiles, w, h, true).length) {
    const spots = r.tiles.flatMap((x, k) => (x >= 0 ? [k] : [])); r.tiles = lay(w, h, spots, spots.map((k) => r.tiles[k]), drop, picker((seed + 7_919 * ++r.mixes) >>> 0)); out.push({ type: 'mix' });
  }
  return out;
}
/** 💡 도와줘: 이을 수 있는 짝 하나. 점수를 조금 깎는다 */
export function helpSachun(set: ScBoard[], r: ScRun): [number, number] | null {
  if (r.k >= set.length) return null; const m = sachunMoves(r.tiles, set[r.k].w, set[r.k].h, true)[0]; if (!m) return null;
  r.score = Math.max(0, r.score - SC_HINT); r.combo = 0; r.up = -1; return m;
}
/** 다음 판을 깐다. 없으면 false */
export function nextSachun(set: ScBoard[], r: ScRun): boolean { r.k++; r.up = -1; if (r.k >= set.length) return false; r.tiles = [...set[r.k].tiles]; return true; }

/** 결과 숫자: 점수 × 1000 + 마지막 짝을 찾고 남은 시간(0.1초) */
export const sachunPack = (score: number, last: number, ms = SC_MS) => score * 1000 + (score > 0 ? tailOf(last, ms) : 0);
/** 지난 시간 안에 나올 수 있는 가장 큰 점수: 짝 하나에 적어도 0.4초 */
export function sachunMax(lv: MiniLevel, passed = SC_MS, sp: Span = PLAIN): number {
  let left = passed / 400; let sum = 0;
  for (const [w, h] of sizesOf(lv, sp)) { const all = (w * h) / 2; const n = Math.min(all, Math.floor(left)); left -= n; sum += n * (SC_POINT + SC_COMBO_MAX) + (n === all ? SC_CLEAR : 0); if (left < 1) break; }
  return sum;
}

/** NPC 가 짝 하나를 찾는 ms. 패가 많이 남아 있으면 더 걸린다 */
const LOOK: Record<NpcLevel, number> = { easy: 5_600, normal: 4_000, hard: 2_800 };
/** NPC 도 진짜로 이어 가며 없앤다. 판에 보이는 것만 안다 */
export function sachunNpc(set: ScBoard[], n: NpcLevel, seed: number, p: Pick): { score: number; last: number } {
  const r = startSachun(set); let t = 700;
  while (r.k < set.length) {
    const { w, h } = set[r.k]; const left = r.tiles.filter((x) => x >= 0).length;
    t += Math.round(LOOK[n] * p.num(0.6, 1.4) * (0.7 + left / 110)); if (t > SC_MS) break;
    const [a, b] = p.of(sachunMoves(r.tiles, w, h)); tapTile(set, r, seed, a, t); const ev = tapTile(set, r, seed, b, t);
    if (ev.some((e) => e.type === 'mix')) t += 900;
    if (ev.some((e) => e.type === 'clear')) { t += SC_NEXT_MS; if (!nextSachun(set, r)) break; }
  }
  return { score: r.score, last: r.last };
}
