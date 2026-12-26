// NPC 정원사: 심판이 0.5초마다 「앞으로 1초쯤 걸을 길」을 시각까지 적어서 미리 알린다. 폰은 그 길을 그대로 따라 그리기만 한다.
// 그래서 NPC 는 어느 폰에서나 똑같은 곳에 있다. 길은 「이 칸에 언제 꽃잎이 오나」를 다 따져서 살 수 있는 것만 고른다 (쉬운 NPC 는 가끔 깜빡한다).
import type { NpcLevel } from '../types';
import { CELLS, DX, DY, LOOT, at, hash, inside, xOf, yOf } from './field';
import { FUSE, LETHAL, budCell, budId, copyWorld, flow, jarTime, lootAt, petals, type Bud, type Env, type World } from './world';

/** 길의 한 점: 시각 t 에 칸 c 의 가운데 */
export interface Step { c: number; t: number }
export const packPlan = (p: Step[]): string => p.map((s) => `${s.c.toString(36)}.${Math.round(s.t).toString(36)}`).join('_');
export function unpackPlan(s: string | undefined): Step[] { const l = (s ?? '').split('_').map((q) => { const [c, t] = q.split('.').map((v) => parseInt(v, 36)); return { c, t }; }); return l.every((q) => Number.isFinite(q.c) && Number.isFinite(q.t)) ? l : []; }
export interface Spot { x: number; y: number; d: number; go: boolean }
/** 시각 T 에 있는 곳. 길이 끝났으면 마지막 칸에 서 있다 */
export function planAt(p: Step[], T: number): Spot {
  if (!p.length) return { x: 0, y: 0, d: 2, go: false }; let i = 0; while (i + 1 < p.length && p[i + 1].t <= T) i++; const a = p[i]; const b = p[i + 1]; const face = (u: Step, v: Step) => (xOf(v.c) > xOf(u.c) ? 1 : xOf(v.c) < xOf(u.c) ? 3 : yOf(v.c) < yOf(u.c) ? 0 : 2);
  if (!b || T <= a.t || b.c === a.c) { let d = 2; for (let j = i; j > 0; j--) if (p[j].c !== p[j - 1].c) { d = face(p[j - 1], p[j]); break; } return { x: xOf(a.c), y: yOf(a.c), d, go: false }; }
  const q = (T - a.t) / Math.max(1, b.t - a.t); return { x: xOf(a.c) + (xOf(b.c) - xOf(a.c)) * q, y: yOf(a.c) + (yOf(b.c) - yOf(a.c)) * q, d: face(a, b), go: true };
}
export const planCell = (p: Step[], T: number): number => { const s = planAt(p, T); return at(Math.round(s.x), Math.round(s.y)); };
/** 지나간 점은 하나만 남긴다 */
export function trimPlan(p: Step[], T: number): Step[] { let i = 0; while (i + 1 < p.length && p[i + 1].t <= T) i++; return p.slice(Math.max(0, i - 1)); }

// ═══ NPC 솜씨를 바꾸고 싶으면 여기만 ═══ speed 걸음 배수 · notice 남의 꽃망울을 알아채는 데 걸리는 시간 · slip 깜빡하고 위험하게 심는 비율 · fight 사람을 노리는 마음 · plant 심을 만한 곳에서 심는 비율 · edge 꽃잎에서 띄우는 여유(ms)
const SKILL: Record<NpcLevel, { speed: number; notice: number; slip: number; fight: number; plant: number; edge: number }> = {
  easy: { speed: 0.68, notice: 900, slip: 0.08, fight: 0.7, plant: 0.4, edge: 0 },
  normal: { speed: 0.84, notice: 300, slip: 0.01, fight: 2.4, plant: 0.75, edge: 40 },
  hard: { speed: 0.96, notice: 150, slip: 0, fight: 4, plant: 0.97, edge: 20 },
};
export const botSpeed = (lv: NpcLevel): number => SKILL[lv].speed;
/** 이 시각까지의 길은 이미 알렸으니 안 바꾼다 · 이만큼 앞까지 적어 둔다 */
const LOCK = 420; const AHEAD = 1_250; const SLOTS = 16;

export interface Mind { seat: string; n: number; level: NpcLevel; /** 한 칸 가는 데 걸리는 ms */ pace: number; buds: number; reach: number; field: boolean; foes: number[]; seed: number }
/** 심으면 꽃잎이 갈 칸 */
export function spread(grid: string, c: number, r: number): number[] { const x = xOf(c); const y = yOf(c); const out = [c]; for (let d = 0; d < 4; d++) for (let i = 1; i <= r; i++) { const nx = x + DX[d] * i; const ny = y + DY[d] * i; if (!inside(nx, ny) || grid[at(nx, ny)] === '#') break; out.push(at(nx, ny)); if (grid[at(nx, ny)] === 'b') break; } return out; }

