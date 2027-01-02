// 쿵쾅 탱크를 모는 셈. 사람은 제 폰이, NPC 는 심판이 같은 셈으로 굴린다. 탱크는 가고 싶은 쪽으로 돌면서 가고, 포탑은 따로 돈다.
import { ARMS, type ArmId } from './arms';
import { WET, cellOf, passable, type Land } from './land';
import { wrap } from './shell';

/** 몸의 반지름. 한 칸 길도 지나갈 수 있게 반 칸보다 조금 작다 */
export const R = 0.47;
/** 물에 빠져서 가라앉을 때까지 · 폴짝 떠 있는 때와 거리 */
export const SINK_MS = 1_150; export const HOP_MS = 720; export const HOP_LEN = 7;
export interface Drive { x: number; y: number; /** 몸통이 보는 쪽 · 포탑이 보는 쪽 · 포신 각도 */ a: number; yaw: number; pit: number; vx: number; vy: number; /** 물에 잠긴 지 (ms) · 떠 있는 남은 때 */ wet: number; air: number; hx: number; hy: number }
export const newDrive = (x: number, y: number, a: number): Drive => ({ x, y, a, yaw: a, pit: 0.22, vx: 0, vy: 0, wet: 0, air: 0, hx: 0, hy: 0 });

/** 탱크가 서 있는 높이: 네 귀퉁이 땅의 가운데값 */
export function standZ(w: Land, x: number, y: number): number { let s = 0; for (const [p, q] of [[0.38, 0.38], [-0.38, 0.38], [0.38, -0.38], [-0.38, -0.38]]) s += w.g[cellOf(w, x + p, y + q)]; return Math.max(s / 8, w.g[cellOf(w, x, y)] / 2); }
export const inWater = (w: Land, x: number, y: number): boolean => w.g[cellOf(w, x, y)] <= WET && w.b[cellOf(w, x, y)] === 0;
/** 이 자리에 설 수 있나. here 는 지금 있는 칸 */
function fits(w: Land, here: number, x: number, y: number): boolean {
  const wet = w.g[here] <= WET; const x0 = Math.floor(x - R); const x1 = Math.floor(x + R); const y0 = Math.floor(y - R); const y1 = Math.floor(y + R);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (cx < 1 || cy < 1 || cx > w.n - 2 || cy > w.n - 2) return false; const i = cy * w.n + cx; if (i === here) continue;
    // 둥근 몸이 그 칸에 정말 닿나
    const px = Math.max(cx, Math.min(cx + 1, x)); const py = Math.max(cy, Math.min(cy + 1, y)); if ((px - x) ** 2 + (py - y) ** 2 >= R * R) continue;
    if (w.b[i] > 0) return false; if (wet) continue; // 빠졌으면 어느 쪽으로든 기어 나온다
    // 물에는 스스로 안 들어간다. 몸이 살짝 걸치는 것은 괜찮다
    if (!passable(w, here, i) && (w.g[i] > WET || (Math.floor(x) === cx && Math.floor(y) === cy))) return false;
  } return true;
}
export interface Push { x: number; y: number }
/** ms 만큼 굴린다. go 는 가고 싶은 쪽 (길이 0 ~ 1). 돌려주는 값: 물에 새로 빠졌으면 true */
export function stepDrive(w: Land, t: Drive, arm: ArmId, go: Push, ms: number, others: Push[] = []): boolean {
  const s = ms / 1000; const here = cellOf(w, t.x, t.y);
  if (t.air > 0) { t.air = Math.max(0, t.air - ms); const nx = Math.max(1.7, Math.min(w.n - 1.7, t.x + t.hx * s)); const ny = Math.max(1.7, Math.min(w.n - 1.7, t.y + t.hy * s)); t.x = nx; t.y = ny; if (t.air === 0) settleDown(w, t); return false; }
  const wet = w.g[here] <= WET && w.b[here] === 0; const was = t.wet; t.wet = wet ? t.wet + ms : 0;
  let L = Math.sqrt(go.x * go.x + go.y * go.y); const ux = L > 0.01 ? go.x / L : 0; const uy = L > 0.01 ? go.y / L : 0; L = L < 0.12 ? 0 : Math.min(1, L); let top = ARMS[arm].speed * L * (wet ? 0.42 : 1);
  if (L > 0) {
    // 뒤쪽으로 가려면 돌지 않고 뒷걸음친다 (숨기 좋게)
    const want = Math.atan2(uy, ux); let d = wrap(want - t.a); if (Math.abs(d) > 2.1) { d = wrap(d + Math.PI); top *= 0.8; } const turn = Math.min(Math.abs(d), 7.5 * s); t.a = wrap(t.a + Math.sign(d) * turn); top *= Math.max(0.35, Math.cos(Math.min(1.4, Math.abs(d))));
  }
  const k = Math.min(1, s * (L > 0 ? 9 : 12)); t.vx += (ux * top - t.vx) * k; t.vy += (uy * top - t.vy) * k; if (L === 0 && Math.abs(t.vx) + Math.abs(t.vy) < 0.04) t.vx = t.vy = 0;
  // 오르막은 조금 느리다
  const up = w.g[cellOf(w, t.x + ux * 0.8, t.y + uy * 0.8)] - w.g[here]; const slow = up > 0 && !wet ? 0.72 : 1; let nx = t.x + t.vx * s * slow; let ny = t.y + t.vy * s * slow;
  for (const o of others) { const dx = nx - o.x; const dy = ny - o.y; const q = dx * dx + dy * dy; if (q < 1.44 && q > 1e-6) { const l = Math.sqrt(q); const f = Math.min(1.2 - l, 2.4 * s); nx += (dx / l) * f; ny += (dy / l) * f; } }
  if (!fits(w, here, t.x, t.y)) { // 벽이 새로 서거나 땅이 바뀌어 끼였다: 가장 가까운 빈 칸 쪽으로 민다
    const c = nearFree(w, t.x, t.y); if (c) { const dx = c.x - t.x; const dy = c.y - t.y; const l = Math.sqrt(dx * dx + dy * dy) || 1; const f = Math.min(l, 3.2 * s); t.x += (dx / l) * f; t.y += (dy / l) * f; return wet && was === 0; }
  }
  if (fits(w, here, nx, ny)) { t.x = nx; t.y = ny; } else if (fits(w, here, nx, t.y)) { t.x = nx; t.vy *= 0.5; } else if (fits(w, here, t.x, ny)) { t.y = ny; t.vx *= 0.5; } else { t.vx *= 0.3; t.vy *= 0.3; }
  return wet && was === 0;
}
/** 남이 밀거나 끄는 만큼 옮긴다 (벽은 안 뚫고, 물에는 안 밀어 넣는다) */
export function nudge(w: Land, t: { x: number; y: number }, dx: number, dy: number): void { const here = cellOf(w, t.x, t.y); if (fits(w, here, t.x + dx, t.y + dy)) { t.x += dx; t.y += dy; } else if (fits(w, here, t.x + dx, t.y)) t.x += dx; else if (fits(w, here, t.x, t.y + dy)) t.y += dy; }
/** 설 수 있는 가장 가까운 자리 (칸 가운데) */
export function nearFree(w: Land, x: number, y: number): Push | null {
  let best: Push | null = null; let near = 1e9; const X = Math.floor(x); const Y = Math.floor(y); for (let q = -4; q <= 4; q++) for (let p = -4; p <= 4; p++) { const cx = X + p; const cy = Y + q; if (cx < 1 || cy < 1 || cx > w.n - 2 || cy > w.n - 2) continue; const i = cy * w.n + cx; if (w.b[i] > 0 || w.g[i] <= WET) continue; const px = cx + 0.5; const py = cy + 0.5; if (!fits(w, i, px, py)) continue; const d = (px - x) ** 2 + (py - y) ** 2; if (d < near) { near = d; best = { x: px, y: py }; } } return best;
}
/** 폴짝 뛰었다 내려앉기: 벽 위나 물이면 옆 빈 자리로 */
function settleDown(w: Land, t: Drive): void { const i = cellOf(w, t.x, t.y); if (fits(w, i, t.x, t.y) && w.b[i] === 0 && w.g[i] > WET) return; const c = nearFree(w, t.x, t.y); if (c) { t.x = c.x; t.y = c.y; } t.vx = t.vy = 0; }
export function hop(t: Drive, dir: number): void { t.air = HOP_MS; const v = HOP_LEN / (HOP_MS / 1000); t.hx = Math.cos(dir) * v; t.hy = Math.sin(dir) * v; t.vx = t.hx * 0.4; t.vy = t.hy * 0.4; t.wet = 0; }
/** 떠 있는 높이 */
export const hopZ = (air: number): number => { const q = 1 - air / HOP_MS; return air > 0 ? 4 * q * (1 - q) * 2.6 : 0; };
