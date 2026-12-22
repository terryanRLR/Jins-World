// 🧵 조각보 맞추기 그림: 누빈 천 조각 · 덮을 모양 · 빨랫줄에 걸린 조각보. 모두 코드로 직접 그린다 (남의 그림 없음).
import { edgesOf, keysAt, sizeOf, turned, type Bit, type Cut, type Piece, type Puzzle } from '../../engine/mini/patch';
import type { Particles } from './particles';
import type { MakeCanvas } from './meteorArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 천 여덟 가지: [바탕, 무늬, 어두운 테두리]. 색도 무늬도 서로 달라서 색을 헷갈려도 구별된다 */
export const CLOTH: [string, string, string][] = [
  ['#e03131', '#ffc9c9', '#8f1414'], ['#1c7ed6', '#a5d8ff', '#0b4a86'], ['#fcc419', '#fff3bf', '#b07800'], ['#2f9e44', '#b2f2bb', '#165c28'],
  ['#f783ac', '#ffffff', '#b63a68'], ['#7048e8', '#d0bfff', '#3f1fa8'], ['#fd7e14', '#ffe8cc', '#a84700'], ['#f1f3f5', '#74c0fc', '#8494a5'],
];
const CELL = 60; const PAD = 10;
const P = [[0, 0], [1, 0], [1, 1], [0, 1]];
function shape(g: G, bits: readonly Bit[], s: number) { g.beginPath(); for (const [x, y, q] of bits) { const a = P[q]; const z = P[(q + 1) % 4]; g.moveTo((x + a[0]) * s, (y + a[1]) * s); g.lineTo((x + z[0]) * s, (y + z[1]) * s); g.lineTo((x + 0.5) * s, (y + 0.5) * s); g.closePath(); } }
const lines = (g: G, bits: readonly Bit[], s: number) => { g.beginPath(); for (const [a, b, c, d] of edgesOf(bits)) { g.moveTo(a * s, b * s); g.lineTo(c * s, d * s); } };

