// 고스톱 · 맞고 (오빠 요청 2026-12-24, 카드 묶음): 화투 마흔여덟 장으로 바닥 패를 먹어 점수를 낸다.
// 바닐라 = 셋이 치면 3점, 둘이 치면(맞고) 7점부터 고 · 스톱. 뻑 · 쪽 · 따닥 · 싹쓸이 · 폭탄 · 흔들기 · 총통, 피박 · 광박 · 멍따 · 고박, 나가리 다음 판은 두 배.
// 방에 넷 이상이면 한 판에 셋씩 돌아가며 친다: 가장 적게 친 사람부터. 쉬는 사람은 구경한다.
// 숨은 정보: 남의 손패 · 덮어 놓은 더미. 배틀칩은 가짜 돈이라 올인이 없다: 모자라면 가족 대출 500.
import { type Eyes, GO_DECK, type Hwa, type Part, alike, givePi, monthOf, npcCard, npcGo, npcTake, piCount, scoreOf } from './gostopMath';
import { type Hinder, fixHinder, hinderSwitch } from './hinder';
import { rngInt, shuffle } from './rng';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  LOAN, START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

export interface GostopSettings {
  rounds: 3 | 5 | 10;
  /** 1점에 얼마 */
  per: 5 | 10 | 20 | 50;
  /** 셋 이상일 때 한 판에 몇 명이 치나 */
  seats: 3 | 2;
  /** 피박 · 광박 · 멍따 · 고박 */
  bak: 'on' | 'off';
  /** 상대 방해: 끄면 남의 피를 안 뺏는다 */
  hinder: Hinder;
  /** 나가리 다음 판 두 배 */
  carry: 'on' | 'off';
  /** 한 사람이 한 판에 내는 돈의 상한 (0 = 없음) */
  cap: 0 | 300 | 500 | 1000;
  time: 15 | 20 | 30 | number;
}
export const GOSTOP_DEFAULTS: GostopSettings = { rounds: 5, per: 10, seats: 3, bak: 'on', carry: 'on', cap: 500, time: 20, hinder: 'on' };
export const RESULT_MS = 11_000;
/** 한 차례를 보여 주는 시간 · 뻑이나 쪽처럼 외칠 것이 있으면 조금 더 */
export const TURN_MS = 1_300;
export const SHOUT_MS = 1_900;
export const DEAL_MS = 1_200;

export type Shout = '쪽' | '뻑' | '뻑 먹기' | '자뻑' | '따닥' | '싹쓸이' | '폭탄' | '흔들기';
/** 방금 한 차례에 일어난 일 */
export interface Turn { seat: string; at: number; played: Hwa[]; flip: Hwa; took: Hwa[]; stole: Hwa[]; words: Shout[] }
export interface GostopState extends BaseState {
  game: 'gostop';
  s: GostopSettings;
  round: number;
  phase: 'wait' | 'play' | 'pick' | 'go' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 이번 판에 쉬는 사람 · 여태 몇 판 쳤나 */
  rest: string[];
  plays: Record<string, number>;
  turn: string;
  hands: Record<string, Hwa[]>;
  deck: Hwa[];
  floor: Hwa[];
  got: Record<string, Hwa[]>;
  /** 싸 놓은 달 → 싼 사람 */
  ppuk: Record<string, string>;
  ppukN: Record<string, number>;
  /** 고 횟수 · 마지막 고 때의 점수 · 마지막으로 고를 부른 사람 */
  go: Record<string, number>;
  base: Record<string, number>;
  lastGo: string;
  shakes: Record<string, number>;
  /** 흔든 달 (모두에게 보인다) */
  shook: Record<string, number[]>;
  /** 폭탄을 던져서 뒤집기만 해도 되는 차례 수 */
  free: Record<string, number>;
  /** 뒤집은 장으로 무엇을 가져갈지 고르는 중 */
  choice: Hwa[];
  last: Turn | null;
  readyAt: number;
  npcAt: number;
  /** 나가리로 쌓인 두 배 (0 = 없음) */
  carried: number;
  winners: string[];
  payout: Record<string, number>;
  why: '' | 'stop' | 'chong' | 'ppuk3' | 'none';
  win: { parts: Part[]; go: number; mults: { name: string; x: number }[]; points: number; tags: Record<string, string[]>; seat: string; month: number } | null;
  lastWinner: string;
  proxy: Record<string, boolean>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type GostopAction =
  | { type: 'play'; card: Hwa; pick?: Hwa; shake?: boolean; bomb?: boolean }
  | { type: 'flip' }
  | { type: 'take'; card: Hwa }
  | { type: 'go' }
  | { type: 'stop' };

/** 이만큼 나면 고 · 스톱 */
export const needOf = (players: number) => (players === 2 ? 7 : 3);
export const turnsLeft = (st: Pick<GostopState, 'free'> & { hands?: Record<string, Hwa[]>; counts?: Record<string, number> }, seat: string) => (st.hands?.[seat]?.length ?? st.counts?.[seat] ?? 0) + (st.free[seat] ?? 0);

function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function ensureBank(st: GostopState, ctx: Ctx, seat: string): GostopState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: c.n - (c.debt ?? 0) } };
}
function markProxy(st: GostopState, seat: string, now: number): GostopState {
  return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}
