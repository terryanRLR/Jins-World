// 🤫 내 낱말을 그려 줘 (오빠 요청 2026-12-24, 파티 묶음): 주제에 맞는 낱말을 저마다 몰래 하나씩 낸다. 낸 낱말은 다른 사람이 받아서 그리고, 나머지가 맞힌다.
// 오빠가 정한 것: 주제는 다양하게 · 저마다 쓰고 싶은 낱말 · 누가 무엇을 그릴지는 무작위 · 빨리 맞힐수록, 그린 사람은 많이 맞힐수록 점수가 크다.
// 그림 맞히기(engine/mini/draw.ts)의 그림 · 힌트 · 판정과 화면을 같이 쓴다. 낱말을 낸 사람은 답을 아니 그 그림은 쉰다 (누가 맞히면 낸 사람도 5점).
// 사람이 셋보다 적으면 서로의 낱말로는 맞힐 사람이 없다: 사람은 NPC 가 낸 낱말을 그리고, 내 낱말은 NPC 가 그린다.
// 숨은 정보: 모든 낱말과 누가 냈나 · 다음에 누가 무엇을 그리나. 그리는 사람 · 낸 사람 · 맞힌 사람에게만 privateView 로 간다.
import { TOPICS, topicOf, type Topic } from '../data/topics';
import { DRAW_WORDS, readWord } from '../data/drawWords';
import { DOODLE_NAMES, lookLike } from './mini/doodles';
import {
  type Pic, type PicX, EMPTY_PIC, EMPTY_PICX, GUESS_MAX, MIN_TURNS, REVEAL_MS, WRAP_MS, addSaid, canDoodle, fixPic, fixPicX, hintOf, isNear, isRight, masked, npcPlan, npcSayMs, plain, planAt,
} from './mini/draw';
import { addInk, cutInk, inkPoints } from './mini/ink';
import type { MiniLevel } from './miniMath';
import { type Pick as Rand, picker } from './mini/pick';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

export interface MywordsSettings {
  /** 주제 수 */
  rounds: 1 | 2 | 3 | number;
  time: 45 | 60 | 90 | number;
  /** 힌트: easy 첫소리까지 · normal 글자 수와 뒤에 첫소리 하나 · hard 글자 수만 */
  level: MiniLevel;
  /** 주제: pick 돌아가며 고른다 · mix 무작위 */
  who: 'pick' | 'mix';
  bonus: 'basic' | 'off';
}
export const MYWORDS_DEFAULTS: MywordsSettings = { rounds: 2, time: 60, level: 'normal', who: 'pick', bonus: 'basic' };
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
/** 사람이 이만큼은 있어야 서로의 낱말을 그리고 맞힌다 */
export const SWAP_HUMANS = 3;
export const WORD_MAX = 10;
export const TOPIC_MAX = 16;
export const TOPIC_MS = 14_000;
export const WRITE_MS = 40_000;
/** 받은 낱말을 보고 준비하는 시간 */
export const READY_MS = 5_000;
export const BONUS = [50, 30, 10];
/** 그린 사람: 모두 맞히면 이만큼 (맞힌 사람 몫만큼) · 낸 사람: 한 명이라도 맞히면 */
export const DRAW_POINT = 20;
export const OWNER_POINT = 5;

export interface Turn { seat: string; by: string; w: string }
export interface MywordsState extends BaseState {
  game: 'mywords';
  s: MywordsSettings;
  round: number;
  phase: 'wait' | 'topic' | 'write' | 'turn' | 'final';
  phaseAt: number;
  /** 이 게임을 시작한 때 (그림첩 열쇠) */
  goAt: number;
  deadline: number;
  participants: string[];
  /** 이번 주제를 고르는 사람 · 고를 것 셋 */
  chooser: string;
  choices: string[];
  /** 주제: 목록에 있으면 id, 직접 쓴 것이면 '' */
  topic: string;
  title: string;
  usedTopics: string[];
  /** 서로 바꿔 그리나 (사람 셋 이상). 아니면 NPC 가 아는 낱말만 받는다 */
  swap: boolean;
  /** 낸 낱말 (숨은 정보) · 냈다는 표시 */
  words: Record<string, string>;
  wrote: Record<string, boolean>;
  /** 이번 주제에서 그릴 차례 (숨은 정보) · 모두 몇 장 · 앞 주제들에서 그린 장 수 */
  plan: Turn[];
  total: number;
  base: number;
  holder: string;
  /** 이번 낱말을 낸 사람 (정답을 보여 줄 때까지 숨은 정보) */
  author: string;
  pic: Pic;
  picX: PicX;
  npcDue: Record<string, number>;
  points: Record<string, number>;
  bonus: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  proxy: Record<string, boolean>;
  rng: number;
  log: LogEntry[];
}
export type MywordsAction =
  | { type: 'topic'; id?: string; text?: string }
  | { type: 'word'; text: string }
  | { type: 'choose'; i: number }
  | { type: 'ink'; i: number; from: number; h: string; p: string }
  | { type: 'cut'; i: number }
  | { type: 'guess'; text: string; at?: number };

