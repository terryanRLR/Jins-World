// 쉬는 시간 (오빠 요청 2026-12-23): 화장실 · 물 · 담배 타임에 게임을 잠깐 멈춘다. 룰 카드처럼 모든 게임 규칙을 감싼다 (registry.ts).
// 방법은 「게임 시계」 하나: 게임은 늘 (서버 시각 − 지금까지 쉰 시간)으로 돌고, 쉬는 동안은 그 시계가 선다.
//   그래서 게임마다 고칠 것이 없다: 남은 시간 · NPC 가 둘 때 · 폭탄이 터질 때가 모두 그대로 멈췄다가 그대로 이어진다.
// 혼자(나머지가 모두 NPC): 바로 멈추고 시간도 횟수도 끝이 없다.
// 다른 사람이 있으면: 차례나 판이 끝나야 멈추고, 판을 가리고, 한 사람이 한 게임에 PER_GAME 번, 많아야 LIMIT_MS.
import {
  AWAY_PROXY_MS, AWAY_SITOUT_MS, isError, type ApplyResult, type BaseState, type Ctx, type GameRules, type SeatInfo,
} from './types';

// ═══ 바꾸고 싶으면 여기만 ═══
/** 다른 사람이 있을 때 가장 오래 쉬는 시간 */
export const LIMIT_MS = 10 * 60_000;
/** 다른 사람이 있을 때 한 사람이 한 게임에 멈출 수 있는 횟수 */
export const PER_GAME = 1;
/** 다시 시작하기 전에 세는 3 · 2 · 1 */
export const COUNT_MS = 3_000;

export type Why = 'toilet' | 'water' | 'smoke' | 'rest';
export const WHY: Record<Why, { emoji: string; title: string }> = {
  toilet: { emoji: '🚽', title: '화장실 타임' },
  water: { emoji: '🥤', title: '물 타임' },
  smoke: { emoji: '🚬', title: '담배 타임' },
  rest: { emoji: '☕', title: '잠깐 휴식' },
};
export const WHY_LIST = Object.keys(WHY) as Why[];

export interface PauseNow {
  /** 멈추자고 한 사람과 까닭 */
  by: string;
  why: Why;
  /** ask = 예약 (차례가 끝나면 멈춤) · rest = 쉬는 중 · go = 곧 시작 (3 · 2 · 1) */
  stage: 'ask' | 'rest' | 'go';
  /** 예약한 뒤 차례가 바뀌었는데 아직 멈출 수 없는 때였다 */
  due: boolean;
  /** 쉬기 시작한 때 · 저절로 끝나는 때(0 이면 끝이 없다) · 다시 시작하는 때 (모두 서버 시각) */
  from: number;
  until: number;
  goAt: number;
  /** 다른 사람이 있어서 판을 가린다 */
  hide: boolean;
  /** 「준비 됐어요」를 기다리는 사람과 누른 사람 */
  wait: string[];
  ready: Record<string, boolean>;
}

export interface PauseField {
  /** 지금까지 쉰 시간을 모두 더한 것. 게임 시계 = 서버 시각 − shift */
  shift: number;
  /** 자리마다 쓴 횟수 (다른 사람이 있을 때만 센다) */
  used: Record<string, number>;
  /** 쉬는 시간이 끝났는데 아직 안 온 사람: 올 때까지 NPC 가 맡는다 */
  late: Record<string, boolean>;
  /** 쉬기 전부터 오래 비어 있던 자리 */
  gone: Record<string, boolean>;
  /** 마지막 쉬는 시간이 시작한 때와 끝난 때 (서버 시각) */
  lastFrom: number;
  backAt: number;
  now: PauseNow | null;
}

export interface WithPause { pause: PauseField }

export type PauseAction =
  | { type: 'rest'; why: Why }
  /** 예약 취소 (멈추기 전까지) */
  | { type: 'restOff' }
  /** 준비 됐어요 · (늦게 와서) 나 왔어요 */
  | { type: 'back' }
  /** 폰들이 보내는 똑딱: 서버가 찍은 시각을 심판에게 알려서, 시계가 틀린 심판 폰도 시간을 못 늘린다 */
  | { type: 'restTick' };
