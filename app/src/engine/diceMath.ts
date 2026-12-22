// 주사위 마당의 계산 · 족보 · 식 · NPC 판단 (설계안 1-1). 모두 순수 함수.
import { rngInt, rngNext } from './rng';
import type { NpcLevel } from './types';

export type Op = 'sum' | 'prod' | 'sumprod' | 'range';

export const OP_LABEL: Record<Op, string> = {
  sum: '합',
  prod: '곱',
  sumprod: '합 × 곱',
  range: '가장 큰 눈 − 가장 작은 눈',
};

export function opValue(op: Op, dice: number[]): number {
  const sum = dice.reduce((a, b) => a + b, 0);
  const prod = dice.reduce((a, b) => a * b, 1);
  switch (op) {
    case 'sum': return sum;
    case 'prod': return prod;
    case 'sumprod': return sum * prod;
    case 'range': return Math.max(...dice) - Math.min(...dice);
  }
}

// ── 족보 (주사위 3개): 세 개가 같음 > 연속 > 한 쌍 > 나머지 합 ──
export interface Hand {
  rank: 0 | 1 | 2 | 3;
  /** 같은 족보끼리 비교할 숫자들 (앞에서부터) */
  key: number[];
  label: string;
}

export function handOf(dice: number[]): Hand {
  const d = [...dice].sort((a, b) => b - a);
  if (d.length === 3 && d[0] === d[1] && d[1] === d[2]) return { rank: 3, key: [d[0]], label: `${d[0]} 세 개!` };
  if (d.length === 3 && d[0] - 1 === d[1] && d[1] - 1 === d[2]) return { rank: 2, key: [d[0]], label: `연속 ${d[2]}-${d[1]}-${d[0]}` };
  const pair = d.find((x, i) => d.indexOf(x) !== i);
  if (pair !== undefined) {
    const kicker = d.find((x) => x !== pair) ?? 0;
    return { rank: 1, key: [pair, kicker], label: `${pair} 한 쌍` };
  }
  return { rank: 0, key: [d.reduce((a, b) => a + b, 0), ...d], label: `합 ${d.reduce((a, b) => a + b, 0)}` };
}

export function compareHands(a: Hand, b: Hand): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < Math.max(a.key.length, b.key.length); i++) {
    const x = (a.key[i] ?? 0) - (b.key[i] ?? 0);
    if (x !== 0) return x;
  }
  return 0;
}

/** NPC 계산용 한 숫자 점수 (클수록 좋음) */
export function handScore(dice: number[]): number {
  const h = handOf(dice);
  return h.rank * 1000 + (h.key[0] ?? 0) * 10 + (h.key[1] ?? 0) / 10;
}

// ── 목표 숫자 만들기: 식 ──
export type Tok = number | '+' | '−' | '×';
export const OPS: Tok[] = ['+', '−', '×'];

/** × 먼저, 그다음 + − 를 왼쪽부터 */
export function evalExpr(t: Tok[]): number | null {
  if (t.length === 0 || t.length % 2 === 0) return null;
  const nums: number[] = [];
  const adds: Tok[] = [];
  let cur = t[0];
  if (typeof cur !== 'number') return null;
  for (let i = 1; i < t.length; i += 2) {
    const op = t[i];
    const n = t[i + 1];
    if (typeof op === 'number' || typeof n !== 'number') return null;
    if (op === '×') cur = (cur as number) * n;
    else {
      nums.push(cur as number);
      adds.push(op);
      cur = n;
    }
  }
  nums.push(cur as number);
  let v = nums[0];
  for (let i = 0; i < adds.length; i++) v = adds[i] === '+' ? v + nums[i + 1] : v - nums[i + 1];
  return v;
}

/** 굴린 주사위를 모두 한 번씩 쓰고, + − × 만 썼는지 */
export function validExpr(t: Tok[], dice: number[]): boolean {
  if (t.length !== dice.length * 2 - 1) return false;
  const used = t.filter((x, i) => i % 2 === 0) as unknown[];
  if (used.some((x) => typeof x !== 'number')) return false;
  if (t.some((x, i) => i % 2 === 1 && !OPS.includes(x))) return false;
  const a = [...(used as number[])].sort();
  const b = [...dice].sort();
  return a.every((x, i) => x === b[i]);
}

