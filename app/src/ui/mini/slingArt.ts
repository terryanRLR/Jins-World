// 🥔 새총 와르르 그림: 하늘과 산 · 새총 · 감자와 호박과 뻥튀기 · 나무와 유리와 돌 · 꼬마 도깨비. 모두 코드로 처음부터 그린다.
// 판의 칸(x 오른쪽 · y 위쪽, 너비 108)을 화면 px 로 바꿔 그린다.
import { AMMO, IMP_R, SL_W, SX, SY, type Ammo, type Mat } from '../../engine/mini/sling';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const box = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

export interface Frame { k: number; ox: number; oy: number; w: number; h: number }
/** 너비가 다 보이고, 위로 적어도 66칸. 세로로 긴 화면에서는 땅을 조금 올린다 */
export function frameSling(w: number, h: number): Frame { const k = Math.max(0.1, Math.min(w / (SL_W + 2), h / 74)); const under = Math.max(8, Math.min(38, (h / k - 74) * 0.3 + 8)); return { k, ox: (w - SL_W * k) / 2, oy: h - under * k, w, h }; }
export const X = (f: Frame, x: number) => f.ox + x * f.k;
export const Y = (f: Frame, y: number) => f.oy - y * f.k;

interface Look { sky: [string, string, string]; far: string; near: string; grass: [string, string]; soil: string; orb: string; night: boolean }
const LOOKS: Look[] = [
  { sky: ['#4aa8ee', '#9edcfb', '#fdf6d8'], far: '#9cc9d8', near: '#6fb48a', grass: ['#9adb52', '#4c9a34'], soil: '#a9703c', orb: '#fff6c9', night: false },
  { sky: ['#4b2b7f', '#e2677c', '#ffd08a'], far: '#a85a8c', near: '#6e3f74', grass: ['#c9c050', '#7d7a24'], soil: '#7a4630', orb: '#ffe9a8', night: false },
  { sky: ['#0a1238', '#22347c', '#5a74bd'], far: '#2c417f', near: '#1c2d5e', grass: ['#4fae86', '#1e6250'], soil: '#4b3f66', orb: '#fff7da', night: true },
];
/** 탑마다 하늘이 바뀐다 */
export function drawBack(g: G, f: Frame, k: number, t: number, full: boolean): void {
  const L = LOOKS[k % LOOKS.length]; const { w, h } = f; const bg = g.createLinearGradient(0, 0, 0, f.oy); L.sky.forEach((c, i) => bg.addColorStop(i / 2, c)); g.fillStyle = bg; g.fillRect(-10, -10, w + 20, h + 20);
  if (L.night) for (let i = 0; i < 40; i++) { g.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin((full ? t / 900 : 0) + i * 2.3)); g.fillStyle = '#fff'; g.beginPath(); g.arc(hash(i) * w, hash(i + 70) * f.oy * 0.65, 0.7 + hash(i + 9) * 1.1, 0, TAU); g.fill(); } g.globalAlpha = 1;
  const R = Math.min(w, h) * 0.07; const ox = w * 0.3; const oy = Math.max(R * 1.6, f.oy * 0.2); const glow = g.createRadialGradient(ox, oy, R * 0.5, ox, oy, R * 4); glow.addColorStop(0, `${L.orb}aa`); glow.addColorStop(1, `${L.orb}00`); g.fillStyle = glow; g.fillRect(ox - R * 4, oy - R * 4, R * 8, R * 8); g.fillStyle = L.orb; g.beginPath(); g.arc(ox, oy, R, 0, TAU); g.fill();
  if (!L.night) for (let i = 0; i < 3; i++) { const z = f.k * (5 + hash(i + k) * 3); const x = ((hash(i * 7 + k) * w + (full ? t / (70 + i * 20) : 0)) % (w + z * 6)) - z * 3; const y = f.oy * (0.12 + 0.2 * hash(i + 3)); g.fillStyle = 'rgba(255,255,255,.72)'; g.beginPath(); for (const [dx, dy, r] of [[-1.1, 0.1, 0.6], [0, -0.2, 0.9], [1.1, 0.1, 0.65], [0.4, 0.25, 0.7]]) { g.moveTo(x + dx * z + r * z, y + dy * z); g.arc(x + dx * z, y + dy * z, r * z, 0, TAU); } g.fill(); }
  // 겹겹이 산. 가까운 산에는 소나무
  for (const [c, top, wave, s] of [[L.far, 27, 9, 3], [L.near, 14, 6, 8]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(-10, f.oy + 4); for (let i = 0; i <= 24; i++) { const u = i / 24; g.lineTo(u * (w + 20) - 10, f.oy - f.k * (top + wave * Math.sin(u * 7 + s + k) + wave * 0.5 * Math.sin(u * 17 + s))); } g.lineTo(w + 10, f.oy + 4); g.fill(); }
  g.fillStyle = L.near; for (let i = 0; i < 7; i++) { const x = hash(i + 20 + k) * w; const z = f.k * (5 + 3 * hash(i + 40)); const y = f.oy - f.k * 9; g.beginPath(); for (let j = 0; j < 3; j++) { g.moveTo(x - z * (0.7 - j * 0.16), y - z * j * 0.6); g.lineTo(x + z * (0.7 - j * 0.16), y - z * j * 0.6); g.lineTo(x, y - z * (j * 0.6 + 1)); } g.fill(); g.fillRect(x - z * 0.1, y - 1, z * 0.2, f.k * 9); }
  // 땅
  g.fillStyle = L.soil; g.fillRect(-10, f.oy, w + 20, h - f.oy + 10); g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < 26; i++) { const x = hash(i + 5) * w; const y = f.oy + f.k * (4 + hash(i + 90) * 18); g.beginPath(); g.ellipse(x, y, f.k * (0.6 + hash(i)), f.k * 0.5, 0, 0, TAU); g.fill(); }
  g.fillStyle = L.grass[1]; g.fillRect(-10, f.oy, w + 20, f.k * 2.6); g.fillStyle = L.grass[0]; g.fillRect(-10, f.oy, w + 20, f.k * 1.5); g.beginPath(); for (let i = 0; i * f.k * 1.6 < w + 20; i++) { const x = i * f.k * 1.6 - 10; const z = f.k * (0.9 + hash(i)); g.moveTo(x, f.oy + 1); g.lineTo(x + f.k * 0.5, f.oy - z); g.lineTo(x + f.k, f.oy + 1); } g.fill();
}