const MINE = ['rest', 'restOff', 'back', 'restTick'];

export const NO_PAUSE: PauseField = { shift: 0, used: {}, late: {}, gone: {}, lastFrom: 0, backAt: 0, now: null };

/** Firebase 에서 온 값의 빈칸을 채운다 */
export function fixPause(raw: unknown): PauseField {
  const r = (raw ?? {}) as Partial<PauseField>;
  const n = r.now as Partial<PauseNow> | null | undefined;
  return {
    shift: r.shift ?? 0, used: r.used ?? {}, late: r.late ?? {}, gone: r.gone ?? {}, lastFrom: r.lastFrom ?? 0, backAt: r.backAt ?? 0,
    now: n?.by ? {
      by: n.by, why: n.why && WHY[n.why] ? n.why : 'rest', stage: n.stage ?? 'ask', due: !!n.due, from: n.from ?? 0, until: n.until ?? 0, goAt: n.goAt ?? 0,
      hide: !!n.hide, wait: n.wait ?? [], ready: n.ready ?? {},
    } : null,
  };
}
export const pauseOf = (st: unknown): PauseField => (st as Partial<WithPause> | null | undefined)?.pause ?? NO_PAUSE;

/** 지금 게임이 서 있나 (예약만 한 것은 아직 아니다) */
export const isResting = (p: PauseField): boolean => !!p.now && p.now.stage !== 'ask';
/** 판을 가려야 하나 */
export const isHidden = (p: PauseField): boolean => isResting(p) && !!p.now?.hide;

/** 서버 시각 → 게임 시계. 쉬는 동안은 선다 */
export const gameClock = (p: PauseField, now: number): number => (isResting(p) ? p.now!.from : now) - p.shift;
/** 지나간 서버 시각 t 는 게임 시계로 몇 시였나 (마지막 쉬는 시간까지만 따진다) */
export function gameTimeOf(p: PauseField, t: number): number {
  if (isResting(p)) return Math.min(t, p.now!.from) - p.shift;
  if (!p.backAt || t >= p.backAt) return t - p.shift;
  return Math.min(t, p.lastFrom) - (p.shift - (p.backAt - p.lastFrom));
}

// ═══ 누가 있나 ═══
const people = (seats: SeatInfo[]) => seats.filter((x) => !x.isNpc && x.role === 'player');
/** 나 말고 같이 하는 사람. 5분 넘게 비운 자리는 이미 쉬는 자리라 안 센다 (「잠깐 다녀올게」는 곧 올 사람이라 센다). 구경하는 사람은 기다릴 차례가 없어서 안 센다 */
const othersOf = (seats: SeatInfo[], me: string) => people(seats).filter((x) => x.id !== me && x.awayMs < AWAY_SITOUT_MS);

/** 지금 멈추면 혼자 쉬는 셈인가 (나 말고는 모두 NPC). 화면이 안내할 때 쓴다 */
export const aloneIn = (p: PauseField, seats: SeatInfo[], me: string, now: number): boolean => othersOf(seatsAfter(p, seats, now), me).length === 0;

/**
 * 규칙 코드에 넘기는 자리: 쉬는 동안 폰을 꺼 둔 시간은 「자리 비움」으로 안 친다 (쉬고 왔더니 다음 판에서 빠져 있지 않게).
 * 쉬는 시간이 끝난 뒤에도 안 온 사람은 지금 있는 대리 규칙 그대로: 10초 비운 셈이라 NPC 가 맡고, 5분이 지나면 다음 판부터 쉰다.
 */
export function seatsAfter(p: PauseField, seats: SeatInfo[], now: number): SeatInfo[] {
  if (!p.backAt) return seats;
  const most = Math.max(0, now - p.backAt) + AWAY_PROXY_MS;
  return seats.map((x) => {
    if (x.isNpc) return x;
    if (p.late[x.id]) return { ...x, awayMs: most };
    return p.gone[x.id] || x.awayMs <= most ? x : { ...x, awayMs: most };
  });
}

