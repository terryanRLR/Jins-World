// 💐 펑펑 꽃밭 (오빠 요청 2026-12-26 「이제 드디어 봄버맨이야」): 장독대 사이 꽃밭에 꽃망울을 심어 펑 터뜨리는 대결.
// 꽃망울이 언제 어디서 터지나는 심은 때로 정해지니 모든 폰이 스스로 셈한다 (bloom/world.ts). 어려운 것은 「누가 맞았나」 하나:
//   그 사람의 폰이 정한다. 내 화면에서 피했으면 피한 것이다. 심판은 그 말을 받아 하트를 하나 빼고, 모든 폰이 심판을 따른다.
//   늦게 알게 된(NOTICE 안에 터진) 꽃망울에는 안 맞는다. NPC 와 자리를 비운 사람은 심판이 정한다.
// 폰끼리 자리를 빨리 나누는 길은 net/live.ts 를 카트와 같이 쓴다 (막혀도 심판이 적는 자리로 된다).
import { planCell, packPlan, think, trimPlan, unpackPlan, botSpeed, type Step } from './bloom/bot';
import { CELLS, H, JAR_ORDER, JAR_STEP, LOOT, LOOT_IDS, W, at, hideLoot, makeField, startOf, xOf, yOf, type Dir, type Loot } from './bloom/field';
import { FUSE, LETHAL, blank, budAt, budCell, budId, copyWorld, count, flameAt, flow, jarTime, kickBud, link, lootAt, put, type Bud, type Env, type World } from './bloom/world';
import { fixHinder, hinderSwitch, type Hinder } from './hinder';
import { unpackLive } from './live';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

/** last = 끝까지 남기, field = 꽃밭 넓히기 */
export interface BloomSettings { mode: 'last' | 'field'; hearts: 1 | 2 | 3; time: 60 | 90 | 120 | 180; speed: BloomSpeed; rounds: 1 | 3 | 5; items: 'on' | 'off'; hinder: Hinder }
export const PACES = { slow: { label: '느긋하게', rate: 0.85 }, normal: { label: '보통', rate: 1 }, fast: { label: '빠르게', rate: 1.2 } } as const;
export type BloomSpeed = keyof typeof PACES;
export const BLOOM_DEFAULTS: BloomSettings = { mode: 'last', hearts: 2, time: 90, speed: 'normal', rounds: 1, items: 'on', hinder: 'on' };
export const MAX_PLAYERS = 8;
export const READY_MS = 5_000; export const RESULT_MS = 10_000;
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** 맞은 뒤 다시 안 맞는 시간 · 꽃밭 넓히기에서 주저앉는 시간 · 그 뒤로 안 맞는 시간 */
export const SAFE_MS = 2_400; export const STUN_MS = 1_300; const STUN_SAFE = 3_000;
/** 심판은 이만큼 늦게 셈한다: 조금 늦게 온 꽃망울도 제때 심은 것으로 치게 */
export const LAG = 350;
/** 한 명만 남은 뒤 끝낼 때까지 (같이 터진 사람의 소식을 기다린다) · 사람이 다 나간 뒤 */
const LAST_MS = 1_100; const NPC_LAST_MS = 6_000;
/** 이 안에 나간 사람은 같이 나간 것 */
const TIE = 260;
const BASE = 3.9; const SHOE = 0.42;

/** s 심을 수 있는 수 · w 꽃잎 길이 · v 꽃신 · k 장화 · h 모자 */
export type Gear = Record<Loot, number>;
export const speedOf = (g: Gear, s: BloomSettings): number => (BASE + SHOE * g.v) * PACES[s.speed].rate;
/** 폰이 보내는 자리: x · y · 보는 쪽 · 빠르기 · 마지막에 심은 칸(+1) · 그 때 · 그 길이 */
export const LIVE_UNITS = [40, 40, 1, 10, 1, 1, 1];
export const raceNo = (st: { seed: number; round: number }): number => (st.seed % 46_655) * 9 + (st.round % 9);

