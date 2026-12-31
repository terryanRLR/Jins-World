// 🃏 같은 그림 찾기 (오빠가 고름 2026-12-23): 뒤집힌 카드 둘을 골라 같은 그림을 찾는다. 다 찾으면 더 큰 판으로.
// 각자 폰에서 한다. 같은 시드면 모두 같은 카드가 같은 자리에 있다. 그림은 「그림 맞히기」에서 우리가 직접 그린 것(doodles.ts)을 쓴다.
// NPC 도 진짜로 뒤집어 보며 외운다: 뒤집어 본 카드만 알고, 난이도만큼 잊어버린다. 안 본 카드는 모른다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, tailOf, type Span } from './span';

export const PR_MS = 75_000;
/** 짝 하나 · 이어서 맞힐 때마다 더 · 많아야 · 한 판을 다 찾으면 */
export const PR_POINT = 10;
export const PR_COMBO = 3;
export const PR_COMBO_MAX = 12;
export const PR_CLEAR = 20;
/** 틀린 둘을 보여 주는 시간. 다른 카드를 누르면 바로 덮인다 */
export const PR_MISS_MS = 850;
/** 다 찾고 새 판이 깔릴 때까지 */
export const PR_NEXT_MS = 900;

/** 멀리서도 서로 안 헷갈리는 그림들 */
export const PICS = ['사과', '집', '나무', '해', '달', '별', '물고기', '고양이', '토끼', '꽃', '우산', '자동차', '비행기', '눈사람', '하트', '시계', '안경', '모자', '컵', '아이스크림', '케이크', '수박', '바나나', '포도', '당근', '버섯', '나비', '달팽이', '양말', '풍선', '무지개', '사탕', '열쇠', '거북이', '문어', '유령', '번개', '피자', '로켓', '배', '왕관', '선물', '선인장'];
/** 어려움: 같은 그림이 두 가지 색으로 나온다 */
export const HUES = 2;

export interface Card { pic: string; /** 0 은 원래 색 */ hue: number }
export interface PairBoard { w: number; h: number; cards: Card[]; /** 처음에 다 보여 주는 시간 */ show: number; /** 짝을 찾을 때마다 자리를 바꿀 두 장을 고르는 숫자들 (어려움) */ swaps: number[] }
const PLAN: Record<MiniLevel, { size: [number, number][]; show: number[]; twin: number; swap: boolean }> = {
  easy: { size: [[3, 2], [3, 4], [4, 4], [4, 4], [4, 5], [4, 5], [4, 5]], show: [1_600, 2_600, 3_000], twin: 0, swap: false },
  normal: { size: [[3, 4], [4, 4], [4, 5], [4, 6], [4, 6], [4, 6]], show: [1_500, 1_800, 2_000], twin: 0, swap: false },
  hard: { size: [[4, 4], [4, 5], [4, 6], [5, 6], [5, 6]], show: [1_500, 1_800, 2_000], twin: 0.5, swap: true },
};
export const pairPlan = (lv: MiniLevel) => PLAN[lv];
export const samePic = (a: Card, b: Card) => a.pic === b.pic && a.hue === b.hue;

export function pairSet(seed: number, lv: MiniLevel, sp: Span = PLAIN): PairBoard[] {
  const p = picker(seed); const plan = PLAN[lv]; let bag: string[] = [];
  // 긴 판: 큰 판 사이에 가끔 작은 판이 끼어서 숨을 돌린다
  const n = manyFor(plan.size.length, PR_MS, sp); const size = Array.from({ length: n }, (_, k) => plan.size[k] ?? plan.size[k % 3 === 0 ? 1 : plan.size.length - 1 - (k % 2)]);
  return size.map(([w, h], k) => {
    const n = (w * h) / 2; const faces: Card[] = []; const used = new Set<string>();
    while (faces.length < n) {
      if (!bag.length) bag = p.shuffle(PICS); const pic = bag.pop()!; if (used.has(pic)) continue; used.add(pic); faces.push({ pic, hue: 0 });
      if (plan.twin && faces.length < n && p.chance(plan.twin)) faces.push({ pic, hue: 1 });
    }
    return { w, h, cards: p.shuffle([...faces, ...faces.map((f) => ({ ...f }))]), show: plan.show[Math.min(k, plan.show.length - 1)], swaps: plan.swap ? Array.from({ length: n * 2 }, () => p.int(0, 9_999)) : [] };
  });
}

export interface PairRun {
  k: number; /** 지금 판의 카드 (자리마다). 자리가 바뀌면 여기서 바뀐다 */ cards: Card[]; gone: boolean[];
  /** 뒤집어 둔 카드 하나 (없으면 −1) */ up: number; combo: number; found: number; score: number; /** 마지막으로 맞힌 때 */ last: number; tries: number;
}
export const startPairs = (set: PairBoard[]): PairRun => ({ k: 0, cards: [...set[0].cards], gone: set[0].cards.map(() => false), up: -1, combo: 0, found: 0, score: 0, last: 0, tries: 0 });
export type PairEvent = { type: 'up'; i: number } | { type: 'match'; a: number; b: number; gain: number; combo: number } | { type: 'miss'; a: number; b: number } | { type: 'swap'; a: number; b: number } | { type: 'clear' };
export const comboGain = (combo: number) => PR_POINT + Math.min(PR_COMBO_MAX, Math.max(0, combo - 1) * PR_COMBO);

