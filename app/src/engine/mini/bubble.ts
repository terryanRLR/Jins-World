// 🐸 방울방울 개구리: 판 하나의 셈. 화면도 방도 모른다. 90초 동안 저마다 제 폰에서 하고 점수로 겨룬다 (줄이 넘쳐도 떨어지는 사람은 없다).
// 한 줄에 여덟 칸과 일곱 칸이 번갈아 있는 벌집 판. 같은 색 셋이 붙으면 터지고, 매달릴 곳이 없어진 방울은 우수수 떨어진다.
// 쏜 방울이 어디 붙을지는 쏘는 순간에 정해진다 (날아가는 동안에는 판이 안 움직인다). 그래서 겨냥 줄과 늘 같고, 느린 폰에서도 똑같다.
// 한꺼번에 많이 떨어뜨리거나 넷을 이어서 터뜨리면 「상대 방해」 하나가 남에게 간다: 돌방울 · 물안개 · 한 줄 더. 핀볼과 같은 셈으로, 걸린 동안은 점수가 1.5배다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import type { Pick } from './pick';
import { PLAIN, type Span } from './span';

export const BU_MS = 90_000;
/** 방울 지름 · 줄 높이 · 판 너비 */
export const D = 10;
export const ROW = 8.66;
export const COLS = 8;
export const BU_W = COLS * D;
/** 이만큼 줄이 차면 넘친다 */
export const FULL_ROWS = 11;
export const LINE_Y = FULL_ROWS * ROW + 1.4;
/** 개구리 입 */
export const MOUTH: [number, number] = [BU_W / 2, LINE_Y + 11];
export const BU_H = MOUTH[1] + 13;
/** 날아가는 빠르기 (1초에) · 붙은 뒤 다시 쏠 때까지 */
export const SPEED = 230;
export const REST_MS = 90;
/** 마지막에 두 배 */
export const SUN_MS = 15_000;
export const DIVE_MS = 1_600;
export const BU_SCORE_MAX = 999_990;
export const STONE = 9;
export const RAINBOW = 8;
export const POINT = { pop: 50, more: 30, fall: 100, clear: 3_000 } as const;
export const COMBO_MAX = 5;
/** 이만큼 한꺼번에 떨어뜨리면 방해를 보낸다 · 이어서 이만큼 터뜨릴 때마다 보낸다 */
export const SEND_FALL = 6;
export const SEND_COMBO = 4;
export const JAM_MS = 6_000;
export const JAM_REST_MS = 5_000;
export const JAM_LAST_MS = 10_000;
export const SEND_REST_MS = 6_000;
export type Jam = 1 | 2 | 3;
export const JAMS: Record<Jam, { title: string; emoji: string; text: string }> = {
  1: { title: '돌방울', emoji: '🪨', text: '돌방울 셋이 붙었어요' },
  2: { title: '물안개', emoji: '🌫️', text: '겨냥 줄이 안 보여요' },
  3: { title: '한 줄 더', emoji: '⬇️', text: '방울이 한 줄 내려왔어요' },
};

const by = <T,>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
export interface BuPlan { colors: number; rows: number; every: number; /** 겨냥 줄 길이 (1 = 끝까지) */ guide: number }
export const buPlan = (lv: MiniLevel): BuPlan => ({ colors: by(lv, 4, 5, 6), rows: by(lv, 4, 5, 5), every: by(lv, 11_000, 8_500, 7_500), guide: by(lv, 999, 110, 55) });

export interface Fly { path: [number, number][]; len: number; at: number; c: number; row: number; col: number }
export interface BuRun {
  /** 셈한 때 (go 부터 ms) */
  t: number;
  score: number;
  /** 위에서부터 한 줄씩. 0 빈칸 · 1~6 색 · 9 돌. 맨 윗줄이 일곱 칸이면 short 1 */
  rows: number[][];
  short: 0 | 1;
  now: number;
  next: number;
  fly: Fly | null;
  /** 이때부터 쏠 수 있다 */
  ready: number;
  /** 이어서 터뜨린 수 */
  combo: number;
  /** 다음 줄이 내려오는 때 */
  dropAt: number;
  dives: number;
  shots: number;
  jam: { k: Jam; from: number; to: number } | null;
  wait: Jam[];
  calm: number;
  sentAt: number;
  sent: number;
  /** 돌발 규칙 「무지개 방울」: 세 번째 방울마다 무지개 */
  often: boolean;
  rng: number;
  /** 이번 판의 길이 · 목숨제인가 */
  end: number;
  life: boolean;
}
export type BuCell = { row: number; col: number; x: number; y: number; c: number };
export type BuEvent =
  | { type: 'stick'; x: number; y: number }
  | { type: 'pop' | 'fall'; cells: BuCell[]; n: number; combo: number }
  | { type: 'row' | 'dive' | 'clear' | 'sun'; n: number }
  | { type: 'jam' | 'free' | 'send'; k: Jam };

