// 🏅 온 가족 운동회 (오빠 요청 2027-01-01): 길이만 고르면 여러 게임이 저절로 이어지고, 점수를 모아 마지막에 시상식을 한다.
// 게임 위에 얹는 얇은 층이다: 게임 하나하나는 평소와 똑같이 돌고(규칙 코드를 안 건드린다), 끝날 때마다 심판이 등수를 점수로 바꿔 모으고 다음 게임을 연다.
// 상태는 방의 meta/fest 에 있다 (모두가 이미 보는 곳이라 보안 규칙이 안 바뀐다). 심판이 바뀌어도 거기서 이어 간다. 여기는 순수 함수만: 쓰는 것은 net/referee.ts.
import { picker } from './mini/pick';
import { gameEntry } from './record';
import { standings } from './ruleCards';
import { type BaseState, type SeatInfo, isSittingOut } from './types';
import { EVENTS, GAP_SEC, GROUP_NAME, INSTEAD, LENS, type FestEvent, type FestGroup, type FestLen, type FestOpts, type Slot, eventOf, fits } from './fest/events';

export { EVENTS, GROUP_NAME, LENS, eventOf } from './fest/events';
export type { FestEvent, FestGroup, FestLen, FestOpts } from './fest/events';

/** 점수: 1 · 2 · 3등과 나머지. 비기면 같은 점수. 못 한 사람(늦게 온 사람 · 쉰 사람)도 나머지와 같다 */
export const PLACE_PTS = [5, 3, 2];
export const JOIN_PTS = 1;
/** 편을 나눈 종목: 이긴 편 · 비김 · 진 편 */
export const SIDE_PTS = { win: 4, draw: 3, lose: 2 };
/** 다 같이 하는 종목: 모두 1점 + 모은 별 (0 ~ 3) */
export const COOP_BASE = 1;
/** 모두 똑같으면 */
export const EVEN_PTS = 3;
/** 마지막 종목은 두 배 */
export const LAST_X = 2;

export const FIRST_MS = 30_000;
export const NEXT_MS = 20_000;
/** 모두 준비했으면 이만큼 뒤에 */
export const GO_MS = 1_500;
/** 게임이 스스로 보여 주는 끝 화면을 이만큼 보고 점수판으로 */
export const overMs = (game: string) => (game === 'minigames' ? 3_500 : 6_500);
export const TALLY_MS = 9_000;
/** 사람이 모자라 게임이 못 열리면 이만큼 기다렸다가 넘어간다 */
export const STUCK_MS = 15_000;

/**
 * open 막 눌렀다 (심판이 순서를 짠다) · next 다음 종목 소개 · play 게임 중 · over 그 게임의 끝 화면 · tally 점수판 · end 시상식
 */
export type FestStep = 'open' | 'next' | 'play' | 'over' | 'tally' | 'end';

export interface FestLog {
  k: string;
  /** 받은 점수 */
  p: Record<string, number>;
  /** 그 종목 등수 (다 같이 하는 종목과 모두 비긴 종목은 없음) */
  r?: Record<string, number>;
  /** 두 배였다 */
  x?: number;
  /** 다 같이 한 종목이 모은 별 (0 ~ 3) */
  star?: number;
  /** 건너뛰었다 */
  skip?: boolean;
}

export interface Fest {
  /** 시작한 때 (운동회의 번호이기도 하다) */
  id: number;
  /** 바뀔 때마다 하나씩. 심판이 자기가 방금 쓴 것과 옛것을 가린다 */
  rev: number;
  len: FestLen;
  opts: FestOpts;
  /** NPC 도 등수에 넣나 (사람이 혼자일 때만) */
  npc: boolean;
  plan: string[];
  /** 지금 몇 번째 (0 부터) */
  i: number;
  step: FestStep;
  /** 이 단계가 시작한 때 · 저절로 넘어갈 때 (0 이면 누를 때까지 멈춤) */
  at: number;
  until: number;
  /** 멈춰 둔 것: 남은 ms */
  hold: number;
  /** 지금 종목이 열린 방의 판 번호 (meta.session) */
  s: number;
  log: FestLog[];
  /** 함께한 사람: 나가도 이름이 남고, 다시 들어오면 uid 로 알아본다 */
  who: Record<string, { n: string; u: string; f: string; npc?: boolean }>;
  /** 다음 종목 소개에서 누른 것 */
  ok: Record<string, boolean>;
  no: Record<string, boolean>;
  /** 운동회 전에 골라 둔 게임 (끝나면 되돌린다) */
  was: string;
}

