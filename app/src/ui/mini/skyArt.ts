// 🛩️ 종이비행기 대작전 그림: 색종이로 접은 친구들과 겹겹이 오려 붙인 종이 풍경. 모두 코드로 직접 그린다 (남의 그림 없음).
// 접힌 면마다 밝기를 달리한 다각형(면)이라 종이접기처럼 보인다. 한 번 그린 것은 기억해 두고 돌려쓴다.
import {
  BOSS_AT, FOE, PLANE_R, POWER_MAX, SKY_H, SKY_W, TIGER, foeAt, skyPlan, tigerAt, type FoeKind, type Live, type SkyCourse, type SkyItem, type SkyRun,
} from '../../engine/mini/sky';
import type { MiniLevel } from '../../engine/miniMath';
import type { Particles } from './particles';
import type { MakeCanvas } from './meteorArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const FONT = 'system-ui, sans-serif';
const noise = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

/** 색종이 여섯 가지: [밝은 면, 가운데, 어두운 면] */
export const PAPER: [string, string, string][] = [
  ['#ffa8a8', '#f03e3e', '#b02525'], ['#ffd8a8', '#fd7e14', '#c2570c'], ['#fff3a0', '#fcc419', '#d08700'], ['#b2f2bb', '#40c057', '#217a37'], ['#a5d8ff', '#339af0', '#1660ad'], ['#eebefa', '#be4bdb', '#7f2a9c'],
];
const WHITE: [string, string, string] = ['#ffffff', '#e9ecef', '#b6c0cc'];
const mod = (n: number) => PAPER[((n % 6) + 6) % 6];

/** 면 하나: 밝기(0 밝음 · 1 가운데 · 2 어두움) 또는 색, 그리고 꼭짓점들 */
type Face = [number | string, ...number[]];
const flip = (f: Face, s: number | string = f[0]): Face => [s, ...(f.slice(1) as number[]).map((v, i) => (i % 2 ? v : -v))];

const MOTH: Face[] = [[0, 0, -0.1, 0.92, -0.85, 1, -0.1, 0.12, 0.22], [1, 0.05, 0.12, 0.86, 0.12, 0.62, 0.82, 0.06, 0.42]];
const CRANE: Face[] = [
  [2, -0.14, -0.2, 0, -0.98, 0.14, -0.2], [0, -0.1, -0.32, -1, -0.62, -0.86, -0.2, -0.22, 0.22], [1, 0.1, -0.32, 1, -0.62, 0.86, -0.2, 0.22, 0.22], [2, -0.86, -0.2, -0.22, 0.22, -0.62, 0.12], [2, 0.86, -0.2, 0.22, 0.22, 0.62, 0.12],
  [0, -0.28, -0.12, 0, -0.42, 0, 0.5], [2, 0.28, -0.12, 0, -0.42, 0, 0.5], [0, -0.13, 0.22, 0, 0.98, 0, 0.2], [1, 0.13, 0.22, 0, 0.98, 0, 0.2], ['#212529', -0.06, 0.74, 0, 1.02, 0.06, 0.74],
];
const FROG: Face[] = [
  [2, -0.5, -0.35, -1, -0.8, -0.84, -0.08, -0.45, 0.1], [2, 0.5, -0.35, 1, -0.8, 0.84, -0.08, 0.45, 0.1], [2, -0.55, 0.28, -0.98, 0.72, -0.5, 0.78, -0.3, 0.45], [2, 0.55, 0.28, 0.98, 0.72, 0.5, 0.78, 0.3, 0.45],
  [0, -0.62, -0.42, 0, -0.76, 0, 0.1, -0.7, 0.16], [1, 0.62, -0.42, 0, -0.76, 0, 0.1, 0.7, 0.16], [1, -0.7, 0.16, 0, 0.1, 0, 0.86], [2, 0.7, 0.16, 0, 0.1, 0, 0.86],
  ['#ffffff', -0.5, 0.2, -0.22, 0.06, -0.12, 0.36, -0.36, 0.46], ['#ffffff', 0.5, 0.2, 0.22, 0.06, 0.12, 0.36, 0.36, 0.46], ['#212529', -0.38, 0.22, -0.22, 0.2, -0.22, 0.38, -0.35, 0.38], ['#212529', 0.38, 0.22, 0.22, 0.2, 0.22, 0.38, 0.35, 0.38],
];
const BOAT: Face[] = [['#ffffff', -0.06, -0.98, -0.06, 0.1, -0.78, 0.1], ['#dee2e6', 0.06, -0.8, 0.06, 0.1, 0.62, 0.1], [0, -1, 0.2, 0, 0.2, -0.1, 0.86, -0.62, 0.86], [2, 1, 0.2, 0, 0.2, -0.1, 0.86, 0.62, 0.86], [1, -0.4, 0.2, 0.4, 0.2, -0.05, 0.62]];
const PLANE_L: Face = [0, 0, -1.3, -1.02, 0.86, -0.2, 0.5];
const PLANE: Face[] = [PLANE_L, flip(PLANE_L, 1), [2, 0, -1.3, -0.2, 0.5, 0, 1.02], ['#ced4da', 0, -1.3, 0.2, 0.5, 0, 1.02]];

