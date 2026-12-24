// 윷놀이 셈: 말판의 길 · 윷가락 · 말 옮기기 · NPC 의 고르기. 순수 함수만.
// 말판 자리 번호: 0 집(아직 안 나감) · 1~19 바깥 길 · 20 참먹이(한 바퀴 돌아온 자리) · 99 났음(다 돌아 나감)
//   5 모 자리 → 21 → 22 → 23(가운데 방) → 24 → 25 → 15,  10 뒷모 자리 → 26 → 27 → 23 → 28 → 29 → 20
import { rngNext } from './rng';
import type { NpcLevel } from './types';

export const HOME = 0;
export const GOAL = 20;
export const OUT = 99;
export const MID = 23;
/** 화면의 자리 (0~1). 참먹이가 오른쪽 아래, 시계 반대 방향으로 돈다 */
export const SPOT: Record<number, { x: number; y: number }> = {};
for (let i = 0; i <= 5; i++) { SPOT[i === 0 ? 20 : i] = { x: 1, y: 1 - i / 5 }; SPOT[5 + i] = { x: 1 - i / 5, y: 0 }; SPOT[10 + i] = { x: 0, y: i / 5 }; if (i < 5) SPOT[15 + i] = { x: i / 5, y: 1 }; }
for (let i = 1; i <= 5; i++) { const k = i / 6; SPOT[i <= 2 ? 20 + i : i === 3 ? MID : 20 + i] = { x: 1 - k, y: k }; if (i !== 3) SPOT[i <= 2 ? 25 + i : 24 + i] = { x: k, y: k }; }

/** 던져서 나온 것: −1 빽도 · 1 도 · 2 개 · 3 걸 · 4 윷 · 5 모 */
export type Cast = -1 | 1 | 2 | 3 | 4 | 5;
export const CAST_NAME: Record<string, string> = { '-1': '빽도', 1: '도', 2: '개', 3: '걸', 4: '윷', 5: '모' };
/** 윷가락 하나가 평평한 쪽(배)으로 누울 확률. 진짜 윷은 둥근 등 때문에 배가 조금 더 자주 나온다 */
export const FLAT = 0.55;
/** 낙 스위치를 켰을 때 멍석 밖으로 나갈 확률 */
export const NAK = 0.07;
export interface Tossed { v: Cast; /** 가락마다 배가 위인가. 첫 가락에 빽도 표시가 있다 */ flat: boolean[]; rng: number }

export function castOf(flat: readonly boolean[], back: boolean): Cast {
  const n = flat.filter(Boolean).length;
  return n === 0 ? 5 : n === 1 && flat[0] && back ? -1 : (n as Cast);
}
export function toss(rng0: number, back: boolean): Tossed {
  let rng = rng0; const flat: boolean[] = [];
  for (let i = 0; i < 4; i++) { const r = rngNext(rng); rng = r.state; flat.push(r.value < FLAT); }
  return { v: castOf(flat, back), flat, rng };
}
/** 한 번 던져서 나올 확률 */
export function odds(back: boolean): Record<string, number> {
  const out: Record<string, number> = {};
  for (let k = 0; k < 16; k++) { const flat = [0, 1, 2, 3].map((i) => !!(k & (1 << i))); const p = flat.reduce((a, f) => a * (f ? FLAT : 1 - FLAT), 1); const v = castOf(flat, back); out[v] = (out[v] ?? 0) + p; }
  return out;
}
const ODDS = { on: odds(true), off: odds(false) };

export interface Man { at: number; /** 지나온 자리 (지금 자리까지). 빽도로 되돌아갈 때 쓴다 */ trail: number[] }
export const newMan = (): Man => ({ at: HOME, trail: [] });

function nextOf(at: number, first: boolean, from: number): number {
  if (at === HOME) return 1;
  if (first && at === 5) return 21; // 모서리와 방에 딱 서면 지름길로
  if (first && at === 10) return 26;
  if (at === 22 || at === 27) return MID;
  if (at === MID) return first || from === 27 ? 28 : 24;
  if (at === 25) return 15;
  if (at === 29 || at === 19) return GOAL;
  if (at === GOAL) return OUT;
  return at + 1;
}
const PREV: Record<number, number> = { 1: GOAL, 15: 14, 20: 19, 21: 5, 26: 10, 23: 22, 28: MID };
/** 말 하나를 v 만큼 옮긴 길. 빽도는 지나온 길로 한 칸. 집에 있는 말은 빽도로 못 움직인다 */
export function walk(m: Man, v: Cast): { path: number[]; man: Man } | null {
  if (m.at === OUT) return null;
  if (v === -1) {
    if (m.at === HOME) return null;
    const t = m.trail.slice(0, -1); const to = t.length ? t[t.length - 1] : PREV[m.at] ?? m.at - 1;
    return { path: [to], man: { at: to, trail: t.length ? t : [to] } };
  }
  const path: number[] = []; let at = m.at; let from = m.trail[m.trail.length - 2] ?? 0;
  for (let i = 0; i < v && at !== OUT; i++) { const to = nextOf(at, i === 0, from); from = at; at = to; path.push(at); }
  return { path, man: { at, trail: at === OUT ? [] : [...m.trail, ...path] } };
}

/** 편마다의 말들 */
export type Men = Man[][];
export interface Move { /** 쓸 결과 (got 의 몇 번째) */ i: number; v: Cast; /** 움직일 말들 (업힌 말도 같이) */ men: number[]; path: number[]; to: number }