function wait(st: GostopState, now: number, anim: number): GostopState {
  const d = rngInt(st.rng, 450, 1_250); const readyAt = now + anim; return { ...st, rng: d.state, readyAt, npcAt: readyAt + d.value, deadline: readyAt + st.s.time * 1000 };
}

/** 이번 판에 칠 사람. 넷 이상이면 가장 적게 친 사람부터, 나가리 다음 판은 같은 사람끼리 */
function whoPlays(st: GostopState, all: string[]): string[] {
  const max = all.length > st.s.seats ? st.s.seats : Math.min(3, all.length); if (all.length <= max) return all;
  if (st.why === 'none' && st.participants.length === max && st.participants.every((x) => all.includes(x))) return st.participants;
  const order = [...all].sort((a, b) => (st.plays[a] ?? 0) - (st.plays[b] ?? 0) || Number(st.participants.includes(a)) - Number(st.participants.includes(b)) || all.indexOf(a) - all.indexOf(b)).slice(0, max);
  return all.filter((x) => order.includes(x));
}
function startRound(st0: GostopState, ctx: Ctx): GostopState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'final' }) };
  const all = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (all.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants: all, rest: [] };
  const participants = whoPlays(st, all); for (const x of all) st = ensureBank(st, ctx, x);
  const round = st.round + 1; const n = participants.length === 2 ? 10 : 7; const f = participants.length === 2 ? 8 : 6; const zero = Object.fromEntries(participants.map((x) => [x, 0]));
  // 바닥에 같은 달이 넷이면 새로 섞는다
  let rng = st.rng; let deck: Hwa[]; let floor: Hwa[]; do { const sh = shuffle(GO_DECK, rng); rng = sh.state; deck = [...sh.items]; floor = deck.splice(0, f); } while (floor.some((c) => floor.filter((x) => monthOf(x) === monthOf(c)).length === 4));
  const hands: Record<string, Hwa[]> = {}; for (const x of participants) hands[x] = deck.splice(0, n).sort((a, b) => a - b);
  const first = participants.includes(st.lastWinner) ? st.lastWinner : participants[(round - 1) % participants.length];
  st = {
    ...st, round, phase: 'play', phaseAt: now, participants, rest: all.filter((x) => !participants.includes(x)), plays: { ...st.plays, ...Object.fromEntries(participants.map((x) => [x, (st.plays[x] ?? 0) + 1])) }, turn: first, hands, deck, floor,
    got: Object.fromEntries(participants.map((x) => [x, []])), ppuk: {}, ppukN: {}, go: zero, base: Object.fromEntries(participants.map((x) => [x, needOf(participants.length) - 1])), lastGo: '', shakes: {}, shook: {}, free: {}, choice: [], last: null, winners: [], payout: {}, why: '', win: null, proxy: {}, rng,
    log: pushLog(st.log, { at: now, kind: 'round', n: round }),
  };
  // 총통: 손에 같은 달 넉 장
  const i = participants.indexOf(first); const order = participants.map((_, k) => participants[(i + k) % participants.length]);
  for (const x of order) { const m = hands[x].map(monthOf).find((v, _k, a) => a.filter((y) => y === v).length === 4); if (m) return endRound(st, x, 'chong', now, m); }
  return wait(st, now, DEAL_MS);
}

