// 걷기: 늘 칸의 줄을 따라간다. 모퉁이에서 조금 어긋나도 알아서 줄을 맞춰 꺾는다 (손가락으로 해도 걸리지 않게).
import { DX, DY, at, inside, type Dir } from './field';

export interface Walker { x: number; y: number; /** 보는 쪽 */ d: Dir; /** 이번에 움직였나 */ go: boolean }
/** 못 지나가는 칸: 2 벽, 1 꽃망울(이미 겹쳐 있으면 빠져나갈 수 있다), 0 빈 칸 */
export type Block = (c: number) => 0 | 1 | 2;
const EPS = 1e-6; const near = (v: number) => Math.abs(v - Math.round(v)) < 1e-4;
/** 줄이 이만큼 어긋난 것까지 알아서 맞춘다 (칸) */
const SLIP = 0.66;
export const cellOf = (p: { x: number; y: number }): number => at(Math.round(p.x), Math.round(p.y));

/** d 쪽으로 dist 만큼 간다. 간 거리를 돌려준다 (0 이면 막혔다) */
function go(p: Walker, d: Dir, dist: number, block: Block): number {
  const flat = d % 2 === 1; const s = flat ? DX[d] : DY[d]; let left = dist; let n = 0;
  while (left > EPS && n++ < 8) {
    let a = flat ? p.x : p.y; let b = flat ? p.y : p.x; if (near(a)) a = Math.round(a); if (near(b)) b = Math.round(b);
    const cell = (u: number, v: number) => { const [x, y] = flat ? [u, v] : [v, u]; return inside(x, y) ? block(at(x, y)) : 2; };
    const set = (u: number, v: number) => { if (flat) { p.x = u; p.y = v; } else { p.y = u; p.x = v; } };
    if (Number.isInteger(b)) {
      const next = s > 0 ? Math.floor(a + EPS) + 1 : Math.ceil(a - EPS) - 1; const k = cell(next, b); const over = !Number.isInteger(a);
      if (k === 2 || (k === 1 && !over)) { set(a, b); break; } const m = Math.min(left, Math.abs(next - a)); set(a + s * m, b); left -= m; continue;
    }
    // 줄이 어긋나 있다: 갈 수 있는 가까운 줄로 먼저 맞춘다
    const r0 = Math.round(b); const r1 = r0 > b ? r0 - 1 : r0 + 1; const u = Math.round(a); const r = [r0, r1].find((v) => Math.abs(v - b) <= SLIP && cell(u + s, v) === 0 && cell(u, v) !== 2); if (r === undefined) { set(a, b); break; }
    const m = Math.min(left, Math.abs(r - b)); set(u, b + Math.sign(r - b) * m); left -= m;
  }
  return dist - left;
}
/** 가고 싶은 쪽을 차례로 해 본다 (첫째가 막히면 둘째). 장독 옆을 지나던 길이면 다음 모퉁이까지 마저 가서 꺾는다 */
export function walk(p: Walker, want: Dir[], dist: number, block: Block): void {
  p.go = false; const was = p.d;
  for (const d of want) { if (go(p, d, dist, block) > EPS) { p.go = true; p.d = d; return; } }
  const d = want[0]; if (d === undefined) return; if (want.length === 1 && was % 2 !== d % 2) {
    const x = Math.round(p.x); const y = Math.round(p.y); const [ax, ay] = [x + DX[was], y + DY[was]]; const open = (u: number, v: number) => inside(u, v) && block(at(u, v)) === 0;
    if (open(ax, ay) && open(ax + DX[d], ay + DY[d]) && go(p, was, dist, block) > EPS) { p.go = true; return; }
  }
  p.d = d;
}
/** 막힌 앞 칸 (꽃망울을 찰 때 본다). 칸 가운데에 서서 바로 앞이 막혀 있을 때만 */
export function facing(p: Walker, d: Dir): number | null { if (!near(p.x) || !near(p.y)) return null; const x = Math.round(p.x) + DX[d]; const y = Math.round(p.y) + DY[d]; return inside(x, y) ? at(x, y) : null; }
