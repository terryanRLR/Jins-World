// 온 가족 말판 여행의 놀이: 어느 미니게임이 나오나, 어떤 규칙으로 짧게 하나, 등수를 사진 몇 장으로 바꾸나.
// 종목표와 점수 셈은 온 가족 운동회 것을 같이 쓴다 (engine/fest). 새 미니게임은 여기서도 저절로 나온다.
import { EVENTS, eventNo, eventOf, overMs, scoreEvent, type FestEvent, type FestLog } from '../fest';
import { fits } from '../fest/events';
import type { Hinder } from '../hinder';
import type { Pick } from '../mini/pick';
import type { BaseState, SeatInfo } from '../types';
import type { TripLen } from './map';
import type { Play, PlayHow, TripSettings } from './types';

export { eventNo };
export const OVER_MS = overMs;
/** 둘이 겨루는 놀이: 짧고, 구경해도 재미있는 것 */
const DUELS = ['minigames:flick', 'minigames:siege', 'dice:duel', 'dice:big', 'minigames:reaction', 'minigames:mash', 'minigames:stopwatch', 'minigames:stack'];
/** 이긴 사람 · 진 사람 · 비김 */
export const DUEL_PTS = { win: 5, lose: 2, draw: 3 };
/** 말판 여행에는 안 어울리는 것: 오래 걸리거나 글로 겨룬다 */
const LONGEST: Record<TripLen, number> = { short: 95, normal: 115, long: 135 };

interface Table { seats: SeatInfo[]; len: TripLen; hinder: Hinder; games: string[]; seen: number[]; has: (game: string) => boolean }
const fresh = (rnd: Pick, pool: FestEvent[], t: Pick2): FestEvent[] => { const age = (e: FestEvent) => t.seen.lastIndexOf(eventNo(e.k)); const list = rnd.shuffle(pool); const now = list.filter((e) => !t.games.includes(e.k)); return (now.length ? now : list).sort((a, b) => age(a) - age(b)); };
type Pick2 = { games: string[]; seen: number[] };
/** 나올 놀이. all 은 셋(갈래가 다르게), 나머지는 하나 */
export function choose(rnd: Pick, how: PlayHow, t: Table): string[] {
  const crowd = { n: t.seats.length, humans: t.seats.filter((x) => !x.isNpc).length, len: 'short' as const, opts: { hinder: t.hinder, d3: false, off: [] } };
  const can = EVENTS.filter((e) => t.has(e.game) && fits(e, crowd));
  if (how === 'coop') { const l = fresh(rnd, can.filter((e) => e.group === 'coop'), t); return l.slice(0, 1).map((e) => e.k); }
  const pool = can.filter((e) => e.group !== 'coop' && e.group !== 'talk' && e.sec <= LONGEST[t.len]);
  if (how === 'fin') return fresh(rnd, pool.filter((e) => e.fin), t).slice(0, 1).map((e) => e.k);
  const out: FestEvent[] = []; const list = fresh(rnd, pool, t); for (const e of list) { if (out.length === 3) break; if (!out.some((o) => o.group === e.group)) out.push(e); } for (const e of list) { if (out.length >= 3) break; if (!out.includes(e)) out.push(e); }
  return out.map((e) => e.k);
}
export function duelGame(rnd: Pick, games: string[], seen: number[], has: (g: string) => boolean): string { const l = fresh(rnd, EVENTS.filter((e) => DUELS.includes(e.k) && has(e.game)), { games, seen }); return l[0]?.k ?? 'dice:duel'; }

/** 놀이를 열 때의 스위치: 운동회와 같은 짧은 규칙 */
export function subSettings(k: string, seats: SeatInfo[], s: TripSettings, rnd: Pick): Record<string, unknown> {
  const e = eventOf(k); return { ...(e?.game === 'minigames' ? { level: s.level } : {}), ...(e?.set?.({ n: seats.length, humans: seats.filter((x) => !x.isNpc).length, one: (l) => rnd.of(l) }) ?? {}), hinder: s.hinder };
}
/** 등수를 사진으로. 마지막 놀이는 두 배 */
export function scorePlay(g: Play, sub: BaseState, seats: string[]): { l: FestLog } {
  const on = g.duo.length ? g.duo : seats; const l = scoreEvent(g.k, sub, on, g.how === 'fin');
  // 사진은 사건과 명소에서도 나오니, 놀이 1등은 운동회보다 한 장 적게 (5 → 4). 놀이를 못해도 여행은 이길 수 있다
  if (g.how !== 'duel') { const x = g.how === 'fin' ? 2 : 1; return { l: l.r && l.star === undefined ? { ...l, p: Object.fromEntries(Object.entries(l.p).map(([s, n]) => [s, n === 5 * x ? 4 * x : n])) } : l }; }
  const p: Record<string, number> = {}; const even = !l.r || g.duo.every((s) => l.r![s] === l.r![g.duo[0]]); for (const s of g.duo) p[s] = even ? DUEL_PTS.draw : l.r![s] === 1 ? DUEL_PTS.win : DUEL_PTS.lose; return { l: { ...l, p } };
}
export { eventOf } from '../fest';
