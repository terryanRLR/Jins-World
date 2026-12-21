// 미니게임 마당 (설계안 1-5): 짧은 게임 일곱 가지. 「연속 모드」는 무작위로 5판을 이어 하고 총점으로 순위를 매긴다.
// 판정: 반응속도 · 연타 · 흔들기는 각자 폰에서 재고 결과 숫자만 보낸다 (인터넷이 느려도 공정).
//       눈치게임은 서버가 찍은 시각으로, 폭탄은 심판이 숨긴 타이머로 판정한다.
// 점수: 한 판에서 나보다 아래 순위인 사람 수. 끝나면 은행이 총점 순서대로 1등 50 · 2등 30 · 3등 10 을 준다 (설계안 7-6).
// 투표 · 밸런스 게임에는 NPC 가 끼지 않는다.
import { rngInt } from './rng';
import {
  type MiniKind, type Press, type Quiz, HUMAN_ONLY, KINDS, MASH_MAX, REACTION_FALSE, REACTION_MAX_MS, REACTION_MIN_MS,
  SHAKE_MAX, judgeNunchi, makeQuiz, npcMash, npcNunchiDelay, npcQuiz, npcReaction, npcShake, quizAnswer, rankBy, reactionValue,
  NUNCHI_SAME_MS,
  SOLO_KINDS,
} from './miniMath';
import { BALANCE_QUESTIONS, VOTE_QUESTIONS, WORD_TOPICS } from '../data/questions';
import {
  type ColorItem, type CourseKind, type FlagCmd, type Meteor, type OddItem, COURSE_KINDS, END_KINDS, clampResult, courseMs,
  courseValue, makeCakes, makeColors, makeFlags, makeLayout, makeMath, makeMeteors, makeOdd, makeTarget, npcCourse, npcCourseAt,
} from './miniCourse';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SeatInfo, type SettingDef,
  START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface MiniSettings {
  /** series = 연속 모드 (무작위), 아니면 한 가지만 */
  pick: 'series' | MiniKind;
  rounds: 3 | 5 | 7;
  /** 연속 모드에 흔들기왕을 넣나 (센서가 없는 폰이 있으면 끈다) */
  shake: OnOff;
  /** 은행 보너스: basic 50 · 30 · 10, double 100 · 60 · 20, off 없음 */
  bonus: 'basic' | 'double' | 'off';
  /** 폰 하나 모드: 한 명씩 해도 되는 게임만 (반응속도 · 연타 · 흔들기) */
  solo?: OnOff;
}

export const MINI_DEFAULTS: MiniSettings = { pick: 'series', rounds: 5, shake: 'on', bonus: 'basic' };

export const BONUS: Record<MiniSettings['bonus'], number[]> = { basic: [50, 30, 10], double: [100, 60, 20], off: [0, 0, 0] };

export const INTRO_MS = 4_000;
export const GO_MS = 10_000; // 연타 · 흔들기
export const GRACE_MS = 3_000; // 결과 숫자가 늦게 와도 받아 주는 시간
export const NUNCHI_MS = 12_000;
export const ASK_MS = 12_000;
export const VOTE_MS = 20_000;
export const PICK_MS = 15_000;
export const RESULT_MS = 6_000;
export const BOMB_MIN_MS = 20_000;
export const BOMB_MAX_MS = 40_000;
export const QUESTION_MAX = 40;
/** 폭탄 낱말 돌리기: 터지는 때 (판마다 무작위), 심사 시간, 낱말 길이 */
export const WORD_MIN_MS = 30_000;
export const WORD_MAX_MS = 50_000;
export const JUDGE_MS = 3_000;
export const WORD_MAX = 12;