/** 칸마다 위험한 때 [처음, 끝] */
type Danger = [number, number][][];
function forecast(w0: World, T: number, env: Env, edge: number): { danger: Danger; grid: string } {
  const w = copyWorld(w0); flow(w, T + FUSE + 1_200, env, 1e9); const danger: Danger = Array.from({ length: CELLS }, () => []);
  for (const b of w.buds) if (b.x !== undefined && b.x + LETHAL > T) for (const c of petals(b)) danger[c].push([b.x - 60 - edge, b.x + LETHAL + 60 + edge]);
  if (env.close !== null) for (let c = 0; c < CELLS; c++) { const j = jarTime(c, env); if (j < T + 6_000) danger[c].push([j - 250 - edge, Infinity]); } return { danger, grid: w.grid };
}
const NEXT: number[][] = Array.from({ length: CELLS }, (_, c) => [0, 1, 2, 3].flatMap((d) => { const x = xOf(c) + DX[d]; const y = yOf(c) + DY[d]; return inside(x, y) ? [at(x, y)] : []; }));

/** 살아남을 수 있는 (칸, 때) 만 남긴 지도 위에서 갈 수 있는 곳 */
interface Map2 { first: Int16Array; from: Int16Array[]; alive: Uint8Array[] }
function reachable(w: World, s: number, ts: number, pace: number, danger: Danger): Map2 {
  const wall = new Uint8Array(CELLS); for (let c = 0; c < CELLS; c++) if (w.grid[c] !== '.') wall[c] = 1; for (const b of w.buds) if (b.x === undefined) { wall[budCell(b, ts)] = 1; if (b.k) wall[budCell(b, ts + 1_000)] = 1; } const stuck = wall[s] === 1;
  const ok = (c: number, k: number) => { const a = ts + (k - 0.5) * pace; const b = a + pace; return !danger[c].some(([p, q]) => a < q && b > p); }; const enter = (c: number, from: number) => (c === from ? true : wall[c] === 0 && !(stuck && c === s));
  const alive: Uint8Array[] = Array.from({ length: SLOTS + 1 }, () => new Uint8Array(CELLS)); for (let c = 0; c < CELLS; c++) if ((!wall[c] || c === s) && ok(c, SLOTS)) alive[SLOTS][c] = 1;
  for (let k = SLOTS - 1; k >= 0; k--) for (let c = 0; c < CELLS; c++) if ((!wall[c] || c === s) && (k === 0 || ok(c, k)) && (alive[k + 1][c] || NEXT[c].some((n) => enter(n, c) && alive[k + 1][n]))) alive[k][c] = 1;
  const first = new Int16Array(CELLS).fill(-1); const from: Int16Array[] = Array.from({ length: SLOTS + 1 }, () => new Int16Array(CELLS).fill(-1)); if (!alive[0][s]) return { first, from, alive }; let edge = [s]; first[s] = 0; from[0][s] = s;
  for (let k = 0; k < SLOTS; k++) { const next: number[] = []; for (const c of edge) for (const n of [c, ...NEXT[c]]) if (enter(n, c) && alive[k + 1][n] && from[k + 1][n] < 0) { from[k + 1][n] = c; next.push(n); if (first[n] < 0) first[n] = k + 1; } edge = next; } return { first, from, alive };
}

/** c 에 심고 나서 숨을 곳이 있나 (꽃잎이 안 가는 칸까지 걸어갈 수 있나) */
function hideable(w: World, c: number, r: number): boolean { const hot = new Set(spread(w.grid, c, r)); const seen = new Set([c]); let edge = [c]; for (let k = 0; k < 9 && edge.length; k++) { const next: number[] = []; for (const q of edge) for (const n of NEXT[q]) if (!seen.has(n) && w.grid[n] === '.') { if (!hot.has(n)) return true; seen.add(n); next.push(n); } edge = next; } return false; }

