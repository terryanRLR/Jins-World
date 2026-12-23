// 이어 그리기 (오빠 요청 2026-12-24, 파티 묶음): 저마다 받은 낱말을 그리고, 그림책을 옆 사람에게 넘긴다.
// 받은 사람은 그림만 보고 낱말을 쓰고, 그다음 사람은 그 낱말만 보고 또 그린다. 다 돌면 그림책을 한 권씩 펼쳐 보며 어디서 엉뚱해졌는지 본다.
// 바닐라 = 여섯 번 이어 가기(사람 수에 맞춰 줄인다), 그리기 60초 · 쓰기 30초. 내 그림을 다음 사람이 알아보면 둘 다 1점, 책마다 마음에 드는 것에 👏 하나(1점).
// 모두 동시에 한다. 그림은 다 그린 다음에 한 번에 보낸다 (그리는 동안은 그 폰에만 있다).
// 숨은 정보: 책 속의 모든 것. 각자에게는 지금 손에 든 책의 바로 앞 장만 privateView 로 간다. 펼칠 때 한 장씩 모두에게. 👏 도 다 누를 때까지 안 보인다.
import { DRAW_WORDS, readWord } from '../data/drawWords';
import { DOODLE_NAMES, doodleLines, drawnUpTo, lookLike } from './mini/doodles';
import { isRight, plain } from './mini/draw';
import { INK_MAX, LINES_MAX, LINE_MAX, lineText } from './mini/ink';
import type { MiniLevel } from './miniMath';
import { type Pick as Rand, picker } from './mini/pick';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

export interface RelaySettings {
  /** 책 한 권이 이만큼 이어진다 (사람 수에 맞춰 줄어든다) */
  steps: 4 | 6 | 8;
  /** 그리는 시간. 쓰는 시간은 그 반 */
  time: 45 | 60 | 90 | number;
  level: MiniLevel;
  /** 책마다 👏 하나씩 */
  cheer: 'on' | 'off';
  /** 끝나고 1 · 2 · 3등이 은행에서 받는 배틀칩 */
  bonus: 'basic' | 'off';
  /** 폰 하나 모드 (대기실에는 안 보인다) */
  one?: 'on' | 'off';
}
export const RELAY_DEFAULTS: RelaySettings = { steps: 6, time: 60, level: 'normal', cheer: 'on', bonus: 'basic' };
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const TEXT_MAX = 12;
/** 그림 하나의 가장 긴 길이. 모두의 그림이 한꺼번에 오가서 그림 맞히기보다 조금 짧게 */
export const RELAY_INK = Math.min(6_000, INK_MAX);
/** 시간이 다 된 뒤 폰이 그리던 것을 보내 올 틈 */
export const GRACE_MS = 3_000;
/** 책을 펼칠 때 한 장을 보여 주는 시간: 첫 낱말 · 그림 · 쓴 낱말 */
export const PAGE_MS = { word: 2_800, draw: 5_500, guess: 3_300 } as const;
export const CHEER_MS = 9_000;
export const CLAP_MS = 3_000;
export const BONUS = [50, 30, 10];

