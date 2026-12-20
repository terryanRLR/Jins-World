// 주사위 마당 (설계안 1-1): 큰 수 대결 · 목표 숫자 만들기 · 홀짝/높낮이 맞히기 · 족보 대결
// 배틀칩: 라운드마다 모두 같은 만큼 걸고(바닐라 10), 이긴 사람이 다 가진다 (설계안 7-6).
import { rngInt, rollDie } from './rng';
import {
  type Op, opValue, handOf, compareHands, handScore, evalExpr, validExpr, npcHold, npcExpr, type Tok,
} from './diceMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export type Mode = 'big' | 'target' | 'guess' | 'hand';

export interface DiceSettings {
  mode: Mode;
  dice: 2 | 3;
  rerolls: 0 | 1 | 2;
  ops: 'all' | 'basic' | 'sum' | 'prod';
  rounds: 3 | 5 | 10;
  range: 'easy' | 'normal' | 'hard';
  bet: 10 | 50 | 100;
  tie: 'reroll' | 'split';
}

export const DICE_DEFAULTS: DiceSettings = {
  mode: 'big', dice: 2, rerolls: 1, ops: 'all', rounds: 5, range: 'normal', bet: 10, tie: 'reroll',
};

export const MODE_INFO: Record<Mode, { title: string; emoji: string; help: string }> = {
  big: { title: '큰 수 대결', emoji: '🔥', help: '라운드마다 룰렛이 계산법(합 · 곱 …)을 정해요. 굴리고, 마음에 안 들면 골라서 다시 굴려요. 결과가 가장 큰 사람이 걸린 배틀칩을 다 가져가요.' },
  target: { title: '목표 숫자 만들기', emoji: '🎯', help: '목표 숫자와 주사위가 나와요. 주사위를 모두 한 번씩 써서 + − × 로 목표에 가장 가까운 식을 만들어요. 같으면 먼저 낸 사람이 이겨요.' },
  guess: { title: '홀짝 · 높낮이', emoji: '🔮', help: '굴리기 전에 홀/짝 또는 큼/작음/딱을 골라요. 맞힌 사람끼리 배틀칩을 나눠요. 아무도 못 맞히면 다음 라운드로 넘어가요(이월).' },
  hand: { title: '족보 대결', emoji: '👑', help: '주사위 3개. 세 개가 같음 > 연속(4-5-6이 최고) > 한 쌍 > 나머지 합. 골라서 다시 굴릴 수 있어요.' },
};

const OPS_BY: Record<DiceSettings['ops'], Op[]> = {
  all: ['sum', 'prod', 'sumprod', 'range'],
  basic: ['sum', 'prod'],
  sum: ['sum'],
  prod: ['prod'],
};

const RANGE: Record<DiceSettings['range'], [number, number]> = {
  easy: [2, 20], normal: [10, 50], hard: [20, 100],
};

export const PLAY_MS: Record<Mode, number> = { big: 25_000, hand: 25_000, guess: 15_000, target: 40_000 };
export const RESULT_MS = 5_000;
export const TIE_MS = 1_800;
const MAX_TIE = 3;

export type GuessQ = 'oddeven' | 'highlow';
export const GUESS_CHOICES: Record<GuessQ, string[]> = { oddeven: ['odd', 'even'], highlow: ['high', 'low', 'exact'] };
export const guessLine = (dice: number) => (dice === 2 ? 7 : 10);

export interface DicePlayer {
  dice: number[];
  left: number;
  done: boolean;
  pick?: string;
  expr?: Tok[];
  value?: number;
  at?: number;
  proxy?: boolean;
  npcAt?: number;
}

