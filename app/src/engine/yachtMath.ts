// 요트 주사위 셈 (확장안 2-3): 점수표 칸 · 칸 점수 · 다시 굴릴 주사위 고르기 · 칸 고르기
// 「요트」는 오래된 민속 주사위 놀이다. 상품 이름(야찌)은 쓰지 않는다.
// 순수 함수만. 규칙 코드(yacht.ts) · NPC · 시험이 같이 쓴다.
import { rngNext } from './rng';
import type { NpcLevel } from './types';

export const CATS = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'choice', 'four', 'full', 'small', 'large', 'yacht'] as const;
export type Cat = (typeof CATS)[number];

export const CAT_LABEL: Record<Cat, string> = {
  ones: '1', twos: '2', threes: '3', fours: '4', fives: '5', sixes: '6',
  choice: '초이스', four: '포카드', full: '풀하우스', small: '작은 줄', large: '큰 줄', yacht: '요트',
};
export const CAT_HELP: Record<Cat, string> = {
  ones: '1 눈의 합', twos: '2 눈의 합', threes: '3 눈의 합', fours: '4 눈의 합', fives: '5 눈의 합', sixes: '6 눈의 합',
  choice: '다섯 개 합', four: '같은 눈 4개 이상이면 다섯 개 합', full: '3개 + 2개면 다섯 개 합',
  small: '4개 이어지면 15', large: '5개 이어지면 30', yacht: '5개 모두 같으면 50',
};

/** 위쪽(1~6) 합이 이만큼이면 보너스 */
export const BONUS_AT = 63;
export const BONUS = 35;

const UPPER: Cat[] = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
export const isUpper = (c: Cat) => UPPER.includes(c);

function counts(dice: number[]): number[] {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) n[d]++;
  return n;
}
const sum = (dice: number[]) => dice.reduce((a, b) => a + b, 0);
const hasRun = (n: number[], len: number) => {
  for (let s = 1; s + len - 1 <= 6; s++) {
    let ok = true;
    for (let v = s; v < s + len; v++) if (n[v] === 0) ok = false;
    if (ok) return true;
  }
  return false;
};

/** 주사위 다섯 개로 그 칸에 쓸 점수 */
export function scoreOf(cat: Cat, dice: number[]): number {
  const n = counts(dice);
  const i = UPPER.indexOf(cat);
  if (i >= 0) return n[i + 1] * (i + 1);
  switch (cat) {
    case 'choice': return sum(dice);
    case 'four': return n.some((x) => x >= 4) ? sum(dice) : 0;
    case 'full': return n.some((x) => x === 5) || (n.some((x) => x === 3) && n.some((x) => x === 2)) ? sum(dice) : 0;
    case 'small': return hasRun(n, 4) ? 15 : 0;
    case 'large': return hasRun(n, 5) ? 30 : 0;
    case 'yacht': return n.some((x) => x === 5) ? 50 : 0;
    default: return 0;
  }
}

export type Sheet = Partial<Record<Cat, number>>;

export const upperSum = (sh: Sheet) => UPPER.reduce((a, c) => a + (sh[c] ?? 0), 0);
export const bonusOf = (sh: Sheet, on: boolean) => (on && upperSum(sh) >= BONUS_AT ? BONUS : 0);
export const totalOf = (sh: Sheet, bonus: boolean) => CATS.reduce((a, c) => a + (sh[c] ?? 0), 0) + bonusOf(sh, bonus);
export const openCats = (sh: Sheet) => CATS.filter((c) => sh[c] === undefined);

// ── NPC (확장안 2-3: 칸별 기대값 표, 어려움은 다시 굴림까지 본다) ──
/** 칸마다 「보통 이 정도는 받는다」 점수. 칸을 고를 때 이만큼을 빼서 견준다 */
export const PAR: Record<Cat, number> = {
  ones: 2, twos: 5, threes: 8, fours: 11, fives: 14, sixes: 17,
  choice: 22, four: 13, full: 16, small: 11, large: 14, yacht: 12,
};

