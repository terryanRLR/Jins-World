// 라이어 찾기 (오빠 요청 2026-12-21, 확장안 4-6): 파티 탭 첫 게임. 사람끼리 하는 이야기 게임이라 NPC 는 끼지 않는다.
// 판마다 주제가 나오고, 모두 같은 낱말을 받는데 한 명(라이어)만 「너는 라이어!」를 받는다.
// 차례대로 낱말을 한마디씩 설명하고(입으로), 다 같이 라이어를 투표로 고른다.
// 라이어가 뽑히면 라이어에게 마지막 기회: 보기 8개 중 낱말을 맞히면 라이어가 이긴다.
// 바닐라 = 라이어는 낱말을 모름, 한 사람 20초, 한 바퀴, 5판. 스위치 「바보 라이어」: 라이어도 같은 주제의 다른 낱말을 받아서 자기가 라이어인 줄 모른다.
// 점수: 시민이 이기면 시민마다 +1, 라이어가 이기면 라이어 +3. 배틀칩은 안 쓴다.
// 숨은 정보: 누가 라이어인지 · 낱말 · 투표 (끝날 때까지). privateView 가 내 낱말 · 내 표만 준다.
import { LIAR_TOPICS } from '../data/liarWords';
import { addSeen, fixSeen, pickFresh, tiredOf, type Seen } from './fresh';
import { rngInt, shuffle } from './rng';
import {
  type BaseState, type Ctx, type GameRules, type LogEntry, type SettingDef,
  isSittingOut, needsProxy, pushLog,
} from './types';

export interface LiarFindSettings {
  rounds: 3 | 5 | 10;
  /** 한 사람 설명 시간 (초) */
  talk: 15 | 20 | 30;
  /** 설명 바퀴 수 */
  laps: 1 | 2;
  /** 라이어: 낱말 모름(바닐라) · 바보 라이어(다른 낱말을 받아서 자기가 라이어인 줄 모름) */
  mode: 'liar' | 'fool';
  /** 주제: 판마다 룰렛 또는 하나로 */
  topic: string;
}

export const LIARFIND_DEFAULTS: LiarFindSettings = { rounds: 5, talk: 20, laps: 1, mode: 'liar', topic: 'roulette' };
export const MIN_PLAYERS = 3;
export const WORD_MS = 15_000;
export const VOTE_MS = 30_000;
export const GUESS_MS = 20_000;
export const RESULT_MS = 8_000;
export const CHOICES = 8;
export const LIAR_WIN = 3;
export const CITIZEN_WIN = 1;

export interface LiarFindState extends BaseState {
  game: 'liarfind';
  s: LiarFindSettings;
  round: number;
  phase: 'wait' | 'word' | 'talk' | 'vote' | 'guess' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 사람만 (NPC 는 빠진다) */
  participants: string[];
  /** 주제 (공개) */
  topic: string;
  /** 낱말 · 라이어 · 바보 라이어 낱말 (숨은 정보) */
  word: string;
  liar: string;
  liarWord: string;
  /** 낱말을 봤다고 누른 사람 (공개) */
  seen: Record<string, boolean>;
  /** 설명 순서 · 지금 말하는 차례 (몇 번째) */
  order: string[];
  speaker: number;
  /** 투표 (숨은 정보, 끝날 때 공개) */
  votes: Record<string, string>;
  /** 뽑힌 사람 (공개, 동점이면 '') */
  accused: string;
  /** 라이어가 고를 보기 (guess 단계에 공개) */
  choices: string[];
  guess: string;
  /** 이번 판 이긴 쪽 */
  outcome: '' | 'citizens' | 'liar';
  /** 판 결과 공개용 (result 단계) */
  reveal: { liar: string; word: string; liarWord: string; votes: Record<string, string> } | null;
  points: Record<string, number>;
  proxy: Record<string, boolean>;
  /** 이번 게임에서 나온 주제와 낱말 (숨은 정보, engine/fresh.ts) */
  used: Seen;
  rng: number;
  log: LogEntry[];
}

