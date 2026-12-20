// 시드를 넣는 난수 (mulberry32). 상태가 숫자 하나라서 Firebase에 그대로 저장되고,
// 심판 폰이 바뀌어도 같은 순서로 이어진다. 순수 함수라서 시험하기 쉽다.

export interface RngStep {
  value: number; // 0 이상 1 미만
  state: number;
}

export function rngNext(state: number): RngStep {
  let t = (state + 0x6d2b79f5) >>> 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: next };
}

export function rngInt(state: number, min: number, max: number): { value: number; state: number } {
  const s = rngNext(state);
  return { value: min + Math.floor(s.value * (max - min + 1)), state: s.state };
}

export function rollDie(state: number): { value: number; state: number } {
  return rngInt(state, 1, 6);
}

export function newSeed(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return Math.floor(Math.random() * 4294967296);
}

/** Fisher–Yates 섞기 (카드 게임에서 쓴다). */
export function shuffle<T>(items: T[], state: number): { items: T[]; state: number } {
  const a = [...items];
  let s = state;
  for (let i = a.length - 1; i > 0; i--) {
    const r = rngInt(s, 0, i);
    s = r.state;
    [a[i], a[r.value]] = [a[r.value], a[i]];
  }
  return { items: a, state: s };
}