/** 이 주사위로 칸 하나를 고른다. easy 는 지금 점수가 가장 큰 칸, 나머지는 「점수 − 보통 점수」(+ 위쪽 보너스 생각) */
export function pickCat(dice: number[], sheet: Sheet, level: NpcLevel, bonus: boolean): Cat {
  const open = openCats(sheet);
  let best = open[0];
  let bestV = -Infinity;
  for (const c of open) {
    const s = scoreOf(c, dice);
    let v = s;
    if (level !== 'easy') {
      v = s - PAR[c];
      // 위쪽은 눈 × 3 을 넘기면 보너스에 가까워진다
      if (bonus && isUpper(c)) {
        const face = UPPER.indexOf(c) + 1;
        v += (s - face * 3) * 0.6;
      }
    }
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best;
}

/** 칸을 고른 값 (어려움의 앞보기에 쓴다) */
function bestValue(dice: number[], sheet: Sheet, bonus: boolean): number {
  let v = -Infinity;
  for (const c of openCats(sheet)) {
    const s = scoreOf(c, dice);
    let x = s - PAR[c];
    if (bonus && isUpper(c)) x += (s - (UPPER.indexOf(c) + 1) * 3) * 0.6;
    if (x > v) v = x;
  }
  return v;
}

/** k 개를 굴려 나올 수 있는 눈 묶음과 그 확률 (작은 것부터 정렬된 묶음) */
const outcomeCache: Record<number, { dice: number[]; p: number }[]> = {};
export function outcomes(k: number): { dice: number[]; p: number }[] {
  if (outcomeCache[k]) return outcomeCache[k];
  const map = new Map<string, { dice: number[]; p: number }>();
  const total = 6 ** k;
  const cur: number[] = [];
  const walk = (i: number) => {
    if (i === k) {
      const d = [...cur].sort((a, b) => a - b);
      const key = d.join();
      const e = map.get(key);
      if (e) e.p += 1 / total;
      else map.set(key, { dice: d, p: 1 / total });
      return;
    }
    for (let v = 1; v <= 6; v++) { cur.push(v); walk(i + 1); cur.pop(); }
  };
  walk(0);
  outcomeCache[k] = [...map.values()];
  return outcomeCache[k];
}

/** 남길 주사위 후보 (자리 번호 묶음). 같은 눈 묶음은 하나만 */
function holdChoices(dice: number[]): boolean[][] {
  const seen = new Set<string>();
  const out: boolean[][] = [];
  for (let m = 0; m < 32; m++) {
    const keep = dice.map((_, i) => !!(m & (1 << i)));
    const key = dice.filter((_, i) => keep[i]).sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(keep);
  }
  return out;
}

/** 쉬움 · 보통: 가장 많은 눈을 남긴다. 보통은 4개 이어지면 줄을 노린다 */
function simpleHold(dice: number[], level: NpcLevel): boolean[] {
  const n = counts(dice);
  if (level !== 'easy') {
    // 이어진 4개(작은 줄)가 있으면 그것을 남기고 하나만 굴린다
    for (let s = 1; s <= 3; s++) {
      if ([0, 1, 2, 3].every((k) => n[s + k] > 0)) {
        const used = new Set<number>();
        return dice.map((d) => (d >= s && d < s + 4 && !used.has(d) ? (used.add(d), true) : false));
      }
    }
  }
  let face = 6;
  for (let v = 6; v >= 1; v--) if (n[v] > n[face]) face = v;
  return dice.map((d) => d === face);
}

/** 다시 굴릴지 정한다: 남길 주사위 (모두 true 면 그만 굴리고 칸을 고른다) */
export function npcHold(dice: number[], sheet: Sheet, rollsLeft: number, level: NpcLevel, bonus: boolean, rng0: number): { hold: boolean[]; rng: number } {
  if (level !== 'hard') {
    const hold = simpleHold(dice, level);
    // 지금 칸이 이미 좋으면 멈춘다 (요트 · 큰 줄)
    if (scoreOf('yacht', dice) > 0 && openCats(sheet).includes('yacht')) return { hold: dice.map(() => true), rng: rng0 };
    if (level === 'normal' && scoreOf('large', dice) > 0 && openCats(sheet).includes('large')) return { hold: dice.map(() => true), rng: rng0 };
    // 쉬움은 가끔 그냥 멈춘다
    if (level === 'easy') {
      const r = rngNext(rng0);
      if (r.value < 0.25) return { hold: dice.map(() => true), rng: r.state };
      return { hold, rng: r.state };
    }
    return { hold, rng: rng0 };
  }
  // 어려움: 남길 묶음마다 한 번 더 굴렸을 때 고를 칸 값의 기댓값을 셈해서 가장 큰 것
  let best = dice.map(() => true);
  let bestV = bestValue(dice, sheet, bonus);
  for (const keep of holdChoices(dice)) {
    const kept = dice.filter((_, i) => keep[i]);
    const k = 5 - kept.length;
    if (k === 0) continue;
    let ev = 0;
    for (const o of outcomes(k)) ev += o.p * bestValue([...kept, ...o.dice], sheet, bonus);
    // 굴릴 기회가 두 번이면 한 번 더 고칠 수 있으니 조금 더 쳐 준다
    if (rollsLeft > 1) ev += 0.6 * k;
    if (ev > bestV + 1e-9) {
      bestV = ev;
      best = keep;
    }
  }
  return { hold: best, rng: rng0 };
}
