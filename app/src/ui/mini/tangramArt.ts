// 🧩 칠교 겨루기 그림: 한지 위의 그림자 · 옻칠한 나무 조각 일곱 · 바구니. 모두 코드로 직접 그린다.
import { SEVEN, tileBits, type Pic7, type Tile } from '../../engine/mini/tangram';
import { edgesOf, sizeOf, turned, type Bit, type Cut } from '../../engine/mini/patch';

type G = CanvasRenderingContext2D;
type P = [number, number];
/** 조각 색: [밝은, 바탕, 어두운] */
export const PAINT: [string, string, string][] = [['#ff8a7a', '#e0483a', '#8a1d14'], ['#6db9f7', '#2a7fd4', '#12457e'], ['#ffe27a', '#f0b429', '#93640a'], ['#8fe0a0', '#36a853', '#17602b'], ['#d3a8ff', '#8e5bd6', '#4b2689'], ['#ffb776', '#f07f22', '#92440a'], ['#8ff0ea', '#23aaa6', '#0d5e5c']];

const cache = new Map<string, P[]>();
/** 세모 칸들의 바깥 둘레를 한 줄로 잇고, 곧은 곳의 점은 뺀다 */
export function outline(bits: readonly Bit[]): P[] {
  const next = new Map<string, P>(); const key = (x: number, y: number) => `${x},${y}`; const edges = edgesOf(bits); for (const [a, b, c, d] of edges) next.set(key(a, b), [c, d]); const from: P = [edges[0][0], edges[0][1]]; const all: P[] = [from]; for (let q = next.get(key(...from)); q && key(...q) !== key(...from) && all.length < 99; q = next.get(key(...q))) all.push(q);
  return all.filter(([x, y], i) => { const [a, b] = all[(i + all.length - 1) % all.length]; const [c, d] = all[(i + 1) % all.length]; return Math.abs((x - a) * (d - y) - (y - b) * (c - x)) > 1e-6; });
}
const shapeOf = (cut: Cut, rot: number, flip: boolean) => { const k = `${cut}${((rot % 4) + 4) % 4}${flip}`; let v = cache.get(k); if (!v) { v = outline(turned(cut, rot, flip)); cache.set(k, v); } return v; };

export interface TanLay {
  wide: boolean;
  /** 그림자 가운데 (화면) · 한 칸 크기 · 통째로 돌린 만큼 · 그림자 가운데 (칸) */
  cx: number; cy: number; u: number; a: number; mx: number; my: number;
  /** 바구니에서의 한 칸 크기 · 조각마다 자리의 가운데 */
  ts: number; slots: P[]; board: [number, number, number, number]; tray: [number, number, number, number];
}
const spin = (x: number, y: number, a: number): P => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
/** 칸 → 화면 */
export const toScreen = (l: TanLay, x: number, y: number): P => { const [a, b] = spin(x - l.mx, y - l.my, l.a); return [l.cx + a * l.u, l.cy + b * l.u]; };
/** 화면 → 칸 */
export const toCell = (l: TanLay, x: number, y: number): P => { const [a, b] = spin((x - l.cx) / l.u, (y - l.cy) / l.u, -l.a); return [a + l.mx, b + l.my]; };

