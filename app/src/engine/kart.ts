// 🛒 장보기 카트 (오빠 요청 2026-12-24 「카트 레이싱 · 아이템이 있는 느낌으로」): 시장 길을 장바구니 수레로 달리는 경주.
// 내 카트는 내 폰이 굴리고, 심판은 「누가 어디쯤 · 누가 언제 들어왔나 · 바닥의 참기름」만 안다. NPC 는 심판이 굴리고 폰이 사이를 잇는다 (kart/bot.ts).
// 폰끼리 자리를 빨리 나누는 길은 net/live.ts. 그 길이 막혀도(보안 규칙을 아직 게시 안 함) 심판이 0.5초마다 적는 자리(at)로 경주는 된다.
import { fixHinder, hinderSwitch, type Hinder } from './hinder';
import { packLive, unpackLive } from './live';
import { stepBots, packBot, unpackBot, newBot, OIL_MS, type Bot, type BotNews, type BotSeat, type Oil } from './kart/bot';
import { DT, VBOOST, gridSpot, headOf, type Kart } from './kart/drive';
import { TRACKS, clamp, onLap, spotAt, trackOf, type Track } from './kart/track';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface KartSettings { track: string; laps: 2 | 3 | 5; rounds: 1 | 3; items: 'on' | 'off'; hinder: Hinder; help: 'on' | 'off' }
export const KART_DEFAULTS: KartSettings = { track: 'market', laps: 3, rounds: 1, items: 'on', hinder: 'on', help: 'on' };
export const MAX_PLAYERS = 8;
/** 출발 준비 (자리 보기 · 3 2 1) · 첫 사람이 들어온 뒤 남은 사람의 시간 · 아무도 못 들어와도 끝나는 시간 */
export const READY_MS = 6_500; export const LAST_MS = 30_000; export const CAP_MS = 240_000;
export const RESULT_MS = 10_000;
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const OIL_MAX = 10;

// ═══ 폰이 보내는 자리 ═══ S 간 거리 · d 옆으로 · 길에서 본 방향 · 빠르기 · 하는 일 (1 미끄럼 왼쪽 · 2 오른쪽 · 4 빨라짐 · 8 빙글)
export const LIVE_UNITS = [10, 10, 100, 10, 1];
export const flagsOf = (k: Kart): number => (k.dr > 0 ? 1 : k.dr < 0 ? 2 : 0) + (k.bo > 0 ? 4 : 0) + (k.sp > 0 ? 8 : 0);
export const liveOf = (t: Track, k: Kart): number[] => [k.S, k.d, headOf(t, k), k.v, flagsOf(k)];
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
  oils: Oil[];
  nextOil: number;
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
  | { type: 'slip'; id: number };

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
export const goalOf = (st: Pick<KartState, 's'>): number => trackOf(st.s.track).len * st.s.laps;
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
  const t = trackOf(st.s.track); const g = gridSpot(st.participants.indexOf(seat)); const l = unpackLive(st.at[seat], raceNo(st), LIVE_UNITS); if (!l) return newBot(t, g.S, g.d);
  const p = kartAhead(l.p, clamp(T - l.t, 0, 1_500)); const b = newBot(t, p[0], p[1]); b.k.v = p[3]; b.k.a = b.k.m = spotAt(t, p[0]).a + p[2]; return b;
}