export interface MiniState extends BaseState {
  game: 'minigames';
  s: MiniSettings;
  round: number;
  /** 지금까지 한 게임 (공개) */
  kinds: MiniKind[];
  kind: MiniKind | '';
  phase: 'wait' | 'intro' | 'ask' | 'go' | 'result' | 'final';
  phaseAt: number;
  /** go 가 끝나는 때 (서버 시각) */
  deadline: number;
  /** 이번 판에 하는 사람 */
  participants: string[];
  /** 각자 결과: 반응속도 ms(−1 부정출발) · 연타 · 흔들기 횟수 */
  res: Record<string, number>;
  proxy: Record<string, boolean>;
  /** 반응속도: 초록이 되는 서버 시각 */
  greenAt: number;
  /** 연타 · 흔들기: 시작과 끝 (서버 시각) */
  goAt: number;
  endAt: number;
  /** 같은 시드 코스 (모두 같은 문제): 스톱워치 목표 ms · 숫자 터치 배치 · 청기 백기 명령 · 색깔 함정 문제 */
  target: number;
  layout: number[];
  flags: FlagCmd[];
  colors: ColorItem[];
  /** 다른 색깔 찾기 · 암산 레이스 · 운석 피하기 · 시루떡 쌓기 코스 */
  odd: OddItem[];
  quizzes: Quiz[];
  meteors: Meteor[];
  cakes: number[];
  /** 눈치게임: 누른 것 (서버 시각) */
  presses: Press[];
  /** 폭탄 */
  holder: string;
  quiz: Quiz;
  passes: number;
  /** 폭탄이 터지는 시각 (숨은 정보) */
  explodeAt: number;
  loser: string;
  /** 폭탄 낱말 돌리기: 주제, 심사 중인 낱말, 넘어간 낱말, 가족 심사 (true 👍 · false 👎), 심사 마감 */
  topic: string;
  word: string;
  words: string[];
  judge: Record<string, boolean>;
  judgeEnd: number;
  /** 투표 · 밸런스 */
  question: string;
  optA: string;
  optB: string;
  custom: boolean;
  /** 누가 무엇을 골랐나 (숨은 정보: 익명) */
  votes: Record<string, string>;
  /** 골랐는지만 (공개) */
  voted: Record<string, boolean>;
  /** 공개: 결과 때만 채운다 */
  tally: Record<string, number>;
  /** NPC · 대리가 할 시각 (숨은 정보) */
  npcDue: Record<string, number>;
  /** 이번 판 순위 · 점수, 모두의 총점 */
  rank: Record<string, number>;
  pts: Record<string, number>;
  total: Record<string, number>;
  /** 끝날 때 받은 보너스 */
  bonus: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type MiniAction =
  | { type: 'result'; v: number }
  | { type: 'press'; at?: number }
  | { type: 'answer'; v: number }
  | { type: 'ask'; text: string }
  | { type: 'ready' }
  | { type: 'vote'; to: string }
  | { type: 'pick'; v: 'a' | 'b' }
  | { type: 'word'; text: string }
  | { type: 'judge'; ok: boolean };

const EMPTY_QUIZ: Quiz = { a: 0, op: '+', b: 0, choices: [] };

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}
/** NPC 이거나 자리를 비워서 NPC 가 대신 하는 자리 */
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? levelOf(ctx, seat) : 'normal' };
}

function ensureBank(st: MiniState, ctx: Ctx, seat: string): MiniState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

const players = (ctx: Ctx) => ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x));
const humansOf = (seats: SeatInfo[]) => seats.filter((x) => !x.isNpc).map((x) => x.id);

/** 이번에 할 수 있는 게임 */
export function allowedKinds(s: MiniSettings, humans: number): MiniKind[] {
  const base = s.pick === 'series' ? KINDS.filter((k) => k !== 'shake' || s.shake === 'on') : [s.pick];
  return base
    .filter((k) => !HUMAN_ONLY.includes(k) || humans >= 2)
    .filter((k) => s.solo !== 'on' || SOLO_KINDS.includes(k));
}

function markProxy(st: MiniState, seat: string, now: number): MiniState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 판 시작 ──
function startRound(st0: MiniState, ctx: Ctx): MiniState {
  let st = st0;
  if (st.round >= st.s.rounds) return finish(st, ctx.now);
  const seats = players(ctx);
  const humans = humansOf(seats);
  const allowed = allowedKinds(st.s, humans.length);
  if (seats.length < 2 || allowed.length === 0) return { ...st, phase: 'wait', phaseAt: ctx.now, participants: seats.map((x) => x.id) };
  // 연속 모드: 바로 앞 게임은 피해서 무작위로
  const prev = st.kinds[st.kinds.length - 1];
  const pool = allowed.length > 1 ? allowed.filter((k) => k !== prev) : allowed;
  const r = rngInt(st.rng, 0, pool.length - 1);
  const kind = pool[r.value];
  const participants = HUMAN_ONLY.includes(kind) ? humans : seats.map((x) => x.id);
  for (const seat of seats.map((x) => x.id)) st = ensureBank(st, ctx, seat);
  const total = { ...st.total };
  for (const seat of seats.map((x) => x.id)) total[seat] = total[seat] ?? 0;
  const round = st.round + 1;
  return {
    ...st, rng: r.state, round, kind, kinds: [...st.kinds, kind], phase: 'intro', phaseAt: ctx.now, deadline: 0,
    participants, res: {}, proxy: {}, greenAt: 0, goAt: 0, endAt: 0, target: 0, layout: [], flags: [], colors: [], odd: [], quizzes: [], meteors: [], cakes: [], presses: [], holder: '', quiz: EMPTY_QUIZ, passes: 0,
    explodeAt: 0, loser: '', topic: '', word: '', words: [], judge: {}, judgeEnd: 0, question: '', optA: '', optB: '', custom: false, votes: {}, voted: {}, tally: {}, npcDue: {},
    rank: {}, pts: {}, total,
    log: pushLog(st.log, { at: ctx.now, kind: 'mround', n: round }),
  };
}