/** 세로 화면은 위가 그림자 · 아래가 바구니, 가로는 양옆 */
export function layTan(w: number, h: number, q: Pic7): TanLay {
  const wide = w > h * 1.15; const n = q.lock.filter((x) => !x).length; const rows = wide ? Math.ceil(n / 2) : n > 4 ? 2 : 1; const cols = Math.ceil(n / rows); const th = Math.min(h * (rows > 1 ? 0.42 : 0.3), rows * 118);
  const board: TanLay['board'] = wide ? [6, 6, w * 0.6 - 9, h - 12] : [6, 6, w - 12, h - th - 18]; const tray: TanLay['tray'] = wide ? [w * 0.6 + 3, 6, w * 0.4 - 9, h - 12] : [6, h - th - 6, w - 12, th];
  const a = ((q.shade.turn ?? 0) * Math.PI) / 4; const real = outlinePts(q.goal).map(([x, y]) => spin(x, y, a));
  const x0 = Math.min(...real.map((p) => p[0])); const x1 = Math.max(...real.map((p) => p[0])); const y0 = Math.min(...real.map((p) => p[1])); const y1 = Math.max(...real.map((p) => p[1])); const u = Math.min((board[2] - 26) / (x1 - x0), (board[3] - 26) / (y1 - y0), Math.min(board[2], board[3]) / 3.6);
  const [mx, my] = spin((x0 + x1) / 2, (y0 + y1) / 2, -a); const cw = tray[2] / cols; const ch = tray[3] / rows; const big = a % (Math.PI / 2) > 0.1 ? 2.95 : 2.2; const ts = Math.min(u, (cw - 8) / big, (ch - 10) / big);
  let k = 0; const slots = q.lock.map((x): P => { if (x) return [0, 0]; const i = k++; const r = Math.floor(i / cols); const m = r === rows - 1 ? n - cols * (rows - 1) : cols; return [tray[0] + tray[2] / 2 + (i % cols - (m - 1) / 2) * cw, tray[1] + (r + 0.5) * ch]; });
  return { wide, cx: board[0] + board[2] / 2, cy: board[1] + board[3] / 2, u, a, mx, my, ts, slots, board, tray };
}
const outlinePts = (bits: readonly Bit[]): P[] => edgesOf(bits).map(([x, y]) => [x, y]);

