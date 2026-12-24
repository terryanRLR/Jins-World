// 윷놀이 (확장안 보드 묶음): 윷가락 넷을 던져 나온 만큼 말을 옮겨, 말을 모두 먼저 내보내는 편이 이긴다.
// 도 1 · 개 2 · 걸 3 · 윷 4 · 모 5. 윷과 모는 한 번 더, 남의 말을 잡아도 한 번 더. 같은 편 말과 만나면 업고 같이 간다.
// 모서리와 가운데 방에 딱 서면 지름길. 던진 결과가 여럿이면 어느 말에 무엇을 쓸지 차례대로 고른다.
// 숨은 정보: 난수뿐. 윷은 심판이 던지고, 나온 것은 모두에게 보인다.
import { type Hinder, fixHinder, hinderSwitch } from './hinder';
import { rngInt, rngNext } from './rng';
import { type Cast, type Man, type Men, type Move, NAK, OUT, doMove, isWon, movesOf, newMan, npcMove, toss } from './yutMath';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef,
  START_CHIPS, LOAN, isSittingOut, needsProxy, pushLog,
} from './types';

export interface YutSettings {
  /** solo 따로따로 · team 두 편 (앉은 순서대로 한 명씩 번갈아) */
  mode: 'solo' | 'team';
  pieces: 1 | 2 | 3 | 4;
  /** 빽도: 표시된 가락 하나만 배가 나오면 뒤로 한 칸 */
  back: 'on' | 'off';
  /** 잡으면 한 번 더 */
  again: 'on' | 'off';
  /** 상대 방해: 끄면 남의 말을 안 잡고 같이 선다 */
  hinder: Hinder;
  /** 낙: 가락이 멍석 밖으로 나가면 그 번은 꽝 */
  nak: 'off' | 'on';
  /** 진 사람이 저마다 내는 배틀칩 */
  stake: 0 | 50 | 100 | 200;
  rounds: 1 | 3;
  time: 15 | 20 | 30 | number;
}
export const YUT_DEFAULTS: YutSettings = { mode: 'solo', pieces: 4, back: 'on', again: 'on', hinder: 'on', nak: 'off', stake: 50, rounds: 1, time: 20 };
export const MAX_PLAYERS = 8;
/** 윷이 날아올랐다 눕는 시간 · 말이 한 칸 가는 시간 (화면과 심판이 같이 쓴다) */
export const THROW_MS = 1_000;
export const STEP_MS = 190;
export const RESULT_MS = 8_000;
/** 고를 것이 하나뿐이면 저절로 */
export const AUTO_MS = 700;

export interface LastThrow { seat: string; v: number; flat: boolean[]; /** 멍석 밖으로 나갔다 */ nak: boolean; at: number }
export interface LastMove { seat: string; side: number; men: number[]; from: number; path: number[]; v: number; caught: { side: number; man: number }[]; stacked: boolean; out: number; at: number }

export interface YutState extends BaseState {
  game: 'yut';
  s: YutSettings;
  round: number;
  phase: 'wait' | 'throw' | 'move' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 편마다 사람들. 따로 하면 한 명씩 */
  sides: string[][];
  /** 몇 번째 차례인가 (편은 번갈아, 편 안에서도 번갈아) */
  turnNo: number;
  turn: string;
  /** 이번 차례에 한 일 수 (0 이면 막 시작) */
  acts: number;
  /** 던질 수 있는 횟수 · 아직 안 쓴 결과 */
  throws: number;
  got: Cast[];
  men: Men;
  last: LastThrow | null;
  moved: LastMove | null;
  /** 그림이 끝나는 때. NPC 와 저절로 두기는 그 뒤에 */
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
export type YutAction = { type: 'throw' } | { type: 'move'; i: number; m: number };

export const sideOf = (st: Pick<YutState, 'sides'>, seat: string) => st.sides.findIndex((x) => x.includes(seat));
export const optionsOf = (st: Pick<YutState, 'sides' | 'men' | 'got' | 'turn' | 'phase'>): Move[] => (st.phase === 'move' && sideOf(st, st.turn) >= 0 ? movesOf(st.men, sideOf(st, st.turn), st.got) : []);

function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? info?.npcLevel ?? 'normal' : 'normal' };
}
function ensureBank(st: YutState, ctx: Ctx, seat: string): YutState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return { ...st, bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } }, startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) } };
}
function markProxy(st: YutState, seat: string, now: number): YutState {
  return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}