export interface BloomState extends BaseState {
  game: 'bloom';
  s: BloomSettings;
  round: number;
  phase: 'wait' | 'ready' | 'play' | 'result' | 'final';
  phaseAt: number;
  goAt: number;
  endAt: number;
  /** 출발 자리 순서 (꽃 색도 이 번호) */
  participants: string[];
  seed: number;
  w: World;
  gear: Record<string, Gear>;
  hp: Record<string, number>;
  /** 이때까지 안 맞는다 · 이때까지 주저앉아 있다 · 나간 때 (모두 시작부터 ms) */
  safe: Record<string, number>;
  stun: Record<string, number>;
  out: Record<string, number>;
  ko: Record<string, number>;
  /** 마지막으로 맞은 일 (화면에 알린다) */
  hit: { by: string; to: string; at: number; hat?: boolean } | null;
  /** 사람: 마지막으로 온 자리 (packLive) · NPC 와 자리 비운 사람: 걸을 길 */
  at: Record<string, string>;
  bot: Record<string, string>;
  /** NPC 가 맞았는지 여기까지 봤다 */
  eyeT: number;
  order: string[];
  /** 등수 (0 이 1등, 같이 나갔으면 같다) */
  place: Record<string, number>;
  got: Record<string, number>;
  points: Record<string, number>;
  proxy: Record<string, boolean>;
  rng: number;
  log: LogEntry[];
}
export type BloomAction =
  /** 내 자리. 자주 오니 심판이 모아서 쓴다 */
  | { type: 'at'; p: string }
  | { type: 'bud'; c: number; ms: number }
  | { type: 'kick'; id: string; d: Dir; n: number; ms: number }
  | { type: 'take'; c: number; ms: number }
  /** 맞았다. id 는 꽃망울, 장독이면 'jar' */
  | { type: 'hit'; id: string; ms: number };

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
const isNpc = (ctx: Ctx, seat: string): boolean => !!ctx.seats.find((x) => x.id === seat)?.isNpc;
/** 놀이 시간 (ms): 끝까지 남기는 좁아지기 시작하는 때, 꽃밭 넓히기는 끝나는 때 */
export const spanOf = (s: BloomSettings): number => s.time * 1000;
export const envOf = (st: { participants: string[]; s: BloomSettings }): Env => ({ seats: st.participants, close: st.s.mode === 'last' ? spanOf(st.s) : null });
export const living = (st: Pick<BloomState, 'participants' | 'out'>): string[] => st.participants.filter((x) => st.out[x] === undefined);
/** 남의 꽃잎에 맞나. 꽃밭 넓히기에서 방해를 끄면 내 것에만 */
export const hurts = (s: BloomSettings, by: string, me: string): boolean => by === me || s.mode === 'last' || s.hinder === 'on';
/** 심판이 아는 자리 (칸) */
export function spotOfSeat(st: Pick<BloomState, 'at' | 'bot' | 'participants' | 'seed' | 'round'>, seat: string, T: number): number {
  if (st.bot[seat]) return planCell(unpackPlan(st.bot[seat]), T); const l = unpackLive(st.at[seat], raceNo(st), LIVE_UNITS); return l ? at(Math.round(l.p[0]), Math.round(l.p[1])) : startOf(st.participants.indexOf(seat));
}
const newGear = (s: BloomSettings): Gear => (s.items === 'on' ? { s: 1, w: 2, v: 0, k: 0, h: 0 } : { s: 2, w: 3, v: 1, k: 0, h: 0 });

function startRound(st0: BloomState, ctx: Ctx): BloomState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS); if (seats.length < 2) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  const mix = shuffle(seats, st0.rng); const sd = rngInt(mix.state, 1, 2_000_000_000); const seed = sd.value; const goAt = now + READY_MS; const s = st0.s; const grid = makeField(seed, seats.length); const each = <T,>(v: () => T) => Object.fromEntries(mix.items.map((x) => [x, v()])) as Record<string, T>;
  const span = spanOf(s) + (s.mode === 'last' ? JAR_ORDER.length * JAR_STEP + 12_000 : 0);
  return {
    ...st0, round: st0.round + 1, phase: 'ready', phaseAt: now, goAt, endAt: goAt + span, participants: mix.items, seed, w: { grid, loot: hideLoot(seed, grid, s.items === 'on'), buds: [], paint: blank(), jars: 0, t: 0 }, gear: each(() => newGear(s)), hp: each(() => (s.mode === 'last' ? s.hearts : 1)),
    safe: {}, stun: {}, out: {}, ko: {}, hit: null, at: {}, bot: {}, eyeT: 0, order: [], place: {}, got: {}, proxy: {}, rng: sd.state, points: { ...each(() => 0), ...st0.points }, log: pushLog(st0.log, { at: now, kind: 'round', n: st0.round + 1 }),
  };
}

