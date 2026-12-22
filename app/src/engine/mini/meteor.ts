// ☄️ 운석 피하기 코스 (가족 피드백 2026-12-22: 크기 · 속도 · 양에 차이를 두고, 더 어렵고 화려하게).
// 판은 늘 100×130 (모든 폰이 같은 크기로 셈한다). 운석은 「시각 t 에 어디」로 바로 셈해서 느린 폰도 똑같다.
// 여섯 물결: 잔돌 → 비스듬히 → 소나기(빈 길을 찾아라) → 거대 운석(쪼개진다) → 혜성(경고 뒤 번개처럼) → 마지막 폭풍
import type { MiniLevel } from '../miniMath';
import { picker, r2 } from './pick';

export const FIELD_W = 100;
export const FIELD_H = 130;
/** 맞는 크기 (그림보다 작아서 스치는 건 봐준다) */
export const SHIP_R = 2.6;
/** 1초에 움직이는 거리 */
export const SHIP_V = 150;
export const SHIP_TOP = 34;
export const SHIP_BOTTOM = 124;
export const SHIP_START = { x: 50, y: 106 };
/** 혜성이 오기 전 길에 경고 줄이 보이는 시간 */
export const WARN_MS = 950;
/** 맞은 뒤 깜빡이는 동안은 안 맞는다 */
export const SAFE_MS = 1_600;
/** 이만큼 안쪽으로 스치면 「아슬!」 */
export const NEAR = 5;

export type RockKind = 'pebble' | 'rock' | 'giant' | 'shard' | 'comet' | 'star' | 'shield';
export interface Rock {
  id: number;
  k: RockKind;
  /** 나타나는 때 (go 시작부터 ms) */
  t: number;
  x: number;
  y: number;
  /** 1초에 움직이는 거리 */
  vx: number;
  vy: number;
  r: number;
  /** 거대 운석이 쪼개지는 때 (그 뒤에는 조각들이 나온다) */
  end?: number;
}
export interface Wave { t: number; name: string }
export interface MeteorCourse { rocks: Rock[]; waves: Wave[]; ms: number; hearts: number }

export const POINT = { second: 10, star: 30, near: 5 } as const;
const PLAN: Record<MiniLevel, { ms: number; hearts: number; many: number; fast: number; holes: number }> = {
  easy: { ms: 35_000, hearts: 4, many: 0.55, fast: 0.72, holes: 4 },
  normal: { ms: 40_000, hearts: 3, many: 1, fast: 1, holes: 3 },
  hard: { ms: 45_000, hearts: 2, many: 1.4, fast: 1.2, holes: 2 },
};
export const meteorPlan = (lv: MiniLevel) => PLAN[lv];

const memo = new Map<string, MeteorCourse>();
export function meteorCourse(seed: number, lv: MiniLevel): MeteorCourse {
  const key = `${seed}:${lv}`;
  let c = memo.get(key);
  if (!c) { if (memo.size > 8) memo.clear(); c = makeMeteors(seed, lv); memo.set(key, c); }
  return c;
}

