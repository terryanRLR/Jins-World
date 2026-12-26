// 우당탕 분식집이 돌아가는 셈. 심판과 모든 폰이 이 코드 하나로 같은 부엌을 굴린다. 순수 코드.
// 사람이 하는 것은 「어디를 눌렀다」(Tap) 하나뿐이다. 누른 때와 자리만 알면 언제 도착해서 무엇을 집는지가 정해지므로,
// 둘이 같은 냄비로 달려가도 먼저 닿은 사람이 집고, 그 답은 어느 폰에서나 같다. 같은 때면 앞 번호가 먼저다.
import { rngInt, rngNext } from '../rng';
import { BURN, DISH, KITCHENS, SCRUB_MS, WASH_MS, canReach, cooked, inBowl, isDish, isFood, mix, planOf, standAt, startAt, type Dish, type Kitchen, type Plan, type Tool } from './kitchen';

export type Crowd = 'easy' | 'normal' | 'busy';
/** 손님이 기다려 주는 시간의 배 · 다음 손님이 오는 사이의 배 */
export const CROWDS: Record<Crowd, { label: string; wait: number; gap: number }> = { easy: { label: '느긋하게', wait: 1.5, gap: 1.2 }, normal: { label: '보통', wait: 1, gap: 1 }, busy: { label: '바글바글', wait: 0.78, gap: 0.8 } };
/** 하루의 설정: 규칙과 씨앗. 안 바뀐다 */
export interface Env { k: Kitchen; seats: string[]; seed: number; crowd: Crowd; /** 하루 길이 (ms) */ span: number }

/** 한 사람. x · y 는 시각 t 의 자리, q[0] 으로 go 에 닿는다 (go 가 0 이면 서 있다) */
export interface Cook { x: number; y: number; t: number; go: number; h: string; q: string[]; /** work 손으로 하는 중 · wait 다 익기를 기다림 */ job: '' | 'work' | 'wait'; /** 마지막으로 받은 누름의 번호 */ n: number; /** 한 일의 수 (STAT 차례) */ did: number[] }
/** 조리대 하나: c 든 것(다 된 도마는 큰 글자) · d 다 익는 때 · p 손으로 한 만큼 · l 그것을 잰 때 */
export interface Bench { c: string; d: number; p: number; l: number }
export interface Order { i: number; at: number; /** 기다려 주는 때까지 */ by: number; d: string; /** 받은 것 (칸마다 0 · 1) */ got: string }
export interface World {
  t: number; cooks: Cook[]; bench: Record<string, Bench>; /** 창구마다 손님 (빈 창구는 null) */ win: (Order | null)[]; /** 창구가 비는 때 */ free: number[];
  /** 다음 손님 번호와 오는 때 */ next: number; nextAt: number; /** 몰려오는 단체 손님이 몇 남았나 · 그 음식 */ rush: number; rushD: string;
  clean: number; dirty: number; /** 손님이 먹고 있는 그릇이 돌아오는 때 */ soak: number[];
  money: number; combo: number; best: number; served: number; lost: number;
  /** 고양이: 몇 번째 · 온 때 · 노리는 곳 · 쫓겨났거나 훔친 때 */ cat: { i: number; at: number; st: string; off: number; got: string } | null; cats: number; /** 다음 고양이가 오는 때 */ catAt: number;
  /** 정전이 시작된 때 (0 이면 아님) */ dark: number; darks: number; rushes: number;
}
export const STATS = ['serve', 'cook', 'roll', 'wash', 'fix', 'cat', 'walk'] as const;
export type Stat = (typeof STATS)[number];
/** 누름 하나. to 는 자리 id, '@x_y' 는 마루, 'cat' 은 고양이 */
export interface Tap { s: number; n: number; to: string; ms: number }
export type Why = 'full' | 'raw' | 'busy' | 'need' | 'bowl' | 'none' | 'clean' | 'reach' | 'lots' | 'nowant';
export type Event =
  | { k: 'grab' | 'drop' | 'take' | 'put' | 'bin'; t: number; s: number; to: string; h: string }
  | { k: 'no'; t: number; s: number; to: string; why: Why }
  | { k: 'boil' | 'done' | 'rolled' | 'washed' | 'scrubbed'; t: number; to: string; h: string }
  | { k: 'come' | 'leave'; t: number; to: string } | { k: 'serve'; t: number; s: number; to: string; h: string; won: number; full: boolean; tip: number }
  | { k: 'cat' | 'steal'; t: number; to: string } | { k: 'shoo'; t: number; s: number; to: string } | { k: 'rush'; t: number; h: string } | { k: 'dark' | 'light'; t: number };

