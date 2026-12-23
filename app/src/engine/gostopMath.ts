// 고스톱의 셈: 화투 마흔여덟 장 · 점수 · 피 값 · NPC 가 고르기.
// 카드 번호 = (달 - 1) × 4 + 자리. 자리 0 은 그 달의 가장 귀한 장(광이나 열끗), 1 은 띠, 2 · 3 은 피.
// 8월은 광 · 열끗 · 피 · 피, 11월은 광 · 쌍피 · 피 · 피, 12월은 비광 · 열끗 · 띠 · 쌍피.
import type { NpcLevel } from './types';
import { rngNext } from './rng';

export type Hwa = number;
export type HwaKind = 'gwang' | 'yeol' | 'tti' | 'pi';
export const GO_DECK: Hwa[] = Array.from({ length: 48 }, (_, i) => i);
export const monthOf = (c: Hwa) => Math.floor(c / 4) + 1;
export const BI_GWANG = 44;
/** 국진(9월 열끗): 열끗으로도 쌍피로도 친다. 점수가 높은 쪽으로 저절로 */
export const GUKJIN = 32;
export const GODORI: Hwa[] = [4, 12, 29];
export const HONGDAN: Hwa[] = [1, 5, 9];
export const CHODAN: Hwa[] = [13, 17, 25];
export const CHEONGDAN: Hwa[] = [21, 33, 37];
const GWANGS: Hwa[] = [0, 8, 28, 40, 44];
const YEOLS: Hwa[] = [4, 12, 16, 20, 24, 29, 32, 36, 45];
const TTIS: Hwa[] = [...HONGDAN, ...CHODAN, ...CHEONGDAN, 46];
/** 쌍피 두 장 (11월 · 12월) */
export const SSANGPI: Hwa[] = [41, 47];

export const kindOf = (c: Hwa): HwaKind => (GWANGS.includes(c) ? 'gwang' : YEOLS.includes(c) ? 'yeol' : TTIS.includes(c) ? 'tti' : 'pi');
export const piOf = (c: Hwa): number => (kindOf(c) !== 'pi' ? 0 : SSANGPI.includes(c) ? 2 : 1);
export const danOf = (c: Hwa): '' | '홍단' | '초단' | '청단' => (HONGDAN.includes(c) ? '홍단' : CHODAN.includes(c) ? '초단' : CHEONGDAN.includes(c) ? '청단' : '');
export function hwaLabel(c: Hwa): string {
  const k = kindOf(c); const what = k === 'gwang' ? (c === BI_GWANG ? '비광' : '광') : k === 'yeol' ? (GODORI.includes(c) ? '열끗 고도리' : c === GUKJIN ? '국진' : '열끗') : k === 'tti' ? danOf(c) || '띠' : SSANGPI.includes(c) ? '쌍피' : '피';
  return `${monthOf(c)}월 ${what}`;
}
/** 둘 가운데 아무거나 가져가도 똑같은 장인가 (둘 다 보통 피) */
export const alike = (a: Hwa, b: Hwa) => kindOf(a) === 'pi' && kindOf(b) === 'pi' && piOf(a) === piOf(b);