function faces(g: G, list: Face[], c: readonly [string, string, string], s: number) {
  for (const [q, ...v] of list) { g.fillStyle = typeof q === 'number' ? c[q] : q; g.beginPath(); for (let i = 0; i < v.length; i += 2) if (i) g.lineTo(v[i] * s, v[i + 1] * s); else g.moveTo(v[i] * s, v[i + 1] * s); g.closePath(); g.fill(); }
}
const outline = (g: G, list: Face[], s: number, w: number) => { g.lineWidth = w; g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; for (const [, ...v] of list) { g.beginPath(); for (let i = 0; i < v.length; i += 2) if (i) g.lineTo(v[i] * s, v[i + 1] * s); else g.moveTo(v[i] * s, v[i + 1] * s); g.closePath(); g.stroke(); } };

const store = new Map<string, HTMLCanvasElement>();
const cached = (key: string, make: () => HTMLCanvasElement) => { let c = store.get(key); if (!c) { c = make(); store.set(key, c); } return c; };
/** 종이 스티커처럼 흰 테두리와 그림자가 있는 그림 한 장 (한 변 128, 안쪽 반지름 46) */
function sticker(mk: MakeCanvas, key: string, list: Face[], c: readonly [string, string, string]): HTMLCanvasElement {
  return cached(key, () => {
    const e = mk(128, 128); const g = e.getContext('2d') as G; const s = 46;
    g.translate(64, 64); g.save(); g.translate(4, 7); g.globalAlpha = 0.3; faces(g, list.map((f) => ['#0b1030', ...f.slice(1)] as Face), c, s); g.restore();
    outline(g, list, s, 7); faces(g, list, c, s); return e;
  });
}
const put = (g: G, e: HTMLCanvasElement, r: number) => { const s = (r * 64) / 46; g.drawImage(e, -s, -s, s * 2, s * 2); };