export interface DiceState extends BaseState {
  game: 'dice';
  s: DiceSettings;
  round: number;
  phase: 'wait' | 'play' | 'tiebreak' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  players: Record<string, DicePlayer>;
  op: Op | '';
  target: number;
  question: GuessQ | '';
  shared: number[];
  tie: string[];
  tieTries: number;
  tieRolls: Record<string, number[]>;
  pot: number;
  carry: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  winners: string[];
  payout: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type DiceAction =
  | { type: 'roll' }
  | { type: 'reroll'; keep: boolean[] }
  | { type: 'stand' }
  | { type: 'pick'; choice: string }
  | { type: 'submit'; expr: Tok[] };

// ── 작은 도우미 ──
const diceCount = (s: DiceSettings) => (s.mode === 'hand' ? 3 : s.dice);

function rollN(rng: number, n: number): { dice: number[]; rng: number } {
  const dice: number[] = [];
  let r = rng;
  for (let i = 0; i < n; i++) {
    const x = rollDie(r);
    dice.push(x.value);
    r = x.state;
  }
  return { dice, rng: r };
}

function scoreFn(st: DiceState): (d: number[]) => number {
  return st.s.mode === 'hand' ? handScore : (d) => opValue((st.op || 'sum') as Op, d);
}

/** 큰 수 · 족보: 가장 좋은 사람들 */
function bestOf(st: DiceState, rolls: Record<string, number[]>, seats: string[]): string[] {
  const have = seats.filter((x) => (rolls[x]?.length ?? 0) > 0);
  if (have.length === 0) return [];
  if (st.s.mode === 'hand') {
    let best = have[0];
    for (const x of have) if (compareHands(handOf(rolls[x]), handOf(rolls[best])) > 0) best = x;
    return have.filter((x) => compareHands(handOf(rolls[x]), handOf(rolls[best])) === 0);
  }
  const v = (x: string) => opValue((st.op || 'sum') as Op, rolls[x]);
  const max = Math.max(...have.map(v));
  return have.filter((x) => v(x) === max);
}

function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}

function ensureBank(st: DiceState, ctx: Ctx, seat: string): DiceState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function allDone(st: DiceState): boolean {
  return st.participants.every((x) => st.players[x]?.done);
}

// ── 라운드 ──
function startRound(st0: DiceState, ctx: Ctx): DiceState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length === 0) return { ...st, phase: 'wait', phaseAt: ctx.now, participants: [] };

  // 배틀칩 걸기 (모자라면 가족 대출)
  let log = st.log;
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const bank = { ...st.bank };
  for (const seat of participants) {
    let b = bank[seat];
    if (b.n < st.s.bet) {
      b = { n: b.n + LOAN, debt: b.debt + LOAN };
      log = pushLog(log, { at: ctx.now, kind: 'loan', seats: [seat], n: LOAN });
    }
    bank[seat] = { ...b, n: b.n - st.s.bet };
  }

  let rng = st.rng;
  let op: Op | '' = '';
  let target = 0;
  let question: GuessQ | '' = '';
  let shared: number[] = [];
  if (st.s.mode === 'big') {
    const ops = OPS_BY[st.s.ops];
    const r = rngInt(rng, 0, ops.length - 1);
    rng = r.state;
    op = ops[r.value];
  } else if (st.s.mode === 'target') {
    const [lo, hi] = RANGE[st.s.range];
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    target = r.value;
    const d = rollN(rng, diceCount(st.s));
    rng = d.rng;
    shared = d.dice;
  } else if (st.s.mode === 'guess') {
    const r = rngInt(rng, 0, 1);
    rng = r.state;
    question = r.value === 0 ? 'oddeven' : 'highlow';
  }

  const players: Record<string, DicePlayer> = {};
  for (const seat of participants) {
    const d = rngInt(rng, 900, 2200);
    rng = d.state;
    players[seat] = { dice: [], left: st.s.rerolls, done: false, npcAt: ctx.now + d.value };
  }
  const round = st.round + 1;
  return {
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + PLAY_MS[st.s.mode],
    participants, players, op, target, question, shared,
    tie: [], tieTries: 0, tieRolls: {},
    pot: st.s.bet * participants.length,
    bank, winners: [], payout: {}, rng,
    log: pushLog(log, { at: ctx.now, kind: 'round', n: round }),
  };
}

function payout(st: DiceState, winners: string[], now: number): DiceState {
  const total = st.pot + st.carry;
  if (winners.length === 0) {
    return {
      ...st, phase: 'result', phaseAt: now, winners: [], payout: {}, pot: 0, carry: total,
      log: pushLog(st.log, { at: now, kind: 'carry', n: total }),
    };
  }
  const each = Math.floor(total / winners.length);
  const bank = { ...st.bank };
  const pay: Record<string, number> = {};
  for (const w of winners) {
    bank[w] = { ...(bank[w] ?? { n: 0, debt: 0 }), n: (bank[w]?.n ?? 0) + each };
    pay[w] = each;
  }
  return {
    ...st, phase: 'result', phaseAt: now, winners, payout: pay, bank, pot: 0,
    carry: total - each * winners.length,
    log: pushLog(st.log, { at: now, kind: 'dwin', seats: winners, n: each }),
  };
}

