// 펑펑 꽃밭의 그림: 잔디 · 장독 · 덤불 · 꽃망울 · 꽃잎 · 사람. 모두 코드로 그린다 (그림 파일 없음).
// 장독 · 덤불 · 꽃처럼 되풀이되는 것은 칸 크기에 맞춰 한 번 그려 두고 붙인다.
import { LOOT, type Loot } from '../../engine/bloom/field';
import { paintFace } from '../faces';

export type G = CanvasRenderingContext2D;
export const TAU = Math.PI * 2; const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
/** 자리마다 꽃 색: 진한 것 · 밝은 것 */
export const PETAL: [string, string][] = [['#f0407c', '#ff9dbf'], ['#2f7df0', '#9cc9ff'], ['#f2a900', '#ffe37a'], ['#8a4dea', '#cfb0ff'], ['#f2691d', '#ffbd8a'], ['#0fae7f', '#8df0cd'], ['#d6263b', '#ff9aa3'], ['#5c6b86', '#dfe7f5']];
export const colorOf = (i: number): string => PETAL[((i % 8) + 8) % 8][0];

const pics = new Map<string, HTMLCanvasElement>();
/** s = 칸 크기(px). 그림은 칸의 1.6배 넓이에 그려 두고 칸 가운데에 붙인다. draw 는 칸을 1 로 친 자리 (가운데가 0,0) */
function stamp(g: G, key: string, s: number, x: number, y: number, draw: (g: G) => void, z = 1, turn = 0): void {
  const k = Math.min(window.devicePixelRatio || 1, 2); const px = Math.max(8, Math.round(s * 1.6 * k)); const id = `${key}/${px}`; let c = pics.get(id);
  if (!c) { if (pics.size > 260) pics.clear(); c = document.createElement('canvas'); c.width = px; c.height = px; const q = c.getContext('2d'); if (q) { q.translate(px / 2, px / 2); q.scale(px / 1.6, px / 1.6); draw(q); } pics.set(id, c); }
  const w = s * 1.6 * z; if (turn) { g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(c, -w / 2, -w / 2, w, w); g.restore(); } else g.drawImage(c, x - w / 2, y - w / 2, w, w);
}
const oval = (g: G, x: number, y: number, a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); };
const dot = (g: G, x: number, y: number, r: number, c: string) => oval(g, x, y, r, r, c);
export function round(g: G, x: number, y: number, w: number, h: number, r: number): void { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/** 다섯 잎 꽃 */
function blossom(g: G, r: number, [deep, soft]: [string, string], n = 5): void { for (const [k, c] of [[1, deep], [0.8, soft]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU - Math.PI / 2; dot(g, Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, r * 0.46 * k, c); } dot(g, 0, 0, r * 0.3, '#fff3b0'); dot(g, 0, 0, r * 0.17, '#ffb703'); }
export const flower = (g: G, i: number, s: number, x: number, y: number, z: number, turn = 0) => stamp(g, `f${i % 8}`, s, x, y, (q) => blossom(q, 0.62, PETAL[i % 8]), z, turn);
/** 바닥에 핀 작은 꽃: 칸마다 조금씩 다른 자리에 */
export function patch(g: G, i: number, s: number, x: number, y: number, c: number): void { stamp(g, `p${i % 8}${c % 3}`, s, x, y, (q) => { for (const [u, v, r] of [[[-0.2, -0.16, 0.2], [0.22, 0.04, 0.17], [-0.08, 0.26, 0.15]], [[0.18, -0.2, 0.2], [-0.24, 0, 0.16], [0.1, 0.24, 0.17]], [[0, -0.22, 0.17], [-0.22, 0.18, 0.19], [0.24, 0.16, 0.16]]][c % 3]) { q.save(); q.translate(u, v); q.rotate(u * 9); blossom(q, r, PETAL[i % 8]); q.restore(); } }); }

export function jar(g: G, s: number, x: number, y: number, z = 1): void {
  stamp(g, 'jar', s, x, y, (q) => {
    oval(q, 0.03, 0.36, 0.45, 0.15, 'rgba(30,40,20,.32)'); const b = q.createLinearGradient(-0.45, 0, 0.45, 0); b.addColorStop(0, '#8a5236'); b.addColorStop(0.3, '#a86a45'); b.addColorStop(1, '#4a2617'); q.fillStyle = b;
    q.beginPath(); q.moveTo(-0.26, -0.3); q.bezierCurveTo(-0.56, -0.12, -0.5, 0.26, -0.26, 0.4); q.lineTo(0.26, 0.4); q.bezierCurveTo(0.5, 0.26, 0.56, -0.12, 0.26, -0.3); q.closePath(); q.fill();
    q.strokeStyle = 'rgba(255,220,180,.32)'; q.lineWidth = 0.03; q.beginPath(); q.moveTo(-0.43, 0.02); q.quadraticCurveTo(0, 0.13, 0.43, 0.02); q.stroke(); oval(q, 0, -0.3, 0.33, 0.12, '#3b1d11'); oval(q, 0, -0.35, 0.34, 0.13, '#7b4a30'); oval(q, 0, -0.38, 0.25, 0.08, '#94603f'); dot(q, 0, -0.42, 0.06, '#5b321f'); oval(q, -0.25, 0, 0.06, 0.15, 'rgba(255,235,210,.4)');
  }, z);
}
export function bush(g: G, s: number, x: number, y: number, c: number, sway = 0): void {
  stamp(g, `bush${c % 3}`, s, x + sway, y, (q) => {
    oval(q, 0.02, 0.36, 0.46, 0.13, 'rgba(30,50,20,.3)'); for (const [u, v, r] of [[-0.23, 0.12, 0.27], [0.23, 0.12, 0.27], [0, 0.16, 0.3], [0, -0.14, 0.31]]) dot(q, u, v, r, '#2c7a3f'); for (const [u, v, r] of [[-0.25, 0.04, 0.19], [0.22, 0.03, 0.19], [-0.02, -0.21, 0.22]]) dot(q, u, v, r, '#43a04f'); for (const [u, v, r] of [[-0.3, -0.03, 0.08], [0.17, -0.05, 0.08], [-0.08, -0.29, 0.1]]) dot(q, u, v, r, '#7fd06f');
    for (const [u, v] of [[[-0.12, 0.12], [0.26, 0.2]], [[0.05, -0.1], [-0.28, 0.2]], [[0.14, 0.18], [-0.2, -0.1]]][c % 3]) { dot(q, u, v, 0.055, '#ffd6e4'); dot(q, u, v, 0.025, '#ff7aa8'); }
  });
}
/** 꽃망울: q 는 0(막 심음) ~ 1(터지기 바로 앞). 점점 크게 두근거린다 */
export function bud(g: G, i: number, s: number, x: number, y: number, q: number, clock: number): void {
  const beat = Math.sin(clock / (170 - 105 * q)) * (0.035 + 0.075 * q); const z = 0.9 + 0.16 * q + beat; stamp(g, `bud${i % 8}`, s, x, y, (k) => {
    const [deep, soft] = PETAL[i % 8]; oval(k, 0.02, 0.36, 0.34, 0.1, 'rgba(30,40,20,.35)'); for (const d of [-1, 1]) { k.fillStyle = d < 0 ? '#2f9e44' : '#37b24d'; k.beginPath(); k.moveTo(0, 0.36); k.quadraticCurveTo(d * 0.52, 0.34, d * 0.46, 0.04); k.quadraticCurveTo(d * 0.2, 0.1, 0, 0.36); k.fill(); }
    k.fillStyle = deep; k.beginPath(); k.moveTo(0, -0.46); k.bezierCurveTo(0.52, -0.14, 0.4, 0.36, 0, 0.36); k.bezierCurveTo(-0.4, 0.36, -0.52, -0.14, 0, -0.46); k.fill(); k.fillStyle = soft; k.beginPath(); k.moveTo(0, -0.46); k.bezierCurveTo(0.2, -0.12, 0.16, 0.3, 0, 0.34); k.bezierCurveTo(-0.16, 0.3, -0.2, -0.12, 0, -0.46); k.fill(); oval(k, -0.17, -0.02, 0.05, 0.12, 'rgba(255,255,255,.65)');
    k.fillStyle = '#2f9e44'; k.beginPath(); k.moveTo(-0.27, 0.22); k.quadraticCurveTo(0, 0.5, 0.27, 0.22); k.quadraticCurveTo(0.14, 0.27, 0.09, 0.14); k.quadraticCurveTo(0, 0.28, -0.09, 0.14); k.quadraticCurveTo(-0.14, 0.27, -0.27, 0.22); k.fill();
  }, z);
  // 곧 터진다: 하얗게 깜빡인다
  if (q > 0.72 && Math.floor(clock / 90) % 2) { g.globalAlpha = 0.5; dot(g, x, y - s * 0.03, s * 0.34 * z, '#fff'); g.globalAlpha = 1; }
}
/** 꽃잎이 지나가는 한 칸. q 는 0~1, side 0 가운데 · 1 가로 · 2 세로, end 는 끝 칸 */
export function flame(g: G, i: number, s: number, x: number, y: number, q: number, side: 0 | 1 | 2, end: boolean, clock: number): void {
  const w = s * (q < 0.16 ? 0.45 + (q / 0.16) * 0.5 : 0.95 * (1 - Math.max(0, q - 0.55) / 0.45)); if (w <= 1) return; const [deep, soft] = PETAL[i % 8]; g.globalAlpha = q > 0.7 ? Math.max(0, (1 - q) / 0.3) : 1;
  for (const [c, k] of [[deep, 1], [soft, 0.76], ['#fffbe6', 0.42]] as const) { const v = w * k; g.fillStyle = c; if (side === 0) dot(g, x, y, v * 0.62, c); else { const L = end ? s * 0.9 : s * 1.02; if (side === 1) round(g, x - L / 2, y - v / 2, L, v, end ? v * 0.45 : Math.min(v * 0.2, 4)); else round(g, x - v / 2, y - L / 2, v, L, end ? v * 0.45 : Math.min(v * 0.2, 4)); g.fill(); } }
  g.globalAlpha = Math.min(1, 2.2 * (1 - q)); flower(g, i, s, x, y, (side === 0 ? 1.15 : 0.7) * (0.55 + 0.6 * Math.min(1, q * 3)), clock / 260 + x + y); g.globalAlpha = 1;
}
export function loot(g: G, l: string, s: number, x: number, y: number, clock: number): void {
  const b = Math.sin(clock / 260 + x) * s * 0.035; oval(g, x, y + s * 0.34, s * 0.28, s * 0.08, 'rgba(30,40,20,.3)'); stamp(g, 'tile', s, x, y + b, (q) => { q.fillStyle = '#fff'; round(q, -0.37, -0.39, 0.74, 0.74, 0.19); q.fill(); q.strokeStyle = '#ffb703'; q.lineWidth = 0.065; q.stroke(); });
  g.font = `${s * 0.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(LOOT[l as Loot]?.emoji ?? '', x, y + b);
}
/** 떨어질 장독의 그림자와, 막 떨어지는 장독. left = 떨어질 때까지 ms */
export function falling(g: G, s: number, x: number, y: number, left: number, warn: number, clock: number): void {
  const q = 1 - left / warn; g.globalAlpha = 0.25 + 0.35 * q; oval(g, x, y + s * 0.1, s * (0.16 + 0.28 * q), s * (0.1 + 0.18 * q), '#1b1420'); if (Math.floor(clock / 130) % 2) { g.globalAlpha = 0.4 * q + 0.15; g.fillStyle = '#ff3b3b'; round(g, x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.92, s * 0.16); g.fill(); } g.globalAlpha = 1; if (left < 380) jar(g, s, x, y - (left / 380) ** 2 * s * 6);
}
export interface Look { i: number; face: string; acc: string; go: boolean; hat: boolean; safe: boolean; stun: boolean; me: boolean; clock: number }
export function person(g: G, s: number, x: number, y: number, o: Look): void {
  const [deep, soft] = PETAL[o.i % 8]; const t = o.clock / 85; const hop = o.go ? Math.abs(Math.sin(t)) * s * 0.07 : Math.sin(o.clock / 420) * s * 0.012; oval(g, x, y + s * 0.36, s * 0.32, s * 0.11, 'rgba(20,30,15,.38)');
  if (o.me) { g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, s * 0.07); g.globalAlpha = 0.9; g.beginPath(); g.ellipse(x, y + s * 0.36, s * 0.41, s * 0.16, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  if (o.safe && !o.stun && Math.floor(o.clock / 95) % 2) g.globalAlpha = 0.35; const step = o.go ? Math.sin(t) * s * 0.08 : 0; for (const d of [-1, 1]) oval(g, x + d * s * 0.13, y + s * 0.34 - Math.max(0, d * step), s * 0.11, s * 0.075, '#4a3426');
  const by = y + s * 0.2 - hop; g.fillStyle = deep; round(g, x - s * 0.24, by - s * 0.14, s * 0.48, s * 0.3, s * 0.13); g.fill(); g.fillStyle = soft; round(g, x - s * 0.12, by - s * 0.12, s * 0.24, s * 0.26, s * 0.08); g.fill();
  const hy = y - s * 0.24 - hop; const z = s * 0.96; g.save(); g.translate(x, hy); if (o.stun) g.rotate(Math.sin(o.clock / 110) * 0.18); dot(g, 0, 0, z * 0.5, deep); dot(g, 0, 0, z * 0.44, '#fff8ec'); paintFace(g, o.face, 0, 0, z * 0.9, o.hat ? '' : o.acc);
  if (o.hat) stamp(g, 'hat', s, 0, -s * 0.36, (q) => { oval(q, 0, 0.06, 0.52, 0.15, '#d9a441'); oval(q, 0, 0.03, 0.5, 0.13, '#ffd977'); q.fillStyle = '#ffe49a'; q.beginPath(); q.ellipse(0, 0, 0.27, 0.25, 0, Math.PI, TAU); q.fill(); q.fillStyle = '#f0407c'; q.fillRect(-0.27, -0.06, 0.54, 0.075); });
  if (o.stun) for (let k = 0; k < 3; k++) { const a = o.clock / 260 + (k / 3) * TAU; flower(g, k * 2, s, Math.cos(a) * s * 0.5, -s * 0.4 + Math.sin(a) * s * 0.13, 0.26); } g.restore(); g.globalAlpha = 1;
}
/** 글자 (테두리 있는). 화면 폭 w 밖으로 안 나가게 */
export function label(g: G, text: string, x0: number, y: number, px: number, w: number, c = '#fff'): void { g.font = `800 ${px}px ${FONT}`; const half = g.measureText(text).width / 2 + 5; const x = Math.max(half, Math.min(w - half, x0)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = px * 0.3; g.strokeStyle = 'rgba(25,22,38,.85)'; g.strokeText(text, x, y); g.fillStyle = c; g.fillText(text, x, y); }
export function board(g: G, x: number, y: number, w: number, h: number, s: number, cols: number, rows: number): void {
  const p = Math.min(8, s * 0.22); g.fillStyle = 'rgba(20,40,20,.35)'; round(g, x - p, y - p + 4, w + p * 2, h + p * 2, p * 2); g.fill(); g.fillStyle = '#8a5a34'; round(g, x - p, y - p, w + p * 2, h + p * 2, p * 2); g.fill(); g.fillStyle = '#b4dc83'; g.fillRect(x, y, w, h); g.fillStyle = '#a5d173'; for (let r = 0; r < rows; r++) for (let c = r % 2; c < cols; c += 2) g.fillRect(x + c * s, y + r * s, s, s);
}