/** 판이 끝났다. seat 가 이겼다 */
function endRound(st: GostopState, seat: string, why: 'stop' | 'chong' | 'ppuk3', now: number, month = 0): GostopState {
  const P = st.participants; const L = P.filter((x) => x !== seat); const need = needOf(P.length); const got = st.got[seat] ?? []; const sc = scoreOf(got); const go = why === 'stop' ? st.go[seat] ?? 0 : 0; const on = st.s.bak === 'on';
  const parts: Part[] = why === 'stop' ? sc.parts : [{ name: why === 'chong' ? `총통 (${month}월 넉 장)` : '세 번 뻑', n: need }]; const mults: { name: string; x: number }[] = [];
  if (why === 'stop') { if (go >= 3) mults.push({ name: `${go}고`, x: 2 ** (go - 2) }); const sh = st.shakes[seat] ?? 0; if (sh) mults.push({ name: sh > 1 ? `흔들기 · 폭탄 ${sh}번` : '흔들기 · 폭탄', x: 2 ** sh }); if (on && sc.yeol >= 7) mults.push({ name: '멍따', x: 2 }); }
  if (st.carried) mults.push({ name: '나가리', x: 2 ** st.carried });
  const points = (parts.reduce((s, p) => s + p.n, 0) + go) * mults.reduce((s, m) => s * m.x, 1); const tags: Record<string, string[]> = {}; const owe: Record<string, number> = {};
  for (const x of L) {
    const t: string[] = []; let k = 1; const his = st.got[x] ?? [];
    if (on && why === 'stop') {
      const pi = piCount(his); if (sc.pi >= 10 && pi > 0 && pi <= (P.length === 2 ? 7 : 5)) { t.push('피박'); k *= 2; }
      if (sc.gwang >= 3 && scoreOf(his).gwang === 0) { t.push('광박'); k *= 2; }
      if (P.length === 2 && (st.go[x] ?? 0) > 0) { t.push('고박'); k *= 2; }
    }
    tags[x] = t; owe[x] = points * k * st.s.per; if (st.s.cap > 0) owe[x] = Math.min(st.s.cap, owe[x]);
  }
  // 셋이 칠 때 고박: 마지막에 고를 부른 사람이 남의 몫까지 낸다
  if (on && why === 'stop' && P.length === 3 && L.includes(st.lastGo)) { const x = st.lastGo; const y = L.find((v) => v !== x)!; owe[x] += owe[y]; owe[y] = 0; tags[x] = [...tags[x], '고박']; }
  const bank = { ...st.bank }; let log = st.log; const payout: Record<string, number> = { [seat]: 0 };
  for (const x of L) { let b = bank[x] ?? { n: 0, debt: 0 }; while (b.n < owe[x]) { b = { n: b.n + LOAN, debt: b.debt + LOAN }; log = pushLog(log, { at: now, kind: 'loan', seats: [x], n: LOAN }); } bank[x] = { ...b, n: b.n - owe[x] }; payout[x] = -owe[x] || 0; payout[seat] += owe[x]; }
  bank[seat] = { ...(bank[seat] ?? { n: 0, debt: 0 }), n: (bank[seat]?.n ?? 0) + payout[seat] };
  return { ...st, bank, payout, winners: [seat], lastWinner: seat, why, win: { parts, go, mults, points, tags, seat, month }, carried: 0, phase: 'result', phaseAt: now, deadline: 0, choice: [], log: pushLog(log, { at: now, kind: 'gswin', seats: [seat], n: payout[seat] }) };
}
function nobody(st: GostopState, now: number): GostopState {
  return { ...st, phase: 'result', phaseAt: now, deadline: 0, choice: [], winners: [], why: 'none', win: null, payout: Object.fromEntries(st.participants.map((x) => [x, 0])), carried: st.s.carry === 'on' ? Math.min(3, st.carried + 1) : 0, log: pushLog(st.log, { at: now, kind: 'gsnone' }) };
}

