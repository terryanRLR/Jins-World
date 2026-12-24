// 🐸 방울방울 개구리 그림: 물속 연못 · 연잎 천장 · 무늬 방울 · 돌방울 · 개구리. 모두 코드로 처음부터 그린다.
// 방울은 색마다 무늬가 달라서 색을 가리기 어려운 사람도 구별할 수 있다.
import { BU_H, BU_W, COLS, D, FULL_ROWS, LINE_Y, MOUTH, RAINBOW, STONE, SPEED, cellX, cellY, trace, buPlan, type BuCell, type BuRun } from '../../engine/mini/bubble';
import type { MiniLevel } from '../../engine/miniMath';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export interface Frame { k: number; ox: number; oy: number; w: number; h: number }
export function frameBu(w: number, h: number): Frame { const k = Math.max(0.1, Math.min(w / (BU_W + 3), h / (BU_H + 4))); return { k, ox: (w - BU_W * k) / 2, oy: (h - (BU_H + 4) * k) / 2 + 4 * k, w, h }; }
export const X = (f: Frame, x: number) => f.ox + x * f.k;
export const Y = (f: Frame, y: number) => f.oy + y * f.k;
/** 밝은 색 · 짙은 색 (0 은 안 쓴다) */
export const HUES: [string, string][] = [['#fff', '#ccc'], ['#ff7b86', '#d6283b'], ['#ffe26b', '#e8a800'], ['#86e08a', '#2b9a3c'], ['#7cc4ff', '#1f72d0'], ['#cf9bff', '#7a3fd0'], ['#ffb877', '#e0660f']];

/** 방울 속 무늬: 하트 · 별 · 잎 · 물방울 · 네모꽃 · 고리 */
function mark(g: G, c: number, r: number): void {
  g.beginPath();
  if (c === 1) { g.moveTo(0, r * 0.42); g.bezierCurveTo(-r * 0.75, -r * 0.05, -r * 0.4, -r * 0.58, 0, -r * 0.2); g.bezierCurveTo(r * 0.4, -r * 0.58, r * 0.75, -r * 0.05, 0, r * 0.42); g.fill(); }
  else if (c === 2) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const z = i % 2 ? r * 0.23 : r * 0.52; g.lineTo(Math.cos(a) * z, Math.sin(a) * z); } g.closePath(); g.fill(); }
  else if (c === 3) { for (const a of [0, 1, 2]) { const q = -Math.PI / 2 + (a * TAU) / 3; g.moveTo(Math.cos(q) * r * 0.27 + r * 0.24, Math.sin(q) * r * 0.27); g.arc(Math.cos(q) * r * 0.27, Math.sin(q) * r * 0.27, r * 0.24, 0, TAU); } g.fill(); }
  else if (c === 4) { g.moveTo(0, -r * 0.52); g.bezierCurveTo(r * 0.15, -r * 0.2, r * 0.38, 0, r * 0.38, r * 0.16); g.arc(0, r * 0.16, r * 0.38, 0, Math.PI); g.bezierCurveTo(-r * 0.38, 0, -r * 0.15, -r * 0.2, 0, -r * 0.52); g.fill(); }
  else if (c === 5) { g.moveTo(0, -r * 0.5); g.lineTo(r * 0.42, 0); g.lineTo(0, r * 0.5); g.lineTo(-r * 0.42, 0); g.closePath(); g.fill(); }
  else if (c === 6) { g.lineWidth = r * 0.2; g.arc(0, 0, r * 0.34, 0, TAU); g.stroke(); }
}
export function drawBubble(g: G, x: number, y: number, r: number, c: number, t = 0): void {
  if (r <= 0) return; g.save(); g.translate(x, y);
  if (c === STONE) {
    g.fillStyle = '#5c636b'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const z = r * (0.9 + 0.1 * hash(i + 4)); g.lineTo(Math.cos(a) * z, Math.sin(a) * z); } g.closePath(); g.fill(); g.fillStyle = '#868e96'; g.beginPath(); g.arc(-r * 0.12, -r * 0.16, r * 0.68, 0, TAU); g.fill();
    g.strokeStyle = '#495057'; g.lineWidth = r * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 0.3, -r * 0.4); g.lineTo(-r * 0.02, -r * 0.05); g.lineTo(-r * 0.2, r * 0.28); g.moveTo(-r * 0.02, -r * 0.05); g.lineTo(r * 0.32, r * 0.05); g.stroke(); g.restore(); return;
  }
  const [a, b] = c === RAINBOW ? ['#ffffff', '#ff9ecb'] : HUES[c] ?? HUES[0]; const q = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.28, a); q.addColorStop(1, b);
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, r * 0.96, 0, TAU); g.fill();
  if (c === RAINBOW) { for (let i = 0; i < 6; i++) { g.strokeStyle = HUES[1 + i][0]; g.lineWidth = r * 0.26; g.beginPath(); g.arc(0, 0, r * 0.66, t / 500 + (i / 6) * TAU, t / 500 + ((i + 1) / 6) * TAU); g.stroke(); } g.fillStyle = '#fff'; mark(g, 2, r * 0.9); }
  else { g.fillStyle = g.strokeStyle = 'rgba(255,255,255,.88)'; g.save(); g.translate(0, r * 0.06); mark(g, c, r); g.restore(); }
  g.strokeStyle = 'rgba(8,40,60,.35)'; g.lineWidth = Math.max(1, r * 0.09); g.beginPath(); g.arc(0, 0, r * 0.94, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(-r * 0.42, -r * 0.5, r * 0.22, r * 0.13, -0.7, 0, TAU); g.fill(); g.restore();
}

