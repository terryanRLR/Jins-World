// 🎆 합동 불꽃의 차례표: 누가 언제 어디에 무슨 불꽃을 터뜨리나, 마지막 큰 그림은 무엇인가. 화면은 ui/mini/FireShow.tsx.
// 시드와 결과 숫자만 보고 정하니 어느 폰에서나 같다 (새로 보내는 것이 없다).
import { picker } from './pick';

/** 큰 그림이 뜨는 때 */
export const PICTURE_MS = 6_300;
/** 새해 무렵이면 그해, 아니면 0 */
export function yearOf(d = new Date()): number { const m = d.getMonth() + 1; const day = d.getDate(); return m === 12 && day === 31 ? d.getFullYear() + 1 : m === 1 || (m === 2 && day <= 20) ? d.getFullYear() : 0; }


export interface Shot { at: number; rise: number; who: number; x: number; y: number; c: number; r: number; chain: number; solo: boolean }
/** 누가 언제 어디에: 시드가 같으면 어느 폰에서나 같다. list 는 앉은 순서의 [점수, 이은 수, 색] */
export function planShow(seed: number, list: { score: number; best: number; color: number }[]): Shot[] {
  const p = picker(seed + 31); const n = Math.max(1, list.length); const top = Math.max(1, ...list.map((x) => x.score)); const spot = (i: number) => 50 + (i - (n - 1) / 2) * Math.min(24, 84 / n); const out: Shot[] = [];
  const gap = Math.min(720, 3_000 / n); const size = (i: number) => 15 + 13 * Math.sqrt(list[i].score / top);
  list.forEach((m, i) => out.push({ at: 250 + i * gap, rise: 900, who: i, x: spot(i), y: p.num(30, 46), c: m.color, r: size(i), chain: Math.max(2, m.best), solo: true }));
  for (const [k, at] of [4_050, 4_650, 5_150].entries()) list.forEach((m, i) => out.push({ at: at + p.int(0, 160), rise: 720, who: i, x: Math.max(8, Math.min(92, spot(i) + p.num(-9, 9))), y: p.num(18, 66), c: k === 1 ? p.int(0, 4) : m.color, r: size(i) * p.num(0.7, 0.95), chain: 1 + p.int(1, 7), solo: false }));
  return out;
}

/** 큰 그림의 점들 (칸). 해마다의 숫자는 점 글자, 아니면 하트 */
export function picture(year: number): { x: number; y: number; c: number }[] {
  const out: { x: number; y: number; c: number }[] = [];
  if (!year) { for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; for (const [q, c] of [[1, 0], [0.62, 7]] as const) if (q === 1 || i % 2) out.push({ x: 50 + ((16 * Math.sin(a) ** 3) / 17) * 32 * q, y: 44 - ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17) * 30 * q, c }); } return out; }
  const step = 2.3; // 점과 점 사이 (칸)
  [...String(year)].forEach((ch, k) => { const x0 = 9 + k * 22; for (const [a, b] of STROKE[Number(ch)]) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], (b[1] - a[1]) * 1.9) * (16 / step))); for (let i = 0; i <= n; i++) { const u = i / n; out.push({ x: x0 + (a[0] + (b[0] - a[0]) * u) * 16, y: 28 + (a[1] + (b[1] - a[1]) * u) * 30, c: [3, 0, 1, 2][k % 4] }); } } });
  return out;
}
type P2 = [number, number]; const A: P2 = [0, 0]; const B: P2 = [1, 0]; const C: P2 = [0, 0.5]; const D: P2 = [1, 0.5]; const E: P2 = [0, 1]; const H: P2 = [1, 1];
const STROKE: [P2, P2][][] = [[[A, B], [B, H], [H, E], [E, A]], [[[0.5, 0], [0.5, 1]], [[0.15, 0.2], [0.5, 0]]], [[A, B], [B, D], [D, C], [C, E], [E, H]], [[A, B], [B, H], [C, D], [E, H]], [[A, C], [C, D], [B, H]], [[B, A], [A, C], [C, D], [D, H], [H, E]], [[B, A], [A, E], [E, H], [H, D], [D, C]], [[A, B], [B, H]], [[A, B], [B, H], [H, E], [E, A], [C, D]], [[D, C], [C, A], [A, B], [B, H], [H, E]]];
