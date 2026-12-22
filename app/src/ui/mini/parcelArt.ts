// 📦 택배 블록 대결 그림: 창고 · 상자 · 반품 · 트럭. 모두 코드로 그린다 (상자 그림표는 이모지).
// 칸은 (종류 · 이음 · 크기)마다 한 번만 그려 두고 찍는다. 이어진 칸은 테두리가 없어서 상자 하나로 보인다.
import { PARCELS, PH, PROWS, PTOP, PW, SHAPE, cellsOf, dropY, isExpress, parcelAt, type ParcelRun } from '../../engine/mini/parcel';
import type { MiniLevel } from '../../engine/miniMath';
import type { Particles } from './particles';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** [밝은 면, 그늘, 그림표] */
export const LOOK: Record<string, [string, string, string]> = {
  a: ['#ffa94d', '#c4570b', '🍊'], b: ['#69db7c', '#2b8a3e', '🥒'], c: ['#ffd43b', '#c98a04', '🎁'], d: ['#ff8080', '#b62b2b', '🍜'], e: ['#faa2c1', '#b83369', '🍉'], f: ['#c0eb75', '#5c940d', '🥬'],
  g: ['#d9a66c', '#875427', '🧸'], h: ['#63b8ff', '#1766a8', '🧦'], i: ['#91a7ff', '#3b4fc0', '📘'], j: ['#c9b1ff', '#6b3fc4', '🛏️'], k: ['#5fd6e4', '#0c7a8a', '☂️'],
};
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const stamps = new Map<string, HTMLCanvasElement>();
let stampSize = 0;
/** 판의 칸 크기. 모든 칸을 이 크기로 한 번만 그려 두고, 작게 쓸 때는 줄여서 찍는다 */
let unit = 24;
/** 칸 하나. link: 1 위 2 오른쪽 4 아래 8 왼쪽이 같은 상자 */
function stamp(ch: string, link: number): HTMLCanvasElement {
  const px = Math.max(8, Math.round(unit * 2)); if (px !== stampSize) { stamps.clear(); stampSize = px; }
  const key = `${ch}${link}`; const had = stamps.get(key); if (had) return had;
  const c = mk(px, px); stamps.set(key, c); const g = c.getContext('2d'); if (!g) return c;
  const u = px / 20; const up = link & 1; const right = link & 2; const down = link & 4; const left = link & 8; const back = ch === '#'; const star = ch >= 'A' && ch <= 'Z';
  const [a, z, icon] = back ? ['#b3a698', '#6e6257', ''] : LOOK[ch.toLowerCase()];
  const x0 = left ? 0 : u; const y0 = up ? 0 : u; const x1 = right ? px : px - u; const y1 = down ? px : px - u; const R = 3.4 * u;
  const path = (ax: number, ay: number, bx: number, by: number) => {
    const r = [!up && !left ? R : 0, !up && !right ? R : 0, !down && !right ? R : 0, !down && !left ? R : 0];
    g.beginPath(); g.moveTo(ax + r[0], ay); g.lineTo(bx - r[1], ay); g.quadraticCurveTo(bx, ay, bx, ay + r[1]); g.lineTo(bx, by - r[2]); g.quadraticCurveTo(bx, by, bx - r[2], by); g.lineTo(ax + r[3], by); g.quadraticCurveTo(ax, by, ax, by - r[3]); g.lineTo(ax, ay + r[0]); g.quadraticCurveTo(ax, ay, ax + r[0], ay); g.closePath();
  };
  g.fillStyle = z; path(x0, y0, x1, y1); g.fill();
  g.save(); path(x0, y0, x1, y1); g.clip();
  const face = g.createLinearGradient(0, 0, px * 0.5, px); face.addColorStop(0, a); face.addColorStop(1, back ? '#9a8c7e' : a); g.fillStyle = face; g.fillRect(x0 + (left ? 0 : u * 0.9), y0 + (up ? 0 : u * 0.9), x1 - x0 - (left ? 0 : u * 0.9) - (right ? 0 : u * 0.9), y1 - y0 - (up ? 0 : u * 0.9) - (down ? 0 : u * 3));
  // 골판지 결
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = u * 0.7; for (let i = 2; i < 20; i += 3.2) { g.beginPath(); g.moveTo(i * u, y0); g.lineTo(i * u, y1); g.stroke(); }
  if (!up) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x0 + (left ? 0 : 2.4 * u), y0 + 1.5 * u, x1 - x0 - (left ? 0 : 2.4 * u) - (right ? 0 : 2.4 * u), 1.5 * u); }
  // 테이프: 상자를 따라 이어진다
  if (!back) { g.fillStyle = 'rgba(255,255,255,.3)'; if (left || right) g.fillRect(left ? 0 : 6 * u, 8.2 * u, (right ? px : 14 * u) - (left ? 0 : 6 * u), 3.6 * u); else g.fillRect(8.2 * u, up ? 0 : 1.9 * u, 3.6 * u, (down ? px : 17 * u) - (up ? 0 : 1.9 * u)); }
  g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (back) {
    g.save(); g.translate(px / 2, px / 2 - u * 0.6); g.rotate(-0.28); g.strokeStyle = '#c92a2a'; g.fillStyle = '#c92a2a'; g.lineWidth = u * 1.1; g.strokeRect(-7 * u, -4.4 * u, 14 * u, 8.8 * u); g.font = `900 ${6 * u}px system-ui, sans-serif`; g.fillText('반품', 0, 0.4 * u); g.restore();
  } else if (star) {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px / 2, px / 2 - u * 0.6, 7.6 * u, 0, TAU); g.fill(); g.fillStyle = '#f08c00'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = (i % 2 ? 2.9 : 6.7) * u; const q = -Math.PI / 2 + (i * Math.PI) / 5; g.lineTo(px / 2 + Math.cos(q) * r, px / 2 - u * 0.5 + Math.sin(q) * r); } g.closePath(); g.fill();
  } else if (!left && !up) { // 그림표는 상자마다 하나쯤: 왼쪽 위 끝 칸에
    g.fillStyle = 'rgba(255,255,255,.88)'; g.beginPath(); g.arc(px / 2, px / 2 - u * 0.6, 6.9 * u, 0, TAU); g.fill(); g.font = `${9.4 * u}px system-ui, sans-serif`; g.fillStyle = '#000'; g.fillText(icon, px / 2, px / 2);
  }
  return c;
}
/** 조각 하나 (떠 있는 상자 · 다음 상자). 이음을 그 자리에서 셈한다 */
function piece(g: G, k: string, r: number, i: number, x: number, y: number, s: number) {
  const cells = cellsOf(k, r, 0, 0); const has = new Set(cells.map(String));
  cells.forEach(([a, b], n) => { const link = (has.has(`${a},${b - 1}`) ? 1 : 0) | (has.has(`${a + 1},${b}`) ? 2 : 0) | (has.has(`${a},${b + 1}`) ? 4 : 0) | (has.has(`${a - 1},${b}`) ? 8 : 0); g.drawImage(stamp(n === 0 && isExpress(i) ? k.toUpperCase() : k, link), x + a * s, y + b * s, s, s); });
}

