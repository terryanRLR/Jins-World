// 🧵 조각보 맞추기: 색색 천 조각을 옮기고 돌려서 빈 모양을 빈틈없이 덮는다. 90초 동안 되도록 많이.
// 칸 하나를 대각선 둘로 나눈 세모 넷(위 0 · 오른쪽 1 · 아래 2 · 왼쪽 3)으로 셈해서, 세모 조각도 네모 조각처럼 딱 맞춘다.
// 문제는 시드로 만든다: 조각을 하나씩 맞붙여 가며 모양을 키우니 답이 꼭 있다. 다르게 덮어도 빈틈이 없으면 맞다.
import type { MiniLevel } from '../miniMath';
import { picker } from './pick';
import { PLAIN, manyFor, tailOf, type Span } from './span';

/** 세모 한 칸: 칸 x · 칸 y · 네 방향 중 하나 */
export type Bit = readonly [number, number, number];
export type Cut = 'half' | 'tri' | 'square' | 'big' | 'slant' | 'two' | 'corner' | 'roof' | 'gem' | 'three' | 'zig' | 'hook' | 'tee';
const full = (x: number, y: number): Bit[] => [[x, y, 0], [x, y, 1], [x, y, 2], [x, y, 3]];
/** 조각 모양 (남의 퍼즐을 따라 하지 않은 우리 묶음) */
export const CUTS: Record<Cut, Bit[]> = {
  half: [[0, 0, 0], [0, 0, 3]],
  tri: [[0, 0, 1], [0, 0, 2], [1, 0, 2], [1, 0, 3]],
  square: full(0, 0),
  big: [...full(0, 0), [1, 0, 0], [1, 0, 3], [0, 1, 0], [0, 1, 3]],
  slant: [[0, 0, 1], [0, 0, 2], [1, 0, 0], [1, 0, 3]],
  two: [...full(0, 0), ...full(1, 0)],
  corner: [...full(0, 0), ...full(1, 0), ...full(0, 1)],
  roof: [...full(0, 0), [1, 0, 2], [1, 0, 3]],
  gem: [[0, 0, 1], [0, 0, 2], [1, 0, 2], [1, 0, 3], [0, 1, 0], [0, 1, 1], [1, 1, 0], [1, 1, 3]],
  three: [...full(0, 0), ...full(1, 0), ...full(2, 0)],
  zig: [...full(1, 0), ...full(2, 0), ...full(0, 1), ...full(1, 1)],
  hook: [...full(0, 0), ...full(0, 1), ...full(1, 1), ...full(2, 1)],
  tee: [...full(0, 0), ...full(1, 0), ...full(2, 0), ...full(1, 1)],
};

export const PT_MS = 90_000;
/** 조각 하나에 이만큼 (한 장을 다 덮으면). 도움을 받은 조각은 안 쳐 준다 */
export const PT_POINT = 30;
/** 끝날 때 덜 덮은 장: 놓인 조각마다 */
export const PT_PART = 5;
/** 이 거리(칸) 안이면 착 붙는다 */
export const PT_SNAP = 0.85;

const PLAN: Record<MiniLevel, { counts: number[]; pool: Cut[]; w: number; h: number; turn: boolean; flip: boolean }> = {
  easy: { counts: [3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5], pool: ['square', 'big', 'two', 'corner', 'tri', 'three', 'big'], w: 4, h: 4, turn: false, flip: false },
  normal: { counts: [3, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7], pool: ['half', 'square', 'big', 'two', 'corner', 'tri', 'slant', 'roof', 'gem', 'three', 'half', 'tri'], w: 5, h: 5, turn: true, flip: false },
  hard: { counts: [5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8], pool: ['half', 'big', 'two', 'corner', 'tri', 'slant', 'roof', 'gem', 'three', 'zig', 'hook', 'tee', 'slant', 'roof'], w: 6, h: 5, turn: true, flip: true },
};
export const patchPlan = (lv: MiniLevel) => PLAN[lv];

