// 분식집 NPC (와 자리를 비운 사람 대신): 지금 부엌을 보고 다음에 할 일을 고른다. 순수 코드.
// 사람이 하는 것과 똑같이 「어디를 눌렀다」만 한다. 남이 이미 하러 가는 일은 하지 않는다.
import { rngNext } from '../rng';
import type { NpcLevel } from '../types';
import { DISH, byHand, canReach, isDish, isFood, missing, standAt, type Dish } from './kitchen';
import { CAT_WALK, STAR_MS, dishAt, fuseNeed, heatOf, owed, placeOf, planFor, type Env, type World } from './world';

/** 한 가지 일을 마치고 다음을 고르기까지 · 고양이를 알아채기까지 */
export const THINK: Record<NpcLevel, { rest: number; cat: number }> = { easy: { rest: 2_100, cat: 9_000 }, normal: { rest: 900, cat: 4_000 }, hard: { rest: 250, cat: 2_400 } };

interface Job { score: number; go: string[] }
/** 다음에 누를 곳들. 할 일이 없으면 빈 목록. w 는 지금까지 굴린 부엌이고, 남이 누른 것은 그 사람의 q 에 들어 있다 */
export function decide(e: Env, w: World, i: number, level: NpcLevel): string[] {
  const p = planFor(e); const me = w.cooks[i]; const t = w.t; const can = (id: string) => canReach(p, i, id); const here = placeOf(p, w, i, t);
  const far = (id: string) => { const [x, y] = standAt(p, i, id, here.y); return Math.hypot(x - here.x, y - here.y); }; const others = w.cooks.map((c, k) => ({ c, k })).filter((x) => x.k !== i); const going = (id: string) => others.filter((x) => x.c.q.includes(id)).length;
  const orders = w.win.map((o, k) => ({ o, id: `w${k}` })).filter((x) => x.o).sort((a, b) => a.o!.by - b.o!.by); const wants = orders.flatMap((x) => [...owed(x.o!)].map((d) => ({ d: d as Dish, by: x.o!.by, id: x.id })));
  const near = (l: string[]) => l.filter(can).sort((a, b) => far(a) - far(b)); const spare = near(p.shelves.filter((s) => !w.bench[s].c && !going(s)));
  // 정전이면 두꺼비집부터
  const z = p.at.z0; if (w.dark && z) { const n = going('z0'); if (n < fuseNeed(e) && can('z0')) { const closer = others.filter((x) => !x.c.q.length && Math.hypot(x.c.x - z.sx, x.c.y - z.sy) < Math.hypot(here.x - z.sx, here.y - z.sy)).length; if (closer < fuseNeed(e) - n || n > 0) return ['z0']; } }
  // 별똥별: 사람이 먼저 갈 틈을 조금 주고, 가까운 하나만 간다
  if (w.star && t > w.star.at + (level === 'hard' ? 900 : level === 'normal' ? 2_000 : 3_600) && t < w.star.at + STAR_MS - 1_500) { const s = w.star; const spot = `@${Math.round(s.x * 10)}_${Math.round(s.y * 10)}`; const mine = Math.hypot(here.x - s.x, here.y - s.y); if (!others.some((x) => x.c.q[0] === spot || (!x.c.q.length && Math.hypot(x.c.x - s.x, x.c.y - s.y) < mine))) return [spot]; }
  // ── 손에 음식 ──
  if (isDish(me.h)) {
    const w0 = wants.find((x) => x.d === me.h); if (w0 && can(w0.id)) return [w0.id]; if (spare.length) return [spare[0]]; if (!w0) { const bin = near(['x0'].filter((x) => p.at[x])); if (bin.length) return [bin[0]]; } return [];
  }
  // 이미 만들었거나 만드는 중인 것을 빼고, 더 만들어야 할 것
  const have: string[] = []; for (const x of others) if (isDish(x.c.h)) have.push(x.c.h); for (const s of p.shelves) if (isDish(w.bench[s].c)) have.push(w.bench[s].c);
  const free = [...p.tools]; const plan: { id: string; d: Dish; need: string; by: number }[] = []; const left = [...wants]; const cut = (f: (d: string) => boolean) => { const k = left.findIndex((x) => f(x.d)); return k < 0 ? null : left.splice(k, 1)[0]; };
  for (const d of have) cut((x) => x === d); for (const x of others) if (x.c.q.includes('js') && x.c.h !== 'S') cut((d) => d === 'S');
  const uses = new Map<string, number>();
  // 익고 있는 것 · 다 된 것: 시킨 것과 맞으면 그 몫. 떡볶이가 남으면 면을 더 넣어 라볶이로
  for (const id of p.tools) { const b = w.bench[id]; const h = heatOf(id, b, t); if (h === 'burnt') { free.splice(free.indexOf(id), 1); continue; } const d = dishAt(e, id, b); if (!d) continue; free.splice(free.indexOf(id), 1); const hit = cut((x) => x === d); if (hit) { uses.set(id, hit.by); continue; } const up = left.findIndex((x) => { const m = isDish(b.c) ? null : missing(x.d, b.c); return m !== null && m !== '' && DISH[x.d].tool === id[0]; }); if (up >= 0 && h !== 'smoke') { const x = left.splice(up, 1)[0]; uses.set(id, x.by); plan.push({ id, d: x.d, need: missing(x.d, b.c)!, by: x.by }); } }
  // 재료가 조금 든 것부터 채우고, 빈 것에 새로
  for (const x of left) { const tool = DISH[x.d].tool; if (!tool) continue; const l = free.filter((id) => id[0] === tool && missing(x.d, w.bench[id].c) !== null).sort((a, b) => w.bench[b].c.length - w.bench[a].c.length); if (!l.length) continue; free.splice(free.indexOf(l[0]), 1); plan.push({ id: l[0], d: x.d, need: missing(x.d, w.bench[l[0]].c)!, by: x.by }); }
  // ── 손에 재료 ──
  if (isFood(me.h)) {
    const claimed = (id: string) => others.some((x) => x.c.h === me.h && x.c.q.includes(id)); const spot = plan.find((x) => x.need.includes(me.h) && can(x.id) && !claimed(x.id)) ?? plan.find((x) => x.need.includes(me.h) && !claimed(x.id));
    if (spot) { if (can(spot.id)) return [spot.id]; if (spare.length) return [spare[0]]; return []; }
    // 쓸 데가 없어졌다: 도로 갖다 둔다
    const home = near([`b${me.h}`, 'x0'].filter((x) => p.at[x])); return home.length ? [home[0]] : spare.length && p.split ? [spare[0]] : [];
  }
  // ── 빈손: 할 일마다 점수를 매겨 가장 급한 것 ──
  const jobs: Job[] = []; const add = (score: number, ...go: string[]) => { jobs.push({ score: score - far(go[0]) * 2.2, go }); }; const rush = (by: number) => Math.max(0, 34 - (by - t) / 1_000);
  for (const id of p.tools) {
    if (!can(id)) continue; const b = w.bench[id]; const h = heatOf(id, b, t); const n = going(id); const by = uses.get(id); const goal = by === undefined ? '' : orders.find((x) => owed(x.o!).includes(dishAt(e, id, b)) && can(x.id))?.id ?? '';
    if (h === 'burnt') { if (n < 1) add(plan.length || free.length < 2 ? 46 : 30, id); continue; }
    if (byHand(id) && h === 'cooking') { const crew = others.filter((x) => x.c.job === 'work' && x.c.q[0] === id).length; if (n < 1) add(62 + rush(by ?? NEVER), id, ...(goal ? [goal] : [])); else if (crew && level !== 'easy') add(16, id); continue; }
    if ((h === 'ready' || h === 'smoke' || (h === 'cooking' && b.d - t < 1_200 + far(id) * 220)) && n < 1 && w.clean > 0 && !plan.some((x) => x.id === id)) { if (by !== undefined) add(74 + rush(by) + (h === 'smoke' ? 14 : 0), id, ...(goal ? [goal] : [])); else if (h !== 'cooking' && spare.length) add(h === 'smoke' ? 52 : 22, id, spare[0]); }
  }
  // 선반에 있는 다 된 음식을 손님에게
  for (const s of p.shelves) { const c = w.bench[s].c; if (!isDish(c) || !can(s) || going(s)) continue; const x = wants.find((y) => y.d === c && can(y.id)); if (x) add(78 + rush(x.by), s, x.id); }
  // 모자라는 재료 나르기 · 식혜 뜨기
  const held = others.filter((x) => isFood(x.c.h)).map((x) => x.c.h as string); for (const x of others) for (const q of x.c.q) if (q[0] === 'b' && p.at[q]?.item !== x.c.h) held.push(p.at[q].item!);
  plan.forEach((x, k) => [...x.need].forEach((f) => {
    const at = held.indexOf(f); if (at >= 0) { held.splice(at, 1); return; } const shelf = p.shelves.find((s) => w.bench[s].c === f && !jobs.some((j) => j.go[0] === s)); const score = 54 + rush(x.by) - k * 5;
    if (shelf) { if (!going(shelf) && can(shelf) && can(x.id)) add(score + 6, shelf, x.id); return; } const box = `b${f}`; if (!can(box)) return; if (can(x.id)) add(score, box, x.id); else if (spare.length) add(score, box, spare[0]);
  }));
  let cups = others.filter((x) => x.c.q.includes('js')).length + have.filter((d) => d === 'S').length; for (const x of wants) if (x.d === 'S') { if (cups > 0) { cups -= 1; continue; } if (!can('js')) break; if (can(x.id)) add(48 + rush(x.by), 'js', x.id); else if (spare.length) add(48 + rush(x.by), 'js', spare[0]); break; }
  if (p.at.k0 && w.dirty && can('k0')) { const n = going('k0'); if (n < (w.clean < 1 ? 2 : 1)) add(w.clean < 1 ? 82 : w.clean < 2 ? 56 : 26 + w.dirty * 4, 'k0'); }
  jobs.sort((a, b) => b.score - a.score); const slack = level === 'easy' ? 3 : level === 'normal' ? 2 : 1; const pick = Math.min(jobs.length - 1, Math.floor(rngNext((e.seed + i * 977 + Math.floor(t / 500) * 31) >>> 0).value ** 3 * slack)); const j = jobs[pick]; if (j && j.score > 0) return j.go;
  // 할 일이 없으면 잘하는 NPC 는 미리 손이 가는 곳에 선다
  return [];
}
const NEVER = 1e12;
/** 고양이를 쫓을 때인가. 사람이 먼저 쫓을 틈을 준다 */
export const shoos = (w: World, level: NpcLevel, t: number): boolean => !!w.cat && !w.cat.off && t >= w.cat.at + Math.min(THINK[level].cat, CAT_WALK + 9_999) && t < w.cat.at + CAT_WALK;
/** 화면의 「지금 할 일」: 다 돼서 기다리는 음식이 있으면 그것(bring), 아니면 아직 아무도 안 만드는 것 가운데 가장 급한 것 */
export function askOf(e: Env, w: World): { d: Dish | ''; bring: boolean } {
  const p = planFor(e); const left = w.win.filter((o) => o).sort((a, b) => a!.by - b!.by).flatMap((o) => [...owed(o!)]) as Dish[]; const cut = (d: string) => { const k = left.indexOf(d as Dish); if (k >= 0) left.splice(k, 1); return k >= 0; };
  let ready: Dish | '' = ''; for (const c of w.cooks) if (isDish(c.h)) cut(c.h); for (const s of p.shelves) if (isDish(w.bench[s].c) && cut(w.bench[s].c)) ready ||= w.bench[s].c as Dish;
  for (const id of p.tools) { const b = w.bench[id]; const h = heatOf(id, b, w.t); if (h === 'burnt') continue; const d = dishAt(e, id, b); if (d && cut(d) && (h === 'ready' || h === 'smoke')) ready ||= d; } return ready ? { d: ready, bring: true } : { d: left[0] ?? '', bring: false };
}
