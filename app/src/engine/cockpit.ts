// 🚢 시끌벅적 조종실 (오빠가 고름 2027-01-01): 온 가족이 솥단지 배 하나를 같이 모는 협동 게임. 폰마다 단추가 다르고, 내가 받은 명령의 단추는 거의 남의 폰에 있다. 그래서 소리쳐서 알려 준다.
// 여기는 규칙과 심판의 셈. 단추와 외칠 말은 cockpit/gear.ts, 뱃길과 벌어지는 일은 cockpit/sea.ts, 폰이 스스로 하는 셈(연타 세기 · 꾹 누르기 · 구멍 막기)은 cockpit/helm.ts.
// 시각은 모두 항해를 떠난 때(goAt)부터의 ms. 폰은 단추를 다 누른 것만 보내고(do), 명령을 해냈으면 심판이 바로, 아니면 다음 박자에 적는다. 그래서 오가는 소식이 적다.
import { GEAR, fits, keeps, unlike } from './cockpit/gear';
import { HAPS, SEAS, SEA_LIST, SHIFT_AT, TIERS, pickN, plotOf, type Hap, type Sea } from './cockpit/sea';
import { rngInt, rngNext, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, pushLog } from './types';

export type Pace = 'normal' | 'easy' | 'busy'; export type Where = 'near' | 'far';
export interface CockpitSettings { pace: Pace; time: 60 | 80 | 110; where: Where }
export const COCKPIT_DEFAULTS: CockpitSettings = { pace: 'normal', time: 80, where: 'near' };
export const MAX_CREW = 8; export const LEGS = 3; export const RESULT_MS = 10_000;
/** 떠나기 전에 제 단추를 훑어보는 시간. 처음에는 조금 더 */
export const READY_MS = 10_000; export const FIRST_MS = 14_000;
/** 시간이 다 된 명령을 이만큼 더 기다린다: 제때 누른 것이 늦게 와도 인정하게 */
export const LAG = 1_100;
/** 명령을 해낸 뒤 다음 명령까지 */
export const REST = 800;
/** 화면을 이만큼 안 보고 있으면 그 사람 단추는 NPC 가 거든다 (다른 게임은 10초지만, 여기서는 남의 명령이 막힌다) */
export const GONE_MS = 4_000;
/** 연결은 살아 있는데 제 폰의 단추를 이만큼 잇달아 놓치면 NPC 가 거든다. 아무 단추나 누르면 다시 제 차례 */
export const DOZE = 2;
/** 한 항해에 쓸 수 있는 나팔: 내 명령을 모두의 화면에 띄운다 */
export const HORNS = 3;
/** 한 폰에 한꺼번에 몰리는 명령은 많아야 */
const CROWD = 2;

export interface Order { c: number; v: number; at: number; by: number; /** NPC 가 얼마나 빨리 알아듣나 0 ~ 99 */ h: number; /** 나팔을 분 때 */ sh?: number }
/** 지금 벌어지는 일. ok 는 해낸 사람 (영차는 누른 때) */
export interface Event { k: Hap; at: number; by: number; who: string[]; ok: Record<string, number>; did?: boolean }
/** 화면이 연출할 것. i 는 이 항해에서 몇 번째인지, at 은 언제, s 는 누가, o 는 누구 명령을 */
export type FxKind = 'ok' | 'miss' | 'gale' | 'win' | 'fail' | 'wake' | 'shift' | 'horn';
export interface Fx { i: number; k: FxKind; at: number; s?: string; o?: string; c?: number; h?: Hap }
export interface Leg { sea: Sea; dist: number; stars: number; ok: number; miss: number; best: number }
export interface CockpitState extends BaseState {
  game: 'cockpit'; s: CockpitSettings; round: number; phase: 'wait' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number;
  participants: string[]; /** 떠날 때 NPC 가 몇이었나 (별의 거리) */ bots: number; seed: number; sea: Sea; tour: Sea[];
  /** 자리마다 단추들: 「번호:지금 값」을 , 로 이은 것. 놓인 차례가 화면의 자리 */
  decks: Record<string, string>; ords: Record<string, Order>; /** 다음 명령이 나오는 때 */ nxt: Record<string, number>;
  /** 지금 NPC 가 맡거나 거드는 자리 */ auto: Record<string, boolean>; /** 제 폰의 단추를 잇달아 몇 번 놓쳤나 */ doze: Record<string, number>; horns: Record<string, number>;
  plot: { k: Hap; at: number }[]; evNo: number; ev: Event | null; fx: Fx[]; no: number;
  dist: number; run: number; best: number; ok: number; miss: number; legs: Leg[]; /** 게임 내내 한 일 (STATS 차례) */ did: Record<string, number[]>;
  /** 지난 항해에 나온 단추 (되도록 안 겹치게) */ past: number[]; rec: number[]; rng: number; log: LogEntry[]; used: number[];
}
export type CockpitAction = { type: 'do'; c: number; v: number; ms: number } | { type: 'heave'; ms: number } | { type: 'fix'; n: number } | { type: 'call' };
export type CockpitView = Omit<CockpitState, 'rng' | 'used' | 'past' | 'rec'>;

