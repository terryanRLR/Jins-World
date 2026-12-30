// 🎣 얼음낚시 그림: 얼음판을 옆에서 자른 모습. 위는 얼음 위(낚시꾼 · 찌), 아래는 물속(그림자 · 바늘).
// 안 움직이는 것(하늘 · 산 · 얼음 · 물)은 한 장으로 그려 두고 늘 그 한 장만 옮긴다. 느린 폰을 위해서다.
import type { FishId } from '../../engine/mini/fishing';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const box = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** u 는 그림 한 칸(px), top 은 얼음 윗면, ice 는 얼음 두께, hx · hw 는 구멍의 가운데와 반 너비 */
export interface Frame { w: number; h: number; wide: boolean; u: number; top: number; ice: number; hx: number; hw: number; /** 물속에서 물고기가 다니는 위 · 아래 · 바늘 깊이 */ y0: number; y1: number; bait: number; tip: [number, number]; me: number; pail: number }
export function frameFishing(w: number, h: number): Frame {
  const wide = w > h * 1.15; const u = Math.max(0.5, Math.min(w / 100, h / (wide ? 68 : 118))); const top = wide ? Math.max(h * 0.4, 30 * u) : Math.max(h * 0.33, 40 * u); const ice = 6 * u; const hx = wide ? w * 0.46 : w * 0.56; const hw = 14 * u;
  const y0 = top + ice + 6 * u; const y1 = h - 7 * u; return { w, h, wide, u, top, ice, hx, hw, y0, y1, bait: mix(y0, y1, wide ? 0.42 : 0.4), tip: [hx, top - 21 * u], me: hx - hw - 15 * u, pail: hx + hw + 11 * u };
}