// ── 풍경: 아침 들판 → 바다 → 노을 구름 → 등불 켠 밤 ──
interface Scene { sky: [string, string]; bands: [string, string, string]; }
const SCENES: Scene[] = [
  { sky: ['#8fd3f4', '#d8f5a2'], bands: ['#74b816', '#94d82d', '#c0eb75'] },
  { sky: ['#1098ad', '#99e9f2'], bands: ['#0b7285', '#15aabf', '#66d9e8'] },
  { sky: ['#f76707', '#ffc9c9'], bands: ['#d9480f', '#f783ac', '#ffc078'] },
  { sky: ['#1b1147', '#5f3dc4'], bands: ['#20124d', '#3b2a86', '#5b46b8'] },
];
const SCENE_AT = [0, 12_300, 25_100, BOSS_AT - 900];
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => { if (k <= 0) return a; if (k >= 1) return b; const p = hex(a); const q = hex(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(',')})`; };
function sceneAt(t: number): Scene & { i: number; k: number } {
  let i = 0; while (i < 3 && t >= SCENE_AT[i + 1]) i++;
  const k = i > 0 ? Math.min(1, (t - SCENE_AT[i]) / 2_200) : 1; const a = SCENES[Math.max(0, i - 1)]; const b = SCENES[i];
  return { i, k, sky: [mix(a.sky[0], b.sky[0], k), mix(a.sky[1], b.sky[1], k)], bands: [0, 1, 2].map((q) => mix(a.bands[q], b.bands[q], k)) as Scene['bands'] };
}
/** 물결 모양으로 오린 종이 한 장 (위쪽 가장자리가 물결) */
function scallop(g: G, y: number, h: number, seed: number, wave: number) { g.beginPath(); const n = 7; const w = (SKY_W + 40) / n; const off = noise(seed) * w; g.moveTo(-20 - off, y); for (let i = 0; i <= n; i++) g.quadraticCurveTo(-20 - off + (i + 0.5) * w, y - wave * (0.7 + 0.6 * noise(seed + i)), -20 - off + (i + 1) * w, y); g.lineTo(SKY_W + 30, y + h); g.lineTo(-30, y + h); g.closePath(); }
function cloud(g: G, x: number, y: number, s: number, c: string, shade: string) { for (const [dy, col] of [[s * 0.16, shade], [0, c]] as const) { g.fillStyle = col; g.beginPath(); g.arc(x - s * 0.75, y + dy, s * 0.42, 0, TAU); g.arc(x - s * 0.1, y - s * 0.22 + dy, s * 0.62, 0, TAU); g.arc(x + s * 0.65, y + dy, s * 0.46, 0, TAU); g.rect(x - s * 0.75, y - s * 0.05 + dy, s * 1.4, s * 0.47); g.fill(); } }

function backdrop(g: G, t: number, full: boolean) {
  const s = sceneAt(t); const bg = g.createLinearGradient(0, 0, 0, SKY_H); bg.addColorStop(0, s.sky[0]); bg.addColorStop(1, s.sky[1]); g.fillStyle = bg; g.fillRect(-4, -4, SKY_W + 8, SKY_H + 8);
  const T = t / 1000;
  // 겹겹이 오린 종이 띠가 다른 빠르기로 내려온다
  for (let l = 0; l < (full ? 3 : 2); l++) {
    const gap = [46, 58, 72][l]; const v = [9, 15, 23][l]; const depth = [30, 20, 13][l]; const y0 = (T * v) % gap; const n0 = Math.floor((T * v) / gap);
    for (let i = 0; i * gap < SKY_H + gap * 2; i++) {
      const y = y0 + (i - 1) * gap; const id = (n0 - i) * 7 + l * 100;
      g.fillStyle = 'rgba(0,0,0,.13)'; scallop(g, y + 1.8, depth, id, 7 - l); g.fill(); g.fillStyle = s.bands[l]; scallop(g, y, depth, id, 7 - l); g.fill();
      if (!full) continue;
      const x = 8 + noise(id + 3) * 84; const yy = y + depth * 0.45; const mark = s.k > 0.5 ? s.i : s.i - 1;
      if (mark === 0) { for (const q of [0, 7]) { g.fillStyle = l === 0 ? '#5c940d' : '#2b8a3e'; g.beginPath(); g.moveTo(x + q, yy - 6); g.lineTo(x + q + 3.4, yy + 1); g.lineTo(x + q - 3.4, yy + 1); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(x + q, yy - 6); g.lineTo(x + q, yy + 1); g.lineTo(x + q - 3.4, yy + 1); g.fill(); } }
      else if (mark === 1) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.8; g.beginPath(); for (const q of [0, 8]) { g.moveTo(x + q, yy); g.quadraticCurveTo(x + q + 2, yy - 2.4, x + q + 4, yy); g.quadraticCurveTo(x + q + 6, yy + 2.4, x + q + 8, yy); } g.stroke(); }
      else if (mark === 3) { for (let q = 0; q < 4; q++) { g.globalAlpha = 0.55 + 0.4 * Math.sin(T * 2 + q + id); g.fillStyle = q % 2 ? '#ffd43b' : '#ffa94d'; g.fillRect(x + q * 4, yy - (q % 3) * 1.5, 1.8, 2.4); } g.globalAlpha = 1; }
    }
  }
  if (s.i === 3) { g.globalAlpha = s.k; for (let i = 0; i < (full ? 26 : 12); i++) { const y = (noise(i) * 150 + T * 6) % 140; g.fillStyle = i % 3 ? '#fff' : '#ffe066'; const r = 0.35 + noise(i + 40) * 0.5; g.beginPath(); g.arc(noise(i + 9) * 100, y - 5, r, 0, TAU); g.fill(); } g.globalAlpha = 1; }
  for (let i = 0; i < (full ? 5 : 3); i++) { const y = ((noise(i + 70) * 170 + T * (26 + i * 5)) % 175) - 22; const night = s.i === 3 ? s.k : 0; g.globalAlpha = 0.62; cloud(g, ((noise(i + 77) * 100 + i * 23) % 110) - 5, y, 9 + noise(i + 5) * 8, mix('#ffffff', '#8f7ee7', night), mix('#c5d5e4', '#43338f', night)); g.globalAlpha = 1; }
}

// ── 친구들 ──
function wheel(g: G, r: number, c: number, spin: number) {
  g.save(); g.fillStyle = 'rgba(11,16,48,.25)'; g.beginPath(); g.arc(1, 1.8, r * 0.9, 0, TAU); g.fill(); g.rotate(spin);
  for (let i = 0; i < 4; i++) { const [a, b, z] = mod(c + i); g.rotate(Math.PI / 2); g.strokeStyle = '#fff'; g.lineWidth = r * 0.13; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.lineTo(r * 0.78, -r * 0.78); g.closePath(); g.stroke(); g.fillStyle = b; g.fill(); g.fillStyle = a; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); g.lineTo(r * 0.4, -r * 0.5); g.fill(); g.fillStyle = z; g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.78, -r * 0.78); g.lineTo(r * 0.4, -r * 0.5); g.fill(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.2, 0, TAU); g.fill(); g.fillStyle = '#e03131'; g.beginPath(); g.arc(0, 0, r * 0.12, 0, TAU); g.fill(); g.restore();
}
const ITEM_LOOK: Record<SkyItem, { bg: string; tag: string }> = { power: { bg: '#e8590c', tag: '힘' }, bomb: { bg: '#9c36b5', tag: '폭죽' }, shield: { bg: '#0c8599', tag: '방패' } };
export const itemName = (i: SkyItem) => ITEM_LOOK[i].tag;
export const itemColor = (i: SkyItem) => ITEM_LOOK[i].bg;
function pill(g: G, x: number, y: number, item: SkyItem, k = 1) { const L = ITEM_LOOK[item]; const w = (L.tag.length > 1 ? 12.5 : 9) * k; const h = 7.4 * k; g.fillStyle = '#fff'; round(g, x - w / 2 - 0.8, y - h / 2 - 0.8, w + 1.6, h + 1.6, 4 * k); g.fill(); g.fillStyle = L.bg; round(g, x - w / 2, y - h / 2, w, h, 3.4 * k); g.fill(); g.fillStyle = '#fff'; g.font = `900 ${5.2 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L.tag, x, y + 0.4); }
function round(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function lamp(g: G, item: SkyItem, t: number, full: boolean) {
  if (full) { const glow = g.createRadialGradient(0, 0, 1, 0, 0, 13); glow.addColorStop(0, 'rgba(255,236,153,.85)'); glow.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill(); }
  g.rotate(Math.sin(t / 380) * 0.12); g.fillStyle = '#7b2d00'; g.fillRect(-2.6, -7, 5.2, 1.6); g.fillRect(-2.6, 5.4, 5.2, 1.6); g.fillStyle = '#fff4d6'; g.beginPath(); g.ellipse(0, 0, 6.6, 5.9, 0, 0, TAU); g.fill(); g.strokeStyle = '#f08c00'; g.lineWidth = 0.6; for (const q of [2.6, 6.6]) { g.beginPath(); g.ellipse(0, 0, q, 5.9, 0, 0, TAU); g.stroke(); }
  g.strokeStyle = '#e03131'; g.lineWidth = 0.7; for (const q of [-1.4, 0, 1.4]) { g.beginPath(); g.moveTo(q, 7); g.lineTo(q * 1.4 + Math.sin(t / 200) * 0.7, 10.5); g.stroke(); } pill(g, 0, 0, item, 0.82);
}

const HEAD: Face[] = [
  [2, -0.34, -0.5, -0.86, -1.18, -0.1, -0.74], [2, 0.34, -0.5, 0.86, -1.18, 0.1, -0.74], [0, -0.42, -0.62, -0.7, -1.5, -0.16, -0.72], [1, 0.42, -0.62, 0.7, -1.5, 0.16, -0.72],
  [1, -0.62, -0.42, -1.18, -0.06, -0.72, 0.3], [2, 0.62, -0.42, 1.18, -0.06, 0.72, 0.3], [0, 0, -0.86, -0.66, -0.46, -0.72, 0.22, 0, 0.1], [1, 0, -0.86, 0.66, -0.46, 0.72, 0.22, 0, 0.1], [1, -0.72, 0.22, 0, 0.1, -0.12, 0.98, -0.46, 0.8], [2, 0.72, 0.22, 0, 0.1, 0.12, 0.98, 0.46, 0.8], [0, 0, 0.1, -0.12, 0.98, 0.12, 0.98],
  ['#212529', -0.24, 0.74, -0.12, 0.7, -0.14, 0.84], ['#212529', 0.24, 0.74, 0.12, 0.7, 0.14, 0.84],
];
const FIN: Face[] = [[0, 0, -1, -1, 0, 0, 0.4], [2, 0, -1, 1, 0, 0, 0.4], [1, -1, 0, 0, 0.4, 0, 1], [2, 1, 0, 0, 0.4, 0, 1]];
/** 대장 색: 붉은 용 · 푸른 용 · 금빛 용 */
const DRAGON = [0, 4, 2];
function dragon(g: G, q: Live, t: number, mad: number, mk: MakeCanvas, full: boolean) {
  const c = DRAGON[q.f.c % 3]; const r = FOE.boss.r; const n = full ? 9 : 5;
  for (let i = n; i >= 1; i--) { const at = foeAt(q.f, t - i * 210); if (!at) continue; const s = r * (0.72 - i * 0.05); g.save(); g.translate(at.x + Math.sin(t / 260 - i * 0.7) * 2.4, at.y - i * 3.1); g.rotate(Math.sin(t / 300 - i * 0.6) * 0.3); put(g, sticker(mk, `fin${c}${i % 2}`, FIN, i % 2 ? mod(c) : mod(c + 1)), s); g.restore(); }
  g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(t / 480) * 0.09); if (mad) { g.translate(Math.sin(t / 26) * 0.5 * mad, 0); }
  // 수염
  g.strokeStyle = '#fff3bf'; g.lineWidth = 1.1; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 5, 9); g.quadraticCurveTo(s * 15, 9 + Math.sin(t / 210) * 4, s * 20, 17 + Math.sin(t / 240 + s) * 4); g.stroke(); }
  put(g, sticker(mk, `head${c}`, HEAD, mod(c)), r);
  for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 9.4, -2.8); g.lineTo(s * 3, 0.6); g.lineTo(s * 8.6, 2.6); g.closePath(); g.fill(); g.fillStyle = mad > 1 ? '#ff0000' : mad ? '#e8590c' : '#212529'; g.beginPath(); g.arc(s * 6.7, 0.3, 1.5, 0, TAU); g.fill(); }
  g.restore();
}

