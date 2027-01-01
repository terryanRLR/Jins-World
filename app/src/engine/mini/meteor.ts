// ☄️ 운석 피하기 코스 (가족 피드백 2026-12-22: 크기 · 속도 · 양에 차이를 두고, 더 어렵고 화려하게).
// 판은 늘 100×130 (모든 폰이 같은 크기로 셈한다). 운석은 「시각 t 에 어디」로 바로 셈해서 느린 폰도 똑같다.
// 한 코스는 물결 여섯: 잔돌로 시작해 폭풍으로 끝나고, 가운데 넷은 판(boards.ts)마다 다르고 순서도 시드마다 바뀐다.
//   운석 폭풍 = 비스듬히 · 소나기 · 거대 운석 · 혜성 / 용의 행렬 · 소용돌이 은하 · 우주 불꽃놀이 · 운석 동굴 · 별똥별 잔치 = 그 판의 물결 셋 사이에 위의 것 둘
import type { MiniLevel } from '../miniMath';
import { boardCount, boardInfo, boardOf, seedFor } from './boards';
import { picker, r2 } from './pick';
import { PLAIN, type Span, heartsOf } from './span';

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

/** head · body 용의 머리와 몸 · shell 불꽃탄 (터지면 shard) · wall 동굴 벽 */
export type RockKind = 'pebble' | 'rock' | 'giant' | 'shard' | 'comet' | 'star' | 'shield' | 'head' | 'body' | 'shell' | 'wall';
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
  /** 좌우로 꿈틀거리는 폭과 빠르기 (용) */
  a?: number;
  w?: number;
  /** 불씨의 색 번호 (불꽃놀이) */
  c?: number;
}
export interface Wave { t: number; name: string }
/** 운석을 뿜는 검은 구멍. 닿아도 아무 일 없다 (우주선이 못 가는 위쪽에 있다) */
export interface Hole { t: number; end: number; x: number; y: number; dir: 1 | -1 }
export interface MeteorCourse { rocks: Rock[]; waves: Wave[]; ms: number; hearts: number; holes?: Hole[]; board?: number; /** 시간제로 길게 할 때: 하트를 다 잃어도 잠깐 쉬고 다시 난다 */ again?: boolean }
/** 다시 날 때까지 · 그때마다 깎는 점수 */
export const FALL_MS = 3_000;
export const FALL_POINT = 30;

export const POINT = { second: 10, star: 30, near: 5 } as const;
const PLAN: Record<MiniLevel, { ms: number; hearts: number; many: number; fast: number; holes: number }> = {
  easy: { ms: 35_000, hearts: 4, many: 0.55, fast: 0.72, holes: 4 },
  normal: { ms: 40_000, hearts: 3, many: 1, fast: 1, holes: 3 },
  hard: { ms: 45_000, hearts: 2, many: 1.4, fast: 1.2, holes: 2 },
};
export const meteorPlan = (lv: MiniLevel) => PLAN[lv];

const memo = new Map<string, MeteorCourse>();
export function meteorCourse(seed: number, lv: MiniLevel, sp: Span = PLAIN): MeteorCourse {
  const key = `${seed}:${lv}:${sp.ms}:${sp.life}`;
  let c = memo.get(key);
  if (!c) { if (memo.size > 8) memo.clear(); c = sp.ms ? longCourse(seed, lv, sp) : makeMeteors(seed, lv); memo.set(key, c); }
  return c;
}

type WaveId = 'slant' | 'rain' | 'giants' | 'comets' | 'dragon' | 'swirl' | 'works' | 'cave' | 'feast';
const WAVE_NAME: Record<WaveId, string> = {
  slant: '비스듬히 날아와요!', rain: '운석 소나기! 빈 길로!', giants: '거대 운석! 쪼개져요!', comets: '혜성 경고! 빨간 줄을 피해요',
  dragon: '용이 내려와요!', swirl: '검은 구멍이 돌아요!', works: '펑! 불꽃놀이!', cave: '굴속으로! 길을 따라가요', feast: '별이 쏟아져요!',
};
/** 물결마다 언제부터 언제까지 (전체를 1로) */
const SLOT: [number, number][] = [[0.02, 0.18], [0.18, 0.34], [0.34, 0.5], [0.5, 0.645], [0.645, 0.795], [0.8, 0.965]];
const CLASSIC: WaveId[] = ['slant', 'rain', 'giants', 'comets'];
/** 판마다: 그 판의 물결과, 사이에 끼울 수 있는 물결 */
const THEME: { own: WaveId; mix: WaveId[] }[] = [
  { own: 'slant', mix: CLASSIC }, { own: 'dragon', mix: ['slant', 'comets', 'giants'] }, { own: 'swirl', mix: ['slant', 'comets', 'rain'] },
  { own: 'works', mix: ['slant', 'comets', 'rain'] }, { own: 'cave', mix: ['comets', 'slant', 'giants'] }, { own: 'feast', mix: ['slant', 'comets', 'rain', 'giants'] },
];