export function makeMeteors(seed: number, lv: MiniLevel): MeteorCourse {
  const p = picker(seed);
  const { ms, hearts, many, fast, holes } = PLAN[lv];
  const rocks: Rock[] = [];
  const add = (o: Omit<Rock, 'id'>) => { rocks.push({ ...o, id: 0, t: Math.round(o.t), x: r2(o.x), y: r2(o.y), vx: r2(o.vx), vy: r2(o.vy), r: r2(o.r) }); };
  const at = (k: number) => k * ms;
  const pebble = (t: number, side = 0) => { const r = p.num(2.2, 3.6); const v = p.num(62, 88) * fast; add({ k: 'pebble', t, x: p.num(4, 96) - side * 26, y: -r, vx: side * p.num(18, 36) * fast, vy: v, r }); };
  const rock = (t: number, side = 0) => { const r = p.num(5, 8); const v = p.num(40, 58) * fast; add({ k: 'rock', t, x: p.num(8, 92) - side * 22, y: -r, vx: side * p.num(12, 26) * fast, vy: v, r }); };
  const giant = (t: number) => {
    const r = p.num(14, 18); const x = p.num(24, 76); const v = p.num(25, 31) * fast; const deep = p.num(36, 58);
    const end = Math.round(t + ((deep + r) / v) * 1000);
    add({ k: 'giant', t, x, y: -r, vx: 0, vy: v, r, end });
    const n = lv === 'easy' ? 3 : lv === 'normal' ? 4 : 6;
    for (let i = 0; i < n; i++) {
      // 아래쪽 부채꼴로 튄다
      const a = Math.PI * (0.18 + (0.64 * (i + 0.5)) / n) + p.num(-0.06, 0.06); const s = p.num(50, 66) * fast;
      add({ k: 'shard', t: end, x: x + Math.cos(a) * r * 0.5, y: deep + Math.sin(a) * r * 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: p.num(3, 4.4) });
    }
  };
  const comet = (t: number, tilt: number) => { const x = p.num(10, 90); const vy = 175 * Math.sqrt(fast); add({ k: 'comet', t: t + WARN_MS, x, y: -6, vx: tilt * (x < 50 ? 1 : -1) * p.num(20, 60), vy, r: 3.6 }); };
  const star = (t: number) => add({ k: 'star', t, x: p.num(10, 90), y: -4, vx: 0, vy: 36, r: 4 });
  const every = (a: number, b: number, gap: number, fn: (t: number, i: number) => void) => { let i = 0; for (let t = at(a) + 200; t < at(b); t += (gap / many) * p.num(0.75, 1.25)) fn(t, i++); };

  // 1 잔돌
  every(0.02, 0.18, 430, (t, i) => (i % 3 === 2 ? rock(t) : pebble(t)));
  // 2 비스듬히
  every(0.18, 0.34, 400, (t, i) => { const side = p.chance(0.5) ? 1 : -1; if (i % 3 === 0) rock(t, side); else pebble(t, i % 4 === 1 ? 0 : side); });
  // 3 소나기: 한 줄로 떨어지고 빈 길이 옆으로 옮겨 다닌다
  {
    let hole = p.int(1, 8 - holes);
    const gap = lv === 'easy' ? 2300 : lv === 'normal' ? 1550 : 1250;
    for (let t = at(0.355); t < at(0.5); t += gap) {
      const v = 58 * fast;
      for (let c = 0; c < 9; c++) if (c < hole || c >= hole + holes) { const r = p.num(3.4, 5); add({ k: r > 4.4 ? 'rock' : 'pebble', t: t + p.num(0, 90), x: 5.5 + c * 11.1, y: -5, vx: 0, vy: v, r }); }
      hole = Math.max(0, Math.min(9 - holes, hole + p.of([-3, -2, 2, 3])));
    }
  }
  // 4 거대 운석
  every(0.51, 0.65, lv === 'hard' ? 3000 : 2600, (t) => giant(t));
  every(0.52, 0.66, 760, (t) => pebble(t));
  // 5 혜성
  every(0.655, 0.79, lv === 'easy' ? 900 : 720, (t, i) => { comet(t, lv === 'easy' ? 0 : i % 2); if (lv === 'hard' && i % 2 === 0) comet(t + 180, 1); });
  every(0.68, 0.8, 900, (t) => rock(t));
  // 6 마지막 폭풍
  every(0.8, 0.965, 300, (t, i) => { const side = p.of([-1, 0, 0, 1]); if (i % 4 === 0) rock(t, side); else pebble(t, side); });
  every(0.83, 0.94, 1900, (t) => comet(t, 1));
  if (lv !== 'easy') giant(at(0.81));

  for (let t = 3_000; t < ms - 3_000; t += p.num(2_300, 3_300)) star(t);
  add({ k: 'shield', t: at(p.num(0.3, 0.36)), x: p.num(20, 80), y: -5, vx: 0, vy: 32, r: 5 });
  if (lv === 'easy') add({ k: 'shield', t: at(0.62), x: p.num(20, 80), y: -5, vx: 0, vy: 32, r: 5 });

  rocks.sort((a, b) => a.t - b.t);
  rocks.forEach((r, i) => { r.id = i; });
  return {
    rocks, ms, hearts,
    waves: [
      { t: at(0.18), name: '비스듬히 날아와요!' }, { t: at(0.34), name: '운석 소나기! 빈 길로!' }, { t: at(0.5), name: '거대 운석! 쪼개져요!' },
      { t: at(0.645), name: '혜성 경고! 빨간 줄을 피해요' }, { t: at(0.795), name: '마지막 폭풍!' },
    ],
  };
}