export interface Page {
  seat: string;
  kind: 'draw' | 'guess';
  ink?: string[];
  text?: string;
  /** 쓴 낱말이 바로 앞 낱말과 통했나 */
  ok?: boolean;
  /** 자리를 비워서 NPC 가 대신 */
  auto?: boolean;
}
export interface RelayState extends BaseState {
  game: 'relay';
  s: RelaySettings;
  round: number;
  phase: 'wait' | 'work' | 'show' | 'cheer' | 'clap' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 책을 넘기는 순서 */
  order: string[];
  /** 책 한 권의 장 수 · 지금 몇 번째 장 (0 부터) */
  total: number;
  step: number;
  /** 책마다 첫 낱말 (order 순서, 숨은 정보) · 책마다 채운 장 (숨은 정보) */
  words: string[];
  books: Page[][];
  /** 이번 장을 다 한 사람 */
  done: Record<string, boolean>;
  /** NPC 가 다 하는 때 (숨은 정보) */
  npcDue: Record<string, number>;
  /** 펼치는 중: 몇 번째 책의 몇 장까지 */
  book: number;
  open: number;
  /** 이 책에서 👏 한 것 (사람 → 몇 번째 장, 숨은 정보) */
  claps: Record<string, number>;
  points: Record<string, number>;
  /** 통한 것 · 받은 👏 (끝 화면) */
  hits: Record<string, number>;
  got: Record<string, number>;
  bonus: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type RelayAction =
  | { type: 'draw'; step: number; ink: string[] }
  | { type: 'guess'; step: number; text: string }
  /** 펼친 장을 다음으로 (책 주인) */
  | { type: 'next'; book: number; open: number }
  | { type: 'clap'; book: number; page: number };

/** 공개 화면에 더해지는 지금 펼친 책 */
export interface OpenBook { owner: string; word: string; pages: Page[]; claps?: Record<string, number> }
/** 손에 든 책의 앞 장 */
export interface RelayTask { step: number; kind: 'draw' | 'guess'; word?: string; ink?: string[]; from?: string }

// ═══ 셈 ═══
/** 책 한 권의 장 수: 그리고 쓰기가 짝이 맞게 짝수로. 셋이면 넷째 장은 책 주인이 쓴다 */
export const stepsFor = (want: number, people: number) => (people === 3 ? 4 : Math.max(2, Math.min(want, people - (people % 2))));
export const kindAt = (step: number): Page['kind'] => (step % 2 === 0 ? 'draw' : 'guess');
/** 이 사람이 step 번째에 들고 있는 책 */
export const bookOf = (order: string[], seat: string, step: number) => { const n = order.length; const i = order.indexOf(seat); return i < 0 ? -1 : (((i - step) % n) + n) % n; };
export const stepMs = (s: Pick<RelaySettings, 'time'>, step: number) => (kindAt(step) === 'draw' ? s.time : Math.max(10, Math.round(s.time / 2))) * 1000;
/** 쓴 낱말 다듬기 */
export const cleanText = (t: unknown) => String(t ?? '').normalize('NFC').replace(/[|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);
/** 그림이 맞는 모양인가 (선마다 색 · 굵기 · 점) */
export function okInk(v: unknown): v is string[] {
  if (!Array.isArray(v) || !v.length || v.length > LINES_MAX) return false; let sum = 0;
  return v.every((x) => { if (typeof x !== 'string' || x.length > LINE_MAX || !/^[0-7][01]([0-9a-z]{4})+$/.test(x)) return false; sum += x.length; return sum <= RELAY_INK; });
}
/** 이 장이 보고 한 것: 그림이면 바로 앞 낱말, 쓰기면 그 그림이 그린 낱말 */
const sourceOf = (st: Pick<RelayState, 'words' | 'books'>, b: number, step: number): string => { const k = kindAt(step) === 'draw' ? step - 1 : step - 2; return k < 0 ? st.words[b] ?? '' : st.books[b]?.[k]?.text ?? ''; };
export function taskOf(st: Pick<RelayState, 'phase' | 'order' | 'step' | 'words' | 'books'>, seat: string): RelayTask | null {
  const b = bookOf(st.order, seat, st.step); if (st.phase !== 'work' || b < 0) return null; const kind = kindAt(st.step); const from = st.step > 0 ? st.books[b]?.[st.step - 1]?.seat : undefined;
  return kind === 'draw' ? { step: st.step, kind, word: readWord(sourceOf(st, b, st.step)).name, ...(from ? { from } : {}) } : { step: st.step, kind, ink: st.books[b]?.[st.step - 1]?.ink ?? [], from };
}

/** NPC 가 섞이면 NPC 도 그리고 알아볼 수 있는 낱말에서만 (그래야 이야기가 이어진다) */
export function wordsFor(level: MiniLevel, n: number, npc: boolean, p: Rand): string[] {
  const all = [...DRAW_WORDS.easy, ...DRAW_WORDS.normal, ...DRAW_WORDS.hard];
  const list = npc ? DOODLE_NAMES.map((x) => all.find((w) => readWord(w).name === x) ?? x) : level === 'easy' ? DRAW_WORDS.easy : level === 'normal' ? [...DRAW_WORDS.normal, ...p.shuffle(DRAW_WORDS.easy).slice(0, 20)] : [...DRAW_WORDS.hard, ...p.shuffle(DRAW_WORDS.normal).slice(0, 25)];
  return p.shuffle(list).slice(0, n);
}
/** NPC 의 그림: 아는 낱말이면 그대로, 아니면 속에 든 말(「빨간 사과」)이라도, 그것도 없으면 엉뚱한 그림 */
export function npcDraw(word: string, level: NpcLevel, p: Rand): string[] {
  const all = [...DRAW_WORDS.easy, ...DRAW_WORDS.normal]; const w = plain(word);
  const same = DOODLE_NAMES.find((n) => plain(n) === w || isRight(all.find((x) => readWord(x).name === n) ?? n, word)); const inside = DOODLE_NAMES.filter((n) => n.length >= 2 && w.includes(plain(n))).sort((a, b) => b.length - a.length)[0];
  const lines = doodleLines(same ?? inside ?? p.of(DOODLE_NAMES), p).map(lineText); const cut = level === 'easy' ? drawnUpTo(lines, p.num(0.6, 1)) : lines; return cut.length ? cut : lines;
}
const SURE: Record<NpcLevel, number> = { easy: 0.45, normal: 0.7, hard: 0.88 };
export function npcGuess(ink: string[], level: NpcLevel, p: Rand): string { const best = lookLike(ink, DOODLE_NAMES); if (!best.length) return p.of(DOODLE_NAMES); return p.chance(SURE[level]) ? best[0] : best[p.int(1, 6)]; }

// ═══ 흐름 ═══
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function begin(st0: RelayState, ctx: Ctx): RelayState {
  const now = ctx.now; const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).slice(0, MAX_PLAYERS); const participants = seats.map((x) => x.id);
  if (participants.length < MIN_PLAYERS) return { ...st0, phase: 'wait', phaseAt: now, participants };
  const p = picker(st0.rng); const bank = { ...st0.bank }; const startNet = { ...st0.startNet };
  for (const x of participants) if (!bank[x]) { const c = ctx.chips?.[x] ?? { n: START_CHIPS, debt: 0 }; bank[x] = { n: c.n, debt: c.debt ?? 0 }; startNet[x] = c.n - (c.debt ?? 0); }
  const order = p.shuffle(participants); const zero = () => Object.fromEntries(participants.map((x) => [x, 0]));
  return startStep({
    ...st0, round: 1, participants, order, total: stepsFor(st0.s.steps, participants.length), step: 0, words: wordsFor(st0.s.level, order.length, seats.some((x) => x.isNpc), p), books: order.map(() => []),
    points: zero(), hits: zero(), got: zero(), bank, startNet, rng: p.state(), log: pushLog(st0.log, { at: now, kind: 'round', n: 1 }),
  }, ctx, 0);
}
function startStep(st: RelayState, ctx: Ctx, step: number): RelayState {
  const now = ctx.now; const p = picker(st.rng); const ms = stepMs(st.s, step); const npcDue: Record<string, number> = {}; const draw = kindAt(step) === 'draw';
  for (const x of st.order) if (autoOf(ctx, x).npc) npcDue[x] = now + Math.round(st.s.one === 'on' ? p.num(600, 1_800) : draw ? ms * p.num(0.3, 0.6) : ms * p.num(0.22, 0.5));
  return { ...st, phase: 'work', phaseAt: now, deadline: now + ms, step, done: {}, npcDue, rng: p.state() };
}
/** 한 사람이 한 장을 채웠다. 모두 채우면 다음 장으로 */
function put(st: RelayState, seat: string, page: Omit<Page, 'seat'>, ctx: Ctx): RelayState {
  const b = bookOf(st.order, seat, st.step); const ok = page.kind === 'guess' ? isRight(sourceOf(st, b, st.step), page.text ?? '') : undefined; const books = st.books.map((x, i) => (i === b ? [...x, { seat, ...page, ...(ok ? { ok } : {}) }] : x)); const done = { ...st.done, [seat]: true };
  let next: RelayState = { ...st, books, done };
  if (st.order.every((x) => done[x])) return st.step + 1 < st.total ? startStep({ ...next, log: pushLog(st.log, { at: ctx.now, kind: 'rlpass', n: st.step + 1 }) }, ctx, st.step + 1) : showBook(next, ctx.now, 0);
  // 사람이 다 했으면 NPC 도 서두른다
  if (st.order.every((x) => done[x] || autoOf(ctx, x).auto)) next = { ...next, npcDue: Object.fromEntries(Object.entries(st.npcDue).map(([x, t], i) => [x, Math.min(t, ctx.now + 700 + i * 350)])) };
  return next;
}
/** NPC 나 대리가 한 장을 채운다 */
function autoPut(st: RelayState, seat: string, level: NpcLevel, npc: boolean, ctx: Ctx): RelayState {
  const t = taskOf(st, seat); if (!t) return st; const p = picker(st.rng); const page = t.kind === 'draw' ? { kind: t.kind, ink: npcDraw(t.word ?? '', level, p) } : { kind: t.kind, text: npcGuess(t.ink ?? [], level, p) };
  const base = { ...st, rng: p.state(), ...(npc ? {} : { log: pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: [seat] }) }) }; return put(base, seat, npc ? page : { ...page, auto: true }, ctx);
}

