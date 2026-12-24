// 🛒 장보기 카트 그림: 새벽시장 하늘과 길 · 좌판 · 장바구니 수레. 모두 코드로 처음부터 그린다 (그림 파일 없음).
import type { Oil } from '../../engine/kart/bot';
import { BOX_AT, hash } from '../../engine/kart/bot';
import { placeAt, spotAt, wrapA, type Track } from '../../engine/kart/track';
import { NEAR, depthOf, face, sideOf, sxOf, syOf, type Eye, type G, type P3 } from './view3d';

const TAU = Math.PI * 2; const FONT = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const C = { road: '#6d6880', road2: '#66617a', curb: ['#fff4dc', '#ef6f53'], grass: ['#9ad17b', '#8dc76f'], field: '#79b862', dash: 'rgba(255,244,220,.5)' };
/** 카트 색: 사람은 제 색, NPC 는 순서대로 */
export const NPC_COLORS = ['#4dabf7', '#ff8787', '#69db7c', '#da77f2', '#ffa94d', '#38d9a9', '#f783ac', '#a9e34b'];
/** 이만큼 앞까지 그린다 */
const FAR = 150;

// ═══ 미리 그려 둔 그림 (좌판 · 나무 · 얼굴) ═══
const made = new Map<string, HTMLCanvasElement>();
function pic(key: string, w: number, h: number, draw: (g: G) => void): HTMLCanvasElement { let c = made.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (g) draw(g); made.set(key, c); } return c; }
const blob = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const faceOf = (emoji: string) => pic(`f:${emoji}`, 128, 128, (g) => { g.font = `100px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 70); });

interface Prop { x: number; y: number; w: number; h: number; pic: () => HTMLCanvasElement }
const STALLS: [string, string, string[]][] = [['#e8590c', '#fff4e6', ['#ff922b', '#ffa94d', '#fd7e14']], ['#1c7ed6', '#e7f5ff', ['#a5d8ff', '#ced4da', '#74c0fc']], ['#2f9e44', '#ebfbee', ['#69db7c', '#c0eb75', '#37b24d']], ['#d6336c', '#fff0f6', ['#fa5252', '#ff8787', '#e03131']]];
/** 좌판: 줄무늬 차양 아래 과일 상자 */
const stall = (i: number) => pic(`s${i}`, 320, 256, (g) => {
  const [a, b, fruit] = STALLS[i]; g.fillStyle = '#7a5230'; g.fillRect(34, 60, 12, 190); g.fillRect(274, 60, 12, 190); g.fillStyle = '#5b3a20'; g.fillRect(24, 170, 272, 82); g.fillStyle = '#8a5f38'; g.fillRect(24, 170, 272, 14); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(46, 76, 228, 94);
  for (let q = 0; q < 3; q++) { g.fillStyle = '#c99a62'; g.fillRect(34 + q * 88, 146, 76, 28); for (let k = 0; k < 9; k++) blob(g, 44 + q * 88 + (k % 5) * 14 + (k > 4 ? 7 : 0), 146 - (k > 4 ? 12 : 2), 9.5, fruit[(q + k) % 3]); }
  for (let q = 0; q < 8; q++) { g.fillStyle = q % 2 ? b : a; g.beginPath(); const x0 = 12 + q * 37; g.moveTo(30 + q * 32.5, 14); g.lineTo(30 + (q + 1) * 32.5, 14); g.lineTo(x0 + 37, 74); g.arc(x0 + 18.5, 74, 18.5, 0, Math.PI); g.closePath(); g.fill(); } g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(12, 66, 296, 6);
});
const tree = (i: number) => pic(`t${i}`, 200, 256, (g) => { g.fillStyle = '#7a5230'; g.fillRect(88, 150, 24, 104); const [d, l] = [['#2f8f4e', '#51b56a'], ['#5c9e31', '#86c64f'], ['#e8879f', '#ffb3c6']][i]; for (const [x, y, r] of [[60, 120, 48], [140, 120, 48], [100, 70, 60], [100, 130, 50]]) blob(g, x, y, r, d); for (const [x, y, r] of [[52, 104, 30], [128, 100, 30], [88, 52, 38]]) blob(g, x, y, r, l); });
const lamp = () => pic('lamp', 96, 320, (g) => { g.fillStyle = '#4a4458'; g.fillRect(43, 60, 10, 258); g.fillRect(32, 304, 32, 14); const q = g.createRadialGradient(48, 44, 6, 48, 44, 46); q.addColorStop(0, 'rgba(255,236,170,.9)'); q.addColorStop(1, 'rgba(255,236,170,0)'); g.fillStyle = q; g.fillRect(0, 0, 96, 92); g.fillStyle = '#ffe9a8'; g.beginPath(); g.ellipse(48, 44, 20, 26, 0, 0, TAU); g.fill(); g.strokeStyle = '#d9480f'; g.lineWidth = 4; for (const y of [30, 44, 58]) { g.beginPath(); g.moveTo(30, y); g.lineTo(66, y); g.stroke(); } });
const crates = () => pic('crate', 200, 150, (g) => { const box = (x: number, y: number) => { g.fillStyle = '#d9a566'; g.fillRect(x, y, 84, 66); g.strokeStyle = '#8a5f38'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, 78, 60); g.beginPath(); g.moveTo(x + 6, y + 6); g.lineTo(x + 78, y + 60); g.stroke(); }; box(10, 82); box(104, 82); box(56, 14); });
const basket = () => pic('basket', 128, 128, (g) => {
  g.strokeStyle = '#b5762f'; g.lineWidth = 9; g.beginPath(); g.arc(64, 62, 40, Math.PI, TAU); g.stroke(); blob(g, 42, 58, 15, '#ff8787'); blob(g, 66, 52, 17, '#ffd43b'); blob(g, 88, 60, 14, '#8ce99a'); g.fillStyle = '#e8a04a'; g.beginPath(); g.moveTo(12, 62); g.lineTo(116, 62); g.lineTo(100, 116); g.lineTo(28, 116); g.closePath(); g.fill();
  g.strokeStyle = '#b5762f'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(17 + i * 4, 76 + i * 14); g.lineTo(111 - i * 4, 76 + i * 14); g.stroke(); } for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(26 + i * 19, 62); g.lineTo(36 + i * 14, 116); g.stroke(); } g.fillStyle = '#ffd28a'; g.fillRect(10, 58, 108, 9);
});

const props = new Map<string, Prop[]>();
/** 길가에 놓인 것들. 자리는 길마다 늘 같다 */
function propsOf(t: Track): Prop[] {
  let l = props.get(t.id); if (l) return l; l = []; const put = (s: number, d: number, w: number, h: number, p: () => HTMLCanvasElement) => { const q = placeAt(t, s, d); // 굽이 안쪽에서 다른 길 위에 서지 않게
    for (let i = 0; i < t.n; i += 2) if (Math.hypot(q.x - t.xs[i], q.y - t.ys[i]) < t.half + t.edge + 0.8 + w * 0.3) return; l!.push({ x: q.x, y: q.y, w, h, pic: p }); };
  const out = t.half + t.edge;
  for (let s = 0, i = 0; s < t.len; s += 7.5, i++) for (const e of [-1, 1]) {
    const r = hash(i, e + 3, 11); const z = s / t.len; const shop = z < 0.17 || z > 0.86 || (z > 0.42 && z < 0.6);
    if (i % 4 === 0) put(s + 3, e * (out + 1.2), 1.7, 5.6, lamp); if (shop && r < 0.72) { const k = Math.floor(hash(i, e, 5) * 4); put(s, e * (out + 3.2), 6.4, 5.1, () => stall(k)); } else if (r < 0.8) { const k = hash(i, e, 6) < 0.2 ? 2 : hash(i, e, 7) < 0.5 ? 0 : 1; put(s, e * (out + 2.6 + r * 5), 5 + r * 2.4, 6.4 + r * 3, () => tree(k)); } else if (r < 0.92) put(s, e * (out + 1.6), 2.6, 1.95, crates);
  }
  props.set(t.id, l); return l;
}

// ═══ 하늘과 바닥 ═══
export function drawSky(g: G, e: Eye, dir: number): void {
  const c = g.createLinearGradient(0, 0, 0, e.hy); c.addColorStop(0, '#5f8fd6'); c.addColorStop(0.55, '#a9cdef'); c.addColorStop(1, '#ffe3bd'); g.fillStyle = c; g.fillRect(-20, -20, e.w + 40, e.hy + 24);
  // 먼 것은 고개를 돌릴 때만 옆으로 흐른다
  const at = (a: number) => e.cx - Math.tan(Math.max(-1.35, Math.min(1.35, wrapA(a - dir)))) * e.f; const seen = (a: number) => Math.abs(wrapA(a - dir)) < 1.25;
  if (seen(0.35)) { const x = at(0.35); const y = e.hy - e.f * 0.2; const q = g.createRadialGradient(x, y, 4, x, y, e.f * 0.3); q.addColorStop(0, 'rgba(255,246,214,.95)'); q.addColorStop(0.24, 'rgba(255,232,170,.6)'); q.addColorStop(1, 'rgba(255,232,170,0)'); g.fillStyle = q; g.fillRect(x - e.f * 0.3, y - e.f * 0.3, e.f * 0.6, e.f * 0.6); blob(g, x, y, e.f * 0.055, '#fff8e1'); }
  for (let i = 0; i < 9; i++) { const a = -Math.PI + (i / 9) * TAU + 0.3; if (!seen(a)) continue; const x = at(a); const y = e.hy - e.f * (0.24 + hash(i, 3) * 0.22); const r = e.f * (0.028 + hash(i, 4) * 0.02); g.globalAlpha = 0.75; for (const [u, v, k] of [[-1.5, 0.2, 0.8], [0, 0, 1.2], [1.4, 0.25, 0.85]]) blob(g, x + u * r, y + v * r, r * k, '#fff'); g.globalAlpha = 1; }
  for (const [n, h, col, sd] of [[22, 0.1, '#9db7d6', 1], [30, 0.055, '#7fa38f', 2]] as [number, number, string, number][]) { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = -Math.PI + (i / n) * TAU; if (!seen(a)) continue; const x = at(a); const r = e.f * h * (0.7 + hash(i, sd) * 0.9); g.beginPath(); g.ellipse(x, e.hy + 1, r * 3, r, 0, Math.PI, TAU); g.fill(); } }
}
/** 길을 따라 놓인 네모 한 장 (s0~s1, d0~d1). 이음매가 안 보이게 앞뒤로 조금 겹친다 */
function tile(g: G, e: Eye, t: Track, s0: number, s1: number, d0: number, d1: number, c: string, z = 0): void {
  const a = placeAt(t, s0 - 0.12, d0); const b = placeAt(t, s0 - 0.12, d1); const p = placeAt(t, s1 + 0.12, d1); const q = placeAt(t, s1 + 0.12, d0); face(g, e, [[a.x, a.y, z], [b.x, b.y, z], [p.x, p.y, z], [q.x, q.y, z]], c);
}
export function drawGround(g: G, e: Eye, t: Track, clock: number, items: boolean, oils: Oil[]): void {
  const c = g.createLinearGradient(0, e.hy, 0, e.h); c.addColorStop(0, '#a4c79a'); c.addColorStop(0.12, C.field); c.addColorStop(1, '#6aa955'); g.fillStyle = c; g.fillRect(-20, e.hy, e.w + 40, e.h - e.hy + 20);
  const L = 4; const n = Math.round(t.len / L); const q = t.len / n; const list: { i: number; s: number; far: number }[] = [];
  for (let i = 0; i < n; i++) { const p = spotAt(t, (i + 0.5) * q); const f = depthOf(e, p.x, p.y); const w = Math.abs(sideOf(e, p.x, p.y)); if (f < -8 || f > FAR || w > (Math.max(0, f) * e.w) / e.f / 2 + 18) continue; list.push({ i, s: i * q, far: f }); }
  const H = t.half; const E = t.half + t.edge;
  for (const x of list) tile(g, e, t, x.s, x.s + q, -E, E, C.grass[x.i % 2]);
  for (const x of list) { const m = x.far < 60 ? 2 : 1; for (let k = 0; k < m; k++) for (const u of [-1, 1]) tile(g, e, t, x.s + (k * q) / m, x.s + ((k + 1) * q) / m, u * (H - 0.05), u * (H + 0.6), C.curb[(x.i * m + k) % 2]); }
  for (const x of list) tile(g, e, t, x.s, x.s + q, -H, H, x.i % 2 ? C.road : C.road2);
  for (const x of list) if (x.far < 90 && x.i % 2 === 0) for (const u of [-1.85, 1.85]) tile(g, e, t, x.s, x.s + q * 0.7, u - 0.09, u + 0.09, C.dash);
  // 출발선: 바둑판
  const st = spotAt(t, 0); if (depthOf(e, st.x, st.y) < 80 && depthOf(e, st.x, st.y) > -6) for (let r = 0; r < 2; r++) for (let k = 0; k < 10; k++) tile(g, e, t, r * 0.9 - 0.9 + 0.12, r * 0.9 - 0.12, -H + (k * H) / 5, -H + ((k + 1) * H) / 5, (r + k) % 2 ? '#fff' : '#2b2a33');
  if (items) for (const b of t.boxes) { const p = spotAt(t, b * t.len); if (depthOf(e, p.x, p.y) < 70) tile(g, e, t, b * t.len - 0.5, b * t.len + 0.5, -H, H, 'rgba(255,224,102,.22)'); }
  for (const o of oils) puddle(g, e, t, o, clock);
}
function puddle(g: G, e: Eye, t: Track, o: Oil, clock: number): void {
  const p = placeAt(t, o.S, o.d); const f = depthOf(e, p.x, p.y); if (f < NEAR || f > 90) return; const ring = (r: number, dx = 0) => Array.from({ length: 14 }, (_, i): P3 => { const a = (i / 14) * TAU; const k = r * (0.85 + 0.25 * hash(o.id, i)); return [p.x + dx + Math.cos(a) * k, p.y + Math.sin(a) * k, 0.01]; });
  face(g, e, ring(1.45), '#8a5a12'); face(g, e, ring(1.2), '#d9951f'); face(g, e, ring(0.55 + 0.05 * Math.sin(clock / 300), 0.25), 'rgba(255,240,190,.55)');
}
/** 바닥의 그림자 */
function shadow(g: G, e: Eye, x: number, y: number, a: number, k: number): void { const c = Math.cos(a); const s = Math.sin(a); face(g, e, Array.from({ length: 10 }, (_, i): P3 => { const q = (i / 10) * TAU; const u = Math.cos(q) * 1.35 * k; const v = Math.sin(q) * 0.95 * k; return [x + u * c - v * s, y + u * s + v * c, 0.01]; }), 'rgba(30,25,45,.28)'); }

// ═══ 서 있는 것들: 먼 것부터 ═══
export interface Look {
  seat: string; name: string; face: string; color: string; me: boolean;
  x: number; y: number; /** 보는 쪽 · 방향을 튼 정도 (−1~1) */ a: number; steer: number;
  slide: number; boost: boolean; /** 빙글 도는 각 (0 이면 안 돎) */ spin: number; safe: boolean; v: number; /** 모은 불꽃 0 · 1 · 2 */ charge: number; place: number;
}
const board = (g: G, e: Eye, c: HTMLCanvasElement, x: number, y: number, z: number, w: number, h: number, f: number) => { const k = e.f / f; const X = sxOf(e, sideOf(e, x, y), f); if (X + w * k < 0 || X - w * k > e.w) return; g.drawImage(c, X - (w * k) / 2, syOf(e, z + h, f), w * k, h * k); };

export function drawStanding(g: G, e: Eye, t: Track, karts: Look[], clock: number, items: boolean, taken: (row: number, i: number) => number, full: boolean): void {
  const list: { f: number; draw: () => void }[] = [];
  for (const p of propsOf(t)) { const f = depthOf(e, p.x, p.y); if (f > NEAR + 0.6 && f < FAR) list.push({ f, draw: () => board(g, e, p.pic(), p.x, p.y, 0, p.w, p.h, f) }); }
  // 울타리: 낮은 말뚝과 새끼줄
  const E = t.half + t.edge; const q = t.len / Math.round(t.len / 4); for (let s = 0; s < t.len - 0.1; s += q) for (const u of [-1, 1]) {
    const a = placeAt(t, s, u * E); const f = depthOf(e, a.x, a.y); if (f < -3 || f > 75) continue; const b = placeAt(t, s + q, u * E); const fb = depthOf(e, b.x, b.y); if (Math.min(Math.abs(sideOf(e, a.x, a.y)) - Math.abs(f) * 1.6, Math.abs(sideOf(e, b.x, b.y)) - Math.abs(fb) * 1.6) > 6) continue;
    list.push({ f: (f + fb) / 2, draw: () => { face(g, e, [[a.x, a.y, 0.46], [b.x, b.y, 0.46], [b.x, b.y, 0.62], [a.x, a.y, 0.62]], '#f1dcb0'); if (f > NEAR) { const k = e.f / f; g.fillStyle = '#a5713d'; g.fillRect(sxOf(e, sideOf(e, a.x, a.y), f) - 0.09 * k, syOf(e, 0.85, f), 0.18 * k, 0.85 * k); } } });
  }
  // 출발 문
  { const l = placeAt(t, 0, E); const r = placeAt(t, 0, -E); const m = spotAt(t, 0); const f = depthOf(e, m.x, m.y); if (f > 1.5 && f < FAR) list.push({ f, draw: () => gate(g, e, l, r) }); }
  if (items) t.boxes.forEach((b, row) => BOX_AT.forEach((d, i) => { const p = placeAt(t, b * t.len, d); const f = depthOf(e, p.x, p.y); if (f < NEAR + 0.6 || f > 95) return; const gone = clock - taken(row, i); const k = gone < 260 ? 1 + gone / 260 : gone < 2_600 ? 0 : 1; if (k) list.push({ f, draw: () => { if (k > 1) g.globalAlpha = 2 - k; const z = 0.25 + (full ? 0.12 * Math.sin(clock / 320 + i * 1.4) : 0); board(g, e, basket(), p.x, p.y, z, 1.75 * k, 1.75 * k, f); g.globalAlpha = 1; } }); }));
  for (const k of karts) { const f = depthOf(e, k.x, k.y); if (f > (k.me ? NEAR + 0.4 : 3) && f < FAR) list.push({ f, draw: () => drawKart(g, e, k, clock, f, full) }); }
  list.sort((a, b) => b.f - a.f); for (const x of list) x.draw();
}
function gate(g: G, e: Eye, l: { x: number; y: number }, r: { x: number; y: number }): void {
  for (const p of [l, r]) { const f = depthOf(e, p.x, p.y); if (f < NEAR) continue; const k = e.f / f; g.fillStyle = '#c2410c'; g.fillRect(sxOf(e, sideOf(e, p.x, p.y), f) - 0.22 * k, syOf(e, 6.6, f), 0.44 * k, 6.6 * k); }
  face(g, e, [[l.x, l.y, 5.1], [r.x, r.y, 5.1], [r.x, r.y, 6.7], [l.x, l.y, 6.7]], '#fff4dc', '#c2410c', 3); const fl = depthOf(e, l.x, l.y); const fr = depthOf(e, r.x, r.y); if (fl < NEAR || fr < NEAR) return;
  const x0 = sxOf(e, sideOf(e, l.x, l.y), fl); const x1 = sxOf(e, sideOf(e, r.x, r.y), fr); const f = (fl + fr) / 2; const size = (e.f / f) * 1.05; if (size < 6) return; const across = (x1 - x0) / ((e.f / f) * 20); g.save(); g.translate((x0 + x1) / 2, syOf(e, 5.9, f)); g.scale(Math.max(0.15, Math.min(1, Math.abs(across))), 1); g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c2410c'; g.fillText('🥬 새벽시장 🐟', 0, 0); g.restore();
}

/** 장바구니 수레 한 대. 면을 먼 것부터 칠해서 어느 쪽에서 봐도 맞는다 */
function drawKart(g: G, e: Eye, k: Look, clock: number, far: number, full: boolean): void {
  const Z = 1.18; const a = k.a + k.spin; const c = Math.cos(a); const s = Math.sin(a); const lean = k.slide * 0.1 + k.steer * 0.04; const hop = full && k.v > 3 ? Math.sin(clock / 42) * 0.018 : 0;
  // lx 오른쪽 · ly 앞 · lz 위
  const P = (lx: number, ly: number, lz: number): P3 => { const x = lx * Z + lz * lean * Z; const y = ly * Z; return [k.x + c * y + s * x, k.y + s * y - c * x, lz * Z + hop]; };
  shadow(g, e, k.x, k.y, a, Z * 0.86); const px = e.f / far; const small = px < 9; const jobs: { f: number; draw: () => void }[] = [];
  const F = (pts: P3[], color: string, line?: string) => jobs.push({ f: pts.reduce((v, p) => v + depthOf(e, p[0], p[1]), 0) / pts.length, draw: () => face(g, e, pts, color, line, Math.max(0.6, px * 0.028)) });
  const dark = shade(k.color, -0.34); const mid = shade(k.color, -0.12); const light = shade(k.color, 0.35);
  // 바퀴
  for (const [wx, wy] of [[-0.6, -0.62], [0.6, -0.62], [-0.56, 0.72], [0.56, 0.72]]) {
    const turn = wy > 0 ? -k.steer * 0.35 : 0; const tc = Math.cos(turn); const ts = Math.sin(turn); const R = wy > 0 ? 0.24 : 0.3; const disc = (o: number, r: number) => Array.from({ length: 9 }, (_, i): P3 => { const q = (i / 9) * TAU; const v = Math.cos(q) * r; return P(wx + o * tc + v * ts, wy + v * tc - o * ts, R + Math.sin(q) * r); });
    const w = 0.13; const out = Math.sign(wx) * w;
    // 바닥에 닿는 둘레를 빙 둘러 칠하고, 바깥 면을 붙인다
    if (far < 26) { const p = disc(-w, R); const q = disc(w, R); for (let i = 0; i < 9; i++) { const j = (i + 1) % 9; F([p[i], p[j], q[j], q[i]], i % 2 ? '#1f1c27' : '#2a2733'); } }
    else F([P(wx - w, wy - R * 0.8, 0.02), P(wx + w, wy - R * 0.8, 0.02), P(wx + w, wy - R * 0.8, R * 1.9), P(wx - w, wy - R * 0.8, R * 1.9)], '#1f1c27');
    F(disc(out, R), '#2d2a36'); if (!small) { const h = P(wx + out * 1.05, wy, R); jobs.push({ f: depthOf(e, h[0], h[1]) - 0.02, draw: () => face(g, e, disc(out * 1.05, R * 0.52), '#e9ecef') }); }
  }
  // 밑판
  const slab = (x: number, y0: number, y1: number, z0: number, z1: number, col: string, top: string) => { F([P(-x, y0, z0), P(x, y0, z0), P(x, y0, z1), P(-x, y0, z1)], col); F([P(-x, y1, z0), P(x, y1, z0), P(x, y1, z1), P(-x, y1, z1)], col); F([P(-x, y0, z0), P(-x, y1, z0), P(-x, y1, z1), P(-x, y0, z1)], col); F([P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)], col); F([P(-x, y0, z1), P(x, y0, z1), P(x, y1, z1), P(-x, y1, z1)], top); };
  slab(0.44, -0.78, 0.95, 0.24, 0.4, '#5c5868', '#868e96');
  // 바구니: 위가 넓은 네 벽. 살이 보이게 줄을 긋는다
  const B = { x0: 0.42, x1: 0.62, b0: -0.62, b1: -0.8, f0: 0.72, f1: 1, z0: 0.48, z1: 1.06 };
  const wall = (q: [P3, P3, P3, P3], col: string) => { const [a0, b0, b1, a1] = q; const mix = (u: P3, v: P3, m: number): P3 => [u[0] + (v[0] - u[0]) * m, u[1] + (v[1] - u[1]) * m, u[2] + (v[2] - u[2]) * m]; jobs.push({ f: q.reduce((v, p) => v + depthOf(e, p[0], p[1]), 0) / 4, draw: () => { face(g, e, q, col); if (small) return; const lw = Math.max(0.7, px * 0.035); g.lineCap = 'round'; for (let i = 1; i < 6; i++) face(g, e, [mix(a0, b0, i / 6), mix(a1, b1, i / 6)], null, light, lw); for (const m of [0.33, 0.66]) face(g, e, [mix(a0, a1, m), mix(b0, b1, m)], null, light, lw); face(g, e, [a1, b1], null, '#ffffff', lw * 2.1); } }); };
  wall([P(-B.x0, B.b0, B.z0), P(B.x0, B.b0, B.z0), P(B.x1, B.b1, B.z1), P(-B.x1, B.b1, B.z1)], mid); wall([P(-B.x0, B.f0, B.z0), P(B.x0, B.f0, B.z0), P(B.x1, B.f1, B.z1), P(-B.x1, B.f1, B.z1)], mid);
  wall([P(-B.x0, B.b0, B.z0), P(-B.x0, B.f0, B.z0), P(-B.x1, B.f1, B.z1), P(-B.x1, B.b1, B.z1)], dark); wall([P(B.x0, B.b0, B.z0), P(B.x0, B.f0, B.z0), P(B.x1, B.f1, B.z1), P(B.x1, B.b1, B.z1)], dark);
  // 바구니 안의 대파와 바게트 · 운전하는 얼굴
  if (!small) { const stick = (lx: number, ly: number, h: number, w: number, col: string, top: string) => { const p = P(lx, ly, 0.9); const q = P(lx * 1.25, ly + 0.12, 0.9 + h); jobs.push({ f: depthOf(e, p[0], p[1]), draw: () => { face(g, e, [p, q], null, col, w * px); const m: P3 = [p[0] + (q[0] - p[0]) * 0.62, p[1] + (q[1] - p[1]) * 0.62, p[2] + (q[2] - p[2]) * 0.62]; face(g, e, [m, q], null, top, w * px * 1.15); } }); }; stick(0.4, 0.7, 0.75, 0.1, '#f1f3f5', '#51cf66'); stick(-0.4, 0.62, 0.5, 0.17, '#e8a04a', '#d9822b'); }
  { const p = P(0, 0.12, 0); const f = depthOf(e, p[0], p[1]); jobs.push({ f, draw: () => { const kk = e.f / f; const X = sxOf(e, sideOf(e, p[0], p[1]), f) + lean * 1.4 * kk; const y = syOf(e, 1.55 * Z + hop, f); g.fillStyle = k.color; g.beginPath(); g.ellipse(X, y + 0.62 * kk, 0.42 * kk, 0.4 * kk, 0, 0, TAU); g.fill(); g.save(); g.translate(X, y); g.rotate(-k.steer * 0.12 + k.spin * 0.12); g.drawImage(faceOf(k.face), -0.54 * kk, -0.54 * kk, 1.08 * kk, 1.08 * kk); g.restore(); } }); }
  // 손잡이 · 사이다 두 병
  for (const u of [-1, 1]) { const p = P(u * 0.56, -0.8, 1.02); const q = P(u * 0.56, -1.06, 1.36); jobs.push({ f: depthOf(e, p[0], p[1]) - 0.05, draw: () => face(g, e, [p, q], null, '#ced4da', Math.max(1, px * 0.07)) }); const b0 = P(u * 0.24, -0.98, 0.36); const b1 = P(u * 0.24, -0.86, 0.86); jobs.push({ f: depthOf(e, b0[0], b0[1]) - 0.1, draw: () => { g.lineCap = 'round'; face(g, e, [b0, b1], null, '#2b8a3e', Math.max(1.2, px * 0.2)); if (!small) face(g, e, [b0, b1], null, '#69db7c', Math.max(1, px * 0.07)); } }); }
  { const p = P(-0.62, -1.06, 1.36); const q = P(0.62, -1.06, 1.36); jobs.push({ f: depthOf(e, p[0], p[1]) - 0.12, draw: () => { g.lineCap = 'round'; face(g, e, [p, q], null, dark, Math.max(1.5, px * 0.15)); face(g, e, [p, q], null, k.color, Math.max(1, px * 0.09)); } }); }
  jobs.sort((x, y) => y.f - x.f); for (const j of jobs) j.draw();
  // 빨라질 때 병에서 뿜는 거품 · 미끄럼 불꽃
  if (k.boost && !small) for (const u of [-1, 1]) for (let i = 0; i < (full ? 6 : 3); i++) { const q = ((clock / 260 + i / 6 + u * 0.1) % 1 + 1) % 1; const p = P(u * (0.24 + q * 0.16), -1 - q * 1.5, 0.34 + q * 0.25); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { g.globalAlpha = 0.9 * (1 - q); blob(g, sxOf(e, sideOf(e, p[0], p[1]), f), syOf(e, p[2], f), (e.f / f) * (0.1 + q * 0.2), i % 2 ? '#e7fbff' : '#a5f3fc'); g.globalAlpha = 1; } }
  if (k.slide && !small) for (const u of [-1, 1]) { const p = P(u * 0.62, -0.95, 0.12); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { const kk = e.f / f; const x = sxOf(e, sideOf(e, p[0], p[1]), f); const y = syOf(e, p[2], f); const col = ['#f1f3f5', '#74c0fc', '#ff922b'][k.charge]; for (let i = 0; i < 5; i++) { const q = (clock / 190 + i / 5) % 1; g.globalAlpha = 0.85 * (1 - q); blob(g, x + (u * q * 0.5 - k.slide * q * 0.7) * kk, y - (q * 0.45 + 0.05 * (i % 2)) * kk, kk * (k.charge ? 0.2 : 0.17) * (1 - q * 0.4), col); } g.globalAlpha = 1; } }
  if (k.safe && !k.spin && !small) { const X = sxOf(e, sideOf(e, k.x, k.y), far); g.strokeStyle = `rgba(255,255,255,${0.35 + 0.2 * Math.sin(clock / 120)})`; g.lineWidth = Math.max(1, px * 0.06); g.beginPath(); g.ellipse(X, syOf(e, 0.95, far), 1.25 * px, 1.2 * px, 0, 0, TAU); g.stroke(); }
  // 이름표
  if (!k.me && far < 60) { const X = sxOf(e, sideOf(e, k.x, k.y), far); const z = Math.max(11, Math.min(17, px * 0.5)); const y = syOf(e, 3.0, far) - z * 0.4; g.font = `800 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.min(150, g.measureText(k.name).width) + z; g.globalAlpha = Math.min(1, (60 - far) / 12); g.fillStyle = 'rgba(25,22,38,.72)'; round(g, X - w / 2, y - z * 0.72, w, z * 1.44, z * 0.72); g.fill(); g.fillStyle = '#fff'; g.fillText(k.name, X, y + 0.5, 150); g.globalAlpha = 1; }
}
export function round(g: G, x: number, y: number, w: number, h: number, r: number): void { const q = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + q, y); g.arcTo(x + w, y, x + w, y + h, q); g.arcTo(x + w, y + h, x, y + h, q); g.arcTo(x, y + h, x, y, q); g.arcTo(x, y, x + w, y, q); g.closePath(); }
const shades = new Map<string, string>();
function shade(hex: string, k: number): string {
  const id = hex + k; let c = shades.get(id); if (c) return c; const m = /^#?([0-9a-f]{6})/i.exec(hex); const n = parseInt(m?.[1] ?? '4dabf7', 16); const f = (v: number) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  c = `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; shades.set(id, c); return c;
}

