// ⛳ 미니 골프 그림: 잔디 · 나무 벽 · 방울 · 모래 · 연못 · 비탈 · 풍차와 미닫이문 · 깃발. 모두 코드로 그린다.
// 판의 칸(100 × 140)으로 그리고, 가로 화면에서는 판을 눕혀서(시계 방향 90도) 크게 보인다.
import { BALL, GH, GW, WALL, gateAt, type Hole } from '../../engine/mini/golf';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export interface Lay { k: number; ox: number; oy: number; rot: boolean }
export function layGolf(w: number, h: number): Lay {
  const rot = w > h * 1.05; const [a, b] = rot ? [GH, GW] : [GW, GH]; const k = Math.max(0.1, Math.min(w / (a + 7), h / (b + 7))); return { k, ox: (w - a * k) / 2, oy: (h - b * k) / 2, rot };
}
/** 판의 칸 → 화면 */
export const toScreen = (l: Lay, x: number, y: number) => (l.rot ? { x: l.ox + (GH - y) * l.k, y: l.oy + x * l.k } : { x: l.ox + x * l.k, y: l.oy + y * l.k });
/** 화면에서 움직인 만큼 → 판의 방향 */
export const toField = (l: Lay, dx: number, dy: number) => (l.rot ? { x: dy, y: -dx } : { x: dx, y: dy });
function enter(g: G, l: Lay) { if (l.rot) { g.translate(l.ox + GH * l.k, l.oy); g.rotate(Math.PI / 2); } else g.translate(l.ox, l.oy); g.scale(l.k, l.k); }