function resolve(st0: DiceState, now: number): DiceState {
  let st = st0;
  const ps = st.participants;
  switch (st.s.mode) {
    case 'big':
    case 'hand': {
      const rolls = Object.fromEntries(ps.map((x) => [x, st.players[x]?.dice ?? []]));
      const best = bestOf(st, rolls, ps);
      if (best.length > 1 && st.s.tie === 'reroll') {
        return { ...st, phase: 'tiebreak', phaseAt: now, tie: best, tieTries: 0, tieRolls: {},
          log: pushLog(st.log, { at: now, kind: 'tie', seats: best }) };
      }
      return payout(st, best, now);
    }
    case 'target': {
      const subs = ps.filter((x) => typeof st.players[x]?.value === 'number');
      if (subs.length === 0) return payout(st, [], now);
      const dist = (x: string) => Math.abs((st.players[x].value as number) - st.target);
      const min = Math.min(...subs.map(dist));
      const close = subs.filter((x) => dist(x) === min);
      const first = Math.min(...close.map((x) => st.players[x].at ?? 0));
      return payout(st, close.filter((x) => (st.players[x].at ?? 0) === first), now);
    }
    case 'guess': {
      const d = rollN(st.rng, st.s.dice);
      st = { ...st, rng: d.rng, shared: d.dice };
      const sum = d.dice.reduce((a, b) => a + b, 0);
      const line = guessLine(st.s.dice);
      const answer = st.question === 'oddeven'
        ? (sum % 2 === 1 ? 'odd' : 'even')
        : sum > line ? 'high' : sum < line ? 'low' : 'exact';
      return payout(st, ps.filter((x) => st.players[x]?.pick === answer), now);
    }
  }
}

// ── 한 걸음 (사람 행동 · NPC · 대리가 함께 쓴다) ──
function setPlayer(st: DiceState, seat: string, patch: Partial<DicePlayer>): DiceState {
  return { ...st, players: { ...st.players, [seat]: { ...st.players[seat], ...patch } } };
}

function doRoll(st: DiceState, seat: string): DiceState {
  const d = rollN(st.rng, diceCount(st.s));
  const left = st.players[seat].left;
  return setPlayer({ ...st, rng: d.rng }, seat, { dice: d.dice, done: left <= 0 });
}

function doReroll(st: DiceState, seat: string, keep: boolean[]): DiceState {
  const p = st.players[seat];
  const dice = [...p.dice];
  let rng = st.rng;
  keep.forEach((k, i) => {
    if (!k) {
      const r = rollDie(rng);
      rng = r.state;
      dice[i] = r.value;
    }
  });
  const left = p.left - 1;
  return setPlayer({ ...st, rng }, seat, { dice, left, done: left <= 0 });
}

function npcStep(st: DiceState, seat: string, level: NpcLevel, now: number, proxy: boolean): DiceState {
  const p = st.players[seat];
  let next = st;
  if (st.s.mode === 'big' || st.s.mode === 'hand') {
    if (p.dice.length === 0) next = doRoll(st, seat);
    else if (p.left > 0) {
      const h = npcHold(p.dice, scoreFn(st), level, st.rng);
      next = { ...st, rng: h.rng };
      next = h.keep ? doReroll(next, seat, h.keep) : setPlayer(next, seat, { done: true });
    } else next = setPlayer(st, seat, { done: true });
  } else if (st.s.mode === 'guess') {
    const q = (st.question || 'oddeven') as GuessQ;
    let choice: string;
    let rng = st.rng;
    if (level === 'easy') {
      const r = rngInt(rng, 0, GUESS_CHOICES[q].length - 1);
      rng = r.state;
      choice = GUESS_CHOICES[q][r.value];
    } else {
      const r = rngInt(rng, 0, 1); // 둘은 확률이 같다 (높낮이의 「딱」은 확률이 낮아서 안 고른다)
      rng = r.state;
      choice = GUESS_CHOICES[q][r.value];
    }
    next = setPlayer({ ...st, rng }, seat, { pick: choice, done: true });
  } else {
    const e = npcExpr(st.shared, st.target, level, st.rng);
    next = setPlayer({ ...st, rng: e.rng }, seat, { expr: e.expr, value: evalExpr(e.expr)!, at: now, done: true });
  }
  // 자리 비운 사람 대신 처음 둘 때 한 번 기록한다 (놓친 일 요약)
  if (proxy && !p.proxy) next = { ...next, log: pushLog(next.log, { at: now, kind: 'proxy', seats: [seat] }) };
  const d = rngInt(next.rng, 900, 2200);
  return setPlayer({ ...next, rng: d.state }, seat, { npcAt: now + d.value, ...(proxy ? { proxy: true } : {}) });
}