// ═══ 어디서 멈추나 ═══
type Any = Record<string, unknown>;
/** key 가 바뀌면 차례(판)가 바뀐 것. open 이면 깨끗하게 멈출 수 있는 때. turn 은 지금 둘 사람 */
export interface Spot { key: string; open: boolean; turn: string }

/**
 * 게임마다 멈추는 자리.
 * 차례대로 하는 게임: 한 사람 차례가 끝나고 다음 차례가 막 열린 때.
 * 모두 같이 하는 게임: 한 판이 끝나고(결과까지 다 보고) 다음 판이 막 열린 때. 아직 아무도 새 판을 못 봤다.
 */
export function spotOf(st: Any): Spot {
  const phase = String(st.phase); const turn = typeof st.turn === 'string' ? st.turn : '';
  const at = (open: boolean, who = '', ...more: unknown[]): Spot => ({ key: [st.round, ...more].join(':'), open, turn: who });
  switch (st.game) {
    // 차례대로
    case 'chuiniu': return at(phase === 'play', turn, ((st.bids ?? []) as unknown[]).length);
    // 원카드! 를 겨루는 몇 초 동안은 안 멈춘다
    case 'onecard': return at(phase === 'play' && !st.callSeat, turn, turn);
    case 'thief':
    case 'sevens': return at(phase === 'play', turn, turn);
    // 거짓말! 을 외칠지 고르는 동안은 안 멈춘다
    case 'liar': return at(phase === 'play', turn, turn, st.plays);
    case 'hula': return at(phase === 'draw', turn, st.turns);
    case 'holdem':
    case 'indian': return at(phase === 'bet', turn, st.street, turn);
    case 'sevenpoker': return at(phase === 'bet' || phase === 'pick', turn, st.street, phase === 'bet' ? turn : '');
    case 'tycoon': return at(phase === 'play' || phase === 'trade', turn, phase === 'play' ? turn : '');
    case 'yut': return at(phase === 'throw' && st.acts === 0, turn, st.turnNo);
    // 초성 퀴즈는 문제가 나오기 전에, 빙고는 판을 막 받았거나 막 부른 다음에
    case 'chosung':
    case 'jjirit': return at(phase === 'ready');
    case 'bingo': return at(phase === 'set' || phase === 'play', phase === 'play' ? turn : '', phase === 'play' ? ((st.called ?? []) as unknown[]).length : 's');
    case 'seotda': return at(phase === 'bet', turn, st.redo, st.street, turn);
    case 'dots': return at(phase === 'play', turn, turn);
    // 장보기 카트는 달리는 가운데는 안 멈춘다: 다음 판 출발 준비 때
    case 'kart': return at(phase === 'ready');
    // 펑펑 꽃밭도 터지는 가운데는 안 멈춘다
    case 'bloom': return at(phase === 'ready');
    // 우당탕 분식집은 장사하는 가운데는 안 멈춘다: 다음 날 문을 열기 전에
    case 'bunsik': return at(phase === 'ready');
    // 김장독을 지켜라도 도둑이 오는 가운데는 안 멈춘다: 다음 마당이 열리기 전에
    case 'kimjang': return at(phase === 'ready');
    // 시끌벅적 조종실은 배가 가는 가운데는 안 멈춘다: 다음 항해를 떠나기 전에
    case 'cockpit': return at(phase === 'ready');
    // 콩알총 대소동은 싸우는 가운데는 안 멈춘다: 물결 사이에 카드를 고를 때
    case 'kong': return at(phase === 'pick');
    // 쿵쾅 탱크는 쏘는 가운데는 안 멈춘다: 탱크를 고를 때
    case 'tank': return at(phase === 'ready');
    case 'raid': return at(phase === 'ready');
    // 으라차차 링도 싸우는 가운데는 안 멈춘다: 무기를 고를 때
    case 'ring': return at(phase === 'ready');
    // 고스톱은 새 사람 차례가 막 열린 때 (고르거나 고 · 스톱을 정하는 가운데는 안 멈춘다)
    case 'gostop': return at(phase === 'play', turn, turn);
    // 이어 그리기는 책을 막 넘겨받았을 때, 다 그린 뒤에는 새 책을 막 펼쳤을 때
    case 'relay': return at(phase === 'work' ? Object.keys((st.done ?? {}) as object).length === 0 : phase === 'show' && st.open === 0, '', phase === 'work' ? `w${st.step}` : `b${st.book}`);
    // 내 낱말을 그려 줘는 주제가 막 열렸을 때나 다음 사람이 낱말을 막 받았을 때
    case 'mywords': return at(phase === 'topic' || (phase === 'write' && Object.keys((st.wrote ?? {}) as object).length === 0) || (phase === 'turn' && (st.pic as { step?: string } | undefined)?.step === 'pick'), phase === 'topic' ? String(st.chooser ?? '') : '', st.round, phase === 'turn' ? (st.pic as { turn?: number } | undefined)?.turn ?? 0 : phase);
    // 달밤 마피아는 맡은 일을 볼 때와 낮 이야기가 막 열렸을 때 (밤과 투표는 몰래 고르는 중이라 안 멈춘다)
    case 'mafia': return at(phase === 'role' || phase === 'day', '', st.day, phase);
    // 몸으로 말해요는 몸짓하는 가운데는 안 멈춘다: 낱말을 고르기 전이나 결과를 볼 때
    case 'bodytalk': return at(phase === 'team' || phase === 'ready' || phase === 'review', phase === 'ready' ? String(st.actor ?? '') : '', phase);
    case 'liarfind': return at(phase === 'talk' || phase === 'word', phase === 'talk' ? String(((st.order ?? []) as string[])[Number(st.speaker ?? 0) % Math.max(1, ((st.order ?? []) as string[]).length)] ?? '') : '', phase === 'talk' ? st.speaker : phase === 'word' ? 'w' : 'v');
    // 모두 같이
    case 'yacht': return at(phase === 'play', '', st.turn);
    case 'blackjack': return at(phase === 'bet');
    case 'minigames': return at(phase === 'intro');
    case 'practice': return at(phase === 'roll');
    // 온 가족 말판 여행은 새 사람의 차례가 막 열렸을 때나 놀이를 소개할 때. 놀이 중에는 그 놀이가 멈추는 자리에서
    case 'trip': { const sub = st.step === 'play' ? st.sub as Any | null : null; if (sub) { const x = spotOf(sub); return { key: `p${st.subNo}:${x.key}`, open: x.open, turn: x.turn }; } return at(st.step === 'turn' || st.step === 'next', st.step === 'turn' ? turn : '', st.turnNo, st.step === 'next' ? 'n' : ''); }
    default: return at(phase === 'play'); // 주사위 마당
  }
}

