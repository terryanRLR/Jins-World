// ⚫ 알까기 그림: 둥근 나무판 · 바둑알(고른 색과 얼굴) · 겨눈 길 · 판이 깎이는 테두리. 모두 코드로 그린다.
import { KNOCK_R, SR } from '../../engine/mini/flick';
import type { Player } from '../../net/room';
import { label } from './siegeArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
export interface Table { k: number; cx: number; cy: number }
/** 판(반지름 50)을 화면 가운데에. 떨어지는 알이 보이게 조금 남긴다 */
export const tableOf = (w: number, h: number): Table => ({ k: Math.max(0.1, Math.min(w, h - 6) / 111), cx: w / 2, cy: h / 2 - 2 });
export const TX = (t: Table, x: number) => t.cx + x * t.k;
export const TY = (t: Table, y: number) => t.cy + y * t.k;

const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
/** rad 판 반지름 · cut 이번에 깎일 곳(같으면 없음) */
export function drawTable(g: G, t: Table, rad: number, cut: number, clock: number, full: boolean) {
  const R = rad * t.k; const { cx, cy } = t; const deep = Math.max(5, t.k * 4.6);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, cy + deep * 1.7, R * 1.01, R * 0.99, 0, 0, TAU); g.fill();
  g.fillStyle = '#7a4a1e'; g.beginPath(); g.arc(cx, cy + deep, R, 0, TAU); g.fill();
  const wood = g.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R * 1.05); wood.addColorStop(0, '#f6d391'); wood.addColorStop(0.65, '#e6b566'); wood.addColorStop(1, '#cf9440'); g.fillStyle = wood; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
  // 나뭇결
  g.lineWidth = Math.max(1, t.k * 0.5); for (let i = 0; i < 9; i++) { const y = cy + (i / 8 - 0.5) * 2 * R * 0.95; g.strokeStyle = `rgba(150,92,30,${0.08 + hash(i) * 0.09})`; g.beginPath(); g.moveTo(cx - R, y); g.quadraticCurveTo(cx, y + (hash(i + 3) - 0.5) * R * 0.22, cx + R, y + (hash(i + 7) - 0.5) * R * 0.1); g.stroke(); }
  // 바둑판 줄
  g.strokeStyle = 'rgba(74,43,12,.5)'; g.lineWidth = Math.max(1, t.k * 0.28); g.beginPath(); for (let i = -4; i <= 4; i++) { const v = i * 10 * t.k; g.moveTo(cx + v, cy - R); g.lineTo(cx + v, cy + R); g.moveTo(cx - R, cy + v); g.lineTo(cx + R, cy + v); } g.stroke();
  g.fillStyle = 'rgba(74,43,12,.7)'; for (const [x, y] of [[0, 0], [-20, -20], [20, -20], [-20, 20], [20, 20]]) { g.beginPath(); g.arc(cx + x * t.k, cy + y * t.k, Math.max(1.6, t.k * 0.8), 0, TAU); g.fill(); }
  if (cut < rad) { // 곧 깎일 자리
    const r = cut * t.k; g.globalAlpha = full ? 0.3 + 0.12 * Math.sin(clock / 260) : 0.36; g.fillStyle = '#e03131'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.arc(cx, cy, r, 0, TAU, true); g.fill(); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, t.k * 0.5); g.setLineDash([t.k * 2.6, t.k * 2]); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); g.setLineDash([]);
  }
  g.restore(); g.strokeStyle = 'rgba(255,240,205,.75)'; g.lineWidth = Math.max(1.5, t.k * 0.55); g.beginPath(); g.arc(cx, cy, R - g.lineWidth / 2, 0, TAU); g.stroke();
}
export interface StoneLook { x: number; y: number; /** 1 보다 작으면 떨어지는 중 */ z: number; me: boolean; picked: boolean; iron: boolean; turn: number }
export function drawStone(g: G, t: Table, p: Player | undefined, q: StoneLook, clock: number) {
  const r = SR * t.k * q.z; const x = TX(t, q.x); const y = TY(t, q.y); const c = p?.color ?? '#495057';
  g.save(); if (q.z < 1) g.globalAlpha = Math.max(0, Math.min(1, (q.z - 0.3) / 0.45));
  if (q.z >= 1) { g.fillStyle = 'rgba(50,25,5,.38)'; g.beginPath(); g.ellipse(x + r * 0.14, y + r * 0.3, r * 1.02, r * 0.96, 0, 0, TAU); g.fill(); }
  if (q.me) { g.strokeStyle = q.picked ? '#ffffff' : 'rgba(255,255,255,.85)'; g.lineWidth = r * (q.picked ? 0.4 + 0.07 * Math.sin(clock / 170) : 0.2); g.beginPath(); g.arc(x, y, r * (q.picked ? 1.13 : 1.04), 0, TAU); g.stroke(); }
  const glow = g.createRadialGradient(x - r * 0.35, y - r * 0.42, r * 0.08, x, y, r * 1.05); if (q.iron) { glow.addColorStop(0, '#f8f9fa'); glow.addColorStop(0.35, '#adb5bd'); glow.addColorStop(1, '#495057'); } else { glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.28, c); glow.addColorStop(1, c); }
  g.fillStyle = glow; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = q.iron ? c : 'rgba(0,0,0,.45)'; g.lineWidth = q.iron ? r * 0.24 : Math.max(1, r * 0.09); g.stroke();
  if (p) { g.translate(x, y); g.rotate(q.turn); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.font = `${r * 1.12}px ${FONT}`; g.fillText(p.avatar.face, 0, r * 0.08); g.rotate(-q.turn); g.translate(-x, -y); }
  g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.52, r * 0.24, r * 0.13, -0.6, 0, TAU); g.fill(); g.restore();
}
/** 화살표: 겨눈 쪽으로. len 은 판 칸 */
export function drawArrow(g: G, t: Table, x: number, y: number, dx: number, dy: number, len: number, c: string, wide = 1) {
  const x0 = TX(t, x + dx * SR * 1.1); const y0 = TY(t, y + dy * SR * 1.1); const L = Math.max(4, len) * t.k; const x1 = x0 + dx * L; const y1 = y0 + dy * L; const h = Math.max(6, t.k * 2.6) * wide;
  g.lineCap = 'round'; for (const [col, w] of [['rgba(0,0,0,.5)', h * 0.85], [c, h * 0.5]] as const) { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const e = col === c ? 0 : h * 0.22; g.beginPath(); g.moveTo(x1 + dx * (h + e), y1 + dy * (h + e)); g.lineTo(x1 - dy * (h * 0.75 + e), y1 + dx * (h * 0.75 + e)); g.lineTo(x1 + dy * (h * 0.75 + e), y1 - dx * (h * 0.75 + e)); g.closePath(); g.fill(); }
}
/** 겨눈 길: 점선 · 처음 닿는 자리의 빈 알 · 밀려날 쪽 */
export function drawSight(g: G, t: Table, x: number, y: number, dx: number, dy: number, s: { d: number; push: { x: number; y: number } | null }, showPush: boolean) {
  const x1 = x + dx * s.d; const y1 = y + dy * s.d; g.lineCap = 'round'; for (const [c, w] of [['rgba(60,30,5,.55)', 1.5], ['#fff', 0.85]] as const) { g.strokeStyle = c; g.lineWidth = Math.max(1.5, t.k * w); g.setLineDash([t.k * 0.1, t.k * 3]); g.beginPath(); g.moveTo(TX(t, x + dx * SR), TY(t, y + dy * SR)); g.lineTo(TX(t, x1), TY(t, y1)); g.stroke(); } g.setLineDash([]);
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1.5, t.k * 0.5); g.beginPath(); g.arc(TX(t, x1), TY(t, y1), SR * t.k, 0, TAU); g.stroke();
  if (s.push && showPush) drawArrow(g, t, x1 + s.push.x * SR * 2, y1 + s.push.y * SR * 2, s.push.x, s.push.y, 7, '#ffe066', 0.8);
}
/** 훈수꾼이 두드리는 자리 */
export function drawKnock(g: G, t: Table, x: number, y: number, m: number, face: string) {
  g.save(); g.globalAlpha = 1 - m * 0.8; g.strokeStyle = '#ffe066'; g.lineWidth = Math.max(2, t.k * 0.8); g.beginPath(); g.arc(TX(t, x), TY(t, y), KNOCK_R * t.k * (0.35 + 0.65 * m), 0, TAU); g.stroke(); g.setLineDash([t.k * 1.5, t.k * 1.5]); g.globalAlpha = 0.55 * (1 - m); g.beginPath(); g.arc(TX(t, x), TY(t, y), KNOCK_R * t.k, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1 - m;
  g.font = `${Math.max(18, t.k * 7)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText('👇', TX(t, x), TY(t, y) - t.k * 6); if (face) { g.font = `${Math.max(13, t.k * 5)}px ${FONT}`; g.fillText(face, TX(t, x) + t.k * 6, TY(t, y) - t.k * 8); } g.restore();
}
export { label };
