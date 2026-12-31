// 🐾 동물 톡톡 대결 (오빠 요청 2026-12-24): 이웃한 동물 둘을 바꿔 같은 동물 셋을 맞추면 톡 터진다. 이어서 터뜨리면 상대 숲에 「밤송이」가 떨어진다.
// 판 하나의 셈만 있다. 사람은 각자 폰에서, NPC 는 심판이 같은 규칙으로(zooBot) 돌린다. 누가 누구에게 보냈나는 battle.ts · minigames.ts (택배 블록 대결과 같은 길).
// 두 가지로 한다 (오빠 요청 2026-12-25): 「점수 내기」(기본) 는 정해진 시간 동안 점수를 겨루고, 「끝까지 버티기」는 하트를 잃지 않고 살아남는다.
// 반찬 맞추기와 다른 것: 밤송이로 막힌 칸 · 넷이면 둘레를 터뜨리는 폭죽 · 다섯이면 무지개.
// 공평함: 새로 내려오는 동물은 (시드 · 세로줄 · 몇 번째)로 정해져서 모두에게 같은 순서다. 남에게는 밤송이 수와 하트만 보인다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { picker, type Pick as Dice } from './pick';

export const ZOO_MS = 110_000;
/** 점수 내기는 조금 짧게 */
export const ZOO_SCORE_MS = 90_000;
/** 심판이 받아 주는 가장 큰 점수 */
export const ZOO_SCORE_MAX = 299_999;
export const zooMs = (sc: boolean, ms = 0) => (sc ? ms || ZOO_SCORE_MS : ZOO_MS);
/** 바꾸는 시간 · 한 번 터지고 내려오는 시간. 화면도 이 빠르기로 보여 주고, 그동안은 아무도 못 바꾼다 */
export const ZOO_SWAP_MS = 130;
export const ZOO_STEP_MS = 390;
/** 한 번에 떨어지는 밤송이 · 줄 서 있는 밤송이는 많아야 이만큼 */
export const BURR_DROP = 5;
export const BURR_QUEUE = 12;
/** 한 번 떨어지고 나면 이만큼은 더 안 떨어진다: 깨뜨릴 틈 없이 판이 덮이지 않게 (가족 피드백 2026-12-25) */
export const BURR_GAP = 1_800;
/** 점수 내기에서 판이 가득 차면 치우느라 쉬는 시간 (하트 대신) */
export const SWEEP_MS = 3_000;
/** 가시바람 (버티기에만): 이때부터 모두에게 밤송이가 저절로 온다 */
export const GUST_MS = 28_000;
/** 저절로 오는 밤송이의 번호 (심판이 매기는 번호와 안 겹치게) */
export const GUST_ID = 100_000;

export const ANIMALS = ['여우', '개구리', '고래', '꿀벌', '문어', '꽃게', '펭귄'];
export interface ZooPlan { n: number; kinds: number; /** 밤송이가 이만큼을 넘으면 하트를 잃는다 */ cap: number; hearts: number; /** 떨어지기 전에 막을 틈 */ warn: number; /** 이 안에 또 맞추면 「연속」 */ combo: number }
const PLAN: Record<MiniLevel, ZooPlan> = {
  easy: { n: 6, kinds: 5, cap: 14, hearts: 3, warn: 5_000, combo: 4_200 },
  normal: { n: 7, kinds: 6, cap: 18, hearts: 2, warn: 3_800, combo: 3_300 },
  hard: { n: 8, kinds: 7, cap: 22, hearts: 2, warn: 2_800, combo: 2_800 },
};
export const zooPlan = (lv: MiniLevel) => PLAN[lv];
/** n 번째 가시바람의 때: 조금씩 잦아지고 조금씩 세진다. 끝없이 세지지는 않는다 (처음에는 막판에 분당 200개가 넘어서 손쓸 수가 없었다) */
export function gustAt(n: number): number { let t = GUST_MS; for (let i = 0; i < n; i++) t += Math.max(GUST_FAST, 5_600 - i * 200); return t; }
export const GUST_FAST = 3_600;
export const GUST_BIG = 4;
export const gustSize = (n: number) => Math.min(GUST_BIG, 2 + Math.floor(n / 4));

