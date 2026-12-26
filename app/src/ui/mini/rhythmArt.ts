// 🥁 리듬 장단 그림: 한지 바퀴 · 오방색 테두리 · 상모 쓴 꼬마 곰 · 장구 · 점(쿵 · 덕 · 덩) · 손 자리. 모두 우리가 새로 그린 것이다.
import type { Hit, RhNote, RhRoll, Rhythm, Side } from '../../engine/mini/rhythm';
import { label } from './siegeArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
export const RED = '#e5484d'; export const BLUE = '#2f74d0'; export const GOLD = '#f2b01e';
const INK = '#2b1d33'; const RIM = ['#d8433f', '#f0b429', '#2f8f6b', '#2b6cb0', '#fbf3df'];

export interface Frame { w: number; h: number; cx: number; cy: number; R: number; n: number; wide: boolean; pad: { x: number; y: number; w: number; h: number }[] }
/** 바퀴를 가운데 크게. 세로는 손 자리가 아래에, 가로는 양옆에 */
export function frameRhythm(w: number, h: number, one: boolean): Frame {
  const wide = w > h * 1.15; const rim = 0.21; // 테두리까지의 두께 (R 에 견주어)
  if (wide) { const R = Math.min((h / 2 - 6) / (1 + rim), (w * 0.31) / (1 + rim)); const s = Math.max(60, (w - 2 * R * (1 + rim)) / 2 - 16); return { w, h, cx: w / 2, cy: h / 2, R, n: noteR(R), wide, pad: [{ x: 8, y: h * 0.12, w: s, h: h * 0.76 }, { x: w - 8 - s, y: h * 0.12, w: s, h: h * 0.76 }] }; }
  const ph = Math.max(64, Math.min(132, h * 0.21)); const R = Math.min((w / 2 - 6) / (1 + rim), ((h - ph - 20) / 2) / (1 + rim)); const cy = Math.max(R * (1 + rim) + 6, (h - ph - 10) / 2);
  const y = h - ph - 6; return { w, h, cx: w / 2, cy, R, n: noteR(R), wide, pad: one ? [{ x: 8, y, w: w - 16, h: ph }] : [{ x: 8, y, w: w / 2 - 12, h: ph }, { x: w / 2 + 4, y, w: w / 2 - 12, h: ph }] };
}
const noteR = (R: number) => Math.max(13, Math.min(27, R * 0.145));
export const angle = (u: number) => u * TAU - Math.PI / 2;
export const spot = (f: Frame, u: number, r = f.R) => ({ x: f.cx + Math.cos(angle(u)) * r, y: f.cy + Math.sin(angle(u)) * r });

/** 꼬리가 지나간 자리에는 다음 바퀴가 미리 보인다. 0 = 안 보임, 1 = 또렷이 */
export const BEHIND = 0.15;
export function seen(w: number, u: number, nw: number, nu: number): number {
  if (nw === w) return nu >= u ? 1 : 0; if (nw !== w + 1) return 0; return Math.max(0, Math.min(1, (u - BEHIND - nu) / 0.05));
}

const box = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export function drawYard(g: G, f: Frame, t: number, hot: number, full: boolean) {
  const b = g.createRadialGradient(f.cx, f.cy, f.R * 0.3, f.cx, f.cy, Math.max(f.w, f.h) * 0.75); b.addColorStop(0, hot > 0.5 ? '#8a3b52' : '#4c3a78'); b.addColorStop(0.55, '#2c2255'); b.addColorStop(1, '#150f2e'); g.fillStyle = b; g.fillRect(0, 0, f.w, f.h);
  if (!full) return;
  // 신이 나면 뒤에서 빛줄기가 돈다
  if (hot > 0.02) { g.save(); g.translate(f.cx, f.cy); g.rotate(t / 5_200); g.globalAlpha = 0.13 * hot; g.fillStyle = '#ffd97a'; const L = Math.hypot(f.w, f.h); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + 0.24) * L, Math.sin(a + 0.24) * L); g.fill(); } g.restore(); }
}

