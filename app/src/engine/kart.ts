// 🛒 장보기 카트 (오빠 요청 2026-12-24 「카트 레이싱 · 아이템이 있는 느낌으로」): 시장 길을 장바구니 수레로 달리는 경주.
// 내 카트는 내 폰이 굴리고, 심판은 「누가 어디쯤 · 누가 언제 들어왔나 · 바닥의 참기름」만 안다. NPC 는 심판이 굴리고 폰이 사이를 잇는다 (kart/bot.ts).
// 폰끼리 자리를 빨리 나누는 길은 net/live.ts. 그 길이 막혀도(보안 규칙을 아직 게시 안 함) 심판이 0.5초마다 적는 자리(at)로 경주는 된다.
import { fixHinder, hinderSwitch, type Hinder } from './hinder';
import { packLive, unpackLive } from './live';
import { ITEMS, ONION_REST, oilLife, rollD, stepBots, packBot, unpackBot, newBot, type Bot, type BotNews, type BotSeat, type Oil, type Onion } from './kart/bot';
import { DT, VBOOST, gridSpot, headOf, type Kart } from './kart/drive';
import { TRACKS, clamp, onLap, spotAt, trackOf, type Track } from './kart/track';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

/** 카트 빠르기 (방 모두에게 똑같다). 바꾸고 싶으면 여기만: 보통이 1, 느낌은 그대로고 모든 것이 그만큼 빨라진다 */
export const SPEEDS = { slow: { label: '느긋하게', rate: 0.8 }, normal: { label: '보통', rate: 1 }, fast: { label: '빠르게', rate: 1.25 }, turbo: { label: '아주 빠르게', rate: 1.5 } } as const;
export type Speed = keyof typeof SPEEDS;
export const fixSpeed = (v: unknown): Speed => (typeof v === 'string' && v in SPEEDS ? (v as Speed) : 'normal');
export const rateOf = (st: { s: { speed: Speed } }): number => SPEEDS[st.s.speed].rate;
/** track 은 길 이름, 또는 'mix' (판마다 다른 길) */
export interface KartSettings { track: string; laps: 2 | 3 | 5; speed: Speed; rounds: 1 | 3; items: 'on' | 'off'; hinder: Hinder; help: 'on' | 'off' }
export const KART_DEFAULTS: KartSettings = { track: 'mix', laps: 3, speed: 'normal', rounds: 1, items: 'on', hinder: 'on', help: 'on' };
export const MAX_PLAYERS = 8;
/** 출발 준비 (자리 보기 · 3 2 1) · 첫 사람이 들어온 뒤 남은 사람의 시간 · 아무도 못 들어와도 끝나는 시간 */
export const READY_MS = 6_500; export const LAST_MS = 30_000; export const CAP_MS = 240_000;
export const RESULT_MS = 10_000;
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const OIL_MAX = 10;

// ═══ 폰이 보내는 자리 ═══ S 간 거리 · d 옆으로 · 길에서 본 방향 · 빠르기 · 하는 일 (1 미끄럼 왼쪽 · 2 오른쪽 · 4 빨라짐 · 8 빙글 · 16 우산 · 32 방패연 · 64 고추 · 128 뜀틀에서 떠 있음)
export const LIVE_UNITS = [10, 10, 100, 10, 1];
export const flagsOf = (k: Kart): number => (k.dr > 0 ? 1 : k.dr < 0 ? 2 : 0) + (k.bo > 0 ? 4 : 0) + (k.sp > 0 ? 8 : 0) + (k.sh > 0 ? 16 : 0) + (k.fly > 0 ? 32 : 0) + (k.bo > 0 && k.bk === 1 ? 64 : 0) + (k.air > 0 ? 128 : 0);
export const liveOf = (t: Track, k: Kart, rate = 1): number[] => [k.S, k.d, headOf(t, k), k.v * rate, flagsOf(k)];
/** ms 뒤를 어림한다: 길을 따라 같은 빠르기로 가고, 방향은 곧 길과 나란해진다 */
export function kartAhead(p: number[], ms: number): number[] {
  const s = ms / 1000; const [S, d, rel, v, f] = p; const R = 0.45; const e = 1 - Math.exp(-s / R); const side = v * Math.sin(rel) * R * e;
  return [S + v * Math.cos(rel) * s, clamp(d + side, -9.4, 9.4), rel * Math.exp(-s / R), v, f];
}
/** 방과 판마다 다른 번호: 지난 경주의 자리가 섞이지 않게 */
export const raceNo = (st: { seed: number; round: number }): number => (st.seed % 46_655) * 9 + (st.round % 9);