function startRound(st0: KartState, ctx: Ctx): KartState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS);
  if (seats.length < 1) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  // 첫 판은 제비뽑기, 다음부터는 앞 판에서 늦은 사람이 앞에 선다. NPC 는 늘 사람 뒤에
  const mix = shuffle(seats, st0.rng); const sd = rngInt(mix.state, 1, 2_000_000_000); const npc = (x: string) => (ctx.seats.find((y) => y.id === x)?.isNpc ? 1 : 0); const late = (x: string) => st0.order.indexOf(x);
  const grid = [...mix.items].sort((a, b) => npc(a) - npc(b) || late(b) - late(a)); const round = st0.round + 1; const goAt = now + READY_MS;
  const st: KartState = { ...st0, round, phase: 'ready', phaseAt: now, goAt, endAt: goAt + CAP_MS, participants: grid, seed: sd.value, at: {}, bot: {}, botT: 0, goal: {}, oils: [], nextOil: 1, order: [], got: {}, proxy: {}, rng: sd.state, points: { ...Object.fromEntries(grid.map((x) => [x, 0])), ...st0.points }, log: pushLog(st0.log, { at: now, kind: 'round', n: round }) };
  return st;
}
function finish(st: KartState, now: number): KartState {
  const order = rankOf(st.participants, st.goal, (x) => farOf(st, x)); const got = Object.fromEntries(order.map((x, i) => [x, POINTS[i] ?? 1])); const points = { ...st.points }; for (const x of order) points[x] = (points[x] ?? 0) + got[x];
  return { ...st, phase: 'result', phaseAt: now, order, got, points, oils: [], log: pushLog(st.log, { at: now, kind: 'kartwin', seats: [order[0]] }) };
}
function putOil(st: KartState, o: Omit<Oil, 'id'>): KartState { return { ...st, oils: [...st.oils, { ...o, id: st.nextOil }].slice(-OIL_MAX), nextOil: st.nextOil + 1 }; }