const WOOD = { w: ['#e0a458', '#b9742f', '#7b4517'], t: ['#e8745a', '#c04a36', '#7a2418'], s: ['#b9c0ca', '#8b95a3', '#525b68'], g: ['#d9f6ff', '#8fdcf5', '#3f9fc4'] } as const;
/** 조각 하나. hurt 는 0 ~ 1 (금이 간다) */
export function drawPiece(g: G, f: Frame, m: Mat, x: number, y: number, a: number, w: number, h: number, id: number, hurt: number): void {
  const k = f.k; const [light, mid, dark] = WOOD[m]; g.save(); g.translate(X(f, x), Y(f, y)); g.rotate(-a); const W = w * k; const H = h * k; g.lineJoin = 'round'; g.lineWidth = Math.max(1, k * 0.36); g.strokeStyle = dark;
  if (m === 't') {
    g.beginPath(); g.moveTo(-W / 2, H / 3); g.lineTo(W / 2, H / 3); g.lineTo(0, (-H * 2) / 3); g.closePath(); g.fillStyle = mid; g.fill(); g.stroke(); g.save(); g.clip(); g.fillStyle = light; for (let r = 0; r < 4; r++) for (let i = -5; i < 6; i++) { g.beginPath(); g.arc((i + (r % 2) / 2) * k * 2.4, H / 3 - r * k * 2.1 - k * 0.7, k * 1, 0, Math.PI); g.fill(); } g.restore(); g.restore(); return;
  }
  const r = Math.min(W, H) * (m === 's' ? 0.24 : 0.12); box(g, -W / 2, -H / 2, W, H, r); const c = g.createLinearGradient(0, -H / 2, 0, H / 2); c.addColorStop(0, light); c.addColorStop(1, mid); if (m === 'g') g.globalAlpha = 0.78; g.fillStyle = c; g.fill(); g.globalAlpha = 1;
  g.save(); g.clip(); const long = W > H;
  if (m === 'w') {
    if (Math.min(w, h) > 5) { g.strokeStyle = 'rgba(96,52,16,.55)'; g.lineWidth = k * 0.9; g.strokeRect(-W / 2 + k * 0.8, -H / 2 + k * 0.8, W - k * 1.6, H - k * 1.6); g.beginPath(); g.moveTo(-W / 2, H / 2); g.lineTo(W / 2, -H / 2); g.stroke(); } else { g.strokeStyle = 'rgba(110,60,20,.5)'; g.lineWidth = Math.max(0.8, k * 0.22); for (const o of [-0.2, 0.18]) { g.beginPath(); if (long) { g.moveTo(-W / 2, H * o); g.quadraticCurveTo(0, H * (o + 0.2 * (hash(id) - 0.5)), W / 2, H * o); } else { g.moveTo(W * o, -H / 2); g.quadraticCurveTo(W * (o + 0.2 * (hash(id) - 0.5)), 0, W * o, H / 2); } g.stroke(); } }
  } else if (m === 's') { g.fillStyle = 'rgba(60,70,85,.3)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((hash(id + i) - 0.5) * W, (hash(id + i + 9) - 0.5) * H, k * (0.4 + hash(i)), 0, TAU); g.fill(); } g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-W / 2, -H / 2, W, k * 0.7); } else { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1, k * 0.5); for (const o of [0.2, 0.42]) { const z = Math.min(W, H); g.beginPath(); g.moveTo(-W / 2 + z * o, H / 2); g.lineTo(-W / 2 + z * (o + 0.6), H / 2 - z * 0.9); g.stroke(); } }
  if (hurt > 0.15) { g.strokeStyle = m === 'g' ? '#2f7d9c' : 'rgba(40,20,5,.8)'; g.lineWidth = Math.max(1, k * 0.3); const n = 1 + Math.floor(hurt * 3); for (let i = 0; i < n; i++) { let px = (hash(id + i * 3) - 0.5) * W; let py = (hash(id + i * 5) - 0.5) * H; g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 4; j++) { px += (hash(id + i + j * 7) - 0.5) * k * 5; py += (hash(id + i * 2 + j * 11) - 0.5) * k * 5; g.lineTo(px, py); } g.stroke(); } }
  g.restore(); box(g, -W / 2, -H / 2, W, H, r); g.stroke(); g.restore();
}

