// 🪢 줄다리기 그림: 땅 넷(운동장 · 갯벌 · 얼음 호수 · 달밤 잔치) · 줄을 당기는 식구들 · 도우미 곰 · 황소 · 매듭이 오는 줄. 모두 우리가 새로 그린 것이다.
// 약한 폰을 위해: 뒤 그림은 한 번만 그려 두고, 얼굴도 작은 그림으로 만들어 두고 쓴다.
import type { Side, TugNote, TugSong } from '../../engine/mini/tug';
import { paintFace } from '../faces';
import { label } from './siegeArt';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2; const FONT = 'system-ui, sans-serif'; const INK = '#2b1d33';
export const TEAM = [{ main: '#2f74d0', dark: '#1c4e96', soft: '#a9cdfb' }, { main: '#fdfdfd', dark: '#aab4c2', soft: '#ffffff' }] as const;

export interface Puller { id: string; face: string; acc: string; bg: string; me: boolean; bear?: boolean }
export interface Frame {
  w: number; h: number;
  /** 위: 줄다리기 마당의 높이 · 땅 높이 · 사람 얼굴 크기 */
  sh: number; ground: number; face: number;
  /** 줄이 ±1 일 때 옮겨 가는 거리 */
  go: number;
  /** 아래: 매듭이 오는 줄의 가운데 높이 · 손의 자리 · 매듭 크기 */
  ly: number; hx: number; kn: number;
}
export function frameTug(w: number, h: number, n: number): Frame {
  const lane = Math.max(Math.min(64, h * 0.45), Math.min(150, h * 0.34)); const sh = h - lane; const go = w * 0.13;
  // 얼굴은 한 편이 다 들어가는 크기로. 둘씩 엇갈려 서니 조금 겹쳐도 된다
  const face = Math.max(24, Math.min(sh * 0.3, 74, ((w / 2 - w * 0.05 - go * 0.8) / Math.max(1.6, n * 0.62 + 0.5))));
  return { w, h, sh, ground: sh - Math.max(8, sh * 0.07), face, go, ly: sh + lane * 0.5, hx: Math.max(46, w * 0.2), kn: Math.min(30, lane * 0.23) };
}

