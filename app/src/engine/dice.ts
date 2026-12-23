// 주사위 마당 (설계안 1-1): 큰 수 대결 · 한 방 대결 · 목표 숫자 만들기 · 맞히기 · 족보 대결
// 다 같이 욕심 주사위 (확장안 2-2): 심판이 공용 주사위 하나를 굴리고, 각자 아무 때나 멈춰서 저금한다.
// 주사위 하나 (확장안 2장): 맞히기는 주사위 1개에서 질문이 늘고(구간 · 눈 하나), 한 방 대결은 늘 1개.
// 큰 수 대결도 1개를 고를 수 있다: 계산법 룰렛 없이 눈이 큰 사람이 이긴다 (다시 굴리기는 그대로).
// 배틀칩: 라운드마다 모두 같은 만큼 걸고(바닐라 10), 이긴 사람이 다 가진다 (설계안 7-6).
import { DICE_ABOUT } from '../data/gameAbout';
import { rngInt, rollDie } from './rng';
import {
  type Op, opValue, handOf, compareHands, handScore, evalExpr, validExpr, npcHold, npcAim, npcExpr, npcGreed, type Tok,
} from './diceMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export type Mode = 'big' | 'duel' | 'greed' | 'target' | 'guess' | 'hand';
/** 맞히기 질문. roulette = 라운드마다 룰렛 */
export type GuessQ = 'oddeven' | 'highlow' | 'zone' | 'face';
export type Dir = 'high' | 'low';

export interface DiceSettings {
  mode: Mode;
  dice: 1 | 2 | 3;
  /** 맞히기 질문 (주사위 1개에서만 구간 · 눈 하나) */
  q: 'roulette' | GuessQ;
  /** 한 방 대결에서 이기는 쪽 */
  dir: 'roulette' | Dir;
  /** 욕심 주사위: 먼저 닿으면 끝나는 점수 */
  goal: 30 | 50 | 100;
  /** 욕심 주사위: 꽝 눈 */
  bad: 1 | 6;
  rerolls: 0 | 1 | 2;
  ops: 'all' | 'basic' | 'sum' | 'prod';
  rounds: 3 | 5 | 10;
  range: 'easy' | 'normal' | 'hard';
  bet: 10 | 50 | 100;
  tie: 'reroll' | 'split';
}

export const DICE_DEFAULTS: DiceSettings = {
  mode: 'big', dice: 2, q: 'roulette', dir: 'roulette', goal: 50, bad: 1, rerolls: 1, ops: 'all', rounds: 5, range: 'normal', bet: 10, tie: 'reroll',
};