export interface Part { name: string; n: number }
export interface Tally { gwang: number; yeol: number; tti: number; pi: number; parts: Part[]; sum: number }
function tally(cards: Hwa[], asPi: boolean): Tally {
  const has = (list: Hwa[]) => list.every((c) => cards.includes(c)); const parts: Part[] = []; const add = (name: string, n: number) => { if (n > 0) parts.push({ name, n }); };
  const gwang = cards.filter((c) => kindOf(c) === 'gwang').length; const flip = asPi && cards.includes(GUKJIN);
  const yeol = cards.filter((c) => kindOf(c) === 'yeol').length - (flip ? 1 : 0); const tti = cards.filter((c) => kindOf(c) === 'tti').length; const pi = cards.reduce((s, c) => s + piOf(c), 0) + (flip ? 2 : 0);
  if (gwang === 5) add('오광', 15); else if (gwang === 4) add('사광', 4); else if (gwang === 3) add(cards.includes(BI_GWANG) ? '비삼광' : '삼광', cards.includes(BI_GWANG) ? 2 : 3);
  if (has(GODORI)) add('고도리', 5);
  if (has(HONGDAN)) add('홍단', 3); if (has(CHEONGDAN)) add('청단', 3); if (has(CHODAN)) add('초단', 3);
  add(`열끗 ${yeol}장`, yeol - 4); add(`띠 ${tti}장`, tti - 4); add(`피 ${pi}장`, pi - 9);
  return { gwang, yeol, tti, pi, parts, sum: parts.reduce((s, p) => s + p.n, 0) };
}
/** 먹은 패의 점수. 국진은 점수가 높은 쪽으로 (같으면 열끗으로) */
export function scoreOf(cards: Hwa[]): Tally { const a = tally(cards, false); if (!cards.includes(GUKJIN)) return a; const b = tally(cards, true); return b.sum > a.sum ? b : a; }
/** 피박을 볼 때의 피: 국진이 있으면 쌍피로 쳐 준다 */
export const piCount = (cards: Hwa[]) => tally(cards, true).pi;

/** 피를 n 장 내준다: 보통 피부터, 없으면 쌍피 */
export function givePi(cards: Hwa[], n: number): { left: Hwa[]; gave: Hwa[] } {
  const left = [...cards]; const gave: Hwa[] = [];
  for (let i = 0; i < n; i++) { const pick = left.find((c) => piOf(c) === 1) ?? left.find((c) => piOf(c) === 2); if (pick === undefined) break; left.splice(left.indexOf(pick), 1); gave.push(pick); }
  return { left, gave };
}

