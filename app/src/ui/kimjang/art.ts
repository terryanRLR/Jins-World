// 김장독 그림: 마당 · 길 · 장독 · 무기 · 도둑 · 날아가는 것. 모두 코드로 그린다 (그림 파일 없음).
// 한 칸(가로 · 세로 −0.5 ~ 0.5) 안에 그려 두고 크기에 맞춰 붙인다 (bunsik/food.ts 의 stamp).
import { YARDS, W, H, HOME, type Arm, type Kind, type Yard } from '../../engine/kimjang/yard';
import { TAU, box, dot, oval, round, stamp, type G } from '../bunsik/food';
import { text } from '../bunsik/art';

const INK = '#2f1d18';
export const ARM_COLOR: Record<Arm, string> = { g: '#e03131', c: '#37b24d', w: '#22a6d6', m: '#8f6fd0' };
type Put = (x: number, y: number) => [number, number];
const line = (g: G, pts: number[], w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); };

// ═══ 마당 ═══
interface Look { grass: [string, string]; path: [string, string, string]; bush: string; leaf: string }
export const LOOKS: Record<Yard, Look> = {
  yard: { grass: ['#a8d977', '#9bcf6a'], path: ['#b98b52', '#ecd3a0', '#f6e4bd'], bush: '#5fa845', leaf: '#ffffff' },
  garden: { grass: ['#cfd87a', '#c4cd6b'], path: ['#94623a', '#d9a873', '#e8c091'], bush: '#7da53a', leaf: '#f2b233' },
  hill: { grass: ['#8ea6d8', '#8399cc'], path: ['#5b5487', '#c3b8e2', '#d8d0f0'], bush: '#4d66a8', leaf: '#ffe9a3' },
};
const noise = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** 풀밭과 길. 크기가 바뀔 때만 다시 그리게 부르는 쪽이 붙여 둔다 */
export function ground(g: G, k: Yard, put: Put, s: number, x: number, y: number, w: number, h: number): void {
  const L = LOOKS[k]; round(g, x, y, w, h, 16); g.fillStyle = L.grass[0]; g.fill(); g.save(); round(g, x, y, w, h, 16); g.clip(); g.fillStyle = L.grass[1]; for (let r = 0; r * s < h; r++) for (let c = r % 2; c * s < w; c += 2) g.fillRect(x + c * s, y + r * s, s, s);
  const roads = YARDS[k].roads; const trace = (p: [number, number][], from = 0, to = p.length) => { g.beginPath(); p.slice(from, to).forEach(([a, b], i) => { const [u, v] = put(a, b); if (i) g.lineTo(u, v); else g.moveTo(u, v); }); };
  g.lineCap = 'round'; g.lineJoin = 'round'; for (const [wide, c] of [[1.16, L.path[0]], [1, L.path[1]], [0.62, L.path[2]]] as const) for (const p of roads) { trace(p); g.strokeStyle = c; g.lineWidth = s * wide; g.stroke(); }
  // 발자국 · 풀 · 꽃
  for (const p of roads) for (let i = 1; i < p.length; i++) { const n = Math.floor(Math.abs(p[i][0] - p[i - 1][0]) + Math.abs(p[i][1] - p[i - 1][1])); for (let j = 0; j < n; j++) { const q = (j + 0.5) / n; const [u, v] = put(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * q, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * q); oval(g, u + (j % 2 ? 1 : -1) * s * 0.12, v + (j % 2 ? -1 : 1) * s * 0.1, s * 0.075, s * 0.055, L.path[0] + '66'); } }
  const free = (a: number, b: number) => !YARDS[k].spots.some(([u, v]) => Math.abs(u - a) < 1 && Math.abs(v - b) < 1) && !roads.some((p) => p.some((q, i) => { if (!i) return false; const o = p[i - 1]; return a > Math.min(o[0], q[0]) - 0.85 && a < Math.max(o[0], q[0]) + 0.85 && b > Math.min(o[1], q[1]) - 0.85 && b < Math.max(o[1], q[1]) + 0.85; })) && !(Math.abs(a - HOME[0]) < 2.4 && b > 11.2);
  for (let i = 0; i < 90; i++) { const a = noise(i) * W; const b = noise(i + 200) * H; if (!free(a, b)) continue; const [u, v] = put(a, b); if (i % 3 === 0) { for (const [dx, dy, r] of [[-0.2, 0.04, 0.17], [0.18, 0.05, 0.16], [0, -0.07, 0.2]]) dot(g, u + dx * s, v + dy * s, r * s, L.bush); dot(g, u - 0.05 * s, v - 0.12 * s, 0.07 * s, 'rgba(255,255,255,.25)'); } else if (i % 3 === 1) { for (let j = 0; j < 5; j++) dot(g, u + Math.cos((j / 5) * TAU) * s * 0.085, v + Math.sin((j / 5) * TAU) * s * 0.085, s * 0.055, L.leaf); dot(g, u, v, s * 0.05, '#f59f00'); } else line(g, [u - s * 0.1, v, u - s * 0.05, v - s * 0.15, u, v, u + s * 0.06, v - s * 0.18, u + s * 0.1, v], s * 0.04, L.bush); }
  // 땅굴 어귀
  const holes = new Set<string>(); for (const [, a, b] of YARDS[k].burrow ?? []) { const [u, v] = put(...a); const [u2, v2] = put(...b); g.strokeStyle = L.grass[1]; g.lineWidth = s * 1.2; g.lineCap = 'butt'; g.beginPath(); g.moveTo(u, v); g.lineTo(u2, v2); g.stroke(); g.setLineDash([s * 0.2, s * 0.24]); g.strokeStyle = 'rgba(40,30,70,.45)'; g.lineWidth = s * 0.07; g.beginPath(); g.moveTo(u, v); g.lineTo(u2, v2); g.stroke(); g.setLineDash([]); for (const p of [a, b]) holes.add(p.join()); }
  for (const p of holes) { const [u, v] = put(...(p.split(',').map(Number) as [number, number])); oval(g, u, v, s * 0.66, s * 0.6, '#6d5f3f'); oval(g, u, v + s * 0.05, s * 0.5, s * 0.43, '#241a2e'); }
  g.restore();
}
/** 무기를 세우는 빈 자리 */
export function plot(g: G, s: number, x: number, y: number, on: boolean, clock: number, hot: boolean): void {
  if (on) { g.fillStyle = `rgba(255,224,102,${0.55 + 0.25 * Math.sin(clock / 150)})`; round(g, x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6, s * 0.34); g.fill(); }
  stamp(g, `plot${hot ? 1 : 0}`, s * 1.4, x, y, (q) => { box(q, -0.48, -0.42, 0.96, 0.92, 0.2, 'rgba(60,35,20,.35)'); box(q, -0.48, -0.47, 0.96, 0.92, 0.2, '#a9743f'); box(q, -0.42, -0.41, 0.84, 0.8, 0.16, '#c99257'); q.strokeStyle = 'rgba(90,55,25,.45)'; q.lineWidth = 0.028; for (const v of [-0.21, 0, 0.21]) { q.beginPath(); q.moveTo(-0.4, v); q.lineTo(0.4, v); q.stroke(); } q.globalAlpha = hot ? 1 : 0.45; box(q, -0.055, -0.22, 0.11, 0.44, 0.05, '#fff'); box(q, -0.22, -0.055, 0.44, 0.11, 0.05, '#fff'); q.globalAlpha = 1; }, 1.1);
}

