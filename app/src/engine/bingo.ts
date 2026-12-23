// 빙고 (오빠 요청 2026-12-23, 보드 묶음): 모두 같은 숫자(낱말)를 저마다 다른 자리에 적고, 돌아가며 하나씩 불러서 지운다.
// 바닐라 = 5 × 5 칸에 1 ~ 25, 가로 · 세로 · 대각선 세 줄을 먼저 만들면 빙고. 같은 순간에 여럿이면 함께 이긴다.
// 시작하기 전에 판을 섞거나 두 칸을 맞바꿀 수 있다.
// 숨은 정보: 남의 판. 몇 줄인지 · 한 칸 남았는지만 모두에게 보이고, 판이 끝나면 판을 모두 펼친다.
import { type Deck, DECKS, doneLines, isNear, npcPick } from './bingoMath';
import { rngInt, shuffle } from './rng';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export interface BingoSettings {
  size: 3 | 4 | 5;
  /** 이만큼 줄을 만들면 이긴다 */
  lines: 1 | 2 | 3 | 5;
  deck: Deck;
  diag: 'on' | 'off';
  /** 진 사람이 저마다 내는 배틀칩 */
  stake: 0 | 50 | 100 | 200;
  rounds: 1 | 3;
  time: 15 | 20 | 30 | number;
}
export const BINGO_DEFAULTS: BingoSettings = { size: 5, lines: 3, deck: 'num', diag: 'on', stake: 50, rounds: 1, time: 20 };
export const MAX_PLAYERS = 8;
/** 판을 꾸미는 시간 · 부른 것을 보여 주는 시간 */
export const SET_MS = 30_000;
export const CALL_MS = 1_100;
export const RESULT_MS = 9_000;

export interface Call { seat: string; item: number; at: number }
export interface BingoState extends BaseState {
  game: 'bingo';
  s: BingoSettings;
  round: number;
  phase: 'wait' | 'set' | 'play' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 이번 판에 들어간 것 (칸 수만큼, 모두 같다) */
  items: number[];
  /** 사람마다 판 (숨은 정보) */
  boards: Record<string, number[]>;
  /** 판을 다 꾸민 사람 */
  ready: Record<string, boolean>;
  turn: string;
  /** 부른 것 (차례대로) */
  called: number[];
  last: Call | null;
  /** 사람마다 몇 줄 · 한 칸 남았나 */
  count: Record<string, number>;
  near: Record<string, boolean>;
  /** 결과 때 펼친 판 */
  shown: Record<string, number[]>;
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
/** arrange 는 꾸미는 중의 판 (시간이 다 돼도 꾸민 데까지 남게) · ready 는 다 꾸몄다 · call 은 부르기 */
export type BingoAction = { type: 'arrange'; board: number[] } | { type: 'ready'; board?: number[] } | { type: 'call'; item: number };

const diagOn = (s: BingoSettings) => s.diag === 'on';
/** 판 크기로 만들 수 있는 줄보다 많이 고르면 그만큼으로 */
export const goalOf = (s: Pick<BingoSettings, 'size' | 'lines' | 'diag'>) => Math.min(s.lines, s.size * 2 + (s.diag === 'on' ? 2 : 0));

function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function ensureBank(st: BingoState, ctx: Ctx, seat: string): BingoState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: c.n - (c.debt ?? 0) } };
}
function markProxy(st: BingoState, seat: string, now: number): BingoState {
  return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

function startRound(st0: BingoState, ctx: Ctx): BingoState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).slice(0, MAX_PLAYERS); const participants = seats.map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  const cells = st.s.size ** 2; const all = st.s.deck === 'num' ? Array.from({ length: cells }, (_, i) => i + 1) : DECKS[st.s.deck].map((_, i) => i);
  const pick = shuffle(all, st.rng); let rng = pick.state; const items = pick.items.slice(0, cells).sort((a, b) => a - b); const boards: Record<string, number[]> = {};
  for (const x of participants) { const b = shuffle(items, rng); rng = b.state; boards[x] = b.items; }
  const first = rngInt(rng, 0, participants.length - 1); const round = st.round + 1;
  return {
    ...st, round, phase: 'set', phaseAt: now, deadline: now + SET_MS, participants, items, boards, ready: Object.fromEntries(seats.filter((x) => x.isNpc).map((x) => [x.id, true])), turn: participants[first.value], called: [], last: null,
    count: Object.fromEntries(participants.map((x) => [x, 0])), near: {}, shown: {}, winners: [], payout: {}, proxy: {}, rng: first.state, log: pushLog(st.log, { at: now, kind: 'round', n: round }),
  };
}
/** 다음에 부를 때까지: 그림이 끝난 뒤 조금 생각하고, 사람에게는 제한시간을 새로 준다 */
function think(st: BingoState, now: number, anim: number): BingoState {
  const d = rngInt(st.rng, 500, 1_300); const readyAt = now + anim; return { ...st, rng: d.state, readyAt, npcAt: readyAt + d.value, deadline: readyAt + st.s.time * 1000 };
}
const toPlay = (st: BingoState, now: number): BingoState => think({ ...st, phase: 'play', phaseAt: now }, now, 600);

