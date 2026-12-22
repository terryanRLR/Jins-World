// 요트 주사위 (확장안 2-3): 주사위 5개를 세 번까지 골라 다시 굴려서 12칸 점수표를 하나씩 채운다.
// 각자 자기 점수표를 채우니 모두 동시에 한다 (한 차례 = 모두 한 칸씩). 12차례가 끝나면 합계 순위.
// 바닐라 = 차례마다 60초, 위쪽(1~6) 합 63 이상이면 보너스 35, 요트 50, 판 처음에 배틀칩 50씩 걸고 끝에 순위대로 나눈다
//          (욕심 주사위와 같은 몫: n명이면 n−1 : … : 0).
// 이번 차례의 주사위 · 고른 칸은 모두 고를 때까지 숨긴다 (먼저 한 사람 것을 보고 정하면 나중 사람만 이득이라서).
// 모두 고르면 함께 공개한다 (shown). 지난 차례까지의 점수표는 늘 보인다.
import { rngInt, rollDie } from './rng';
import { greedShares } from './dice';
import { CATS, type Cat, type Sheet, npcHold, openCats, pickCat, scoreOf, totalOf } from './yachtMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface YachtSettings {
  time: 30 | 60 | 90;
  bet: 20 | 50 | 100;
  bonus: OnOff;
  /** 요트 점수 (룰 카드 「요트 100점」) */
  yachtPts: 50 | 100;
}

export const YACHT_DEFAULTS: YachtSettings = { time: 60, bet: 50, bonus: 'on', yachtPts: 50 };

export const TURNS = CATS.length;
export const MAX_ROLLS = 3;

export interface YPlayer {
  dice: number[];
  held: boolean[];
  /** 이번 차례에 굴린 횟수 */
  rolls: number;
  /** 이번 차례에 칸을 골랐나 */
  done: boolean;
  sheet: Sheet;
  /** 이번 차례에 고른 칸 (화면용) */
  last: string;
  /** 공개 화면에만: 이번 차례에 굴리기는 했다 */
  rolled?: boolean;
}

/** 모두 고른 뒤 함께 공개하는 지난 차례의 결과 */
export interface YShown { dice: number[]; cat: string; pts: number }

export interface YachtState extends BaseState {
  game: 'yacht';
  s: YachtSettings;
  /** 판 (한 게임 = 한 판. 시작하면 1, 다른 게임과 같은 모양으로) */
  round: number;
  /** 몇 번째 차례 (1~12) */
  turn: number;
  phase: 'wait' | 'play' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  players: Record<string, YPlayer>;
  /** 지난 차례에 저마다 낸 것 */
  shown: Record<string, YShown>;
  pot: number;
  totals: Record<string, number>;
  payout: Record<string, number>;
  ranking: string[];
  winners: string[];
  proxy: Record<string, boolean>;
  /** NPC · 대리가 다음에 움직일 시각 */
  npcAt: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type YachtAction = { type: 'roll'; hold?: boolean[] } | { type: 'score'; cat: Cat };

const emptyPlayer = (): YPlayer => ({ dice: [], held: [false, false, false, false, false], rolls: 0, done: false, sheet: {}, last: '' });

/** 화면 · 끝 셈용 합계 (보너스 · 요트 점수 스위치 포함) */
export function totalWith(sh: Sheet, s: YachtSettings): number {
  return totalOf(sh, s.bonus === 'on');
}

function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

function ensureBank(st: YachtState, ctx: Ctx, seat: string): YachtState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function payIn(st: YachtState, seat: string, amount: number, now: number): YachtState {
  const bank = { ...st.bank };
  let log = st.log;
  let b = bank[seat] ?? { n: 0, debt: 0 };
  while (b.n < amount) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    log = pushLog(log, { at: now, kind: 'loan', seats: [seat], n: LOAN });
  }
  bank[seat] = { ...b, n: b.n - amount };
  return { ...st, bank, log, pot: st.pot + amount };
}

