// 으라차차 링의 모양: 내복 입은 사람 · 집안 물건 무기 여덟 · 날아가는 것 · 링 열. 모두 코드로 빚은 장난감이다. 로망 무기와 화려한 링의 장식은 dream.ts.
import type { ArmId } from '../../engine/ring/arms';
import { innerOf, type Ring, type RingId } from '../../engine/ring/rings';
import { PAINT, Shape, fineNow, hex, mixC, model, mul, type Model, type V3 } from '../tank/gl';
import { cone } from '../tank/models';
import { DREAM_GEAR } from './dream';

const INKY = hex('#3a3346'); const WHITE = hex('#fffaf0'); const WOOD = hex('#d9a066'); const WOOD2 = hex('#b97f45'); const RED = hex('#ff5d5d'); const GOLD = hex('#ffc93c'); const ORANGE = hex('#ff9a2e'); const LEAF = hex('#3fae52'); const IRON = hex('#5a5870'); const STEEL = hex('#c7ccd8');
const mesh = (f: (s: Shape) => void): Float32Array => { const s = new Shape(); f(s); return s.done(); };

// ── 사람 ── 앞이 +x. 몸통은 발밑이 0
export const TORSO = model((s) => { s.ball(0, 0, 0.7, 0.31, 0.35, 0.36, PAINT(), { n: 16, m: 10 }); s.ball(0.1, 0, 0.68, 0.24, 0.26, 0.27, PAINT(1.32), { n: 14, m: 8 }); s.tube('z', 0, 0, 0.98, 0.07, 0.24, 0.22, WHITE, 14); for (const z of [0.6, 0.76]) s.ball(0.325, 0, z, 0.03, 0.035, 0.035, INKY, { n: 7, m: 4 }); });
/** 두건: 얼굴은 앞에 그림으로 붙인다 */
export const HOOD = model((s) => { s.ball(0, 0, 0, 0.44, 0.46, 0.44, PAINT(), { n: 18, m: 11 }); for (const y of [-0.27, 0.27]) { s.ball(-0.04, y, 0.4, 0.13, 0.12, 0.14, PAINT(0.88), { n: 10, m: 6 }); s.ball(0.05, y, 0.41, 0.07, 0.07, 0.08, PAINT(1.35), { n: 8, m: 5 }); } s.ball(-0.44, 0, 0.02, 0.1, 0.1, 0.1, WHITE, { n: 9, m: 6 }); });
export const BOOT = model((s) => { s.ball(0.05, 0, 0.1, 0.2, 0.135, 0.12, PAINT(0.72), { n: 12, m: 7, from: -0.7 }); s.tube('z', -0.02, 0, 0.1, 0.24, 0.1, 0.12, PAINT(0.92), 10); });
/** 몸통과 두건은 늘 붙어 다닌다: 한 덩어리로 (한 사람에 한 번만 부르게) */
export const BODY: Model = (k = fineNow()) => { let d = bodies.get(k); if (!d) { const a = TORSO(k); const b = HOOD(k); d = new Float32Array(a.length + b.length); d.set(a); d.set(b, a.length); for (let i = a.length; i < d.length; i += 9) { d[i] += 0.02; d[i + 2] += 1.34; } bodies.set(k, d); } return d; };
const bodies = new Map<number, Float32Array>();
/** 팔: 어깨에서 손까지 +x 로 */
export const LIMB = model((s) => { s.tube('x', 0, 0, 0, 1, 0.095, 0.085, PAINT(0.94), 9); });
export const PAW = model((s) => { s.ball(0, 0, 0, 0.135, 0.135, 0.13, WHITE, { n: 11, m: 7 }); });