/** 남에게서 피를 한 장씩 (n 번) */
function steal(st: GostopState, seat: string, n: number): { got: Record<string, Hwa[]>; stole: Hwa[] } {
  const got = { ...st.got }; const stole: Hwa[] = []; if (n > 0 && st.s.hinder !== 'off') for (const x of st.participants) if (x !== seat) { const g = givePi(got[x] ?? [], n); got[x] = g.left; stole.push(...g.gave); }
  got[seat] = [...(got[seat] ?? []), ...stole]; return { got, stole };
}
/** 가져온 것을 정리하고 고 · 스톱이나 다음 사람으로 */
function settle(st0: GostopState, take: number, now: number): GostopState {
  let st = st0; const seat = st.turn; const last = turnsLeft(st, seat) === 0; const words = [...st.last!.words]; let n = take;
  if (!st.floor.length && !last) { words.push('싹쓸이'); n++; }
  const s = steal(st, seat, n); st = { ...st, got: s.got, choice: [], last: { ...st.last!, at: now, stole: s.stole, words } };
  if (words.length) st = { ...st, log: words.reduce((l, w) => pushLog(l, { at: now, kind: `gs:${w}`, seats: [seat] }), st.log) };
  if ((st.ppukN[seat] ?? 0) >= 3) return endRound(st, seat, 'ppuk3', now);
  const sum = scoreOf(st.got[seat]).sum; const anim = words.length ? SHOUT_MS : TURN_MS;
  if (sum > (st.base[seat] ?? 0)) return last ? endRound(st, seat, 'stop', now) : wait({ ...st, phase: 'go', phaseAt: now }, now, anim);
  return pass(st, now, anim);
}
function pass(st: GostopState, now: number, anim: number): GostopState {
  const P = st.participants; const i = P.indexOf(st.turn); for (let k = 1; k <= P.length; k++) { const x = P[(i + k) % P.length]; if (turnsLeft(st, x) > 0) return wait({ ...st, phase: 'play', phaseAt: now, turn: x }, now, anim); }
  return nobody(st, now);
}