export function drawWheel(g: G, f: Frame, c: Rhythm, w: number, u: number, pulse: number) {
  const { cx, cy, R } = f; const r1 = R * 1.17;
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(cx, cy + 5, r1 + 3, 0, TAU); g.fill();
  const N = 30; for (let i = 0; i < N; i++) { g.fillStyle = RIM[i % RIM.length]; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r1, (i / N) * TAU, ((i + 1) / N) * TAU + 0.01); g.fill(); }
  g.strokeStyle = INK; g.lineWidth = Math.max(2, R * 0.016); g.beginPath(); g.arc(cx, cy, r1, 0, TAU); g.stroke();
  const p = g.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.1); p.addColorStop(0, '#fffaf0'); p.addColorStop(1, '#f0dfbd'); g.fillStyle = p; g.beginPath(); g.arc(cx, cy, R * 1.1, 0, TAU); g.fill(); g.stroke();
  // 길: 점들이 놓이는 줄
  g.strokeStyle = 'rgba(122,84,44,.3)'; g.lineWidth = f.n * 0.62; g.beginPath(); g.arc(cx, cy, R * 0.94, 0, TAU); g.stroke();
  // 박 눈금: 앞은 이번 바퀴, 지나간 뒤는 다음 바퀴
  for (const k of [w, w + 1]) { const W = c.wheels[k]; if (!W) continue; const n = W.pat.length; const per = n / W.beats; for (let i = 0; i < n; i++) { const a = seen(w, u, k, i / n); if (a <= 0) continue; const big = i % per === 0; const q = spot(f, i / n, R * 0.94); g.globalAlpha = a; g.fillStyle = big ? '#8a5a2b' : 'rgba(138,90,43,.45)'; g.beginPath(); g.arc(q.x, q.y, big ? f.n * 0.24 : f.n * 0.13, 0, TAU); g.fill(); } }
  g.globalAlpha = 1;
  g.strokeStyle = `rgba(216,67,63,${0.18 + 0.4 * pulse})`; g.lineWidth = 2 + 3 * pulse; g.beginPath(); g.arc(cx, cy, R * 0.72, 0, TAU); g.stroke();
}

/** 상모 꼬리: 끝이 정확히 u 를 가리킨다 */
export function drawTail(g: G, f: Frame, u: number, hot: number, hatY: number) {
  const a1 = angle(u); const n = 22; const pt = (s: number) => { const r = f.R * 0.94 * s ** 0.85; const a = a1 - (1 - s) * 1.75; const m = 1 - s; return { x: f.cx + Math.cos(a) * r, y: f.cy + Math.sin(a) * r + hatY * m * m, a }; };
  const side = (k: number) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n; const q = pt(s); const w = f.n * (0.1 + 0.26 * Math.sin(Math.min(1, s * 1.08) * Math.PI * 0.62)); return { x: q.x + Math.cos(q.a) * w * k, y: q.y + Math.sin(q.a) * w * k }; });
  const A = side(1); const B = side(-1).reverse(); const shape = () => { g.beginPath(); [...A, ...B].forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); };
  g.lineJoin = 'round'; shape(); g.strokeStyle = 'rgba(43,29,51,.55)'; g.lineWidth = 3; g.stroke(); g.fillStyle = hot > 0.5 ? '#ffe08a' : '#ffffff'; g.fill();
  const q = spot(f, u, f.R * 0.94); const o = spot(f, u, f.R * 1.09); const i = spot(f, u, f.R * 0.74);
  g.strokeStyle = 'rgba(43,29,51,.75)'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(i.x, i.y); g.lineTo(o.x, o.y); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(q.x, q.y, f.n * 0.36, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
}

