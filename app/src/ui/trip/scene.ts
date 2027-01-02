// 온 가족 말판 여행의 그림판: 지도 위를 따라가는 카메라, 깡충깡충 뛰는 말, 데굴데굴 주사위, 사건의 그림.
// 무엇을 그릴지는 심판이 적은 장면(st.sc)과 지난 시간(now - st.at)만 보고 정한다. 그래서 모든 폰이 같은 순간을 본다.
import { CARD_MS, DICE_MS, FLY_MS, HELLO_MS, HOP_MS, LAST_MS, REVEAL_MS, RIDE_MS, type TripState } from '../../engine/trip';
import { LANDS, walk, type Board } from '../../engine/trip/map';
import { EVS, ITEMS, SKIES, TRAPS, evOf } from '../../engine/trip/events';
import { RH, RW, ptsOf, type Pt } from './lay';
import { TAU, TONE, disc, edge, emo, landSprite, oval, rr, star, tile, type G, type Sheet } from './land';
import { paintShow, rider, type Cast } from './shows';

export type View = Omit<TripState, 'rng' | 'q' | 'used' | 'gone' | 'uid' | 'games'> & { session: number };
export interface Who { face: string; acc: string; color: string; name: string }
/** 화면마다 기억해 두는 것: 카메라와 그려 둔 고장 */
export interface Mem { x: number; y: number; s: number; on: boolean; last: number; key: string; sheets: Map<string, Sheet> }
export const newMem = (): Mem => ({ x: 0, y: 0, s: 1, on: false, last: 0, key: '', sheets: new Map() });
const ease = (t: number) => t * t * (3 - 2 * t); const cl = (v: number) => Math.max(0, Math.min(1, v));

// ── 장면의 때 ──
/** 말이 움직이기 시작하는 때 */
export const leadOf = (v: View): number => (v.sc.k === 'roll' && v.sc.dice ? DICE_MS : 250);
/** 늘고 준 사진이 보이는 때 (장면이 시작하고 몇 ms 뒤) */
export function paidAt(v: View): number {
  const { sc } = v;
  if (v.step === 'move') return sc.k === 'ride' ? RIDE_MS * 0.84 : sc.k === 'fly' || sc.k === 'swap' ? FLY_MS * 0.8 : leadOf(v) + Math.max(0, ...Object.values(sc.mv ?? {}).map((p) => p.length - 1)) * HOP_MS;
  if (v.step === 'last') return LAST_MS * 0.62; if (v.step === 'tally') return 1_500; if (v.step !== 'card') return v.step === 'day' ? 900 : 0;
  return sc.k === 'event' ? (evOf(sc.id)?.opts && !sc.dice ? 500 : REVEAL_MS) : sc.k === 'fair' ? 1_500 : sc.k === 'goal' ? 900 : 350;
}
/** 지금 화면에 보일 사진 수: 아직 안 보인 것은 빼고 */
export const shownPh = (v: View, s: string, now: number): number => (v.ph[s] ?? 0) - (now - v.at < paidAt(v) ? v.sc.d?.[s] ?? 0 : 0);

