// 쿵쾅 탱크의 모양: 탱크 여섯 · 상자 · 포탄 · 땅. 모두 코드로 빚은 장난감이다.
import { FENCE, FLAT, ROCK, BRICK, STONE, TOY, type Base, type Land } from '../../engine/tank/land';
import type { ArmId, LootId } from '../../engine/tank/arms';
import { PAINT, Shape, cut, fineNow, hex, mixC, mul, withFine, type V3 } from './gl';

const DARK = hex('#3a3346'); const RUB = hex('#4b4357'); const STEEL = hex('#c7ccd8'); const WHITE = hex('#fffaf0'); const EYE = hex('#2b1d33'); const GOLD = hex('#ffc93c');
export interface Kit { hull: Float32Array; turret: Float32Array; gun: Float32Array; /** 포신이 달린 높이 · 앞으로 나온 만큼 · 운전사 얼굴 높이 */ gz: number; gx: number; fz: number; fx: number }
/** 바퀴와 궤도 */
function tracks(s: Shape, len: number, wide: number, h = 0.36): void {
  if (fineNow() < 0.6) { for (const y of [-wide, wide]) { s.box(0, y, h / 2 + 0.01, len, 0.27, h, DARK, { bev: 0.12 }); withFine(1, () => { for (let i = 0; i < 3; i++) s.tube('y', -len / 2 + 0.2 + (i * (len - 0.4)) / 2, y + (y > 0 ? 0.1 : -0.15), h / 2 + 0.01, 0.05, 0.115, 0.115, STEEL, 7); }); } return; }
  for (const y of [-wide, wide]) { s.box(0, y, h / 2 + 0.01, len, 0.27, h, DARK, { bev: 0.12 }); for (let i = 0; i < 4; i++) { const x = -len / 2 + 0.17 + (i * (len - 0.34)) / 3; s.tube('y', x, y + (y > 0 ? 0.1 : -0.15), h / 2 + 0.01, 0.05, 0.105, 0.105, STEEL, 9); s.tube('y', x, y + (y > 0 ? 0.13 : -0.16), h / 2 + 0.01, 0.03, 0.045, 0.045, RUB, 6); } withFine(0.5, () => { for (let i = 0; i < 7; i++) s.box(-len / 2 + 0.12 + (i * (len - 0.24)) / 6, y, h + 0.012, 0.06, 0.28, 0.03, RUB); }); }
}
function gunOf(len: number, r0: number, r1: number, col: V3, tip: V3): Shape { const s = new Shape(); s.tube('x', 0, 0, 0, len, r0, r1, col, 12); s.tube('x', len - 0.12, 0, 0, 0.16, r1 * 1.42, r1 * 1.42, tip, 12); s.tube('x', len + 0.035, 0, 0, 0.012, r1 * 0.9, r1 * 0.9, EYE, 10); return s; }
const kits = new Map<string, Kit>();
/** 그 촘촘함의 탱크 (한 번 빚으면 다시 쓴다) */
export function kitOf(id: ArmId, k = 1): Kit { const key = `${id}${k}`; let q = kits.get(key); if (!q) { q = withFine(k, () => build(id)); kits.set(key, q); } return q; }
function build(id: ArmId): Kit {
  const h = new Shape(); const t = new Shape(); let g: Shape; let gz = 0.8; let gx = 0.2; let fz = 1.32; let fx = -0.08;
  if (id === 'can') {
    // 통조림 깡통 포탑
    tracks(h, 1.3, 0.42); h.box(0, 0, 0.42, 1.12, 0.72, 0.3, PAINT(), { bev: 0.08 }); h.box(0.36, 0, 0.52, 0.34, 0.6, 0.12, PAINT(0.82), { bev: 0.04 }); for (const y of [-0.24, 0.24]) h.tube('x', 0.54, y, 0.44, 0.05, 0.07, 0.07, GOLD, 9);
    t.tube('z', -0.04, 0, 0.58, 0.5, 0.36, 0.36, STEEL, 18); t.tube('z', -0.04, 0, 0.67, 0.32, 0.375, 0.375, PAINT(1.06), 18); for (const z of [0.57, 1.05]) t.tube('z', -0.04, 0, z, 0.05, 0.4, 0.4, mul(STEEL, 1.06), 18); t.box(-0.2, 0, 1.13, 0.2, 0.07, 0.04, STEEL, { bev: 0.01 }); t.box(0.335, 0, 0.83, 0.02, 0.2, 0.2, WHITE, { bev: 0.005 }); g = gunOf(0.72, 0.1, 0.085, mul(STEEL, 0.9), PAINT(0.8)); gx = 0.3; gz = 0.82; fz = 1.42;
  } else if (id === 'mole') {
    // 앞에 나사 송곳, 안전모 쓴 두더지
    tracks(h, 1.28, 0.44); h.box(-0.06, 0, 0.44, 1.04, 0.76, 0.34, PAINT(), { bev: 0.1 }); h.tube('x', 0.46, 0, 0.36, 0.5, 0.27, 0.01, GOLD, 14); for (let i = 0; i < 3; i++) h.tube('x', 0.5 + i * 0.13, 0, 0.36, 0.035, 0.27 - i * 0.07, 0.245 - i * 0.07, hex('#e39a1c'), 14);
    t.ball(-0.06, 0, 0.62, 0.4, 0.38, 0.4, hex('#8a6148'), { from: 0 }); t.ball(-0.06, 0, 0.84, 0.36, 0.35, 0.27, GOLD, { from: 0 }); t.tube('z', -0.06, 0, 0.82, 0.05, 0.42, 0.42, GOLD, 16); t.tube('x', 0.24, 0, 0.95, 0.1, 0.08, 0.1, WHITE, 10); t.ball(0.32, 0.17, 0.74, 0.05, 0.05, 0.05, EYE, { n: 8, m: 5 }); t.ball(0.32, -0.17, 0.74, 0.05, 0.05, 0.05, EYE, { n: 8, m: 5 }); g = gunOf(0.48, 0.14, 0.15, hex('#6d5a73'), hex('#4b4357')); gx = 0.26; gz = 0.7; fz = 1.38;
  } else if (id === 'frog') {
    // 납작한 몸에 눈이 툭 튀어나온 개구리
    tracks(h, 1.2, 0.4, 0.32); h.ball(0, 0, 0.36, 0.62, 0.44, 0.28, PAINT(), { from: -0.4, n: 16 }); h.ball(-0.32, 0.4, 0.3, 0.26, 0.13, 0.2, PAINT(0.85), { n: 10, m: 6 }); h.ball(-0.32, -0.4, 0.3, 0.26, 0.13, 0.2, PAINT(0.85), { n: 10, m: 6 });
    t.ball(0, 0, 0.6, 0.42, 0.4, 0.27, hex('#7bd05c'), { n: 16 }); t.tube('z', 0, 0, 0.56, 0.04, 0.425, 0.425, WHITE, 16); for (const y of [-0.21, 0.21]) { t.ball(0.12, y, 0.86, 0.15, 0.14, 0.15, hex('#7bd05c'), { n: 10, m: 7 }); t.ball(0.2, y, 0.88, 0.1, 0.105, 0.11, WHITE, { n: 10, m: 7 }); t.ball(0.28, y, 0.88, 0.04, 0.055, 0.06, EYE, { n: 8, m: 5 }); } g = gunOf(0.56, 0.085, 0.075, hex('#f783ac'), hex('#e64980')); gx = 0.34; gz = 0.62; fz = 1.2; fx = -0.2;
  } else if (id === 'pot') {
    // 커다란 무쇠솥
    tracks(h, 1.38, 0.5, 0.42); h.box(0, 0, 0.5, 1.22, 0.9, 0.36, PAINT(), { bev: 0.1 }); for (const x of [-0.42, 0, 0.42]) for (const y of [-0.46, 0.46]) h.ball(x, y, 0.52, 0.05, 0.03, 0.05, GOLD, { n: 7, m: 4 });
    const iron = hex('#4a4a5c'); t.ball(-0.04, 0, 0.92, 0.5, 0.5, 0.3, iron, { from: -1, to: 0, n: 18 }); t.tube('z', -0.04, 0, 0.9, 0.07, 0.56, 0.56, mul(iron, 1.25), 18); t.ball(-0.04, 0, 0.96, 0.48, 0.48, 0.17, mul(iron, 1.5), { from: 0, n: 18 }); t.tube('z', -0.04, 0, 1.12, 0.07, 0.1, 0.13, GOLD, 10); for (const y of [-0.58, 0.58]) t.box(-0.04, y, 0.88, 0.24, 0.12, 0.07, mul(iron, 1.2), { bev: 0.02 }); g = gunOf(0.66, 0.16, 0.15, mul(iron, 1.3), GOLD); gx = 0.36; gz = 0.82; fz = 1.52;
  } else if (id === 'hog') {
    // 가시 돋친 고슴도치
    tracks(h, 1.26, 0.42); h.box(0.02, 0, 0.42, 1.08, 0.72, 0.3, PAINT(), { bev: 0.1 }); const skin = hex('#f0c38e'); t.ball(0.02, 0, 0.72, 0.4, 0.36, 0.33, skin, { n: 14 }); t.ball(0.4, 0, 0.92, 0.07, 0.07, 0.06, EYE, { n: 8, m: 5 }); for (const y of [-0.15, 0.15]) t.ball(0.33, y, 0.94, 0.04, 0.045, 0.055, EYE, { n: 7, m: 4 });
    const spike = [hex('#9a5b34'), hex('#7a4326')]; for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { const a = Math.PI * 0.42 + ((i + (j % 2) * 0.5) / 9) * Math.PI * 1.16 * 1; const lat = 0.12 + j * 0.36; const c = Math.cos(lat); const d: V3 = [Math.cos(a) * c, Math.sin(a) * c, Math.sin(lat)]; cone(t, [0.02 + d[0] * 0.34, d[1] * 0.31, 0.74 + d[2] * 0.28], d, 0.26, 0.075, spike[(i + j) % 2]); }
    g = new Shape(); for (const y of [-0.13, 0, 0.13]) { g.tube('x', 0, y, y === 0 ? 0.06 : -0.05, 0.5, 0.06, 0.055, hex('#8c7b9c'), 9); g.tube('x', 0.42, y, y === 0 ? 0.06 : -0.05, 0.11, 0.075, 0.075, GOLD, 9); } gx = 0.3; gz = 0.72; fz = 1.46; fx = -0.1;
  } else {
    // 귀가 쫑긋한 부엉이, 길고 가는 포신
    tracks(h, 1.26, 0.38, 0.33); h.box(-0.02, 0, 0.4, 1.1, 0.62, 0.28, PAINT(), { bev: 0.1 }); h.box(-0.44, 0, 0.56, 0.2, 0.5, 0.12, PAINT(0.8), { bev: 0.04 }); const brown = hex('#a9744f'); t.ball(-0.06, 0, 0.78, 0.33, 0.33, 0.38, brown, { n: 16 }); t.ball(0.06, 0, 0.7, 0.26, 0.25, 0.27, hex('#f3dcb4'), { n: 12 }); for (const y of [-0.15, 0.15]) { t.tube('x', 0.18, y, 0.94, 0.05, 0.14, 0.13, WHITE, 14); t.tube('x', 0.22, y, 0.94, 0.03, 0.09, 0.09, GOLD, 12); t.tube('x', 0.25, y, 0.94, 0.02, 0.05, 0.05, EYE, 10); cone(t, [-0.06, y * 1.5, 1.06], [0, y * 1.4, 1], 0.24, 0.1, brown); t.ball(-0.08, y * 2.2, 0.72, 0.2, 0.07, 0.24, mul(brown, 0.85), { n: 8, m: 6 }); } cone(t, [0.22, 0, 0.86], [1, 0, -0.6], 0.12, 0.05, GOLD);
    g = gunOf(1.06, 0.06, 0.05, hex('#5b6478'), PAINT(0.9)); g.tube('x', 0.1, 0, 0.1, 0.3, 0.04, 0.045, EYE, 8); gx = 0.2; gz = 0.7; fz = 1.52;
  }
  return { hull: h.done(), turret: t.done(), gun: g.done(), gz, gx, fz, fx };
}
/** 테두리용: 같은 자리에 있는 꼭짓점의 법선을 모아서, 부풀려도 모서리가 안 벌어지게 */
export function inkOf(d: Float32Array): Float32Array { let o = inks.get(d); if (!o) { o = inkFor(d); inks.set(d, o); } return o; }
const inks = new WeakMap<Float32Array, Float32Array>();
function inkFor(d: Float32Array): Float32Array {
  const sum = new Map<string, V3>(); const key = (i: number) => `${Math.round(d[i] * 500)},${Math.round(d[i + 1] * 500)},${Math.round(d[i + 2] * 500)}`; for (let i = 0; i < d.length; i += 9) { const k = key(i); const v = sum.get(k) ?? [0, 0, 0]; v[0] += d[i + 3]; v[1] += d[i + 4]; v[2] += d[i + 5]; sum.set(k, v); }
  const o = d.slice(); for (let i = 0; i < d.length; i += 9) { const v = sum.get(key(i))!; const l = Math.hypot(...v) || 1; o[i + 3] = v[0] / l; o[i + 4] = v[1] / l; o[i + 5] = v[2] / l; } return o;
}
/** 뾰족한 뿔: 밑 a 에서 d 쪽으로 */
export function cone(s: Shape, a: V3, d: V3, len: number, r: number, c: V3): void { const l = Math.hypot(...d); const n: V3 = [d[0] / l, d[1] / l, d[2] / l]; const u0: V3 = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]; const u: V3 = [n[1] * u0[2] - n[2] * u0[1], n[2] * u0[0] - n[0] * u0[2], n[0] * u0[1] - n[1] * u0[0]]; const ul = Math.hypot(...u); const U: V3 = [u[0] / ul, u[1] / ul, u[2] / ul]; const W: V3 = [n[1] * U[2] - n[2] * U[1], n[2] * U[0] - n[0] * U[2], n[0] * U[1] - n[1] * U[0]]; const tip: V3 = [a[0] + n[0] * len, a[1] + n[1] * len, a[2] + n[2] * len]; const P = (i: number): V3 => { const q = (i / 5) * Math.PI * 2; return [a[0] + (U[0] * Math.cos(q) + W[0] * Math.sin(q)) * r, a[1] + (U[1] * Math.cos(q) + W[1] * Math.sin(q)) * r, a[2] + (U[2] * Math.cos(q) + W[2] * Math.sin(q)) * r]; }; for (let i = 0; i < 5; i++) s.tri(P(i), P(i + 1), tip, c); }

