// 초성 퀴즈 (오빠 요청 2026-12-23): 주제와 첫소리(ㄱㅂ)를 보고 낱말을 맞힌다. 모두 같이 풀고, 빨리 맞힐수록 점수가 크다.
// 바닐라 = 10문제, 한 문제 20초, 1등 3점 · 2등 2점 · 그 뒤 1점, 반쯤 지나면 글자 하나 힌트.
// 주제 안에서 초성이 같은 낱말이면 무엇을 써도 맞다 (ㅅㅈ → 사자). 초성이 다른 답은 틀린 답으로도 안 센다.
// 폰 하나 모드(one)는 폰을 가운데 놓고 입으로 외친다: 외친 사람 얼굴을 누르면 정답이 나오고, 맞았는지 다 같이 정한다.
// 숨은 정보: 낱말 · NPC 가 언제 맞힐지. 맞힌 사람에게만 privateView 로 낱말을 보인다.
import { CHO_TOPICS, choAll, choTopic, type ChoTopic } from '../data/chosungWords';
import type { MiniLevel } from './miniMath';
import { rngInt, rngNext, shuffle } from './rng';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

export interface ChosungSettings {
  rounds: 5 | 10 | 15;
  level: MiniLevel;
  /** 섞어서(mix) 또는 한 주제 */
  topic: string;
  /** all 모두 맞힐 때까지 (빠른 순서로 점수) · first 가장 먼저 맞힌 한 사람만 */
  win: 'all' | 'first';
  hint: 'on' | 'off';
  time: 15 | 20 | 30 | number;
  /** 끝나고 1 · 2 · 3등이 은행에서 받는 배틀칩 */
  bonus: 'basic' | 'off';
  /** 폰 하나 모드 (대기실에는 안 보인다) */
  one?: 'on' | 'off';
}
export const CHOSUNG_DEFAULTS: ChosungSettings = { rounds: 10, level: 'normal', topic: 'mix', win: 'all', hint: 'on', time: 20, bonus: 'basic' };
export const READY_MS = 2_400;
export const RESULT_MS = 5_000;
/** 사람이 다 맞힌 뒤 NPC 를 기다려 주는 시간 */
export const WRAP_MS = 2_500;
export const TEXT_MAX = 14;
export const POINTS = [3, 2, 1];
export const BONUS = [50, 30, 10];
/** 틀린 답을 이만큼만 남긴다 */
const SAID = 6;

export interface ChoSaid { n: number; seat: string; text: string }
export interface ChosungState extends BaseState {
  game: 'chosung';
  s: ChosungSettings;
  round: number;
  phase: 'wait' | 'ready' | 'play' | 'judge' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  topic: string;
  /** 정답 (숨은 정보) */
  word: string;
  /** 보이는 문제. 힌트가 나오면 그 자리가 글자로 바뀐다. 시작하기 전에는 '' */
  hint: string;
  /** 힌트로 열 자리 순서 (숨은 정보) */
  open: number[];
  used: string[];
  /** 맞힌 사람 → 시작부터 ms */
  got: Record<string, number>;
  said: ChoSaid[];
  nsaid: number;
  /** NPC 가 맞힐 때 (시작부터 ms, 숨은 정보). 모르면 없다 */
  npcDue: Record<string, number>;
  /** 사람이 다 맞혀서 곧 끝나는 때 (0 이면 아직) */
  wrap: number;
  /** judge · result 때만: 정답과, 이것도 맞았던 낱말들 */
  answer: string;
  also: string[];
  /** 폰 하나 모드: 외친 사람 */
  buzzer: string;
  gain: Record<string, number>;
  points: Record<string, number>;
  bonus: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type ChosungAction =
  | { type: 'guess'; text: string; at?: number }
  /** 폰 하나 모드: 외친 사람 얼굴 누르기 · 맞았나 · 모르겠어요 */
  | { type: 'buzz'; seat: string }
  | { type: 'judge'; ok: boolean }
  | { type: 'skip' };

// ═══ 글자 ═══
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
/** 글자마다 첫소리 (김밥 → ㄱㅂ). 한글 글자가 아니면 그대로 */
export const choOf = (text: string): string => [...text].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
/** 답을 견줄 때: 띄어쓰기 · 문장 부호는 안 본다. 아이폰이 자모를 풀어 보내도 같게 */
export const plain = (text: unknown): string => String(text ?? '').normalize('NFC').replace(/[\s.,!?~'"·\-_]/g, '').slice(0, TEXT_MAX);
/** 화면에서 먼저 거른다: 보이는 문제(힌트 글자 포함)에 맞는 답인가 */
export function fits(hint: string, text: string): boolean {
  const a = [...plain(text)]; const h = [...hint];
  return a.length === h.length && a.every((c, i) => (CHO.includes(h[i]) ? choOf(c) === h[i] && c !== h[i] : c === h[i]));
}
/** 이 주제에서 정답과 초성이 같은 다른 낱말 */
export const twins = (topic: string, word: string): string[] => choAll(choTopic(topic)).filter((w) => w !== word && choOf(w) === choOf(word));

/** 이 난이도에서 문제로 낼 낱말. 보통과 어려움에는 한 단계 쉬운 말도 조금 섞인다 */
export function poolOf(t: ChoTopic, level: MiniLevel, rng: number): { words: string[]; rng: number } {
  if (level === 'easy') return { words: t.easy.length ? t.easy : t.normal, rng };
  const main = level === 'hard' ? t.hard : t.normal; const r = shuffle(level === 'hard' ? t.normal : t.easy, rng);
  return { words: [...main, ...r.items.slice(0, Math.floor(main.length / 3))], rng: r.state };
}
/** 지금 열려 있어야 할 글자 수. 두세 글자는 하나, 네 글자부터는 하나 더 */
export const openCount = (len: number, frac: number, on: boolean) => (!on || len < 2 ? 0 : (frac >= 0.5 ? 1 : 0) + (len >= 4 && frac >= 0.75 ? 1 : 0));
export function hintOf(word: string, open: number[], n: number): string {
  const w = [...word]; const show = open.slice(0, n); return w.map((c, i) => (show.includes(i) ? c : choOf(c))).join('');
}

// ═══ NPC ═══ 낱말을 떠올릴 확률과 걸리는 시간 (제한시간에 대한 몫)
const KNOW: Record<NpcLevel, number> = { easy: 0.58, normal: 0.68, hard: 0.8 };
const THINK: Record<NpcLevel, [number, number]> = { easy: [0.36, 1], normal: [0.31, 0.92], hard: [0.25, 0.82] };

// ═══ 흐름 ═══
function ensureBank(st: ChosungState, ctx: Ctx, seat: string): ChosungState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: c.n - (c.debt ?? 0) } };
}

