// 🛒 장보기 카트 그림: 하늘과 길 · 발판과 뜀틀 · 장바구니 수레. 모두 코드로 처음부터 그린다 (그림 파일 없음).
// 길마다 다른 색과 길가의 것은 themes.ts, 미리 그려 둔 그림은 pics.ts, 튀고 터지는 것은 fx.ts.
import type { Oil } from '../../engine/kart/bot';
import { BOX_AT, hash, oilS } from '../../engine/kart/bot';
import { PAD_R } from '../../engine/kart/drive';
import { placeAt, spotAt, wrapA, type Track } from '../../engine/kart/track';
import { FONT, TAU, basket, blob, faceOf, kitePic, lantern, melonPic, shine, umbrellaPic, type Pic } from './pics';
import { THEMES, propsOf, type Theme } from './themes';
import { NEAR, depthOf, face, sideOf, sxOf, syOf, type Eye, type G, type P3 } from './view3d';

/** 카트 색: 사람은 제 색, NPC 는 순서대로 */
export const NPC_COLORS = ['#4dabf7', '#ff8787', '#69db7c', '#da77f2', '#ffa94d', '#38d9a9', '#f783ac', '#a9e34b'];
/** 이만큼 앞까지 그린다 */
const FAR = 150;

// ═══ 하늘과 바닥 ═══
export function drawSky(g: G, e: Eye, dir: number, th: Theme, clock: number): void {
  const c = g.createLinearGradient(0, 0, 0, e.hy); c.addColorStop(0, th.sky[0]); c.addColorStop(0.55, th.sky[1]); c.addColorStop(1, th.sky[2]); g.fillStyle = c; g.fillRect(-20, -20, e.w + 40, e.hy + 24);
  // 먼 것은 고개를 돌릴 때만 옆으로 흐른다
  const at = (a: number) => e.cx - Math.tan(Math.max(-1.35, Math.min(1.35, wrapA(a - dir)))) * e.f; const seen = (a: number) => Math.abs(wrapA(a - dir)) < 1.25;
  if (th.stars) for (let i = 0; i < 90; i++) { const a = -Math.PI + hash(i, 21) * TAU; if (!seen(a)) continue; const y = e.hy * (0.02 + hash(i, 22) * 0.86); g.globalAlpha = 0.45 + 0.45 * Math.sin(clock / 420 + i * 1.7); blob(g, at(a), y, 0.8 + hash(i, 23) * 1.3, i % 7 ? '#fff' : '#ffe066'); g.globalAlpha = 1; }
  const u = th.sun; if (u && seen(u.a)) { const x = at(u.a); const y = e.hy - e.f * u.up; const q = g.createRadialGradient(x, y, 4, x, y, e.f * 0.3); q.addColorStop(0, `rgba(${u.glow},.95)`); q.addColorStop(0.24, `rgba(${u.glow},${th.night ? 0.3 : 0.6})`); q.addColorStop(1, `rgba(${u.glow},0)`); g.fillStyle = q; g.fillRect(x - e.f * 0.3, y - e.f * 0.3, e.f * 0.6, e.f * 0.6); blob(g, x, y, e.f * u.size, u.core); if (th.night) for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.3, 0.25, 0.16], [0.1, -0.45, 0.12]]) blob(g, x + dx * e.f * u.size, y + dy * e.f * u.size, r * e.f * u.size, 'rgba(214,190,130,.45)'); }
  for (let i = 0; i < 9; i++) { const a = -Math.PI + (i / 9) * TAU + 0.3; if (!seen(a)) continue; const x = at(a); const y = e.hy - e.f * (0.24 + hash(i, 3) * 0.22); const r = e.f * (0.028 + hash(i, 4) * 0.02); g.globalAlpha = th.cloud; for (const [q, v, k] of [[-1.5, 0.2, 0.8], [0, 0, 1.2], [1.4, 0.25, 0.85]]) blob(g, x + q * r, y + v * r, r * k, '#fff'); g.globalAlpha = 1; }
  for (const [n, h, col, sd] of [[22, 0.1, th.hills[0], 1], [30, 0.055, th.hills[1], 2]] as [number, number, string, number][]) { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = -Math.PI + (i / n) * TAU; if (!seen(a)) continue; const x = at(a); const r = e.f * h * (0.7 + hash(i, sd) * 0.9); g.beginPath(); g.ellipse(x, e.hy + 1, r * 3, r, 0, Math.PI, TAU); g.fill(); } }
}
/** 길을 따라 놓인 네모 한 장 (s0~s1, d0~d1). 이음매가 안 보이게 앞뒤로 조금 겹친다 */
function tile(g: G, e: Eye, t: Track, s0: number, s1: number, d0: number, d1: number, c: string, z = 0): void {
  const a = placeAt(t, s0 - 0.12, d0); const b = placeAt(t, s0 - 0.12, d1); const p = placeAt(t, s1 + 0.12, d1); const q = placeAt(t, s1 + 0.12, d0); face(g, e, [[a.x, a.y, z], [b.x, b.y, z], [p.x, p.y, z], [q.x, q.y, z]], c);
}
export function drawGround(g: G, e: Eye, t: Track, th: Theme, clock: number, items: boolean, oils: Oil[]): void {
  const c = g.createLinearGradient(0, e.hy, 0, e.h); c.addColorStop(0, th.field[0]); c.addColorStop(0.12, th.field[1]); c.addColorStop(1, th.field[2]); g.fillStyle = c; g.fillRect(-20, e.hy, e.w + 40, e.h - e.hy + 20);
  const L = 4; const n = Math.round(t.len / L); const q = t.len / n; const list: { i: number; s: number; far: number }[] = []; const H = t.half; const E = t.half + t.edge; const wet = (s: number) => th.water.some(([a, b]) => s / t.len >= a && s / t.len <= b);
  // 물: 바깥쪽(오른쪽)으로 넓게, 반짝이는 줄
  if (th.water.length) for (let i = 0; i < n; i++) { const s = i * q; if (!wet(s)) continue; const p = placeAt(t, s, -(E + 12)); const f = depthOf(e, p.x, p.y); if (f < -20 || f > FAR) continue; tile(g, e, t, s, s + q, -(E + 3), -(E + 46), i % 2 ? '#5bb8ea' : '#54b1e4'); tile(g, e, t, s, s + q, -(E + 2.6), -(E + 3.6), '#e9d8a6'); if (f < 80) for (let k = 0; k < 3; k++) { const d = -(E + 6 + k * 7 + hash(i, k) * 4); const w = (clock / 900 + hash(i, k, 3) * 4) % 4; tile(g, e, t, s + w * 0.5, s + w * 0.5 + 1.4, d, d - 0.35, 'rgba(255,255,255,.6)'); } }
  for (let i = 0; i < n; i++) { const p = spotAt(t, (i + 0.5) * q); const f = depthOf(e, p.x, p.y); const w = Math.abs(sideOf(e, p.x, p.y)); if (f < -8 || f > FAR || w > (Math.max(0, f) * e.w) / e.f / 2 + 18) continue; list.push({ i, s: i * q, far: f }); }
  for (const x of list) tile(g, e, t, x.s, x.s + q, -E, E, th.grass[x.i % 2]);
  for (const x of list) { const m = x.far < 60 ? 2 : 1; for (let k = 0; k < m; k++) for (const u of [-1, 1]) tile(g, e, t, x.s + (k * q) / m, x.s + ((k + 1) * q) / m, u * (H - 0.05), u * (H + 0.6), th.curb[(x.i * m + k) % 2]); }
  for (const x of list) tile(g, e, t, x.s, x.s + q, -H, H, th.road[x.i % 2]);
  for (const x of list) if (x.far < 90 && x.i % 2 === 0) for (const u of [-1.85, 1.85]) tile(g, e, t, x.s, x.s + q * 0.7, u - 0.09, u + 0.09, th.dash);
  // 출발선: 바둑판
  const st = spotAt(t, 0); if (depthOf(e, st.x, st.y) < 80 && depthOf(e, st.x, st.y) > -6) for (let r = 0; r < 2; r++) for (let k = 0; k < 10; k++) tile(g, e, t, r * 0.9 - 0.9 + 0.12, r * 0.9 - 0.12, -H + (k * H) / 5, -H + ((k + 1) * H) / 5, (r + k) % 2 ? '#fff' : '#2b2a33');
  if (items) for (const b of t.boxes) { const p = spotAt(t, b * t.len); if (depthOf(e, p.x, p.y) < 70) tile(g, e, t, b * t.len - 0.5, b * t.len + 0.5, -H, H, 'rgba(255,224,102,.26)'); }
  for (const [at, d] of t.pads) pad(g, e, t, at * t.len, d, clock);
  // 밤길: 등 아래가 환하다
  if (th.night) for (const x of list) if (x.i % 7 === 3 && x.far > 2 && x.far < 80) for (const [r, al] of [[4.6, 0.07], [3, 0.09]]) { const p = spotAt(t, x.s); face(g, e, Array.from({ length: 12 }, (_, i): P3 => [p.x + Math.cos((i / 12) * TAU) * r, p.y + Math.sin((i / 12) * TAU) * r, 0.01]), `rgba(255,206,110,${al})`); }
  for (const o of oils) if (!o.k) puddle(g, e, t, o, clock);
}
/** 바람 발판: 화살표가 앞으로 흐른다 */
function pad(g: G, e: Eye, t: Track, s: number, d: number, clock: number): void {
  const p = placeAt(t, s, d); const f = depthOf(e, p.x, p.y); if (f < -5 || f > 85) return; const W = PAD_R - 0.1; tile(g, e, t, s - 2.6, s + 2.6, d - W - 0.18, d + W + 0.18, '#ffffff'); tile(g, e, t, s - 2.45, s + 2.45, d - W, d + W, '#0ca5d8');
  for (let i = 0; i < 4; i++) { const u = ((clock / 420 + i / 4) % 1) * 4.6 - 2.3; const al = Math.min(1, (2.3 - Math.abs(u)) * 1.6); if (al <= 0) continue; const P = (du: number, dd: number): P3 => { const q = placeAt(t, s + Math.max(-2.4, Math.min(2.4, u + du)), d + dd); return [q.x, q.y, 0.01]; }; face(g, e, [P(-0.6, -W * 0.82), P(0.25, 0), P(-0.6, W * 0.82), P(-0.05, W * 0.82), P(0.8, 0), P(-0.05, -W * 0.82)], `rgba(255,243,130,${al.toFixed(2)})`); }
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
  /** 땅에서 뜬 높이 · 고추 불꽃 · 우산 · 연 */
  z: number; hot: boolean; shield: boolean; fly: boolean;
}
const board = (g: G, e: Eye, c: Pic, x: number, y: number, z: number, w: number, h: number, f: number) => { const k = e.f / f; const X = sxOf(e, sideOf(e, x, y), f); if (X + w * k < 0 || X - w * k > e.w) return; g.drawImage(c, X - (w * k) / 2, syOf(e, z + h, f), w * k, h * k); };

