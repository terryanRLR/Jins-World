// 🤸 몸으로 말해요 (오빠 요청 2027-01-02 「4, 5, 6도 계속 작업해 보자」의 5번): 한 명만 낱말을 보고 몸짓으로 알려 주면 나머지가 입으로 외쳐 맞힌다.
// 바닐라 = 두 편, 한 차례 60초, 한 사람에 한 번씩, 통과 세 번. 사람이 넷이 안 되면 저절로 「저마다」가 된다.
// 낱말은 몸짓하는 사람이 차례마다 고른다: 쉬움 1점 · 보통 2점 · 어려움 3점. 그래서 아이와 어른이 같이 한다.
// 누가 누르나: 두 편이면 상대 편 한 사람(judge)이 낱말을 보고 누른다 (몸짓하는 사람도 누를 수 있다). 저마다면 몸짓하는 사람이 맞힌 얼굴을 누른다.
// 편의 크기가 달라도 차례 수는 같다: 작은 편은 돌아가며 한 번 더 한다.
// NPC 는 몸짓을 못 보니 구경만 한다. 숨은 정보: 지금 낱말(몸짓하는 사람과 상대 편에게만), 요즘 나온 낱말.
import { BODY_TOPICS, bodyPool, topicOfWord } from '../data/bodyWords';
import { type Seen, addSeen, fixSeen } from './fresh';
import { rngInt } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export type Level = 0 | 1 | 2;
export const LEVELS: { emoji: string; title: string; pts: number; say: string }[] = [
  { emoji: '🌱', title: '쉬움', pts: 1, say: '그림만 봐도 돼요' },
  { emoji: '🙂', title: '보통', pts: 2, say: '조금 생각해요' },
  { emoji: '🔥', title: '어려움', pts: 3, say: '한 장면과 속담' },
];
export interface BodySettings {
  /** team 두 편 · each 저마다. 사람이 넷이 안 되면 each 로 바뀐다 (init) */
  side: 'team' | 'each';
  time: number;
  /** 한 사람이 몇 번씩 몸짓하나. 0 은 짧게: 두 편이면 편마다 두 번만 (온 가족 운동회도 이것), 저마다면 한 번씩 */
  laps: number;
  topic: string;
  /** 한 차례에 통과할 수 있는 수 (99 마음껏) */
  pass: number;
  /** 몸짓 약속: 차례마다 「앉아서만」 같은 것이 하나씩 */
  twist: 'on' | 'off';
}
export const BODY_DEFAULTS: BodySettings = { side: 'team', time: 60, laps: 1, topic: 'mix', pass: 3, twist: 'off' };
export const MIN_PLAYERS = 2;
/** 짧게: 편마다 몇 차례 */
export const SHORT_TURNS = 2;
/** 두 편으로 하려면 한 편에 둘은 있어야 한다 */
export const TEAM_MIN = 4;
export const TEAM_MS = 60_000;
export const READY_MS = 50_000;
export const COUNT_MS = 3_000;
export const REVIEW_MS = 25_000;
/** 시간이 끝나는 순간에 엇갈려 온 「맞혔다」는 받아 준다 */
export const LATE_MS = 1_500;

export const SIDES = [{ name: '해님 편', emoji: '☀️' }, { name: '달님 편', emoji: '🌙' }] as const;
export const TWISTS: { id: string; emoji: string; text: string }[] = [
  { id: 'sit', emoji: '🪑', text: '앉아서만' }, { id: 'hand', emoji: '☝️', text: '한 손만 써서' }, { id: 'slow', emoji: '🐌', text: '아주 느리게' }, { id: 'back', emoji: '🔄', text: '등을 돌리고' },
  { id: 'poker', emoji: '😐', text: '웃지 않고' }, { id: 'arms', emoji: '🙅', text: '팔짱을 끼고' }, { id: 'doll', emoji: '🪆', text: '인형처럼 뻣뻣하게' }, { id: 'nose', emoji: '🐘', text: '한 손으로 코를 잡고' },
];

/** 이번 차례에 지나간 낱말 하나 */
export interface Did { w: number; ok: boolean; /** 저마다일 때 맞힌 사람 */ who: string; /** 시간이 끝나서 남은 것 */ last?: boolean }
/** 끝난 차례 */
export interface Turn { seat: string; side: number; lv: number; n: number; pts: number }

