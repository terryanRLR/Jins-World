// 새해 불꽃놀이 그림: 밤하늘 넷(강마을 · 바닷가 · 산골 · 놀이공원), 대포, 올라가는 불꽃, 소원 등불. 모두 코드로 그린다.
// 배경은 크기가 바뀔 때만 한 번 그려 두고, 물에는 불꽃 그림판을 뒤집어 비춘다.
import { FW_H, FW_W, MOUTH, RAINBOW, TUBES } from '../../engine/mini/firework';
import type { Blaze } from './blaze';
type G = CanvasRenderingContext2D; const TAU = Math.PI * 2;

export interface Frame { w: number; h: number; k: number; kx: number; ox: number; oy: number; /** 터지는 그림을 이만큼 크게 (옆으로 넓으면 조금 더) */ z: number }
/** 세로는 꽉 차게, 옆으로 넓으면 대포 사이를 벌린다 */
export function frameFire(w: number, h: number): Frame { const k = Math.min(w / FW_W, h / FW_H); const kx = Math.min(w / FW_W, k * 2.1); return { w, h, k, kx, ox: (w - kx * FW_W) / 2, oy: h - k * FW_H, z: k * (kx > k * 1.3 ? 1.35 : 1.12) }; }
export const X = (f: Frame, x: number) => f.ox + x * f.kx;
export const Y = (f: Frame, y: number) => f.oy + y * f.k;
/** 물이 시작되는 높이 · 이 아래는 대포 (칸) */
export const SHORE = 106; export const QUAY = MOUTH - 2; export const PAD = 112;
/** 누른 자리의 대포 (하늘이면 −1) */
export function tubeAt(f: Frame, x: number, y: number): number { if (y < Y(f, PAD)) return -1; let best = 0; TUBES.forEach((t, i) => { if (Math.abs(X(f, t) - x) < Math.abs(X(f, TUBES[best]) - x)) best = i; }); return best; }

export function label(g: G, x: number, y: number, text: string, size: number, c = '#fff') { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.24; g.strokeStyle = 'rgba(8,8,30,.8)'; g.strokeText(text, x, y); g.fillStyle = c; g.fillText(text, x, y); }