const SKIN = [['#ff9d7a', '#d8553a'], ['#7fc8f8', '#2f80c8'], ['#9be08a', '#3f9a4a'], ['#d9a6f5', '#8a4fc0']];
/** 꼬마 도깨비: 뿔 하나, 곱슬머리, 송곳니. look 은 바라보는 쪽(-1 ~ 1), scared 면 눈이 커진다 */
export function drawImp(g: G, x: number, y: number, R: number, a: number, id: number, clock: number, look: [number, number], scared: boolean): void {
  const [c, d] = SKIN[id % SKIN.length]; g.save(); g.translate(x, y); g.rotate(-a); g.lineJoin = 'round'; g.lineCap = 'round'; const line = Math.max(1, R * 0.12);
  g.fillStyle = '#ffd43b'; g.strokeStyle = '#8a5a00'; g.lineWidth = line * 0.8; g.beginPath(); g.moveTo(-R * 0.24, -R * 0.82); g.lineTo(R * 0.02, -R * 1.5); g.lineTo(R * 0.28, -R * 0.82); g.closePath(); g.fill(); g.stroke();
  const s = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.1); s.addColorStop(0, '#fff'); s.addColorStop(0.25, c); s.addColorStop(1, d); g.fillStyle = s; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.strokeStyle = 'rgba(40,15,30,.75)'; g.lineWidth = line; g.stroke();
  g.fillStyle = '#4a2c1a'; g.beginPath(); for (const u of [-0.62, -0.3, 0.34, 0.64]) { g.moveTo(u * R + R * 0.24, -R * (0.92 - u * u * 0.6)); g.arc(u * R, -R * (0.92 - u * u * 0.6), R * 0.24, 0, TAU); } g.fill();
  const wink = !scared && (clock / 1000 + id * 1.7) % 3.4 < 0.13; for (const u of [-0.36, 0.36]) { if (wink) { g.strokeStyle = '#2b1520'; g.lineWidth = line; g.beginPath(); g.moveTo((u - 0.18) * R, -R * 0.1); g.lineTo((u + 0.18) * R, -R * 0.1); g.stroke(); continue; } const e = scared ? 0.32 : 0.26; g.fillStyle = '#fff'; g.beginPath(); g.arc(u * R, -R * 0.12, R * e, 0, TAU); g.fill(); g.fillStyle = '#231018'; g.beginPath(); g.arc((u + look[0] * 0.1) * R, (-0.12 + look[1] * 0.1) * R, R * (scared ? 0.11 : 0.15), 0, TAU); g.fill(); }
  g.fillStyle = '#6b1626'; g.beginPath(); if (scared) g.ellipse(0, R * 0.46, R * 0.2, R * 0.26, 0, 0, TAU); else { g.moveTo(-R * 0.4, R * 0.3); g.quadraticCurveTo(0, R * 0.86, R * 0.4, R * 0.3); g.closePath(); } g.fill();
  if (!scared) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-R * 0.3, R * 0.31); g.lineTo(-R * 0.08, R * 0.31); g.lineTo(-R * 0.19, R * 0.56); g.fill(); } g.fillStyle = 'rgba(255,90,110,.45)'; for (const u of [-0.7, 0.7]) { g.beginPath(); g.arc(u * R, R * 0.24, R * 0.15, 0, TAU); g.fill(); } g.restore();
}
export const impR = (f: Frame) => IMP_R * f.k * 1.06;

