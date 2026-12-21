// 대부호 (오빠 요청 2026-12-21, 확장안 3-2): 같은 숫자 묶음으로 더 센 것을 내며 먼저 다 털기.
// 다 낸 순서로 계급: 대부호 · 부호 · 평민 · 빈민 · 대빈민 (셋이면 대부호 · 평민 · 대빈민).
// 다음 판 시작에 대빈민은 가장 센 카드 2장을 대부호에게, 빈민은 1장을 부호에게 바치고, 받은 쪽은 아무 카드나 같은 장수를 돌려준다.
// 4장 이상을 한꺼번에 내면 「혁명」: 세기가 뒤집힌다 (한 번 더 혁명하면 돌아온다).
// 바닐라 = 52장 + 조커 1장, 3 < … < K < A < 2 < 조커, 혁명 켬, 8 자르기 끔, 바치기 켬, 3판, 배틀칩 계급별 (대부호 +40 · 부호 +20 · 빈민 −20 · 대빈민 −40).
// 숨은 정보: 손패 · 바친 카드. 낸 카드 · 남은 장수 · 계급은 공개.
import { type Card, BW_JOKER, FULL_52, cardOf } from './cards';
import { rngInt, shuffle } from './rng';
import { type Play, beats, bestCards, legalPlays, npcPlay, playOf, sortHand, worstCards } from './tycoonMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export interface TycoonSettings {
  rounds: 1 | 3 | 5;
  /** 계급 하나만큼 오가는 배틀칩 (대부호 +2배 · 부호 +1배 · 빈민 −1배 · 대빈민 −2배) */
  bet: 10 | 20 | 50;
  time: 15 | 20 | 30;
  joker: OnOff;
  revolution: OnOff;
  /** 8 이 든 묶음을 내면 그 자리에서 판이 끊기고 낸 사람이 새로 낸다 */
  eight: OnOff;
  /** 다음 판 시작에 카드 바치기 */
  trade: OnOff;
}

export const TYCOON_DEFAULTS: TycoonSettings = { rounds: 3, bet: 20, time: 20, joker: 'on', revolution: 'on', eight: 'off', trade: 'on' };
export const MIN_TYCOON = 3;
export const MAX_TYCOON = 8;
export const TRADE_MS = 20_000;
export const RESULT_MS = 7_000;
/** 처음 판에 먼저 내는 사람: ◆3 을 가진 사람 */
export const FIRST_CARD = cardOf(2, 2);

export type Title = 'king' | 'rich' | 'common' | 'poor' | 'beggar';
export const TITLE_NAME: Record<Title, string> = { king: '👑 대부호', rich: '💰 부호', common: '🙂 평민', poor: '🥲 빈민', beggar: '🧺 대빈민' };
const TITLE_X: Record<Title, number> = { king: 2, rich: 1, common: 0, poor: -1, beggar: -2 };

/** 다 낸 순서 i (0부터) · 사람 수 n 으로 계급 */
export function titleOf(i: number, n: number): Title {
  if (i === 0) return 'king';
  if (i === n - 1) return 'beggar';
  if (n >= 4 && i === 1) return 'rich';
  if (n >= 4 && i === n - 2) return 'poor';
  return 'common';
}

export interface TycoonState extends BaseState {
  game: 'tycoon';
  s: TycoonSettings;
  round: number;
  phase: 'wait' | 'trade' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  hands: Record<string, Card[]>;
  /** 지금 판 위의 묶음 (공개) */
  table: { cards: Card[]; by: string } | null;
  /** 이번 판에서 마지막으로 낸 사람 · 그 뒤로 패스한 사람 */
  lastBy: string;
  passed: string[];
  turn: string;
  rev: boolean;
  /** 다 낸 순서 */
  out: string[];
  /** 지난 판 계급 (바치기에 쓴다) */
  titles: Record<string, Title>;
  /** 바치기: 돌려줄 사람 → 돌려줄 장수 · 받은 카드 (숨은 정보) */
  owe: Record<string, number>;
  got: Record<string, Card[]>;
  /** 바치기 짝: 돌려줄 사람 → 받을 사람 */
  tradeTo: Record<string, string>;
  payout: Record<string, number>;
  proxy: Record<string, boolean>;
  npcAt: number;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type TycoonAction =
  | { type: 'play'; cards: Card[] }
  | { type: 'pass' }
  | { type: 'give'; cards: Card[] };

export const active = (st: Pick<TycoonState, 'participants' | 'out'>) => st.participants.filter((x) => !st.out.includes(x));
export const tablePlay = (st: Pick<TycoonState, 'table'>): Play | null => (st.table ? playOf(st.table.cards) : null);

// ── 도우미 ──
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}

function ensureBank(st: TycoonState, ctx: Ctx, seat: string): TycoonState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