// ═══ 장독 ═══
export function jar(g: G, s: number, x: number, y: number, clock = 0, jig = 0): void {
  const turn = jig ? Math.sin(clock / 40) * 0.09 * jig : 0;
  stamp(g, 'jar', s, x, y, (q) => {
    oval(q, 0.02, 0.43, 0.38, 0.09, 'rgba(30,15,10,.3)'); q.fillStyle = '#6b3a24'; q.beginPath(); q.moveTo(-0.2, -0.24); q.bezierCurveTo(-0.52, -0.1, -0.46, 0.34, -0.22, 0.45); q.lineTo(0.22, 0.45); q.bezierCurveTo(0.46, 0.34, 0.52, -0.1, 0.2, -0.24); q.closePath(); q.fill();
    q.fillStyle = '#8a4d30'; q.beginPath(); q.moveTo(-0.17, -0.22); q.bezierCurveTo(-0.44, -0.08, -0.38, 0.28, -0.18, 0.4); q.lineTo(0.02, 0.4); q.bezierCurveTo(-0.14, 0.2, -0.12, -0.1, 0.02, -0.22); q.closePath(); q.fill(); line(q, [-0.38, 0.06, 0.38, 0.06], 0.035, 'rgba(255,220,180,.35)'); oval(q, -0.23, -0.02, 0.045, 0.12, 'rgba(255,255,255,.5)', 0.3);
    box(q, -0.27, -0.34, 0.54, 0.13, 0.05, '#4c2a1c'); oval(q, 0, -0.34, 0.27, 0.075, '#7b452d'); oval(q, 0, -0.39, 0.1, 0.045, '#4c2a1c'); box(q, -0.16, 0.1, 0.32, 0.2, 0.03, '#fff3d6'); oval(q, 0, 0.2, 0.05, 0.065, '#37b24d'); dot(q, 0.035, 0.22, 0.035, '#e03131');
  }, 1.1, turn);
}
/** 장독대 돌판 */
export function shelf(g: G, s: number, x: number, y: number, w: number, h: number): void { box(g, x - w / 2, y - h / 2 + s * 0.12, w, h, s * 0.3, 'rgba(30,20,20,.35)'); box(g, x - w / 2, y - h / 2, w, h, s * 0.3, '#8d8a99'); box(g, x - w / 2 + s * 0.08, y - h / 2 + s * 0.06, w - s * 0.16, h - s * 0.2, s * 0.24, '#b9b6c6'); }