// ═══ 뒤 그림 (한 번만) ═══
const backs = new Map<string, HTMLCanvasElement>();
function backdrop(f: Frame, bd: number, k: number): HTMLCanvasElement | null {
  const key = `${bd}:${Math.round(f.w)}:${Math.round(f.h)}:${k}`; const old = backs.get(key); if (old) return old;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(f.w * k)); c.height = Math.max(1, Math.round(f.h * k)); const g = c.getContext('2d'); if (!g) return null;
  g.setTransform(k, 0, 0, k, 0, 0); paintBack(g, f, bd); if (backs.size > 3) backs.clear(); backs.set(key, c); return c;
}
const grad = (g: G, y0: number, y1: number, ...cs: string[]) => { const x = g.createLinearGradient(0, y0, 0, y1); cs.forEach((c, i) => x.addColorStop(i / (cs.length - 1), c)); return x; };
const blob = (g: G, x: number, y: number, rx: number, ry: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
function paintBack(g: G, f: Frame, bd: number) {
  const { w, sh, h } = f; const top = f.ground - f.face * 0.42; const S = sh / 260;
  const rnd = (() => { let s = 7 + bd * 31; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  if (bd === 1) { // 갯벌: 노을 진 바다와 게
    g.fillStyle = grad(g, 0, top, '#ffb37a', '#ffd9a0', '#ffeccb'); g.fillRect(0, 0, w, sh); blob(g, w * 0.76, top - 8 * S, 34 * S, 34 * S, '#ff8a5c');
    g.fillStyle = '#6fb3c9'; g.fillRect(0, top - 16 * S, w, 20 * S); g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 9; i++) g.fillRect(rnd() * w, top - 14 * S + rnd() * 14 * S, 26 * S, 2 * S);
    g.fillStyle = '#8a6b57'; g.beginPath(); g.moveTo(0, top - 12 * S); g.quadraticCurveTo(w * 0.12, top - 34 * S, w * 0.28, top - 10 * S); g.lineTo(0, top); g.fill();
    g.fillStyle = grad(g, top, sh, '#a98a72', '#7d6350'); g.fillRect(0, top, w, sh - top);
    for (let i = 0; i < 16; i++) blob(g, rnd() * w, top + 6 + rnd() * (sh - top - 8), (6 + rnd() * 16) * S, 3 * S, i % 2 ? 'rgba(60,42,32,.35)' : 'rgba(255,240,220,.22)');
    for (const [x, y] of [[0.09, 0.72], [0.93, 0.6]] as const) { const cx = w * x; const cy = top + (sh - top) * y; g.strokeStyle = '#c0392b'; g.lineWidth = 2 * S; for (const d of [-1, 1]) for (const a of [0.2, 0.7]) { g.beginPath(); g.moveTo(cx + d * 6 * S, cy); g.lineTo(cx + d * 13 * S, cy + (a * 8 - 3) * S); g.stroke(); } blob(g, cx, cy, 8 * S, 5.5 * S, '#e8553f'); for (const d of [-1, 1]) { blob(g, cx + d * 11 * S, cy - 6 * S, 3.6 * S, 3 * S, '#e8553f'); blob(g, cx + d * 3 * S, cy - 6 * S, 1.8 * S, 1.8 * S, '#2b1d33'); } }
  } else if (bd === 2) { // 얼음 호수: 눈 덮인 산과 소나무
    g.fillStyle = grad(g, 0, top, '#9fd4f7', '#dff2fd'); g.fillRect(0, 0, w, sh);
    for (const [x, r, y] of [[0.2, 0.34, 96], [0.62, 0.4, 124], [0.95, 0.3, 84]] as const) { g.fillStyle = '#86aecb'; g.beginPath(); g.moveTo(w * (x - r), top); g.lineTo(w * x, top - y * S); g.lineTo(w * (x + r), top); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * (x - r * 0.3), top - y * 0.7 * S); g.lineTo(w * x, top - y * S); g.lineTo(w * (x + r * 0.3), top - y * 0.7 * S); g.lineTo(w * (x + r * 0.1), top - y * 0.76 * S); g.lineTo(w * x, top - y * 0.66 * S); g.lineTo(w * (x - r * 0.12), top - y * 0.76 * S); g.fill(); }
    for (const x of [0.04, 0.13, 0.86, 0.96]) for (let i = 0; i < 3; i++) { const y = top - i * 15 * S; const r = (17 - i * 4) * S; g.fillStyle = '#2f7d63'; g.beginPath(); g.moveTo(w * x - r, y); g.lineTo(w * x, y - 24 * S); g.lineTo(w * x + r, y); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * x - r * 0.45, y - 13 * S); g.lineTo(w * x, y - 24 * S); g.lineTo(w * x + r * 0.45, y - 13 * S); g.fill(); }
    g.fillStyle = grad(g, top, sh, '#e9f8ff', '#a9dbf3'); g.fillRect(0, top, w, sh - top); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2 * S; for (let i = 0; i < 9; i++) { const x = rnd() * w; const y = top + 5 + rnd() * (sh - top - 8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 * S, y - 7 * S); g.stroke(); }
    for (let i = 0; i < 26; i++) blob(g, rnd() * w, rnd() * top, 1.8 * S, 1.8 * S, '#fff');
  } else if (bd === 3) { // 달밤 잔치: 보름달과 등불
    g.fillStyle = grad(g, 0, top, '#1b1f4e', '#4a3a86', '#8a5a9c'); g.fillRect(0, 0, w, sh); for (let i = 0; i < 40; i++) blob(g, rnd() * w, rnd() * top * 0.8, 1.1, 1.1, 'rgba(255,255,255,.75)');
    blob(g, w * 0.5, sh * 0.2, 44 * S, 44 * S, 'rgba(255,240,180,.22)'); blob(g, w * 0.5, sh * 0.2, 32 * S, 32 * S, '#ffeaa0'); blob(g, w * 0.5 - 10 * S, sh * 0.2 - 6 * S, 6 * S, 5 * S, '#f3d57e'); blob(g, w * 0.5 + 9 * S, sh * 0.2 + 8 * S, 8 * S, 6 * S, '#f3d57e');
    g.fillStyle = '#2a2350'; for (const [x, r] of [[0.08, 60], [0.9, 72]] as const) { g.beginPath(); g.moveTo(w * x - r * S, top); g.lineTo(w * x - r * 0.8 * S, top - 30 * S); g.quadraticCurveTo(w * x, top - 58 * S, w * x + r * 0.8 * S, top - 30 * S); g.lineTo(w * x + r * S, top); g.fill(); g.fillStyle = '#ffcf6b'; g.fillRect(w * x - 8 * S, top - 20 * S, 16 * S, 13 * S); g.fillStyle = '#2a2350'; }
    string(g, w, sh * 0.07, 24 * S, 9, (x, y, i) => { g.shadowColor = '#ffb347'; g.shadowBlur = 10 * S; blob(g, x, y + 9 * S, 7.5 * S, 9 * S, ['#ff6b5e', '#ffd43b', '#69db7c'][i % 3]); g.shadowBlur = 0; g.fillStyle = INK; g.fillRect(x - 3.5 * S, y - 1.5 * S, 7 * S, 3 * S); });
    g.fillStyle = grad(g, top, sh, '#6e8a4e', '#3f5636'); g.fillRect(0, top, w, sh - top);
  } else { // 가을 운동회: 단풍 산과 만국기 같은 깃발 줄
    g.fillStyle = grad(g, 0, top, '#6cc0f5', '#cdebfd'); g.fillRect(0, 0, w, sh); for (const [x, y, r] of [[0.16, 0.24, 20], [0.8, 0.32, 17]] as const) for (const d of [-1, 0, 1]) blob(g, w * x + d * r * S, sh * y + Math.abs(d) * 5 * S, r * S, r * 0.72 * S, 'rgba(255,255,255,.9)');
    for (let i = 0; i < 15; i++) blob(g, (w * i) / 14, top - 2 * S, 32 * S, (22 + rnd() * 24) * S, ['#e8743b', '#f0a63a', '#c94f3d', '#8fae4b'][i % 4]);
    string(g, w, sh * 0.05, 26 * S, 13, (x, y, i) => { g.fillStyle = ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#f783ac'][i % 5]; g.beginPath(); g.moveTo(x - 8 * S, y); g.lineTo(x + 8 * S, y); g.lineTo(x, y + 17 * S); g.fill(); });
    g.fillStyle = grad(g, top, sh, '#eec98d', '#d29d5c'); g.fillRect(0, top, w, sh - top); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, top + 5 * S, w, 3 * S); for (let i = 0; i < 20; i++) blob(g, rnd() * w, top + 10 + rnd() * (sh - top - 10), 2.4 * S, 1.3 * S, 'rgba(120,80,40,.4)');
  }
  // 아래 칸: 멍석
  g.fillStyle = grad(g, sh, h, '#4b3324', '#2f1f17'); g.fillRect(0, sh, w, h - sh); g.strokeStyle = 'rgba(255,220,170,.09)'; g.lineWidth = 2; for (let x = -h; x < w; x += 14) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + (h - sh), sh); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, sh, w, 3);
}
/** 처진 줄에 무엇을 매단다 */
function string(g: G, w: number, y: number, sag: number, n: number, one: (x: number, y: number, i: number) => void) {
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(w / 2, y + sag * 2, w, y); g.stroke(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; one(u * w, y + sag * 4 * u * (1 - u), i); }
}
export function drawBack(g: G, f: Frame, bd: number): void {
  const k = Math.min(2, Math.max(1, Math.abs(g.getTransform?.().a ?? 1))); const b = backdrop(f, bd, k); if (b) g.drawImage(b, 0, 0, f.w, f.h);
}