export const DEFAULT_OPTS: FestOpts = { hinder: 'on', d3: false, off: [] };

/** 방장이 누를 때 방에 쓰는 것. 순서는 심판이 짠다 (요즘 나온 종목을 심판이 안다) */
export function newFest(len: FestLen, opts: FestOpts, was: string, now: number): Fest {
  return { id: now, rev: 0, len, opts, npc: false, plan: [], i: 0, step: 'open', at: now, until: 0, hold: 0, s: 0, log: [], who: {}, ok: {}, no: {}, was };
}

/** Firebase 는 빈 칸을 지워서 보낸다 */
export function normalizeFest(raw: unknown): Fest | null {
  const r = raw as Partial<Fest> | null | undefined;
  if (!r || typeof r !== 'object' || typeof r.id !== 'number') return null;
  const len = r.len && LENS[r.len] ? r.len : 'normal';
  return {
    id: r.id, rev: r.rev ?? 0, len, npc: !!r.npc, plan: Object.values(r.plan ?? {}), i: r.i ?? 0, step: r.step ?? 'open', at: r.at ?? 0, until: r.until ?? 0, hold: r.hold ?? 0, s: r.s ?? 0,
    opts: { hinder: r.opts?.hinder === 'off' ? 'off' : 'on', d3: !!r.opts?.d3, off: Object.values(r.opts?.off ?? {}) },
    log: Object.values(r.log ?? {}).map((l) => ({ ...l, p: l.p ?? {} })), who: r.who ?? {}, ok: r.ok ?? {}, no: r.no ?? {}, was: r.was ?? 'dice',
  };
}

// ── 순서 짜기 ──
/** 요즘 나온 종목을 적는 번호 (engine/fresh.ts 의 Seen 은 숫자만 담는다). 목록의 차례가 바뀌어도 그대로 */
export const eventNo = (k: string): number => [...k].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7) % 1_000_000_007;

interface Crowd { n: number; humans: number }
const crowdOf = (seats: SeatInfo[]): Crowd => { const l = seats.filter((x) => x.role === 'player' && !isSittingOut(x)); return { n: l.length, humans: l.filter((x) => !x.isNpc).length }; };

/** 한 칸에 넣을 종목 하나: 오래 안 나온 것들 가운데서 무작위로 */
function pickEvent(slot: Slot, f: Pick<Fest, 'len' | 'opts'>, c: Crowd, used: string[], seen: number[], p: ReturnType<typeof picker>, near: (FestGroup | undefined)[] = []): FestEvent | null {
  const can = EVENTS.filter((e) => !used.includes(e.k) && fits(e, { ...c, len: f.len, opts: f.opts }));
  const pools = slot === 'FIN' ? [can.filter((e) => e.fin && !near.includes(e.group)), can.filter((e) => e.fin), can.filter((e) => e.group !== 'coop' && e.group !== 'talk')]
    : [can.filter((e) => e.group === slot), ...INSTEAD.filter((g) => !near.includes(g)).map((g) => can.filter((e) => e.group === g)), can];
  const pool = pools.find((l) => l.length); if (!pool) return null;
  // 큰 게임과 다 같이 하는 것은 몇 가지 없어서, 오래된 차례로 앞의 반에서 고른다
  const age = (e: FestEvent) => seen.lastIndexOf(eventNo(e.k));
  const old = [...pool].sort((a, b) => age(a) - age(b)); const fresh = old.filter((e) => age(e) < 0);
  const from = fresh.length ? fresh : old.slice(0, Math.max(1, Math.ceil(old.length / 2)));
  return from[p.int(0, from.length - 1)];
}