/** 뜀틀의 앞뒤 길이와 높이 · 뜀틀을 오르는 동안의 높이 · 떠 있는 동안의 높이 (q = 0~1) */
const RAMP = 3.4; const RAMP_Z = 0.62;
export function rampLift(t: Track, S: number): number { let z = 0; for (const j of t.jumps) { const u = (((j * t.len - S) % t.len) + t.len) % t.len; if (u < RAMP) z = RAMP_Z * (1 - u / RAMP); } return z; }
export const airLift = (q: number): number => RAMP_Z * (1 - q) + 7.2 * q * (1 - q);

export interface Scene { th: Theme; clock: number; items: boolean; full: boolean; /** 이 바구니를 언제 집었나 */ taken: (row: number, i: number) => number; oils: Oil[]; /** 출발부터 지난 ms (수박이 어디까지 굴렀나) */ T: number }
export function drawStanding(g: G, e: Eye, t: Track, karts: Look[], o: Scene): void {
  const { th, clock, items, taken, full } = o;
  const list: { f: number; draw: () => void }[] = [];
  for (const p of propsOf(t)) { const f = depthOf(e, p.x, p.y); if (f > NEAR + 0.6 && f < FAR) list.push({ f, draw: () => board(g, e, p.pic(clock), p.x, p.y, 0, p.w, p.h, f) }); }
  // 울타리: 낮은 말뚝과 새끼줄
  const E = t.half + t.edge; const q = t.len / Math.round(t.len / 4); for (let s = 0; s < t.len - 0.1; s += q) for (const u of [-1, 1]) {
    const a = placeAt(t, s, u * E); const f = depthOf(e, a.x, a.y); if (f < -3 || f > 75) continue; const b = placeAt(t, s + q, u * E); const fb = depthOf(e, b.x, b.y); if (Math.min(Math.abs(sideOf(e, a.x, a.y)) - Math.abs(f) * 1.6, Math.abs(sideOf(e, b.x, b.y)) - Math.abs(fb) * 1.6) > 6) continue;
    list.push({ f: (f + fb) / 2, draw: () => { face(g, e, [[a.x, a.y, 0.46], [b.x, b.y, 0.46], [b.x, b.y, 0.62], [a.x, a.y, 0.62]], th.fence[0]); if (f > NEAR) { const k = e.f / f; g.fillStyle = th.fence[1]; g.fillRect(sxOf(e, sideOf(e, a.x, a.y), f) - 0.09 * k, syOf(e, 0.85, f), 0.18 * k, 0.85 * k); } } });
  }
  // 출발 문
  { const l = placeAt(t, 0, E); const r = placeAt(t, 0, -E); const m = spotAt(t, 0); const f = depthOf(e, m.x, m.y); if (f > 1.5 && f < FAR) list.push({ f, draw: () => gate(g, e, th, l, r) }); }
  for (const j of t.jumps) ramp(list, g, e, t, j * t.len, clock);
  // 밤: 길 위를 가로지르는 등 줄
  if (th.night) for (let i = 1, s = 26; s < t.len - 14; i++, s += 34) { const m = spotAt(t, s); const f = depthOf(e, m.x, m.y); if (f < 2.5 || f > 105) continue; const at = (u: number): P3 => { const p = placeAt(t, s, E * (1 - 2 * u)); return [p.x, p.y, 6.2 - Math.sin(u * Math.PI) * 1.1]; }; const n = f > 55 ? 4 : 7; list.push({ f, draw: () => { let was = at(0); for (let k = 1; k <= 8; k++) { const b = at(k / 8); face(g, e, [was, b], null, 'rgba(255,220,160,.45)', 1.2); was = b; } for (let k = 1; k <= n; k++) { const p = at(k / (n + 1)); const d = depthOf(e, p[0], p[1]); if (d > 1) board(g, e, lantern(i + k), p[0], p[1], p[2] - 1.25 + (full ? 0.06 * Math.sin(clock / 400 + k) : 0), 1.15, 1.44, d); } } }); }
  for (const q of o.oils) if (q.k) { const S = oilS(q, o.T); const p = placeAt(t, S, q.d); const f = depthOf(e, p.x, p.y); if (f > NEAR + 0.5 && f < 95) list.push({ f, draw: () => melon(g, e, p.x, p.y, f, clock, full) }); }
  if (items) t.boxes.forEach((b, row) => BOX_AT.forEach((d, i) => { const p = placeAt(t, b * t.len, d); const f = depthOf(e, p.x, p.y); if (f < NEAR + 0.6 || f > 95) return; const gone = clock - taken(row, i); const k = gone < 260 ? 1 + gone / 260 : gone < 2_600 ? 0 : 1; if (k) list.push({ f, draw: () => { if (k > 1) g.globalAlpha = 2 - k; else if (full && f < 60) board(g, e, shine(), p.x, p.y, -0.35, 3 + 0.3 * Math.sin(clock / 210 + i), 3, f); const z = 0.25 + (full ? 0.12 * Math.sin(clock / 320 + i * 1.4) : 0); board(g, e, basket(), p.x, p.y, z, 1.75 * k, 1.75 * k, f); g.globalAlpha = 1; } }); }));
  for (const k of karts) { const f = depthOf(e, k.x, k.y); if (f > (k.me ? NEAR + 0.4 : 4.4) && f < FAR) list.push({ f, draw: () => drawKart(g, k.z ? { ...e, z: e.z - k.z } : e, e, k, clock, f, full) }); }
  list.sort((a, b) => b.f - a.f); for (const x of list) x.draw();
}
/** 뜀틀: 줄무늬 널판이 비스듬히 */
function ramp(list: { f: number; draw: () => void }[], g: G, e: Eye, t: Track, s: number, clock: number): void {
  const m = spotAt(t, s); const f = depthOf(e, m.x, m.y); if (f < -4 || f > 95) return; const H = t.half; const P = (u: number, d: number, z: number): P3 => { const p = placeAt(t, s - RAMP * (1 - u), d); return [p.x, p.y, z]; };
  list.push({ f: f + 1.2, draw: () => {
    const n = 8; for (let i = 0; i < n; i++) { const d0 = -H + (i * 2 * H) / n; const d1 = d0 + (2 * H) / n; face(g, e, [P(0, d0, 0.01), P(0, d1, 0.01), P(1, d1, RAMP_Z), P(1, d0, RAMP_Z)], i % 2 ? '#ffe066' : '#f76707'); }
    for (let k = 0; k < 3; k++) { const u = ((clock / 700 + k / 3) % 1) * 0.8; for (const c of [-H / 2, H / 2]) face(g, e, [P(u, c - 1, RAMP_Z * u + 0.02), P(u + 0.16, c, RAMP_Z * (u + 0.16) + 0.02), P(u, c + 1, RAMP_Z * u + 0.02), P(u + 0.07, c + 1, RAMP_Z * (u + 0.07) + 0.02), P(u + 0.23, c, RAMP_Z * (u + 0.23) + 0.02), P(u + 0.07, c - 1, RAMP_Z * (u + 0.07) + 0.02)], 'rgba(255,255,255,.9)'); }
    face(g, e, [P(1, -H, 0), P(1, H, 0), P(1, H, RAMP_Z), P(1, -H, RAMP_Z)], null, '#fff', 2);
  } });
}
function melon(g: G, e: Eye, x: number, y: number, f: number, clock: number, full: boolean): void {
  shadow(g, e, x, y, 0, 0.62); const k = e.f / f; const X = sxOf(e, sideOf(e, x, y), f); const r = 0.85 * k; const hop = full ? Math.abs(Math.sin(clock / 90)) * 0.12 * k : 0; if (X + r < 0 || X - r > e.w) return; const Y = syOf(e, 0.85, f) - hop;
  if (full) for (let i = 0; i < 5; i++) { const q = (clock / 260 + i / 5) % 1; g.globalAlpha = 0.5 * (1 - q); blob(g, X + (hash(i, 1) - 0.5) * r * 2.2, syOf(e, 0.1, f) - q * r * 0.6, r * (0.16 + q * 0.3), '#fff'); } g.globalAlpha = 1; g.save(); g.translate(X, Y); g.rotate(-clock / 95); g.drawImage(melonPic(), -r, -r, r * 2, r * 2); g.restore();
}
function gate(g: G, e: Eye, th: Theme, l: { x: number; y: number }, r: { x: number; y: number }): void {
  for (const p of [l, r]) { const f = depthOf(e, p.x, p.y); if (f < NEAR) continue; const k = e.f / f; g.fillStyle = th.gate.post; g.fillRect(sxOf(e, sideOf(e, p.x, p.y), f) - 0.22 * k, syOf(e, 6.6, f), 0.44 * k, 6.6 * k); }
  face(g, e, [[l.x, l.y, 5.1], [r.x, r.y, 5.1], [r.x, r.y, 6.7], [l.x, l.y, 6.7]], th.gate.board, th.gate.post, 3); const fl = depthOf(e, l.x, l.y); const fr = depthOf(e, r.x, r.y); if (fl < NEAR || fr < NEAR) return;
  const x0 = sxOf(e, sideOf(e, l.x, l.y), fl); const x1 = sxOf(e, sideOf(e, r.x, r.y), fr); const f = (fl + fr) / 2; const size = (e.f / f) * 1.05; if (size < 6) return; const across = (x1 - x0) / ((e.f / f) * 20); g.save(); g.translate((x0 + x1) / 2, syOf(e, 5.9, f)); g.scale(Math.max(0.15, Math.min(1, Math.abs(across))), 1); g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = th.gate.ink; g.fillText(th.gate.text, 0, 0); g.restore();
}

