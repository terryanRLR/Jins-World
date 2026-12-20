// 추이니우 (설계안 1-2): 각자 주사위 5개를 컵에 숨기고, 돌아가며 「모두 합쳐 ○가 N개 이상」을 부르거나 「카이!」로 지목한다.
// 바닐라 = 1 만능 · 부르기 · 카이. 짜이 · 페이 · 피 · 순쯔 · 바오쯔 · 주사위 빼기는 꺼진 스위치.
// 배틀칩: 진 사람이 이긴 사람에게 낸다 (바닐라 50, 설계안 7-6).
// 숨은 정보: 각자 주사위는 privateView 로만. 카이 전까지 publicView 에 넣지 않는다.
import { rngInt, rollDie } from './rng';
import {
  type Bid, type BidRules, type NpcInput, canBid, countIn, npcDecide, npcFanpi, safeBid,
} from './chuiniuMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface ChuiniuSettings {
  zhai: OnOff;
  fly: OnOff;
  pi: OnOff;
  shunzi: OnOff;
  baozi: OnOff;
  /** chips: 진 사람이 배틀칩을 낸다 · dice: 주사위를 하나 뺀다 (서양식) */
  lose: 'chips' | 'dice';
  /** 첫 부르기 최소 개수. 0 이면 인원 × 1.5 (올림) */
  firstMin: number;
  bet: number;
  time: 15 | 25 | 40;
  rounds: 3 | 5 | 10;
}

export const CHUINIU_DEFAULTS: ChuiniuSettings = {
  zhai: 'off', fly: 'off', pi: 'off', shunzi: 'off', baozi: 'off',
  lose: 'chips', firstMin: 0, bet: 50, time: 25, rounds: 5,
};

export const START_DICE = 5;
export const PI_MS = 15_000;
export const REVEAL_STEP_MS = 900;
export const REVEAL_END_MS = 1_500;
export const RESULT_MS = 4_000;

export const revealMs = (n: number) => REVEAL_STEP_MS * n + REVEAL_END_MS;

export interface CPlayer {
  dice: number[];
  /** 주사위 개수 (공개) */
  n: number;
  proxy?: boolean;
}