const rnd = (r: BuRun) => { r.rng = (Math.imul(r.rng, 1664525) + 1013904223) >>> 0; return r.rng / 4294967296; };
const int = (r: BuRun, n: number) => Math.min(n - 1, Math.floor(rnd(r) * n));
/** 이 줄이 일곱 칸짜리인가 */
export const isShort = (r: Pick2, row: number) => (row + r.short) % 2 === 1;
type Pick2 = { short: 0 | 1 };
export const cellsIn = (r: Pick2, row: number) => (isShort(r, row) ? COLS - 1 : COLS);
export const cellX = (r: Pick2, row: number, col: number) => col * D + (isShort(r, row) ? D : D / 2);
export const cellY = (row: number) => row * ROW + D / 2;
export const at = (r: BuRun, row: number, col: number) => r.rows[row]?.[col] ?? 0;
/** 붙어 있는 여섯 칸 */
export function around(r: Pick2, row: number, col: number): [number, number][] {
  const k = isShort(r, row) ? 0 : -1;
  return ([[row, col - 1], [row, col + 1], [row - 1, col + k], [row - 1, col + k + 1], [row + 1, col + k], [row + 1, col + k + 1]] as [number, number][]).filter(([a, b]) => a >= 0 && b >= 0 && b < cellsIn(r, a));
}
/** 새 줄: 옆이나 아래와 같은 색이 잘 나와서 덩어리가 진다 */
function freshRow(r: BuRun, lv: MiniLevel): number[] {
  const { colors } = buPlan(lv); const n = isShort(r, 0) ? COLS - 1 : COLS; const out: number[] = [];
  for (let c = 0; c < n; c++) { const near = [out[c - 1], ...[r.rows[1]?.[c], r.rows[1]?.[c + (isShort(r, 0) ? 1 : -1)]]].filter((v) => v && v <= colors) as number[]; out.push(near.length && rnd(r) < 0.42 ? near[int(r, near.length)] : 1 + int(r, colors)); }
  return out;
}
function pushRow(r: BuRun, lv: MiniLevel): void { r.short = r.short ? 0 : 1; r.rows.unshift([]); r.rows[0] = freshRow(r, lv); }
const trim = (r: BuRun) => { while (r.rows.length && r.rows[r.rows.length - 1].every((v) => !v)) r.rows.pop(); };
/** 판에 남은 색 가운데 하나 (없는 색은 안 준다) */
function deal(r: BuRun, lv: MiniLevel): number { const have = [...new Set(r.rows.flat().filter((v) => v >= 1 && v <= 6))].sort(); return have.length ? have[int(r, have.length)] : 1 + int(r, buPlan(lv).colors); }

export function startBubble(seed: number, lv: MiniLevel, score = 0, t = 0, often = false, sp: Span = PLAIN): BuRun {
  const r: BuRun = { end: sp.ms || BU_MS, life: sp.life, often, t, score, rows: [], short: 0, now: 0, next: 0, fly: null, ready: t, combo: 0, dropAt: t + buPlan(lv).every + 2_000, dives: 0, shots: 0, jam: null, wait: [], calm: 0, sentAt: -99_999, sent: 0, rng: (seed >>> 0) || 1 };
  for (let i = 0; i < 5; i++) rnd(r); for (let i = 0; i < buPlan(lv).rows; i++) pushRow(r, lv); r.now = deal(r, lv); r.next = deal(r, lv); return r;
}
/** 노을이 졌나: 끝나기 15초 전부터. 긴 판에서는 1분마다 10초씩 더 */
export const isSun = (t: number, end = BU_MS) => t >= end - SUN_MS || (end > BU_MS && t % 60_000 >= 50_000);
const nextSun = (t: number, end: number) => { const last = end - SUN_MS; if (end <= BU_MS) return t < last ? last : Infinity; const m = Math.floor(t / 60_000) * 60_000 + 50_000; const next = t < m ? m : m + 60_000; return t < last ? Math.min(next, last) : Infinity; };
/** 줄이 내려오는 사이: 긴 판은 조금씩, 목숨제는 빠르게 짧아진다 */
const everyOf = (r: BuRun, lv: MiniLevel) => buPlan(lv).every * (r.life ? Math.max(0.32, 1 - r.t / 150_000) : r.end > BU_MS ? Math.max(0.72, 1 - Math.max(0, r.t - 60_000) / 800_000) : 1);
export const multOf = (r: BuRun) => (1 + 0.25 * Math.min(COMBO_MAX - 1, Math.max(0, r.combo - 1))) * (isSun(r.t, r.end) ? 2 : 1) * (r.jam ? 1.5 : 1);
const add = (r: BuRun, n: number) => { const v = Math.round((n * multOf(r)) / 10) * 10; r.score = Math.min(BU_SCORE_MAX, r.score + v); return v; };