/** 조각 하나를 (cx, cy) 가운데에 */
export function drawTile(g: G, i: number, rot: number, flip: boolean, cx: number, cy: number, u: number, a: number, o: { lift?: number; dim?: boolean; glow?: boolean } = {}): void {
  const pts = shapeOf(SEVEN[i], rot, flip); const { w, h } = sizeOf(turned(SEVEN[i], rot, flip)); const [light, base, dark] = PAINT[i]; const path = () => { g.beginPath(); pts.forEach(([x, y]) => g.lineTo((x - w / 2) * u, (y - h / 2) * u)); g.closePath(); };
  g.save(); g.translate(cx, cy); g.rotate(a); g.lineJoin = 'round'; if (o.lift) { g.save(); g.rotate(-a); g.translate(0, o.lift); g.rotate(a); path(); g.fillStyle = 'rgba(40,20,5,.32)'; g.fill(); g.restore(); }
  if (o.glow) { path(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(5, u * 0.16); g.stroke(); }
  const c = g.createLinearGradient(-u, -u, u, u); c.addColorStop(0, light); c.addColorStop(0.45, base); c.addColorStop(1, base); path(); g.fillStyle = c; g.fill(); g.save(); g.clip();
  // 나뭇결
  g.strokeStyle = 'rgba(60,20,0,.13)'; g.lineWidth = Math.max(1, u * 0.025); for (let k = -6; k < 7; k++) { g.beginPath(); g.moveTo(-2 * u, k * u * 0.24); g.quadraticCurveTo(0, k * u * 0.24 + u * 0.1 * Math.sin(k * 2.1 + i), 2 * u, k * u * 0.24 + u * 0.04); g.stroke(); }
  path(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = Math.max(3, u * 0.15); g.stroke(); g.restore(); path(); g.strokeStyle = dark; g.lineWidth = Math.max(1.5, u * 0.045); g.stroke(); if (o.dim) { path(); g.fillStyle = 'rgba(60,40,20,.28)'; g.fill(); }
  g.restore();
}
/** 판에 놓인 조각의 가운데 (화면) */
export function atBoard(l: TanLay, t: { rot: number; flip: boolean }, i: number, x: number, y: number): P { const { w, h } = sizeOf(turned(SEVEN[i], t.rot, t.flip)); return toScreen(l, x + w / 2, y + h / 2); }

const round = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
/** 바닥: 한지 판과 대바구니 */
export function drawRoom(g: G, w: number, h: number, l: TanLay): void {
  g.fillStyle = '#6b3f1d'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 2; for (let y = 14; y < h; y += 26) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 5, w * 0.6, y - 5, w, y + 2); g.stroke(); }
  const [x, y, W, H] = l.board; round(g, x, y, W, H, 16); g.fillStyle = '#f7ecd2'; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(150,110,60,.13)'; g.lineWidth = 1; for (let i = 0; i < 40; i++) { const a = (i * 137) % W; const b = (i * 89) % H; g.beginPath(); g.moveTo(x + a, y + b); g.quadraticCurveTo(x + a + 14, y + b + ((i % 5) - 2) * 4, x + a + 30, y + b + ((i % 7) - 3) * 3); g.stroke(); } g.restore(); round(g, x, y, W, H, 16); g.strokeStyle = '#3d220d'; g.lineWidth = 3; g.stroke();
  const [a, b, A, B] = l.tray; round(g, a, b, A, B, 16); g.fillStyle = '#c99a5b'; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(120,75,30,.2)'; for (let r = 0; r * 12 < B; r++) for (let c = 0; c * 24 < A + 24; c++) g.fillRect(a + c * 24 - (r % 2) * 12, b + r * 12, 12, 11); g.restore(); round(g, a, b, A, B, 16); g.strokeStyle = '#7a4c1e'; g.lineWidth = 4; g.stroke();
}
/** 채울 그림자 */
export function drawShade(g: G, l: TanLay, q: Pic7, hot: number): void {
  g.save(); g.translate(l.cx, l.cy); g.rotate(l.a); g.beginPath(); const C = [[0, 0], [1, 0], [1, 1], [0, 1]]; const put = (x: number, y: number, f: 'm' | 'l') => (f === 'm' ? g.moveTo((x - l.mx) * l.u, (y - l.my) * l.u) : g.lineTo((x - l.mx) * l.u, (y - l.my) * l.u));
  for (const [x, y, k] of q.goal) { const a = C[k]; const z = C[(k + 1) % 4]; put(x + a[0], y + a[1], 'm'); put(x + z[0], y + z[1], 'l'); put(x + 0.5, y + 0.5, 'l'); g.closePath(); } g.fillStyle = '#4a3a30'; g.fill(); g.strokeStyle = '#4a3a30'; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); for (const [a, b, c, d] of edgesOf(q.goal)) { put(a, b, 'm'); put(c, d, 'l'); } g.lineCap = 'round'; g.strokeStyle = hot > 0 ? `rgba(255,212,59,${0.5 + hot * 0.5})` : 'rgba(30,18,10,.8)'; g.lineWidth = hot > 0 ? 3 + hot * 4 : 2.5; g.stroke(); g.restore();
}
/** 어느 조각을 눌렀나: 바구니의 것은 넉넉하게, 판 위의 것은 그 모양 안 */
export function tileAt(l: TanLay, ts: readonly Tile[], x: number, y: number): number {
  let best = -1; let near = Math.max(30, l.ts * 1.25); ts.forEach((t, i) => { if (t.at || t.lock) return; const [a, b] = l.slots[i]; const d = Math.hypot(a - x, b - y); if (d < near) { near = d; best = i; } }); if (best >= 0) return best;
  const [cx, cy] = toCell(l, x, y); const fx = Math.floor(cx); const fy = Math.floor(cy); const u = cx - fx - 0.5; const v = cy - fy - 0.5; const k = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : v > 0 ? 2 : 0; return ts.findIndex((t, i) => !!t.at && tileBits(ts, i).some(([a, b, c]) => a + t.at!.x === fx && b + t.at!.y === fy && c === k));
}
