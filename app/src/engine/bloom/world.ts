// 꽃밭에서 저절로 일어나는 일: 꽃망울이 때가 되면 펑, 꽃잎이 십자로 퍼지고, 덤불이 걷히고, 이어서 터지고, 장독이 떨어진다.
// 심은 때와 자리만 알면 어느 폰에서 셈해도 똑같다. 그래서 심판과 모든 폰이 이 코드로 같은 순간에 같은 꽃을 터뜨린다.
import { CELLS, DX, DY, JAR_ORDER, JAR_STEP, at, inside, xOf, yOf, type Dir } from './field';

/** 심고 나서 터질 때까지 · 꽃잎이 보이는 시간 · 그 가운데 맞는 시간 · 이어 터지는 틈 · 차인 꽃망울의 빠르기(초에 몇 칸) */
export const FUSE = 2_500; export const FLAME_MS = 560; export const LETHAL = 430; export const CHAIN = 90; export const ROLL = 9;
/** 다 진 꽃망울을 이만큼 더 적어 둔다 (늦게 온 「맞았어요」가 누구 것인지 알게) */
const KEEP = 1_800;

/** 꽃망울 하나. at = 심은 때(시작부터 ms), r = 꽃잎이 가는 칸 */
export interface Bud {
  id: string; by: string; c: number; at: number; r: number;
  /** 뻥 찬 것: d 쪽으로 n 칸, at 에 떠났다 */
  k?: { d: Dir; n: number; at: number };
  /** 이어 터지게 되면 제때보다 빠른 때 */
  due?: number;
  /** 터진 때와 네 방향으로 간 칸 (끝이 덤불이면 b): "2.0.3b.1" */
  x?: number; arms?: string;
}
export interface World {
  grid: string;
  /** 덤불 속까지 모두 적은 것. 걷힌 칸의 것만 보인다 */
  loot: string;
  buds: Bud[];
  /** 누구 꽃이 피었나 (출발 자리 번호) */
  paint: string;
  /** 떨어진 장독 수 */
  jars: number;
  /** 여기까지 셈했다 */
  t: number;
}
/** 세상이 어떻게 흐르나 (판마다 정해진 것). close 가 없으면 안 좁아진다 */
export interface Env { seats: string[]; close: number | null }
export const budId = (by: string, ms: number): string => `${by}_${Math.round(ms).toString(36)}`;
export const put = (s: string, c: number, ch: string): string => s.slice(0, c) + ch + s.slice(c + 1);
export const copyWorld = (w: World): World => ({ ...w, buds: w.buds.map((b) => ({ ...b })) });

/** 시각 T 에 꽃망울이 있는 곳 (굴러가는 동안은 칸 사이) */
export function budPos(b: Bud, T: number): { x: number; y: number } { const k = b.k; if (!k) return { x: xOf(b.c), y: yOf(b.c) }; const q = Math.min(k.n, (Math.max(0, T - k.at) / 1000) * ROLL); return { x: xOf(b.c) + DX[k.d] * q, y: yOf(b.c) + DY[k.d] * q }; }
export const budCell = (b: Bud, T: number): number => { const p = budPos(b, T); return at(Math.round(p.x), Math.round(p.y)); };
export const popAt = (b: Bud): number => Math.min(b.due ?? Infinity, b.at + FUSE);
export interface Arm { n: number; bush: boolean }
export const armsOf = (b: Bud): Arm[] => (b.arms ?? '').split('.').map((s) => ({ n: parseInt(s, 10) || 0, bush: s.endsWith('b') }));
/** 꽃잎이 닿은 칸들 */
export function petals(b: Bud): number[] {
  if (b.x === undefined) return []; const x = xOf(b.c); const y = yOf(b.c); const out = [b.c]; armsOf(b).forEach((a, d) => { for (let i = 1; i <= a.n; i++) out.push(at(x + DX[d] * i, y + DY[d] * i)); }); return out;
}
/** 막 걷힌 덤불 (꽃잎이 질 때까지는 다른 꽃잎도 사람도 못 지난다) */
export function burning(w: World, c: number, T: number): boolean {
  for (const b of w.buds) if (b.x !== undefined && T >= b.x && T < b.x + FLAME_MS) { const x = xOf(b.c); const y = yOf(b.c); if (armsOf(b).some((a, d) => a.bush && at(x + DX[d] * a.n, y + DY[d] * a.n) === c)) return true; } return false;
}
/** 지금 이 칸에 핀 꽃잎 (늦게 핀 것부터). within 은 핀 뒤 얼마까지 */
export function flameAt(w: World, c: number, T: number, within = FLAME_MS): Bud | null {
  let best: Bud | null = null; for (const b of w.buds) if (b.x !== undefined && T >= b.x && T < b.x + within && (!best || b.x > best.x!) && petals(b).includes(c)) best = b; return best;
}
export const budAt = (w: World, c: number, T: number): Bud | null => w.buds.find((b) => b.x === undefined && b.at <= T && budCell(b, T) === c) ?? null;
/** 보이는 아이템 */
export const lootAt = (w: World, c: number, T: number): string => (w.grid[c] === '.' && w.loot[c] !== '.' && !burning(w, c, T) ? w.loot[c] : '');
/** 못 지나가는 칸: 2 장독 · 덤불, 1 꽃망울, 0 빈 칸 */
export const blockOf = (w: World, c: number, T: number): 0 | 1 | 2 => (w.grid[c] !== '.' || burning(w, c, T) ? 2 : budAt(w, c, T) ? 1 : 0);