function startRound(st0: ChosungState, ctx: Ctx): ChosungState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return finish(st, now);
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); const participants = seats.map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  let rng = st.rng; const round = st.round + 1;
  const int = (a: number, b: number) => { const r = rngInt(rng, a, b); rng = r.state; return r.value; };
  // 섞어서: 바로 앞 주제는 빼고. 사자성어는 쉬움에 안 나오고, 보통에서는 가끔만
  let topic = choTopic(st.s.topic);
  if (st.s.topic === 'mix') {
    const list = CHO_TOPICS.filter((t) => t.id !== st.topic && (t.id !== 'idiom' || st.s.level === 'hard' || (st.s.level === 'normal' && round % 5 === 0)));
    topic = list[int(0, list.length - 1)];
  }
  const pool = poolOf(topic, st.s.level, rng); rng = pool.rng;
  const fresh = pool.words.filter((w) => !st.used.includes(w)); const words = fresh.length ? fresh : pool.words;
  const word = words[int(0, words.length - 1)];
  const order = shuffle([...word].map((_, i) => i), rng); rng = order.state;
  const npcDue: Record<string, number> = {}; const all = st.s.time * 1000;
  for (const x of seats) if (x.isNpc) {
    const lv = x.npcLevel ?? 'normal'; const know = rngNext(rng); const t = rngNext(know.state); rng = t.state;
    const p = KNOW[lv] + (topic.easy.includes(word) ? 0.1 : topic.hard.includes(word) ? -0.15 : 0); const [a, b] = THINK[lv];
    if (know.value < p) npcDue[x.id] = Math.round(Math.min(all - 300, all * (a + (b - a) * t.value) + 250 * Math.max(0, word.length - 3)));
  }
  const points = { ...st.points }; for (const x of participants) points[x] = points[x] ?? 0;
  return {
    ...st, round, phase: 'ready', phaseAt: now, deadline: now + READY_MS, participants, topic: topic.id, word, hint: '', open: order.items, used: [...st.used, word].slice(-60),
    got: {}, said: [], nsaid: 0, npcDue, wrap: 0, answer: '', also: [], buzzer: '', gain: {}, points, rng, log: pushLog(st.log, { at: now, kind: 'cqround', n: round }),
  };
}
const begin = (st: ChosungState, now: number): ChosungState => ({ ...st, phase: 'play', phaseAt: now, deadline: now + st.s.time * 1000, hint: hintOf(st.word, st.open, 0) });