/** 예약한 뒤 한 걸음(prev → next)마다: 이제 멈춰도 되나. 다음 걸음까지 기억할 due 도 돌려준다 */
export function canStop(prev: Any, next: Any, n: PauseNow): { stop: boolean; due: boolean } {
  const a = spotOf(prev); const b = spotOf(next);
  const due = n.due || a.key !== b.key;
  // 새 판이 막 열렸으면 아무도 못 봤으니 누구 차례든 괜찮다. 판 가운데면 멈추자고 한 사람 차례 앞에서는 안 멈춘다 (제 수를 오래 고민할 수 없게)
  const fresh = prev.round !== next.round;
  return { stop: due && b.open && (fresh || b.turn !== n.by), due };
}

// ═══ 쉬는 시간의 흐름 ═══
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 쉬기 시작 */
function begin(p: PauseField, n: PauseNow, ctx: Ctx, limited: boolean): PauseField {
  const seats = seatsAfter(p, ctx.seats, ctx.now);
  const wait = people(seats).filter((x) => x.id === n.by || (!x.brb && x.awayMs < AWAY_PROXY_MS)).map((x) => x.id);
  const gone = Object.fromEntries(people(seats).filter((x) => x.awayMs >= AWAY_SITOUT_MS).map((x) => [x.id, true]));
  return {
    ...p, gone, late: {}, used: limited ? { ...p.used, [n.by]: (p.used[n.by] ?? 0) + 1 } : p.used,
    now: { ...n, stage: 'rest', due: false, from: ctx.now, until: limited ? ctx.now + LIMIT_MS : 0, goAt: 0, hide: limited, wait, ready: {} },
  };
}

