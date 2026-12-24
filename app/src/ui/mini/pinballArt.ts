// 🌕 달나라 핀볼 그림: 밤하늘 판 · 떡 튕개 · 별 · 달 · 토끼굴 · 바람개비 · 절굿공이 방망이. 모두 코드로 처음부터 그린다.
import { BALL_R, BUMPS, HOLE, JAM_MS, KICKS, LANES, MOON_Y, PB_H, PB_W, PIVOT, SEGS, SPIN_Y, STARS, TIRED, canDrop, flipLen, flipTip, moonX, type Ball, type PbRun, type Seg } from '../../engine/mini/pinball';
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
export const newGlow = (): Glow => ({ bump: BUMPS.map(() => -9e9), kick: [-9e9, -9e9], star: STARS.map(() => -9e9), hole: -9e9, dal: -9e9 });

const star = (g: G, x: number, y: number, r: number, a = 0) => { g.beginPath(); for (let i = 0; i < 10; i++) { const q = a - Math.PI / 2 + (i * Math.PI) / 5; const z = i % 2 ? r * 0.46 : r; g.lineTo(x + Math.cos(q) * z, y + Math.sin(q) * z); } g.closePath(); };
const line = (g: G, f: Frame, s: Seg, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w * f.k; g.beginPath(); g.moveTo(X(f, s[0]), Y(f, s[1])); g.lineTo(X(f, s[2]) + 0.01, Y(f, s[3])); g.stroke(); };