const SKIES: [string, string, string][] = [['#0a0e33', '#232a6b', '#6a4a8c'], ['#071a36', '#143f6b', '#2f7f94'], ['#0b1233', '#24407a', '#7fa3cf'], ['#1a0b38', '#4a1f6e', '#b0508a']];
const hash = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** 밤하늘 한 장. 크기 · 판이 같으면 다시 안 그린다 */
export class Backdrop {
  private c: HTMLCanvasElement | null = null; private key = '';
  get(f: Frame, board: number, dots: number, mk: () => HTMLCanvasElement = () => document.createElement('canvas')): HTMLCanvasElement {
    const key = `${f.w}:${f.h}:${board}:${dots}`; if (this.c && this.key === key) return this.c; const c = (this.c ??= mk()); this.key = key; c.width = Math.max(1, Math.round(f.w * dots)); c.height = Math.max(1, Math.round(f.h * dots)); const g = c.getContext?.('2d'); if (g) { g.setTransform(dots, 0, 0, dots, 0, 0); paintSky(g, f, board); } return c;
  }
}
function paintSky(g: G, f: Frame, board: number) {
  const { w, h, k } = f; const [a, b, c] = SKIES[board] ?? SKIES[0]; const shore = Y(f, SHORE); const s = g.createLinearGradient(0, 0, 0, shore); s.addColorStop(0, a); s.addColorStop(0.62, b); s.addColorStop(1, c); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; const stars = Math.round(Math.min(150, (w * shore) / 2_600)); for (let i = 0; i < stars; i++) { g.globalAlpha = 0.25 + 0.6 * hash(i + 300); const r = 0.5 + 1.1 * hash(i + 600) ** 3; g.beginPath(); g.arc(hash(i) * w, hash(i + 99) ** 1.4 * shore * 0.9, r, 0, TAU); g.fill(); } g.globalAlpha = 1;
  // 달
  const mx = w * (board === 1 ? 0.2 : 0.82); const my = Math.max(k * 13, shore * 0.13); const mr = k * 6; const m = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3.4); m.addColorStop(0, 'rgba(255,244,200,.45)'); m.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = m; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8); g.fillStyle = '#fff3c9'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill(); g.fillStyle = 'rgba(214,190,130,.45)'; for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.35, -0.3, 0.11]]) { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); g.fill(); }
  // 먼 산: 옆으로 넓어도 이어지게 화면 px 로 (봉우리는 위가 뾰족하게)
  const hill = (base: number, high: number, step: number, c0: string, seed: number, sharp: boolean, snow = false) => {
    const pts: [number, number][] = []; for (let x = -step; x <= w + step * 2; x += step) pts.push([x + (hash(seed + x) - 0.5) * step * 0.5, Y(f, base) - k * high * (0.45 + 0.55 * hash(seed + pts.length * 3))]);
    g.fillStyle = c0; g.beginPath(); g.moveTo(-step, shore + 2); if (sharp) for (let i = 0; i < pts.length; i++) { g.lineTo(pts[i][0], pts[i][1]); if (pts[i + 1]) g.lineTo((pts[i][0] + pts[i + 1][0]) / 2, Y(f, base) - k * high * 0.12); } else { g.lineTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]; const q = pts[i]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } } g.lineTo(w + step * 2, shore + 2); g.fill();
    if (snow) for (const [x, y] of pts) { const z = k * high * 0.24; g.fillStyle = 'rgba(240,248,255,.9)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + z * 0.62, y + z); g.lineTo(x + z * 0.2, y + z * 0.72); g.lineTo(x - z * 0.12, y + z * 1.05); g.lineTo(x - z * 0.6, y + z * 0.85); g.fill(); }
  };
  if (board === 2) { hill(SHORE, 40, k * 30, '#41608f', 5, true, true); hill(SHORE, 22, k * 22, '#2b4470', 40, true, true); } else if (board === 1) hill(SHORE, 9, k * 40, '#12395c', 9, false); else { hill(SHORE, 26, k * 34, board === 3 ? '#3a1c5e' : '#2a2a66', 5, false); hill(SHORE, 15, k * 24, board === 3 ? '#28124a' : '#1b1d4c', 33, false); }
  // 물
  const quay = Y(f, QUAY); const t = g.createLinearGradient(0, shore, 0, quay); t.addColorStop(0, board === 2 ? '#8fb6de' : board === 3 ? '#5b2a74' : board === 1 ? '#1f6b86' : '#3b3a80'); t.addColorStop(1, board === 2 ? '#4a78ad' : board === 3 ? '#1f0f3d' : board === 1 ? '#0a2f4a' : '#121340'); g.fillStyle = t; g.fillRect(0, shore, w, quay - shore + 1);
  // 물가의 마을
  const dark = board === 3 ? '#180a30' : board === 2 ? '#1c2f52' : board === 1 ? '#092238' : '#0f1034'; const lit = '#ffd97a'; const n = Math.ceil(w / (k * 12)) + 1;
  if (board === 0 || board === 2) for (let i = 0; i < n; i++) {
    const x = i * k * 12 + (hash(i + 7) - 0.5) * k * 4; const hh = k * (5 + 3 * hash(i + 20)); const ww = k * (6 + 3 * hash(i + 31)); if (hash(i + 55) < 0.2) { pine(g, x, shore + 1, k * 9, dark, board === 2); continue; }
    g.fillStyle = dark; g.fillRect(x - ww / 2, shore - hh, ww, hh + 1); g.beginPath(); g.moveTo(x - ww * 0.72, shore - hh + k * 0.4); g.quadraticCurveTo(x - ww * 0.4, shore - hh - k * 0.8, x - ww * 0.28, shore - hh - k * 2.8); g.lineTo(x + ww * 0.28, shore - hh - k * 2.8); g.quadraticCurveTo(x + ww * 0.4, shore - hh - k * 0.8, x + ww * 0.72, shore - hh + k * 0.4); g.fill(); if (board === 2) { g.fillStyle = '#e8f3ff'; g.beginPath(); g.moveTo(x - ww * 0.5, shore - hh - k * 0.8); g.lineTo(x - ww * 0.28, shore - hh - k * 3); g.lineTo(x + ww * 0.28, shore - hh - k * 3); g.lineTo(x + ww * 0.5, shore - hh - k * 0.8); g.fill(); }
    g.fillStyle = lit; const s2 = k * 1.4; for (const u of [-0.2, 0.2]) if (hash(i * 3 + u * 50) > 0.25) g.fillRect(x + u * ww - s2 / 2, shore - hh * 0.62, s2, s2 * 1.1);
  }
  if (board === 1) { // 등대와 작은 배
    const x = w * 0.86; const y = shore; g.fillStyle = dark; g.beginPath(); g.ellipse(x, y + k, k * 13, k * 4, 0, Math.PI, 0); g.fill(); g.fillStyle = '#f3efe6'; g.beginPath(); g.moveTo(x - k * 2.4, y - k * 2); g.lineTo(x - k * 1.5, y - k * 17); g.lineTo(x + k * 1.5, y - k * 17); g.lineTo(x + k * 2.4, y - k * 2); g.fill(); g.fillStyle = '#e0454f'; for (const u of [0.18, 0.55]) { const y0 = y - k * 2 - k * 15 * u; g.fillRect(x - k * (2.2 - u * 0.8), y0 - k * 3, k * (4.4 - u * 1.6), k * 2.8); } g.fillStyle = '#ffe9a0'; g.fillRect(x - k * 1.2, y - k * 19.6, k * 2.4, k * 2.6); g.fillStyle = '#e0454f'; g.beginPath(); g.moveTo(x - k * 2, y - k * 19.4); g.lineTo(x, y - k * 22.4); g.lineTo(x + k * 2, y - k * 19.4); g.fill();
    for (const [u, z] of [[0.18, 1], [0.52, 0.7]] as const) { const bx = w * u; const by = shore + k * 3.4 * z; g.fillStyle = dark; g.beginPath(); g.moveTo(bx - k * 5 * z, by - k * 1.6 * z); g.lineTo(bx + k * 5 * z, by - k * 1.6 * z); g.lineTo(bx + k * 3.4 * z, by + k * z); g.lineTo(bx - k * 3.4 * z, by + k * z); g.fill(); g.fillStyle = '#e8edf5'; g.beginPath(); g.moveTo(bx, by - k * 10 * z); g.lineTo(bx + k * 4 * z, by - k * 2.2 * z); g.lineTo(bx, by - k * 2.2 * z); g.fill(); }
  }
  if (board === 3) { // 커다란 관람차와 천막
    const x = w * 0.2; const r = k * 14; const y = shore - r - k * 3; g.strokeStyle = '#ff9ad1'; g.lineWidth = Math.max(1, k * 0.6); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.globalAlpha = 0.6; for (let i = 0; i < 6; i++) { const q = (i * Math.PI) / 6; g.beginPath(); g.moveTo(x - Math.cos(q) * r, y - Math.sin(q) * r); g.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); g.stroke(); } g.globalAlpha = 1; ['#ffd43b', '#74c0fc', '#8ce99a', '#ff8787'].forEach((cc, j) => { g.fillStyle = cc; for (let i = j; i < 12; i += 4) { const q = (i / 12) * TAU; g.beginPath(); g.arc(x + Math.cos(q) * r, y + Math.sin(q) * r, k * 1.5, 0, TAU); g.fill(); } }); g.strokeStyle = dark; g.lineWidth = k * 1.3; g.beginPath(); g.moveTo(x - k * 7, shore); g.lineTo(x, y); g.lineTo(x + k * 7, shore); g.stroke();
    for (let i = 0; i < n; i++) { const tx = w * 0.42 + i * k * 15; const ww = k * (10 + 3 * hash(i)); g.fillStyle = dark; g.fillRect(tx - ww * 0.42, shore - k * 6, ww * 0.84, k * 6.5); for (let s3 = 0; s3 < 4; s3++) { g.fillStyle = s3 % 2 ? '#fff1d6' : ['#ff6b8a', '#5aa9ff', '#ffb347'][i % 3]; g.beginPath(); g.moveTo(tx, shore - k * 13); g.lineTo(tx - ww / 2 + (ww / 4) * s3, shore - k * 6); g.lineTo(tx - ww / 2 + (ww / 4) * (s3 + 1), shore - k * 6); g.fill(); } g.fillStyle = lit; g.fillRect(tx - k * 1.1, shore - k * 4, k * 2.2, k * 4); }
  }
  // 앞쪽 부두
  g.fillStyle = board === 2 ? '#dfeaf7' : board === 1 ? '#6b4a33' : board === 3 ? '#3b1d54' : '#33284f'; g.fillRect(0, quay, w, h - quay); g.fillStyle = board === 2 ? '#ffffff' : 'rgba(255,255,255,.16)'; g.fillRect(0, quay, w, Math.max(2, k * 1.1));
  if (board !== 2) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = 0; x < w; x += k * 11) g.fillRect(x, quay + k * 1.2, Math.max(1, k * 0.4), h - quay); }
}
function pine(g: G, x: number, y: number, s: number, c: string, snow: boolean) { g.fillStyle = c; for (let i = 0; i < 3; i++) { const q = s * (0.5 - i * 0.12); const yy = y - s * (0.18 + i * 0.26); g.fillStyle = c; g.beginPath(); g.moveTo(x - q, yy); g.lineTo(x, yy - s * 0.42); g.lineTo(x + q, yy); g.fill(); if (snow) { g.fillStyle = '#e8f3ff'; g.beginPath(); g.moveTo(x - q * 0.35, yy - s * 0.27); g.lineTo(x, yy - s * 0.42); g.lineTo(x + q * 0.35, yy - s * 0.27); g.fill(); } } g.fillStyle = c; g.fillRect(x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.2); }