export const SPEED = 4.3; export const QUEUE = 3;
const FREE_MS = 1_300; const SOAK_MS = 5_000;
export const CAT_WALK = 5_200; export const CAT_RUN = 1_300; export const CAT_TIP = 500;
export const DARK_MS = 15_000;
const NEVER = 1e12;
export const planFor = (e: Env): Plan => planOf(e.k, e.seats.length);
/** 불을 켜는 데 몇 명이 있어야 하나 */
export const fuseNeed = (e: Env): number => Math.min(2, e.seats.length);

const catTime = (e: Env, i: number): number => { const l = KITCHENS[e.k].cat; return i < l.length ? Math.round(l[i] * e.span) : NEVER; };
export function newWorld(e: Env): World {
  const p = planFor(e); const n = e.seats.length; const def = KITCHENS[e.k];
  return {
    t: 0, cooks: e.seats.map((_, i) => { const [x, y] = startAt(p, i, n); return { x, y, t: 0, go: 0, h: '', q: [], job: '', n: 0, did: STATS.map(() => 0) }; }),
    bench: Object.fromEntries([...p.tools, ...p.shelves, ...(def.wash ? ['k0'] : []), ...(p.at.z0 ? ['z0'] : [])].map((id) => [id, { c: '', d: 0, p: 0, l: 0 }])),
    win: Array.from({ length: p.windows }, () => null), free: Array.from({ length: p.windows }, () => 0), next: 0, nextAt: 400, rush: 0, rushD: '', clean: def.wash ? p.bowls : 99, dirty: 0, soak: [],
    money: 0, combo: 0, best: 0, served: 0, lost: 0, cat: null, cats: 0, catAt: catTime(e, 0), dark: 0, darks: 0, rushes: 0,
  };
}
export const copyWorld = (w: World): World => ({ ...w, cooks: w.cooks.map((c) => ({ ...c, q: [...c.q], did: [...c.did] })), bench: Object.fromEntries(Object.entries(w.bench).map(([k, b]) => [k, { ...b }])), win: w.win.map((o) => (o ? { ...o } : null)), free: [...w.free], soak: [...w.soak], cat: w.cat ? { ...w.cat } : null });