/** 소개가 끝나면 게임마다 시작 */
function startGo(st0: MiniState, ctx: Ctx): MiniState {
  const now = ctx.now;
  let st: MiniState = { ...st0, phase: 'go', phaseAt: now, goAt: now };
  let rng = st.rng;
  const npcDue: Record<string, number> = {};
  const res: Record<string, number> = {};
  const autoSeats = st.participants.filter((x) => autoOf(ctx, x).auto);
  for (const x of autoSeats) if (!autoOf(ctx, x).npc) st = markProxy(st, x, now);
  switch (st.kind) {
    case 'reaction': {
      const g = rngInt(rng, 2000, 5000);
      rng = g.state;
      const greenAt = now + g.value;
      for (const x of autoSeats) {
        const r = npcReaction(autoOf(ctx, x).level, rng);
        rng = r.rng;
        npcDue[x] = greenAt + r.ms;
        res[`~${x}`] = r.ms; // 숨겨 둔 NPC 결과 (publicView 에서 뺀다)
      }
      return { ...st, rng, greenAt, deadline: greenAt + REACTION_MAX_MS + GRACE_MS, npcDue, res };
    }
    case 'mash':
    case 'shake': {
      const endAt = now + GO_MS;
      for (const x of autoSeats) {
        const r = st.kind === 'mash' ? npcMash(autoOf(ctx, x).level, rng) : npcShake(autoOf(ctx, x).level, rng);
        rng = r.rng;
        npcDue[x] = endAt + 300;
        res[`~${x}`] = r.n;
      }
      return { ...st, rng, endAt, deadline: endAt + GRACE_MS, npcDue, res };
    }
    case 'stopwatch':
    case 'touch':
    case 'flags':
    case 'colors':
    case 'oddcolor':
    case 'mathrace':
    case 'meteor':
    case 'stack': {
      // 같은 시드 코스: 모두 같은 문제를 각자 폰에서 재고 결과 숫자만 낸다
      let course: Partial<MiniState> = {};
      if (st.kind === 'oddcolor') { const o = makeOdd(rng); rng = o.rng; course = { odd: o.odd }; }
      if (st.kind === 'mathrace') { const m = makeMath(rng); rng = m.rng; course = { quizzes: m.quizzes }; }
      if (st.kind === 'meteor') { const m = makeMeteors(rng); rng = m.rng; course = { meteors: m.meteors }; }
      if (st.kind === 'stack') { const c = makeCakes(rng); rng = c.rng; course = { cakes: c.cakes }; }
      if (st.kind === 'stopwatch') { const t = makeTarget(rng); rng = t.rng; course = { target: t.target }; }
      if (st.kind === 'touch') { const l = makeLayout(rng); rng = l.rng; course = { layout: l.layout }; }
      if (st.kind === 'flags') { const f = makeFlags(rng); rng = f.rng; course = { flags: f.flags }; }
      if (st.kind === 'colors') { const c = makeColors(rng); rng = c.rng; course = { colors: c.colors }; }
      const kind = st.kind as CourseKind;
      const total = courseMs(kind, course.target ?? 0, course.flags?.length ?? 0);
      for (const x of autoSeats) {
        const r = npcCourse(kind, autoOf(ctx, x).level, rng, course.flags?.length);
        rng = r.rng;
        npcDue[x] = now + npcCourseAt(kind, r.v, total, course.target ?? 0);
        res[`~${x}`] = r.v;
      }
      const endAt = now + total;
      return { ...st, ...course, rng, endAt, deadline: endAt + GRACE_MS, npcDue, res };
    }
    case 'nunchi': {
      for (const x of autoSeats) {
        const r = npcNunchiDelay(autoOf(ctx, x).level, rng);
        rng = r.rng;
        npcDue[x] = now + r.ms;
      }
      return { ...st, rng, deadline: now + NUNCHI_MS, npcDue };
    }
    case 'bomb': {
      const h = rngInt(rng, 0, st.participants.length - 1);
      const t = rngInt(h.state, BOMB_MIN_MS, BOMB_MAX_MS);
      const q = makeQuiz(t.state);
      return scheduleBomb({ ...st, rng: q.rng, holder: st.participants[h.value], quiz: q.quiz, explodeAt: now + t.value, deadline: 0 }, ctx);
    }
    case 'wordbomb': {
      // 사람만: 주제에 맞는 낱말을 쓰면 나머지 가족이 3초 안에 👍 👎 로 심사한다
      const h = rngInt(rng, 0, st.participants.length - 1);
      const t = rngInt(h.state, WORD_MIN_MS, WORD_MAX_MS);
      const k = rngInt(t.state, 0, WORD_TOPICS.length - 1);
      return { ...st, rng: k.state, holder: st.participants[h.value], topic: WORD_TOPICS[k.value], explodeAt: now + t.value, deadline: 0, npcDue: {} };
    }
    case 'vote': {
      const q = rngInt(rng, 0, VOTE_QUESTIONS.length - 1);
      return { ...st, rng: q.state, phase: 'ask', question: VOTE_QUESTIONS[q.value], deadline: now + ASK_MS };
    }
    case 'balance': {
      const q = rngInt(rng, 0, BALANCE_QUESTIONS.length - 1);
      const [a, b] = BALANCE_QUESTIONS[q.value];
      return { ...st, rng: q.state, question: '둘 중 하나만 고른다면?', optA: a, optB: b, deadline: now + PICK_MS };
    }
    default:
      return st;
  }
}

