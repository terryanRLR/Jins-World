// 🏰 거대 대장 토벌 (오빠가 고름 2026-12-31): 온 가족이 장난감 탱크를 몰고 집채만 한 대장 하나를 같이 쓰러뜨린다.
// 탱크를 몰고 쏘는 것은 쿵쾅 탱크(tank.ts)의 것을 그대로 쓴다. 다른 것은 셋:
//   대장   심판은 「무엇을 · 언제 · 어디서」 한 줄(Act)만 미리 적는다. 자세도 아픈 자리도 폰마다 그것으로 셈한다 (raid/boss.ts · raid/acts.ts).
//   누가 맞았나  사람은 제 폰이, NPC 는 심판이. 대장이 맞은 것은 심판이 셈한다 (포탄 길은 모두 같다).
//   한편   서로 안 아프다. 쓰러지면 식구가 곁에서 일으킨다. 갑옷 세 겹을 다 벗기면 모두가 🔥 를 꾹 눌렀다 놓아 합체 포탄을 쏜다.
import { AHEAD, STEP, cutTrail, growTrail, openTrail, poseAt as trailAt } from './tank/bot';
import { ARMS, ARM_IDS, LOOT_IDS, isArm, roundOf, type ArmId, type Round } from './tank/arms';
import { SINK_MS, nearFree, standZ } from './tank/drive';
import { WET, YARD_R, cellOf, dig, flowTo, packLand, unpackLand, wallCells, wayOf, type Land } from './tank/land';
import { pelletsOf, put, sweep, unpackShot, type Body, type Hit, type Pellet, type Shot } from './tank/shell';
import { HURRY_MS, LAG, READY_MS, addShot, airOf, baseLand, build, grab, isSafe, pidOf, raceNo, readShot, shotNo, takeOver, unpackMe, whereIs, type Crate, type Life, type TankState } from './tank';
import { BOSSES, BOSS_IDS, ballsOf, isBoss, poseAt, rigOf, type Ball, type BossId, type M } from './raid/boss';
import { MOVES, PLAN, RUSH_V, STOMP_MS, rushAt, standAt, touch, wrap, zonesOf, type Act, type ActKind, type Rule, type Zone } from './raid/acts';
import { SUPER_HIT, SUPER_IDS, TASTES, TRAITS, dealNos, dealOf, powerOf, type SuperId, type Taste, type TraitId } from './raid/deal';
import { raidBot, type Yard } from './raid/bot';
import type { Mind } from './tank/bot';
import { freshSeed, type Seen } from './fresh';
import { rngInt, rngNext, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface RaidSettings { boss: 'tour' | BossId; taste: Taste }
export const RAID_DEFAULTS: RaidSettings = { boss: 'tour', taste: 'normal' };
/** 탱크 쪽 셈이 보는 스위치는 늘 이대로다 */
const FIXED = { side: 'robots', mode: 'score', wind: 'off', help: 'on' } as const;
export const MAX_PLAYERS = 8; export const RESULT_MS = 10_000;
/** 이 안에 못 쓰러뜨리면 대장이 돌아간다 */
export const LIMIT_MS = 360_000;
/** 곁에서 일으키는 데 · 혼자 일어나는 데 · 모두 쓰러졌을 때 · 곁이라고 치는 거리 */
export const AID_MS = 2_000; export const ALONE_MS = 9_000; export const ALL_MS = 3_200; export const AID_R = 2.7;
/** 갑옷 한 겹이 벗겨지면 주저앉아 있는 동안 (그동안은 더 아프다) */
export const DAZE_MS = 6_000; export const DAZE_K = 1.6; export const SHIELD_K = 0.25; export const GRAZE_K = 0.45;
/** 마지막 한 방: 다 같이 누르기를 기다리는 끝 · 힘이 모이는 동안 · 놓기를 기다리는 끝 · 날아가서 맞을 때까지 · 그 뒤 */
export const HOLD_MS = 11_000; export const FILL_MS = 1_500; export const LET_MS = 2_600; export const SMASH_MS = 1_150; export const AFTER_MS = 4_600;
export const POD_R = 0.95; export const GIFT_R = 1.35; const LEAD = 1_100;
const POD_LIFE = 26_000; const GIFT_LIFE = 26_000;

export const STATS = ['dmg', 'crack', 'aid', 'gear', 'call', 'tough'] as const; export type Stat = (typeof STATS)[number];
export interface Pod { id: number; x: number; y: number; t: number; hp: number; top: number }
export interface Gift { id: number; k: SuperId; x: number; y: number; t: number }
export interface Call { id: number; k: SuperId; t: number; by: string; done?: boolean }
export interface Fin { /** 시작 */ t: number; on: Record<string, number>; /** 힘이 다 모인 때 */ full: number; off: Record<string, number>; /** 날아가는 때 */ fire: number }
export interface Broke { t: number; by: string; plate: number }

export interface RaidState extends BaseState {
  game: 'raid'; s: RaidSettings & typeof FIXED; yard: true; way: string; n: number; round: number;
  phase: 'wait' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number; endAt: number; participants: string[]; seed: number; side: Record<string, number>;
  arm: Record<string, ArmId>; want: Record<string, ArmId>; set: Record<string, boolean>;
  hp: Record<string, number>; life: Record<string, Life>; dead: Record<string, number>; out: Record<string, number>; seq: Record<string, number>;
  shots: string[]; done: string; land: string; crates: Crate[]; nextCrate: number; crateAt: number; feed: { by: string; to: string; t: number }[];
  at: Record<string, string>; bot: Record<string, string>; mind: Record<string, Mind>; pot: Record<string, number>; struck: Record<string, number[]>; seenT: number; proxy: Record<string, boolean>;
  /** 몇 겹째 (0 ~ 2, 다 벗기면 3) · 이번 겹 조각들의 힘과 처음 힘 */ layer: number; plates: number[]; top: number[]; broke: Broke[];
  acts: Act[]; nextAct: number; combo: number;
  pods: Pod[]; podAt: number; gift: Gift | null; giftAt: number; giftNo: number; calls: Call[];
  /** 모두의 하트 · 처음 하트 · 쓰러진 자리 · 일으키는 중(ms) */ spare: number; spare0: number; fell: Record<string, { x: number; y: number }>; aid: Record<string, number>;
  /** NPC 가 방금 맞은 것들 · 지난 박자 */ bit: Record<string, string>; tickT: number;
  fin: Fin | null; /** 끝이 정해진 때와 결과 */ over: { t: number; won: boolean } | null; secs: number;
  did: Record<string, number[]>; rng: number; log: LogEntry[];
}
export type RaidView = Omit<RaidState, 'rng' | 'mind' | 'struck' | 'crateAt' | 'podAt' | 'giftAt' | 'bit' | 'tickT' | 'nextAct' | 'combo'>;
export type RaidAction =
  | { type: 'at'; p: string } | { type: 'pick'; arm: ArmId; go?: boolean } | { type: 'shot'; s: string }
  | { type: 'hurt'; q: number; id: string; n: number; ms: number } | { type: 'take'; q: number; id: number; ms: number } | { type: 'sink'; q: number; ms: number }
  | { type: 'wall'; x: number; y: number; yaw: number; ms: number } | { type: 'gift'; id: number; ms: number } | { type: 'hold'; on: boolean } | { type: 'let' };

const tk = (st: RaidState): TankState => st as unknown as TankState; const back = (n: TankState): RaidState => n as unknown as RaidState;
const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v); const r2 = (v: number) => Math.round(v * 100) / 100;
export const sizeFor = (players: number): number => (players <= 3 ? 32 : 36);
type Dealt = Pick<RaidState, 'seed' | 's'>;
export const dealFor = (st: Dealt) => dealOf(st.seed, st.s.boss);
export const bossOf = (st: Dealt): BossId => dealFor(st).boss;
export const ruleOf = (st: Pick<RaidState, 'seed' | 's' | 'n'>): Rule => { const t = dealFor(st).trait; return { hurt: TASTES[st.s.taste].hurt * (t === 'hasty' ? 0.8 : 1), twin: t === 'twin', ember: t === 'ember', R: st.n / 2 + 1 }; };
export const living = (st: Pick<RaidState, 'participants' | 'dead'>): string[] => st.participants.filter((x) => st.dead[x] === undefined);
/** 조각 이름표: 겹과 몇째 */
export const plateOf = (st: Dealt, plate: number) => { const d = dealFor(st); return BOSSES[d.boss].layers[Math.floor(plate / 10)]?.from[d.picks[Math.floor(plate / 10)]?.[plate % 10] ?? 0]; };
const FLOOR = 2;
/** 때 t 의 대장: 뼈마다의 자리 */
export function rigFor(st: Dealt & Pick<RaidState, 'acts'>, t: number): M[] { const d = dealFor(st); const at = standAt(st.acts, t); return rigOf(d.boss, poseAt(d.boss, st.acts, t), at, FLOOR, d.size); }
export const ballsFor = (st: Dealt & Pick<RaidState, 'acts'>, t: number): Ball[] => { const d = dealFor(st); return ballsOf(d.boss, rigFor(st, t), d.picks, d.size); };
export const bossR = (st: Dealt): number => { const d = dealFor(st); return BOSSES[d.boss].r * d.size; };
/** 이 겹의 살아 있는 조각인가 */
export const alive = (st: Pick<RaidState, 'layer' | 'plates'>, plate: number): boolean => plate >= 0 && Math.floor(plate / 10) === st.layer && (st.plates[plate % 10] ?? 0) > 0;
export const dazed = (acts: Act[], t: number): boolean => acts.some((a) => (a.k === 'daze' || a.k === 'froze') && t >= a.t && t < a.t + a.d);

