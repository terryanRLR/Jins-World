// 같은 시드 코스 (확장안 4-3 · 4-5 · 5-1): 「가 길」 미니게임 네 가지의 문제 · 배치 · 명령 목록 · NPC · 점수.
// 심판이 시드로 코스를 한 번 만들어 상태에 넣으면, 모두의 폰이 같은 코스를 각자 재고 결과 숫자만 보낸다 (반응속도 · 연타와 같은 길).
// ⏱ 스톱워치 · 🔢 숫자 터치 · 🚩 청기 백기 · 🎨 색깔 함정 · 🔍 다른 색깔 찾기 · 🧮 암산 레이스 · ☄️ 운석 피하기 · 🍰 시루떡 쌓기. 순수 함수만.
import { rngInt, shuffle } from './rng';
import { type Quiz, makeQuiz, normal } from './miniMath';
import type { NpcLevel } from './types';

export type CourseKind = 'stopwatch' | 'touch' | 'flags' | 'colors' | 'oddcolor' | 'mathrace' | 'meteor' | 'stack';
export const COURSE_KINDS: CourseKind[] = ['stopwatch', 'touch', 'flags', 'colors', 'oddcolor', 'mathrace', 'meteor', 'stack'];
/** 끝날 때 한 번에 내는 코스 (그 전에 온 결과는 받지 않는다). 나머지는 시작한 뒤 언제든 */
export const END_KINDS: CourseKind[] = ['flags', 'colors', 'oddcolor', 'mathrace'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ── ⏱ 스톱워치 정확히 멈추기 ──
/** 처음 3초만 숫자가 보이고 그다음은 가려진다 */
export const STOP_SHOW_MS = 3_000;
/** 목표를 넘겨도 이만큼은 더 기다린다 */
export const STOP_EXTRA_MS = 5_000;
/** 안 누름 */
export const STOP_NONE = 99_999;

/** 목표 시간: 5 · 5.5 · … · 9초 */
export function makeTarget(rng0: number): { target: number; rng: number } {
  const r = rngInt(rng0, 0, 8);
  return { target: 5_000 + r.value * 500, rng: r.state };
}

// ── 🔢 1~25 숫자 터치 ──
export const TOUCH_N = 25;
export const TOUCH_MS = 30_000;
/** 다 못 누르면 결과 = 이 값 + 못 누른 개수 (다 누른 사람보다 늘 아래) */
export const TOUCH_UNFINISHED = 100_000;

export function makeLayout(rng0: number): { layout: number[]; rng: number } {
  const s = shuffle(Array.from({ length: TOUCH_N }, (_, i) => i + 1), rng0);
  return { layout: s.items, rng: s.state };
}

// ── 🚩 청기 백기 ──
/** 명령 하나 보여 주는 시간 (어르신도 따라오게 넉넉히) */
export const FLAG_MS = 2_200;
export const FLAG_N = 10;
/** 첫 명령 전 준비 시간 */
export const FLAG_LEAD_MS = 1_000;

export interface FlagCmd {
  text: string;
  /** 명령 뒤 깃발 모양: [청기 올림, 백기 올림] */
  want: [boolean, boolean];
}

/** 깃발이 둘 다 내려간 채로 시작한다. 「~하지 마」는 그대로 둬야 한다 */
export function makeFlags(rng0: number, n = FLAG_N): { flags: FlagCmd[]; rng: number } {
  let rng = rng0;
  const pick = (lo: number, hi: number) => {
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    return r.value;
  };
  const name = ['청기', '백기'];
  let cur: [boolean, boolean] = [false, false];
  const flags: FlagCmd[] = [];
  for (let i = 0; i < n; i++) {
    const kind = pick(0, 9);
    const f = pick(0, 1);
    const want: [boolean, boolean] = [...cur];
    let text: string;
    if (kind <= 5) {
      // 하나 바꾸기: 지금과 반대로
      want[f] = !cur[f];
      text = `${name[f]} ${want[f] ? '올려' : '내려'}!`;
    } else if (kind <= 7) {
      // 함정: 「~하지 마」 → 그대로
      text = `${name[f]} ${cur[f] ? '내리지' : '올리지'} 마!`;
    } else {
      // 둘 다 바꾸기 (하나는 「하지 말고」)
      want[f] = !cur[f];
      const g = 1 - f;
      want[g] = !cur[g];
      text = `${name[f]} ${want[f] ? '올리고' : '내리고'} ${name[g]} ${want[g] ? '올려' : '내려'}!`;
    }
    flags.push({ text, want });
    cur = want;
  }
  return { flags, rng };
}

/** 명령 i 가 보이는 동안 (go 시작부터 ms) */
export const flagWindow = (i: number) => ({ from: FLAG_LEAD_MS + i * FLAG_MS, to: FLAG_LEAD_MS + (i + 1) * FLAG_MS });

// ── 🎨 색깔 함정 ──
export const COLOR_MS = 20_000;
export const COLOR_N = 60;
export const COLOR_NAME = ['빨강', '파랑', '초록', '노랑'];
export const COLOR_HEX = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00'];

export interface ColorItem {
  /** 쓰인 글자 */
  word: number;
  /** 글자 색 (이것을 누른다) */
  ink: number;
}

/** 열에 일곱은 글자와 색이 다르다 */
export function makeColors(rng0: number, n = COLOR_N): { colors: ColorItem[]; rng: number } {
  let rng = rng0;
  const colors: ColorItem[] = [];
  for (let i = 0; i < n; i++) {
    const w = rngInt(rng, 0, 3);
    const same = rngInt(w.state, 1, 10);
    let ink = w.value;
    rng = same.state;
    if (same.value <= 7) {
      const d = rngInt(rng, 1, 3);
      rng = d.state;
      ink = (w.value + d.value) % 4;
    }
    colors.push({ word: w.value, ink });
  }
  return { colors, rng };
}

/** 맞히면 +1, 틀리면 −1 (0 밑으로는 안 간다) */
export function colorScore(answers: boolean[]): number {
  let s = 0;
  for (const ok of answers) s = Math.max(0, s + (ok ? 1 : -1));
  return s;
}

// ── 🔍 다른 색깔 찾기 ──
export const ODD_MS = 20_000;
export const ODD_N = 40;
/** 틀리게 누르면 잠깐 못 누른다 */
export const ODD_LOCK_MS = 1_000;

export interface OddItem {
  /** 판 크기 (n×n) */
  n: number;
  /** 다른 칸 */
  at: number;
  /** 색: 색상 · 채도 · 밝기 (%) */
  h: number;
  s: number;
  l: number;
  /** 다른 칸의 밝기 차이 (갈수록 작아진다) */
  d: number;
}

/** 2×2 에서 시작해 두 문제마다 한 줄씩 늘어 7×7 까지. 색 차이는 갈수록 작아진다 */
export function makeOdd(rng0: number, count = ODD_N): { odd: OddItem[]; rng: number } {
  let rng = rng0;
  const pick = (lo: number, hi: number) => {
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    return r.value;
  };
  const odd: OddItem[] = [];
  for (let i = 0; i < count; i++) {
    const n = Math.min(2 + Math.floor(i / 2), 7);
    const at = pick(0, n * n - 1);
    const h = pick(0, 359);
    const s = pick(55, 80);
    const l = pick(40, 58);
    const size = Math.max(4, Math.round(24 - i * 1.2));
    const d = pick(0, 1) === 0 ? size : -size;
    odd.push({ n, at, h, s, l, d });
  }
  return { odd, rng };
}

export const oddColor = (o: OddItem, odd: boolean) => `hsl(${o.h} ${o.s}% ${odd ? o.l + o.d : o.l}%)`;

// ── 🧮 암산 레이스 ──
export const MATH_MS = 20_000;
export const MATH_N = 40;

/** 폭탄 돌리기와 같은 셈 문제를 줄줄이 */
export function makeMath(rng0: number, count = MATH_N): { quizzes: Quiz[]; rng: number } {
  let rng = rng0;
  const quizzes: Quiz[] = [];
  for (let i = 0; i < count; i++) {
    const q = makeQuiz(rng);
    rng = q.rng;
    quizzes.push(q.quiz);
  }
  return { quizzes, rng };
}

// ── ☄️ 운석 피하기 ──
export const METEOR_MS = 30_000;
/** 내 우주선: 가로 위치 0~100, 반지름 */
export const SHIP_R = 5;
/** 1초에 움직이는 거리 */
export const SHIP_SPEED = 75;
/** 우주선이 있는 높이 (0 = 위, 1 = 아래) */
export const HIT_Y0 = 0.86;
export const HIT_Y1 = 0.98;

export interface Meteor {
  /** 나타나는 때 (go 시작부터 ms) */
  t: number;
  /** 가로 위치 0~100 */
  x: number;
  /** 위에서 아래까지 떨어지는 데 걸리는 ms */
  v: number;
  /** 반지름 */
  r: number;
}

/** 갈수록 자주, 빨리 떨어진다 */
export function makeMeteors(rng0: number): { meteors: Meteor[]; rng: number } {
  let rng = rng0;
  const pick = (lo: number, hi: number) => {
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    return r.value;
  };
  const meteors: Meteor[] = [];
  let t = 800;
  while (t < METEOR_MS) {
    const p = t / METEOR_MS;
    meteors.push({ t, x: pick(4, 96), v: Math.round(2600 - 1300 * p) + pick(-200, 200), r: pick(5, 9) });
    t += Math.round(950 - 650 * p) + pick(-150, 150);
  }
  return { meteors, rng };
}

/** 운석의 높이 (0 = 위, 1 = 아래). 아직 안 나왔거나 지나갔으면 그 밖의 값 */
export const meteorY = (m: Meteor, t: number) => (t - m.t) / m.v;

/** 시각 t 에 x 자리의 우주선이 운석에 맞았나 */
export function meteorHit(meteors: Meteor[], t: number, x: number): boolean {
  for (const m of meteors) {
    if (m.t > t) break;
    const y = meteorY(m, t);
    if (y >= HIT_Y0 && y <= HIT_Y1 && Math.abs(m.x - x) < m.r * 0.8 + SHIP_R) return true;
  }
  return false;
}

/** 우주선을 목표 쪽으로 dt 만큼 움직인다 */
export function moveShip(x: number, goal: number, dt: number): number {
  const step = (SHIP_SPEED * dt) / 1000;
  const nx = Math.abs(goal - x) <= step ? goal : x + Math.sign(goal - x) * step;
  return clamp(nx, SHIP_R, 100 - SHIP_R);
}

// ── 🍰 시루떡 쌓기 ──
export const STACK_MS = 30_000;
export const STACK_N = 40;
/** 첫 떡: 왼쪽 끝 · 너비 (판 너비 100) */
export const STACK_L0 = 20;
export const STACK_W0 = 60;
/** 이만큼 안쪽이면 딱 맞은 것으로 본다 (안 잘린다) */
export const STACK_SNAP = 1.5;

/** 층마다 떡이 한 번 왔다 갔다 하는 ms. 갈수록 빨라진다 */
export function makeCakes(rng0: number, count = STACK_N): { cakes: number[]; rng: number } {
  let rng = rng0;
  const cakes: number[] = [];
  for (let i = 0; i < count; i++) {
    const r = rngInt(rng, -100, 100);
    rng = r.state;
    cakes.push(Math.max(650, 1900 - i * 45) + r.value);
  }
  return { cakes, rng };
}

/** 층 i 의 움직이는 떡의 왼쪽 끝. 아래 떡 바로 옆(안 겹침)에서 시작해 반대쪽 옆까지 갔다가 돌아온다 */
export function slideX(L: number, w: number, period: number, t: number, i: number): number {
  const ph = (((t % period) + period) % period) / period;
  const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2;
  return i % 2 === 0 ? L - w + tri * 2 * w : L + w - tri * 2 * w;
}

/** 떡을 떨어뜨린다: 삐져나온 만큼 잘린다. 하나도 안 겹치면 null (끝) */
export function stackDrop(L: number, w: number, x: number): { L: number; w: number; perfect: boolean } | null {
  const d = x - L;
  if (Math.abs(d) <= STACK_SNAP) return { L, w, perfect: true };
  const over = w - Math.abs(d);
  if (over < 1) return null;
  return { L: d > 0 ? x : L, w: over, perfect: false };
}

// ── 시간 · 점수 ──
/** go 시작부터 끝까지 (스톱워치는 목표 + 여유) */
export function courseMs(kind: CourseKind, target: number, flagCount: number): number {
  switch (kind) {
    case 'stopwatch': return target + STOP_EXTRA_MS;
    case 'touch': return TOUCH_MS;
    case 'flags': return FLAG_LEAD_MS + flagCount * FLAG_MS;
    case 'oddcolor': return ODD_MS;
    case 'mathrace': return MATH_MS;
    case 'meteor': return METEOR_MS;
    case 'stack': return STACK_MS;
    default: return COLOR_MS;
  }
}

/** 받은 결과를 받을 수 있는 범위로 */
export function clampResult(kind: CourseKind, v: number, flagCount: number): number {
  switch (kind) {
    case 'stopwatch': return clamp(v, 0, STOP_NONE);
    case 'touch': return v >= TOUCH_UNFINISHED ? clamp(v, TOUCH_UNFINISHED, TOUCH_UNFINISHED + TOUCH_N) : clamp(v, 1_000, TOUCH_MS);
    case 'flags': return clamp(v, 0, flagCount);
    case 'oddcolor': return clamp(v, 0, ODD_N);
    case 'mathrace': return clamp(v, 0, MATH_N);
    case 'meteor': return clamp(v, 0, METEOR_MS);
    case 'stack': return clamp(v, 0, STACK_N);
    default: return clamp(v, 0, COLOR_N);
  }
}

/** 순위 값 (클수록 위). 안 낸 사람은 꼴찌 */
export function courseValue(kind: CourseKind, v: number | undefined): number {
  if (v === undefined) return -1_000_000;
  return kind === 'stopwatch' || kind === 'touch' ? -v : v;
}

// ── NPC ──
export function npcCourse(kind: CourseKind, level: NpcLevel, rng0: number, flagCount = FLAG_N): { v: number; rng: number } {
  const L = level === 'easy' ? 0 : level === 'normal' ? 1 : 2;
  switch (kind) {
    case 'stopwatch': {
      const r = normal(rng0, 0, [600, 350, 180][L]);
      return { v: Math.round(Math.abs(r.value)), rng: r.rng };
    }
    case 'touch': {
      const r = normal(rng0, [26_000, 20_000, 15_000][L], [4_000, 3_000, 2_500][L]);
      const ms = Math.round(clamp(r.value, 8_000, 60_000));
      if (ms <= TOUCH_MS) return { v: ms, rng: r.rng };
      // 시간 안에 못 끝냄: 그때까지 누른 개수만큼
      const reached = Math.floor((TOUCH_MS / ms) * TOUCH_N);
      return { v: TOUCH_UNFINISHED + (TOUCH_N - reached), rng: r.rng };
    }
    case 'flags': {
      const r = normal(rng0, [0.6, 0.75, 0.9][L] * flagCount, 1.2);
      return { v: Math.round(clamp(r.value, 0, flagCount)), rng: r.rng };
    }
    case 'oddcolor': {
      const r = normal(rng0, [7, 11, 15][L], 2);
      return { v: Math.round(clamp(r.value, 0, ODD_N)), rng: r.rng };
    }
    case 'mathrace': {
      const r = normal(rng0, [6, 9, 12][L], 2);
      return { v: Math.round(clamp(r.value, 0, MATH_N)), rng: r.rng };
    }
    case 'meteor': {
      const r = normal(rng0, [9_000, 15_000, 22_000][L], [3_000, 4_000, 4_000][L]);
      return { v: Math.round(clamp(r.value, 1_500, METEOR_MS)), rng: r.rng };
    }
    case 'stack': {
      const r = normal(rng0, [6, 10, 14][L], [2, 3, 3][L]);
      return { v: Math.round(clamp(r.value, 1, STACK_N)), rng: r.rng };
    }
    default: {
      const r = normal(rng0, [9, 13, 17][L], 2.5);
      return { v: Math.round(clamp(r.value, 0, COLOR_N)), rng: r.rng };
    }
  }
}

/** NPC 결과를 낼 시각 (go 시작부터 ms) */
export function npcCourseAt(kind: CourseKind, v: number, total: number, target: number): number {
  if (kind === 'stopwatch') return target + 300;
  if (kind === 'touch' && v < TOUCH_UNFINISHED) return v;
  // 운석에 맞으면 그때 낸다 (끝까지 버티면 끝에)
  if (kind === 'meteor' && v < METEOR_MS) return v + 300;
  return total + 300;
}

/** 결과 화면 한 줄 */
export function courseDetail(kind: CourseKind, v: number | undefined, flagCount: number): string {
  if (v === undefined) return '안 함';
  switch (kind) {
    case 'stopwatch': return v >= STOP_NONE ? '안 누름' : `${(v / 1000).toFixed(2)}초 차이`;
    case 'touch': return v >= TOUCH_UNFINISHED ? `${TOUCH_N - (v - TOUCH_UNFINISHED)}까지` : `${(v / 1000).toFixed(1)}초`;
    case 'flags': return `${v}/${flagCount} 맞힘`;
    case 'oddcolor': return `${v}개 찾음`;
    case 'meteor': return v >= METEOR_MS ? '끝까지 버팀!' : `${(v / 1000).toFixed(1)}초 버팀`;
    case 'stack': return `${v}층`;
    default: return `${v}점`;
  }
}
