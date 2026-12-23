// 섯다의 셈: 화투 스무 장(1 ~ 10월, 달마다 두 장) · 두 장 족보 · 특수패까지 넣은 승부 · 이길 확률.
// 카드 번호 = (달 − 1) × 2 + (0 이면 앞장, 1 이면 뒷장). 1 · 3 · 8월 앞장이 광, 나머지 달 앞장은 열끗, 뒷장은 띠(8월은 열끗).
export type Hwatu = number;
export const DECK: Hwatu[] = Array.from({ length: 20 }, (_, i) => i);
export const monthOf = (c: Hwatu) => (c >> 1) + 1;
export type HwatuKind = 'gwang' | 'yeol' | 'tti';
export const kindOf = (c: Hwatu): HwatuKind => (c === 0 || c === 4 || c === 14 ? 'gwang' : c % 2 === 0 || c === 15 ? 'yeol' : 'tti');
export const MONTH_NAME = ['솔', '매조', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국화', '단풍'];
export const KIND_NAME: Record<HwatuKind, string> = { gwang: '광', yeol: '열끗', tti: '띠' };
export const hwatuLabel = (c: Hwatu) => `${monthOf(c)}월 ${MONTH_NAME[monthOf(c) - 1]} ${KIND_NAME[kindOf(c)]}`;

/** 특수패: 땡잡이(3 · 7) · 암행어사(4 · 7 열끗) · 구사(4 · 9) · 멍텅구리 구사(4 · 9 열끗) */
export type Special = 'catch' | 'spy' | 'gusa' | 'mgusa';
export interface Hand { rank: number; name: string; special?: Special }
/** 족보 높이: 끗 0 ~ 9 · 세륙 11 … 알리 16 · 땡 21 ~ 30 · 광땡 40 · 38광땡 50 */
export const R = { gap: 9, ali: 16, ttaeng: 20, jang: 30, gwang: 40, top: 50 } as const;
const PAIRS: [number, number, number, string][] = [[1, 2, 16, '알리'], [1, 4, 15, '독사'], [1, 9, 14, '구삥'], [1, 10, 13, '장삥'], [4, 10, 12, '장사'], [4, 6, 11, '세륙']];
export const SPECIAL_NAME: Record<Special, string> = { catch: '땡잡이', spy: '암행어사', gusa: '구사', mgusa: '멍텅구리 구사' };

export function handOf(cards: Hwatu[], special = true): Hand {
  const [a, b] = [...cards].sort((x, y) => x - y); const m = monthOf(a); const n = monthOf(b);
  if (kindOf(a) === 'gwang' && kindOf(b) === 'gwang') return m === 3 && n === 8 ? { rank: R.top, name: '삼팔광땡' } : { rank: R.gwang, name: m === 1 && n === 3 ? '일삼광땡' : '일팔광땡' };
  if (m === n) return { rank: R.ttaeng + m, name: m === 10 ? '장땡' : m === 1 ? '삥땡' : `${m}땡` };
  const p = PAIRS.find((x) => x[0] === m && x[1] === n); if (p) return { rank: p[2], name: p[3] };
  const k = (m + n) % 10; const base: Hand = { rank: k, name: k === 9 ? '갑오' : k === 0 ? '망통' : `${k}끗` };
  if (!special) return base;
  if (m === 3 && n === 7) return { ...base, name: '땡잡이', special: 'catch' };
  if (a === 6 && b === 12) return { ...base, name: '암행어사', special: 'spy' };
  if (m === 4 && n === 9) return a === 6 && b === 16 ? { ...base, name: '멍텅구리 구사', special: 'mgusa' } : { ...base, name: '구사', special: 'gusa' };
  return base;
}

export interface Verdict {
  /** 이긴 사람들 (비기면 여럿) */
  winners: string[];
  /** 다시 하는 까닭: 구사가 나왔다 · 비겼다 */
  again: '' | Special | 'tie';
  /** 다시 할 사람들 */
  who: string[];
  /** 이긴 까닭이 특수패면 */
  by?: Special;
}
/** 끝까지 남은 사람들의 승부. 특수패는 잡을 상대가 있을 때만 힘을 쓴다 */
export function judge(hands: Record<string, Hwatu[]>, special = true): Verdict {
  const seats = Object.keys(hands); const h = Object.fromEntries(seats.map((x) => [x, handOf(hands[x], special)])); const has = (s: Special) => seats.filter((x) => h[x].special === s);
  const best = Math.max(...seats.map((x) => h[x].rank)); const top = seats.filter((x) => h[x].rank === best);
  if (seats.length < 2) return { winners: seats, again: '', who: [] };
  // 구사는 알리까지, 멍텅구리 구사는 9땡까지 다시 하게 만든다 (장땡과 광땡에는 못 당한다)
  if (has('mgusa').length && best < R.jang) return { winners: top, again: 'mgusa', who: seats };
  if (has('gusa').length && best <= R.ali) return { winners: top, again: 'gusa', who: seats };
  const by: Special | null = best === R.gwang ? 'spy' : best > R.ttaeng && best < R.jang ? 'catch' : null; const hunters = by ? has(by) : [];
  const winners = hunters.length ? hunters : top; const more = hunters.length ? { by: by! } : {};
  return winners.length > 1 ? { winners, again: 'tie', who: winners, ...more } : { winners, again: '', who: [], ...more };
}

const cache = new Map<string, number>();
/** 내 두 장이 아무 두 장 하나를 이길 확률 (다시 하는 것은 반으로 친다). 남은 열여덟 장을 모두 세어 본다 */
export function duelOdds(mine: Hwatu[], special = true): number {
  const [a, b] = [...mine].sort((x, y) => x - y); const key = `${a}:${b}:${special}`; const old = cache.get(key); if (old !== undefined) return old;
  const rest = DECK.filter((c) => c !== a && c !== b); let win = 0; let n = 0;
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) { const v = judge({ m: [a, b], y: [rest[i], rest[j]] }, special); n++; win += v.again ? 0.5 : v.winners[0] === 'm' ? 1 : 0; }
  cache.set(key, win / n); return win / n;
}
/** 상대가 rivals 명일 때 이길 확률. 한 장만 받았으면 둘째 장을 모두 넣어 본 평균 */
export function oddsOf(mine: Hwatu[], rivals: number, special = true): number {
  const n = Math.max(1, rivals); if (mine.length >= 2) return duelOdds(mine, special) ** n;
  const rest = DECK.filter((c) => c !== mine[0]); return rest.reduce((s, c) => s + duelOdds([mine[0], c], special) ** n, 0) / rest.length;
}