/** 물에 비친 불꽃: 꼬리 그림판을 뒤집어 물 위에 눌러 그린다 */
export function drawMirror(g: G, f: Frame, b: Blaze) {
  const top = Y(f, SHORE); const high = Y(f, QUAY) - top; if (high <= 0 || !b.count || b.layer.width < 2) return; const src = (b.layer.height * top) / f.h;
  g.save(); g.beginPath(); g.rect(0, top, f.w, high); g.clip(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.42; g.translate(0, top + high); g.scale(1, -1); g.drawImage(b.layer, 0, 0, b.layer.width, src, 0, 0, f.w, high); g.restore();
}

/** 색마다의 무늬: 색이 안 보여도(흑백 · 색약) 알 수 있게 */
function mark(g: G, c: number, x: number, y: number, r: number) {
  g.beginPath(); if (c === 0) for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2; const q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } else if (c === 1) g.arc(x, y, r * 0.72, 0, TAU); else if (c === 2) { g.moveTo(x, y - r * 0.9); g.lineTo(x + r * 0.9, y + r * 0.65); g.lineTo(x - r * 0.9, y + r * 0.65); } else if (c === 3) { g.moveTo(x, y - r); g.lineTo(x + r * 0.72, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.72, y); } else { const q = r * 0.3; g.rect(x - q, y - r * 0.9, q * 2, r * 1.8); g.rect(x - r * 0.9, y - q, r * 1.8, q * 2); } g.closePath(); g.fill();
}
/** 불꽃 공 하나 (대포에 얹힌 것 · 날아가는 것) */
export function drawShell(g: G, b: Blaze, c: number, x: number, y: number, r: number, clock = 0) {
  if (r <= 0) return; if (c === RAINBOW) { for (let i = 0; i < 5; i++) { g.fillStyle = b.tint([0, 3, 2, 1, 4][i]); g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, (i / 5) * TAU + clock / 600, ((i + 1.05) / 5) * TAU + clock / 600); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r * 0.42, 0, TAU); g.fill(); } else { g.fillStyle = b.tint(c); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = b.grey ? '#222' : 'rgba(255,255,255,.95)'; mark(g, c, x, y, r * 0.6); }
  g.strokeStyle = 'rgba(10,8,30,.65)'; g.lineWidth = Math.max(1, r * 0.16); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = r * 0.14; g.beginPath(); g.arc(x, y, r * 0.8, Math.PI * 1.1, Math.PI * 1.45); g.stroke();
}

