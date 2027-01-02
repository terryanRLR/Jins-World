// 폰 하나 돌려 쓰기 (설계안 2-6): 인터넷 없이 폰 한 대로 논다. Firebase 는 쓰지 않는다.
// 온라인 심판과 같은 규칙 코드를 폰 안에서 돌린다. 화면도 온라인 게임 화면을 그대로 쓴다.
// 사람 차례에는 시계를 멈춘다: 폰을 넘겨 받는 동안 제한시간이 흐르지 않게 (시간이 흐르는 건 NPC 차례 · 연출뿐).
import { GAMES, type AnyRules } from '../engine/registry';
import { cardFits, pickedCard, type CardFields } from '../engine/ruleCards';
import { isError, type BaseState, type Chips, type Ctx, type NpcLevel, type SeatInfo } from '../engine/types';
import { SOLO_KINDS, type MiniKind } from '../engine/miniMath';
import { callersOf, type LiarState } from '../engine/liar';
import { mergeSeen, type Seen } from '../engine/fresh';

/** 폰 하나 모드로 할 수 있는 게임. 미니게임 마당은 한 명씩 해도 되는 것만 */
export const LOCAL_GAMES = ['dice', 'chuiniu', 'blackjack', 'onecard', 'thief', 'liar', 'hula', 'sevenpoker', 'holdem', 'sevens', 'tycoon', 'liarfind', 'mafia', 'yacht', 'minigames', 'yut', 'chosung', 'jjirit', 'bingo', 'seotda', 'relay', 'bodytalk', 'dots', 'gostop', 'kart', 'bloom', 'bunsik', 'kimjang', 'cockpit', 'kong', 'tank', 'ring', 'raid'];
/** 차례 없이 저마다 폰으로 바로 움직이는 게임: 폰 하나로는 한 명과 NPC 만, 시계는 진짜 시간대로 */
export const REALTIME_GAMES = ['kart', 'bloom', 'bunsik', 'kimjang', 'cockpit', 'kong', 'tank', 'ring', 'raid'];

export interface LocalSeat {
  id: string;
  name: string;
  face: string;
  bg: string;
  color: string;
  isNpc: boolean;
  npcLevel?: NpcLevel;
}

export interface LocalSession {
  game: string;
  seats: LocalSeat[];
  /** 이 세션 안의 시계 (ms). 사람 차례에는 멈춘다 */
  clock: number;
  full: BaseState;
  chips: Record<string, Chips>;
  /** 요즘 나온 질문 · 낱말 · 판 (engine/fresh.ts) */
  seen: Seen;
}

/**
 * 폰 하나 모드에서 바꾸는 스위치: 원카드 외치기는 폰 하나로는 못 겨뤄서 끈다.
 * 도둑잡기 손가락 올리기도 끈다 (들고 있는 사람이 화면을 못 봐서).
 * 거짓말 카드는 다음 사람만 외친다 (폰을 받은 다음 사람이 외치거나 넘긴다)
 * 훌라는 땡큐를 끈다 (남 차례에 폰을 돌릴 수 없어서)
 * 이어 그리기는 한 명씩 그리고 다음 사람에게 넘긴다. 펼쳐 볼 때는 다 같이 보니 👏 는 뺀다
 * 찌릿! 통했다도 가운데 놓고 짝끼리 「하나 둘 셋」에 같이 외친다
 * 초성 퀴즈는 폰을 가운데 놓고 입으로 외친다. 맞힌 사람 얼굴을 누르니 점수는 한 명만
 */