export function makeMeteors(seed: number, lv: MiniLevel, boost = 1): MeteorCourse {
  const p = picker(seed); const board = boardOf('meteor', seed);
  const { ms, hearts, holes } = PLAN[lv]; const fast = PLAN[lv].fast * boost; const many = PLAN[lv].many * Math.sqrt(boost);
  const rocks: Rock[] = []; const portals: Hole[] = [];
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
  const star = (t: number, x = p.num(10, 90)) => add({ k: 'star', t, x, y: -4, vx: 0, vy: 36, r: 4 });
  /** t0 부터 t1 까지 (ms) gap 마다 */
  const each = (t0: number, t1: number, gap: number, fn: (t: number, i: number) => void) => { let i = 0; for (let t = t0 + 200; t < t1; t += (gap / many) * p.num(0.75, 1.25)) fn(t, i++); };
  /** 용 한 마리: 머리부터 꼬리까지 같은 길을 따라 꿈틀거리며 내려온다 */
  const dragon = (t: number) => {
    const n = lv === 'easy' ? 8 : lv === 'normal' ? 11 : 14; const vy = p.num(38, 44) * fast; const a = p.num(20, 27) * (p.chance(0.5) ? 1 : -1); const w = r2(p.num(1.25, 1.6)); const x = p.num(36, 64);
    for (let i = 0; i < n; i++) add({ k: i ? 'body' : 'head', t: t + (i * 7_800) / vy, x, y: -9, vx: 0, vy, r: i ? 5.6 - (3.2 * i) / n : 7, a, w });
  };
  /** 검은 구멍: 돌아가며 운석을 뿜는다 */
  const swirl = (t0: number, t1: number, x: number) => {
    const dir = p.chance(0.5) ? 1 : -1; const y = 13; const arms = lv === 'hard' ? 3 : 2; const gap = lv === 'easy' ? 330 : lv === 'normal' ? 235 : 215; const turn = p.num(1.5, 1.9) * dir; let a = p.num(0, Math.PI * 2); const v = 47 * Math.sqrt(fast);
    portals.push({ t: Math.round(t0 - 500), end: Math.round(t1 + 300), x: r2(x), y, dir });
    for (let t = t0 + 300; t < t1; t += gap) { a += (turn * gap) / 1000; for (let k = 0; k < arms; k++) { const q = a + (k * Math.PI * 2) / arms; const s = Math.sin(q); if (s > 0.1) add({ k: 'shard', t, x: x + Math.cos(q) * 4, y: y + s * 4, vx: Math.cos(q) * v, vy: s * v, r: 3.3, c: 4 }); } }
  };
  /** 불꽃탄: 내려오다 터져서 동그랗게 퍼진다 */
  const shell = (t: number) => {
    const x = p.num(18, 82); const deep = p.num(26, 56); const vy = 62 * fast; const end = Math.round(t + ((deep + 5) / vy) * 1000); const n = lv === 'easy' ? 7 : lv === 'normal' ? 9 : 10; const a0 = p.num(0, 1); const c = p.int(0, 3); const v = p.num(30, 37) * Math.sqrt(fast);
    add({ k: 'shell', t, x, y: -5, vx: 0, vy, r: 4.6, end, c });
    for (let i = 0; i < n; i++) { const a = a0 + (i * Math.PI * 2) / n; add({ k: 'shard', t: end, x: x + Math.cos(a) * 3, y: deep + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 7, r: 2.9, c }); }
  };
  /** 굴: 양쪽이 막힌 구불구불한 길. 스쳐도 점수는 없다 (wall) */
  const cave = (t0: number, t1: number) => {
    const half = lv === 'easy' ? 20 : lv === 'normal' ? 16.5 : 15.8; const v = 50 * fast; const step = (15.4 / v) * 1000; const w1 = p.num(0.95, 1.25); const ph = p.num(0, 6); const R = 8.4; let mid = 50;
    for (let t = t0 + 200, i = 0; t < t1; t += step, i++) {
      const go = 50 + 27 * Math.sin((w1 * (t - t0)) / 1000 + ph); mid += Math.max(-10, Math.min(10, go - mid)) * Math.min(1, i / 4); const open = half + Math.max(0, 5 - i) * 7;
      for (let x = mid - open - R; x > -R; x -= 16.4) add({ k: 'wall', t, x: x + p.num(-0.6, 0.6), y: -9, vx: 0, vy: v, r: R });
      for (let x = mid + open + R; x < FIELD_W + R; x += 16.4) add({ k: 'wall', t, x: x + p.num(-0.6, 0.6), y: -9, vx: 0, vy: v, r: R });
      if (i % 3 === 1) star(t + step / 2, Math.max(8, Math.min(92, mid + p.num(-half + 5, half - 5))));
    }
  };
  /** 물결 하나를 [a, b] 동안. big 이면 마지막 물결이라 더 세게 */
  const wave = (id: WaveId, a: number, b: number, big = false) => {
    const t0 = at(a); const t1 = at(b);
    switch (id) {
      case 'slant': each(t0, t1, 400, (t, i) => { const side = p.chance(0.5) ? 1 : -1; if (i % 3 === 0) rock(t, side); else pebble(t, i % 4 === 1 ? 0 : side); }); break;
      case 'rain': { // 한 줄로 떨어지고 빈 길이 옆으로 옮겨 다닌다
        let hole = p.int(1, 8 - holes); const gap = lv === 'easy' ? 2300 : lv === 'normal' ? 1550 : 1250;
        for (let t = t0 + 600; t < t1; t += gap) {
          const v = 58 * fast;
          for (let c = 0; c < 9; c++) if (c < hole || c >= hole + holes) { const r = p.num(3.4, 5); add({ k: r > 4.4 ? 'rock' : 'pebble', t: t + p.num(0, 90), x: 5.5 + c * 11.1, y: -5, vx: 0, vy: v, r }); }
          hole = Math.max(0, Math.min(9 - holes, hole + p.of([-3, -2, 2, 3])));
        }
        break;
      }
      case 'giants': each(t0 + 400, t1, lv === 'hard' ? 3000 : 2600, (t) => giant(t)); each(t0 + 800, t1, 760, (t) => pebble(t)); break;
      case 'comets': each(t0 + 400, t1 - 200, lv === 'easy' ? 900 : 720, (t, i) => { comet(t, lv === 'easy' ? 0 : i % 2); if (lv === 'hard' && i % 2 === 0) comet(t + 180, 1); }); each(t0 + 1_400, t1, 900, (t) => rock(t)); break;
      case 'dragon': { const n = lv === 'easy' ? 1 : 2; for (let i = 0; i < n + (big && lv !== 'easy' ? 1 : 0); i++) dragon(t0 + 250 + (i * (t1 - t0) * 0.88) / (n + (big ? 1 : 0))); each(t0 + 900, t1, big ? 640 : 900, (t) => pebble(t)); break; }
      case 'swirl': if (big) { swirl(t0, (t0 + t1) / 2 - 200, 30); swirl((t0 + t1) / 2, t1, 70); } else swirl(t0, t1 - 300, p.num(32, 68)); each(t0 + 900, t1, 1_300, (t) => (big ? rock(t) : pebble(t))); break;
      case 'works': each(t0, t1 - 300, big ? 820 : 1_000, (t) => shell(t)); break;
      case 'cave': cave(t0, t1 - 500); break;
      default: { // 별똥별: 별 넷이 활처럼 줄지어. 사이로 혜성
        for (let t = t0 + 150; t < t1 - 400; t += 1_900) { const x = p.num(24, 76); const bend = p.num(-26, 26); for (let i = 0; i < 4; i++) star(t + i * 180, Math.max(7, Math.min(93, x + bend * Math.sin((i * Math.PI) / 3)))); }
        each(t0 + 300, t1 - 200, big ? 620 : 900, (t, i) => comet(t, lv === 'easy' ? 0 : i % 2)); each(t0 + 500, t1, big ? 560 : 800, (t, i) => (i % 3 ? pebble(t) : rock(t)));
      }
    }
  };

  const { own, mix } = THEME[board]; const mixed = p.shuffle(mix);
  // 거대 운석은 천천히 지나가서, 바로 뒤에 꽉 막힌 소나기가 오면 갈 길이 없다
  const middle: WaveId[] = board === 0 ? mixed : [own, mixed[0], own, mixed[1]]; const g = middle.indexOf('giants'); if (g >= 0 && middle[g + 1] === 'rain') { middle[g] = 'rain'; middle[g + 1] = 'giants'; }
  each(at(SLOT[0][0]), at(SLOT[0][1]), 430, (t, i) => (i % 3 === 2 ? rock(t) : pebble(t)));
  const waves: Wave[] = middle.map((id, i) => { wave(id, ...SLOT[i + 1]); return { t: at(SLOT[i + 1][0]), name: WAVE_NAME[id] }; });
  if (board === 0) { // 마지막 폭풍
    each(at(0.8), at(0.965), 300, (t, i) => { const side = p.of([-1, 0, 0, 1]); if (i % 4 === 0) rock(t, side); else pebble(t, side); });
    each(at(0.83), at(0.94), 1900, (t) => comet(t, 1)); if (lv !== 'easy') giant(at(0.81));
    waves.push({ t: at(0.795), name: '마지막 폭풍!' });
  } else { wave(own, SLOT[5][0], SLOT[5][1], true); waves.push({ t: at(0.795), name: `마지막! ${WAVE_NAME[own]}` }); }

  for (let t = 3_000; t < ms - 3_000; t += p.num(2_300, 3_300)) star(t);
  add({ k: 'shield', t: at(p.num(0.3, 0.36)), x: p.num(20, 80), y: -5, vx: 0, vy: 32, r: 5 });
  if (lv === 'easy') add({ k: 'shield', t: at(0.62), x: p.num(20, 80), y: -5, vx: 0, vy: 32, r: 5 });

  rocks.sort((a, b) => a.t - b.t);
  rocks.forEach((r, i) => { r.id = i; });
  return { rocks, ms, hearts, waves, holes: portals, board };
}