export const MODE_INFO: Record<Mode, { title: string; emoji: string; help: string }> = {
  big: { title: '큰 수 대결', emoji: '🔥', help: '라운드마다 룰렛이 계산법(합 · 곱 …)을 정해요. 굴리고, 마음에 안 들면 골라서 다시 굴려요. 결과가 가장 큰 사람이 걸린 배틀칩을 다 가져가요. 주사위 1개면 룰렛 없이 눈이 큰 사람이 이겨요. 남의 주사위는 모두 끝난 뒤 함께 열려요.' },
  duel: { title: '한 방 대결', emoji: '⚡', help: '주사위 하나씩, 딱 한 번 굴려요. 라운드마다 룰렛이 「큰 수가 이김」 또는 「작은 수가 이김」을 정해요. 이긴 사람이 걸린 배틀칩을 다 가져가요.' },
  greed: { title: '다 같이 욕심 주사위', emoji: '🐷', help: '심판이 주사위 하나를 계속 굴려요. 나온 눈은 아직 안 멈춘 모두의 이번 라운드 점수에 더해져요. 꽝(1)이 나오면 안 멈춘 사람은 이번 라운드 0점! 아무 때나 「✋ 멈춤」을 눌러 저금해요. 먼저 목표 점수에 닿으면 끝나고, 처음에 건 배틀칩을 순위대로 나눠요.' },
  target: { title: '목표 숫자 만들기', emoji: '🎯', help: '목표 숫자와 주사위가 나와요. 주사위를 모두 한 번씩 써서 + − × 로 목표에 가장 가까운 식을 만들어요. 같으면 먼저 낸 사람이 이겨요.' },
  guess: { title: '맞히기', emoji: '🔮', help: '굴리기 전에 답을 골라요: 홀/짝, 큼/작음. 주사위 1개면 구간(1·2 / 3·4 / 5·6)과 눈 하나(1~6)도 나와요. 맞힌 사람끼리 배틀칩을 나눠요. 어려운 질문일수록 맞힌 사람이 적어서 많이 가져가요. 아무도 못 맞히면 다음 라운드로 넘어가요(이월).' },
  hand: { title: '족보 대결', emoji: '👑', help: '주사위 3개. 세 개가 같음 > 연속(4-5-6이 최고) > 한 쌍 > 나머지 합. 골라서 다시 굴릴 수 있어요. 남의 주사위는 모두 끝난 뒤 함께 열려요.' },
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

export const PLAY_MS: Record<Mode, number> = { big: 25_000, duel: 15_000, greed: 5_000, hand: 25_000, guess: 15_000, target: 40_000 };
export const RESULT_MS = 5_000;
export const TIE_MS = 1_800;
const MAX_TIE = 3;
/** 욕심 주사위: 처음 들어올 때 거는 배틀칩 = 거는 배틀칩 × 5 */
export const GREED_STAKE_X = 5;
/** 욕심 주사위: 아무도 목표에 안 닿아도 이 라운드가 지나면 끝 */
export const GREED_MAX_ROUNDS = 30;

/** 주사위 n개일 때 나오는 질문 */
export const questionsFor = (n: number): GuessQ[] => (n === 1 ? ['oddeven', 'highlow', 'zone', 'face'] : ['oddeven', 'highlow']);
/** 질문의 답 고르기. 주사위 1개의 큼/작음은 4~6 / 1~3 이라 「딱」이 없다 */
export function guessChoices(q: GuessQ, n: number): string[] {
  switch (q) {
    case 'oddeven': return ['odd', 'even'];
    case 'highlow': return n === 1 ? ['high', 'low'] : ['high', 'low', 'exact'];
    case 'zone': return ['z12', 'z34', 'z56'];
    case 'face': return ['1', '2', '3', '4', '5', '6'];
  }
}
/** 높낮이 기준 (합). 주사위 1개는 3.5 */
export const guessLine = (dice: number) => (dice === 1 ? 3.5 : dice === 2 ? 7 : 10);
/** 굴린 주사위의 정답 */
export function guessAnswer(q: GuessQ, d: number[]): string {
  const sum = d.reduce((a, b) => a + b, 0);
  const line = guessLine(d.length);
  switch (q) {
    case 'oddeven': return sum % 2 === 1 ? 'odd' : 'even';
    case 'highlow': return sum > line ? 'high' : sum < line ? 'low' : 'exact';
    case 'zone': return sum <= 2 ? 'z12' : sum <= 4 ? 'z34' : 'z56';
    case 'face': return String(sum);
  }
}

/** 고를 수 없게 된 스위치를 고친다 (대기실은 보이는 첫 칸을 켠 것으로 보인다: 같은 규칙) */
export function fixSettings(s: DiceSettings): DiceSettings {
  let out = s;
  if (out.mode === 'target' && out.dice === 1) out = { ...out, dice: 2 };
  if (out.mode === 'guess' && out.dice !== 1 && (out.q === 'zone' || out.q === 'face')) out = { ...out, q: 'roulette' };
  return out;
}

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
  /** 욕심 주사위: 이번 라운드 점수 */
  run?: number;
  /** 욕심 주사위: 멈춤(저금) · 꽝 */
  out?: 'stop' | 'bust';
  /** 공개 화면에만: 굴리기는 했다 (눈은 결과 때 모두 함께 연다) */
  rolled?: boolean;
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
  /** 한 방 대결: 이번 라운드에 이기는 쪽 */
  dir: Dir | '';
  shared: number[];
  /** 욕심 주사위: 저금한 점수 */
  gTotal: Record<string, number>;
  /** 욕심 주사위: 이번 라운드에 굴린 눈 */
  gRolls: number[];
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
  | { type: 'submit'; expr: Tok[] }
  | { type: 'bank' }
  | { type: 'go' };

// ── 작은 도우미 ──
export const diceCount = (s: DiceSettings) => (s.mode === 'hand' ? 3 : s.mode === 'duel' || s.mode === 'greed' ? 1 : s.dice);
const rolls = (m: Mode) => m === 'big' || m === 'hand' || m === 'duel';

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
  if (st.s.mode === 'duel') {
    const v = (x: string) => rolls[x][0];
    const best = st.dir === 'low' ? Math.min(...have.map(v)) : Math.max(...have.map(v));
    return have.filter((x) => v(x) === best);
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
  if (st0.s.mode === 'greed') return startGreedRound(st0, ctx);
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
  let dir: Dir | '' = '';
  let shared: number[] = [];
  if (st.s.mode === 'big' && diceCount(st.s) === 1) {
    op = 'sum'; // 주사위 하나는 합 · 곱 · 합×곱이 모두 눈 그대로고, 차는 늘 0 → 룰렛 없이 눈
  } else if (st.s.mode === 'big') {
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
    if (st.s.q === 'roulette') {
      const qs = questionsFor(diceCount(st.s));
      const r = rngInt(rng, 0, qs.length - 1);
      rng = r.state;
      question = qs[r.value];
    } else question = st.s.q;
  } else if (st.s.mode === 'duel') {
    if (st.s.dir === 'roulette') {
      const r = rngInt(rng, 0, 1);
      rng = r.state;
      dir = r.value === 0 ? 'high' : 'low';
    } else dir = st.s.dir;
  }

  const players: Record<string, DicePlayer> = {};
  for (const seat of participants) {
    const d = rngInt(rng, 900, 2200);
    rng = d.state;
    players[seat] = { dice: [], left: st.s.mode === 'duel' ? 0 : st.s.rerolls, done: false, npcAt: ctx.now + d.value };
  }
  const round = st.round + 1;
  return {
    ...st,
    round, phase: 'play', phaseAt: ctx.now, deadline: ctx.now + PLAY_MS[st.s.mode],
    participants, players, op, target, question, dir, shared,
    tie: [], tieTries: 0, tieRolls: {},
    pot: st.s.bet * participants.length,
    bank, winners: [], payout: {}, rng,
    log: pushLog(log, { at: ctx.now, kind: 'round', n: round }),
  };
}

// ── 다 같이 욕심 주사위 ──
function startGreedRound(st0: DiceState, ctx: Ctx): DiceState {
  let st = st0;
  const reached = Object.values(st.gTotal).some((v) => v >= st.s.goal);
  if (reached || st.round >= GREED_MAX_ROUNDS) return greedFinal(st, ctx.now);
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length === 0) return { ...st, phase: 'wait', phaseAt: ctx.now, participants: [] };

  // 처음 들어오는 사람만 건다 (판 전체에 한 번)
  let log = st.log;
  let pot = st.pot;
  const gTotal = { ...st.gTotal };
  for (const seat of participants) st = ensureBank(st, ctx, seat);
  const bank = { ...st.bank };
  const stake = st.s.bet * GREED_STAKE_X;
  for (const seat of participants) {
    if (gTotal[seat] !== undefined) continue;
    let b = bank[seat];
    if (b.n < stake) {
      b = { n: b.n + LOAN, debt: b.debt + LOAN };
      log = pushLog(log, { at: ctx.now, kind: 'loan', seats: [seat], n: LOAN });
    }
    bank[seat] = { ...b, n: b.n - stake };
    pot += stake;
    gTotal[seat] = 0;
  }
  const players: Record<string, DicePlayer> = {};
  for (const seat of participants) players[seat] = { dice: [], left: 0, done: false, run: 0 };
  const round = st.round + 1;
  const next: DiceState = {
    ...st, round, phase: 'play', phaseAt: ctx.now, participants, players, op: '', target: 0, question: '', dir: '',
    shared: [], gRolls: [], gTotal, tie: [], tieTries: 0, tieRolls: {}, pot, bank, winners: [], payout: {},
    log: pushLog(log, { at: ctx.now, kind: 'round', n: round }),
  };
  return greedRoll(next, ctx.now);
}