/** 맞힌 순서 */
export const ranked = (got: Record<string, number>): string[] => Object.keys(got).sort((a, b) => got[a] - got[b]);
export function gainsOf(got: Record<string, number>, win: ChosungSettings['win']): Record<string, number> {
  const list = ranked(got); if (win === 'first') return list.length ? { [list[0]]: 1 } : {};
  // 똑같은 때에 맞혔으면 같은 점수
  return Object.fromEntries(list.map((x) => { const k = list.findIndex((y) => got[y] === got[x]); return [x, POINTS[Math.min(k, POINTS.length - 1)]]; }));
}
function endRound(st: ChosungState, now: number): ChosungState {
  const gain = gainsOf(st.got, st.s.win); const points = { ...st.points }; for (const [x, n] of Object.entries(gain)) points[x] = (points[x] ?? 0) + n;
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, gain, points, answer: st.word, also: twins(st.topic, st.word).slice(0, 4), wrap: 0,
    log: pushLog(st.log, { at: now, kind: 'cq', seats: ranked(st.got).slice(0, 1), n: st.round }),
  };
}
function finish(st: ChosungState, now: number): ChosungState {
  const seats = Object.keys(st.points).filter((x) => st.bank[x]); const bank = { ...st.bank }; const bonus: Record<string, number> = {};
  for (const x of seats) {
    const place = seats.filter((y) => st.points[y] > st.points[x]).length; const n = st.s.bonus === 'off' || st.points[x] <= 0 ? 0 : BONUS[place] ?? 0;
    if (n > 0) { bonus[x] = n; bank[x] = { ...bank[x], n: bank[x].n + n }; }
  }
  const best = Math.max(0, ...seats.map((x) => st.points[x])); const top = best > 0 ? seats.filter((x) => st.points[x] === best) : [];
  return { ...st, phase: 'final', phaseAt: now, deadline: 0, bank, bonus, log: pushLog(st.log, { at: now, kind: 'cqwin', seats: top, n: best }) };
}