export const rockX = (m: Rock, t: number) => m.x + (m.vx * (t - m.t)) / 1000 + (m.a ? m.a * Math.sin((m.w! * (t - m.t)) / 1000) : 0);
export const rockY = (m: Rock, t: number) => m.y + (m.vy * (t - m.t)) / 1000;
/** 시각 t 에 판 위(와 바로 바깥)에 있나 */
export function rockAlive(m: Rock, t: number): boolean {
  if (t < m.t || (m.end !== undefined && t >= m.end)) return false;
  const y = rockY(m, t); const x = rockX(m, t);
  return y < FIELD_H + m.r + 4 && y > -40 && x > -m.r - 40 && x < FIELD_W + m.r + 40;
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
  /** 하트를 다 잃고 다시 난 횟수 · 쉬는 중이면 다시 날 때 (긴 시간제) */
  falls: number;
  down: number;
}
export type MeteorEvent = { type: 'hit' | 'star' | 'near' | 'shield' | 'block' | 'crack' | 'over' | 'down'; x: number; y: number; r: number; t: number; /** 불꽃탄의 색 번호 */ c?: number };

export const startMeteor = (c: MeteorCourse): MeteorRun => ({ t: 0, ...SHIP_START, hp: c.hearts, safe: 0, shield: false, stars: 0, near: 0, hits: 0, over: null, seen: {}, first: 0, falls: 0, down: 0 });