/** 그림이 끝난 뒤 조금 생각하고, 사람에게는 제한시간을 새로 준다 */
function think(st: YutState, now: number, anim: number): YutState {
  const d = rngInt(st.rng, 350, 950); const readyAt = now + anim;
  return { ...st, rng: d.state, readyAt, npcAt: readyAt + d.value, deadline: readyAt + st.s.time * 1000 };
}

/** 차례 번호 → 앉은 사람 */
export function seatOfTurn(sides: string[][], n: number): string { const s = sides[n % sides.length] ?? []; return s[Math.floor(n / sides.length) % Math.max(1, s.length)] ?? ''; }
/** 두 편으로: 사람 먼저, 앉은 순서대로 한 명씩 번갈아 */
export function makeSides(mode: YutSettings['mode'], seats: { id: string; isNpc: boolean }[]): string[][] {
  if (mode !== 'team') return seats.map((x) => [x.id]);
  const line = [...seats.filter((x) => !x.isNpc), ...seats.filter((x) => x.isNpc)].map((x) => x.id);
  return [line.filter((_, i) => i % 2 === 0), line.filter((_, i) => i % 2 === 1)];
}

function startRound(st0: YutState, ctx: Ctx): YutState {
  let st = st0; const now = ctx.now;
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).slice(0, MAX_PLAYERS); const participants = seats.map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  for (const x of participants) st = ensureBank(st, ctx, x);
  const sides = makeSides(st.s.mode, seats); const first = rngInt(st.rng, 0, sides.length - 1); const round = st.round + 1;
  return think({
    ...st, round, phase: 'throw', phaseAt: now, participants, sides, turnNo: first.value, turn: seatOfTurn(sides, first.value), acts: 0, throws: 1, got: [], last: null, moved: null,
    men: sides.map(() => Array.from({ length: st.s.pieces }, newMan)), winners: [], payout: {}, proxy: {}, rng: first.state, log: pushLog(st.log, { at: now, kind: 'round', n: round }),
  }, now, 600);
}

function endRound(st: YutState, side: number, now: number): YutState {
  const W = st.sides[side]; const L = st.participants.filter((x) => !W.includes(x)); const pool = L.length * st.s.stake; const bank = { ...st.bank }; let log = st.log;
  const payout: Record<string, number> = Object.fromEntries(st.participants.map((x) => [x, 0]));
  for (const x of L) { let b = bank[x] ?? { n: 0, debt: 0 }; while (b.n < st.s.stake) { b = { n: b.n + LOAN, debt: b.debt + LOAN }; log = pushLog(log, { at: now, kind: 'loan', seats: [x], n: LOAN }); } bank[x] = { ...b, n: b.n - st.s.stake }; payout[x] = -st.s.stake || 0; }
  W.forEach((x, i) => { const n = Math.floor(pool / W.length) + (i < pool % W.length ? 1 : 0); const b = bank[x] ?? { n: 0, debt: 0 }; bank[x] = { ...b, n: b.n + n }; payout[x] = n; });
  return { ...st, bank, payout, winners: W, phase: 'result', phaseAt: now, deadline: 0, got: [], throws: 0, log: pushLog(log, { at: now, kind: 'uwin', seats: W, n: payout[W[0]] }) };
}