/** 판 바닥: 밤하늘과 은하수, 멀리 계수나무 */
function floor(g: G, f: Frame, t: number, moon: boolean, full: boolean): void {
  const { k, w, h } = f; g.fillStyle = '#0a0f2c'; g.fillRect(-10, -10, w + 20, h + 20); const c = g.createLinearGradient(0, Y(f, 0), 0, Y(f, PB_H)); c.addColorStop(0, moon ? '#5a3d8f' : '#27358a'); c.addColorStop(0.55, moon ? '#3a2a78' : '#1c2768'); c.addColorStop(1, '#121846'); g.fillStyle = c; g.beginPath(); g.moveTo(X(f, 3), Y(f, PB_H + 4)); g.lineTo(X(f, 3), Y(f, 28)); g.arc(X(f, 25), Y(f, 28), 22 * k, Math.PI, Math.PI * 1.5); g.lineTo(X(f, 75), Y(f, 6)); g.arc(X(f, 75), Y(f, 28), 22 * k, Math.PI * 1.5, TAU); g.lineTo(X(f, 97), Y(f, PB_H + 4)); g.closePath(); g.fill(); g.save(); g.clip();
  g.fillStyle = 'rgba(190,200,255,.07)'; g.beginPath(); g.ellipse(X(f, 50), Y(f, 78), 30 * k, 74 * k, 0.62, 0, TAU); g.fill();
  for (let i = 0; i < 34; i++) { const z = 0.25 + hash(i + 3) * 0.45; g.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin((full ? t / 1100 : 0) + i * 1.9)); g.fillStyle = i % 5 ? '#dfe6ff' : '#ffe9a8'; g.beginPath(); g.arc(X(f, 6 + hash(i) * 88), Y(f, 10 + hash(i + 50) * 125), z * k, 0, TAU); g.fill(); } g.globalAlpha = 1;
  // 계수나무 그림자
  g.fillStyle = 'rgba(120,150,255,.09)'; g.beginPath(); g.moveTo(X(f, 47), Y(f, 125)); g.quadraticCurveTo(X(f, 50), Y(f, 108), X(f, 48), Y(f, 98)); g.lineTo(X(f, 52), Y(f, 98)); g.quadraticCurveTo(X(f, 51), Y(f, 108), X(f, 54), Y(f, 125)); g.fill(); for (const [x, y, r] of [[43, 100, 7], [57, 100, 7], [50, 95, 8]]) { g.beginPath(); g.arc(X(f, x), Y(f, y), r * k, 0, TAU); g.fill(); }
  g.restore();
}
function rails(g: G, f: Frame, a: Glow, t: number): void {
  g.lineCap = 'round'; g.lineJoin = 'round'; for (const s of SEGS) line(g, f, s, s[4] * 2 + 1.1, '#3b2a12'); for (const s of SEGS) line(g, f, s, s[4] * 2, '#e9b949'); for (const s of SEGS) line(g, f, s, s[4] * 0.6, '#fff0b8');
  // 옆구리: 토끼 귀 모양 고무
  KICKS.forEach((s, i) => { const hot = t - a.kick[i] < 160; const x0 = i ? 83 : 17; g.beginPath(); g.moveTo(X(f, s[0]), Y(f, s[1])); g.lineTo(X(f, x0), Y(f, 112.5)); g.lineTo(X(f, s[2]), Y(f, s[3])); g.closePath(); g.fillStyle = hot ? '#ffd6e8' : '#8f5bd0'; g.fill(); line(g, f, s, 2.6, '#4a1d3d'); line(g, f, s, hot ? 2.6 : 1.8, hot ? '#ffffff' : '#ff8fc0'); });
}
function rice(g: G, x: number, y: number, r: number, i: number, hit: number, t: number): void {
  const [c, d] = [['#fff6e6', '#f0cfa0'], ['#ffd9e8', '#f08fb8'], ['#d8f3c4', '#86c56a']][i % 3]; const q = hit < 220 ? Math.sin((hit / 220) * Math.PI) : 0; g.save(); g.translate(x, y); g.scale(1 + q * 0.16, 1 - q * 0.12); if (hit < 260) { g.fillStyle = `rgba(255,240,170,${0.55 * (1 - hit / 260)})`; g.beginPath(); g.arc(0, 0, r * 1.55, 0, TAU); g.fill(); }
  g.fillStyle = '#4b2e18'; g.beginPath(); g.arc(0, r * 0.08, r * 1.1, 0, TAU); g.fill(); const b = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.05); b.addColorStop(0, '#ffffff'); b.addColorStop(0.35, c); b.addColorStop(1, d); g.fillStyle = b; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.fillStyle = '#4a2b20'; const wink = hit < 260 || (t / 1000 + i * 1.3) % 3.7 < 0.12; for (const u of [-0.34, 0.34]) { if (wink) { g.strokeStyle = '#4a2b20'; g.lineWidth = r * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo((u - 0.14) * r, -r * 0.08); g.lineTo((u + 0.14) * r, -r * 0.08); g.stroke(); } else { g.beginPath(); g.arc(u * r, -r * 0.08, r * 0.11, 0, TAU); g.fill(); } }
  g.fillStyle = 'rgba(255,120,130,.5)'; for (const u of [-0.58, 0.58]) { g.beginPath(); g.arc(u * r, r * 0.18, r * 0.14, 0, TAU); g.fill(); } g.fillStyle = '#7a2b2b'; g.beginPath(); if (hit < 260) g.arc(0, r * 0.3, r * 0.2, 0, TAU); else g.arc(0, r * 0.2, r * 0.2, 0, Math.PI); g.fill(); g.restore();
}
function moonFace(g: G, f: Frame, x: number, y: number, r: number, hold: boolean): void {
  const q = g.createRadialGradient(X(f, x), Y(f, y), r * f.k * 0.4, X(f, x), Y(f, y), r * f.k * 2.4); q.addColorStop(0, 'rgba(255,240,170,.75)'); q.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = q; g.fillRect(X(f, x - r * 2.5), Y(f, y - r * 2.5), r * 5 * f.k, r * 5 * f.k); g.fillStyle = '#ffe58f'; g.beginPath(); g.arc(X(f, x), Y(f, y), r * f.k, 0, TAU); g.fill(); g.fillStyle = 'rgba(214,160,60,.4)'; for (const [a, b, z] of [[-0.45, -0.35, 0.18], [0.5, 0.1, 0.13], [0.1, -0.6, 0.1]]) { g.beginPath(); g.arc(X(f, x + a * r), Y(f, y + b * r), z * r * f.k, 0, TAU); g.fill(); }
  g.fillStyle = '#6b4310'; for (const u of [-0.3, 0.3]) { g.beginPath(); g.arc(X(f, x + u * r), Y(f, y - 0.02 * r), r * 0.1 * f.k, 0, TAU); g.fill(); } g.strokeStyle = '#6b4310'; g.lineWidth = r * 0.1 * f.k; g.lineCap = 'round'; g.beginPath(); g.arc(X(f, x), Y(f, y + 0.15 * r), r * 0.26 * f.k, 0.2, Math.PI - 0.2); g.stroke(); if (hold) drawBall(g, f, { x, y: y + r + 1.4, vx: 0, vy: 0, hole: -1, slow: 0 });
}
export function drawBall(g: G, f: Frame, b: Ball): void { const x = X(f, b.x); const y = Y(f, b.y); const r = BALL_R * f.k; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.35, r, 0, TAU); g.fill(); const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(0.5, '#d5deee'); q.addColorStop(1, '#7d8bab'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#2b3558'; g.lineWidth = Math.max(1, r * 0.14); g.stroke(); }

/** 판 하나. clock 은 화면 시계 */
export function drawTable(g: G, f: Frame, r: PbRun, lv: MiniLevel, a: Glow, clock: number, color: string, full: boolean, bright: boolean): void {
  const { k } = f; floor(g, f, clock, bright, full);
  // ㄷ ㅏ ㄹ 길
  LANES.forEach(([x, y], i) => { const on = r.lanes[i] || clock - a.dal < 900; g.fillStyle = on ? '#ffe066' : 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(X(f, x), Y(f, y), 4 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#5a3a00' : 'rgba(255,255,255,.75)'; g.font = `900 ${5.6 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ㄷㅏㄹ'[i], X(f, x), Y(f, y + 0.3)); });
  // 배수
  for (let i = 0; i < 4; i++) { const on = r.mult >= i + 2; g.fillStyle = on ? '#ff922b' : 'rgba(255,255,255,.1)'; g.beginPath(); g.arc(X(f, 35 + i * 10), Y(f, 108), 3.6 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.4)'; g.font = `900 ${3.7 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`×${i + 2}`, X(f, 35 + i * 10), Y(f, 108.2)); }
  // 토끼굴
  { const [x, y, z] = HOLE; const hot = clock - a.hole < 900; g.fillStyle = '#6b4a2a'; g.beginPath(); g.arc(X(f, x), Y(f, y), (z + 1.7) * k, 0, TAU); g.fill(); g.fillStyle = '#120b16'; g.beginPath(); g.arc(X(f, x), Y(f, y), z * k, 0, TAU); g.fill(); const up = hot ? 3.2 : 0.8; g.fillStyle = '#fff'; for (const u of [-1.2, 1.2]) { g.beginPath(); g.ellipse(X(f, x + u), Y(f, y - 3 - up), 0.95 * k, 2.9 * k, u * 0.12, 0, TAU); g.fill(); } g.fillStyle = '#ffb3cc'; for (const u of [-1.2, 1.2]) { g.beginPath(); g.ellipse(X(f, x + u), Y(f, y - 3 - up), 0.4 * k, 1.9 * k, u * 0.12, 0, TAU); g.fill(); } for (let i = 0; i < 3; i++) { g.fillStyle = i < r.holes % 3 || (hot && r.holes % 3 === 0) ? '#ffd43b' : 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(X(f, 88 + i * 3), Y(f, y + 7.4), 1.05 * k, 0, TAU); g.fill(); } }
  // 바람개비
  { const q = r.spun * Math.PI * (r.spin < 0 ? -1 : 1); g.save(); g.translate(X(f, 9), Y(f, SPIN_Y)); g.rotate(q); ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7'].forEach((c, i) => { g.rotate(Math.PI / 2); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -4.4 * k); g.lineTo(2.7 * k, -2.7 * k); g.closePath(); g.fill(); void i; }); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 0.8 * k, 0, TAU); g.fill(); g.restore(); }
  rails(g, f, a, clock);
  // 별
  STARS.forEach((s, i) => { const on = r.stars[i]; const hot = clock - a.star[i] < 220; if (i === 2) { g.fillStyle = '#3b2a12'; g.beginPath(); g.arc(X(f, s[0]), Y(f, s[1]), 3.4 * k, 0, TAU); g.fill(); g.fillStyle = on ? '#ffd43b' : '#5668b8'; star(g, X(f, s[0]), Y(f, s[1]), (hot ? 3.9 : 3.2) * k); g.fill(); } else { line(g, f, s, 3, '#3b2a12'); line(g, f, s, 2.1, hot ? '#fff' : on ? '#ffd43b' : '#5668b8'); g.fillStyle = on ? '#ffd43b' : 'rgba(255,255,255,.3)'; star(g, X(f, s[0] + (s[0] < 50 ? 4.4 : -4.4)), Y(f, (s[1] + s[3]) / 2), (hot ? 2.8 : 2.1) * k); g.fill(); } });
  BUMPS.forEach(([x, y, q], i) => rice(g, X(f, x), Y(f, y), q * k, i, clock - a.bump[i], clock));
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