const onFloor = (floor: Hwa[], m: number) => floor.filter((c) => monthOf(c) === m);
const drop = (list: Hwa[], out: Hwa[]) => list.filter((c) => !out.includes(c));
type Go = { card: Hwa; pick?: Hwa; shake?: boolean; bomb?: boolean } | null;
/** 한 차례: 손패를 내고 더미를 뒤집는다. a 가 null 이면 뒤집기만 (폭탄 뒤) */
function doTurn(st0: GostopState, a: Go, now: number): GostopState | { error: string } {
  let st = st0; const seat = st.turn; const hand = st.hands[seat] ?? []; let floor = [...st.floor]; const took: Hwa[] = []; const words: Shout[] = []; let n = 0; let played: Hwa[] = []; let target: Hwa[] = []; let m = 0; const ppuk = { ...st.ppuk };
  if (a) {
    if (!hand.includes(a.card)) return { error: '손에 없는 화투예요' };
    m = monthOf(a.card); const same = hand.filter((c) => monthOf(c) === m); const on = onFloor(floor, m); played = [a.card];
    if (a.bomb) { if (same.length !== 3 || on.length !== 1) return { error: '폭탄은 같은 달 석 장이 손에 있고 바닥에 한 장 있을 때만 돼요' }; played = same; words.push('폭탄'); n++; st = { ...st, free: { ...st.free, [seat]: (st.free[seat] ?? 0) + 2 }, shakes: { ...st.shakes, [seat]: (st.shakes[seat] ?? 0) + 1 } }; }
    else if (a.shake) { if (same.length !== 3 || on.length !== 0) return { error: '흔들기는 같은 달 석 장이 손에 있고 바닥에 없을 때만 돼요' }; words.push('흔들기'); st = { ...st, shakes: { ...st.shakes, [seat]: (st.shakes[seat] ?? 0) + 1 }, shook: { ...st.shook, [seat]: [...(st.shook[seat] ?? []), m] } }; }
    if (on.length === 2 && !alike(on[0], on[1]) && !(a.pick !== undefined && on.includes(a.pick))) return { error: '바닥에서 가져올 것을 골라요' };
    target = on.length === 2 ? [a.pick !== undefined && on.includes(a.pick) ? a.pick : on[0]] : on;
  } else { if ((st.free[seat] ?? 0) <= 0) return { error: '손패를 먼저 내요' }; st = { ...st, free: { ...st.free, [seat]: st.free[seat] - 1 } }; }
  st = { ...st, hands: { ...st.hands, [seat]: drop(hand, played) } }; const last = turnsLeft(st, seat) === 0; const deck = [...st.deck]; const flip = deck.shift()!; const fm = monthOf(flip); const on = a ? onFloor(floor, m) : [];
  const eat = (month: number) => { const own = ppuk[month]; words.push(own === seat ? '자뻑' : '뻑 먹기'); n += own === seat ? 2 : 1; delete ppuk[month]; };
  let choice: Hwa[] = []; let flipOn: Hwa[] = [];
  if (a && fm === m) {
    // 낸 달이 또 나왔다 (폭탄 · 석 장 먹기는 넷이 다 나와서 여기 올 수 없다)
    if (on.length === 0) { took.push(a.card, flip); words.push('쪽'); if (!last) n++; }
    else if (on.length === 1) { floor.push(a.card, flip); words.push('뻑'); ppuk[m] = seat; st = { ...st, ppukN: { ...st.ppukN, [seat]: (st.ppukN[seat] ?? 0) + 1 } }; }
    else { took.push(a.card, flip, ...on); floor = drop(floor, on); words.push('따닥'); if (!last) n++; }
  } else {
    if (a) { if (on.length === 0) floor.push(a.card); else { took.push(...played, ...target); floor = drop(floor, target); if (on.length === 3) eat(m); } }
    flipOn = onFloor(floor, fm);
    if (flipOn.length === 0) floor.push(flip); else if (flipOn.length === 2 && !alike(flipOn[0], flipOn[1])) choice = flipOn; else { const t = flipOn.length === 2 ? [flipOn[0]] : flipOn; took.push(flip, ...t); floor = drop(floor, t); if (flipOn.length === 3) eat(fm); }
  }
  st = { ...st, deck, floor, ppuk, got: { ...st.got, [seat]: [...(st.got[seat] ?? []), ...took] }, last: { seat, at: now, played, flip, took, stole: [], words } };
  // 뒤집은 장의 짝이 둘이면 무엇을 가져갈지 먼저 고른다. 뺏을 피는 고른 다음에 (n 은 words 로 다시 센다)
  if (choice.length) return wait({ ...st, phase: 'pick', phaseAt: now, choice }, now, TURN_MS - 300);
  return settle(st, n, now);
}
/** 뒤집은 장으로 고른 것을 가져간다 */
function doTake(st: GostopState, card: Hwa, now: number): GostopState | { error: string } {
  if (!st.choice.includes(card) || !st.last) return { error: '둘 가운데 하나를 골라요' };
  const took = [...st.last.took, st.last.flip, card]; const seat = st.turn; const w = st.last.words; const n = (w.includes('폭탄') ? 1 : 0) + (w.includes('뻑 먹기') ? 1 : 0) + (w.includes('자뻑') ? 2 : 0);
  return settle({ ...st, floor: drop(st.floor, [card]), got: { ...st.got, [seat]: [...st.got[seat], st.last.flip, card] }, last: { ...st.last, took } }, n, now);
}
function doGo(st: GostopState, now: number): GostopState {
  const seat = st.turn; const go = (st.go[seat] ?? 0) + 1;
  return pass({ ...st, go: { ...st.go, [seat]: go }, base: { ...st.base, [seat]: scoreOf(st.got[seat]).sum }, lastGo: seat, log: pushLog(st.log, { at: now, kind: 'gsgo', seats: [seat], n: go }) }, now, 1_000);
}