export interface BodyState extends BaseState {
  game: 'bodytalk';
  s: BodySettings;
  /** 몇 번째 차례 (1부터) */
  round: number;
  /** 모두 몇 차례 */
  total: number;
  phase: 'wait' | 'team' | 'ready' | 'count' | 'play' | 'review' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 두 편일 때: 자리 → 0 · 1 */
  sides: Record<string, number>;
  /** 먼저 하는 편 */
  first: number;
  /** 몸짓을 몇 번 했나 */
  acts: Record<string, number>;
  /** 상대 편에서 누르는 일을 몇 번 했나 */
  judged: Record<string, number>;
  /** 이번 차례에서 자리를 비워 건너뛴 사람 수 */
  skips: number;
  actor: string;
  judge: string;
  level: Level;
  twist: string;
  /** 지금 낱말 (숨은 정보). 없으면 -1 */
  word: number;
  /** 이번 차례의 몇 번째 낱말 */
  n: number;
  done: Did[];
  score: number[];
  points: Record<string, number>;
  /** 저마다 자랑거리: 몸짓으로 전한 수 · 외쳐 맞힌 수 */
  told: Record<string, number>;
  caught: Record<string, number>;
  hist: Turn[];
  used: Seen;
  rng: number;
  log: LogEntry[];
}
export type BodyAction =
  | { type: 'move'; seat: string } | { type: 'mix' } | { type: 'begin' }
  | { type: 'go'; level: Level }
  /** 맞혔다 · 통과. n 은 몇 번째 낱말인지: 두 사람이 같이 눌러도 한 번만 센다. seat 은 저마다일 때 맞힌 사람 (who 라고 쓰면 안 된다: net/clean.ts) */
  | { type: 'hit'; n: number; seat?: string } | { type: 'pass'; n: number }
  /** 차례가 끝난 뒤 잘못 누른 것 고치기 */
  | { type: 'fix'; i: number; ok: boolean; seat?: string }
  | { type: 'next' };

// ═══ 도우미 ═══
/** 지금 할 수 있는 사람들 (NPC 는 구경) */
const humansOf = (ctx: Ctx) => ctx.seats.filter((x) => x.role === 'player' && !x.isNpc && !isSittingOut(x)).map((x) => x.id);
export const isTeam = (st: Pick<BodyState, 's'>) => st.s.side === 'team';
const inSide = (st: Pick<BodyState, 'sides'>, list: string[], k: number) => list.filter((x) => st.sides[x] === k);
/** 이번 차례에 맞히는 사람들 */
export const guessersOf = (st: Pick<BodyState, 's' | 'sides' | 'participants' | 'actor'>) => st.participants.filter((x) => x !== st.actor && (!isTeam(st) || st.sides[x] === st.sides[st.actor]));
/** 낱말을 봐도 되는 사람인가 */
export const maySee = (st: Pick<BodyState, 's' | 'sides' | 'participants' | 'actor'>, seat: string) => seat === st.actor || (isTeam(st) && st.participants.includes(seat) && st.sides[seat] !== st.sides[st.actor]);
export const passesLeft = (st: Pick<BodyState, 's' | 'done'>) => Math.max(0, st.s.pass - st.done.filter((d) => !d.ok && !d.last).length);
export const turnPts = (st: Pick<BodyState, 'done' | 'level'>) => st.done.filter((d) => d.ok).length * LEVELS[st.level].pts;

/** 사람들을 번갈아 두 편으로. 앉은 차례가 같으면 늘 같게 나뉜다 (한 판 더 할 때 안 섞이게) */
const halve = (list: string[]) => Object.fromEntries(list.map((x, i) => [x, i % 2]));
/** 한 편에 둘이 안 되면 많은 편에서 옮긴다. 모두 넷이 안 되면 null */
function evenUp(sides: Record<string, number>, list: string[]): Record<string, number> | null {
  if (list.length < TEAM_MIN) return null;
  const out = { ...sides }; const of = (k: number) => list.filter((x) => out[x] === k);
  for (const x of list) if (out[x] !== 0 && out[x] !== 1) out[x] = of(0).length <= of(1).length ? 0 : 1;
  for (const k of [0, 1]) while (of(k).length < 2) { const more = of(1 - k); out[more[more.length - 1]] = k; }
  return out;
}