export const rockX = (m: Rock, t: number) => m.x + (m.vx * (t - m.t)) / 1000;
export const rockY = (m: Rock, t: number) => m.y + (m.vy * (t - m.t)) / 1000;
/** 시각 t 에 판 위(와 바로 바깥)에 있나 */
export function rockAlive(m: Rock, t: number): boolean {
  if (t < m.t || (m.end !== undefined && t >= m.end)) return false;
  const y = rockY(m, t); const x = rockX(m, t);
  return y < FIELD_H + m.r + 4 && x > -m.r - 40 && x < FIELD_W + m.r + 40;
}
export const isRock = (m: Rock) => m.k !== 'star' && m.k !== 'shield';

export interface MeteorRun {
  t: number;
  x: number;
  y: number;
  hp: number;
  /** 이때까지는 안 맞는다 */
  safe: number;
  shield: boolean;
  stars: number;
  near: number;
  hits: number;
  /** 끝난 때 (다 맞았거나 끝까지 버팀) */
  over: number | null;
  /** 운석마다: 1 스치는 중 · 2 끝남(먹음 · 맞음 · 셈) */
  seen: Record<number, 1 | 2>;
  /** 이보다 앞 운석은 다 지나갔다 */
  first: number;
}
export type MeteorEvent = { type: 'hit' | 'star' | 'near' | 'shield' | 'block' | 'crack' | 'over'; x: number; y: number; r: number; t: number };

export const startMeteor = (c: MeteorCourse): MeteorRun => ({ t: 0, ...SHIP_START, hp: c.hearts, safe: 0, shield: false, stars: 0, near: 0, hits: 0, over: null, seen: {}, first: 0 });

export const meteorScore = (run: MeteorRun) => Math.floor(((run.over ?? run.t) / 1000) * POINT.second) + run.stars * POINT.star + run.near * POINT.near;

/** 우주선을 목표로 옮기며 시각 t 까지 진행한다 (16ms 씩 잘라서 느린 폰도 뚫고 지나가지 않는다) */
export function stepMeteor(run: MeteorRun, c: MeteorCourse, goal: { x: number; y: number }, to: number): MeteorEvent[] {
  const out: MeteorEvent[] = [];
  while (run.over === null && run.t < to) {
    const dt = Math.min(16, to - run.t);
    const was = run.t;
    run.t += dt;
    const dx = goal.x - run.x; const dy = goal.y - run.y; const d = Math.hypot(dx, dy); const step = (SHIP_V * dt) / 1000;
    if (d <= step) { run.x = goal.x; run.y = goal.y; } else { run.x += (dx / d) * step; run.y += (dy / d) * step; }
    run.x = Math.max(SHIP_R, Math.min(FIELD_W - SHIP_R, run.x));
    run.y = Math.max(SHIP_TOP, Math.min(SHIP_BOTTOM, run.y));
    while (run.first < c.rocks.length && run.t > c.rocks[run.first].t + 12_000) run.first++;
    for (let i = run.first; i < c.rocks.length; i++) {
      const m = c.rocks[i];
      if (m.t > run.t) break;
      if (m.end !== undefined && was < m.end && run.t >= m.end) out.push({ type: 'crack', x: rockX(m, m.end), y: rockY(m, m.end), r: m.r, t: run.t });
      if (run.seen[m.id] === 2 || !rockAlive(m, run.t)) continue;
      const x = rockX(m, run.t); const y = rockY(m, run.t); const gap = Math.hypot(x - run.x, y - run.y);
      if (!isRock(m)) {
        if (gap < m.r + SHIP_R + 2.5) {
          run.seen[m.id] = 2;
          if (m.k === 'star') run.stars++; else run.shield = true;
          out.push({ type: m.k === 'star' ? 'star' : 'shield', x, y, r: m.r, t: run.t });
        }
        continue;
      }
      if (gap < m.r * 0.86 + SHIP_R && run.t >= run.safe) {
        run.seen[m.id] = 2;
        run.safe = run.t + SAFE_MS;
        if (run.shield) { run.shield = false; out.push({ type: 'block', x, y, r: m.r, t: run.t }); continue; }
        run.hp--; run.hits++;
        out.push({ type: 'hit', x: run.x, y: run.y, r: m.r, t: run.t });
        if (run.hp <= 0) { run.over = Math.min(run.t, c.ms); out.push({ type: 'over', x: run.x, y: run.y, r: m.r, t: run.t }); break; }
        continue;
      }
      if (run.t < run.safe) continue;
      if (gap < m.r + SHIP_R + NEAR) run.seen[m.id] = 1;
      else if (run.seen[m.id] === 1) { run.seen[m.id] = 2; run.near++; out.push({ type: 'near', x: run.x, y: run.y, r: m.r, t: run.t }); }
    }
    if (run.over === null && run.t >= c.ms) { run.over = c.ms; out.push({ type: 'over', x: run.x, y: run.y, r: 0, t: run.t }); }
  }
  return out;
}