export const meteorScore = (run: MeteorRun) => Math.max(0, Math.floor(((run.over ?? run.t) / 1000) * POINT.second) + run.stars * POINT.star + run.near * POINT.near - run.falls * FALL_POINT);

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
      if (m.end !== undefined && was < m.end && run.t >= m.end) out.push({ type: 'crack', x: rockX(m, m.end), y: rockY(m, m.end), r: m.r, t: run.t, ...(m.c !== undefined ? { c: m.c } : {}) });
      if (run.t < run.down || run.seen[m.id] === 2 || !rockAlive(m, run.t)) continue;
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
        if (run.hp <= 0 && c.again) { run.falls++; run.hp = c.hearts; run.down = run.t + FALL_MS; run.safe = run.down + SAFE_MS; out.push({ type: 'down', x: run.x, y: run.y, r: m.r, t: run.t }); break; }
        if (run.hp <= 0) { run.over = Math.min(run.t, c.ms); out.push({ type: 'over', x: run.x, y: run.y, r: m.r, t: run.t }); break; }
        continue;
      }
      if (run.t < run.safe) continue;
      if (m.k === 'wall') continue; // 굴 벽은 늘 가까이 있어서 스친 점수가 없다
      if (gap < m.r + SHIP_R + NEAR) run.seen[m.id] = 1;
      else if (run.seen[m.id] === 1) { run.seen[m.id] = 2; run.near++; out.push({ type: 'near', x: run.x, y: run.y, r: m.r, t: run.t }); }
    }
    if (run.over === null && run.t >= c.ms) { run.over = c.ms; out.push({ type: 'over', x: run.x, y: run.y, r: 0, t: run.t }); }
  }
  return out;
}