const cache = new Map<string, Bit[]>();
/** 뒤집고(먼저) 돌린 모양. 왼쪽 위가 (0, 0) 이 되게 민다 */
export function turned(cut: Cut, rot: number, flip: boolean): Bit[] {
  const r = ((rot % 4) + 4) % 4; const key = `${cut}${r}${flip ? 'f' : ''}`; const old = cache.get(key); if (old) return old;
  let bits: Bit[] = CUTS[cut].map(([x, y, q]) => (flip ? [-x - 1, y, q === 1 ? 3 : q === 3 ? 1 : q] : [x, y, q]));
  for (let i = 0; i < r; i++) bits = bits.map(([x, y, q]) => [-y - 1, x, (q + 1) % 4]);
  const mx = Math.min(...bits.map((b) => b[0])); const my = Math.min(...bits.map((b) => b[1]));
  const out = bits.map(([x, y, q]): Bit => [x - mx, y - my, q]).sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]); cache.set(key, out); return out;
}
export const sizeOf = (bits: readonly Bit[]) => ({ w: Math.max(...bits.map((b) => b[0])) + 1, h: Math.max(...bits.map((b) => b[1])) + 1 });
const id = (x: number, y: number, q: number) => (y * 32 + x) * 4 + q;
export const keysAt = (bits: readonly Bit[], x: number, y: number) => bits.map((b) => id(b[0] + x, b[1] + y, b[2]));
/** 그 세모와 바로 붙은 세모 셋: 같은 칸의 양옆 둘과 건너 칸 하나 */
export const besides = ([x, y, q]: Bit): Bit[] => [[x, y, (q + 1) % 4], [x, y, (q + 3) % 4], q === 0 ? [x, y - 1, 2] : q === 1 ? [x + 1, y, 3] : q === 2 ? [x, y + 1, 0] : [x - 1, y, 1]];
/** 모양의 바깥 테두리 선들 [x1, y1, x2, y2] */
export function edgesOf(bits: readonly Bit[]): [number, number, number, number][] {
  const on = new Set(bits.map((b) => b.join())); const P = [[0, 0], [1, 0], [1, 1], [0, 1]]; const out: [number, number, number, number][] = [];
  for (const b of bits) { const [x, y, q] = b; const a = P[q]; const z = P[(q + 1) % 4]; const [next, prev, over] = besides(b); if (!on.has(over.join())) out.push([x + a[0], y + a[1], x + z[0], y + z[1]]); if (!on.has(next.join())) out.push([x + z[0], y + z[1], x + 0.5, y + 0.5]); if (!on.has(prev.join())) out.push([x + 0.5, y + 0.5, x + a[0], y + a[1]]); }
  return out;
}

/** 답 하나: 조각마다 돌린 만큼 · 뒤집었나 · 자리 */
export interface Spot { rot: number; flip: boolean; x: number; y: number }
export interface Puzzle { w: number; h: number; /** 덮을 곳 */ goal: Bit[]; cuts: Cut[]; answer: Spot[]; /** 처음에 놓인 방향 */ start: { rot: number; flip: boolean }[]; /** 천 무늬 번호 */ cloth: number[] }

const mirror = (c: Cut) => c === 'slant' || c === 'roof' || c === 'zig' || c === 'hook';
export function makePuzzle(seed: number, lv: MiniLevel, n: number): Puzzle {
  const p = picker(seed); const plan = PLAN[lv]; const { w, h } = plan;
  const used = new Set<number>(); const cuts: Cut[] = []; const answer: Spot[] = []; let bag = p.shuffle(plan.pool);
  for (let i = 0; i < n; i++) {
    let best: { v: number; s: Spot; keys: number[]; cut: Cut } | null = null;
    // 이 조각이 안 들어가면 다음 조각으로 (작은 조각은 늘 들어갈 데가 있다)
    for (let tries = 0; !best && tries < plan.pool.length * 2; tries++) {
      if (!bag.length) bag = p.shuffle(plan.pool); const cut = bag.pop()!;
      for (const flip of mirror(cut) ? [false, true] : [false]) for (let rot = 0; rot < 4; rot++) {
        const bits = turned(cut, rot, flip); const size = sizeOf(bits); const edge = edgesOf(bits).length;
        for (let y = 0; y + size.h <= h; y++) for (let x = 0; x + size.w <= w; x++) {
          const keys = keysAt(bits, x, y); if (keys.some((k) => used.has(k))) continue;
          let touch = 0; for (const b of bits) for (const a of besides([b[0] + x, b[1] + y, b[2]])) if (a[0] >= 0 && a[1] >= 0 && a[0] < w && a[1] < h && used.has(id(...a))) touch++;
          if (i > 0 && touch === 0) continue;
          // 많이 맞붙을수록 좋다 (모양이 오밀조밀하게). 첫 조각은 가운데 가까이
          const v = (i > 0 ? touch / edge : -Math.hypot(x + size.w / 2 - w / 2, y + size.h / 2 - h / 2)) + p.num(0, 0.22);
          if (!best || v > best.v) best = { v, s: { rot, flip, x, y }, keys, cut };
        }
      }
    }
    if (!best) break;
    best.keys.forEach((k) => used.add(k)); cuts.push(best.cut); answer.push(best.s);
  }
  // 빈 줄을 잘라 내고 왼쪽 위로 민다
  const goal = [...used].sort((a, b) => a - b).map((k): Bit => [Math.floor(k / 4) % 32, Math.floor(k / 128), k % 4]); const mx = Math.min(...goal.map((b) => b[0])); const my = Math.min(...goal.map((b) => b[1]));
  const moved = goal.map(([x, y, q]): Bit => [x - mx, y - my, q]); const order = p.shuffle(cuts.map((_, i) => i)); const shift = p.int(0, 7);
  return {
    ...sizeOf(moved), goal: moved, cuts: order.map((i) => cuts[i]), answer: order.map((i) => ({ ...answer[i], x: answer[i].x - mx, y: answer[i].y - my })),
    start: order.map((i) => ({ rot: plan.turn ? p.int(0, 3) : answer[i].rot, flip: plan.flip && mirror(cuts[i]) ? p.chance(0.5) : answer[i].flip })), cloth: order.map((_, i) => (i + shift) % 8),
  };
}
/** 긴 판은 뒤쪽 여섯 가지 크기를 돌아가며 잇는다 (늘 새 모양이다) */
export const patchSet = (seed: number, lv: MiniLevel, sp: Span = PLAIN): Puzzle[] => { const { counts } = PLAN[lv]; const tail = counts.slice(-7); return Array.from({ length: manyFor(counts.length, PT_MS, sp) }, (_, i) => makePuzzle(seed + i * 104_729, lv, counts[i] ?? tail[(i * 3) % 7])); };