export interface KartState extends BaseState {
  game: 'kart';
  s: KartSettings;
  /** 이번 판의 길 */
  way: string;
  round: number;
  phase: 'wait' | 'ready' | 'race' | 'result' | 'final';
  phaseAt: number;
  goAt: number;
  endAt: number;
  /** 출발 자리 순서 */
  participants: string[];
  seed: number;
  /** 사람: 마지막으로 온 자리 (packLive) */
  at: Record<string, string>;
  /** NPC 와 자리 비운 사람: 심판이 굴린 카트와 그 시각 (출발부터 ms) */
  bot: Record<string, string>;
  botT: number;
  goal: Record<string, number>;
  /** 참기름과 굴러가는 수박 · 썰어 놓은 양파 · 마지막으로 맞힌 것 (맞힌 사람 폰에 알려 준다) */
  oils: Oil[];
  onions: Onion[];
  nextOil: number;
  zap: { id: number; by: string; to: string; at: number } | null;
  /** 끝난 판의 순위 · 이번에 얻은 점수 · 모두 더한 점수 */
  order: string[];
  got: Record<string, number>;
  points: Record<string, number>;
  proxy: Record<string, boolean>;
  rng: number;
  log: LogEntry[];
}
export type KartAction =
  /** 내 자리. 자주 오니 심판이 모아서 쓴다 */
  | { type: 'at'; p: string }
  | { type: 'goal'; ms: number }
  | { type: 'oil'; S: number; d: number }
  /** 수박을 굴렸다 (ms = 굴린 때) · 양파를 썰었다 */
  | { type: 'melon'; S: number; d: number; ms: number }
  | { type: 'onion' }
  /** 밟거나 맞았다. ok 가 아니면 우산이 막았다 */
  | { type: 'slip'; id: number; ok?: boolean };

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
export const goalOf = (st: Pick<KartState, 's' | 'way'>): number => trackOf(st.way).len * st.s.laps;
/** 이 자리가 간 거리 (마지막으로 아는 것) */
export function farOf(st: KartState, seat: string): number {
  const b = st.bot[seat] ? unpackBot(st.bot[seat]) : null; if (b) return b.k.S; const l = unpackLive(st.at[seat], raceNo(st), LIVE_UNITS); return l ? l.p[0] : gridSpot(st.participants.indexOf(seat)).S;
}
/** 지금 순서: 들어온 사람은 빠른 차례, 나머지는 멀리 간 차례 */
export function rankOf(seats: string[], goal: Record<string, number>, far: (seat: string) => number): string[] {
  return [...seats].sort((a, b) => (goal[a] ?? Infinity) - (goal[b] ?? Infinity) || far(b) - far(a) || seats.indexOf(a) - seats.indexOf(b));
}
/** 마지막으로 온 자리에서 NPC 가 이어받는다 */
function takeWheel(st: KartState, seat: string, T: number): Bot {
  const t = trackOf(st.way); const g = gridSpot(st.participants.indexOf(seat)); const l = unpackLive(st.at[seat], raceNo(st), LIVE_UNITS); if (!l) return newBot(t, g.S, g.d);
  const p = kartAhead(l.p, clamp(T - l.t, 0, 1_500)); const b = newBot(t, p[0], p[1]); b.k.v = p[3] / rateOf(st); b.k.a = b.k.m = spotAt(t, p[0]).a + p[2]; return b;
}