/** 족보 표 (높은 것부터). 화면의 「족보」 판이 쓴다 */
export const RANK_TABLE: { name: string; how: string; cards: Hwatu[] }[] = [
  { name: '삼팔광땡', how: '3월 광 + 8월 광. 아무도 못 이겨요', cards: [4, 14] },
  { name: '일삼광땡, 일팔광땡', how: '1월 광 + 3월이나 8월 광', cards: [0, 4] },
  { name: '장땡', how: '10월 두 장', cards: [18, 19] },
  { name: '9땡부터 1땡(삥땡)', how: '같은 달 두 장. 숫자가 클수록 높아요', cards: [16, 17] },
  { name: '알리', how: '1월 + 2월', cards: [1, 2] },
  { name: '독사', how: '1월 + 4월', cards: [1, 6] },
  { name: '구삥', how: '1월 + 9월', cards: [1, 16] },
  { name: '장삥', how: '1월 + 10월', cards: [1, 18] },
  { name: '장사', how: '4월 + 10월', cards: [7, 18] },
  { name: '세륙', how: '4월 + 6월', cards: [7, 10] },
  { name: '갑오', how: '두 달을 더한 끝자리가 9', cards: [8, 7] },
  { name: '8끗부터 1끗', how: '두 달을 더한 끝자리만큼', cards: [8, 5] },
  { name: '망통', how: '끝자리가 0', cards: [3, 14] },
];
export const SPECIAL_TABLE: { name: string; how: string; cards: Hwatu[] }[] = [
  { name: '땡잡이', how: '3월 + 7월. 1땡부터 9땡을 잡아요. 잡을 땡이 없으면 망통', cards: [5, 13] },
  { name: '암행어사', how: '4월 열끗 + 7월 열끗. 일삼, 일팔광땡을 잡아요. 없으면 1끗', cards: [6, 12] },
  { name: '구사', how: '4월 + 9월. 가장 높은 패가 알리까지면 다시 해요. 아니면 3끗', cards: [7, 17] },
  { name: '멍텅구리 구사', how: '4월 열끗 + 9월 열끗. 9땡까지도 다시 해요', cards: [6, 16] },
];
