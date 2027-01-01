// 🔲 꼬마 스도쿠: 가로 · 세로 · 굵은 칸 안에 숫자가 한 번씩. 4×4 와 6×6 을 시간 안에 이어서 푼다.
// 답은 늘 하나뿐이다 (만들 때 풀어 보고 확인한다).
import type { MiniLevel } from '../miniMath';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, type Span } from './span';

export interface Sudoku {
  /** 4 또는 6 */
  n: number;
  /** 굵은 칸의 가로 · 세로 */
  bw: number;
  bh: number;
  /** 처음 보이는 숫자 (0 = 빈칸) */
  given: number[];
  answer: number[];
}
export const SK_MS: Record<MiniLevel, number> = { easy: 60_000, normal: 80_000, hard: 100_000 };
export const SK_LOCK_MS = 800;
export const SK_POINT = { cell: 10, clear: 40, wrong: 5 } as const;

/** 푸는 길이 몇 가지인지 (2 에서 멈춘다) */
export function countSolutions(g0: number[], n: number, bw: number, bh: number, max = 2): number {
  const g = [...g0]; let found = 0;
  const ok = (i: number, v: number) => {
    const r = Math.floor(i / n); const c = i % n; const br = Math.floor(r / bh) * bh; const bc = Math.floor(c / bw) * bw;
    for (let k = 0; k < n; k++) if (g[r * n + k] === v || g[k * n + c] === v || g[(br + Math.floor(k / bw)) * n + bc + (k % bw)] === v) return false;
    return true;
  };
  const go = () => {
    // 넣을 수 있는 수가 가장 적은 빈칸부터
    let at = -1; let list: number[] = [];
    for (let i = 0; i < n * n; i++) if (!g[i]) { const l: number[] = []; for (let v = 1; v <= n; v++) if (ok(i, v)) l.push(v); if (at < 0 || l.length < list.length) { at = i; list = l; } if (l.length === 0) return; }
    if (at < 0) { found++; return; }
    for (const v of list) { g[at] = v; go(); g[at] = 0; if (found >= max) return; }
  };
  go();
  return found;
}

export function makeSudoku(p: Pick, n: 4 | 6, blanks: number): Sudoku {
  const bw = n === 4 ? 2 : 3; const bh = 2;
  // 바탕 판을 숫자 · 줄 · 칸 묶음을 섞어서 만든다
  const names = p.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  const bands = (size: number, group: number) => p.shuffle(Array.from({ length: size / group }, (_, i) => i)).flatMap((b) => p.shuffle(Array.from({ length: group }, (_, i) => b * group + i)));
  const rows = bands(n, bh); const cols = bands(n, bw);
  const answer = rows.flatMap((r) => cols.map((c) => names[(Math.floor(r / bh) + (r % bh) * bw + c) % n]));
  const given = [...answer]; let left = blanks;
  for (const i of p.shuffle(answer.map((_, k) => k))) { if (left === 0) break; const v = given[i]; given[i] = 0; if (countSolutions(given, n, bw, bh) === 1) left--; else given[i] = v; }
  return { n, bw, bh, given, answer };
}

/** 시간 안에 풀 판들. 갈수록 빈칸이 는다 */
/** 긴 판에서 그 뒤로 이어지는 판들 (돌아가며) */
const MORE: Record<MiniLevel, [4 | 6, number][]> = { easy: [[4, 8], [6, 9], [4, 10], [6, 11]], normal: [[6, 14], [6, 17], [4, 10], [6, 19]], hard: [[6, 20], [6, 22], [6, 18], [6, 23]] };
export function sudokuSet(seed: number, lv: MiniLevel, sp: Span = PLAIN): Sudoku[] {
  const p = picker(seed);
  const plan: [4 | 6, number][] = lv === 'easy' ? [[4, 5], [4, 6], [4, 7], [4, 8], [4, 8], [4, 9], [4, 9], [4, 10]]
    : lv === 'normal' ? [[4, 8], [6, 11], [6, 13], [6, 15], [6, 16], [6, 18]] : [[6, 16], [6, 19], [6, 21], [6, 22], [6, 22]];
  const n = manyFor(plan.length, SK_MS[lv], sp); for (let i = plan.length, k = 0; i < n; i++, k++) plan.push(MORE[lv][k % MORE[lv].length]);
  return plan.map(([n, b]) => makeSudoku(p, n, b));
}
/** 다 맞혔을 때의 점수 */
export const sudokuMax = (list: Sudoku[]) => list.reduce((s, q) => s + q.given.filter((v) => !v).length * SK_POINT.cell + SK_POINT.clear, 0);