/** 한 판짜리 카드와 보드는 이어지면 지루하다. 가운데 차례를 섞되 같은 갈래가 나란히 안 오게 */
function mixSlots(slots: Slot[], p: ReturnType<typeof picker>): Slot[] {
  const mid = slots.slice(1, -1); let best = mid; let low = 99;
  for (let t = 0; t < 60 && low > 0; t++) {
    const a = [...mid]; for (let i = a.length - 1; i > 0; i--) { const j = p.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
    const row = [slots[0], ...a]; const slow = (g: Slot) => g === 'table' || g === 'talk' || g === 'coop';
    const bad = row.reduce((n, g, i) => n + (i && (g === row[i - 1] || (slow(g) && slow(row[i - 1]))) ? 1 : 0), 0);
    if (bad < low) { low = bad; best = a; }
  }
  return [slots[0], ...best, slots[slots.length - 1]];
}

export function planFest(f: Pick<Fest, 'len' | 'opts'>, c: Crowd, seen: number[], seed: number): string[] {
  const p = picker(seed); const slots = mixSlots(LENS[f.len].slots, p); const out: FestEvent[] = [];
  // 마지막 종목을 먼저 정해야 앞에서 안 써 버린다
  const last = pickEvent('FIN', f, c, [], seen, p); const used = last ? [last.k] : [];
  slots.slice(0, -1).forEach((s, i) => { const e = pickEvent(s, f, c, used, seen, p, [out[i - 1]?.group]); if (e) { out.push(e); used.push(e.k); } });
  return [...out, ...(last ? [last] : [])].map((e) => e.k);
}
export const planSec = (plan: string[]): number => plan.reduce((a, k) => a + (eventOf(k)?.sec ?? 90) + GAP_SEC, 0);

// ── 점수 ──
/** 편을 나눠서 겨룬 판인가 */
const sided = (st: Record<string, unknown>): boolean => (st.game === 'minigames' ? st.kind === 'tug' : ((st.s ?? {}) as { mode?: string; side?: string }).mode === 'team' || (st.s as { side?: string } | undefined)?.side === 'team');

/** 이 게임을 실제로 한 사람 */
function playedBy(st: Record<string, unknown>, all: Record<string, number>): string[] {
  const now = Array.isArray(st.participants) ? (st.participants as string[]) : [];
  return Object.keys(all).filter((x) => now.includes(x) || all[x] !== 0);
}

/** 끝난 게임 하나를 점수로. seats = 등수에 넣을 자리 */
export function scoreEvent(k: string, full: BaseState, seats: string[], last: boolean): FestLog {
  const st = full as unknown as Record<string, unknown>; const x = last ? LAST_X : 1; const of = (p: Record<string, number>, more: Partial<FestLog>): FestLog => ({ k, p: Object.fromEntries(Object.entries(p).map(([s, n]) => [s, n * x])), ...more, ...(last ? { x } : {}) });
  const team = gameEntry(full as Parameters<typeof gameEntry>[0], 0)?.team;
  if (team) {
    const star = team.most > 0 ? Math.round((3 * team.stars) / team.most) : 0;
    return of(Object.fromEntries(team.seats.filter((s) => seats.includes(s)).map((s) => [s, COOP_BASE + star])), { star });
  }
  const all = standings(st as BaseState & Record<string, unknown>); const who = playedBy(st, all).filter((s) => seats.includes(s));
  const r = Object.fromEntries(who.map((s) => [s, 1 + who.filter((o) => all[o] > all[s]).length])); const tiers = new Set(Object.values(r)).size; const p: Record<string, number> = {};
  for (const s of who) p[s] = tiers < 2 && who.length > 1 ? EVEN_PTS : sided(st) ? (r[s] === 1 ? SIDE_PTS.win : SIDE_PTS.lose) : PLACE_PTS[r[s] - 1] ?? JOIN_PTS;
  return of(p, tiers < 2 && who.length > 1 ? {} : { r });
}

/** 등수에 넣는 자리: 사람이 둘 이상이면 NPC 는 같이 놀기만 한다 */
export const counted = (f: Pick<Fest, 'npc' | 'who'>): string[] => Object.keys(f.who).filter((s) => f.npc || !f.who[s].npc);
/** 한 종목에서 받은 점수. 못 했으면 참가 점수 (늦게 와도 0점이 아니게) */
export const got = (l: FestLog, seat: string): number => (l.skip ? 0 : l.p[seat] ?? JOIN_PTS);
export const totalOf = (log: FestLog[], seat: string): number => log.reduce((a, l) => a + got(l, seat), 0);

export interface FestRow { seat: string; total: number; /** 같은 점수면 같은 등수 */ place: number; firsts: number }
/** 점수판. seats 를 주면 그 사람들만 (나간 사람 빼기). 점수가 같으면 1등을 많이 한 사람이 위 */
export function board(f: Pick<Fest, 'npc' | 'who' | 'log'>, seats: string[] = counted(f), log: FestLog[] = f.log): FestRow[] {
  const rows = seats.map((seat) => ({ seat, total: totalOf(log, seat), firsts: log.filter((l) => l.r?.[seat] === 1).length }));
  rows.sort((a, b) => b.total - a.total || b.firsts - a.firsts);
  return rows.map((x) => ({ ...x, place: 1 + rows.filter((o) => o.total > x.total || (o.total === x.total && o.firsts > x.firsts)).length }));
}

// ── 진행 (심판) ──
export interface FestCtx {
  now: number;
  seats: SeatInfo[];
  players: Record<string, { name: string; uid: string; isNpc?: boolean; role: string; joinedAt?: number; avatar?: { face: string } }>;
  /** 방장이 받아 줘야 앉는 방 */
  approval?: boolean;
  /** 지금 심판이 든 게임과 그 판 번호 */
  full: BaseState | null; session: number;
  /** 방의 판 번호 */
  room: number;
  seen: number[];
  seed: number;
}
export interface FestMove {
  f: Fest;
  /** 이 종목을 열어라: 방의 게임과 판 번호를 바꾼다 */
  open?: { game: string; session: number };
  /** 시상식: 앞 게임을 내려놓게 판 번호만 올린다 */
  close?: number;
  /** 저절로 앉힐 자리 */
  sit?: string[];
  /** 이번에 나온 종목 (요즘 나온 것에 적는다) */
  used?: number[];
}
const MAX_SEATS = 8;
const step = (f: Fest, patch: Partial<Fest>): Fest => ({ ...f, ...patch, rev: f.rev + 1 });
const present = (seats: SeatInfo[]) => seats.filter((x) => x.role === 'player' && !x.isNpc && !x.brb && x.awayMs < 10_000);

/** 지금 앉은 사람을 적는다. 나갔다가 새 자리로 돌아온 사람은 점수를 옮겨 준다 */
function roll(f: Fest, c: FestCtx): Fest {
  let who = f.who; let log = f.log; let hit = false;
  for (const [seat, p] of Object.entries(c.players)) {
    if (p.role !== 'player') continue;
    const has = who[seat]; const face = p.avatar?.face ?? '🙂';
    if (has && has.n === p.name && has.f === face && has.u === p.uid) continue;
    if (!has && !p.isNpc) {
      const old = Object.keys(who).find((o) => o !== seat && who[o].u === p.uid && !who[o].npc && !c.players[o]);
      if (old) {
        const move = <T,>(m: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(m).map(([s, v]) => [s === old ? seat : s, v]));
        who = move(who); log = log.map((l) => ({ ...l, p: move(l.p), ...(l.r ? { r: move(l.r) } : {}) }));
      }
    }
    who = { ...who, [seat]: { n: p.name, u: p.uid, f: face, ...(p.isNpc ? { npc: true } : {}) } }; hit = true;
  }
  // 한 종목도 안 하고 나간 사람은 지운다
  for (const s of Object.keys(who)) if (!c.players[s] && !log.some((l) => l.p[s] !== undefined)) { const { [s]: _, ...rest } = who; who = rest; hit = true; }
  return hit ? { ...f, who, log } : f;
}
/** 운동회가 시작한 뒤에 온 사람은 부탁하지 않아도 다음 종목부터 앉는다 */
function lateSeats(f: Fest, c: FestCtx): string[] {
  if (c.approval) return [];
  const room = MAX_SEATS - Object.values(c.players).filter((p) => p.role === 'player').length;
  return Object.entries(c.players).filter(([, p]) => !p.isNpc && p.role === 'spectator' && (p.joinedAt ?? 0) > f.id).map(([s]) => s).slice(0, Math.max(0, room));
}

const toNext = (f: Fest, c: FestCtx, i: number): Fest => {
  let plan = f.plan; const crowd = crowdOf(c.seats);
  // 그사이 사람이 들고 나서 못 하게 된 종목이면 바꾼다
  const e = eventOf(plan[i]); if (!e || !fits(e, { ...crowd, len: f.len, opts: f.opts })) plan = swapAt(f, c, i);
  return step(f, { plan, i, step: 'next', at: c.now, until: c.now + (i ? NEXT_MS : FIRST_MS), hold: 0, ok: {}, no: {} });
};
function swapAt(f: Fest, c: FestCtx, i: number): string[] {
  const last = i === f.plan.length - 1; const g = eventOf(f.plan[i])?.group ?? 'arcade';
  const e = pickEvent(last ? 'FIN' : g, f, crowdOf(c.seats), f.plan, c.seen, picker(c.seed), [eventOf(f.plan[i - 1] ?? '')?.group, eventOf(f.plan[i + 1] ?? '')?.group]);
  return e ? f.plan.map((k, j) => (j === i ? e.k : k)) : f.plan;
}
const finish = (f: Fest, c: FestCtx): FestMove => ({ f: step(f, { step: 'end', at: c.now, until: 0, hold: 0 }), close: c.room + 1 });
/** 한 종목이 끝났거나 건너뛰었다 */
const after = (f: Fest, c: FestCtx): FestMove => (f.i + 1 >= f.plan.length ? finish(f, c) : { f: toNext(f, c, f.i + 1) });
const open = (f: Fest, c: FestCtx): FestMove => {
  const k = f.plan[f.i]; const session = c.room + 1;
  return { f: step(f, { step: 'play', at: c.now, until: 0, hold: 0, s: session, ok: {}, no: {} }), open: { game: eventOf(k)?.game ?? 'dice', session }, used: [eventNo(k)] };
};
/** 싫다고 누른 사람이 반을 넘었나 (지금 있는 사람 가운데) */
export const hated = (f: Fest, seats: SeatInfo[]): boolean => { const l = present(seats); const n = l.filter((x) => f.no[x.id]).length; return n * 2 > l.length; };
const allOk = (f: Fest, seats: SeatInfo[]): boolean => { const l = present(seats); return l.length > 0 && l.every((x) => f.ok[x.id]); };

/** 0.5초마다. 바뀐 것이 없으면 null */
export function tickFest(f0: Fest, c: FestCtx): FestMove | null {
  const f = f0.step === 'play' || f0.step === 'over' ? f0 : roll(f0, c);
  const sit = f0.step === 'play' || f0.step === 'over' ? [] : lateSeats(f, c);
  const more = (m: FestMove | null): FestMove | null => (m ? { ...m, ...(sit.length ? { sit } : {}) } : f !== f0 || sit.length ? { f: step(f, {}), ...(sit.length ? { sit } : {}) } : null);
  switch (f.step) {
    case 'open': {
      const crowd = crowdOf(c.seats); if (crowd.n < 2) return more(null); const plan = planFest(f, crowd, c.seen, c.seed);
      return more({ f: toNext({ ...f, plan, npc: Object.values(c.players).filter((p) => p.role === 'player' && !p.isNpc).length < 2 }, c, 0) });
    }
    case 'next':
      if (f.hold) return more(null);
      if (c.now >= f.until) return more(crowdOf(c.seats).n >= 2 ? open(f, c) : null);
      return more(allOk(f, c.seats) && f.until > c.now + GO_MS ? { f: step(f, { until: c.now + GO_MS }) } : null);
    case 'play': {
      if (!c.full || c.session !== f.s) return null;
      const st = c.full as unknown as { phase?: string; phaseAt?: number };
      if (st.phase === 'final') return { f: step(f, { step: 'over', at: c.now, until: c.now + overMs(c.full.game) }) };
      return st.phase === 'wait' && c.now - Math.max(f.at, st.phaseAt ?? 0) > STUCK_MS ? skipNow(f, c) : null;
    }
    case 'over': {
      if (c.now < f.until) return null;
      const l = c.full && c.session === f.s ? scoreEvent(f.plan[f.i], c.full, counted(roll(f, c)), f.i === f.plan.length - 1) : { k: f.plan[f.i], p: {}, skip: true };
      const g = roll(f, c);
      return { f: step(g, { step: 'tally', at: c.now, until: c.now + TALLY_MS, log: [...g.log, l] }) };
    }
    case 'tally': return more(c.now >= f.until ? after(f, c) : null);
    default: return more(null);
  }
}
/** 이 종목은 점수 없이 넘긴다 */
const skipNow = (f0: Fest, c: FestCtx): FestMove => { const f = roll(f0, c); return after({ ...f, log: [...f.log, { k: f.plan[f.i], p: {}, skip: true }] }, c); };

export type FestAct = 'ok' | 'no' | 'go' | 'swap' | 'hold' | 'skip' | 'finish';
/** 누가 눌렀다. 방장만 되는 것은 host 일 때만 */
export function actFest(f: Fest, seat: string, act: FestAct, host: boolean, c: FestCtx): FestMove | null {
  const flip = (m: Record<string, boolean>) => { const { [seat]: had, ...rest } = m; return had ? rest : { ...rest, [seat]: true }; };
  if (f.step === 'next' && act === 'ok') return { f: step(f, { ok: flip(f.ok), no: f.no[seat] ? flip(f.no) : f.no }) };
  if (f.step === 'next' && act === 'no') {
    const n = { ...f, no: flip(f.no), ok: f.ok[seat] ? flip(f.ok) : f.ok };
    return hated(n, c.seats) ? { f: toNext({ ...n, plan: swapAt(n, c, n.i) }, c, n.i) } : { f: step(n, {}) };
  }
  if (!host) return null;
  if (act === 'finish') return f.step === 'end' || f.step === 'open' ? null : finish(roll(f, c), c);
  if (act === 'skip') return f.step === 'play' ? skipNow(f, c) : f.step === 'tally' ? after(f, c) : null;
  if (f.step === 'tally' && act === 'go') return after(f, c);
  if (f.step !== 'next') return null;
  if (act === 'go') return crowdOf(c.seats).n >= 2 ? open(f, c) : null;
  if (act === 'swap') return { f: toNext({ ...f, plan: swapAt(f, c, f.i) }, c, f.i) };
  if (act === 'hold') return { f: f.hold ? step(f, { hold: 0, until: c.now + Math.max(5_000, f.hold) }) : step(f, { hold: Math.max(1, f.until - c.now), until: 0 }) };
  return null;
}

/** 방에 맞춰 둔 것 가운데 운동회도 따르는 스위치. 길이를 바꾸는 것(판 수 · 한 판 시간 · 목숨제)은 안 따른다: 재어 둔 시간이 어긋난다 */
const KEEP: Record<string, string[]> = { minigames: ['level', 'twist'], cockpit: ['pace', 'where'] };
/** 이 종목을 열 때 쓸 스위치. room = 방에 저장된 그 게임의 스위치 */
export function festSettings(f: Fest, room: Record<string, unknown> | undefined, seats: SeatInfo[], seed: number): Record<string, unknown> {
  const e = eventOf(f.plan[f.i]); const p = picker(seed); const keep = Object.fromEntries((KEEP[e?.game ?? ''] ?? []).filter((k) => room?.[k] !== undefined).map((k) => [k, room![k]]));
  return { ...keep, ...(e?.set?.({ ...crowdOf(seats), one: (l) => l[p.int(0, l.length - 1)] }) ?? {}), hinder: f.opts.hinder };
}

// ── 시상식 ──
export interface Award { seat: string; emoji: string; title: string; why: string }
const GROUP_AWARD: Record<FestGroup, [string, string]> = {
  quick: ['⚡', '번개상'], arcade: ['🕹️', '오락실 왕'], brain: ['🧠', '똑똑상'], battle: ['⚔️', '싸움의 신'], light: ['🎲', '한 방의 신'], table: ['🃏', '손패의 신'], talk: ['💬', '이야기꾼'], big: ['🚀', '큰 무대 체질'], coop: ['🤝', '도우미상'],
};
/** 한 사람에 상 하나씩, 모두에게. 잘한 것이 있으면 그것을, 없으면 함께한 것을 칭찬한다 */
export function awardsOf(f: Pick<Fest, 'npc' | 'who' | 'log'>, seats: string[]): Award[] {
  const log = f.log.filter((l) => !l.skip); const rows = board(f, seats); const half = Math.floor(log.length / 2);
  const placeAt = (n: number, s: string) => board(f, seats, log.slice(0, n)).find((x) => x.seat === s)?.place ?? 0;
  // [점수, 상]. 점수는 「얼마나 두드러지나」: 큰 것부터 나눠 준다
  const list: (Award & { v: number })[] = []; const add = (seat: string, v: number, emoji: string, title: string, why: string) => { if (v > 0) list.push({ seat, v, emoji, title, why }); };
  const most = Math.max(0, ...rows.map((r) => r.firsts));
  for (const r of rows) {
    const s = r.seat; const did = log.filter((l) => l.p[s] !== undefined); const ranked = did.filter((l) => l.r);
    if (r.firsts === most && most >= 2) add(s, 10 + r.firsts, '👑', '다관왕', `1등을 ${r.firsts}번 했어요`);
    if (log.length >= 4) { const up = placeAt(half, s) - r.place; add(s, up >= 2 ? 9 + up : 0, '🎢', '역전왕', `${placeAt(half, s)}등에서 ${r.place}등까지 올라왔어요`); }
    const last = log[log.length - 1]; if (last?.r?.[s] === 1 && log.length > 1) add(s, 8, '🎇', '마무리의 신', '마지막 종목을 이겼어요');
    if (ranked.length >= 3) { const worst = Math.max(...ranked.map((l) => l.r![s])); const n = Math.max(...ranked.map((l) => Object.keys(l.r!).length)); add(s, n >= 3 && worst < n ? 6 : 0, '🪨', '꾸준상', '한 번도 꼴찌를 안 했어요'); }
    for (const g of Object.keys(GROUP_AWARD) as FestGroup[]) {
      const won = ranked.filter((l) => eventOf(l.k)?.group === g && l.r![s] === 1).length; const [emoji, title] = GROUP_AWARD[g];
      add(s, won ? 5 + won : 0, emoji, title, `${GROUP_NAME[g]}${g === 'big' ? '을' : ' 종목을'} ${won > 1 ? `${won}번 ` : ''}이겼어요`);
    }
    const second = ranked.filter((l) => l.r![s] === 2).length; add(s, second ? 3 + second / 2 : 0, '🥈', '아깝다상', `2등을 ${second}번 했어요`);
    const stars = did.reduce((a, l) => a + (l.star ?? 0), 0); add(s, stars ? 2.5 : 0, '🤝', '한마음상', `다 같이 별 ${stars}개를 모았어요`);
    const third = ranked.filter((l) => l.r![s] === 3).length; add(s, third ? 2 : 0, '🥉', '든든상', `3등을 ${third}번 했어요`);
    add(s, did.length === log.length && log.length ? 1 : 0, '💪', '끝까지상', `${log.length}종목을 모두 뛰었어요`);
    add(s, 0.5, '🌟', '빛나는 응원상', did.length ? '함께해서 더 즐거웠어요' : '늦게 와도 반가워요');
  }
  const out: Award[] = []; const taken = new Set<string>(); const has = new Set<string>();
  // 상이 적은 사람부터 고르게 하면 마지막 사람도 제 상을 받는다: 후보가 적은 사람 먼저
  const order = [...rows].sort((a, b) => list.filter((x) => x.seat === a.seat && x.v > 1).length - list.filter((x) => x.seat === b.seat && x.v > 1).length || a.place - b.place);
  for (const { seat } of order) {
    const mine = list.filter((x) => x.seat === seat).sort((a, b) => b.v - a.v); const a = mine.find((x) => !taken.has(x.title)) ?? mine[mine.length - 1];
    if (!a || has.has(seat)) continue; has.add(seat); taken.add(a.title); out.push({ seat, emoji: a.emoji, title: a.title, why: a.why });
  }
  return rows.map((r) => out.find((a) => a.seat === r.seat)).filter((a): a is Award => !!a);
}
/** 다 같이 모은 별 · 온 가족 점수의 합 */
export const familyStars = (log: FestLog[]): number => log.reduce((a, l) => a + (l.star ?? 0), 0);