export interface Burrs { n: number; at: number; id: number }
/** 판 하나. 글자 하나가 한 칸: a~g 동물 · A~G 폭죽을 안은 동물 · * 무지개 · # 밤송이 */
export interface ZooRun {
  t: number;
  cells: string;
  /** 세로줄마다 지금까지 나온 동물 수 */
  used: number[];
  q: Burrs[];
  /** 응원으로 받은 막이 */
  guard: number;
  combo: number;
  /** 마지막으로 맞춘 것이 다 터진 때. 이때까지는 바꿀 수 없고, 여기서부터 「연속」을 잰다 */
  free: number;
  hp: number;
  /** 터뜨린 동물 · 보낸 밤송이 */
  pops: number;
  sent: number;
  out: number | null;
  /** 다음에 볼 밤송이 번호 · 다음 가시바람 */
  got: number;
  gust: number;
  shuffles: number;
  /** 점수 내기인가 · 점수 · 마지막으로 밤송이가 떨어진 때 */
  sc: boolean;
  score: number;
  fell: number;
}
/** 한 번 터질 때 일어나는 일 (화면이 차례로 보여 준다) */
export interface ZooStep {
  before: string;
  /** 터진 동물 · 같이 깨진 밤송이 */
  eat: number[];
  burrs: number[];
  /** 터진 폭죽 · 무지개가 있던 칸 */
  bangs: number[];
  /** 그 자리에 생긴 폭죽 · 무지개 */
  made: { at: number; c: string }[];
  chain: number;
  after: string;
  /** after 의 칸마다 어느 가로줄에서 내려왔나 (새것은 0 보다 작다) */
  from: number[];
}
export interface ZooMove { steps: ZooStep[]; /** 힘 = 막은 것 + 보낸 것 */ power: number; block: number; send: number; combo: number; /** 얻은 점수 */ gain: number; mixed: boolean }
export type ZooEvent = { type: 'burr'; cells: number[] } | { type: 'gust' } | { type: 'tidy'; before: string } | { type: 'out' };