// ═══ 손님 ═══
const roll = (seed: number, i: number, k: number) => rngNext((seed + i * 7919 + k * 104_729) >>> 0).value;
/** i 번째 손님이 시키는 것. 처음 둘은 하나만 시키고, 뒤로 갈수록 · 사람이 많을수록 여럿을 시킨다 */
export function dishesOf(e: Env, i: number, t: number): string {
  const menu = KITCHENS[e.k].menu; const main = menu.filter((d) => d !== 'S'); const late = t / e.span; const more = 0.18 + 0.4 * late + Math.min(0.2, e.seats.length * 0.04);
  const n = i < 2 ? 1 : 1 + (roll(e.seed, i, 1) < more ? 1 : 0) + (roll(e.seed, i, 2) < more * 0.45 ? 1 : 0);
  // 첫 손님들은 메뉴를 차례로 시킨다: 그날 처음 나온 음식을 한 번씩 만들어 보게
  let out = main[i < main.length ? i : Math.floor(roll(e.seed, i, 3) * main.length)] as string; for (let k = 1; k < n; k++) out += roll(e.seed, i, 3 + k) < 0.4 && !out.includes('S') ? 'S' : main[Math.floor(roll(e.seed, i, 7 + k) * main.length)]; return out;
}
const patience = (e: Env, d: string): number => (27_000 + [...d].reduce((s, x) => s + (x === 'S' ? 3_000 : 10_500), 0)) * CROWDS[e.crowd].wait * (e.seats.length === 1 ? 1.25 : 1);
/** 손님이 오는 사이. 사람이 많으면 빨리 온다. 가게가 비면 바로 온다 (flow 에서) */
const gapOf = (e: Env): number => (11_000 / (0.45 + 0.5 * e.seats.length)) * CROWDS[e.crowd].gap;
/** 기다리는 손님에게 아직 줘야 하는 것 */
export const owed = (o: Order): string => [...o.d].filter((_, i) => o.got[i] === '0').join('');

// ═══ 조리대 ═══
export const toolOf = (id: string): Tool => id[0] as Tool;
export type Heat = 'empty' | 'part' | 'cooking' | 'ready' | 'smoke' | 'burnt';
/** 냄비 · 튀김솥이 지금 어떤가. 도마는 재료가 다 있으면 cooking (말아야 한다), 다 말았으면 ready */
export function heatOf(id: string, b: Bench, t: number): Heat {
  if (!b.c) return 'empty'; if (id[0] === 'c') return isDish(b.c) ? 'ready' : b.d ? 'cooking' : 'part'; if (!b.d) return 'part'; if (t < b.d) return 'cooking';
  const burn = BURN[toolOf(id)]; return t >= b.d + burn ? 'burnt' : t >= b.d + burn - 5_000 ? 'smoke' : 'ready';
}
export const dishAt = (e: Env, id: string, b: Bench): Dish | '' => (isDish(b.c) ? b.c : cooked(KITCHENS[e.k].menu, id[0], b.c));
const workers = (w: World, id: string): number => w.cooks.reduce((n, c) => n + (c.job === 'work' && c.q[0] === id ? 1 : 0), 0);
/** 손으로 하는 일은 다 하려면 얼마나 걸리나 */
const labour = (id: string, b: Bench, t: number): number => (id[0] === 'c' ? DISH.K.ms : id[0] === 'k' ? WASH_MS : heatOf(id, b, t) === 'burnt' ? SCRUB_MS : 0);
/** 0 ~ 1: 손으로 하는 일이 얼마나 됐나 */
export function progress(w: World, id: string, t: number): number { const b = w.bench[id]; const need = labour(id, b, t); return need ? Math.min(1, (b.p + (t - b.l) * workers(w, id)) / need) : 0; }
/** 붙은 사람이 바뀌기 전에 지금까지 한 만큼을 적는다 */
function tally(w: World, id: string, t: number): void { const b = w.bench[id]; b.p += (t - b.l) * workers(w, id); b.l = t; }

// ═══ 걷기 ═══
export function placeOf(p: Plan, w: World, i: number, t: number): { x: number; y: number; go: boolean } {
  const c = w.cooks[i]; if (!c.go) return { x: c.x, y: c.y, go: false }; const [x, y] = standAt(p, i, c.q[0], c.y); const q = Math.min(1, Math.max(0, (t - c.t) / Math.max(1, c.go - c.t))); return { x: c.x + (x - c.x) * q, y: c.y + (y - c.y) * q, go: q < 1 };
}
function walk(p: Plan, w: World, i: number, t: number): void {
  const c = w.cooks[i]; if (!c.q.length) { c.go = 0; return; } const [x, y] = standAt(p, i, c.q[0], c.y); const far = Math.hypot(x - c.x, y - c.y); c.t = t; c.go = Math.round(t + 90 + (far / SPEED) * 1000); c.did[6] += Math.round(far);
}
/** 하던 걸음을 멈추고 지금 자리에 선다 */
function halt(p: Plan, w: World, i: number, t: number): void { const c = w.cooks[i]; const at = placeOf(p, w, i, t); if (c.job === 'work') { tally(w, c.q[0], t); } c.job = ''; c.x = Math.round(at.x * 100) / 100; c.y = Math.round(at.y * 100) / 100; c.t = t; c.go = 0; }
/** 이 자리 일을 마치고 다음으로 */
function done(p: Plan, w: World, i: number, t: number): void { const c = w.cooks[i]; if (c.job === 'work') tally(w, c.q[0], t); c.job = ''; c.q.shift(); c.t = t; c.go = 0; walk(p, w, i, t); }