function finishIfDone(st: DiceState, now: number): DiceState {
  return allDone(st) ? resolve(st, now) : st;
}

// ── 규칙 ──
export const dice: GameRules<DiceState, DiceAction, Partial<DiceSettings>> = {
  id: 'dice',
  title: '주사위 마당',
  rulesVersion: 1,
  defaultSettings: DICE_DEFAULTS,
  settingsSchema: [
    { key: 'mode', label: '모드', options: (Object.keys(MODE_INFO) as Mode[]).map((m) => ({ value: m, label: `${MODE_INFO[m].emoji} ${MODE_INFO[m].title}` })) },
    { key: 'dice', label: '주사위 개수', options: [{ value: 2, label: '2개' }, { value: 3, label: '3개' }], showIf: (s) => s.mode !== 'hand' },
    { key: 'rerolls', label: '다시 굴리기', options: [{ value: 0, label: '없음' }, { value: 1, label: '1번' }, { value: 2, label: '2번' }], showIf: (s) => s.mode === 'big' || s.mode === 'hand' },
    { key: 'ops', label: '룰렛 계산법', options: [{ value: 'all', label: '합 · 곱 · 합×곱 · 차' }, { value: 'basic', label: '합 · 곱' }, { value: 'sum', label: '합만' }, { value: 'prod', label: '곱만' }], showIf: (s) => s.mode === 'big' },
    { key: 'range', label: '목표 숫자', options: [{ value: 'easy', label: '쉬움 (2~20)' }, { value: 'normal', label: '보통 (10~50)' }, { value: 'hard', label: '어려움 (20~100)' }], showIf: (s) => s.mode === 'target' },
    { key: 'tie', label: '1등 동점', options: [{ value: 'reroll', label: '한 번 더 굴리기' }, { value: 'split', label: '나눠 갖기' }], showIf: (s) => s.mode === 'big' || s.mode === 'hand' },
    { key: 'rounds', label: '라운드', options: [{ value: 3, label: '3' }, { value: 5, label: '5' }, { value: 10, label: '10' }] },
    { key: 'bet', label: '거는 배틀칩', options: [{ value: 10, label: '10' }, { value: 50, label: '50' }, { value: 100, label: '100' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: DiceSettings = { ...DICE_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: DiceState = {
      game: 'dice', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], players: {},
      op: '', target: 0, question: '', shared: [], tie: [], tieTries: 0, tieRolls: {},
      pot: 0, carry: 0, bank, startNet, winners: [], payout: {}, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    const p = st.players[seat];
    if (!st.participants.includes(seat) || !p) return { error: '이번 라운드는 다음부터 참가해요' };
    if (p.done) return { error: '이번 라운드는 벌써 끝냈어요' };
    const mode = st.s.mode;
    let next: DiceState;
    switch (a?.type) {
      case 'roll':
        if (mode !== 'big' && mode !== 'hand') return { error: '이 모드에서는 굴리지 않아요' };
        if (p.dice.length > 0) return { error: '벌써 굴렸어요' };
        next = doRoll(st, seat);
        break;
      case 'reroll': {
        if (mode !== 'big' && mode !== 'hand') return { error: '이 모드에서는 다시 굴리지 않아요' };
        if (p.dice.length === 0) return { error: '먼저 굴려 주세요' };
        if (p.left <= 0) return { error: '다시 굴리기를 다 썼어요' };
        const keep = Array.isArray(a.keep) ? a.keep.map(Boolean) : [];
        if (keep.length !== p.dice.length) return { error: '주사위를 다시 골라 주세요' };
        if (keep.every((k) => k)) return { error: '다시 굴릴 주사위를 골라 주세요' };
        next = doReroll(st, seat, keep);
        break;
      }
      case 'stand':
        if (p.dice.length === 0) return { error: '먼저 굴려 주세요' };
        next = setPlayer(st, seat, { done: true });
        break;
      case 'pick': {
        if (mode !== 'guess') return { error: '이 모드에서는 고르지 않아요' };
        const q = (st.question || 'oddeven') as GuessQ;
        if (!GUESS_CHOICES[q].includes(a.choice)) return { error: '고를 수 없는 답이에요' };
        next = setPlayer(st, seat, { pick: a.choice, done: true });
        break;
      }
      case 'submit': {
        if (mode !== 'target') return { error: '이 모드에서는 식을 내지 않아요' };
        const expr = Array.isArray(a.expr) ? a.expr : [];
        if (!validExpr(expr, st.shared)) return { error: '주사위를 모두 한 번씩 써서 식을 만들어 주세요' };
        next = setPlayer(st, seat, { expr, value: evalExpr(expr)!, at: ctx.now, done: true });
        break;
      }
      default:
        return { error: '모르는 행동이에요' };
    }
    return finishIfDone(next, ctx.now);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'tiebreak') {
      if (now < st.phaseAt + TIE_MS) return null;
      let rng = st.rng;
      const tieRolls: Record<string, number[]> = {};
      for (const seat of st.tie) {
        const d = rollN(rng, diceCount(st.s));
        rng = d.rng;
        tieRolls[seat] = d.dice;
      }
      const next = { ...st, rng, tieRolls };
      const best = bestOf(next, tieRolls, st.tie);
      if (best.length === 1) return payout(next, best, now);
      if (st.tieTries + 1 < MAX_TIE) return { ...next, tie: best, tieTries: st.tieTries + 1, phaseAt: now };
      return payout(next, best, now);
    }

    // play: NPC 차례 · 자리 비운 사람 대리 · 제한시간
    let next = st;
    const timeUp = now >= st.deadline;
    for (const seat of st.participants) {
      const p = next.players[seat];
      if (!p || p.done) continue;
      const info = ctx.seats.find((x) => x.id === seat);
      const isNpc = !!info?.isNpc;
      const proxy = !isNpc && (!info || needsProxy(info));
      if ((isNpc || proxy) && now >= (p.npcAt ?? 0)) {
        next = npcStep(next, seat, isNpc ? levelOf(ctx, seat) : 'normal', now, proxy);
      } else if (timeUp) {
        // 시간이 다 됐다: 못 한 것은 대신 마무리
        const mode = next.s.mode;
        if (mode === 'big' || mode === 'hand') {
          next = p.dice.length === 0 ? setPlayer(doRoll(next, seat), seat, { proxy: true }) : next;
          next = setPlayer(next, seat, { done: true });
        } else if (mode === 'guess') {
          next = npcStep(next, seat, 'easy', now, true);
        } else {
          next = setPlayer(next, seat, { done: true }); // 식을 못 낸 사람은 이번 라운드 없음
        }
      }
    }
    if (allDone(next)) return resolve(next, now);
    return next === st ? null : next;
  },

  publicView(st) {
    const { rng: _rng, ...rest } = st;
    if (st.phase !== 'play') return rest;
    // 고른 답 · 낸 식은 결과 전까지 숨긴다 (내 것은 privateView 로)
    const players: Record<string, DicePlayer> = {};
    for (const [seat, p] of Object.entries(st.players)) {
      const { pick, expr: _e, value: _v, at: _a, npcAt: _n, ...pub } = p;
      players[seat] = pick ? { ...pub, pick: 'hidden' } : pub;
    }
    return { ...rest, players };
  },

  privateView(st, seat) {
    const p = st.players[seat];
    if (st.phase !== 'play' || !p || (!p.pick && !p.expr)) return null;
    return { round: st.round, pick: p.pick ?? null, expr: p.expr ?? null, value: p.value ?? null };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<DiceState>;
    const players: Record<string, DicePlayer> = {};
    for (const [seat, p] of Object.entries(r.players ?? {})) {
      players[seat] = { ...p, dice: p.dice ?? [], left: p.left ?? 0, done: !!p.done };
    }
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'dice',
      s: { ...DICE_DEFAULTS, ...(r.s ?? {}) },
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      players,
      op: r.op ?? '',
      target: r.target ?? 0,
      question: r.question ?? '',
      shared: r.shared ?? [],
      tie: r.tie ?? [],
      tieTries: r.tieTries ?? 0,
      tieRolls: r.tieRolls ?? {},
      pot: r.pot ?? 0,
      carry: r.carry ?? 0,
      bank,
      startNet: r.startNet ?? {},
      winners: r.winners ?? [],
      payout: r.payout ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