/** 포탄이 맞은 것: 어느 조각(또는 태엽)이 얼마나. 갑옷이 아닌 몸이나 이미 벗겨진 데를 맞히면 가장 가까운 조각이 조금 아프다 */
export function strike(st: Pick<RaidState, 'layer' | 'plates' | 'pods' | 'acts'>, balls: Ball[], r: Round, h: Hit, t: number): { plate: number; pod: number; n: number; full: boolean } | null {
  if (h.on[0] === '@') return { plate: -1, pod: Number(h.on.slice(1)), n: r.dmg, full: true };
  const k = (dazed(st.acts, t) ? DAZE_K : 1) * (st.pods.some((p) => p.hp > 0 && t >= p.t) ? SHIELD_K : 1); const hit = h.on[0] === '#' ? balls[Number(h.on.slice(1))] : null; if (hit && alive(st, hit.plate)) return { plate: hit.plate % 10, pod: 0, n: r.dmg * k, full: true };
  let best = -1; let near = 1e9; for (const b of balls) { if (!alive(st, b.plate)) continue; const d = Math.max(0, Math.hypot(b.x - h.x, b.y - h.y, b.z - h.z) - b.r); if (d < near) { near = d; best = b.plate % 10; } }
  if (!hit) for (const p of st.pods) { const d = Math.hypot(p.x - h.x, p.y - h.y) - POD_R; if (p.hp > 0 && d < r.r && d < near) return { plate: -1, pod: p.id, n: r.dmg * 0.75 * (1 - Math.max(0, d) / r.r), full: false }; }
  if (best < 0) return null; if (hit) return { plate: best, pod: 0, n: r.dmg * GRAZE_K * k, full: false }; return near < r.r ? { plate: best, pod: 0, n: r.dmg * 0.75 * (1 - near / r.r) * k, full: false } : null;
}
/** 포탄이 부딪히는 것들: 대장의 몸과 태엽 */
export const solids = (st: Dealt & Pick<RaidState, 'acts' | 'pods'>, balls: Ball[], t: number): Body[] => [...balls.map((b, i): Body => ({ id: `#${i}`, x: b.x, y: b.y, z: b.z, r: b.r })), ...st.pods.filter((p) => p.hp > 0 && t >= p.t).map((p): Body => ({ id: `@${p.id}`, x: p.x, y: p.y, z: FLOOR + 0.9, r: POD_R }))];

/** 대장이 허무는 벽. 이름은 폰이 먼저 허문 것을 심판이 셈했는지 맞춰 보는 데 쓴다 */
export interface Crush { pid: string; t: number; x: number; y: number; z: number; r: Round }
const CRUSH = (dig: number, hard: number): Round => ({ v: 0, dmg: 0, r: dig, dig, deep: 0, hard, n: 1, fan: 0 });
export function crushes(zones: Zone[], t0: number, t1: number): Crush[] {
  const out: Crush[] = []; for (const z of zones) {
    if (!z.dig) continue; const [n, i] = z.id.split('.').map(Number); const pid = (k: number) => 'z' + put(n % 1296, 2) + put((i * 5 + k) % 36, 1);
    if (z.k === 'blast') { if (z.t > t0 && z.t <= t1) out.push({ pid: pid(0), t: z.t, x: z.x, y: z.y, z: 3, r: CRUSH(z.r * 0.85, 1.7) }); }
    else if (z.k === 'rush') { const L = Math.hypot(z.X - z.x, z.Y - z.y); for (let k = 0; k * 1.6 < L; k++) { const t = z.t + ((k * 1.6) / RUSH_V) * 1_000; if (t > t0 && t <= t1 && t <= z.e) { const [x, y] = rushAt(z, t + 120); out.push({ pid: pid(k), t, x, y, z: 3, r: CRUSH(z.w, 3) }); } } }
  } return out;
}
export const zonesFor = (st: Pick<RaidState, 'seed' | 's' | 'n' | 'acts'>): Zone[] => { const o = ruleOf(st); return st.acts.flatMap((a) => zonesOf(a, o)); };