// ═══ 사람 ═══
const heads = new Map<string, { c: HTMLCanvasElement; done: boolean }>();
/** 동그란 얼굴을 한 번 그려 두고 쓴다 (얼굴 그림을 장면마다 풀지 않게) */
function head(p: Puller, side: Side, size: number): HTMLCanvasElement | null {
  const px = Math.round(size * 2); const key = `${p.bear ? 'bear' : p.face}|${p.acc}|${p.bg}|${side}|${px}`; let e = heads.get(key);
  if (!e || !e.done) {
    if (!e) { if (heads.size > 40) heads.clear(); e = { c: document.createElement('canvas'), done: false }; e.c.width = px; e.c.height = Math.round(px * 1.3); heads.set(key, e); }
    const g = e.c.getContext('2d'); if (!g) return null; const r = px * 0.44; const x = px / 2; const y = px * 0.82; g.clearRect(0, 0, px, px * 1.3);
    if (p.bear) { bearFace(g, x, y, r); e.done = true; } else { blob(g, x, y, r, r, p.bg || '#ffe8cc'); g.lineWidth = px * 0.035; g.strokeStyle = INK; g.stroke(); e.done = paintFace(g, p.face, x, y, r * 1.86, p.acc); }
    // 머리띠: 청군은 파랑, 백군은 하양
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = TEAM[side].main; g.fillRect(0, y - r * 0.72, px, r * 0.24); g.fillStyle = TEAM[side].dark; g.fillRect(0, y - r * 0.5, px, r * 0.05); g.fillRect(0, y - r * 0.74, px, r * 0.04); g.restore();
  }
  return e.c;
}
function bearFace(g: G, x: number, y: number, r: number) {
  g.strokeStyle = INK; g.lineWidth = r * 0.08; for (const d of [-1, 1]) { blob(g, x + d * r * 0.68, y - r * 0.72, r * 0.3, r * 0.3, '#a9713f'); g.stroke(); blob(g, x + d * r * 0.68, y - r * 0.72, r * 0.15, r * 0.15, '#f3c79b'); }
  blob(g, x, y, r, r * 0.94, '#b87c46'); g.stroke(); blob(g, x, y + r * 0.34, r * 0.44, r * 0.34, '#f6dcb8'); blob(g, x, y + r * 0.16, r * 0.15, r * 0.1, INK);
  for (const d of [-1, 1]) { blob(g, x + d * r * 0.36, y - r * 0.1, r * 0.09, r * 0.11, INK); blob(g, x + d * r * 0.62, y + r * 0.22, r * 0.14, r * 0.09, 'rgba(255,120,100,.55)'); }
  g.strokeStyle = INK; g.lineWidth = r * 0.07; g.beginPath(); g.arc(x, y + r * 0.3, r * 0.16, 0.2, Math.PI - 0.2); g.stroke();
}
export interface Pose {
  /** 줄을 당기는 순간 1, 풀리면 0 */
  heave: number;
  /** 0 당기는 중 · 이겼다 (1 까지) · 졌다 (1 까지) */
  win: number; fall: number; t: number;
  /** 막 옮긴 묶음에서 맞힌 정도 0~9 */
  q: number;
}
/** 사람 하나. x = 발 가운데. 청군은 왼쪽으로, 백군은 오른쪽으로 눕는다. 줄은 hand 높이에 있다 */
export function drawPuller(g: G, f: Frame, p: Puller, side: Side, x: number, back: boolean, k: number, o: Pose): void {
  const s = f.face; const d = side === 0 ? -1 : 1; const T = TEAM[side]; const y = f.ground - (back ? s * 0.16 : 0); const hop = o.win * Math.abs(Math.sin(o.t / 170 + k * 0.9)) * s * 0.34;
  blob(g, x, y + 1, s * 0.44, s * 0.08, 'rgba(0,0,0,.24)'); g.save(); g.translate(x, y - hop);
  if (o.fall > 0) { g.rotate(-d * o.fall * 1.25); g.translate(0, -o.fall * s * 0.08); }
  const lean = o.win > 0 ? 0 : (0.3 + 0.34 * o.heave * (0.55 + o.q / 20)) * d * (1 - o.fall); const bob = o.win > 0 ? 0 : o.heave * s * 0.05;
  const hip = { x: lean * s * 0.42, y: -s * 0.34 + bob }; const neck = { x: hip.x + Math.sin(lean) * s * 0.52, y: hip.y - Math.cos(lean) * s * 0.42 }; const line = (w: number, c: string, ...pt: number[]) => { g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pt[0], pt[1]); for (let i = 2; i < pt.length; i += 2) g.lineTo(pt[i], pt[i + 1]); g.stroke(); };
  // 다리는 줄 쪽으로 버틴다
  for (const c of [INK, '#5b4a78']) { const w = c === INK ? s * 0.22 : s * 0.15; line(w, c, hip.x, hip.y, -d * s * 0.2, -s * 0.16, -d * s * 0.24, 0); line(w, c, hip.x, hip.y, d * s * 0.16, -s * 0.18, d * s * 0.1, 0); }
  for (const c of [INK, T.main]) line(c === INK ? s * 0.42 : s * 0.34, c, hip.x, hip.y - s * 0.02, neck.x, neck.y + s * 0.08);
  // 팔: 당길 때는 줄을 잡고, 이기면 만세
  const hy = -s * 0.52; const skin = p.bear ? '#b87c46' : '#ffd8b0'; if (o.win > 0) for (const c of [INK, skin]) for (const e of [-1, 1]) line(c === INK ? s * 0.18 : s * 0.11, c, neck.x + e * s * 0.14, neck.y + s * 0.1, neck.x + e * s * 0.42, neck.y - s * 0.34);
  else for (const c of [INK, skin]) line(c === INK ? s * 0.18 : s * 0.11, c, neck.x, neck.y + s * 0.14, -d * s * (0.3 - 0.16 * o.heave), hy, -d * s * (0.4 - 0.12 * o.heave), hy);
  const h = head(p, side, s); if (h) { const sz = s * 1.02; g.save(); g.translate(neck.x + Math.sin(lean) * s * 0.24, neck.y - s * 0.3); g.rotate(lean * 0.35); g.drawImage(h, -sz / 2, -sz * 0.82, sz, sz * 1.3); g.restore(); }
  // 힘쓰는 표정 대신 땀방울과 콧김
  if (o.heave > 0.5 && o.q >= 7 && !o.win && !o.fall) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const a of [0, 1]) { g.beginPath(); g.ellipse(neck.x - d * s * (0.5 + 0.12 * a), neck.y - s * (0.42 + 0.2 * a), s * 0.07, s * 0.045, 0, 0, TAU); g.fill(); } }
  if (p.me) { const y0 = neck.y - s * 1.16 - Math.abs(Math.sin(o.t / 260)) * s * 0.08; g.fillStyle = '#ffd43b'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(neck.x - s * 0.16, y0 - s * 0.2); g.lineTo(neck.x + s * 0.16, y0 - s * 0.2); g.lineTo(neck.x, y0); g.closePath(); g.stroke(); g.fill(); }
  g.restore();
}
/** 한 편이 서는 자리: 가운데에서 k 번째 */
export const placeOf = (f: Frame, side: Side, k: number, n: number, pos: number) => { const d = side === 0 ? -1 : 1; const from = f.w * 0.055 + f.face * 0.45; const room = f.w / 2 - from - f.face * 0.8 - f.go * 0.6; const step = n > 1 ? Math.min(f.face * 0.98, room / (n - 1)) : 0; return f.w / 2 + pos * f.go + d * (from + k * step); };