/** 공용 주사위를 굴린다. 꽝이면 안 멈춘 사람은 이번 라운드 0점 */
function greedRoll(st: DiceState, now: number): DiceState {
  const d = rollDie(st.rng);
  let rng = d.state;
  const v = d.value;
  const bust = v === st.s.bad;
  const players = { ...st.players };
  for (const seat of st.participants) {
    const p = players[seat];
    if (!p || p.out) continue;
    if (bust) players[seat] = { ...p, run: 0, out: 'bust', done: true };
    else {
      const w = rngInt(rng, 900, 2200);
      rng = w.state;
      players[seat] = { ...p, run: (p.run ?? 0) + v, done: false, npcAt: now + w.value };
    }
  }
  const next: DiceState = { ...st, rng, players, shared: [v], gRolls: [...st.gRolls, v], deadline: now + PLAY_MS.greed };
  return greedActive(next).length === 0 ? greedRoundEnd(next, now) : next;
}

const greedActive = (st: DiceState) => st.participants.filter((x) => st.players[x] && !st.players[x].out);

function greedRoundEnd(st: DiceState, now: number): DiceState {
  // 이번 라운드에 가장 많이 저금한 사람 (왕관만, 배틀칩은 끝에)
  const banked = st.participants.filter((x) => st.players[x]?.out === 'stop' && (st.players[x].run ?? 0) > 0);
  const max = Math.max(0, ...banked.map((x) => st.players[x].run ?? 0));
  return { ...st, phase: 'result', phaseAt: now, winners: banked.filter((x) => (st.players[x].run ?? 0) === max), payout: {} };
}