// ── 무기 ── 손잡이가 (0,0,0), +x 로 뻗는다
const bang = model((s) => { s.tube('x', -0.16, 0, 0, 0.86, 0.055, 0.055, hex('#fff3bf'), 9); s.tube('y', 0.84, -0.46, 0, 0.92, 0.27, 0.27, RED, 18); for (const y of [-0.5, 0.42]) s.tube('y', 0.84, y, 0, 0.08, 0.34, 0.34, GOLD, 18); for (const y of [-0.22, -0.02, 0.18]) s.tube('y', 0.84, y, 0, 0.05, 0.3, 0.3, hex('#e03131'), 16); });
const hand = model((s) => { s.tube('x', -0.2, 0, 0, 1.5, 0.045, 0.05, WOOD, 9); s.tube('x', -0.24, 0, 0, 0.12, 0.07, 0.07, WOOD2, 9); s.box(1.4, 0, 0, 0.26, 0.36, 0.1, WOOD, { bev: 0.04 }); for (const y of [-0.135, -0.045, 0.045, 0.135]) { s.box(1.58, y, -0.02, 0.18, 0.07, 0.08, WOOD, { bev: 0.02 }); s.box(1.66, y, -0.09, 0.07, 0.07, 0.17, WOOD2, { bev: 0.02 }); } });
const spring = model((s) => { for (let i = 0; i < 3; i++) s.tube('x', -0.02 + i * 0.07, 0, 0, 0.035, 0.1, 0.1, STEEL, 10); s.tube('x', 0.16, 0, 0, 0.12, 0.17, 0.19, WHITE, 12); s.ball(0.44, 0, 0.02, 0.27, 0.24, 0.25, RED, { n: 14, m: 9 }); s.ball(0.36, 0.2, 0.09, 0.12, 0.09, 0.1, hex('#e03131'), { n: 9, m: 6 }); });
const pan = model((s) => { s.tube('x', -0.2, 0, 0, 0.62, 0.06, 0.05, hex('#3f3b52'), 9); s.ball(-0.18, 0, 0, 0.08, 0.08, 0.08, RED, { n: 8, m: 5 }); s.tube('y', 0.8, -0.05, 0, 0.12, 0.42, 0.46, IRON, 20); s.tube('y', 0.8, 0.065, 0, 0.02, 0.39, 0.39, mul(IRON, 0.7), 20); s.ball(0.82, 0.1, 0.02, 0.24, 0.025, 0.2, WHITE, { n: 12, m: 6 }); s.ball(0.84, 0.13, 0.03, 0.09, 0.05, 0.09, GOLD, { n: 10, m: 6 }); });
const RAIN = ['#ff6b6b', '#ffa94d', '#ffe066', '#8ce99a', '#74c0fc', '#b197fc'].map(hex);
const fan = model((s) => { s.tube('x', -0.2, 0, 0, 0.32, 0.055, 0.045, WOOD2, 9); const n = 12; const a0 = -1.15; const R = 1.12; const Y = 0.045; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 2.3; const b = a0 + ((i + 1) / n) * 2.3; const P = (t: number, r: number, y: number): V3 => [0.08 + Math.cos(t) * r, y, Math.sin(t) * r]; const c = mul(RAIN[Math.floor((i / n) * 6)], i % 2 ? 1 : 0.93); s.quad(P(a, 0.1, -Y), P(a, R, -Y), P(b, R, -Y), P(b, 0.1, -Y), c); s.quad(P(b, 0.1, Y), P(b, R, Y), P(a, R, Y), P(a, 0.1, Y), c); s.quad(P(a, R, -Y), P(a, R, Y), P(b, R, Y), P(b, R, -Y), WHITE); if (!i) s.quad(P(a, 0.1, Y), P(a, R, Y), P(a, R, -Y), P(a, 0.1, -Y), WOOD2); if (i === n - 1) s.quad(P(b, 0.1, -Y), P(b, R, -Y), P(b, R, Y), P(b, 0.1, Y), WOOD2); } });
const fruit = (s: Shape, x: number, y: number, z: number, r: number) => { s.ball(x, y, z, r, r, r * 0.86, ORANGE, { n: 12, m: 8 }); s.tube('z', x, y, z + r * 0.8, r * 0.16, r * 0.14, r * 0.1, LEAF, 6); s.ball(x + r * 0.32, y, z + r * 0.92, r * 0.36, r * 0.17, r * 0.07, LEAF, { n: 7, m: 4 }); };
const gyul = model((s) => fruit(s, 0.14, 0, 0.02, 0.18));
export const BASKET = model((s) => { s.tube('z', 0, 0, -0.2, 0.32, 0.2, 0.32, WOOD, 14); s.tube('z', 0, 0, 0.1, 0.06, 0.35, 0.35, WOOD2, 14); s.tube('z', 0, 0, -0.08, 0.05, 0.275, 0.285, WOOD2, 14); for (const [x, y, z] of [[0.13, 0, 0.18], [-0.12, 0.1, 0.18], [-0.1, -0.13, 0.17], [0, 0, 0.3]]) fruit(s, x, y, z, 0.14); });
const ssireum = model((s) => { s.ball(0.12, 0, 0, 0.23, 0.21, 0.2, hex('#ffd8a8'), { n: 12, m: 8 }); s.tube('x', -0.06, 0, 0, 0.12, 0.14, 0.17, hex('#4263eb'), 12); });
export const SASH = model((s) => { s.tube('z', 0, 0, 0.5, 0.16, 0.36, 0.385, hex('#4263eb'), 18); s.tube('z', 0, 0, 0.55, 0.05, 0.39, 0.39, WHITE, 18); s.ball(0.37, 0, 0.58, 0.08, 0.14, 0.1, hex('#364fc7'), { n: 9, m: 6 }); for (const y of [-0.1, 0.1]) s.box(0.39, y, 0.42, 0.05, 0.11, 0.26, hex('#4263eb'), { bev: 0.02 }); });
const CLOTH = [hex('#ff8fab'), hex('#fff0f3')];
const umb = model((s) => { s.tube('x', -0.22, 0, 0, 1.44, 0.03, 0.03, STEEL, 7); s.tube('x', -0.32, 0, 0, 0.16, 0.055, 0.055, WOOD2, 8); s.ball(-0.32, 0, -0.07, 0.06, 0.05, 0.11, WOOD2, { n: 8, m: 5 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.tube('x', 0.2, Math.cos(a) * 0.035, Math.sin(a) * 0.035, 0.92, 0.12, 0.015, CLOTH[i % 2], 7); } cone(s, [1.2, 0, 0], [1, 0, 0], 0.14, 0.03, GOLD); });
/** 활짝 편 우산: 손잡이가 (0,0,0), +x 끝이 꼭지 */
export const CANOPY = model((s) => { s.tube('x', -0.2, 0, 0, 1.2, 0.03, 0.03, STEEL, 7); s.ball(-0.24, 0, -0.06, 0.06, 0.05, 0.11, WOOD2, { n: 8, m: 5 }); const n = 16; const R = 0.98; const P = (i: number, k: number): V3 => { const a = (i / n) * Math.PI * 2; const r = R * Math.sin((k * Math.PI) / 2) * (k > 0.99 && i % 2 ? 0.93 : 1); return [1.02 - (1 - Math.cos((k * Math.PI) / 2)) * 0.62, Math.cos(a) * r, Math.sin(a) * r]; }; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const c = CLOTH[(i >> 1) % 2]; const a = P(i, k / 4); const b = P(i + 1, k / 4); const d = P(i + 1, (k + 1) / 4); const e = P(i, (k + 1) / 4); s.quad(a, e, d, b, c); s.quad(a, b, d, e, mul(c, 0.82)); } cone(s, [1, 0, 0], [1, 0, 0], 0.16, 0.035, GOLD); });
export const GEAR: Record<ArmId, Model> = { bang, hand, spring, pan, fan, gyul, ssireum, umb, ...DREAM_GEAR };

