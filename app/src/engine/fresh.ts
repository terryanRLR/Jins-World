// 방금 나온 것은 한동안 다시 안 나오게 뽑기 (투표 · 밸런스 질문, 라이어 찾기 낱말, 골프 홀, 벽돌 판).
// 방마다 「요즘 나온 것」을 목록마다 번호로 적어 둔다: 심판이 방의 숨은 칸(secret/seen)에 두고 ctx.seen 으로 넘긴다. 게임을 바꾸거나 새로 시작해도 이어진다.
// 게임은 이번에 나온 것을 상태의 used 에 적고 rules.seen 으로 돌려준다. 앞으로 나올 것의 단서가 되니 used 는 publicView 에 넣지 않는다.
import { rngInt } from './rng';

/** 목록 이름 → 나온 번호들 (오래된 것부터) */
export type Seen = Record<string, number[]>;
/** 목록의 이만큼이 지나기 전에는 다시 안 나온다. 다 채우지 않는 것은 마지막에 남은 하나가 뻔해지지 않게 */
const REST = 0.8;
/** 방에 적어 둘 때 한 목록에 많아야 이만큼 */
const KEEP = 160;

/** 나온 것을 뒤에 붙인다. 전에 나온 것이면 뒤로 옮긴다 */
export function addSeen(list: number[] | undefined, more: number[]): number[] {
  return [...(list ?? []).filter((x) => !more.includes(x)), ...more.filter((x, i) => more.indexOf(x) === i)].slice(-KEEP);
}
export function mergeSeen(a: Seen | undefined, b: Seen | undefined): Seen {
  const out: Seen = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) if (v?.length) out[k] = addSeen(out[k], v);
  return out;
}
/** 아직 쉬고 있는 번호들: 마지막에 나온 n × rest 개 */
export function tiredOf(n: number, seen: number[] | undefined, rest = REST): Set<number> {
  const keep = Math.min(n - 1, Math.floor(n * rest)); const list = (seen ?? []).filter((x) => x < n);
  return new Set(keep > 0 ? list.slice(-keep) : []);
}
/** 0 ~ n-1 에서 하나. rest 는 쉬게 할 몫 (목록이 작으면 줄인다) */
export function pickFresh(n: number, seen: number[] | undefined, state: number, rest = REST): { value: number; state: number } {
  const tired = tiredOf(n, seen, rest);
  const pool = Array.from({ length: n }, (_, i) => i).filter((i) => !tired.has(i));
  const r = rngInt(state, 0, pool.length - 1);
  return { value: pool[r.value], state: r.state };
}
/**
 * 시드 하나로 여러 개를 한꺼번에 뽑는 게임 (골프 홀 · 벽돌 판): 시드를 몇 개 뽑아 보고, 요즘 나온 것이 가장 덜 든 시드를 고른다.
 * 시드만 보내는 것은 그대로라서 폰마다 똑같이 만들 수 있다. 꼭 겹쳐야 하면 오래된 것이 겹치게.
 */
export function freshSeed(seen: number[] | undefined, draw: () => number, takes: (seed: number) => number[], tries = 600): number {
  const first = draw(); if (!seen?.length) return first;
  const age = new Map(seen.map((x, i) => [x, i + 1])); const cost = (seed: number) => takes(seed).reduce((a, x) => a + (age.has(x) ? 1_000 + age.get(x)! : 0), 0);
  let best = first; let low = cost(first);
  for (let i = 0; i < tries && low > 0; i++) { const s = draw(); const c = cost(s); if (c < low) { low = c; best = s; } }
  return best;
}
/** 방이나 폰에서 읽은 것을 바로잡는다 */
export function fixSeen(raw: unknown): Seen {
  const out: Seen = {};
  for (const [k, v] of Object.entries((raw ?? {}) as Record<string, unknown>)) { const list = Object.values((v ?? {}) as object).filter((x): x is number => Number.isInteger(x) && x >= 0); if (list.length) out[k] = list.slice(-KEEP); }
  return out;
}
