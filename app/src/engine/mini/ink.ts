// 🖍️ 그림을 짧은 글자로: 선 하나 = 색 한 글자 · 굵기 한 글자 · 점마다 네 글자 (x 두 글자, y 두 글자, 36진수, 0 ~ 999).
// 그리는 사람의 폰은 새로 그은 만큼만 보낸다. 심판이 선 번호와 이어지는 곳을 보고 붙인다.
export type P = [number, number];
export interface Line { c: number; w: number; pts: P[] }

export const COLORS = ['#212529', '#e03131', '#f76707', '#fab005', '#2f9e44', '#1c7ed6', '#9c36b5', '#8d5a2b'];
export const COLOR_NAMES = ['검정', '빨강', '주황', '노랑', '초록', '파랑', '보라', '갈색'];
/** 굵기 (판을 1000 으로 볼 때) */
export const WIDTHS = [14, 34];
/** 그림 하나의 가장 긴 길이 · 한 번에 보낼 수 있는 길이 · 선 하나 · 선 수 */
export const INK_MAX = 9_000;
export const SEND_LEN = 1_200;
export const LINE_MAX = 4_002;
export const LINES_MAX = 150;

const two = (v: number) => Math.max(0, Math.min(999, Math.round(v))).toString(36).padStart(2, '0');
export const ptsText = (pts: P[]) => pts.map(([x, y]) => two(x) + two(y)).join('');
export const lineText = (l: Line) => `${l.c}${l.w}${ptsText(l.pts)}`;
const readPts = (s: string): P[] => { const out: P[] = []; for (let i = 0; i + 3 < s.length; i += 4) out.push([parseInt(s.slice(i, i + 2), 36) || 0, parseInt(s.slice(i + 2, i + 4), 36) || 0]); return out; };
export const inkPoints = (ink: string[]): Line[] => ink.map((s) => ({ c: Number(s[0]) || 0, w: Number(s[1]) || 0, pts: readPts(s.slice(2)) }));
export const inkSize = (ink: string[]) => ink.reduce((n, s) => n + s.length, 0);
export const pointsIn = (s: string) => (s.length - 2) / 4;

/** 새로 그은 만큼. i 선 번호 · from 그 선의 몇 번째 점부터 · h 색과 굵기 · p 점들 */
export interface InkAdd { i: number; from: number; h: string; p: string }
const okPts = (p: unknown): p is string => typeof p === 'string' && p.length > 0 && p.length <= SEND_LEN && p.length % 4 === 0 && /^[0-9a-z]+$/.test(p);
/** 그림에 붙인다. 이상하거나 넘치면 그대로 돌려준다 */
export function addInk(ink: string[], a: Partial<InkAdd>): string[] {
  const i = Number(a.i); const from = Number(a.from); if (!Number.isInteger(i) || i < 0 || !okPts(a.p) || inkSize(ink) + a.p.length + 2 > INK_MAX) return ink;
  if (i === ink.length && from === 0 && ink.length < LINES_MAX) return /^[0-7][01]$/.test(String(a.h)) ? [...ink, a.h + a.p] : ink;
  if (i === ink.length - 1 && from === pointsIn(ink[i]) && ink[i].length + a.p.length <= LINE_MAX) return [...ink.slice(0, i), ink[i] + a.p];
  return ink;
}
/** i 번째 선부터 지운다 (되돌리기 · 모두 지우기) */
export const cutInk = (ink: string[], i: unknown): string[] => { const n = Math.max(0, Math.floor(Number(i))); return Number.isFinite(n) && n < ink.length ? ink.slice(0, n) : ink; };

/** 곧은 데는 점을 덜어 낸다 (양 끝은 남긴다). 보내는 양이 반 아래로 준다 */
export function thin(pts: P[], tol = 4): P[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const d = Math.hypot(dx, dy); let far = 0; let at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const e = d < 1 ? Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) : Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / d; if (e > far) { far = e; at = i; } }
  return far <= tol ? [a, b] : [...thin(pts.slice(0, at + 1), tol).slice(0, -1), ...thin(pts.slice(at), tol)];
}
