// 🍱 반찬 맞추기: 이웃한 반찬 둘을 바꿔서 같은 반찬 셋을 나란히 놓으면 먹는다. 60초 점수.
// 넷이면 「젓가락」(한 줄을 다 먹는다), 다섯이면 「도시락」(그 반찬을 모두 먹는다).
// 새로 떨어지는 반찬은 (시드 · 세로줄 · 몇 번째) 로 정해져서 모두에게 같은 순서로 나온다.
import type { MiniLevel } from '../miniMath';
import { picker } from './pick';

export const SD_MS = 60_000;
export const DISHES = ['계란말이', '김치', '완두콩', '두부', '가지', '당근', '김밥'];
export interface SdPlan { n: number; kinds: number }
const PLAN: Record<MiniLevel, SdPlan> = { easy: { n: 6, kinds: 5 }, normal: { n: 7, kinds: 6 }, hard: { n: 8, kinds: 7 } };
export const sidePlan = (lv: MiniLevel) => PLAN[lv];

/** 칸 하나: 반찬 번호와 특별한 힘 (h 가로줄 · v 세로줄 · all 같은 반찬 모두) */
export interface Dish { id: number; k: number; pow?: 'h' | 'v' | 'all' }
export interface SideRun {
  /** 위에서부터 가로로. 길이 n×n */
  cells: (Dish | null)[];
  /** 세로줄마다 지금까지 나온 수 */
  used: number[];
  next: number;
  score: number;
  /** 한 번에 이어진 가장 긴 연쇄 */
  best: number;
  shuffles: number;
}
/** 한 번 바꿨을 때 일어나는 일들 (화면이 차례로 보여 준다) */
export interface SideStep {
  /** 먹은 칸 */
  eat: number[];
  /** 그 자리에 생긴 특별한 반찬 */
  made: { at: number; dish: Dish }[];
  gain: number;
  chain: number;
  /** 다 떨어진 뒤의 판 */
  after: (Dish | null)[];
}

const drawn = (seed: number, col: number, i: number, kinds: number) => picker((seed ^ Math.imul(col + 1, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0).int(0, kinds - 1);

function take(run: SideRun, seed: number, lv: MiniLevel, col: number): Dish { const i = run.used[col]++; return { id: run.next++, k: drawn(seed, col, i, PLAN[lv].kinds) }; }

/** 나란한 셋 이상 (가로 · 세로) */
export function runsOf(cells: (Dish | null)[], n: number): number[][] {
  const out: number[][] = [];
  const scan = (at: (i: number, j: number) => number) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < n;) {
      const k = cells[at(i, j)]?.k; let e = j + 1;
      while (e < n && k !== undefined && cells[at(i, e)]?.k === k) e++;
      if (k !== undefined && e - j >= 3) out.push(Array.from({ length: e - j }, (_, x) => at(i, j + x)));
      j = e;
    }
  };
  scan((i, j) => i * n + j); scan((i, j) => j * n + i);
  return out;
}
export const adjacent = (a: number, b: number, n: number) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1;
const swapped = (cells: (Dish | null)[], a: number, b: number) => { const c = [...cells]; [c[a], c[b]] = [c[b], c[a]]; return c; };
/** 이 둘을 바꾸면 무언가 먹을 수 있나 */
export const canSwap = (cells: (Dish | null)[], a: number, b: number, n: number) => adjacent(a, b, n) && !!cells[a] && !!cells[b] && (cells[a]!.pow === 'all' || cells[b]!.pow === 'all' || runsOf(swapped(cells, a, b), n).length > 0);
/** 할 수 있는 바꾸기 하나 (힌트). 없으면 null */
export function hintOf(cells: (Dish | null)[], n: number): [number, number] | null {
  for (let i = 0; i < n * n; i++) { if (i % n < n - 1 && canSwap(cells, i, i + 1, n)) return [i, i + 1]; if (i + n < n * n && canSwap(cells, i, i + n, n)) return [i, i + n]; }
  return null;
}