// ═══ 무기 ═══
const base = (g: G, c: string, d: string) => { oval(g, 0, 0.36, 0.4, 0.12, 'rgba(30,15,10,.28)'); box(g, -0.36, 0.06, 0.72, 0.33, 0.1, d); box(g, -0.36, 0.02, 0.72, 0.29, 0.1, c); box(g, -0.31, 0.05, 0.62, 0.06, 0.03, 'rgba(255,255,255,.35)'); };
const HEAD: Record<Arm, (g: G, lv: number) => void> = {
  // 고추 세 자루를 묶은 총
  g(g, lv) { const n = lv; for (let i = 0; i < n; i++) { const y = (i - (n - 1) / 2) * 0.2; line(g, [-0.12, y, 0.36, y * 0.8], 0.19, INK); line(g, [-0.12, y, 0.36, y * 0.8], 0.14, '#e03131'); line(g, [-0.02, y - 0.035, 0.28, y * 0.8 - 0.03], 0.03, '#ff9c9c'); dot(g, 0.43, y * 0.8, 0.045, INK); } box(g, -0.3, -0.17 - n * 0.03, 0.24, 0.34 + n * 0.06, 0.08, INK); box(g, -0.28, -0.15 - n * 0.03, 0.2, 0.3 + n * 0.06, 0.07, '#2f9e44'); },
  c(g, lv) { const r = 0.15 + lv * 0.02; line(g, [-0.1, 0, 0.3, 0], r * 2 + 0.07, INK); line(g, [-0.1, 0, 0.3, 0], r * 2, '#8a5a34'); box(g, 0.22, -r - 0.05, 0.15, r * 2 + 0.1, 0.04, '#5c3a20'); dot(g, 0.38, 0, r * 0.95, '#d8f5a2'); for (const [x, y] of [[0.42, -0.06], [0.42, 0.07], [0.35, 0]]) dot(g, x, y, r * 0.5, '#8ce05f'); line(g, [-0.05, -r * 0.6, 0.18, -r * 0.6], 0.04, 'rgba(255,255,255,.4)'); if (lv > 1) box(g, 0.02, -r - 0.03, 0.07, r * 2 + 0.06, 0.02, '#ffd43b'); if (lv > 2) box(g, 0.13, -r - 0.03, 0.05, r * 2 + 0.06, 0.02, '#ffd43b'); },
  w(g, lv) { oval(g, -0.06, 0, 0.27, 0.24, INK); oval(g, -0.06, 0, 0.23, 0.2, '#e7f5ff'); oval(g, -0.06, 0.02, 0.17, 0.13, '#74c0fc'); dot(g, -0.12, -0.03, 0.045, '#fff'); dot(g, 0, 0.05, 0.035, '#fff'); line(g, [0.12, 0, 0.36, 0], 0.17, INK); line(g, [0.12, 0, 0.36, 0], 0.11, '#4dabf7'); if (lv > 1) { line(g, [0.1, -0.15, 0.32, -0.11], 0.1, INK); line(g, [0.1, -0.15, 0.32, -0.11], 0.055, '#a5d8ff'); } if (lv > 2) { line(g, [0.1, 0.15, 0.32, 0.11], 0.1, INK); line(g, [0.1, 0.15, 0.32, 0.11], 0.055, '#a5d8ff'); } },
  m(g, lv) { line(g, [-0.3, 0, 0.2, 0], 0.13, INK); line(g, [-0.3, 0, 0.2, 0], 0.08, '#b98149'); if (lv > 1) { line(g, [-0.2, -0.13, 0.1, -0.13], 0.06, '#845ef7'); line(g, [-0.2, 0.13, 0.1, 0.13], 0.06, '#845ef7'); } oval(g, 0.25, 0, 0.19 + lv * 0.015, 0.155 + lv * 0.015, INK); oval(g, 0.25, 0, 0.16 + lv * 0.015, 0.125 + lv * 0.015, '#fff'); oval(g, 0.16, 0, 0.07, 0.11, '#a9e34b'); for (const y of [-0.06, 0.06]) line(g, [0.08, y, -0.02, y * 2.2], 0.05, '#51a83a'); },
};
export interface Shown { lv: number; /** 겨눈 쪽 (라디안) */ turn: number; /** 쏜 지 얼마나 됐나 0 ~ 1 */ kick: number; stun: boolean; up: boolean; clock: number }
export function tower(g: G, k: Arm, s: number, x: number, y: number, o: Shown): void {
  const big = 1 + 0.08 * (o.lv - 1); const z = s * 1.62 * big; stamp(g, `base${k}`, z, x, y, (q) => base(q, { g: '#ffb3a7', c: '#c0eb75', w: '#a5d8ff', m: '#d0bfff' }[k], { g: '#b3392b', c: '#5c940d', w: '#1c7ed6', m: '#6741d9' }[k]), 1.1);
  if (o.up && !o.stun) { g.strokeStyle = `rgba(255,212,59,${0.6 + 0.4 * Math.sin(o.clock / 60)})`; g.lineWidth = s * 0.1; g.beginPath(); g.arc(x, y, s * 0.82, 0, TAU); g.stroke(); }
  const back = o.kick * s * 0.16; const flip = Math.cos(o.turn) < 0; g.save(); g.translate(x - Math.cos(o.turn) * back, y - s * 0.16 - Math.sin(o.turn) * back); g.rotate(o.turn); if (flip) g.scale(1, -1); g.globalAlpha = 1; stamp(g, `head${k}${o.lv}`, z, 0, 0, (q) => HEAD[k](q, o.lv), 1.15); g.restore();
  for (let i = 1; i < o.lv; i++) star(g, x + (i - 1 - (o.lv - 2) / 2) * s * 0.36, y + s * 0.62, s * 0.19);
  if (o.stun) { g.globalAlpha = 0.55; oval(g, x, y, s * 0.74, s * 0.74, '#495057'); g.globalAlpha = 1; text(g, '💤', x, y - s * 0.1 + Math.sin(o.clock / 160) * s * 0.08, s * 0.8, '#fff', '', 0); text(g, '깨워요!', x, y + s * 0.62, Math.max(12, s * 0.36), '#ffe066'); }
}
export function star(g: G, x: number, y: number, r: number, c = '#ffd43b'): void { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * 0.5; g.strokeStyle = INK; g.stroke(); g.fillStyle = c; g.fill(); }
/** 고르는 단추에 넣는 무기 그림 */
export const paintArm = (g: G, k: Arm, lv = 1): void => { base(g, { g: '#ffb3a7', c: '#c0eb75', w: '#a5d8ff', m: '#d0bfff' }[k], { g: '#b3392b', c: '#5c940d', w: '#1c7ed6', m: '#6741d9' }[k]); g.save(); g.translate(0, -0.1); g.rotate(-0.45); HEAD[k](g, lv); g.restore(); };
/** 날아가는 것: q 는 0 ~ 1 */
export function shot(g: G, k: Arm, lv: number, s: number, x: number, y: number, turn: number, q: number): void {
  const up = k === 'c' || k === 'm' ? Math.sin(q * Math.PI) * s * 0.9 : 0; if (up) oval(g, x, y, s * 0.2, s * 0.1, 'rgba(20,20,30,.25)'); const size = s * (k === 'g' ? 0.5 : k === 'w' ? 0.5 : 0.62 + lv * 0.08);
  stamp(g, `shot${k}`, size, x, y - up, (b) => { if (k === 'g') { line(b, [-0.34, 0, 0.3, 0], 0.32, INK); line(b, [-0.34, 0, 0.3, 0], 0.22, '#ff4d4d'); line(b, [-0.4, 0, -0.5, -0.06], 0.1, '#37b24d'); } else if (k === 'c') { dot(b, 0, 0, 0.46, INK); dot(b, 0, 0, 0.4, '#b2f2a0'); for (const [u, v, r] of [[-0.12, -0.1, 0.2], [0.14, 0, 0.19], [-0.04, 0.17, 0.17]]) { dot(b, u, v, r, '#74c750'); dot(b, u, v, r * 0.6, '#d8f5a2'); } } else if (k === 'w') { dot(b, 0, 0, 0.4, '#1c7ed6'); dot(b, 0, 0, 0.32, '#99e9f2'); dot(b, -0.1, -0.1, 0.1, '#fff'); } else { oval(b, 0, 0, 0.47, 0.34, INK); oval(b, 0, 0, 0.42, 0.29, '#fff'); oval(b, -0.24, 0, 0.17, 0.24, '#a9e34b'); line(b, [-0.4, 0, -0.52, -0.1], 0.09, '#51a83a'); } }, 1.15, k === 'g' ? turn : q * 7);
}

