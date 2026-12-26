// 폰과 심판이 나누는 짧은 글: 사람마다 박자마다 글자 하나(Keys)를 묶어서 보내고(Batch), 심판이 굳힌 글자를 모든 폰이 그대로 다시 굴린다. 순수 코드.
//   Batch  「t 박자부터, (x, y) 에 서서, 이렇게 걸었다」. 폰이 0.4초마다 보낸다. 자리도 같이 적어서, 글자가 빠져도 다음 묶음에서 제자리를 찾는다
//   Fix    심판이 바로잡은 자리. 글자가 늦어서 유령으로 서 있던 사람이 다시 걷기 시작할 때만 생긴다
import { SPAN } from './data';
import { AUTO, LOST, STILL, beat, pace, type Plan, type Say, type World } from './world';

export interface Batch { t: number; x: number; y: number; d: string }
export const KEYS_OK = /^[0-9a-v.]{1,200}$/;
const n36 = (v: number) => Math.round(v).toString(36);
export const packBatch = (b: Batch): string => [n36(b.t), n36(b.x), n36(b.y), b.d].join('_');
export function unpackBatch(raw: string): Batch | null {
  if (typeof raw !== 'string' || raw.length > 230) return null; const l = raw.split('_'); if (l.length !== 4 || !KEYS_OK.test(l[3])) return null; const [t, x, y] = l.map((v) => parseInt(v, 36));
  return Number.isFinite(t + x + y) && t >= 0 && x >= 0 && y >= 0 && x <= SPAN && y <= SPAN ? { t, x, y, d: l[3] } : null;
}
export const packBox = (l: Batch[]): string => l.map(packBatch).join(' ');
export const unpackBox = (raw: string | undefined): Batch[] => (raw ? raw.split(' ').map(unpackBatch).filter((b): b is Batch => !!b) : []);
/** t 박자(1부터)의 글자가 든 묶음. 묶음의 첫 글자는 b.t + 1 박자의 것이다 (b.t 까지 셈한 뒤의 자리에서 시작) */
export const batchAt = (l: Batch[], t: number): Batch | null => { for (let i = l.length - 1; i >= 0; i--) if (t > l[i].t && t <= l[i].t + l[i].d.length) return l[i]; return null; };
export const keyAt = (b: Batch, t: number): number => b.d.charCodeAt(t - b.t - 1);
const step = (p: Plan, i: number, at: [number, number], c: number): [number, number] => { const k = c >= 48 && c <= 57 ? c - 48 : c >= 97 && c <= 118 ? c - 87 : -1; return k < 0 ? at : pace(p, i, at[0], at[1], k * 2); };
/** 묶음에 적힌 대로면 t 박자를 셈하기 바로 전에 어디 있나 */
export function spotIn(p: Plan, i: number, b: Batch, t: number): [number, number] { let at: [number, number] = [b.x, b.y]; for (let u = b.t + 1; u < t && u <= b.t + b.d.length; u++) at = step(p, i, at, keyAt(b, u)); return at; }

export interface Fix { t: number; i: number; x: number; y: number }
export const packFix = (l: Fix[]): string => l.map((f) => [f.t, f.i, f.x, f.y].map(n36).join('_')).join(' ');
export const unpackFix = (raw: string | undefined): Fix[] => (raw ? raw.split(' ').map((s) => { const [t, i, x, y] = s.split('_').map((v) => parseInt(v, 36)); return { t, i, x, y }; }).filter((f) => Number.isFinite(f.t + f.i + f.x + f.y)) : []);

/** 굳은 글자: 사람마다 마지막 LOG 박자. 내내 같은 글자면 한 글자로 줄인다 */
export const LOG = 60;
export const packKeys = (s: string): string => (s.length > 1 && /^(.)\1*$/.test(s) ? s[0] : s);
/** 굳은 글자에서 t 박자의 것. end 는 마지막 박자, len 은 적힌 박자 수 */
export function loggedKey(raw: string | undefined, len: number, end: number, t: number): number { if (!raw) return LOST; if (raw.length === 1) return raw.charCodeAt(0); const i = t - (end - len) - 1; return i >= 0 && i < raw.length ? raw.charCodeAt(i) : LOST; }

/** 들판을 to 박자까지 굴린다 */
export function roll(p: Plan, w: World, to: number, key: (i: number, t: number) => number, fixes: Fix[] = [], say: Say = null, each?: (t: number) => void): void {
  const l = new Uint8Array(p.n); while (w.t < to && !w.over) { const t = w.t + 1; for (const f of fixes) if (f.t === t && f.i < p.n && !w.down[f.i]) { w.px[f.i] = f.x; w.py[f.i] = f.y; } for (let i = 0; i < p.n; i++) l[i] = key(i, t); each?.(t); beat(p, w, l, say); }
}
export { AUTO, LOST, STILL };