export function startSide(seed: number, lv: MiniLevel): SideRun {
  const { n } = PLAN[lv];
  const run: SideRun = { cells: [], used: Array(n).fill(0), next: 1, score: 0, best: 0, shuffles: 0 };
  // 처음부터 맞아 있는 것은 없게, 할 수 있는 것은 있게
  for (let tries = 0; tries < 50; tries++) {
    run.cells = Array.from({ length: n * n }, (_, i) => take(run, seed, lv, i % n));
    for (let guard = 0; guard < 200; guard++) { const r = runsOf(run.cells, n); if (!r.length) break; for (const g of r) run.cells[g[1]] = take(run, seed, lv, g[1] % n); }
    if (!runsOf(run.cells, n).length && hintOf(run.cells, n)) break;
  }
  return run;
}

/** 두 칸을 바꾼다. 먹을 게 없으면 null (화면은 흔들고 되돌린다) */
export function playSide(run: SideRun, seed: number, lv: MiniLevel, a: number, b: number): SideStep[] | null {
  const { n } = PLAN[lv];
  if (!canSwap(run.cells, a, b, n)) return null;
  const A = run.cells[a]!; const B = run.cells[b]!;
  run.cells = swapped(run.cells, a, b);
  const steps: SideStep[] = [];
  let force: number[] | null = null;
  // 도시락을 바꾸면 상대 반찬을 모두 먹는다 (도시락끼리면 몽땅)
  if (A.pow === 'all' || B.pow === 'all') { const k = A.pow === 'all' ? B.k : A.k; const both = A.pow === 'all' && B.pow === 'all'; force = run.cells.flatMap((d, i) => (d && (both || d.k === k || i === a || i === b) ? [i] : [])); }
  for (let chain = 1; chain < 30; chain++) {
    const runs = force ? [] : runsOf(run.cells, n);
    if (!force && !runs.length) break;
    const eat = new Set<number>(force ?? runs.flat());
    const made: SideStep['made'] = [];
    for (const g of runs) if (g.length >= 4) {
      const at = g.includes(a) ? a : g.includes(b) ? b : g[Math.floor(g.length / 2)];
      if (!made.some((m) => m.at === at)) made.push({ at, dish: { id: run.next++, k: run.cells[at]!.k, pow: g.length >= 5 ? 'all' : g[1] - g[0] === 1 ? 'h' : 'v' } });
    }
    // 특별한 반찬이 먹히면 이어서 터진다 (방금 바꾼 도시락은 벌써 썼다)
    const todo = [...eat].filter((i) => !force || run.cells[i]?.pow !== 'all' || (i !== a && i !== b));
    force = null;
    while (todo.length) {
      const i = todo.pop()!; const d = run.cells[i]; if (!d?.pow) continue;
      const more = d.pow === 'h' ? Array.from({ length: n }, (_, x) => Math.floor(i / n) * n + x) : d.pow === 'v' ? Array.from({ length: n }, (_, y) => y * n + (i % n)) : run.cells.flatMap((q, x) => (q?.k === d.k ? [x] : []));
      for (const x of more) if (!eat.has(x) && run.cells[x]) { eat.add(x); todo.push(x); }
    }
    const gain = (eat.size * 10 + Math.max(0, eat.size - 3) * 5) * Math.min(5, chain);
    run.score += gain; run.best = Math.max(run.best, chain);
    for (const i of eat) run.cells[i] = null;
    for (const m of made) run.cells[m.at] = m.dish;
    for (let c = 0; c < n; c++) { // 떨어지고 새로 채운다
      const col = Array.from({ length: n }, (_, y) => run.cells[y * n + c]).filter((d): d is Dish => !!d);
      while (col.length < n) col.unshift(take(run, seed, lv, c));
      col.forEach((d, y) => { run.cells[y * n + c] = d; });
    }
    steps.push({ eat: [...eat].sort((x, y) => x - y), made, gain, chain, after: [...run.cells] });
    a = -1; b = -1;
  }
  return steps;
}

/** 더 바꿀 게 없으면 판을 섞는다. 섞었으면 true */
export function unstick(run: SideRun, seed: number, lv: MiniLevel): boolean {
  const { n } = PLAN[lv];
  if (hintOf(run.cells, n)) return false;
  const p = picker(seed + 31 * ++run.shuffles);
  for (let i = 0; i < 200; i++) { run.cells = p.shuffle(run.cells); if (!runsOf(run.cells, n).length && hintOf(run.cells, n)) return true; }
  run.cells = run.cells.map((_, i) => take(run, seed, lv, i % n));
  return true;
}
export const sideMax = (ms: number) => Math.round((Math.min(ms, SD_MS) / 1000) * 700);