function thinkAt(st: TycoonState, now: number, lo = 900, hi = 2000): TycoonState {
  const d = rngInt(st.rng, lo, hi);
  return { ...st, rng: d.state, npcAt: now + d.value };
}

function nextActive(st: TycoonState, seat: string): string {
  const ring = st.participants;
  const i = ring.indexOf(seat);
  for (let k = 1; k <= ring.length; k++) {
    const x = ring[(i + k) % ring.length];
    if (!st.out.includes(x)) return x;
  }
  return seat;
}

const take = (hand: Card[], cards: Card[]) => hand.filter((c) => !cards.includes(c));

// ── 판 ──
function startRound(st0: TycoonState, ctx: Ctx): TycoonState {
  let st = st0;
  if (st.round >= st.s.rounds) {
    return { ...st, phase: 'final', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  }
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_TYCOON);
  if (participants.length < MIN_TYCOON) return { ...st, phase: 'wait', phaseAt: ctx.now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  const deck0 = st.s.joker === 'on' ? [...FULL_52, BW_JOKER] : [...FULL_52];
  const sh = shuffle(deck0, st.rng);
  const hands: Record<string, Card[]> = Object.fromEntries(participants.map((x) => [x, [] as Card[]]));
  sh.items.forEach((c, i) => hands[participants[i % participants.length]].push(c));
  for (const x of participants) hands[x] = sortHand(hands[x]);
  const round = st.round + 1;
  st = {
    ...st, round, participants, hands, table: null, lastBy: '', passed: [], turn: '', rev: false, out: [],
    owe: {}, got: {}, tradeTo: {}, payout: {}, proxy: {}, rng: sh.state,
    log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }),
  };
  // 바치기: 지난 판 계급이 모두 있을 때만
  const t = st.titles;
  const find = (title: Title) => participants.find((x) => t[x] === title);
  const pairs: [Title, Title, number][] = [['beggar', 'king', 2], ['poor', 'rich', 1]];
  const canTrade = st.s.trade === 'on' && round > 1 && participants.every((x) => t[x]);
  if (canTrade) {
    for (const [lo, hi, n] of pairs) {
      const poor = find(lo);
      const rich = find(hi);
      if (!poor || !rich) continue;
      const give = bestCards(st.hands[poor], n);
      st = {
        ...st,
        hands: { ...st.hands, [poor]: take(st.hands[poor], give), [rich]: sortHand([...st.hands[rich], ...give]) },
        owe: { ...st.owe, [rich]: n }, got: { ...st.got, [rich]: give }, tradeTo: { ...st.tradeTo, [rich]: poor },
      };
    }
  }
  if (Object.keys(st.owe).length > 0) return { ...st, phase: 'trade', phaseAt: ctx.now, deadline: ctx.now + TRADE_MS };
  return beginPlay(st, ctx.now);
}

/** 내기 시작: 대빈민부터 (처음 판은 ◆3 가진 사람) */
function beginPlay(st: TycoonState, now: number): TycoonState {
  const beggar = st.participants.find((x) => st.titles[x] === 'beggar');
  const first = st.round > 1 && beggar ? beggar
    : st.participants.find((x) => st.hands[x].includes(FIRST_CARD)) ?? st.participants[0];
  return thinkAt({ ...st, phase: 'play', phaseAt: now, deadline: now + st.s.time * 1000, turn: first }, now);
}

function doGive(st: TycoonState, seat: string, cards: Card[], now: number): TycoonState | { error: string } {
  const n = st.owe[seat] ?? 0;
  if (n === 0) return { error: '돌려줄 카드가 없어요' };
  const uniq = [...new Set(cards.map(Number))];
  if (uniq.length !== n || uniq.some((c) => !st.hands[seat].includes(c))) return { error: `내 카드 ${n}장을 골라요` };
  const to = st.tradeTo[seat];
  const owe = { ...st.owe };
  delete owe[seat];
  const next: TycoonState = {
    ...st, owe,
    hands: { ...st.hands, [seat]: take(st.hands[seat], uniq), [to]: sortHand([...st.hands[to], ...uniq]) },
  };
  return Object.keys(owe).length === 0 ? beginPlay(next, now) : next;
}

function finishHand(st0: TycoonState, now: number): TycoonState {
  let st = st0;
  const order = [...st.out, ...active(st)];
  const n = order.length;
  const titles: Record<string, Title> = {};
  order.forEach((x, i) => { titles[x] = titleOf(i, n); });
  const bank = { ...st.bank };
  const payout: Record<string, number> = {};
  let log = st.log;
  for (const x of order) {
    const d = TITLE_X[titles[x]] * st.s.bet;
    let b = bank[x] ?? { n: 0, debt: 0 };
    while (b.n + d < 0) {
      b = { n: b.n + LOAN, debt: b.debt + LOAN };
      log = pushLog(log, { at: now, kind: 'loan', seats: [x], n: LOAN });
    }
    bank[x] = { ...b, n: b.n + d };
    payout[x] = d;
  }
  log = pushLog(log, { at: now, kind: 'dfwin', seats: [order[0]], n: st.round });
  st = { ...st, phase: 'result', phaseAt: now, deadline: 0, turn: '', out: order, titles, bank, payout, log };
  return st;
}