// ═══ 단추 ═══
export interface Knob { c: number; v: number }
export const readDeck = (t: string | undefined): Knob[] => (t ? t.split(',').map((x) => { const [c, v] = x.split(':').map(Number); return { c, v }; }) : []);
export const packDeck = (l: Knob[]): string => l.map((x) => `${x.c}:${x.v}`).join(',');
/** 폰마다 단추 몇 개. 혼자면 다 제 폰에 있으니 많이 */
export function knobsFor(n: number, leg: number, pace: Pace): number { const l = Math.min(LEGS - 1, leg); if (n <= 1) return [6, 7, 8][l] - (pace === 'easy' ? 1 : 0); if (pace === 'easy') return [3, 4, 5][l]; return (n >= 7 ? [4, 5, 5] : [4, 5, 6])[l] + (pace === 'busy' && n < 7 && l < 2 ? 1 : 0); }
/** 명령 하나에 주는 시간 */
export function limitOf(c: number, n: number, leg: number, pace: Pace): number { const slow = GEAR[c].k === 'hold' || GEAR[c].k === 'beat' ? 900 : 0; return Math.round([14_000, 12_000, 10_500][Math.min(LEGS - 1, leg)] + { easy: 6_000, normal: 0, busy: -2_500 }[pace] + slow + Math.max(0, n - 4) * 450 - (n <= 1 ? 3_000 : 0)); }

function deal(st: CockpitState, seats: string[], leg: number): { decks: Record<string, string>; rng: number } {
  const per = knobsFor(seats.length, leg, st.s.pace); const mix = shuffle(GEAR.map((_, i) => i), st.rng); let rng = mix.state; const bag = [...mix.items.filter((c) => !st.past.includes(c)), ...mix.items.filter((c) => st.past.includes(c))]; const all: number[] = []; const hands: number[][] = seats.map(() => []);
  // 돌아가며 하나씩: 제 폰에 적은 갈래부터, 이미 나온 것과 비슷하게 들리는 이름은 뒤로
  for (let k = 0; k < per; k++) for (const h of hands) {
    const kinds = h.map((c) => GEAR[c].k); let best = 0; let low = Infinity;
    for (let i = 0; i < bag.length; i++) { const g = GEAR[bag[i]]; const cost = kinds.filter((x) => x === g.k).length * 10 + (all.some((c) => unlike(GEAR[c].name, g.name) < 0.56) ? 15 : 0) + (st.past.includes(bag[i]) ? 12 : 0) + i / 100; if (cost < low) { low = cost; best = i; } }
    const [c] = bag.splice(best, 1); h.push(c); all.push(c);
  }
  const decks: Record<string, string> = {}; seats.forEach((x, i) => { decks[x] = packDeck(hands[i].map((c) => { const g = GEAR[c]; if (!keeps(g)) return { c, v: 0 }; const r = rngInt(rng, 0, g.opts!.length - 1); rng = r.state; return { c, v: r.value }; })); });
  return { decks, rng };
}
/** 이 단추가 누구 폰에 있나 */
export const ownerOf = (st: Pick<CockpitState, 'decks' | 'participants'>, c: number): string => st.participants.find((x) => readDeck(st.decks[x]).some((k) => k.c === c)) ?? '';