function startRound(st0: KartState, ctx: Ctx): KartState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS);
  if (seats.length < 1) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  // 첫 판은 제비뽑기, 다음부터는 앞 판에서 늦은 사람이 앞에 선다. NPC 는 늘 사람 뒤에
  const mix = shuffle(seats, st0.rng); const sd = rngInt(mix.state, 1, 2_000_000_000); const npc = (x: string) => (ctx.seats.find((y) => y.id === x)?.isNpc ? 1 : 0); const late = (x: string) => st0.order.indexOf(x);
  const grid = [...mix.items].sort((a, b) => npc(a) - npc(b) || late(b) - late(a)); const round = st0.round + 1; const goAt = now + READY_MS;
  // 돌아가며: 앞 판과 다른 길을 뽑는다
  const ways = TRACKS.map((t) => t.id).filter((x) => x !== st0.way || TRACKS.length < 2); const pick = rngInt(sd.state, 0, ways.length - 1); const way = st0.s.track === 'mix' ? ways[pick.value] : trackOf(st0.s.track).id;
  const st: KartState = { ...st0, way, round, phase: 'ready', phaseAt: now, goAt, endAt: goAt + Math.round(CAP_MS / Math.min(1, rateOf(st0))), participants: grid, seed: sd.value, at: {}, bot: {}, botT: 0, goal: {}, oils: [], onions: [], zap: null, nextOil: 1, order: [], got: {}, proxy: {}, rng: pick.state, points: { ...Object.fromEntries(grid.map((x) => [x, 0])), ...st0.points }, log: pushLog(st0.log, { at: now, kind: 'round', n: round }) };
  return st;
}
function finish(st: KartState, now: number): KartState {
  const order = rankOf(st.participants, st.goal, (x) => farOf(st, x)); const got = Object.fromEntries(order.map((x, i) => [x, POINTS[i] ?? 1])); const points = { ...st.points }; for (const x of order) points[x] = (points[x] ?? 0) + got[x];
  return { ...st, phase: 'result', phaseAt: now, order, got, points, oils: [], onions: [], log: pushLog(st.log, { at: now, kind: 'kartwin', seats: [order[0]] }) };
}
function putOil(st: KartState, o: Omit<Oil, 'id'>): KartState { return { ...st, oils: [...st.oils, { ...o, id: st.nextOil }].slice(-OIL_MAX), nextOil: st.nextOil + 1 }; }
/** 양파: 앞선 사람이 모두 눈물이 난다. 막 울었거나 들어온 사람은 빼고, NPC 의 우산은 여기서 뒤집힌다 (사람은 제 폰이 막는다) */
function chopOnion(st0: KartState, by: string, T: number): KartState {
  let st = st0; const rank = rankOf(st.participants, st.goal, (x) => farOf(st0, x)); const onions = st.onions.filter((o) => T - o.at < ONION_REST);
  const to = rank.slice(0, Math.max(0, rank.indexOf(by))).filter((x) => st0.goal[x] === undefined && !onions.some((o) => o.to.includes(x))).filter((x) => { const b = unpackBot(st0.bot[x]); if (!b || b.k.sh <= 0) return true; b.k.sh = 0; st = { ...st, bot: { ...st.bot, [x]: packBot(b) } }; return false; });
  return { ...st, onions: [...onions, { id: st.nextOil, by, at: Math.round(T), to }].slice(-8), nextOil: st.nextOil + 1 };
}