export type Say = (e: Event) => void;
/** 누름 하나를 받는다 */
export function tap(e: Env, w: World, a: Tap, say: Say): void {
  const p = planFor(e); const c = w.cooks[a.s]; if (!c) return; const t = w.t; c.n = Math.max(c.n, a.n);
  if (a.to === 'cat') { const k = w.cat; if (k && !k.off) { k.off = t; w.money += CAT_TIP; c.did[5] += 1; say({ k: 'shoo', t, s: a.s, to: k.st }); } return; }
  if (a.to[0] === '@') { halt(p, w, a.s, t); c.q = [a.to]; walk(p, w, a.s, t); return; }
  if (!p.at[a.to]) return; if (!canReach(p, a.s, a.to)) { say({ k: 'no', t, s: a.s, to: a.to, why: 'reach' }); return; }
  // 마루를 걷는 중이면 바로 새 자리로. 익기를 기다리는 중이면 그만두고 가되, 손님이나 선반을 누른 것은 「들고 나서 거기로」라는 뜻이다
  if (c.q.length && a.to !== c.q[0] && (c.q[0][0] === '@' || (c.job === 'wait' && !'ws'.includes(a.to[0])))) { halt(p, w, a.s, t); c.q = []; }
  if (c.q[c.q.length - 1] === a.to) return; if (c.q.length >= QUEUE) { say({ k: 'no', t, s: a.s, to: a.to, why: 'lots' }); return; }
  c.q.push(a.to); if (c.q.length === 1) walk(p, w, a.s, t);
}

/** 음식을 그릇에 담아 든다. 그릇이 없으면 false */
function dish(w: World, c: Cook, d: string): boolean { if (inBowl(d)) { if (w.clean < 1) return false; w.clean -= 1; } c.h = d; return true; }
const back = (w: World, h: string) => { if (inBowl(h) && w.clean < 90) w.dirty += 1; };