// ═══ 시작 ═══
const free = (st: RaidState): ArmId[] => ARM_IDS.filter((a) => !Object.values(st.want).includes(a));
function begin(st0: RaidState, ctx: Ctx): RaidState {
  const now = ctx.now; const here = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); if (!here.length) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  const mix = shuffle(here, st0.rng); const P = [...mix.items.filter((x) => !x.isNpc), ...mix.items.filter((x) => x.isNpc)].map((x) => x.id).slice(0, MAX_PLAYERS); let rng = mix.state; const seed = freshSeed(ctx.seen?.raid, () => { const r = rngInt(rng, 1, 2_000_000_000); rng = r.state; return r.value; }, (s) => dealNos(s, st0.s.boss), 200);
  const each = <T,>(f: (x: string, i: number) => T) => Object.fromEntries(P.map((x, i) => [x, f(x, i)])) as Record<string, T>; const goAt = now + READY_MS; const d = dealOf(seed, st0.s.boss); const base = { ...st0, way: d.way, n: sizeFor(P.length), seed, yard: true as const }; const land = baseLand(base); const c = base.n / 2;
  const ring = land.spots.map((s) => ({ s, a: Math.atan2(s.y - c, s.x - c) })).sort((a, b) => a.a - b.a).map((x) => x.s); const life = each((_x, i) => { const s = ring[Math.floor((i * ring.length) / P.length)]; return { n: 1, x: s.x, y: s.y, t: 0 }; }); const spare = TASTES[st0.s.taste].spare + (P.length > 4 ? 2 : P.length > 2 || P.length === 1 ? 1 : 0);
  const st: RaidState = {
    ...base, round: 1, phase: 'ready', phaseAt: now, goAt, endAt: goAt + LIMIT_MS, participants: P, side: each(() => 0), arm: {}, want: {}, set: {}, hp: {}, life, dead: {}, out: {}, seq: {}, shots: [], done: '', land: '', crates: [], nextCrate: 1, crateAt: 9_000, feed: [], at: {}, bot: {}, mind: {}, pot: {}, struck: {}, seenT: 0, proxy: {},
    layer: 0, plates: [], top: [], broke: [], acts: [{ n: 1, k: 'enter', t: 0, d: 3_000, w: MOVES.enter.w, x: r2(c), y: r2(c), a: 0, X: r2(c), Y: r2(c), A: 0, l: 1, s: 0, p: [] }], nextAct: 2, combo: 0, pods: [], podAt: d.trait === 'gears' ? 26_000 : 42_000, gift: null, giftAt: d.trait === 'gift' ? 14_000 : 24_000, giftNo: 0, calls: [], spare, spare0: spare, fell: {}, aid: {}, bit: {}, tickT: 0, fin: null, over: null, secs: 0,
    did: each(() => STATS.map(() => 0)), log: pushLog(st0.log, { at: now, kind: 'round', n: 1 }), rng,
  };
  for (const x of P) { if (st0.want[x] && !ctx.seats.find((y) => y.id === x)?.isNpc) { st.want[x] = st0.want[x]; continue; } if (!isAuto(ctx, x)) { st.want[x] = 'can'; continue; } const l = free(st); const f = l.length ? l : ARM_IDS; const r = rngInt(st.rng, 0, f.length - 1); st.rng = r.state; st.want[x] = f[r.value]; }
  st.arm = { ...st.want }; st.hp = each((x) => ARMS[st.arm[x]].hp); return wear(st, 0);
}
/** 이번 겹의 갑옷을 입는다 */
function wear(st: RaidState, layer: number): RaidState { const k = dealFor(st).picks[layer]?.length ?? 0; const all = powerOf(layer, st.participants.length, st.s.taste); const top = Array.from({ length: k }, () => Math.round(all / k)); return { ...st, layer, plates: [...top], top }; }

// ═══ 맞기 · 쓰러지기 · 일어나기 ═══
const add = (st: RaidState, seat: string, k: Stat, n: number): RaidState => { const i = STATS.indexOf(k); const l = st.did[seat] ?? STATS.map(() => 0); return st.participants.includes(seat) ? { ...st, did: { ...st.did, [seat]: l.map((v, j) => (j === i ? Math.round(v + n) : v)) } } : st; };
function knock(st: RaidState, to: string, t: number, ctx: Ctx): RaidState {
  if (st.dead[to] !== undefined || st.fin || st.over) return st; const p = whereIs(tk(st), to, t); const at = Math.round(t); return { ...st, hp: { ...st.hp, [to]: 0 }, dead: { ...st.dead, [to]: at }, fell: { ...st.fell, [to]: { x: r2(p.x), y: r2(p.y) } }, aid: { ...st.aid, [to]: 0 }, feed: [...st.feed, { by: '', to, t: at }].slice(-5), log: pushLog(st.log, { at: ctx.now, kind: 'rddown', seats: [to] }, 14) };
}
function hurt(st: RaidState, to: string, n0: number, t: number, ctx: Ctx): RaidState { if (st.dead[to] !== undefined || n0 <= 0 || st.fin || st.over) return st; const hp = st.hp[to] ?? 0; const n = Math.min(hp, Math.round(n0)); const o = add({ ...st, hp: { ...st.hp, [to]: hp - n } }, to, 'tough', n); return o.hp[to] <= 0 ? knock(o, to, t, ctx) : o; }
function rise(st: RaidState, seat: string, T: number, part: number): RaidState {
  const w = unpackLand(st.land, baseLand(st)); const p = st.fell[seat] ?? { x: st.n / 2, y: 4 }; const b = standAt(st.acts, T + 300); const R = bossR(st) + 0.6; let q = nearFree(w, p.x, p.y) ?? p; if (Math.hypot(q.x - b.x, q.y - b.y) < R) { const a = Math.atan2(q.y - b.y, q.x - b.x); q = nearFree(w, b.x + Math.cos(a) * (R + 1), b.y + Math.sin(a) * (R + 1)) ?? q; }
  const arm = st.want[seat] ?? st.arm[seat]; const cut = <V,>(o: Record<string, V>): Record<string, V> => { const { [seat]: _x, ...rest } = o; return rest; }; const t = Math.ceil((T + 200) / STEP) * STEP;
  return { ...st, dead: cut(st.dead), fell: cut(st.fell), aid: cut(st.aid), bot: cut(st.bot), mind: cut(st.mind), arm: { ...st.arm, [seat]: arm }, hp: { ...st.hp, [seat]: Math.round(ARMS[arm].hp * part) }, life: { ...st.life, [seat]: { n: st.life[seat].n + 1, x: r2(q.x), y: r2(q.y), t } } };
}

// ═══ 갑옷 ═══
/** 하던 짓을 멈추고 다른 짓을 한다 */
function stopFor(st: RaidState, T: number, k: ActKind, d: number): RaidState {
  const t = Math.round(T + 350); const acts = st.acts.filter((a) => a.t < t).map((a) => (a.t + a.d > t ? { ...a, d: t - a.t, d0: a.d0 ?? a.d, cut: true } : a)); const p = standAt(acts, t); const at = { x: r2(p.x), y: r2(p.y), a: r2(p.a), X: r2(p.x), Y: r2(p.y), A: r2(p.a) }; return { ...st, acts: [...acts, { n: st.nextAct, k, t, d, w: 0, ...at, l: 1, s: 0, p: [] }].slice(-7), nextAct: st.nextAct + 1, combo: 0 };
}
function crack(st0: RaidState, i: number, n0: number, by: string, t: number, T: number, ctx: Ctx): RaidState {
  let st = st0; const hp = st.plates[i] ?? 0; if (hp <= 0 || st.fin || st.over || n0 <= 0) return st; const n = Math.min(hp, Math.round(n0)); st = add({ ...st, plates: st.plates.map((v, k) => (k === i ? v - n : v)) }, by, 'dmg', n); if (st.plates[i] > 0) return st;
  st = add({ ...st, broke: [...st.broke, { t: Math.round(t), by, plate: st.layer * 10 + i }].slice(-4) }, by, 'crack', 1); if (st.plates.some((v) => v > 0)) return st;
  st = { ...st, pods: [], podAt: Math.max(st.podAt, T + 16_000), log: pushLog(st.log, { at: ctx.now, kind: 'rdlayer', n: st.layer + 1, ...(by ? { seats: [by] } : {}) }, 14) };
  if (st.layer >= 2) { let o: RaidState = { ...stopFor(st, T, 'kneel', 90_000), layer: 3, plates: [], top: [], gift: null, fin: { t: Math.round(T + 700), on: {}, full: 0, off: {}, fire: 0 } }; for (const x of o.participants) if (o.dead[x] !== undefined) o = rise(o, x, T, 0.6); return o; }
  // 숨을 벽이 다시 솟는다 (탱크가 서 있는 칸은 빼고)
  const base = baseLand(st); const w = unpackLand(st.land, base); const who = st.participants.map((x) => whereIs(tk(st), x, T)); const c = st.n / 2; for (let k = 0; k < w.b.length; k++) { const x = (k % st.n) + 0.5; const y = Math.floor(k / st.n) + 0.5; const q = Math.hypot(x - c, y - c); if (base.b[k] > w.b[k] && q > YARD_R && q < YARD_R + 4 && !who.some((p) => Math.abs(p.x - x) < 1.2 && Math.abs(p.y - y) < 1.2)) { w.b[k] = base.b[k]; w.g[k] = base.g[k]; } }
  return wear({ ...stopFor(st, T, 'daze', DAZE_MS), land: packLand(w, base) }, st.layer + 1);
}