/** 소원 등불. lit 은 밝혀진 뒤 지난 ms (−1 이면 아직) */
export function drawLamp(g: G, b: Blaze, x: number, y: number, k: number, gold: boolean, a: number, sway: number, lit: number) {
  const s = k * (gold ? 1.25 : 1) * (lit >= 0 ? 1 + 0.35 * Math.sin(Math.min(1, lit / 260) * Math.PI) : 1); g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(sway); const on = lit >= 0;
  if (on || gold) { g.globalCompositeOperation = 'lighter'; const r = s * (on ? 11 : 7); g.globalAlpha = a * (on ? 0.8 : 0.4); g.drawImage(b.halo(on ? 6 : 3), -r, -r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; }
  g.beginPath(); g.moveTo(-s * 2.7, -s * 3); g.quadraticCurveTo(0, -s * 5, s * 2.7, -s * 3); g.lineTo(s * 2, s * 2.8); g.lineTo(-s * 2, s * 2.8); g.closePath(); g.fillStyle = b.grey ? (on ? '#fff' : '#8a8a8a') : on ? '#ffd76a' : gold ? '#f0b429' : '#c9707a'; g.fill(); g.lineWidth = Math.max(1, s * 0.45); g.strokeStyle = 'rgba(40,16,40,.75)'; g.stroke();
  g.fillStyle = on ? '#fff6cf' : 'rgba(255,236,190,.5)'; g.beginPath(); g.ellipse(0, s * 0.6, s * 1.05, s * 1.6, 0, 0, TAU); g.fill(); g.restore();
}

export interface TubeLook { c: number; /** 얹힌 지 (ms) */ since: number; /** 누르는 힘 (−1 이면 안 누름) */ p: number; kick: number; /** 이어 갈 수 있는 색 */ good: boolean; hot: boolean }
export function drawTube(g: G, f: Frame, b: Blaze, i: number, l: TubeLook, clock: number) {
  const { k } = f; const x = X(f, TUBES[i]); const y = Y(f, MOUTH) + k * (l.p >= 0 ? 1.4 + l.p * 1.3 : 0) - k * 0 + l.kick * k * 2.4; const w = k * 8.4; const bottom = Y(f, FW_H - 3); const shake = l.p >= 0.98 ? Math.sin(clock / 18) * k * 0.25 : 0;
  g.save(); g.translate(shake, 0); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, bottom, w * 1.25, k * 2.4, 0, 0, TAU); g.fill();
  if (l.good && l.c >= 0 && l.p < 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 + 0.2 * Math.sin(clock / 180); const r = k * 15; g.drawImage(b.halo(l.c === RAINBOW ? 5 : l.c), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  // 얹힌 불꽃: 대포 위로 반쯤 보인다
  if (l.c >= 0) { const up = Math.min(1, l.since / 170); drawShell(g, b, l.c, x, y - k * 1.8 + (1 - up) * k * 7, k * 5.4 * (0.6 + 0.4 * up), clock); }
  const body = g.createLinearGradient(x - w, 0, x + w, 0); const warm = l.hot; body.addColorStop(0, warm ? '#7d2030' : '#5a2f26'); body.addColorStop(0.35, warm ? '#f0596b' : '#c4714a'); body.addColorStop(1, warm ? '#6b1626' : '#4a231d'); g.fillStyle = body; g.beginPath(); g.moveTo(x - w * 0.86, y + k * 1.6); g.lineTo(x + w * 0.86, y + k * 1.6); g.lineTo(x + w * 0.98, bottom); g.lineTo(x - w * 0.98, bottom); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,8,24,.8)'; g.lineWidth = Math.max(1.5, k * 0.5); g.stroke();
  g.fillStyle = '#ffd43b'; for (const q of [0.05, 0.62]) { const yy = y + k * 1.6 + (bottom - y - k * 1.6) * q; const ww = w * (0.9 + 0.1 * q); g.fillRect(x - ww, yy, ww * 2, k * 2.2); g.strokeRect(x - ww, yy, ww * 2, k * 2.2); }
  // 힘: 대포 몸에 차오르는 띠
  if (l.p >= 0) { const top = y + k * 5.4; const high = bottom - top - k * 1.6; const c = l.p > 0.93 ? '#ffe066' : '#8ce9ff'; g.fillStyle = 'rgba(10,8,30,.65)'; g.fillRect(x - k * 2.2, top, k * 4.4, high); g.fillStyle = c; g.fillRect(x - k * 1.7, top + high * (1 - l.p) + k * 0.4, k * 3.4, Math.max(0, high * l.p - k * 0.8)); }
  g.restore();
}
/** 누르는 동안: 어디까지 올라갈지 점선과 고리로 */
export function drawAim(g: G, f: Frame, x0: number, x: number, top: number, clock: number, far: boolean) {
  const n = 9; g.fillStyle = '#fff'; if (far) for (let i = 1; i < n; i++) { const u = i / n; g.globalAlpha = 0.55 * u; g.beginPath(); g.arc(X(f, x0 + (x - x0) * u), Y(f, top + (MOUTH - 7 - top) * (1 - u) ** 2), f.k * 0.55, 0, TAU); g.fill(); } g.globalAlpha = 0.85; g.strokeStyle = '#ffe066'; g.lineWidth = Math.max(1.5, f.k * 0.5); g.setLineDash([f.k * 1.6, f.k * 1.3]); g.lineDashOffset = -clock / 40; g.beginPath(); g.arc(X(f, x), Y(f, top), f.k * 4.4, 0, TAU); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
}
/** 올라가는 불꽃과, 꼭대기에서 딱 모이는 고리. off 는 꼭대기까지 남은 때 (ms, 빠르면 −) */
export function drawRocket(g: G, f: Frame, b: Blaze, c: number, x: number, y: number, u: number, off: number, just: number, ok: number, clock: number, near: boolean) {
  const { k } = f; const cx = X(f, x); const cy = Y(f, y); const r = k * 3; const hit = Math.abs(off) <= just; const fine = Math.abs(off) <= ok;
  if (hit || fine) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = hit ? 0.9 : 0.4; const q = k * (hit ? 13 : 9); g.drawImage(b.halo(hit ? 3 : 5), cx - q, cy - q, q * 2, q * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  drawShell(g, b, c, cx, cy, r, clock);
  if (u > 0.3 && off < just) { const far = Math.max(0, Math.min(1, -off / 900)); g.globalAlpha = Math.min(1, (u - 0.3) / 0.25) * (near ? 1 : 0.55); g.strokeStyle = hit ? '#ffe066' : fine ? '#b2f2bb' : '#ffffff'; g.lineWidth = Math.max(1.6, k * (hit ? 1.1 : 0.65)); g.beginPath(); g.arc(cx, cy, r * 1.35 + far * k * 15, 0, TAU); g.stroke(); g.globalAlpha = 1; }
}
/** 바람이 부는 쪽: 부두에 꽂힌 깃발 */
export function drawFlag(g: G, f: Frame, wind: number, clock: number, show: boolean) {
  const { k } = f; const x = X(f, 33.5); const y = Y(f, QUAY + 1); const top = y - k * 17; g.strokeStyle = '#e9dcc4'; g.lineWidth = Math.max(2, k * 0.8); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke(); const s = Math.sign(wind) || 1; const l = k * (3 + Math.abs(wind) * 0.55); const m = Math.sin(clock / 130) * k; g.fillStyle = '#ff6b6b'; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + s * l * 0.5, top - k + m, x + s * l, top + k * 1.6 + m * 0.6); g.lineTo(x, top + k * 5); g.fill();
  if (show) label(g, X(f, 50), Y(f, 97), wind > 0 ? '바람 ▶▶' : '◀◀ 바람', Math.max(15, k * 5), '#c5f6fa');
}
/** 부두의 구경꾼: 크게 터지면 폴짝 */
export function drawCrowd(g: G, f: Frame, hop: number, clock: number) {
  const { k } = f; const col = ['#ff8787', '#74c0fc', '#ffd43b', '#8ce99a', '#e599f7', '#ffa94d']; const n = Math.max(6, Math.floor(f.w / (k * 9))); for (let i = 0; i < n; i++) { const x = (i + 0.5 + (hash(i) - 0.5) * 0.5) * (f.w / n); if (TUBES.some((t) => Math.abs(X(f, t) - x) < k * 9.5)) continue; const r = k * (1.7 + 0.5 * hash(i + 9)); const y = Y(f, QUAY + 4) - Math.abs(Math.sin(clock / 120 + i * 1.7)) * hop * k * 3; g.fillStyle = col[i % col.length]; g.beginPath(); g.ellipse(x, y + r * 1.9, r * 1.15, r * 1.5, 0, 0, TAU); g.fill(); g.fillStyle = '#ffe3c4'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#3b2433'; g.beginPath(); g.arc(x, y - r * 0.15, r * 1.03, Math.PI * 0.95, Math.PI * 2.05); g.fill(); }
}
