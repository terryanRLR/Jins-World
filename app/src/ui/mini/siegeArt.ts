// 🎈 물풍선 포격 대결 그림: 하늘 · 언덕 섬 · 연못 · 새총 · 물풍선 · 먹구름. 모두 코드로 그린다 (사람 얼굴은 고른 이모지).
// 판의 칸(x 오른쪽 · y 위쪽)을 화면 px 로 바꿔 그린다. 넓은 화면에서도 판이 다 보인다.
import { BODY, COL, LOAD, groundAt, type FlyKind, type Toy } from '../../engine/mini/siege';
import type { Player } from '../../net/room';
import type { Particles } from './particles';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 그림에만 쓰는 정해진 무작위 (같은 번호면 같은 그림) */
const noise = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const FONT = 'system-ui, sans-serif';

/** 판마다 다른 풍경 넷 */
interface Look { sky: [string, string, string]; hill: [string, string]; grass: [string, string]; soil: [string, string]; water: [string, string]; lamp: string; stars: boolean; bloom: string[] }
const LOOKS: Look[] = [
  { sky: ['#2f8fe0', '#7cc8f7', '#dff4ff'], hill: ['#8fd0a5', '#5fb287'], grass: ['#8ce04c', '#3f9b2f'], soil: ['#b5793f', '#5e3718'], water: ['#4dc3ee', '#0f6fb4'], lamp: '#fff3b0', stars: false, bloom: ['#ff6b8b', '#ffd43b', '#ffffff'] },
  { sky: ['#5b2a86', '#e8597a', '#ffc46b'], hill: ['#b5507f', '#7f3a74'], grass: ['#d9c24a', '#8a7a1f'], soil: ['#9c5535', '#4b2321'], water: ['#ff9a6b', '#8e3a78'], lamp: '#ffe08a', stars: false, bloom: ['#ff922b', '#fff3bf', '#ff6b6b'] },
  { sky: ['#070d2e', '#1a2a6c', '#3b5aa8'], hill: ['#23407a', '#182c5c'], grass: ['#4fb58a', '#1f6b57'], soil: ['#5b4a6e', '#2a2142'], water: ['#4a7fe0', '#152a6b'], lamp: '#fdf6d8', stars: true, bloom: ['#b197fc', '#99e9f2', '#fff3bf'] },
  { sky: ['#6fa8ff', '#ffc9e0', '#fff0f4'], hill: ['#f3a6c4', '#d57fa8'], grass: ['#a9dc6a', '#5a9c3c'], soil: ['#a86f5a', '#5a342f'], water: ['#7fd0ec', '#3a7fc0'], lamp: '#fff8dd', stars: false, bloom: ['#ff8fb8', '#ffffff', '#ffc2d9'] },
];
export const lookOf = (seed: number) => Math.floor(noise(seed % 9973) * LOOKS.length) % LOOKS.length;

export interface Frame { k: number; ox: number; oy: number; w: number; h: number }
/** 판을 화면에 앉힌다: 너비가 다 보이고, 위로 적어도 112칸 */
export function frameOf(w: number, h: number, wide: number): Frame {
  const k = Math.min(w / (wide + 8), h / 112); const under = Math.max(0, Math.min(34, (h / k - 135) * 0.4)); return { k, ox: (w - wide * k) / 2, oy: h - under * k, w, h };
}
export const X = (f: Frame, x: number) => f.ox + x * f.k;
export const Y = (f: Frame, y: number) => f.oy - y * f.k;

/** 물풍선 · 우산 그림표 (단추에도 쓴다) */
export const TOY_LOOK: Record<Toy, { icon: string; name: string; tip: string }> = {
  n: { icon: '💧', name: '물풍선', tip: '늘 쓸 수 있어요' }, b: { icon: '🎈', name: '왕풍선', tip: '넓게 튀고 땅이 크게 파여요' }, t: { icon: '🍇', name: '세 갈래', tip: '꼭대기에서 셋으로 갈라져요' }, u: { icon: '☂️', name: '우산', tip: '날아가서 그 자리에 내려앉아요' },
};

