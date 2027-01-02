// 온 가족 말판 여행의 끝: 저마다 하나씩 받는 상. 한 일(cnt)이 가장 많은 것을 찾아 겹치지 않게 나눈다.
import type { Count, TripState } from './types';

export interface TripAward { seat: string; e: string; t: string; why: string }
const LIST: { k: keyof Count; e: string; t: string; why: (n: number) => string; w: number }[] = [
  { k: 'win', e: '🎮', t: '놀이 대장', why: (n) => `놀이에서 ${n}번 1등 했어요`, w: 1.3 },
  { k: 'ride', e: '🐋', t: '탈것 박사', why: (n) => `신기한 탈것을 ${n}번 탔어요`, w: 1.4 },
  { k: 'boom', e: '🎉', t: '사건을 부르는 사람', why: (n) => `깜짝 칸에 ${n}번 멈췄어요`, w: 1 },
  { k: 'cheer', e: '📣', t: '응원 단장', why: (n) => `응원해서 사진을 ${n}장 받았어요`, w: 1.1 },
  { k: 'lost', e: '🍌', t: '씩씩한 여행자', why: (n) => `사진 ${n}장을 잃고도 웃었어요`, w: 1.05 },
  { k: 'step', e: '👟', t: '튼튼 다리', why: (n) => `모두 ${n}칸을 걸었어요`, w: 0.95 },
  { k: 'gate', e: '📸', t: '명소 사진사', why: (n) => `명소 ${n}곳을 찍었어요`, w: 0.9 },
];
/** 사람마다 상 하나. 남보다 얼마나 많이 했나를 보고 큰 것부터 나눈다 */
export function tripAwards(v: Pick<TripState, 'cnt'>, seats: string[]): TripAward[] {
  const all = LIST.flatMap((a) => { const sum = seats.reduce((x, s) => x + (v.cnt[s]?.[a.k] ?? 0), 0); const avg = Math.max(0.5, sum / Math.max(1, seats.length)); return seats.map((seat) => { const n = v.cnt[seat]?.[a.k] ?? 0; return { seat, a, n, v: n > 0 ? (n / avg) * a.w : 0 }; }); }).filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
  const got = new Map<string, TripAward>(); const used = new Set<string>(); for (const x of all) { if (got.has(x.seat) || used.has(x.a.k)) continue; used.add(x.a.k); got.set(x.seat, { seat: x.seat, e: x.a.e, t: x.a.t, why: x.a.why(x.n) }); }
  return seats.map((seat) => got.get(seat) ?? { seat, e: '🧳', t: '좋은 길동무', why: '처음부터 끝까지 함께했어요' });
}
