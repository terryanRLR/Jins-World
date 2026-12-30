// 분식집의 그림: 가게 · 조리대 · 손님 · 요리사 · 고양이. 모두 코드로 그린다 (그림 파일 없음).
import { FOOD, type Food, type Station } from '../../engine/bunsik/kitchen';
import type { Heat } from '../../engine/bunsik/world';
import { paintFace } from '../faces';
import { TAU, box, dot, oval, round, stamp, thing, type G } from './food';

const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
/** 사람마다 앞치마 색: 진한 것 · 밝은 것 */
export const APRON: [string, string][] = [['#e8455f', '#ffc2cc'], ['#2f7df0', '#bcd9ff'], ['#f08c00', '#ffe08a'], ['#7b4bd6', '#dac8ff'], ['#0fae7f', '#a9f0d5'], ['#d6336c', '#ffc9e0'], ['#5c6b86', '#dfe7f5'], ['#a0522d', '#f0cfae']];
export const colorOf = (i: number): string => APRON[((i % 8) + 8) % 8][0];

export function text(g: G, t: string, x: number, y: number, px: number, c = '#fff', edge = 'rgba(43,25,16,.9)', w = 0.26): void { g.font = `900 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (w) { g.lineWidth = px * w; g.strokeStyle = edge; g.strokeText(t, x, y); } g.fillStyle = c; g.fillText(t, x, y); }
/** 화면 폭 w 밖으로 안 나가는 이름표 */
export function label(g: G, t: string, x0: number, y: number, px: number, w: number, c = '#fff'): void { g.font = `900 ${px}px ${FONT}`; const half = g.measureText(t).width / 2 + 5; text(g, t, Math.max(half, Math.min(w - half, x0)), y, px, c); }

// ═══ 가게 ═══
export interface Look { floor: [string, string]; wall: string; trim: string; awning: [string, string]; out: [string, string]; scene?: 'sea' | 'rail' | 'space' }
export const LOOKS: Record<string, Look> = {
  alley: { floor: ['#f3dcb8', '#ecd0a4'], wall: '#c98a4e', trim: '#8f5628', awning: ['#e8455f', '#fff6ea'], out: ['#9fd8f5', '#e6f6ff'] },
  school: { floor: ['#d9ecd9', '#c8e0ca'], wall: '#5f9d7c', trim: '#38684f', awning: ['#2f9e68', '#fffbe6'], out: ['#ffd9a0', '#fff3d6'] },
  market: { floor: ['#e6d9ee', '#d8c8e4'], wall: '#8a5fa8', trim: '#573a70', awning: ['#f08c00', '#fff6d8'], out: ['#ffb38a', '#ffe3c2'] },
  beach: { floor: ['#fbe7b8', '#f5dba0'], wall: '#2f9fc4', trim: '#17637f', awning: ['#1098ad', '#ffffff'], out: ['#8fdcff', '#38b6e0'], scene: 'sea' },
  train: { floor: ['#e3c9a6', '#d6b88f'], wall: '#b23a48', trim: '#6b1f2a', awning: ['#7a2230', '#f2c14e'], out: ['#a7dcf5', '#e9f7d0'], scene: 'rail' },
  moon: { floor: ['#c9cde6', '#b9bedb'], wall: '#5a62a8', trim: '#2c3166', awning: ['#7048e8', '#ffe066'], out: ['#0f1238', '#2c2f6b'], scene: 'space' },
};
/** 창밖: 바다 · 달리는 들판 · 우주. (x, y, w, h) 는 바깥 띠, turned 면 세로로 긴 띠 */
function scenery(g: G, k: Look['scene'], x: number, y: number, w: number, h: number, s: number, turned: boolean, clock: number): void {
  if (!k) return; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (k === 'space') { for (let i = 0; i < 34; i++) { const a = (i * 73) % 101 / 101; const b = (i * 37) % 89 / 89; const tw = 0.4 + 0.6 * Math.abs(Math.sin(clock / 700 + i * 1.7)); g.globalAlpha = tw; dot(g, x + a * w, y + b * h, s * (0.03 + (i % 3) * 0.018), i % 5 ? '#fff' : '#ffe066'); } g.globalAlpha = 1; const [ex, ey] = turned ? [x + w * 0.42, y + h * 0.86] : [x + w * 0.88, y + h * 0.42]; dot(g, ex, ey, s * 0.62, '#1971c2'); dot(g, ex - s * 0.06, ey - s * 0.06, s * 0.54, '#339af0'); for (const [u, v, r] of [[-0.18, -0.16, 0.2], [0.14, 0.1, 0.17], [-0.05, 0.3, 0.12]]) dot(g, ex + u * s, ey + v * s, r * s, '#69db7c'); }
  else if (k === 'sea') { const n = turned ? h : w; const m = turned ? w : h; for (let r = 0; r < 4; r++) { g.fillStyle = ['rgba(255,255,255,.35)', 'rgba(20,130,180,.30)', 'rgba(255,255,255,.28)', 'rgba(20,130,180,.25)'][r]; g.beginPath(); const q = m * (0.34 + r * 0.17) + Math.sin(clock / 900 + r) * s * 0.08; for (let i = 0; i <= 24; i++) { const u = (i / 24) * n; const v = q + Math.sin(i * 0.9 + clock / (520 + r * 90) + r * 2) * s * 0.1; if (turned) g.lineTo(x + v, y + u); else g.lineTo(x + u, y + v); } for (let i = 24; i >= 0; i--) { const u = (i / 24) * n; const v = q + s * 0.16 + Math.sin(i * 0.9 + clock / (520 + r * 90) + r * 2) * s * 0.1; if (turned) g.lineTo(x + v, y + u); else g.lineTo(x + u, y + v); } g.fill(); } }
  else { const n = turned ? h : w; const run = (clock * s) / 260; for (const [gap, r, c, far] of [[3.4, 1.15, '#a8d977', 0.45], [2.3, 0.7, '#74b84f', 1]] as const) { const G = gap * s; const off = (run * far) % G; for (let u = -G; u < n + G; u += G) { if (turned) dot(g, x + w * 0.78, y + u + G - off, r * s * 0.8, c); else dot(g, x + u + G - off, y + h * 0.95, r * s, c); } } const G = 4.6 * s; const off = (run * 1.7) % G; for (let u = -G; u < n + G; u += G) { const q = u + G - off; if (turned) { box(g, x + w * 0.2, y + q, w * 0.62, s * 0.1, 0, '#7a4a28'); } else { box(g, x + q, y + h * 0.2, s * 0.1, h * 0.7, 0, '#7a4a28'); box(g, x + q - s * 0.3, y + h * 0.28, s * 0.7, s * 0.09, 0, '#7a4a28'); } } }
  g.restore();
}
/** 파도가 부엌을 쓸고 간다. q 0 → 1, way 는 밀려가는 쪽 (부엌의 x) */
export function surf(g: G, x: number, y: number, w: number, h: number, s: number, q: number, way: number, turned: boolean): void {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const n = turned ? h : w; const m = turned ? w : h; const head = way > 0 ? -s * 2 + q * (n + s * 8) : n + s * 2 - q * (n + s * 8); const back = head - way * s * 5.5;
  const at = (u: number, v: number) => (turned ? g.lineTo(x + v, y + u) : g.lineTo(x + u, y + v)); for (const [d, c] of [[0, 'rgba(255,255,255,.92)'], [0.5, 'rgba(116,214,245,.88)'], [1.5, 'rgba(34,160,214,.72)']] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 20; i++) { const v = (i / 20) * m; at(head - way * d * s + Math.sin(i * 1.1 + q * 9 + d) * s * 0.45, v); } for (let i = 20; i >= 0; i--) { const v = (i / 20) * m; at(back + Math.sin(i * 0.8 + q * 6) * s * 0.5, v); } g.fill(); }
  for (let i = 0; i < 26; i++) { const v = ((i * 0.618) % 1) * m; const u = head - way * (((i * 0.37) % 1) * 4.4) * s; const r = s * (0.08 + (i % 4) * 0.05); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); if (turned) g.arc(x + v, y + u, r, 0, TAU); else g.arc(x + u, y + v, r, 0, TAU); g.fill(); } g.restore();
}
/** 떨어진 별똥별. q 는 남은 시간 1 → 0 */
export function fallen(g: G, s: number, x: number, y: number, q: number, clock: number): void {
  const inn = Math.min(1, (1 - q) * 14); const lift = (1 - inn) * s * 9; const X = x + lift * 0.5; const Y = y - lift; if (q < 0.25 && Math.floor(clock / 110) % 2) g.globalAlpha = 0.45; const z = 1 + 0.1 * Math.sin(clock / 130); g.save(); g.translate(X, Y);
  const b = g.createRadialGradient(0, 0, 0, 0, 0, s * 1.5 * z); b.addColorStop(0, 'rgba(255,240,150,.85)'); b.addColorStop(1, 'rgba(255,240,150,0)'); g.fillStyle = b; g.beginPath(); g.arc(0, 0, s * 1.5 * z, 0, TAU); g.fill(); if (inn < 1) { g.strokeStyle = 'rgba(255,240,150,.8)'; g.lineWidth = s * 0.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 1.6, -s * 3.2); g.stroke(); }
  g.rotate(clock / 700); for (const [r, c] of [[0.66, '#e8890c'], [0.56, '#ffe066']] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const R = s * r * z * (i % 2 ? 0.5 : 1); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * 0.12; g.strokeStyle = c; g.stroke(); g.fill(); } g.restore(); g.globalAlpha = 1;
}
/** 왕관 */
function crown(g: G, s: number, x: number, y: number): void { for (const [c, z] of [['#b8690a', 1.14], ['#ffd43b', 1]] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(x - s * 0.3 * z, y + s * 0.13 * z); g.lineTo(x - s * 0.36 * z, y - s * 0.2 * z); g.lineTo(x - s * 0.15 * z, y - s * 0.03 * z); g.lineTo(x, y - s * 0.3 * z); g.lineTo(x + s * 0.15 * z, y - s * 0.03 * z); g.lineTo(x + s * 0.36 * z, y - s * 0.2 * z); g.lineTo(x + s * 0.3 * z, y + s * 0.13 * z); g.closePath(); g.fill(); } dot(g, x, y + s * 0.02, s * 0.05, '#e03131'); }
/** 바닥과 벽. (x, y, w, h) 는 부엌 전체, deep 은 손님 쪽(카운터까지)의 깊이. turned 면 손님이 왼쪽 */
export function shop(g: G, L: Look, x: number, y: number, w: number, h: number, s: number, deep: number, turned: boolean, clock: number): void {
  g.fillStyle = 'rgba(30,16,10,.35)'; round(g, x - 6, y - 2, w + 12, h + 12, 18); g.fill(); g.save(); round(g, x - 5, y - 5, w + 10, h + 10, 16); g.clip(); g.fillStyle = L.trim; g.fillRect(x - 5, y - 5, w + 10, h + 10);
  g.fillStyle = L.floor[0]; g.fillRect(x, y, w, h); g.fillStyle = L.floor[1]; const n = s; for (let r = 0; r * n < h; r++) for (let c = r % 2; c * n < w; c += 2) g.fillRect(x + c * n, y + r * n, n, n);
  // 바깥 (손님이 서 있는 길) · 차양
  const [bw, bh] = turned ? [deep, h] : [w, deep]; const b = turned ? g.createLinearGradient(x, 0, x + deep, 0) : g.createLinearGradient(0, y, 0, y + deep); b.addColorStop(0, L.out[0]); b.addColorStop(1, L.out[1]); g.fillStyle = b; g.fillRect(x, y, bw, bh); scenery(g, L.scene, x, y, bw, bh, s, turned, clock);
  const k = s * 0.62; const long = turned ? h : w; for (let i = 0; i * k < long; i++) { g.fillStyle = L.awning[i % 2]; const sway = Math.sin(clock / 900 + i * 0.7) * s * 0.02; if (turned) { g.beginPath(); g.moveTo(x, y + i * k); g.lineTo(x + s * 0.34 + sway, y + i * k); g.arc(x + s * 0.34 + sway, y + (i + 0.5) * k, k / 2, -Math.PI / 2, Math.PI / 2); g.lineTo(x, y + (i + 1) * k); g.fill(); } else { g.beginPath(); g.moveTo(x + i * k, y); g.lineTo(x + i * k, y + s * 0.26 + sway); g.arc(x + (i + 0.5) * k, y + s * 0.26 + sway, k / 2, Math.PI, 0, true); g.lineTo(x + (i + 1) * k, y); g.fill(); } }
  g.restore();
}
/** 손님 앞을 가리는 카운터 (손님을 그린 다음에) */
export function counter(g: G, L: Look, x: number, y: number, w: number, h: number, s: number, deep: number, turned: boolean): void {
  if (turned) { box(g, x + deep - s * 0.6, y, s * 0.62, h, 0, L.trim); box(g, x + deep - s * 0.72, y, s * 0.56, h, 0, L.wall); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x + deep - s * 0.72, y, s * 0.12, h); } else { box(g, x, y + deep - s * 0.35, w, s * 0.42, 0, L.trim); box(g, x, y + deep - s * 0.72, w, s * 0.5, 0, L.wall); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, y + deep - s * 0.72, w, s * 0.12); }
}

/** 주문표 하나: 시킨 음식과 남은 기다림 (q 1 → 0). (x, y) 는 표의 가운데 */
export function ticket(g: G, d: string, got: string, q: number, x: number, y: number, w: number, h: number, hot: boolean, clock: number, vip = false, best = ''): void {
  const jig = q < 0.25 ? Math.sin(clock / 45) * h * 0.02 : 0; const X = x + jig; g.fillStyle = 'rgba(43,25,16,.28)'; round(g, X - w / 2 + 2, y - h / 2 + 3, w, h, h * 0.16); g.fill(); box(g, X - w / 2, y - h / 2, w, h, h * 0.16, hot ? '#fff3bf' : vip ? '#ffe9a8' : '#fffdf7'); if (vip && !hot) { g.strokeStyle = '#e8890c'; g.lineWidth = Math.max(2, h * 0.045); round(g, X - w / 2, y - h / 2, w, h, h * 0.16); g.stroke(); } if (hot) { g.strokeStyle = '#f59f00'; g.lineWidth = Math.max(2, h * 0.05); round(g, X - w / 2, y - h / 2, w, h, h * 0.16); g.stroke(); }
  const n = d.length; const bar = h * 0.15; const area = h - bar - h * 0.12; const s = Math.min(area * 1.04, (w * 0.98) / n); for (let i = 0; i < n; i++) { const ix = X + (i - (n - 1) / 2) * s * 0.96; const iy = y - h / 2 + h * 0.05 + area / 2; g.globalAlpha = got[i] === '1' ? 0.28 : 1; thing(g, d[i], s, ix, iy); g.globalAlpha = 1; if (d[i] === best && got[i] !== '1') text(g, '🔥', ix + s * 0.33, iy - s * 0.28, Math.max(9, s * 0.3), '#fff', '', 0); if (got[i] === '1') { dot(g, ix, iy, s * 0.24, '#2f9e44'); g.strokeStyle = '#fff'; g.lineWidth = s * 0.075; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(ix - s * 0.11, iy); g.lineTo(ix - s * 0.03, iy + s * 0.09); g.lineTo(ix + s * 0.12, iy - s * 0.09); g.stroke(); } }
  if (vip) crown(g, Math.min(h * 0.62, w * 0.5), X - w * 0.36, y - h * 0.5);
  const by = y + h / 2 - bar - h * 0.05; box(g, X - w * 0.44, by, w * 0.88, bar, bar / 2, '#e9dcc6'); box(g, X - w * 0.44, by, Math.max(bar, w * 0.88 * q), bar, bar / 2, q > 0.5 ? '#40c057' : q > 0.25 ? '#fab005' : '#f03e3e');
}
export function guest(g: G, face: string, s: number, x: number, y: number, mood: number, clock: number): void {
  const bob = mood < 0.25 ? Math.abs(Math.sin(clock / 110)) * s * 0.06 : Math.sin(clock / 420) * s * 0.02; box(g, x - s * 0.36, y + s * 0.18 - bob, s * 0.72, s * 0.62, s * 0.26, 'rgba(70,60,90,.82)'); paintFace(g, face, x, y - s * 0.06 - bob, s * 1.12, ''); if (mood < 0.25) text(g, '💢', x + s * 0.5, y - s * 0.46 - bob, s * 0.36, '#fff', '', 0); else if (mood < 0.5) text(g, '💧', x + s * 0.5, y - s * 0.36 - bob, s * 0.28, '#fff', '', 0);
}

// ═══ 조리대 ═══
const steelTop = (g: G, c = '#dfe5ec', d = '#9aa7b5') => { box(g, -0.5, -0.4, 1, 0.94, 0.12, d); box(g, -0.5, -0.46, 1, 0.9, 0.12, c); box(g, -0.44, -0.41, 0.88, 0.1, 0.05, 'rgba(255,255,255,.65)'); };
const woodTop = (g: G, c = '#d9a066', d = '#9c6433') => { box(g, -0.5, -0.4, 1, 0.94, 0.12, d); box(g, -0.5, -0.46, 1, 0.9, 0.12, c); box(g, -0.44, -0.41, 0.88, 0.08, 0.04, 'rgba(255,255,255,.35)'); };
function ring(g: G, x: number, y: number, r: number, q: number, c: string): void { g.lineWidth = r * 0.42; g.lineCap = 'round'; g.strokeStyle = 'rgba(43,25,16,.55)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.strokeStyle = c; g.lineWidth = r * 0.3; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, q)); g.stroke(); }
const SOUP: Record<string, string> = { T: '#e0341f', L: '#d92e17', R: '#f08c2e', O: '#e3bd74' };

export interface Shown { heat: Heat; /** 든 것 */ c: string; /** 다 되면 무엇 */ dish: string; /** 익은 만큼 · 닦은 만큼 0 ~ 1 */ q: number; clock: number; /** 지금 내가 쓸 수 있다 */ glow: boolean; /** 그릇이 몇 개 (개수대) */ dirty?: number; clean?: number; dark?: boolean; busy?: boolean }
/** 조리대 하나. s 는 조리대 한 변(px) */
export function station(g: G, st: Station, s: number, x: number, y: number, o: Shown): void {
  const k = st.id[0]; const t = o.clock;
  if (o.glow) { g.globalAlpha = 0.55 + 0.35 * Math.sin(t / 170); g.fillStyle = '#ffe066'; round(g, x - s * 0.6, y - s * 0.56, s * 1.2, s * 1.18, s * 0.2); g.fill(); g.globalAlpha = 1; }
  if (k === 'b') {
    stamp(g, 'crate', s, x, y, (q) => { box(q, -0.5, -0.34, 1, 0.88, 0.1, '#8a5a2e'); box(q, -0.5, -0.42, 1, 0.86, 0.1, '#c98d50'); box(q, -0.42, -0.35, 0.84, 0.58, 0.07, '#6e4522'); box(q, -0.5, 0.2, 1, 0.24, 0.06, '#e0a868'); });
    thing(g, st.item!, s * 0.8, x, y - s * 0.12); text(g, FOOD[st.item as Food].name, x, y + s * 0.33, Math.max(11, s * 0.21), '#3b2110', '', 0); return;
  }
  if (k === 'j') { stamp(g, 'jug', s, x, y, (q) => { woodTop(q); box(q, -0.3, -0.62, 0.6, 0.84, 0.14, '#8fb8c9'); box(q, -0.27, -0.6, 0.54, 0.8, 0.12, '#eaf7fb'); box(q, -0.27, -0.32, 0.54, 0.52, 0.1, '#f0d7a4'); oval(q, 0, -0.32, 0.27, 0.07, '#fbeccb'); box(q, -0.32, -0.7, 0.64, 0.13, 0.05, '#d9a441'); box(q, -0.2, -0.5, 0.06, 0.56, 0.03, 'rgba(255,255,255,.7)'); box(q, 0.02, 0.1, 0.09, 0.12, 0.02, '#5c6b78'); }); text(g, '식혜', x, y + s * 0.34, Math.max(11, s * 0.21), '#3b2110', '', 0); return; }
  if (k === 's') { stamp(g, 'shelf', s, x, y, (q) => { woodTop(q, '#e8c08a', '#a8733f'); q.strokeStyle = 'rgba(120,70,30,.45)'; q.lineWidth = 0.03; q.setLineDash([0.07, 0.06]); round(q, -0.35, -0.32, 0.7, 0.62, 0.12); q.stroke(); q.setLineDash([]); }); if (o.c) thing(g, o.c, s * 0.86, x, y - s * 0.06); else text(g, '선반', x, y, Math.max(11, s * 0.2), 'rgba(110,62,24,.75)', '', 0); return; }
  if (k === 'x') { stamp(g, 'bin', s, x, y, (q) => { oval(q, 0, 0.42, 0.36, 0.1, 'rgba(40,20,10,.3)'); q.fillStyle = '#2b8a5a'; q.beginPath(); q.moveTo(-0.34, -0.26); q.lineTo(0.34, -0.26); q.lineTo(0.27, 0.44); q.lineTo(-0.27, 0.44); q.closePath(); q.fill(); box(q, -0.4, -0.38, 0.8, 0.15, 0.06, '#37b077'); box(q, -0.1, -0.47, 0.2, 0.1, 0.04, '#2b8a5a'); for (const d of [-0.13, 0, 0.13]) box(q, d - 0.02, -0.14, 0.04, 0.46, 0.02, 'rgba(255,255,255,.25)'); }); text(g, '버리기', x, y + s * 0.16, Math.max(10, s * 0.18), '#fff', 'rgba(20,60,40,.8)', 0.22); return; }
  if (k === 'z') { stamp(g, 'fuse', s, x, y, (q) => { woodTop(q, '#b9c3cf', '#7a8796'); box(q, -0.3, -0.58, 0.6, 0.78, 0.07, '#5c6b78'); box(q, -0.27, -0.55, 0.54, 0.72, 0.06, '#8696a5'); q.fillStyle = '#ffd43b'; q.beginPath(); q.moveTo(0.05, -0.46); q.lineTo(-0.13, -0.14); q.lineTo(-0.01, -0.14); q.lineTo(-0.06, 0.1); q.lineTo(0.14, -0.23); q.lineTo(0.02, -0.23); q.closePath(); q.fill(); }); if (o.dark) { g.globalAlpha = 0.5 + 0.5 * Math.sin(t / 90); dot(g, x + s * 0.2, y - s * 0.44, s * 0.08, '#ff3b3b'); g.globalAlpha = 1; } text(g, '두꺼비집', x, y + s * 0.34, Math.max(9, s * 0.17), '#2b2f36', '', 0); return; }
  if (k === 'k') {
    stamp(g, 'sink', s, x, y, (q) => { steelTop(q); box(q, -0.38, -0.32, 0.76, 0.5, 0.1, '#7f8d9b'); box(q, -0.35, -0.28, 0.7, 0.44, 0.09, '#a9dcf2'); box(q, -0.05, -0.62, 0.1, 0.24, 0.04, '#8b99a7'); box(q, -0.05, -0.62, 0.26, 0.09, 0.04, '#a9b6c2'); });
    const n = Math.min(4, o.dirty ?? 0); for (let i = 0; i < n; i++) { oval(g, x - s * 0.06, y + s * (0.04 - i * 0.1), s * 0.22, s * 0.09, '#8d6b4d'); oval(g, x - s * 0.06, y + s * (0.02 - i * 0.1), s * 0.22, s * 0.085, '#f4e3cd'); oval(g, x - s * 0.06, y + s * (0.03 - i * 0.1), s * 0.13, s * 0.045, '#d9541f'); }
    if (o.busy) { for (let i = 0; i < 7; i++) { const a = t / 260 + i * 1.7; dot(g, x + Math.cos(a) * s * 0.26, y - s * 0.05 + Math.sin(a * 1.3) * s * 0.13, s * (0.05 + (i % 3) * 0.02), 'rgba(255,255,255,.9)'); } ring(g, x + s * 0.34, y - s * 0.4, s * 0.14, o.q, '#4dabf7'); }
    text(g, `그릇 ${o.clean ?? 0}`, x, y + s * 0.33, Math.max(11, s * 0.21), (o.clean ?? 0) < 1 ? '#e03131' : '#25313d', '', 0); return;
  }
  if (k === 'c') {
    stamp(g, 'board', s, x, y, (q) => { woodTop(q, '#b9c3cf', '#7a8796'); box(q, -0.42, -0.36, 0.84, 0.62, 0.08, '#a86f38'); box(q, -0.42, -0.39, 0.84, 0.62, 0.08, '#f0c88e'); q.strokeStyle = 'rgba(160,105,50,.35)'; q.lineWidth = 0.02; for (const v of [-0.2, -0.02, 0.13]) { q.beginPath(); q.moveTo(-0.38, v); q.quadraticCurveTo(0, v + 0.05, 0.38, v); q.stroke(); } });
    if (o.heat === 'ready') thing(g, 'K', s * 0.9, x, y - s * 0.08); else if (o.heat === 'cooking') { const r = o.q; const w = s * 0.62; const h = s * (0.46 - 0.26 * r); box(g, x - w / 2, y - s * 0.08 - h / 2, w, h, s * (0.03 + 0.1 * r), '#1c3f2b'); if (r < 0.8) { box(g, x - w * 0.44, y - s * 0.08 - h * 0.4, w * 0.88, h * 0.62 * (1 - r), s * 0.04, '#fffef8'); box(g, x - w * 0.42, y - s * 0.08 - h * 0.2, w * 0.84, s * 0.045, s * 0.02, '#ffb703'); } if (!o.busy) text(g, '말아요!', x, y - s * 0.46, Math.max(12, s * 0.22), '#ffe066'); ring(g, x + s * 0.36, y - s * 0.38, s * 0.14, o.q, '#8ce99a'); }
    else if (o.c) { if (o.c.includes('k')) thing(g, 'k', s * 0.72, x, y - s * 0.06); if (o.c.includes('r')) thing(g, 'r', s * 0.62, x, y - s * 0.08); }
    text(g, '도마', x, y + s * 0.33, Math.max(10, s * 0.19), '#25313d', '', 0); return;
  }
  if (k === 'v') {
    // 빙수기: 손잡이를 돌리면 얼음이 갈려 내려온다
    stamp(g, 'shaver', s, x, y, (q) => { woodTop(q, '#b9c3cf', '#7a8796'); box(q, -0.3, -0.62, 0.6, 0.2, 0.08, '#1c6fb0'); box(q, -0.3, -0.64, 0.6, 0.17, 0.07, '#339af0'); box(q, -0.33, -0.5, 0.1, 0.72, 0.04, '#1c6fb0'); box(q, 0.23, -0.5, 0.1, 0.72, 0.04, '#1c6fb0'); box(q, -0.36, 0.12, 0.72, 0.12, 0.05, '#1c6fb0'); box(q, -0.12, -0.46, 0.24, 0.12, 0.03, '#a5d8ff'); box(q, -0.24, -0.6, 0.3, 0.04, 0.02, 'rgba(255,255,255,.6)'); }, 1.4);
    const turn = o.busy ? t / 90 : 0.6; const hx = x + Math.cos(turn) * s * 0.2; const hy = y - s * 0.66 + Math.sin(turn) * s * 0.07; g.strokeStyle = '#2b2f36'; g.lineWidth = s * 0.06; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y - s * 0.64); g.lineTo(hx, hy); g.stroke(); dot(g, hx, hy - s * 0.04, s * 0.07, '#e03131');
    if (o.heat === 'ready') thing(g, 'B', s * 0.66, x, y - s * 0.08); else if (o.heat === 'cooking') { const r = o.q; oval(g, x, y + s * 0.12, s * 0.2, s * 0.06, '#d9f1fd'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - s * 0.19, y + s * 0.12); g.quadraticCurveTo(x, y + s * (0.1 - 0.44 * r), x + s * 0.19, y + s * 0.12); g.fill(); if (o.busy) for (let i = 0; i < 7; i++) { const z = (t / 340 + i * 0.29) % 1; dot(g, x + Math.sin(i * 2.3) * s * 0.12, y - s * 0.32 + z * s * 0.36, s * 0.028, '#fff'); } else text(g, '돌려요!', x, y - s * 0.86, Math.max(12, s * 0.22), '#ffe066'); ring(g, x + s * 0.4, y - s * 0.38, s * 0.14, o.q, '#8ce99a'); }
    else if (o.c) { if (o.c.includes('a')) thing(g, 'a', s * 0.46, x, y + s * 0.02); if (o.c.includes('i')) thing(g, 'i', s * 0.4, x, y - s * 0.14); }
    text(g, '빙수기', x, y + s * 0.35, Math.max(10, s * 0.19), '#25313d', '', 0); return;
  }
  // 냄비 · 튀김솥
  const fry = k === 'f'; stamp(g, fry ? 'fryer' : 'stove', s, x, y, (q) => { steelTop(q, fry ? '#d3dae2' : '#59626d', fry ? '#8f9bab' : '#363c44'); if (!fry) { dot(q, 0, -0.05, 0.34, '#23272d'); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; box(q, Math.cos(a) * 0.3 - 0.03, Math.sin(a) * 0.3 - 0.08, 0.06, 0.06, 0.02, '#7a8490'); } } });
  const hot = o.heat === 'cooking' || o.heat === 'ready' || o.heat === 'smoke'; if (hot && !fry) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + t / 900; const f = 0.09 + 0.03 * Math.sin(t / 60 + i * 2); oval(g, x + Math.cos(a) * s * 0.36, y - s * 0.02 + Math.sin(a) * s * 0.2, s * f * 0.6, s * f, i % 2 ? '#4dabf7' : '#74c0fc'); }
  const burnt = o.heat === 'burnt'; const soup = burnt ? '#1b1512' : fry ? (o.c ? '#f2b134' : '#e9b84a') : o.dish ? SOUP[o.dish] : o.c.includes('g') ? '#e2553d' : '#cfe8f5'; const shake = o.heat === 'smoke' ? Math.sin(t / 32) * s * 0.018 : hot ? Math.sin(t / 60) * s * 0.006 : 0; const X = x + shake; const Y = y - s * 0.1;
  if (fry) { box(g, X - s * 0.4, Y - s * 0.28, s * 0.8, s * 0.56, s * 0.08, '#5c6b78'); box(g, X - s * 0.36, Y - s * 0.25, s * 0.72, s * 0.5, s * 0.07, soup); }
  else { for (const d of [-1, 1]) box(g, X + d * s * 0.43 - s * 0.07, Y - s * 0.05, s * 0.14, s * 0.1, s * 0.04, '#2b2f36'); oval(g, X, Y + s * 0.07, s * 0.4, s * 0.31, '#2b2f36'); oval(g, X, Y, s * 0.4, s * 0.29, '#aab6c2'); oval(g, X, Y, s * 0.36, s * 0.25, '#4a525c'); oval(g, X, Y + s * 0.01, s * 0.34, s * 0.23, soup); }
  if (!burnt) {
    const n = [...o.c]; if (!hot) n.forEach((f, i) => thing(g, f, s * 0.42, X + (i - (n.length - 1) / 2) * s * 0.27, Y)); else if (o.dish) { if (fry) thing(g, o.dish, s * 0.62, X, Y + Math.sin(t / 120) * s * 0.015); else pieces(g, o.dish, s, X, Y, t); }
    if (o.heat === 'cooking') for (let i = 0; i < (fry ? 8 : 5); i++) { const q = (t / (fry ? 420 : 640) + i * 0.37) % 1; const a = i * 2.4; g.globalAlpha = 1 - q; dot(g, X + Math.cos(a) * s * 0.24, Y + Math.sin(a) * s * 0.15, s * (0.02 + 0.045 * q), fry ? '#fff3bf' : '#ffd8c9'); } g.globalAlpha = 1;
    if (!o.c && !fry) text(g, '냄비', X, Y, Math.max(10, s * 0.18), 'rgba(40,70,90,.6)', '', 0); if (!o.c && fry) text(g, '튀김솥', X, Y, Math.max(10, s * 0.18), 'rgba(110,70,10,.7)', '', 0);
  } else { for (let i = 0; i < 5; i++) oval(g, X + Math.cos(i * 2.1) * s * 0.17, Y + Math.sin(i * 2.7) * s * 0.1, s * 0.08, s * 0.05, '#3a302a', i); }
  const smoke = burnt ? '#2b2422' : o.heat === 'smoke' ? '#6b625c' : hot ? 'rgba(255,255,255,.8)' : ''; if (smoke) for (let i = 0; i < 3; i++) { const q = (t / 1300 + i / 3) % 1; g.globalAlpha = (1 - q) * (burnt || o.heat === 'smoke' ? 0.75 : 0.4); dot(g, X + Math.sin(q * 5 + i * 2) * s * 0.12, Y - s * (0.2 + q * 0.62), s * (0.08 + q * 0.13), smoke); } g.globalAlpha = 1;
  if (o.heat === 'cooking') ring(g, X + s * 0.36, Y - s * 0.34, s * 0.14, o.q, '#ffd43b'); else if (o.heat === 'ready') { const j = Math.abs(Math.sin(t / 200)) * s * 0.06; box(g, X - s * 0.27, Y - s * 0.62 - j, s * 0.54, s * 0.26, s * 0.1, '#2f9e44'); text(g, '완성!', X, Y - s * 0.485 - j, Math.max(11, s * 0.19), '#fff', '', 0); }
  else if (o.heat === 'smoke') { const z = 1 + 0.12 * Math.sin(t / 70); box(g, X - s * 0.3 * z, Y - s * 0.65, s * 0.6 * z, s * 0.28, s * 0.1, '#e03131'); text(g, '탄다!', X, Y - s * 0.505, Math.max(12, s * 0.21 * z), '#fff', '', 0); } else if (burnt) { if (o.busy) ring(g, X + s * 0.36, Y - s * 0.34, s * 0.14, o.q, '#4dabf7'); else text(g, '박박 닦기', X, Y + s * 0.36, Math.max(11, s * 0.19), '#ffe066'); }
}
/** 끓는 냄비 속 */
function pieces(g: G, dish: string, s: number, x: number, y: number, t: number): void {
  const wob = (i: number) => Math.sin(t / 180 + i * 1.9) * s * 0.012; if (dish === 'O') { for (let i = 0; i < 3; i++) thing(g, 'o', s * 0.34, x + (i - 1) * s * 0.17, y + wob(i), (i - 1) * 0.4); return; } if (dish !== 'T') { g.lineCap = 'round'; for (let i = 0; i < 4; i++) for (const [w, c] of [[0.055, '#d99a2b'], [0.032, '#ffe28a']] as const) { g.strokeStyle = c; g.lineWidth = s * w; g.beginPath(); g.arc(x + (i - 1.5) * s * 0.13, y + wob(i) + s * 0.04, s * 0.09, Math.PI, TAU); g.stroke(); } }
  if (dish === 'R') { oval(g, x + s * 0.11, y - s * 0.05 + wob(2), s * 0.09, s * 0.065, '#fffdf5'); oval(g, x + s * 0.11, y - s * 0.05 + wob(2), s * 0.045, s * 0.035, '#ffb703'); return; }
  for (let i = 0; i < (dish === 'L' ? 3 : 5); i++) { const a = i * 2.5 + 0.4; g.save(); g.translate(x + Math.cos(a) * s * 0.17, y + Math.sin(a) * s * 0.11 + wob(i)); g.rotate(a); box(g, -s * 0.1, -s * 0.028, s * 0.2, s * 0.064, s * 0.03, '#a81f10'); box(g, -s * 0.1, -s * 0.036, s * 0.2, s * 0.054, s * 0.026, '#ff8f66'); g.restore(); }
}

// ═══ 사람과 고양이 ═══
export interface Person { i: number; face: string; acc: string; go: boolean; /** 왼쪽 -1 · 오른쪽 1 */ way: number; h: string; work: boolean; wait: boolean; me: boolean; clock: number }
export function cook(g: G, s: number, x: number, y: number, o: Person): void {
  const [deep, soft] = APRON[o.i % 8]; const t = o.clock / 78; const hop = o.go ? Math.abs(Math.sin(t)) * s * 0.08 : Math.sin(o.clock / 420) * s * 0.012; oval(g, x, y + s * 0.4, s * 0.33, s * 0.11, 'rgba(50,28,14,.32)');
  if (o.me) { const z = 1 + 0.06 * Math.sin(o.clock / 260); g.strokeStyle = '#fff'; g.lineWidth = Math.max(3, s * 0.1); g.beginPath(); g.ellipse(x, y + s * 0.4, s * 0.45 * z, s * 0.17 * z, 0, 0, TAU); g.stroke(); g.strokeStyle = deep; g.lineWidth = Math.max(2, s * 0.05); g.stroke(); }
  const step = o.go ? Math.sin(t) * s * 0.1 : 0; for (const d of [-1, 1]) oval(g, x + d * s * 0.13, y + s * 0.37 - Math.max(0, d * step), s * 0.12, s * 0.08, '#4a3426'); const lean = o.go ? o.way * 0.1 : o.work ? Math.sin(o.clock / 70) * 0.09 : 0; g.save(); g.translate(x, y + s * 0.3 - hop); g.rotate(lean);
  box(g, -s * 0.26, -s * 0.24, s * 0.52, s * 0.36, s * 0.14, deep); box(g, -s * 0.16, -s * 0.18, s * 0.32, s * 0.3, s * 0.07, soft); box(g, -s * 0.09, -s * 0.06, s * 0.18, s * 0.11, s * 0.04, 'rgba(255,255,255,.7)');
  const hy = -s * 0.52; dot(g, 0, hy, s * 0.47, deep); dot(g, 0, hy, s * 0.42, '#fff8ec'); paintFace(g, o.face, 0, hy, s * 0.86, o.acc);
  // 두건
  g.fillStyle = deep; g.beginPath(); g.arc(0, hy, s * 0.47, Math.PI * 1.17, Math.PI * 1.83); g.quadraticCurveTo(0, hy - s * 0.2, -s * 0.41, hy - s * 0.24); g.fill(); for (const d of [-0.2, 0, 0.2]) dot(g, d * s, hy - s * (0.36 - Math.abs(d) * 0.35), s * 0.03, '#fff'); g.restore();
  if (o.h) { const hx = x + (o.go ? o.way * s * 0.12 : 0); const top = y - s * 0.82 - hop * 1.4; for (const d of [-1, 1]) { g.strokeStyle = '#ffe3c9'; g.lineWidth = s * 0.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + d * s * 0.24, y + s * 0.12 - hop); g.quadraticCurveTo(x + d * s * 0.52, y - s * 0.3, hx + d * s * 0.22, top + s * 0.18); g.stroke(); } thing(g, o.h, s * 0.8, hx, top - s * 0.04, Math.sin(o.clock / 90) * (o.go ? 0.09 : 0)); }
  if (o.wait) for (let i = 0; i < 3; i++) dot(g, x + (i - 1) * s * 0.17, y - s * 0.86 - Math.max(0, Math.sin(o.clock / 160 - i * 0.8)) * s * 0.09, s * 0.055, '#fff');
}
/** 도둑고양이. way 는 가는 쪽, run 은 달아나는 중, loot 은 물고 가는 것 */
export function cat(g: G, s: number, x: number, y: number, way: number, run: boolean, loot: string, clock: number): void {
  const t = clock / (run ? 48 : 130); const hop = Math.abs(Math.sin(t)) * s * (run ? 0.12 : 0.03); g.save(); g.translate(x, y - hop); g.scale(way, 1); oval(g, 0, s * 0.42 + hop, s * 0.42, s * 0.09, 'rgba(40,20,10,.3)'); const fur = '#6b6f7d'; const dark = '#4b4e5a';
  g.strokeStyle = fur; g.lineWidth = s * 0.11; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.34, s * 0.12); g.quadraticCurveTo(-s * 0.68, s * 0.02, -s * (0.56 + 0.06 * Math.sin(t)), -s * 0.36); g.stroke();
  for (const [d, k] of [[-0.24, 1], [-0.1, -1], [0.14, -1], [0.28, 1]]) box(g, d * s - s * 0.05 + Math.sin(t) * k * s * 0.07, s * 0.2, s * 0.1, s * 0.22, s * 0.05, dark); oval(g, 0, s * 0.12, s * 0.4, s * 0.2, fur); for (const d of [-0.18, -0.02, 0.12]) box(g, d * s, -s * 0.06, s * 0.05, s * 0.16, s * 0.02, dark);
  for (const d of [0.2, 0.46]) { g.fillStyle = dark; g.beginPath(); g.moveTo((d - 0.09) * s, -s * 0.2); g.lineTo(d * s, -s * 0.46); g.lineTo((d + 0.1) * s, -s * 0.2); g.fill(); } oval(g, s * 0.33, -s * 0.08, s * 0.25, s * 0.21, fur); oval(g, s * 0.38, -s * 0.01, s * 0.13, s * 0.09, '#eceef4');
  // 도둑 눈가리개
  box(g, s * 0.1, -s * 0.18, s * 0.46, s * 0.12, s * 0.06, '#2b2d36'); for (const d of [0.25, 0.44]) { oval(g, d * s, -s * 0.12, s * 0.045, s * 0.045, '#ffe066'); box(g, d * s - s * 0.012, -s * 0.16, s * 0.024, s * 0.08, s * 0.01, '#222'); } dot(g, s * 0.39, -s * 0.03, s * 0.022, '#ff8fab'); g.restore(); if (loot) thing(g, loot, s * 0.6, x + way * s * 0.62, y + s * 0.05 - hop);
}
/** 바닷가 도둑 갈매기 (고양이 대신) */
export function gull(g: G, s: number, x: number, y: number, way: number, run: boolean, loot: string, clock: number): void {
  const flap = Math.sin(clock / (run ? 55 : 120)); const up = s * (run ? 0.5 : 0.16) + flap * s * 0.05; oval(g, x, y + s * 0.42, s * 0.3, s * 0.08, 'rgba(20,40,60,.28)'); g.save(); g.translate(x, y - up); g.scale(way, 1);
  g.fillStyle = '#868e96'; g.beginPath(); g.moveTo(-s * 0.3, 0); g.lineTo(-s * 0.56, s * 0.02); g.lineTo(-s * 0.52, s * 0.14); g.closePath(); g.fill(); oval(g, 0, s * 0.05, s * 0.36, s * 0.22, '#dee2e6'); oval(g, 0.02 * s, s * 0.02, s * 0.33, s * 0.19, '#fff'); for (const d of [-0.05, 0.1]) { g.strokeStyle = '#f59f00'; g.lineWidth = s * 0.045; g.beginPath(); g.moveTo(d * s, s * 0.22); g.lineTo(d * s, s * (run ? 0.32 : 0.46)); g.stroke(); }
  oval(g, s * 0.29, -s * 0.16, s * 0.19, s * 0.18, '#fff'); g.fillStyle = '#f59f00'; g.beginPath(); g.moveTo(s * 0.44, -s * 0.2); g.lineTo(s * 0.72, -s * 0.12); g.lineTo(s * 0.44, -s * 0.06); g.fill(); dot(g, s * 0.62, -s * 0.12, s * 0.03, '#e03131'); box(g, s * 0.16, -s * 0.25, s * 0.3, s * 0.1, s * 0.05, '#2b2d36'); dot(g, s * 0.36, -s * 0.2, s * 0.032, '#ffe066');
  g.save(); g.translate(-s * 0.04, -s * 0.04); g.rotate(-0.3 - flap * (run ? 0.8 : 0.25)); oval(g, -s * 0.2, 0, s * 0.32, s * 0.12, '#adb5bd'); oval(g, -s * 0.4, s * 0.02, s * 0.12, s * 0.07, '#495057'); g.restore(); g.restore(); if (loot) thing(g, loot, s * 0.6, x + way * s * 0.62, y - up + s * 0.12);
}
/** 정전: 어두운 막에 불빛 구멍을 낸다 */
let veil: HTMLCanvasElement | null = null;
export function night(g: G, w: number, h: number, dark: number, lights: [number, number, number][]): void {
  if (typeof document === 'undefined') return; veil ??= document.createElement('canvas'); const k = 0.5; const W = Math.ceil(w * k); const H = Math.ceil(h * k); if (veil.width !== W || veil.height !== H) { veil.width = W; veil.height = H; } const q = veil.getContext('2d'); if (!q) return; q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H); q.fillStyle = `rgba(12,8,30,${0.86 * dark})`; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of lights) { const b = q.createRadialGradient(x * k, y * k, 0, x * k, y * k, r * k); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(0.55, 'rgba(0,0,0,.8)'); b.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = b; q.beginPath(); q.arc(x * k, y * k, r * k, 0, TAU); q.fill(); } g.drawImage(veil, 0, 0, w, h);
}
