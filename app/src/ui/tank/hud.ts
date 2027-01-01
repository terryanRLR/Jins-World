// 쿵쾅 탱크 화면 위에 얹는 그림: 조준점 · 포탄 길 · 이름과 힘 · 맞은 쪽 · 작은 지도 · 조준경 테두리. 글자와 단추는 TankGame.tsx 의 DOM.
import { WET } from '../../engine/tank/land';
import type { Land } from '../../engine/tank/land';
import type { Look } from './models';
import type { V3 } from './gl';

export type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2; const FONT = "system-ui, -apple-system, 'Noto Sans KR', sans-serif";
export const css = (c: V3, k = 1): string => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v * k)) * 255)).join(',')})`;
export function round(g: G, x: number, y: number, w: number, h: number, r: number): void { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); } }
export function word(g: G, t: string, x: number, y: number, s: number, c: string, a: CanvasTextAlign = 'center', ink = 'rgba(25,22,38,.85)'): void { g.font = `900 ${s}px ${FONT}`; g.textAlign = a; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = Math.max(3, s * 0.24); g.strokeStyle = ink; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }

/** 조준점과 둘레의 힘 · 장전 고리. q 0~1 힘 (−1 안 모음), load 0~1 장전 (1 다 됨) */
export function sight(g: G, x: number, y: number, r: number, q: number, load: number, hot: boolean): void {
  g.save(); g.lineCap = 'round'; const arc = (a: number, b: number, c: string, w: number, R = r) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, a, b); g.stroke(); }; const c = hot ? '#ff6b6b' : '#ffffff';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [col, w] of [['rgba(25,22,38,.6)', 5], [c, 2.5]] as [string, number][]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + dx * r * 0.42, y + dy * r * 0.42); g.lineTo(x + dx * r * 0.78, y + dy * r * 0.78); g.stroke(); }
  g.fillStyle = 'rgba(25,22,38,.6)'; g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill();
  const A = -Math.PI / 2; if (q >= 0) { arc(0, TAU, 'rgba(25,22,38,.55)', 9, r * 1.2); arc(A, A + TAU * Math.max(0.01, q), q >= 1 ? '#ff6b6b' : q > 0.66 ? '#ffa94d' : '#ffe066', 6, r * 1.2); } else if (load < 1) { arc(0, TAU, 'rgba(25,22,38,.4)', 6, r * 1.2); arc(A, A + TAU * load, 'rgba(255,255,255,.75)', 3.5, r * 1.2); } g.restore();
}
/** 포탄이 갈 길 */
export function path(g: G, pts: ({ x: number; y: number } | null)[], hot: boolean): void { pts.forEach((p, i) => { if (!p) return; const r = Math.max(1.6, 4.6 - i * 0.12); g.fillStyle = 'rgba(25,22,38,.45)'; g.beginPath(); g.arc(p.x, p.y, r + 1.6, 0, TAU); g.fill(); g.fillStyle = hot ? '#ff8787' : '#fff3bf'; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); }); }
/** 머리 위 이름과 힘 */
export function tag(g: G, x: number, y: number, name: string, q: number, color: string, k: number, mate: boolean): void { const w = 58 * k; const h = 7 * k; word(g, mate ? `${name}` : name, x, y - 10 * k, 13.5 * k, mate ? '#b2f2bb' : '#ffffff'); g.fillStyle = 'rgba(25,22,38,.78)'; round(g, x - w / 2 - 2, y - 2, w + 4, h + 4, 5); g.fill(); g.fillStyle = q > 0.5 ? '#51cf66' : q > 0.25 ? '#fcc419' : '#ff6b6b'; if (q > 0) { round(g, x - w / 2, y, Math.max(3, w * q), h, 3); g.fill(); } g.fillStyle = color; g.beginPath(); g.arc(x - w / 2 - 8 * k, y + h / 2, 4.6 * k, 0, TAU); g.fill(); }
/** 맞은 쪽 (a: 화면 위가 0, 시계 방향) */
export function from(g: G, x: number, y: number, R: number, a: number, k: number, c = '255,82,82'): void { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = `rgba(${c},${k})`; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2 - 0.38, -Math.PI / 2 + 0.38); g.stroke(); g.fillStyle = `rgba(${c},${k})`; g.beginPath(); g.moveTo(0, -R - 21); g.lineTo(-12, -R - 5); g.lineTo(12, -R - 5); g.closePath(); g.fill(); g.restore(); }
/** 화면 가장자리의 붉은 기운 */
export function edge(g: G, w: number, h: number, k: number, c = '224,49,49'): void { if (k <= 0.01) return; const d = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.hypot(w, h) * 0.56); d.addColorStop(0, `rgba(${c},0)`); d.addColorStop(1, `rgba(${c},${0.62 * k})`); g.fillStyle = d; g.fillRect(0, 0, w, h); }
/** 조준경: 둥근 구멍 밖은 까맣게 */
export function lens(g: G, w: number, h: number, k: number): number {
  const R = Math.min(w * 0.47, h * 0.45); if (k <= 0) return R; const x = w / 2; const y = h / 2; g.save(); g.fillStyle = `rgba(14,12,22,${0.9 * k})`; g.beginPath(); g.rect(0, 0, w, h); g.arc(x, y, R, 0, TAU, true); g.fill('evenodd'); g.strokeStyle = `rgba(14,12,22,${k})`; g.lineWidth = 9; g.beginPath(); g.arc(x, y, R + 2, 0, TAU); g.stroke(); g.strokeStyle = `rgba(173,181,189,${0.8 * k})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R - 4, 0, TAU); g.stroke();
  g.strokeStyle = `rgba(14,12,22,${0.55 * k})`; g.lineWidth = 1.5; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x + s * R * 0.97, y); g.lineTo(x + s * R * 0.24, y); for (let i = 1; i < 5; i++) { g.moveTo(x + s * R * (0.24 + i * 0.15), y - 6); g.lineTo(x + s * R * (0.24 + i * 0.15), y + 6); } } g.moveTo(x, y + R * 0.24); g.lineTo(x, y + R * 0.97); for (let i = 1; i < 5; i++) { const q = 7 + i * 3; g.moveTo(x - q, y + R * (0.18 + i * 0.13)); g.lineTo(x + q, y + R * (0.18 + i * 0.13)); } g.stroke(); g.restore(); return R;
}

