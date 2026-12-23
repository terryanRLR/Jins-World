import type { Player } from '../net/room';

/** 자리마다 다른 색이 되게: 고른 색이 겹치면 정해 둔 색에서 */
const SPARE = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#da77f2', '#ffa94d', '#63e6be', '#f783ac'];
export function landColors(seats: string[], players: Record<string, Player>): string[] {
  const used = new Set<string>(); return seats.map((x) => { const c = (players[x]?.color ?? '').toLowerCase(); const pick = c && !used.has(c) ? c : SPARE.find((v) => !used.has(v)) ?? SPARE[0]; used.add(pick); return pick; });
}