/** i 번째 사람이 제자리에 닿았다 */
function arrive(e: Env, p: Plan, w: World, i: number, say: Say): void {
  const c = w.cooks[i]; const t = w.t; const to = c.q[0]; const [x, y] = standAt(p, i, to, c.y); c.x = x; c.y = y; c.t = t; c.go = 0; const kind = to[0]; const menu = KITCHENS[e.k].menu;
  const no = (why: Why) => { say({ k: 'no', t, s: i, to, why }); done(p, w, i, t); }; const ok = () => done(p, w, i, t); const work = () => { tally(w, to, t); c.job = 'work'; };
  if (kind === '@') return ok();
  if (kind === 'b' || kind === 'j') {
    if (isDish(c.h)) return no('full'); const item = kind === 'j' ? 'S' : p.at[to].item!; if (c.h === item) { c.h = ''; say({ k: 'drop', t, s: i, to, h: item }); return ok(); } c.h = item; say({ k: 'grab', t, s: i, to, h: item }); return ok();
  }
  if (kind === 'x') { if (!c.h) return ok(); back(w, c.h); say({ k: 'bin', t, s: i, to, h: c.h }); c.h = ''; return ok(); }
  if (kind === 's') { const b = w.bench[to]; const was = b.c; if (!c.h && !was) return no('none'); say({ k: c.h ? 'put' : 'take', t, s: i, to, h: c.h || was }); b.c = c.h; c.h = was; return ok(); }
  if (kind === 'k') { if (w.dirty < 1) return no('clean'); return work(); }
  if (kind === 'z') { if (!w.dark) return ok(); work(); if (workers(w, to) >= fuseNeed(e)) light(p, w, say); return; }
  if (kind === 'w') return serve(e, p, w, i, say);
  // 냄비 · 튀김솥 · 도마
  const b = w.bench[to]; const heat = heatOf(to, b, t); if (heat === 'burnt') return work();
  if (isFood(c.h)) {
    const next = isDish(b.c) ? null : mix(menu, kind, b.c, c.h); if (next === null) return heat === 'cooking' && kind === 'c' ? work() : no(heat === 'empty' ? 'need' : 'busy');
    const from = b.c; const old = cooked(menu, kind, from); say({ k: 'put', t, s: i, to, h: c.h }); if (kind === 'c') tally(w, to, t); b.c = next; c.h = ''; c.did[1] += 1; const now = cooked(menu, kind, next);
    if (now) { say({ k: 'boil', t, to, h: now }); if (kind === 'c') { b.d = t; return work(); } b.d = old && b.d ? Math.max(b.d, t) + DISH[now].ms - DISH[old].ms : t + DISH[now].ms; }
    return ok();
  }
  if (heat === 'cooking') { if (kind === 'c') return work(); if (c.h) return no('full'); c.job = 'wait'; return; }
  if (c.h) return no('full'); if (heat === 'empty' || heat === 'part') return no('need');
  take(e, p, w, i, say);
}
/** 다 된 음식을 그릇에 담아 든다 */
function take(e: Env, p: Plan, w: World, i: number, say: Say): void {
  const c = w.cooks[i]; const to = c.q[0]; const b = w.bench[to]; const d = dishAt(e, to, b); if (!d) { done(p, w, i, w.t); return; }
  if (!dish(w, c, d)) { say({ k: 'no', t: w.t, s: i, to, why: 'bowl' }); done(p, w, i, w.t); return; }
  w.bench[to] = { c: '', d: 0, p: 0, l: 0 }; say({ k: 'take', t: w.t, s: i, to, h: d }); done(p, w, i, w.t);
}
function light(p: Plan, w: World, say: Say): void { w.dark = 0; say({ k: 'light', t: w.t }); w.cooks.forEach((c, i) => { if (c.job === 'work' && c.q[0] === 'z0') { c.did[4] += 1; c.job = ''; c.q.shift(); walk(p, w, i, w.t); } }); }
function serve(e: Env, p: Plan, w: World, i: number, say: Say): void {
  const c = w.cooks[i]; const t = w.t; const at = Number(c.q[0].slice(1)); const no = (why: Why) => { say({ k: 'no', t, s: i, to: `w${at}`, why }); done(p, w, i, t); };
  if (!c.h) return done(p, w, i, t); if (!isDish(c.h)) return no('raw'); const wants = (o: Order | null) => !!o && owed(o).includes(c.h);
  // 누른 손님이 안 시켰으면, 그것을 시킨 손님 가운데 가장 급한 사람에게 건넨다
  let n = at; if (!wants(w.win[n])) { const l = w.win.map((o, k) => ({ o, k })).filter((x) => wants(x.o)).sort((a, b) => a.o!.by - b.o!.by); if (!l.length) return no('nowant'); n = l[0].k; }
  const o = w.win[n]!; const k = [...o.d].findIndex((d, j) => d === c.h && o.got[j] === '0'); const h = c.h; o.got = o.got.slice(0, k) + '1' + o.got.slice(k + 1); c.h = ''; c.did[0] += 1; if (inBowl(h) && w.clean < 90) w.soak.push(t + SOAK_MS);
  let won = DISH[h as Dish].price; let tip = 0; const full = !o.got.includes('0');
  if (full) { const left = Math.max(0, (o.by - t) / (o.by - o.at)); w.combo += 1; w.best = Math.max(w.best, w.combo); w.served += 1; const sum = [...o.d].reduce((s, d) => s + DISH[d as Dish].price, 0); tip = Math.round((sum * 0.4 * left * (1 + 0.1 * Math.min(10, w.combo - 1))) / 100) * 100; w.win[n] = null; w.free[n] = t + FREE_MS; if (w.win.every((x) => !x)) w.nextAt = Math.min(w.nextAt, t + FREE_MS); }
  w.money += won + tip; say({ k: 'serve', t, s: i, to: `w${n}`, h, won, full, tip }); done(p, w, i, t);
}