/** 쉬는 동안 한 걸음: 누가 나갔나 · 다 왔나 · 시간이 다 됐나 */
export function restStep(p0: PauseField, ctx: Ctx): PauseField {
  let p = p0; let n = p.now!;
  const now = ctx.now; const real = Math.max(now, ctx.at ?? 0);
  const here = people(ctx.seats).map((x) => x.id);
  // 쉬는 사이 심판 폰의 시계가 뒤로 갔어도(음수) 그대로 더한다: 그래야 게임 시계가 멈춘 곳에서 이어진다
  const resume = (late: string[]): PauseField => ({
    ...p, shift: p.shift + now - n.from, late: Object.fromEntries(late.map((x) => [x, true])), lastFrom: n.from, backAt: now, now: null,
  });
  if (here.length === 0) return resume([]);
  // 혼자 쉬는데 다른 사람이 들어와 앉았다: 그때부터 10분이고, 판도 가린다
  if (n.until === 0 && n.stage === 'rest' && here.length > 1 && othersOf(ctx.seats, n.by).length > 0) {
    p = { ...p, used: { ...p.used, [n.by]: Math.max(1, p.used[n.by] ?? 0) } };
    n = { ...n, until: now + LIMIT_MS, hide: true };
  } else if (n.until > 0 && here.length === 1) n = { ...n, until: 0 }; // 다 나가고 혼자 남았다: 끝없이
  const brb = new Set(ctx.seats.filter((x) => x.brb).map((x) => x.id));
  const kept = n.wait.filter((x) => here.includes(x) && (n.ready[x] || !brb.has(x)));
  if (kept.length !== n.wait.length) n = { ...n, wait: kept };
  // 기다리던 사람이 다 나갔으면 남은 사람을 기다린다
  if (n.wait.length === 0) { const left = here.filter((x) => !brb.has(x)); if (left.length) n = { ...n, wait: left }; }
  if (n.stage === 'rest') {
    const all = n.wait.length > 0 && n.wait.every((x) => n.ready[x]);
    if (all) n = { ...n, stage: 'go', goAt: now + COUNT_MS };
    else if (n.until > 0 && real >= n.until - COUNT_MS) n = { ...n, stage: 'go', goAt: now + Math.max(0, n.until - real) };
  }
  if (n.stage === 'go' && (now >= n.goAt || (n.until > 0 && real >= n.until))) return resume(n.wait.filter((x) => !n.ready[x]));
  return n === p.now ? p : { ...p, now: n };
}