// ── 날아가는 것 · 떨어지는 것 ──
export const FRUIT = model((s) => fruit(s, 0, 0, 0, 0.2)); export const BIG_FRUIT = model((s) => fruit(s, 0, 0, 0, 0.46));
export const PUNCH = model((s) => { s.ball(0, 0, 0, 0.36, 0.31, 0.32, RED, { n: 14, m: 9 }); s.ball(-0.06, 0.26, 0.1, 0.15, 0.11, 0.12, hex('#e03131'), { n: 9, m: 6 }); s.tube('x', -0.48, 0, 0, 0.16, 0.2, 0.25, WHITE, 12); });
export const COIL = model((s) => { s.tube('x', 0, 0, 0, 0.09, 0.15, 0.15, STEEL, 10); });
export const TWIST = model((s) => { for (let i = 0; i < 6; i++) { const z = 0.05 + i * 0.3; s.tube('z', Math.sin(i * 1.4) * 0.1, Math.cos(i * 1.4) * 0.1, z, 0.2, 0.2 + i * 0.12, 0.25 + i * 0.12, i % 2 ? hex('#d0ebff') : hex('#ffffff'), 14, false); } });
export const RICE = model((s) => { const P: [number, number][] = [[0, 0.42], [0.42, -0.26], [-0.42, -0.26]]; for (const [y, z] of P) s.ball(0, y * 0.62, 0.34 + z * 0.55, 0.17, 0.2, 0.2, WHITE, { n: 11, m: 8 }); s.ball(0, 0, 0.3, 0.17, 0.32, 0.28, WHITE, { n: 12, m: 8 }); s.box(0, 0, 0.17, 0.37, 0.24, 0.3, hex('#2f3b34'), { bev: 0.03 }); });
export const BALLOON = model((s) => { s.ball(0, 0, 0.42, 0.36, 0.36, 0.4, hex('#4dabf7'), { n: 16, m: 10 }); s.ball(0.14, -0.2, 0.6, 0.07, 0.06, 0.09, WHITE, { n: 8, m: 5 }); s.tube('z', 0, 0, 0.8, 0.1, 0.05, 0.1, hex('#1c7ed6'), 9); });
export const CLOUD = model((s) => { for (const [x, y, z, r] of [[0, 0, 0, 0.55], [0, 0.55, -0.04, 0.42], [0, -0.55, -0.04, 0.42], [0.15, 0.25, 0.12, 0.4], [0.1, -0.28, 0.1, 0.4]]) s.ball(x, y, z, r * 0.9, r, r * 0.62, WHITE, { n: 12, m: 7 }); });