export function drawSky(g: G, f: Frame, look: number, t: number, wind: number, storm: number, full: boolean) {
  const L = LOOKS[look]; const { w, h } = f; const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, L.sky[0]); bg.addColorStop(0.55, L.sky[1]); bg.addColorStop(1, L.sky[2]); g.fillStyle = bg; g.fillRect(-8, -8, w + 16, h + 16);
  if (L.stars) for (let i = 0; i < 46; i++) { g.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t / 900 + i * 2.3)); g.fillStyle = '#fff'; g.beginPath(); g.arc(noise(i) * w, noise(i + 70) * h * 0.6, 0.7 + noise(i + 9) * 1.1, 0, TAU); g.fill(); } g.globalAlpha = 1;
  // 해 · 달
  const sx = w * (0.16 + 0.62 * noise(look + 4)); const sy = h * 0.2; const R = Math.min(w, h) * 0.075; const glow = g.createRadialGradient(sx, sy, R * 0.4, sx, sy, R * 4.5); glow.addColorStop(0, L.lamp); glow.addColorStop(0.24, `${L.lamp}66`); glow.addColorStop(1, `${L.lamp}00`); g.fillStyle = glow; g.fillRect(sx - R * 4.5, sy - R * 4.5, R * 9, R * 9);
  g.fillStyle = L.lamp; g.beginPath(); g.arc(sx, sy, R, 0, TAU); g.fill(); if (L.stars) { g.fillStyle = 'rgba(160,150,120,.35)'; for (const [a, b, r] of [[-0.3, -0.2, 0.22], [0.3, 0.25, 0.3], [0.1, -0.45, 0.14]]) { g.beginPath(); g.arc(sx + a * R, sy + b * R, r * R, 0, TAU); g.fill(); } }
  // 구름은 바람 부는 쪽으로 흐른다
  for (let i = 0; i < 6; i++) { const size = (0.09 + 0.07 * noise(i + 20)) * Math.min(w, h * 1.4); const span = w + size * 6; const x = ((((noise(i + 30) * span + (full ? t * 0.004 * (wind * 1.6 + (i % 2 ? 0.5 : -0.5)) : 0)) % span) + span) % span) - size * 3; puff(g, x, h * (0.06 + 0.34 * noise(i + 40)), size, L.stars ? 'rgba(150,170,230,.28)' : 'rgba(255,255,255,.72)'); }
  // 먼 언덕 두 겹
  L.hill.forEach((c, n) => { g.fillStyle = c; g.globalAlpha = n ? 0.85 : 0.6; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 24; i++) { const x = (i / 24) * w; g.lineTo(x, Y(f, 34 - n * 9) - (Math.sin(i * 0.55 + n * 2 + look) * 0.5 + 0.5) * f.k * (16 - n * 4)); } g.lineTo(w, h); g.fill(); }); g.globalAlpha = 1;
  if (storm > 0) { g.fillStyle = `rgba(18,26,60,${0.34 * storm})`; g.fillRect(0, 0, w, h); }
}
function puff(g: G, x: number, y: number, s: number, c: string) { g.fillStyle = c; g.beginPath(); for (const [a, b, r] of [[-1, 0.12, 0.52], [-0.35, -0.22, 0.7], [0.45, -0.1, 0.62], [1.05, 0.16, 0.44]]) { g.moveTo(x + a * s + r * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, TAU); } g.rect(x - s, y + 0.1 * s, s * 2, s * 0.5); g.fill(); }