/** 떨어지는 방울 하나 */
export interface Loose { x: number; y: number; vx: number; vy: number; c: number; age: number }
export const loosen = (list: BuCell[]): Loose[] => list.map((q, i) => ({ x: q.x, y: q.y, vx: (hash(i * 7 + q.x) - 0.5) * 34, vy: -14 - hash(i + q.y) * 26, c: q.c, age: -i * 14 }));

function pond(g: G, f: Frame, t: number, sun: boolean, full: boolean): void {
  const { w, h, k } = f; const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, sun ? '#ffcf7a' : '#4fc3d9'); c.addColorStop(0.5, sun ? '#e88a5a' : '#1f8bb0'); c.addColorStop(1, sun ? '#8a3d5e' : '#0f4f78'); g.fillStyle = c; g.fillRect(-12, -12, w + 24, h + 24);
  // 물에 드는 볕
  g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 4; i++) { const x = w * (0.08 + i * 0.27) + (full ? Math.sin(t / 2600 + i) * 14 : 0); g.beginPath(); g.moveTo(x, -10); g.lineTo(x + w * 0.09, -10); g.lineTo(x - w * 0.04, h); g.lineTo(x - w * 0.2, h); g.closePath(); g.fill(); }
  // 물풀
  g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i + 0.4 + hash(i) * 0.4) * (w / 9); const z = h * (0.1 + hash(i + 9) * 0.13); const s = full ? Math.sin(t / 900 + i * 1.7) * 7 : 0; g.strokeStyle = i % 2 ? 'rgba(20,110,80,.55)' : 'rgba(40,150,95,.45)'; g.lineWidth = Math.max(3, k * 1.7); g.beginPath(); g.moveTo(x, h + 6); g.quadraticCurveTo(x - s, h - z * 0.5, x + s, h - z); g.stroke(); }
  for (let i = 0; i < 10; i++) { const y = full ? h - ((t / (26 + hash(i) * 22) + hash(i + 3) * h) % (h + 30)) : hash(i + 3) * h; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.2; g.beginPath(); g.arc(hash(i + 20) * w, y, 2 + hash(i + 40) * 4, 0, TAU); g.stroke(); }
  // 판
  g.fillStyle = 'rgba(6,42,66,.42)'; g.fillRect(X(f, -0.6), Y(f, -3), (BU_W + 1.2) * k, (BU_H + 3) * k); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(X(f, -1.4), Y(f, -3), 0.8 * k, (BU_H + 3) * k); g.fillRect(X(f, BU_W + 0.6), Y(f, -3), 0.8 * k, (BU_H + 3) * k);
}
/** 연잎 천장 */
function lily(g: G, f: Frame): void {
  const { k } = f; for (let i = 0; i < 5; i++) { const x = X(f, 8 + i * 16); g.fillStyle = i % 2 ? '#2f9e58' : '#3fb46a'; g.beginPath(); g.ellipse(x, Y(f, -2.6), 9.6 * k, 2.7 * k, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.35 * k; g.beginPath(); g.moveTo(x - 7 * k, Y(f, -2.8)); g.lineTo(x + 7 * k, Y(f, -2.8)); g.stroke(); }
}
export function drawFrog(g: G, f: Frame, aim: number, t: number, o: { shot: number; dive: number; color: string; happy: boolean }): void {
  const { k } = f; const x = X(f, MOUTH[0]); const y = Y(f, MOUTH[1] + 6) + (o.dive >= 0 ? Math.sin(Math.min(1, o.dive) * Math.PI) * 14 * k : 0); const q = o.shot < 200 ? Math.sin((o.shot / 200) * Math.PI) : 0; g.save(); g.translate(x, y);
  // 연잎 방석
  g.fillStyle = '#237a45'; g.beginPath(); g.ellipse(0, 5.4 * k, 14 * k, 2.6 * k, 0, 0, TAU); g.fill();
  g.scale(1 + q * 0.12, 1 - q * 0.12); const skin = g.createLinearGradient(0, -7 * k, 0, 6 * k); skin.addColorStop(0, '#a4e35f'); skin.addColorStop(1, '#4ba52f'); g.fillStyle = '#3f8f28'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 8 * k, 4 * k, 3.4 * k, 2.2 * k, s * 0.3, 0, TAU); g.fill(); }
  g.fillStyle = skin; g.beginPath(); g.ellipse(0, 1.2 * k, 8.6 * k, 5.6 * k, 0, 0, TAU); g.fill(); g.fillStyle = '#eaf8c4'; g.beginPath(); g.ellipse(0, 3.4 * k, 5.4 * k, 3 * k, 0, 0, TAU); g.fill();
  // 스카프는 내 색
  g.strokeStyle = o.color; g.lineWidth = 1.5 * k; g.lineCap = 'round'; g.beginPath(); g.arc(0, -1.6 * k, 6.9 * k, 0.32, Math.PI - 0.32); g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = '#7dcb45'; g.beginPath(); g.arc(s * 4.6 * k, -3.9 * k, 2.8 * k, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 4.6 * k, -4.1 * k, 2.05 * k, 0, TAU); g.fill();
    if (t % 3_400 < 130 || q > 0.6) { g.strokeStyle = '#25400f'; g.lineWidth = 0.6 * k; g.beginPath(); g.moveTo(s * 4.6 * k - 1.5 * k, -4 * k); g.lineTo(s * 4.6 * k + 1.5 * k, -4 * k); g.stroke(); } else { g.fillStyle = '#25400f'; g.beginPath(); g.arc(s * 4.6 * k + Math.sin(aim) * 0.9 * k, -4.1 * k - Math.cos(aim) * 0.7 * k, 1.05 * k, 0, TAU); g.fill(); } }
  g.fillStyle = 'rgba(255,110,110,.45)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 6 * k, 0.4 * k, 1.1 * k, 0, TAU); g.fill(); } g.strokeStyle = '#25400f'; g.lineWidth = 0.55 * k; g.beginPath(); if (o.happy) { g.fillStyle = '#c94c4c'; g.arc(0, 0.2 * k, 2.3 * k, 0, Math.PI); g.closePath(); g.fill(); } else { g.arc(0, -0.8 * k, 2.6 * k, 0.35, Math.PI - 0.35); } g.stroke(); g.restore();
}