function think(st: YachtState, seat: string, now: number): YachtState {
  const d = rngInt(st.rng, 900, 1800);
  return { ...st, rng: d.state, npcAt: { ...st.npcAt, [seat]: now + d.value } };
}

function start(st0: YachtState, ctx: Ctx): YachtState {
  let st = st0;
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  const players: Record<string, YPlayer> = {};
  for (const x of participants) {
    st = ensureBank(st, ctx, x);
    st = payIn(st, x, st.s.bet, ctx.now);
    players[x] = emptyPlayer();
  }
  st = {
    ...st, round: 1, turn: 1, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000, participants, players, npcAt: {},
    log: pushLog(st.log, { at: ctx.now, kind: 'round', n: 1 }),
  };
  for (const x of participants) st = think(st, x, ctx.now);
  return st;
}

function nextTurn(st0: YachtState, ctx: Ctx): YachtState {
  let st = st0;
  const now = ctx.now;
  // 모두 골랐으니 이번 차례를 함께 공개한다. 요트 기록도 이때 남긴다 (먼저 알리면 결과가 새니까)
  const shown: Record<string, YShown> = {};
  let log = st.log;
  for (const x of st.participants) {
    const p = st.players[x];
    const pts = p.sheet[p.last as Cat] ?? 0;
    shown[x] = { dice: p.dice, cat: p.last, pts };
    if (p.last === 'yacht' && pts > 0) log = pushLog(log, { at: now, kind: 'yyacht', seats: [x], n: pts });
  }
  st = { ...st, shown, log };
  if (st.turn >= TURNS) return finish(st, now);
  const players: Record<string, YPlayer> = {};
  for (const x of st.participants) players[x] = { ...st.players[x], dice: [], held: [false, false, false, false, false], rolls: 0, done: false, last: '' };
  st = { ...st, turn: st.turn + 1, players, deadline: now + st.s.time * 1000, npcAt: {} };
  for (const x of st.participants) st = think(st, x, now);
  return st;
}

function finish(st0: YachtState, now: number): YachtState {
  const totals: Record<string, number> = {};
  for (const x of st0.participants) totals[x] = totalWith(st0.players[x].sheet, st0.s);
  const { pay, first } = greedShares(totals, st0.pot);
  const bank = { ...st0.bank };
  const payout: Record<string, number> = {};
  for (const x of st0.participants) {
    const b = bank[x] ?? { n: 0, debt: 0 };
    bank[x] = { ...b, n: b.n + (pay[x] ?? 0) };
    payout[x] = (pay[x] ?? 0) - st0.s.bet;
  }
  const ranking = [...st0.participants].sort((a, b) => totals[b] - totals[a]);
  return {
    ...st0, phase: 'final', phaseAt: now, deadline: 0, totals, payout, ranking, winners: first, bank, pot: 0,
    log: pushLog(pushLog(st0.log, { at: now, kind: 'ywin', seats: first, n: totals[first[0]] ?? 0 }), { at: now, kind: 'final' }),
  };
}

// ── 굴리기 · 칸 고르기 ──
function doRoll(st: YachtState, seat: string, hold: boolean[]): YachtState {
  const p = st.players[seat];
  const first = p.rolls === 0;
  let rng = st.rng;
  const dice = [...p.dice];
  const held = first ? [false, false, false, false, false] : [0, 1, 2, 3, 4].map((i) => !!hold[i]);
  for (let i = 0; i < 5; i++) {
    if (!first && held[i]) continue;
    const r = rollDie(rng);
    rng = r.state;
    dice[i] = r.value;
  }
  return { ...st, rng, players: { ...st.players, [seat]: { ...p, dice, held, rolls: p.rolls + 1 } } };
}

function doScore(st0: YachtState, seat: string, cat: Cat, ctx: Ctx): YachtState {
  const p = st0.players[seat];
  let pts = scoreOf(cat, p.dice);
  if (cat === 'yacht' && pts > 0) pts = st0.s.yachtPts;
  const st: YachtState = { ...st0, players: { ...st0.players, [seat]: { ...p, done: true, last: cat, sheet: { ...p.sheet, [cat]: pts } } } };
  if (st.participants.every((x) => st.players[x].done)) return nextTurn(st, ctx);
  return st;
}