/** 맞았다: 모자가 막거나, 하트가 줄거나, 주저앉는다. by 가 '' 면 장독에 깔렸다 */
function strike(st: BloomState, to: string, by: string, T: number, ctx: Ctx): BloomState {
  if (st.out[to] !== undefined || T < (st.safe[to] ?? -1)) return st; const at = Math.round(T); const jar = by === '';
  if (!jar && st.gear[to].h > 0) return { ...st, gear: { ...st.gear, [to]: { ...st.gear[to], h: 0 } }, safe: { ...st.safe, [to]: at + 1_500 }, hit: { by, to, at, hat: true } };
  if (st.s.mode === 'field') { const n = { ...st, stun: { ...st.stun, [to]: at + STUN_MS }, safe: { ...st.safe, [to]: at + STUN_SAFE }, hit: { by, to, at } }; return by && by !== to ? { ...n, ko: { ...n.ko, [by]: (n.ko[by] ?? 0) + 1 } } : n; }
  const hp = jar ? 0 : Math.max(0, st.hp[to] - 1); let n: BloomState = { ...st, hp: { ...st.hp, [to]: hp }, safe: { ...st.safe, [to]: at + SAFE_MS }, hit: { by, to, at } };
  if (by && by !== to) n = { ...n, ko: { ...n.ko, [by]: (n.ko[by] ?? 0) + 1 } }; if (hp > 0) return n;
  n = { ...n, out: { ...n.out, [to]: at }, log: pushLog(n.log, { at: ctx.now, kind: 'blout', seats: by && by !== to ? [to, by] : [to] }) }; const left = living(n);
  if (left.length <= 1) return { ...n, endAt: Math.min(n.endAt, ctx.now + LAST_MS) }; return left.every((x) => isNpc(ctx, x)) ? { ...n, endAt: Math.min(n.endAt, ctx.now + NPC_LAST_MS) } : n;
}
/** 아이템을 줍는다 */
function grab(st: BloomState, seat: string, c: number, T: number): BloomState { const l = lootAt(st.w, c, T) as Loot | ''; if (!l) return st; const g = st.gear[seat]; return { ...st, w: { ...st.w, loot: put(st.w.loot, c, '.') }, gear: { ...st.gear, [seat]: { ...g, [l]: Math.min(LOOT[l].most, g[l] + 1) } } }; }
/** 세상을 S 까지 흘리고, 심판이 맡은 사람(NPC)이 맞았는지 · 무엇을 주웠는지 본다 */
function advance(st0: BloomState, S: number, ctx: Ctx): BloomState {
  if (S <= st0.w.t && S <= st0.eyeT) return st0; let st: BloomState = { ...st0, w: copyWorld(st0.w) }; const env = envOf(st);
  while (st.eyeT < S) {
    const to = Math.min(S, st.eyeT + 1_000); flow(st.w, to, env);
    for (const seat of st.participants) if (st.bot[seat] && st.out[seat] === undefined) { const plan = unpackPlan(st.bot[seat]); for (let t = st.eyeT; t < to && st.out[seat] === undefined; t += 50) {
      const c = planCell(plan, t); if (jarTime(c, env) <= t) { st = strike(st, seat, '', t, ctx); continue; } if (t >= (st.safe[seat] ?? -1)) { const b = flameAt(st.w, c, t, LETHAL); if (b && hurts(st.s, b.by, seat)) st = strike(st, seat, b.by, t, ctx); } if (st.w.loot[c] !== '.') st = grab(st, seat, c, t);
    } }
    st.eyeT = to;
  }
  return st;
}
const takeOver = (st: BloomState, seat: string, T: number): string => packPlan([{ c: spotOfSeat(st, seat, T), t: Math.round(T) }]);