// ── 대장 종이문어: 둥근 머리 · 다리 여덟 ──
const OCTO: Face[] = [
  [2, -0.98, -0.28, -0.36, -0.22, -0.3, 0.5, -0.76, 0.42], [2, 0.98, -0.28, 0.36, -0.22, 0.3, 0.5, 0.76, 0.42], [0, 0, -1.2, -0.66, -0.98, -0.98, -0.28, -0.36, -0.22], [1, 0, -1.2, 0.66, -0.98, 0.98, -0.28, 0.36, -0.22], [1, 0, -1.2, -0.36, -0.22, 0, -0.1], [2, 0, -1.2, 0.36, -0.22, 0, -0.1],
  [0, -0.36, -0.22, 0, -0.1, 0, 0.62, -0.3, 0.5], [1, 0.36, -0.22, 0, -0.1, 0, 0.62, 0.3, 0.5], [0, -0.52, -0.86, -0.34, -0.94, -0.4, -0.7], [0, 0.5, -0.8, 0.66, -0.7, 0.52, -0.58],
];
/** 문어 색: 보라 · 빨강 · 파랑 */
const OCTO_C = [5, 0, 4];
function octopus(g: G, q: Live, t: number, mad: number, mk: MakeCanvas, full: boolean) {
  const c = OCTO_C[q.f.c % 3]; const r = FOE.boss.r; const n = full ? 6 : 4; g.save(); g.translate(q.x, q.y);
  // 다리: 뿌리에서 끝으로 갈수록 작은 색종이가 이어져 흐느적거린다
  for (let i = 0; i < 8; i++) { const u = (i - 3.5) / 3.5; const a0 = Math.PI / 2 - u * 1.25; let x = u * 8.5; let y = 5.5 - Math.abs(u) * 1.5; let a = a0; for (let j = 0; j < n; j++) { const z = 3.7 - j * (full ? 0.42 : 0.6); a += Math.sin(t / (mad > 1 ? 190 : 330) - j * 0.8 + i * 1.3) * 0.26 - u * 0.05; x += Math.cos(a) * z * 1.12; y += Math.sin(a) * z * 1.12; g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); put(g, sticker(mk, `leg${c}${j % 2}`, FIN, j % 2 ? mod(c) : WHITE), z); g.restore(); } }
  g.rotate(Math.sin(t / 620) * 0.07); if (mad) g.translate(Math.sin(t / 26) * 0.5 * mad, 0); const puff = 1 + 0.035 * Math.sin(t / 260); g.scale(puff, 2 - puff); put(g, sticker(mk, `octo${c}`, OCTO, mod(c)), r);
  for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 10.2, 0.4); g.lineTo(s * 6.2, -3.8); g.lineTo(s * 2, 0.4); g.lineTo(s * 6.2, 4.2); g.closePath(); g.fill(); g.fillStyle = mad > 1 ? '#ff0000' : mad ? '#e8590c' : '#212529'; g.beginPath(); g.arc(s * 5.6, 0.7, 1.9, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 5.6 - 0.6, 0, 0.6, 0, TAU); g.fill(); if (mad) { g.strokeStyle = '#212529'; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 9.6, -5.4); g.lineTo(s * 3, -3); g.stroke(); } }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 6.6, 2.5, 0, TAU); g.fill(); g.fillStyle = '#2b1040'; g.beginPath(); g.arc(0, 6.8, 1.5, 0, TAU); g.fill(); g.restore();
}