// ═══ 셈 ═══
const clean = (t: unknown, max: number) => String(t ?? '').normalize('NFC').replace(/[|\n\r\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
export const cleanWord = (t: unknown) => clean(t, WORD_MAX);
/** 달리 불러도 맞는 말까지: 태양 → 태양|해 */
const ALSO = Object.values(DRAW_WORDS).flat().filter((w) => w.includes('|')).map((w) => w.split('|'));
export const withAlso = (w: string) => { const g = ALSO.find((x) => x.some((y) => plain(y) === plain(w))); return g ? [w, ...g.filter((y) => plain(y) !== plain(w))].join('|') : w; };
/** NPC 가 그릴 수 있는, 이 주제의 낱말 */
export const drawable = (t: Topic | undefined) => (t?.words ?? DOODLE_NAMES).filter((w) => canDoodle(w));
/** 이 방에서 고를 수 있는 주제: 사람이 적으면 NPC 도 그릴 수 있는 것만 */
export const topicsFor = (swap: boolean) => TOPICS.filter((t) => swap || !t.human);
export const wordOk = (text: string, swap: boolean): string | null => (!plain(text) ? '낱말을 써 주세요' : !/[가-힣a-z0-9]/i.test(text) ? '글자로 써 주세요' : !swap && !canDoodle(text) ? 'NPC가 못 그리는 낱말이에요. 밑에서 골라도 돼요' : null);

/** 맞힌 사람은 빠를수록 10 ~ 20점 (가장 먼저면 3점 더), 그린 사람은 맞힌 사람 몫만큼 20점까지, 낸 사람은 한 명이라도 맞히면 5점 */
export function gainsOf(got: Record<string, number>, guessers: string[], drawer: string, author: string, ms: number): Record<string, number> {
  const list = guessers.filter((x) => got[x] !== undefined); if (!list.length) return {}; const first = Math.min(...list.map((x) => got[x])); const out: Record<string, number> = {};
  for (const x of list) out[x] = 10 + Math.round(10 * Math.max(0, 1 - got[x] / ms)) + (got[x] === first && guessers.length > 1 ? 3 : 0);
  out[drawer] = Math.max(5, Math.round((DRAW_POINT * list.length) / guessers.length)); if (author && author !== drawer) out[author] = (out[author] ?? 0) + OWNER_POINT; return out;
}
/** 누가 누구의 낱말을 그리나. 사람 셋 이상: 섞어서 옆 사람 것을 (제 것은 절대 안 받는다). 적으면 사람은 NPC 낱말, NPC 는 사람 낱말 */
export function planTurns(humans: string[], npcs: string[], words: Record<string, string>, t: Topic | undefined, p: Rand): Turn[] {
  const taken = new Set(Object.values(words).map(plain)); const fresh = (list: string[]) => { const w = p.shuffle(list).find((x) => !taken.has(plain(x))) ?? p.of(list.length ? list : DOODLE_NAMES); taken.add(plain(w)); return w; };
  const draws = drawable(t); const mine = (npc: string) => ({ by: npc, w: fresh(draws.length ? draws : DOODLE_NAMES) });
  if (humans.length >= SWAP_HUMANS) {
    const H = p.shuffle(humans); const out: Turn[] = H.map((x, i) => { const by = H[(i + 1) % H.length]; return { seat: x, by, w: words[by] ?? fresh(t?.words ?? DOODLE_NAMES) }; });
    // 넷이 안 되면 NPC 도 한 장. 주제가 NPC 가 아는 것일 때만
    if (draws.length >= 3 && !t?.human) for (const n of p.shuffle(npcs)) { if (out.length >= MIN_TURNS) break; const by = npcs.find((x) => x !== n) ?? n; out.splice(p.int(1, out.length), 0, { seat: n, ...mine(by) }); }
    return out;
  }
  const N = p.shuffle(npcs); const H = p.shuffle(humans); if (!N.length) return []; const out: Turn[] = []; const hs = H.filter((x) => words[x]); if (!H.length) return N.slice(0, 2).map((n) => ({ seat: n, ...mine(n) }));
  // 혼자면: NPC 그림 맞히기 → 내가 그리기 → 내 낱말을 NPC 가 → 또 맞히기
  const at = (i: number) => N[i % N.length]; if (H.length === 1) return [{ seat: at(0), ...mine(at(0)) }, { seat: H[0], ...mine(at(1)) }, { seat: at(1), ...(hs.length ? { by: H[0], w: words[H[0]] } : mine(at(1))) }, { seat: at(2), ...mine(at(2)) }];
  for (let i = 0; i < MIN_TURNS / 2; i++) { const h = H[i % H.length]; const n = N[i % N.length]; const own = hs[i]; out.push({ seat: n, ...(own ? { by: own, w: words[own] } : mine(N[(i + 1) % N.length])) }, { seat: h, ...mine(N[(i + 1) % N.length]) }); }
  return out;
}
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const firstOf = (c: string) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; };
/** NPC 의 답: 주제에 있는 말 가운데 글자 수와 힌트가 맞는 것. 아는 그림은 비슷한 순서로, 모르는 말은 찍는다 */
export function npcGuess(pic: Pic, t: Topic | undefined, n: NpcLevel, p: Rand): string | null {
  if (inkPoints(pic.ink).reduce((s, l) => s + l.pts.length, 0) < 6) return null; const h = [...pic.hint]; const said = pic.said.map((s) => plain(s.text));
  const fits = (w: string) => { const c = [...w]; return c.length === h.length && c.every((x, i) => h[i] === '○' || h[i] === firstOf(x) || h[i] === x) && !said.includes(plain(w)); };
  const all = (t && t.id !== 'free' ? t.words : [...DOODLE_NAMES, ...(t?.words ?? [])]).filter(fits); const known = lookLike(pic.ink, [...new Set(all.filter(canDoodle))]); const other = all.filter((w) => !canDoodle(w));
  if (other.length && (!known.length || p.chance(other.length / (other.length + known.length * 2)))) return p.of(other); const best = known.slice(0, { easy: 7, normal: 4, hard: 3 }[n]); if (!best.length) return null;
  return best[Math.min(best.length - 1, Math.floor(p.num(0, 1) ** ({ easy: 1.1, normal: 1.5, hard: 1.9 }[n]) * best.length))];
}

// ═══ 흐름 ═══
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } { const i = ctx.seats.find((x) => x.id === seat); const npc = !!i?.isNpc; return { auto: npc || !i || needsProxy(i), npc, level: npc ? i?.npcLevel ?? 'normal' : 'normal' }; }
const drawTime = (st: Pick<MywordsState, 's'>) => st.s.time * 1000;
const guessersOf = (st: MywordsState) => st.participants.filter((x) => x !== st.holder && x !== st.author);
const proxied = (st: MywordsState, seat: string, now: number): MywordsState => (st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) });