/** 폭탄을 든 사람이 NPC 거나 자리를 비웠으면 답할 시각을 정한다 */
function scheduleBomb(st: MiniState, ctx: Ctx): MiniState {
  const a = autoOf(ctx, st.holder);
  if (!a.auto) return { ...st, npcDue: {} };
  const q = npcQuiz(a.level, st.rng);
  const right = q.right ? quizAnswer(st.quiz) : st.quiz.choices.find((c) => c !== quizAnswer(st.quiz)) ?? -1;
  let next: MiniState = { ...st, rng: q.rng, npcDue: { [st.holder]: ctx.now + q.ms }, res: { ...st.res, [`~${st.holder}`]: right } };
  if (!a.npc) next = markProxy(next, st.holder, ctx.now);
  return next;
}

function nextSeat(st: MiniState, seat: string): string {
  const i = st.participants.indexOf(seat);
  return st.participants[(i + 1) % st.participants.length];
}

// ── 판 끝 ──
function endRound(st: MiniState, now: number): MiniState {
  const values: Record<string, number> = {};
  const P = st.participants;
  let tally: Record<string, number> = {};
  let loser = st.loser;
  switch (st.kind) {
    case 'reaction':
      for (const x of P) values[x] = reactionValue(st.res[x]);
      break;
    case 'mash':
    case 'shake':
      for (const x of P) values[x] = st.res[x] ?? 0;
      break;
    case 'stopwatch':
    case 'touch':
    case 'flags':
    case 'colors':
    case 'oddcolor':
    case 'mathrace':
    case 'meteor':
    case 'stack':
      for (const x of P) values[x] = courseValue(st.kind, st.res[x]);
      break;
    case 'nunchi': {
      const groups = judgeNunchi(st.presses);
      const safe = new Set(groups.filter((g) => !g.clash).flatMap((g) => g.seats));
      for (const x of P) values[x] = safe.has(x) ? 1 : 0;
      break;
    }
    case 'bomb':
    case 'wordbomb':
      loser = st.holder;
      for (const x of P) values[x] = x === loser ? 0 : 1;
      break;
    case 'vote': {
      for (const to of Object.values(st.votes)) tally[to] = (tally[to] ?? 0) + 1;
      const top = Math.max(0, ...Object.values(tally));
      for (const x of P) values[x] = top > 0 && st.votes[x] && tally[st.votes[x]] === top ? 1 : 0;
      break;
    }
    case 'balance': {
      tally = { a: 0, b: 0 };
      for (const v of Object.values(st.votes)) tally[v] = (tally[v] ?? 0) + 1;
      const win = tally.a === tally.b ? '' : tally.a > tally.b ? 'a' : 'b';
      for (const x of P) {
        const v = st.votes[x];
        values[x] = !v ? 0 : win === '' || v === win ? 1 : 0;
      }
      break;
    }
    default:
      break;
  }
  const { rank, pts } = rankBy(values);
  const total = { ...st.total };
  for (const x of P) total[x] = (total[x] ?? 0) + pts[x];
  const best = P.filter((x) => rank[x] === 1 && P.some((y) => rank[y] > 1));
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, rank, pts, total, tally, loser, npcDue: {},
    log: pushLog(st.log, { at: now, kind: 'mres', seats: best, n: st.round }),
  };
}