/** 다 같이 결정했으면 다음 굴림 (남은 사람이 없으면 라운드 끝) */
function greedNext(st: DiceState, now: number): DiceState {
  if (!allDone(st)) return st;
  return greedActive(st).length === 0 ? greedRoundEnd(st, now) : greedRoll(st, now);
}

/** 순위대로 나누기: n명이면 1등부터 n−1 : n−2 : … : 0 몫. 같은 점수는 몫을 합쳐 똑같이 */
export function greedShares(totals: Record<string, number>, pot: number): { pay: Record<string, number>; first: string[] } {
  const seats = Object.keys(totals).sort((a, b) => totals[b] - totals[a] || (a < b ? -1 : 1));
  const n = seats.length;
  const pay: Record<string, number> = {};
  if (n === 0) return { pay, first: [] };
  const groups: string[][] = [];
  for (const x of seats) {
    const g = groups[groups.length - 1];
    if (g && totals[g[0]] === totals[x]) g.push(x);
    else groups.push([x]);
  }
  let pos = 0;
  const weight: Record<string, number> = {};
  for (const g of groups) {
    let w = 0;
    for (let i = 0; i < g.length; i++) w += n - 1 - (pos + i);
    for (const x of g) weight[x] = w / g.length;
    pos += g.length;
  }
  const W = Object.values(weight).reduce((a, b) => a + b, 0);
  let given = 0;
  for (const x of seats) {
    pay[x] = W === 0 ? Math.floor(pot / n) : Math.floor((pot * weight[x]) / W);
    given += pay[x];
  }
  // 나누고 남은 부스러기는 1등 쪽부터 1씩
  for (let i = 0; given < pot; i = (i + 1) % groups[0].length) {
    pay[groups[0][i]] += 1;
    given += 1;
  }
  return { pay, first: groups[0] };
}