/** 카드 i 를 뒤집는다. t 는 go 시작부터 ms. 뒤집을 수 없으면 빈 목록 */
export function flipCard(set: PairBoard[], r: PairRun, i: number, t: number): PairEvent[] {
  if (r.k >= set.length || i < 0 || i >= r.cards.length || r.gone[i] || r.up === i) return [];
  if (r.up < 0) { r.up = i; return [{ type: 'up', i }]; }
  const a = r.up; r.up = -1; r.tries++; const out: PairEvent[] = [{ type: 'up', i }];
  if (!samePic(r.cards[a], r.cards[i])) { r.combo = 0; out.push({ type: 'miss', a, b: i }); return out; }
  r.combo++; r.found++; r.last = t; const gain = comboGain(r.combo); r.score += gain; r.gone[a] = true; r.gone[i] = true; out.push({ type: 'match', a, b: i, gain, combo: r.combo });
  const left = r.gone.flatMap((g, k) => (g ? [] : [k]));
  if (!left.length) { r.score += PR_CLEAR; out.push({ type: 'clear' }); return out; }
  const s = set[r.k].swaps; const q = r.cards.length - left.length; // 이번 판에서 찾은 짝마다 숫자 둘
  if (s.length && left.length >= 4) { const x = left[s[(q - 2) % s.length] % left.length]; const rest = left.filter((k) => k !== x); const y = rest[s[(q - 1) % s.length] % rest.length]; [r.cards[x], r.cards[y]] = [r.cards[y], r.cards[x]]; out.push({ type: 'swap', a: x, b: y }); }
  return out;
}
/** 다음 판을 깐다. 없으면 false */
export function nextBoard(set: PairBoard[], r: PairRun): boolean {
  r.k++; r.up = -1; if (r.k >= set.length) return false; r.cards = [...set[r.k].cards]; r.gone = r.cards.map(() => false); return true;
}

/** 결과 숫자: 점수 × 1000 + 마지막 짝을 찾고 남은 시간(0.1초) */
export const pairPack = (score: number, last: number, ms = PR_MS) => score * 1000 + (score > 0 ? tailOf(last, ms) : 0);
/** 지난 시간 안에 나올 수 있는 가장 큰 점수: 짝 하나에 적어도 0.35초 */
export function pairMax(set: PairBoard[], passed = PR_MS): number {
  let left = passed / 350; let sum = 0; for (const b of set) { const n = Math.min(b.cards.length / 2, Math.floor(left)); left -= n; sum += n * (PR_POINT + PR_COMBO_MAX) + (n === b.cards.length / 2 ? PR_CLEAR : 0); if (left < 1) break; } return sum;
}

/** NPC: 카드 하나를 뒤집는 데 걸리는 ms · 본 카드를 다음 손까지 기억할 확률 · 처음에 보여 줄 때 외우는 비율 */
const BRAIN: Record<NpcLevel, { ms: [number, number]; keep: number; glance: number }> = { easy: { ms: [1_250, 2_100], keep: 0.86, glance: 0.12 }, normal: { ms: [950, 1_600], keep: 0.93, glance: 0.25 }, hard: { ms: [720, 1_150], keep: 0.97, glance: 0.42 } };
/** 뒤집어 본 것만으로 끝까지 해 본다. see 는 시험용: NPC 가 본 카드가 나올 때마다 부른다 */
/** blind = 돌발 규칙 「안 보여 줘요」: 처음에 못 본다 */
export function pairsNpc(set: PairBoard[], n: NpcLevel, p: Pick, see?: (k: number, i: number) => void, blind = false): { score: number; last: number } {
  const r = startPairs(set); const B = BRAIN[n]; let t = 0;
  while (r.k < set.length) {
    const board = set[r.k]; t += (blind ? 0 : board.show) + 500; const know = new Map<number, Card>(); const look = (i: number) => { see?.(r.k, i); return r.cards[i]; };
    if (!blind) r.cards.forEach((_, i) => { if (p.chance(B.glance)) know.set(i, look(i)); });
    for (;;) {
      for (const i of [...know.keys()]) if (r.gone[i] || !p.chance(B.keep)) know.delete(i);
      const open = r.gone.flatMap((g, i) => (g ? [] : [i])); const seen = [...know.entries()]; let a = -1; let b = -1;
      for (let i = 0; i < seen.length && a < 0; i++) for (let j = i + 1; j < seen.length; j++) if (samePic(seen[i][1], seen[j][1])) { a = seen[i][0]; b = seen[j][0]; break; }
      if (a < 0) { // 모르는 카드를 뒤집어 보고, 짝을 본 적이 있으면 그것을
        const fresh = open.filter((i) => !know.has(i)); a = p.of(fresh.length ? fresh : open); const c = look(a); const twin = seen.find(([i, k]) => i !== a && samePic(k, c)); const others = open.filter((i) => i !== a); const f2 = others.filter((i) => !know.has(i)); b = twin ? twin[0] : p.of(f2.length ? f2 : others); know.set(a, c);
      }
      t += p.int(...B.ms); if (t > PR_MS) return { score: r.score, last: r.last }; flipCard(set, r, a, t);
      t += p.int(...B.ms) * 0.8; if (t > PR_MS) return { score: r.score, last: r.last }; const ev = flipCard(set, r, b, Math.round(t)); if (!r.gone[b]) { know.set(b, look(b)); t += PR_MISS_MS * 0.6; }
      if (ev.some((e) => e.type === 'swap')) t += 700;
      // 자리가 바뀌는 것은 눈으로 따라간다: 못 따라가면 옛 자리로 잘못 안다
      for (const e of ev) if (e.type === 'swap' && p.chance(B.keep)) { const x = know.get(e.a); const y = know.get(e.b); if (y) know.set(e.a, y); else know.delete(e.a); if (x) know.set(e.b, x); else know.delete(e.b); }
      if (ev.some((e) => e.type === 'clear')) break;
    }
    t += PR_NEXT_MS; if (!nextBoard(set, r)) break;
  }
  return { score: r.score, last: r.last };
}