function finish(st0: MiniState, now: number): MiniState {
  let st = st0;
  const totals: Record<string, number> = {};
  for (const x of Object.keys(st.total)) if (st.bank[x]) totals[x] = st.total[x];
  const { rank } = rankBy(totals);
  const b = BONUS[st.s.bonus] ?? BONUS.basic;
  const bonus: Record<string, number> = {};
  const bank = { ...st.bank };
  for (const [x, r] of Object.entries(rank)) {
    const amount = r <= 3 ? b[r - 1] : 0;
    if (amount > 0) {
      bonus[x] = amount;
      bank[x] = { ...bank[x], n: bank[x].n + amount };
    }
  }
  const top = Object.keys(rank).filter((x) => rank[x] === 1);
  return {
    ...st, phase: 'final', phaseAt: now, deadline: 0, bonus, bank, rank,
    log: pushLog(st.log, { at: now, kind: 'mfinal', seats: top }),
  };
}

// ── 행동 ──
function doPress(st: MiniState, seat: string, at: number, now: number): MiniState {
  // 서버가 찍은 시각을 쓴다. 이상하면(미래 · 너무 옛날) 받은 시각으로
  const t = Number.isFinite(at) && at <= now && at >= now - 5_000 && at >= st.goAt ? at : now;
  return { ...st, presses: [...st.presses, { seat, at: t }] };
}

function doAnswer(st: MiniState, v: number, ctx: Ctx): MiniState {
  const now = ctx.now;
  const right = v === quizAnswer(st.quiz);
  const q = makeQuiz(st.rng);
  const holder = right ? nextSeat(st, st.holder) : st.holder;
  const log = right ? st.log : pushLog(st.log, { at: now, kind: 'mmiss', seats: [st.holder] });
  return scheduleBomb({ ...st, rng: q.rng, quiz: q.quiz, holder, passes: st.passes + (right ? 1 : 0), log }, ctx);
}

/** 낱말 심사: 👎 가 👍 보다 많으면 다시 써야 한다. 아무도 안 누르거나 같으면 통과 */
export function judgeWord(st: MiniState, now: number): MiniState {
  const votes = Object.values(st.judge);
  const ups = votes.filter((v) => v).length;
  const downs = votes.length - ups;
  if (downs > ups) {
    return { ...st, word: '', judge: {}, judgeEnd: 0, log: pushLog(st.log, { at: now, kind: 'mnope', seats: [st.holder] }) };
  }
  return {
    ...st, words: [...st.words, st.word], word: '', judge: {}, judgeEnd: 0, holder: nextSeat(st, st.holder), passes: st.passes + 1,
  };
}

const setOpts = (opts: { value: string | number; label: string }[]) => opts;