/** 판마다 점수가 얼마나 더 나오나 (로봇으로 재서: 굴과 별똥별 잔치는 별이 많다). NPC 도 그만큼 더 번다 */
const RICH: Record<MiniLevel, number[]> = { easy: [1, 1, 1, 1, 1.4, 2.5], normal: [1, 1, 1, 1, 1.25, 2.5], hard: [1, 1, 1, 1, 1.3, 2.7] };
export const meteorRich = (seed: number, lv: MiniLevel) => RICH[lv][boardOf('meteor', seed)];

/** 지난 시간 안에 낼 수 있는 가장 큰 점수 (말이 안 되는 결과를 자른다) */
export function meteorMax(c: MeteorCourse, t: number): number {
  const on = c.rocks.filter((m) => m.t <= t);
  return Math.floor((Math.min(t, c.ms) / 1000) * POINT.second) + on.filter((m) => m.k === 'star').length * POINT.star + on.filter((m) => isRock(m) && m.k !== 'wall').length * POINT.near;
}

// ═══ ⏱❤️ 긴 판 · 목숨제 ═══
/** 하늘을 이어 붙인다: 여섯 하늘이 차례로 바뀌고 조금씩 거세진다. 목숨제는 더 가파르게 */
const NEXT: Record<'time' | 'life', Record<MiniLevel, MiniLevel[]>> = {
  time: { easy: ['easy', 'easy', 'normal', 'easy'], normal: ['normal', 'normal', 'hard', 'normal', 'hard'], hard: ['hard'] },
  life: { easy: ['easy', 'normal', 'normal', 'hard'], normal: ['normal', 'hard'], hard: ['hard'] },
};
function longCourse(seed: number, lv: MiniLevel, sp: Span): MeteorCourse {
  const parts = NEXT[sp.life ? 'life' : 'time'][lv]; const home = boardOf('meteor', seed); const rocks: Rock[] = []; const waves: Wave[] = []; const holes: Hole[] = []; const { ms } = sp;
  for (let i = 0, t0 = 0; t0 < ms; i++) {
    const q = sp.life ? parts[Math.min(i, parts.length - 1)] : parts[i % parts.length]; const bd = (home + i) % boardCount('meteor'); const more = Math.max(0, i - (sp.life ? 1 : 3));
    const c = makeMeteors(i ? seedFor('meteor', seed + i * 101, bd) : seed, q, Math.min(1.45, 1 + more * (sp.life ? 0.08 : 0.03)));
    if (i) waves.push({ t: t0, name: `다음 하늘! ${boardInfo('meteor', bd)?.title ?? ''}` });
    for (const r of c.rocks) if (t0 + r.t < ms) rocks.push({ ...r, t: t0 + r.t, ...(r.end !== undefined ? { end: t0 + r.end } : {}), id: rocks.length });
    for (const w of c.waves) if (t0 + w.t < ms) waves.push({ ...w, t: t0 + w.t });
    for (const o of c.holes ?? []) if (t0 + o.t < ms) holes.push({ ...o, t: t0 + o.t, end: t0 + o.end });
    t0 += c.ms;
  }
  return { rocks, waves, ms, holes, board: home, hearts: sp.life ? heartsOf(lv) : PLAN[lv].hearts, ...(sp.life ? {} : { again: true }) };
}

// ═══ 🌠 운석 전쟁 (배틀) ═══
/** 코스를 이어 붙인 긴 판: 갈수록 어려워진다. 날아온 운석을 더하므로 부를 때마다 새로 만든다 */
export function warCourse(seed: number, lv: MiniLevel, ms: number, hearts: number): MeteorCourse {
  const parts: MiniLevel[] = lv === 'easy' ? ['easy', 'normal', 'normal'] : lv === 'normal' ? ['normal', 'hard', 'hard'] : ['hard', 'hard', 'hard'];
  const rocks: Rock[] = []; const waves: Wave[] = []; const holes: Hole[] = []; let t0 = 0;
  parts.forEach((q, i) => {
    if (t0 >= ms) return;
    // 별똥별 잔치는 별이 너무 많아서 전쟁에는 안 나온다
    const c = makeMeteors(seedFor('meteor', seed + i, (seed + i) % (boardCount('meteor') - 1)), q);
    if (i > 0) waves.push({ t: t0, name: '더 거세져요!' });
    for (const r of c.rocks) if (t0 + r.t < ms) rocks.push({ ...r, t: t0 + r.t, ...(r.end !== undefined ? { end: t0 + r.end } : {}), id: rocks.length });
    for (const w of c.waves) if (t0 + w.t < ms) waves.push({ ...w, t: t0 + w.t });
    for (const o of c.holes ?? []) if (t0 + o.t < ms) holes.push({ ...o, t: t0 + o.t, end: t0 + o.end });
    t0 += c.ms;
  });
  return { rocks, waves, ms, hearts, holes };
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
