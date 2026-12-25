// 장보기 카트의 미리 그려 둔 그림: 좌판 · 나무 · 포장마차 · 눈사람 · 연 · 수박 … 한 번 그려 두고 늘였다 줄였다 쓴다. 모두 코드로 그린다 (그림 파일 없음).
import type { G } from './view3d';

export const TAU = Math.PI * 2; export const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const made = new Map<string, HTMLCanvasElement>();
export type Pic = HTMLCanvasElement;
function pic(key: string, w: number, h: number, draw: (g: G) => void): Pic { let c = made.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (g) draw(g); made.set(key, c); } return c; }
export const blob = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
const box = (g: G, c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i], p[i + 1]); else g.moveTo(p[0], p[1]); g.closePath(); g.fill(); };
const halo = (g: G, x: number, y: number, r: number, c: string) => { const q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, `rgba(${c},.75)`); q.addColorStop(0.35, `rgba(${c},.28)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };

export const faceOf = (emoji: string) => pic(`f:${emoji}`, 128, 128, (g) => { g.font = `100px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 70); });
const STALLS: [string, string, string[]][] = [['#e8590c', '#fff4e6', ['#ff922b', '#ffa94d', '#fd7e14']], ['#1c7ed6', '#e7f5ff', ['#a5d8ff', '#ced4da', '#74c0fc']], ['#2f9e44', '#ebfbee', ['#69db7c', '#c0eb75', '#37b24d']], ['#d6336c', '#fff0f6', ['#fa5252', '#ff8787', '#e03131']]];
/** 좌판: 줄무늬 차양 아래 과일 상자 */
export const stall = (i: number) => pic(`s${i}`, 320, 256, (g) => {
  const [a, b, fruit] = STALLS[i % 4]; box(g, '#7a5230', 34, 60, 12, 190); box(g, '#7a5230', 274, 60, 12, 190); box(g, '#5b3a20', 24, 170, 272, 82); box(g, '#8a5f38', 24, 170, 272, 14); box(g, 'rgba(0,0,0,.2)', 46, 76, 228, 94);
  for (let q = 0; q < 3; q++) { box(g, '#c99a62', 34 + q * 88, 146, 76, 28); for (let k = 0; k < 9; k++) blob(g, 44 + q * 88 + (k % 5) * 14 + (k > 4 ? 7 : 0), 146 - (k > 4 ? 12 : 2), 9.5, fruit[(q + k) % 3]); }
  for (let q = 0; q < 8; q++) { g.fillStyle = q % 2 ? b : a; g.beginPath(); const x0 = 12 + q * 37; g.moveTo(30 + q * 32.5, 14); g.lineTo(30 + (q + 1) * 32.5, 14); g.lineTo(x0 + 37, 74); g.arc(x0 + 18.5, 74, 18.5, 0, Math.PI); g.closePath(); g.fill(); } box(g, 'rgba(0,0,0,.12)', 12, 66, 296, 6);
});
export const tree = (i: number) => pic(`t${i}`, 200, 256, (g) => { box(g, '#7a5230', 88, 150, 24, 104); const [d, l] = [['#2f8f4e', '#51b56a'], ['#5c9e31', '#86c64f'], ['#e8879f', '#ffb3c6'], ['#f3a6bd', '#ffd9e4'], ['#1d4a48', '#2c6a60']][i]; for (const [x, y, r] of [[60, 120, 48], [140, 120, 48], [100, 70, 60], [100, 130, 50]]) blob(g, x, y, r, d); for (const [x, y, r] of [[52, 104, 30], [128, 100, 30], [88, 52, 38]]) blob(g, x, y, r, l); });
export const lamp = (night = false) => pic(`lamp${night}`, 160, 320, (g) => { const m = night ? '#2a2540' : '#4a4458'; box(g, m, 75, 60, 10, 258); box(g, m, 64, 304, 32, 14); halo(g, 80, 60, night ? 80 : 46, '255,226,140'); g.fillStyle = '#ffe9a8'; g.beginPath(); g.ellipse(80, 60, 20, 26, 0, 0, TAU); g.fill(); g.strokeStyle = '#d9480f'; g.lineWidth = 4; for (const y of [46, 60, 74]) { g.beginPath(); g.moveTo(62, y); g.lineTo(98, y); g.stroke(); } });
export const crates = () => pic('crate', 200, 150, (g) => { const one = (x: number, y: number) => { box(g, '#d9a566', x, y, 84, 66); g.strokeStyle = '#8a5f38'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, 78, 60); g.beginPath(); g.moveTo(x + 6, y + 6); g.lineTo(x + 78, y + 60); g.stroke(); }; one(10, 82); one(104, 82); one(56, 14); });
export const basket = () => pic('basket', 128, 128, (g) => {
  g.strokeStyle = '#b5762f'; g.lineWidth = 9; g.beginPath(); g.arc(64, 62, 40, Math.PI, TAU); g.stroke(); blob(g, 42, 58, 15, '#ff8787'); blob(g, 66, 52, 17, '#ffd43b'); blob(g, 88, 60, 14, '#8ce99a'); poly(g, '#e8a04a', 12, 62, 116, 62, 100, 116, 28, 116);
  g.strokeStyle = '#b5762f'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(17 + i * 4, 76 + i * 14); g.lineTo(111 - i * 4, 76 + i * 14); g.stroke(); } for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(26 + i * 19, 62); g.lineTo(36 + i * 14, 116); g.stroke(); } box(g, '#ffd28a', 10, 58, 108, 9);
});
/** 바구니 뒤에서 은은하게 빛나는 것 */
export const shine = () => pic('shine', 128, 128, (g) => halo(g, 64, 64, 64, '255,236,150'));