/** 작은 지도: 길과 모두의 점 */
export function drawMap(g: G, t: Track, x: number, y: number, w: number, h: number, dots: { x: number; y: number; color: string; me: boolean }[]): void {
  const x0 = Math.min(...t.xs); const x1 = Math.max(...t.xs); const y0 = Math.min(...t.ys); const y1 = Math.max(...t.ys); const k = Math.min(w / (x1 - x0), h / (y1 - y0)); const X = (v: number) => x + (w - (x1 - x0) * k) / 2 + (v - x0) * k; const Y = (v: number) => y + (h - (y1 - y0) * k) / 2 + (y1 - v) * k;
  g.lineJoin = 'round'; const path = () => { g.beginPath(); for (let i = 0; i < t.n; i += 3) if (i) g.lineTo(X(t.xs[i]), Y(t.ys[i])); else g.moveTo(X(t.xs[0]), Y(t.ys[0])); g.closePath(); }; path(); g.strokeStyle = 'rgba(25,22,38,.55)'; g.lineWidth = 9; g.stroke(); path(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4.5; g.stroke();
  const s = spotAt(t, 0); g.strokeStyle = '#ef6f53'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(s.x), Y(s.y) - 5); g.lineTo(X(s.x), Y(s.y) + 5); g.stroke(); for (const d of [...dots].sort((a, b) => Number(a.me) - Number(b.me))) { blob(g, X(d.x), Y(d.y), d.me ? 6.5 : 4.5, d.me ? '#fff' : '#19162a'); blob(g, X(d.x), Y(d.y), d.me ? 4.6 : 3.4, d.color); }
}