export interface BuView { slide: number; aim: number; clock: number; aiming: boolean; loose: Loose[]; shotAt: number; diveAt: number; popAt: number }
/** 겨냥 줄: 점을 이어 찍고 붙을 자리에 흐린 방울 */
function guide(g: G, f: Frame, r: BuRun, lv: MiniLevel, v: BuView): void {
  const p = trace(r, v.aim); const max = buPlan(lv).guide; const { k } = f; g.fillStyle = 'rgba(255,255,255,.85)'; let gone = 0; const run = (v.clock / 60) % 5;
  for (let i = 1; i < p.path.length; i++) { const [a, b] = p.path[i - 1]; const [c, d] = p.path[i]; const L = Math.hypot(c - a, d - b) || 1e-6; for (let s = 5 - ((gone - run + 5_000) % 5); s < L; s += 5) { const z = gone + s; if (z < 8) continue; if (z > max || z > p.len - 3) break; g.globalAlpha = max > 500 ? 0.85 : Math.max(0.12, 1 - z / max); g.beginPath(); g.arc(X(f, a + ((c - a) * s) / L), Y(f, b + ((d - b) * s) / L), 0.75 * k, 0, TAU); g.fill(); } gone += L; }
  if (p.len <= max) { g.globalAlpha = 0.3; drawBubble(g, X(f, cellX(r, p.row, p.col)), Y(f, cellY(p.row)), (D / 2) * k, r.now, v.clock); } g.globalAlpha = 1;
}
export function drawPond(g: G, f: Frame, r: BuRun, lv: MiniLevel, v: BuView, o: { color: string; full: boolean; sun: boolean; can: boolean }): void {
  const { k } = f; const R = (D / 2) * k; pond(g, f, v.clock, o.sun, o.full); g.save(); g.beginPath(); g.rect(X(f, -0.6), Y(f, -4), (BU_W + 1.2) * k, (BU_H + 6) * k); g.clip(); lily(g, f);
  // 넘치는 줄
  const hot = r.rows.length >= FULL_ROWS - 1; g.strokeStyle = hot ? `rgba(255,90,90,${0.6 + 0.4 * Math.sin(v.clock / 110)})` : 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1.5, 0.6 * k); g.setLineDash([2.4 * k, 2 * k]); g.beginPath(); g.moveTo(X(f, 0), Y(f, LINE_Y)); g.lineTo(X(f, BU_W), Y(f, LINE_Y)); g.stroke(); g.setLineDash([]);
  if (o.can && !r.fly && r.jam?.k !== 2) guide(g, f, r, lv, v);
  // 곧 한 줄 내려온다: 흔들린다
  const soon = r.dropAt - r.t; const jig = soon < 900 && soon > 0 && o.full ? Math.sin(v.clock / 26) * 0.35 * k : 0;
  for (let q = 0; q < r.rows.length; q++) for (let c = 0; c < Math.min(COLS, r.rows[q].length); c++) if (r.rows[q][c]) drawBubble(g, X(f, cellX(r, q, c)) + jig, Y(f, cellY(q) - v.slide), R, r.rows[q][c], v.clock);
  for (const b of v.loose) if (b.age >= 0) drawBubble(g, X(f, b.x), Y(f, b.y), R, b.c, v.clock);
  if (r.fly) { let go = Math.min(r.fly.len, ((r.t - r.fly.at) / 1000) * SPEED); const P = r.fly.path; let x = P[0][0]; let y = P[0][1]; for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (go <= L || i === P.length - 1) { const z = L ? Math.min(1, go / L) : 1; x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * z; y = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * z; break; } go -= L; } drawBubble(g, X(f, x), Y(f, y), R, r.fly.c, v.clock); }
  const dive = (v.clock - v.diveAt) / 1_600; drawFrog(g, f, v.aim, v.clock, { shot: v.clock - v.shotAt, dive: dive < 1 ? dive : -1, color: o.color, happy: v.clock - v.popAt < 700 });
  if (dive >= 1 || dive < 0) { const grow = Math.min(1, (v.clock - v.shotAt) / 160); drawBubble(g, X(f, MOUTH[0]), Y(f, MOUTH[1]), R * (0.4 + 0.6 * grow), r.now, v.clock); }
  // 다음 방울
  g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(X(f, 12), Y(f, MOUTH[1] + 5), 6.4 * k, 0, TAU); g.fill(); drawBubble(g, X(f, 12), Y(f, MOUTH[1] + 5), R * 0.8, r.next, v.clock); g.fillStyle = '#fff'; g.font = `800 ${Math.max(10, 3 * k)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('바꾸기', X(f, 23.6), Y(f, MOUTH[1] + 1.6));
  if (r.jam?.k === 2) { const n = Math.min(1, (r.t - r.jam.from) / 400, (r.jam.to - r.t) / 400); for (let i = 0; i < 9; i++) { const x = X(f, 6 + ((i * 23 + v.clock / 60) % (BU_W + 16)) - 8); const y = Y(f, LINE_Y - 8 - (i % 4) * 8); const z = 15 * k; const m = g.createRadialGradient(x, y, 0, x, y, z); m.addColorStop(0, `rgba(235,248,255,${0.62 * n})`); m.addColorStop(1, 'rgba(235,248,255,0)'); g.fillStyle = m; g.fillRect(x - z, y - z, z * 2, z * 2); } }
  g.restore();
}