/** 게임 규칙을 감싸서 쉬는 시간을 붙인다 */
export function withPause<St extends BaseState, A, Se>(rules: GameRules<St, A, Se>): GameRules<St & WithPause, A | PauseAction, Se> {
  type Full = St & WithPause;
  const strip = (st: Full): St => { const { pause: _p, ...rest } = st as Full & Any; return rest as unknown as St; };
  const put = (inner: St, pause: PauseField): Full => ({ ...inner, pause });
  /** 게임이 보는 시계와 자리 */
  const inside = (p: PauseField, ctx: Ctx): Ctx => ({ ...ctx, now: gameClock(p, ctx.now), seats: seatsAfter(p, ctx.seats, ctx.now) });
  /** 게임이 한 걸음 간 뒤: 예약이 있으면 이제 멈출지 본다 */
  const settle = (prev: Full, inner: St, p: PauseField, ctx: Ctx): Full => {
    const n = p.now;
    if (!n || n.stage !== 'ask') return put(inner, p);
    const next = inner as unknown as Any;
    if (next.phase === 'final' || !people(ctx.seats).some((x) => x.id === n.by)) return put(inner, { ...p, now: null });
    // 기다리는 사이 혼자가 됐으면 바로
    if (aloneIn(p, ctx.seats, n.by, ctx.now)) return put(inner, begin(p, n, ctx, false));
    const c = canStop(prev as unknown as Any, next, n);
    if (c.stop) return put(inner, begin(p, n, ctx, true));
    return put(inner, c.due === n.due ? p : { ...p, now: { ...n, due: c.due } });
  };

  function mine(st: Full, seat: string, a: PauseAction, ctx: Ctx): ApplyResult<Full> {
    const p = st.pause; const n = p.now; const inner = strip(st);
    const me = people(ctx.seats).find((x) => x.id === seat);
    if (a.type === 'restTick') return isResting(p) ? put(inner, restStep(p, ctx)) : st;
    if (!me) return { error: '게임에 앉은 사람만 멈출 수 있어요' };
    if (a.type === 'rest') {
      if (n) return { error: n.stage === 'ask' ? '벌써 쉬는 시간이 잡혀 있어요' : '벌써 쉬고 있어요' };
      if ((inner as unknown as Any).phase === 'final') return { error: '게임이 끝났어요' };
      const alone = aloneIn(p, ctx.seats, seat, ctx.now);
      if (!alone && (p.used[seat] ?? 0) >= PER_GAME) return { error: `쉬는 시간은 한 게임에 ${PER_GAME}번만 쓸 수 있어요` };
      const why: Why = WHY[a.why] ? a.why : 'rest';
      const ask: PauseNow = { by: seat, why, stage: 'ask', due: false, from: 0, until: 0, goAt: 0, hide: false, wait: [], ready: {} };
      return put(inner, alone ? begin(p, ask, ctx, false) : { ...p, now: ask });
    }
    if (a.type === 'restOff') {
      if (!n || n.stage !== 'ask') return { error: '취소할 쉬는 시간이 없어요' };
      return n.by === seat ? put(inner, { ...p, now: null }) : { error: '멈추자고 한 사람만 취소해요' };
    }
    // back
    if (!isResting(p)) { const { [seat]: _l, ...late } = p.late; return p.late[seat] ? put(inner, { ...p, late }) : st; }
    return put(inner, restStep({ ...p, now: { ...n!, ready: { ...n!.ready, [seat]: true } } }, ctx));
  }

  return {
    ...rules,
    init: (settings, ctx, seed) => put(rules.init(settings, ctx, seed), NO_PAUSE),
    apply(st, seat, a, ctx) {
      const act = a as { type?: string; at?: number };
      if (MINE.includes(String(act?.type))) return mine(st, seat, a as PauseAction, ctx);
      const p = st.pause;
      if (isHidden(p)) return { error: '지금은 쉬는 시간이에요' };
      // 혼자 쉴 때 이미 오던 행동은 멈춘 때에 한 것으로 받는다. 누른 시각(눈치게임)도 게임 시계로
      const moved = typeof act?.at === 'number' ? { ...(a as object), at: gameTimeOf(p, act.at) } as A : a as A;
      const r = rules.apply(strip(st), seat, moved, inside(p, ctx));
      if (isError(r)) return r;
      const { [seat]: _l, ...late } = p.late;
      return settle(st, r, p.late[seat] ? { ...p, late } : p, ctx);
    },
    tick(st, ctx) {
      const p = st.pause;
      if (isResting(p)) { const q = restStep(p, ctx); return same(q, p) ? null : put(strip(st), q); }
      const inner = strip(st);
      const next = rules.tick(inner, inside(p, ctx));
      const out = settle(st, next ?? inner, p, ctx);
      return next || out.pause !== p ? out : null;
    },
    publicView(st) {
      // 다른 사람이 있으면 쉬는 동안 판을 아예 안 보낸다: 화면만 덮으면 새로고침이나 개발자 도구로 볼 수 있다
      if (isHidden(st.pause)) return { game: st.game, pause: st.pause };
      return { ...(rules.publicView(strip(st)) as object), pause: st.pause };
    },
    privateView: (st, seat) => (isHidden(st.pause) ? null : rules.privateView(strip(st), seat)),
    chips: rules.chips ? (st) => rules.chips!(strip(st)) : undefined,
    seen: rules.seen ? (st) => rules.seen!(strip(st)) : undefined,
    normalize: (raw) => put(rules.normalize(raw), fixPause((raw as Partial<WithPause> | null)?.pause)),
  };
}