const eyesOf = (st: GostopState, seat: string): Eyes => ({ hand: st.hands[seat] ?? [], floor: st.floor, mine: st.got[seat] ?? [], theirs: st.participants.filter((x) => x !== seat).map((x) => st.got[x] ?? []) });
/** NPC 가 (또는 자리 비운 사람 대신) 한 수 */
function npcAct(st: GostopState, level: NpcLevel, now: number): GostopState {
  const seat = st.turn; const e = eyesOf(st, seat); let r: GostopState | { error: string };
  if (st.phase === 'go') { const g = npcGo(e, needOf(st.participants.length), turnsLeft(st, seat), st.go[seat] ?? 0, level, st.rng); const s = { ...st, rng: g.rng }; return g.go ? doGo(s, now) : endRound(s, seat, 'stop', now); }
  if (st.phase === 'pick') { const t = npcTake(st.choice, e, level, st.rng); r = doTake({ ...st, rng: t.rng }, t.card, now); return 'error' in r ? st : r; }
  if (!e.hand.length) { r = doTurn(st, null, now); return 'error' in r ? st : r; }
  // 폭탄이 되면 던진다. 흔들 수 있으면 흔든다
  const count = (m: number) => e.hand.filter((c) => monthOf(c) === m).length; const boom = level !== 'easy' ? e.hand.find((c) => count(monthOf(c)) === 3 && onFloor(e.floor, monthOf(c)).length === 1) : undefined;
  if (boom !== undefined) { r = doTurn(st, { card: boom, bomb: true }, now); if (!('error' in r)) return r; }
  const p = npcCard(e, level, st.rng); const m = monthOf(p.card); r = doTurn({ ...st, rng: p.rng }, { card: p.card, pick: p.pick, shake: count(m) === 3 && !onFloor(e.floor, m).length }, now); return 'error' in r ? st : r;
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const gostop: GameRules<GostopState, GostopAction, Partial<GostopSettings>> = {
  id: 'gostop',
  title: '고스톱',
  rulesVersion: 2,
  defaultSettings: GOSTOP_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: opt([[5, '5판'], [3, '3판'], [10, '10판']]) },
    { key: 'seats', label: '한 판에', help: '사람이 더 많으면 돌아가며 쉬어요', options: opt([[3, '셋이 고스톱'], [2, '둘이 맞고']]) },
    { key: 'per', label: '1점에', options: opt([[10, '🪙 10'], [5, '🪙 5'], [20, '🪙 20'], [50, '🪙 50']]) },
    { key: 'cap', label: '한 판 상한', help: '한 사람이 한 판에 내는 가장 큰돈', options: opt([[500, '🪙 500'], [300, '🪙 300'], [1000, '🪙 1000'], [0, '없음']]) },
    { key: 'bak', label: '박', help: '피박, 광박, 멍따, 고박', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch('끄면 쪽, 따닥, 싹쓸이, 폭탄을 해도 남의 피를 안 뺏어요'),
    { key: 'carry', label: '나가리', help: '아무도 못 이기면 다음 판이 두 배', options: opt([['on', '다음 판 두 배'], ['off', '그대로']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: GostopSettings = { ...GOSTOP_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'gostop', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], rest: [], plays: {}, turn: '', hands: {}, deck: [], floor: [], got: {}, ppuk: {}, ppukN: {}, go: {}, base: {}, lastGo: '', shakes: {}, shook: {}, free: {}, choice: [], last: null,
      readyAt: 0, npcAt: 0, carried: 0, winners: [], payout: {}, why: '', win: null, lastWinner: '', proxy: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 쉬는 차례예요' };
    if (st.phase !== 'play' && st.phase !== 'pick' && st.phase !== 'go') return { error: '지금은 낼 때가 아니에요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    if (st.phase === 'go') return a?.type === 'go' ? doGo(st, ctx.now) : a?.type === 'stop' ? endRound(st, seat, 'stop', ctx.now) : { error: '고나 스톱을 골라요' };
    if (st.phase === 'pick') return a?.type === 'take' ? doTake(st, Number(a.card), ctx.now) : { error: '둘 가운데 하나를 골라요' };
    if (a?.type === 'flip') return doTurn(st, null, ctx.now);
    return a?.type === 'play' ? doTurn(st, { card: Number(a.card), ...(a.pick !== undefined ? { pick: Number(a.pick) } : {}), shake: !!a.shake, bomb: !!a.bomb }, ctx.now) : { error: '모르는 행동이에요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    const a = autoOf(ctx, st.turn); if (!(a.auto && now >= st.npcAt) && now < st.deadline) return null;
    // 시간이 다 된 사람은 대신 내 준다. 고 · 스톱을 못 정했으면 스톱
    if (!a.auto && st.phase === 'go') return endRound(st, st.turn, 'stop', now);
    return npcAct(a.auto && !a.npc ? markProxy(st, st.turn, now) : st, a.level, now);
  },

  publicView(st) {
    const { rng: _r, npcAt: _n, hands, deck, ...rest } = st; const counts = Object.fromEntries(st.participants.map((x) => [x, hands[x]?.length ?? 0]));
    return { ...rest, counts, deckLeft: deck.length, ...(st.phase === 'result' ? { hands } : {}) };
  },
  privateView(st, seat) { return st.phase !== 'wait' && st.phase !== 'final' && st.hands[seat]?.length ? { round: st.round, hand: st.hands[seat] } : null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<GostopState>; const D = GOSTOP_DEFAULTS; const s: GostopSettings = { ...D, ...(r.s ?? {}) }; const pick = <T,>(v: unknown, list: T[], d: T): T => list.find((x) => x === (Number(v) as unknown)) ?? d;
    s.rounds = pick(s.rounds, [3, 5, 10], D.rounds) as GostopSettings['rounds']; s.per = pick(s.per, [5, 10, 20, 50], D.per) as GostopSettings['per']; s.seats = Number(s.seats) === 2 ? 2 : 3; s.bak = s.bak === 'off' ? 'off' : 'on'; s.carry = s.carry === 'off' ? 'off' : 'on'; s.hinder = fixHinder(s.hinder); s.cap = pick(s.cap, [0, 300, 500, 1000], D.cap) as GostopSettings['cap']; s.time = Number(s.time) || D.time;
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 }; const P = r.participants ?? []; const lists = (v?: Record<string, number[]>) => Object.fromEntries(Object.entries(v ?? {}).map(([k, x]) => [k, [...(x ?? [])]])); const l = r.last; const w = r.win;
    return {
      game: 'gostop', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: P, rest: r.rest ?? [], plays: r.plays ?? {}, turn: r.turn ?? '', hands: lists(r.hands), deck: r.deck ?? [], floor: r.floor ?? [],
      got: { ...Object.fromEntries(P.map((x) => [x, [] as Hwa[]])), ...lists(r.got) }, ppuk: ppukOf(r.ppuk), ppukN: r.ppukN ?? {}, go: r.go ?? {}, base: r.base ?? {}, lastGo: r.lastGo ?? '', shakes: r.shakes ?? {}, shook: lists(r.shook), free: r.free ?? {}, choice: r.choice ?? [],
      last: l ? { seat: l.seat ?? '', at: l.at ?? 0, played: l.played ?? [], flip: l.flip ?? 0, took: l.took ?? [], stole: l.stole ?? [], words: l.words ?? [] } : null, readyAt: r.readyAt ?? 0, npcAt: r.npcAt ?? 0, carried: r.carried ?? 0, winners: r.winners ?? [], payout: r.payout ?? {}, why: r.why ?? '',
      win: w ? { parts: w.parts ?? [], go: w.go ?? 0, mults: w.mults ?? [], points: w.points ?? 0, tags: Object.fromEntries(Object.entries(w.tags ?? {}).map(([k, x]) => [k, [...(x ?? [])]])), seat: w.seat ?? '', month: w.month ?? 0 } : null, lastWinner: r.lastWinner ?? '', proxy: r.proxy ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
/** Firebase 는 1, 2, 3 … 이 이름인 묶음을 배열로 돌려주기도 한다 */
function ppukOf(v: unknown): Record<string, string> { return Object.fromEntries(Object.entries((v ?? {}) as Record<string, string | null>).filter(([, x]) => typeof x === 'string')) as Record<string, string>; }