function startRound(st0: MywordsState, ctx: Ctx): MywordsState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return finish(st0, now);
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).slice(0, MAX_PLAYERS); const participants = seats.map((x) => x.id); const humans = seats.filter((x) => !x.isNpc && !needsProxy(x)).map((x) => x.id);
  if (participants.length < MIN_PLAYERS || (seats.every((x) => !x.isNpc) && humans.length < SWAP_HUMANS)) return { ...st0, phase: 'wait', phaseAt: now, participants };
  const p = picker(st0.rng); const bank = { ...st0.bank }; const startNet = { ...st0.startNet }; const points = { ...st0.points };
  for (const x of participants) { points[x] = points[x] ?? 0; if (!bank[x]) { const c = ctx.chips?.[x] ?? { n: START_CHIPS, debt: 0 }; bank[x] = { n: c.n, debt: c.debt ?? 0 }; startNet[x] = c.n - (c.debt ?? 0); } }
  const swap = humans.length >= SWAP_HUMANS; const round = st0.round + 1; const pool = topicsFor(swap).map((t) => t.id); const fresh = pool.filter((x) => !st0.usedTopics.includes(x)); const choices = p.shuffle(fresh.length >= 3 ? fresh : pool).slice(0, 3);
  // 주제는 사람이 돌아가며 고른다
  const chooser = st0.s.who === 'pick' && humans.length ? humans[(round - 1 + (st0.rng % humans.length)) % humans.length] : '';
  const st: MywordsState = { ...st0, round, participants, swap, chooser, choices, topic: '', title: '', words: {}, wrote: {}, plan: [], total: 0, base: st0.base + st0.total, holder: '', author: '', pic: { ...EMPTY_PIC }, picX: { ...EMPTY_PICX, used: st0.picX.used }, npcDue: {}, proxy: {}, points, bank, startNet, rng: p.state(), log: pushLog(st0.log, { at: now, kind: 'round', n: round }) };
  return chooser ? { ...st, phase: 'topic', phaseAt: now, deadline: now + TOPIC_MS } : openWrite(st, choices[0], '', ctx);
}
function openWrite(st: MywordsState, id: string, text: string, ctx: Ctx): MywordsState {
  const t = topicOf(id); const now = ctx.now; const p = picker(st.rng); const npcDue: Record<string, number> = {}; for (const x of st.participants) if (autoOf(ctx, x).npc) npcDue[x] = now + p.int(2_500, 9_000);
  return { ...st, phase: 'write', phaseAt: now, deadline: now + WRITE_MS, topic: t?.id ?? '', title: t?.title ?? text, usedTopics: t ? [...st.usedTopics, t.id].slice(-12) : st.usedTopics, npcDue, rng: p.state() };
}
const writers = (st: MywordsState, ctx: Ctx) => st.participants.filter((x) => !autoOf(ctx, x).auto);
/** 다 냈으면(또는 시간이 다 되면) 섞어서 그리기로 */
function closeWrite(st: MywordsState, ctx: Ctx): MywordsState {
  const p = picker(st.rng); const t = topicOf(st.topic); const npcs = st.participants.filter((x) => autoOf(ctx, x).npc); const humans = st.participants.filter((x) => !autoOf(ctx, x).npc); const here = humans.filter((x) => !autoOf(ctx, x).auto); const list = here.length >= SWAP_HUMANS || !npcs.length ? (here.length >= SWAP_HUMANS ? here : humans) : here;
  const plan = planTurns(list, npcs, st.words, t, p); if (!plan.length) return startRound({ ...st, rng: p.state(), total: 0 }, ctx);
  return openTurn({ ...st, phase: 'turn', plan, total: plan.length, pic: { ...EMPTY_PIC, order: plan.map(() => '') }, rng: p.state(), npcDue: {} }, ctx);
}
function openTurn(st: MywordsState, ctx: Ctx): MywordsState {
  const turn = st.pic.turn + 1; if (turn > st.plan.length) return startRound(st, ctx); const t = st.plan[turn - 1];
  // 그릴 사람이 방을 나갔으면 건너뛴다
  if (!ctx.seats.some((x) => x.id === t.seat)) return openTurn({ ...st, pic: { ...st.pic, turn } }, ctx);
  const auto = autoOf(ctx, t.seat).auto; return { ...st, phaseAt: ctx.now, deadline: ctx.now + (auto ? 1_800 : READY_MS), holder: t.seat, author: t.by, pic: { ...st.pic, step: 'pick', turn, ink: [], auto: false, hint: '', got: {}, said: [], nsaid: 0, word: '', gain: {} }, picX: { ...EMPTY_PICX, words: [t.w], word: withAlso(t.w) } };
}
function startPic(st0: MywordsState, ctx: Ctx): MywordsState {
  let st = st0; const now = ctx.now; const p = picker(st.rng); const a = autoOf(ctx, st.holder); const { word } = st.picX; const say: Record<string, number> = {}; if (a.auto && !a.npc) st = proxied(st, st.holder, now);
  for (const x of guessersOf(st)) { const b = autoOf(ctx, x); if (b.auto) { say[x] = now + npcSayMs(b.level, true, p); if (!b.npc) st = proxied(st, x, now); } }
  return { ...st, phaseAt: now, deadline: now + drawTime(st), pic: { ...st.pic, step: 'draw', auto: a.auto, hint: hintOf(word, st.s.level, 0) }, picX: { ...st.picX, words: [], plan: a.auto ? npcPlan(word, p) : [], from: now, inkAt: now, say, wrap: a.auto && !canDoodle(word) ? now + WRAP_MS : 0 }, rng: p.state() };
}
function showPic(st: MywordsState, now: number): MywordsState {
  const gain = gainsOf(st.pic.got, guessersOf(st), st.holder, st.author, drawTime(st)); const points = { ...st.points }; for (const [x, v] of Object.entries(gain)) points[x] = (points[x] ?? 0) + v; const first = Object.keys(st.pic.got).sort((a, b) => st.pic.got[a] - st.pic.got[b]).slice(0, 1);
  return { ...st, points, phaseAt: now, deadline: now + REVEAL_MS + 700, pic: { ...st.pic, step: 'show', word: readWord(st.picX.word).name, gain, score: points }, picX: { ...st.picX, plan: [], say: {}, near: {}, wrap: 0 }, log: pushLog(st.log, { at: now, kind: 'mw', ...(first.length ? { seats: first } : {}), n: Object.keys(st.pic.got).length }) };
}
function settle(st: MywordsState, ctx: Ctx): MywordsState {
  if (st.phase !== 'turn' || st.pic.step !== 'draw') return st; const G = guessersOf(st); const people = G.filter((x) => !autoOf(ctx, x).auto); const got = (x: string) => st.pic.got[x] !== undefined;
  if (G.every(got) || ctx.now >= st.deadline || (st.picX.wrap > 0 && ctx.now >= st.picX.wrap)) return showPic(st, ctx.now); return people.length && people.every(got) && !st.picX.wrap ? { ...st, picX: { ...st.picX, wrap: ctx.now + WRAP_MS } } : st;
}
function tickDraw(st0: MywordsState, ctx: Ctx): MywordsState | null {
  const now = ctx.now; let st = st0; const ms = drawTime(st); const start = st.deadline - ms; const { word } = st.picX; const p = picker(st.rng); const a = autoOf(ctx, st.holder); const t = topicOf(st.topic);
  if (a.auto && !st.picX.plan.length && !st.pic.auto) { st = proxied(st, st.holder, now); const plan = npcPlan(word, p); st = plan.length ? { ...st, pic: { ...st.pic, auto: true, ink: [] }, picX: { ...st.picX, plan, from: now, inkAt: now } } : { ...st, pic: { ...st.pic, auto: true }, picX: { ...st.picX, wrap: st.picX.wrap || now + WRAP_MS } }; } else if (!a.auto && st.pic.auto) st = { ...st, pic: { ...st.pic, auto: false }, picX: { ...st.picX, plan: [] } };
  if (st.picX.plan.length && now - st.picX.inkAt >= 900) { const ink = planAt(st.picX.plan, (now - st.picX.from) / ms); st = { ...st, pic: ink.join() === st.pic.ink.join() ? st.pic : { ...st.pic, ink }, picX: { ...st.picX, inkAt: now } }; }
  const hint = hintOf(word, st.s.level, (now - start) / ms); if (hint !== st.pic.hint) st = { ...st, pic: { ...st.pic, hint } };
  for (const x of guessersOf(st)) {
    const b = autoOf(ctx, x); if (!b.auto || st.pic.got[x] !== undefined) continue; const at = st.picX.say[x]; if (at !== undefined && at > now) continue; if (at === undefined && !b.npc) st = proxied(st, x, now); st = { ...st, picX: { ...st.picX, say: { ...st.picX.say, [x]: now + npcSayMs(b.level, at === undefined, p) } } };
    const g = at === undefined ? null : npcGuess(st.pic, t, b.level, p); if (g) st = { ...st, pic: isRight(word, g) ? { ...st.pic, got: { ...st.pic.got, [x]: now - start } } : addSaid(st.pic, x, g) };
  }
  if (st !== st0) st = { ...st, rng: p.state() }; st = settle(st, ctx); return st === st0 ? null : st;
}
function finish(st: MywordsState, now: number): MywordsState {
  const seats = Object.keys(st.points).filter((x) => st.bank[x]); const bank = { ...st.bank }; const bonus: Record<string, number> = {};
  for (const x of seats) { const place = seats.filter((y) => st.points[y] > st.points[x]).length; const n = st.s.bonus === 'off' || st.points[x] <= 0 ? 0 : BONUS[place] ?? 0; if (n > 0) { bonus[x] = n; bank[x] = { ...bank[x], n: bank[x].n + n }; } }
  const best = Math.max(0, ...seats.map((x) => st.points[x])); return { ...st, phase: 'final', phaseAt: now, deadline: 0, holder: '', bank, bonus, log: pushLog(st.log, { at: now, kind: 'mwwin', seats: best > 0 ? seats.filter((x) => st.points[x] === best) : [], n: best }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const mywords: GameRules<MywordsState, MywordsAction, Partial<MywordsSettings>> = {
  id: 'mywords',
  title: '내 낱말을 그려 줘',
  rulesVersion: 1,
  defaultSettings: MYWORDS_DEFAULTS,
  settingsSchema: [
    { key: 'who', label: '주제', help: '고르는 사람은 셋 중에 고르거나 직접 써요', options: opt([['pick', '돌아가며 고르기'], ['mix', '🎲 무작위']]) },
    { key: 'rounds', label: '주제 수', help: '주제마다 모두 한 번씩 그려요', options: opt([[2, '2개'], [1, '1개 (짧게)'], [3, '3개']]) },
    { key: 'level', label: '힌트', options: opt([['normal', '글자 수, 뒤에 첫소리 하나'], ['easy', '🌱 첫소리까지'], ['hard', '🔥 글자 수만']]) },
    { key: 'time', label: '그리는 시간', options: opt([[60, '60초'], [45, '45초'], [90, '90초']]) },
    { key: 'bonus', label: '은행 보너스', help: '끝나고 1 · 2 · 3등에게', options: opt([['basic', '🪙 50 · 30 · 10'], ['off', '없음']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {}; for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({ game: 'mywords', s: { ...MYWORDS_DEFAULTS, ...(settings ?? {}) }, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: ctx.now, deadline: 0, participants: [], chooser: '', choices: [], topic: '', title: '', usedTopics: [], swap: false, words: {}, wrote: {}, plan: [], total: 0, base: 0, holder: '', author: '', pic: EMPTY_PIC, picX: EMPTY_PICX, npcDue: {}, points: {}, bonus: {}, bank, startNet, proxy: {}, rng: seed >>> 0, log: [] }, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now; if (!st.participants.includes(seat)) return { error: '다음 주제부터 같이 해요' };
    switch (a?.type) {
      case 'topic': {
        if (st.phase !== 'topic') return st; if (seat !== st.chooser) return { error: '이번에는 다른 사람이 골라요' };
        if (a.id !== undefined) return st.choices.includes(a.id) ? openWrite(st, a.id, '', ctx) : { error: '셋 중에 골라요' };
        if (!st.swap) return { error: '사람이 셋 이상일 때만 직접 쓸 수 있어요' }; const text = clean(a.text, TOPIC_MAX); return plain(text).length >= 1 ? openWrite(st, '', text, ctx) : { error: '주제를 써 주세요' };
      }
      case 'word': {
        if (st.phase !== 'write') return st; const text = cleanWord(a.text); const bad = wordOk(text, st.swap); if (bad) return { error: bad };
        if (Object.entries(st.words).some(([x, w]) => x !== seat && plain(w) === plain(text))) return { error: '누가 벌써 낸 낱말이에요. 다른 걸로!' };
        const next = { ...st, words: { ...st.words, [seat]: text }, wrote: { ...st.wrote, [seat]: true } }; return writers(next, ctx).every((x) => next.wrote[x]) && now >= st.phaseAt + 1_500 ? closeWrite(next, ctx) : next;
      }
      case 'choose': return st.phase !== 'turn' || st.pic.step !== 'pick' ? st : seat === st.holder ? startPic(st, ctx) : { error: '그릴 사람만 시작해요' };
      case 'ink':
      case 'cut': {
        // 끝나는 순간에 엇갈려 온 선은 조용히 버린다
        if (st.phase !== 'turn' || st.pic.step !== 'draw' || seat !== st.holder || st.pic.auto) return st; const ink = a.type === 'ink' ? addInk(st.pic.ink, a) : cutInk(st.pic.ink, a.i); return ink === st.pic.ink ? st : { ...st, pic: { ...st.pic, ink } };
      }
      case 'guess': {
        if (st.phase !== 'turn' || st.pic.step !== 'draw' || st.pic.got[seat] !== undefined) return st; if (seat === st.holder) return { error: '그리는 사람은 맞힐 수 없어요' }; if (seat === st.author) return { error: '내가 낸 낱말이에요. 쉿!' };
        const text = clean(a.text, GUESS_MAX); if (!text) return { error: '낱말을 써 주세요' }; const { word } = st.picX; const start = st.deadline - drawTime(st); const { [seat]: _n, ...near } = st.picX.near;
        if (isRight(word, text)) return settle({ ...st, pic: { ...st.pic, got: { ...st.pic.got, [seat]: Math.max(0, Math.min(now, Number(a.at) || now) - start) } }, picX: { ...st.picX, near } }, ctx);
        const show = masked(word, text); return { ...st, pic: addSaid(st.pic, seat, show), picX: { ...st.picX, near: isNear(word, text) || show !== text ? { ...near, [seat]: text } : near } };
      }
      default: return { error: '모르는 행동이에요' };
    }
  },

  tick(st, ctx) {
    const now = ctx.now; if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'topic') return now >= st.deadline || autoOf(ctx, st.chooser).auto ? openWrite(st, st.choices[0] ?? 'free', '', ctx) : null;
    if (st.phase === 'write') {
      const due = Object.entries(st.npcDue).filter(([x, t]) => t <= now && !st.wrote[x]).map(([x]) => x); const next = due.length ? { ...st, wrote: { ...st.wrote, ...Object.fromEntries(due.map((x) => [x, true])) } } : st; const W = writers(next, ctx);
      return now >= st.deadline || (W.every((x) => next.wrote[x]) && now >= st.phaseAt + 1_500) ? closeWrite(next, ctx) : due.length ? next : null;
    }
    if (st.pic.step === 'draw') return tickDraw(st, ctx); return now < st.deadline ? null : st.pic.step === 'pick' ? startPic(st, ctx) : openTurn(st, ctx);
  },

  lazy: (a, before, after) => a?.type === 'ink' || a?.type === 'cut' || (a?.type === 'guess' && !!before && !!after && before.phaseAt === after.phaseAt && Object.keys(before.pic.got).length === Object.keys(after.pic.got).length),

  publicView(st) {
    const { rng: _r, words: _w, plan: _p, picX: _x, npcDue: _n, author, ...rest } = st; return { ...rest, author: st.phase === 'turn' && st.pic.step === 'show' ? author : '' };
  },
  privateView(st, seat) {
    if (!st.participants.includes(seat)) return null; const base = { round: st.round, mine: st.words[seat] ?? '' }; if (st.phase !== 'turn') return base; const { pic, picX } = st; const draws = seat === st.holder; const owns = seat === st.author; const knows = draws || owns || pic.got[seat] !== undefined; const word = readWord(picX.word).name;
    return { ...base, owns, pic: { turn: pic.turn, words: draws && pic.step === 'pick' ? [word] : [], word: knows && pic.step === 'draw' ? word : '', near: picX.near[seat] ?? '' } };
  },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<MywordsState>; const D = MYWORDS_DEFAULTS; const s: MywordsSettings = { ...D, ...(r.s ?? {}) }; s.rounds = [1, 2, 3].includes(Number(s.rounds)) ? Number(s.rounds) : D.rounds; s.time = Number(s.time) || D.time; s.level = (['easy', 'normal', 'hard'] as const).find((x) => x === s.level) ?? D.level; s.who = s.who === 'mix' ? 'mix' : 'pick'; s.bonus = s.bonus === 'off' ? 'off' : 'basic';
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    return {
      game: 'mywords', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], chooser: r.chooser ?? '', choices: r.choices ?? [], topic: r.topic ?? '', title: r.title ?? '', usedTopics: r.usedTopics ?? [], swap: !!r.swap, words: r.words ?? {}, wrote: r.wrote ?? {},
      plan: Object.values(r.plan ?? []), total: r.total ?? 0, base: r.base ?? 0, holder: r.holder ?? '', author: r.author ?? '', pic: fixPic(r.pic), picX: fixPicX(r.picX), npcDue: r.npcDue ?? {}, points: r.points ?? {}, bonus: r.bonus ?? {}, bank, startNet: r.startNet ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