/** 손에 든 조각: at 이 없으면 바구니 안. lock 은 도움으로 놓인 것 (못 움직인다) */
export interface Piece { rot: number; flip: boolean; at: { x: number; y: number } | null; lock?: boolean }
export const startPieces = (q: Puzzle): Piece[] => q.start.map((s) => ({ ...s, at: null }));
export const bitsOf = (q: Puzzle, ps: readonly Piece[], i: number) => turned(q.cuts[i], ps[i].rot, ps[i].flip);
const taken = (q: Puzzle, ps: readonly Piece[], but: number) => new Set(ps.flatMap((s, i) => (i !== but && s.at ? keysAt(bitsOf(q, ps, i), s.at.x, s.at.y) : [])));

/** 조각 i 를 (x, y) 가까이에 놓으면 착 붙을 자리. 없으면 null */
export function snapTo(q: Puzzle, ps: readonly Piece[], i: number, x: number, y: number): { x: number; y: number } | null {
  const goal = new Set(q.goal.map((b) => id(...b))); const no = taken(q, ps, i); const bits = bitsOf(q, ps, i); let best: { x: number; y: number; d: number } | null = null;
  for (let a = Math.floor(x - 1); a <= Math.ceil(x + 1); a++) for (let b = Math.floor(y - 1); b <= Math.ceil(y + 1); b++) {
    const d = Math.hypot(a - x, b - y); if (d > PT_SNAP || a < 0 || b < 0 || (best && best.d <= d)) continue;
    if (keysAt(bits, a, b).every((k) => goal.has(k) && !no.has(k))) best = { x: a, y: b, d };
  }
  return best && { x: best.x, y: best.y };
}
export const isDone = (q: Puzzle, ps: readonly Piece[]) => ps.every((s) => s.at) && taken(q, ps, -1).size === q.goal.length;
/** 도와줘: 답에 없는 조각 하나를 제자리에 놓고, 겹치는 조각은 바구니로 돌려보낸다 */
export function helpOne(q: Puzzle, ps: readonly Piece[]): { pieces: Piece[]; i: number } | null {
  const same = (i: number) => { const a = q.answer[i]; const s = ps[i]; return !!s.at && s.at.x === a.x && s.at.y === a.y && turned(q.cuts[i], s.rot, s.flip).join('|') === turned(q.cuts[i], a.rot, a.flip).join('|'); };
  const left = ps.map((_, i) => i).filter((i) => !ps[i].lock); const i = left.find((k) => !same(k)) ?? left[0]; if (i === undefined) return null;
  const a = q.answer[i]; const mine = new Set(keysAt(turned(q.cuts[i], a.rot, a.flip), a.x, a.y));
  return { i, pieces: ps.map((s, k) => (k === i ? { rot: a.rot, flip: a.flip, at: { x: a.x, y: a.y }, lock: true } : s.at && keysAt(bitsOf(q, ps, k), s.at.x, s.at.y).some((b) => mine.has(b)) ? { ...s, at: null } : s)) };
}

export const doneScore = (q: Puzzle, ps: readonly Piece[]) => ps.filter((s) => !s.lock).length * PT_POINT;
export const partScore = (ps: readonly Piece[]) => ps.filter((s) => s.at && !s.lock).length * PT_PART;
/** 결과 숫자: 점수 × 1000 + 마지막 장을 끝냈을 때 남은 시간 (0.1초). 점수가 같으면 먼저 끝낸 사람이 위 */
export const patchPack = (score: number, lastMs: number, ms = PT_MS) => score * 1000 + (score > 0 ? tailOf(lastMs, ms) : 0);
export const patchMax = (list: readonly Puzzle[]) => list.reduce((s, q) => s + q.cuts.length * PT_POINT, 0) * 1000 + 999;
