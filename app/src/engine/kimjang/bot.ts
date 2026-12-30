// 김장독 NPC (와 자리를 비운 사람 대신): 지금 마당을 보고 다음에 누를 것 하나를 고른다. 순수 코드.
// 사람이 하는 것과 똑같이 누르기만 한다. 배춧잎은 온 가족 것이라, 사람이 있으면 넉넉히 남았을 때만 쓴다.
import { rngNext } from '../rng';
import type { NpcLevel } from '../types';
import { ARM, ARMS, THIEF, YARDS, comers, hidden, roadsOf, spotOn, wavesOf, type Arm, type Yard } from './yard';
import { SKILL, TAP, armsOf, placeOf, skillOf, toyOf, unseen, type Env, type Foe, type World } from './world';

/** 한 번 누르고 다음까지 (박자) · 멈춘 무기를 알아채기까지 · 솜씨를 쓰려면 몇이 모여야 하나 */
export const THINK: Record<NpcLevel, { rest: number; see: number; crowd: number }> = { easy: { rest: 26, see: 60, crowd: 5 }, normal: { rest: 15, see: 30, crowd: 4 }, hard: { rest: 8, see: 12, crowd: 3 } };
export interface Move { k: number; a: number; b: number }

const covers = new Map<string, { walk: number; air: number }>();
/** 이 자리에서 길이 얼마나 보이나 (칸): 걷는 길 · 하늘길 */
export function cover(k: Yard, at: number, r: number): { walk: number; air: number } {
  const key = `${k}${at}/${r}`; let c = covers.get(key); if (c) return c; const [x, y] = YARDS[k].spots[at]; c = { walk: 0, air: 0 };
  for (const road of roadsOf(k)) for (let d = 0; d < road.len; d += 200) { const [px, py] = spotOn(road, d); if (hidden(road, d) || (px - x) ** 2 + (py - y) ** 2 > r * r) continue; c[road.air ? 'air' : 'walk'] += 0.2 / (road.air ? 2 : YARDS[k].roads.length); }
  covers.set(key, c); return c;
}
/** 무기 하나의 쓸모 */
const worth = (e: Env, at: number, arm: Arm, lv: number, birds: boolean): number => {
  const d = ARM[arm]; const l = lv - 1; const c = cover(e.k, at, d.range[l]); const many = d.splash[l] ? 1.9 : arm === 'z' ? 1.8 + lv * 0.3 : arm === 'g' && lv === 3 ? 2 : 1; const rate = (d.dmg[l] * many) / d.gap[l] + (arm === 'w' || arm === 'o' ? 1.7 + lv * 0.5 : 0); return rate * (c.walk + (d.air && birds ? c.air * 0.7 : 0));
};
/** 배춧잎을 쓴다면 무엇에 */
export function plan(e: Env, w: World, level: NpcLevel, luck: number): (Move & { cost: number }) | null {
  const soon = [w.wave, w.wave + 1, w.wave + 2].flatMap((i) => (i >= 0 ? wavesOf(e.k, e.len, e.seed)[i] ?? [] : [])); const birds = soon.some((x) => x[0] === 'k'); const have = (a: Arm) => w.towers.filter((x) => x?.k === a).length; const all = w.towers.filter(Boolean).length; const l: { v: number; m: Move & { cost: number } }[] = [];
  // 같은 것만 늘어놓지 않는다: 고추총과 배추 대포(버무리기), 동치미와 무(아삭)가 섞이게
  const share: Record<Arm, number> = { g: 0.36, c: 0.27, f: 0.27, w: 0.17, o: 0.17, m: 0.2, z: 0.2 }; const want = (a: Arm) => Math.max(0.25, 1 + (share[a] * (all + 1) - have(a)) * 0.55);
  w.towers.forEach((x, at) => {
    if (!x) { for (const arm of armsOf(e)) { const cost = ARM[arm].cost[0]; l.push({ v: (worth(e, at, arm, 1, birds) * want(arm)) / cost, m: { k: TAP.build, a: at, b: ARMS.indexOf(arm), cost } }); } }
    else if (x.lv < 3) { const cost = ARM[x.k].cost[x.lv]; l.push({ v: ((worth(e, at, x.k, x.lv + 1, birds) - worth(e, at, x.k, x.lv, birds)) * (all < 4 ? 0.7 : 1.15)) / cost, m: { k: TAP.up, a: at, b: x.lv + 1, cost } }); }
  });
  l.sort((a, b) => b.v - a.v || a.m.a - b.m.a || a.m.b - b.m.b); const loose = { easy: 14, normal: 5, hard: 1 }[level]; return l[Math.min(l.length - 1, Math.floor(luck * loose))]?.m ?? null;
}
/** 솜씨를 쓸 만한 곳 */
function cast(e: Env, w: World, i: number, crowd: number): Move | null {
  if (w.hands[i].skill > w.t) return null; const s = skillOf(e, i); if (s === 'gold') return { k: TAP.skill, a: 50, b: 60 }; const r = SKILL[s].r; const seen = w.foes.filter((f) => !unseen(e, f)); if (!seen.length) return null; const at = (x: number, y: number): Move => ({ k: TAP.skill, a: Math.round(x * 10), b: Math.round(y * 10) });
  if (s === 'broom') return seen.length >= crowd + 1 && seen.some((f) => f.jar || roadsOf(e.k)[f.r].len - f.d < 9_000) ? at(5, 6) : null;
  if (s === 'drum') { if (seen.length < crowd && !seen.some((f) => THIEF[f.k].boss)) return null; let top = 0; let best: Move | null = null; YARDS[e.k].spots.forEach(([x, y]) => { const n = w.towers.filter((o, j) => o && (YARDS[e.k].spots[j][0] - x) ** 2 + (YARDS[e.k].spots[j][1] - y) ** 2 <= r * r && seen.some((f) => { const [fx, fy] = placeOf(e, f); return (fx - YARDS[e.k].spots[j][0]) ** 2 + (fy - YARDS[e.k].spots[j][1]) ** 2 < 8; })).length; if (n > top) { top = n; best = at(x, y); } }); return top >= 2 ? best : null; }
  let top = 0; let best: Move | null = null; for (const f of seen) { const [x, y] = placeOf(e, f); let n = 0; for (const g of seen) { const [gx, gy] = placeOf(e, g); if ((gx - x) ** 2 + (gy - y) ** 2 <= r * r) n += g.jar ? (s === 'dog' ? 4 : 2.5) : THIEF[g.k].boss ? 2.5 : g.k === 'b' ? 2 : 1; } if (n > top) { top = n; best = at(x, y); } } return top >= crowd ? best : null;
}
/** 다음에 누를 것. reserve 는 사람 몫으로 남겨 둘 배춧잎 */
export function decide(e: Env, w: World, i: number, level: NpcLevel, reserve: number): Move | null {
  const T = THINK[level]; const t = w.t; const luck = rngNext((e.turn * 977 + i * 131 + t * 31 + w.id * 7) >>> 0).value;
  const off = w.towers.findIndex((x) => x && x.stun > t && x.stun - t < 90 - T.see); if (off >= 0) return { k: TAP.fix, a: off, b: 0 };
  if (toyOf(e) && w.toy <= t && luck < 0.5 && (w.foes.filter((f) => !unseen(e, f)).length >= T.crowd + 1 || w.foes.some((f) => THIEF[f.k].boss && f.d > 4_000))) return { k: TAP.toy, a: 0, b: 0 };
  const c = cast(e, w, i, T.crowd); if (c) return c;
  // 배춧잎은 앞 번호 NPC 가 먼저 본다 (같은 것을 둘이 사려고 안 하게 심판이 차례로 물어본다)
  const p = plan(e, w, level, luck); if (p && w.money >= p.cost + reserve) return { k: p.k, a: p.a, b: p.b };
  if (w.hands[i].poke > t) return null; let best: Foe | null = null; let top = -1e9; const roads = roadsOf(e.k);
  for (const f of w.foes) { if (unseen(e, f)) continue; const v = f.jar ? 1e6 - f.d : f.mask && level !== 'easy' ? 5e5 : f.back ? -1e8 : -(roads[f.r].len - f.d); if (v > top) { top = v; best = f; } } return best && top > -1e7 ? { k: TAP.poke, a: best.id, b: 0 } : null;
}
/** 다음 떼에 누가 오나 (화면의 예고) */
/** 다음 떼가 들어오는 문들 (하늘길은 빼고) */
export const gatesOf = (e: Env, wave: number): number[] => [...new Set(comers(e.k, e.len, wave, e.seed).map((x) => x[2]))].filter((x) => x < YARDS[e.k].roads.length);
export function nextUp(e: Env, wave: number): { k: string; n: number }[] { const m = new Map<string, number>(); for (const [, k] of comers(e.k, e.len, wave, e.seed)) m.set(k, (m.get(k) ?? 0) + 1); return [...m].map(([k, n]) => ({ k, n })); }