// ═══ 별 ═══
/** 별 셋을 받는 거리 (80초 · 보통, 1명부터 8명 · 항해마다). 로봇 가족으로 재서 정했다 (cockpit.test.ts) */
export const TOP: number[][] = [[240, 400, 570, 740, 900, 1_020, 1_160, 1_300], [240, 380, 530, 670, 850, 970, 1_080, 1_180], [220, 350, 510, 660, 780, 930, 1_090, 1_220]];
const SHARE = [0.4, 0.7, 1];
/** NPC 는 외침을 놓치지 않아서, NPC 가 많은 배는 조금 더 멀리 가야 한다 */
export function goalsOf(leg: number, n: number, s: CockpitSettings, bots = 0): number[] { const top = TOP[Math.min(LEGS - 1, Math.max(0, leg))][Math.min(MAX_CREW, Math.max(1, n)) - 1] * (s.time / 80) * { easy: 0.9, normal: 1, busy: 1.02 }[s.pace] * (1 + (0.35 * bots) / Math.max(1, n)); return SHARE.map((x) => Math.round((top * x) / 10) * 10); }
export const starsOf = (dist: number, goals: number[]): number => goals.filter((g) => dist >= g).length;
/** 해낼 때마다 가는 거리: 이어서 해낼수록 멀리 */
export const stepOf = (run: number): number => 10 + Math.min(10, run);
/** 이만큼 잇달아 해내면 신바람 */
export const GALE = 10; export const GALE_GIFT = 30;

// ═══ 자리 ═══
const infoOf = (ctx: Ctx, seat: string) => ctx.seats.find((x) => x.id === seat);
const isAuto = (st: Pick<CockpitState, 'doze'>, ctx: Ctx, seat: string): boolean => { const i = infoOf(ctx, seat); return !i || i.isNpc || i.brb || i.awayMs >= GONE_MS || (st.doze[seat] ?? 0) >= DOZE; };
const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = infoOf(ctx, seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
/** NPC 가 외침을 듣고 누르기까지 */
export const HEAR: Record<NpcLevel, [number, number]> = { easy: [6_000, 11_000], normal: [4_000, 8_200], hard: [2_500, 5_400] };

export const STATS = ['hand', 'shout', 'quick', 'fix', 'heave'] as const; export type Stat = (typeof STATS)[number];
const add = (did: Record<string, number[]>, seat: string | undefined, k: Stat): Record<string, number[]> => { if (!seat) return did; const l = [...(did[seat] ?? STATS.map(() => 0))]; l[STATS.indexOf(k)]++; return { ...did, [seat]: l }; };
const say = (st: CockpitState, fx: Omit<Fx, 'i'>): CockpitState => ({ ...st, no: st.no + 1, fx: [...st.fx, { ...fx, i: st.no }].slice(-6) });

// ═══ 항해 ═══
const seaNo = (k: Sea): number => SEA_LIST.indexOf(k);
function tourOf(seen: number[], state: number): { tour: Sea[]; rng: number } { let rng = state; const tour = TIERS.map((l) => { const r = rngInt(rng, 0, l.length - 1); rng = r.state; const old = (k: Sea) => seen.lastIndexOf(seaNo(k)); const low = Math.min(...l.map(old)); const best = l.filter((k) => old(k) === low); return best[r.value % best.length]; }); return { tour, rng }; }

function setSail(st0: CockpitState, ctx: Ctx): CockpitState {
  const now = ctx.now; if (st0.round >= LEGS) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); if (!seats.length) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  const crew = [...seats.filter((x) => !x.isNpc), ...seats.filter((x) => x.isNpc)].slice(0, MAX_CREW); const ids = crew.map((x) => x.id); const leg = st0.round; const sea = st0.tour[leg]; const sd = rngInt(st0.rng, 1, 2_000_000_000); const { decks, rng } = deal({ ...st0, rng: sd.state }, ids, leg);
  const st: CockpitState = { ...st0, round: leg + 1, phase: 'ready', phaseAt: now, goAt: now + (leg ? READY_MS : FIRST_MS), participants: ids, bots: crew.filter((x) => x.isNpc).length, seed: sd.value, sea, decks, rng, ords: {}, nxt: Object.fromEntries(ids.map((x, i) => [x, 600 + i * 350])), doze: {}, auto: {}, horns: Object.fromEntries(ids.map((x) => [x, HORNS])), plot: plotOf(sea, leg, st0.s.time * 1000, crew.filter((x) => !x.isNpc).length, ids.length, sd.value), evNo: 0, ev: null, fx: [], no: 0, dist: 0, run: 0, best: 0, ok: 0, miss: 0, rec: [], past: Object.values(decks).flatMap((d) => readDeck(d).map((x) => x.c)), used: [...st0.used, seaNo(sea)], did: { ...Object.fromEntries(ids.map((x) => [x, STATS.map(() => 0)])), ...st0.did }, log: pushLog(st0.log, { at: now, kind: 'round', n: leg + 1 }) };
  return { ...st, auto: autosOf(st, ctx) };
}
const autosOf = (st: CockpitState, ctx: Ctx): Record<string, boolean> => Object.fromEntries(st.participants.filter((x) => isAuto(st, ctx, x)).map((x) => [x, true]));

