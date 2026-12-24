// 🧩 칠교 겨루기: 모두가 똑같은 그림자를 받고, 칠교 일곱 조각으로 남보다 먼저 채운다. 한 판에 그림 셋.
// 조각보 맞추기와 다른 점: 조각은 늘 같은 일곱 개, 그림은 우리가 그린 것(data/tangramArt.ts), 그림마다 다 같이 시작해서 먼저 채운 순서로 점수를 받는다.
// 칸을 세모 넷으로 나눠 딱 맞추는 셈은 patch.ts 것을 같이 쓴다. 다르게 채워도 빈틈이 없으면 맞다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { SHADES, type Shade } from '../../data/tangramArt';
import { type Bit, type Cut, type Spot, keysAt, sizeOf, turned } from './patch';
import { type Pick, picker } from './pick';

/** 큰 세모 둘 · 가운데 세모 · 네모 · 기운 네모 · 작은 세모 둘 */
export const SEVEN: Cut[] = ['big', 'big', 'tri', 'square', 'slant', 'half', 'half'];
export const TG_PICS = 3;
/** 이 거리(칸) 안이면 착 붙는다 */
export const TG_SNAP = 0.75;
const by = <T,>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
/** 그림마다 손으로 놓을 조각 수. 나머지는 처음부터 놓여 있다 */
export const tgHands = (lv: MiniLevel): number[] => by(lv, [3, 3, 4], [4, 5, 6], [6, 7, 7]);
/** 그림 하나에 주는 시간 · 누가 먼저 끝내면 남은 사람에게 주는 시간 */
export const tgMs = (lv: MiniLevel) => by(lv, 60_000, 75_000, 90_000);
export const LAST_MS = 20_000;
/** 그림을 보고 시작할 때까지 · 다 채운 그림을 보여 주는 시간 */
export const READY_MS = 1_500;
export const TG_SHOW_MS = 4_200;
/** 먼저 채운 순서대로 받는 점수. 못 채웠어도 반 넘게 놓았으면 1점 */
export const placePoint = (rank: number) => [6, 4, 3][rank - 1] ?? 2;
export const TG_MAX_MS = (lv: MiniLevel) => TG_PICS * (READY_MS + tgMs(lv) + TG_SHOW_MS) + 4_000;

const HALF: Record<string, number[]> = { '■': [0, 1, 2, 3], '◤': [0, 3], '◥': [0, 1], '◢': [1, 2], '◣': [2, 3] };
export const shadeBits = (s: Shade): Bit[] => s.rows.flatMap((r, y) => [...r].flatMap((c, x) => (HALF[c] ?? []).map((q): Bit => [x, y, q])));
const id = (b: Bit) => (b[1] * 32 + b[0]) * 4 + b[2];

/** 그림자를 일곱 조각으로 채우는 길 하나 (섞는 순서에 따라 다른 길). 없으면 null */
export function fillShade(goal: readonly Bit[], p: Pick): Spot[] | null {
  const free = new Set(goal.map(id)); if (free.size !== 32) return null; const { w, h } = sizeOf(goal); const out: (Spot | null)[] = SEVEN.map(() => null);
  const ways = SEVEN.map((cut) => { const seen = new Set<string>(); const list: { s: Spot; keys: number[] }[] = []; for (const flip of cut === 'slant' ? [false, true] : [false]) for (let rot = 0; rot < 4; rot++) { const bits = turned(cut, rot, flip); const key = bits.join('|'); if (seen.has(key)) continue; seen.add(key); const z = sizeOf(bits); for (let y = 0; y + z.h <= h; y++) for (let x = 0; x + z.w <= w; x++) { const keys = keysAt(bits, x, y); if (keys.every((k) => free.has(k))) list.push({ s: { rot, flip, x, y }, keys }); } } return p.shuffle(list); });
  const go = (i: number): boolean => { if (i === SEVEN.length) return true; for (const { s, keys } of ways[i]) { if (!keys.every((k) => free.has(k))) continue; keys.forEach((k) => free.delete(k)); out[i] = s; if (alone(free) && go(i + 1)) return true; keys.forEach((k) => free.add(k)); } out[i] = null; return false; };
  return go(0) ? (out as Spot[]) : null;
}
/** 아주 작은 외톨이 틈(세모 하나)이 생기면 어떤 조각도 못 들어간다 */
function alone(free: Set<number>): boolean { for (const k of free) { const q = k % 4; const base = k - q; if (!free.has(base + ((q + 1) % 4)) && !free.has(base + ((q + 3) % 4))) return false; } return true; }