/** 판 위를 치우고 lead 가 새로 낸다 */
function clearTable(st: TycoonState, lead: string, now: number): TycoonState {
  const who = st.out.includes(lead) ? nextActive(st, lead) : lead;
  return thinkAt({ ...st, table: null, lastBy: '', passed: [], turn: who, deadline: now + st.s.time * 1000 }, now);
}

function doPlay(st0: TycoonState, seat: string, cards0: Card[], now: number): TycoonState | { error: string } {
  const cards = [...new Set((cards0 ?? []).map(Number))];
  const hand = st0.hands[seat] ?? [];
  if (cards.length === 0 || cards.some((c) => !hand.includes(c))) return { error: '내 카드를 골라요' };
  const p = playOf(cards);
  if (!p) return { error: '같은 숫자끼리만 한꺼번에 내요 (조커는 아무 숫자)' };
  const t = tablePlay(st0);
  if (t && p.count !== t.count) return { error: `${t.count}장을 내야 해요` };
  if (t && !beats(p, t, st0.rev)) return { error: st0.rev ? '혁명 중이라 더 약한 숫자를 내야 해요' : '더 센 숫자를 내야 해요' };
  let st: TycoonState = { ...st0, hands: { ...st0.hands, [seat]: take(hand, cards) }, table: { cards, by: seat }, lastBy: seat, passed: [] };
  let log = st.log;
  if (st.s.revolution === 'on' && cards.length >= 4) {
    st = { ...st, rev: !st.rev };
    log = pushLog(log, { at: now, kind: 'dfrev', seats: [seat], n: st.rev ? 1 : 0 });
  }
  if (st.hands[seat].length === 0) {
    st = { ...st, out: [...st.out, seat] };
    log = pushLog(log, { at: now, kind: 'dfout', seats: [seat], n: st.out.length });
  }
  st = { ...st, log };
  if (active(st).length <= 1) return finishHand(st, now);
  // 8 자르기: 8 이 든 묶음이면 판이 끊기고 낸 사람이 새로
  const eight = st.s.eight === 'on' && cards.some((c) => !Number.isNaN(c) && c < 52 && c % 13 === 7);
  if (eight || p.power === 13) return clearTable(st, seat, now); // 조커 한 장은 아무도 못 이긴다
  return thinkAt({ ...st, turn: nextActive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function doPass(st0: TycoonState, seat: string, now: number): TycoonState | { error: string } {
  if (!st0.table) return { error: '처음 낼 때는 패스할 수 없어요' };
  const passed = [...st0.passed.filter((x) => x !== seat), seat];
  const st = { ...st0, passed };
  // 낸 사람 말고 남은 사람이 모두 패스하면 판을 치운다
  const others = active(st).filter((x) => x !== st.lastBy);
  if (others.every((x) => passed.includes(x))) return clearTable(st, st.lastBy, now);
  return thinkAt({ ...st, turn: nextActive(st, seat), deadline: now + st.s.time * 1000 }, now);
}

function markProxy(st: TycoonState, seat: string, now: number): TycoonState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

function npcTurn(st: TycoonState, seat: string, level: NpcLevel, now: number): TycoonState {
  const others = active(st).filter((x) => x !== seat).map((x) => st.hands[x].length);
  const d = npcPlay({ hand: st.hands[seat], table: tablePlay(st), rev: st.rev, others }, level, st.rng);
  const base = { ...st, rng: d.rng };
  const r = d.cards ? doPlay(base, seat, d.cards, now) : doPass(base, seat, now);
  if (!('error' in r)) return r;
  // 혹시 안 되면: 판이 있으면 패스, 없으면 가장 약한 한 장
  const r2 = st.table ? doPass(base, seat, now) : doPlay(base, seat, [sortHand(st.hands[seat])[0]], now);
  return 'error' in r2 ? st : r2;
}

// ── 규칙 ──
const onOff = [{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }];
const offOn = [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }];

export const tycoon: GameRules<TycoonState, TycoonAction, Partial<TycoonSettings>> = {
  id: 'tycoon',
  title: '대부호',
  rulesVersion: 1,
  defaultSettings: TYCOON_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [3, 1, 5].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'bet', label: '계급 하나에', help: '대부호 +2배 · 부호 +1배 · 빈민 −1배 · 대빈민 −2배', options: [20, 10, 50].map((v) => ({ value: v, label: `🪙 ${v}` })) },
    { key: 'time', label: '제한시간', options: [20, 15, 30].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'joker', label: '조커', help: '한 장으로 내면 가장 세고, 묶음에서는 아무 숫자', options: offOn },
    { key: 'revolution', label: '혁명', help: '4장 이상 한꺼번에 내면 세기가 뒤집혀요', options: offOn },
    { key: 'trade', label: '카드 바치기', help: '다음 판에 대빈민 → 대부호 2장, 빈민 → 부호 1장', options: offOn },
    { key: 'eight', label: '8 자르기', help: '8 을 내면 판이 끊기고 낸 사람이 새로 내요', options: onOff },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: TycoonSettings = { ...TYCOON_DEFAULTS, ...(settings ?? {}) };
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: TycoonState = {
      game: 'tycoon', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], hands: {}, table: null, lastBy: '', passed: [],
      turn: '', rev: false, out: [], titles: {}, owe: {}, got: {}, tradeTo: {}, payout: {}, proxy: {}, npcAt: 0, bank, startNet,
      rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'give') {
      if (st.phase !== 'trade') return { error: '지금은 바칠 때가 아니에요' };
      return doGive(st, seat, Array.isArray(a.cards) ? a.cards : [], now);
    }
    if (st.phase !== 'play') return { error: '지금은 낼 때가 아니에요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    if (a?.type === 'play') return doPlay(st, seat, Array.isArray(a.cards) ? a.cards : [], now);
    if (a?.type === 'pass') return doPass(st, seat, now);
    return { error: '모르는 행동이에요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') {
      const next = startRound(st, ctx);
      return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
    }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'trade') {
      let s = st;
      for (const x of Object.keys(st.owe)) {
        const a = autoOf(ctx, x);
        if (!a.auto && now < st.deadline) continue;
        if (s.phase !== 'trade') break;
        const r = doGive(a.auto && !a.npc ? markProxy(s, x, now) : s, x, worstCards(s.hands[x], s.owe[x]), now);
        if (!('error' in r)) s = r;
      }
      return s === st ? null : s;
    }
    const actor = st.turn;
    const a = autoOf(ctx, actor);
    if (a.auto && now >= st.npcAt) return npcTurn(a.npc ? st : markProxy(st, actor, now), actor, a.level, now);
    if (now >= st.deadline) {
      // 시간이 다 되면: 판이 있으면 패스, 처음 낼 차례면 가장 약한 한 장
      const r = st.table ? doPass(st, actor, now) : doPlay(st, actor, [sortHand(st.hands[actor])[0]], now);
      return 'error' in r ? null : r;
    }
    return null;
  },

  publicView(st) {
    const { rng: _rng, hands, got: _g, ...rest } = st;
    const counts: Record<string, number> = {};
    for (const x of st.participants) counts[x] = hands[x]?.length ?? 0;
    return { ...rest, counts };
  },

  privateView(st, seat) {
    const h = st.hands[seat];
    if (!h || !st.participants.includes(seat) || (st.phase !== 'play' && st.phase !== 'trade')) return null;
    return { round: st.round, hand: h, got: st.got[seat] ?? [] };
  },

  chips(st) {
    return st.bank;
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<TycoonState>;
    const s: TycoonSettings = { ...TYCOON_DEFAULTS, ...(r.s ?? {}) };
    s.rounds = ([1, 3, 5].includes(Number(s.rounds)) ? Number(s.rounds) : TYCOON_DEFAULTS.rounds) as TycoonSettings['rounds'];
    s.bet = (Number(s.bet) || TYCOON_DEFAULTS.bet) as TycoonSettings['bet'];
    s.time = (Number(s.time) || TYCOON_DEFAULTS.time) as TycoonSettings['time'];
    for (const k of ['joker', 'revolution', 'trade'] as const) if (s[k] !== 'off') s[k] = 'on';
    if (s.eight !== 'on') s.eight = 'off';
    const participants = r.participants ?? [];
    const per = (src: Record<string, Card[]> | undefined) => Object.fromEntries(participants.map((x) => [x, [...(src?.[x] ?? [])]]));
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const t = r.table;
    return {
      game: 'tycoon',
      s,
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants,
      hands: per(r.hands),
      table: t && Array.isArray(t.cards) && t.cards.length > 0 ? { cards: [...t.cards], by: t.by ?? '' } : null,
      lastBy: r.lastBy ?? '',
      passed: r.passed ?? [],
      turn: r.turn ?? '',
      rev: !!r.rev,
      out: r.out ?? [],
      titles: r.titles ?? {},
      owe: r.owe ?? {},
      got: Object.fromEntries(Object.entries(r.got ?? {}).map(([k, v]) => [k, [...(v ?? [])]])),
      tradeTo: r.tradeTo ?? {},
      payout: r.payout ?? {},
      proxy: r.proxy ?? {},
      npcAt: r.npcAt ?? 0,
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