// ── NPC: 제 손패 · 바닥 · 모두가 먹은 패만 본다 ──
const SETS = [GODORI, HONGDAN, CHODAN, CHEONGDAN];
/** 이 장이 나에게 얼마나 귀한가. gone = 다른 사람이 이미 가져가서 못 모으는 것 */
export function worth(c: Hwa, mine: Hwa[], theirs: Hwa[]): number {
  const k = kindOf(c); let v = k === 'gwang' ? (c === BI_GWANG ? 2 : 3) + mine.filter((x) => kindOf(x) === 'gwang').length * 1.3 : k === 'yeol' ? 1.7 : k === 'tti' ? 1.7 : piOf(c) === 2 ? 3 : 1.25;
  for (const set of SETS) if (set.includes(c)) { if (set.some((x) => x !== c && theirs.includes(x))) continue; v += [0.9, 2.2, 6][set.filter((x) => x !== c && mine.includes(x)).length] ?? 0; }
  return c === GUKJIN ? v + 1.2 : v;
}
export interface Eyes { hand: Hwa[]; floor: Hwa[]; mine: Hwa[]; theirs: Hwa[][] }
/** 바닥의 둘 가운데 고르기 */
export function npcTake(options: Hwa[], e: Pick<Eyes, 'mine' | 'theirs'>, level: NpcLevel, rng: number): { card: Hwa; rng: number } {
  const r = rngNext(rng); const all = e.theirs.flat(); if (level === 'easy' && r.value < 0.4) return { card: options[r.value < 0.2 ? 0 : options.length - 1], rng: r.state };
  const score = (c: Hwa) => worth(c, e.mine, all) + (level === 'hard' ? Math.max(0, ...e.theirs.map((t) => worth(c, t, [...e.mine]))) * 0.5 : 0);
  return { card: [...options].sort((a, b) => score(b) - score(a))[0], rng: r.state };
}
/** 낼 손패 고르기 */
export function npcCard(e: Eyes, level: NpcLevel, rng: number): { card: Hwa; pick?: Hwa; rng: number } {
  const r = rngNext(rng); const all = e.theirs.flat(); const seen = new Set([...e.hand, ...e.floor, ...e.mine, ...all]); let s = r.state;
  if (level === 'easy' && r.value < 0.38) { const card = e.hand[Math.floor((r.value / 0.38) * e.hand.length)] ?? e.hand[0]; const on = e.floor.filter((c) => monthOf(c) === monthOf(card)); return on.length === 2 ? { card, pick: on[0], rng: s } : { card, rng: s }; }
  const threat = (c: Hwa) => Math.max(0, ...e.theirs.map((t) => worth(c, t, e.mine)));
  const rate = (card: Hwa): number => {
    const m = monthOf(card); const on = e.floor.filter((c) => monthOf(c) === m); const same = e.hand.filter((c) => monthOf(c) === m).length;
    const out = 4 - [...seen].filter((c) => monthOf(c) === m).length; // 아직 안 보인 같은 달
    if (on.length === 3) return on.reduce((v, c) => v + worth(c, e.mine, all), worth(card, e.mine, all)) + 2.5;
    if (on.length === 0) {
      // 버리는 셈: 귀한 것은 아깝고, 남이 받아 먹을 수 있으면 더 아깝다
      const cost = worth(card, e.mine, all) * 0.45 + (level === 'hard' ? threat(card) * (out > 0 ? 0.4 : 0.05) : 0); return -cost - (level === 'hard' && same === 3 ? 1.5 : 0) + (level === 'hard' && out === 0 && same >= 2 ? 0.8 : 0);
    }
    const best = Math.max(...on.map((c) => worth(c, e.mine, all) + (level === 'hard' ? threat(c) * 0.45 : 0)));
    // 하나 남은 달을 내면 뻑이 날 수 있다. 나 말고는 아무도 못 가져가는 짝은 급하지 않다
    return worth(card, e.mine, all) * (level === 'hard' ? 1.1 : 0.8) + best - (level === 'hard' && on.length === 1 && out === 1 ? 0.35 : 0) - (level === 'hard' && out === 0 && on.length === 1 && same === 1 ? 2.2 : 0);
  };
  let top = e.hand[0]; let v = -Infinity; for (const c of e.hand) { const n = rngNext(s); s = n.state; const x = rate(c) + (level === 'hard' ? n.value * 0.05 : n.value * (level === 'normal' ? 0.9 : 2.4)); if (x > v) { v = x; top = c; } }
  const on = e.floor.filter((c) => monthOf(c) === monthOf(top)); if (on.length !== 2) return { card: top, rng: s }; const t = npcTake(on, e, level, s); return { card: top, pick: t.card, rng: t.rng };
}
/** 고를 부를까. left = 앞으로 낼 차례 수, need = 이길 수 있는 점수 */
export function npcGo(e: Eyes, need: number, left: number, gone: number, level: NpcLevel, rng: number): { go: boolean; rng: number } {
  const r = rngNext(rng); if (left < 2) return { go: false, rng: r.state }; if (level === 'easy') return { go: r.value < 0.45, rng: r.state };
  const danger = Math.max(...e.theirs.map((t) => { const x = scoreOf(t); let near = 0; for (const set of SETS) { const n = set.filter((c) => t.includes(c)).length; if (n === 2 && !set.some((c) => e.mine.includes(c) || (e.theirs.some((o) => o !== t && o.includes(c))))) near += 3; } if (x.gwang === 2) near += 1; return x.sum + (level === 'hard' ? near + Math.max(0, x.pi - 6) * 0.5 : 0); }));
  const hits = e.hand.filter((c) => e.floor.some((f) => monthOf(f) === monthOf(c))).length; const room = need - danger;
  if (level === 'normal') return { go: left >= 3 && room >= need * 0.6 && r.value < 0.7, rng: r.state };
  return { go: left >= 3 && room >= need * 0.45 && (hits > 0 || left >= 5) && gone < 4, rng: r.state };
}