/** NPC · 대리 한 걸음: 처음 굴리기 → (다시 굴리기) → 칸 고르기 */
function npcStep(st0: YachtState, seat: string, level: NpcLevel, ctx: Ctx): YachtState {
  const p = st0.players[seat];
  const bonus = st0.s.bonus === 'on';
  if (p.rolls === 0) return think(doRoll(st0, seat, []), seat, ctx.now);
  if (p.rolls < MAX_ROLLS) {
    const h = npcHold(p.dice, p.sheet, MAX_ROLLS - p.rolls, level, bonus, st0.rng);
    const st = { ...st0, rng: h.rng };
    if (!h.hold.every(Boolean)) return think(doRoll(st, seat, h.hold), seat, ctx.now);
    return doScore(st, seat, pickCat(p.dice, p.sheet, level, bonus), ctx);
  }
  return doScore(st0, seat, pickCat(p.dice, p.sheet, level, bonus), ctx);
}

function markProxy(st: YachtState, seat: string, now: number): YachtState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const yacht: GameRules<YachtState, YachtAction, Partial<YachtSettings>> = {
  id: 'yacht',
  title: '요트 주사위',
  rulesVersion: 2,
  defaultSettings: YACHT_DEFAULTS,
  settingsSchema: [
    { key: 'time', label: '제한시간', help: '차례마다 (모두 같이 해요)', options: [30, 60, 90].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'bet', label: '거는 배틀칩', help: '처음에 모두 걸고, 끝에 순위대로 나눠요', options: [20, 50, 100].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'bonus', label: '위쪽 보너스', help: '1~6 칸 합이 63 이상이면 +35', options: onOff },
    { key: 'yachtPts', label: '요트 점수', options: [{ value: 50, label: '50' }, { value: 100, label: '100' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: YachtSettings = { ...YACHT_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: YachtState = {
      game: 'yacht', s, round: 0, turn: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], players: {}, shown: {}, pot: 0,
      totals: {}, payout: {}, ranking: [], winners: [], proxy: {}, npcAt: {}, bank, startNet, rng: seed >>> 0, log: [],
    };
    return start(st, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    const p = st.players[seat];
    if (p.done) return { error: '이번 차례는 칸을 골랐어요. 다른 사람을 기다려요' };
    if (a?.type === 'roll') {
      if (p.rolls >= MAX_ROLLS) return { error: '세 번 다 굴렸어요. 칸을 골라요' };
      const hold = Array.isArray(a.hold) ? a.hold.map(Boolean) : [];
      if (p.rolls > 0 && hold.length === 5 && hold.every(Boolean)) return { error: '다시 굴릴 주사위를 골라요' };
      return doRoll(st, seat, hold);
    }
    if (a?.type === 'score') {
      if (p.rolls === 0) return { error: '먼저 굴려요' };
      if (!CATS.includes(a.cat) || !openCats(p.sheet).includes(a.cat)) return { error: '이미 쓴 칸이에요' };
      return doScore(st, seat, a.cat, ctx);
    }
    return { error: '모르는 행동이에요' };
  },

  tick(st0, ctx) {
    const now = ctx.now;
    let st = st0;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = start(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    for (const x of st.participants) {
      if (st.phase !== 'play') break;
      const p = st.players[x];
      if (p.done) continue;
      const info = ctx.seats.find((y) => y.id === x);
      const isNpc = !!info?.isNpc;
      const proxy = !isNpc && (!info || needsProxy(info));
      if ((isNpc || proxy) && now >= (st.npcAt[x] ?? 0)) {
        if (proxy) st = markProxy(st, x, now);
        st = npcStep(st, x, isNpc ? levelOf(ctx, x) : 'normal', ctx);
      }
    }
    // 시간이 다 되면 아직 안 고른 사람은 (안 굴렸으면 굴리고) 보통 NPC 처럼 칸을 고른다
    if (st.phase === 'play' && now >= st.deadline) {
      const turn = st.turn;
      for (const x of st.participants) {
        if (st.turn !== turn || st.phase !== 'play') break;
        let p = st.players[x];
        if (p.done) continue;
        if (p.rolls === 0) { st = doRoll(st, x, []); p = st.players[x]; }
        st = doScore(st, x, pickCat(p.dice, p.sheet, 'normal', st.s.bonus === 'on'), ctx);
      }
    }
    return st === st0 ? null : st;
  },

  publicView(st) {
    const { rng: _rng, npcAt: _n, ...rest } = st;
    if (st.phase !== 'play') return rest;
    const players: Record<string, YPlayer> = {};
    for (const [x, p] of Object.entries(st.players)) {
      const sheet = { ...p.sheet };
      if (p.done) delete sheet[p.last as Cat];
      players[x] = { ...emptyPlayer(), done: p.done, sheet, ...(p.rolls > 0 ? { rolled: true } : {}) };
    }
    return { ...rest, players };
  },

  privateView(st, seat) {
    const p = st.players[seat];
    if (st.phase !== 'play' || !p) return null;
    return { round: st.round, key: st.phaseAt, turn: st.turn, dice: p.dice, held: p.held, rolls: p.rolls, last: p.last, pts: p.done ? p.sheet[p.last as Cat] ?? 0 : null };
  },

  withMine(view, priv, seat) {
    const v = view as YachtState;
    const m = priv as { key?: number; turn?: number; dice?: number[]; held?: boolean[]; rolls?: number; last?: string; pts?: number | null } | null;
    const p = v.players?.[seat];
    if (!m || !p || v.phase !== 'play' || m.key !== v.phaseAt || m.turn !== v.turn) return view;
    const held = m.held ?? [];
    const sheet = p.done && m.last ? { ...p.sheet, [m.last]: m.pts ?? 0 } : p.sheet;
    return { ...v, players: { ...v.players, [seat]: { ...p, dice: m.dice ?? [], held: [0, 1, 2, 3, 4].map((i) => !!held[i]), rolls: m.rolls ?? 0, last: m.last ?? '', sheet } } };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<YachtState>;
    const s: YachtSettings = { ...YACHT_DEFAULTS, ...(r.s ?? {}) };
    s.time = (Number(s.time) || YACHT_DEFAULTS.time) as YachtSettings['time'];
    s.bet = (Number(s.bet) || YACHT_DEFAULTS.bet) as YachtSettings['bet'];
    s.yachtPts = Number(s.yachtPts) === 100 ? 100 : 50;
    if (s.bonus !== 'off') s.bonus = 'on';
    const participants = r.participants ?? [];
    const players: Record<string, YPlayer> = {};
    for (const x of participants) {
      const p = (r.players?.[x] ?? {}) as Partial<YPlayer>;
      const held = p.held ?? [];
      players[x] = {
        dice: [...(p.dice ?? [])],
        held: [0, 1, 2, 3, 4].map((i) => !!held[i]),
        rolls: p.rolls ?? 0,
        done: !!p.done,
        sheet: { ...(p.sheet ?? {}) },
        last: p.last ?? '',
        ...(p.rolled ? { rolled: true } : {}),
      };
    }
    const shown: Record<string, YShown> = {};
    for (const [x, v] of Object.entries(r.shown ?? {})) shown[x] = { dice: [...(v?.dice ?? [])], cat: v?.cat ?? '', pts: v?.pts ?? 0 };
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'yacht', s, round: r.round ?? 0, turn: r.turn ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0,
      participants, players, shown, pot: r.pot ?? 0, totals: r.totals ?? {}, payout: r.payout ?? {}, ranking: r.ranking ?? [],
      winners: r.winners ?? [], proxy: r.proxy ?? {}, npcAt: r.npcAt ?? {}, bank, startNet: r.startNet ?? {},
      rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