/** 지난 시간 안에 낼 수 있는 가장 큰 점수 (말이 안 되는 결과를 자른다) */
export function meteorMax(c: MeteorCourse, t: number): number {
  const on = c.rocks.filter((m) => m.t <= t);
  return Math.floor((Math.min(t, c.ms) / 1000) * POINT.second) + on.filter((m) => m.k === 'star').length * POINT.star + on.filter(isRock).length * POINT.near;
}

// ═══ 🌠 운석 전쟁 (배틀) ═══
/** 코스를 이어 붙인 긴 판: 갈수록 어려워진다. 날아온 운석을 더하므로 부를 때마다 새로 만든다 */
export function warCourse(seed: number, lv: MiniLevel, ms: number, hearts: number): MeteorCourse {
  const parts: MiniLevel[] = lv === 'easy' ? ['easy', 'normal', 'normal'] : lv === 'normal' ? ['normal', 'hard', 'hard'] : ['hard', 'hard', 'hard'];
  const rocks: Rock[] = []; const waves: Wave[] = []; let t0 = 0;
  parts.forEach((q, i) => {
    if (t0 >= ms) return;
    const c = makeMeteors(seed + i, q);
    if (i > 0) waves.push({ t: t0, name: '더 거세져요!' });
    for (const r of c.rocks) if (t0 + r.t < ms) rocks.push({ ...r, t: t0 + r.t, ...(r.end !== undefined ? { end: t0 + r.end } : {}), id: rocks.length });
    for (const w of c.waves) if (t0 + w.t < ms) waves.push({ ...w, t: t0 + w.t });
    t0 += c.ms;
  });
  return { rocks, waves, ms, hearts };
}
/** 누가 던진 운석이 지금(t) 나를 노리고 온다. p 1 혜성(경고 뒤) · 2 거대 운석(쪼개진다) */
export function addShot(c: MeteorCourse, run: MeteorRun, p: 1 | 2, t: number): void {
  let id = c.rocks.reduce((m, r) => Math.max(m, r.id), 0) + 1; const x = Math.max(8, Math.min(FIELD_W - 8, run.x));
  if (p === 1) c.rocks.push({ id, k: 'comet', t: t + WARN_MS, x, y: -6, vx: 0, vy: 165, r: 3.8 });
  else {
    const r = 13; const vy = 40; const deep = 52; const start = t + 400; const end = Math.round(start + ((deep + r) / vy) * 1000); const gx = Math.max(16, Math.min(FIELD_W - 16, x));
    c.rocks.push({ id: id++, k: 'giant', t: start, x: gx, y: -r, vx: 0, vy, r, end });
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + (0.6 * (i + 0.5)) / 5); c.rocks.push({ id: id++, k: 'shard', t: end, x: r2(gx + Math.cos(a) * r * 0.5), y: r2(deep + Math.sin(a) * r * 0.5), vx: r2(Math.cos(a) * 56), vy: r2(Math.sin(a) * 56), r: 3.6 }); }
  }
  c.rocks.sort((a, b) => a.t - b.t);
}