/** 찬 꽃망울이 몇 칸 가나: 장독 · 덤불 · 다른 꽃망울 앞에서 선다. 사람은 그냥 지나간다 */
export function rollLen(w: World, b: Bud, d: Dir, T: number): number { const c = budCell(b, T); let n = 0; for (;;) { const x = xOf(c) + DX[d] * (n + 1); const y = yOf(c) + DY[d] * (n + 1); if (!inside(x, y) || w.grid[at(x, y)] !== '.' || budAt(w, at(x, y), T)) return n; n++; } }
/** 차기 (그 자리에서 고친다) */
export function kickBud(w: World, b: Bud, d: Dir, n: number, T: number): void { const c = budCell(b, T); const most = rollLen(w, b, d, T); b.c = c; b.k = { d, n: Math.max(0, Math.min(n, most)), at: Math.round(T) }; if (b.k.n === 0) delete b.k; }

/** 꽃망울 하나가 터진다 */
function pop(w: World, b: Bud, X: number, env: Env): void {
  b.c = budCell(b, X); delete b.k; const x = xOf(b.c); const y = yOf(b.c); const arms: string[] = []; const hit = [b.c]; const cut: number[] = [];
  for (let d = 0; d < 4; d++) {
    let n = 0; let bush = false;
    while (n < b.r) { const nx = x + DX[d] * (n + 1); const ny = y + DY[d] * (n + 1); const c = at(nx, ny); if (!inside(nx, ny) || w.grid[c] === '#' || burning(w, c, X)) break; n++; hit.push(c); if (w.grid[c] === 'b') { bush = true; cut.push(c); break; } }
    arms.push(`${n}${bush ? 'b' : ''}`);
  }
  // 밖에 나와 있던 아이템은 꽃잎에 묻혀 없어진다. 방금 걷힌 덤불의 것은 남는다
  for (const c of hit) if (w.grid[c] === '.' && w.loot[c] !== '.') w.loot = put(w.loot, c, '.');
  for (const c of cut) w.grid = put(w.grid, c, '.');
  const who = env.seats.indexOf(b.by); if (who >= 0) for (const c of hit) w.paint = put(w.paint, c, String(who));
  b.x = Math.round(X); b.arms = arms.join('.'); delete b.due;
  for (const o of w.buds) if (o.x === undefined && o.at <= X && popAt(o) > X + CHAIN && hit.includes(budCell(o, X))) o.due = Math.round(X + CHAIN);
}
/** 늦게 알게 된 꽃망울: 그사이 이미 터진 꽃잎이 그 위를 지나갔으면 이어 터진 것으로 고친다. 그래서 소식이 어떤 차례로 와도 답이 같다 */
export function link(w: World): void { for (const b of w.buds) if (b.x === undefined) for (const p of w.buds) if (p.x !== undefined && p.x >= b.at && p.x + CHAIN < popAt(b) && petals(p).includes(budCell(b, p.x))) b.due = p.x + CHAIN; }
/** T 까지 흘린다 (그 자리에서 고친다). 늦게 알게 된 꽃망울은 제때가 지났어도 제때 터진 것으로 셈한다 */
export function flow(w: World, T: number, env: Env, keep = KEEP): void {
  for (let n = 0; n < 400; n++) {
    let next: Bud | null = null; for (const b of w.buds) if (b.x === undefined && popAt(b) <= T && (!next || popAt(b) < popAt(next) || (popAt(b) === popAt(next) && b.id < next.id))) next = b;
    const jar = env.close !== null && w.jars < JAR_ORDER.length ? env.close + w.jars * JAR_STEP : Infinity;
    if (jar <= T && (!next || jar <= popAt(next))) { const c = JAR_ORDER[w.jars++]; w.grid = put(w.grid, c, '#'); w.loot = put(w.loot, c, '.'); w.buds = w.buds.filter((b) => b.x !== undefined || budCell(b, jar) !== c); continue; }
    if (!next) break; pop(w, next, popAt(next), env);
  }
  w.t = Math.max(w.t, T); if (w.buds.some((b) => b.x !== undefined && b.x < T - keep)) w.buds = w.buds.filter((b) => b.x === undefined || b.x >= T - keep);
}
/** 이 칸에 장독이 떨어지는 때 (안 떨어지면 ∞) */
const ORDER = new Map(JAR_ORDER.map((c, i) => [c, i]));
export const jarTime = (c: number, env: Env): number => { const i = ORDER.get(c); return env.close === null || i === undefined ? Infinity : env.close + i * JAR_STEP; };
/** 자리마다 핀 꽃 */
export function count(paint: string, i: number): number { let n = 0; const ch = String(i); for (const p of paint) if (p === ch) n++; return n; }
export const blank = (): string => '.'.repeat(CELLS);

