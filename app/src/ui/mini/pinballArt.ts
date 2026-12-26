// 🌕 달나라 핀볼 그림: 판 셋(떡방앗간 · 은하수 · 동굴) · 떡 튕개 · 별 · 달 · 굴 · 바람개비 · 물레방아 · 절굿공이 방망이. 모두 코드로 처음부터 그린다.
import { BALL_R, BOARDS, JAM_MS, KICKS, MOON_Y, PB_H, PB_W, PIVOT, TIRED, bumpX, canDrop, flipLen, flipTip, millSeg, moonX, riverAt, type Ball, type Board, type BoardId, type PbRun, type Seg } from '../../engine/mini/pinball';
import type { MiniLevel } from '../../engine/miniMath';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2; const FONT = 'system-ui, sans-serif';
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export interface Frame { k: number; ox: number; oy: number; w: number; h: number }
/** 판이 통째로 보이게. 넓은 화면에서는 가운데 */
export function framePin(w: number, h: number): Frame { const k = Math.max(0.1, Math.min(w / (PB_W + 2), h / (PB_H + 1))); return { k, ox: (w - PB_W * k) / 2, oy: (h - PB_H * k) / 2, w, h }; }
export const X = (f: Frame, x: number) => f.ox + x * f.k;
export const Y = (f: Frame, y: number) => f.oy + y * f.k;
/** 막 맞은 자리들 (화면 시계). 떡은 찌그러지고 별과 옆구리는 번쩍인다 */
export interface Glow { bump: number[]; kick: number[]; star: number[]; hole: number; dal: number }
export const newGlow = (): Glow => ({ bump: [-9e9, -9e9, -9e9], kick: [-9e9, -9e9], star: [-9e9, -9e9, -9e9, -9e9, -9e9], hole: -9e9, dal: -9e9 });

const star = (g: G, x: number, y: number, r: number, a = 0) => { g.beginPath(); for (let i = 0; i < 10; i++) { const q = a - Math.PI / 2 + (i * Math.PI) / 5; const z = i % 2 ? r * 0.46 : r; g.lineTo(x + Math.cos(q) * z, y + Math.sin(q) * z); } g.closePath(); };
const line = (g: G, f: Frame, s: Seg, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w * f.k; g.beginPath(); g.moveTo(X(f, s[0]), Y(f, s[1])); g.lineTo(X(f, s[2]) + 0.01, Y(f, s[3])); g.stroke(); };