interface Spot2 extends Pt { lift: number; rot: number; hide?: boolean }
/** 말 하나가 지금 어디 있나 */
export function pieceAt(v: View, pts: Pt[], s: string, now: number): Spot2 {
  const end = pts[v.pos[s]] ?? pts[0]; const path = v.sc.mv?.[s]; const still = { ...end, lift: 0, rot: 0 }; if (!path || path.length < 2 || (v.step !== 'move' && v.step !== 'last')) return still; const t = now - v.at; const a = pts[path[0]]; const b = pts[path[path.length - 1]];
  if (v.step === 'last' || v.sc.k === 'ride') { const all = v.step === 'last' ? LAST_MS * 0.62 : RIDE_MS * 0.8; return t < 350 ? { ...a, lift: 0, rot: 0 } : t < all ? { ...a, lift: 0, rot: 0, hide: true } : { ...b, lift: Math.abs(Math.sin(cl((t - all) / 600) * Math.PI)) * 46, rot: 0 }; }
  if (v.sc.k === 'fly' || v.sc.k === 'swap') { const k = ease(cl((t - 200) / (FLY_MS * 0.72))); const far = Math.min(190, 70 + Math.hypot(b.x - a.x, b.y - a.y) * 0.25); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, lift: Math.sin(k * Math.PI) * far, rot: k > 0 && k < 1 ? k * TAU : 0 }; }
  const q = Math.max(0, (t - leadOf(v)) / HOP_MS); const i = Math.min(path.length - 1, Math.floor(q)); if (i >= path.length - 1) return still; const f = q - i; const p = pts[path[i]]; const n = pts[path[i + 1]];
  return { x: p.x + (n.x - p.x) * ease(f), y: p.y + (n.y - p.y) * ease(f), lift: Math.sin(f * Math.PI) * 24, rot: (n.x < p.x ? -1 : 1) * Math.sin(f * TAU) * 0.08 };
}
/** 몇 칸째 뛰는 중인가 (발소리) */
export const hopOf = (v: View, now: number): number => { if (v.step !== 'move' || !v.sc.mv || !['roll', 'walk'].includes(v.sc.k)) return 0; const most = Math.max(0, ...Object.values(v.sc.mv).map((p) => p.length - 1)); return Math.max(0, Math.min(most, Math.ceil((now - v.at - leadOf(v)) / HOP_MS))); };

/** 같은 칸에 있는 말끼리 비켜서기. 지금 움직이는 사람은 가운데 */
function offsets(v: View): Record<string, Pt> {
  const by = new Map<number, string[]>(); for (const s of v.participants) { const l = by.get(v.pos[s]) ?? []; l.push(s); by.set(v.pos[s], l); } const out: Record<string, Pt> = {}; const star0 = v.sc.s ?? v.turn;
  for (const l of by.values()) { const rest = l.filter((s) => s !== star0); if (l.includes(star0)) out[star0] = { x: 0, y: rest.length ? 7 : 0 }; rest.forEach((s, i) => { const n = rest.length; const a = Math.PI + ((i + 0.5) / n) * Math.PI; const R = n > 3 ? 50 : 42; out[s] = l.length === 1 ? { x: 0, y: 0 } : { x: Math.cos(a) * R, y: Math.sin(a) * R * 0.62 - 2 }; }); } return out;
}