function permutations(a: number[]): number[][] {
  if (a.length <= 1) return [a];
  const out: number[][] = [];
  a.forEach((x, i) => {
    for (const rest of permutations([...a.slice(0, i), ...a.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

export function allExprs(dice: number[]): { expr: Tok[]; value: number }[] {
  const out: { expr: Tok[]; value: number }[] = [];
  const opsCombos = (n: number): Tok[][] => (n === 0 ? [[]] : opsCombos(n - 1).flatMap((c) => OPS.map((o) => [...c, o])));
  for (const p of permutations(dice)) {
    for (const ops of opsCombos(dice.length - 1)) {
      const expr: Tok[] = [p[0]];
      ops.forEach((o, i) => expr.push(o, p[i + 1]));
      out.push({ expr, value: evalExpr(expr)! });
    }
  }
  return out;
}

// ── NPC ──
/** 주사위 중 keep 이 false 인 것을 다시 굴렸을 때 점수의 평균 */
export function expectedAfterReroll(dice: number[], keep: boolean[], score: (d: number[]) => number): number {
  const free = keep.map((k, i) => (k ? -1 : i)).filter((i) => i >= 0);
  if (free.length === 0) return score(dice);
  let total = 0;
  let count = 0;
  const cur = [...dice];
  const walk = (j: number) => {
    if (j === free.length) {
      total += score(cur);
      count++;
      return;
    }
    for (let f = 1; f <= 6; f++) {
      cur[free[j]] = f;
      walk(j + 1);
    }
  };
  walk(0);
  return total / count;
}

/**
 * 다시 굴릴지 정한다. null 이면 「이대로」. 아니면 남길 주사위.
 * - 쉬움: 점수가 낮아 보이면 전부 다시 굴린다 (가끔 실수)
 * - 보통: 「전부 남기기 / 전부 다시 / 같은 눈(없으면 가장 큰 눈)만 남기기」 중 평균이 높은 것
 * - 어려움: 남기는 모든 경우를 다 따져서 평균이 가장 높은 것
 */
export function npcHold(
  dice: number[], score: (d: number[]) => number, level: NpcLevel, rng: number,
): { keep: boolean[] | null; rng: number } {
  const n = dice.length;
  const now = score(dice);
  if (level === 'easy') {
    const r = rngNext(rng);
    const all = expectedAfterReroll(dice, dice.map(() => false), score);
    const reroll = now < all * (0.6 + r.value * 0.8);
    return { keep: reroll ? dice.map(() => false) : null, rng: r.state };
  }
  const masks: boolean[][] = [];
  if (level === 'hard') {
    for (let m = 0; m < 1 << n; m++) masks.push(dice.map((_, i) => ((m >> i) & 1) === 1));
  } else {
    // 보통: 「전부 남기기 / 전부 다시 / 같은 눈(없으면 가장 큰 눈)만 남기기」 셋 중에서
    masks.push(dice.map(() => true), dice.map(() => false));
    const dup = dice.find((x, i) => dice.indexOf(x) !== i);
    const best = dice.indexOf(Math.max(...dice));
    masks.push(dice.map((x, i) => (dup !== undefined ? x === dup : i === best)));
  }
  let bestMask: boolean[] | null = null;
  let bestEv = now;
  for (const m of masks) {
    if (m.every((k) => k)) continue;
    const ev = expectedAfterReroll(dice, m, score);
    if (ev > bestEv + 1e-9) {
      bestEv = ev;
      bestMask = m;
    }
  }
  return { keep: bestMask, rng };
}

/** 주사위 n개로 나올 수 있는 모든 눈 */
function allRolls(n: number): number[][] {
  let out: number[][] = [[]];
  for (let i = 0; i < n; i++) out = out.flatMap((d) => [1, 2, 3, 4, 5, 6].map((f) => [...d, f]));
  return out;
}
const sortKey = (d: number[]) => [...d].sort((a, b) => a - b).join('');
/** 계산법마다: 다시 굴릴 기회가 k번 남았을 때 그 눈의 「값어치」(이길 확률) */
const aimCache = new Map<string, Map<string, number>[]>();

/** 보통 NPC 처럼 굴리는 상대 한 명이 끝에 내는 점수마다의 확률 */
function rivalScores(n: number, score: (d: number[]) => number, rerolls: number): Map<number, number> {
  let dist = new Map<string, { d: number[]; p: number }>();
  const add = (to: typeof dist, d: number[], p: number) => {
    const k = sortKey(d);
    const e = to.get(k);
    if (e) e.p += p; else to.set(k, { d, p });
  };
  const start = allRolls(n);
  for (const d of start) add(dist, d, 1 / start.length);
  for (let r = 0; r < rerolls; r++) {
    const next: typeof dist = new Map();
    for (const { d, p } of dist.values()) {
      const keep = npcHold(d, score, 'normal', 1).keep;
      if (!keep) { add(next, d, p); continue; }
      const kept = d.filter((_, i) => keep[i]);
      const free = allRolls(n - kept.length);
      for (const f of free) add(next, [...kept, ...f], p / free.length);
    }
    dist = next;
  }
  const out = new Map<number, number>();
  for (const { d, p } of dist.values()) out.set(score(d), (out.get(score(d)) ?? 0) + p);
  return out;
}

/**
 * 어려움 NPC: 남의 주사위를 보지 않고, 상대가 몇 명인지만 가지고 이길 확률이 가장 높게 남긴다 (null = 이대로).
 * 상대는 보통 NPC 처럼 굴린다고 본다. 남은 기회까지 끝에서부터 거꾸로 따진다. 동점이면 다시 굴려 겨루니 나눠 친다.
 */
export function npcAim(dice: number[], score: (d: number[]) => number, scoreId: string, left: number, rivals: number, rerolls: number): boolean[] | null {
  const n = dice.length;
  const id = `${scoreId}:${n}:${rivals}:${rerolls}`;
  let steps = aimCache.get(id);
  if (!steps) {
    const one = rivalScores(n, score, rerolls);
    const zero = new Map<string, number>();
    for (const d of allRolls(n)) {
      const k = sortKey(d);
      if (zero.has(k)) continue;
      const v = score(d);
      let less = 0;
      for (const [s, p] of one) if (s < v) less += p;
      const same = one.get(v) ?? 0;
      // 상대 모두가 v 이하이고, 같은 사람 t명과는 1/(t+1) 로 나눈다: ((less+same)^(m+1) − less^(m+1)) / (same × (m+1))
      const m = Math.max(1, rivals);
      zero.set(k, same > 1e-12 ? ((less + same) ** (m + 1) - less ** (m + 1)) / (same * (m + 1)) : less ** m);
    }
    steps = [zero];
    aimCache.set(id, steps);
  }
  const bestOf = (d: number[], worth: Map<string, number>): { keep: boolean[] | null; p: number } => {
    let keep: boolean[] | null = null;
    let p = steps![0].get(sortKey(d))!;
    for (let m = 0; m < (1 << n) - 1; m++) {
      const k = d.map((_, i) => ((m >> i) & 1) === 1);
      const v = expectedAfterReroll(d, k, (x) => worth.get(sortKey(x))!);
      if (v > p + 1e-9) { p = v; keep = k; }
    }
    return { keep, p };
  };
  while (steps.length < left) {
    const before = steps[steps.length - 1];
    const next = new Map<string, number>();
    for (const d of allRolls(n)) if (!next.has(sortKey(d))) next.set(sortKey(d), bestOf(d, before).p);
    steps.push(next);
  }
  return bestOf(dice, steps[Math.max(0, left - 1)]).keep;
}

/** 목표 숫자 식 고르기 */
export function npcExpr(dice: number[], target: number, level: NpcLevel, rng: number): { expr: Tok[]; rng: number } {
  const all = allExprs(dice);
  const byDist = [...all].sort((a, b) => Math.abs(a.value - target) - Math.abs(b.value - target));
  if (level === 'hard') return { expr: byDist[0].expr, rng };
  const r = rngInt(rng, 0, level === 'normal' ? Math.min(3, byDist.length - 1) : all.length - 1);
  return { expr: (level === 'normal' ? byDist : all)[r.value].expr, rng: r.state };
}

// ── 다 같이 욕심 주사위 (확장안 2-2) ──
/** 멈출 문턱. 꽝이 1이면 남은 눈 2~6 (평균 4), 6이면 1~5 (평균 3) → 기대값이 0이 되는 곳이 20 · 15 쯤 */
export function greedHold(bad: 1 | 6): number {
  return bad === 6 ? 15 : 20;
}

/**
 * NPC 가 이번 굴림 뒤 멈출지 (true = 멈춤).
 * 쉬움 = 아무 때나 멈춤, 보통 = 이번 라운드 15점 넘으면 멈춤,
 * 어려움 = 기대값 문턱을 목표까지 남은 점수와 1등과의 차이로 바꾼다.
 */
export function npcGreed(
  level: NpcLevel, run: number, total: number, goal: number, best: number, bad: 1 | 6, rng: number,
): { stop: boolean; rng: number } {
  if (run <= 0) return { stop: false, rng };
  if (level === 'easy') {
    const r = rngNext(rng);
    return { stop: r.value < 0.3, rng: r.state };
  }
  if (total + run >= goal) return { stop: true, rng };
  if (level === 'normal') return { stop: run >= 15, rng };
  let hold = greedHold(bad);
  const behind = best - total;
  if (best >= goal - 10 && behind > 0) hold += 15; // 누가 곧 끝낸다: 크게 노린다
  else if (behind >= 20) hold += 5;
  else if (total - best >= 15) hold -= 5; // 앞서면 조심
  return { stop: run >= Math.min(hold, goal - total), rng };
}