function race(st0: KartState, ctx: Ctx): KartState | null {
  let st = st0; const now = ctx.now; const T = now - st.goAt; const t = trackOf(st.s.track); const goal = goalOf(st); let moved = false;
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
    const news: BotNews = { oils: [], hits: [], goals: {} }; const env = { t, seed: st.seed, items: st.s.items === 'on', hinder: st.s.hinder === 'on', goal }; let at = st.botT; let n = 0;
    // 심판이 바뀌는 동안 비었던 몇 초도 이어 굴린다. 아주 길게 비었으면 그만큼은 건너뛴다
    if (T - at > 12_000) at = T - 12_000; while (at + DT <= T && n++ < 800) { stepBots(env, list, at, st.oils.filter((o) => !news.hits.includes(o.id)), news); at += DT; }
    st = { ...st, bot: Object.fromEntries(list.map((x) => [x.id, packBot(x.b)])), botT: Math.round(at * 100) / 100 }; if (news.hits.length) st = { ...st, oils: st.oils.filter((o) => !news.hits.includes(o.id)) };
    if (env.hinder) for (const o of news.oils) st = putOil(st, { ...o, S: Math.round(o.S * 10) / 10, d: Math.round(o.d * 10) / 10, at: Math.round(o.at) }); for (const [x, ms] of Object.entries(news.goals)) st = goalIn(st, x, ms, now); moved = true;
  }
  const old = st.oils.filter((o) => T - o.at < OIL_MS); if (old.length !== st.oils.length) { st = { ...st, oils: old }; moved = true; }
  if (st.participants.every((x) => st.goal[x] !== undefined) || now >= st.endAt) return finish(st, now);
  return moved ? st : null;
}
function goalIn(st: KartState, seat: string, ms: number, now: number): KartState {
  if (st.goal[seat] !== undefined) return st; const goal = { ...st.goal, [seat]: ms };
  return { ...st, goal, endAt: Math.min(st.endAt, now + LAST_MS), log: pushLog(st.log, { at: now, kind: 'kartgoal', seats: [seat], n: Object.keys(goal).length }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const kart: GameRules<KartState, KartAction, Partial<KartSettings>> = {
  id: 'kart',
  title: '장보기 카트',
  rulesVersion: 1,
  defaultSettings: KART_DEFAULTS,
  settingsSchema: [
    ...(TRACKS.length > 1 ? [{ key: 'track', label: '길', options: TRACKS.map((t) => ({ value: t.id, label: t.name })) }] : []),
    { key: 'laps', label: '바퀴', help: '한 바퀴에 25초쯤 걸려요', options: opt([[3, '3바퀴'], [2, '2바퀴'], [5, '5바퀴']]) },
    { key: 'rounds', label: '판 수', help: '세 판이면 점수를 더해서 겨뤄요', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'items', label: '장바구니 아이템', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch('끄면 참기름은 안 나오고 사이다만 나와요', (s) => s.items !== 'off'),
    { key: 'help', label: '운전 도우미', help: '손을 놓으면 길을 따라가요', options: opt([['on', '켬'], ['off', '끔']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const raw = { ...KART_DEFAULTS, ...(settings ?? {}) }; const s: KartSettings = { ...raw, track: trackOf(raw.track).id, hinder: fixHinder(raw.hinder) };
    return startRound({ game: 'kart', s, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 0, at: {}, bot: {}, botT: 0, goal: {}, oils: [], nextOil: 1, order: [], got: {}, points: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx);
  },

  apply(st, seat, a, ctx) {
    // 끝난 뒤나 구경하는 폰에서 늦게 온 것은 조용히 버린다 (자주 오는 것이라 알림이 쏟아지면 안 된다)
    if (st.phase !== 'race' || !st.participants.includes(seat)) return a?.type === 'at' || a?.type === 'slip' || a?.type === 'oil' ? st : { error: st.phase === 'race' ? '이번 판은 다음부터 참가해요' : '지금은 달리는 때가 아니에요' };
    const T = ctx.now - st.goAt; const race = raceNo(st); const old = unpackLive(st.at[seat], race, LIVE_UNITS);
    if (a?.type === 'at') {
      const n = unpackLive(a.p, race, LIVE_UNITS); if (!n || (old && n.t <= old.t) || n.t > T + 3_000) return st;
      // 말이 안 되게 멀리 뛴 자리는 안 받는다. NPC 가 대신 몰던 자리면 NPC 가 간 곳부터 잰다
      const b = st.bot[seat] ? unpackBot(st.bot[seat]) : null; const from = b ? b.k.S : old ? old.p[0] : 0; const ms = b ? Math.max(0, n.t - st.botT) : n.t - (old?.t ?? 0); if (n.p[0] - from > (ms / 1000) * VBOOST * 1.15 + 14) return st;
      // 돌아온 폰이 비우기 전의 옛 자리를 보냈다: NPC 가 간 곳에서 이어받을 때까지(kart/run.ts) 안 받는다
      if (b && n.p[0] < b.k.S - 40) return st;
      const { [seat]: _b, ...bot } = st.bot; const { [seat]: _p, ...proxy } = st.proxy; return { ...st, at: { ...st.at, [seat]: a.p }, bot, proxy };
    }
    if (a?.type === 'goal') {
      const ms = Number(a.ms); if (st.goal[seat] !== undefined) return st;
      if (!Number.isFinite(ms) || ms > T + 3_000 || ms < (goalOf(st) / VBOOST) * 900 || farOf(st, seat) < goalOf(st) - trackOf(st.s.track).len * 0.3) return { error: '아직 다 안 돌았어요' };
      return goalIn(st, seat, Math.round(ms), ctx.now);
    }
    if (a?.type === 'oil') {
      if (st.s.hinder !== 'on' || st.s.items !== 'on' || !Number.isFinite(a.S) || !Number.isFinite(a.d) || st.oils.some((o) => o.by === seat && T - o.at < 1_500)) return st;
      return putOil(st, { by: seat, S: Math.round(onLap(trackOf(st.s.track), a.S) * 10) / 10, d: Math.round(clamp(a.d, -9, 9) * 10) / 10, at: Math.round(T) });
    }
    if (a?.type === 'slip') return st.oils.some((o) => o.id === a.id) ? { ...st, oils: st.oils.filter((o) => o.id !== a.id) } : st;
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
      game: 'kart', s: { ...KART_DEFAULTS, ...(r.s ?? {}), hinder: fixHinder(r.s?.hinder) }, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: r.participants ?? [], seed: r.seed ?? 0,
      at: r.at ?? {}, bot: r.bot ?? {}, botT: r.botT ?? 0, goal: r.goal ?? {}, oils: Object.values(r.oils ?? {}), nextOil: r.nextOil ?? 1, order: r.order ?? [], got: r.got ?? {}, points: r.points ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 0, log: r.log ?? [],
    };
  },
};