// ═══ 주사위 (그림판 위의 네모 상자를 직접 돌린다) ═══
type V3 = [number, number, number]; const rx = (p: V3, a: number): V3 => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)]; const ry = (p: V3, a: number): V3 => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)]; const rz = (p: V3, a: number): V3 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
/** 눈 → 그 면의 바깥쪽 · 가로 · 세로 */
const SIDE: Record<number, [V3, V3, V3]> = { 1: [[0, 0, 1], [1, 0, 0], [0, 1, 0]], 6: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], 2: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], 5: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], 3: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], 4: [[0, 1, 0], [1, 0, 0], [0, 0, -1]] };
/** 이 눈이 앞을 보게 돌린 각 (x, y) */
const FACE: Record<number, [number, number]> = { 1: [0, 0], 6: [0, Math.PI], 2: [0, -Math.PI / 2], 5: [0, Math.PI / 2], 3: [-Math.PI / 2, 0], 4: [Math.PI / 2, 0] };
const PIP: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
export function die(g: G, x: number, y: number, r: number, n: number, k: number, seed: number, tint = '#ffffff') {
  const left = (1 - k) ** 2; const [fx, fy] = FACE[n] ?? FACE[1]; const spin = (p: V3): V3 => rx(ry(rz(ry(rx(p, fx), fy), left * (7 + seed) + 0.1 * (seed % 2 ? 1 : -1)), left * (11 + seed * 2) + 0.34), left * 13 + 0.38);
  const sides = Object.entries(SIDE).map(([v, [o, a, b]]) => ({ v: Number(v), o: spin(o), a: spin(a), b: spin(b) })).filter((s) => s.o[2] > 0.02).sort((p, q) => p.o[2] - q.o[2]);
  for (const s of sides) {
    const at = (u: number, w: number): [number, number] => [x + (s.o[0] + s.a[0] * u + s.b[0] * w) * r * 0.58, y + (s.o[1] + s.a[1] * u + s.b[1] * w) * r * 0.58]; const sh = 0.62 + 0.38 * s.o[2];
    g.beginPath(); for (const [u, w] of [[-0.86, -1], [0.86, -1], [1, -0.86], [1, 0.86], [0.86, 1], [-0.86, 1], [-1, 0.86], [-1, -0.86]]) g.lineTo(...at(u, w)); g.closePath(); g.fillStyle = tint; g.fill(); g.fillStyle = `rgba(40,30,90,${(1 - sh) * 0.75})`; g.fill(); g.strokeStyle = 'rgba(40,25,80,.55)'; g.lineWidth = Math.max(1, r * 0.045); g.lineJoin = 'round'; g.stroke();
    for (const [u, w] of PIP[s.v]) { const big = s.v === 1 ? 0.27 : 0.17; g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.lineTo(...at(u * 0.5 + Math.cos(a) * big, w * 0.5 + Math.sin(a) * big)); } g.closePath(); g.fillStyle = s.v === 1 ? '#e03131' : '#2b1a4a'; g.fill(); }
  }
}
const bigText = (g: G, t: string, x: number, y: number, s: number, c = '#fff', o = '#2b1a3a') => { g.font = `900 ${s}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = s * 0.24; g.strokeStyle = o; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
/** 주사위가 날아와 구르고, 멈추면 합이 튀어나온다 */
function dice(g: G, w: number, h: number, t: number, l: number[], plus: number, ms: number, tint: string[], sum: boolean) {
  const r = Math.min(w, h) * (l.length > 1 ? 0.13 : 0.16); const roll = Math.min(1, t / (ms * 0.58)); const out = cl((ms - t) / 220); if (out <= 0) return; g.save(); g.globalAlpha = out; const gap = r * 1.5;
  l.forEach((n, i) => { const x1 = w / 2 + (i - (l.length - 1) / 2) * gap * 1.5; const k = ease(roll); const x = -r * 2 + (x1 + r * 2) * k; const b = Math.abs(Math.sin(roll * Math.PI * 3)) * (1 - roll) * h * 0.34; const y = h * 0.46; oval(g, x, y + r * 1.15, r * (1 - b / h), r * 0.26, 'rgba(0,0,0,.3)'); die(g, x, y - b, r, n, roll, i + 1, tint[i] ?? '#fff'); });
  if (roll >= 1) { const q = cl((t - ms * 0.58) / 160); const s = Math.min(w, h) * 0.17 * (q < 1 ? q * 1.25 : 1); if (sum) bigText(g, `${l.reduce((a, b) => a + b, 0) + plus}칸!`, w / 2, h * 0.2, s, '#ffe066'); if (plus && sum) bigText(g, `${l.reduce((a, b) => a + b, 0)} 에 ${plus} 더`, w / 2, h * 0.2 + s * 0.85, s * 0.36); }
  g.restore();
}
/** 그림이 따로 없는 일: 커다란 그림글자가 햇살과 함께 튀어나온다 */
function popEmo(g: G, w: number, h: number, t: number, ms: number, e: string, c: string, full: boolean) {
  const q = cl(t / 260); const k = q < 1 ? q * 1.15 : 1 + Math.sin(t / 170) * 0.035; const out = cl((ms - t) / 260); const s = Math.min(w * 0.3, h * 0.26); if (out <= 0) return; g.save(); g.globalAlpha = out; g.translate(w / 2, h * 0.27);
  g.globalAlpha = out * 0.5; for (let i = 0; i < (full ? 14 : 8); i++) { const a = (i / (full ? 14 : 8)) * TAU + t / 1600; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, s * 1.25 * k, a, a + TAU / (full ? 28 : 16)); g.closePath(); g.fillStyle = c; g.fill(); } g.globalAlpha = out; disc(g, 0, 0, s * 0.74 * k, 'rgba(255,255,255,.94)'); edge(g, c, s * 0.05); emo(g, e, 0, 0, s * k); g.restore();
}

const SNACK_C = '#ff8fab'; const SNACK_E: Record<keyof typeof LANDS, string[]> = { town: ['🐟', '🍢', '🥤'], sea: ['🍉', '🌽', '🐚'], dino: ['🥚', '🍖', '🍪'], sky: ['🍭', '🧃', '🍬'], snow: ['🍠', '🥟', '☕'], night: ['🍮', '🍢', '🥞'], star: ['⭐', '🧀', '🍜'], candy: ['🍪', '🍬', '🍫'], goal: ['🍭', '🍭', '🍭'] }; const TONE_C = { good: '#ffd43b', bad: '#74a0ff', wild: '#cc8bff' } as const;


/** 한 장면을 그린다 */
export function drawTrip(g: G, w: number, h: number, now: number, v: View, b: Board, who: (s: string) => Who, me: string, m: Mem, o: { full: boolean; k: number; aim?: number }) {
  const pts = ptsOf(b); const { sc } = v; const t = now - v.at; const star0 = v.step === 'day' || v.step === 'hello' ? '' : sc.s ?? v.turn; const k0 = Math.max(0.6, Math.min(1.7, Math.min(w / 430, h / 380)));
  // ── 카메라 ──
  let fx = 0; let fy = 0; let s = k0;
  if (v.step === 'hello') { const q = ease(cl((t - 400) / (HELLO_MS * 0.72))); s = Math.max(0.42, k0 * 0.66); fx = (1 - q) * (b.lands.length * RW - 300) + q * pts[0].x; fy = RH / 2; } else {
    const look = star0 && v.pos[star0] !== undefined ? [star0] : sc.mv ? Object.keys(sc.mv) : v.participants; const ps = look.map((x) => pieceAt(v, pts, x, now)); const n = Math.max(1, ps.length); fx = ps.reduce((a, p) => a + p.x, 0) / n; fy = ps.reduce((a, p) => a + p.y - p.lift * 0.3, 0) / n;
    if (v.step === 'ask' && sc.k === 'fork') s = k0 * 0.82; if (!star0) { const lo = Math.min(...ps.map((p) => p.x)); const hi = Math.max(...ps.map((p) => p.x)); s = Math.max(0.45, Math.min(k0, w / (hi - lo + 320))); fx = (lo + hi) / 2; } else { if (v.step === 'turn' || v.step === 'ask') fx += 46; fy -= Math.min(120, h * (v.step === 'card' || v.step === 'ask' ? 0.2 : 0.06) / s); }
  }
  const dt = Math.min(200, Math.max(0, now - m.last)); m.last = now; const g1 = m.on ? 1 - Math.exp(-dt / (v.step === 'hello' ? 90 : 190)) : 1; if (m.on && Math.abs(fx - m.x) > RW * 1.3 && v.step !== 'hello') { m.x = fx; m.y = fy; } m.on = true; m.x += (fx - m.x) * g1; m.y += (fy - m.y) * g1; m.s += (s - m.s) * g1;
  const S = m.s; const W = b.lands.length * RW; const vw = w / S; const vh = h / S; let cx = Math.max(vw / 2, Math.min(W - vw / 2, m.x)); if (vw > W) cx = W / 2; const cy = vh >= RH ? RH / 2 + (star0 ? Math.max(-60, Math.min(60, m.y - RH / 2)) : 0) : Math.max(vh / 2 - 120, Math.min(RH - vh / 2 + 30, m.y)); const X = (x: number) => (x - cx) * S + w / 2; const Y = (y: number) => (y - cy) * S + h / 2;
  // ── 땅 ── 그려 둔 그림 석 장까지만 들고 있는다
  const key = `${v.seed}:${v.s.len}:${v.crowd}`; if (m.key !== key) { m.key = key; m.sheets.clear(); } const first = Math.max(0, Math.floor((cx - vw / 2) / RW)); const last = Math.min(b.lands.length - 1, Math.floor((cx + vw / 2) / RW)); const q = Math.min(1.7, Math.max(0.6, Math.ceil(k0 * o.k * 5) / 5)); g.fillStyle = '#1b2340'; g.fillRect(0, 0, w, h);
  for (let r = first; r <= last; r++) {
    const id = `${r}:${q}`; let sh = m.sheets.get(id); if (!sh) { sh = landSprite(b, r, q, (a, z) => { const c = document.createElement('canvas'); c.width = a; c.height = z; return c; }); } else m.sheets.delete(id); m.sheets.set(id, sh); while (m.sheets.size > 3) m.sheets.delete(m.sheets.keys().next().value!);
    const y0 = Y(0); const hh = RH * S; const T = TONE[b.lands[r]]; if (y0 > 0) { g.fillStyle = T.top; g.fillRect(X(r * RW), 0, RW * S + 1, y0 + 1); } if (y0 + hh < h) { g.fillStyle = T.low; g.fillRect(X(r * RW), y0 + hh - 1, RW * S + 1, h - y0 - hh + 2); } g.drawImage(sh.c, X(r * RW), y0, RW * S + 1, hh);
  }
  const seen = (p: Pt) => X(p.x) > -60 && X(p.x) < w + 60; const R = 27 * S;
  // 오늘 놀이를 했으면 놀이 칸은 쉰다
  if (v.played && v.step !== 'day' && !(v.step === 'ask' && sc.k !== 'event')) for (const x of b.spots) if ((x.k === 'play' || x.k === 'duel') && seen(pts[x.i])) tile(g, x.k, X(pts[x.i].x), Y(pts[x.i].y), R, { shut: true });
  // 내 차례: 어디까지 갈 수 있나
  if (v.step === 'turn' && v.turn === me && v.pos[me] !== b.goal) { const n = o.aim ? [o.aim] : v.sky === 'slow' ? [1, 2, 3] : [1, 2, 3, 4, 5, 6]; for (const i of n) for (const way of [0, 1] as const) { const p = walk(b, v.pos[me], i, way).path; const z = p.length === i ? pts[p[p.length - 1]] : null; if (!z || !seen(z)) continue; const bob = Math.sin(now / 260 - i * 0.7) * 3 * S; disc(g, X(z.x), Y(z.y) - R * 1.25 + bob, R * 0.44, o.aim === i ? '#e8590c' : '#ffe066'); edge(g, '#3b2a00', Math.max(1, S * 1.6)); g.fillStyle = o.aim === i ? '#fff' : '#3b2a00'; g.font = `900 ${R * 0.58}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), X(z.x), Y(z.y) - R * 1.23 + bob); } }
  // 갈림길: 두 길에 화살표
  if (v.step === 'ask' && sc.k === 'fork' && star0) { const nx = b.spots[v.pos[star0]].next; nx.forEach((i, j) => { const a = pts[v.pos[star0]]; const z = pts[i]; const q2 = 0.5 + 0.12 * Math.sin(now / 180); const x = X(a.x + (z.x - a.x) * (1 + q2)); const y = Y(a.y + (z.y - a.y) * (1 + q2)); disc(g, x, y, R * 1.05, j ? '#69db7c' : '#ffd43b'); edge(g, '#2b1a3a', 2.5 * S); emo(g, j ? '🐌' : '⚡', x, y, R * 1.3); }); }
  // ── 말 ──
  const off = offsets(v); const list = v.participants.map((x) => { const p = pieceAt(v, pts, x, now); const d = off[x] ?? { x: 0, y: 0 }; const moving = p.lift > 0 || p.rot !== 0; return { x, p, px: X(p.x + (moving ? 0 : d.x)), py: Y(p.y + (moving ? 0 : d.y)) }; }).filter((l) => !l.p.hide && l.px > -80 && l.px < w + 80).sort((a, z) => a.py - z.py + (a.x === star0 ? 40 : 0) - (z.x === star0 ? 40 : 0)); const crowd = list.length > 5;
  for (const l of list) {
    const c = who(l.x); const act = l.x === star0; const z = (act ? 66 : crowd ? 42 : 50) * S; const hop = act && v.step === 'turn' ? Math.abs(Math.sin(now / 240)) * 9 : 0; const y = l.py - (l.p.lift + hop) * S; oval(g, l.px, l.py + 2 * S, z * 0.42 * (1 - Math.min(0.5, l.p.lift / 200)), z * 0.16, 'rgba(20,15,40,.38)');
    if (act && v.step !== 'move') { g.strokeStyle = c.color; g.lineWidth = 3.5 * S; g.globalAlpha = 0.6 + 0.4 * Math.sin(now / 200); g.beginPath(); g.ellipse(l.px, l.py + 2 * S, z * 0.58, z * 0.24, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    // 여행 가방을 타고 다닌다
    g.save(); g.translate(l.px, y); g.rotate(l.p.rot); rr(g, -z * 0.33, -z * 0.3, z * 0.66, z * 0.3, z * 0.07, c.color); edge(g, 'rgba(0,0,0,.45)', z * 0.03); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-z * 0.2, -z * 0.3, z * 0.06, z * 0.3); g.fillRect(z * 0.14, -z * 0.3, z * 0.06, z * 0.3); disc(g, -z * 0.22, z * 0.02, z * 0.055, '#343a40'); disc(g, z * 0.22, z * 0.02, z * 0.055, '#343a40'); rider(g, 0, -z * 0.78, z * 0.78, c.face, c.color, c.acc, 0, l.p.lift > 4 ? now / 1000 : 0); g.restore();
    if (l.x === me && v.step !== 'hello') { g.fillStyle = '#ffe066'; g.beginPath(); const ty = y - z * 1.52 + Math.sin(now / 300) * 2 * S; g.moveTo(l.px - 7 * S, ty); g.lineTo(l.px + 7 * S, ty); g.lineTo(l.px, ty + 9 * S); g.closePath(); g.fill(); edge(g, '#3b2a00', 1.5 * S); }
    if (act && v.step === 'turn') { const fans = Object.keys(v.cheer); fans.slice(0, 5).forEach((_f, i) => emo(g, '📣', l.px + (i - (Math.min(5, fans.length) - 1) / 2) * 20 * S, y - z * 1.75, 17 * S)); }
  }
  // ── 하늘 (그날의 날씨) ──
  weather(g, w, h, now, v.sky, o.full);
  // ── 사건 · 탈것 · 주사위 ──
  const c0 = who(star0 || v.participants[0] || ''); const c2 = sc.to ? who(sc.to) : undefined; const cast = (ms: number): Cast => ({ face: c0.face, acc: c0.acc, color: c0.color, face2: c2?.face, color2: c2?.color, full: o.full, ms });
  if (v.step === 'move' && sc.k === 'ride') { const all = RIDE_MS * 0.8; if (t > 250 && t < all) wipe(g, w, h, (t - 250) / (all - 250), () => paintShow(g, LANDS[sc.id as keyof typeof LANDS]?.ride ?? 'bus', w, h, (t - 250) / (all - 250), cast(now))); }
  else if (v.step === 'last') { const all = LAST_MS * 0.62; if (t < all) wipe(g, w, h, t / all, () => paintShow(g, 'bus', w, h, t / all, cast(now))); else paintShow(g, 'burst', w, h, (t - all) / (LAST_MS - all), cast(now)); }
  else if (v.step === 'move' && sc.dice) dice(g, w, h, t, sc.dice, sc.plus ?? 0, DICE_MS, [], true);
  else if (v.step === 'card') {
    const ev = sc.k === 'event' ? evOf(sc.id) : undefined; const wait = paidAt(v);
    if (sc.dice && t < wait + 350) dice(g, w, h, t, sc.dice, 0, wait + 350, sc.dice.length > 1 ? ['#ffffff', '#ffdeeb'] : [], false);
    else if (ev && (sc.r ?? 0) >= 0 && ev.show) paintShow(g, ev.show, w, h, t / (ev.opts ? CARD_MS - 1_200 : CARD_MS), cast(now));
    else if (sc.k === 'goal') paintShow(g, 'burst', w, h, t / CARD_MS, cast(now));
    else { const e = ev ? ((sc.r ?? 0) < 0 ? '☂️' : ev.e) : sc.k === 'snack' ? SNACK_E[sc.id as keyof typeof LANDS]?.[sc.r ?? 0] ?? '🍡' : sc.k === 'gift' ? (sc.item ? ITEMS[sc.item]?.e : '🎁') : sc.k === 'trap' ? TRAPS[sc.id as keyof typeof TRAPS]?.[sc.r ?? 0]?.e : sc.k === 'umb' ? '☂️' : sc.k === 'cheer' ? '📣' : sc.k === 'fair' ? '🎁' : sc.k === 'closed' ? '💤' : sc.k === 'sign' ? '📷' : ''; if (e) popEmo(g, w, h, t, v.until - v.at, e, ev ? TONE_C[ev.tone] : sc.k === 'trap' ? '#ff8787' : SNACK_C, o.full); }
  } else if (v.step === 'ask' && sc.k === 'event') { const ev = EVS.find((x) => x.id === sc.id); if (ev) popEmo(g, w, h, t, Infinity, ev.e, TONE_C[ev.tone], o.full); }
  else if (v.step === 'day') { const sk = SKIES[v.sky]; popEmo(g, w, h, t, v.until - v.at, sk.e, '#ffe066', o.full); }
  // ── 찰칵! 명소 사진 ──
  if (v.step === 'move' && sc.snap && v.sc.k !== 'ride') { const q2 = t - paidAt(v); if (q2 > -60 && q2 < 420) { g.fillStyle = `rgba(255,255,255,${0.75 * (1 - cl(q2 / 420))})`; g.fillRect(0, 0, w, h); } }
  // ── 늘고 준 사진 ──
  const f = t - paidAt(v); if (sc.d && f > 0 && f < 1_700 && v.step !== 'tally' && v.step !== 'next') { const a = f < 1_250 ? 1 : 1 - (f - 1_250) / 450; const lot = Object.keys(sc.d).length; let i = 0; for (const l of list) { const n = sc.d[l.x]; if (!n) continue; const r = Math.min(26, 20 * k0 + 4) * (l.x === star0 || lot < 3 ? 1.15 : 0.9); const y = Math.max(r, l.py - 78 * S - ease(cl(f / 900)) * 34 - (i++ % 2) * 6); g.globalAlpha = a; bigText(g, `${n > 0 ? '+' : ''}${n} 📷`, Math.max(r * 2, Math.min(w - r * 2, l.px)), y, r, n > 0 ? '#ffe066' : '#ffa8a8'); g.globalAlpha = 1; } }

}
/** 동그랗게 열리고 닫힌다 */
function wipe(g: G, w: number, h: number, t: number, f: () => void) { const R = Math.hypot(w, h) / 2; const k = t < 0.1 ? t / 0.1 : t > 0.92 ? (1 - t) / 0.08 : 1; g.save(); if (k < 1) { g.beginPath(); g.arc(w / 2, h / 2, Math.max(1, R * ease(cl(k))), 0, TAU); g.clip(); } f(); g.restore(); }
function weather(g: G, w: number, h: number, now: number, sky: string, full: boolean) {
  const n = full ? 1 : 0.45; const hash = (i: number) => { const v = Math.sin(i * 91.7 + 13.1) * 9631.7; return v - Math.floor(v); };
  if (sky === 'slow') { for (let i = 0; i < 5 * n + 1; i++) { const x = ((hash(i) * w * 1.6 + now * 0.012 * (1 + i % 3)) % (w * 1.6)) - w * 0.3; oval(g, x, h * (0.12 + hash(i + 4) * 0.8), w * 0.34, h * 0.09, 'rgba(255,255,255,.22)'); } }
  else if (sky === 'photo') { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,110,60,.3)'); q.addColorStop(0.6, 'rgba(255,190,90,.08)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  else if (sky === 'wind') for (let i = 0; i < 12 * n; i++) { const t = (now / (2600 + hash(i) * 2000) + hash(i + 9)) % 1; oval(g, w * (t * 1.2 - 0.1), h * (hash(i + 2) + Math.sin(t * 9 + i) * 0.05), 5, 2.4, i % 3 ? 'rgba(140,233,154,.9)' : 'rgba(255,212,59,.9)', t * 14); }
  else if (sky === 'luck') for (let i = 0; i < 10 * n; i++) { const t = (now / 3000 + hash(i)) % 1; g.globalAlpha = Math.sin(t * Math.PI) * 0.8; star(g, w * hash(i + 3), h * hash(i + 8), 6, '#8ce99a', 4, 0.4, t * 3); g.globalAlpha = 1; }
  else if (sky === 'party' || sky === 'last') for (let i = 0; i < 16 * n; i++) { const t = (now / (3600 + hash(i) * 1500) + hash(i + 5)) % 1; g.save(); g.translate(w * hash(i + 1) + Math.sin(t * 8 + i) * 10, h * (t * 1.1 - 0.05)); g.rotate(t * 11 + i); g.fillStyle = ['#ff8787', '#ffe066', '#74c0fc', '#8ce99a'][i % 4]; g.fillRect(-4, -2, 8, 4); g.restore(); }
}