// ═══ 셈하기 ═══ 심판은 LAG 만큼 늦게: 늦게 온 포탄을 기다린다
interface Flying { s: Shot; i: number; pid: string; q: Pellet; h: Hit | null }
function settle(st0: RaidState, S: number, T: number, ctx: Ctx): RaidState {
  if (S <= st0.seenT) return st0; let st = st0; const from = st0.seenT; const base = baseLand(st); const w = unpackLand(st.land, base); const done = new Set(st.done.match(/.{4}/g) ?? []); const zones = zonesFor(st); let dug = false;
  // 대장이 허문 벽
  for (const c of crushes(zones, from, S)) { done.add(c.pid); if (dig(w, base.m, c.x, c.y, c.z, c.r.dig, c.r.deep, c.r.hard)) dug = true; }
  // NPC 가 맞았나
  if (!st.fin && !st.over) for (const x of st.participants) {
    const tr = openTrail(st.bot[x]); if (!tr || st.dead[x] !== undefined) continue; let seen = (st.bit[x] ?? '').split(' '); const l = st.life[x]; for (let t = Math.max(from, l.t); t < S; t += 100) { const e = Math.min(S, t + 100); const near = zones.filter((z) => z.n && z.t <= e && z.e >= t - 50); if (!near.length) continue; const p = trailAt(tr, e); for (const z of near) { const id = touch(z, t, e, p.x, p.y, !!p.air, w); if (!id || seen.includes(id)) continue; seen = [...seen, id].slice(-12); if (!isSafe(st, x, e) && !(st.pot[x] > e && e > st.pot[x] - 3_100)) st = hurt(st, x, z.n, e, ctx); } if (st.dead[x] !== undefined) break; } if (st.participants.includes(x)) st = { ...st, bit: { ...st.bit, [x]: seen.filter(Boolean).join(' ') } };
  }
  // 불러낸 로망
  for (const c of st.calls) if (!c.done && c.t + SUPER_HIT <= S) { st = { ...st, calls: st.calls.map((v) => (v.id === c.id ? { ...v, done: true } : v)) }; if (st.fin || st.over || st.layer > 2) continue; const all = powerOf(st.layer, st.participants.length, st.s.taste) * (c.k === 'ice' ? 0.09 : 0.15); const live = st.plates.flatMap((v, i) => (v > 0 ? [i] : [])); const L = st.layer; st = { ...st, pods: st.pods.map((p) => ({ ...p, hp: c.k === 'ice' ? p.hp : 0 })) }; for (const i of live) if (st.layer === L) st = crack(st, i, all / live.length, c.by, S, T, ctx); if (c.k === 'ice' && st.layer === L) st = stopFor(st, T, 'froze', 3_600); }
  // 포탄
  const list: Flying[] = []; for (const v of st.shots) { const o = readShot(st, v); if (!o) continue; pelletsOf(o.s, airOf(tk(st), o.s.t)).forEach((q, p) => { const pid = pidOf(o.i, o.s.no, p); if (!done.has(pid)) list.push({ s: o.s, i: o.i, pid, q, h: null }); }); }
  if (list.length) {
    const grid = new Map<number, { b: Ball[]; s: Body[] }>(); let hush = st.acts; const at = (t: number) => { const k = Math.round(t / 16); let v = grid.get(k); if (!v) { const b = st.layer > 2 && !st.fin ? [] : ballsFor(st, k * 16); v = { b, s: solids(st, b, k * 16) }; grid.set(k, v); } return v; };
    const fly = (f: Flying) => { f.h = sweep(w, f.q, 0, Math.max(0, (S - f.s.t) / 1000), (s) => at(f.s.t + s * 1000).s, f.s.by); }; list.forEach(fly);
    for (let guard = 0; guard < 90; guard++) {
      let f: Flying | null = null; for (const x of list) if (x.h && (!f || x.s.t + x.h.s * 1000 < f.s.t + f.h!.s * 1000)) f = x; if (!f) break; const h = f.h!; const t = f.s.t + h.s * 1000; list.splice(list.indexOf(f), 1); done.add(f.pid); const r = roundOf(f.s.arm, f.s.k); const hit = strike(st, at(t).b, r, h, t);
      if (hit && hit.pod) { const p = st.pods.find((x) => x.id === hit.pod); if (p && p.hp > 0) { const hp = Math.max(0, Math.round(p.hp - hit.n)); st = { ...st, pods: st.pods.map((x) => (x.id === p.id ? { ...x, hp } : x)) }; if (!hp) { st = add(st, f.s.by, 'gear', 1); grid.clear(); } } } else if (hit) st = crack(st, hit.plate, hit.n, f.s.by, t, T, ctx);
      if (hush !== st.acts) { hush = st.acts; grid.clear(); list.forEach(fly); }
      if (h.on === '' && dig(w, base.m, h.x, h.y, h.z, r.dig, r.deep, r.hard)) { dug = true; list.forEach(fly); }
    }
  }
  const shots = st.shots.filter((v) => { const o = readShot(st, v); return !!o && (S - o.s.t < 1_600 || list.some((f) => f.i === o.i && f.s.no === o.s.no && S - f.s.t < 8_000)); });
  // 겹이 벗겨지며 다시 솟은 벽(st.land)은 그대로 두고, 이번에 허문 것을 얹는다
  let land = st.land; if (dug) { if (st.land === st0.land) land = packLand(w, base); else { const g = unpackLand(st.land, base); const was = unpackLand(st0.land, base); for (let i = 0; i < g.b.length; i++) if (w.g[i] !== was.g[i] || w.b[i] !== was.b[i]) { g.g[i] = Math.min(g.g[i], w.g[i]); if (g.b[i] === was.b[i]) g.b[i] = w.b[i]; } land = packLand(g, base); } }
  return { ...st, shots, done: [...done].slice(-60).join(''), land, seenT: S };
}