export function crateOf(k: LootId): Float32Array {
  const s = new Shape(); const c = k === 'heal' ? hex('#fff5f5') : k === 'wind' ? hex('#ffd43b') : hex('#ff6b6b'); s.box(0, 0, 0.36, 0.72, 0.72, 0.6, c, { bev: 0.08 }); s.box(0, 0, 0.36, 0.76, 0.16, 0.64, mul(c, 0.78), { bev: 0.03 }); s.box(0, 0, 0.36, 0.16, 0.76, 0.64, mul(c, 0.78), { bev: 0.03 });
  if (k === 'heal') { s.box(0, 0, 0.72, 0.46, 0.15, 0.1, hex('#fa5252'), { bev: 0.02 }); s.box(0, 0, 0.72, 0.15, 0.46, 0.1, hex('#fa5252'), { bev: 0.02 }); } else if (k === 'wind') { s.tube('z', 0, 0, 0.68, 0.1, 0.2, 0.2, STEEL, 10); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.box(Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.73, 0.1, 0.1, 0.1, STEEL, { bev: 0.02 }); } } else { s.ball(0, 0, 0.86, 0.22, 0.22, 0.22, DARK); s.tube('z', 0, 0, 1.06, 0.08, 0.05, 0.04, GOLD, 8); } return s.done();
}
export const shellOf = (arm: ArmId, big: boolean): Float32Array => { const s = new Shape(); const k = big ? 1.7 : 1; if (arm === 'hog') { s.ball(0, 0, 0, 0.13 * k, 0.13 * k, 0.13 * k, hex('#8f5a2f'), { n: 8, m: 5 }); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0.3], [-0.7, 0.7, -0.3], [0.7, -0.7, -0.3], [-0.7, -0.7, 0.3]] as V3[]) cone(s, [x * 0.09 * k, y * 0.09 * k, z * 0.09 * k], [x, y, z], 0.14 * k, 0.05 * k, hex('#5d3517')); } else if (arm === 'owl') { s.tube('x', -0.2, 0, 0, 0.3 * k, 0.07 * k, 0.07 * k, GOLD, 9); s.tube('x', 0.1 * k, 0, 0, 0.18 * k, 0.07 * k, 0.005, hex('#e8590c'), 9); } else { const c = arm === 'mole' ? hex('#8a6148') : arm === 'frog' ? hex('#51cf66') : arm === 'pot' ? hex('#4a4a5c') : hex('#495057'); s.ball(0, 0, 0, 0.17 * k, 0.15 * k, 0.15 * k, c, { n: 10, m: 7 }); s.tube('x', -0.05, 0, 0, 0.07, 0.165 * k, 0.165 * k, GOLD, 10); } return s.done(); };

