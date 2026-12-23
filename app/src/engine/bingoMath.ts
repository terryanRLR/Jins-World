// 빙고의 셈: 판(칸 번호 → 부를 것) · 줄 세기 · 한 칸 남았나 · NPC 가 고르기.
import type { NpcLevel } from './types';
import { rngNext } from './rng';

export type Deck = 'num' | 'animal' | 'food' | 'thing';
/** 낱말 판에 들어가는 것. 우리가 고른 흔한 낱말과 폰에 있는 이모지만 쓴다. 가장 큰 판이 25칸이라 25개보다 많게 */
export const DECKS: Record<Exclude<Deck, 'num'>, [string, string][]> = {
  animal: [['🐶', '강아지'], ['🐱', '고양이'], ['🐰', '토끼'], ['🐻', '곰'], ['🐼', '판다'], ['🐯', '호랑이'], ['🦁', '사자'], ['🐮', '소'], ['🐷', '돼지'], ['🐸', '개구리'], ['🐵', '원숭이'], ['🐔', '닭'], ['🐧', '펭귄'], ['🦆', '오리'], ['🦉', '부엉이'], ['🐺', '늑대'], ['🐴', '말'], ['🐝', '벌'], ['🦋', '나비'], ['🐢', '거북이'], ['🐍', '뱀'], ['🐙', '문어'], ['🐬', '돌고래'], ['🐘', '코끼리'], ['🦒', '기린'], ['🐑', '양'], ['🐭', '쥐'], ['🦊', '여우']],
  food: [['🍎', '사과'], ['🍌', '바나나'], ['🍇', '포도'], ['🍓', '딸기'], ['🍉', '수박'], ['🍑', '복숭아'], ['🍊', '귤'], ['🍋', '레몬'], ['🥕', '당근'], ['🌽', '옥수수'], ['🍠', '고구마'], ['🍄', '버섯'], ['🍞', '빵'], ['🍚', '밥'], ['🍜', '라면'], ['🍕', '피자'], ['🍔', '햄버거'], ['🍗', '치킨'], ['🥚', '계란'], ['🍦', '아이스콘'], ['🍰', '케이크'], ['🍩', '도넛'], ['🍪', '쿠키'], ['🍫', '초콜릿'], ['🍬', '사탕'], ['🥛', '우유'], ['🍙', '주먹밥'], ['🥟', '만두']],
  thing: [['⏰', '시계'], ['☂️', '우산'], ['👓', '안경'], ['👟', '운동화'], ['🧦', '양말'], ['🎩', '모자'], ['👜', '가방'], ['🔑', '열쇠'], ['📷', '카메라'], ['📱', '전화기'], ['📺', '티비'], ['💡', '전구'], ['✂️', '가위'], ['✏️', '연필'], ['📚', '책'], ['🎈', '풍선'], ['🎁', '선물'], ['🎸', '기타'], ['🥁', '북'], ['⚽', '축구공'], ['🚗', '자동차'], ['🚌', '버스'], ['🚲', '자전거'], ['✈️', '비행기'], ['🚀', '로켓'], ['🛏️', '침대'], ['🧸', '곰인형'], ['🔨', '망치']],
};
/** 한 칸에 적힐 것. 숫자는 그대로 */
export const labelOf = (deck: Deck, item: number): { emoji: string; text: string } => {
  if (deck === 'num') return { emoji: '', text: String(item) }; const d = DECKS[deck][item]; return { emoji: d?.[0] ?? '', text: d?.[1] ?? '?' };
};

/** 가로 · 세로 · 대각선. 칸은 왼쪽 위부터 0 */
export function linesOf(size: number, diag: boolean): number[][] {
  const N = Array.from({ length: size }, (_, i) => i);
  return [...N.map((r) => N.map((c) => r * size + c)), ...N.map((c) => N.map((r) => r * size + c)), ...(diag ? [N.map((i) => i * (size + 1)), N.map((i) => (i + 1) * (size - 1))] : [])];
}
const cache = new Map<string, number[][]>();
const LINES = (size: number, diag: boolean) => { const k = `${size}${diag}`; let l = cache.get(k); if (!l) { l = linesOf(size, diag); cache.set(k, l); } return l; };

/** 다 지워진 줄들 */
export function doneLines(board: number[], called: number[], size: number, diag: boolean): number[][] {
  const on = new Set(called); return LINES(size, diag).filter((l) => l.every((c) => on.has(board[c])));
}
/** 하나만 더 부르면 goal 줄이 되나 */
export function isNear(board: number[], called: number[], size: number, diag: boolean, goal: number): boolean {
  if (doneLines(board, called, size, diag).length >= goal) return false; const on = new Set(called);
  return board.some((v) => !on.has(v) && doneLines(board, [...called, v], size, diag).length >= goal);
}

/** 서투른 NPC 는 가끔 아무거나 부른다 */
const LAZY: Record<NpcLevel, number> = { easy: 0.75, normal: 0.25, hard: 0 };
/** 많이 채운 줄일수록 얼마나 더 좋아하나 */
const PULL: Record<NpcLevel, number> = { easy: 1.5, normal: 2.2, hard: 4 };
/** NPC 가 부를 것. 제 판만 본다 */
export function npcPick(board: number[], called: number[], size: number, diag: boolean, goal: number, level: NpcLevel, rng: number): { item: number; rng: number } {
  const on = new Set(called); const left = board.filter((v) => !on.has(v)); const a = rngNext(rng); const b = rngNext(a.state);
  if (!left.length) return { item: -1, rng: b.state };
  if (a.value < LAZY[level]) return { item: left[Math.floor(b.value * left.length)], rng: b.state };
  const lines = LINES(size, diag).map((l) => ({ l, need: l.filter((c) => !on.has(board[c])).length })).filter((x) => x.need > 0);
  // 가장 빨리 끝낼 수 있는 줄 몇 개(아직 모자란 만큼)에 힘을 준다
  const lack = Math.max(1, goal - doneLines(board, called, size, diag).length); const cut = [...lines].sort((x, y) => x.need - y.need)[Math.min(lines.length, lack) - 1]?.need ?? size;
  const score = (v: number) => { const c = board.indexOf(v); return lines.reduce((s, x) => (x.l.includes(c) ? s + PULL[level] ** (size - x.need) * (level === 'hard' && x.need <= cut ? 2 : 1) : s), 0); };
  const list = left.map((v) => ({ v, s: score(v) })); const best = Math.max(...list.map((x) => x.s)); const top = list.filter((x) => x.s >= best - 1e-9);
  return { item: top[Math.floor(b.value * top.length)].v, rng: b.state };
}