export interface Pic7 { shade: Shade; goal: Bit[]; w: number; h: number; answer: Spot[]; /** 처음부터 놓여 있는 조각 */ lock: boolean[]; start: { rot: number; flip: boolean }[] }
/** 조각 하나: at 이 없으면 바구니 안 */
export interface Tile { rot: number; flip: boolean; at: { x: number; y: number } | null; lock: boolean }
let memo: { key: string; list: Pic7[] } = { key: '', list: [] };
/** 한 판의 그림 셋. 같은 씨앗이면 어느 폰에서나 같다 */
export function tgSet(seed: number, lv: MiniLevel): Pic7[] {
  const key = `${seed}:${lv}`; if (memo.key === key) return memo.list; const p = picker(seed); const order = p.shuffle(SHADES); const list: Pic7[] = [];
  for (const n of tgHands(lv)) {
    const shade = order.pop()!; const goal = shadeBits(shade); const answer = fillShade(goal, p)!;
    // 놓여 있는 것은 큰 조각부터 고르지 않는다: 무엇이 남을지 그림마다 다르다
    const hand = new Set(p.shuffle(SEVEN.map((_, i) => i)).slice(0, n)); const lock = SEVEN.map((_, i) => !hand.has(i));
    list.push({ shade, goal, ...sizeOf(goal), answer, lock, start: answer.map((a, i) => (lock[i] ? { rot: a.rot, flip: a.flip } : { rot: (a.rot + p.int(1, 3)) % 4, flip: lv === 'hard' && SEVEN[i] === 'slant' ? p.chance(0.5) : a.flip })) });
  }
  memo = { key, list }; return list;
}
export const startTiles = (q: Pic7): Tile[] => q.start.map((s, i) => ({ ...s, at: q.lock[i] ? { x: q.answer[i].x, y: q.answer[i].y } : null, lock: q.lock[i] }));
export const tileBits = (ts: readonly Tile[], i: number) => turned(SEVEN[i], ts[i].rot, ts[i].flip);
const taken = (ts: readonly Tile[], but: number) => new Set(ts.flatMap((t, i) => (i !== but && t.at ? keysAt(tileBits(ts, i), t.at.x, t.at.y) : [])));
/** 놓은 조각 수 (처음부터 놓여 있던 것도 센다) */
export const placed = (ts: readonly Tile[]) => ts.filter((t) => t.at).length;
export const filled = (ts: readonly Tile[]) => placed(ts) === SEVEN.length;
/** 조각 i 를 (x, y) 가까이에 놓으면 착 붙을 자리 */
export function tileSnap(q: Pic7, ts: readonly Tile[], i: number, x: number, y: number): { x: number; y: number } | null {
  const goal = new Set(q.goal.map(id)); const no = taken(ts, i); const bits = tileBits(ts, i); let best: { x: number; y: number; d: number } | null = null;
  for (let a = Math.max(0, Math.floor(x - 1)); a <= Math.ceil(x + 1); a++) for (let b = Math.max(0, Math.floor(y - 1)); b <= Math.ceil(y + 1); b++) { const d = Math.hypot(a - x, b - y); if (d > TG_SNAP || (best && best.d <= d)) continue; if (keysAt(bits, a, b).every((k) => goal.has(k) && !no.has(k))) best = { x: a, y: b, d }; }
  return best && { x: best.x, y: best.y };
}