export interface ChuiniuState extends BaseState {
  game: 'chuiniu';
  s: ChuiniuSettings;
  round: number;
  phase: 'wait' | 'play' | 'pi' | 'reveal' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 이번 판에 하는 사람 (부르는 순서대로) */
  participants: string[];
  players: Record<string, CPlayer>;
  /** 주사위 빼기: 자리별 남은 주사위 */
  alive: Record<string, number>;
  /** 주사위 빼기: 다 잃은 순서 */
  out: string[];
  turn: string;
  bids: Bid[];
  firstMin: number;
  maxCount: number;
  caller: string;
  bidder: string;
  mult: number;
  counts: Record<string, number>;
  total: number;
  winners: string[];
  losers: string[];
  payout: Record<string, number>;
  lastLoser: string;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type ChuiniuAction =
  | { type: 'bid'; count: number; face: number; zhai?: boolean }
  | { type: 'kai'; pi?: boolean }
  | { type: 'fanpi'; yes: boolean };

export const bidRules = (s: ChuiniuSettings): BidRules => ({
  zhai: s.zhai === 'on',
  fly: s.zhai === 'on' && s.fly === 'on',
  shunzi: s.shunzi === 'on',
  baozi: s.baozi === 'on',
});

export const lastBid = (st: Pick<ChuiniuState, 'bids'>): Bid | null => st.bids[st.bids.length - 1] ?? null;
const totalDice = (st: ChuiniuState) => st.participants.reduce((a, x) => a + (st.players[x]?.n ?? 0), 0);

function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

function ensureBank(st: ChuiniuState, ctx: Ctx, seat: string): ChuiniuState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function thinkAt(st: ChuiniuState, now: number): ChuiniuState {
  const d = rngInt(st.rng, 900, 2200);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

function nextSeat(st: ChuiniuState, seat: string): string {
  const i = st.participants.indexOf(seat);
  return st.participants[(i + 1) % st.participants.length];
}

// ── 판 시작 ──
function startRound(st0: ChuiniuState, ctx: Ctx): ChuiniuState {
  let st = st0;
  const diceMode = st.s.lose === 'dice';
  const eligible = ctx.seats.filter((x) => x.role === 'player').map((x) => x.id);

  // 주사위 빼기: 처음 판에 앉은 사람만 주사위 5개로 시작한다
  if (diceMode && st.round === 0) {
    const alive: Record<string, number> = {};
    for (const x of eligible) alive[x] = START_DICE;
    st = { ...st, alive };
  }
  if (diceMode && st.round > 0) {
    const left = Object.entries(st.alive).filter(([, n]) => n > 0);
    if (left.length <= 1) return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  if (!diceMode && st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }

  const participants = ctx.seats
    .filter((x) => x.role === 'player' && !isSittingOut(x))
    .map((x) => x.id)
    .filter((x) => !diceMode || (st.alive[x] ?? 0) > 0);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };

  for (const seat of participants) st = ensureBank(st, ctx, seat);

  let rng = st.rng;
  const players: Record<string, CPlayer> = {};
  for (const seat of participants) {
    const n = diceMode ? st.alive[seat] : START_DICE;
    const dice: number[] = [];
    for (let i = 0; i < n; i++) {
      const r = rollDie(rng);
      rng = r.state;
      dice.push(r.value);
    }
    players[seat] = { dice, n };
  }

  // 첫 판은 방 만든 사람 다음 사람부터 (자리 id 가 들어온 순서라 첫 자리가 방 만든 사람), 다음 판은 진 사람부터
  const turn = st.round === 0
    ? participants[1 % participants.length]
    : participants.includes(st.lastLoser) ? st.lastLoser
      : participants.includes(st.winners[0] ?? '') ? st.winners[0] : participants[0];

  const total = participants.reduce((a, x) => a + players[x].n, 0);
  const auto = Math.ceil(participants.length * 1.5);
  const firstMin = Math.min(total, st.s.firstMin > 0 ? st.s.firstMin : auto);
  const maxCount = total + (st.s.baozi === 'on' ? participants.length : 0);
  const round = st.round + 1;

  return thinkAt({
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + st.s.time * 1000,
    participants, players, turn, bids: [], firstMin, maxCount,
    caller: '', bidder: '', mult: 1, counts: {}, total: 0, winners: [], losers: [], payout: {},
    rng, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  }, ctx.now);
}

// ── 부르기 · 카이 · 열기 ──
function doBid(st: ChuiniuState, seat: string, b: { count: number; face: number; zhai: boolean }, now: number): ChuiniuState {
  const bids = [...st.bids, { seat, count: b.count, face: b.face, zhai: b.zhai }];
  return thinkAt({ ...st, bids, turn: nextSeat(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function doKai(st: ChuiniuState, seat: string, pi: boolean, now: number): ChuiniuState {
  const prev = lastBid(st)!;
  const log = pushLog(st.log, { at: now, kind: pi ? 'pi' : 'kai', seats: [seat, prev.seat] });
  const next: ChuiniuState = { ...st, caller: seat, bidder: prev.seat, log };
  if (pi) return thinkAt({ ...next, phase: 'pi', phaseAt: now, deadline: now + PI_MS, mult: 2 }, now);
  return reveal(next, 1, now);
}

function pay(st: ChuiniuState, from: string, to: string, amount: number, now: number): ChuiniuState {
  const bank = { ...st.bank };
  let log = st.log;
  let b = bank[from] ?? { n: 0, debt: 0 };
  while (b.n < amount) {
    b = { n: b.n + LOAN, debt: b.debt + LOAN };
    log = pushLog(log, { at: now, kind: 'loan', seats: [from], n: LOAN });
  }
  bank[from] = { ...b, n: b.n - amount };
  const w = bank[to] ?? { n: 0, debt: 0 };
  bank[to] = { ...w, n: w.n + amount };
  return { ...st, bank, log };
}

function reveal(st0: ChuiniuState, mult: number, now: number): ChuiniuState {
  let st = st0;
  const bid = lastBid(st)!;
  const r = bidRules(st.s);
  const counts: Record<string, number> = {};
  let total = 0;
  for (const x of st.participants) {
    counts[x] = countIn(st.players[x]?.dice ?? [], bid.face, bid.zhai, r);
    total += counts[x];
  }
  const truth = total >= bid.count;
  const loser = truth ? st.caller : st.bidder;
  const winner = truth ? st.bidder : st.caller;
  let payout: Record<string, number> = {};
  let log = pushLog(st.log, { at: now, kind: 'cres', seats: [winner, loser], n: total });
  st = { ...st, log };
  if (st.s.lose === 'dice') {
    const left = Math.max(0, (st.alive[loser] ?? 0) - mult);
    const out = left === 0 && !st.out.includes(loser) ? [...st.out, loser] : st.out;
    if (left === 0) log = pushLog(st.log, { at: now, kind: 'cout', seats: [loser] });
    st = { ...st, alive: { ...st.alive, [loser]: left }, out, log };
    payout = { [loser]: -mult };
  } else {
    const amount = st.s.bet * mult;
    st = pay(st, loser, winner, amount, now);
    payout = { [winner]: amount, [loser]: -amount };
  }
  return {
    ...st, phase: 'reveal', phaseAt: now, deadline: 0, mult, counts, total,
    winners: [winner], losers: [loser], payout, lastLoser: loser,
  };
}

// ── NPC · 대리 ──
export function npcInput(st: ChuiniuState, seat: string): NpcInput {
  return {
    me: seat,
    myDice: st.players[seat]?.dice ?? [],
    totalDice: totalDice(st),
    bids: st.bids,
    rules: bidRules(st.s),
    firstMin: st.firstMin,
    maxCount: st.maxCount,
    pi: st.s.pi === 'on',
  };
}

function markProxy(st: ChuiniuState, seat: string, now: number): ChuiniuState {
  const p = st.players[seat];
  if (!p || p.proxy) return st;
  return {
    ...st,
    players: { ...st.players, [seat]: { ...p, proxy: true } },
    log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }),
  };
}

function npcTurn(st0: ChuiniuState, seat: string, level: NpcLevel, now: number): ChuiniuState {
  const d = npcDecide(npcInput(st0, seat), level, st0.rng);
  const st = { ...st0, rng: d.rng };
  const c = d.choice;
  if (c.type === 'kai' && st.bids.length > 0) return doKai(st, seat, c.pi && st.s.pi === 'on', now);
  if (c.type === 'bid') return doBid(st, seat, c, now);
  // 첫 부르기인데 카이를 골랐다 (있을 수 없지만): 무난하게 부른다
  const b = safeBid(npcInput(st, seat));
  return b ? doBid(st, seat, b, now) : st;
}

function timeUpTurn(st: ChuiniuState, seat: string, now: number): ChuiniuState {
  const b = safeBid(npcInput(st, seat));
  const marked = markProxy(st, seat, now);
  if (b) return doBid(marked, seat, b, now);
  return st.bids.length > 0 ? doKai(marked, seat, false, now) : marked;
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];

export const chuiniu: GameRules<ChuiniuState, ChuiniuAction, Partial<ChuiniuSettings>> = {
  id: 'chuiniu',
  title: '추이니우',
  rulesVersion: 1,
  defaultSettings: CHUINIU_DEFAULTS,
  settingsSchema: [
    { key: 'bet', label: '진 사람이 내는 배틀칩', options: [10, 20, 50, 100, 200].map((v) => ({ value: v, label: String(v) })), showIf: (s) => s.lose !== 'dice' },
    { key: 'rounds', label: '판 수', options: [{ value: 3, label: '3' }, { value: 5, label: '5' }, { value: 10, label: '10' }], showIf: (s) => s.lose !== 'dice' },
    { key: 'time', label: '제한시간', options: [{ value: 15, label: '15초' }, { value: 25, label: '25초' }, { value: 40, label: '40초' }] },
    { key: 'firstMin', label: '첫 부르기 최소', help: '자동은 인원 × 1.5 (올림)', options: [{ value: 0, label: '자동' }, ...[2, 3, 4, 5, 6, 8].map((v) => ({ value: v, label: `${v}개` }))] },
    { key: 'zhai', label: '짜이', help: '「짜이!」를 붙여 부르면 1이 만능이 아니에요', options: onOff },
    { key: 'fly', label: '페이', help: '짜이를 풀어요. 개수를 짜이 때의 2배 이상 불러야 해요', options: onOff, showIf: (s) => s.zhai === 'on' },
    { key: 'pi', label: '피 · 판피', help: '카이하면서 벌칙 2배, 받아쳐서 다시 2배', options: onOff },
    { key: 'shunzi', label: '순쯔', help: '내 주사위가 1-2-3-4-5면 0개로 쳐요', options: onOff },
    { key: 'baozi', label: '바오쯔', help: '내 5개가 다 같으면 1개 더 쳐 줘요', options: onOff },
    { key: 'lose', label: '지면', options: [{ value: 'chips', label: '배틀칩 내기' }, { value: 'dice', label: '주사위 1개 빼기' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: ChuiniuSettings = { ...CHUINIU_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: ChuiniuState = {
      game: 'chuiniu', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], players: {}, alive: {}, out: [], turn: '', bids: [], firstMin: 0, maxCount: 0,
      caller: '', bidder: '', mult: 1, counts: {}, total: 0, winners: [], losers: [], payout: {}, lastLoser: '',
      npcAt: 0, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'fanpi') {
      if (st.phase !== 'pi') return { error: '지금은 할 수 없어요' };
      if (seat !== st.bidder) return { error: '피를 받은 사람만 고를 수 있어요' };
      return reveal(st, a.yes ? 4 : 2, now);
    }
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    switch (a?.type) {
      case 'bid': {
        const b = { count: Number(a.count), face: Number(a.face), zhai: !!a.zhai };
        if (!canBid(lastBid(st), b, bidRules(st.s), st.firstMin, st.maxCount)) {
          return { error: st.bids.length === 0 ? `처음에는 ${st.firstMin}개 이상 불러야 해요` : '개수나 눈을 더 올려야 해요' };
        }
        return doBid(st, seat, b, now);
      }
      case 'kai':
        if (st.bids.length === 0) return { error: '아직 아무도 안 불렀어요' };
        if (a.pi && st.s.pi !== 'on') return { error: '피는 꺼져 있어요' };
        return doKai(st, seat, !!a.pi, now);
      default:
        return { error: '모르는 행동이에요' };
    }
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'reveal') {
      return now >= st.phaseAt + revealMs(st.participants.length) ? { ...st, phase: 'result', phaseAt: now } : null;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;

    // play · pi: 지금 고를 사람이 NPC 거나 자리를 비웠으면 대신, 시간이 다 되면 무난하게
    const actor = st.phase === 'pi' ? st.bidder : st.turn;
    const info = ctx.seats.find((x) => x.id === actor);
    const isNpc = !!info?.isNpc;
    const proxy = !isNpc && (!info || needsProxy(info));
    if ((isNpc || proxy) && now >= st.npcAt) {
      const base = proxy ? markProxy(st, actor, now) : st;
      const level = isNpc ? levelOf(ctx, actor) : 'normal';
      if (st.phase === 'pi') {
        const f = npcFanpi(npcInput(base, actor), level, base.rng);
        return reveal({ ...base, rng: f.rng }, f.fanpi ? 4 : 2, now);
      }
      return npcTurn(base, actor, level, now);
    }
    if (now >= st.deadline) {
      if (st.phase === 'pi') return reveal(st, 2, now);
      return timeUpTurn(st, actor, now);
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, ...rest } = st;
    if (st.phase !== 'play' && st.phase !== 'pi') return rest;
    // 카이 전에는 컵 속 주사위를 숨긴다 (내 것은 privateView 로)
    const players: Record<string, CPlayer> = {};
    for (const [seat, p] of Object.entries(st.players)) players[seat] = { dice: [], n: p.n, ...(p.proxy ? { proxy: true } : {}) };
    return { ...rest, players };
  },

  privateView(st, seat) {
    const p = st.players[seat];
    if (!p || !st.participants.includes(seat) || (st.phase !== 'play' && st.phase !== 'pi')) return null;
    return { round: st.round, dice: p.dice };
  },

  chips(st) {
    return st.s.lose === 'dice' ? null : st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<ChuiniuState>;
    const players: Record<string, CPlayer> = {};
    for (const [seat, p] of Object.entries(r.players ?? {})) {
      players[seat] = { ...p, dice: p?.dice ?? [], n: p?.n ?? 0 };
    }
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const s = { ...CHUINIU_DEFAULTS, ...(r.s ?? {}) };
    s.firstMin = Number(s.firstMin) || 0;
    s.bet = Number(s.bet) || CHUINIU_DEFAULTS.bet;
    return {
      game: 'chuiniu',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      players,
      alive: r.alive ?? {},
      out: r.out ?? [],
      turn: r.turn ?? '',
      bids: (r.bids ?? []).map((b) => ({ seat: b.seat, count: b.count, face: b.face, zhai: !!b.zhai })),
      firstMin: r.firstMin ?? 0,
      maxCount: r.maxCount ?? 0,
      caller: r.caller ?? '',
      bidder: r.bidder ?? '',
      mult: r.mult ?? 1,
      counts: r.counts ?? {},
      total: r.total ?? 0,
      winners: r.winners ?? [],
      losers: r.losers ?? [],
      payout: r.payout ?? {},
      lastLoser: r.lastLoser ?? '',
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
