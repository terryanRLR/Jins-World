// 땅따먹기 (오빠 요청 2026-12-24, 보드 묶음): 점과 점을 잇는 선을 돌아가며 하나씩 긋는다. 네모의 마지막 선을 그은 사람이 그 땅을 갖고 한 번 더.
// 바닐라 = 5 × 5 칸, 땅 하나에 1점, 땅이 가장 많은 사람이 이긴다. 비기면 함께 이긴다.
// 스위치로 ⭐ 별 땅(2점)을 켤 수 있다. 숨길 것이 없는 게임이라 privateView 가 없고, 폰 하나 모드도 가림 화면 없이 한다.
import { closedBy, lineCount, npcLine } from './dotsMath';
import { rngInt, shuffle } from './rng';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export interface DotsSettings {
  size: 4 | 5 | 6;
  star: 'on' | 'off';
  /** 진 사람이 저마다 내는 배틀칩 */
  stake: 0 | 50 | 100 | 200;
  rounds: 1 | 3;
  time: 15 | 20 | 30 | number;
}
export const DOTS_DEFAULTS: DotsSettings = { size: 5, star: 'off', stake: 50, rounds: 1, time: 20 };
export const MAX_PLAYERS = 8;
export const RESULT_MS = 9_000;
/** 선이 그어지는 그림 · 땅이 칠해지는 그림 */
export const LINE_MS = 350;
export const LAND_MS = 750;

export interface LastLine { seat: string; e: number; boxes: number[]; at: number }
export interface DotsState extends BaseState {
  game: 'dots';
  s: DotsSettings;
  round: number;
  phase: 'wait' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  turn: string;
  /** 그은 선 (차례대로) · 누가 그었나 (participants 의 몇 번째) */
  lines: number[];
  by: number[];
  /** 칸마다 누구 땅인가 (participants 의 몇 번째, 아직이면 -1) */
  land: number[];
  stars: number[];
  score: Record<string, number>;
  last: LastLine | null;
  readyAt: number;
  npcAt: number;
  winners: string[];
  payout: Record<string, number>;
  proxy: Record<string, boolean>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type DotsAction = { type: 'line'; e: number };

function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function ensureBank(st: DotsState, ctx: Ctx, seat: string): DotsState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: c.n - (c.debt ?? 0) } };
}
function markProxy(st: DotsState, seat: string, now: number): DotsState {
  return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}
/** 별 땅의 수: 판이 클수록 조금 더 */
export const starCount = (size: number) => size - 1;

function think(st: DotsState, now: number, anim: number, quick = false): DotsState {
  const d = rngInt(st.rng, quick ? 150 : 500, quick ? 450 : 1_400); const readyAt = now + anim; return { ...st, rng: d.state, readyAt, npcAt: readyAt + d.value, deadline: readyAt + st.s.time * 1000 };
}
function startRound(st0: DotsState, ctx: Ctx): DotsState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'final' }) };
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  const cells = st.s.size ** 2; const mix = shuffle(Array.from({ length: cells }, (_, i) => i), st.rng); const first = rngInt(mix.state, 0, participants.length - 1); const round = st.round + 1;
  return think({
    ...st, round, phase: 'play', phaseAt: now, participants, turn: participants[first.value], lines: [], by: [], land: Array(cells).fill(-1), stars: st.s.star === 'on' ? mix.items.slice(0, starCount(st.s.size)).sort((a, b) => a - b) : [],
    score: Object.fromEntries(participants.map((x) => [x, 0])), last: null, winners: [], payout: {}, proxy: {}, rng: first.state, log: pushLog(st.log, { at: now, kind: 'round', n: round }),
  }, now, 600);
}

function endRound(st: DotsState, now: number): DotsState {
  const best = Math.max(...st.participants.map((x) => st.score[x])); const W = st.participants.filter((x) => st.score[x] === best); const L = st.participants.filter((x) => !W.includes(x)); const pool = L.length * st.s.stake; const bank = { ...st.bank }; let log = st.log;
  const payout: Record<string, number> = Object.fromEntries(st.participants.map((x) => [x, 0]));
  for (const x of L) { let b = bank[x] ?? { n: 0, debt: 0 }; while (b.n < st.s.stake) { b = { n: b.n + LOAN, debt: b.debt + LOAN }; log = pushLog(log, { at: now, kind: 'loan', seats: [x], n: LOAN }); } bank[x] = { ...b, n: b.n - st.s.stake }; payout[x] = -st.s.stake || 0; }
  W.forEach((x, i) => { const n = Math.floor(pool / W.length) + (i < pool % W.length ? 1 : 0); const b = bank[x] ?? { n: 0, debt: 0 }; bank[x] = { ...b, n: b.n + n }; payout[x] = n; });
  return { ...st, bank, payout, winners: W, phase: 'result', phaseAt: now, deadline: 0, log: pushLog(log, { at: now, kind: 'dtwin', seats: W, n: payout[W[0]] }) };
}