const kindOf = (c: string | undefined) => (c && /[a-gA-G]/.test(c) ? c.toLowerCase() : '');
const isBang = (c: string) => c === '*' || /[A-G]/.test(c);
export const burrsIn = (cells: string) => { let k = 0; for (const c of cells) if (c === '#') k++; return k; };
const born = (seed: number, col: number, i: number, kinds: number) => String.fromCharCode(97 + picker((seed ^ Math.imul(col + 1, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0).int(0, kinds - 1));

/** 나란한 셋 이상 */
export function zooRuns(cells: string, n: number): number[][] {
  const out: number[][] = [];
  for (const down of [false, true]) for (let i = 0; i < n; i++) for (let j = 0; j < n;) {
    const at = (k: number) => (down ? k * n + i : i * n + k); const k = kindOf(cells[at(j)]); let e = j + 1;
    while (e < n && k && kindOf(cells[at(e)]) === k) e++;
    if (k && e - j >= 3) out.push(Array.from({ length: e - j }, (_, x) => at(j + x)));
    j = e;
  }
  return out;
}
export const zooNear = (a: number, b: number, n: number) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1;
const swap = (s: string, a: number, b: number) => { const c = [...s]; [c[a], c[b]] = [c[b], c[a]]; return c.join(''); };
/** 이 둘을 바꾸면 무언가 터지나. 밤송이는 못 움직인다 */
export function zooCan(cells: string, a: number, b: number, n: number): boolean {
  if (!zooNear(a, b, n) || !cells[a] || !cells[b]) return false;
  const A = cells[a]; const B = cells[b]; if (A === '#' || B === '#' || A === '?' || B === '?') return false;
  if (A === '*' || B === '*') return true;
  if (kindOf(A) === kindOf(B)) return false;
  const s = swap(cells, a, b); return lines(s, a, n) || lines(s, b, n);
}
/** 칸 i 를 지나는 셋이 있나 */
function lines(s: string, i: number, n: number): boolean {
  const k = kindOf(s[i]); if (!k) return false; const x = i % n; const y = Math.floor(i / n);
  const go = (dx: number, dy: number) => { let c = 0; let u = x + dx; let v = y + dy; while (u >= 0 && v >= 0 && u < n && v < n && kindOf(s[v * n + u]) === k) { c++; u += dx; v += dy; } return c; };
  return go(-1, 0) + go(1, 0) >= 2 || go(0, -1) + go(0, 1) >= 2;
}
export function zooMoves(cells: string, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n * n; i++) { if (i % n < n - 1 && zooCan(cells, i, i + 1, n)) out.push([i, i + 1]); if (i + n < n * n && zooCan(cells, i, i + n, n)) out.push([i, i + n]); }
  return out;
}
const around = (i: number, n: number, wide: boolean) => {
  const x = i % n; const y = Math.floor(i / n); const out: number[] = [];
  for (let v = y - 1; v <= y + 1; v++) for (let u = x - 1; u <= x + 1; u++) if (u >= 0 && v >= 0 && u < n && v < n && (u !== x || v !== y) && (wide || u === x || v === y)) out.push(v * n + u);
  return out;
};

export function startZoo(seed: number, lv: MiniLevel, sc = false): ZooRun {
  const { n, hearts } = PLAN[lv];
  const run: ZooRun = { t: 0, cells: '', used: Array(n).fill(0), q: [], guard: 0, combo: 0, free: 0, hp: hearts, pops: 0, sent: 0, out: null, got: 0, gust: 0, shuffles: 0, sc, score: 0, fell: -BURR_GAP };
  run.cells = fresh(run, seed, lv, '.'.repeat(n * n)); return run;
}
/** 빈칸(.)을 새 동물로 채운다: 처음부터 맞아 있는 것은 없게, 할 수 있는 것은 있게 */
function fresh(run: ZooRun, seed: number, lv: MiniLevel, base: string): string {
  const { n, kinds } = PLAN[lv]; const open = [...base].flatMap((c, i) => (c === '.' ? [i] : [])); let s = base;
  for (let tries = 0; tries < 60; tries++) {
    const c = [...base]; for (const i of open) c[i] = born(seed, i % n, run.used[i % n]++, kinds);
    for (let guard = 0; guard < 300; guard++) { const r = zooRuns(c.join(''), n); if (!r.length) break; for (const g of r) { const at = g.find((i) => open.includes(i)); if (at !== undefined) c[at] = born(seed, at % n, run.used[at % n]++, kinds); } }
    s = c.join(''); if (!zooRuns(s, n).length && zooMoves(s, n).length) return s;
  }
  return s;
}
/** 바꿀 것이 없으면 동물만 섞는다 (밤송이는 그 자리). 밤송이가 너무 많아 섞어도 안 되면 밤송이를 걷어 낸다. 섞었으면 true */
export function zooMix(run: ZooRun, seed: number, lv: MiniLevel): boolean {
  const { n } = PLAN[lv]; if (zooMoves(run.cells, n).length) return false;
  const p = picker((seed + 31 * ++run.shuffles) >>> 0); const at = [...run.cells].flatMap((c, i) => (c === '#' ? [] : [i]));
  for (let k = 0; k < 150; k++) { const c = [...run.cells]; const bag = p.shuffle(at.map((i) => c[i])); at.forEach((i, x) => { c[i] = bag[x]; }); const s = c.join(''); if (!zooRuns(s, n).length && zooMoves(s, n).length) { run.cells = s; return true; } }
  run.cells = fresh(run, seed, lv, '.'.repeat(n * n)); return true;
}

/** 터뜨리고 내려보내기를 더 터질 것이 없을 때까지. next 는 세로줄마다 새 동물 (NPC 가 미리 볼 때는 모르는 칸 ?) */
function burst(cells: string, n: number, a: number, b: number, next: (col: number) => string): ZooStep[] {
  const steps: ZooStep[] = []; let s = cells; let force: number[] | null = null; const A = s[a]; const B = s[b];
  // 무지개를 바꾸면 상대 동물이 모두 터진다 (무지개끼리면 몽땅)
  if (A === '*' || B === '*') { const both = A === '*' && B === '*'; const k = kindOf(A === '*' ? B : A); s = swap(s, a, b); force = [...s].flatMap((c, i) => ((both && c !== '#' && c !== '?') || i === a || i === b || (k && kindOf(c) === k) ? [i] : [])); } else s = swap(s, a, b);
  for (let chain = 1; chain < 30; chain++) {
    const runs = force ? [] : zooRuns(s, n); if (!force && !runs.length) break;
    const eat = new Set<number>(force ?? runs.flat()); const made: ZooStep['made'] = [];
    for (const g of runs) if (g.length >= 4) { const at = g.includes(a) ? a : g.includes(b) ? b : g[g.length >> 1]; if (!made.some((m) => m.at === at)) made.push({ at, c: g.length >= 5 ? '*' : kindOf(s[at]).toUpperCase() }); }
    // 폭죽이 터지면 둘레 여덟 칸도. 바꾼 무지개는 벌써 썼다
    const bangs: number[] = force ? [...eat].filter((i) => s[i] === '*') : []; const burrs = new Set<number>(); const todo = [...eat].filter((i) => /[A-G]/.test(s[i]));
    while (todo.length) { const i = todo.pop()!; bangs.push(i); for (const x of around(i, n, true)) { if (s[x] === '#') burrs.add(x); else if (s[x] !== '?' && !eat.has(x)) { eat.add(x); if (/[A-G]/.test(s[x])) todo.push(x); else if (s[x] === '*') bangs.push(x); } } }
    for (const i of eat) for (const x of around(i, n, false)) if (s[x] === '#') burrs.add(x);
    const c = [...s]; for (const i of eat) c[i] = '.'; for (const i of burrs) c[i] = '.'; for (const m of made) c[m.at] = m.c;
    const from: number[] = Array(n * n).fill(0);
    for (let x = 0; x < n; x++) {
      const keep: [string, number][] = []; for (let y = 0; y < n; y++) if (c[y * n + x] !== '.') keep.push([c[y * n + x], y]);
      for (let k = 1; keep.length < n; k++) keep.unshift([next(x), -k]);
      keep.forEach(([v, y0], y) => { c[y * n + x] = v; from[y * n + x] = y0; });
    }
    const after = c.join(''); steps.push({ before: s, eat: [...eat].sort((x, y) => x - y), burrs: [...burrs].sort((x, y) => x - y), bangs, made, chain, after, from }); s = after; force = null; a = -1; b = -1;
  }
  return steps;
}
/** 이어서 터질수록, 한꺼번에 많이 터질수록 세다. 셋만 맞추면 0 */
export const stepPower = (s: Pick<ZooStep, 'chain' | 'eat'>) => (s.chain >= 4 ? 3 : s.chain - 1) + (s.eat.length >= 9 ? 3 : s.eat.length >= 6 ? 2 : s.eat.length >= 4 ? 1 : 0);
/** 「연속」 셋째부터 하나, 여섯째부터 둘 더 */
export const comboPower = (c: number) => (c >= 6 ? 2 : c >= 3 ? 1 : 0);
export const POWER_MAX = 13;
/** 점수: 하나에 10점, 한꺼번에 많이 터뜨리면 더, 이어서 터지면 다섯 배까지. 밤송이도 깨면 10점 */
export const stepScore = (s: Pick<ZooStep, 'chain' | 'eat' | 'burrs'>) => (s.eat.length * 10 + Math.max(0, s.eat.length - 3) * 5) * Math.min(5, s.chain) + s.burrs.length * 10;
/** 「연속」이면 5점씩 더 (30점까지) */
export const comboScore = (c: number) => Math.min(6, Math.max(0, c - 1)) * 5;

export const burrsWaiting = (run: ZooRun) => run.q.reduce((s, v) => s + v.n, 0);
/** 밤송이(또는 응원 n<0)가 나에게 왔다 */
export function catchBurrs(run: ZooRun, b: Burrs): void {
  if (run.out !== null) return;
  if (b.n < 0) { if (run.q.length) block(run, 2); else run.guard = Math.min(4, run.guard + 2); return; }
  const g = Math.min(run.guard, b.n); run.guard -= g; const n = Math.min(b.n - g, BURR_QUEUE - burrsWaiting(run)); if (n > 0) run.q.push({ ...b, n });
}
function block(run: ZooRun, n: number): number {
  let left = n;
  while (left > 0 && run.q.length) { const f = run.q[0]; const k = Math.min(f.n, left); left -= k; if (k === f.n) run.q.shift(); else run.q[0] = { ...f, n: f.n - k }; }
  return n - left;
}

/** 시각 t 에 두 칸을 바꾼다. 터질 게 없거나 아직 내려오는 중이면 null */
export function playZoo(run: ZooRun, seed: number, lv: MiniLevel, a: number, b: number, t: number): ZooMove | null {
  const { n, kinds, combo } = PLAN[lv]; if (run.out !== null || t < run.free || !zooCan(run.cells, a, b, n)) return null;
  const steps = burst(run.cells, n, a, b, (x) => born(seed, x, run.used[x]++, kinds)); run.cells = steps[steps.length - 1].after;
  run.combo = run.combo > 0 && t - run.free <= combo ? run.combo + 1 : 1; run.t = Math.max(run.t, t); run.free = t + ZOO_SWAP_MS + steps.length * ZOO_STEP_MS;
  run.pops += steps.reduce((s, x) => s + x.eat.length, 0);
  const power = Math.min(POWER_MAX, steps.reduce((s, x) => s + stepPower(x), 0) + comboPower(run.combo)); const cut = block(run, power); const send = power - cut; run.sent += send; const gain = steps.reduce((s, x) => s + stepScore(x), 0) + comboScore(run.combo); run.score += gain;
  return { steps, power, block: cut, send, combo: run.combo, gain, mixed: zooMix(run, seed, lv) };
}
/** 시각 t 까지: 가시바람이 불고, 때가 된 밤송이가 떨어진다. 화면은 판이 멈춰 있을 때만 부른다 */
export function stepZoo(run: ZooRun, seed: number, lv: MiniLevel, t: number): ZooEvent[] {
  const out: ZooEvent[] = []; if (run.out !== null) return out; const { cap, n, warn } = PLAN[lv]; run.t = Math.max(run.t, t);
  while (!run.sc && run.t >= gustAt(run.gust)) { catchBurrs(run, { n: gustSize(run.gust), at: run.t, id: GUST_ID + run.gust }); run.gust++; out.push({ type: 'gust' }); }
  if (run.t < run.free || run.t < run.fell + BURR_GAP) return out;
  const cells: number[] = []; const c = [...run.cells];
  while (cells.length < BURR_DROP && run.q.length && run.t >= dueAt(run.q[0], warn)) {
    const f = run.q[0]; const open = c.flatMap((v, i) => (v === '#' || isBang(v) ? [] : [i])); const spot = open.length ? open : c.flatMap((v, i) => (v === '#' ? [] : [i])); if (!spot.length) { run.q = []; break; }
    // 어디에 떨어지나는 번호로 정해진다. 폭죽과 무지개는 비켜 간다
    const i = picker((seed ^ Math.imul(f.id + 1, 0xc2b2ae35) ^ Math.imul(f.n, 0x27d4eb2f)) >>> 0).of(spot); block(run, 1); c[i] = '#'; cells.push(i);
  }
  if (!cells.length) return out;
  run.cells = c.join(''); run.fell = run.t; out.push({ type: 'burr', cells });
  if (burrsIn(run.cells) > cap) {
    run.combo = 0;
    // 점수 내기에는 하트가 없다: 치우느라 조금 쉰다
    if (run.sc) { out.push({ type: 'tidy', before: run.cells }); run.q = []; run.cells = fresh(run, seed, lv, '.'.repeat(n * n)); run.free = run.t + SWEEP_MS; return out; }
    run.hp--; if (run.hp <= 0) { run.hp = 0; run.out = Math.max(1, Math.round(run.t)); out.push({ type: 'out' }); return out; }
    // 하트가 남았으면 숲을 새로 꾸미고 이어 한다
    out.push({ type: 'tidy', before: run.cells }); run.q = []; run.cells = fresh(run, seed, lv, '.'.repeat(n * n)); run.free = run.t + 900;
  } else zooMix(run, seed, lv);
  return out;
}
/** 밤송이가 떨어지는 때. 가시바람은 조금만 기다린다 */
export const dueAt = (b: Burrs, warn: number) => b.at + (b.id >= GUST_ID ? 1_500 : warn);

/** 밤송이 수만 가지고 판을 다시 만든다 (다른 폰으로 들어왔거나, 대리가 하던 판을 이어받을 때) */
export function rebuildZoo(run: ZooRun, load: number | undefined, seed: number, lv: MiniLevel, t: number): ZooRun {
  const { n, cap } = PLAN[lv]; const p = picker((seed ^ Math.round(t)) >>> 0); const next: ZooRun = { ...run, used: [...run.used], q: [], combo: 0, t, free: t + 600, fell: t };
  const c = Array(n * n).fill('.'); for (const i of p.shuffle(c.map((_, k) => k)).slice(0, Math.max(0, Math.min(cap, load ?? 0)))) c[i] = '#';
  next.cells = fresh(next, seed, lv, c.join('')); zooMix(next, seed, lv); while (t >= gustAt(next.gust)) next.gust++; return next;
}
/** Firebase 는 빈 목록 · null 을 지운다. 판이 깨져 있으면 새 판으로 */
export function fixZoo(r: Partial<ZooRun>): ZooRun {
  const cells = typeof r.cells === 'string' && /^[a-gA-G*#]+$/.test(r.cells) ? r.cells : ''; const n = Math.round(Math.sqrt(cells.length)) || 7;
  return { t: r.t ?? 0, cells: cells || startZoo(1, 'normal').cells, used: Array.from({ length: n }, (_, i) => Number(Object.values(r.used ?? {})[i]) || 0), q: Object.values(r.q ?? {}), guard: r.guard ?? 0, combo: r.combo ?? 0, free: r.free ?? 0, hp: r.hp ?? 1, pops: r.pops ?? 0, sent: r.sent ?? 0, out: r.out ?? null, got: r.got ?? 0, gust: r.gust ?? 0, shuffles: r.shuffles ?? 0, sc: !!r.sc, score: r.score ?? 0, fell: r.fell ?? -BURR_GAP };
}

// ═══ NPC ═══ 자기 판만 본다. 새로 내려올 동물은 모른다 (사람도 모르는 것)
/** 다음에 바꿀 때까지 살펴보는 시간 */
export const zooThink = (n: NpcLevel, p: Dice) => Math.round({ easy: 2_700, normal: 1_900, hard: 1_300 }[n] * p.num(0.7, 1.35));
/** 바꿀 곳 고르기: 몇 군데만 눈에 들어오고(쉬움 1 · 보통 3 · 어려움 8), 그중 가장 좋아 보이는 것 */
export function zooPick(run: ZooRun, lv: MiniLevel, lvl: NpcLevel, p: Dice): [number, number] | null {
  const { n } = PLAN[lv]; const all = zooMoves(run.cells, n); if (!all.length) return null;
  const seen = p.shuffle(all).slice(0, { easy: 1, normal: 3, hard: 8 }[lvl]); let best = seen[0]; let top = -Infinity;
  for (const m of seen) { const st = burst(run.cells, n, m[0], m[1], () => '?'); const v = st.reduce((s, x) => s + stepPower(x) * 3 + x.burrs.length * 2.2 + x.made.length * 1.5, 0) + p.num(0, 1.5); if (v > top) { top = v; best = m; } }
  return best;
}