const box = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const oval = (g: G, v: number[], grow = 0) => { g.beginPath(); g.ellipse(v[0], v[1], v[2] + grow, v[3] + grow, 0, 0, TAU); };
const line = (g: G, w: number[], c: string, t: number, dy = 0) => { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(w[0], w[1] + dy); g.lineTo(w[2], w[3] + dy); g.stroke(); };
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** 구멍 하나를 통째로 그린다. t 는 go 시작부터 ms, pops 는 방울이 튕긴 때 */
export function drawHole(g: G, l: Lay, h: Hole, cup: number, t: number, clock: number, pops: number[], full: boolean) {
  g.save(); enter(g, l);
  // 나무 울타리와 잔디
  box(g, -3.2, -3.2, GW + 6.4, GH + 6.4, 6); g.fillStyle = '#5c3a1c'; g.fill(); box(g, -2.4, -2.8, GW + 4.8, GH + 5, 5); g.fillStyle = '#a8713a'; g.fill();
  box(g, 0, 0, GW, GH, 3); g.fillStyle = '#4fae52'; g.fill(); g.save(); box(g, 0, 0, GW, GH, 3); g.clip();
  g.fillStyle = '#5bbb5c'; for (let i = 0; i < 7; i += 1) if (i % 2) g.fillRect(0, i * 20, GW, 20);
  g.fillStyle = 'rgba(20,80,30,.28)'; for (let i = 0; i < 46; i++) { const x = hash(i) * GW; const y = hash(i + 50) * GH; g.fillRect(x, y, 0.5, 1.6); g.fillRect(x + 1, y + 0.4, 0.5, 1.2); }
  for (const [x, y, w, k, ax, ay] of h.slopes ?? []) {
    const m = Math.hypot(ax, ay) || 1; g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, w, k); g.save(); g.beginPath(); g.rect(x, y, w, k); g.clip(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; g.lineCap = 'round'; const run = full ? ((clock / 90) % 16) : 0;
    for (let i = -2; i < w / 16 + 2; i++) for (let j = 0; j < k / 12; j++) { const cx = x + i * 16 + (j % 2) * 8 + (ax / m) * run; const cy = y + j * 12 + 6 + (ay / m) * run; const ux = ax / m; const uy = ay / m; g.beginPath(); g.moveTo(cx - ux * 1.6 - uy * 2.6, cy - uy * 1.6 + ux * 2.6); g.lineTo(cx + ux * 1.6, cy + uy * 1.6); g.lineTo(cx - ux * 1.6 + uy * 2.6, cy - uy * 1.6 - ux * 2.6); g.stroke(); } g.restore();
  }
  for (const v of h.sand ?? []) { oval(g, v, 1.2); g.fillStyle = '#c99f4d'; g.fill(); oval(g, v); g.fillStyle = '#f0d48a'; g.fill(); g.fillStyle = 'rgba(160,115,45,.5)'; for (let i = 0; i < 26; i++) { const a = hash(i + v[0]) * TAU; const r = Math.sqrt(hash(i * 3 + v[1])) * 0.9; g.beginPath(); g.arc(v[0] + Math.cos(a) * v[2] * r, v[1] + Math.sin(a) * v[3] * r, 0.45, 0, TAU); g.fill(); } }
  for (const v of h.water ?? []) { oval(g, v, 1.6); g.fillStyle = '#d9c48a'; g.fill(); oval(g, v); g.fillStyle = '#2f8fd8'; g.fill(); g.save(); oval(g, v); g.clip(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 0.9; const f = full ? clock / 700 : 0; for (let i = -3; i <= 3; i++) { g.beginPath(); for (let x = -v[2]; x <= v[2]; x += 3) { const y = v[1] + i * 4.6 + Math.sin(x / 5 + f + i) * 0.9; if (x === -v[2]) g.moveTo(v[0] + x, y); else g.lineTo(v[0] + x, y); } g.stroke(); } g.restore(); }
  // 시작 자리 · 구멍
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.8; g.beginPath(); g.arc(h.tee[0], h.tee[1], 4.4, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(h.cup[0], h.cup[1], cup + 1.5, 0, TAU); g.fill(); g.fillStyle = '#10240f'; g.beginPath(); g.arc(h.cup[0], h.cup[1], cup, 0, TAU); g.fill(); g.restore();
  // 벽: 그늘 → 옆 → 위
  g.lineCap = 'round'; const wall = (w: number[], side: string, top: string, shine: string) => { line(g, w, 'rgba(0,0,0,.25)', WALL * 2 + 0.8, 1.7); line(g, w, side, WALL * 2, 0.7); line(g, w, top, WALL * 2 - 0.5); line(g, w, shine, 0.7, -0.6); };
  for (const w of h.walls ?? []) wall(w, '#6d431d', '#b97f42', 'rgba(255,235,200,.6)');
  h.dots?.forEach(([x, y, r], i) => {
    const m = Math.max(0, 1 - (clock - (pops[i] ?? -9999)) / 260); const R = r * (1 + 0.16 * m); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x + 0.6, y + 1.6, R, 0, TAU); g.fill(); g.fillStyle = m > 0 ? '#ffe066' : '#f06595'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.2; g.beginPath(); g.arc(x, y, R * 0.66, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(x - R * 0.38, y - R * 0.46, R * 0.2, R * 0.12, -0.6, 0, TAU); g.fill();
  });
  for (const q of h.gates ?? []) { const w = gateAt(q, t); wall(w, '#8a1c1c', '#fa5252', 'rgba(255,255,255,.65)'); g.save(); g.setLineDash([2.6, 5]); g.lineCap = 'butt'; line(g, w, '#fff', WALL * 1.25); g.restore(); g.lineCap = 'round'; if (q.k === 'spin') { g.fillStyle = '#ffe066'; g.strokeStyle = '#8a5a00'; g.lineWidth = 0.7; g.beginPath(); g.arc(q.x, q.y, 3, 0, TAU); g.fill(); g.stroke(); } }
  g.restore();
}
/** 깃발은 화면에서 늘 똑바로 선다. up 이 1 이면 들어 올린 것 (공이 가까이 왔다) */
export function drawFlag(g: G, l: Lay, h: Hole, n: number, clock: number, up: number, full: boolean) {
  const c = toScreen(l, h.cup[0], h.cup[1]); const k = l.k; const y = c.y - up * k * 9; const top = y - k * 17; g.save(); g.globalAlpha = 1 - up * 0.55; g.strokeStyle = '#f8f9fa'; g.lineWidth = Math.max(1.6, k * 0.8); g.lineCap = 'round'; g.beginPath(); g.moveTo(c.x, y); g.lineTo(c.x, top); g.stroke();
  const f = full ? Math.sin(clock / 230) * k * 0.9 : 0; g.fillStyle = '#e03131'; g.beginPath(); g.moveTo(c.x, top); g.quadraticCurveTo(c.x + k * 5, top + f, c.x + k * 10.5, top + k * 3 + f); g.quadraticCurveTo(c.x + k * 5, top + k * 5.5 + f * 0.4, c.x, top + k * 7); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = `900 ${Math.max(9, k * 4.4)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), c.x + k * 3.4, top + k * 3.5); g.restore();
}
/** 공. z 는 1 보다 작으면 구멍이나 물로 들어가는 중 */
export function drawBall(g: G, l: Lay, x: number, y: number, z: number, c: string, roll: number, live: boolean, clock: number) {
  const p = toScreen(l, x, y); const r = Math.max(4.6, BALL * l.k * 1.12) * z; if (r < 0.5) return; g.save();
  if (z === 1) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(p.x + r * 0.25, p.y + r * 0.5, r, r * 0.8, 0, 0, TAU); g.fill(); }
  if (live) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5; g.globalAlpha = 0.45 + 0.35 * Math.sin(clock / 220); g.beginPath(); g.arc(p.x, p.y, r * 2.1, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  const s = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r * 1.05); s.addColorStop(0, '#fff'); s.addColorStop(0.6, '#f1f3f5'); s.addColorStop(1, '#adb5bd'); g.fillStyle = s; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.clip(); g.fillStyle = c; const o = ((roll / 6) % 2) - 1; g.fillRect(p.x - r, p.y + o * r * 1.6 - r * 0.24, r * 2, r * 0.48); g.restore(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = Math.max(1, r * 0.14); g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke(); g.restore();
}
/** 미리 보이는 길과 힘 */
export function drawAim(g: G, l: Lay, path: [number, number][], pow: number) {
  const n = path.length; path.forEach(([x, y], i) => { if (!i) return; const p = toScreen(l, x, y); const m = 1 - (i / n) * 0.65; g.globalAlpha = m; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(p.x, p.y, Math.max(2.6, l.k * 1.15) * m + 1, 0, TAU); g.fill(); g.fillStyle = pow > 80 ? '#ff8787' : pow > 45 ? '#ffe066' : '#ffffff'; g.beginPath(); g.arc(p.x, p.y, Math.max(2.6, l.k * 1.15) * m, 0, TAU); g.fill(); }); g.globalAlpha = 1;
}
