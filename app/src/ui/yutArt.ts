// 🐴 윷놀이 그림: 멍석 위에 편 조각보 말판 · 수놓은 문양 말 · 윷가락. 모두 코드로 직접 그린다 (남의 그림 없음).
import { HOME, MID, OUT, SPOT, type Man } from '../engine/yutMath';
import { STEP_MS, THROW_MS, type LastMove, type LastThrow } from '../engine/yut';
import type { Particles } from './mini/particles';
import type { MakeCanvas } from './mini/meteorArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
/** 편마다 색 [바탕, 어두운 옆면]. 색을 헷갈려도 문양으로 구별된다 */
export const SIDE: [string, string][] = [
  ['#e03131', '#8f1414'], ['#1c7ed6', '#0b4a86'], ['#f59f00', '#9a5b00'], ['#2f9e44', '#165c28'],
  ['#7048e8', '#3f1fa8'], ['#e64980', '#8c1d4a'], ['#0c8599', '#064b57'], ['#6b4a36', '#38230f'],
];
export const SIDE_NAME = ['꽃', '별', '달', '하트', '마름모', '해', '세모', '네 잎'];
const ring = (n: number, r: (a: number) => number) => `M${Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU - TAU / 4; const v = r(a + TAU / 4); return `${(Math.cos(a) * v).toFixed(2)} ${(Math.sin(a) * v).toFixed(2)}`; }).join('L')}Z`;
/** 편마다 문양 (−10 ~ 10 칸) */
export const MARK: string[] = [
  ring(50, (a) => 5.6 + 2.6 * Math.cos(5 * a)), ring(10, (a) => (Math.round((a / TAU) * 10) % 2 ? 3.7 : 8.6)), 'M3.5 -8A8.2 8.2 0 1 0 3.5 8A6.6 6.6 0 1 1 3.5 -8Z',
  'M0 7.6C-12 -0.5 -6.4 -9 0 -3.6C6.4 -9 12 -0.5 0 7.6Z', 'M0 -8.8L6.8 0L0 8.8L-6.8 0Z', ring(32, (a) => (Math.round((a / TAU) * 32) % 4 < 2 ? 8.4 : 5.2)), 'M0 -8L8.4 6.4L-8.4 6.4Z',
  ring(60, (a) => 5.2 + 3 * Math.abs(Math.cos(2 * a))),
];
const paths: Path2D[] = [];
const mark = (i: number) => (paths[i] ??= new Path2D(MARK[i]));

export interface YutLay { /** 말판: 칸 0~1 이 놓이는 네모 */ x: number; y: number; s: number; /** 천 전체 */ bx: number; by: number; b: number; /** 윷가락 접시 */ tray: { x: number; y: number; w: number; h: number }; tall: boolean }
export function layYut(w: number, h: number): YutLay {
  const tall = h >= w * 0.98; const gap = 6;
  const t = tall ? Math.max(46, Math.min(84, h - w)) : Math.max(74, Math.min(130, w - h));
  const b = Math.max(80, tall ? Math.min(w - 8, h - t - gap - 6) : Math.min(h - 8, w - t - gap - 6)); const all = b + gap + t;
  const bx = tall ? (w - b) / 2 : (w - all) / 2; const by = tall ? (h - all) / 2 : (h - b) / 2; const m = b * 0.115;
  return { x: bx + m, y: by + m, s: b - m * 2, bx, by, b, tall, tray: tall ? { x: bx, y: by + b + gap, w: b, h: t } : { x: bx + b + gap, y: by, w: t, h: b } };
}
export function ptAt(l: YutLay, at: number): { x: number; y: number } {
  const c = SPOT[at === HOME || at === OUT ? 20 : at] ?? SPOT[20]; const o = at === HOME ? [0.07, 0.07] : at === OUT ? [0.075, 0.0] : [0, 0];
  return { x: l.x + (c.x + o[0]) * l.s, y: l.y + (c.y + o[1]) * l.s };
}