// ═══ 대장의 생각 ═══
function think(st0: RaidState, T: number, ctx: Ctx): RaidState {
  let st = st0; const d = dealFor(st); const taste = TASTES[st.s.taste]; const n = st.participants.length; void ctx;
  for (let guard = 0; guard < 4; guard++) {
    const last = st.acts[st.acts.length - 1]; const end = last ? last.t + last.d : 0; if (end > T + LEAD) break; let rng = st.rng; const num1 = () => { const r = rngNext(rng); rng = r.state; return r.value; }; const sgn = () => (num1() < 0.5 ? -1 : 1);
    const L = Math.min(2, st.layer); const l = L + 1; const at = standAt(st.acts, end); const c = st.n / 2; const lim = c - 6; const pace = d.trait === 'hasty' ? 0.55 : d.trait === 'huge' ? 1.1 : 1; const quiet = ['walk', 'enter', 'daze', 'froze'].includes(last?.k ?? ''); const gap = st.combo > 0 ? 150 : quiet ? 250 : Math.round((1_000 - L * 220) * taste.rest * pace); const t = Math.round(Math.max(end + gap, T + 250));
    const folk = living(st).map((x) => whereIs(tk(st), x, T)); const foe = folk.length ? folk[Math.floor(num1() * folk.length)] : { x: c + 5, y: c, vx: 0, vy: 0 }; const lead = Math.min(1.5, (t - T) / 1_000 + 0.4); const spot = (f: { x: number; y: number; vx: number; vy: number }, k = lead): [number, number] => [Math.max(2, Math.min(st.n - 2, f.x + f.vx * k * 0.7)), Math.max(2, Math.min(st.n - 2, f.y + f.vy * k * 0.7))];
    const [fx, fy] = spot(foe); const D = Math.hypot(fx - at.x, fy - at.y); const ang = Math.atan2(fy - at.y, fx - at.x); const off = Math.hypot(at.x - c, at.y - c);
    const make = (k: ActKind, o: Partial<Act> & { d: number }): Act => { const w = o.w ?? Math.round(MOVES[k].w * (L === 2 ? 0.92 : 1)); const v: Act = { n: st.nextAct, k, t, w, x: r2(at.x), y: r2(at.y), a: r2(at.a), X: r2(at.x), Y: r2(at.y), A: r2(ang), l, s: Math.floor(num1() * 30_000), p: [], ...o }; return { ...v, d: Math.round(v.d), p: v.p.map(r2) }; };
    const seen = st.acts.filter((a) => MOVES[a.k].w > 1_000 || a.k === 'whirl' || a.k === 'bombs').map((a) => a.k); const was = seen[seen.length - 1]; const list = PLAN[d.boss][L]; let act: Act; let combo = 0;
    // 가운데서 너무 멀거나 노리는 사람이 멀면 먼저 걸어간다
    if (!quiet && st.combo === 0 && (off > 5.5 || (D > 13 && num1() < 0.7))) { const to = off > 5.5 ? { x: c + (at.x - c) * 0.3, y: c + (at.y - c) * 0.3 } : { x: at.x + Math.cos(ang) * 3.4, y: at.y + Math.sin(ang) * 3.4 }; const len = Math.hypot(to.x - at.x, to.y - at.y); act = make('walk', { d: Math.max(700, Math.min(2_100, (len / 2.7) * 1_000)), X: r2(to.x), Y: r2(to.y), A: r2(Math.atan2(to.y - at.y, to.x - at.x)), w: 0 }); }
    else {
      const pool = list.filter((k) => k !== was || (k === 'rush' && st.combo > 0)); let v = num1() * pool.reduce((a, k) => a + 1 / (1.4 + list.indexOf(k)), 0); let k: ActKind = st.combo > 0 ? was ?? pool[0] : pool[pool.length - 1]; if (st.combo === 0) for (const q of pool) { v -= 1 / (1.4 + list.indexOf(q)); if (v <= 0) { k = q; break; } } const w = Math.round(MOVES[k].w * (L === 2 ? 0.92 : 1));
      const some = (m: number): number[] => { const p: number[] = []; const hot = [...folk].sort(() => num1() - 0.5); for (let i = 0; i < m; i++) { const f = i % 2 === 0 || i < hot.length ? hot[Math.floor(i / (hot.length > m ? 1 : 1)) % Math.max(1, hot.length)] : undefined; if (f && i < hot.length) p.push(...spot(f, 1.4)); else { const a = num1() * Math.PI * 2; const r = 3.5 + num1() * (c - 6.5); p.push(c + Math.cos(a) * r, c + Math.sin(a) * r); } } return p; };
      if (k === 'slam') { const r = Math.max(3.4, Math.min(d.boss === 'robo' ? 12 : 7.2, D)); act = make(k, { d: w + 1_500, p: [at.x + Math.cos(ang) * r, at.y + Math.sin(ang) * r] }); }
      else if (k === 'stomp') act = make(k, { d: w + STOMP_MS * l + 600 });
      else if (k === 'beam') { const s = sgn(); act = make(k, { d: w + 2_700 + 800, p: [ang - s * 1.05, ang + s * (1.05 + L * 0.35)] }); }
      else if (k === 'breath') { const s = sgn(); const b = 0.45 + L * 0.2; act = make(k, { d: w + 2_300 + 800, p: [ang - s * b, ang + s * b] }); }
      else if (k === 'bombs') { const m = Math.min(10, 2 + l + Math.ceil(n * 0.75)); act = make(k, { d: w + 750 + m * 170 + 700, p: some(m) }); }
      else if (k === 'rain') { const m = Math.min(12, 4 + 4 * L); act = make(k, { d: w + 1_000 + (m / 4) * 1_150 + 500, p: some(m) }); }
      else if (k === 'rush') {
        let len = Math.min(D + 4.5, 17); const inside = (q: number) => Math.hypot(at.x + Math.cos(ang) * q - c, at.y + Math.sin(ang) * q - c) < lim; while (len > 5 && !inside(len)) len -= 0.5; let a = ang; if (len < 6) { a = Math.atan2(c - at.y, c - at.x) + (num1() - 0.5) * 0.5; len = Math.min(off + lim * 0.75, 15); if (off < 1) len = lim * 0.8; }
        const w1 = st.combo > 0 ? 900 : w; act = make(k, { w: w1, d: w1 + (len / RUSH_V) * 1_000 + 800, X: r2(at.x + Math.cos(a) * len), Y: r2(at.y + Math.sin(a) * len), A: r2(a) }); combo = st.combo > 0 ? st.combo - 1 : d.boss === 'fort' && L > 0 ? L : 0;
      } else if (k === 'spin') act = make(k, { l: Math.min(2, l), d: w + (l > 1 ? 1_800 : 900) + 700 });
      else if (k === 'legs') act = make(k, { d: w + 1_000 * l + 500, p: [ang + (num1() - 0.5) * 0.3], A: r2(ang) });
      else if (k === 'whirl') act = make(k, { d: 4_300 + 250 * l });
      else act = make('quake', { d: w + (l > 1 ? 3 : 2) * 1_100 + 200, p: [ang] });
    }
    st = { ...st, rng, acts: [...st.acts, act].slice(-7), nextAct: st.nextAct + 1, combo };
  } return st;
}