/** 줄 · 빨간 리본 · 가운데 금과 이기는 금 */
export function drawRope(g: G, f: Frame, pos: number, heave: number, t: number, gone: boolean): void {
  const y = f.ground - f.face * 0.52; const c = f.w / 2 + pos * f.go;
  for (const e of [-1, 0, 1]) { const x = f.w / 2 + e * f.go; g.strokeStyle = e === 0 ? 'rgba(255,255,255,.9)' : e < 0 ? TEAM[0].main : '#ffffff'; g.lineWidth = e === 0 ? 3 : 4; g.setLineDash(e === 0 ? [] : [7, 5]); g.beginPath(); g.moveTo(x, f.ground - f.face * 0.34); g.lineTo(x, f.sh - 4); g.stroke(); } g.setLineDash([]);
  const wob = (1 - heave) * f.face * 0.05; const path = () => { g.beginPath(); for (let i = 0; i <= 24; i++) { const x = (f.w * i) / 24; const yy = y + Math.sin(i * 0.9 + t / 90) * wob; if (i) g.lineTo(x, yy); else g.moveTo(x, yy); } g.stroke(); };
  g.lineCap = 'butt'; const z = Math.max(5, f.face * 0.13); g.strokeStyle = INK; g.lineWidth = z + 3; path(); g.strokeStyle = '#d9a860'; g.lineWidth = z; path(); g.strokeStyle = 'rgba(110,66,22,.55)'; g.lineWidth = z; g.setLineDash([2, z * 0.95]); g.lineDashOffset = -pos * f.go; path(); g.setLineDash([]); g.lineDashOffset = 0;
  if (gone) return; const r = f.face * 0.2; g.fillStyle = '#e03131'; g.strokeStyle = INK; g.lineWidth = 2; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(c, y); g.lineTo(c + e * r, y + r * 1.9 + Math.sin(t / 120 + e) * 2); g.lineTo(c + e * r * 0.2, y + r * 1.5); g.closePath(); g.stroke(); g.fill(); } blob(g, c, y, r * 0.62, r * 0.62, '#ff6b6b'); g.stroke();
}