/** 하나만 도와줘: 아직 안 채운 자리 하나에 맞는 조각을 놓는다. 겹치는 조각은 바구니로 */
export function tileHelp(q: Pic7, ts: readonly Tile[]): { tiles: Tile[]; i: number } | null {
  const spot = (i: number) => keysAt(turned(SEVEN[i], q.answer[i].rot, q.answer[i].flip), q.answer[i].x, q.answer[i].y); const now = ts.map((t, i) => (t.at ? keysAt(tileBits(ts, i), t.at.x, t.at.y).sort((a, b) => a - b).join() : '')); const used = new Set<number>(); const left: number[] = [];
  SEVEN.forEach((c, i) => { const key = [...spot(i)].sort((a, b) => a - b).join(); const k = now.findIndex((v, j) => !used.has(j) && SEVEN[j] === c && v === key); if (k >= 0) used.add(k); else left.push(i); });
  for (const i of left) { const k = SEVEN.findIndex((c, j) => c === SEVEN[i] && !used.has(j) && !ts[j].lock); if (k < 0) continue; const a = q.answer[i]; const mine = new Set(spot(i)); return { i: k, tiles: ts.map((t, j) => (j === k ? { rot: a.rot, flip: a.flip, at: { x: a.x, y: a.y }, lock: true } : t.at && keysAt(tileBits(ts, j), t.at.x, t.at.y).some((b) => mine.has(b)) ? { ...t, at: null } : t)) }; }
  return null;
}
/** 도움 한 번에 걸린 시간이 이만큼 는다 */
export const HELP_MS = 10_000;

// ═══ 겨루기 (심판이 들고 있는 것) ═══
export interface Tg {
  /** 몇째 그림 (0부터) · ready 보기만 · play 채우는 중 · show 다 채운 그림 */
  n: number; step: 'ready' | 'play' | 'show';
  /** 이 그림을 채우기 시작한 때 (서버 시각) */
  at: number;
  /** 놓은 조각 수 · 다 채우는 데 걸린 ms */
  put: Record<string, number>; got: Record<string, number>;
  score: Record<string, number>; gain: Record<string, number>;
  /** 모두 더한 시간 (점수가 같으면 빠른 사람이 위). 못 채우면 주어진 시간 전부 */
  time: Record<string, number>;
}
export const EMPTY_TG: Tg = { n: 0, step: 'ready', at: 0, put: {}, got: {}, score: {}, gain: {}, time: {} };
export const fixTg = (t: Partial<Tg> | undefined): Tg => ({ n: t?.n ?? 0, step: t?.step ?? 'ready', at: t?.at ?? 0, put: t?.put ?? {}, got: t?.got ?? {}, score: t?.score ?? {}, gain: t?.gain ?? {}, time: t?.time ?? {} });
export const tgOpen = (t: Tg, n: number, P: string[], lv: MiniLevel, at: number): Tg => ({ ...t, n, step: 'ready', at, got: {}, gain: {}, put: Object.fromEntries(P.map((x) => [x, SEVEN.length - tgHands(lv)[n]])) });
/** 그림 하나를 끝내고 점수를 준다. 같은 때 채웠으면 같은 점수 */
export function tgClose(t: Tg, P: string[], lv: MiniLevel): Tg {
  const gain: Record<string, number> = {}; const score = { ...t.score }; const time = { ...t.time }; const base = SEVEN.length - tgHands(lv)[t.n];
  for (const x of P) { const ms = t.got[x]; gain[x] = ms !== undefined ? placePoint(1 + P.filter((y) => (t.got[y] ?? Infinity) < ms).length) : (t.put[x] ?? 0) - base > tgHands(lv)[t.n] / 2 ? 1 : 0; score[x] = (score[x] ?? 0) + gain[x]; time[x] = (time[x] ?? 0) + Math.min(tgMs(lv), ms ?? tgMs(lv)); }
  return { ...t, step: 'show', gain, score, time };
}
/** 순위 값: 점수, 같으면 덜 걸린 사람 */
export const tgValue = (t: Tg, x: string, lv: MiniLevel) => (t.score[x] ?? 0) * 10_000 + Math.max(0, Math.min(9_999, Math.round((TG_PICS * tgMs(lv) - (t.time[x] ?? TG_PICS * tgMs(lv))) / 100)));
/** NPC 가 그림 하나를 다 채우는 데 걸리는 ms */
export function tgNpcMs(lv: MiniLevel, n: number, npc: NpcLevel, p: Pick): number { const k = tgHands(lv)[n]; return Math.round((2_500 + k * { easy: 8_600, normal: 5_900, hard: 3_900 }[npc] * (1 + Math.max(0, k - 4) * 0.12) * by(lv, 1.05, 1, 0.92)) * p.num(0.72, 1.4)); }
/** 그때까지 놓은 조각 수 (마지막 하나는 다 채울 때) */
export const tgNpcPut = (lv: MiniLevel, n: number, ms: number, need: number) => { const k = tgHands(lv)[n]; return SEVEN.length - k + (ms >= need ? k : Math.min(k - 1, Math.max(0, Math.floor((ms / need) * k)))); };