// ── 대장 종이호랑이: 이마의 王 무늬 · 줄무늬 꼬리 · 앞발 ──
const K = '#212529';
const TIGER_HEAD: Face[] = [
  [2, -0.42, -0.72, -0.96, -1.16, -1.02, -0.44], [2, 0.42, -0.72, 0.96, -1.16, 1.02, -0.44], ['#ffc9d9', -0.58, -0.74, -0.88, -0.98, -0.92, -0.6], ['#ffc9d9', 0.58, -0.74, 0.88, -0.98, 0.92, -0.6],
  [0, 0, -0.92, -0.62, -0.8, -1.08, -0.18, 0, 0.1], [1, 0, -0.92, 0.62, -0.8, 1.08, -0.18, 0, 0.1], [1, -1.08, -0.18, 0, 0.1, -0.3, 0.7, -0.86, 0.5], [2, 1.08, -0.18, 0, 0.1, 0.3, 0.7, 0.86, 0.5],
  ['#fffaf0', 0, 0.1, -0.6, 0.36, -0.42, 0.88, 0, 1], ['#e9e0cc', 0, 0.1, 0.6, 0.36, 0.42, 0.88, 0, 1], ['#e64980', -0.2, 0.16, 0.2, 0.16, 0, 0.4],
  [K, -0.2, -0.84, 0.2, -0.84, 0.18, -0.77, -0.18, -0.77], [K, -0.16, -0.68, 0.16, -0.68, 0.14, -0.61, -0.14, -0.61], [K, -0.22, -0.52, 0.22, -0.52, 0.2, -0.45, -0.2, -0.45], [K, -0.045, -0.84, 0.045, -0.84, 0.045, -0.45, -0.045, -0.45],
  ...[-1, 1].flatMap((d): Face[] => [[K, d * 0.4, -0.84, d * 0.54, -0.82, d * 0.42, -0.5], [K, d * 1.06, -0.2, d * 0.98, -0.3, d * 0.66, -0.06], [K, d * 1.0, 0.04, d * 0.97, 0.16, d * 0.64, 0.14], [K, d * 0.92, 0.32, d * 0.88, 0.44, d * 0.62, 0.32]]),
];
const PAW: Face[] = [[0, -0.8, -0.7, 0, -1, 0, 0.9, -0.85, 0.5], [1, 0.8, -0.7, 0, -1, 0, 0.9, 0.85, 0.5], [K, -0.8, -0.5, -0.2, -0.36, -0.82, -0.2], [K, 0.8, -0.5, 0.2, -0.36, 0.82, -0.2], ['#fffaf0', -0.5, 0.62, -0.28, 0.5, -0.36, 1.1], ['#fffaf0', -0.1, 0.8, 0.12, 0.8, 0, 1.24], ['#fffaf0', 0.5, 0.62, 0.28, 0.5, 0.36, 1.1]];
/** 호랑이 색: 주황 · 흰 호랑이 · 금빛 */
const furOf = (c: number) => (c === 1 ? WHITE : PAPER[c === 0 ? 1 : 2]);
function tigerSpot(g: G, q: Live, t: number) { // 뛰어내릴 자리: 웅크릴 때부터 바닥에 발자국 과녁이 뜬다
  const { step, k } = tigerAt(q.f, t); if (step !== 'crouch' && step !== 'leap') return; const p = step === 'leap' ? 1 : k; const y = TIGER.floor; g.save(); g.translate(q.x, y); g.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t / 70)); g.fillStyle = 'rgba(255,70,70,.45)'; g.beginPath(); g.arc(0, 0, 13, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 13 + 14 * (1 - p), 0, TAU); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 2.4, 4.2, 3.4, 0, 0, TAU); for (const [u, v] of [[-5, -1.6], [-1.8, -4.4], [1.8, -4.4], [5, -1.6]]) { g.moveTo(u + 1.6, v); g.arc(u, v, 1.6, 0, TAU); } g.fill(); g.restore();
}
function tigerBoss(g: G, q: Live, t: number, mad: number, mk: MakeCanvas, full: boolean) {
  const id = q.f.c % 3; const fur = furOf(id); const r = FOE.boss.r; const { step, k } = tigerAt(q.f, t); const low = step === 'crouch' ? Math.sin(k * Math.PI * 0.5) : 0; const out = step === 'leap' || step === 'land' ? 1 : step === 'climb' ? 1 - k : 0;
  g.save(); g.translate(q.x, q.y); const n = full ? 8 : 5;
  // 꼬리와 등: 주황과 검정이 번갈아
  for (let i = n; i >= 1; i--) { const w = Math.sin(t / 340 - i * 0.55); g.save(); g.translate(8 + i * 1.9 + w * (1 + i * 0.35), -6 - i * 3.3); g.rotate(0.5 + w * 0.3); put(g, sticker(mk, `tail${id}${i % 2}`, FIN, i % 2 ? (['#495057', '#343a40', '#212529'] as const) : fur), 4.3 - i * 0.22); g.restore(); }
  g.save(); g.translate(0, -9 + low * 2); g.scale(1.05, 0.8); put(g, sticker(mk, `back${id}`, [[2, 0, -1, -1, 0, 0, 0.9], [2, 0, -1, 1, 0, 0, 0.9], [K, -0.7, -0.3, -0.5, -0.52, -0.3, -0.1], [K, 0.7, -0.3, 0.5, -0.52, 0.3, -0.1], [K, -0.16, -0.86, 0.16, -0.86, 0, -0.3]], fur), r); g.restore();
  g.save(); g.rotate(Math.sin(t / 520) * 0.07); if (mad) g.translate(Math.sin(t / 26) * 0.45 * mad, 0); g.translate(0, low * 2.4); g.scale(1 + low * 0.06, 1 - low * 0.08); put(g, sticker(mk, `tig${id}`, TIGER_HEAD, fur), r);
  for (const s of [-1, 1]) { g.fillStyle = mad ? '#ffe066' : '#fff9db'; g.beginPath(); g.moveTo(s * 11.4, -4.6); g.lineTo(s * 4, -1); g.lineTo(s * 9.4, 1.4); g.closePath(); g.fill(); g.fillStyle = mad > 1 ? '#ff0000' : mad ? '#e8590c' : K; g.beginPath(); g.arc(s * 8.1, -1.2, 1.5, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 0.7; g.lineCap = 'round'; for (const o of [0, 2.4]) { g.beginPath(); g.moveTo(s * 7, 6 + o); g.lineTo(s * 17, 4.6 + o * 1.7 + Math.sin(t / 200 + o) * 0.6); g.stroke(); } }
  const open = Math.max(out, low, mad > 1 ? 0.6 : 0.2); g.fillStyle = '#5c1020'; g.beginPath(); g.ellipse(0, 9.6, 3.6, 0.8 + 3.2 * open, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 3, 8.8 - open); g.lineTo(s * 1.3, 8.6 - open); g.lineTo(s * 2.1, 10.4 + open); g.fill(); } g.restore();
  // 앞발: 웅크리면 들고, 뛰면 앞으로 뻗는다
  for (const s of [-1, 1]) { g.save(); g.translate(s * (13 - out * 4 + low), 10 - low * 7 + out * 6 + Math.sin(t / 300 + s) * 0.8); g.rotate(s * (-0.25 - low * 0.5)); put(g, sticker(mk, `paw${id}`, PAW, fur), 5.2 + out * 0.8); g.restore(); }
  g.restore();
}
const BOSS_ART = { 0: dragon, 1: octopus, 2: tigerBoss } as const;