// ═══ 시간 ═══
/** 고양이가 무엇을 노리나: 선반의 음식, 다 된 냄비, 없으면 창구에서 먼 재료 */
function prey(e: Env, p: Plan, w: World): string {
  const good = p.shelves.find((s) => isDish(w.bench[s].c)); if (good) return good; const ready = p.tools.find((id) => { const h = heatOf(id, w.bench[id], w.t); return h === 'ready' || h === 'smoke'; }); if (ready) return ready;
  return p.shelves.find((s) => w.bench[s].c) ?? p.tools.find((id) => heatOf(id, w.bench[id], w.t) === 'cooking') ?? '';
}
/** 다음에 일어날 일의 시각과 그 일. 같은 때면 앞에 적힌 것이 먼저 */
function upcoming(e: Env, w: World): [number, string, number] {
  let at = NEVER; let what = ''; let who = 0; const see = (t: number, k: string, i = 0) => { if (t < at) { at = t; what = k; who = i; } }; const def = KITCHENS[e.k];
  w.cooks.forEach((c, i) => { if (c.go) see(c.go, 'arrive', i); else if (c.job === 'wait') see(Math.max(w.t, w.bench[c.q[0]].d || w.t), 'ready', i); });
  const seen = new Set<string>(); for (const c of w.cooks) if (c.job === 'work' && c.q[0] !== 'z0' && !seen.has(c.q[0])) { const id = c.q[0]; seen.add(id); const b = w.bench[id]; const n = workers(w, id); see(Math.max(w.t, Math.ceil(b.l + (labour(id, b, w.t) - b.p) / n)), `work${id}`); }
  if (w.soak.length) see(w.soak[0], 'soak'); w.win.forEach((o, i) => { if (o) see(o.by, 'leave', i); });
  // 문 닫을 때가 되면 새 손님도 고양이도 안 온다
  const day = (t: number, k: string) => { if (t < e.span) see(Math.max(w.t, t), k); }; const open = w.free.reduce((m, f, i) => (w.win[i] ? m : Math.min(m, f)), NEVER); day(Math.max(open, w.nextAt), 'come');
  if (!w.cat) day(w.catAt, 'cat'); if (!w.dark && w.darks < def.dark.length) day(def.dark[w.darks] * e.span, 'dark'); if (w.rushes < def.rush.length) day(def.rush[w.rushes] * e.span, 'rush');
  if (w.cat) see(Math.max(w.t, w.cat.off ? w.cat.off + CAT_RUN : w.cat.at + CAT_WALK), 'prey'); if (w.dark) see(w.dark + DARK_MS, 'light'); return [at, what, who];
}
/** 세상을 to 까지 흘린다 (w 를 바꾼다) */
export function flow(e: Env, w: World, to: number, say: Say = () => {}): World {
  const p = planFor(e); let guard = 0;
  while (guard++ < 4_000) {
    const [at, what, i] = upcoming(e, w); if (at > to) break; w.t = Math.max(w.t, at); const t = w.t;
    if (what === 'arrive') arrive(e, p, w, i, say);
    else if (what === 'ready') { const c = w.cooks[i]; const b = w.bench[c.q[0]]; const h = heatOf(c.q[0], b, t); if (h === 'ready' || h === 'smoke') { c.job = ''; take(e, p, w, i, say); } else done(p, w, i, t); }
    else if (what.startsWith('work')) {
      const id = what.slice(4); const b = w.bench[id]; const crew = w.cooks.map((c, k) => ({ c, k })).filter((x) => x.c.job === 'work' && x.c.q[0] === id);
      if (id[0] === 'k') {
        w.dirty -= 1; w.clean += 1; b.p = 0; b.l = t; say({ k: 'washed', t, to: id, h: '' }); crew.forEach((x) => { x.c.did[3] += 1; }); for (const x of crew) if (w.dirty < 1 || x.c.q.length > 1) done(p, w, x.k, t); b.p = 0; b.l = t;
      } else {
        const burnt = id[0] !== 'c'; for (const x of crew) x.c.did[burnt ? 4 : 2] += 1; w.bench[id] = burnt ? { c: '', d: 0, p: 0, l: 0 } : { c: 'K', d: t, p: 0, l: t }; say({ k: burnt ? 'scrubbed' : 'rolled', t, to: id, h: burnt ? '' : 'K' }); let got = burnt;
        for (const x of crew) { x.c.job = ''; if (!got && !x.c.h && w.clean > 0) { got = true; take(e, p, w, x.k, say); } else done(p, w, x.k, t); }
      }
    } else if (what === 'soak') { w.soak.shift(); w.dirty += 1; }
    else if (what === 'leave') { w.win[i] = null; w.free[i] = t + FREE_MS; w.combo = 0; w.lost += 1; say({ k: 'leave', t, to: `w${i}` }); }
    else if (what === 'come') {
      const n = w.win.findIndex((o, k) => !o && w.free[k] <= t); if (n < 0) { w.nextAt = t + 100; continue; } const d = w.rush > 0 ? w.rushD : dishesOf(e, w.next, t); w.win[n] = { i: w.next, at: t, by: Math.round(t + patience(e, d)), d, got: '0'.repeat(d.length) }; w.next += 1; say({ k: 'come', t, to: `w${n}` });
      if (w.rush > 0) w.rush -= 1; const here = w.win.filter(Boolean).length; w.nextAt = w.rush > 0 ? t + 350 : here < Math.min(2, e.seats.length) ? t + 1_600 : Math.round(t + gapOf(e));
    } else if (what === 'rush') { const main = KITCHENS[e.k].menu.filter((d) => d !== 'S' && d !== 'L'); w.rushes += 1; w.rush = Math.min(w.win.length, 2 + Math.floor(e.seats.length / 2)); w.rushD = main[rngInt(e.seed + 5, 0, main.length - 1).value]; w.nextAt = t; say({ k: 'rush', t, h: w.rushD }); }
    else if (what === 'cat') {
      // 노릴 것이 없으면 조금 뒤에 다시 기웃거린다
      const st = prey(e, p, w); if (!st) { w.catAt = t + 2_500; continue; } w.cat = { i: w.cats, at: t, st, off: 0, got: '' }; w.cats += 1; w.catAt = Math.max(t + 9_000, catTime(e, w.cats)); say({ k: 'cat', t, to: st });
    }
    else if (what === 'prey') {
      const k = w.cat!; if (k.off) { w.cat = null; continue; } const b = w.bench[k.st]; k.off = t; const heat = p.shelves.includes(k.st) ? '' : heatOf(k.st, b, t);
      if (heat === '' ? b.c : heat === 'ready' || heat === 'smoke') { k.got = heat === '' ? b.c : dishAt(e, k.st, b); if (heat === '') back(w, b.c); w.bench[k.st] = { c: '', d: 0, p: 0, l: 0 }; say({ k: 'steal', t, to: k.st }); }
    } else if (what === 'dark') { w.dark = Math.max(1, t); w.darks += 1; say({ k: 'dark', t }); }
    else if (what === 'light') light(p, w, say);
    else break;
  }
  w.t = Math.max(w.t, to); return w;
}