export function localSettings(game: string, settings: Record<string, unknown>): Record<string, unknown> {
  if (game === 'onecard') return { ...settings, call: 'off' };
  if (game === 'thief') return { ...settings, peek: 'off' };
  if (game === 'liar') return { ...settings, callers: 'next' };
  if (game === 'hula') return { ...settings, thanks: 'off' };
  if (game === 'chosung') return { ...settings, one: 'on', win: 'first' };
  if (game === 'jjirit') return { ...settings, one: 'on' };
  if (game === 'relay') return { ...settings, one: 'on', cheer: 'off' };
  if (game === 'minigames') {
    const pick = settings.pick as MiniKind | 'series' | undefined;
    return { ...settings, solo: 'on', pick: pick && pick !== 'series' && SOLO_KINDS.includes(pick) ? pick : 'series' };
  }
  return settings;
}

export function seatInfos(seats: LocalSeat[]): SeatInfo[] {
  return seats.map((x) => ({ id: x.id, isNpc: x.isNpc, role: 'player', awayMs: 0, brb: false, ...(x.isNpc ? { npcLevel: x.npcLevel ?? 'normal' } : {}) }));
}

export function ctxOf(s: Pick<LocalSession, 'clock' | 'seats' | 'chips'> & Partial<Pick<LocalSession, 'seen'>>): Ctx {
  return { now: s.clock, seats: seatInfos(s.seats), chips: s.chips, seen: s.seen };
}

const rulesOf = (game: string): AnyRules => GAMES[game];

/** 새 게임. prev 가 있으면 배틀칩과 꼴찌가 고른 룰 카드를 이어 간다 (온라인 심판과 같다) */
export function startLocal(game: string, seats: LocalSeat[], settings: Record<string, unknown>, seed: number, prev?: LocalSession, before: Seen = {}): LocalSession {
  const rules = rulesOf(game);
  const chips = prev ? { ...prev.chips } : {};
  const card = prev ? pickedCard(prev.full) : '';
  const s = {
    ...(rules.defaultSettings as object),
    ...localSettings(game, settings),
    ...(card && cardFits(card, game) ? { _card: card } : {}),
  };
  const clock = prev ? prev.clock + 1000 : 1_000;
  const seen = prev ? prev.seen : before;
  const base = { game, seats, clock, chips, seen };
  const full = rules.normalize(rules.init(s, ctxOf(base), seed >>> 0));
  return saveSide({ ...base, full });
}

/** 게임이 바꾼 배틀칩과 새로 나온 것을 적어 둔다 */
function saveSide(s: LocalSession): LocalSession {
  const rules = rulesOf(s.game); const c = rules.chips?.(s.full); const u = rules.seen?.(s.full);
  return c || u ? { ...s, chips: { ...s.chips, ...c }, seen: mergeSeen(s.seen, u) } : s;
}

type Any = Record<string, unknown>;

/**
 * 지금 손을 기다리는 사람 (자리 순서). 차례 게임은 차례인 사람, 동시에 하는 게임은 아직 안 한 사람.
 * 게임이 끝났으면 룰 카드를 고를 꼴찌.
 * clock 을 주면 (폰 하나 모드) 윷가락 · 말이 움직이는 동안은 아무도 안 기다린다: 시계가 그림이 끝날 때까지 흐른 다음에 선다.
 */