/** 다닐 수 있는 빈자리 하나 (가운데에서 near ~ far 칸) */
function place(st: RaidState, w: Land, near: number, far: number, apart: { x: number; y: number }[], gap: number): { x: number; y: number; rng: number } | null {
  let rng = st.rng; const base = baseLand(st); const reach = flowTo(w, cellOf(w, base.spots[0].x, base.spots[0].y)); const c = st.n / 2; for (let i = 0; i < 40; i++) { const a = rngNext(rng); const b = rngNext(a.state); rng = b.state; const r = near + b.value * (far - near); const x = Math.floor(c + Math.cos(a.value * Math.PI * 2) * r) + 0.5; const y = Math.floor(c + Math.sin(a.value * Math.PI * 2) * r) + 0.5; if (x < 2 || y < 2 || x > st.n - 2 || y > st.n - 2 || reach[cellOf(w, x, y)] < 0 || apart.some((q) => Math.hypot(q.x - x, q.y - y) < gap)) continue; return { x, y, rng }; } return null;
}
/** 떨어지는 것들: 상자 · 로망 상자 · 태엽 */
function drops(st0: RaidState, T: number): RaidState {
  let st = st0; const d = dealFor(st); const n = st.participants.length; const w = unpackLand(st.land, baseLand(st)); const far = st.n / 2 - 3;
  if (T >= st.crateAt) { const r = rngInt(st.rng, 7_000, 11_000); st = { ...st, rng: r.state, crateAt: Math.round(T) + r.value, crates: st.crates.filter((c) => T - c.t < 45_000) }; if (st.crates.length < Math.min(6, 2 + Math.floor(n / 2))) { const p = place(st, w, YARD_R - 2, far, st.crates, 4); if (p) { const k = rngInt(p.rng, 0, 9); st = { ...st, rng: k.state, nextCrate: st.nextCrate + 1, crates: [...st.crates, { id: st.nextCrate, k: LOOT_IDS[k.value < 6 ? 0 : k.value < 8 ? 1 : 2], x: p.x, y: p.y, t: Math.round(T) }] }; } } }
  if (st.gift && T - st.gift.t > GIFT_LIFE) st = { ...st, gift: null }; if (!st.gift && T >= st.giftAt) { const p = place(st, w, YARD_R - 2, far, st.crates, 2); if (p) st = { ...st, rng: p.rng, gift: { id: st.giftNo + 1, k: d.supers[st.giftNo % d.supers.length], x: p.x, y: p.y, t: Math.round(T) }, giftNo: st.giftNo + 1, giftAt: Math.round(T) + (d.trait === 'gift' ? 20_000 : 40_000) }; }
  const left = st.pods.filter((p) => p.hp > 0 && T - p.t < POD_LIFE); if (left.length !== st.pods.length) st = { ...st, pods: left, ...(left.length ? {} : { podAt: Math.round(T) + (d.trait === 'gears' ? 20_000 : 44_000) }) };
  if (!st.pods.length && T >= st.podAt && !dazed(st.acts, T)) { const k = Math.max(2, Math.min(4, 1 + Math.ceil(n / 2))); const pods: Pod[] = []; for (let i = 0; i < k; i++) { const p = place(st, w, YARD_R - 0.5, far, pods, 7); if (!p) continue; st = { ...st, rng: p.rng }; const hp = Math.round((38 + 9 * n) * Math.sqrt(TASTES[st.s.taste].hp)); pods.push({ id: st.nextCrate + i, x: p.x, y: p.y, t: Math.round(T) + 900, hp, top: hp }); } st = { ...st, pods, nextCrate: st.nextCrate + k }; }
  return st;
}
const open = (st: RaidState, seat: string, id: number, T: number): RaidState => { const g = st.gift; if (!g || g.id !== id || st.fin || st.over) return st; return add({ ...st, gift: null, calls: [...st.calls, { id: g.id, k: g.k, t: Math.round(T + 350), by: seat }].slice(-3) }, seat, 'call', 1); };