/** 명령 하나를 새로 낸다. 되도록 남의 폰, 되도록 사람 폰, 덜 바쁜 폰의 단추로 */
function order(st: CockpitState, seat: string, T: number): CockpitState {
  let rng = st.rng; const roll = () => { const r = rngNext(rng); rng = r.state; return r.value; }; const n = st.participants.length; const busy = Object.values(st.ords).map((o) => o.c); const load: Record<string, number> = {}; for (const c of busy) { const w = ownerOf(st, c); load[w] = (load[w] ?? 0) + 1; }
  const free = (x: string) => readDeck(st.decks[x]).filter((k) => !busy.includes(k.c)); const open = (l: string[], cap = CROWD) => l.filter((x) => (load[x] ?? 0) < cap && free(x).length); const others = st.participants.filter((x) => x !== seat); const human = others.filter((x) => !st.auto[x]); const mine = roll();
  // 열에 하나는 내 폰에 있다 (항해의 첫 명령은 늘 남의 폰). 사람끼리 있으면 NPC 폰보다 사람 폰에 더 자주 간다
  let from = n > 1 && (mine > 0.1 || T < 5_000) ? open(st.auto[seat] || roll() < 0.78 ? human : others) : [seat]; if (!from.length) from = open(others); if (!from.length) from = open(st.participants, 9); if (!from.length) return { ...st, rng, nxt: { ...st.nxt, [seat]: T + 700 } };
  const low = Math.min(...from.map((x) => load[x] ?? 0)); const pool = from.filter((x) => (load[x] ?? 0) === low); const who = pool[Math.floor(roll() * pool.length)]; const fresh = free(who).filter((k) => !st.rec.includes(k.c)); const list = fresh.length ? fresh : free(who); const k = list[Math.floor(roll() * list.length)]; const g = GEAR[k.c]; const leg = st.round - 1;
  const v = keeps(g) ? (k.v + 1 + Math.floor(roll() * (g.opts!.length - 1))) % g.opts!.length : g.k === 'beat' ? 2 + Math.floor(roll() * (leg ? 4 : 3)) : 1; const o: Order = { c: k.c, v, at: T, by: T + limitOf(k.c, n, leg, st.s.pace), h: Math.floor(roll() * 100) };
  const keep = Math.max(2, Math.floor(st.participants.reduce((s, x) => s + readDeck(st.decks[x]).length, 0) / 2)); return { ...st, rng, ords: { ...st.ords, [seat]: o }, rec: [...st.rec, k.c].slice(-keep) };
}
const drop = <V,>(m: Record<string, V>, k: string): Record<string, V> => { const { [k]: _x, ...rest } = m; return rest; };