export function pendingSeats(full: BaseState, clock?: number): string[] {
  const st = full as unknown as Any;
  const phase = st.phase as string;
  const P = (st.participants ?? []) as string[];
  if (phase === 'final') {
    const o = (full as unknown as CardFields).cardOffer;
    return o && !o.pick ? [o.picker] : [];
  }
  switch (full.game) {
    case 'chuiniu':
      if (phase === 'play') return [st.turn as string];
      if (phase === 'pi') return [st.bidder as string];
      return [];
    case 'onecard':
    case 'thief':
    case 'sevens':
      return phase === 'play' ? [st.turn as string] : [];
    case 'yut':
      return (phase === 'throw' || phase === 'move') && (clock === undefined || clock >= Number(st.readyAt ?? 0)) ? [st.turn as string] : [];
    case 'chosung': {
      // 폰 하나 모드에서는 문제를 보는 동안 시계가 흐르고, 맞았는지 정할 때만 선다
      if ((st.s as Any | undefined)?.one === 'on') return phase === 'judge' ? [st.buzzer as string] : [];
      const got = (st.got ?? {}) as Record<string, number>; return phase === 'play' ? P.filter((x) => got[x] === undefined) : [];
    }
    case 'jjirit': {
      // 폰 하나 모드에서는 통했는지 누를 때만 선다
      if ((st.s as Any | undefined)?.one === 'on') return phase === 'judge' ? ((st.groups as string[][])[0] ?? []) : [];
      const done = (st.done ?? {}) as Record<string, boolean>; return phase === 'play' ? P.filter((x) => !done[x] && !((st.hit ?? {}) as Any)[x]) : [];
    }
    case 'bingo': {
      if (phase === 'set') { const ready = (st.ready ?? {}) as Record<string, boolean>; return P.filter((x) => !ready[x]); }
      return phase === 'play' && (clock === undefined || clock >= Number(st.readyAt ?? 0)) ? [st.turn as string] : [];
    }
    case 'seotda':
      return phase === 'bet' ? [st.turn as string] : [];
    case 'dots':
      return phase === 'play' && (clock === undefined || clock >= Number(st.readyAt ?? 0)) ? [st.turn as string] : [];
    case 'gostop':
      return (phase === 'play' || phase === 'pick' || phase === 'go') && (clock === undefined || clock >= Number(st.readyAt ?? 0)) ? [st.turn as string] : [];
    case 'relay': {
      const done = (st.done ?? {}) as Record<string, boolean>; return phase === 'work' ? ((st.order ?? []) as string[]).filter((x) => !done[x]) : [];
    }
    // 몸으로 말해요: 낱말을 고르고 결과를 볼 때만 서고, 몸짓하는 동안은 흐른다
    case 'bodytalk': return phase === 'team' ? P.slice(0, 1) : phase === 'ready' || phase === 'review' ? [st.actor as string] : [];
    case 'hula':
      return phase === 'draw' || phase === 'meld' ? [st.turn as string] : [];
    case 'holdem':
    case 'indian':
      return phase === 'bet' ? [st.turn as string] : [];
    case 'tycoon':
      if (phase === 'trade') return Object.keys((st.owe ?? {}) as Record<string, number>);
      return phase === 'play' ? [st.turn as string] : [];
    case 'mafia': {
      const gone = (st.gone ?? {}) as Record<string, unknown>; const live = P.filter((x) => !gone[x]); const map = (k: string) => (st[k] ?? {}) as Record<string, unknown>;
      if (phase === 'role') return P.filter((x) => !map('seen')[x]);
      if (phase === 'night') return live.filter((x) => !map('closed')[x]);
      return phase === 'vote' ? live.filter((x) => !map('votes')[x]) : [];
    }
    case 'liarfind': {
      if (phase === 'word') { const seen = (st.seen ?? {}) as Record<string, boolean>; return P.filter((x) => !seen[x]); }
      if (phase === 'vote') { const v = (st.votes ?? {}) as Record<string, string>; return P.filter((x) => !v[x]); }
      if (phase === 'guess') return [st.liar as string];
      return [];
    }
    case 'sevenpoker': {
      if (phase === 'bet') return [st.turn as string];
      const picked = (st.picked ?? {}) as Record<string, boolean>;
      return phase === 'pick' ? P.filter((x) => !picked[x]) : [];
    }
    case 'liar': {
      if (phase === 'play') return [st.turn as string];
      if (phase !== 'call') return [];
      const npc = (st.callNpc ?? {}) as Record<string, number>;
      const passed = (st.passed ?? []) as string[];
      return callersOf(full as unknown as LiarState).filter((x) => !passed.includes(x) && npc[x] === undefined);
    }
    case 'blackjack': {
      const pl = (st.players ?? {}) as Record<string, { bet: number; insured: number; hands: { done: boolean }[] }>;
      if (phase === 'bet') return P.filter((x) => (pl[x]?.bet ?? 0) === 0);
      if (phase === 'insurance') return P.filter((x) => (pl[x]?.insured ?? 0) === 0);
      if (phase === 'play') return P.filter((x) => !(pl[x] && pl[x].hands.length > 0 && pl[x].hands.every((h) => h.done)));
      return [];
    }
    case 'dice':
    case 'yacht': {
      const pl = (st.players ?? {}) as Record<string, { done: boolean }>;
      return phase === 'play' ? P.filter((x) => !pl[x]?.done) : [];
    }
    case 'minigames': {
      // 한 명씩: 아직 결과를 안 낸 사람 (NPC 결과는 정해 둔 시각에 들어온다)
      const res = (st.res ?? {}) as Record<string, number>;
      return phase === 'go' && SOLO_KINDS.includes(st.kind as MiniKind) ? P.filter((x) => res[x] === undefined) : [];
    }
    default:
      return [];
  }
}