// ═══ 한 박자 ═══
function play(st0: RaidState, ctx: Ctx): RaidState {
  const now = ctx.now; const T = now - st0.goAt; const dt = Math.max(0, Math.min(1_500, T - st0.tickT)); let st: RaidState = { ...settle(st0, T - LAG, T, ctx), tickT: T };
  if (st.over) { if (T >= st.over.t) return finish(st, ctx); return bots(st, T, ctx); }
  st = joinIn(st, T, ctx);
  if (st.fin) return bots(lastBlow(st, T, ctx), T, ctx);
  if (T >= LIMIT_MS) return { ...stopFor(st, T, 'roar', 3_000), over: { t: T + 3_200, won: false } };
  // 일으키기: 곁에 선 식구가 많을수록 빨리. 아무도 안 오면 모두의 하트 하나로 스스로 일어난다
  const up = living(st); for (const x of st.participants) {
    if (st.dead[x] === undefined) continue; const f = st.fell[x]; const near = up.filter((y) => { const p = whereIs(tk(st), y, T); return st.dead[y] === undefined && Math.hypot(p.x - f.x, p.y - f.y) < AID_R; }); const v = near.length ? (st.aid[x] ?? 0) + dt * (0.7 + 0.3 * near.length) : Math.max(0, (st.aid[x] ?? 0) - dt * 0.5);
    if (v >= AID_MS) { st = rise(st, x, T, 0.6); for (const y of near) st = add(st, y, 'aid', 1); st = { ...st, log: pushLog(st.log, { at: now, kind: 'rdaid', seats: [near[0], x] }, 14) }; continue; } st = { ...st, aid: { ...st.aid, [x]: Math.round(v) } };
    if (st.spare > 0 && T >= st.dead[x] + (up.length ? ALONE_MS : ALL_MS)) st = { ...rise(st, x, T, 0.75), spare: st.spare - 1 };
  }
  if (!living(st).length && st.spare <= 0) return { ...stopFor(st, T, 'roar', 3_000), over: { t: T + 3_200, won: false } };
  return bots(drops(think(st, T, ctx), T), T, ctx);
}
/** 늦게 온 식구도 바로 끼워 준다 */
function joinIn(st0: RaidState, T: number, ctx: Ctx): RaidState {
  let st = st0; for (const s of ctx.seats) { if (s.role !== 'player' || isSittingOut(s) || st.participants.includes(s.id) || st.participants.length >= MAX_PLAYERS || (needsProxy(s) && !s.isNpc)) continue; const x = s.id; const spots = baseLand(st).spots; const p = spots[(st.participants.length * 3) % spots.length]; const arm = st.want[x] ?? 'can'; st = { ...st, participants: [...st.participants, x], side: { ...st.side, [x]: 0 }, arm: { ...st.arm, [x]: arm }, want: { ...st.want, [x]: arm }, hp: { ...st.hp, [x]: ARMS[arm].hp }, life: { ...st.life, [x]: { n: 1, x: p.x, y: p.y, t: Math.ceil((T + 600) / STEP) * STEP } }, did: { ...st.did, [x]: STATS.map(() => 0) }, log: pushLog(st.log, { at: ctx.now, kind: 'rdjoin', seats: [x] }, 14) }; } return st;
}
/** 마지막 한 방: 다 같이 누르고, 다 같이 놓는다. 안 누르는 사람이 있어도 조금 기다렸다 간다 */
function lastBlow(st: RaidState, T: number, ctx: Ctx): RaidState {
  let f = st.fin!; const P = st.participants; const auto = P.filter((x) => isAuto(ctx, x));
  if (!f.full) { const on = { ...f.on }; auto.forEach((x, i) => { if (on[x] === undefined && T >= f.t + 900 + i * 260) on[x] = Math.round(T); }); f = { ...f, on }; if ((T >= f.t + 1_600 && P.every((x) => on[x] !== undefined)) || T >= f.t + HOLD_MS) f = { ...f, full: Math.round(T + FILL_MS) }; }
  else if (!f.fire) { const off = { ...f.off }; auto.forEach((x, i) => { if (off[x] === undefined && T >= f.full + 250 + i * 120) off[x] = Math.round(T); }); f = { ...f, off }; if (T >= f.full && (P.every((x) => off[x] !== undefined) || T >= f.full + LET_MS)) f = { ...f, fire: Math.round(T + 350) }; }
  else if (T >= f.fire + SMASH_MS && !st.over) return { ...st, fin: f, over: { t: f.fire + SMASH_MS + AFTER_MS, won: true }, secs: Math.round(T / 1_000) };
  return { ...st, fin: f };
}
function bots(st0: RaidState, T: number, ctx: Ctx): RaidState {
  let st = st0; for (const x of living(st)) if (!st.mind[x] && isAuto(ctx, x) && T >= st.life[x].t) { const human = ctx.seats.find((y) => y.id === x && !y.isNpc); st = back(takeOver(tk(st), x, T)); if (human && !st.proxy[x]) st = { ...st, proxy: { ...st.proxy, [x]: true }, log: pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: [x] }, 14) }; }
  const auto = living(st).filter((x) => st.mind[x]); if (!auto.length) return st; let w: Land = unpackLand(st.land, baseLand(st)); const zones = st.fin || st.over ? [] : zonesFor(st); const spots = Object.fromEntries(st.participants.map((x) => [x, st.fell[x] ? { ...st.fell[x], vx: 0, vy: 0 } : whereIs(tk(st), x, T)])); const down = st.participants.filter((x) => st.dead[x] !== undefined); const memo = new Map<number, Ball[]>(); const balls = (t: number) => { const k = Math.round(t / 100); let v = memo.get(k); if (!v) { v = ballsFor(st, k * 100); memo.set(k, v); } return v; }; const R = bossR(st);
  // 쓰러진 식구마다 가장 가까운 NPC 하나가 간다
  const help: Record<string, { x: number; y: number }[]> = {}; for (const f of down) { const p = spots[f]; const who = auto.filter((x) => !help[x]).sort((a, b) => Math.hypot(spots[a].x - p.x, spots[a].y - p.y) - Math.hypot(spots[b].x - p.x, spots[b].y - p.y))[0]; if (who && T - st.dead[f] > 700) help[who] = [p]; }
  for (const x of auto) {
    const deeds: Parameters<typeof raidBot>[3] = { shots: [], walls: [], took: [], pots: [] }; const m0 = st.mind[x]; const until = Math.floor((T + AHEAD) / STEP) * STEP; const m = until - m0.t > 4_000 ? { ...m0, t: Math.floor((until - 1_000) / 200) * 200 } : m0;
    const sc: Yard = { w, arm: st.arm[x], level: levelOf(ctx, x), hp: st.hp[x], air: airOf(tk(st), T), seed: st.seed + st.participants.indexOf(x) * 977, boss: (t) => standAt(st.acts, t), bossR: R, zones, pals: living(st).filter((y) => y !== x).map((y) => spots[y]), fallen: help[x] ?? [], loot: st.crates.filter((c) => T > c.t + 900), gift: st.gift && T > st.gift.t + 900 ? st.gift : null, open: 3_400, quiet: !!st.fin || !!st.over,
      marks: (t) => { const pods = st.pods.filter((p) => p.hp > 0 && t >= p.t); return pods.length ? pods.map((p) => ({ x: p.x, y: p.y, z: FLOOR + 0.9 })) : balls(t).filter((b) => alive(st, b.plate)); } };
    const r = raidBot(m, sc, until, deeds); st = { ...st, mind: { ...st.mind, [x]: r.m }, bot: { ...st.bot, [x]: growTrail(st.bot[x], r.points, r.m.t) } };
    for (const s of deeds.shots) st = back(addShot(tk(st), x, { ...s, by: x, no: shotNo(s.t) })); for (const c of deeds.walls) { st = back(build(tk(st), c, T)); w = unpackLand(st.land, baseLand(st)); } for (const c of deeds.took) st = back(grab(tk(st), x, c.id)); if (deeds.pots.length) st = { ...st, pot: { ...st.pot, [x]: deeds.pots[deeds.pots.length - 1] } }; if (deeds.gift && st.gift) st = open(st, x, st.gift.id, deeds.gift);
    if (r.m.wet >= SINK_MS) st = knock(st, x, Math.min(r.m.t, T + 300), ctx);
  } return st;
}
function finish(st: RaidState, ctx: Ctx): RaidState { const T = ctx.now - st.goAt; const o: RaidState = { ...st, phase: 'result', phaseAt: ctx.now, secs: st.secs || Math.round(Math.min(T, LIMIT_MS) / 1_000), shots: [], bot: {}, mind: {}, struck: {}, crates: [], pods: [], gift: null }; return { ...o, log: pushLog(o.log, { at: ctx.now, kind: 'rdend', seats: st.participants, n: starsOf(o) }) }; }
/** 별: 하트를 반 넘게 남기고 쓰러뜨리면 셋, 쓰러뜨리면 둘, 갑옷을 두 겹 벗겼으면 하나 */
export const starsOf = (st: Pick<RaidState, 'over' | 'spare' | 'spare0' | 'layer'>): number => (st.over?.won ? (st.spare * 2 >= st.spare0 ? 3 : 2) : st.layer >= 2 ? 1 : 0);
export const PRAISE: Record<Stat, { emoji: string; title: string; unit: string }> = {
  dmg: { emoji: '🎯', title: '대장 사냥꾼', unit: '만큼 때림' }, crack: { emoji: '🔨', title: '갑옷 벗기기 달인', unit: '조각 벗김' }, aid: { emoji: '🤝', title: '식구 구조대', unit: '번 일으킴' }, gear: { emoji: '⚙️', title: '태엽 해결사', unit: '개 부숨' }, call: { emoji: '🐲', title: '로망 담당', unit: '번 불러냄' }, tough: { emoji: '🛡️', title: '온몸으로 막은 방패', unit: '만큼 견딤' },
};
/** 한 사람에 하나씩: 저마다 가장 많이 한 일 */
export function praiseOf(did: Record<string, number[]>, seats: string[]): Record<string, { stat: Stat; n: number }> {
  const out: Record<string, { stat: Stat; n: number }> = {}; const W = [1.1, 0.95, 1, 0.8, 0.85, 0.5]; const total = STATS.map((_, k) => Math.max(1, seats.reduce((s, x) => s + (did[x]?.[k] ?? 0), 0))); const rest = new Set(seats); const used = new Set<number>();
  while (rest.size) { let b = { x: [...rest][0], k: 0, v: -1 }; for (const x of rest) STATS.forEach((_, k) => { const n = did[x]?.[k] ?? 0; if (!n) return; const v = (n / total[k]) * W[k] * (used.has(k) ? 0.3 : 1); if (v > b.v) b = { x, k, v }; }); out[b.x] = { stat: STATS[b.k], n: did[b.x]?.[b.k] ?? 0 }; rest.delete(b.x); used.add(b.k); } return out;
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<RaidSettings>): RaidState['s'] => ({ boss: isBoss(r.boss) ? r.boss : 'tour', taste: r.taste && r.taste in TASTES ? r.taste : 'normal', ...FIXED });
const blank = (now: number, s: RaidState['s'], seed: number): RaidState => ({ game: 'raid', s, yard: true, way: 'sand', n: 32, round: 0, phase: 'wait', phaseAt: now, goAt: 0, endAt: 0, participants: [], seed: 1, side: {}, arm: {}, want: {}, set: {}, hp: {}, life: {}, dead: {}, out: {}, seq: {}, shots: [], done: '', land: '', crates: [], nextCrate: 1, crateAt: 0, feed: [], at: {}, bot: {}, mind: {}, pot: {}, struck: {}, seenT: 0, proxy: {}, layer: 0, plates: [], top: [], broke: [], acts: [], nextAct: 1, combo: 0, pods: [], podAt: 0, gift: null, giftAt: 0, giftNo: 0, calls: [], spare: 0, spare0: 0, fell: {}, aid: {}, bit: {}, tickT: 0, fin: null, over: null, secs: 0, did: {}, rng: seed >>> 0, log: [] });