export type LiarFindAction =
  | { type: 'seen' }
  | { type: 'done' }
  | { type: 'vote'; seat: string }
  | { type: 'guess'; word: string };

// ── 도우미 ──
const humansOf = (ctx: Ctx) => ctx.seats.filter((x) => x.role === 'player' && !x.isNpc && !isSittingOut(x)).map((x) => x.id);
const away = (ctx: Ctx, seat: string) => {
  const info = ctx.seats.find((x) => x.id === seat);
  return !info || needsProxy(info);
};

const wordKey = (topic: string) => `liar:${topic}`;
export const topicOf = (id: string) => LIAR_TOPICS.find((t) => t.id === id) ?? LIAR_TOPICS[0];

function startRound(st0: LiarFindState, ctx: Ctx): LiarFindState {
  const st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = humansOf(ctx);
  if (participants.length < MIN_PLAYERS) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  let rng = st.rng;
  const pick = (n: number) => { const r = rngInt(rng, 0, n - 1); rng = r.state; return r.value; };
  // 요즘 나온 주제와 낱말은 쉬게 한다
  let used = st.used;
  const fresh = (n: number, key: string, rest?: number) => {
    const r = pickFresh(n, addSeen(ctx.seen?.[key], used[key] ?? []), rng, rest);
    rng = r.state; used = { ...used, [key]: addSeen(used[key], [r.value]) };
    return r.value;
  };
  const topic = st.s.topic === 'roulette' ? LIAR_TOPICS[fresh(LIAR_TOPICS.length, 'liar', 0.5)] : topicOf(st.s.topic);
  const word = topic.words[fresh(topic.words.length, wordKey(topic.id))];
  const liarWord = st.s.mode === 'fool' ? topic.words[fresh(topic.words.length, wordKey(topic.id))] : '';
  const liar = participants[pick(participants.length)];
  // 설명은 판마다 한 자리씩 돌아가며 시작 (라이어가 늘 첫째가 아니게)
  const first = st.round % participants.length;
  const order = [...participants.slice(first), ...participants.slice(0, first)];
  const points = { ...st.points };
  for (const x of participants) points[x] = points[x] ?? 0;
  const round = st.round + 1;
  return {
    ...st, round, phase: 'word', phaseAt: ctx.now, deadline: ctx.now + WORD_MS, participants,
    topic: topic.id, word, liar, liarWord, seen: {}, order, speaker: 0, votes: {}, accused: '', choices: [], guess: '',
    outcome: '', reveal: null, points, proxy: {}, used, rng, log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
}

const talkMs = (st: LiarFindState) => st.s.talk * 1000;

function toTalk(st: LiarFindState, now: number): LiarFindState {
  return { ...st, phase: 'talk', phaseAt: now, speaker: 0, deadline: now + talkMs(st) };
}

/** 다음 사람 차례. 바퀴를 다 돌면 투표 */
function nextSpeaker(st: LiarFindState, now: number): LiarFindState {
  const next = st.speaker + 1;
  if (next >= st.order.length * st.s.laps) return { ...st, phase: 'vote', phaseAt: now, deadline: now + VOTE_MS, votes: {} };
  return { ...st, speaker: next, deadline: now + talkMs(st) };
}

export const speakerOf = (st: Pick<LiarFindState, 'order' | 'speaker'>) => st.order[st.speaker % Math.max(1, st.order.length)] ?? '';

/** 투표 세기: 가장 많이 받은 한 사람 (같으면 '') */
export function tally(votes: Record<string, string>): string {
  const n: Record<string, number> = {};
  for (const v of Object.values(votes)) if (v) n[v] = (n[v] ?? 0) + 1;
  const top = Math.max(0, ...Object.values(n));
  if (top === 0) return '';
  const who = Object.keys(n).filter((x) => n[x] === top);
  return who.length === 1 ? who[0] : '';
}

function closeVote(st: LiarFindState, ctx: Ctx): LiarFindState {
  const now = ctx.now;
  const accused = tally(st.votes);
  if (accused && accused === st.liar) {
    // 라이어가 뽑혔다: 마지막 기회 (보기 8개)
    let rng = st.rng;
    const t = topicOf(st.topic);
    const others = shuffle(t.words.filter((w) => w !== st.word), rng);
    rng = others.state;
    // 앞에서 나온 낱말이 보기에 섞이면 「이건 나왔으니 아니다」 하고 지울 수 있다: 아직 안 나온 것부터 넣는다
    const old = tiredOf(t.words.length, addSeen(ctx.seen?.[wordKey(t.id)], st.used[wordKey(t.id)] ?? []));
    const isOld = (w: string) => (old.has(t.words.indexOf(w)) ? 1 : 0);
    const decoys = [...others.items].sort((a, b) => isOld(a) - isOld(b));
    const mixed = shuffle([st.word, ...decoys.slice(0, CHOICES - 1)], rng);
    return { ...st, phase: 'guess', phaseAt: now, deadline: now + GUESS_MS, accused, choices: mixed.items, rng: mixed.state };
  }
  return finish({ ...st, accused }, 'liar', now);
}

function finish(st: LiarFindState, outcome: 'citizens' | 'liar', now: number): LiarFindState {
  const points = { ...st.points };
  let log = st.log;
  if (outcome === 'liar') {
    points[st.liar] = (points[st.liar] ?? 0) + LIAR_WIN;
    log = pushLog(log, { at: now, kind: 'fwin', seats: [st.liar], n: 1 });
  } else {
    const citizens = st.participants.filter((x) => x !== st.liar);
    for (const x of citizens) points[x] = (points[x] ?? 0) + CITIZEN_WIN;
    log = pushLog(log, { at: now, kind: 'fwin', seats: citizens, n: 0 });
  }
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, outcome, points,
    reveal: { liar: st.liar, word: st.word, liarWord: st.liarWord, votes: st.votes }, log,
  };
}