const NAME: Record<Hit, string> = { K: '쿵', T: '덕', D: '덩', A: '쿵' };
function face(g: G, x: number, y: number, r: number, k: Hit) {
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(2, r * 0.14);
  if (k === 'T') { box(g, x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.42); g.fillStyle = BLUE; g.fill(); g.stroke(); }
  else if (k === 'D') { g.beginPath(); g.arc(x, y, r * 1.16, 0, TAU); g.fillStyle = GOLD; g.fill(); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.9, Math.PI / 2, -Math.PI / 2); g.fillStyle = RED; g.fill(); g.beginPath(); g.arc(x, y, r * 0.9, -Math.PI / 2, Math.PI / 2); g.fillStyle = BLUE; g.fill(); }
  else { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = RED; g.fill(); g.stroke(); }
  g.font = `900 ${r * 1.02}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = r * 0.16; g.strokeText(NAME[k], x, y + r * 0.04); g.fillText(NAME[k], x, y + r * 0.04);
}
/** near = 칠 때까지 남은 ms (다음 점에만): 고리가 오므라들어 딱 겹치면 친다. clear = 가까워질수록 또렷이 (0~1) */
export function drawNote(g: G, f: Frame, n: RhNote, alpha: number, near: number | null, clear: number) {
  const q = spot(f, n.u, f.R * 0.94); const r = f.n * (0.84 + 0.16 * clear); g.globalAlpha = alpha * (0.5 + 0.5 * clear);
  if (n.grace) { const b = spot(f, n.u - 0.03, f.R * 0.94 + f.n * 0.95); g.fillStyle = BLUE; g.beginPath(); g.arc(b.x, b.y, r * 0.27, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
  face(g, q.x, q.y, r, n.k);
  if (near !== null && near > 0 && near < 520) { const m = near / 520; g.globalAlpha = 1 - m * 0.7; g.strokeStyle = n.k === 'T' ? BLUE : n.k === 'D' ? '#d98e00' : RED; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.y, r * (1.18 + 1.5 * m), 0, TAU); g.stroke(); }
  g.globalAlpha = 1;
}
export function drawRoll(g: G, f: Frame, r: RhRoll, alpha: number, u: number, n: number, one: boolean) {
  const a0 = angle(r.u) + 0.1; const a1 = angle(r.v) - 0.3; g.globalAlpha = alpha; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = f.n * 1.5; g.beginPath(); g.arc(f.cx, f.cy, f.R * 0.94, a0, a1); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = f.n * 1.2; g.stroke();
  if (u > r.u) { g.strokeStyle = '#fff3bf'; g.beginPath(); g.arc(f.cx, f.cy, f.R * 0.94, a0, Math.min(a1, angle(u))); g.stroke(); }
  const k = Math.max(1, Math.floor(((r.v - r.u - 0.064) * TAU * f.R) / (f.n * 1.25))); for (let i = 0; i < k; i++) { const q = spot(f, r.u + 0.016 + ((i + 0.5) / k) * (r.v - r.u - 0.064), f.R * 0.94); g.font = `900 ${f.n * 0.85}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText(one ? '두' : k > 4 ? '두' : '더러러러'[i] ?? '러', q.x, q.y); }
  if (n > 0 && u >= r.u) { const q = spot(f, (r.u + r.v) / 2, f.R * 0.6); label(g, q.x, q.y, `${n}`, f.n * 1.3, '#ffe066'); } g.globalAlpha = 1;
}