function play(st0: BloomState, ctx: Ctx): BloomState | null {
  const now = ctx.now; const T = now - st0.goAt; let st = advance(st0, T - LAG, ctx); let moved = st.w.grid !== st0.w.grid || st.w.jars !== st0.w.jars || st.hit !== st0.hit || st.w.loot !== st0.w.loot || st.w.buds.length !== st0.w.buds.length || st.w.buds.some((b, i) => b.x !== st0.w.buds[i].x);
  // 누구를 대신 움직이나: NPC 와 자리를 비운 사람. 돌아온 사람은 제 폰이 자리를 보내오면 넘겨준다 (apply)
  for (const seat of living(st)) if (!st.bot[seat] && isAuto(ctx, seat)) { const human = ctx.seats.find((x) => x.id === seat && !x.isNpc); st = { ...st, bot: { ...st.bot, [seat]: takeOver(st, seat, T) }, ...(human && !st.proxy[seat] ? { proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) } : {}) }; moved = true; }
  const env = envOf(st);
  for (const seat of living(st)) if (st.bot[seat]) {
    let plan: Step[] = unpackPlan(st.bot[seat]); const up = st.stun[seat] ?? 0; if (up > T) { const c = planCell(plan, up - STUN_MS); plan = [{ c, t: Math.round(up - STUN_MS) }, { c, t: Math.round(up) }]; st = { ...st, bot: { ...st.bot, [seat]: packPlan(plan) } }; moved = true; if (up > T + 400) continue; }
    const g = st.gear[seat]; const lv = levelOf(ctx, seat); const r = think({ seat, n: st.participants.indexOf(seat), level: lv, pace: 1000 / (speedOf(g, st.s) * botSpeed(lv)), buds: g.s, reach: g.w, field: st.s.mode === 'field', foes: living(st).filter((x) => x !== seat).map((x) => spotOfSeat(st, x, T)), seed: st.seed }, plan, T, st.w, env);
    st = { ...st, bot: { ...st.bot, [seat]: packPlan(r.plan) }, ...(r.bud ? { w: { ...st.w, buds: [...st.w.buds, r.bud] } } : {}) }; moved = true;
  }
  if (now >= st.endAt + (st.s.mode === 'field' ? LAG + 250 : 0)) return finish(st, ctx); return moved ? st : null;
}
/** 순위: 끝까지 남기는 늦게 나간 차례 (여럿이 남았으면 하트 · 맞힌 수 · 피운 꽃), 꽃밭 넓히기는 꽃이 많은 차례 */
export function rankOf(st: Pick<BloomState, 'participants' | 's' | 'w' | 'out' | 'hp' | 'ko'>): { order: string[]; place: Record<string, number> } {
  const P = st.participants; const field = st.s.mode === 'field'; const n = (x: string) => count(st.w.paint, P.indexOf(x)); const cmp = (a: string, b: string): number => {
    if (field) return n(b) - n(a); const A = st.out[a] ?? Infinity; const B = st.out[b] ?? Infinity; if (A !== B && Math.abs(A - B) > TIE) return B - A; return A === Infinity && B === Infinity ? st.hp[b] - st.hp[a] || (st.ko[b] ?? 0) - (st.ko[a] ?? 0) || n(b) - n(a) : 0;
  };
  const order = [...P].sort((a, b) => cmp(a, b) || P.indexOf(a) - P.indexOf(b)); const place: Record<string, number> = {}; order.forEach((x, i) => { place[x] = i > 0 && cmp(order[i - 1], x) === 0 ? place[order[i - 1]] : i; }); return { order, place };
}
function finish(st0: BloomState, ctx: Ctx): BloomState {
  const now = ctx.now; const st = advance(st0, Math.min(now, st0.endAt) - st0.goAt, ctx); const { order, place } = rankOf(st); const got = Object.fromEntries(order.map((x) => [x, POINTS[place[x]] ?? 1])); const points = { ...st.points }; for (const x of order) points[x] = (points[x] ?? 0) + got[x];
  return { ...st, phase: 'result', phaseAt: now, order, place, got, points, log: pushLog(st.log, { at: now, kind: 'blwin', seats: order.filter((x) => place[x] === 0) }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const isMode = (m: string) => (s: Record<string, unknown>) => (s.mode ?? 'last') === m;
const fixSet = (r: Partial<BloomSettings>): BloomSettings => { const s = { ...BLOOM_DEFAULTS, ...r }; const one = <K extends keyof BloomSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : BLOOM_DEFAULTS[k]); return { mode: one('mode', ['last', 'field']), hearts: one('hearts', [1, 2, 3]), time: one('time', [60, 90, 120, 180]), speed: one('speed', Object.keys(PACES)), rounds: one('rounds', [1, 3, 5]), items: one('items', ['on', 'off']), hinder: fixHinder(s.hinder) } as BloomSettings; };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const bloom: GameRules<BloomState, BloomAction, Partial<BloomSettings>> = {
  id: 'bloom',
  title: '펑펑 꽃밭',
  rulesVersion: 1,
  defaultSettings: BLOOM_DEFAULTS,
  settingsSchema: [
    { key: 'mode', label: '겨루기', help: '끝까지 남기는 하트를 지키는 대결, 꽃밭 넓히기는 내 꽃을 많이 피우는 대결이에요', options: opt([['last', '끝까지 남기'], ['field', '꽃밭 넓히기']]) },
    { key: 'hearts', label: '하트', help: '꽃잎에 맞으면 하나씩 줄어요', options: opt([[2, '2개'], [1, '1개'], [3, '3개']]), showIf: isMode('last') },
    { key: 'time', label: '시간', help: '끝까지 남기는 이때부터 꽃밭이 좁아지고, 꽃밭 넓히기는 이때 끝나요', options: opt([[90, '1분 30초'], [60, '1분'], [120, '2분'], [180, '3분']]) },
    { key: 'speed', label: '걸음 빠르기', help: '모두 똑같이 빨라져요', options: (Object.keys(PACES) as BloomSpeed[]).map((x) => ({ value: x, label: PACES[x].label })) },
    { key: 'rounds', label: '판 수', help: '여러 판이면 점수를 더해서 겨뤄요', options: opt([[1, '1판'], [3, '3판'], [5, '5판']]) },
    { key: 'items', label: '덤불 속 아이템', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch('끄면 남의 꽃잎에 맞아도 안 주저앉아요', isMode('field')),
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s = fixSet(settings ?? {});
    return startRound({ game: 'bloom', s, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 0, w: { grid: blank(), loot: blank(), buds: [], paint: blank(), jars: 0, t: 0 }, gear: {}, hp: {}, safe: {}, stun: {}, out: {}, ko: {}, hit: null, at: {}, bot: {}, eyeT: 0, order: [], place: {}, got: {}, points: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx);
  },

  apply(st0, seat, a, ctx) {
    // 끝난 뒤나 구경하는 폰에서 늦게 온 것은 조용히 버린다
    if (!['at', 'bud', 'kick', 'take', 'hit'].includes(a?.type)) return { error: '모르는 행동이에요' }; if (st0.phase !== 'play' || !st0.participants.includes(seat) || st0.out[seat] !== undefined) return st0;
    const T = ctx.now - st0.goAt;
    if (a.type === 'at') {
      const race = raceNo(st0); const n = unpackLive(a.p, race, LIVE_UNITS); const old = unpackLive(st0.at[seat], race, LIVE_UNITS); if (!n || (old && n.t <= old.t) || n.t > T + 3_000 || n.p[0] < 0 || n.p[1] < 0 || n.p[0] > W - 1 || n.p[1] > H - 1) return st0;
      // 돌아온 폰이 비우기 전의 옛 자리를 보냈다: NPC 가 간 곳에서 이어받을 때까지(bloom/run.ts) 안 받는다
      if (st0.bot[seat]) { const c = spotOfSeat(st0, seat, n.t); if (Math.abs(xOf(c) - n.p[0]) + Math.abs(yOf(c) - n.p[1]) > 2.6) return st0; } const { [seat]: _b, ...bot } = st0.bot; const { [seat]: _p, ...proxy } = st0.proxy; return { ...st0, at: { ...st0.at, [seat]: a.p }, bot, proxy };
    }
    const ms = Number(a.ms); if (!num(ms) || ms < 0 || ms > T + 3_000) return st0; const st = advance(st0, T - LAG, ctx);
    if (a.type === 'bud') {
      const g = st.gear[seat]; if (!num(a.c) || a.c < 0 || a.c >= CELLS || !Number.isInteger(a.c) || ms < T - 15_000 || st.w.grid[a.c] !== '.' || budAt(st.w, a.c, ms) || st.w.buds.some((b) => b.id === budId(seat, ms))) return st;
      if (st.w.buds.filter((b) => b.by === seat && (b.x === undefined ? b.at + FUSE : b.x) > ms).length >= g.s) return st; const bud: Bud = { id: budId(seat, ms), by: seat, c: a.c, at: Math.round(ms), r: g.w }; const w = copyWorld({ ...st.w, buds: [...st.w.buds, bud] }); link(w); return { ...st, w };
    }
    if (a.type === 'kick') { if (st.gear[seat].k < 1 || ![0, 1, 2, 3].includes(a.d) || !num(a.n)) return st; const w = copyWorld(st.w); const b = w.buds.find((x) => x.id === a.id); if (!b || b.x !== undefined) return st; kickBud(w, b, a.d, Math.floor(a.n), Math.max(ms, T - 1_500)); return { ...st, w }; }
    if (a.type === 'take') return num(a.c) && a.c >= 0 && a.c < CELLS ? grab(st, seat, a.c, Math.max(ms, st.w.t)) : st;
    // 맞았다: 누구 것인지는 심판이 아는 꽃망울에서 찾는다. 심은 폰의 소식이 아직이면 번호에서
    if (a.id === 'jar') return strike(st, seat, '', ms, ctx); const by = st.w.buds.find((b) => b.id === a.id)?.by ?? String(a.id).replace(/_[^_]*$/, ''); return st.participants.includes(by) && hurts(st.s, by, seat) ? strike(st, seat, by, ms, ctx) : st;
  },

  tick(st, ctx) {
    const now = ctx.now;
    switch (st.phase) {
      case 'wait': return ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).length >= 2 ? startRound(st, ctx) : null;
      case 'ready': return now >= st.goAt ? { ...st, phase: 'play', phaseAt: st.goAt } : null;
      case 'play': return play(st, ctx);
      case 'result': return now - st.phaseAt >= RESULT_MS ? startRound(st, ctx) : null;
      default: return null;
    }
  },

  // 덤불 속에 무엇이 들었는지는 화면에 안 넘긴다. 걷히는 순간의 그림은 폰이 판 번호로 스스로 셈한다 (bloom/run.ts)
  publicView(st) { const { rng: _r, ...rest } = st; return { ...rest, w: { ...st.w, loot: [...st.w.loot].map((l, c) => (st.w.grid[c] === 'b' ? '.' : l)).join('') } }; },
  privateView: () => null,
  lazy: (a) => a.type === 'at',
  normalize(raw) {
    const r = (raw ?? {}) as Partial<BloomState>; const w = (r.w ?? {}) as Partial<World>; const line = (s: unknown) => (typeof s === 'string' && s.length === CELLS ? s : blank());
    return {
      game: 'bloom', s: fixSet(r.s ?? {}), round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: Object.values(r.participants ?? {}), seed: r.seed ?? 0, w: { grid: line(w.grid), loot: line(w.loot), buds: Object.values(w.buds ?? {}), paint: line(w.paint), jars: w.jars ?? 0, t: w.t ?? 0 },
      gear: Object.fromEntries(Object.entries(r.gear ?? {}).map(([k, g]) => [k, Object.fromEntries(LOOT_IDS.map((x) => [x, g?.[x] ?? 0])) as Gear])), hp: r.hp ?? {}, safe: r.safe ?? {}, stun: r.stun ?? {}, out: r.out ?? {}, ko: r.ko ?? {}, hit: r.hit ?? null, at: r.at ?? {}, bot: r.bot ?? {}, eyeT: r.eyeT ?? 0, order: Object.values(r.order ?? {}), place: r.place ?? {}, got: r.got ?? {}, points: r.points ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 0, log: r.log ?? [],
    };
  },
};
/** 화면이 아이템을 그릴 때: 그 칸 위에 꽃망울이 있으면 가려진다 */
export const budOn = (w: World, c: number, T: number): boolean => w.buds.some((b) => b.x === undefined && b.at <= T && budCell(b, T) === c);
