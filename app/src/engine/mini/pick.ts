// 코스를 만들 때 쓰는 시드 난수 한 묶음: 같은 시드면 어느 폰에서나 같은 순서로 나온다.
import { rngNext } from '../rng';

export interface Pick {
  /** lo 이상 hi 이하 정수 */
  int(lo: number, hi: number): number;
  /** lo 이상 hi 미만 소수 */
  num(lo: number, hi: number): number;
  /** p 의 확률로 참 */
  chance(p: number): boolean;
  of<T>(list: readonly T[]): T;
  shuffle<T>(list: readonly T[]): T[];
  state(): number;
}

export function picker(seed: number): Pick {
  let s = seed >>> 0;
  const next = () => { const r = rngNext(s); s = r.state; return r.value; };
  const p: Pick = {
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    num: (lo, hi) => lo + next() * (hi - lo),
    chance: (k) => next() < k,
    of: (list) => list[Math.floor(next() * list.length)],
    shuffle: (list) => {
      const a = [...list];
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    },
    state: () => s,
  };
  return p;
}

/** 소수를 짧게 (Firebase 에 안 넣어도 폰마다 같은 값이 나오게) */
export const r2 = (v: number) => Math.round(v * 100) / 100;