/** 작은 지도: 앞이 늘 위. 땅은 바뀔 때만 새로 그려 둔다 */
export class Radar {
  private c: HTMLCanvasElement | null = null; private no = -1;
  draw(g: G, x: number, y: number, r: number, land: Land, no: number, look: Look, me: { x: number; y: number; yaw: number }, dots: { x: number; y: number; c: string; me: boolean; a: number; dim: boolean; r?: number }[], loot: { x: number; y: number }[]): void {
    const n = land.n; if (this.no !== no || !this.c) { this.no = no; this.c ??= document.createElement('canvas'); const k = 4; this.c.width = this.c.height = n * k; const q = this.c.getContext('2d'); if (q) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i; const gr = land.g[o]; q.fillStyle = land.b[o] > 0 ? css(look.stone, 0.62) : gr <= WET ? css(look.sea[0]) : css(look.top, 0.72 + gr * 0.055); q.fillRect(i * k, (n - 1 - j) * k, k, k); } }
    const span = 15; const s = r / span; g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = css(look.sea[0], 0.8); g.fill(); g.clip(); g.translate(x, y); g.rotate(me.yaw - Math.PI / 2); g.globalAlpha = 0.92; g.imageSmoothingEnabled = false; if (this.c.width) g.drawImage(this.c, -me.x * s, -(n - me.y) * s, n * s, n * s); g.globalAlpha = 1;
    for (const o of loot) { g.fillStyle = '#ffe066'; g.strokeStyle = '#3b2f12'; g.lineWidth = 1.5; const px = (o.x - me.x) * s; const py = -(o.y - me.y) * s; g.fillRect(px - 3.5, py - 3.5, 7, 7); g.strokeRect(px - 3.5, py - 3.5, 7, 7); }
    for (const d of dots) { if (d.me) continue; let px = (d.x - me.x) * s; let py = -(d.y - me.y) * s; const L = Math.hypot(px, py); if (L > r - 7) { px *= (r - 7) / L; py *= (r - 7) / L; } g.globalAlpha = d.dim ? 0.5 : 1; g.fillStyle = d.c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, d.r ?? 5.2, 0, TAU); g.fill(); g.stroke(); g.globalAlpha = 1; }
    g.restore(); g.save(); g.translate(x, y); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); g.closePath(); g.fill(); g.fillStyle = '#ffe066'; g.strokeStyle = '#3b2f12'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = 'rgba(25,22,38,.75)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); g.restore();
  }
}
/** 바람: 보는 쪽에서 어디로 부나 */
export function wind(g: G, x: number, y: number, a: number, n: number): void { g.save(); g.fillStyle = 'rgba(25,22,38,.62)'; round(g, x - 34, y - 13, 68, 26, 13); g.fill(); if (n) { g.save(); g.translate(x - 18, y); g.rotate(a); g.fillStyle = '#74c0fc'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 1); g.lineTo(2.4, 1); g.lineTo(2.4, 8); g.lineTo(-2.4, 8); g.lineTo(-2.4, 1); g.lineTo(-6.5, 1); g.closePath(); g.fill(); g.restore(); } word(g, n ? `바람 ${n}` : '바람 없음', n ? x + 9 : x, y + 0.5, 12, '#fff', 'center', 'rgba(25,22,38,0)'); g.restore(); }
/** 손잡이 (왼손 자리) */
export function stick(g: G, x: number, y: number, dx: number, dy: number, r: number, on: boolean): void { g.save(); g.globalAlpha = on ? 1 : 0.5; g.fillStyle = 'rgba(255,255,255,.17)'; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke(); g.fillStyle = on ? 'rgba(255,255,255,.82)' : 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x + dx, y + dy, r * 0.44, 0, TAU); g.fill(); if (!on) { g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 4; i++) { g.save(); g.translate(x, y); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, -r + 7); g.lineTo(7, -r + 17); g.lineTo(-7, -r + 17); g.closePath(); g.fill(); g.restore(); } } g.restore(); }