function doLine(st: DotsState, e: number, now: number): DotsState {
  const n = st.s.size; const seat = st.turn; const me = st.participants.indexOf(seat); const boxes = closedBy(n, new Set(st.lines), e); const land = [...st.land]; for (const b of boxes) land[b] = me;
  const got = boxes.reduce((s, b) => s + (st.stars.includes(b) ? 2 : 1), 0);
  const next: DotsState = { ...st, lines: [...st.lines, e], by: [...st.by, me], land, score: { ...st.score, [seat]: st.score[seat] + got }, last: { seat, e, boxes, at: now } };
  if (next.lines.length >= lineCount(n)) return endRound(next, now);
  return boxes.length ? think(next, now, LAND_MS, true) : think({ ...next, turn: st.participants[(me + 1) % st.participants.length] }, now, LINE_MS);
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const dots: GameRules<DotsState, DotsAction, Partial<DotsSettings>> = {
  id: 'dots',
  title: '땅따먹기',
  rulesVersion: 1,
  defaultSettings: DOTS_DEFAULTS,
  settingsSchema: [
    { key: 'size', label: '판', help: '작을수록 빨리 끝나요', options: opt([[5, '5 × 5'], [4, '4 × 4 (빠른 판)'], [6, '6 × 6 (긴 판)']]) },
    { key: 'star', label: '⭐ 별 땅', help: '별이 있는 땅은 2점이에요', options: opt([['off', '끔'], ['on', '켬']]) },
    { key: 'stake', label: '내기', help: '진 사람이 저마다 내고, 이긴 사람이 가져가요', options: opt([[50, '🪙 50'], [100, '🪙 100'], [200, '🪙 200'], [0, '없음']]) },
    { key: 'rounds', label: '판 수', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: DotsSettings = { ...DOTS_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'dots', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], turn: '', lines: [], by: [], land: [], stars: [], score: {}, last: null, readyAt: 0, npcAt: 0, winners: [], payout: {}, proxy: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type !== 'line') return { error: '모르는 행동이에요' };
    if (st.phase !== 'play') return { error: '지금은 그을 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    const e = Number(a.e); if (!Number.isInteger(e) || e < 0 || e >= lineCount(st.s.size)) return { error: '판에 없는 선이에요' };
    return st.lines.includes(e) ? { error: '벌써 그은 선이에요' } : doLine(st, e, ctx.now);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    const a = autoOf(ctx, st.turn); if (!(a.auto && now >= st.npcAt) && now < st.deadline) return null;
    const base = a.auto && !a.npc ? markProxy(st, st.turn, now) : st; const d = npcLine(base.s.size, base.lines, base.stars, base.participants.length, a.level, base.rng); return doLine({ ...base, rng: d.rng }, d.e, now);
  },

  publicView(st) { const { rng: _r, npcAt: _n, ...rest } = st; return rest; },
  privateView() { return null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<DotsState>; const D = DOTS_DEFAULTS; const s: DotsSettings = { ...D, ...(r.s ?? {}) };
    s.size = ([4, 5, 6].includes(Number(s.size)) ? Number(s.size) : D.size) as DotsSettings['size']; s.star = s.star === 'on' ? 'on' : 'off'; s.stake = ([0, 50, 100, 200].includes(Number(s.stake)) ? Number(s.stake) : D.stake) as DotsSettings['stake']; s.rounds = Number(s.rounds) === 3 ? 3 : 1; s.time = Number(s.time) || D.time;
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 }; const l = r.last;
    return {
      game: 'dots', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], turn: r.turn ?? '', lines: r.lines ?? [], by: r.by ?? [], land: r.land ?? [], stars: r.stars ?? [], score: r.score ?? {},
      last: l ? { seat: l.seat ?? '', e: l.e ?? 0, boxes: l.boxes ?? [], at: l.at ?? 0 } : null, readyAt: r.readyAt ?? 0, npcAt: r.npcAt ?? 0, winners: r.winners ?? [], payout: r.payout ?? {}, proxy: r.proxy ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