/** 황소의 기운: 우리 편 뒤에서 금빛으로 달린다 */
export function drawBull(g: G, f: Frame, side: Side, a: number, t: number): void {
  const d = side === 0 ? -1 : 1; const s = Math.min(f.sh * 0.62, f.w * 0.42); const run = Math.sin(t / 75); const x = f.w / 2 + d * (f.w / 2 - s * 0.7); const y = f.ground - s * 0.5 - Math.max(0, Math.min(f.face * 0.75, f.sh - s * 1.5)) + Math.abs(run) * s * 0.03;
  g.save(); g.globalAlpha = 0.86 * a; g.translate(x, y); g.scale(d, 1); g.scale(0.8 + 0.2 * a, 0.8 + 0.2 * a);
  const glow = g.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 0.85); glow.addColorStop(0, 'rgba(255,214,90,.75)'); glow.addColorStop(1, 'rgba(255,180,40,0)'); g.fillStyle = glow; g.fillRect(-s, -s, s * 2, s * 2);
  const gold = '#f7b52b'; const dark = '#a85a10'; g.strokeStyle = dark; g.lineWidth = s * 0.025; g.lineJoin = 'round';
  for (const [lx, ph] of [[-0.3, 1], [-0.16, -1], [0.16, 1], [0.28, -1]] as const) { g.save(); g.translate(lx * s, s * 0.16); g.rotate(run * ph * 0.45); g.fillStyle = '#e39a1c'; g.beginPath(); g.roundRect(-s * 0.045, 0, s * 0.09, s * 0.33, s * 0.03); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = gold; g.beginPath(); g.moveTo(-s * 0.42, s * 0.02); g.quadraticCurveTo(-s * 0.4, -s * 0.2, -s * 0.12, -s * 0.19); g.quadraticCurveTo(s * 0.06, -s * 0.34, s * 0.26, -s * 0.24); g.quadraticCurveTo(s * 0.42, -s * 0.1, s * 0.34, s * 0.16); g.quadraticCurveTo(0, s * 0.3, -s * 0.34, s * 0.2); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-s * 0.41, -s * 0.02); g.quadraticCurveTo(-s * 0.58, -s * 0.12 + run * s * 0.05, -s * 0.52, s * 0.12); g.stroke();
  // 머리: 앞으로 숙이고 콧김을 뿜는다
  g.save(); g.translate(s * 0.42, -s * 0.06 + run * s * 0.015); g.rotate(0.22); g.fillStyle = gold; g.beginPath(); g.ellipse(0, 0, s * 0.15, s * 0.18, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffe3a1'; g.beginPath(); g.ellipse(s * 0.05, s * 0.11, s * 0.11, s * 0.085, 0, 0, TAU); g.fill(); g.stroke(); blob(g, s * 0.02, s * 0.11, s * 0.016, s * 0.022, dark); blob(g, s * 0.09, s * 0.11, s * 0.016, s * 0.022, dark);
  g.fillStyle = '#fffbe8'; g.strokeStyle = dark; for (const [hx, e] of [[-0.09, -1], [0.1, 1]] as const) { g.beginPath(); g.moveTo(hx * s, -s * 0.13); g.quadraticCurveTo((hx + e * 0.13) * s, -s * 0.17, (hx + e * 0.12) * s, -s * 0.32); g.quadraticCurveTo((hx + e * 0.03) * s, -s * 0.24, (hx - e * 0.05) * s, -s * 0.15); g.closePath(); g.fill(); g.stroke(); }
  g.lineWidth = s * 0.03; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.08, -s * 0.07); g.lineTo(-s * 0.01, -s * 0.035); g.moveTo(s * 0.12, -s * 0.07); g.lineTo(s * 0.06, -s * 0.035); g.stroke(); blob(g, -s * 0.03, -s * 0.01, s * 0.02, s * 0.026, '#7a1f0c'); blob(g, s * 0.085, -s * 0.01, s * 0.02, s * 0.026, '#7a1f0c'); g.restore();
  g.fillStyle = 'rgba(255,244,214,.8)'; for (let i = 0; i < 5; i++) { const u = (t / 420 + i / 5) % 1; g.globalAlpha = a * 0.7 * (1 - u); g.beginPath(); g.arc(-s * (0.3 + u * 0.4), s * (0.42 - u * 0.12), s * (0.03 + u * 0.06), 0, TAU); g.fill(); }
  g.restore();
}