/** 겨눌 수 있는 각도 (위가 0, 오른쪽이 +) */
export const AIM_MAX = 1.36;
export const fixAim = (a: number) => Math.max(-AIM_MAX, Math.min(AIM_MAX, Number.isFinite(a) ? a : 0));
/** 이 각도로 쏘면 지나는 길과 붙는 칸 */
export function trace(r: BuRun, aim: number): Omit<Fly, 'at' | 'c'> {
  const a = fixAim(aim); let [x, y] = MOUTH; let dx = Math.sin(a); const dy = -Math.cos(a); const path: [number, number][] = [[x, y]]; let len = 0; const step = 0.8; const near = (D * 0.88) ** 2; const R = D / 2;
  for (let i = 0; i < 2_000; i++) {
    x += dx * step; y += dy * step; len += step;
    if (x < R) { x = 2 * R - x; dx = -dx; path.push([R, y]); } else if (x > BU_W - R) { x = 2 * (BU_W - R) - x; dx = -dx; path.push([BU_W - R, y]); }
    if (y <= R) break; let hit = false; const row = Math.round((y - R) / ROW);
    for (let q = row - 1; q <= row + 1 && !hit; q++) for (let c = 0; c < (r.rows[q]?.length ?? 0); c++) if (r.rows[q][c] && (cellX(r, q, c) - x) ** 2 + (cellY(q) - y) ** 2 < near) { hit = true; break; }
    if (hit) break;
  }
  // 닿은 자리에서 가장 가까운 빈칸 (무엇에든 붙어 있는 칸)
  let best: [number, number] = [0, 0]; let far = Infinity; const mid = Math.max(0, Math.round((y - R) / ROW));
  for (let q = Math.max(0, mid - 1); q <= mid + 1; q++) for (let c = 0; c < cellsIn(r, q); c++) { if (at(r, q, c) || (q > 0 && !around(r, q, c).some(([u, v]) => at(r, u, v)))) continue; const d = (cellX(r, q, c) - x) ** 2 + (cellY(q) - y) ** 2; if (d < far) { far = d; best = [q, c]; } }
  path.push([x, y]); return { path, len, row: best[0], col: best[1] };
}
export const canShoot = (r: BuRun) => !r.fly && r.t >= r.ready && r.t >= 0 && r.t < r.end;
export function shoot(r: BuRun, lv: MiniLevel, aim: number): boolean {
  if (!canShoot(r)) return false; const p = trace(r, aim); r.fly = { ...p, at: r.t, c: r.now }; r.now = r.next; r.shots += 1; r.next = r.often && r.shots % 3 === 1 ? RAINBOW : deal(r, lv); return true;
}
/** 지금 방울과 다음 방울을 바꾼다 */
export function swap(r: BuRun): boolean { if (r.now === r.next || r.now === RAINBOW) return false; [r.now, r.next] = [r.next, r.now]; return true; }
/** 방해가 왔다. 하나 걸리고 하나까지만 줄을 선다 */
export function catchJam(r: BuRun, k: number): boolean { if (r.t > r.end - JAM_LAST_MS || r.wait.length >= 1) return false; r.wait.push(((Math.max(1, Math.round(k)) - 1) % 3 + 1) as Jam); return true; }