// ── 땅 ──
export interface Look { top: V3; top2: V3; side: V3; deep: V3; rock: V3; wood: V3; brick: V3; stone: V3; toys: V3[]; fence: [V3, V3]; sea: [V3, V3]; sky: [V3, V3]; fog: V3; amb: V3 }
const TOYS = ['#ff8a5c', '#ffd43b', '#4dabf7', '#69db7c', '#e599f7'].map(hex);
export const LOOKS: Record<string, Look> = {
  sand: { top: hex('#ffe0a0'), top2: hex('#f9d38c'), side: hex('#dda95f'), deep: hex('#b98446'), rock: hex('#b7aca0'), wood: hex('#d79a55'), brick: hex('#e0705a'), stone: hex('#a9a3ad'), toys: TOYS, fence: [hex('#fff7ea'), hex('#ff9d76')], sea: [hex('#37b8e6'), hex('#9be7ff')], sky: [hex('#3f9df0'), hex('#d8f3ff')], fog: hex('#d3f0ff'), amb: [0.76, 0.75, 0.78] },
  town: { top: hex('#9ad862'), top2: hex('#8bcb55'), side: hex('#a8743f'), deep: hex('#7d5530'), rock: hex('#b9bcae'), wood: hex('#cf9150'), brick: hex('#dd6f57'), stone: hex('#a9a3ad'), toys: TOYS, fence: [hex('#fffaf0'), hex('#f3dcc0')], sea: [hex('#3aa7e0'), hex('#a5e3ff')], sky: [hex('#4aa6f2'), hex('#dff5ff')], fog: hex('#d9f2ff'), amb: [0.76, 0.76, 0.77] },
  snow: { top: hex('#ffffff'), top2: hex('#eef5ff'), side: hex('#c3d6f0'), deep: hex('#94b4dc'), rock: hex('#8fa0b8'), wood: hex('#c48d58'), brick: hex('#d8705c'), stone: hex('#a2583a'), toys: ['#e8f1ff', '#dbe9ff', '#f4f8ff', '#cfe1fb', '#e3eeff'].map(hex), fence: [hex('#b98a62'), hex('#a3764f')], sea: [hex('#5fb6dd'), hex('#d5f3ff')], sky: [hex('#7fb4e6'), hex('#eef7ff')], fog: hex('#e6f2fd'), amb: [0.74, 0.77, 0.82] },
  moon: { top: hex('#cfc8ea'), top2: hex('#c2badf'), side: hex('#8f84bf'), deep: hex('#665a9c'), rock: hex('#8d86ad'), wood: hex('#c79a6a'), brick: hex('#b86a86'), stone: hex('#a59ccd'), toys: TOYS, fence: [hex('#fff3bf'), hex('#9f94d4')], sea: [hex('#2c2370'), hex('#8c7bff')], sky: [hex('#0b0828'), hex('#3d2f82')], fog: hex('#342a72'), amb: [0.74, 0.72, 0.88] },
};
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 햇빛이 오는 쪽 */
export const SUN: V3 = [-0.42, -0.5, 0.757];
/** 한 번 잡아 두고 계속 쓰는 자리 (돌려준 것은 곧바로 그림판에 넘긴다) */
let room = new Float32Array(0);
/** 땅 한 도막을 한 덩어리로 (안 주면 전체). 그늘과 구석의 어두움은 꼭짓점 색에 구워 넣는다 */
export function landMesh(w: Land, base: Base, look: Look, x0 = 0, y0 = 0, x1 = w.n, y1 = w.n): Float32Array {
  const n = w.n; const m = base.m; const H = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : (w.g[y * n + x] + w.b[y * n + x]) / 2); const most = (x1 - x0) * (y1 - y0) * (2 + 4 * 6) * 6 * 9; if (room.length < most) room = new Float32Array(most); const out = room; let k = 0;
  const v = (x: number, y: number, z: number, a: number, b: number, c: number, r: number, g: number, l: number) => { out[k++] = x; out[k++] = y; out[k++] = z; out[k++] = a; out[k++] = b; out[k++] = c; out[k++] = r; out[k++] = g; out[k++] = l; };
  /** 그늘: 해 쪽으로 가며 더 높은 것이 있나 */
  const shade = (x: number, y: number, z: number) => { for (let i = 1; i <= 5; i++) { const s = i * 0.5; if (H(Math.floor(x + SUN[0] * s * 1.3), Math.floor(y + SUN[1] * s * 1.3)) > z + SUN[2] * s * 1.3 + 0.05) return 0.74; } return 1; };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * n + x; const g = w.g[i]; const b = w.b[i]; const z = (g + b) / 2; if (z <= 0) continue; const r = hash(x, y); const kind = m[i];
    const skin = (): V3 => { if (kind === FENCE) return look.fence[(x + y) % 2]; if (kind === BRICK) return look.brick; if (kind === TOY) return look.toys[Math.floor(hash(x >> 1, (y >> 1) + 9) * look.toys.length)]; if (kind === STONE) return look.stone; return look.wood; };
    let top: V3; if (b > 0) top = mixC(skin(), [1, 1, 1], 0.12); else if (kind === ROCK) top = mul(look.rock, 0.94 + r * 0.12); else if (g < FLAT && base.g[i] > g) top = mixC(look.side, look.deep, Math.min(1, (FLAT - g) / 4)); else top = mixC(look.top, look.top2, (x + y) % 2 ? 0.75 : r * 0.3); if (b === 0 && g > FLAT) top = mixC(top, [1, 1, 1], 0.06 * (g - FLAT));
    // 윗면: 귀퉁이마다 옆 칸이 높으면 어둡게
    const cor = (cx: number, cy: number) => { let a = 0; for (const [p, q] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (H(cx + p, cy + q) > z + 0.2) a++; return (1 - Math.min(3, a) * 0.085) * shade(cx + (x + 0.5 - cx) * 0.25, cy + (y + 0.5 - cy) * 0.25, z); }; const e = b > 0 ? 0.035 : 0; const c = [cor(x, y), cor(x + 1, y), cor(x + 1, y + 1), cor(x, y + 1)]; const p: [number, number][] = [[x + e, y + e], [x + 1 - e, y + e], [x + 1 - e, y + 1 - e], [x + e, y + 1 - e]];
    for (const q of c[0] + c[2] > c[1] + c[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0]) v(p[q][0], p[q][1], z, 0, 0, 1, top[0] * c[q], top[1] * c[q], top[2] * c[q]);
    // 블록 밑의 땅 (블록이 살짝 작아서 틈으로 물이 비치지 않게)
    if (b > 0) { const s0 = mul(look.side, 0.7); for (const q of [0, 1, 2, 0, 2, 3]) v(x + (q === 1 || q === 2 ? 1 : 0), y + (q > 1 ? 1 : 0), g / 2, 0, 0, 1, s0[0], s0[1], s0[2]); }
    // 옆면: 낮은 이웃 쪽으로, 블록과 땅을 나눠서
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const zn = H(x + dx, y + dy); if (zn >= z) continue; const ax = dx > 0 ? x + 1 : dx < 0 ? x : dy > 0 ? x + 1 : x; const ay = dy > 0 ? y + 1 : dy < 0 ? y : dx > 0 ? y : y + 1; const bx = dx > 0 ? x + 1 : dx < 0 ? x : dy > 0 ? x : x + 1; const by = dy > 0 ? y + 1 : dy < 0 ? y : dx > 0 ? y + 1 : y; const ix = -dx * e; const iy = -dy * e;
      const band = (z0: number, z1: number, col: V3, dark: number, inset: boolean) => { const X0 = ax + (inset ? ix : 0); const Y0 = ay + (inset ? iy : 0); const X1 = bx + (inset ? ix : 0); const Y1 = by + (inset ? iy : 0); const lo = mul(col, dark); v(X0, Y0, z0, dx, dy, 0, ...lo); v(X1, Y1, z0, dx, dy, 0, ...lo); v(X1, Y1, z1, dx, dy, 0, ...col); v(X0, Y0, z0, dx, dy, 0, ...lo); v(X1, Y1, z1, dx, dy, 0, ...col); v(X0, Y0, z1, dx, dy, 0, ...col); };
      const zg = g / 2; if (b > 0) { const col = skin(); for (let q = b; q > 0; q -= 2) { const z1 = zg + q / 2; const z0 = Math.max(zn, zg + Math.max(0, q - 2) / 2); if (z1 <= zn) break; band(z0, z1, mul(col, (q >> 1) % 2 ? 1 : 0.9), 0.86, true); } }
      if (zg > zn) { const lip = Math.max(zn, zg - 0.16); if (b === 0 && kind !== ROCK && g >= FLAT) { band(lip, zg, mul(look.top2, 0.95), 1, false); if (lip > zn) band(zn, lip, look.side, 0.72, false); } else band(zn, zg, kind === ROCK ? mul(look.rock, 0.86) : mixC(look.side, look.deep, 0.4), 0.74, false); }
    }
  } return out.subarray(0, k);
}