/** 위 양쪽: 이긴 판의 별과 기합 띠 */
export function drawTop(g: G, f: Frame, side: Side, o: { mine: boolean; gi: number; bull: number; t: number }): void {
  const bw = Math.min(150, f.w * 0.36); const bh = Math.max(11, Math.min(16, f.sh * 0.06)); const x = side === 0 ? 8 : f.w - 8 - bw; const y = 8; const T = TEAM[side]; const hot = o.bull > 0;
  g.fillStyle = 'rgba(20,16,32,.62)'; g.beginPath(); g.roundRect(x, y, bw, bh, bh / 2); g.fill(); const fw = Math.max(bh, bw * (hot ? 1 : o.gi)); g.fillStyle = hot ? (Math.sin(o.t / 60) > 0 ? '#ffe066' : '#ff922b') : T.main; g.beginPath(); g.roundRect(side === 0 ? x : x + bw - fw, y, fw, bh, bh / 2); g.fill(); g.strokeStyle = o.mine ? '#ffd43b' : 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, bw, bh, bh / 2); g.stroke();
  g.font = `800 ${Math.max(12, bh * 0.98)}px ${FONT}`; g.textBaseline = 'top'; g.textAlign = side === 0 ? 'left' : 'right'; const s = hot ? '황소 힘!' : o.mine ? '우리 편 기합' : '기합'; const tx = side === 0 ? x + 4 : x + bw - 4; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(s, tx, y + bh + 3); g.fillStyle = hot ? '#ffe066' : '#fff'; g.fillText(s, tx, y + bh + 3);
}