/** 이 편이 할 수 있는 것 모두. 같은 자리의 말은 한 덩이, 집에 있는 말은 하나만, 같은 결과는 한 번만 */
export function movesOf(men: Men, side: number, got: readonly Cast[]): Move[] {
  const out: Move[] = []; const seen = new Set<number>();
  got.forEach((v, i) => {
    if (seen.has(v)) return; seen.add(v); const spots = new Set<number>();
    men[side].forEach((m, k) => { if (m.at === OUT || spots.has(m.at)) return; spots.add(m.at); const w = walk(m, v); if (w) out.push({ i, v, men: m.at === HOME ? [k] : men[side].flatMap((x, j) => (x.at === m.at ? [j] : [])), path: w.path, to: w.man.at }); });
  });
  return out;
}
export interface Moved { men: Men; /** 잡은 말: [편, 말] */ caught: [number, number][]; /** 새로 업었나 */ stacked: boolean; /** 난 말 수 */ out: number }
/** hit 이 false 면 (상대 방해 끔) 남의 말을 잡지 않고 한 자리에 같이 선다 */
export function doMove(men: Men, side: number, mv: Move, hit = true): Moved {
  const w = walk(men[side][mv.men[0]], mv.v)!; const to = w.man.at; const caught: [number, number][] = [];
  const next = men.map((list, s) => list.map((m, k): Man => {
    if (s === side) return mv.men.includes(k) || (to !== OUT && m.at === to) ? { at: to, trail: [...w.man.trail] } : m;
    if (hit && to !== OUT && m.at === to) { caught.push([s, k]); return newMan(); } return m;
  }));
  return { men: next, caught, stacked: to !== OUT && men[side].some((m, k) => m.at === to && !mv.men.includes(k)), out: to === OUT ? mv.men.length : 0 };
}
export const isWon = (men: Men, side: number) => men[side].every((m) => m.at === OUT);
export const outCount = (men: Men, side: number) => men[side].filter((m) => m.at === OUT).length;

// ── NPC: 판에 보이는 것만 본다 (다음에 뭐가 나올지는 모른다) ──
/** 나기까지 남은 칸 (모서리와 방에 섰을 때의 지름길까지 어림) */
const LEFT: Record<number, number> = { 0: 17, 1: 16, 2: 15, 3: 14, 4: 13, 5: 8.5, 6: 13, 7: 12, 8: 11, 9: 10.5, 10: 7, 20: 1, 21: 8, 22: 7, 23: 4, 24: 8, 25: 7, 26: 6, 27: 5, 28: 3, 29: 2, 99: 0 };
for (let i = 11; i < 20; i++) LEFT[i] = 21 - i;
export const leftOf = (at: number) => LEFT[at] ?? 0;
/** 다른 편이 다음 한 번에 이 자리를 밟을 확률 */
function risk(men: Men, side: number, at: number, back: boolean): number {
  const P = back ? ODDS.on : ODDS.off; let safe = 1;
  men.forEach((list, s) => {
    if (s === side) return; const hits = new Set<number>(); const spots = new Set<number>();
    for (const m of list) { if (m.at === OUT || spots.has(m.at)) continue; spots.add(m.at); for (const v of [-1, 1, 2, 3, 4, 5] as Cast[]) if (walk(m, v)?.man.at === at) hits.add(v); }
    safe *= 1 - [...hits].reduce((a, v) => a + (P[v] ?? 0), 0);
  });
  return 1 - safe;
}
/** 판이 이 편에게 얼마나 좋은가 */
export function value(men: Men, side: number, back: boolean, care: number): number {
  let v = 0;
  men.forEach((list, s) => { const sum = list.reduce((a, m) => a + leftOf(HOME) - leftOf(m.at) + (m.at === OUT ? 3 : 0), 0); v += s === side ? sum : (-sum * 0.55) / Math.max(1, men.length - 1); });
  if (care > 0) { const spots = new Map<number, number>(); for (const m of men[side]) if (m.at !== OUT && m.at !== HOME) spots.set(m.at, (spots.get(m.at) ?? 0) + 1); for (const [at, n] of spots) v += (n - 1) * 1.1 - risk(men, side, at, back) * n * (leftOf(HOME) - leftOf(at) + 3) * care; }
  return v;
}
/** 고르기. 쉬움은 자주 아무거나, 보통은 눈앞만, 어려움은 남은 결과의 순서와 잡힐 위험까지 본다 */
export function npcMove(men: Men, side: number, got: readonly Cast[], level: NpcLevel, back: boolean, again: boolean, rng0: number, hit = true): { move: Move | null; rng: number } {
  const list = movesOf(men, side, got); let rng = rng0; const next = () => { const r = rngNext(rng); rng = r.state; return r.value; };
  if (!list.length) return { move: null, rng };
  if (level === 'easy' && next() < 0.55) return { move: list[Math.floor(next() * list.length)], rng };
  const care = !hit ? 0 : level === 'hard' ? 0.85 : level === 'normal' ? 0.25 : 0; const bonus = again ? 4 : 0;
  const look = (m: Men, left: readonly Cast[], deep: number): number => {
    const opts = deep > 0 ? movesOf(m, side, left) : []; if (!opts.length) return value(m, side, back, care);
    return Math.max(...opts.map((o) => { const r = doMove(m, side, o, hit); return (r.caught.length ? bonus : 0) + look(r.men, left.filter((_, k) => k !== o.i), deep - 1); }));
  };
  let best = list[0]; let top = -Infinity;
  for (const o of list) { const r = doMove(men, side, o, hit); const rest = got.filter((_, k) => k !== o.i); const s = (r.caught.length ? bonus : 0) + (level === 'hard' ? look(r.men, rest, Math.min(3, rest.length)) : value(r.men, side, back, care)) + next() * (level === 'hard' ? 0.05 : level === 'normal' ? 1.5 : 2); if (s > top) { top = s; best = o; } }
  return { move: best, rng };
}
