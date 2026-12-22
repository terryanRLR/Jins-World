// 연습 주사위: 0단계에서 방 · 심판 · 빠른 복귀가 제대로 도는지 확인하는 아주 작은 게임.
// 라운드마다 모두 「굴리기」를 누르고, 주사위 2개 합이 가장 큰 사람이 1점을 얻는다.
// 1단계에서 「주사위 마당」이 나오면 대기실 목록에서 뒤로 빠진다.
import { rollDie, rngInt } from './rng';
import {
  type Ctx, type GameRules, type LogEntry, type BaseState,
  isSittingOut, needsProxy, pushLog,
} from './types';

export const ROLL_MS = 15_000;
export const RESULT_MS = 4_000;

export interface PracticeState extends BaseState {
  game: 'practice';
  round: number;
  phase: 'wait' | 'roll' | 'result';
  phaseAt: number;
  deadline: number;
  participants: string[];
  rolls: Record<string, [number, number]>;
  proxied: string[];
  scores: Record<string, number>;
  winners: string[];
  npcDelay: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type PracticeAction = { type: 'roll' };

function startRound(s: PracticeState, ctx: Ctx): PracticeState {
  const participants = ctx.seats
    .filter((x) => x.role === 'player' && !isSittingOut(x))
    .map((x) => x.id);
  if (participants.length === 0) {
    return { ...s, phase: 'wait', phaseAt: ctx.now, participants: [], rolls: {}, proxied: [], winners: [] };
  }
  let rng = s.rng;
  const npcDelay: Record<string, number> = {};
  for (const seat of ctx.seats) {
    if (seat.isNpc && participants.includes(seat.id)) {
      const r = rngInt(rng, 800, 2000);
      rng = r.state;
      npcDelay[seat.id] = r.value;
    }
  }
  const round = s.round + 1;
  return {
    ...s,
    round,
    phase: 'roll',
    phaseAt: ctx.now,
    deadline: ctx.now + ROLL_MS,
    participants,
    rolls: {},
    proxied: [],
    winners: [],
    npcDelay,
    rng,
    log: pushLog(s.log, { at: ctx.now, kind: 'round', n: round }),
  };
}

function doRoll(s: PracticeState, seat: string, now: number, proxy: boolean): PracticeState {
  const a = rollDie(s.rng);
  const b = rollDie(a.state);
  const rolls = { ...s.rolls, [seat]: [a.value, b.value] as [number, number] };
  const proxied = proxy ? [...s.proxied, seat] : s.proxied;
  const log = proxy
    ? pushLog(s.log, { at: now, kind: 'proxyRoll', seats: [seat] }) // 합은 결과 때 알린다
    : s.log;
  return { ...s, rolls, proxied, rng: b.state, log };
}

function finishRound(s: PracticeState, now: number): PracticeState {
  let best = -1;
  for (const seat of s.participants) {
    const r = s.rolls[seat];
    if (r) best = Math.max(best, r[0] + r[1]);
  }
  const winners = s.participants.filter((seat) => {
    const r = s.rolls[seat];
    return r && r[0] + r[1] === best;
  });
  const scores = { ...s.scores };
  for (const w of winners) scores[w] = (scores[w] ?? 0) + 1;
  return {
    ...s,
    phase: 'result',
    phaseAt: now,
    winners,
    scores,
    log: pushLog(s.log, { at: now, kind: 'win', seats: winners, n: best }),
  };
}

function allRolled(s: PracticeState): boolean {
  return s.participants.every((seat) => s.rolls[seat]);
}

export const practice: GameRules<PracticeState, PracticeAction, Record<string, never>> = {
  id: 'practice',
  title: '연습 주사위',
  rulesVersion: 2,
  defaultSettings: {},

  init(_settings, ctx, seed) {
    const empty: PracticeState = {
      game: 'practice', round: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], rolls: {}, proxied: [], scores: {}, winners: [], npcDelay: {},
      rng: seed >>> 0, log: [],
    };
    return startRound(empty, ctx);
  },

  apply(s, seat, action, ctx) {
    if (action?.type !== 'roll') return { error: '모르는 행동이에요' };
    if (s.phase !== 'roll') return { error: '지금은 굴릴 수 없어요' };
    if (!s.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' };
    if (s.rolls[seat]) return { error: '벌써 굴렸어요' };
    const next = doRoll(s, seat, ctx.now, false);
    return allRolled(next) ? finishRound(next, ctx.now) : next;
  },

  tick(s, ctx) {
    if (s.phase === 'wait') {
      const next = startRound(s, ctx);
      return next.phase === 'wait' ? null : next;
    }
    if (s.phase === 'result') {
      return ctx.now >= s.phaseAt + RESULT_MS ? startRound(s, ctx) : null;
    }
    // 굴리기 단계: NPC 차례 · 자리 비운 사람 대리 · 제한시간
    let next = s;
    const timeUp = ctx.now >= s.deadline;
    for (const seat of s.participants) {
      if (next.rolls[seat]) continue;
      const info = ctx.seats.find((x) => x.id === seat);
      if (info?.isNpc) {
        if (ctx.now >= s.phaseAt + (s.npcDelay[seat] ?? 1000) || timeUp) {
          next = doRoll(next, seat, ctx.now, false);
        }
      } else if (!info || needsProxy(info) || timeUp) {
        // 자리가 없어졌거나, 10초 넘게 비웠거나, 시간이 다 됐으면 대리로 굴린다
        next = doRoll(next, seat, ctx.now, true);
      }
    }
    if (allRolled(next)) return finishRound(next, ctx.now);
    return next === s ? null : next;
  },

  publicView(s) {
    const { rng: _rng, npcDelay: _npc, ...rest } = s;
    if (s.phase !== 'roll') return rest;
    // 모두 굴릴 때까지 남의 눈은 숨기고, 굴렸는지만 알린다
    return { ...rest, rolls: {}, rolled: Object.fromEntries(Object.keys(s.rolls).map((x) => [x, true])) };
  },

  privateView(s, seat) {
    if (s.phase !== 'roll' || !s.participants.includes(seat)) return null;
    return { round: s.round, key: s.phaseAt, roll: s.rolls[seat] ?? null };
  },

  withMine(view, priv, seat) {
    const v = view as PracticeState;
    const m = priv as { key?: number; roll?: [number, number] | null } | null;
    if (!m?.roll || v.phase !== 'roll' || m.key !== v.phaseAt) return view;
    return { ...v, rolls: { ...v.rolls, [seat]: m.roll } };
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<PracticeState>;
    return {
      game: 'practice',
      round: r.round ?? 0,
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      rolls: r.rolls ?? {},
      proxied: r.proxied ?? [],
      scores: r.scores ?? {},
      winners: r.winners ?? [],
      npcDelay: r.npcDelay ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