// ═══ 매듭이 오는 줄 ═══
/** 화면에 보이는 앞의 ms */
export const AHEAD = { easy: 2_300, normal: 1_900, hard: 1_600 } as const;
export function drawLane(g: G, f: Frame, s: TugSong, o: { t: number; got: number[]; hold: number; press: number; ahead: number; blind: boolean; rolls: number; soon: number; side: Side }): void {
  const X = (t: number) => f.hx + ((t - o.t) / o.ahead) * (f.w - f.hx + f.kn); const y = f.ly; const r = f.kn; const edge = f.hx - r * 2.4;
  g.lineCap = 'butt'; g.strokeStyle = INK; g.lineWidth = r * 0.62; g.beginPath(); g.moveTo(0, y); g.lineTo(f.w, y); g.stroke(); g.strokeStyle = '#c99a57'; g.lineWidth = r * 0.44; g.beginPath(); g.moveTo(0, y); g.lineTo(f.w, y); g.stroke(); g.strokeStyle = 'rgba(95,58,20,.55)'; g.lineWidth = r * 0.44; g.setLineDash([3, r * 0.5]); g.lineDashOffset = (o.t / o.ahead) * (f.w - f.hx + f.kn); g.beginPath(); g.moveTo(0, y); g.lineTo(f.w, y); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  // 손의 자리
  const beat = o.press; g.strokeStyle = '#ffe066'; g.lineWidth = 4 + beat * 4; g.beginPath(); g.arc(f.hx, y, r * (1.3 + beat * 0.2), 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,224,102,.2)'; g.fill();
  const show = (t: number) => (!o.blind ? 1 : Math.max(0, Math.min(1, ((t - o.t) / o.ahead - 0.36) / 0.16)));
  for (let i = s.notes.length - 1; i >= 0; i--) {
    const n: TugNote = s.notes[i]; const x = X(n.t); const e = X(n.end); if (x > f.w + r * 2 || Math.max(x, e) < edge) continue; const held = o.hold === i; if (o.got[i] > 0 && n.k !== 'r' && !held) continue;
    const a = show(n.t) * (o.got[i] === 0 || x < f.hx - r * 1.2 && n.k === 'x' ? 0.35 : 1); const a2 = Math.max(a, n.k === 'x' ? 0 : show(n.end)); if (a2 <= 0) continue;
    if (n.k === 'r') { // 마구 당기기: 줄무늬 띠
      const x0 = Math.max(f.hx, x); if (e <= x0) continue; g.globalAlpha = a2; g.save(); g.beginPath(); g.roundRect(x0, y - r, e - x0, r * 2, r * 0.5); g.fillStyle = '#ff922b'; g.fill(); g.clip(); g.fillStyle = '#ffd43b'; for (let k = -2; k < 40; k++) { const q = x + k * r * 1.6; g.beginPath(); g.moveTo(q, y + r); g.lineTo(q + r * 0.8, y + r); g.lineTo(q + r * 1.6, y - r); g.lineTo(q + r * 0.8, y - r); g.fill(); } g.restore(); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.roundRect(x0, y - r, e - x0, r * 2, r * 0.5); g.stroke(); if (e - x0 > r * 4) label(g, (x0 + Math.min(e, f.w)) / 2, y, '영차영차!', r * 0.95, '#fff'); g.globalAlpha = 1; continue;
    }
    if (n.k === 'h') { const x0 = held ? f.hx : Math.max(edge, x); if (e > x0) { g.globalAlpha = a2; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = r * 1.36; g.beginPath(); g.moveTo(x0, y); g.lineTo(e, y); g.stroke(); g.strokeStyle = held ? '#ffd43b' : '#f08c00'; g.lineWidth = r * 1.1; g.stroke(); blob(g, e, y, r * 0.98, r * 0.98, '#fff3bf'); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); text(g, e, y, '떼!', r * 0.82, INK); if (e - x0 > r * 4.4) label(g, (x0 + e) / 2, y, '꾸욱', r * 0.8, '#fff'); g.globalAlpha = 1; } if (held) continue; }
    g.globalAlpha = a; const warm = n.c < 0; const near = i === o.soon; const z = r * (near ? 1.08 : 0.94); blob(g, x, y, z, z, n.k === 'h' ? '#ffa94d' : warm ? '#69db7c' : '#ff6b6b'); g.strokeStyle = near ? '#fff' : INK; g.lineWidth = 3; g.stroke(); blob(g, x - z * 0.3, y - z * 0.36, z * 0.26, z * 0.16, 'rgba(255,255,255,.55)'); text(g, x, y + 1, n.k === 'h' ? '꾹' : '차!', z * 0.86, '#fff'); g.globalAlpha = 1;
  }
  // 줄을 쥔 두 주먹
  const c = TEAM[o.side]; for (const e of [-1, 1]) { const hx = f.hx + e * r * 0.42; const hy = y + r * (1.72 - beat * 0.34); g.strokeStyle = INK; g.lineWidth = r * 0.66; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - r * 0.5, f.h + 10); g.stroke(); g.strokeStyle = c.main; g.lineWidth = r * 0.48; g.stroke(); blob(g, hx, hy, r * 0.42, r * 0.38, '#ffd8b0'); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke(); }
  const now = s.notes.findIndex((n) => n.k === 'r' && o.t >= n.t - 60 && o.t <= n.end); if (now >= 0) { const n = s.notes[now]; const u = Math.min(1, o.rolls / n.cap); const bw = f.w * 0.5; const bx = f.w * 0.42; const by = y + r * 1.5; g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(bx, by, bw, r * 0.5, r * 0.25); g.fill(); g.fillStyle = u >= 1 ? '#8ce99a' : '#ffd43b'; g.beginPath(); g.roundRect(bx, by, Math.max(r * 0.5, bw * u), r * 0.5, r * 0.25); g.fill(); }
}
function text(g: G, x: number, y: number, s: string, z: number, c: string) { g.font = `900 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(s, x, y); }
export { label };