const bump = (m: Record<string, number>, x: string, n = 1) => ({ ...m, [x]: (m[x] ?? 0) + n });
const least = (list: string[], m: Record<string, number>): string => [...list].sort((a, b) => (m[a] ?? 0) - (m[b] ?? 0) || list.indexOf(a) - list.indexOf(b))[0] ?? '';

/** 낱말 하나: 이 방에서 오래 안 나온 것 가운데서 */
function draw(st: BodyState, ctx: Ctx): BodyState {
  const key = `bt${st.level}`; const pool = bodyPool(st.s.topic, st.level);
  const old = addSeen(ctx.seen?.[key], st.used[key] ?? []); const fresh = pool.filter((w) => !old.includes(w.id));
  const list = fresh.length ? fresh : [...pool].sort((a, b) => old.indexOf(a.id) - old.indexOf(b.id)).slice(0, Math.max(1, Math.floor(pool.length / 3)));
  // 섞어서일 때는 주제가 골고루 나오게 주제부터 고른다. 바로 앞 주제는 될 수 있으면 뺀다
  let rng = st.rng; const int = (n: number) => { const r = rngInt(rng, 0, n - 1); rng = r.state; return r.value; };
  const topics = [...new Set(list.map((w) => topicOfWord(w.id)!.id))]; const before = st.word >= 0 ? topicOfWord(st.word)?.id : ''; const other = topics.filter((t) => t !== before);
  const from = other.length ? other : topics; const t = from[int(from.length)]; const mine = list.filter((w) => topicOfWord(w.id)!.id === t);
  const word = mine[int(mine.length)].id;
  return { ...st, word, n: st.n + 1, used: { ...st.used, [key]: addSeen(st.used[key], [word]) }, rng };
}

// ═══ 흐름 ═══
/** 두 편이면 편부터 보여 준다 */
function open(st: BodyState, ctx: Ctx): BodyState {
  const participants = humansOf(ctx); const now = ctx.now;
  if (participants.length < MIN_PLAYERS) return { ...st, phase: 'wait', phaseAt: now, deadline: 0, participants };
  // 넷이 안 되면 저마다 (운동회와 기록이 s.side 를 보고 편을 나눈 판인지 안다)
  if (isTeam(st) && participants.length < TEAM_MIN) return startTurn({ ...st, s: { ...st.s, side: 'each' }, participants }, ctx);
  if (!isTeam(st)) return startTurn({ ...st, participants }, ctx);
  return { ...st, phase: 'team', phaseAt: now, deadline: now + TEAM_MS, participants, sides: halve(participants) };
}
const perSide = (st: BodyState, here: string[]) => !st.s.laps ? SHORT_TURNS : Math.max(inSide(st, here, 0).length, inSide(st, here, 1).length) * st.s.laps;