/** 날리는 것. 둥근 크기는 셈과 같다 */
export function drawAmmo(g: G, x: number, y: number, k: number, kind: Ammo, a: number, clock = 0, hot = false): void {
  const R = AMMO[kind].r * k; g.save(); g.translate(x, y); g.rotate(-a); g.lineJoin = 'round'; g.strokeStyle = 'rgba(50,25,8,.8)'; g.lineWidth = Math.max(1, R * 0.12);
  const ball = (light: string, mid: string, dark: string, sx = 1, sy = 1) => { const s = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.15); s.addColorStop(0, light); s.addColorStop(0.45, mid); s.addColorStop(1, dark); g.fillStyle = s; g.beginPath(); g.ellipse(0, 0, R * sx, R * sy, 0, 0, TAU); g.fill(); g.stroke(); };
  const eyes = (y0: number) => { for (const u of [-0.3, 0.3]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(u * R, y0 * R, R * 0.2, 0, TAU); g.fill(); g.fillStyle = '#2a1608'; g.beginPath(); g.arc((u + 0.05) * R, y0 * R, R * 0.11, 0, TAU); g.fill(); } g.strokeStyle = '#2a1608'; g.lineWidth = Math.max(1, R * 0.1); g.beginPath(); g.arc(0.03 * R, (y0 + 0.3) * R, R * 0.2, 0.2, Math.PI - 0.2); g.stroke(); };
  if (kind === 'p') { ball('#f6dca6', '#d9a55a', '#a06a2c', 1.1, 0.94); g.fillStyle = 'rgba(110,65,20,.6)'; for (const [u, v] of [[0.62, 0.3], [-0.6, 0.42], [0.45, -0.55]]) { g.beginPath(); g.ellipse(u * R, v * R, R * 0.1, R * 0.06, 0.5, 0, TAU); g.fill(); } eyes(-0.12); } else if (kind === 'h') {
    ball('#ffd08a', '#ff922b', '#c2540a'); g.strokeStyle = 'rgba(150,60,0,.6)'; g.lineWidth = R * 0.09; for (const u of [0.32, 0.72]) { g.beginPath(); g.ellipse(0, 0, R * u, R * 0.97, 0, 0, TAU); g.stroke(); } g.fillStyle = '#5c8a2e'; box(g, -R * 0.13, -R * 1.24, R * 0.26, R * 0.36, R * 0.06); g.fill(); eyes(-0.05);
  } else { if (hot) { g.fillStyle = `rgba(255,120,60,${0.25 + 0.2 * Math.sin(clock / 60)})`; g.beginPath(); g.arc(0, 0, R * 1.7, 0, TAU); g.fill(); } g.fillStyle = '#fff3cf'; g.beginPath(); for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU; g.moveTo(Math.cos(q) * R * 0.72 + R * 0.36, Math.sin(q) * R * 0.72); g.arc(Math.cos(q) * R * 0.72, Math.sin(q) * R * 0.72, R * 0.36, 0, TAU); } g.fill(); g.strokeStyle = 'rgba(190,140,50,.7)'; g.stroke(); g.fillStyle = '#fff8e2'; g.beginPath(); g.arc(0, 0, R * 0.8, 0, TAU); g.fill(); g.fillStyle = '#e8590c'; g.font = `900 ${R * 1.05}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.rotate(a); g.fillText('뻥', 0, R * 0.08); }
  g.restore();
}

/** 새총. px, py 는 고무줄이 늘어난 자리 (판의 칸). part 로 뒤와 앞을 나눠 그린다 */
export function drawSling(g: G, f: Frame, px: number, py: number, color: string, part: 'back' | 'front'): void {
  const k = f.k; const at = (x: number, y: number) => [X(f, x), Y(f, y)] as const; const [L, R] = [at(SX - 3.4, SY + 1.4), at(SX + 3.4, SY + 1.4)]; const [cx, cy] = at(px, py); g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const band = (from: readonly [number, number]) => { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = k * 1.5; g.beginPath(); g.moveTo(...from); g.lineTo(cx - k * 1.6, cy + k * 0.9); g.stroke(); g.strokeStyle = color; g.lineWidth = k * 0.95; g.beginPath(); g.moveTo(...from); g.lineTo(cx - k * 1.6, cy + k * 0.9); g.stroke(); };
  if (part === 'back') { band(R); g.fillStyle = '#6b3f1d'; g.beginPath(); g.ellipse(cx - k * 1.1, cy + k * 0.6, k * 2.3, k * 2.1, 0.5, 0, TAU); g.fill(); for (const [c, w] of [['#5b3212', 3.4], ['#a5662c', 2.3], ['#c98a48', 0.7]] as const) { g.strokeStyle = c; g.lineWidth = k * w; const [bx, by] = at(SX, -0.5); const [mx, my] = at(SX, SY - 5.4); g.beginPath(); g.moveTo(bx, by); g.lineTo(mx, my); g.quadraticCurveTo(L[0], my, L[0], L[1]); g.moveTo(mx, my); g.quadraticCurveTo(R[0], my, R[0], R[1]); g.stroke(); } } else { band(L); }
  g.restore();
}
/** 폭죽처럼 퍼지는 뻥 */
export function drawBang(g: G, f: Frame, x: number, y: number, r: number, u: number): void { const R = r * f.k * (0.3 + 0.8 * (1 - (1 - u) ** 3)); g.save(); g.globalAlpha = 1 - u; g.translate(X(f, x), Y(f, y)); g.fillStyle = '#fff3bf'; g.strokeStyle = '#ff922b'; g.lineWidth = f.k; g.beginPath(); for (let i = 0; i < 22; i++) { const q = (i / 22) * TAU; const z = R * (i % 2 ? 0.66 : 1); if (i) g.lineTo(Math.cos(q) * z, Math.sin(q) * z); else g.moveTo(z, 0); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