const showBook = (st: RelayState, now: number, book: number): RelayState => ({ ...st, phase: 'show', phaseAt: now, deadline: now + PAGE_MS.word, book, open: 0, claps: {}, done: {}, npcDue: {} });
/** 다음 장을 펼친다. 통했으면 그린 사람과 쓴 사람이 1점씩 */
function turnPage(st: RelayState, ctx: Ctx): RelayState {
  const now = ctx.now; const pages = st.books[st.book] ?? []; if (st.open >= pages.length) return closeBook(st, ctx);
  const page = pages[st.open]; let next: RelayState = { ...st, open: st.open + 1, phaseAt: now, deadline: now + PAGE_MS[page.kind] };
  if (page.ok) {
    const two = [...new Set([pages[st.open - 1]?.seat, page.seat].filter((x): x is string => !!x))]; const points = { ...st.points }; const hits = { ...st.hits }; for (const x of two) { points[x] = (points[x] ?? 0) + 1; hits[x] = (hits[x] ?? 0) + 1; }
    next = { ...next, points, hits, log: pushLog(st.log, { at: now, kind: 'rlhit', seats: two }) };
  }
  return next;
}
/** 👏 할 수 있는 사람: 이 폰 앞에 있는 사람들 (NPC 는 안 한다) */
const clappers = (st: RelayState, ctx: Ctx) => st.participants.filter((x) => !autoOf(ctx, x).auto);
function closeBook(st: RelayState, ctx: Ctx): RelayState {
  if (st.s.cheer === 'on' && st.s.one !== 'on' && clappers(st, ctx).length) return { ...st, phase: 'cheer', phaseAt: ctx.now, deadline: ctx.now + CHEER_MS };
  return st.book + 1 < st.books.length ? showBook(st, ctx.now, st.book + 1) : finish(st, ctx.now);
}
function countClaps(st: RelayState, now: number): RelayState {
  if (!Object.keys(st.claps).length) return { ...st, phase: 'clap', phaseAt: now, deadline: now + 600 };
  const points = { ...st.points }; const got = { ...st.got }; for (const i of Object.values(st.claps)) { const x = st.books[st.book]?.[i]?.seat; if (x) { points[x] = (points[x] ?? 0) + 1; got[x] = (got[x] ?? 0) + 1; } }
  return { ...st, points, got, phase: 'clap', phaseAt: now, deadline: now + CLAP_MS };
}
function finish(st: RelayState, now: number): RelayState {
  const seats = Object.keys(st.points).filter((x) => st.bank[x]); const bank = { ...st.bank }; const bonus: Record<string, number> = {};
  for (const x of seats) { const place = seats.filter((y) => st.points[y] > st.points[x]).length; const n = st.s.bonus === 'off' || st.points[x] <= 0 ? 0 : BONUS[place] ?? 0; if (n > 0) { bonus[x] = n; bank[x] = { ...bank[x], n: bank[x].n + n }; } }
  const best = Math.max(0, ...seats.map((x) => st.points[x])); const top = best > 0 ? seats.filter((x) => st.points[x] === best) : [];
  return { ...st, phase: 'final', phaseAt: now, deadline: 0, bank, bonus, log: pushLog(st.log, { at: now, kind: 'rlwin', seats: top, n: best }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const relay: GameRules<RelayState, RelayAction, Partial<RelaySettings>> = {
  id: 'relay',
  title: '이어 그리기',
  rulesVersion: 1,
  defaultSettings: RELAY_DEFAULTS,
  settingsSchema: [
    { key: 'steps', label: '이어 가기', help: '그리기와 쓰기를 합친 수예요. 사람이 적으면 알아서 줄어요', options: opt([[6, '여섯 번'], [4, '네 번 (짧게)'], [8, '여덟 번 (길게)']]) },
    { key: 'level', label: '낱말', help: 'NPC가 끼면 NPC도 그릴 수 있는 낱말만 나와요', options: opt([['easy', '🌱 쉬움'], ['normal', '🙂 보통'], ['hard', '🔥 어려움']]) },
    { key: 'time', label: '그리는 시간', help: '낱말을 쓰는 시간은 이것의 반이에요', options: opt([[60, '60초'], [45, '45초'], [90, '90초']]) },
    { key: 'cheer', label: '👏 박수', help: '책마다 마음에 드는 그림이나 글에 하나씩, 받으면 1점', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'bonus', label: '은행 보너스', help: '끝나고 1 · 2 · 3등에게', options: opt([['basic', '🪙 50 · 30 · 10'], ['off', '없음']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: RelaySettings = { ...RELAY_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return begin({
      game: 'relay', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], order: [], total: 0, step: 0, words: [], books: [], done: {}, npcDue: {}, book: 0, open: 0, claps: {}, points: {}, hits: {}, got: {}, bonus: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'draw' || a?.type === 'guess') {
      // 시간이 다 된 순간에 엇갈려 온 것은 조용히 버린다
      if (st.phase !== 'work' || Number(a.step) !== st.step || st.done[seat]) return st;
      if (a.type !== kindAt(st.step)) return { error: '지금은 할 수 없어요' };
      if (a.type === 'draw') return okInk(a.ink) ? put(st, seat, { kind: 'draw', ink: [...a.ink] }, ctx) : { error: '그림을 조금이라도 그려 주세요' };
      const text = cleanText(a.text); return plain(text) ? put(st, seat, { kind: 'guess', text }, ctx) : { error: '낱말을 써 주세요' };
    }
    if (a?.type === 'next') {
      if (st.phase !== 'show' || Number(a.book) !== st.book || Number(a.open) !== st.open) return st;
      return st.s.one === 'on' || st.order[st.book] === seat ? turnPage(st, ctx) : { error: '책 주인만 넘길 수 있어요' };
    }
    if (a?.type === 'clap') {
      if (st.phase !== 'cheer' || Number(a.book) !== st.book) return st; const i = Number(a.page); const page = st.books[st.book]?.[i];
      if (!page) return { error: '없는 장이에요' }; if (page.seat === seat) return { error: '내 것 말고 다른 사람 것에 박수!' };
      const next = { ...st, claps: { ...st.claps, [seat]: i } }; return clappers(st, ctx).every((x) => next.claps[x] !== undefined) ? countClaps(next, ctx.now) : next;
    }
    return { error: '모르는 행동이에요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = begin(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'show') return now >= st.deadline ? turnPage(st, ctx) : null;
    if (st.phase === 'cheer') return now >= st.deadline || clappers(st, ctx).every((x) => st.claps[x] !== undefined) ? countClaps(st, now) : null;
    if (st.phase === 'clap') return now < st.deadline ? null : st.book + 1 < st.books.length ? showBook(st, now, st.book + 1) : finish(st, now);
    let next = st; const step = st.step; const late = now >= st.deadline + GRACE_MS; const half = now >= st.phaseAt + (st.deadline - st.phaseAt) * 0.6;
    for (const x of st.order) {
      if (next.phase !== 'work' || next.step !== step) break; if (next.done[x]) continue; const a = autoOf(ctx, x);
      // NPC 는 정한 때에, 자리 비운 사람은 조금 기다려 준 다음에, 나머지는 시간이 다 되면
      if (late || (a.npc ? now >= (next.npcDue[x] ?? 0) : a.auto && half)) next = autoPut(next, x, a.level, a.npc, ctx);
    }
    return next === st ? null : next;
  },

  publicView(st) {
    const { rng: _r, words, books, npcDue: _n, claps, ...rest } = st; const b = books[st.book] ?? []; const opened = st.phase === 'show' || st.phase === 'cheer' || st.phase === 'clap';
    const seen: OpenBook | undefined = opened ? { owner: st.order[st.book], word: readWord(words[st.book] ?? '').name, pages: b.slice(0, st.phase === 'show' ? st.open : b.length), ...(st.phase === 'clap' ? { claps } : {}) } : undefined;
    return { ...rest, voted: st.phase === 'cheer' ? Object.fromEntries(Object.keys(claps).map((x) => [x, true])) : {}, ...(seen ? { seen } : {}) };
  },
  privateView(st, seat) { const t = st.done[seat] ? null : taskOf(st, seat); return t ? { ...t } : st.phase === 'cheer' && st.claps[seat] !== undefined ? { book: st.book, clap: st.claps[seat] } : null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<RelayState>; const D = RELAY_DEFAULTS; const s: RelaySettings = { ...D, ...(r.s ?? {}) };
    s.steps = ([4, 6, 8].includes(Number(s.steps)) ? Number(s.steps) : D.steps) as RelaySettings['steps']; s.time = Number(s.time) || D.time; s.level = (['easy', 'normal', 'hard'] as const).find((x) => x === s.level) ?? D.level; s.cheer = s.cheer === 'off' ? 'off' : 'on'; s.bonus = s.bonus === 'off' ? 'off' : 'basic';
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 }; const order = r.order ?? []; const page = (p: Partial<Page> | null): Page => ({ ...(p ?? {}), seat: p?.seat ?? '', kind: p?.kind === 'guess' ? 'guess' : 'draw', ...(p?.ink ? { ink: Object.values(p.ink) } : {}) });
    const books = (r.books ?? {}) as Record<number, Page[] | undefined>;
    return {
      game: 'relay', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], order, total: r.total ?? 0, step: r.step ?? 0, words: r.words ?? [], books: order.map((_, i) => Object.values(books[i] ?? []).map(page)),
      done: r.done ?? {}, npcDue: r.npcDue ?? {}, book: r.book ?? 0, open: r.open ?? 0, claps: r.claps ?? {}, points: r.points ?? {}, hits: r.hits ?? {}, got: r.got ?? {}, bonus: r.bonus ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