/** 누가 단추를 눌렀다: 그 명령을 받은 사람이 있으면 해낸 것 */
function press(st0: CockpitState, by: string, c: number, v: number, T: number, bot = false): CockpitState {
  let st = st0; const home = ownerOf(st, c); if (!home) return st; if (keeps(GEAR[c])) st = { ...st, decks: { ...st.decks, [home]: packDeck(readDeck(st.decks[home]).map((k) => (k.c === c ? { c, v } : k))) } };
  if (!bot && st.doze[by]) st = { ...st, doze: drop(st.doze, by) };
  const hit = Object.entries(st.ords).find(([, o]) => o.c === c && o.v === v); if (!hit) return wrong(st, by, c, T);
  const [seat, o] = hit; const run = st.run + 1; let did = add(st.did, by, 'hand'); if (seat !== by) did = add(did, seat, 'shout'); if (T - o.at < 4_000) did = add(did, by, 'quick'); const gale = run % GALE === 0;
  st = say({ ...st, did, ords: drop(st.ords, seat), nxt: { ...st.nxt, [seat]: T + REST }, run, best: Math.max(st.best, run), ok: st.ok + 1, dist: st.dist + stepOf(st.run) + (gale ? GALE_GIFT : 0), doze: bot ? st.doze : drop(st.doze, home) }, { k: 'ok', at: T, s: by, o: seat, c });
  return gale ? say(st, { k: 'gale', at: T }) : st;
}
/** 아무도 안 시킨 단추. 용이 자고 있으면 깬다. 방금 해낸 것을 한 번 더 누른 것은 봐준다 */
function wrong(st: CockpitState, by: string, c: number, T: number): CockpitState {
  const e = st.ev; if (e?.k !== 'hush' || T < e.at + 1_800 || st.fx.some((f) => f.c === c && T - f.at < 2_500)) return st;
  return say({ ...st, ev: null, run: 0 }, { k: 'wake', at: T, s: by, c, h: 'hush' });
}
const shiftOrders = (st: CockpitState, ms: number): Pick<CockpitState, 'ords' | 'nxt'> => ({ ords: Object.fromEntries(Object.entries(st.ords).map(([x, o]) => [x, { ...o, at: o.at + ms, by: o.by + ms }])), nxt: Object.fromEntries(Object.entries(st.nxt).map(([x, t]) => [x, t + ms])) });
/** 벌어진 일을 끝낸다 */
function settle(st0: CockpitState, win: boolean, T: number): CockpitState {
  const e = st0.ev!; let st: CockpitState = { ...st0, ev: null }; if (e.k === 'heave') st = { ...st, ...shiftOrders(st, T - e.at) };
  if (!HAPS[e.k].gift) return st; if (e.k === 'heave' && win) { let { did } = st; for (const x of st.participants) if (!st.auto[x]) did = add(did, x, 'heave'); st = { ...st, did }; }
  return say(win ? { ...st, dist: st.dist + HAPS[e.k].gift + (e.k === 'heave' || e.k === 'hush' ? 6 * st.participants.length : 0) } : { ...st, run: 0 }, { k: win ? 'win' : 'fail', at: T, h: e.k });
}
/** 영차: 사람들이 누른 때가 이 안에 모이면 한마음 */
export const heaveGap = (n: number, pace: Pace): number => 700 + 70 * n + (pace === 'easy' ? 500 : 0);
/** 지금 이 일이 풀렸나 */
function solved(st: CockpitState, T: number): boolean {
  const e = st.ev!; if (e.k === 'hole' || e.k === 'bird') return e.who.every((x) => e.ok[x] !== undefined); if (e.k !== 'heave') return false; const live = st.participants.filter((x) => !st.auto[x]); if (!live.length) return T > e.at + 4_500; const l = live.map((x) => e.ok[x]); return l.every((x) => x !== undefined) && Math.max(...l) - Math.min(...l) <= heaveGap(live.length, st.s.pace);
}
/** 기우뚱: 폰마다 자리를 섞는다 · 도깨비: 두 폰의 단추를 하나씩 바꾼다 */
function shift(st: CockpitState): CockpitState {
  let rng = st.rng; const decks = { ...st.decks }; const e = st.ev!;
  if (e.k === 'swap') for (const x of st.participants) { const l = readDeck(decks[x]); let m = l; for (let i = 0; i < 6 && m.every((k, j) => k.c === l[j].c); i++) { const r = shuffle(l, rng); rng = r.state; m = r.items; } decks[x] = packDeck(m); }
  else for (let i = 0; i + 1 < e.who.length; i += 2) { const [a, b] = [e.who[i], e.who[i + 1]]; const [p, q] = [readDeck(decks[a]), readDeck(decks[b])]; if (!p.length || !q.length) continue; const u = rngInt(rng, 0, p.length - 1); const v = rngInt(u.state, 0, q.length - 1); rng = v.state; [p[u.value], q[v.value]] = [q[v.value], p[u.value]]; decks[a] = packDeck(p); decks[b] = packDeck(q); }
  return { ...st, rng, decks, ev: { ...e, did: true } };
}
function happen(st: CockpitState, k: Hap, T: number): CockpitState {
  const r = rngInt(st.rng, 1, 1e9); const n = st.participants.length; const mix = pickN(r.value, n, n).map((i) => st.participants[i]); const order1 = [...mix.filter((x) => !st.auto[x]), ...mix.filter((x) => st.auto[x])];
  const who = k === 'hole' || k === 'bird' ? order1.slice(0, Math.max(1, Math.ceil(n / 3))) : k === 'move' ? order1.slice(0, n >= 5 ? 4 : 2) : st.participants; return { ...st, rng: r.state, evNo: st.evNo + 1, ev: { k, at: T, by: T + HAPS[k].ms, who, ok: {} } };
}