function inkDot(mk: MakeCanvas, c: number): HTMLCanvasElement { // 어떤 풍경 위에서도 보이게: 흰 테 · 진한 색 · 까만 속
  return cached(`ink${c}`, () => { const e = mk(48, 48); const g = e.getContext('2d') as G; const ring = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(24, 24, r, 0, TAU); g.fill(); }; ring(22, 'rgba(20,10,50,.45)'); ring(19.5, '#ffffff'); ring(15.5, ['#e6007e', '#7a00e6', '#0b4fa8'][c]); ring(8.5, '#1a0b2e'); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(18, 17, 3, 0, TAU); g.fill(); return e; });
}
function star(g: G, x: number, y: number, r: number, a: number, c = '#ffd43b') { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); for (let i = 0; i < 10; i++) { const q = -Math.PI / 2 + (i * Math.PI) / 5; const d = i % 2 ? r * 0.48 : r; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); } g.closePath(); g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = r * 0.5; g.stroke(); g.fillStyle = c; g.fill(); g.restore(); }

/** 종이비행기. 날개 끝은 내 색 */
export function drawPlane(g: G, x: number, y: number, s: number, tilt: number, color: string, t: number, o: { ghost?: boolean; shield?: boolean; dot?: boolean } = {}) {
  g.save(); g.translate(x, y); if (o.ghost) g.globalAlpha = 0.45 + 0.4 * Math.sin(t / 45);
  g.save(); g.translate(1.6, 3); g.rotate(tilt * 0.3); g.globalAlpha *= 0.28; faces(g, PLANE.map((f) => ['#0b1030', ...f.slice(1)] as Face), WHITE, s); g.restore();
  g.save(); g.rotate(tilt * 0.3); g.scale(1 - Math.abs(tilt) * 0.22, 1); outline(g, PLANE, s, s * 0.2); faces(g, PLANE, WHITE, s);
  g.fillStyle = color; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * s * 1.02, s * 0.86); g.lineTo(q * s * 0.72, s * 0.22); g.lineTo(q * s * 0.44, s * 0.62); g.closePath(); g.fill(); } g.beginPath(); g.moveTo(0, -s * 1.3); g.lineTo(-s * 0.2, -s * 0.86); g.lineTo(s * 0.2, -s * 0.86); g.closePath(); g.fill(); g.restore();
  if (o.dot) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, PLANE_R + 0.6, 0, TAU); g.fill(); g.fillStyle = '#e03131'; g.beginPath(); g.arc(0, 0, PLANE_R, 0, TAU); g.fill(); }
  if (o.shield) { g.globalAlpha = 0.6 + 0.2 * Math.sin(t / 120); g.strokeStyle = '#63e6be'; g.lineWidth = 1.1; g.fillStyle = 'rgba(99,230,190,.22)'; g.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU + t / 900; g.lineTo(Math.cos(a) * s * 1.9, Math.sin(a) * s * 1.9); } g.fill(); g.stroke(); }
  g.restore();
}