/** 장바구니 수레 한 대 (떠 있으면 e 는 그만큼 낮춘 눈, floor 는 바닥을 보는 눈). 면을 먼 것부터 칠해서 어느 쪽에서 봐도 맞는다 */
function drawKart(g: G, e: Eye, floor: Eye, k: Look, clock: number, far: number, full: boolean): void {
  const Z = 1.18; const a = k.a + k.spin; const c = Math.cos(a); const s = Math.sin(a); const lean = k.slide * 0.1 + k.steer * 0.04; const hop = full && k.v > 3 ? Math.sin(clock / 42) * 0.018 : 0;
  // lx 오른쪽 · ly 앞 · lz 위
  const P = (lx: number, ly: number, lz: number): P3 => { const x = lx * Z + lz * lean * Z; const y = ly * Z; return [k.x + c * y + s * x, k.y + s * y - c * x, lz * Z + hop]; };
  shadow(g, floor, k.x, k.y, a, Z * 0.86 * Math.max(0.45, 1 - k.z * 0.16)); const px = e.f / far; const small = px < 9; const jobs: { f: number; draw: () => void }[] = [];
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
  // 우산 · 연줄
  if (k.shield && !small) { const p = P(0, 0.05, 0); const f = depthOf(e, p[0], p[1]); board(g, e, umbrellaPic(), p[0], p[1], 2.02 + (full ? 0.05 * Math.sin(clock / 240) : 0), 3, 2.35, f); }
  if (k.fly) { const p = P(0, 1.5, 0); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { const z = 4.1 + 0.18 * Math.sin(clock / 260); for (const u of [-1, 1]) { const a0 = P(u * 0.62, 0.9, 1.05); face(g, e, [a0, [p[0] + (a0[0] - p[0]) * 0.5, p[1] + (a0[1] - p[1]) * 0.5, z + 0.7]], null, 'rgba(255,255,255,.9)', Math.max(1, px * 0.03)); } board(g, e, kitePic(), p[0], p[1], z, 3.1, 3.95, f); } }
  // 고추 불꽃: 병에서 불길이 뿜는다
  if (k.boost && k.hot && !small) for (const u of [-1, 1]) for (let i = 0; i < (full ? 9 : 4); i++) { const q = ((clock / 190 + i / 9 + u * 0.07) % 1 + 1) % 1; const p = P(u * 0.24 + Math.sin(clock / 60 + i) * 0.08 * q, -1 - q * 2, 0.36 + q * 0.3); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { g.globalAlpha = 0.92 * (1 - q); blob(g, sxOf(e, sideOf(e, p[0], p[1]), f), syOf(e, p[2], f), (e.f / f) * (0.24 * (1 - q) + 0.06), q < 0.28 ? '#fff3bf' : q < 0.6 ? '#ffa94d' : '#f03e3e'); g.globalAlpha = 1; } }
  // 빨라질 때 병에서 뿜는 거품 · 미끄럼 불꽃
  if (k.boost && !k.hot && !small) for (const u of [-1, 1]) for (let i = 0; i < (full ? 6 : 3); i++) { const q = ((clock / 260 + i / 6 + u * 0.1) % 1 + 1) % 1; const p = P(u * (0.24 + q * 0.16), -1 - q * 1.5, 0.34 + q * 0.25); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { g.globalAlpha = 0.9 * (1 - q); blob(g, sxOf(e, sideOf(e, p[0], p[1]), f), syOf(e, p[2], f), (e.f / f) * (0.1 + q * 0.2), i % 2 ? '#e7fbff' : '#a5f3fc'); g.globalAlpha = 1; } }
  if (k.slide && !small) for (const u of [-1, 1]) { const p = P(u * 0.62, -0.95, 0.12); const f = depthOf(e, p[0], p[1]); if (f > NEAR) { const kk = e.f / f; const x = sxOf(e, sideOf(e, p[0], p[1]), f); const y = syOf(e, p[2], f); const col = ['#f1f3f5', '#74c0fc', '#ff922b'][k.charge]; const n = full && k.charge ? 9 : 5; for (let i = 0; i < n; i++) { const q = (clock / 190 + i / n) % 1; g.globalAlpha = 0.85 * (1 - q); blob(g, x + (u * q * (0.5 + 0.3 * k.charge) - k.slide * q * 0.7) * kk, y - (q * (0.45 + 0.35 * k.charge * (i % 3)) + 0.05 * (i % 2)) * kk, kk * (k.charge ? 0.2 : 0.17) * (1 - q * 0.4), i % 4 === 3 && k.charge ? '#fff' : col); } g.globalAlpha = 1; } }
  if (k.safe && !k.spin && !small) { const X = sxOf(e, sideOf(e, k.x, k.y), far); g.strokeStyle = `rgba(255,255,255,${0.35 + 0.2 * Math.sin(clock / 120)})`; g.lineWidth = Math.max(1, px * 0.06); g.beginPath(); g.ellipse(X, syOf(e, 0.95, far), 1.25 * px, 1.2 * px, 0, 0, TAU); g.stroke(); }
  // 이름표
  if (!k.me && far < 60) { const X = sxOf(e, sideOf(e, k.x, k.y), far); const z = Math.max(11, Math.min(17, px * 0.5)); const y = syOf(e, k.shield ? 4.7 : 3.0, far) - z * 0.4; g.font = `800 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.min(150, g.measureText(k.name).width) + z; g.globalAlpha = Math.min(1, (60 - far) / 12); g.fillStyle = 'rgba(25,22,38,.72)'; round(g, X - w / 2, y - z * 0.72, w, z * 1.44, z * 0.72); g.fill(); g.fillStyle = '#fff'; g.fillText(k.name, X, y + 0.5, 150); g.globalAlpha = 1; }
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