export interface Bear { bob: number; l: number; r: number; happy: boolean; blink: boolean; sad: boolean }
/** 상모 쓴 꼬마 곰과 장구. l · r = 방금 친 세기 (0~1) */
export function drawBear(g: G, f: Frame, b: Bear): void {
  const s = f.R * 0.0072; g.save(); g.translate(f.cx, f.cy + f.R * 0.06); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = 3.4;
  g.fillStyle = 'rgba(90,60,30,.22)'; g.beginPath(); g.ellipse(0, 58, 46, 8, 0, 0, TAU); g.fill();
  const y = b.bob * -5; g.translate(0, y);
  // 몸: 흰 저고리에 삼색띠
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-26, 6); g.quadraticCurveTo(-34, 40, -28, 56 - y); g.lineTo(28, 56 - y); g.quadraticCurveTo(34, 40, 26, 6); g.closePath(); g.fill(); g.stroke();
  for (const [x0, x1, col] of [[-22, 20, RED], [22, -20, BLUE]] as const) { g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, 9); g.lineTo(x1, 40); g.stroke(); } g.strokeStyle = INK; g.lineWidth = 3.4;
  // 머리
  g.fillStyle = '#a8703f'; for (const x of [-21, 21]) { g.beginPath(); g.arc(x, -33, 9, 0, TAU); g.fill(); g.stroke(); } g.beginPath(); g.ellipse(0, -14, 31, 27, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#f0d3ac'; g.beginPath(); g.ellipse(0, -5, 14, 10.5, 0, 0, TAU); g.fill();
  g.fillStyle = '#ff9d9d'; for (const x of [-21, 21]) { g.beginPath(); g.ellipse(x, -7, 5, 3.4, 0, 0, TAU); g.fill(); }
  g.fillStyle = INK; g.beginPath(); g.ellipse(0, -9.5, 4, 3, 0, 0, TAU); g.fill(); g.lineWidth = 3; g.strokeStyle = INK;
  for (const x of [-12, 12]) { g.beginPath(); if (b.happy) { g.arc(x, -15, 4.6, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } else if (b.blink) { g.moveTo(x - 4, -16); g.lineTo(x + 4, -16); g.stroke(); } else { g.arc(x, -16, 3.5, 0, TAU); g.fill(); } }
  g.beginPath(); if (b.sad) g.arc(0, 3, 4.5, Math.PI * 1.15, Math.PI * 1.85); else if (b.happy) { g.arc(0, -4, 6, 0.1, Math.PI - 0.1); g.closePath(); g.fillStyle = '#c0392b'; g.fill(); } else g.arc(0, -5, 5, 0.25, Math.PI - 0.25); g.stroke();
  // 상모: 검은 벙거지 · 빨간 방울
  g.lineWidth = 3.4; g.fillStyle = '#3a2f4a'; g.beginPath(); g.ellipse(0, -33, 33, 7, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(0, -34, 19, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 3; g.beginPath(); g.arc(0, -34, 16, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); g.strokeStyle = INK; g.lineWidth = 3; g.fillStyle = RED; g.beginPath(); g.arc(0, -56, 5.5, 0, TAU); g.fill(); g.stroke();
  // 장구: 왼쪽이 북편(빨강), 오른쪽이 채편(파랑)
  g.lineWidth = 3.4; g.fillStyle = '#c23b34'; g.beginPath(); g.moveTo(-36, 18); g.quadraticCurveTo(-10, 25, -7, 32); g.lineTo(7, 32); g.quadraticCurveTo(10, 25, 36, 18); g.lineTo(36, 50); g.quadraticCurveTo(10, 43, 7, 37); g.lineTo(-7, 37); g.quadraticCurveTo(-10, 43, -36, 50); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#ffe6a8'; g.lineWidth = 1.8; g.beginPath(); for (let i = 0; i < 4; i++) { const a = 21 + i * 8.6; g.moveTo(-36, a); g.lineTo(0, 34.5 + (i - 1.5) * 1.6); g.lineTo(36, a + (i % 2 ? -4 : 4)); } g.stroke(); g.strokeStyle = INK; g.lineWidth = 3.4;
  for (const [x, v, col] of [[-37, b.l, RED], [37, b.r, BLUE]] as const) { g.fillStyle = v > 0.05 ? col : '#fff3dc'; g.beginPath(); g.ellipse(x, 34, 8 + 4 * v, 18 + 3 * v, 0, 0, TAU); g.fill(); g.stroke(); }
  // 손: 왼손은 손바닥, 오른손은 가는 채
  const L = 1 - b.l; const Rr = 1 - b.r; for (const [x0, x1, y1] of [[-25, -50 - 9 * L, 30 - 14 * L], [25, 55 + 5 * Rr, 26 - 13 * Rr]] as const) { g.strokeStyle = INK; g.lineWidth = 15; g.beginPath(); g.moveTo(x0, 13); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.stroke(); } g.strokeStyle = INK; g.lineWidth = 3.4; g.fillStyle = '#a8703f'; g.beginPath(); g.arc(-50 - 9 * L, 30 - 14 * L, 8.5, 0, TAU); g.fill(); g.stroke(); const hx = 55 + 5 * Rr; const hy = 26 - 13 * Rr; g.lineWidth = 6; g.beginPath(); g.moveTo(hx, hy); g.lineTo(42 + 7 * Rr, 40 - 34 * Rr); g.stroke(); g.strokeStyle = '#f0c987'; g.lineWidth = 3; g.stroke(); g.strokeStyle = INK; g.lineWidth = 3.4; g.beginPath(); g.arc(hx, hy, 8.5, 0, TAU); g.fill(); g.stroke();
  g.restore();
}

/** 손 자리: 눌러야 하는 쪽을 색으로. 누르면 환해진다 */
export function drawPads(g: G, f: Frame, one: boolean, v: Record<Side, number>) {
  f.pad.forEach((p, i) => {
    const s: Side = i ? 'R' : 'L'; const k = one ? Math.max(v.L, v.R) : v[s]; const col = one || !i ? RED : BLUE; const r = Math.min(30, p.h * 0.3, p.w * 0.3);
    g.save(); g.translate(0, k * 3); box(g, p.x, p.y + 4, p.w, p.h, r); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill(); box(g, p.x, p.y, p.w, p.h, r); g.globalAlpha = 0.5 + 0.5 * k; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.strokeStyle = k > 0.1 ? '#fff' : 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.stroke();
    const x = p.x + p.w / 2; const y = p.y + p.h / 2; const z = Math.min(44, p.h * 0.36, p.w * 0.34); const tall = p.h > z * 2.2;
    label(g, x, y - (tall ? z * 0.32 : 0), one ? '톡!' : i ? '덕' : '쿵', z, '#fff'); if (tall) { g.font = `700 ${Math.max(12, z * 0.36)}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText(one ? '아무 데나' : i ? '오른쪽' : '왼쪽', x, y + z * 0.62); } g.restore();
  });
}
export { label };