/** 다음 사람이 몸짓할 차례를 연다. 다 했으면 끝 */
function startTurn(st0: BodyState, ctx: Ctx): BodyState {
  let st = st0; const now = ctx.now; const here = humansOf(ctx);
  // 하는 중에 온 사람도 다음 차례부터 낀다. 나간 사람은 빠진다
  if (here.length < MIN_PLAYERS) return st.round > 0 ? finish(st, now) : { ...st, phase: 'wait', phaseAt: now, deadline: 0, participants: here };
  let total = st.total; let actor = ''; let judge = ''; let acts = st.acts; let judged = st.judged;
  if (isTeam(st)) {
    const sides = evenUp(st.sides, here); if (!sides) return finish(st, now); // 넷이 안 남았다
    st = { ...st, sides }; if (!total) total = perSide(st, here) * 2;
    if (st.round >= total) return finish(st, now);
    const k = (st.first + st.round) % 2; actor = least(inSide(st, here, k), acts); judge = least(inSide(st, here, 1 - k), judged); judged = bump(judged, judge);
  } else {
    // 늦게 온 사람은 지금까지 적게 한 사람만큼은 한 것으로 친다: 혼자 몰아서 하지 않게
    const floor = Math.min(...here.map((x) => acts[x]).filter((n) => n !== undefined)); for (const x of here) if (acts[x] === undefined) acts = { ...acts, [x]: Number.isFinite(floor) ? floor : 0 };
    const laps = st.s.laps || 1; const todo = here.filter((x) => acts[x] < laps); if (!todo.length) return finish(st, now);
    total = st.round + todo.reduce((a, x) => a + laps - acts[x], 0); actor = least(todo, acts);
  }
  const points = { ...st.points }; for (const x of here) points[x] = points[x] ?? 0;
  let rng = st.rng; let twist = '';
  if (st.s.twist === 'on') { const list = TWISTS.filter((t) => t.id !== st.twist); const r = rngInt(rng, 0, list.length - 1); rng = r.state; twist = list[r.value].id; }
  return {
    ...st, round: st.round + 1, total, phase: 'ready', phaseAt: now, deadline: now + READY_MS, participants: here, acts: bump(acts, actor), judged, skips: 0, actor, judge, twist, word: -1, n: 0, done: [], points, rng,
    log: pushLog(st.log, { at: now, kind: 'btturn', seats: [actor], n: st.round + 1 }),
  };
}
const go = (st: BodyState, level: Level, ctx: Ctx): BodyState => draw({ ...st, level, phase: 'count', phaseAt: ctx.now, deadline: ctx.now + COUNT_MS, n: 0, done: [] }, ctx);
/** 낱말이 나온다. 심판의 박자가 늦어도 시간은 셋 세기가 끝난 때부터 */
const begin = (st: BodyState): BodyState => ({ ...st, phase: 'play', phaseAt: st.deadline, deadline: st.deadline + st.s.time * 1000 });
const mark = (st: BodyState, d: Did, ctx: Ctx): BodyState => draw({ ...st, done: [...st.done, d] }, ctx);
/** 시간 끝: 남은 낱말도 적어 둔다 (끝나는 순간에 맞혔으면 고칠 수 있게) */
function stop(st: BodyState, now: number): BodyState {
  return { ...st, phase: 'review', phaseAt: now, deadline: now + REVIEW_MS, done: [...st.done, { w: st.word, ok: false, who: '', last: true }], word: -1 };
}
/** 고치기까지 끝났다: 점수를 더한다 */
function settle(st: BodyState, now: number): BodyState {
  const good = st.done.filter((d) => d.ok); const pts = turnPts(st); const each = LEVELS[st.level].pts; const k = st.sides[st.actor] ?? 0;
  let points = st.points; let score = st.score; let caught = st.caught;
  if (isTeam(st)) score = score.map((v, i) => (i === k ? v + pts : v));
  else { points = bump(points, st.actor, pts); for (const d of good) if (d.who) { points = bump(points, d.who, each); caught = bump(caught, d.who); } }
  return {
    ...st, points, score, caught, told: bump(st.told, st.actor, good.length), hist: [...st.hist, { seat: st.actor, side: k, lv: st.level, n: good.length, pts }].slice(-60),
    log: pushLog(st.log, { at: now, kind: 'bttold', seats: [st.actor], n: good.length }),
  };
}
function finish(st: BodyState, now: number): BodyState {
  // 두 편이면 이긴 편이 모두 같은 승점이라 다 1등이 된다 (오늘의 기록 · 운동회)
  const points = isTeam(st) ? Object.fromEntries(Object.keys(st.points).filter((x) => st.sides[x] !== undefined).map((x) => [x, st.score[st.sides[x]] ?? 0])) : st.points;
  const all = Object.keys(points); const best = Math.max(0, ...all.map((x) => points[x])); const top = best > 0 ? all.filter((x) => points[x] === best) : [];
  return { ...st, phase: 'final', phaseAt: now, deadline: 0, points, word: -1, log: pushLog(st.log, { at: now, kind: 'btwin', seats: top.length < all.length ? top : [], n: best }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const bodytalk: GameRules<BodyState, BodyAction, Partial<BodySettings>> = {
  id: 'bodytalk',
  title: '몸으로 말해요',
  rulesVersion: 1,
  defaultSettings: BODY_DEFAULTS,
  settingsSchema: [
    { key: 'side', label: '편', help: '두 편은 사람이 넷부터예요. 저마다는 맞힌 사람과 몸짓한 사람이 같이 점수를 받아요', options: opt([['team', '☀️ 두 편으로 🌙'], ['each', '🙋 저마다']]) },
    { key: 'topic', label: '낱말', options: [{ value: 'mix', label: '🎲 섞어서' }, ...BODY_TOPICS.map((t) => ({ value: t.id, label: `${t.emoji} ${t.title}` }))] },
    { key: 'time', label: '한 차례', options: opt([[60, '60초'], [45, '45초'], [90, '90초']]) },
    { key: 'laps', label: '몸짓하는 차례', options: opt([[1, '한 번씩'], [2, '두 번씩'], [3, '세 번씩'], [0, '⚡ 짧게 (편마다 두 번)']]) },
    { key: 'pass', label: '통과', help: '모르겠는 낱말을 넘기는 것이에요', options: opt([[3, '세 번까지'], [1, '한 번만'], [99, '마음껏']]) },
    { key: 'twist', label: '몸짓 약속', help: '차례마다 「앉아서만」 「한 손만 써서」 같은 약속이 하나씩 붙어요', options: opt([['off', '없음'], ['on', '🎭 있음']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: BodySettings = { ...BODY_DEFAULTS, ...(settings ?? {}) }; const r = rngInt(seed >>> 0, 0, 1);
    return open({
      game: 'bodytalk', s, round: 0, total: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], sides: {}, first: r.value, acts: {}, judged: {}, skips: 0, actor: '', judge: '', level: 1, twist: '', word: -1, n: 0,
      done: [], score: [0, 0], points: {}, told: {}, caught: {}, hist: [], used: {}, rng: r.state, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '다음 차례부터 같이 해요' };
    switch (a?.type) {
      case 'move':
        if (st.phase !== 'team') return st;
        if (!st.participants.includes(a.seat)) return { error: '그 사람은 지금 없어요' };
        return { ...st, sides: { ...st.sides, [a.seat]: 1 - (st.sides[a.seat] ?? 0) }, deadline: Math.max(st.deadline, now + 30_000) };
      case 'mix': {
        if (st.phase !== 'team') return st;
        let rng = st.rng; const list = [...st.participants]; for (let i = list.length - 1; i > 0; i--) { const r = rngInt(rng, 0, i); rng = r.state; [list[i], list[r.value]] = [list[r.value], list[i]]; }
        return { ...st, sides: halve(list), rng, deadline: Math.max(st.deadline, now + 30_000) };
      }
      case 'begin':
        if (st.phase !== 'team') return st;
        if ([0, 1].some((k) => inSide(st, st.participants, k).length < 2)) return { error: '한 편에 두 명은 있어야 해요' };
        return startTurn(st, ctx);
      case 'go':
        if (st.phase !== 'ready') return st;
        if (a.level !== 0 && a.level !== 1 && a.level !== 2) return { error: '낱말을 골라 주세요' };
        return go(st, a.level, ctx);
      case 'hit':
      case 'pass': {
        if (!(seat === st.actor || seat === st.judge)) return { error: '몸짓하는 사람과 누르는 사람만 눌러요' };
        const who = a.type === 'hit' && !isTeam(st) ? String(a.seat ?? '') : '';
        if (a.type === 'hit' && !isTeam(st) && !guessersOf(st).includes(who)) return { error: '맞힌 사람을 골라 주세요' };
        // 끝나는 순간에 엇갈려 왔다
        if (st.phase === 'review' && a.type === 'hit' && a.n === st.n && now - st.phaseAt <= LATE_MS) return { ...st, done: st.done.map((d) => (d.last ? { ...d, ok: true, who } : d)) };
        if (st.phase !== 'play' || a.n !== st.n) return st; // 둘이 같이 눌렀거나 늦게 온 것
        if (a.type === 'pass' && passesLeft(st) <= 0) return { error: '통과를 다 썼어요' };
        return mark(st, { w: st.word, ok: a.type === 'hit', who }, ctx);
      }
      case 'fix': {
        const d = st.done[a.i]; if (st.phase !== 'review' || !d) return st;
        const who = a.ok && !isTeam(st) ? String(a.seat ?? '') : ''; if (a.ok && !isTeam(st) && !guessersOf(st).includes(who)) return { error: '맞힌 사람을 골라 주세요' };
        return { ...st, done: st.done.map((x, i) => (i === a.i ? { ...x, ok: !!a.ok, who } : x)), deadline: Math.max(st.deadline, now + 10_000) };
      }
      case 'next': return st.phase === 'review' ? startTurn(settle(st, now), ctx) : st;
      default: return { error: '모르는 행동이에요' };
    }
  },

  tick(st, ctx) {
    const now = ctx.now; const info = (x: string) => ctx.seats.find((y) => y.id === x);
    switch (st.phase) {
      case 'wait': { const next = open(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
      case 'team': {
        const here = humansOf(ctx);
        if (here.length < TEAM_MIN) return open(st, ctx);
        if (here.join() !== st.participants.join()) return { ...st, participants: here, sides: Object.fromEntries(here.map((x, i) => [x, st.sides[x] ?? i % 2])) };
        return now >= st.deadline ? startTurn(st, ctx) : null;
      }
      case 'ready': {
        const me = info(st.actor); const gone = !me || me.role !== 'player' || isSittingOut(me);
        if (!gone && now < st.deadline) return null;
        // 나갔거나, 기다려도 자리에 없으면 같은 편의 다른 사람이 한다
        if (gone || needsProxy(me)) {
          const mates = (isTeam(st) ? inSide(st, humansOf(ctx), st.sides[st.actor]) : humansOf(ctx)).filter((x) => x !== st.actor);
          if (gone && !mates.length) return startTurn({ ...st, round: st.round - 1 }, ctx);
          if (mates.length && st.skips < mates.length) { const actor = least(mates, st.acts); return { ...st, actor, acts: bump(st.acts, actor), skips: st.skips + 1, phaseAt: now, deadline: now + READY_MS, participants: humansOf(ctx) }; }
        }
        return go(st, 0, ctx);
      }
      case 'count': return now >= st.deadline ? begin(st) : null;
      case 'play': { const me = info(st.actor); return now >= st.deadline || !me || me.role !== 'player' ? stop(st, now) : null; }
      case 'review': return now >= st.deadline ? startTurn(settle(st, now), ctx) : null;
      default: return null;
    }
  },

  publicView(st) { const { rng: _r, word: _w, used: _u, ...rest } = st; return { ...rest, hint: st.phase === 'play' && st.word >= 0 ? topicOfWord(st.word)?.id ?? '' : '' }; },
  // 낱말은 셋 세는 동안 미리 보낸다: 화면은 시작할 때 연다
  privateView(st, seat) { return (st.phase === 'count' || st.phase === 'play') && st.word >= 0 && maySee(st, seat) ? { round: st.round, n: st.n, word: st.word } : null; },
  seen: (st) => st.used,

  normalize(raw) {
    const r = (raw ?? {}) as Partial<BodyState>; const D = BODY_DEFAULTS; const s: BodySettings = { ...D, ...(r.s ?? {}) };
    const pick = (v: unknown, list: number[], d: number) => (list.includes(Number(v)) ? Number(v) : d);
    s.side = s.side === 'each' ? 'each' : 'team'; s.time = Number(s.time) >= 10 ? Number(s.time) : D.time; s.laps = pick(s.laps, [0, 1, 2, 3], D.laps); s.pass = pick(s.pass, [0, 1, 3, 99], D.pass); s.twist = s.twist === 'on' ? 'on' : 'off'; s.topic = BODY_TOPICS.some((t) => t.id === s.topic) ? s.topic : 'mix';
    return {
      game: 'bodytalk', s, round: r.round ?? 0, total: r.total ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], sides: r.sides ?? {}, first: r.first ?? 0,
      acts: r.acts ?? {}, judged: r.judged ?? {}, skips: r.skips ?? 0, actor: r.actor ?? '', judge: r.judge ?? '', level: r.level ?? 1, twist: r.twist ?? '', word: r.word ?? -1, n: r.n ?? 0,
      done: Object.values(r.done ?? []).map((d) => ({ w: d.w ?? 0, ok: !!d.ok, who: d.who ?? '', ...(d.last ? { last: true } : {}) })), score: [r.score?.[0] ?? 0, r.score?.[1] ?? 0], points: r.points ?? {}, told: r.told ?? {}, caught: r.caught ?? {},
      hist: Object.values(r.hist ?? []), used: fixSeen(r.used), rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