function endRound(st: BingoState, W: string[], now: number): BingoState {
  const L = st.participants.filter((x) => !W.includes(x)); const pool = L.length * st.s.stake; const bank = { ...st.bank }; let log = st.log;
  const payout: Record<string, number> = Object.fromEntries(st.participants.map((x) => [x, 0]));
  for (const x of L) { let b = bank[x] ?? { n: 0, debt: 0 }; while (b.n < st.s.stake) { b = { n: b.n + LOAN, debt: b.debt + LOAN }; log = pushLog(log, { at: now, kind: 'loan', seats: [x], n: LOAN }); } bank[x] = { ...b, n: b.n - st.s.stake }; payout[x] = -st.s.stake || 0; }
  W.forEach((x, i) => { const n = Math.floor(pool / W.length) + (i < pool % W.length ? 1 : 0); const b = bank[x] ?? { n: 0, debt: 0 }; bank[x] = { ...b, n: b.n + n }; payout[x] = n; });
  return { ...st, bank, payout, winners: W, shown: st.boards, near: {}, phase: 'result', phaseAt: now, deadline: 0, log: pushLog(log, { at: now, kind: 'bgwin', seats: W, n: payout[W[0]] }) };
}

function doCall(st: BingoState, item: number, now: number): BingoState {
  const { size } = st.s; const diag = diagOn(st.s); const goal = goalOf(st.s); const called = [...st.called, item]; const P = st.participants; let log = st.log;
  const count = Object.fromEntries(P.map((x) => [x, doneLines(st.boards[x], called, size, diag).length])); const W = P.filter((x) => count[x] >= goal);
  const near = Object.fromEntries(P.filter((x) => count[x] < goal && isNear(st.boards[x], called, size, diag, goal)).map((x) => [x, true]));
  if (!W.length) for (const x of P) if (near[x] && !st.near[x]) log = pushLog(log, { at: now, kind: 'bgnear', seats: [x] });
  const next: BingoState = { ...st, log, called, count, near, last: { seat: st.turn, item, at: now } };
  if (W.length) return endRound(next, W, now);
  return think({ ...next, turn: P[(P.indexOf(st.turn) + 1) % P.length] }, now, CALL_MS);
}
/** 남의 것으로 바꿔 치지 못하게: 같은 것들을 자리만 바꾼 판인가 */
const sameItems = (a: unknown, items: number[]): a is number[] => { const l = Array.isArray(a) ? a.map(Number) : []; return l.length === items.length && [...l].sort((x, y) => x - y).every((v, i) => v === items[i]); };

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const bingo: GameRules<BingoState, BingoAction, Partial<BingoSettings>> = {
  id: 'bingo',
  title: '빙고',
  rulesVersion: 1,
  defaultSettings: BINGO_DEFAULTS,
  settingsSchema: [
    { key: 'size', label: '판', help: '작을수록 빨리 끝나요', options: opt([[5, '5 × 5'], [4, '4 × 4'], [3, '3 × 3 (빠른 판)']]) },
    { key: 'lines', label: '몇 줄', help: '이만큼 줄을 먼저 만들면 빙고!', options: opt([[3, '3줄'], [1, '1줄'], [2, '2줄'], [5, '5줄']]) },
    { key: 'deck', label: '무엇으로', options: opt([['num', '🔢 숫자'], ['animal', '🐶 동물'], ['food', '🍎 먹을거리'], ['thing', '🎁 물건']]) },
    { key: 'diag', label: '대각선', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'stake', label: '내기', help: '진 사람이 저마다 내고, 이긴 사람이 가져가요', options: opt([[50, '🪙 50'], [100, '🪙 100'], [200, '🪙 200'], [0, '없음']]) },
    { key: 'rounds', label: '판 수', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: BingoSettings = { ...BINGO_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'bingo', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], items: [], boards: {}, ready: {}, turn: '', called: [], last: null, count: {}, near: {}, shown: {},
      readyAt: 0, npcAt: 0, winners: [], payout: {}, proxy: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (a?.type === 'arrange' || a?.type === 'ready') {
      // 시간이 다 된 순간에 엇갈려 온 판은 조용히 버린다
      if (st.phase !== 'set' || st.ready[seat]) return st;
      if (a.board !== undefined && !sameItems(a.board, st.items)) return { error: '판을 다시 꾸며 주세요' };
      const next = a.board ? { ...st, boards: { ...st.boards, [seat]: a.board.map(Number) } } : st;
      if (a.type === 'arrange') return next;
      const ready = { ...st.ready, [seat]: true }; return st.participants.every((x) => ready[x]) ? toPlay({ ...next, ready }, ctx.now) : { ...next, ready };
    }
    if (a?.type !== 'call') return { error: '모르는 행동이에요' };
    if (st.phase !== 'play') return { error: '지금은 부를 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    const item = Number(a.item); if (!st.items.includes(item)) return { error: '판에 없는 것이에요' };
    return st.called.includes(item) ? { error: '벌써 부른 것이에요' } : doCall(st, item, ctx.now);
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'set') return now >= st.deadline || (now >= st.phaseAt + 1_500 && st.participants.every((x) => st.ready[x] || autoOf(ctx, x).auto)) ? toPlay(st, now) : null;
    const a = autoOf(ctx, st.turn); if (!(a.auto && now >= st.npcAt) && now < st.deadline) return null;
    const base = a.auto && !a.npc ? markProxy(st, st.turn, now) : st;
    const d = npcPick(base.boards[base.turn], base.called, base.s.size, diagOn(base.s), goalOf(base.s), a.level, base.rng); return doCall({ ...base, rng: d.rng }, d.item, now);
  },

  // 꾸미는 중의 판은 모아서 쓴다
  lazy: (a) => a?.type === 'arrange',

  publicView(st) { const { rng: _r, npcAt: _n, boards: _b, ...rest } = st; return rest; },
  privateView(st, seat) { return st.boards[seat] ? { round: st.round, board: st.boards[seat] } : null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<BingoState>; const D = BINGO_DEFAULTS; const s: BingoSettings = { ...D, ...(r.s ?? {}) };
    s.size = ([3, 4, 5].includes(Number(s.size)) ? Number(s.size) : D.size) as BingoSettings['size']; s.lines = ([1, 2, 3, 5].includes(Number(s.lines)) ? Number(s.lines) : D.lines) as BingoSettings['lines'];
    s.deck = s.deck in DECKS ? s.deck : 'num'; s.diag = s.diag === 'off' ? 'off' : 'on'; s.stake = ([0, 50, 100, 200].includes(Number(s.stake)) ? Number(s.stake) : D.stake) as BingoSettings['stake']; s.rounds = Number(s.rounds) === 3 ? 3 : 1; s.time = Number(s.time) || D.time;
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 }; const l = r.last;
    return {
      game: 'bingo', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], items: r.items ?? [], boards: r.boards ?? {}, ready: r.ready ?? {}, turn: r.turn ?? '',
      called: r.called ?? [], last: l ? { seat: l.seat ?? '', item: l.item ?? 0, at: l.at ?? 0 } : null, count: r.count ?? {}, near: r.near ?? {}, shown: r.shown ?? {}, readyAt: r.readyAt ?? 0, npcAt: r.npcAt ?? 0,
      winners: r.winners ?? [], payout: r.payout ?? {}, proxy: r.proxy ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