function pattern(g: G, k: number, c: string, W: number, H: number) {
  g.fillStyle = c; g.strokeStyle = c; g.globalAlpha = 0.8;
  const each = (step: number, f: (x: number, y: number, i: number) => void) => { let r = 0; for (let y = step / 2; y < H + step; y += step, r++) for (let x = (r % 2) * (step / 2); x < W + step; x += step) f(x, y, r); };
  if (k === 0) each(20, (x, y) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.beginPath(); g.arc(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.5, 0, TAU); g.fill(); } }); // 매화
  else if (k === 1) { g.lineWidth = 2.4; for (let y = 6; y < H + 12; y += 12) { g.beginPath(); for (let x = -12; x < W + 12; x += 12) { g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 8, x + 12, y); } g.stroke(); } } // 물결
  else if (k === 2) each(15, (x, y) => { g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }); // 콩
  else if (k === 3) { g.lineWidth = 3; g.globalAlpha = 0.5; for (let x = 0; x < W + 14; x += 14) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H + 14; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } } // 바둑
  else if (k === 4) each(22, (x, y) => { g.beginPath(); g.moveTo(x, y + 5); g.bezierCurveTo(x - 9, y - 1, x - 4, y - 8, x, y - 3); g.bezierCurveTo(x + 4, y - 8, x + 9, y - 1, x, y + 5); g.fill(); }); // 하트
  else if (k === 5) each(24, (x, y) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const r = i % 2 ? 2.4 : 7; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }); // 별
  else if (k === 6) { g.lineWidth = 5; for (let x = -H; x < W + H; x += 15) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke(); } } // 빗줄
  else each(18, (x, y) => { g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.lineWidth = 2; g.stroke(); }); // 마름모
  g.globalAlpha = 1;
}
const store = new Map<string, HTMLCanvasElement>();
/** 누빈 천 조각 한 장: 무늬 천 + 어두운 테 + 하얀 실밥 */
function clothSprite(mk: MakeCanvas, cut: Cut, rot: number, flip: boolean, k: number): HTMLCanvasElement {
  const key = `${cut}${rot % 4}${flip}${k}`; const old = store.get(key); if (old) return old;
  const bits = turned(cut, rot, flip); const { w, h } = sizeOf(bits); const W = w * CELL; const H = h * CELL; const c = mk(W + PAD * 2, H + PAD * 2); const g = c.getContext('2d') as G; const [base, deco, dark] = CLOTH[k];
  g.translate(PAD, PAD); g.lineJoin = 'round'; g.lineCap = 'round';
  g.save(); shape(g, bits, CELL); g.fillStyle = base; g.fill(); g.strokeStyle = base; g.lineWidth = 1.5; g.stroke(); g.clip(); pattern(g, k, deco, W, H);
  const shine = g.createLinearGradient(0, 0, W, H); shine.addColorStop(0, 'rgba(255,255,255,.34)'); shine.addColorStop(0.5, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = shine; g.fillRect(0, 0, W, H);
  lines(g, bits, CELL); g.strokeStyle = dark; g.lineWidth = 7; g.stroke(); g.restore();
  stitches(g, bits, CELL, 'rgba(255,255,255,.95)');
  store.set(key, c); return c;
}
/** 테두리 선마다 안쪽으로 들여서 실밥을 놓는다 */
function stitches(g: G, bits: readonly Bit[], s: number, color: string) {
  const on = new Set(bits.map((b) => b.join())); g.strokeStyle = color; g.lineWidth = 2; g.lineCap = 'round'; g.setLineDash([6, 6]);
  const inside = (x: number, y: number) => { const a = Math.floor(x); const b = Math.floor(y); const u = x - a - 0.5; const v = y - b - 0.5; const q = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : v > 0 ? 2 : 0; return on.has([a, b, q].join()); };
  g.beginPath();
  for (const [x1, y1, x2, y2] of edgesOf(bits)) { const L = Math.hypot(x2 - x1, y2 - y1); let nx = -(y2 - y1) / L; let ny = (x2 - x1) / L; if (!inside((x1 + x2) / 2 + nx * 0.06, (y1 + y2) / 2 + ny * 0.06)) { nx = -nx; ny = -ny; } const o = 0.13; const tx = ((x2 - x1) / L) * 0.06; const ty = ((y2 - y1) / L) * 0.06; g.moveTo((x1 + nx * o + tx) * s, (y1 + ny * o + ty) * s); g.lineTo((x2 + nx * o - tx) * s, (y2 + ny * o - ty) * s); }
  g.stroke(); g.setLineDash([]);
}

export interface PatchView {
  q: Puzzle; ps: Piece[]; sel: number;
  drag: { i: number; x: number; y: number; snap: { x: number; y: number } | null } | null;
  /** 조각마다 톡 튀는 때 (놀이 시각) · 돌아가는 때 */
  pop: number[]; spin: number[];
  /** 이 장을 다 덮은 때 (0 이면 아직) */
  doneAt: number;
  /** 새 장이 펼쳐진 때 */
  newAt: number;
  /** 빨랫줄에 건 조각보들 */
  hung: { q: Puzzle; ps: Piece[]; at: number }[];
  now: number;
}
export interface Lay { wide: boolean; line: number; bx: number; by: number; u: number; ts: number; slots: { x: number; y: number; w: number; h: number }[] }

/** 판과 바구니의 자리. 세로는 위아래로, 가로는 양옆으로 나눈다 */
export function layPatch(w: number, h: number, q: Puzzle): Lay {
  const wide = w > h * 1.15; const line = h > 260 ? 38 : 22; const n = q.cuts.length;
  const B = wide ? { x: 6, y: line, w: w * 0.54 - 10, h: h - line - 6 } : { x: 6, y: line, w: w - 12, h: (h - line) * 0.58 };
  const T = wide ? { x: w * 0.54, y: 8, w: w * 0.46 - 8, h: h - 16 } : { x: 8, y: B.y + B.h + 8, w: w - 16, h: h - (B.y + B.h) - 16 };
  const u = Math.min(B.w / (q.w + 0.5), B.h / (q.h + 0.5), 92);
  let cols = 1; let best = 0; for (let c = 1; c <= n; c++) { const s = Math.min(T.w / c, T.h / Math.ceil(n / c)); if (s > best + 0.5) { best = s; cols = c; } }
  const rows = Math.ceil(n / cols); const sw = T.w / cols; const sh = T.h / rows;
  const slots = q.cuts.map((_, i) => { const r = Math.floor(i / cols); const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols; return { x: T.x + (T.w - inRow * sw) / 2 + (i % cols) * sw, y: T.y + r * sh, w: sw, h: sh }; });
  const most = Math.max(...q.cuts.map((c) => { const z = sizeOf(turned(c, 0, false)); return Math.max(z.w, z.h); }));
  return { wide, line, bx: B.x + (B.w - q.w * u) / 2, by: B.y + (B.h - q.h * u) / 2, u, ts: Math.min(u, (Math.min(sw, sh) * 0.86) / most), slots };
}
/** 화면의 한 점에 있는 조각 (없으면 -1). 바구니는 칸 전체가 손잡이다 */
export function pieceAt(l: Lay, q: Puzzle, ps: readonly Piece[], x: number, y: number): number {
  const cx = (x - l.bx) / l.u; const cy = (y - l.by) / l.u; const a = Math.floor(cx); const b = Math.floor(cy); const u = cx - a - 0.5; const v = cy - b - 0.5; const k = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : v > 0 ? 2 : 0;
  const hit = ps.findIndex((s, i) => s.at && keysAt(turned(q.cuts[i], s.rot, s.flip), s.at.x, s.at.y).includes(keysAt([[0, 0, k]], a, b)[0]) && a >= 0 && b >= 0); if (hit >= 0) return hit;
  return l.slots.findIndex((s, i) => !ps[i].at && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h);
}

function drawPiece(g: G, mk: MakeCanvas, q: Puzzle, s: Pick<Piece, 'rot' | 'flip'>, i: number, cx: number, cy: number, k: number, o: { lift?: number; turn?: number; alpha?: number; grow?: number } = {}) {
  const e = clothSprite(mk, q.cuts[i], s.rot, s.flip, q.cloth[i]); const f = (k / CELL) * (o.grow ?? 1); const W = e.width * f; const H = e.height * f;
  g.save(); g.translate(cx, cy); if (o.turn) g.rotate(o.turn); g.globalAlpha *= o.alpha ?? 1;
  if (o.lift) { g.save(); g.shadowColor = 'rgba(40,15,0,.5)'; g.shadowBlur = o.lift * 1.6; g.shadowOffsetX = o.lift * 0.5; g.shadowOffsetY = o.lift; g.drawImage(e, -W / 2, -H / 2, W, H); g.restore(); } else g.drawImage(e, -W / 2, -H / 2, W, H);
  g.restore();
}
const back = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;

export function drawPatch(g: G, w: number, h: number, v: PatchView, ps: Particles, mk: MakeCanvas) {
  const { q, now } = v; const l = layPatch(w, h, q); const full = ps.full;
  // 마루 위에 펼친 자리
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#f3d9b1'); bg.addColorStop(1, '#d9a066'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (full) { g.strokeStyle = 'rgba(120,70,20,.16)'; g.lineWidth = 2; for (let y = 30; y < h; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = ((y * 7) % 130) - 20; x < w; x += 170) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 46); g.stroke(); } } }
  // 빨랫줄: 다 만든 조각보가 하나씩 걸린다
  const lw = l.wide ? w * 0.54 : w; g.strokeStyle = '#8d5a2b'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 5); g.quadraticCurveTo(lw / 2, 11, lw, 5); g.stroke();
  const size = l.line - 9; const step = Math.min(size * 1.25, (lw - 16) / Math.max(1, v.hung.length));
  v.hung.forEach((d, i) => { const x = 10 + step * (i + 0.5); const p = Math.min(1, (now - d.at) / 420); const u = size / Math.max(d.q.w, d.q.h); g.save(); g.translate(x, 7 + size / 2 + (1 - p) * 60); g.rotate(Math.sin(now / 500 + i) * 0.09); g.translate(-(d.q.w * u) / 2, -(d.q.h * u) / 2); d.ps.forEach((s, k) => { if (s.at) { const z = sizeOf(turned(d.q.cuts[k], s.rot, s.flip)); drawPiece(g, mk, d.q, s, k, (s.at.x + z.w / 2) * u, (s.at.y + z.h / 2) * u, u); } }); g.restore(); g.fillStyle = '#c92a2a'; g.fillRect(x - 2, 4, 4, 9); });
  // 바구니
  const T = l.slots; const tx = Math.min(...T.map((s) => s.x)); const ty = Math.min(...T.map((s) => s.y)); const tw = Math.max(...T.map((s) => s.x + s.w)) - tx; const th = Math.max(...T.map((s) => s.y + s.h)) - ty;
  round(g, l.wide ? tx - 2 : 6, ty - 3, l.wide ? tw + 4 : w - 12, th + 6, 16); g.fillStyle = 'rgba(92,48,14,.32)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([8, 7]); g.stroke(); g.setLineDash([]);
  // 덮을 모양: 하얀 무명 위에 파인 자리
  const p = Math.min(1, Math.max(0, now - v.newAt) / 320); const { u } = l;
  g.save(); g.translate(l.bx + (q.w * u) / 2, l.by + (q.h * u) / 2); g.scale(0.7 + 0.3 * back(p), 0.7 + 0.3 * back(p)); g.globalAlpha = p > 0 ? 1 : 0; g.translate(-(q.w * u) / 2, -(q.h * u) / 2);
  g.save(); g.shadowColor = 'rgba(60,25,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.lineJoin = 'round'; shape(g, q.goal, u); g.strokeStyle = '#fffaf0'; g.lineWidth = u * 0.3; g.stroke(); g.restore();
  shape(g, q.goal, u); g.fillStyle = '#2b2350'; g.fill(); g.strokeStyle = '#2b2350'; g.lineWidth = 1; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.2)'; for (const [x, y, k] of q.goal) if (k === 0) { g.beginPath(); g.arc((x + 0.5) * u, (y + 0.5) * u, 1.8, 0, TAU); g.fill(); }
  lines(g, q.goal, u); g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.setLineDash([9, 6]); g.stroke(); g.setLineDash([]);
  // 착 붙을 자리 미리 보기
  if (v.drag?.snap) { const s = v.ps[v.drag.i]; const bits = turned(q.cuts[v.drag.i], s.rot, s.flip); g.save(); g.translate(v.drag.snap.x * u, v.drag.snap.y * u); shape(g, bits, u); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill(); lines(g, bits, u); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.restore(); }
  const wave = v.doneAt ? now - v.doneAt : -1;
  v.ps.forEach((s, i) => {
    if (!s.at || v.drag?.i === i) return; const z = sizeOf(turned(q.cuts[i], s.rot, s.flip)); const a = Math.min(1, (now - v.pop[i]) / 200); const jump = wave >= 0 ? Math.max(0, Math.sin(Math.min(Math.PI, (wave - i * 55) / 95))) : 0;
    drawPiece(g, mk, q, s, i, (s.at.x + z.w / 2) * u, (s.at.y + z.h / 2) * u - jump * u * 0.28, u, { grow: (a < 1 ? 1.14 - 0.14 * a : 1) + jump * 0.05, lift: jump > 0 && full ? 8 * jump : 0 });
    if (s.lock && wave < 0) { g.font = `${Math.round(u * 0.3)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const b = turned(q.cuts[i], s.rot, s.flip)[0]; const d = [[0.5, 0.25], [0.75, 0.5], [0.5, 0.75], [0.25, 0.5]][b[2]]; g.fillText('📌', (s.at.x + b[0] + d[0]) * u, (s.at.y + b[1] + d[1]) * u); }
  });
  g.restore();
  // 바구니 속 조각
  v.ps.forEach((s, i) => {
    if (s.at || v.drag?.i === i) return; const c = l.slots[i]; const cx = c.x + c.w / 2; const cy = c.y + c.h / 2; const a = Math.min(1, (now - v.spin[i]) / 170);
    if (v.sel === i) { round(g, c.x + 3, c.y + 3, c.w - 6, c.h - 6, 13); g.fillStyle = 'rgba(255,255,255,.32)'; g.fill(); g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.stroke(); }
    drawPiece(g, mk, q, s, i, cx, cy, l.ts, { lift: full ? 4 : 0, turn: a < 1 ? -(1 - a) * (Math.PI / 2) : 0, grow: p < 1 ? 0.6 + 0.4 * p : 1 });
  });
  if (v.drag) drawPiece(g, mk, q, v.ps[v.drag.i], v.drag.i, v.drag.x, v.drag.y, u, { lift: full ? 13 : 0, alpha: 0.96, turn: now - v.spin[v.drag.i] < 170 ? -(1 - (now - v.spin[v.drag.i]) / 170) * (Math.PI / 2) : 0 });
  ps.draw(g);
}
function round(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