export const minigames: GameRules<MiniState, MiniAction, Partial<MiniSettings>> = {
  id: 'minigames',
  title: '미니게임 마당',
  rulesVersion: 2,
  defaultSettings: MINI_DEFAULTS,
  settingsSchema: [
    { key: 'pick', label: '게임', help: '연속 모드는 무작위로 이어 해요', options: setOpts([
      { value: 'series', label: '연속 모드' }, { value: 'reaction', label: '🚦 반응속도' }, { value: 'nunchi', label: '👀 눈치게임' },
      { value: 'mash', label: '👆 연타왕' }, { value: 'shake', label: '📳 흔들기왕' }, { value: 'bomb', label: '💣 폭탄 돌리기' },
      { value: 'vote', label: '🗳️ 가족 투표' }, { value: 'balance', label: '⚖️ 밸런스' },
      { value: 'stopwatch', label: '⏱ 스톱워치' }, { value: 'touch', label: '🔢 숫자 터치' }, { value: 'flags', label: '🚩 청기 백기' },
      { value: 'colors', label: '🎨 색깔 함정' }, { value: 'oddcolor', label: '🔍 다른 색깔 찾기' }, { value: 'mathrace', label: '🧮 암산 레이스' },
      { value: 'meteor', label: '☄️ 운석 피하기' }, { value: 'stack', label: '🍰 시루떡 쌓기' }, { value: 'wordbomb', label: '🧨 폭탄 낱말 돌리기' },
    ]) },
    { key: 'rounds', label: '판 수', options: [3, 5, 7].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'shake', label: '흔들기왕 넣기', help: '연속 모드에서. 흔들기 센서가 없는 폰이 있으면 꺼요', options: [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }], showIf: (s) => (s.pick ?? 'series') === 'series' },
    { key: 'bonus', label: '은행 보너스', help: '총점 1 · 2 · 3등에게', options: [
      { value: 'basic', label: '50 · 30 · 10' }, { value: 'double', label: '100 · 60 · 20' }, { value: 'off', label: '없음' },
    ] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: MiniSettings = { ...MINI_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: MiniState = {
      game: 'minigames', s, round: 0, kinds: [], kind: '', phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], res: {}, proxy: {}, greenAt: 0, goAt: 0, endAt: 0, target: 0, layout: [], flags: [], colors: [], odd: [], quizzes: [], meteors: [], cakes: [], presses: [], holder: '', quiz: EMPTY_QUIZ, passes: 0,
      explodeAt: 0, loser: '', topic: '', word: '', words: [], judge: {}, judgeEnd: 0, question: '', optA: '', optB: '', custom: false, votes: {}, voted: {}, tally: {}, npcDue: {},
      rank: {}, pts: {}, total: {}, bonus: {}, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) {
      return { error: HUMAN_ONLY.includes(st.kind as MiniKind) ? '이번 게임은 사람만 해요' : '이번 판은 다음부터 참가해요' };
    }
    const late = () => ({ error: '시간이 지났어요' });
    switch (a?.type) {
      case 'result': {
        if (st.phase !== 'go' || !['reaction', 'mash', 'shake', ...COURSE_KINDS].includes(st.kind)) return { error: '지금은 할 수 없어요' };
        if (st.res[seat] !== undefined) return { error: '이미 냈어요' };
        if (now > st.deadline) return late();
        let v = Math.round(Number(a.v));
        if (!Number.isFinite(v)) return { error: '모르는 결과예요' };
        if (COURSE_KINDS.includes(st.kind as CourseKind)) {
          const kind = st.kind as CourseKind;
          v = clampResult(kind, v, st.flags.length);
          // 청기 백기 · 색깔 함정 · 다른 색깔 · 암산은 끝난 뒤에, 나머지는 시작한 뒤 언제든
          if (now < st.goAt || (END_KINDS.includes(kind) && now < st.endAt - 500)) return { error: '아직 끝나지 않았어요' };
          // 운석 피하기: 지난 시간보다 오래 버텼다고 할 수는 없다
          if (kind === 'meteor' && v > now - st.goAt + 1_500) return { error: '아직 끝나지 않았어요' };
        } else if (st.kind === 'reaction') {
          if (v !== REACTION_FALSE && (v < REACTION_MIN_MS || v > REACTION_MAX_MS)) v = REACTION_FALSE;
          // 초록 전에 온 결과는 부정출발만 받는다
          if (v !== REACTION_FALSE && now < st.greenAt) return { error: '아직 초록이 아니에요' };
        } else {
          v = Math.max(0, Math.min(v, st.kind === 'mash' ? MASH_MAX : SHAKE_MAX));
          if (now < st.endAt - 500) return { error: '아직 끝나지 않았어요' };
        }
        const res = { ...st.res, [seat]: v };
        const log = st.kind === 'reaction' && v === REACTION_FALSE ? pushLog(st.log, { at: now, kind: 'mfalse', seats: [seat] }) : st.log;
        return { ...st, res, log };
      }
      case 'press': {
        if (st.phase !== 'go' || st.kind !== 'nunchi') return { error: '지금은 할 수 없어요' };
        if (st.presses.some((p) => p.seat === seat)) return { error: '이미 눌렀어요' };
        if (now > st.deadline) return late();
        return doPress(st, seat, Number(a.at), now);
      }
      case 'answer': {
        if (st.phase !== 'go' || st.kind !== 'bomb') return { error: '지금은 할 수 없어요' };
        if (seat !== st.holder) return { error: '폭탄을 든 사람만 답해요' };
        return doAnswer(st, Number(a.v), ctx);
      }
      case 'word': {
        if (st.phase !== 'go' || st.kind !== 'wordbomb') return { error: '지금은 할 수 없어요' };
        if (seat !== st.holder) return { error: '폭탄을 든 사람만 써요' };
        if (st.word) return { error: '심사하고 있어요' };
        if (now >= st.explodeAt) return late();
        const text = String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, WORD_MAX);
        if (text.length < 1) return { error: '낱말을 써 주세요' };
        const key = (w: string) => w.replace(/\s/g, '');
        if (st.words.some((w) => key(w) === key(text))) return { error: '벌써 나온 낱말이에요' };
        // 심사하는 동안은 폭탄 시계가 멈춘다
        return { ...st, word: text, judge: {}, judgeEnd: now + JUDGE_MS, explodeAt: st.explodeAt + JUDGE_MS };
      }
      case 'judge': {
        if (st.phase !== 'go' || st.kind !== 'wordbomb' || !st.word) return { error: '지금은 심사할 게 없어요' };
        if (seat === st.holder) return { error: '자기 낱말은 심사하지 않아요' };
        if (now > st.judgeEnd) return late();
        return { ...st, judge: { ...st.judge, [seat]: !!a.ok } };
      }
      case 'ask': {
        if (st.phase !== 'ask') return { error: '지금은 질문을 바꿀 수 없어요' };
        const text = String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
        if (text.length < 2) return { error: '질문을 두 글자 이상 써 주세요' };
        return { ...st, question: text, custom: true, phase: 'go', phaseAt: now, deadline: now + VOTE_MS, log: pushLog(st.log, { at: now, kind: 'mask', seats: [seat] }) };
      }
      case 'ready': {
        if (st.phase !== 'ask') return { error: '지금은 할 수 없어요' };
        return { ...st, phase: 'go', phaseAt: now, deadline: now + VOTE_MS };
      }
      case 'vote':
      case 'pick': {
        if (st.phase !== 'go' || st.kind !== (a.type === 'vote' ? 'vote' : 'balance')) return { error: '지금은 할 수 없어요' };
        if (now > st.deadline) return late();
        const v = a.type === 'vote' ? String(a.to) : String(a.v);
        if (a.type === 'vote' && !st.participants.includes(v)) return { error: '이 방 사람만 고를 수 있어요' };
        if (a.type === 'pick' && v !== 'a' && v !== 'b') return { error: '둘 중 하나를 골라요' };
        // 마감 전에는 바꿀 수 있다
        return { ...st, votes: { ...st.votes, [seat]: v }, voted: { ...st.voted, [seat]: true } };
      }
      default:
        return { error: '모르는 행동이에요' };
    }
  },

  tick(st0, ctx) {
    const now = ctx.now;
    let st = st0;
    switch (st.phase) {
      case 'final':
        return null;
      case 'wait': {
        const next = startRound(st, ctx);
        return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
      }
      case 'intro':
        return now >= st.phaseAt + INTRO_MS ? startGo(st, ctx) : null;
      case 'result':
        return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
      case 'ask':
        return now >= st.deadline ? { ...st, phase: 'go', phaseAt: now, deadline: now + VOTE_MS } : null;
      default:
        break;
    }
    // ── go ──
    const P = st.participants;
    switch (st.kind) {
      case 'reaction':
      case 'mash':
      case 'shake':
      case 'stopwatch':
      case 'touch':
      case 'flags':
      case 'colors':
      case 'oddcolor':
      case 'mathrace':
      case 'meteor':
      case 'stack': {
        // NPC · 대리 결과는 정해 둔 시각에 낸다
        const res = { ...st.res };
        let changed = false;
        for (const [x, t] of Object.entries(st.npcDue)) {
          if (t <= now && res[x] === undefined && res[`~${x}`] !== undefined) {
            res[x] = res[`~${x}`];
            changed = true;
          }
        }
        if (changed) st = { ...st, res };
        if (P.every((x) => st.res[x] !== undefined) || now >= st.deadline) return endRound(st, now);
        return changed ? st : null;
      }
      case 'nunchi': {
        // NPC: 정해 둔 시각에 누른다. 보통 · 어려움은 남이 막 누른 순간이면 조금 미룬다
        const due = Object.entries(st.npcDue).filter(([x, t]) => t <= now && !st.presses.some((p) => p.seat === x)).sort((a, b) => a[1] - b[1]);
        for (const [x, t] of due) {
          const lv = autoOf(ctx, x).level;
          const lastAt = st.presses.length ? Math.max(...st.presses.map((p) => p.at)) : -Infinity;
          const near = t - lastAt < NUNCHI_SAME_MS + 200 && t >= lastAt;
          const r = rngInt(st.rng, 1, 100);
          st = { ...st, rng: r.state };
          const dodge = near && (lv === 'hard' ? r.value <= 90 : lv === 'normal' ? r.value <= 50 : false);
          if (dodge) {
            const d = rngInt(st.rng, 400, 1200);
            st = { ...st, rng: d.state, npcDue: { ...st.npcDue, [x]: now + d.value } };
          } else {
            const { [x]: _done, ...rest } = st.npcDue;
            st = { ...st, presses: [...st.presses, { seat: x, at: t }], npcDue: rest };
          }
        }
        const lastAt = st.presses.length ? Math.max(...st.presses.map((p) => p.at)) : -Infinity;
        const waiting = P.filter((x) => !st.presses.some((p) => p.seat === x));
        // 한 사람만 남으면 (0.3초 더 기다려 동시에 누른 사람이 없는지 보고) 끝
        if ((waiting.length <= 1 && now >= lastAt + NUNCHI_SAME_MS + 100) || now >= st.deadline) return endRound(st, now);
        return st === st0 ? null : st;
      }
      case 'bomb': {
        if (now >= st.explodeAt) {
          return endRound({ ...st, log: pushLog(st.log, { at: now, kind: 'mboom', seats: [st.holder] }) }, now);
        }
        const t = st.npcDue[st.holder];
        if (t !== undefined && t <= now) return doAnswer(st, st.res[`~${st.holder}`] ?? -1, ctx);
        // 폭탄을 든 사람이 막 자리를 비웠으면 대신 답할 시각을 정한다
        if (t === undefined && autoOf(ctx, st.holder).auto) return scheduleBomb(st, ctx);
        return null;
      }
      case 'wordbomb': {
        if (st.word) {
          const judges = P.filter((x) => x !== st.holder);
          if (!judges.every((x) => st.judge[x] !== undefined) && now < st.judgeEnd) return null;
          return judgeWord(st, now);
        }
        if (now >= st.explodeAt) return endRound({ ...st, log: pushLog(st.log, { at: now, kind: 'mboom', seats: [st.holder] }) }, now);
        return null;
      }
      case 'vote':
      case 'balance':
        if (P.every((x) => st.voted[x]) || now >= st.deadline) return endRound(st, now);
        return null;
      default:
        return null;
    }
  },

  publicView(st) {
    const { rng: _r, explodeAt: _e, votes: _v, npcDue: _n, res, ...rest } = st;
    // 숨겨 둔 NPC 결과(~자리)는 빼고, 연타 · 흔들기는 끝나기 전에는 남의 숫자를 안 보인다
    const shown: Record<string, number> = {};
    for (const [k, v] of Object.entries(res)) if (!k.startsWith('~')) shown[k] = v;
    return { ...rest, res: shown };
  },

  privateView(st, seat) {
    // 투표 · 밸런스: 내가 고른 것만 나에게
    const v = st.votes[seat];
    if (!v || st.phase !== 'go') return null;
    return { round: st.round, vote: v };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<MiniState>;
    const s = { ...MINI_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = (Number(s.rounds) || MINI_DEFAULTS.rounds) as MiniSettings['rounds'];
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const q = r.quiz ?? EMPTY_QUIZ;
    const npcDue: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.npcDue ?? {})) if (typeof v === 'number') npcDue[k] = v;
    return {
      game: 'minigames',
      s,
      round: r.round ?? 0,
      kinds: r.kinds ?? [],
      kind: r.kind ?? '',
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      res: r.res ?? {},
      proxy: r.proxy ?? {},
      greenAt: r.greenAt ?? 0,
      goAt: r.goAt ?? 0,
      endAt: r.endAt ?? 0,
      target: r.target ?? 0,
      layout: r.layout ?? [],
      flags: (r.flags ?? []).map((f) => ({ text: f?.text ?? '', want: [!!f?.want?.[0], !!f?.want?.[1]] as [boolean, boolean] })),
      colors: (r.colors ?? []).map((c) => ({ word: c?.word ?? 0, ink: c?.ink ?? 0 })),
      odd: (r.odd ?? []).map((o) => ({ n: o?.n ?? 2, at: o?.at ?? 0, h: o?.h ?? 0, s: o?.s ?? 60, l: o?.l ?? 50, d: o?.d ?? 10 })),
      quizzes: (r.quizzes ?? []).map((x) => ({ a: x?.a ?? 0, op: x?.op ?? '+', b: x?.b ?? 0, choices: x?.choices ?? [] })),
      meteors: (r.meteors ?? []).map((m) => ({ t: m?.t ?? 0, x: m?.x ?? 50, v: m?.v ?? 2000, r: m?.r ?? 6 })),
      cakes: r.cakes ?? [],
      presses: (r.presses ?? []).map((p) => ({ seat: p.seat, at: p.at })),
      holder: r.holder ?? '',
      quiz: { a: q.a ?? 0, op: q.op ?? '+', b: q.b ?? 0, choices: q.choices ?? [] },
      passes: r.passes ?? 0,
      explodeAt: r.explodeAt ?? 0,
      loser: r.loser ?? '',
      topic: r.topic ?? '',
      word: r.word ?? '',
      words: r.words ?? [],
      judge: r.judge ?? {},
      judgeEnd: r.judgeEnd ?? 0,
      question: r.question ?? '',
      optA: r.optA ?? '',
      optB: r.optB ?? '',
      custom: !!r.custom,
      votes: r.votes ?? {},
      voted: r.voted ?? {},
      tally: r.tally ?? {},
      npcDue,
      rank: r.rank ?? {},
      pts: r.pts ?? {},
      total: r.total ?? {},
      bonus: r.bonus ?? {},
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