/** 이 칸에서 같은 색으로 이어진 덩어리 */
export function groupAt(r: BuRun, row: number, col: number, c = at(r, row, col)): [number, number][] {
  const seen = new Set([`${row},${col}`]); const out: [number, number][] = [[row, col]];
  for (let i = 0; i < out.length; i++) for (const [a, b] of around(r, ...out[i])) { const k = `${a},${b}`; if (!seen.has(k) && at(r, a, b) === c) { seen.add(k); out.push([a, b]); } }
  return out;
}
/** 천장에 이어지지 않은 칸들 */
export function floating(r: BuRun): [number, number][] {
  const seen = new Set<string>(); const q: [number, number][] = []; (r.rows[0] ?? []).forEach((v, c) => { if (v) { seen.add(`0,${c}`); q.push([0, c]); } });
  for (let i = 0; i < q.length; i++) for (const [a, b] of around(r, ...q[i])) { const k = `${a},${b}`; if (!seen.has(k) && at(r, a, b)) { seen.add(k); q.push([a, b]); } }
  return r.rows.flatMap((row, a) => row.flatMap((v, b) => (v && !seen.has(`${a},${b}`) ? [[a, b] as [number, number]] : [])));
}
const take = (r: BuRun, list: [number, number][]): BuCell[] => list.map(([row, col]) => { const c = at(r, row, col); r.rows[row][col] = 0; return { row, col, x: cellX(r, row, col), y: cellY(row), c }; });
const put = (r: BuRun, row: number, col: number, c: number) => { while (r.rows.length <= row) r.rows.push(Array.from({ length: cellsIn(r, r.rows.length) }, () => 0)); r.rows[row][col] = c; };

function land(r: BuRun, lv: MiniLevel, out: BuEvent[], ship: () => void): void {
  const f = r.fly!; r.fly = null; r.ready = r.t + REST_MS; let c = f.c;
  // 무지개 방울: 붙은 곳에서 가장 큰 덩어리의 색이 된다
  if (c === RAINBOW) { let big = 0; c = 1; for (const [a, b] of around(r, f.row, f.col)) { const v = at(r, a, b); if (v < 1 || v > 6) continue; const n = groupAt(r, a, b).length; if (n > big) { big = n; c = v; } } }
  put(r, f.row, f.col, c); const g = groupAt(r, f.row, f.col);
  if (g.length < (f.c === RAINBOW ? 2 : 3)) { r.combo = 0; out.push({ type: 'stick', x: cellX(r, f.row, f.col), y: cellY(f.row) }); trim(r); return; }
  // 터지는 덩어리에 붙은 돌방울도 같이 깨진다
  const stones = new Map<string, [number, number]>(); for (const q of g) for (const s of around(r, ...q)) if (at(r, ...s) === STONE) stones.set(s.join(), s);
  r.combo += 1; const all = [...g, ...stones.values()]; const cells = take(r, all); out.push({ type: 'pop', cells, n: add(r, POINT.pop * all.length + POINT.more * Math.max(0, all.length - 3)), combo: r.combo });
  const loose = floating(r); if (loose.length) out.push({ type: 'fall', cells: take(r, loose), n: add(r, POINT.fall * loose.length), combo: r.combo });
  trim(r); if (r.combo === SEND_COMBO + 1) r.next = RAINBOW;
  if (loose.length >= SEND_FALL || r.combo % SEND_COMBO === 0) ship();
  if (!r.rows.length) { out.push({ type: 'clear', n: add(r, POINT.clear) }); for (let i = 0; i < buPlan(lv).rows; i++) pushRow(r, lv); r.now = r.now === RAINBOW ? RAINBOW : deal(r, lv); r.dropAt = r.t + buPlan(lv).every; ship(); }
  const have = new Set(r.rows.flat()); for (const k of ['now', 'next'] as const) if (r[k] !== RAINBOW && !have.has(r[k])) r[k] = deal(r, lv);
}
/** 줄이 넘치면 개구리가 풍덩: 아래쪽이 씻겨 내려가고 잠깐 쉰다. 점수는 안 깎인다 */
function dive(r: BuRun, out: BuEvent[]): void {
  if (r.rows.length <= FULL_ROWS) return; const n = r.rows.length - 5; r.rows = r.rows.slice(0, 5); trim(r); r.combo = 0; r.dives += 1; r.ready = r.t + DIVE_MS; out.push({ type: 'dive', n });
}
/** 돌방울 셋: 아래쪽 빈칸에 붙는다 */
function stones(r: BuRun): void {
  for (let i = 0; i < 3; i++) { const spots: [number, number][] = []; for (let a = 1; a < FULL_ROWS - 1; a++) for (let b = 0; b < cellsIn(r, a); b++) if (!at(r, a, b) && around(r, a, b).some(([u, v]) => u < a && at(r, u, v))) spots.push([a, b]); if (!spots.length) return; const [a, b] = spots[int(r, spots.length)]; put(r, a, b, STONE); }
}
/** to(ms)까지 돌린다. 일이 생기는 때마다 끊어서 셈하니 박자를 어떻게 나눠도 같다. calm 이면 방해를 안 보낸다 */
export function stepBubble(r: BuRun, lv: MiniLevel, to: number, calm = false): BuEvent[] {
  const out: BuEvent[] = []; const end = Math.min(r.end, to);
  const ship = () => { if (calm || r.t - r.sentAt < SEND_REST_MS || r.t >= r.end - JAM_LAST_MS) return; r.sentAt = r.t; r.sent += 1; out.push({ type: 'send', k: (int(r, 3) + 1) as Jam }); };
  for (let guard = 0; guard < 500; guard++) {
    // 다음에 일어날 일
    const fly = r.fly ? r.fly.at + (r.fly.len / SPEED) * 1000 : Infinity; const row = r.fly ? Infinity : Math.max(r.t, r.dropAt); const free = r.jam ? r.jam.to : Infinity; const jam = !r.jam && r.wait.length && !r.fly ? Math.max(r.t, r.calm) : Infinity; const bell = nextSun(r.t, r.end);
    const t = Math.min(fly, row, free, jam, bell); if (t > end) break; r.t = t;
    if (t === bell) out.push({ type: 'sun', n: t >= r.end - SUN_MS ? 2 : 1 });
    else if (t === fly) { land(r, lv, out, ship); dive(r, out); }
    else if (t === free) { out.push({ type: 'free', k: r.jam!.k }); r.jam = null; r.calm = t + JAM_REST_MS; }
    else if (t === jam) { const k = r.wait.shift()!; r.jam = { k, from: t, to: Math.min(r.end, t + JAM_MS) }; if (k === 1) stones(r); else if (k === 3) pushRow(r, lv); out.push({ type: 'jam', k }); dive(r, out); }
    else { // 한 줄 내려온다. 판이 비어 갈수록 빨리 온다
      pushRow(r, lv); r.dropAt = t + (r.rows.length <= 3 ? 1_200 : r.rows.length <= 5 ? everyOf(r, lv) * 0.7 : everyOf(r, lv)); out.push({ type: 'row', n: 1 }); dive(r, out);
    }
  }
  r.t = Math.max(r.t, end); return out;
}

