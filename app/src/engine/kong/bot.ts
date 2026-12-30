// 콩알총 대소동의 NPC: 어느 쪽으로 걸을지만 정한다 (쏘는 것은 누구나 저절로). 들판 셈(world.ts) 안에서 돌아서, 어느 폰에서나 같은 쪽으로 걷는다.
// 먹깨비가 적은 쪽으로 비키면서, 쓰러진 사람에게 달려가고, 콩과 선물을 줍고, 식구들에게서 너무 멀어지지 않는다.
import { COS, DIRS, DRAGON, LID, SIN, SPAN, U, hash, isBoss } from './data';
import { HELP_R, crowd, type Plan, type World } from './world';

/** 난이도마다: 얼마나 앞을 보나 · 겁 · 딴생각 · 줍는 욕심 */
const MIND = { easy: { fear: 0.75, stray: 0.34, greed: 0.5 }, normal: { fear: 1, stray: 0.1, greed: 0.8 }, hard: { fear: 1.15, stray: 0, greed: 1 } } as const;

/** 걸을 방향 (0 ~ 63). 서 있을 때는 -1 */
export function steer(p: Plan, w: World, i: number): number {
  const m = MIND[p.e.level[i]]; const x = w.px[i]; const y = w.py[i]; if (m.stray && hash(p.e.seed, Math.floor(w.t / 12), i, 81) < m.stray) return w.bd[i] >= 0 ? w.bd[i] : i * 7;
  // 가고 싶은 곳: 쓰러진 사람 > 선물 > 식구들 가운데 > 가까운 콩
  let gx = 0; let gy = 0; let want = 0; const go = (tx: number, ty: number, v: number) => { const dx = tx - x; const dy = ty - y; const l = Math.sqrt(dx * dx + dy * dy); if (l < 60) return; gx += (dx / l) * v; gy += (dy / l) * v; want = Math.max(want, v); };
  let fall = -1; let far = 1.6e8; for (let j = 0; j < w.n; j++) if (j !== i && w.down[j]) { const d = (w.px[j] - x) ** 2 + (w.py[j] - y) ** 2; if (d < far) { far = d; fall = j; } }
  if (fall >= 0 && w.hp[i] > 1) { if (far < (HELP_R * 0.6) ** 2) { if (crowd(w, x, y) < 3) return -1; } else go(w.px[fall], w.py[fall], 3.2); }
  else {
    for (let j = 0; j < w.ni; j++) if ((w.ix[j] - x) ** 2 + (w.iy[j] - y) ** 2 < 1e8) { go(w.ix[j], w.iy[j], 2.4); break; }
    let cx = 0; let cy = 0; let k = 0; for (let j = 0; j < w.n; j++) if (j !== i && !w.down[j]) { cx += w.px[j]; cy += w.py[j]; k++; } if (k) { cx /= k; cy /= k; const d = Math.sqrt((cx - x) ** 2 + (cy - y) ** 2); if (d > 6_500) go(cx, cy, 1.4 + (d - 6_500) / 4_000); }
    let best = -1; let top = 3.6e7; for (let j = 0; j < w.nn; j++) { const d = (w.nx[j] - x) ** 2 + (w.ny[j] - y) ** 2; if (d < top && d > 1e6) { top = d; best = j; } } if (best >= 0) go(w.nx[best], w.ny[best], 1.1 * m.greed);
  }
  // 바닥의 빨간 동그라미와 날아오는 씨앗
  let runX = 0; let runY = 0; for (let j = 0; j < w.nz; j++) if (w.zk[j] === 1) { const dx = x - w.zx[j]; const dy = y - w.zy[j]; const l = Math.sqrt(dx * dx + dy * dy) || 1; if (l < w.zr[j] + 500) { runX += (dx / l) * 6 * m.fear; runY += (dy / l) * 6 * m.fear; } }
  for (let j = 0; j < w.ns; j++) { const dx = x - w.sx[j]; const dy = y - w.sy[j]; const d = dx * dx + dy * dy; if (d < 5e6 && dx * w.svx[j] + dy * w.svy[j] > 0) { const s = dx * w.svy[j] - dy * w.svx[j] > 0 ? 1 : -1; const v = Math.sqrt(w.svx[j] ** 2 + w.svy[j] ** 2) || 1; runX += (w.svy[j] / v) * s * 1.6 * m.fear; runY -= (w.svx[j] / v) * s * 1.6 * m.fear; } }
  for (let j = 0; j < w.ne; j++) if (isBoss(w.ek[j])) { const dx = x - w.ex[j]; const dy = y - w.ey[j]; const l = Math.sqrt(dx * dx + dy * dy) || 1; if (l < 5_200) { runX += (dx / l) * 3 * m.fear; runY += (dy / l) * 3 * m.fear; } if (l < 9_000 && ((w.ek[j] === LID && w.es[j]) || (w.ek[j] === DRAGON && w.es[j] > 2))) { const s = dx * SIN[w.ed[j]] - dy * COS[w.ed[j]] > 0 ? 1 : -1; runX += SIN[w.ed[j]] * s * 4 * m.fear; runY -= COS[w.ed[j]] * s * 4 * m.fear; } }
  let pick = -1; let most = -Infinity; const danger = crowd(w, x, y);
  for (let a = 0; a < 16; a++) {
    const d = (a * 4 + (i % 2) * 2) % DIRS; const ux = COS[d]; const uy = SIN[d]; let v = ux * (gx + runX) + uy * (gy + runY); v -= (crowd(w, x + ux * 1_700, y + uy * 1_700) * 0.62 + crowd(w, x + ux * 3_600, y + uy * 3_600) * 0.24) * m.fear;
    // 구석과 바위에 안 갇히게
    const tx = x + ux * 2_600; const ty = y + uy * 2_600; const edge = 2.5 * U; if (tx < edge) v -= (edge - tx) / 500; if (ty < edge) v -= (edge - ty) / 500; if (tx > SPAN - edge) v -= (tx - SPAN + edge) / 500; if (ty > SPAN - edge) v -= (ty - SPAN + edge) / 500; for (const o of p.rocks) { const q = (o.x - x - ux * 1_100) ** 2 + (o.y - y - uy * 1_100) ** 2; if (q < (o.r + 500) ** 2) v -= 2.5; }
    if (w.bd[i] >= 0) { const c = Math.abs(((d - w.bd[i] + DIRS * 1.5) % DIRS) - DIRS / 2); v -= (c / 32) * 0.7; } if (v > most) { most = v; pick = d; }
  }
  if (!want && !runX && !runY && danger < 1 && most > -0.8) return -1; return pick;
}