function greedFinal(st: DiceState, now: number): DiceState {
  const { pay, first } = greedShares(st.gTotal, st.pot);
  const bank = { ...st.bank };
  for (const [x, n] of Object.entries(pay)) bank[x] = { ...(bank[x] ?? { n: 0, debt: 0 }), n: (bank[x]?.n ?? 0) + n };
  let log = st.log;
  if (first.length > 0) log = pushLog(log, { at: now, kind: 'dwin', seats: first, n: pay[first[0]] });
  return {
    ...st, phase: 'final', phaseAt: now, bank, pot: 0, winners: first, payout: pay,
    log: pushLog(log, { at: now, kind: 'final' }),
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
    case 'duel':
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
      const d = rollN(st.rng, diceCount(st.s));
      st = { ...st, rng: d.rng, shared: d.dice };
      const answer = guessAnswer((st.question || 'oddeven') as GuessQ, d.dice);
      return payout(st, ps.filter((x) => st.players[x]?.pick === answer), now);
    }
    case 'greed':
      return greedNext(st, now); // 욕심 주사위는 판 끝에 한 번에 나눈다 (여기 안 옴)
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
  if (rolls(st.s.mode)) {
    if (p.dice.length === 0) next = doRoll(st, seat);
    else if (p.left > 0) {
      const score = scoreFn(st);
      const h = npcHold(p.dice, score, level, st.rng);
      let keep = h.keep;
      // 어려움: 남의 주사위는 못 본다. 「몇 명과 겨루나」만 알고 이길 확률이 가장 높게 남긴다
      if (level === 'hard' && st.s.mode !== 'duel') {
        keep = npcAim(p.dice, score, `${st.s.mode}:${st.op}`, p.left, st.participants.length - 1, st.s.rerolls);
      }
      next = { ...st, rng: h.rng };
      next = keep ? doReroll(next, seat, keep) : setPlayer(next, seat, { done: true });
    } else next = setPlayer(st, seat, { done: true });
  } else if (st.s.mode === 'guess') {
    const q = (st.question || 'oddeven') as GuessQ;
    const all = guessChoices(q, diceCount(st.s));
    // 쉬움은 아무거나. 보통 · 어려움은 확률 높은 답만 (높낮이의 「딱」은 확률이 낮아서 안 고른다).
    // 주사위 1개는 답마다 확률이 같아서 모두 같다.
    const good = level === 'easy' ? all : all.filter((c) => c !== 'exact');
    const r = rngInt(st.rng, 0, good.length - 1);
    const rng = r.state;
    const choice = good[r.value];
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
  if (st.s.mode === 'greed') return greedNext(st, now);
  return allDone(st) ? resolve(st, now) : st;
}

/** 욕심 주사위 NPC · 대리 한 걸음: 멈출지 계속할지 */
function npcGreedStep(st: DiceState, seat: string, level: NpcLevel, now: number, proxy: boolean): DiceState {
  const p = st.players[seat];
  const others = Object.entries(st.gTotal).filter(([x]) => x !== seat).map(([, v]) => v);
  const total = st.gTotal[seat] ?? 0;
  const g = npcGreed(level, p.run ?? 0, total, st.s.goal, Math.max(0, ...others), st.s.bad, st.rng);
  let next = { ...st, rng: g.rng };
  next = g.stop ? greedBank(next, seat) : setPlayer(next, seat, { done: true });
  if (proxy && !p.proxy) next = { ...next, log: pushLog(next.log, { at: now, kind: 'proxy', seats: [seat] }) };
  return proxy ? setPlayer(next, seat, { proxy: true }) : next;
}

function greedBank(st: DiceState, seat: string): DiceState {
  const run = st.players[seat].run ?? 0;
  return setPlayer({ ...st, gTotal: { ...st.gTotal, [seat]: (st.gTotal[seat] ?? 0) + run } }, seat, { out: 'stop', done: true });
}

// ── 규칙 ──
export const dice: GameRules<DiceState, DiceAction, Partial<DiceSettings>> = {
  id: 'dice',
  title: '주사위 마당',
  rulesVersion: 5,
  defaultSettings: DICE_DEFAULTS,
  settingsSchema: [
    { key: 'mode', label: '모드', options: (Object.keys(MODE_INFO) as Mode[]).map((m) => ({ value: m, label: `${MODE_INFO[m].emoji} ${MODE_INFO[m].title}`, about: DICE_ABOUT[m] })) },
    // 같은 스위치를 모드에 따라 두 가지로 보인다 (주사위 1개는 맞히기에서만)
    { key: 'dice', label: '주사위 개수', options: [{ value: 2, label: '2개' }, { value: 3, label: '3개' }], showIf: (s) => s.mode === 'target' },
    { key: 'dice', label: '주사위 개수', options: [{ value: 1, label: '1개' }, { value: 2, label: '2개' }, { value: 3, label: '3개' }], showIf: (s) => s.mode === 'guess' || s.mode === 'big' },
    { key: 'q', label: '질문', options: [{ value: 'roulette', label: '🎰 룰렛' }, { value: 'oddeven', label: '홀 · 짝' }, { value: 'highlow', label: '큼 · 작음' }, { value: 'zone', label: '구간' }, { value: 'face', label: '눈 하나' }], showIf: (s) => s.mode === 'guess' && s.dice === 1 },
    { key: 'q', label: '질문', options: [{ value: 'roulette', label: '🎰 룰렛' }, { value: 'oddeven', label: '홀 · 짝' }, { value: 'highlow', label: '큼 · 작음' }], showIf: (s) => s.mode === 'guess' && s.dice !== 1 },
    { key: 'goal', label: '목표 점수', options: [{ value: 30, label: '30' }, { value: 50, label: '50' }, { value: 100, label: '100' }], showIf: (s) => s.mode === 'greed' },
    { key: 'bad', label: '꽝 눈', options: [{ value: 1, label: '⚀ 1' }, { value: 6, label: '⚅ 6' }], showIf: (s) => s.mode === 'greed' },
    { key: 'dir', label: '이기는 쪽', options: [{ value: 'roulette', label: '🎰 룰렛' }, { value: 'high', label: '큰 수' }, { value: 'low', label: '작은 수' }], showIf: (s) => s.mode === 'duel' },
    { key: 'rerolls', label: '다시 굴리기', options: [{ value: 0, label: '없음' }, { value: 1, label: '1번' }, { value: 2, label: '2번' }], showIf: (s) => s.mode === 'big' || s.mode === 'hand' },
    { key: 'ops', label: '룰렛 계산법', options: [{ value: 'all', label: '합 · 곱 · 합×곱 · 차' }, { value: 'basic', label: '합 · 곱' }, { value: 'sum', label: '합만' }, { value: 'prod', label: '곱만' }], showIf: (s) => s.mode === 'big' && s.dice !== 1 },
    { key: 'range', label: '목표 숫자', options: [{ value: 'easy', label: '쉬움 (2~20)' }, { value: 'normal', label: '보통 (10~50)' }, { value: 'hard', label: '어려움 (20~100)' }], showIf: (s) => s.mode === 'target' },
    { key: 'tie', label: '1등 동점', options: [{ value: 'reroll', label: '한 번 더 굴리기' }, { value: 'split', label: '나눠 갖기' }], showIf: (s) => s.mode === 'big' || s.mode === 'hand' || s.mode === 'duel' },
    { key: 'rounds', label: '라운드', options: [{ value: 3, label: '3' }, { value: 5, label: '5' }, { value: 10, label: '10' }], showIf: (s) => s.mode !== 'greed' },
    { key: 'bet', label: '거는 배틀칩', options: [{ value: 10, label: '10' }, { value: 50, label: '50' }, { value: 100, label: '100' }], showIf: (s) => s.mode !== 'greed' },
    { key: 'bet', label: '거는 배틀칩', help: '처음에 한 번, 이만큼 걸고 끝에 순위대로 나눠요', options: [{ value: 10, label: '50' }, { value: 50, label: '250' }, { value: 100, label: '500' }], showIf: (s) => s.mode === 'greed' },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: DiceSettings = fixSettings({ ...DICE_DEFAULTS, ...(settings ?? {}) });
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: DiceState = {
      game: 'dice', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], players: {},
      op: '', target: 0, question: '', dir: '', shared: [], gTotal: {}, gRolls: [], tie: [], tieTries: 0, tieRolls: {},
      pot: 0, carry: 0, bank, startNet, winners: [], payout: {}, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
    const p = st.players[seat];
    if (!st.participants.includes(seat) || !p) return { error: '이번 라운드는 다음부터 참가해요' };
    if (st.s.mode === 'greed') {
      if (p.out === 'stop') return { error: '벌써 저금했어요' };
      if (p.out === 'bust') return { error: '꽝! 다음 라운드를 기다려요' };
      if (a?.type === 'bank') {
        if ((p.run ?? 0) <= 0) return { error: '아직 저금할 점수가 없어요' };
        return greedNext(greedBank(st, seat), ctx.now);
      }
      if (a?.type === 'go') {
        if (p.done) return { error: '다음 굴림을 기다려요' };
        return greedNext(setPlayer(st, seat, { done: true }), ctx.now);
      }
      return { error: '이 모드에서는 「멈춤」이나 「계속」만 해요' };
    }
    if (p.done) return { error: '이번 라운드는 벌써 끝냈어요' };
    const mode = st.s.mode;
    let next: DiceState;
    switch (a?.type) {
      case 'roll':
        if (!rolls(mode)) return { error: '이 모드에서는 굴리지 않아요' };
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
        if (!guessChoices(q, diceCount(st.s)).includes(a.choice)) return { error: '고를 수 없는 답이에요' };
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
    if (st.s.mode === 'greed') {
      for (const seat of st.participants) {
        const p = next.players[seat];
        if (!p || p.done || p.out) continue;
        const info = ctx.seats.find((x) => x.id === seat);
        const isNpc = !!info?.isNpc;
        const proxy = !isNpc && (!info || needsProxy(info));
        if ((isNpc || proxy) && now >= (p.npcAt ?? 0)) next = npcGreedStep(next, seat, isNpc ? levelOf(ctx, seat) : 'normal', now, proxy);
        else if (timeUp) next = setPlayer(next, seat, { done: true }); // 안 고르면 계속
      }
      next = greedNext(next, now);
      return next === st ? null : next;
    }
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
        if (rolls(mode)) {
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
    // 고른 답 · 낸 식 · 각자 굴린 주사위는 결과 전까지 숨긴다 (내 것은 privateView 로).
    // 먼저 굴린 사람의 눈을 보고 다시 굴릴지 정하면 나중 사람만 이득이라서, 굴렸는지 · 끝냈는지만 알린다
    const hide = rolls(st.s.mode);
    const players: Record<string, DicePlayer> = {};
    for (const [seat, p] of Object.entries(st.players)) {
      const { pick, expr: _e, value: _v, at: _a, npcAt: _n, ...pub } = p;
      const seen: DicePlayer = pick ? { ...pub, pick: 'hidden' } : pub;
      players[seat] = hide ? { ...seen, dice: [], left: 0, rolled: p.dice.length > 0 } : seen;
    }
    return { ...rest, players };
  },

  privateView(st, seat) {
    const p = st.players[seat];
    if (st.phase !== 'play' || !p || st.s.mode === 'greed') return null;
    return { round: st.round, key: st.phaseAt, dice: p.dice, left: p.left, pick: p.pick ?? null, expr: p.expr ?? null, value: p.value ?? null };
  },

  withMine(view, priv, seat) {
    const v = view as DiceState;
    const m = priv as { round?: number; key?: number; dice?: number[]; left?: number } | null;
    const p = v.players?.[seat];
    // 지난 라운드 · 지난 게임의 것이 남아 있을 수 있어서 시작 시각까지 맞춰 본다
    if (!m || !p || v.phase !== 'play' || m.round !== v.round || m.key !== v.phaseAt || !rolls(v.s.mode)) return view;
    return { ...v, players: { ...v.players, [seat]: { ...p, dice: m.dice ?? [], left: m.left ?? 0 } } };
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
      dir: r.dir ?? '',
      gTotal: r.gTotal ?? {},
      gRolls: r.gRolls ?? [],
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