/** 쏘아 보는 로봇: 시험과 NPC 점수를 맞출 때 쓴다. slip = 헛손질 (0 ~ 1) */
export function botAim(r: BuRun, slip: number, rand: () => number): number {
  let best = 0; let top = -1; const c = r.now;
  for (let i = 0; i <= 44; i++) {
    const a = -1.25 + (2.5 * i) / 44; const f = trace(r, a); let v = -f.row * 0.02 + rand() * 0.2; const near = around(r, f.row, f.col); const hues = c === RAINBOW ? [...new Set(near.map(([x, y]) => at(r, x, y)).filter((q) => q >= 1 && q <= 6))] : [c];
    for (const h of hues) { const g = groupAt({ ...r, rows: r.rows }, f.row, f.col, h); const n = g.length; v = Math.max(v, n >= 3 ? 3 + n + (FULL_ROWS - Math.min(...g.map((q) => q[0]))) * 0.7 : n === 2 ? 1.2 : 0); }
    if (v > top) { top = v; best = a; }
  }
  return fixAim(rand() < slip ? best + (rand() - 0.5) * 0.7 : best);
}

// ═══ NPC ═══ 심판은 NPC 의 방울까지 쏘지 않는다: 로봇으로 재 본 만큼 점수를 조금씩 올린다
/** 90초에 이만큼쯤 (방해 없이) */
export const buNpcTotal = (lv: MiniLevel, n: NpcLevel): number => ({ easy: { easy: 15_000, normal: 22_000, hard: 31_000 }, normal: { easy: 11_500, normal: 17_500, hard: 26_000 }, hard: { easy: 8_500, normal: 13_500, hard: 22_000 } }[lv][n]);
export const BU_NPC_MS = 1_900;
export function buNpcGain(lv: MiniLevel, n: NpcLevel, now: number, jam: number, p: Pick, _seed = 0, end = BU_MS): number {
  const base = buNpcTotal(lv, n) / (BU_MS / BU_NPC_MS) / 1.17; const luck = p.chance(0.3) ? 0 : p.chance(0.12) ? p.num(2.4, 4) : p.num(0.5, 1.6);
  return Math.round((base * (1 + Math.min(0.12, Math.max(0, now - 90_000) / 1_500_000)) * luck * (isSun(now, end) ? 2 : 1) * (jam ? 0.8 : 1)) / 10) * 10;
}
/** 방해를 보내는 사이 */
export const buNpcSend = (n: NpcLevel, p: Pick) => p.int(...({ easy: [22_000, 38_000], normal: [16_000, 30_000], hard: [12_000, 24_000] }[n] as [number, number]));