function race(st0: KartState, ctx: Ctx): KartState | null {
  let st = st0; const now = ctx.now; const T = now - st.goAt; const t = trackOf(st.way); const goal = goalOf(st); let moved = false;
  // NPC 가 하나도 없던 경주에서 누가 자리를 비웠다: 처음부터가 아니라 지금부터 굴린다
  if (T > 2_000 && Object.keys(st.bot).length === 0 && !st.participants.some((x) => ctx.seats.find((y) => y.id === x)?.isNpc)) st = { ...st, botT: Math.round(T) };
  // 누구를 대신 굴리나: NPC 와 자리를 비운 사람. 돌아온 사람은 제 폰이 자리를 보내오면 넘겨준다 (apply)
  for (const seat of st.participants) if (!st.bot[seat] && isAuto(ctx, seat)) {
    const human = !ctx.seats.find((x) => x.id === seat)?.isNpc; st = { ...st, bot: { ...st.bot, [seat]: packBot(takeWheel(st, seat, st.botT)) }, ...(human && !st.proxy[seat] ? { proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) } : {}) }; moved = true;
  }
  const seats = st.participants.filter((x) => st.bot[x]);
  if (seats.length && T > st.botT) {
    const list: BotSeat[] = seats.map((id) => ({ id, n: st.participants.indexOf(id), level: levelOf(ctx, id), b: unpackBot(st.bot[id]) ?? takeWheel(st, id, st.botT) }));
    // 앞선 사람과 너무 벌어지지 않게 NPC 만 조금 서두르거나 기다린다
    const people = st.participants.filter((x) => !st.bot[x]); if (people.length) { const lead = Math.max(...people.map((x) => { const l = unpackLive(st.at[x], raceNo(st), LIVE_UNITS); return l ? l.p[0] + l.p[3] * clamp((T - l.t) / 1000, 0, 1.5) : 0; })); for (const b of list) b.b.pace = 1 + clamp((lead - b.b.k.S) / 70, -1, 1) * 0.06; }
    const news: BotNews = { oils: [], onions: [], hits: [], goals: {} }; const env = { t, seed: st.seed, items: st.s.items === 'on', hinder: st.s.hinder === 'on', goal, onions: st.onions, rate: rateOf(st) }; const hit = (id: number) => news.hits.some((h) => h.id === id); let at = st.botT; let n = 0;
    // 심판이 바뀌는 동안 비었던 몇 초도 이어 굴린다. 아주 길게 비었으면 그만큼은 건너뛴다
    if (T - at > 12_000) at = T - 12_000; while (at + DT <= T && n++ < 800) { stepBots(env, list, at, st.oils.filter((o) => !hit(o.id)), news); at += DT; }
    st = { ...st, bot: Object.fromEntries(list.map((x) => [x.id, packBot(x.b)])), botT: Math.round(at * 100) / 100 }; for (const h of news.hits) st = struck(st, h.id, h.to, h.ok, T);
    if (env.hinder) for (const o of news.oils) st = putOil(st, { ...o, S: Math.round(o.S * 10) / 10, d: Math.round(o.d * 10) / 10, at: Math.round(o.at) }); if (env.hinder) for (const o of news.onions) st = chopOnion(st, o.by, o.at); for (const [x, ms] of Object.entries(news.goals)) st = goalIn(st, x, ms, now); moved = true;
  }
  const old = st.oils.filter((o) => T - o.at < oilLife(o)); if (old.length !== st.oils.length) { st = { ...st, oils: old }; moved = true; }
  if (st.participants.every((x) => st.goal[x] !== undefined) || now >= st.endAt) return finish(st, now);
  return moved ? st : null;
}
/** 누가 밟거나 맞았다: 길에서 치우고, 우산이 막은 것이 아니면 「명중」 을 남긴다 */
function struck(st: KartState, id: number, to: string, ok: boolean, T: number): KartState { const o = st.oils.find((x) => x.id === id); return o ? { ...st, oils: st.oils.filter((x) => x.id !== id), zap: ok ? { id, by: o.by, to, at: Math.round(T) } : st.zap } : st; }
function goalIn(st: KartState, seat: string, ms: number, now: number): KartState {
  if (st.goal[seat] !== undefined) return st; const goal = { ...st.goal, [seat]: ms };
  return { ...st, goal, endAt: Math.min(st.endAt, now + LAST_MS), log: pushLog(st.log, { at: now, kind: 'kartgoal', seats: [seat], n: Object.keys(goal).length }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const kart: GameRules<KartState, KartAction, Partial<KartSettings>> = {
  id: 'kart',
  title: '장보기 카트',
  rulesVersion: 2,
  defaultSettings: KART_DEFAULTS,
  settingsSchema: [
    { key: 'track', label: '길', help: '돌아가며: 판마다 다른 길이 나와요', options: [{ value: 'mix', label: '🎲 돌아가며' }, ...TRACKS.map((t) => ({ value: t.id, label: t.name }))] },
    { key: 'speed', label: '카트 빠르기', help: '모두 똑같이 빨라져요. 빠를수록 굽은 길이 어려워요', options: (Object.keys(SPEEDS) as Speed[]).map((x) => ({ value: x, label: SPEEDS[x].label })) },
    { key: 'laps', label: '바퀴', help: '보통 빠르기로 한 바퀴에 25초에서 35초쯤 걸려요', options: opt([[3, '3바퀴'], [2, '2바퀴'], [5, '5바퀴']]) },
    { key: 'rounds', label: '판 수', help: '세 판이면 점수를 더해서 겨뤄요', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'items', label: '장바구니 아이템', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch(`끄면 ${Object.values(ITEMS).filter((x) => !x.rude).map((x) => x.emoji).join(' ')} 처럼 나만 빨라지는 것만 나와요`, (s) => s.items !== 'off'),
    { key: 'help', label: '운전 도우미', help: '손을 놓으면 길을 따라가요', options: opt([['on', '켬'], ['off', '끔']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const raw = { ...KART_DEFAULTS, ...(settings ?? {}) }; const s: KartSettings = { ...raw, track: raw.track === 'mix' ? 'mix' : trackOf(raw.track).id, speed: fixSpeed(raw.speed), hinder: fixHinder(raw.hinder) };
    return startRound({ game: 'kart', s, way: '', round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 0, at: {}, bot: {}, botT: 0, goal: {}, oils: [], onions: [], zap: null, nextOil: 1, order: [], got: {}, points: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx);
  },

  apply(st, seat, a, ctx) {
    // 끝난 뒤나 구경하는 폰에서 늦게 온 것은 조용히 버린다 (자주 오는 것이라 알림이 쏟아지면 안 된다)
    if (st.phase !== 'race' || !st.participants.includes(seat)) return ['at', 'slip', 'oil', 'melon', 'onion'].includes(a?.type) ? st : { error: st.phase === 'race' ? '이번 판은 다음부터 참가해요' : '지금은 달리는 때가 아니에요' };
    const T = ctx.now - st.goAt; const race = raceNo(st); const old = unpackLive(st.at[seat], race, LIVE_UNITS);
    if (a?.type === 'at') {
      const n = unpackLive(a.p, race, LIVE_UNITS); if (!n || (old && n.t <= old.t) || n.t > T + 3_000) return st;
      // 말이 안 되게 멀리 뛴 자리는 안 받는다. NPC 가 대신 몰던 자리면 NPC 가 간 곳부터 잰다
      const b = st.bot[seat] ? unpackBot(st.bot[seat]) : null; const from = b ? b.k.S : old ? old.p[0] : 0; const ms = b ? Math.max(0, n.t - st.botT) : n.t - (old?.t ?? 0); if (n.p[0] - from > (ms / 1000) * VBOOST * rateOf(st) * 1.15 + 14) return st;
      // 돌아온 폰이 비우기 전의 옛 자리를 보냈다: NPC 가 간 곳에서 이어받을 때까지(kart/run.ts) 안 받는다
      if (b && n.p[0] < b.k.S - 40) return st;
      const { [seat]: _b, ...bot } = st.bot; const { [seat]: _p, ...proxy } = st.proxy; return { ...st, at: { ...st.at, [seat]: a.p }, bot, proxy };
    }
    if (a?.type === 'goal') {
      const ms = Number(a.ms); if (st.goal[seat] !== undefined) return st;
      if (!Number.isFinite(ms) || ms > T + 3_000 || ms < (goalOf(st) / (VBOOST * rateOf(st))) * 900 || farOf(st, seat) < goalOf(st) - trackOf(st.way).len * 0.3) return { error: '아직 다 안 돌았어요' };
      return goalIn(st, seat, Math.round(ms), ctx.now);
    }
    if (a?.type === 'oil') {
      if (st.s.hinder !== 'on' || st.s.items !== 'on' || !Number.isFinite(a.S) || !Number.isFinite(a.d) || st.oils.some((o) => !o.k && o.by === seat && T - o.at < 1_500)) return st;
      return putOil(st, { by: seat, S: Math.round(onLap(trackOf(st.way), a.S) * 10) / 10, d: Math.round(clamp(a.d, -9, 9) * 10) / 10, at: Math.round(T) });
    }
    if (a?.type === 'melon') {
      if (st.s.hinder !== 'on' || st.s.items !== 'on' || ![a.S, a.d, a.ms].every(Number.isFinite) || st.oils.some((o) => o.k && o.by === seat && T - o.at < 1_500)) return st; const t = trackOf(st.way);
      return putOil(st, { by: seat, S: Math.round(onLap(t, a.S) * 10) / 10, d: Math.round(rollD(t, a.d) * 10) / 10, at: Math.round(clamp(a.ms, T - 1_500, T)), k: rateOf(st) });
    }
    if (a?.type === 'onion') return st.s.hinder !== 'on' || st.s.items !== 'on' || st.onions.some((o) => o.by === seat && T - o.at < 1_500) ? st : chopOnion(st, seat, T);
    if (a?.type === 'slip') return struck(st, a.id, seat, a.ok !== false, T);
    return { error: '모르는 행동이에요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    switch (st.phase) {
      case 'wait': return ctx.seats.some((x) => x.role === 'player' && !isSittingOut(x)) ? startRound(st, ctx) : null;
      case 'ready': return now >= st.goAt ? { ...st, phase: 'race', phaseAt: st.goAt } : null;
      case 'race': return race(st, ctx);
      case 'result': return now - st.phaseAt >= RESULT_MS ? startRound(st, ctx) : null;
      default: return null;
    }
  },

  publicView(st) { const { rng: _r, ...rest } = st; return rest; },
  privateView: () => null,
  lazy: (a) => a.type === 'at',
  normalize(raw) {
    const r = (raw ?? {}) as Partial<KartState>;
    return {
      game: 'kart', s: { ...KART_DEFAULTS, ...(r.s ?? {}), speed: fixSpeed(r.s?.speed), hinder: fixHinder(r.s?.hinder) }, way: trackOf(r.way ?? r.s?.track ?? '').id, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: r.participants ?? [], seed: r.seed ?? 0,
      at: r.at ?? {}, bot: r.bot ?? {}, botT: r.botT ?? 0, goal: r.goal ?? {}, oils: Object.values(r.oils ?? {}), onions: Object.values(r.onions ?? {}).map((o) => ({ ...o, to: Object.values(o.to ?? {}) })), zap: r.zap ?? null, nextOil: r.nextOil ?? 1, order: r.order ?? [], got: r.got ?? {}, points: r.points ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 0, log: r.log ?? [],
    };
  },
};
