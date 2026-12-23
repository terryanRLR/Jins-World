// 땅따먹기의 셈: 점판의 선 번호 · 칸을 두른 선 · NPC 가 고르기.
// 칸이 n × n 이면 선은 가로 (n + 1) × n 개 다음에 세로 n × (n + 1) 개. 칸 번호는 왼쪽 위부터.
import type { NpcLevel } from './types';
import { rngNext } from './rng';

export const lineCount = (n: number) => 2 * n * (n + 1);
export interface Line { across: boolean; r: number; c: number }
export function lineAt(n: number, e: number): Line { const H = (n + 1) * n; return e < H ? { across: true, r: Math.floor(e / n), c: e % n } : { across: false, r: Math.floor((e - H) / (n + 1)), c: (e - H) % (n + 1) }; }
/** 칸을 두른 선 넷 (위 · 아래 · 왼쪽 · 오른쪽) */
export function sidesOf(n: number, box: number): number[] { const r = Math.floor(box / n); const c = box % n; const H = (n + 1) * n; return [r * n + c, (r + 1) * n + c, H + r * (n + 1) + c, H + r * (n + 1) + c + 1]; }
/** 선이 닿은 칸 (한두 개) */
export function boxesAt(n: number, e: number): number[] {
  const l = lineAt(n, e); const out: number[] = [];
  if (l.across) { if (l.r > 0) out.push((l.r - 1) * n + l.c); if (l.r < n) out.push(l.r * n + l.c); } else { if (l.c > 0) out.push(l.r * n + l.c - 1); if (l.c < n) out.push(l.r * n + l.c); }
  return out;
}
/** 이 선을 그으면 닫히는 칸 */
export const closedBy = (n: number, on: Set<number>, e: number): number[] => boxesAt(n, e).filter((b) => sidesOf(n, b).every((x) => x === e || on.has(x)));
/** 칸마다 둘러진 선 수 */
export const degree = (n: number, on: Set<number>, b: number) => sidesOf(n, b).filter((x) => on.has(x)).length;

/** 이 선을 그은 뒤, 다음 사람이 이어서 다 먹을 수 있는 땅 (worth = 칸마다 값) */
export function giveaway(n: number, on: Set<number>, e: number, worth: (b: number) => number): number {
  const s = new Set(on); s.add(e); let sum = 0; const q = boxesAt(n, e);
  while (q.length) { const b = q.pop()!; const open = sidesOf(n, b).filter((x) => !s.has(x)); if (open.length !== 1) continue; for (const k of closedBy(n, s, open[0])) sum += worth(k); s.add(open[0]); q.push(...boxesAt(n, open[0])); }
  return sum;
}

/** 서투른 NPC 는 먹을 땅을 못 보거나, 남에게 줄 선을 그냥 긋는다 */
const MISS: Record<NpcLevel, number> = { easy: 0.35, normal: 0.06, hard: 0 };
const CARELESS: Record<NpcLevel, number> = { easy: 0.45, normal: 0.12, hard: 0 };
/** NPC 가 그을 선. players 는 같이 하는 사람 수 */
export function npcLine(n: number, lines: number[], stars: number[], players: number, level: NpcLevel, rng: number): { e: number; rng: number } {
  const on = new Set(lines); const left = Array.from({ length: lineCount(n) }, (_, i) => i).filter((e) => !on.has(e)); const a = rngNext(rng); const b = rngNext(a.state); const c = rngNext(b.state); const done = (list: number[]) => ({ e: list[Math.floor(c.value * list.length)] ?? -1, rng: c.state });
  const worth = (x: number) => (stars.includes(x) ? 2 : 1); const gain = (e: number) => closedBy(n, on, e).reduce((s, x) => s + worth(x), 0);
  const wins = left.filter((e) => gain(e) > 0); const safe = left.filter((e) => !gain(e) && giveaway(n, on, e, worth) === 0);
  if (wins.length && a.value >= MISS[level]) {
    // 둘이 할 때 어려운 NPC 의 한 수: 마지막 두 칸을 일부러 남겨서 상대가 다음 긴 길을 열게 한다
    if (level === 'hard' && players === 2 && !safe.length) { const d = doubleCross(n, on, left, worth); if (d >= 0) return { e: d, rng: c.state }; }
    // 닫고 나서도 이어 먹을 땅이 많은 것부터. 막다른 칸(다른 데로 안 이어지는 것)은 언제 먹어도 같다
    const best = Math.max(...wins.map(gain)); return done(level === 'easy' ? wins : wins.filter((e) => gain(e) === best));
  }
  if (safe.length && b.value >= CARELESS[level]) return done(safe);
  if (level === 'easy' || (level === 'normal' && b.value < CARELESS.normal)) return done(left);
  // 어쩔 수 없이 내줘야 하면 가장 적게
  const give = left.map((e) => ({ e, v: giveaway(n, on, e, worth) })); const least = Math.min(...give.map((x) => x.v)); return done(give.filter((x) => x.v === least).map((x) => x.e));
}
/** 지금 먹을 수 있는 것이 딱 두 칸짜리 막다른 길이고, 나머지에 셋보다 긴 길이 남았으면 그 두 칸을 남기는 선 */
function doubleCross(n: number, on: Set<number>, left: number[], worth: (b: number) => number): number {
  const ready = Array.from({ length: n * n }, (_, b) => b).filter((b) => degree(n, on, b) === 3); if (ready.length !== 1) return -1;
  const first = sidesOf(n, ready[0]).find((x) => !on.has(x))!; const next = boxesAt(n, first).find((b) => b !== ready[0]); if (next === undefined || degree(n, on, next) !== 2) return -1;
  const end = sidesOf(n, next).find((x) => !on.has(x) && x !== first)!; const s = new Set(on).add(first).add(end); const after = boxesAt(n, end).find((b) => b !== next); if (after !== undefined && degree(n, on, after) >= 2) return -1;
  // 남은 길들 가운데 가장 짧은 것도 셋은 넘어야 두 칸을 내줄 만하다
  const rest = left.filter((e) => e !== first && e !== end); if (!rest.length) return -1; const least = Math.min(...rest.map((e) => giveaway(n, s, e, worth))); return least >= 4 ? end : -1;
}