/** 한 일을 하고 나서: 더 던지나 · 말을 고르나 · 다음 사람인가 */
function settle(st: YutState, now: number, anim: number): YutState {
  if (st.throws > 0) return think({ ...st, phase: 'throw', phaseAt: now }, now, anim);
  if (st.got.length && movesOf(st.men, sideOf(st, st.turn), st.got).length) return think({ ...st, phase: 'move', phaseAt: now }, now, anim);
  // 빽도만 남았는데 나가 있는 말이 없으면 못 쓴다
  const turnNo = st.turnNo + 1; const log = st.got.length ? pushLog(st.log, { at: now, kind: 'ulost', seats: [st.turn] }) : st.log;
  return think({ ...st, log, phase: 'throw', phaseAt: now, turnNo, turn: seatOfTurn(st.sides, turnNo), acts: 0, throws: 1, got: [] }, now, anim + (st.got.length ? 500 : 0));
}
function doThrow(st: YutState, now: number): YutState {
  const t = toss(st.rng, st.s.back === 'on'); let rng = t.rng; let nak = false;
  if (st.s.nak === 'on') { const r = rngNext(rng); rng = r.state; nak = r.value < NAK; }
  const big = !nak && (t.v === 4 || t.v === 5);
  return settle({
    ...st, rng, acts: st.acts + 1, throws: st.throws - 1 + (big ? 1 : 0), got: nak ? st.got : [...st.got, t.v], last: { seat: st.turn, v: t.v, flat: t.flat, nak, at: now },
    log: nak ? pushLog(st.log, { at: now, kind: 'unak', seats: [st.turn] }) : big ? pushLog(st.log, { at: now, kind: 'ubig', seats: [st.turn], n: t.v }) : st.log,
  }, now, THROW_MS);
}
function playMove(st: YutState, mv: Move, now: number): YutState {
  const side = sideOf(st, st.turn); const from = st.men[side][mv.men[0]].at; const r = doMove(st.men, side, mv, st.s.hinder !== 'off'); let log = st.log;
  if (r.caught.length) { const foes = [...new Set(r.caught.flatMap(([s]) => st.sides[s]))]; log = pushLog(log, { at: now, kind: 'ucatch', seats: [st.turn, ...foes], n: r.caught.length }); }
  if (r.out) log = pushLog(log, { at: now, kind: 'uout', seats: [st.turn], n: r.out });
  const next: YutState = {
    ...st, log, men: r.men, got: st.got.filter((_, k) => k !== mv.i), acts: st.acts + 1, throws: r.caught.length && st.s.again === 'on' ? st.throws + 1 : st.throws,
    moved: { seat: st.turn, side, men: mv.men, from, path: mv.path, v: mv.v, caught: r.caught.map(([s, man]) => ({ side: s, man })), stacked: r.stacked, out: r.out, at: now },
  };
  if (isWon(r.men, side)) return endRound(next, side, now);
  return settle(next, now, mv.path.length * STEP_MS + (r.caught.length ? 700 : 250));
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
export const yut: GameRules<YutState, YutAction, Partial<YutSettings>> = {
  id: 'yut',
  title: '윷놀이',
  rulesVersion: 2,
  defaultSettings: YUT_DEFAULTS,
  settingsSchema: [
    { key: 'mode', label: '편', help: '두 편은 앉은 순서대로 한 명씩 번갈아 나눠요. 같은 편은 말을 같이 써요', options: opt([['solo', '👤 따로따로'], ['team', '🤝 두 편']]) },
    { key: 'pieces', label: '말', help: '적을수록 빨리 끝나요', options: opt([[4, '4개'], [3, '3개'], [2, '2개 (빠른 판)']]) },
    { key: 'back', label: '빽도', help: '표시된 가락만 배가 나오면 뒤로 한 칸', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch('끄면 남의 말을 잡지 않아요. 같은 자리에 같이 서요'),
    { key: 'again', showIf: (s) => s.hinder !== 'off', label: '잡으면 한 번 더', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'nak', label: '낙', help: '가끔 가락이 멍석 밖으로 나가서 꽝이 돼요', options: opt([['off', '끔'], ['on', '켬']]) },
    { key: 'stake', label: '내기', help: '진 사람이 저마다 내고, 이긴 편이 나눠 가져요', options: opt([[50, '🪙 50'], [100, '🪙 100'], [200, '🪙 200'], [0, '없음']]) },
    { key: 'rounds', label: '판 수', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'time', label: '제한시간', options: opt([[20, '20초'], [15, '15초'], [30, '30초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: YutSettings = { ...YUT_DEFAULTS, ...(settings ?? {}) }; const bank: Record<string, Chips> = {}; const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) { bank[seat] = { n: c.n, debt: c.debt ?? 0 }; startNet[seat] = c.n - (c.debt ?? 0); }
    return startRound({
      game: 'yut', s, round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], sides: [], turnNo: 0, turn: '', acts: 0, throws: 0, got: [], men: [], last: null, moved: null,
      readyAt: 0, npcAt: 0, winners: [], payout: {}, proxy: {}, bank, startNet, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (st.phase !== 'throw' && st.phase !== 'move') return { error: '지금은 할 수 없어요' };
    if (seat !== st.turn) return { error: '내 차례가 아니에요' };
    if (a?.type === 'throw') return st.phase === 'throw' ? doThrow(st, ctx.now) : { error: '먼저 말을 옮겨요' };
    if (a?.type !== 'move') return { error: '모르는 행동이에요' };
    if (st.phase !== 'move') return { error: '먼저 윷을 던져요' };
    const v = st.got[Number(a.i)]; const mv = optionsOf(st).find((o) => o.v === v && (o.men.includes(Number(a.m)) || (o.path.length > 0 && st.men[sideOf(st, seat)][Number(a.m)]?.at === 0 && st.men[sideOf(st, seat)][o.men[0]].at === 0)));
    return mv ? playMove(st, mv, ctx.now) : { error: '그 말은 그렇게 못 가요' };
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    const a = autoOf(ctx, st.turn); const late = now >= st.deadline;
    if (st.phase === 'move' && !a.auto && !late) { const o = optionsOf(st); return o.length === 1 && now >= st.readyAt + AUTO_MS ? playMove(st, o[0], now) : null; }
    if (!(a.auto && now >= st.npcAt) && !late) return null;
    const base = a.auto && !a.npc ? markProxy(st, st.turn, now) : st;
    if (st.phase === 'throw') return doThrow(base, now);
    const d = npcMove(base.men, sideOf(base, base.turn), base.got, a.auto ? a.level : 'normal', base.s.back === 'on', base.s.again === 'on', base.rng, base.s.hinder !== 'off');
    return d.move ? playMove({ ...base, rng: d.rng }, d.move, now) : settle({ ...base, throws: 0 }, now, 0);
  },

  publicView(st) { const { rng: _r, npcAt: _n, ...rest } = st; return rest; },
  privateView() { return null; },
  chips(st) { return st.bank; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<YutState>; const s: YutSettings = { ...YUT_DEFAULTS, ...(r.s ?? {}) }; const D = YUT_DEFAULTS;
    s.mode = s.mode === 'team' ? 'team' : 'solo'; s.pieces = ([1, 2, 3, 4].includes(Number(s.pieces)) ? Number(s.pieces) : D.pieces) as YutSettings['pieces']; s.back = s.back === 'off' ? 'off' : 'on'; s.again = s.again === 'off' ? 'off' : 'on'; s.hinder = fixHinder(s.hinder); s.nak = s.nak === 'on' ? 'on' : 'off';
    s.stake = ([0, 50, 100, 200].includes(Number(s.stake)) ? Number(s.stake) : D.stake) as YutSettings['stake']; s.rounds = Number(s.rounds) === 3 ? 3 : 1; s.time = Number(s.time) || D.time;
    const bank: Record<string, Chips> = {}; for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const sides = (r.sides ?? []).map((x) => [...(x ?? [])]); const l = r.last; const m = r.moved;
    return {
      game: 'yut', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: r.participants ?? [], sides, turnNo: r.turnNo ?? 0, turn: r.turn ?? '', acts: r.acts ?? 0,
      throws: r.throws ?? 0, got: r.got ?? [], men: sides.map((_, i) => (r.men?.[i] ?? []).map((x): Man => ({ at: x?.at ?? 0, trail: x?.trail ?? [] }))),
      last: l ? { seat: l.seat ?? '', v: l.v ?? 1, flat: [0, 1, 2, 3].map((i) => !!l.flat?.[i]), nak: !!l.nak, at: l.at ?? 0 } : null,
      moved: m ? { seat: m.seat ?? '', side: m.side ?? 0, men: m.men ?? [], from: m.from ?? 0, path: m.path ?? [], v: m.v ?? 1, caught: (m.caught ?? []).map((c) => ({ side: c.side ?? 0, man: c.man ?? 0 })), stacked: !!m.stacked, out: m.out ?? 0, at: m.at ?? 0 } : null,
      readyAt: r.readyAt ?? 0, npcAt: r.npcAt ?? 0, winners: r.winners ?? [], payout: r.payout ?? {}, proxy: r.proxy ?? {}, bank, startNet: r.startNet ?? {}, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};
export { OUT };