/** 다음 길을 정한다. bud 가 있으면 그 칸에서 심는다 (길의 앞부분은 그대로 둔다) */
export function think(m: Mind, plan0: Step[], T: number, w0: World, env: Env): { plan: Step[]; bud: Bud | null } {
  const K = SKILL[m.level]; const plan = trimPlan(plan0, T); let i = plan.findIndex((p) => p.t >= T + LOCK); if (i < 0) { plan.push({ c: plan[plan.length - 1].c, t: Math.round(T + LOCK) }); i = plan.length - 1; } const head = plan.slice(0, i + 1); const { c: s, t: ts } = head[i];
  // 아직 못 알아챈 꽃망울은 없는 것으로 친다
  const w: World = { ...w0, buds: w0.buds.filter((b) => b.by === m.seat || b.x !== undefined || T - b.at >= K.notice) }; const luck = (k: number) => hash(m.seed, m.n, Math.round(ts / 100), k);
  let f = forecast(w, T, env, K.edge); let map = reachable(w, s, ts, m.pace, f.danger); const cap = m.buds - w.buds.filter((b) => b.by === m.seat && (b.x === undefined ? b.at + FUSE > ts : false)).length;
  const worth = (c: number): number => { const l = spread(f.grid, c, m.reach); let v = 0; let n = 0; for (const q of l) { if (f.grid[q] === 'b') n++; else if (m.field && w.paint[q] !== String(m.n)) v += 0.55; } v += Math.min(3, n) * (m.field ? 1.6 : 2.2); for (const e of m.foes) if (l.includes(e)) v += m.field ? 0.4 : K.fight; return v; };
  const free = !w.buds.some((b) => b.x === undefined && budCell(b, ts) === s); let bud: Bud | null = null; const here = worth(s); let bad = -1; const fine = new Map<number, boolean>(); const plantable = (c: number) => { let v = fine.get(c); if (v === undefined) { v = c !== bad && hideable(w, c, m.reach); fine.set(c, v); } return v; };
  const score = (c: number, k: number): number => {
    let v = -k * 0.42 + hash(m.seed, m.n, Math.round(ts / 3_000), c) * 0.8; const l = lootAt(w, c, ts); if (l) v += LOOT[l as keyof typeof LOOT].w > 15 ? 6.5 : 5; const u = worth(c); if (u >= 1.5 && plantable(c)) v += u * (cap > 0 ? 1 : 0.45); const j = jarTime(c, env); if (j < ts + 9_000) v -= 7 - (j - ts) / 1_800;
    if (!m.field && m.foes.length) { const d = Math.min(...m.foes.map((e) => Math.abs(xOf(e) - xOf(c)) + Math.abs(yOf(e) - yOf(c)))); v -= Math.min(12, d) * 0.11 * K.fight; } if (env.close !== null && ts > env.close - 6_000) v -= (Math.abs(xOf(c) - 5) + Math.abs(yOf(c) - 6)) * 0.5; return v;
  };
  const best = (): [number, number] => { let b = s; let v = -1e9; for (let c = 0; c < CELLS; c++) if (map.first[c] >= 0) { const q = score(c, map.first[c]); if (q > v) { v = q; b = c; } } return [b, v]; };
  let [goal, gain] = best();
  if (free && cap > 0 && here >= 1.5 && here >= gain - 1.2 && luck(1) < K.plant) {
    const add: Bud = { id: budId(m.seat, ts), by: m.seat, c: s, at: Math.round(ts), r: m.reach }; const w2: World = { ...w, buds: [...w.buds, add] }; const f2 = forecast(w2, T, env, K.edge); const m2 = reachable(w2, s, ts, m.pace, f2.danger);
    if (m2.first[s] >= 0 || luck(2) < K.slip) { bud = add; f = f2; if (m2.first[s] >= 0) { map = m2; } } bad = s; fine.delete(s); [goal, gain] = best();
  }
  // 고른 칸까지의 길을 되짚고, 짧으면 살 수 있는 칸에서 기다린다
  const need = Math.min(SLOTS, Math.max(1, Math.ceil((T + AHEAD - ts) / m.pace))); const path: number[] = [];
  if (map.first[s] >= 0) { let k = map.first[goal]; let c = goal; while (k > 0) { path.unshift(c); c = map.from[k][c]; k--; } c = path[path.length - 1] ?? s; for (k = path.length; k < need; k++) { const stay = map.alive[k + 1][c] === 1; const n = stay ? c : NEXT[c].find((q) => map.alive[k + 1][q] && w.grid[q] === '.' && !w.buds.some((b) => b.x === undefined && budCell(b, ts) === q)); if (n === undefined) break; path.push(n); c = n; } }
  return { plan: [...head, ...path.slice(0, need).map((c, k) => ({ c, t: Math.round(ts + (k + 1) * m.pace) }))], bud };
}