/** 판마다 다른 색: 바탕 위 · 가운데 · 아래, 보름달일 때 위 · 가운데, 난간 테 · 난간 · 난간 빛 */
interface Look { sky: [string, string, string]; full: [string, string]; rail: [string, string, string]; off: string }
const LOOK: Record<BoardId, Look> = {
  0: { sky: ['#27358a', '#1c2768', '#121846'], full: ['#5a3d8f', '#3a2a78'], rail: ['#3b2a12', '#e9b949', '#fff0b8'], off: '#5668b8' },
  1: { sky: ['#0b3f7a', '#0a2a63', '#0a1a45'], full: ['#3b4fa8', '#23357f'], rail: ['#12324a', '#63c7e8', '#e3fbff'], off: '#3f74a8' },
  2: { sky: ['#3f2a63', '#2b1c4d', '#1a1136'], full: ['#7a3f86', '#4a2766'], rail: ['#2a1a2e', '#c58be0', '#f7e3ff'], off: '#775aa8' },
};
/** 판 바닥: 밤하늘(떡방앗간) · 은하수 · 수정 동굴 */
function floor(g: G, f: Frame, B: Board, t: number, run: number, moon: boolean, full: boolean): void {
  const { k, w, h } = f; const L = LOOK[B.id]; g.fillStyle = '#0a0f2c'; g.fillRect(-10, -10, w + 20, h + 20); const c = g.createLinearGradient(0, Y(f, 0), 0, Y(f, PB_H)); c.addColorStop(0, moon ? L.full[0] : L.sky[0]); c.addColorStop(0.55, moon ? L.full[1] : L.sky[1]); c.addColorStop(1, L.sky[2]); g.fillStyle = c; g.beginPath(); g.moveTo(X(f, 3), Y(f, PB_H + 4)); g.lineTo(X(f, 3), Y(f, 28)); g.arc(X(f, 25), Y(f, 28), 22 * k, Math.PI, Math.PI * 1.5); g.lineTo(X(f, 75), Y(f, 6)); g.arc(X(f, 75), Y(f, 28), 22 * k, Math.PI * 1.5, TAU); g.lineTo(X(f, 97), Y(f, PB_H + 4)); g.closePath(); g.fill(); g.save(); g.clip();
  if (B.id === 0) { g.fillStyle = 'rgba(190,200,255,.07)'; g.beginPath(); g.ellipse(X(f, 50), Y(f, 78), 30 * k, 74 * k, 0.62, 0, TAU); g.fill(); }
  if (B.id === 2) { // 동굴 벽의 수정과 깊은 곳
    const deep = g.createRadialGradient(X(f, 50), Y(f, 66), 6 * k, X(f, 50), Y(f, 66), 62 * k); deep.addColorStop(0, 'rgba(255,170,240,.2)'); deep.addColorStop(1, 'rgba(10,4,24,.45)'); g.fillStyle = deep; g.fillRect(X(f, 0), Y(f, 0), PB_W * k, PB_H * k);
    for (let i = 0; i < 16; i++) { const left = i % 2 === 0; const y = 34 + i * 6.6; const z = 5 + hash(i + 11) * 8; const x = left ? 2 : 98; const d = left ? 1 : -1; const tint = ['#7ce7ff', '#ff9ff3', '#b197fc'][i % 3]; g.globalAlpha = 0.16 + (full ? 0.07 * Math.sin(t / 900 + i) : 0); g.fillStyle = tint; g.beginPath(); g.moveTo(X(f, x), Y(f, y - 3)); g.lineTo(X(f, x + d * z), Y(f, y - 1 - z * 0.3)); g.lineTo(X(f, x + d * z * 0.86), Y(f, y + 1.6 - z * 0.2)); g.lineTo(X(f, x), Y(f, y + 3.4)); g.closePath(); g.fill(); } g.globalAlpha = 1;
  }
  for (let i = 0; i < (B.id === 2 ? 18 : 34); i++) { const z = 0.25 + hash(i + 3) * 0.45; g.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin((full ? t / 1100 : 0) + i * 1.9)); g.fillStyle = B.id === 2 ? ['#aef4ff', '#ffc9f5'][i % 2] : i % 5 ? '#dfe6ff' : '#ffe9a8'; g.beginPath(); g.arc(X(f, 6 + hash(i) * 88), Y(f, 10 + hash(i + 50) * 125), z * k, 0, TAU); g.fill(); } g.globalAlpha = 1;
  if (B.id === 0) { // 계수나무 그림자
    g.fillStyle = 'rgba(120,150,255,.09)'; g.beginPath(); g.moveTo(X(f, 47), Y(f, 125)); g.quadraticCurveTo(X(f, 50), Y(f, 108), X(f, 48), Y(f, 98)); g.lineTo(X(f, 52), Y(f, 98)); g.quadraticCurveTo(X(f, 51), Y(f, 108), X(f, 54), Y(f, 125)); g.fill(); for (const [x, y, r] of [[43, 100, 7], [57, 100, 7], [50, 95, 8]]) { g.beginPath(); g.arc(X(f, x), Y(f, y), r * k, 0, TAU); g.fill(); }
  }
  if (B.river) { // 물살: 줄무늬가 흐르는 쪽과 빠르기가 셈(riverAt)과 같다
    const { y0, y1, ms } = B.river; const q = g.createLinearGradient(0, Y(f, y0 - 3), 0, Y(f, y1 + 3)); q.addColorStop(0, 'rgba(120,220,255,0)'); q.addColorStop(0.2, 'rgba(120,220,255,.34)'); q.addColorStop(0.8, 'rgba(150,190,255,.34)'); q.addColorStop(1, 'rgba(120,220,255,0)'); g.fillStyle = q; g.fillRect(X(f, 3), Y(f, y0 - 3), 94 * k, (y1 - y0 + 6) * k);
    const power = riverAt(B, run); const far = -Math.cos((run / ms) * TAU) * 26; g.lineCap = 'round'; for (let i = 0; i < 22; i++) { const y = y0 + 1.5 + hash(i + 7) * (y1 - y0 - 3); const x = ((((hash(i) * 104 + far * (0.8 + hash(i + 31) * 0.5)) % 104) + 104) % 104) - 2; const long = 3 + 9 * Math.abs(power) * (0.5 + hash(i + 60)); g.strokeStyle = i % 4 ? 'rgba(225,248,255,.55)' : 'rgba(255,240,170,.75)'; g.lineWidth = (0.35 + hash(i + 90) * 0.4) * k; g.beginPath(); g.moveTo(X(f, x), Y(f, y)); g.lineTo(X(f, x - Math.sign(power) * long), Y(f, y)); g.stroke(); }
    if (Math.abs(power) > 0.25) { g.fillStyle = `rgba(255,255,255,${0.5 * Math.abs(power)})`; g.font = `900 ${6 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [15, 85]) { const d = Math.sign(power); g.beginPath(); for (const o of [0, 3.4]) { g.moveTo(X(f, x + d * (o - 3)), Y(f, 61.5)); g.lineTo(X(f, x + d * o), Y(f, 64.5)); g.lineTo(X(f, x + d * (o - 3)), Y(f, 67.5)); } g.strokeStyle = g.fillStyle; g.lineWidth = 1.1 * k; g.lineJoin = 'round'; g.stroke(); } }
  }
  g.restore();
}
function rails(g: G, f: Frame, B: Board, a: Glow, t: number): void {
  const [edge, body, shine] = LOOK[B.id].rail; g.lineCap = 'round'; g.lineJoin = 'round'; for (const s of B.segs) line(g, f, s, s[4] * 2 + 1.1, edge); for (const s of B.segs) line(g, f, s, s[4] * 2, body); for (const s of B.segs) line(g, f, s, s[4] * 0.6, shine);
  // 옆구리: 토끼 귀 모양 고무
  KICKS.forEach((s, i) => { const hot = t - a.kick[i] < 160; const x0 = i ? 83 : 17; g.beginPath(); g.moveTo(X(f, s[0]), Y(f, s[1])); g.lineTo(X(f, x0), Y(f, 112.5)); g.lineTo(X(f, s[2]), Y(f, s[3])); g.closePath(); g.fillStyle = hot ? '#ffd6e8' : '#8f5bd0'; g.fill(); line(g, f, s, 2.6, '#4a1d3d'); line(g, f, s, hot ? 2.6 : 1.8, hot ? '#ffffff' : '#ff8fc0'); });
}
/** 떡 하나. boat 면 나룻배에 타고, cap 이면 빛나는 버섯 갓을 썼다 */
function rice(g: G, x: number, y: number, r: number, i: number, hit: number, t: number, wear: '' | 'boat' | 'cap' = '', lean = 0): void {
  const [c, d] = (wear === 'cap' ? [['#ffe0ec', '#ff6f9c'], ['#d9f6ff', '#3fa9e0'], ['#f3dcff', '#a45be0']] : [['#fff6e6', '#f0cfa0'], ['#ffd9e8', '#f08fb8'], ['#d8f3c4', '#86c56a']])[i % 3]; const q = hit < 220 ? Math.sin((hit / 220) * Math.PI) : 0; g.save(); g.translate(x, y); g.scale(1 + q * 0.16, 1 - q * 0.12); if (hit < 260) { g.fillStyle = `rgba(255,240,170,${0.55 * (1 - hit / 260)})`; g.beginPath(); g.arc(0, 0, r * 1.55, 0, TAU); g.fill(); }
  g.fillStyle = '#4b2e18'; g.beginPath(); g.arc(0, r * 0.08, r * 1.1, 0, TAU); g.fill(); const b = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.05); b.addColorStop(0, '#ffffff'); b.addColorStop(0.35, c); b.addColorStop(1, d); g.fillStyle = b; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  if (wear === 'cap') { g.fillStyle = 'rgba(255,255,255,.92)'; for (const [u, v, z] of [[-0.1, -0.68, 0.17], [0.52, -0.52, 0.13], [-0.62, -0.42, 0.13], [0.78, 0.02, 0.09], [-0.82, 0.08, 0.09]]) { g.beginPath(); g.arc(u * r, v * r, z * r, 0, TAU); g.fill(); } }
  g.fillStyle = '#4a2b20'; const wink = hit < 260 || (t / 1000 + i * 1.3) % 3.7 < 0.12; for (const u of [-0.34, 0.34]) { if (wink) { g.strokeStyle = '#4a2b20'; g.lineWidth = r * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo((u - 0.14) * r, -r * 0.08); g.lineTo((u + 0.14) * r, -r * 0.08); g.stroke(); } else { g.beginPath(); g.arc(u * r, -r * 0.08, r * 0.11, 0, TAU); g.fill(); } }
  g.fillStyle = 'rgba(255,120,130,.5)'; for (const u of [-0.58, 0.58]) { g.beginPath(); g.arc(u * r, r * 0.18, r * 0.14, 0, TAU); g.fill(); } g.fillStyle = '#7a2b2b'; g.beginPath(); if (hit < 260) g.arc(0, r * 0.3, r * 0.2, 0, TAU); else g.arc(0, r * 0.2, r * 0.2, 0, Math.PI); g.fill();
  if (wear === 'boat') { g.rotate(lean); g.fillStyle = '#5a3416'; g.beginPath(); g.moveTo(-r * 1.12, r * 0.42); g.quadraticCurveTo(0, r * 0.72, r * 1.12, r * 0.42); g.quadraticCurveTo(r * 0.72, r * 1.14, 0, r * 1.14); g.quadraticCurveTo(-r * 0.72, r * 1.14, -r * 1.12, r * 0.42); g.closePath(); g.fill(); g.strokeStyle = '#d99a4e'; g.lineWidth = r * 0.13; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 1.08, r * 0.44); g.quadraticCurveTo(0, r * 0.74, r * 1.08, r * 0.44); g.stroke(); }
  g.restore();
}
/** 굴: 토끼굴 · 소용돌이 · 이어진 동굴 */
function den(g: G, f: Frame, B: Board, i: number, holes: number, hot: boolean, t: number): void {
  const { k } = f; const { x, y, r } = B.holes[i]; const [cx, cy] = [X(f, x), Y(f, y)];
  g.fillStyle = B.id === 1 ? '#2f86b8' : B.id === 2 ? '#8a5fb0' : '#6b4a2a'; g.beginPath(); g.arc(cx, cy, (r + 1.7) * k, 0, TAU); g.fill(); g.fillStyle = B.id === 1 ? '#06203f' : '#120b16'; g.beginPath(); g.arc(cx, cy, r * k, 0, TAU); g.fill();
  if (B.id === 0) { const up = hot ? 3.2 : 0.8; g.fillStyle = '#fff'; for (const u of [-1.2, 1.2]) { g.beginPath(); g.ellipse(X(f, x + u), Y(f, y - 3 - up), 0.95 * k, 2.9 * k, u * 0.12, 0, TAU); g.fill(); } g.fillStyle = '#ffb3cc'; for (const u of [-1.2, 1.2]) { g.beginPath(); g.ellipse(X(f, x + u), Y(f, y - 3 - up), 0.4 * k, 1.9 * k, u * 0.12, 0, TAU); g.fill(); } }
  else if (B.id === 1) { g.strokeStyle = hot ? '#ffffff' : '#9fe8ff'; g.lineWidth = 0.7 * k; g.lineCap = 'round'; for (let j = 0; j < 3; j++) { g.beginPath(); for (let q = 0; q <= 14; q++) { const a = t / (hot ? 90 : 420) + (j * TAU) / 3 + q * 0.24; const z = (r + 0.9) * (1 - q / 17) * k; if (q) g.lineTo(cx + Math.cos(a) * z, cy + Math.sin(a) * z); else g.moveTo(cx + Math.cos(a) * z, cy + Math.sin(a) * z); } g.stroke(); } }
  else { g.strokeStyle = hot ? '#fff3bf' : i ? '#7ce7ff' : '#ffb3f0'; g.lineWidth = 0.9 * k; g.setLineDash([1.6 * k, 1.5 * k]); g.lineDashOffset = -t / 60; g.beginPath(); g.arc(cx, cy, (r + 0.9) * k, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffe066'; for (const u of [-1, 1]) { g.beginPath(); g.arc(X(f, x + u * 1.1), cy, (t / 1000 + i) % 4 < 0.14 ? 0.12 * k : 0.55 * k, 0, TAU); g.fill(); } }
  for (let j = 0; j < 3; j++) { g.fillStyle = j < holes % 3 || (hot && holes % 3 === 0) ? '#ffd43b' : 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(X(f, x - 3 + j * 3), Y(f, y + 7.4), 1.05 * k, 0, TAU); g.fill(); }
}
/** 물레방아: 도는 막대와 양 끝의 두레박 */
function wheel(g: G, f: Frame, m: NonNullable<Board['mill']>, run: number): void {
  const { k } = f; const s = millSeg(m, run); const a = (run / 1000) * m.w; g.strokeStyle = 'rgba(255,220,255,.16)'; g.lineWidth = 0.8 * k; g.beginPath(); g.arc(X(f, m.x), Y(f, m.y), (m.len + 1.3) * k, 0, TAU); g.stroke(); g.lineCap = 'round'; line(g, f, s, 3.6, '#3a200f'); line(g, f, s, 2.6, '#c98544'); line(g, f, s, 0.7, '#ffe2b0');
  for (const d of [-1, 1]) { g.save(); g.translate(X(f, m.x + d * Math.cos(a) * (m.len - 0.6)), Y(f, m.y + d * Math.sin(a) * (m.len - 0.6))); g.rotate(a); g.fillStyle = '#7ce7ff'; g.strokeStyle = '#3a200f'; g.lineWidth = 0.6 * k; g.beginPath(); g.rect(-1.5 * k, -1.5 * k, 3 * k, 3 * k); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = '#3a200f'; g.beginPath(); g.arc(X(f, m.x), Y(f, m.y), 2.6 * k, 0, TAU); g.fill(); g.fillStyle = '#ffd43b'; star(g, X(f, m.x), Y(f, m.y), 2 * k, a); g.fill();
}
function moonFace(g: G, f: Frame, x: number, y: number, r: number, hold: boolean): void {
  const q = g.createRadialGradient(X(f, x), Y(f, y), r * f.k * 0.4, X(f, x), Y(f, y), r * f.k * 2.4); q.addColorStop(0, 'rgba(255,240,170,.75)'); q.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = q; g.fillRect(X(f, x - r * 2.5), Y(f, y - r * 2.5), r * 5 * f.k, r * 5 * f.k); g.fillStyle = '#ffe58f'; g.beginPath(); g.arc(X(f, x), Y(f, y), r * f.k, 0, TAU); g.fill(); g.fillStyle = 'rgba(214,160,60,.4)'; for (const [a, b, z] of [[-0.45, -0.35, 0.18], [0.5, 0.1, 0.13], [0.1, -0.6, 0.1]]) { g.beginPath(); g.arc(X(f, x + a * r), Y(f, y + b * r), z * r * f.k, 0, TAU); g.fill(); }
  g.fillStyle = '#6b4310'; for (const u of [-0.3, 0.3]) { g.beginPath(); g.arc(X(f, x + u * r), Y(f, y - 0.02 * r), r * 0.1 * f.k, 0, TAU); g.fill(); } g.strokeStyle = '#6b4310'; g.lineWidth = r * 0.1 * f.k; g.lineCap = 'round'; g.beginPath(); g.arc(X(f, x), Y(f, y + 0.15 * r), r * 0.26 * f.k, 0.2, Math.PI - 0.2); g.stroke(); if (hold) drawBall(g, f, { x, y: y + r + 1.4, vx: 0, vy: 0, hole: -1, slow: 0 });
}
export function drawBall(g: G, f: Frame, b: Ball): void { const x = X(f, b.x); const y = Y(f, b.y); const r = BALL_R * f.k; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.35, r, 0, TAU); g.fill(); const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, '#d5deee'); q.addColorStop(1, '#7d8bab'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#2b3558'; g.lineWidth = Math.max(1, r * 0.14); g.stroke(); }

/** 판 하나. clock 은 화면 시계 */
export function drawTable(g: G, f: Frame, r: PbRun, lv: MiniLevel, a: Glow, clock: number, color: string, full: boolean, bright: boolean): void {
  const { k } = f; const B = BOARDS[r.board]; floor(g, f, B, clock, r.t, bright, full);
  // 글자 셋 길
  B.lanes.forEach(([x, y], i) => { const on = r.lanes[i] || clock - a.dal < 900; g.fillStyle = on ? '#ffe066' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(X(f, x), Y(f, y), 4 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#5a3a00' : 'rgba(255,255,255,.75)'; g.font = `900 ${5.6 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(B.word[i], X(f, x), Y(f, y + 0.3)); });
  // 배수
  for (let i = 0; i < 4; i++) { const on = r.mult >= i + 2; g.fillStyle = on ? '#ff922b' : 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(X(f, 35 + i * 10), Y(f, 108), 3.6 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.4)'; g.font = `900 ${3.7 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`×${i + 2}`, X(f, 35 + i * 10), Y(f, 108.2)); }
  B.holes.forEach((_, i) => den(g, f, B, i, r.holes, clock - a.hole < 900, clock));
  // 바람개비
  if (B.spin) { const q = r.spun * Math.PI * (r.spin < 0 ? -1 : 1); g.save(); g.translate(X(f, B.spin.x0 < 50 ? 9 : 91), Y(f, B.spin.y)); g.rotate(q); ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7'].forEach((c, i) => { g.rotate(Math.PI / 2); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -4.4 * k); g.lineTo(2.7 * k, -2.7 * k); g.closePath(); g.fill(); void i; }); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 0.8 * k, 0, TAU); g.fill(); g.restore(); }
  rails(g, f, B, a, clock);
  if (B.mill) wheel(g, f, B.mill, r.t);
  // 별
  const off = LOOK[B.id].off; B.stars.forEach((s, i) => { const on = r.stars[i]; const hot = clock - a.star[i] < 220; if (s[0] === s[2] && s[1] === s[3]) { g.fillStyle = '#3b2a12'; g.beginPath(); g.arc(X(f, s[0]), Y(f, s[1]), 3.4 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#ffd43b' : off; star(g, X(f, s[0]), Y(f, s[1]), (hot ? 3.9 : 3.2) * k); g.fill(); } else { line(g, f, s, 3, '#3b2a12'); line(g, f, s, 2.1, hot ? '#fff' : on ? '#ffd43b' : off); g.fillStyle = on ? '#ffd43b' : 'rgba(255,255,255,.3)'; star(g, X(f, s[0] + (s[0] < 50 ? 4.4 : -4.4)), Y(f, (s[1] + s[3]) / 2), (hot ? 2.8 : 2.1) * k); g.fill(); } });
  B.bumps.forEach((o, i) => rice(g, X(f, bumpX(o, r.t)), Y(f, o.y), o.r * k, i, clock - a.bump[i], clock, o.sway ? 'boat' : B.id === 2 ? 'cap' : '', Math.sin(clock / 620 + i) * 0.12));
  // 방망이: 절굿공이
  const len = flipLen(r, lv); g.lineCap = 'round'; for (const i of [0, 1] as const) { const [px, py] = PIVOT[i]; const [tx, ty] = flipTip(i, r.flip[i], len); const tired = r.heat[i] > TIRED; const s: Seg = [px, py, tx, ty, 1, 0]; line(g, f, s, 4.7, '#2b1a0c'); line(g, f, s, 3.4, tired ? '#8d8d99' : '#f2c17c'); line(g, f, [px, py, px + (tx - px) * 0.45, py + (ty - py) * 0.45, 1, 0], 3.4, tired ? '#777' : color); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(f, px), Y(f, py), 0.9 * k, 0, TAU); g.fill(); if (tired) { g.font = `${5 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💦', X(f, px), Y(f, py - 6)); } }
  for (const b of r.balls) if (b.hole < 0) drawBall(g, f, b);
  if (canDrop(r)) moonFace(g, f, moonX(r.t), MOON_Y, 4.6, true); else if (bright) moonFace(g, f, 50, 15, 4.6, false);
}
/** 걸린 방해: 구름은 판을 가리고, 회오리는 바람 줄이 지나간다 */
export function drawJam(g: G, f: Frame, r: PbRun, clock: number): void {
  const j = r.jam; if (!j) return; const { k } = f; const p = (r.t - j.from) / JAM_MS; const on = Math.min(1, p * 7, (1 - p) * 7);
  if (j.k === 1) { g.save(); g.beginPath(); g.rect(X(f, 3.5), 0, 93 * k, f.h); g.clip(); g.globalAlpha = 0.93 * Math.max(0, on); for (let i = 0; i < 7; i++) { const x = 12 + ((i * 29 + clock / 160) % 92) - 4; const y = 72 + (i % 3) * 13 + Math.sin(clock / 700 + i) * 2; g.fillStyle = i % 2 ? '#e8edff' : '#ffffff'; g.beginPath(); for (const [a, b, z] of [[0, 0, 8], [-8, 2, 6], [8, 2, 6.5], [3, -4, 6]]) { g.moveTo(X(f, x + a + z), Y(f, y + b)); g.arc(X(f, x + a), Y(f, y + b), z * k, 0, TAU); } g.fill(); } g.globalAlpha = 1; g.restore(); }
  if (j.k === 3) { const dir = Math.sin((r.t - j.from) / 420); g.strokeStyle = `rgba(190,235,255,${0.6 * on * Math.abs(dir)})`; g.lineWidth = 0.9 * k; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const y = 18 + i * 13; const x = (((i * 41 + (r.t - j.from) * 0.09 * Math.sign(dir)) % 92) + 92) % 92 + 4; const z = 9 + hash(i) * 8; g.beginPath(); g.moveTo(X(f, x), Y(f, y)); g.quadraticCurveTo(X(f, x + z / 2), Y(f, y - 2.4), X(f, Math.min(96, x + z)), Y(f, y)); g.stroke(); } }
}