interface Look { sky: [string, string, string]; far: string; near: string; ice: [string, string]; water: [string, string, string]; line: string }
export const LOOKS: Look[] = [
  { sky: ['#6db9ee', '#b7e0f8', '#eef8fd'], far: '#a9c6dd', near: '#6f9a9c', ice: ['#f7fcff', '#b9e1f3'], water: ['#3f9fc9', '#1c6a9c', '#0b3a63'], line: '#1f4b66' },
  { sky: ['#0a1240', '#1c2f74', '#4a5fa6'], far: '#26386f', near: '#16254f', ice: ['#cfe0ff', '#7fa0dc'], water: ['#1f5a94', '#123a70', '#071d42'], line: '#dbe8ff' },
  { sky: ['#8d9db0', '#b7c3d0', '#dde5ec'], far: '#a3b0be', near: '#74838f', ice: ['#ffffff', '#c3d5e2'], water: ['#4b8398', '#2a5a72', '#12333f'], line: '#33454f' },
  { sky: ['#5a3f8f', '#ee8f7e', '#ffdfa0'], far: '#a77a9d', near: '#6b4f7d', ice: ['#fff2dc', '#e6bfae'], water: ['#3a8f97', '#1e5f73', '#0c3246'], line: '#4b2f50' },
];
/** 안 움직이는 것 한 장 */
export function drawBack(g: G, f: Frame, bd: number): void {
  const L = LOOKS[bd % LOOKS.length]; const { w, h, u, top, ice, hx, hw } = f; const sky = g.createLinearGradient(0, 0, 0, top); L.sky.forEach((c, i) => sky.addColorStop(i / 2, c)); g.fillStyle = sky; g.fillRect(0, 0, w, top + 2); g.fillStyle = L.ice[1]; g.fillRect(0, top, w, ice * 0.45);
  if (bd === 1) for (let i = 0; i < 46; i++) { g.globalAlpha = 0.3 + 0.6 * hash(i + 3); g.fillStyle = '#fff'; g.beginPath(); g.arc(hash(i) * w, hash(i + 60) * top * 0.75, 0.6 + hash(i + 9) * 1.1, 0, TAU); g.fill(); } g.globalAlpha = 1;
  if (bd !== 2) { const R = 5 * u; const ox = w * (bd === 1 ? 0.12 : 0.88); const oy = top * (bd === 3 ? 0.62 : 0.42); const c = bd === 1 ? '#fff6cf' : bd === 3 ? '#fff0b8' : '#fffbe6'; const glow = g.createRadialGradient(ox, oy, R * 0.4, ox, oy, R * 4); glow.addColorStop(0, `${c}cc`); glow.addColorStop(1, `${c}00`); g.fillStyle = glow; g.fillRect(ox - R * 4, oy - R * 4, R * 8, R * 8); g.fillStyle = c; g.beginPath(); g.arc(ox, oy, R, 0, TAU); g.fill(); }
  // 겹겹이 산과 눈 덮인 소나무
  for (const [c, up, wave, s] of [[L.far, 17, 8, 2], [L.near, 7, 4, 7]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, top + 2); for (let i = 0; i <= 26; i++) { const x = i / 26; g.lineTo(x * w, top - u * (up + wave * Math.sin(x * 8 + s + bd) + wave * 0.5 * Math.sin(x * 19 + s))); } g.lineTo(w, top + 2); g.fill(); }
  for (let i = 0; i < 9; i++) { const x = (i + 0.2 + hash(i + 20 + bd) * 0.6) * (w / 9); const z = u * (5 + 4 * hash(i + 40)); const y = top - u * 1; for (const [c, dy] of [[L.near, 0], ['rgba(255,255,255,.75)', -0.16]] as const) { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 3; k++) { const m = (c === L.near ? 1 : 0.55) * z * (0.62 - k * 0.14); const b = y - z * (0.2 + k * 0.5 - dy * 0.6) - (c === L.near ? 0 : z * 0.32); g.moveTo(x - m, b); g.lineTo(x + m, b); g.lineTo(x, y - z * (0.86 + k * 0.5)); } g.fill(); } }
  // 물: 위는 밝고 아래로 갈수록 깊다
  const sea = g.createLinearGradient(0, top + ice * 0.4, 0, h); L.water.forEach((c, i) => sea.addColorStop([0, 0.42, 1][i], c)); g.fillStyle = sea; g.fillRect(0, top + ice * 0.4, w, h - top);
  g.fillStyle = 'rgba(255,255,255,.1)'; for (const [a, b, c] of [[-0.6, 0.5, 26], [0.2, 0.9, 9], [0.9, -0.2, 16]] as const) { g.beginPath(); g.moveTo(hx + a * hw, top + ice); g.lineTo(hx + a * hw + hw * 0.55, top + ice); g.lineTo(hx + (b + 0.9) * hw * 1.6 + c * u * 0.4, h); g.lineTo(hx + (b - 0.7) * hw * 1.6, h); g.closePath(); g.fill(); }
  // 바닥: 자갈과 물풀, 보물 호수에는 가라앉은 배
  g.fillStyle = 'rgba(4,16,32,.55)'; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 20; i++) g.lineTo((i / 20) * w, h - u * (3.5 + 1.6 * Math.sin(i * 1.3 + bd))); g.lineTo(w, h); g.fill();
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${120 + 60 * hash(i)},${140 + 40 * hash(i + 2)},160,.4)`; g.beginPath(); g.ellipse(hash(i + 7) * w, h - u * (1 + 2 * hash(i + 4)), u * (1.5 + 2 * hash(i + 1)), u * (0.9 + hash(i + 5)), 0, 0, TAU); g.fill(); }
  g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i < 5 ? 0.02 + i * 0.05 : 0.78 + (i - 5) * 0.06) * w; const z = u * (9 + 9 * hash(i + 8)); g.strokeStyle = i % 2 ? 'rgba(46,140,96,.65)' : 'rgba(28,104,84,.75)'; g.lineWidth = u * 1.3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + u * 4 * (hash(i) - 0.5) * 2, h - z * 0.5, x + u * 3 * (hash(i + 3) - 0.5) * 2, h - z); g.stroke(); }
  if (bd === 3) { g.save(); g.translate(w * 0.24, h - u * 4); g.rotate(-0.2); g.fillStyle = 'rgba(28,22,34,.75)'; g.beginPath(); g.moveTo(-17 * u, -7 * u); g.lineTo(17 * u, -7 * u); g.quadraticCurveTo(13 * u, 5 * u, 0, 5 * u); g.quadraticCurveTo(-13 * u, 5 * u, -17 * u, -7 * u); g.fill(); g.fillRect(-1 * u, -24 * u, 1.8 * u, 18 * u); g.beginPath(); g.moveTo(1 * u, -22 * u); g.lineTo(10 * u, -12 * u); g.lineTo(1 * u, -10 * u); g.fill(); g.restore(); }
  // 얼음판: 구멍만 비운다
  for (const [a, b] of [[0, hx - hw], [hx + hw, w]] as const) {
    const c = g.createLinearGradient(0, top, 0, top + ice); c.addColorStop(0, L.ice[0]); c.addColorStop(1, L.ice[1]); g.fillStyle = c; const n = 14; g.beginPath(); g.moveTo(a, top); g.lineTo(b, top); for (let i = 0; i <= n; i++) g.lineTo(mix(b, a, i / n), top + ice + u * 1.3 * (hash(i + a) - 0.3)); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(a, top, b - a, u * 1.1); g.strokeStyle = 'rgba(90,150,190,.35)'; g.lineWidth = Math.max(1, u * 0.35); for (let i = 0; i < 5; i++) { const x = mix(a, b, hash(i + 31 + a)); g.beginPath(); g.moveTo(x, top + u * 1.6); g.lineTo(x + u * 2.4 * (hash(i) - 0.5), top + ice * 0.55); g.lineTo(x + u * 5 * (hash(i + 2) - 0.5), top + ice * 0.95); g.stroke(); }
  }
  g.fillStyle = '#fff'; for (const s of [-1, 1]) { const x = hx + s * hw; g.beginPath(); g.ellipse(x + s * 3 * u, top, 4.6 * u, 1.9 * u, 0, Math.PI, TAU); g.fill(); g.beginPath(); g.ellipse(x + s * 1 * u, top + 0.2 * u, 2.2 * u, 1.2 * u, 0, Math.PI, TAU); g.fill(); }
}
/** 오로라 두 겹 (판 1) */
export function drawAurora(g: G, f: Frame, t: number): void { for (const [c, y, s] of [['rgba(94,255,188,.2)', 0.32, 1], ['rgba(170,130,255,.2)', 0.48, 1.7]] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 14; i++) { const x = i / 14; g.lineTo(x * f.w, f.top * (y - 0.13 + 0.1 * Math.sin(x * 6 + t / 1400 * s))); } for (let i = 14; i >= 0; i--) { const x = i / 14; g.lineTo(x * f.w, f.top * (y + 0.2 + 0.1 * Math.sin(x * 5 + 1 + t / 1700 * s))); } g.fill(); } }
/** 눈. 눈보라면 옆으로 세게 */
export function drawSnow(g: G, f: Frame, t: number, bd: number, full: boolean): void { const n = (bd === 2 ? 46 : 14) >> (full ? 0 : 2); const v = bd === 2 ? 0.16 : 0.022; g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); for (let i = 0; i < n; i++) { const r = 0.9 + 1.5 * hash(i); const x = (((hash(i + 4) * f.w - t * v * (0.6 + hash(i + 2))) % f.w) + f.w) % f.w; const y = (hash(i + 9) * f.top + t * 0.03 * (0.6 + hash(i + 7))) % f.top; g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); }

// ── 물고기: 원점이 주둥이, 오른쪽을 본다. L 은 몸길이(px). flat 이 있으면 그림자 ──
interface Skin { back: string; belly: string; fin: string; line: string; tall: number }
const SKIN: Partial<Record<FishId, Skin>> = {
  smelt: { back: '#8fb7d8', belly: '#f4fbff', fin: '#cfe3f2', line: '#3c5a78', tall: 0.17 }, gold: { back: '#ffb52e', belly: '#fff3b8', fin: '#ffd66b', line: '#8a5200', tall: 0.19 }, crucian: { back: '#8f7a3c', belly: '#ecd9a0', fin: '#a78a45', line: '#45381a', tall: 0.42 },
  trout: { back: '#5d7f78', belly: '#f7e6cf', fin: '#e5a07a', line: '#273f3c', tall: 0.27 }, rainbow: { back: '#4f8f86', belly: '#eef6f2', fin: '#7fb0a5', line: '#22443f', tall: 0.26 }, burbot: { back: '#6d6046', belly: '#d9c79a', fin: '#85744f', line: '#332b1b', tall: 0.17 },
  catfish: { back: '#3d4a63', belly: '#cdd6e4', fin: '#55658a', line: '#161c2b', tall: 0.29 }, sturgeon: { back: '#7d8ca3', belly: '#f1f5fa', fin: '#a3b2c8', line: '#2a3446', tall: 0.17 }, carp: { back: '#ff9f1c', belly: '#fff0b0', fin: '#ffc24d', line: '#8a3d00', tall: 0.36 },
};
/** 몸길이 (그림 칸) */
export const LONG: Record<FishId, number> = { smelt: 15, gold: 16, crucian: 21, trout: 27, rainbow: 33, burbot: 38, boot: 14, chest: 19, catfish: 74, sturgeon: 88, carp: 66, dragon: 104 };
export function drawFish(g: G, id: FishId, L: number, t: number, flat = ''): void {
  if (id === 'boot') { drawBoot(g, L, flat); return; } if (id === 'chest') { drawChest(g, L, flat); return; } if (id === 'dragon') { drawDragon(g, L, t, flat); return; }
  const S = SKIN[id]!; const H = L * S.tall; const wag = Math.sin(t / 90) * 0.35; const lw = Math.max(0.8, Math.min(L * 0.016, 1.2 + L * 0.006)); g.lineJoin = g.lineCap = 'round'; g.lineWidth = lw; g.strokeStyle = S.line;
  const ink = (c: string) => { g.fillStyle = flat || c; g.fill(); if (!flat) g.stroke(); };
  const long = id === 'burbot' || id === 'sturgeon'; const root = -L * 0.8;
  // 꼬리지느러미는 몸보다 먼저
  g.save(); g.translate(root, 0); g.rotate(wag); g.beginPath(); if (id === 'burbot' || id === 'catfish') { g.moveTo(L * 0.05, -H * 0.13); g.quadraticCurveTo(-L * 0.12, -H * 0.42, -L * 0.2, -H * 0.24); g.quadraticCurveTo(-L * 0.235, 0, -L * 0.2, H * 0.24); g.quadraticCurveTo(-L * 0.12, H * 0.42, L * 0.05, H * 0.13); g.closePath(); } else { const z = id === 'carp' ? 1.35 : id === 'sturgeon' ? 1.2 : 1; g.moveTo(L * 0.05, -H * 0.1); g.quadraticCurveTo(-L * 0.1 * z, -H * 0.3, -L * 0.2 * z, -H * 0.62 * z); g.quadraticCurveTo(-L * 0.1 * z, 0, -L * 0.2 * z, H * (id === 'sturgeon' ? 0.4 : 0.62) * z); g.quadraticCurveTo(-L * 0.1 * z, H * 0.3, L * 0.05, H * 0.1); g.closePath(); } ink(S.fin); g.restore();
  // 등 · 배 지느러미
  g.beginPath(); if (long || id === 'catfish') { g.moveTo(-L * 0.42, -H * 0.4); g.quadraticCurveTo(-L * 0.6, -H * 0.86, -L * 0.78, -H * 0.12); } else { g.moveTo(-L * 0.3, -H * 0.4); g.quadraticCurveTo(-L * 0.42, -H * (id === 'crucian' || id === 'carp' ? 0.92 : 0.86), -L * 0.64, -H * 0.3); } g.closePath(); ink(S.fin); g.beginPath(); g.moveTo(-L * 0.52, H * 0.36); g.quadraticCurveTo(-L * 0.62, H * 0.86, -L * 0.72, H * 0.16); g.closePath(); ink(S.fin);
  const body = (open = false) => { g.beginPath(); const nose = id === 'sturgeon' ? 0.02 : id === 'catfish' ? 0.3 : 0.12; g.moveTo(0, id === 'sturgeon' ? H * 0.12 : 0); g.bezierCurveTo(-L * nose * 0.2, -H * (0.2 + nose), -L * (long ? 0.2 : 0.16), -H * 0.52, -L * 0.36, -H * 0.5); g.bezierCurveTo(-L * 0.56, -H * 0.47, -L * 0.7, -H * 0.17, -L * 0.83, -H * 0.12); if (open) g.moveTo(-L * 0.83, H * 0.12); else g.lineTo(-L * 0.83, H * 0.12); g.bezierCurveTo(-L * 0.68, H * 0.18, -L * 0.54, H * 0.5, -L * 0.34, H * 0.48); g.bezierCurveTo(-L * 0.16, H * 0.46, -L * 0.03, H * 0.28, 0, id === 'sturgeon' ? H * 0.12 : 0); if (!open) g.closePath(); };
  body(); if (flat) { g.fillStyle = flat; g.fill(); } else {
    const c = g.createLinearGradient(0, -H * 0.5, 0, H * 0.5); c.addColorStop(0, S.back); c.addColorStop(0.5, S.back); c.addColorStop(0.78, S.belly); c.addColorStop(1, S.belly); g.fillStyle = c; g.fill();
    g.save(); g.clip();
    if (id === 'rainbow') { g.fillStyle = 'rgba(255,92,128,.75)'; g.fillRect(-L * 0.86, -H * 0.07, L * 0.78, H * 0.2); } else if (id === 'smelt') { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(-L * 0.84, -H * 0.05, L * 0.74, H * 0.12); }
    if (id === 'trout') { g.fillStyle = 'rgba(38,62,84,.55)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(-L * (0.24 + i * 0.095), -H * 0.02, L * 0.026, H * 0.2, 0, 0, TAU); g.fill(); } }
    if (id === 'trout' || id === 'rainbow' || id === 'burbot') { g.fillStyle = id === 'burbot' ? 'rgba(52,42,22,.6)' : 'rgba(24,42,44,.7)'; g.beginPath(); for (let i = 0; i < 16; i++) { const x = -L * (0.2 + 0.6 * hash(i + 2)); const y = -H * (0.1 + 0.32 * hash(i + 21)); const r = L * (id === 'burbot' ? 0.02 : 0.009) * (0.7 + hash(i)); g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); }
    if (id === 'crucian' || id === 'carp') { g.strokeStyle = id === 'carp' ? 'rgba(190,80,0,.5)' : 'rgba(70,54,20,.4)'; g.lineWidth = lw * 0.7; const z = L * 0.06; g.beginPath(); for (let r = -4; r < 4; r++) for (let i = 0; i < 9; i++) { const x = -L * 0.25 - i * z - (r % 2 ? z / 2 : 0); const y = r * z * 0.72; g.moveTo(x + z * 0.4, y - z * 0.4); g.arc(x, y, z * 0.55, -0.8, 0.8); } g.stroke(); }
    if (id === 'sturgeon') { g.fillStyle = '#eef3f9'; g.strokeStyle = '#4b5a72'; g.lineWidth = lw * 0.5; for (let i = 0; i < 9; i++) { const x = -L * (0.2 + i * 0.07); g.beginPath(); g.moveTo(x - L * 0.022, -H * 0.02); g.lineTo(x, -H * 0.13); g.lineTo(x + L * 0.022, -H * 0.02); g.lineTo(x, H * 0.09); g.closePath(); g.fill(); g.stroke(); } }
    if (id === 'catfish') { g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(-L * (0.3 + 0.45 * hash(i)), -H * (0.05 + 0.3 * hash(i + 5)), L * 0.035, H * 0.06, 0.4, 0, TAU); g.fill(); } }
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-L * 0.36, -H * 0.36, L * 0.26, H * 0.07, 0.04, 0, TAU); g.fill(); g.restore(); g.strokeStyle = S.line; g.lineWidth = lw; body(true); g.stroke();
    // 아가미와 가슴지느러미
    g.lineWidth = lw * 0.8; g.beginPath(); g.arc(-L * 0.13, 0, H * 0.32, 2.2, 4.1); g.stroke();
  }
  g.beginPath(); g.moveTo(-L * 0.24, H * 0.12); g.quadraticCurveTo(-L * 0.36, H * (0.5 + 0.1 * Math.sin(t / 130)), -L * 0.4, H * 0.3); g.closePath(); ink(S.fin);
  if (id === 'sturgeon') { g.beginPath(); for (let i = 0; i < 9; i++) { const x = -L * (0.16 + i * 0.07); const y = -H * (0.42 - Math.max(0, i - 4) * 0.055); g.moveTo(x, y); g.lineTo(x - L * 0.03, y - H * 0.2); g.lineTo(x - L * 0.05, y + H * 0.03); } ink('#dbe4ef'); }
  // 수염
  if (id === 'catfish' || id === 'sturgeon' || id === 'carp' || id === 'burbot') { g.strokeStyle = flat || S.line; g.lineWidth = Math.max(1, L * (id === 'catfish' ? 0.013 : 0.009)); const z = id === 'catfish' ? L * 0.2 : id === 'carp' ? L * 0.07 : L * 0.05; g.beginPath(); for (const [a, b] of id === 'catfish' ? [[1, 0.5], [0.8, 1.1], [0.5, 1.5]] : [[0.4, 1], [0, 1.2]]) { g.moveTo(-L * 0.03, H * 0.1); g.quadraticCurveTo(z * a * 0.5, H * 0.2 * b, z * a * 0.7 + Math.sin(t / 240 + b) * z * 0.15, H * 0.34 * b); } g.stroke(); }
  if (flat) return;
  // 눈과 입. 큰 놈은 눈이 매섭다
  const e = id === 'catfish' ? 0.075 : id === 'sturgeon' ? 0.1 : 0.13; const ex = -L * (id === 'smelt' || id === 'gold' ? 0.075 : id === 'sturgeon' ? 0.13 : 0.1); const ey = -H * (id === 'catfish' ? 0.2 : 0.13); g.fillStyle = id === 'catfish' ? '#ffe27a' : '#fff'; g.beginPath(); g.arc(ex, ey, H * e, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#10131c'; g.beginPath(); g.arc(ex + H * e * 0.2, ey, H * e * 0.55, 0, TAU); g.fill();
  if (id === 'catfish') { g.lineWidth = lw * 1.8; g.beginPath(); g.moveTo(ex - H * 0.13, ey - H * 0.14); g.lineTo(ex + H * 0.11, ey - H * 0.07); g.stroke(); }
  g.lineWidth = lw; g.beginPath(); g.moveTo(-L * 0.005, H * 0.06); g.quadraticCurveTo(-L * 0.05, H * 0.15, -L * (id === 'catfish' ? 0.13 : 0.07), H * 0.1); g.stroke();
  if (id === 'gold' || id === 'carp') { g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const m = (t / 700 + i / 3) % 1; const r = L * 0.045 * Math.sin(m * Math.PI); const x = -L * (0.2 + 0.2 * i); const y = -H * (0.25 - 0.18 * i); g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.28, y - r * 0.28); g.lineTo(x + r, y); g.lineTo(x + r * 0.28, y + r * 0.28); g.lineTo(x, y + r); g.lineTo(x - r * 0.28, y + r * 0.28); g.lineTo(x - r, y); g.lineTo(x - r * 0.28, y - r * 0.28); g.fill(); } }
}
function drawBoot(g: G, L: number, flat: string): void { g.save(); g.translate(-L * 0.1, 0); g.lineWidth = Math.max(1, L * 0.05); g.lineJoin = 'round'; g.strokeStyle = '#2b1d14'; g.beginPath(); g.moveTo(-L * 0.25, -L * 0.1); g.lineTo(L * 0.2, -L * 0.1); g.lineTo(L * 0.2, L * 0.55); g.quadraticCurveTo(L * 0.62, L * 0.6, L * 0.62, L * 0.92); g.lineTo(-L * 0.25, L * 0.92); g.closePath(); g.fillStyle = flat || '#8a5a34'; g.fill(); if (!flat) { g.stroke(); g.fillStyle = '#c08a55'; g.fillRect(-L * 0.25, -L * 0.1, L * 0.45, L * 0.16); g.strokeRect(-L * 0.25, -L * 0.1, L * 0.45, L * 0.16); g.fillStyle = '#4a2f1c'; g.fillRect(-L * 0.27, L * 0.86, L * 0.9, L * 0.12); g.fillStyle = '#4fae6a'; g.beginPath(); g.ellipse(L * 0.02, L * 0.42, L * 0.06, L * 0.2, 0.5, 0, TAU); g.fill(); } g.restore(); }
function drawChest(g: G, L: number, flat: string): void { g.save(); g.translate(0, L * 0.05); g.lineWidth = Math.max(1, L * 0.04); g.lineJoin = 'round'; g.strokeStyle = '#3a2210'; box(g, -L * 0.5, L * 0.2, L, L * 0.5, L * 0.05); g.fillStyle = flat || '#a5662c'; g.fill(); if (!flat) g.stroke(); g.beginPath(); g.moveTo(-L * 0.5, L * 0.24); g.quadraticCurveTo(-L * 0.5, -L * 0.14, 0, -L * 0.14); g.quadraticCurveTo(L * 0.5, -L * 0.14, L * 0.5, L * 0.24); g.closePath(); g.fillStyle = flat || '#c98539'; g.fill(); if (!flat) { g.stroke(); g.fillStyle = '#ffd34d'; for (const x of [-0.36, 0.26]) g.fillRect(L * x, -L * 0.08, L * 0.1, L * 0.76); box(g, -L * 0.1, L * 0.14, L * 0.2, L * 0.22, L * 0.03); g.fill(); g.stroke(); g.fillStyle = '#3a2210'; g.beginPath(); g.arc(0, L * 0.24, L * 0.035, 0, TAU); g.fill(); } g.restore(); }
/** 얼음용: 구불구불한 몸통을 꼬리부터 겹쳐 그린다 */
function drawDragon(g: G, L: number, t: number, flat: string): void {
  const n = 22; const R = L * 0.075; const at = (i: number): [number, number] => { const u = i / n; return [-L * (0.13 + 0.85 * u), Math.sin(u * 8.5 - t / 260) * L * 0.075 * Math.min(1, u * 4)]; }; g.lineJoin = g.lineCap = 'round';
  const thick = (i: number) => R * (1 - 0.82 * (i / n) ** 1.4);
  if (!flat) { g.strokeStyle = 'rgba(150,235,255,.28)'; g.lineWidth = R * 3.1; g.beginPath(); for (let i = 0; i <= n; i += 2) g.lineTo(...at(i)); g.stroke(); }
  // 갈기와 비늘 등
  g.fillStyle = flat || '#e9fbff'; g.strokeStyle = '#2f7fb0'; g.lineWidth = Math.max(0.8, L * 0.004); for (let i = n - 1; i >= 0; i--) { const [x, y] = at(i); const r = thick(i); g.beginPath(); g.moveTo(x + r * 0.9, y - r * 0.6); g.lineTo(x - r * 0.9, y - r * 2); g.lineTo(x - r * 0.7, y - r * 0.4); g.closePath(); g.fill(); if (!flat) g.stroke(); }
  for (let i = n; i >= 0; i--) { const [x, y] = at(i); const r = thick(i); g.fillStyle = flat || (i % 2 ? '#5fc3ee' : '#3f9fdc'); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); if (!flat) { g.fillStyle = '#d9f6ff'; g.beginPath(); g.ellipse(x, y + r * 0.52, r * 0.8, r * 0.42, 0, 0, TAU); g.fill(); } }
  const [tx, ty] = at(n); g.fillStyle = flat || '#e9fbff'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - R * 2.2, ty - R * 1.3); g.lineTo(tx - R * 1.5, ty); g.lineTo(tx - R * 2.2, ty + R * 1.3); g.closePath(); g.fill();
  // 머리: 사슴뿔 · 긴 주둥이 · 수염
  g.save(); g.translate(-L * 0.11, 0); g.strokeStyle = flat || '#ffe9a8'; g.lineWidth = R * 0.32; g.beginPath(); for (const s of [0, 0.5]) { g.moveTo(-R * (0.2 + s), -R * 0.8); g.lineTo(-R * (1.5 + s), -R * 2.5); g.moveTo(-R * (0.9 + s), -R * 1.7); g.lineTo(-R * (0.7 + s), -R * 2.7); } g.stroke();
  g.fillStyle = flat || '#e9fbff'; g.beginPath(); for (let i = 0; i < 5; i++) { const a = 2.4 + i * 0.42; g.moveTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6 - R * 0.1); g.lineTo(Math.cos(a) * R * 2.3, Math.sin(a) * R * 1.8 - R * 0.1); g.lineTo(Math.cos(a + 0.5) * R * 0.8, Math.sin(a + 0.5) * R * 0.8 - R * 0.1); } g.fill();
  g.fillStyle = flat || '#4fb2e6'; g.strokeStyle = '#1f5f8f'; g.lineWidth = Math.max(1, L * 0.006); g.beginPath(); g.moveTo(-R * 1.1, -R * 0.7); g.quadraticCurveTo(0, -R * 1.45, R * 0.8, -R * 0.6); g.lineTo(L * 0.11, -R * 0.28); g.quadraticCurveTo(L * 0.125, R * 0.1, L * 0.105, R * 0.25); g.lineTo(R * 0.4, R * 0.42); g.lineTo(L * 0.085, R * 0.72); g.quadraticCurveTo(0, R * 1.35, -R * 1.1, R * 0.8); g.closePath(); g.fill(); if (!flat) g.stroke();
  g.strokeStyle = flat || '#fff2c4'; g.lineWidth = Math.max(1, R * 0.13); g.beginPath(); for (const s of [1, 1.7]) { g.moveTo(L * 0.1, -R * 0.05); g.quadraticCurveTo(L * 0.1 + R * 1.2, -R * 0.6 * s, L * 0.06 - R * s, -R * (1.1 + s) + Math.sin(t / 200 + s) * R * 0.4); } g.stroke();
  if (!flat) { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 4; i++) { const x = R * (0.6 + i * 0.26); g.moveTo(x, R * 0.36); g.lineTo(x + R * 0.1, R * 0.62); g.lineTo(x + R * 0.2, R * 0.33); } g.fill(); g.fillStyle = '#ffe14d'; g.beginPath(); g.ellipse(R * 0.35, -R * 0.46, R * 0.34, R * 0.24, 0.3, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#10131c'; g.beginPath(); g.ellipse(R * 0.4, -R * 0.45, R * 0.08, R * 0.2, 0, 0, TAU); g.fill(); }
  g.restore();
}

/** 낚시꾼: 털모자와 두꺼운 외투. c 는 내 자리 색. lean 은 뒤로 젖힌 만큼 (0 ~ 1), joy 면 두 팔 번쩍, wow 면 깜짝 */
export function drawAngler(g: G, f: Frame, c: string, o: { lean: number; joy: boolean; wow: boolean; clock: number; pull: number; to: [number, number] }): [number, number] {
  const u = f.u; g.save(); g.translate(f.me, f.top); g.lineJoin = g.lineCap = 'round'; g.lineWidth = Math.max(1, u * 0.5); g.strokeStyle = '#2b1d33'; const hop = o.joy ? Math.abs(Math.sin(o.clock / 110)) * 1.6 * u : 0; const puff = Math.sin(o.clock / 700) * 0.15 * u;
  g.fillStyle = 'rgba(40,70,110,.22)'; g.beginPath(); g.ellipse(0, 0.6 * u, 9 * u, 1.3 * u, 0, 0, TAU); g.fill();
  // 앉은 얼음 상자
  box(g, -6.4 * u, -6 * u, 11 * u, 6 * u, u); g.fillStyle = '#e8f1f8'; g.fill(); g.stroke(); g.fillStyle = '#4a90c2'; g.fillRect(-6.1 * u, -4.4 * u, 10.4 * u, 1.3 * u);
  g.translate(-0.6 * u, -5.6 * u - hop); g.rotate(-0.3 * o.lean);
  // 다리
  g.fillStyle = '#3c4a66'; g.beginPath(); g.moveTo(-1 * u, -1.8 * u); g.lineTo(6.4 * u, -1.8 * u); g.lineTo(7.4 * u, 4.6 * u); g.lineTo(4 * u, 4.6 * u); g.lineTo(3.4 * u, 1.2 * u); g.lineTo(-2 * u, 1 * u); g.closePath(); g.fill(); g.stroke(); box(g, 3.6 * u, 3.8 * u, 5.4 * u, 2 * u, 0.9 * u); g.fillStyle = '#7a4a2a'; g.fill(); g.stroke();
  // 몸통
  g.fillStyle = c; g.beginPath(); g.moveTo(-4.4 * u, 0.8 * u); g.quadraticCurveTo(-5.8 * u, -8.5 * u, -1.6 * u, -10 * u + puff); g.lineTo(2.2 * u, -10 * u + puff); g.quadraticCurveTo(5.4 * u, -6 * u, 4.2 * u, 0.8 * u); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.85)'; box(g, -4.8 * u, -0.6 * u, 9.2 * u, 1.7 * u, 0.8 * u); g.fill(); g.stroke();
  // 머리: 털 두른 모자
  g.save(); g.translate(0.8 * u, -13.6 * u + puff); g.rotate(o.wow ? -0.08 : 0.05); g.fillStyle = '#ffd9b8'; g.beginPath(); g.arc(0, 0, 4 * u, 0, TAU); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,110,110,.55)'; g.beginPath(); g.ellipse(1.9 * u, 1.3 * u, 1 * u, 0.7 * u, 0, 0, TAU); g.fill();
  g.fillStyle = '#231822'; if (o.wow) { g.fillStyle = '#fff'; g.beginPath(); g.arc(2 * u, -0.5 * u, 1.1 * u, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#231822'; g.beginPath(); g.arc(2.3 * u, -0.4 * u, 0.5 * u, 0, TAU); g.fill(); g.beginPath(); g.ellipse(2.6 * u, 2.1 * u, 0.6 * u, 0.9 * u, 0, 0, TAU); g.fill(); } else if (o.joy) { g.beginPath(); g.arc(2 * u, -0.2 * u, 0.8 * u, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(2.2 * u, 1.3 * u, 1.1 * u, 0, Math.PI); g.fill(); } else { g.beginPath(); g.arc(2.2 * u, -0.4 * u, 0.6 * u, 0, TAU); g.fill(); g.lineWidth = u * 0.4; g.beginPath(); g.moveTo(1.8 * u, 1.9 * u); g.lineTo(3 * u, o.pull > 0.75 ? 1.5 * u : 1.8 * u); g.stroke(); g.lineWidth = Math.max(1, u * 0.5); }
  g.fillStyle = c; g.beginPath(); g.arc(-0.3 * u, -1.6 * u, 4.4 * u, Math.PI * 0.95, Math.PI * 1.98); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; box(g, -5 * u, -2.9 * u, 9.2 * u, 2.2 * u, 1.1 * u); g.fill(); g.stroke(); box(g, -4.6 * u, -1.4 * u, 2.6 * u, 4.6 * u, 1.2 * u); g.fill(); g.stroke(); g.beginPath(); g.arc(-0.3 * u, -6.3 * u, 1.4 * u, 0, TAU); g.fill(); g.stroke(); g.restore();
  // 팔과 낚싯대. 낚싯대는 당길수록 휜다
  const hx = 5.6 * u; const hy = (o.joy ? -15 : -6.4) * u; g.restore(); const a = -0.3 * o.lean; const ox = f.me - 0.6 * u; const oy = f.top - 5.6 * u - hop; const hand: [number, number] = [ox + hx * Math.cos(a) - hy * Math.sin(a), oy + hx * Math.sin(a) + hy * Math.cos(a)]; const sh: [number, number] = [ox + 1 * u, oy - 8 * u];
  const tip: [number, number] = [o.to[0], o.to[1] + o.pull * 6 * u]; g.lineCap = 'round'; for (const [col, z] of [['#2b1d33', 1.6], ['#d98e3f', 0.8]] as const) { g.strokeStyle = col; g.lineWidth = u * z; g.beginPath(); g.moveTo(hand[0] - 3 * u, hand[1] + 1.6 * u); g.lineTo(hand[0], hand[1]); g.quadraticCurveTo(mix(hand[0], tip[0], 0.55), Math.min(hand[1], o.to[1]) - (1 + 5 * o.pull) * u, tip[0], tip[1]); g.stroke(); }
  g.strokeStyle = '#2b1d33'; g.lineWidth = 3.6 * u; g.beginPath(); g.moveTo(...sh); g.lineTo(...hand); g.stroke(); g.strokeStyle = c; g.lineWidth = 2.7 * u; g.stroke(); g.fillStyle = '#fff'; g.strokeStyle = '#2b1d33'; g.lineWidth = Math.max(1, u * 0.45); g.beginPath(); g.arc(hand[0], hand[1], 1.7 * u, 0, TAU); g.fill(); g.stroke();
  return tip;
}
/** 찌. y 는 물 위에서 얼마나 내려갔나(px) */
export function drawFloat(g: G, x: number, y: number, u: number, tilt: number, glow: boolean): void {
  g.save(); g.translate(x, y); g.rotate(tilt); if (glow) { g.fillStyle = 'rgba(150,255,190,.35)'; g.beginPath(); g.arc(0, -u * 3, u * 7, 0, TAU); g.fill(); }
  g.lineWidth = Math.max(1, u * 0.45); g.strokeStyle = '#2b1d33'; g.fillStyle = glow ? '#b8ffcf' : '#ffd43b'; box(g, -0.7 * u, -8.6 * u, 1.4 * u, 6 * u, 0.6 * u); g.fill(); g.stroke(); g.fillStyle = '#ff4d4d'; g.beginPath(); g.arc(0, 0, 3.5 * u, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 3.5 * u, 0, Math.PI); g.closePath(); g.fill(); g.beginPath(); g.arc(0, 0, 3.5 * u, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-1.2 * u, -1.5 * u, 0.9 * u, 0.6 * u, -0.6, 0, TAU); g.fill(); g.restore();
}
/** 잡은 것을 담는 양동이: 꼬리가 삐죽삐죽 */
export function drawPail(g: G, f: Frame, bag: readonly FishId[]): void {
  const u = f.u; g.save(); g.translate(f.pail, f.top); g.lineJoin = g.lineCap = 'round'; bag.slice(-5).forEach((id, i, l) => { g.save(); g.translate((i - (l.length - 1) / 2) * 1.9 * u, -6.5 * u); g.rotate(Math.PI / 2 + (i - (l.length - 1) / 2) * 0.24); drawFish(g, id === 'boot' || id === 'chest' ? 'smelt' : LONG[id] > 40 ? 'rainbow' : id, 10 * u, 0); g.restore(); });
  g.beginPath(); g.moveTo(-5.4 * u, -7.6 * u); g.lineTo(5.4 * u, -7.6 * u); g.lineTo(4.4 * u, 0); g.lineTo(-4.4 * u, 0); g.closePath(); g.fillStyle = '#4a90c2'; g.fill(); g.lineWidth = Math.max(1, u * 0.5); g.strokeStyle = '#1d3550'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-3.6 * u, -6.8 * u, 1.5 * u, 5.6 * u); g.strokeStyle = '#d7e6f2'; g.lineWidth = u * 0.9; g.beginPath(); g.moveTo(-5.4 * u, -7.6 * u); g.lineTo(5.4 * u, -7.6 * u); g.stroke(); g.restore();
}
/** 구멍 둘레의 금. n 은 0 ~ 3 */
export function drawCracks(g: G, f: Frame, n: number): void { if (n <= 0) return; g.strokeStyle = '#2d6f99'; g.lineWidth = Math.max(1.2, f.u * 0.6); g.lineCap = 'round'; g.beginPath(); for (const s of [-1, 1]) for (let i = 0; i < n * 2; i++) { let x = f.hx + s * f.hw; let y = f.top + f.ice * (0.15 + 0.7 * hash(i + 3)); g.moveTo(x, y); for (let k = 0; k < 2 + n; k++) { x += s * f.u * (2 + 3 * hash(i * 5 + k)); y += f.u * 2.4 * (hash(i * 3 + k + 9) - 0.5); g.lineTo(x, Math.max(f.top, Math.min(f.top + f.ice, y))); } } g.stroke(); }
/** 줄의 팽팽함: 초록 → 노랑(빨리 감긴다) → 빨강(끊어진다) */
export function drawGauge(g: G, x: number, y: number, w: number, h: number, pull: number, wild: boolean, hot: number, clock: number): void {
  const dx = hot > 0 ? Math.sin(clock / 14) * 2.5 : 0; g.save(); g.translate(x + dx, y); box(g, -3, -3, w + 6, h + 6, h / 2 + 3); g.fillStyle = 'rgba(10,20,45,.78)'; g.fill(); box(g, 0, 0, w, h, h / 2); g.save(); g.clip(); for (const [a, b, c] of [[0, 0.55, '#37b24d'], [0.55, 0.85, '#fcc419'], [0.85, 1, '#fa5252']] as const) { g.globalAlpha = 0.3; g.fillStyle = c; g.fillRect(w * a, 0, w * (b - a) + 1, h); g.globalAlpha = 1; if (pull > a) g.fillRect(w * a, 0, w * (Math.min(pull, b) - a) + 1, h); } g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, w * pull, h * 0.32); g.restore();
  const m = w * pull; g.fillStyle = wild ? '#ff8787' : '#fff'; g.strokeStyle = '#13203f'; g.lineWidth = 2.5; g.beginPath(); g.arc(Math.max(h * 0.5, Math.min(w - h * 0.5, m)), h / 2, h * 0.72, 0, TAU); g.fill(); g.stroke(); g.restore();
}
/** 큰 놈 뒤로 퍼지는 햇살 */
export function drawRays(g: G, x: number, y: number, r: number, t: number, a: number): void { g.save(); g.translate(x, y); g.rotate(t / 2600); g.globalAlpha = a; g.fillStyle = 'rgba(255,240,170,.5)'; g.beginPath(); for (let i = 0; i < 12; i++) { const k = (i / 12) * TAU; g.moveTo(0, 0); g.lineTo(Math.cos(k) * r, Math.sin(k) * r); g.lineTo(Math.cos(k + 0.24) * r, Math.sin(k + 0.24) * r); g.closePath(); } g.fill(); g.restore(); }