// ── 링 ──
export interface Look { sky: [V3, V3]; sea: [V3, V3]; fog: V3; amb: V3 }
export const LOOKS: Record<RingId, Look> = {
  sand: { sky: [hex('#4aa6f2'), hex('#dff5ff')], sea: [hex('#b4e2fc'), hex('#d9f2ff')], fog: hex('#cfeeff'), amb: [0.76, 0.75, 0.77] },
  rope: { sky: [hex('#ff9d6b'), hex('#ffe9c7')], sea: [hex('#ffcfa6'), hex('#ffe3c6')], fog: hex('#ffe0bd'), amb: [0.8, 0.74, 0.74] },
  ice: { sky: [hex('#6f8fe0'), hex('#e6f0ff')], sea: [hex('#b9cdf6'), hex('#d6e3fb')], fog: hex('#d9e6ff'), amb: [0.75, 0.78, 0.84] },
  disc: { sky: [hex('#2a1f5c'), hex('#8a5cc4')], sea: [hex('#4a3590'), hex('#6a4fb8')], fog: hex('#6a4aa8'), amb: [0.8, 0.76, 0.88] },
  donut: { sky: [hex('#ff9fc0'), hex('#fff0f6')], sea: [hex('#ffc9dc'), hex('#ffe0ea')], fog: hex('#ffe0eb'), amb: [0.79, 0.75, 0.78] },
  lava: { sky: [hex('#3b1830'), hex('#ff8a4a')], sea: [hex('#e8480f'), hex('#ffab2e')], fog: hex('#c9502a'), amb: [0.84, 0.72, 0.7] },
  storm: { sky: [hex('#26305e'), hex('#8b9bd0')], sea: [hex('#56639a'), hex('#7786bd')], fog: hex('#7c8abf'), amb: [0.76, 0.78, 0.88] },
  whale: { sky: [hex('#3f7fe0'), hex('#ffe9d2')], sea: [hex('#a8dcf7'), hex('#e6f7ff')], fog: hex('#cdeafa'), amb: [0.77, 0.77, 0.8] },
  half: { sky: [hex('#5a4a9c'), hex('#ffc6a8')], sea: [hex('#b7a7dc'), hex('#d8c4e6')], fog: hex('#d3b6d2'), amb: [0.79, 0.75, 0.8] },
  temple: { sky: [hex('#3f86dc'), hex('#ffeec4')], sea: [hex('#8fc6ef'), hex('#c4e4fa')], fog: hex('#bfe0f5'), amb: [0.76, 0.74, 0.74] },
};
const EDGE = [hex('#ff6b6b'), hex('#fff8ec')];
/** 둥근 띠: r0 ~ r1, 높이 z0 ~ z1 (위를 보는 면) */
function band(s: Shape, r0: number, r1: number, z0: number, z1: number, n: number, col: (i: number) => V3): void { if (n > 40 && fineNow() < 0.6) { const c = col; col = (i) => c(i * 2); n /= 2; } for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2; const c = col(i); const A: V3 = [Math.cos(a) * r0, Math.sin(a) * r0, z0]; const B: V3 = [Math.cos(a) * r1, Math.sin(a) * r1, z1]; const C: V3 = [Math.cos(b) * r1, Math.sin(b) * r1, z1]; const D: V3 = [Math.cos(b) * r0, Math.sin(b) * r0, z0]; if (r0 > 0.001) s.quad(A, B, C, D, c); else s.tri(A, B, C, c); } }
/** 바깥 옆면 (out −1 이면 안쪽을 보는 옆면) */
function wall(s: Shape, r0: number, z0: number, r1: number, z1: number, n: number, col: (i: number) => V3, out = 1): void { if (n > 40 && fineNow() < 0.6) { const c = col; col = (i) => c(i * 2); n /= 2; } for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2; const A: V3 = [Math.cos(a) * r0, Math.sin(a) * r0, z0]; const B: V3 = [Math.cos(b) * r0, Math.sin(b) * r0, z0]; const C: V3 = [Math.cos(b) * r1, Math.sin(b) * r1, z1]; const D: V3 = [Math.cos(a) * r1, Math.sin(a) * r1, z1]; if (out > 0) s.quad(A, B, C, D, col(i)); else s.quad(B, A, D, C, col(i)); } }
export function ringMesh(g: Ring): Float32Array {
  return mesh((s) => {
    const R = innerOf(g); const N = 72; if (g.id === 'rope') {
      const sq = (r: number, z: number, w: number, c: V3) => s.box(0, 0, z, r * 2, r * 2, w, c, { bev: 0.05 }); sq(R, -0.35, 0.7, hex('#4c6ef5')); sq(R - 0.18, 0.0, 0.02, hex('#f8f0ff')); for (let k = 0; k < 3; k++) { const r = R - 0.5 - k * (R / 3.4); if (r > 0.4) { s.box(0, 0, 0.004 + k * 0.004, r * 2, r * 2, 0.02, k % 2 ? hex('#f8f0ff') : hex('#dbe4ff'), { bev: 0.004 }); } }
      sq(R * 0.8, -1.1, 0.9, hex('#364fc7')); sq(R * 0.5, -1.9, 0.9, hex('#2b3f9e')); const e = R - g.gap; for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const [px, py] of [[R - 0.05, e], [e, R - 0.05]]) { s.tube('z', x * px, y * py, 0, 1.25, 0.11, 0.1, WHITE, 10); s.ball(x * px, y * py, 1.3, 0.17, 0.17, 0.17, RED, { n: 10, m: 7 }); }
      for (const [z, c] of [[0.42, RED], [0.74, WHITE], [1.06, hex('#4dabf7')]] as [number, V3][]) for (const k of [-1, 1]) { s.tube('x', -e, k * (R - 0.05), z, e * 2, 0.05, 0.05, c, 7); s.tube('y', k * (R - 0.05), -e, z, e * 2, 0.05, 0.05, c, 7); }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (let i = 0; i < 4; i++) { s.box(x * (R - 0.18 - i * 0.36), y * (R - 0.08), 0.012, 0.34, 0.16, 0.03, EDGE[i % 2], { bev: 0.005 }); s.box(x * (R - 0.08), y * (R - 0.18 - i * 0.36), 0.012, 0.16, 0.34, 0.03, EDGE[(i + 1) % 2], { bev: 0.005 }); } return;
    }
    const top: Record<string, (r: number, i: number) => V3> = {
      sand: (r, i) => mixC(hex('#ffe3a6'), hex('#f7cf85'), ((i * 7 + Math.floor(r * 3)) % 5) / 6), ice: (r, i) => mixC(hex('#e7f7ff'), hex('#b5e2fb'), ((i * 5 + Math.floor(r * 2)) % 7) / 8 + (Math.floor(r) % 2 ? 0.08 : 0)),
      disc: (r, i) => (r < R * 0.34 ? (i % 36 < 18 ? hex('#ff6b6b') : hex('#ffa94d')) : mixC(hex('#3a3454'), hex('#5a5080'), (Math.floor(r * 4) % 2 ? 0.25 : 0.55) + (i % 18 < 3 ? 0.35 : 0))), donut: (r, i) => mixC(hex('#ff8fb8'), hex('#ffa6c9'), ((i * 3 + Math.floor(r * 3)) % 4) / 4),
      lava: (r, i) => mixC(hex('#6a4540'), hex('#83574d'), ((i * 5 + Math.floor(r * 2)) % 6) / 6), storm: (r, i) => mixC(hex('#aab6dc'), hex('#c5cfee'), ((i * 3 + Math.floor(r * 2)) % 5) / 5), whale: (r, i) => mixC(hex('#5ba3d9'), hex('#6cb2e4'), ((i * 7 + Math.floor(r * 3)) % 5) / 5),
      half: (r, i) => (i >= N / 4 && i < (N * 3) / 4 ? mixC(hex('#e7f7ff'), hex('#b5e2fb'), ((i * 5 + Math.floor(r * 2)) % 7) / 8) : mixC(hex('#b0604a'), hex('#c67356'), ((i * 5 + Math.floor(r * 2)) % 6) / 6)), temple: (r, i) => mixC(hex('#f7efda'), hex('#dcc99c'), (Math.floor(r * 1.2) + Math.floor(i / 6)) % 2 ? 0.75 : 0.1),
    };
    const t = top[g.id] ?? top.sand; const r0 = g.r0; const steps = Math.max(4, Math.round((R - r0) * 1.6)); const last = R - 0.26; const first = r0 ? r0 + 0.26 : 0; for (let k = 0; k < steps; k++) { const a = first + ((last - first) * k) / steps; const b = first + ((last - first) * (k + 1)) / steps; band(s, a, b, 0, 0, N, (i) => t((a + b) / 2, i)); }
    // 끝은 빨강 하양 줄무늬: 어디까지가 바닥인지 한눈에 (신전은 바깥 바닥에 있다)
    band(s, last, R, 0.03, 0.03, N, (i) => (g.id === 'temple' ? hex('#d9b45a') : EDGE[Math.floor(i / 2) % 2])); wall(s, last, 0, last, 0.03, N, () => EDGE[1], -1); if (r0) { band(s, r0, first, 0.03, 0.03, N, (i) => EDGE[Math.floor(i / 2) % 2]); wall(s, first, 0, first, 0.03, N, () => EDGE[1]); }
    const side: Record<string, [V3, V3, V3]> = { sand: [hex('#e0ab63'), hex('#b98046'), hex('#8c5d33')], ice: [hex('#9bd3f5'), hex('#6bb0e6'), hex('#4c88c9')], disc: [hex('#4a4370'), hex('#362f58'), hex('#251f42')], donut: [hex('#ff8fb8'), hex('#e0a05a'), hex('#c07f3e')], lava: [hex('#7a4a42'), hex('#55302f'), hex('#ff7a1f')], storm: [hex('#93a1cc'), hex('#7382b3'), hex('#56639a')], whale: [hex('#4a90c9'), hex('#7db7e0'), hex('#dff1ff')], half: [hex('#9a7f9c'), hex('#7d6590'), hex('#5e4a78')], temple: [hex('#e6d6b0'), hex('#c4b48e'), hex('#a3926b')] }; const [a, b, c] = side[g.id] ?? side.sand;
    if (g.id === 'disc') { wall(s, R * 0.96, -0.3, R, 0.03, N, () => a); wall(s, R * 0.4, -0.55, R * 0.96, -0.3, N, () => b); wall(s, 0.7, -2.6, 0.9, -0.5, 20, () => c); s.tube('z', 0, 0, 0, 0.16, 0.16, 0.13, STEEL, 12); }
    else if (g.id === 'donut') { wall(s, R + 0.12, -0.5, R, 0.03, N, (i) => (i % 6 < 4 ? a : b)); wall(s, R - 0.1, -1.15, R + 0.12, -0.5, N, () => b); wall(s, (R + r0) / 2, -1.7, R - 0.1, -1.15, N, () => c); wall(s, r0 - 0.1, -0.5, r0, 0.03, N, () => a, -1); wall(s, r0 + 0.1, -1.15, r0 - 0.1, -0.5, N, () => b, -1); wall(s, (R + r0) / 2, -1.7, r0 + 0.1, -1.15, N, () => c, -1); let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { const w = rnd() * Math.PI * 2; const r = r0 + 0.5 + rnd() * (R - r0 - 1); s.box(Math.cos(w) * r, Math.sin(w) * r, 0.012, rnd() < 0.5 ? 0.24 : 0.08, rnd() < 0.5 ? 0.08 : 0.2, 0.035, RAIN[Math.floor(rnd() * 6)], { bev: 0.01 }); } }
    else { wall(s, R * 0.97, -0.5, R, 0.03, N, () => a); wall(s, R * 0.7, -1.5, R * 0.97, -0.5, N, () => b); wall(s, R * 0.16, -3, R * 0.7, -1.5, N, () => c); if (g.id === 'sand') { band(s, R * 0.62, R * 0.62 + 0.2, 0.035, 0.035, N, (i) => (i % 3 ? hex('#f1dcae') : hex('#d9b878'))); } else if (g.id === 'ice') { let q = 5; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 12; i++) { const w = rnd() * 6.28; const r = rnd() * (R - 1.4); const L = 0.5 + rnd() * 0.9; s.box(Math.cos(w) * r, Math.sin(w) * r, 0.008, L, 0.05, 0.012, WHITE, { bev: 0.003, lean: 0 }); } } }
  });
}