/** 누가 맞힌 뒤: 끝낼지, 조금 더 기다릴지 */
function settle(st: ChosungState, ctx: Ctx): ChosungState {
  if (st.phase !== 'play') return st;
  if (st.s.win === 'first' || st.s.one === 'on') return Object.keys(st.got).length ? endRound(st, ctx.now) : st;
  const seat = (x: string) => ctx.seats.find((y) => y.id === x);
  const humans = st.participants.filter((x) => { const i = seat(x); return i && !i.isNpc; }); const waiting = humans.filter((x) => st.got[x] === undefined && !needsProxy(seat(x)!));
  if (waiting.length) return st.wrap ? { ...st, wrap: 0 } : st;
  const npcs = st.participants.some((x) => st.got[x] === undefined && st.npcDue[x] !== undefined && seat(x));
  if (!npcs) return humans.some((x) => st.got[x] !== undefined) || !humans.length ? endRound(st, ctx.now) : st;
  if (!humans.some((x) => st.got[x] !== undefined)) return st; // 사람이 모두 자리를 비웠으면 제한시간까지
  return st.wrap ? st : { ...st, wrap: ctx.now + WRAP_MS };
}
const hit = (st: ChosungState, seat: string, at: number): ChosungState => ({ ...st, got: { ...st.got, [seat]: Math.max(0, Math.round(at - st.phaseAt)) } });

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const chosung: GameRules<ChosungState, ChosungAction, Partial<ChosungSettings>> = {
  id: 'chosung',
  title: '초성 퀴즈',
  rulesVersion: 1,
  defaultSettings: CHOSUNG_DEFAULTS,
  settingsSchema: [
    { key: 'topic', label: '주제', options: [{ value: 'mix', label: '🎲 섞어서' }, ...CHO_TOPICS.map((t) => ({ value: t.id, label: `${t.emoji} ${t.title}` }))] },
    { key: 'level', label: '난이도', help: '어려움에는 긴 낱말과 사자성어가 나와요', options: opt([['easy', '🌱 쉬움'], ['normal', '🙂 보통'], ['hard', '🔥 어려움']]) },
    { key: 'win', label: '점수', help: '빠른 순서는 1등 3점 · 2등 2점 · 그 뒤 1점이에요', options: opt([['all', '빠른 순서로'], ['first', '먼저 맞힌 한 명만']]) },
    { key: 'hint', label: '힌트', help: '시간이 반쯤 지나면 글자 하나가 열려요', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'rounds', label: '문제 수', options: opt([[10, '10문제'], [5, '5문제'], [15, '15문제']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
    { key: 'bonus', label: '은행 보너스', help: '끝나고 1 · 2 · 3등에게', options: opt([['basic', '🪙 50 · 30 · 10'], ['off', '없음']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: ChosungSettings = { ...CHOSUNG_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'chosung', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], topic: '', word: '', hint: '', open: [], used: [], got: {}, said: [], nsaid: 0, npcDue: {}, wrap: 0,
      answer: '', also: [], buzzer: '', gain: {}, points: {}, bonus: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '다음 문제부터 같이 해요' };
    if (st.s.one === 'on') {
      if (a?.type === 'judge') {
        if (st.phase !== 'judge') return { error: '지금은 고를 수 없어요' };
        const back: ChosungState = { ...st, phase: 'play' };
        return a.ok ? endRound(hit(back, st.buzzer, st.phaseAt), now) : endRound({ ...back, got: {} }, now);
      }
      if (st.phase !== 'play') return { error: '지금은 할 수 없어요' };
      if (a?.type === 'skip') return endRound(st, now);
      if (a?.type !== 'buzz') return { error: '모르는 행동이에요' };
      if (!st.participants.includes(a.seat) || ctx.seats.find((x) => x.id === a.seat)?.isNpc) return { error: '맞힌 사람을 골라 주세요' };
      return { ...st, phase: 'judge', phaseAt: now, buzzer: a.seat, answer: st.word, also: twins(st.topic, st.word).slice(0, 4) };
    }
    if (a?.type !== 'guess') return { error: '모르는 행동이에요' };
    // 끝나는 순간에 엇갈려 온 답은 조용히 버린다
    if (st.phase !== 'play') return st;
    if (st.got[seat] !== undefined) return st;
    const text = plain(a.text); if (!text) return { error: '답을 써 주세요' };
    if (choOf(text) !== choOf(st.word) || text === choOf(text)) return { error: '초성이 달라요' };
    const at = Math.max(st.phaseAt, Math.min(now, Number(a.at) || now));
    if (text === st.word || twins(st.topic, st.word).includes(text)) return settle(hit(st, seat, at), ctx);
    const nsaid = st.nsaid + 1; return { ...st, nsaid, said: [...st.said, { n: nsaid, seat, text }].slice(-SAID) };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'ready') return now >= st.deadline ? begin(st, now) : null;
    if (st.phase === 'judge') return null;
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    let next = st; const t = now - st.phaseAt;
    // NPC: 이 박자까지 떠올린 NPC. 맞힌 때는 정해 둔 때 그대로 (박자가 느린 심판 폰에서도 같다)
    const due = st.participants.filter((x) => st.got[x] === undefined && st.npcDue[x] !== undefined && st.npcDue[x] <= t).sort((a, b) => st.npcDue[a] - st.npcDue[b]);
    for (const x of due) { next = hit(next, x, st.phaseAt + st.npcDue[x]); if (st.s.win === 'first' || st.s.one === 'on') break; }
    const hint = hintOf(st.word, st.open, openCount([...st.word].length, t / (st.deadline - st.phaseAt), st.s.hint === 'on')); if (hint !== st.hint) next = { ...next, hint };
    next = settle(next, ctx);
    if (next.phase === 'play' && (now >= st.deadline || (next.wrap > 0 && now >= next.wrap))) next = endRound(next, now);
    return next === st ? null : next;
  },

  // 틀린 답은 모아서 쓴다 (맞힌 것 · 단계가 바뀐 것은 바로)
  lazy: (a, before, after) => a?.type === 'guess' && !!before && !!after && before.phase === after.phase && Object.keys(before.got).length === Object.keys(after.got).length,

  publicView(st) { const { rng: _r, word: _w, open: _o, used: _u, npcDue: _n, wrap: _p, ...rest } = st; return rest; },
  privateView(st, seat) { return { round: st.round, ...(st.phase === 'play' && st.got[seat] !== undefined ? { word: st.word } : {}) }; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<ChosungState>; const D = CHOSUNG_DEFAULTS; const s: ChosungSettings = { ...D, ...(r.s ?? {}) };
    s.rounds = ([5, 10, 15].includes(Number(s.rounds)) ? Number(s.rounds) : D.rounds) as ChosungSettings['rounds']; s.level = (['easy', 'normal', 'hard'] as const).find((x) => x === s.level) ?? D.level;
    s.topic = CHO_TOPICS.some((t) => t.id === s.topic) ? s.topic : 'mix'; s.win = s.win === 'first' ? 'first' : 'all'; s.hint = s.hint === 'off' ? 'off' : 'on'; s.time = Number(s.time) || D.time; s.bonus = s.bonus === 'off' ? 'off' : 'basic';
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'chosung', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], topic: r.topic ?? '', word: r.word ?? '', hint: r.hint ?? '',
      open: r.open ?? [], used: r.used ?? [], got: r.got ?? {}, said: Object.values(r.said ?? []), nsaid: r.nsaid ?? 0, npcDue: r.npcDue ?? {}, wrap: r.wrap ?? 0, answer: r.answer ?? '', also: r.also ?? [], buzzer: r.buzzer ?? '',
      gain: r.gain ?? {}, points: r.points ?? {}, bonus: r.bonus ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