const box = (g: G, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const RAINBOW = ['#e03131', '#ffd43b', '#2f9e44', '#f8f9fa', '#1c7ed6', '#e64980', '#fd7e14', '#12b886'];

/** 말판 천 (크기마다 한 번만 그려 둔다) */
let boardKey = ''; let boardImg: HTMLCanvasElement | null = null;
function boardSprite(mk: MakeCanvas, l: YutLay, k: number): HTMLCanvasElement {
  const key = `${Math.round(l.b)}:${k}`; if (boardImg && key === boardKey) return boardImg;
  const B = l.b; const c = mk(Math.ceil((B + 24) * k), Math.ceil((B + 24) * k)); const g = c.getContext('2d') as G; g.scale(k, k); g.translate(12, 12);
  g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.shadowOffsetY = 4; box(g, 0, 0, B, B, B * 0.05); g.fillStyle = '#fff4dc'; g.fill(); g.restore();
  // 색동 테두리
  g.save(); box(g, 0, 0, B, B, B * 0.05); g.clip(); const band = B * 0.034; const n = 24; const step = B / n;
  for (let i = 0; i < n; i++) { g.fillStyle = RAINBOW[i % 8]; g.fillRect(i * step, 0, step + 0.5, band); g.fillRect(B - (i + 1) * step, B - band, step + 0.5, band); g.fillRect(B - band, i * step, band, step + 0.5); g.fillRect(0, B - (i + 1) * step, band, step + 0.5); }
  g.strokeStyle = 'rgba(80,40,10,.55)'; g.lineWidth = Math.max(1, B * 0.004); g.strokeRect(band, band, B - band * 2, B - band * 2); g.restore();
  const m = l.x - l.bx; const S = l.s; const X = (v: number) => m + v * S; const mid = X(0.5);
  // 네 쪽의 천
  const CL: [string, string][] = [['#ffd8a8', '#f08c00'], ['#a5d8ff', '#1971c2'], ['#fcc2d7', '#c2255c'], ['#b2f2bb', '#2b8a3e']]; const cor = [[0, 0], [1, 0], [1, 1], [0, 1]];
  CL.forEach(([base, deco], i) => {
    const a = cor[i]; const b = cor[(i + 1) % 4]; g.save(); g.beginPath(); g.moveTo(X(a[0]), X(a[1])); g.lineTo(X(b[0]), X(b[1])); g.lineTo(mid, mid); g.closePath(); g.fillStyle = base; g.fill(); g.clip(); g.globalAlpha = 0.2; g.fillStyle = g.strokeStyle = deco; g.lineWidth = S * 0.008;
    const u = S * 0.075; for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
      const px = X(0) + (x + (y % 2) / 2) * u; const py = X(0) + y * u;
      if (i === 0) { for (let q = 0; q < 5; q++) { const t = (q / 5) * TAU; g.beginPath(); g.arc(px + Math.cos(t) * u * 0.16, py + Math.sin(t) * u * 0.16, u * 0.11, 0, TAU); g.fill(); } }
      else if (i === 1) { g.beginPath(); g.arc(px, py + u * 0.2, u * 0.34, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(px, py + u * 0.2, u * 0.16, Math.PI, TAU); g.stroke(); }
      else if (i === 2) { g.beginPath(); g.moveTo(px, py - u * 0.26); g.lineTo(px + u * 0.26, py); g.lineTo(px, py + u * 0.26); g.lineTo(px - u * 0.26, py); g.closePath(); g.fill(); }
      else { g.beginPath(); g.ellipse(px, py, u * 0.1, u * 0.3, (x + y) % 2 ? 0.7 : -0.7, 0, TAU); g.fill(); }
    }
    g.restore();
  });
  // 길: 두꺼운 끈 위에 바늘땀
  const line = (a: number[], b: number[]) => { g.beginPath(); g.moveTo(X(a[0]), X(a[1])); g.lineTo(X(b[0]), X(b[1])); };
  const ways: [number[], number[]][] = [[cor[0], cor[1]], [cor[1], cor[2]], [cor[2], cor[3]], [cor[3], cor[0]], [cor[0], cor[2]], [cor[1], cor[3]]]; g.lineCap = 'round';
  for (const [a, b] of ways) { line(a, b); g.strokeStyle = 'rgba(90,50,20,.28)'; g.lineWidth = S * 0.05; g.stroke(); }
  for (const [a, b] of ways) { line(a, b); g.strokeStyle = '#fffaf0'; g.lineWidth = S * 0.038; g.stroke(); }
  g.setLineDash([S * 0.018, S * 0.02]); for (const [a, b] of ways) { line(a, b); g.strokeStyle = '#d9480f'; g.lineWidth = Math.max(1, S * 0.007); g.stroke(); } g.setLineDash([]);
  // 자리: 단추. 모서리와 방은 큰 꽃 단추
  for (const key of Object.keys(SPOT)) {
    const at = +key; const p = { x: X(SPOT[at].x), y: X(SPOT[at].y) }; const big = at % 5 === 0 && at <= 20 ? 1 : at === MID ? 1 : 0; const r = S * (big ? 0.066 : 0.041);
    g.save(); g.translate(p.x, p.y); g.save(); g.shadowColor = 'rgba(60,25,0,.45)'; g.shadowBlur = 3; g.shadowOffsetY = 1.5;
    if (big) { const col = at === 20 ? '#e03131' : at === MID ? '#7048e8' : '#f59f00'; g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU; const v = r * (1.02 + 0.13 * Math.cos(8 * a)); g.lineTo(Math.cos(a) * v, Math.sin(a) * v); } g.fill(); g.restore(); g.fillStyle = '#fff8e7'; g.beginPath(); g.arc(0, 0, r * 0.74, 0, TAU); g.fill(); g.strokeStyle = col; g.lineWidth = Math.max(1, r * 0.09); g.setLineDash([r * 0.2, r * 0.17]); g.beginPath(); g.arc(0, 0, r * 0.62, 0, TAU); g.stroke(); g.setLineDash([]); }
    else { g.fillStyle = '#fffdf7'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore(); g.strokeStyle = '#c08552'; g.lineWidth = Math.max(1, r * 0.14); g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.stroke(); g.fillStyle = '#b08968'; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.arc(a * r * 0.27, b * r * 0.27, r * 0.12, 0, TAU); g.fill(); } }
    // 지름길 화살표
    const dir = at === 5 ? [-1, 1] : at === 10 ? [1, 1] : at === MID ? [1, 1] : null;
    if (dir) { g.rotate(Math.atan2(dir[1], dir[0])); g.strokeStyle = at === MID ? '#7048e8' : '#e8590c'; g.lineWidth = r * 0.17; g.lineJoin = 'round'; for (const d of [-0.22, 0.14]) { g.beginPath(); g.moveTo(r * d, -r * 0.27); g.lineTo(r * (d + 0.25), 0); g.lineTo(r * d, r * 0.27); g.stroke(); } }
    if (at === 20) { g.fillStyle = '#c92a2a'; g.font = `900 ${r * 0.62}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('출발', 0, r * 0.04); }
    g.restore();
  }
  boardKey = key; boardImg = c; return c;
}

/** 말 하나: 두툼한 나무 단추에 편 문양 */
export function drawMan(g: G, x: number, y: number, r: number, side: number, o: { n?: number; lift?: number; glow?: number; alpha?: number; turn?: number } = {}) {
  const [base, dark] = SIDE[side % 8]; const n = Math.max(1, o.n ?? 1); const lift = o.lift ?? 0; g.save(); g.globalAlpha *= o.alpha ?? 1;
  g.fillStyle = 'rgba(50,20,0,.35)'; g.beginPath(); g.ellipse(x, y + r * 0.34, r * (1.02 - Math.min(0.3, lift / (r * 9))), r * 0.72, 0, 0, TAU); g.fill();
  if (o.glow) { g.strokeStyle = `rgba(255,212,59,${0.55 + 0.45 * o.glow})`; g.lineWidth = r * 0.3; g.beginPath(); g.arc(x, y - lift, r * (1.22 + 0.1 * o.glow), 0, TAU); g.stroke(); }
  g.translate(x, y - lift); if (o.turn) g.rotate(o.turn);
  for (let i = 0; i < Math.min(4, n); i++) {
    const dy = -i * r * 0.36; g.fillStyle = dark; g.beginPath(); g.arc(0, dy + r * 0.2, r, 0, TAU); g.fill(); g.fillStyle = base; g.beginPath(); g.arc(0, dy, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = r * 0.1; g.setLineDash([r * 0.24, r * 0.17]); g.beginPath(); g.arc(0, dy, r * 0.82, 0, TAU); g.stroke(); g.setLineDash([]);
  }
  const top = -(Math.min(4, n) - 1) * r * 0.36; g.save(); g.translate(0, top); g.scale(r / 15.5, r / 15.5); g.fillStyle = '#fff'; g.fill(mark(side % 8)); g.restore();
  if (n > 1) { g.fillStyle = '#212529'; g.beginPath(); g.arc(r * 0.86, top - r * 0.6, r * 0.52, 0, TAU); g.fill(); g.fillStyle = '#ffe066'; g.font = `900 ${r * 0.78}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${n}`, r * 0.86, top - r * 0.57); }
  g.restore();
}

/** 윷가락 하나 (가운데가 0,0, 세로로 길다). flat = 배, 아니면 등. back = 빽도 표시 가락 */
function drawStick(g: G, L: number, flat: boolean, back: boolean) {
  const W = L * 0.21; box(g, -W / 2, -L / 2, W, L, W * 0.46);
  const c = g.createLinearGradient(-W / 2, 0, W / 2, 0);
  if (flat) { c.addColorStop(0, '#e8bf85'); c.addColorStop(0.2, '#ffe9c4'); c.addColorStop(0.8, '#ffe2b3'); c.addColorStop(1, '#d9a566'); } else { c.addColorStop(0, '#5f3513'); c.addColorStop(0.35, '#b06a33'); c.addColorStop(0.55, '#a35d28'); c.addColorStop(1, '#4a270c'); }
  g.fillStyle = c; g.fill(); g.strokeStyle = flat ? '#a9713a' : '#371c07'; g.lineWidth = Math.max(1, L * 0.012); g.stroke();
  if (flat) {
    g.strokeStyle = 'rgba(170,110,50,.4)'; g.lineWidth = Math.max(0.6, L * 0.007); for (const x of [-0.24, 0.04, 0.27]) { g.beginPath(); g.moveTo(x * W, -L * 0.4); g.quadraticCurveTo((x + 0.1) * W, 0, x * W, L * 0.4); g.stroke(); }
    if (back) { g.fillStyle = '#e03131'; g.beginPath(); g.moveTo(0, L * 0.17); g.lineTo(W * 0.34, -L * 0.04); g.lineTo(W * 0.13, -L * 0.04); g.lineTo(W * 0.13, -L * 0.17); g.lineTo(-W * 0.13, -L * 0.17); g.lineTo(-W * 0.13, -L * 0.04); g.lineTo(-W * 0.34, -L * 0.04); g.closePath(); g.fill(); }
  } else { g.strokeStyle = '#ffd8a8'; g.lineWidth = Math.max(1, L * 0.018); g.lineCap = 'round'; for (const y of [-0.25, 0, 0.25]) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-W * 0.24 * s, (y - 0.055) * L); g.lineTo(W * 0.24 * s, (y + 0.055) * L); g.stroke(); } }
}

export interface Pick { /** 버튼과 같은 번호 */ no: number; from: number; path: number[]; to: number }
export interface YutView {
  men: Man[][];
  /** 막 던진 것 · 막 옮긴 것과 그것이 시작한 때 (놀이 시각). 지난 일이면 0 */
  last: LastThrow | null; lastAt: number; moved: LastMove | null; movedAt: number;
  picks: Pick[]; mySide: number; now: number; word: string; sub: string; back: boolean;
}
/** 옮기는 그림의 길이 */
export const hopMs = (m: LastMove | null) => (m ? m.path.length * STEP_MS : 0);
/** 윷가락이 판 가운데에 머무는 끝 · 접시로 가는 끝 */
const HOLD = THROW_MS + 260; export const THROW_END = HOLD + 260;
const ease = (p: number) => 1 - (1 - p) ** 3;
const wob = (at: number, i: number) => ((Math.sin(at * 0.013 + i * 12.9898) * 43758.5453) % 1);

export function drawYut(g: G, w: number, h: number, v: YutView, ps: Particles, mk: MakeCanvas, k: number) {
  const l = layYut(w, h); const { now } = v; const full = ps.full; const r = l.s * 0.052;
  // 멍석 접시
  const T = l.tray; box(g, T.x, T.y, T.w, T.h, 14); g.fillStyle = '#c99a5b'; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(95,55,15,.35)'; g.lineWidth = 2; for (let i = -T.h; i < T.w + T.h; i += 9) { g.beginPath(); g.moveTo(T.x + i, T.y); g.lineTo(T.x + i + T.h, T.y + T.h); g.moveTo(T.x + i + T.h, T.y); g.lineTo(T.x + i, T.y + T.h); g.stroke(); } g.restore();
  box(g, T.x + 2, T.y + 2, T.w - 4, T.h - 4, 12); g.strokeStyle = '#7a4a1a'; g.lineWidth = 3; g.stroke();
  g.drawImage(boardSprite(mk, l, k), l.bx - 12, l.by - 12, l.b + 24, l.b + 24);

  const mt = v.movedAt ? now - v.movedAt : Infinity; const hop = hopMs(v.moved); const moving = !!v.moved && mt < hop + 520;
  const M = v.moved; const pulse = 0.5 + 0.5 * Math.sin(now / 210);
  // 갈 수 있는 길
  if (!moving) for (const p of v.picks) {
    const e = ptAt(l, p.to); g.save(); g.fillStyle = SIDE[v.mySide % 8]?.[0] ?? '#e03131'; g.globalAlpha = 0.75; for (const s of p.path.slice(0, -1)) { const q = ptAt(l, s); g.beginPath(); g.arc(q.x, q.y, r * 0.3, 0, TAU); g.fill(); } g.globalAlpha = 1;
    g.strokeStyle = '#ffd43b'; g.lineWidth = r * 0.26; g.setLineDash([r * 0.6, r * 0.4]); g.lineDashOffset = -now / 40; g.beginPath(); g.arc(e.x, e.y, r * (1.25 + 0.14 * pulse), 0, TAU); g.stroke(); g.setLineDash([]); g.restore();
  }
  // 말: 아래쪽 것이 앞으로 오게
  interface Item { y: number; draw: () => void }
  const items: Item[] = [];
  // 상대 방해를 끈 판에서는 다른 편 말이 한 자리에 같이 선다: 안 가리게 옆으로 조금씩 비켜 그린다
  const here = new Map<number, number[]>(); v.men.forEach((list, side) => { for (const m of list) if (m.at !== HOME && m.at !== OUT && !here.get(m.at)?.includes(side)) here.set(m.at, [...(here.get(m.at) ?? []), side]); });
  const aside = (at: number, side: number) => { const l2 = here.get(at) ?? [side]; return (l2.indexOf(side) - (l2.length - 1) / 2) * r * Math.min(1.1, 2.6 / l2.length); };
  v.men.forEach((list, side) => {
    const at = new Map<number, number>();
    list.forEach((m, i) => { if (m.at === HOME || m.at === OUT) return; if (moving && M && M.side === side && M.men.includes(i)) return; at.set(m.at, (at.get(m.at) ?? 0) + 1); });
    for (const [a, n] of at) { const p = ptAt(l, a); const dx = aside(a, side); const can = !moving && side === v.mySide && v.picks.some((x) => x.from === a); items.push({ y: p.y + (can ? 1 : 0), draw: () => drawMan(g, p.x + dx, p.y, r, side, { n, ...(can ? { glow: pulse, lift: r * 0.2 * pulse } : {}) }) }); }
  });
  if (!moving && v.picks.some((x) => x.from === HOME)) { const p = ptAt(l, HOME); items.push({ y: p.y + 1, draw: () => drawMan(g, p.x, p.y, r, v.mySide, { glow: pulse, lift: r * 0.2 * pulse }) }); }
  if (moving && M) {
    const i = Math.min(M.path.length - 1, Math.floor(mt / STEP_MS)); const f = Math.min(1, (mt - i * STEP_MS) / STEP_MS); const a = ptAt(l, i === 0 ? M.from : M.path[i - 1]); const b = ptAt(l, M.path[i]); const e = f < 1 ? f * f * (3 - 2 * f) : 1; const x = a.x + (b.x - a.x) * e; const y = a.y + (b.y - a.y) * e;
    const over = Math.max(0, mt - hop); const gone = M.path[M.path.length - 1] === OUT; const lift = Math.sin(Math.PI * f) * r * 1.5 + (gone ? over * 0.09 * (r / 12) : 0);
    const stay = gone ? 0 : (v.men[M.side] ?? []).filter((m, j) => m.at === M.path[M.path.length - 1] && !M.men.includes(j)).length;
    if (!(gone && over > 480)) items.push({ y: y + 2, draw: () => drawMan(g, x, y - (stay && mt < hop && i === M.path.length - 1 ? r * 0.3 * stay * f : 0), r, M.side, { n: M.men.length + (over > 0 ? stay : 0), lift, alpha: gone ? Math.max(0, 1 - over / 480) : 1, turn: gone ? over / 160 : 0 }) });
    // 잡힌 말: 튕겨서 집으로
    const end = ptAt(l, M.path[M.path.length - 1]); const bySide = new Map<number, number>(); for (const c of M.caught) bySide.set(c.side, (bySide.get(c.side) ?? 0) + 1);
    for (const [s, n] of bySide) { const p = Math.min(1, over / 520); items.push({ y: end.y + (over > 0 ? 200 : -1), draw: () => drawMan(g, end.x + (l.tall ? 0.3 : 0.5) * l.s * p * (end.x > l.x + l.s / 2 ? -1 : 1), end.y + p * p * l.s * 0.35, r, s, { n, lift: Math.sin(Math.PI * Math.min(1, p * 1.1)) * l.s * 0.28, turn: p * 9, alpha: 1 - p * p }) }); }
  }
  for (const it of items.sort((a, b) => a.y - b.y)) it.draw();
  // 버튼 번호
  if (!moving) for (const p of v.picks) { const e = ptAt(l, p.to); const o = p.to === OUT ? 0 : r * 1.25; const x = Math.min(w - r, e.x + (e.x > l.x + l.s * 0.8 ? -o : o)); const y = e.y - r * 0.9; g.fillStyle = '#212529'; g.beginPath(); g.arc(x, y, r * 0.72, 0, TAU); g.fill(); g.strokeStyle = '#ffd43b'; g.lineWidth = r * 0.14; g.stroke(); g.fillStyle = '#fff'; g.font = `900 ${r * 0.98}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${p.no}`, x, y + r * 0.05); }
  ps.draw(g);

  // 윷가락
  if (!v.last) return;
  const L = v.last; const t = v.lastAt ? now - v.lastAt : Infinity; const cx = l.bx + l.b / 2; const cy = l.by + l.b / 2; const big = Math.min(l.b * 0.46, 190); const sm = l.tall ? Math.min(T.h * 0.8, 58) : Math.min(T.w * 0.56, T.h * 0.34, 78);
  const back = t < HOLD ? 0 : Math.min(1, (t - HOLD) / 260); const show = t < HOLD + 260;
  if (show) { g.save(); g.globalAlpha = 0.5 * Math.min(1, t / 180) * (1 - back); box(g, l.bx, l.by, l.b, l.b, l.b * 0.05); g.fillStyle = '#1b1035'; g.fill(); g.restore(); }
  const land = THROW_MS * 0.78;
  for (let i = 0; i < 4; i++) {
    const d = i * 45; const p = Math.max(0, Math.min(1, (t - d) / (land - d))); const j = wob(L.at, i); const out = L.nak && i === 3; const spread = big * 0.36;
    const hx = cx + (i - 1.5) * spread + (out ? l.b * 0.32 : 0); const hy = cy + j * big * 0.12 + (out ? l.b * 0.3 : 0); const ha = j * 0.32 + (out ? 1.1 : 0);
    let x = hx; let y = hy; let a = ha; let z = 1; let flat = L.flat[i]; let tilt = 1;
    if (p < 1) { const e = p; x = cx + (hx - cx) * ease(e) + (i - 1.5) * 9 * (1 - e); y = l.by + l.b * 1.02 + (hy - l.by - l.b * 1.02) * e - Math.sin(Math.PI * e) * l.b * 0.52; a = ha + (1 - e) * (i % 2 ? 8 : -9); z = 0.72 + Math.sin(Math.PI * e) * 0.5 + 0.28 * e; const f = (1 - e) * (13 + i * 2); tilt = full ? Math.max(0.18, Math.abs(Math.cos(f))) : 1; flat = Math.floor(f / Math.PI + 0.5) % 2 ? !L.flat[i] : L.flat[i]; }
    else if (t - land < 200 && full) { const q = (t - land) / 200; y -= Math.sin(Math.PI * q) * big * 0.12; a += Math.sin(q * TAU) * 0.1 * (1 - q); }
    if (back > 0) { const e = ease(back); const n = sm / big; const tx = l.tall ? T.x + 14 + sm * 0.16 + i * sm * 0.32 : T.x + T.w / 2 + (i - 1.5) * sm * 0.31; const ty = l.tall ? T.y + T.h / 2 : T.y + T.h * 0.42; x += (tx - x) * e; y += (ty - y) * e; a *= 1 - e * 0.75; z += (n - z) * e; }
    g.save(); g.translate(x, y); g.rotate(a); if (show && full) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = p < 1 ? 14 : 4; } g.scale(z * tilt, z); drawStick(g, big, flat, i === 0 && v.back); g.restore();
  }
  // 나온 것
  const said = (x: number, y: number, size: number, text: string, color: string, sub = '') => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.2; g.strokeStyle = 'rgba(40,15,0,.8)'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); if (sub) { g.font = `800 ${Math.max(11, size * 0.42)}px system-ui, sans-serif`; g.lineWidth = Math.max(3, size * 0.1); g.strokeText(sub, x, y + size * 0.78); g.fillStyle = '#fff'; g.fillText(sub, x, y + size * 0.78); } };
  const col = L.nak || L.v === -1 ? '#ffc9c9' : L.v >= 4 ? '#ffe066' : '#fff';
  if (show && t >= land + 60) { const p = Math.min(1, (t - land - 60) / 170); g.save(); g.globalAlpha = 1 - back; said(cx, l.by + l.b * 0.2, l.b * 0.17 * (0.5 + 0.5 * ease(p) + 0.16 * Math.sin(Math.PI * p)), v.word, col, v.sub); g.restore(); }
  else if (t >= HOLD + 160 && back >= 1) { if (l.tall) { const s0 = Math.min(26, T.h * 0.4); said(T.x + 14 + sm * 1.55 + Math.max(24, (T.w - sm * 1.55 - 14) * 0.42), T.y + T.h / 2 - s0 * 0.3, s0, v.word, col, v.sub); } else said(T.x + T.w / 2, T.y + T.h * 0.72, Math.min(28, T.w * 0.24), v.word, col, v.sub); }
}