// ═══ 벚꽃 둑길 ═══
/** 바람개비: 도는 네 장면 */
export const pinwheel = (n: number) => pic(`pw${n}`, 128, 256, (g) => { box(g, '#fff4e6', 60, 64, 8, 190); g.save(); g.translate(64, 62); g.rotate((n / 4) * (Math.PI / 2)); ['#ff8787', '#ffd43b', '#4dabf7', '#69db7c'].forEach((c) => { poly(g, c, 0, 0, 50, -8, 34, 30); poly(g, 'rgba(255,255,255,.35)', 0, 0, 34, 30, 16, 26); g.rotate(Math.PI / 2); }); g.restore(); blob(g, 64, 62, 8, '#fff'); });
export const flowers = (i: number) => pic(`fl${i}`, 200, 90, (g) => { for (let k = 0; k < 16; k++) { const x = 14 + ((k * 53) % 172); const y = 34 + ((k * 29) % 34); g.strokeStyle = '#5c9e31'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, 90); g.stroke(); for (let p = 0; p < 5; p++) blob(g, x + Math.cos((p / 5) * TAU) * 8, y + Math.sin((p / 5) * TAU) * 8, 6.5, [['#ffd43b', '#fff3bf'], ['#fcc2d7', '#ffffff'], ['#d0bfff', '#e5dbff']][i][k % 2]); blob(g, x, y, 5, '#f08c00'); } });
export const bench = () => pic('bench', 220, 130, (g) => { for (const x of [26, 182]) box(g, '#5c5f66', x, 40, 12, 90); for (const y of [20, 42, 74]) box(g, y === 74 ? '#c58a4e' : '#d9a566', 8, y, 204, 16); });