export interface ParcelFx {
  ps: Particles;
  clock: number;
  /** 나가는 줄 (옛 판을 잠깐 더 보인다) */
  ship: { ys: number[]; grid: string; link: string; at: number; n: number } | null;
  /** 트럭: 발송마다 한 대씩 지나간다 */
  trucks: { at: number; y: number; n: number }[];
  /** 반품이 밀고 올라오는 중 */
  rise: { at: number; n: number } | null;
  tidy: { at: number; grid: string; link: string } | null;
  /** 놓은 자리 반짝 */
  put: { at: number; cells: [number, number][] } | null;
  banner: { text: string; at: number; bad: boolean } | null;
  /** 부드럽게 따라가는 상자 자리 */
  px: number; py: number; pi: number;
}
export const newParcelFx = (ps: Particles): ParcelFx => ({ ps, clock: 0, ship: null, trucks: [], rise: null, tidy: null, put: null, banner: null, px: 0, py: 0, pi: -1 });

export interface Layout { s: number; bx: number; by: number; side: number; sx: number; bar: number }
/** 판 · 옆 칸(다음 상자) · 왼쪽 반품 기둥의 자리 */
export function layoutOf(w: number, h: number): Layout {
  const side = Math.max(54, Math.min(104, w * 0.21)); const bar = Math.max(9, Math.min(16, w * 0.035)); const s = Math.max(6, Math.min((h - 12) / PH, (w - side - bar - 26) / PW));
  const all = bar + 5 + s * PW + 9 + side; const x = (w - all) / 2; const by = (h - s * PH) / 2;
  return { s, bar, side, bx: x + bar + 5, by, sx: x + bar + 5 + s * PW + 9 };
}
const ease = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3;
function round(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function truck(g: G, x: number, y: number, s: number, n: number) {
  g.save(); g.translate(x, y); const h = s * 1.15; const L = s * 3.1;
  g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, h * 0.62, L * 0.62, s * 0.16, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff4e0'; round(g, -L * 0.62, -h * 0.55, L * 0.82, h, s * 0.14); g.fill(); g.fillStyle = '#ff922b'; g.fillRect(-L * 0.62, h * 0.18, L * 0.82, s * 0.18);
  g.fillStyle = '#e8590c'; round(g, L * 0.22, -h * 0.28, L * 0.32, h * 0.73, s * 0.16); g.fill(); g.fillStyle = '#c5f0ff'; round(g, L * 0.33, -h * 0.17, L * 0.16, h * 0.3, s * 0.07); g.fill();
  g.fillStyle = '#212529'; for (const q of [-0.4, 0.36]) { g.beginPath(); g.arc(L * q, h * 0.5, s * 0.24, 0, TAU); g.fill(); } g.fillStyle = '#ced4da'; for (const q of [-0.4, 0.36]) { g.beginPath(); g.arc(L * q, h * 0.5, s * 0.1, 0, TAU); g.fill(); }
  g.fillStyle = '#c92a2a'; g.font = `900 ${s * 0.52}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n > 1 ? `발송 ×${n}` : '발송', -L * 0.21, -h * 0.17); g.restore();
}

/** 판 전체를 그린다. rush 0~1 대목의 열기 · 마지막 한 사람이 남으면 done */
export function drawParcel(g: G, w: number, h: number, run: ParcelRun, seed: number, lv: MiniLevel, f: ParcelFx, o: { rush: number; warn: (at: number, id: number) => number; next: number }) {
  const { s, bx, by, side, sx, bar } = layoutOf(w, h); unit = s; const full = f.ps.full; const t = f.clock; const bw = s * PW; const bh = s * PH; const Y = (y: number) => by + (y - PTOP) * s;
  // ── 창고 ──
  const wall = g.createLinearGradient(0, 0, 0, h); wall.addColorStop(0, o.rush > 0 ? '#5a1f3d' : '#22345c'); wall.addColorStop(1, o.rush > 0 ? '#2c1230' : '#131d38'); g.fillStyle = wall; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; for (let i = 1; i < 7; i++) { const y = (h * i) / 7; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (const q of [0.12, 0.5, 0.88]) { const x = w * q; const lamp = g.createRadialGradient(x, 0, 2, x, 0, h * 0.42); const b = 0.2 + (full ? 0.03 * Math.sin(t / 700 + q * 9) : 0); lamp.addColorStop(0, `rgba(255,214,130,${b})`); lamp.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = lamp; g.fillRect(0, 0, w, h * 0.42); }
  if (o.rush > 0 && full) for (let i = 0; i < 16; i++) { const x = ((i * 97.3 + t * 0.012 * (1 + (i % 3))) % (w + 20)) - 10; const y = ((i * 61.7 + t * 0.05 * (1 + (i % 4) * 0.3)) % (h + 20)) - 10; g.fillStyle = i % 2 ? 'rgba(255,212,59,.5)' : 'rgba(255,146,43,.45)'; g.save(); g.translate(x, y); g.rotate(t / 500 + i); g.fillRect(-2.5, -1.5, 5, 3); g.restore(); }
  g.save(); f.ps.jolt(g);
  // ── 판 ──
  g.fillStyle = 'rgba(0,0,0,.35)'; round(g, bx - 5, by - 5, bw + 10, bh + 10, 10); g.fill(); g.fillStyle = '#0e1730'; g.fillRect(bx, by, bw, bh);
  g.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < PW; x += 2) g.fillRect(bx + x * s, by, s, bh);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.beginPath(); for (let y = 1; y < PH; y++) { g.moveTo(bx, by + y * s); g.lineTo(bx + bw, by + y * s); } g.stroke();
  g.save(); g.beginPath(); g.rect(bx, by - 3, bw, bh + 3); g.clip();
  const tops = (G: string) => { for (let i = 0; i < G.length; i++) if (G[i] !== '.') return PROWS - Math.floor(i / PW); return 0; };
  const danger = tops(run.grid) >= PH - 3 && run.out === null;
  if (danger) { const a = 0.2 + (full ? 0.12 * Math.sin(t / 130) : 0); const red = g.createLinearGradient(0, by, 0, by + bh * 0.45); red.addColorStop(0, `rgba(255,70,70,${a})`); red.addColorStop(1, 'rgba(255,70,70,0)'); g.fillStyle = red; g.fillRect(bx, by, bw, bh * 0.45); }
  const cellsAt = (G: string, L: string, dy: (y: number) => number, dx: (y: number) => number, a: (y: number) => number = () => 1) => { for (let y = 0; y < PROWS; y++) { const al = a(y); if (al <= 0) continue; g.globalAlpha = al; for (let x = 0; x < PW; x++) { const ch = G[y * PW + x]; if (ch !== '.') g.drawImage(stamp(ch, parseInt(L[y * PW + x], 16) || 0), bx + x * s + dx(y), Y(y) + dy(y), s, s); } } g.globalAlpha = 1; };
  const sp = f.ship ? (t - f.ship.at) / 300 : 2; const td = f.tidy ? (t - f.tidy.at) / 800 : 2;
  if (f.tidy && td < 1) cellsAt(f.tidy.grid, f.tidy.link, (y) => (y < PROWS - 3 ? td * td * s * 9 : 0), (y) => (y < PROWS - 3 ? Math.sin(y * 7) * td * s * 2 : 0), (y) => (y < PROWS - 3 ? 1 - td : 1));
  else if (f.ship && sp < 1) { const S = f.ship; cellsAt(S.grid, S.link, () => 0, (y) => (S.ys.includes(y) ? sp * sp * bw * 1.25 : 0)); g.globalAlpha = 0.55 * (1 - sp); g.fillStyle = '#fff3bf'; for (const y of S.ys) g.fillRect(bx, Y(y), bw, s); g.globalAlpha = 1; }
  else {
    // 줄이 나간 뒤 위의 상자가 톡 내려앉는다 · 반품은 아래에서 밀고 올라온다
    const fallP = f.ship ? ease((t - f.ship.at - 300) / 130) : 1; const S = f.ship; const up = f.rise ? 1 - ease((t - f.rise.at) / 200) : 0;
    cellsAt(run.grid, run.link, (y) => (fallP < 1 && S ? -(1 - fallP) * s * S.ys.filter((q) => q >= y).length : 0) + (up > 0 ? up * f.rise!.n * s : 0), () => 0);
  }
  if (f.put && t - f.put.at < 170) { g.globalAlpha = 0.6 * (1 - (t - f.put.at) / 170); g.fillStyle = '#fff'; for (const [x, y] of f.put.cells) g.fillRect(bx + x * s, Y(y), s, s); g.globalAlpha = 1; }
  // ── 내려오는 상자 ──
  if (run.on && run.out === null) {
    const k = parcelAt(seed, lv, run.i); const low = dropY(run.grid, k, run.r, run.x, run.y); const [a] = LOOK[k];
    if (f.pi !== run.i) { f.pi = run.i; f.px = run.x; f.py = run.y; } const m = full ? 0.45 : 1; f.px += (run.x - f.px) * m; f.py += (run.y - f.py) * (run.y - f.py > 2 ? 1 : m);
    // 놓일 자리: 바닥에 분필로 그린 점선 + 위에서 내려오는 빛
    const cells = cellsOf(k, run.r, run.x, low); const cols = new Map<number, number>(); for (const [x, y] of cells) cols.set(x, Math.min(cols.get(x) ?? 99, y));
    for (const [x, y] of cols) { const b = g.createLinearGradient(0, by, 0, Y(y)); b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(1, 'rgba(255,255,255,.13)'); g.fillStyle = b; g.fillRect(bx + x * s, by, s, Math.max(0, Y(y) - by)); }
    if (low !== run.y) { const has = new Set(cells.map(String)); g.globalAlpha = 0.22; g.fillStyle = a; for (const [x, y] of cells) g.fillRect(bx + x * s, Y(y), s, s); g.globalAlpha = 0.95; g.strokeStyle = a; g.lineWidth = Math.max(1.5, s * 0.08); g.setLineDash([s * 0.22, s * 0.14]); g.beginPath(); for (const [x, y] of cells) { const X = bx + x * s; const Z = Y(y); const i = 1; if (!has.has(`${x},${y - 1}`)) { g.moveTo(X, Z + i); g.lineTo(X + s, Z + i); } if (!has.has(`${x},${y + 1}`)) { g.moveTo(X, Z + s - i); g.lineTo(X + s, Z + s - i); } if (!has.has(`${x - 1},${y}`)) { g.moveTo(X + i, Z); g.lineTo(X + i, Z + s); } if (!has.has(`${x + 1},${y}`)) { g.moveTo(X + s - i, Z); g.lineTo(X + s - i, Z + s); } } g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
    const shake = run.lock && full ? Math.sin(t / 22) * s * 0.02 : 0; piece(g, k, run.r, run.i, bx + f.px * s + shake, Y(f.py), s);
  }
  if (run.out !== null) { g.fillStyle = 'rgba(10,14,30,.62)'; g.fillRect(bx, by, bw, bh); }
  g.restore();
  // ── 반품 기둥: 아래부터 쌓이고, 곧 올라올 것은 빨갛게 ──
  const X = bx - bar - 5; g.fillStyle = 'rgba(0,0,0,.4)'; round(g, X, by, bar, bh, 4); g.fill(); let at = 0;
  for (const q of run.q) { const left = o.warn(q.at, q.id); for (let i = 0; i < q.n && at < PH; i++, at++) { g.fillStyle = left <= 0 ? (full && Math.sin(t / 90) > 0 ? '#ff8787' : '#fa5252') : left < 1_200 ? '#ff922b' : '#ffd43b'; round(g, X + 1.5, by + bh - (at + 1) * s + 1.5, bar - 3, s - 3, 2.5); g.fill(); } }
  if (run.guard > 0) { g.font = `${bar * 1.25}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < run.guard; i++) g.fillText('💝', X + bar / 2, by + bar + i * bar * 1.5); }
  // ── 다음 상자 ──
  const cs = Math.min(side / 4.6, s * 0.78); const boxH = Math.min(bh * 0.62, cs * 12.4 + 30); g.fillStyle = 'rgba(0,0,0,.32)'; round(g, sx, by, side, boxH, 12); g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `800 ${Math.min(15, side * 0.19)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('다음', sx + side / 2, by + 14);
  for (let i = 0; i < o.next; i++) {
    const id = run.i + (run.on ? 1 : 0) + i; const k = parcelAt(seed, lv, id); const c = SHAPE[k].rot[0]; const xs = c.map((q) => q[0]); const ys = c.map((q) => q[1]); const z = i ? cs * 0.8 : cs; const pw = Math.max(...xs) - Math.min(...xs) + 1; const ph = Math.max(...ys) - Math.min(...ys) + 1; const slot = (boxH - 28) / o.next;
    g.globalAlpha = i ? 0.8 : 1; piece(g, k, 0, id, sx + side / 2 - (Math.min(...xs) + pw / 2) * z, by + 26 + slot * (i + 0.5) - (Math.min(...ys) + ph / 2) * z, z); g.globalAlpha = 1;
  }
  // 이어서 보내는 중
  const cy = by + boxH + 12; if (run.combo >= 2 && cy + 34 < by + bh) { g.fillStyle = '#ff922b'; round(g, sx, cy, side, 34, 10); g.fill(); g.fillStyle = '#fff'; g.font = `900 ${Math.min(17, side * 0.21)}px system-ui, sans-serif`; g.fillText(`${run.combo}연속!`, sx + side / 2, cy + 18); }
  // ── 트럭 · 불똥 · 큰 글자 ──
  f.trucks = f.trucks.filter((q) => t - q.at < 720); if (full) for (const q of f.trucks) { const p = (t - q.at) / 720; truck(g, bx - s * 2 + (w - bx + s * 5) * p * p, Y(q.y) + s * 0.4 - Math.abs(Math.sin(p * 26)) * 1.5, Math.min(s, 34), q.n); }
  f.ps.draw(g); g.restore();
  if (f.banner && t - f.banner.at < 1_500) {
    const p = (t - f.banner.at) / 1_500; const a = Math.min(1, p / 0.08) * Math.min(1, (1 - p) / 0.25); const z = Math.max(13, Math.min(24, s * 0.74)); g.globalAlpha = a; g.font = `900 ${z}px system-ui, sans-serif`; const tw = Math.min(w - 16, g.measureText(f.banner.text).width + z * 1.2); const mid = bx + bw / 2; const y = by + bh * 0.2;
    g.fillStyle = f.banner.bad ? 'rgba(201,42,42,.9)' : 'rgba(43,138,62,.9)'; round(g, Math.max(4, mid - tw / 2), y - z * 0.85, tw, z * 1.7, z * 0.6); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.banner.text, Math.max(4 + tw / 2, mid), y + 1, w - 30); g.globalAlpha = 1;
  }
}
/** 시험에서 쓴다: 모든 상자에 색과 그림표가 있나 */
export const looksDone = () => PARCELS.every((k) => LOOK[k]?.length === 3);