export const raid: GameRules<RaidState, RaidAction, Partial<RaidSettings>> = {
  id: 'raid',
  title: '거대 대장 토벌',
  rulesVersion: 1,
  defaultSettings: RAID_DEFAULTS,
  settingsSchema: [
    { key: 'taste', label: '세기', help: '순한맛은 덜 아프고 모두의 하트가 많아요', options: opt([['normal', '보통맛'], ['easy', '순한맛'], ['hard', '매운맛']]) },
    { key: 'boss', label: '대장', help: '돌아가며: 할 때마다 다른 대장이 나와요. 갑옷과 버릇, 마당은 늘 달라져요', options: [{ value: 'tour', label: '🎲 돌아가며' }, ...BOSS_IDS.map((b) => ({ value: b, label: `${BOSSES[b].emoji} ${BOSSES[b].name}` }))] },
  ] as SettingDef[],
  init(settings, ctx, seed) { return begin(blank(ctx.now, fixSet(settings ?? {}), seed), ctx); },
  apply(st0, seat, a, ctx) {
    if (!['at', 'pick', 'shot', 'hurt', 'take', 'sink', 'wall', 'gift', 'hold', 'let'].includes(a?.type)) return { error: '모르는 행동이에요' }; if (!st0.participants.includes(seat)) return st0;
    if (a.type === 'pick') {
      if (!isArm(a.arm) || (st0.phase !== 'ready' && st0.phase !== 'play')) return st0; let st: RaidState = { ...st0, want: { ...st0.want, [seat]: a.arm } }; if (st.phase !== 'ready') return st;
      st = { ...st, arm: { ...st.arm, [seat]: a.arm }, hp: { ...st.hp, [seat]: ARMS[a.arm].hp }, set: { ...st.set, [seat]: !!a.go || !!st.set[seat] } }; const all = st.participants.every((x) => st.set[x] || isAuto(ctx, x)); const goAt = Math.min(st.goAt, ctx.now + HURRY_MS); return all && goAt < st.goAt ? { ...st, goAt, endAt: goAt + LIMIT_MS } : st;
    }
    if (st0.phase !== 'play') return st0; const T = ctx.now - st0.goAt; const race = raceNo(st0);
    if (a.type === 'hold') { const f = st0.fin; if (!f || f.full || T < f.t - 1_500) return st0; const { [seat]: _x, ...on } = f.on; return { ...st0, fin: { ...f, on: a.on ? { ...on, [seat]: f.on[seat] ?? Math.round(T) } : on } }; }
    if (a.type === 'let') { const f = st0.fin; return !f || !f.full || f.fire || T < f.full - 400 || f.off[seat] !== undefined ? st0 : { ...st0, fin: { ...f, off: { ...f.off, [seat]: Math.round(T) } } }; }
    if (a.type === 'at') {
      const n = unpackMe(a.p, race); const old = unpackMe(st0.at[seat], race); if (!n || (old && n.t <= old.t) || n.t > T + 3_000 || n.x > st0.n || n.y > st0.n) return st0;
      if (st0.mind[seat]) { const p = whereIs(tk(st0), seat, n.t); if (n.life !== st0.life[seat].n % 36 || Math.abs(p.x - n.x) + Math.abs(p.y - n.y) > 3.5) return st0; } const { [seat]: _b, ...bot } = st0.bot; const { [seat]: _m, ...mind } = st0.mind; const { [seat]: _p, ...proxy } = st0.proxy; return { ...st0, at: { ...st0.at, [seat]: a.p }, bot, mind, proxy };
    }
    if (a.type === 'shot') { const s = unpackShot(a.s, seat); if (!s || s.t > T + 3_000 || s.t < T - 12_000 || s.arm !== st0.arm[seat] || st0.fin || st0.over) return st0; const v = st0.participants.indexOf(seat).toString(36) + a.s; if (st0.shots.some((x) => x[0] === v[0] && Math.abs((readShot(st0, x)?.s.t ?? -1e9) - s.t) < ARMS[s.arm].reload * 0.35)) return st0; return { ...st0, shots: [...st0.shots, v].slice(-40) }; }
    if (a.type === 'gift') return st0.dead[seat] === undefined ? open(st0, seat, Number(a.id), Math.min(T, num(a.ms) ? a.ms : T)) : st0;
    if (a.type === 'wall') { if (st0.arm[seat] !== 'can' || st0.dead[seat] !== undefined || ![a.x, a.y, a.yaw].every(num)) return st0; return back(build(tk(st0), wallCells(unpackLand(st0.land, baseLand(st0)), a.x, a.y, a.yaw), T)); }
    const q = Number(a.q); const ms = Number(a.ms); if (!num(q) || q <= (st0.seq[seat] ?? 0) || !num(ms)) return st0; const st: RaidState = { ...st0, seq: { ...st0.seq, [seat]: q } }; if (st.dead[seat] !== undefined || st.mind[seat]) return st;
    if (a.type === 'take') return back(grab(tk(st), seat, Number(a.id))); if (a.type === 'sink') return knock(st, seat, Math.min(ms, T), ctx); if (!num(a.n)) return st; return hurt(st, seat, Math.max(0, Math.min(90, a.n)), Math.min(ms, T), ctx);
  },
  tick(st, ctx) {
    const now = ctx.now;
    switch (st.phase) {
      case 'wait': { const n = begin(st, ctx); return n.phase === 'wait' ? null : n; }
      case 'ready': return now >= st.goAt ? play({ ...st, phase: 'play', phaseAt: st.goAt }, ctx) : null;
      case 'play': return play(st, ctx);
      case 'result': return now >= st.phaseAt + RESULT_MS ? { ...st, phase: 'final', phaseAt: now, land: '', log: pushLog(st.log, { at: now, kind: 'final' }) } : null;
      default: return null;
    }
  },
  publicView(st) { const { rng: _r, mind: _m, struck: _s, crateAt: _c, podAt: _p, giftAt: _g, bit: _b, tickT: _t, nextAct: _n, combo: _o, ...rest } = st; const T = st.seenT + LAG; return { ...rest, bot: Object.fromEntries(Object.entries(st.bot).map(([k, v]) => [k, cutTrail(v, T - 500)])) }; },
  privateView: () => null,
  lazy: (a, before, after) => ['at', 'shot', 'hurt', 'take', 'sink'].includes(a.type) && !(before && after && Object.keys(before.dead).length !== Object.keys(after.dead).length),
  seen: (st): Seen => (st.round ? { raid: dealNos(st.seed, st.s.boss) } : {}),
  normalize(raw) {
    const r = (raw ?? {}) as Partial<RaidState>; const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, T>); const b = blank(0, fixSet(r.s ?? {}), 0); const o: RaidState = { ...b, ...Object.fromEntries(Object.entries(r).filter(([k, v]) => v !== undefined && v !== null && k in b)), s: b.s } as RaidState;
    return { ...o, way: wayOf(o.way).id, participants: list(r.participants), shots: list(r.shots), crates: list(r.crates), feed: list(r.feed), plates: list(r.plates), top: list(r.top), broke: list(r.broke), pods: list(r.pods), calls: list(r.calls), acts: list<Act>(r.acts).map((a) => ({ ...a, p: list<number>(a.p) })), mind: Object.fromEntries(Object.entries(r.mind ?? {}).map(([k, m]) => [k, { ...m, aim: m.aim ?? null }])), did: Object.fromEntries(Object.entries(r.did ?? {}).map(([k, v]) => [k, list<number>(v)])), fin: r.fin ? { t: r.fin.t, on: r.fin.on ?? {}, full: r.fin.full ?? 0, off: r.fin.off ?? {}, fire: r.fin.fire ?? 0 } : null, struck: {}, log: r.log ?? [] };
  },
};
export { SUPER_IDS, TRAITS, wrap };
export type { TraitId };