function markProxy(st: LiarFindState, seat: string, now: number): LiarFindState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 규칙 ──
export const liarfind: GameRules<LiarFindState, LiarFindAction, Partial<LiarFindSettings>> = {
  id: 'liarfind',
  title: '라이어 찾기',
  rulesVersion: 2,
  defaultSettings: LIARFIND_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [5, 3, 10].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'topic', label: '주제', options: [{ value: 'roulette', label: '🎰 룰렛' }, ...LIAR_TOPICS.map((t) => ({ value: t.id, label: `${t.emoji} ${t.title}` }))] },
    { key: 'talk', label: '한 사람 설명', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'laps', label: '설명 바퀴', options: [{ value: 1, label: '한 바퀴' }, { value: 2, label: '두 바퀴' }] },
    { key: 'mode', label: '라이어', help: '바보 라이어: 라이어도 다른 낱말을 받아서 자기가 라이어인 줄 몰라요', options: [{ value: 'liar', label: '낱말 모름' }, { value: 'fool', label: '바보 라이어' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: LiarFindSettings = { ...LIARFIND_DEFAULTS, ...(settings ?? {}) };
    const st: LiarFindState = {
      game: 'liarfind', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], topic: '', word: '', liar: '', liarWord: '',
      seen: {}, order: [], speaker: 0, votes: {}, accused: '', choices: [], guess: '', outcome: '', reveal: null, points: {}, proxy: {}, used: {},
      rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    switch (a?.type) {
      case 'seen': {
        if (st.phase !== 'word') return { error: '지금은 낱말 볼 때가 아니에요' };
        const next = { ...st, seen: { ...st.seen, [seat]: true } };
        return st.participants.every((x) => next.seen[x]) ? toTalk(next, now) : next;
      }
      case 'done':
        if (st.phase !== 'talk') return { error: '지금은 설명할 때가 아니에요' };
        if (speakerOf(st) !== seat) return { error: '내 차례가 아니에요' };
        return nextSpeaker(st, now);
      case 'vote': {
        if (st.phase !== 'vote') return { error: '지금은 투표할 때가 아니에요' };
        if (!st.participants.includes(a.seat) || a.seat === seat) return { error: '다른 사람을 골라요' };
        const next = { ...st, votes: { ...st.votes, [seat]: a.seat } };
        return st.participants.every((x) => next.votes[x]) ? closeVote(next, ctx) : next;
      }
      case 'guess': {
        if (st.phase !== 'guess') return { error: '지금은 맞힐 때가 아니에요' };
        if (seat !== st.liar) return { error: '라이어만 맞혀요' };
        if (!st.choices.includes(a.word)) return { error: '보기에서 골라요' };
        return finish({ ...st, guess: a.word }, a.word === st.word ? 'liar' : 'citizens', now);
      }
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
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'word') {
      // 자리 비운 사람은 본 것으로 친다. 시간이 다 되면 모두 본 것으로
      let next = st;
      for (const x of st.participants) if (!next.seen[x] && (away(ctx, x) || now >= st.deadline)) next = { ...markProxy(next, x, now), seen: { ...next.seen, [x]: true } };
      if (next === st) return null;
      return st.participants.every((x) => next.seen[x]) ? toTalk(next, now) : next;
    }
    if (st.phase === 'talk') {
      // 시간이 다 됐거나 말할 사람이 자리를 비웠으면 다음 사람
      if (now >= st.deadline || away(ctx, speakerOf(st))) return nextSpeaker(st, now);
      return null;
    }
    if (st.phase === 'vote') {
      if (now < st.deadline) return null;
      return closeVote(st, ctx); // 안 낸 사람은 기권
    }
    if (st.phase === 'guess') {
      if (now < st.deadline && !away(ctx, st.liar)) return null;
      return finish({ ...st, guess: '' }, 'citizens', now); // 못 고르면 시민 승
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, used: _u, word: _w, liar: _l, liarWord: _lw, votes, ...rest } = st;
    // 투표는 누가 냈는지만 (누구를 골랐는지는 끝날 때 reveal 로)
    const voted = Object.fromEntries(Object.keys(votes).map((x) => [x, '?']));
    return { ...rest, votes: voted, liar: st.phase === 'guess' ? st.liar : '' };
  },

  privateView(st, seat) {
    if (!st.participants.includes(seat) || st.phase === 'wait' || st.phase === 'result' || st.phase === 'final') return null;
    const isLiar = seat === st.liar;
    // 바보 라이어는 자기 낱말을 진짜로 안다 (라이어인 줄 모른다)
    const word = isLiar ? (st.s.mode === 'fool' ? st.liarWord : '') : st.word;
    return { round: st.round, word, liar: isLiar && st.s.mode === 'liar', vote: st.votes[seat] ?? '' };
  },

  seen: (st) => st.used,

  normalize(raw) {
    const r = (raw ?? {}) as Partial<LiarFindState>;
    const s: LiarFindSettings = { ...LIARFIND_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = ([3, 5, 10].includes(Number(s.rounds)) ? Number(s.rounds) : LIARFIND_DEFAULTS.rounds) as LiarFindSettings['rounds'];
    s.talk = ([15, 20, 30].includes(Number(s.talk)) ? Number(s.talk) : LIARFIND_DEFAULTS.talk) as LiarFindSettings['talk'];
    s.laps = (Number(s.laps) === 2 ? 2 : 1) as LiarFindSettings['laps'];
    if (s.mode !== 'fool') s.mode = 'liar';
    if (s.topic !== 'roulette' && !LIAR_TOPICS.some((t) => t.id === s.topic)) s.topic = 'roulette';
    const rv = r.reveal;
    return {
      game: 'liarfind',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      topic: r.topic ?? '',
      word: r.word ?? '',
      liar: r.liar ?? '',
      liarWord: r.liarWord ?? '',
      seen: r.seen ?? {},
      order: r.order ?? [],
      speaker: r.speaker ?? 0,
      votes: r.votes ?? {},
      accused: r.accused ?? '',
      choices: r.choices ?? [],
      guess: r.guess ?? '',
      outcome: r.outcome ?? '',
      reveal: rv ? { liar: rv.liar ?? '', word: rv.word ?? '', liarWord: rv.liarWord ?? '', votes: rv.votes ?? {} } : null,
      points: r.points ?? {},
      proxy: r.proxy ?? {},
      used: fixSeen(r.used),
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