/** 기다리는 사람 중 사람(NPC 아님) */
export function pendingHumans(s: Pick<LocalSession, 'full' | 'seats'> & Partial<Pick<LocalSession, 'clock'>>): string[] {
  const human = new Set(s.seats.filter((x) => !x.isNpc).map((x) => x.id));
  return pendingSeats(s.full, s.clock).filter((x) => human.has(x));
}

/** 시간을 흘린다. 사람 손을 기다리는 동안은 시계가 멈춘다 */
export function advance(s0: LocalSession, dt: number): LocalSession {
  const waiting = pendingHumans(s0).length > 0;
  const s = waiting ? s0 : { ...s0, clock: s0.clock + dt };
  const rules = rulesOf(s.game);
  const next = rules.tick(s.full, ctxOf(s));
  if (!next) return s;
  return saveSide({ ...s, full: rules.normalize(JSON.parse(JSON.stringify(next))) });
}

/** 폰을 든 사람의 행동 */
export function act(s0: LocalSession, seat: string, action: Record<string, unknown>): LocalSession | { error: string } {
  const rules = rulesOf(s0.game);
  const s = s0.game === 'minigames' && action.type === 'result' ? { ...s0, clock: soloClock(s0) } : s0;
  const r = rules.apply(s.full, seat, action, ctxOf(s));
  if (isError(r)) return r;
  // Firebase 를 거치는 온라인과 똑같이: 저장 가능한 모양으로 한 번 바꿨다가 되돌린다
  return saveSide({ ...s, full: rules.normalize(JSON.parse(JSON.stringify(r))) });
}

/**
 * 미니게임을 한 명씩 할 때: 그 사람은 폰 안에서 자기 시계로 하고 결과만 낸다.
 * 규칙 코드는 「끝난 뒤 · 마감 전」에 낸 결과만 받으니, 세션 시계를 그 사이로 옮긴다.
 */
export function soloClock(s: LocalSession): number {
  const st = s.full as unknown as { endAt?: number; deadline?: number };
  return Math.min(Math.max(s.clock, st.endAt ?? 0), st.deadline ?? Number.MAX_SAFE_INTEGER);
}

/** 화면에 넘길 것 (온라인과 같은 모양) */
export function viewOf(s: LocalSession, viewer: string): { state: unknown; priv: unknown } {
  const rules = rulesOf(s.game);
  // 온라인 화면과 같이: 공개 화면에만 있는 값(손패 장수 같은 것)은 normalize 뒤에도 남긴다
  const raw = JSON.parse(JSON.stringify(rules.publicView(s.full))) as object;
  const state = { ...raw, ...(rules.normalize(raw) as object) };
  const priv = viewer ? rules.privateView(s.full, viewer) : null;
  const mine = priv === null ? null : JSON.parse(JSON.stringify(priv));
  return { state: viewer && rules.withMine ? rules.withMine(state, mine, viewer) : state, priv: mine };
}