export interface SkyFx { ps: Particles; tilt: number; flash: number; banner: { text: string; at: number; hot?: boolean } | null; color: string; clock: number }

/** 한 장면. 판(100×130)을 화면 가운데에 맞춰 넣는다 */
export function drawSky(g: G, w: number, h: number, c: SkyCourse, run: SkyRun, lv: MiniLevel, fx: SkyFx, mk: MakeCanvas) {
  const k = Math.min(w / SKY_W, h / SKY_H); const t = run.t; const s = sceneAt(t);
  g.fillStyle = s.sky[0]; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(10,14,40,.35)'; g.fillRect(0, 0, w, h);
  g.translate((w - SKY_W * k) / 2, (h - SKY_H * k) / 2); g.scale(k, k); g.beginPath(); g.rect(0, 0, SKY_W, SKY_H); g.clip(); if (fx.ps.shake > 0) fx.ps.jolt(g);
  backdrop(g, fx.clock, fx.ps.full);
  // 폭죽: 퍼지는 고리 셋
  const b = (t - run.boom) / 700; if (b >= 0 && b < 1) for (const [i, col] of ['#ffe066', '#ff8787', '#74c0fc'].entries()) { g.globalAlpha = (1 - b) * 0.8; g.strokeStyle = col; g.lineWidth = 5 * (1 - b); g.beginPath(); g.arc(run.x, run.y, Math.max(0.1, 130 * b - i * 12), 0, TAU); g.stroke(); } g.globalAlpha = 1;
  // 친구들: 큰 것부터 그려서 작은 것이 위로
  const order: Record<FoeKind, number> = { boss: 0, wheel: 1, boat: 2, frog: 3, lamp: 4, crane: 5, moth: 6 };
  for (const q of [...run.live].sort((a, z) => order[a.f.k] - order[z.f.k])) {
    const { f } = q; const r = FOE[f.k].r; const age = t - f.t;
    if (f.k === 'boss') { const left = q.hp / skyPlan(lv).boss; if (f.b === 2) tigerSpot(g, q, t); BOSS_ART[f.b ?? 0](g, q, t, left > 0.66 ? 0 : left > 0.33 ? 1 : 2, mk, fx.ps.full); }
    else {
      g.save(); g.translate(q.x, q.y);
      if (f.k === 'moth') { const wing = 0.35 + 0.65 * Math.abs(Math.cos(age / 90 + f.id)); const e = sticker(mk, `moth${f.c % 6}`, [...MOTH, ...MOTH.map((z) => flip(z, z[0] === 0 ? 1 : 2)), ['#343a40', -0.08, -0.5, 0.08, -0.5, 0.05, 0.6, -0.05, 0.6]], mod(f.c)); g.scale(wing, 1); put(g, e, r * 1.15); }
      else if (f.k === 'crane') { g.rotate(Math.sin(age / 500 + f.id) * 0.12); g.scale(1, 0.94 + 0.06 * Math.sin(age / 120)); put(g, sticker(mk, `crane${f.c % 6}`, CRANE, mod(f.c)), r * 1.25); }
      else if (f.k === 'frog') { const j = 1 + 0.16 * Math.max(0, Math.sin(age / 240 + f.id)); g.scale(j, j); put(g, sticker(mk, 'frog', FROG, PAPER[3]), r * 1.1); }
      else if (f.k === 'boat') { if (f.vx < 0) g.scale(-1, 1); g.rotate(Math.sin(age / 260) * 0.1); put(g, sticker(mk, `boat${f.c % 6}`, BOAT, mod(f.c)), r * 1.12); }
      else if (f.k === 'wheel') wheel(g, r * 1.1, f.c, age / 260);
      else lamp(g, f.item!, t, fx.ps.full);
      g.restore();
    }
    // 맞은 자리가 하얗게 번쩍, 튼튼한 친구는 남은 힘
    if (t - q.hit < 70) { g.globalAlpha = 0.45; g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x, q.y, r * 0.9, 0, TAU); g.fill(); g.globalAlpha = 1; }
    if (f.k === 'wheel' && q.hp < FOE.wheel.hp) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(q.x - 8, q.y - r - 4, 16, 1.8); g.fillStyle = '#ffe066'; g.fillRect(q.x - 8, q.y - r - 4, 16 * Math.max(0, q.hp / FOE.wheel.hp), 1.8); }
  }
  for (const d of run.drops) if (d.k === 'star') star(g, d.x, d.y, 2.3, t / 260 + d.x); else { g.save(); g.translate(d.x, d.y); g.rotate(Math.sin(t / 170) * 0.13); pill(g, 0, 0, d.k); g.restore(); }
  // 내 총알: 금빛 색종이 화살
  for (const q of run.shots) { const a = Math.atan2(q.vy, q.vx); const ux = Math.cos(a); const uy = Math.sin(a); g.strokeStyle = 'rgba(255,146,43,.55)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - ux * 5, q.y - uy * 5); g.stroke(); g.strokeStyle = '#fffbe0'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - ux * 3.6, q.y - uy * 3.6); g.stroke(); }
  if (!run.down) {
    if (run.power >= POWER_MAX) for (const q of [-9, 9]) drawPlane(g, run.x + q, run.y + 5.4 + Math.sin(t / 200 + q), 2.6, fx.tilt, fx.color, t);
    drawPlane(g, run.x, run.y, 5.4, fx.tilt, fx.color, t, { ghost: t < run.safe && !run.over, shield: run.shield, dot: true });
  } else { const p = 1 - (run.down - t) / 2_600; g.save(); g.globalAlpha = Math.max(0, 1 - p * 1.6); g.translate(run.x + Math.sin(p * 9) * 8, run.y + p * 46); g.rotate(p * 6); faces(g, PLANE, WHITE, 5.4); g.restore(); }
  for (const q of run.ink) { const r = q.r * 1.5; g.drawImage(inkDot(mk, ((q.c % 3) + 3) % 3), q.x - r, q.y - r, r * 2, r * 2); }
  fx.ps.draw(g);
  // 대장 힘
  const boss = run.live.find((q) => q.f.k === 'boss');
  if (boss) { const left = Math.max(0, boss.hp / skyPlan(lv).boss); g.fillStyle = 'rgba(0,0,0,.45)'; round(g, 14, 3, 72, 4.4, 2.2); g.fill(); g.fillStyle = left > 0.66 ? '#ffd43b' : left > 0.33 ? '#ff922b' : '#ff4d4d'; round(g, 14.7, 3.7, Math.max(3, 70.6 * left), 3, 1.5); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; for (const e of [0.33, 0.66]) g.fillRect(14.7 + 70.6 * e, 3.7, 0.5, 3); }
  const red = Math.max(fx.flash, run.hp === 1 && !run.down && !run.over ? 0.2 + 0.12 * Math.sin(t / 180) : 0);
  if (red > 0) { const v = g.createRadialGradient(50, 65, 45, 50, 65, 92); v.addColorStop(0, 'rgba(255,40,40,0)'); v.addColorStop(1, `rgba(255,40,40,${red})`); g.fillStyle = v; g.fillRect(0, 0, SKY_W, SKY_H); }
  if (run.down) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 56, SKY_W, 17); g.fillStyle = '#fff'; g.font = `900 7px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`다시 접는 중… ${Math.max(1, Math.ceil((run.down - t) / 1000))}`, 50, 65); }
  if (fx.banner) {
    const p = (t - fx.banner.at) / 1_700;
    if (p >= 0 && p < 1) { const q = p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1; g.globalAlpha = q * 0.92; g.fillStyle = '#fff'; g.fillRect(0, 30 - 8 * q, SKY_W, 16 * q); g.fillStyle = fx.banner.hot ? '#c92a2a' : '#1864ab'; g.fillRect(0, 30 - 6.8 * q, SKY_W, 13.6 * q); g.globalAlpha = q; g.fillStyle = '#fff'; g.font = `900 6.6px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fx.banner.text, 50 + (1 - Math.min(1, p / 0.15)) * 30, 30.4); }
  }
}