/** 언덕 섬. old 는 처음 땅: 아직 안 파인 곳에만 꽃과 나무가 있다 */
export function drawLand(g: G, f: Frame, look: number, h: number[], old: number[], t: number, full: boolean) {
  const L = LOOKS[look]; const { k } = f; const top = () => { g.moveTo(X(f, 0), Y(f, h[0])); for (let i = 1; i < h.length - 1; i++) g.quadraticCurveTo(X(f, i * COL), Y(f, h[i]), X(f, (i + 0.5) * COL), Y(f, (h[i] + h[i + 1]) / 2)); g.lineTo(X(f, (h.length - 1) * COL), Y(f, h[h.length - 1])); };
  // 나무는 땅 뒤에
  for (let i = 3; i < h.length - 3; i += 1) if (noise(i * 3.7 + look) > 0.945 && Math.abs(h[i] - old[i]) < 1) tree(g, X(f, i * COL), Y(f, h[i]) + k, k * (9 + 5 * noise(i)), look, full ? Math.sin(t / 900 + i) * 0.03 : 0);
  const bottom = f.h + 6; g.beginPath(); top(); g.lineTo(X(f, (h.length - 1) * COL), bottom); g.lineTo(X(f, 0), bottom); g.closePath();
  const soil = g.createLinearGradient(0, Y(f, 45), 0, Math.max(Y(f, -4), f.h * 0.9)); soil.addColorStop(0, L.soil[0]); soil.addColorStop(1, L.soil[1]); g.fillStyle = soil; g.fill();
  g.save(); g.clip();
  // 땅속: 돌 · 조개 · 겹겹의 흙
  g.strokeStyle = 'rgba(0,0,0,.1)'; g.lineWidth = Math.max(1.5, k * 1.1); for (let n = 1; n < 6; n++) { g.beginPath(); for (let i = 0; i <= 20; i++) { const x = (i / 20) * f.w; const y = Y(f, 34 - n * 11 + Math.sin(i * 0.9 + n * 1.7) * 1.6); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
  for (let i = 0; i < 26; i++) { const x = X(f, noise(i + 200) * (h.length - 1) * COL); const y = Y(f, noise(i + 260) * 58 - 26); const r = k * (0.7 + 1.5 * noise(i + 300)); g.fillStyle = i % 3 ? 'rgba(0,0,0,.15)' : 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(x, y, r * 1.3, r, noise(i) * 3, 0, TAU); g.fill(); }
  g.restore();
  // 파인 자리는 젖은 흙, 안 파인 자리는 잔디
  g.lineCap = 'round'; g.lineJoin = 'round';
  const run = (style: string, lw: number, dy: number, keep: (i: number) => boolean) => { g.strokeStyle = style; g.lineWidth = lw; g.beginPath(); let on = false; for (let i = 0; i < h.length; i++) { if (!keep(i)) { on = false; continue; } const x = X(f, i * COL); const y = Y(f, h[i]) + dy; if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); };
  const dug = (i: number) => h[i] < old[i] - 0.5; run('rgba(40,22,14,.55)', k * 1.8, k * 0.5, dug); run(L.grass[1], k * 3, k * 0.9, (i) => !dug(i)); run(L.grass[0], k * 1.7, k * 0.1, (i) => !dug(i));
  for (let i = 1; i < h.length - 1; i++) { // 꽃과 풀잎
    if (dug(i)) continue; const q = noise(i * 9.1 + look * 5); const x = X(f, i * COL + noise(i) * COL); const y = Y(f, h[i]) - k * 0.4; const sway = full ? Math.sin(t / 600 + i * 0.7) * k * 0.35 : 0;
    if (q > 0.8) { g.strokeStyle = L.grass[1]; g.lineWidth = Math.max(1, k * 0.4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + sway, y - k * 2.6); g.stroke(); g.fillStyle = L.bloom[i % 3]; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(x + sway + Math.cos((a / 5) * TAU) * k * 0.75, y - k * 2.6 + Math.sin((a / 5) * TAU) * k * 0.75, k * 0.62, 0, TAU); g.fill(); } g.fillStyle = '#f59f00'; g.beginPath(); g.arc(x + sway, y - k * 2.6, k * 0.5, 0, TAU); g.fill(); }
    else if (q > 0.35) { g.strokeStyle = L.grass[0]; g.lineWidth = Math.max(1, k * 0.45); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - k, x + sway + k * (q - 0.55) * 2, y - k * 1.9); g.stroke(); }
  }
}
function tree(g: G, x: number, y: number, s: number, look: number, sway: number) {
  g.save(); g.translate(x, y); g.rotate(sway); g.fillStyle = look === 2 ? '#2c2140' : '#7a4b28'; g.fillRect(-s * 0.09, -s * 0.8, s * 0.18, s * 0.8);
  const c = [['#3f9b45', '#6cc65a'], ['#c9622e', '#f0a13c'], ['#1f6b57', '#3f9b7d'], ['#f28fb5', '#ffc7dc']][look]; for (const [a, b, r, n] of [[-0.32, -0.95, 0.36, 0], [0.34, -0.98, 0.34, 0], [0, -1.25, 0.44, 0], [-0.12, -1.32, 0.24, 1], [0.24, -1.08, 0.16, 1]]) { g.fillStyle = c[n]; g.beginPath(); g.arc(a * s, b * s, r * s, 0, TAU); g.fill(); } g.restore();
}