// ═══ 도둑 ═══ 오른쪽을 보고 그린다. 모두 보자기를 쓴 도둑
const eyes = (g: G, x: number, y: number, r: number, gap: number) => { box(g, x - gap - r * 1.5, y - r * 1.25, gap * 2 + r * 3, r * 2.5, r * 1.2, '#2b2140'); for (const d of [-gap, gap]) { dot(g, x + d, y, r, '#fff'); dot(g, x + d + r * 0.3, y, r * 0.5, INK); } };
const scarf = (g: G, x: number, y: number, w: number, c = '#2f9e68') => { box(g, x - w, y, w * 2, 0.1, 0.05, c); line(g, [x - w * 0.9, y + 0.05, x - w * 1.25, y - 0.04], 0.07, c); line(g, [x - w * 0.9, y + 0.05, x - w * 1.3, y + 0.12], 0.07, c); };
const feet = (g: G, xs: number[], y: number, c: string) => { for (const x of xs) oval(g, x, y, 0.095, 0.06, c); };
const pig = (g: G, c: string, d: string, boss: boolean) => { oval(g, 0, 0.4, 0.42, 0.08, 'rgba(20,10,10,.25)'); feet(g, [-0.25, -0.08, 0.12, 0.28], 0.37, d); oval(g, -0.03, 0.1, 0.44, 0.31, d); oval(g, -0.04, 0.07, 0.41, 0.28, c); for (let i = 0; i < 5; i++) line(g, [-0.34 + i * 0.13, -0.14 - (i % 2) * 0.03, -0.3 + i * 0.13, -0.26 - (i % 2) * 0.04], 0.06, d); oval(g, 0.22, -0.02, 0.25, 0.24, d); oval(g, 0.22, -0.03, 0.225, 0.215, c); eyes(g, 0.23, -0.09, 0.05, 0.09); oval(g, 0.34, 0.07, 0.115, 0.085, '#ffb3a7'); dot(g, 0.31, 0.07, 0.022, d); dot(g, 0.375, 0.07, 0.022, d); for (const x of [0.22, 0.46]) line(g, [x, 0.13, x + 0.01, 0.04], 0.045, '#fff'); g.fillStyle = d; for (const x of [0.06, 0.36]) { g.beginPath(); g.moveTo(x - 0.08, -0.18); g.lineTo(x, -0.36); g.lineTo(x + 0.08, -0.2); g.fill(); } if (boss) { box(g, -0.05, -0.33, 0.52, 0.12, 0.05, '#e03131'); line(g, [-0.03, -0.27, -0.16, -0.33], 0.07, '#e03131'); line(g, [0.12, -0.02, 0.02, 0.12], 0.035, '#fff'); } else scarf(g, 0.13, 0.17, 0.2); };
const coon = (g: G, boss: boolean) => { oval(g, 0, 0.41, 0.34, 0.08, 'rgba(20,10,10,.25)'); for (let i = 0; i < 4; i++) dot(g, -0.29 - i * 0.055, 0.14 - i * 0.07, 0.12 - i * 0.012, i % 2 ? '#4a3a34' : '#a08470'); feet(g, [-0.13, 0.13], 0.39, '#4a3a34'); oval(g, 0, 0.16, 0.27, 0.25, '#8a6f5e'); oval(g, 0.03, 0.2, 0.17, 0.18, '#e2cdb8'); g.fillStyle = '#4a3a34'; for (const x of [-0.17, 0.2]) dot(g, x, -0.32, 0.095, '#4a3a34'); oval(g, 0.02, -0.12, 0.3, 0.235, '#a08470'); oval(g, 0.05, -0.02, 0.18, 0.12, '#f2e2d2'); eyes(g, 0.05, -0.13, 0.055, 0.105); oval(g, 0.09, -0.02, 0.045, 0.033, INK); scarf(g, 0.01, 0.07, 0.23, boss ? '#7048e8' : '#2f9e68'); if (boss) { g.fillStyle = '#ffd43b'; g.beginPath(); g.moveTo(-0.17, -0.29); g.lineTo(-0.2, -0.49); g.lineTo(-0.07, -0.39); g.lineTo(0.02, -0.5); g.lineTo(0.11, -0.39); g.lineTo(0.24, -0.49); g.lineTo(0.21, -0.29); g.closePath(); g.fill(); dot(g, 0.02, -0.36, 0.035, '#e03131'); } };
const THIEF_ART: Record<Kind, (g: G) => void> = {
  m(g) { oval(g, 0, 0.36, 0.33, 0.08, 'rgba(20,10,10,.25)'); line(g, [-0.25, 0.24, -0.4, 0.14, -0.46, 0.24], 0.05, '#ffb3c1'); oval(g, -0.02, 0.16, 0.31, 0.21, '#868e96'); oval(g, -0.03, 0.13, 0.28, 0.18, '#adb5bd'); for (const x of [-0.02, 0.24]) { dot(g, x, -0.17, 0.14, '#868e96'); dot(g, x, -0.17, 0.09, '#ffc9d6'); } oval(g, 0.17, 0.03, 0.23, 0.18, '#ced4da'); eyes(g, 0.19, 0, 0.045, 0.085); dot(g, 0.4, 0.07, 0.04, '#ff8fab'); feet(g, [-0.12, 0.14], 0.34, '#ffb3c1'); },
  r: (g) => coon(g, false), R: (g) => coon(g, true),
  t(g) { oval(g, 0, 0.41, 0.34, 0.08, 'rgba(20,10,10,.25)'); feet(g, [-0.15, 0.15], 0.38, '#ffb3a7'); oval(g, 0, 0.14, 0.31, 0.29, '#5b4636'); oval(g, 0.05, 0.2, 0.18, 0.19, '#8a6c54'); eyes(g, 0.06, 0, 0.05, 0.1); dot(g, 0.17, 0.09, 0.055, '#ff8fab'); for (const x of [-0.29, 0.31]) { oval(g, x, 0.2, 0.09, 0.11, '#ffc9b5'); } line(g, [-0.36, -0.1, 0.38, -0.1], 0.07, '#868e96'); box(g, -0.28, -0.4, 0.58, 0.31, 0.12, '#ced4da'); box(g, -0.24, -0.37, 0.12, 0.24, 0.05, '#f1f3f5'); line(g, [-0.28, -0.26, -0.43, -0.26], 0.08, '#495057'); },
  k(g) { g.fillStyle = '#1b2440'; g.beginPath(); g.moveTo(-0.16, 0.05); g.lineTo(-0.5, 0.2); g.lineTo(-0.47, 0.08); g.lineTo(-0.16, -0.06); g.fill(); oval(g, 0, 0.05, 0.25, 0.19, '#1b2440'); oval(g, 0.03, 0.12, 0.17, 0.115, '#fff'); dot(g, 0.21, -0.09, 0.15, '#1b2440'); g.fillStyle = '#f59f00'; g.beginPath(); g.moveTo(0.33, -0.12); g.lineTo(0.5, -0.05); g.lineTo(0.33, -0.02); g.fill(); eyes(g, 0.23, -0.1, 0.035, 0.055); scarf(g, 0.15, 0.01, 0.11, '#e8590c'); },
  b: (g) => pig(g, '#a0694b', '#6b3f2a', false), B: (g) => pig(g, '#6f7f8f', '#3b4654', true),
  D(g) { oval(g, 0, 0.44, 0.36, 0.07, 'rgba(20,10,10,.3)'); feet(g, [-0.15, 0.15], 0.42, '#1864ab'); oval(g, 0, 0.18, 0.3, 0.26, '#1971c2'); box(g, -0.27, 0.2, 0.54, 0.18, 0.08, '#f08c00'); for (const x of [-0.17, 0, 0.17]) box(g, x - 0.025, 0.21, 0.05, 0.15, 0.02, '#5c3a20'); oval(g, 0.02, -0.12, 0.3, 0.25, '#339af0'); for (const x of [-0.24, -0.1, 0.08, 0.24]) dot(g, x, -0.31, 0.1, INK); g.fillStyle = '#ffe8a3'; for (const x of [-0.12, 0.16]) { g.beginPath(); g.moveTo(x - 0.06, -0.34); g.lineTo(x, -0.52); g.lineTo(x + 0.06, -0.34); g.fill(); } eyes(g, 0.06, -0.14, 0.055, 0.11); box(g, -0.06, -0.02, 0.26, 0.09, 0.04, '#5a1a1a'); for (const x of [-0.02, 0.13]) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 0.03, 0.07); g.lineTo(x, -0.01); g.lineTo(x + 0.03, 0.07); g.fill(); } line(g, [0.29, 0.22, 0.42, -0.2], 0.13, INK); line(g, [0.29, 0.22, 0.42, -0.2], 0.09, '#b98149'); for (const [x, y] of [[0.36, -0.12], [0.44, -0.05], [0.37, 0.03]]) dot(g, x, y, 0.03, '#ffe066'); },
};
export interface Look2 { way: number; clock: number; /** 남은 힘 0 ~ 1 */ hp: number; cold: boolean; ice: boolean; hot: boolean; jar: number; boss: boolean; fly: boolean; /** 「잡아라!」를 붙인다 (맨 앞에서 달아나는 도둑만) */ call: boolean; /** 방금 맞았다 0 ~ 1 */ ouch: number }
export function thief(g: G, k: Kind, s: number, x: number, y: number, o: Look2): void {
  const hop = o.ice ? 0 : Math.abs(Math.sin(o.clock / 95)) * s * (o.fly ? 0.16 : 0.09); const lift = o.fly ? s * 0.55 : 0; const tilt = o.ice ? 0 : Math.sin(o.clock / 95) * 0.07; if (o.fly) oval(g, x, y + s * 0.3, s * 0.24, s * 0.09, 'rgba(20,20,30,.25)');
  g.save(); g.translate(x, y - hop - lift); g.scale(o.way * (1 + o.ouch * 0.16), 1 - o.ouch * 0.14); g.rotate(tilt); if (o.fly) { const f = Math.sin(o.clock / 60) * 0.7; for (const d of [-1, 1]) { g.save(); g.translate(-s * 0.02, -s * 0.03); g.rotate(d * f - 0.3); oval(g, -s * 0.1, -s * 0.22, s * 0.1, s * 0.26, d < 0 ? '#2b3a67' : '#3f5190', -0.35); g.restore(); } }
  stamp(g, `thief${k}`, s, 0, 0, THIEF_ART[k], 1.12); if (o.jar) jar(g, s * (o.boss ? 0.42 : 0.6), -s * 0.12, -s * 0.52); g.restore(); const top = y - hop - lift - s * (o.jar ? 0.86 : 0.6);
  if (o.ice) { g.globalAlpha = 0.6; box(g, x - s * 0.5, y - lift - s * 0.5, s, s * 0.98, s * 0.16, '#a5d8ff'); g.globalAlpha = 1; line(g, [x - s * 0.32, y - lift - s * 0.34, x - s * 0.12, y - lift - s * 0.4], s * 0.05, '#fff'); } else if (o.cold) for (const [u, v] of [[-0.42, -0.25], [0.42, -0.1]]) text(g, '❄', x + u * s, y - lift + v * s, s * 0.26, '#e7f5ff', '#1971c2', 0.3);
  if (o.hot && !o.ice) dot(g, x + s * 0.34, y - lift - s * 0.36, s * 0.09, '#ff4d4d');
  if (o.hp < 0.999 || o.boss) { const w = s * (o.boss ? 1.1 : 0.76); const h = Math.max(4, s * (o.boss ? 0.13 : 0.12)); box(g, x - w / 2 - 1.5, top - h - 1.5, w + 3, h + 3, h, INK); box(g, x - w / 2, top - h, w, h, h / 2, '#6d5a5a'); box(g, x - w / 2, top - h, Math.max(h, w * o.hp), h, h / 2, o.hp > 0.5 ? '#51cf66' : o.hp > 0.25 ? '#fcc419' : '#ff6b6b'); }
  if (o.call) text(g, '잡아라!', x, top - s * 0.32, Math.max(12, s * 0.34), '#ffe066');
}
export const paintThief = (g: G, k: Kind): void => THIEF_ART[k](g);
/** 배춧잎 */
export const paintLeaf = (g: G): void => { g.fillStyle = '#2b8a3e'; g.beginPath(); g.moveTo(0, 0.46); g.bezierCurveTo(-0.5, 0.3, -0.5, -0.4, 0, -0.46); g.bezierCurveTo(0.5, -0.4, 0.5, 0.3, 0, 0.46); g.fill(); g.fillStyle = '#69db7c'; g.beginPath(); g.moveTo(0, 0.4); g.bezierCurveTo(-0.42, 0.24, -0.4, -0.34, 0, -0.4); g.bezierCurveTo(0.4, -0.34, 0.42, 0.24, 0, 0.4); g.fill(); line(g, [0, 0.42, 0, -0.22], 0.12, '#ebfbee'); for (const [y, d] of [[0.12, 1], [-0.06, 1], [0.12, -1], [-0.06, -1]]) line(g, [0, y + 0.08, d * 0.22, y - 0.08], 0.045, '#ebfbee'); };