function sail(st0: CockpitState, ctx: Ctx): CockpitState | null {
  let st = st0; let T = ctx.now - st.goAt; const span = st.s.time * 1000;
  // 심판이 바뀌느라 몇 초 비었으면 (시간이 다 된 명령은 원래 0.5초 안에 치운다) 그만큼 시계를 뒤로 돌려 준다. 아무도 못 본 사이에 줄줄이 놓치지 않게
  const over = st.ev?.k === 'heave' ? T - st.ev.by : Math.max(-1, ...Object.values(st.ords).map((o) => T - o.by - LAG)); if (over > 2_500) { const back = Math.round(over + LAG + 3_000); st = { ...st, goAt: st.goAt + back }; T -= back; }
  const auto = autosOf(st, ctx); if (JSON.stringify(auto) !== JSON.stringify(st.auto)) { const fresh = Object.keys(auto).filter((x) => !st.auto[x] && !infoOf(ctx, x)?.isNpc && infoOf(ctx, x)); st = { ...st, auto, log: fresh.length ? pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: fresh }) : st.log }; }
  if (T >= span) return land(st, ctx);
  // 벌어지는 일
  if (st.ev) {
    const e = st.ev; if (e.k === 'hole' || e.k === 'bird') { const l = e.who.filter((x, i) => st.auto[x] && e.ok[x] === undefined && T > e.at + 4_000 + i * 600); if (l.length) st = { ...st, ev: { ...e, ok: { ...e.ok, ...Object.fromEntries(l.map((x) => [x, T])) } } }; }
    if ((e.k === 'swap' || e.k === 'move') && !e.did && T >= e.at + SHIFT_AT) st = say(shift(st), { k: 'shift', at: T, h: e.k });
    if (solved(st, T)) st = settle(st, true, T); else if (T >= e.by + (e.k === 'swap' || e.k === 'move' || e.k === 'hush' ? 0 : LAG)) st = settle(st, e.k === 'hush', T);
  }
  if (!st.ev) { const p = st.plot[st.evNo]; if (p && T >= p.at) st = T + HAPS[p.k].ms + 3_000 < span ? happen(st, p.k, T) : { ...st, evNo: st.evNo + 1 }; }
  // 명령: 영차 하는 동안은 모두 멈춘다
  if (st.ev?.k !== 'heave') {
    for (const [seat, o] of Object.entries(st.ords)) { const w = ownerOf(st, o.c); if (st.auto[w]) { const [a, b] = HEAR[levelOf(ctx, w)]; const due = Math.min(o.at + a + ((b - a) * o.h) / 100, o.sh !== undefined ? o.sh + 1_000 : Infinity); if (T >= due) { st = press(st, w, o.c, o.v, T, true); continue; } }
      if (T > o.by + LAG) { const human = !st.auto[w]; st = say({ ...st, ords: drop(st.ords, seat), nxt: { ...st.nxt, [seat]: T + REST }, run: 0, miss: st.miss + 1, doze: human && w !== seat ? { ...st.doze, [w]: (st.doze[w] ?? 0) + 1 } : st.doze }, { k: 'miss', at: T, o: seat, s: w, c: o.c }); } }
    if (T < span - 3_500) for (const x of st.participants) if (!st.ords[x] && T >= (st.nxt[x] ?? 0)) st = order(st, x, T);
  }
  return st === st0 ? null : st;
}
function land(st: CockpitState, ctx: Ctx): CockpitState {
  const stars = starsOf(st.dist, goalsOf(st.round - 1, st.participants.length, st.s, st.bots)); return { ...st, phase: 'result', phaseAt: ctx.now, ords: {}, ev: null, legs: [...st.legs, { sea: st.sea, dist: st.dist, stars, ok: st.ok, miss: st.miss, best: st.best }], log: pushLog(st.log, { at: ctx.now, kind: 'ckleg', seats: st.participants, n: stars }) };
}