// ═══ 달밤 야시장 ═══
const SIGNS: [string, string, string][] = [['어묵', '#ff8787', '255,110,110'], ['호떡', '#ffd43b', '255,214,80'], ['만두', '#69db7c', '105,230,140'], ['국수', '#74c0fc', '110,190,255'], ['꼬치', '#faa2c1', '255,150,200']];
/** 포장마차: 천막 안에서 불빛이 새어 나온다 */
export const tent = (i: number) => pic(`tent${i}`, 340, 280, (g) => {
  const [name, c, rgb] = SIGNS[i % SIGNS.length]; halo(g, 170, 190, 140, '255,190,90'); box(g, '#ffe3a1', 48, 112, 244, 96); for (const [x, h] of [[90, 46], [150, 52], [214, 44], [256, 50]]) { box(g, '#7c3a1d', x - 14, 208 - h, 28, h); blob(g, x, 208 - h - 8, 13, '#8f4a26'); } box(g, '#3b2140', 34, 200, 272, 74); box(g, c, 34, 200, 272, 9);
  for (let q = 0; q < 6; q++) poly(g, q % 2 ? '#fff0db' : '#e03131', 50 + q * 40, 52, 90 + q * 40, 52, 76 + q * 47.5 - 18, 122, 28.5 + q * 47.5, 122); box(g, '#2b1730', 98, 2, 144, 52); g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(101, 5, 138, 46); halo(g, 170, 28, 60, rgb); g.font = `900 36px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(name, 170, 30);
});
/** 줄에 매단 등 하나 */
export const lantern = (i: number) => pic(`lt${i}`, 96, 120, (g) => { const [c, rgb] = [['#ff6b6b', '255,120,100'], ['#ffd43b', '255,214,80'], ['#63e6be', '100,230,190'], ['#b197fc', '180,150,255']][i % 4]; halo(g, 48, 58, 48, rgb); g.fillStyle = c; g.beginPath(); g.ellipse(48, 58, 24, 28, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(48, 58, 9, 25, 0, 0, TAU); g.fill(); box(g, '#3b2f12', 36, 26, 24, 7); box(g, '#3b2f12', 36, 84, 24, 7); box(g, c, 45, 91, 6, 18); });

// ═══ 눈꽃 마을 ═══
export const pine = (i: number) => pic(`pine${i}`, 200, 280, (g) => { box(g, '#6b4a2f', 90, 230, 20, 48); const d = ['#2b6b5e', '#35786a'][i % 2]; for (const [y, w] of [[232, 92], [172, 74], [112, 54]]) { poly(g, d, 100, y - 96, 100 + w, y, 100 - w, y); poly(g, '#f8fbff', 100, y - 98, 100 + w * 0.55, y - 44, 100 + w * 0.3, y - 36, 100 + w * 0.08, y - 48, 100 - w * 0.2, y - 34, 100 - w * 0.55, y - 44); } });
export const snowman = () => pic('snowman', 160, 230, (g) => { blob(g, 80, 170, 56, '#e7eefb'); blob(g, 74, 164, 50, '#ffffff'); blob(g, 80, 84, 40, '#e7eefb'); blob(g, 76, 80, 36, '#ffffff'); blob(g, 66, 74, 5, '#2b2a33'); blob(g, 92, 74, 5, '#2b2a33'); poly(g, '#ff922b', 78, 82, 78, 94, 116, 92); box(g, '#e03131', 44, 112, 72, 15); box(g, '#c92a2a', 92, 118, 16, 44); box(g, '#364fc7', 48, 38, 62, 12); box(g, '#364fc7', 58, 8, 42, 34); box(g, '#ffd43b', 58, 30, 42, 8); for (const y of [150, 172, 194]) blob(g, 78, y, 4.5, '#2b2a33'); });
/** 눈 덮인 집: 창에 불이 켜져 있다 */
export const cabin = (i: number) => pic(`cabin${i}`, 340, 280, (g) => { const w = ['#a5673f', '#8d6e63', '#b0714c'][i % 3]; box(g, w, 50, 128, 240, 148); for (let y = 142; y < 276; y += 20) box(g, 'rgba(0,0,0,.1)', 50, y, 240, 4); halo(g, 116, 200, 62, '255,214,110'); halo(g, 232, 200, 62, '255,214,110'); for (const x of [92, 208]) { box(g, '#ffe9a8', x, 176, 48, 48); g.strokeStyle = '#5b3a20'; g.lineWidth = 6; g.strokeRect(x, 176, 48, 48); g.beginPath(); g.moveTo(x + 24, 176); g.lineTo(x + 24, 224); g.moveTo(x, 200); g.lineTo(x + 48, 200); g.stroke(); } box(g, '#7a4526', 238, 30, 28, 60); box(g, '#fff', 232, 22, 40, 14); poly(g, '#d8e4f5', 170, 20, 326, 146, 14, 146); poly(g, '#ffffff', 170, 12, 318, 130, 292, 142, 260, 128, 220, 144, 176, 128, 130, 144, 88, 128, 50, 142, 22, 130); });

// ═══ 아이템 ═══
export const melonPic = () => pic('melon', 128, 128, (g) => { blob(g, 64, 64, 60, '#2b8a3e'); g.save(); g.beginPath(); g.arc(64, 64, 60, 0, TAU); g.clip(); g.strokeStyle = '#173f22'; g.lineWidth = 9; for (const x of [-46, -18, 12, 42]) { g.beginPath(); g.moveTo(64 + x, 0); for (let y = 0; y <= 128; y += 16) g.lineTo(64 + x * (1 - ((y - 64) / 110) ** 2) + (y % 32 ? 6 : -6), y); g.stroke(); } g.restore(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(42, 36, 17, 10, -0.7, 0, TAU); g.fill(); blob(g, 64, 8, 6, '#a9a23c'); });
export const umbrellaPic = () => pic('umb', 256, 200, (g) => { g.strokeStyle = '#495057'; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 40); g.lineTo(128, 196); g.stroke(); const c = ['#ff6b6b', '#fff0f0']; for (let i = 0; i < 6; i++) { g.fillStyle = c[i % 2]; g.beginPath(); g.moveTo(128, 14); const x0 = 10 + i * 39.4; g.quadraticCurveTo(128 + (x0 - 128) * 0.95, 30, x0, 100); g.quadraticCurveTo(x0 + 20, 82, x0 + 39.4, 100); g.quadraticCurveTo(128 + (x0 + 39.4 - 128) * 0.95, 30, 128, 14); g.fill(); } blob(g, 128, 12, 7, '#495057'); });
/** 방패연: 네모난 몸에 둥근 구멍 */
export const kitePic = () => pic('kite', 220, 280, (g) => { box(g, '#fff9ec', 20, 14, 180, 210); poly(g, '#e03131', 20, 14, 110, 14, 20, 104); poly(g, '#1c7ed6', 200, 14, 110, 14, 200, 104); box(g, '#ffd43b', 20, 186, 180, 38); g.strokeStyle = '#8a5f38'; g.lineWidth = 5; g.strokeRect(20, 14, 180, 210); g.beginPath(); g.moveTo(20, 14); g.lineTo(200, 224); g.moveTo(200, 14); g.lineTo(20, 224); g.stroke(); blob(g, 110, 119, 36, '#8a5f38'); blob(g, 110, 119, 31, '#a5d8ff'); for (const [x, c] of [[44, '#e03131'], [110, '#2f9e44'], [176, '#1c7ed6']] as [number, string][]) poly(g, c, x - 8, 224, x + 8, 224, x + 4, 276, x - 4, 276); });