/** 연못. 사람 앞에 비치게 덮는다 */
export function drawPond(g: G, f: Frame, look: number, pond: number, t: number, back: boolean, full: boolean) {
  const L = LOOKS[look]; const { w, h, k } = f; const y0 = Y(f, pond); if (y0 > h) return; const wave = (x: number, p: number) => y0 + (full ? Math.sin(x / (k * 6) + t / 420 + p) * k * 0.55 + Math.sin(x / (k * 11) - t / 610) * k * 0.35 : 0);
  g.beginPath(); g.moveTo(-6, h + 8); for (let i = 0; i <= 40; i++) { const x = (i / 40) * (w + 12) - 6; g.lineTo(x, wave(x, back ? 2 : 0) - (back ? k * 0.8 : 0)); } g.lineTo(w + 6, h + 8); g.closePath();
  const c = g.createLinearGradient(0, y0, 0, h); c.addColorStop(0, L.water[0]); c.addColorStop(1, L.water[1]); g.globalAlpha = back ? 1 : 0.58; g.fillStyle = c; g.fill(); g.globalAlpha = 1; if (back) return;
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(1.4, k * 0.55); g.beginPath(); for (let i = 0; i <= 40; i++) { const x = (i / 40) * (w + 12) - 6; if (i) g.lineTo(x, wave(x, 0)); else g.moveTo(x, wave(x, 0)); } g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 7; i++) { const x = noise(i + 80) * w + (full ? Math.sin(t / 1300 + i) * k * 5 : 0); const y = y0 + (0.2 + 0.7 * noise(i + 90)) * (h - y0); g.beginPath(); g.moveTo(x, y); g.lineTo(x + k * 6, y); g.stroke(); }
}