/** 끝나고 한 사람에 하나씩 붙이는 칭찬. 등수가 아니라 저마다 가장 많이 한 일 */
export const PRAISE: Record<Stat, { emoji: string; title: string; unit: string }> = { hand: { emoji: '🖐️', title: '번개 손', unit: '번 눌렀음' }, shout: { emoji: '📣', title: '우렁찬 목소리', unit: '번 전했음' }, quick: { emoji: '⚡', title: '눈치 백단', unit: '번 바로 해냄' }, fix: { emoji: '🧯', title: '사고 해결사', unit: '번 고쳤음' }, heave: { emoji: '💪', title: '영차 대장', unit: '번 영차' } };
export function praiseOf(did: Record<string, number[]>, seats: string[]): Record<string, { stat: Stat; n: number }> {
  const out: Record<string, { stat: Stat; n: number }> = {}; const sum = STATS.map((_, k) => Math.max(1, seats.reduce((s, x) => s + (did[x]?.[k] ?? 0), 0))); const left = new Set(seats); const used = new Map<number, number>();
  while (left.size) { let best: { x: string; k: number; v: number } | null = null; for (const x of left) STATS.forEach((_, k) => { const n = did[x]?.[k] ?? 0; if (!n) return; const v = (n / sum[k]) * [1, 1, 0.9, 0.95, 0.5][k] * 0.3 ** (used.get(k) ?? 0); if (!best || v > best.v) best = { x, k, v }; }); const b = best as { x: string; k: number } | null; if (!b) { for (const x of left) out[x] = { stat: 'hand', n: 0 }; break; } out[b.x] = { stat: STATS[b.k], n: did[b.x][b.k] }; left.delete(b.x); used.set(b.k, (used.get(b.k) ?? 0) + 1); }
  return out;
}
export function fameOf(stars: number, most: number): string { const q = stars / Math.max(1, most); return q >= 1 ? '전설의 솥단지 배' : q >= 0.75 ? '바다가 떠들썩한 배' : q >= 0.5 ? '손발이 척척 맞는 배' : q > 0.2 ? '웃음이 끊이지 않는 배' : '내일은 더 멀리 가는 배'; }

const fixSet = (r: Partial<CockpitSettings>): CockpitSettings => { const s = { ...COCKPIT_DEFAULTS, ...r }; const one = <K extends keyof CockpitSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : COCKPIT_DEFAULTS[k]); return { pace: one('pace', ['normal', 'easy', 'busy']), time: one('time', [60, 80, 110]), where: one('where', ['near', 'far']) } as CockpitSettings; };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v); const list = <V,>(v: unknown): V[] => Object.values((v ?? {}) as Record<string, V>).filter((x) => x !== null && x !== undefined);