// ═══ 방에 적는 모양 ═══ 부엌 하나를 짧은 글 한 줄로 (빈 칸을 Firebase 가 지우지 않게, 양도 적게)
const n2 = (v: number) => Math.round(v * 100) / 100;
export function packWorld(w: World): string {
  return JSON.stringify([
    n2(w.t), w.cooks.map((c) => [n2(c.x), n2(c.y), n2(c.t), c.go, c.h, c.q.join(' '), c.job, c.n, c.did.join(' ')]), Object.entries(w.bench).filter(([id, b]) => b.c || b.p > 0 || workers(w, id) > 0).map(([id, b]) => [id, b.c, n2(b.d), n2(b.p), n2(b.l)]),
    w.win.map((o) => (o ? [o.i, n2(o.at), o.by, o.d, o.got] : 0)), w.free.map(n2), w.next, n2(w.nextAt), w.rush, w.rushD, w.clean, w.dirty, w.soak.map(n2), w.money, w.combo, w.best, w.served, w.lost,
    w.cat ? [w.cat.i, n2(w.cat.at), w.cat.st, n2(w.cat.off), w.cat.got] : 0, w.cats, w.catAt, n2(w.dark), w.darks, w.rushes,
  ]);
}
export function unpackWorld(e: Env, raw: string): World {
  const w = newWorld(e); // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let v: any[]; try { v = JSON.parse(raw); } catch { return w; } if (!Array.isArray(v) || v.length < 23) return w;
  const [t, cooks, bench, win, free, next, nextAt, rush, rushD, clean, dirty, soak, money, combo, best, served, lost, cat, cats, catAt, dark, darks, rushes] = v;
  for (const [id, c, d, p, l] of bench) if (w.bench[id]) w.bench[id] = { c, d, p, l };
  return {
    ...w, t, cooks: w.cooks.map((c0, i) => { const c = cooks[i]; return c ? { x: c[0], y: c[1], t: c[2], go: c[3], h: c[4], q: c[5] ? c[5].split(' ') : [], job: c[6], n: c[7], did: c[8].split(' ').map(Number) } : c0; }),
    win: w.win.map((_, i) => (win[i] ? { i: win[i][0], at: win[i][1], by: win[i][2], d: win[i][3], got: win[i][4] } : null)), free, next, nextAt, rush, rushD, clean, dirty, soak, money, combo, best, served, lost, cat: cat ? { i: cat[0], at: cat[1], st: cat[2], off: cat[3], got: cat[4] } : null, cats, catAt, dark, darks, rushes,
  };
}
export const packTaps = (l: Tap[]): string => l.map((a) => [a.s, a.n, a.to, a.ms].join(',')).join(';');
export const unpackTaps = (raw: string): Tap[] => (raw ? raw.split(';').map((x) => { const [s, n, to, ms] = x.split(','); return { s: Number(s), n: Number(n), to, ms: Number(ms) }; }).filter((a) => a.to && Number.isFinite(a.s + a.n + a.ms)) : []);
/** 누름을 때 차례로 넣으면서 부엌을 to 까지 굴린다 (w 를 바꾼다). 아직 때가 안 된 누름을 돌려준다 */
export function runTaps(e: Env, w: World, taps: Tap[], to: number, say: Say = () => {}): Tap[] {
  const l = [...taps].sort((a, b) => a.ms - b.ms || a.s - b.s || a.n - b.n); let k = 0; for (; k < l.length && l[k].ms <= to; k++) { flow(e, w, Math.max(w.t, l[k].ms), say); tap(e, w, l[k], say); } flow(e, w, Math.max(w.t, to), say); return l.slice(k);
}