// ── 사람 ──
export interface Face { x: number; y: number; tilt: number; wet: number; hop: number; me: boolean; hp: number; ready: boolean; sink: boolean; gone?: boolean; air?: boolean }
const px = (k: number) => Math.max(BODY * k, 10.5);
/** 새총. 나무는 사람 뒤에(back), 고무줄과 풍선은 사람 앞에. pull 은 고무줄이 늘어난 자리 (판의 칸) */
export function drawSling(g: G, f: Frame, x: number, y: number, back: boolean, pull: { x: number; y: number } | null, c: string, k0: Toy | null) {
  const k = px(f.k) / BODY; const X0 = X(f, x); const Y0 = Y(f, y); g.lineCap = 'round'; g.lineJoin = 'round';
  if (back) { g.strokeStyle = '#4a2a12'; g.lineWidth = k * 2.1; const fork = () => { g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X0, Y0 - k * 5.4); g.moveTo(X0 - k * 6.4, Y0 - k * 15); g.quadraticCurveTo(X0 - k * 7, Y0 - k * 7, X0, Y0 - k * 5.4); g.quadraticCurveTo(X0 + k * 7, Y0 - k * 7, X0 + k * 6.4, Y0 - k * 15); g.stroke(); }; fork(); g.strokeStyle = '#a5682f'; g.lineWidth = k * 1.3; fork(); return; }
  const bx = X0 + (pull ? pull.x * k : 0); const by = Y0 - k * LOAD + (pull ? -pull.y * k : 0); g.strokeStyle = '#e03131'; g.lineWidth = k * 0.8; g.beginPath(); g.moveTo(X0 - k * 6.3, Y0 - k * 14.4); g.lineTo(bx, by); g.lineTo(X0 + k * 6.3, Y0 - k * 14.4); g.stroke();
  if (k0) drawToy(g, bx, by, Math.max(k * 3, 6.5), k0, c, 0);
}
export function drawFace(g: G, f: Frame, p: Player | undefined, name: string, q: Face, t: number, full: boolean) {
  const r = px(f.k); const x = X(f, q.x); const y = Y(f, q.y) - r - q.hop * f.k; if (!p) return;
  g.save(); g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x, Y(f, q.y) + 1, r * 0.95, r * 0.24, 0, 0, TAU); g.fill();
  g.translate(x, y); g.rotate(q.tilt); if (q.sink) { g.fillStyle = '#ff922b'; g.beginPath(); g.ellipse(0, r * 0.72, r * 1.35, r * 0.5, 0, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.16; g.setLineDash([r * 0.5, r * 0.5]); g.stroke(); g.setLineDash([]); }
  if (q.me) { g.strokeStyle = '#fff'; g.lineWidth = r * 0.5; g.beginPath(); g.arc(0, 0, r * 1.02, 0, TAU); g.stroke(); }
  g.fillStyle = p.avatar.bg; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.strokeStyle = p.color; g.lineWidth = r * 0.22; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.font = `${r * 1.22}px ${FONT}`; g.fillText(p.avatar.face, 0, r * 0.08); if (p.avatar.acc) { g.font = `${r * 0.8}px ${FONT}`; g.fillText(p.avatar.acc, r * 0.55, -r * 0.8); }
  if (q.wet > 0) { g.globalAlpha = 0.5 * Math.min(1, q.wet); g.fillStyle = '#4dabf7'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.globalAlpha = 1; for (let i = 0; i < 4; i++) { const d = ((t / 420 + i * 0.27) % 1) * r * 1.5; g.fillStyle = '#a5d8ff'; g.beginPath(); g.arc((i - 1.5) * r * 0.5, r * 0.5 + d, r * 0.13, 0, TAU); g.fill(); } }
  g.restore();
  // 하트 점 · 준비 · 나
  const top = y - r * (q.air ? 4.5 : 2.75); if (!q.gone) { const s = Math.max(5, r * 0.36); const n = q.hp; const w = (n - 1) * s * 1.25; for (let i = 0; i < n; i++) heart(g, x - w / 2 + i * s * 1.25, top, s); }
  const lift = full ? Math.sin(t / 260) * 2 : 0; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (q.me) label(g, x, top - r * 0.85 + lift, '나 ▾', Math.max(12, r * 0.85), '#ffe066'); else if (f.k * 24 > 40) label(g, x, top - r * 0.72, [...name].slice(0, 4).join(''), Math.max(11, r * 0.62), '#fff');
  if (q.ready) { g.fillStyle = '#2b8a3e'; g.beginPath(); g.arc(x + r * 1.05, y - r * 0.75, r * 0.45, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = r * 0.17; g.beginPath(); g.moveTo(x + r * 0.85, y - r * 0.75); g.lineTo(x + r * 1.01, y - r * 0.58); g.lineTo(x + r * 1.27, y - r * 0.94); g.stroke(); }
}
export function label(g: G, x: number, y: number, s: string, z: number, c: string) { g.font = `900 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = z * 0.26; g.strokeStyle = 'rgba(0,0,0,.62)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
function heart(g: G, x: number, y: number, s: number) { g.beginPath(); g.moveTo(x, y + s * 0.5); g.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.45, y - s * 0.75, x, y - s * 0.2); g.bezierCurveTo(x + s * 0.45, y - s * 0.75, x + s, y - s * 0.1, x, y + s * 0.5); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = s * 0.3; g.stroke(); g.fillStyle = '#ff5c6c'; g.fill(); }

/** 물풍선 하나. 쏜 사람의 색이라 누가 쐈는지 보인다 */
export function drawToy(g: G, x: number, y: number, r: number, k: FlyKind, c: string, spin: number) {
  g.save(); g.translate(x, y);
  if (k === 'c') { g.strokeStyle = '#a5d8ff'; g.lineWidth = r * 0.34; g.lineCap = 'round'; for (const i of [-1, 0, 1]) { g.beginPath(); g.moveTo(i * r * 0.9, -r * (2.2 + (i & 1))); g.lineTo(i * r * 0.9, r * (0.7 - (i & 1) * 0.6)); g.stroke(); } g.restore(); return; }
  g.rotate(spin); const z = k === 'b' ? 1.55 : k === 's' ? 0.75 : 1; const R = r * z; const shine = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.15); shine.addColorStop(0, '#ffffff'); shine.addColorStop(0.3, c); shine.addColorStop(1, c); g.fillStyle = shine; g.strokeStyle = 'rgba(10,25,60,.6)'; g.lineWidth = Math.max(1, R * 0.13);
  if (k === 't') { for (const [a, b] of [[-0.55, 0.3], [0.55, 0.3], [0, -0.5]]) { g.beginPath(); g.arc(a * R, b * R, R * 0.66, 0, TAU); g.fill(); g.stroke(); } }
  else { g.beginPath(); g.ellipse(0, 0, R * 1.08, R * 0.94, 0, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-R * 1.02, 0); g.lineTo(-R * 1.42, -R * 0.24); g.lineTo(-R * 1.42, R * 0.24); g.closePath(); g.fillStyle = c; g.fill(); g.stroke(); if (k === 'b') { g.fillStyle = '#fff'; g.font = `900 ${R * 1.05}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('왕', 0, R * 0.06); } }
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-R * 0.36, -R * 0.42, R * 0.24, R * 0.14, -0.6, 0, TAU); g.fill(); g.restore();
}
/** 우산을 타고 난다 */
export function drawBrolly(g: G, x: number, y: number, r: number, c: string, tilt: number) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.strokeStyle = '#5c3d1e'; g.lineWidth = r * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -r * 2.2); g.lineTo(0, -r * 0.4); g.stroke();
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#fff' : c; g.beginPath(); g.moveTo(0, -r * 2.2); g.arc(0, -r * 2.2, r * 1.9, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6); g.closePath(); g.fill(); } g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(0, -r * 2.2, r * 1.9, Math.PI, TAU); g.stroke(); g.restore();
}
/** 먹구름이 된 사람 */
export function drawCloud(g: G, x: number, y: number, s: number, p: Player | undefined, me: boolean, dim: boolean) {
  g.save(); g.globalAlpha = dim ? 0.62 : 1; puff(g, x, y + s * 0.08, s * 1.04, me ? '#ffe066' : 'rgba(20,28,60,.5)'); puff(g, x, y, s, '#7b8aa8'); puff(g, x, y - s * 0.12, s * 0.82, '#a3b1cc'); if (p) { g.font = `${s * 0.92}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(p.avatar.face, x, y); } g.restore();
}
export function drawGift(g: G, f: Frame, h: number[], x: number, t: number, full: boolean) {
  const s = Math.max(4.4 * f.k, 11); const cx = X(f, x); const cy = Y(f, groundAt(h, x)) - s * 0.62 - (full ? Math.abs(Math.sin(t / 380)) * s * 0.22 : 0); const glow = g.createRadialGradient(cx, cy, 1, cx, cy, s * 2); glow.addColorStop(0, 'rgba(255,236,140,.75)'); glow.addColorStop(1, 'rgba(255,236,140,0)'); g.fillStyle = glow; g.fillRect(cx - s * 2, cy - s * 2, s * 4, s * 4);
  g.font = `${s * 1.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText('🎁', cx, cy);
}
/** 바람 깃발: 세기만큼 화살표가 는다 */
export function drawWind(g: G, x: number, y: number, z: number, wind: number, t: number, full: boolean) {
  const n = Math.abs(wind); const d = Math.sign(wind); const s = n ? `바람 ${n}` : '바람 없음'; g.font = `900 ${z}px ${FONT}`; const tw = g.measureText(s).width; const arrow = Math.min(n, 6) * z * 0.62; const W = tw + arrow + z * 1.7; g.fillStyle = 'rgba(12,24,58,.72)'; g.beginPath(); const r = z * 0.95; g.moveTo(x - W / 2 + r, y - r); g.arcTo(x + W / 2, y - r, x + W / 2, y + r, r); g.arcTo(x + W / 2, y + r, x - W / 2, y + r, r); g.arcTo(x - W / 2, y + r, x - W / 2, y - r, r); g.arcTo(x - W / 2, y - r, x + W / 2, y - r, r); g.fill();
  const hot = n >= 5 ? '#ff8787' : n >= 3 ? '#ffd43b' : '#c5f6fa'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x - (d * (arrow + (n ? z * 0.4 : 0))) / 2, y + z * 0.06); g.strokeStyle = hot; g.lineWidth = z * 0.2; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = x + d * (tw / 2 + z * 0.35 - arrow / 2); for (let i = 0; i < n; i++) { const q = at + d * (i * z * 0.62 + z * 0.1); g.globalAlpha = full ? 0.55 + 0.45 * Math.sin(t / 160 - i * 0.9) : 1; g.beginPath(); g.moveTo(q, y - z * 0.36); g.lineTo(q + d * z * 0.34, y); g.lineTo(q, y + z * 0.36); g.stroke(); } g.globalAlpha = 1;
}
/** 점점 작아지는 점으로 길을 그린다 */
export function drawPath(g: G, list: { x: number; y: number }[], r: number, c: string, alpha = 1) { list.forEach((p, i) => { const s = r * (1 - 0.6 * (i / Math.max(1, list.length))); g.globalAlpha = alpha * (1 - 0.45 * (i / Math.max(1, list.length))); g.fillStyle = 'rgba(10,20,50,.55)'; g.beginPath(); g.arc(p.x, p.y, s + Math.min(1.4, r * 0.4), 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.fill(); }); g.globalAlpha = 1; }

/** 첨벙! 물보라 왕관 · 물결 · 튄 흙 */
export function splashFx(ps: Particles, x: number, y: number, k: number, r: number, c: string, air: boolean) {
  const up = air ? { from: 0, to: TAU } : { from: Math.PI * 1.12, to: Math.PI * 1.88 }; const v = k * (34 + r * 4.6);
  ps.burst(x, y, ['#ffffff', '#a5d8ff', '#4dabf7', '#74c0fc'], Math.round(16 + r * 2.4), v, { size: k * 1.15 + 1, ms: 820, gravity: v * 2.3, ...up }); ps.burst(x, y, [c, '#ffffff'], Math.round(8 + r), v * 0.75, { size: k * 1.3 + 1.2, shard: true, ms: 640, gravity: v * 1.8 });
  if (!air) ps.burst(x, y, ['#8a5a2b', '#5e3718', '#b5793f'], Math.round(6 + r), v * 0.7, { size: k * 1.1 + 1, shard: true, ms: 760, gravity: v * 2.6, ...up });
  ps.ring(x, y, '#d0ebff', r * k * 1.35, 420); ps.ring(x, y, c, r * k * 0.8, 300);
}