export const cockpit: GameRules<CockpitState, CockpitAction, Partial<CockpitSettings>> = {
  id: 'cockpit', title: '시끌벅적 조종실', rulesVersion: 1, defaultSettings: COCKPIT_DEFAULTS,
  settingsSchema: [
    { key: 'pace', label: '빠르기', help: '느긋하게는 단추가 적고, 명령마다 시간을 더 줘요', options: [{ value: 'normal', label: '보통' }, { value: 'easy', label: '느긋하게' }, { value: 'busy', label: '정신없이' }] },
    { key: 'time', label: '한 항해', help: '세 번 항해해요', options: [{ value: 80, label: '1분 20초' }, { value: 60, label: '1분' }, { value: 110, label: '1분 50초' }] },
    { key: 'where', label: '모인 곳', help: '떨어져 있으면 서로의 명령이 말풍선으로 보여요', options: [{ value: 'near', label: '한방에서 외치기' }, { value: 'far', label: '떨어져서 글로' }] },
  ] as SettingDef[],
  init(settings, ctx, seed) {
    const s = fixSet(settings ?? {}); const { tour, rng } = tourOf(ctx.seen?.cockpit ?? [], seed >>> 0);
    return setSail({ game: 'cockpit', s, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, participants: [], bots: 0, seed: 1, sea: tour[0], tour, decks: {}, ords: {}, nxt: {}, auto: {}, doze: {}, horns: {}, plot: [], evNo: 0, ev: null, fx: [], no: 0, dist: 0, run: 0, best: 0, ok: 0, miss: 0, legs: [], did: {}, past: [], rec: [], rng, log: [], used: [] }, ctx);
  },
  apply(st, seat, a, ctx) {
    if (!['do', 'heave', 'fix', 'call'].includes(a?.type)) return { error: '모르는 행동이에요' }; if (st.phase !== 'play' || !st.participants.includes(seat)) return st; const T = ctx.now - st.goAt; if (T < 0) return st;
    if (a.type === 'do') return fits(a.c, a.v) && num(a.ms) ? press(st, seat, a.c, a.v, T) : st;
    const awake = st.doze[seat] ? { ...st, doze: drop(st.doze, seat) } : st;
    if (a.type === 'call') { const o = st.ords[seat]; const left = st.horns[seat] ?? 0; return !o || o.sh !== undefined || left <= 0 ? st : say({ ...awake, ords: { ...st.ords, [seat]: { ...o, sh: T } }, horns: { ...st.horns, [seat]: left - 1 } }, { k: 'horn', at: T, o: seat, c: o.c }); }
    const e = st.ev; if (!e) return st; let next: CockpitState;
    if (a.type === 'heave') { if (e.k !== 'heave' || !num(a.ms) || a.ms < e.at) return st; next = { ...awake, ev: { ...e, ok: { ...e.ok, [seat]: Math.round(Math.min(T + 200, a.ms)) } } }; } else { if ((e.k !== 'hole' && e.k !== 'bird') || a.n !== st.evNo || !e.who.includes(seat) || e.ok[seat] !== undefined) return st; next = { ...awake, did: add(st.did, seat, 'fix'), ev: { ...e, ok: { ...e.ok, [seat]: T } } }; }
    return solved(next, T) ? settle(next, true, T) : next;
  },
  tick(st, ctx) {
    if (st.phase === 'wait') { const n = setSail(st, ctx); return n.phase === 'wait' ? null : n; }
    if (st.phase === 'ready') return ctx.now >= st.goAt ? { ...st, phase: 'play', phaseAt: ctx.now } : null;
    if (st.phase === 'play') return sail(st, ctx);
    if (st.phase === 'result') return ctx.now >= st.phaseAt + RESULT_MS ? setSail(st, ctx) : null;
    return null;
  },
  /** 명령을 해냈거나 나팔을 불었으면(fx 가 늘었으면) 바로 적는다. 나머지는 모아서 */
  lazy: (_a, before, after) => !!before && !!after && before.no === after.no,
  seen: (st) => ({ cockpit: st.used }),
  publicView(st) { const { rng: _r, used: _u, past: _p, rec: _c, ...v } = st; return v; },
  privateView: () => null,
  normalize(raw) {
    const r = (raw ?? {}) as Partial<CockpitState>; const tour = list<Sea>(r.tour).filter((x) => SEAS[x]); const e = r.ev ? { ...r.ev, who: list<string>(r.ev.who), ok: r.ev.ok ?? {} } : null;
    return { game: 'cockpit', s: fixSet(r.s ?? {}), round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, participants: list(r.participants), bots: r.bots ?? 0, seed: r.seed ?? 1, sea: r.sea && SEAS[r.sea] ? r.sea : 'candy', tour: tour.length === LEGS ? tour : TIERS.map((l) => l[0]), decks: r.decks ?? {}, ords: r.ords ?? {}, nxt: r.nxt ?? {}, auto: r.auto ?? {}, doze: r.doze ?? {}, horns: r.horns ?? {}, plot: list(r.plot), evNo: r.evNo ?? 0, ev: e, fx: list(r.fx), no: r.no ?? 0, dist: r.dist ?? 0, run: r.run ?? 0, best: r.best ?? 0, ok: r.ok ?? 0, miss: r.miss ?? 0, legs: list(r.legs), did: Object.fromEntries(Object.entries(r.did ?? {}).map(([k, l]) => [k, STATS.map((_, i) => (l as number[])?.[i] ?? 0)])), past: list(r.past), rec: list(r.rec), rng: r.rng ?? 1, log: r.log ?? [], used: list(r.used) };
  },
};
