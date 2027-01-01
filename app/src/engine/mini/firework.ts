// 🎆 새해 불꽃놀이 (오빠가 고름 2026-12-31): 대포를 꾹 눌러 쏘아 올리고, 제일 높은 순간에 하늘을 톡 눌러 터뜨린다.
// 같은 색을 이어 터뜨리면 불꽃이 점점 커지고, 큰 불꽃은 떠다니는 소원 등불까지 밝힌다. 50초 점수 내기, 마지막 10초는 「마무리 불꽃」.
// 모두 같은 하늘(등불 · 불꽃 차례)을 각자 화면에서 한다. 판이 끝나면 모두의 불꽃이 한 하늘에 터진다 (화면 ui/mini/FireShow.tsx, 결과 숫자 하나로 그린다).
// 자리는 너비 100 · 높이 150 칸, 위가 0. 날아가는 길은 시각만 알면 나오는 식이라 어느 폰에서나 같다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { boardOf } from './boards';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, type Span } from './span';

export const FW_W = 100;
export const FW_H = 150;
export const FW_MS = 50_000;
/** 마지막 이만큼은 「마무리 불꽃」: 대포가 빨리 차고 바로바로 새 불꽃이 얹힌다 */
export const HOT_MS = 10_000;
export const TUBES = [17, 50, 83];
/** 대포 주둥이 · 가장 낮게 · 가장 높게 올라간 자리 */
export const MOUTH = 122;
export const LOW = 88;
export const HIGH = 20;
/** 무엇이든 이어 주는 무지개 불꽃 */
export const RAINBOW = 9;
/** 점수: 딱 · 좋아 · 조금 어긋남, 등불 · 금빛 등불 */
export const POINT = [5, 12, 20] as const;
export const LAMP = 15;
export const GOLD_LAMP = 40;
/** 이어 터뜨리기: 하나마다 반 배씩, 네 배까지 */
export const MULT_MAX = 4;
export const multOf = (chain: number) => Math.min(MULT_MAX, 1 + 0.5 * Math.max(0, chain - 1));
/** 불꽃의 반지름: 이을수록 커진다 */
export const R_MAX = 30;
export const sizeOf = (chain: number, grade: number) => (grade === 0 ? 6 : Math.min(R_MAX, 9 + 2.6 * chain + (grade === 2 ? 1.5 : 0)));

export interface FwPlan {
  /** 제일 높은 순간에서 이만큼 안이면 딱 · 좋아 · 터지기는 한다 (ms) */
  just: number; ok: number; reach: number;
  /** 올라가는 데 걸리는 시간: 가장 낮게 · 가장 높게 */
  rise: [number, number];
  /** 힘이 다 차는 데 걸리는 시간. 어려움은 다 차면 다시 줄어든다 */
  charge: number; swing: boolean;
  colors: number;
  /** 어긋나게 터뜨려도 이어지나 · 안 누르면 저절로 터지나 */
  kind: boolean;
}
const PLAN: Record<MiniLevel, FwPlan> = {
  easy: { just: 150, ok: 340, reach: 640, rise: [1_150, 1_750], charge: 900, swing: false, colors: 3, kind: true },
  normal: { just: 95, ok: 230, reach: 560, rise: [950, 1_500], charge: 750, swing: false, colors: 4, kind: false },
  hard: { just: 62, ok: 160, reach: 480, rise: [780, 1_250], charge: 620, swing: true, colors: 5, kind: false },
};
export const fwPlan = (lv: MiniLevel) => PLAN[lv];
/** 새 불꽃이 얹히는 시간 */
export const LOAD_MS = 450;
export const LOAD_HOT_MS = 160;
/** 마무리 때 힘이 차는 빠르기 */
export const HOT_RATE = 2.2;

/** 소원 등불: at 부터 life 동안 떠다닌다 */
export interface Lamp { at: number; x: number; y: number; vx: number; life: number; gold: boolean }
export interface FwCourse {
  board: number;
  /** 얹히는 차례대로의 색 */
  shells: number[];
  lamps: Lamp[];
  /** 바닷가: 바람이 [부터, 세기] 로 바뀐다 (다른 판은 비어 있다) */
  winds: [number, number][];
  /** 이번 판의 길이 */
  ms: number;
}
/** 불꽃 차례: 앞의 색이 또 나오기 쉽다 (이어 갈 수 있게). 「놀이공원」은 같은 색이 줄줄이 */
const SHELLS = 700;
/** 이보다 길면 긴 판: 1분마다 하늘이 바뀌고, 1분이 끝날 때마다 잠깐씩 「마무리 불꽃」이 온다 */
const LONG_MS = 75_000;
const skyAt = (home: number, t: number) => (t < 60_000 ? home : (home + Math.floor(t / 60_000)) % 4);
export function makeFirework(seed: number, lv: MiniLevel, sp: Span = PLAIN): FwCourse {
  const ms = sp.ms || FW_MS; const total = manyFor(SHELLS, FW_MS, sp);
  const p = picker(seed); const home = boardOf('firework', seed); const board = home; const n = PLAN[lv].colors; const shells: number[] = [];
  let was = -1;
  while (shells.length < total) { const c = board !== 3 && was >= 0 && p.chance(0.3) ? was : p.int(0, n - 1); was = c; const row = board === 3 ? p.int(4, 7) : 1; for (let i = 0; i < row; i++) shells.push(p.chance(board === 3 ? 0.06 : 0.1) ? RAINBOW : p.chance(board === 3 ? 0.12 : 0) ? p.int(0, n - 1) : c); }
  const lamps: Lamp[] = []; let t = 1_200;
  while (t < ms - 2_500) {
    // 긴 판: 1분마다 하늘 모양이 바뀐다 (등불이 줄지어 오기도, 하나씩 오기도)
    const board = skyAt(home, t);
    const y = p.num(HIGH + 4, LOW - 6); const vx = p.num(-1.3, 1.3);
    if (board === 2) { const x = p.num(18, 58); for (let i = 0; i < 4; i++) lamps.push({ at: t + i * 120, x: x + i * 8, y: y + Math.sin(i * 1.4) * 4, vx: vx * 0.6, life: 8_500, gold: i === 3 && p.chance(0.25) }); t += p.int(5_200, 6_400); }
    else { lamps.push({ at: t, x: p.num(12, 88), y, vx, life: p.int(7_500, 10_000), gold: p.chance(0.12) }); t += p.int(1_500, 2_600) * (board === 3 ? 1.5 : 1); }
  }
  const winds: [number, number][] = [];
  if (board === 1 || ms > LONG_MS) { let side = p.chance(0.5) ? 1 : -1; for (let at = 0; at < ms; at += p.int(6_000, 8_500)) { winds.push([at, skyAt(board, at) === 1 ? side * p.num(7, 17) : 0]); side = p.chance(0.75) ? -side : side; } }
  return { board, shells: shells.slice(0, total), lamps, winds, ms };
}
export function windAt(c: FwCourse, t: number): number { let v = 0; for (const [at, w] of c.winds) if (at <= t) v = w; return v; }
export const lampAt = (l: Lamp, t: number) => { const s = (t - l.at) / 1000; return { x: l.x + l.vx * s, y: l.y - 0.7 * s + Math.sin(s * 1.3 + l.x) * 0.8 }; };
export const lampOn = (l: Lamp, t: number) => t >= l.at && t < l.at + l.life;

/** 날아가는 불꽃 하나. 꼭대기에 닿는 때는 t0 + T */
export interface Rocket { id: number; c: number; x0: number; lean: number; top: number; t0: number; T: number }
export interface Tube { /** 얹힌 색 (−1 이면 비었다) */ c: number; /** 새것이 얹히는 때 */ at: number; /** 누르기 시작한 때 (−1 이면 안 누름) */ held: number }
export interface FwRun {
  t: number; score: number; chain: number; best: number;
  /** 지금 이어 가는 색 (−1 이면 아무 색이나) */
  color: number; bestColor: number;
  just: number; bursts: number; lit: number;
  tubes: Tube[]; next: number; rockets: Rocket[]; ids: number;
  lamps: boolean[]; hot: boolean; twin: boolean;
}
export type FwEvent =
  | { type: 'launch'; r: Rocket; tube: number; p: number }
  | { type: 'burst'; x: number; y: number; c: number; grade: 0 | 1 | 2; off: number; chain: number; gain: number; size: number; broke: number }
  | { type: 'lamp'; i: number; x: number; y: number; gold: boolean; gain: number }
  | { type: 'fizz'; x: number; y: number; c: number; broke: number }
  | { type: 'load'; tube: number } | { type: 'hot' };

/** twin: 돌발 규칙 「쌍둥이 불꽃」 */
export function startFirework(c: FwCourse, twin = false): FwRun {
  return { t: 0, score: 0, chain: 0, best: 0, color: -1, bestColor: 0, just: 0, bursts: 0, lit: 0, tubes: TUBES.map((_, i) => ({ c: c.shells[i], at: 0, held: -1 })), next: TUBES.length, rockets: [], ids: 0, lamps: c.lamps.map(() => false), hot: false, twin };
}
export const isHot = (t: number, ms = FW_MS) => t >= ms - HOT_MS || (ms > LONG_MS && t % 60_000 >= 60_000 - HOT_MS * 0.8);
/** 이만큼 눌렀을 때의 힘 0 ~ 1 */
export function powerOf(lv: MiniLevel, ms: number, t: number, all = FW_MS): number {
  const { charge, swing } = PLAN[lv]; const u = (Math.max(0, ms) / charge) * (isHot(t, all) ? HOT_RATE : 1); if (!swing || u <= 1) return Math.min(1, u);
  const m = (u - 1) % 2; return m < 1 ? 1 - m * 0.7 : 0.3 + (m - 1) * 0.7;
}
export const topOf = (p: number) => LOW + (HIGH - LOW) * p;
export const riseOf = (lv: MiniLevel, p: number) => PLAN[lv].rise[0] + (PLAN[lv].rise[1] - PLAN[lv].rise[0]) * p;
export function rocketAt(r: Rocket, t: number): { x: number; y: number; u: number } {
  const u = Math.max(0, (t - r.t0) / r.T); return { x: r.x0 + r.lean * u, y: r.top + (MOUTH - r.top) * (1 - u) ** 2, u };
}
/** 꼭대기에서 얼마나 떨어졌나 (ms, 빠르면 −) */
export const offOf = (r: Rocket, t: number) => t - (r.t0 + r.T);

/** 대포를 누른다. 비었으면 false */
export function press(run: FwRun, tube: number, t: number): boolean { const q = run.tubes[tube]; if (!q || q.c < 0 || q.held >= 0) return false; q.held = t; return true; }
/** 손을 떼면 날아간다 */
export function release(c: FwCourse, run: FwRun, tube: number, t: number, lv: MiniLevel): FwEvent[] {
  const q = run.tubes[tube]; if (!q || q.held < 0) return [];
  const p = powerOf(lv, t - q.held, t, c.ms); const lean = windAt(c, t); const shot = (dx: number, late: number, up: number): Rocket => { const w = Math.min(1, Math.max(0, p + up)); return { id: run.ids++, c: q.c, x0: TUBES[tube], lean: lean * (0.5 + 0.5 * w) + dx, top: topOf(w), t0: t, T: riseOf(lv, w) + late }; };
  const list = run.twin ? [shot(-8, 0, 0), shot(8, 330, 0.12)] : [shot(0, 0, 0)]; run.rockets.push(...list);
  q.c = -1; q.held = -1; q.at = t + (isHot(t, c.ms) ? LOAD_HOT_MS : LOAD_MS);
  return list.map((r) => ({ type: 'launch', r, tube, p }));
}
/** 하늘을 누르면 꼭대기에 가장 가까운 것이 터진다. 아직 이르면 null */
export function aimed(run: FwRun, t: number, lv: MiniLevel): Rocket | null {
  let best: Rocket | null = null; for (const r of run.rockets) if (offOf(r, t) >= -PLAN[lv].reach && (!best || Math.abs(offOf(r, t)) < Math.abs(offOf(best, t)))) best = r; return best;
}
export function tap(c: FwCourse, run: FwRun, t: number, lv: MiniLevel): FwEvent[] { const r = aimed(run, t, lv); return r ? pop(c, run, r, t, lv) : []; }

function pop(c: FwCourse, run: FwRun, r: Rocket, t: number, lv: MiniLevel): FwEvent[] {
  const plan = PLAN[lv]; const off = Math.round(offOf(r, t)); const far = Math.abs(off); const grade: 0 | 1 | 2 = far <= plan.just ? 2 : far <= plan.ok ? 1 : 0; const at = rocketAt(r, t); run.rockets = run.rockets.filter((x) => x !== r);
  const same = run.color < 0 || r.c === RAINBOW || r.c === run.color; const was = run.chain;
  // 어긋나면 이어지기가 끊긴다. 쉬움은 같은 색이면 안 끊긴다 (늘지도 않는다)
  if (grade > 0) { run.chain = same ? run.chain + 1 : 1; run.color = r.c === RAINBOW ? run.color : r.c; } else if (!(plan.kind && same)) { run.chain = 0; run.color = -1; }
  const broke = run.chain <= 1 && was >= 3 ? was : 0; const chain = Math.max(1, run.chain); if (run.chain > run.best) { run.best = run.chain; run.bestColor = run.color >= 0 ? run.color : r.c === RAINBOW ? RAINBOW : r.c; }
  const up = (LOW - r.top) / (LOW - HIGH); const gain = Math.round(POINT[grade] * (0.7 + 0.6 * up) * (grade > 0 ? multOf(chain) : 1)); const size = sizeOf(chain, grade);
  run.score += gain; run.bursts++; if (grade === 2) run.just++;
  const out: FwEvent[] = [{ type: 'burst', x: at.x, y: at.y, c: r.c, grade, off, chain: run.chain, gain, size, broke }];
  c.lamps.forEach((l, i) => { if (run.lamps[i] || !lampOn(l, t)) return; const m = lampAt(l, t); if (Math.hypot(m.x - at.x, m.y - at.y) > size + 3) return; run.lamps[i] = true; run.lit++; const g = l.gold ? GOLD_LAMP : LAMP; run.score += g; out.push({ type: 'lamp', i, x: m.x, y: m.y, gold: l.gold, gain: g }); });
  return out;
}
/** 시각 t 까지: 새 불꽃을 얹고, 안 터뜨린 것은 떨어진다 */
export function stepFirework(c: FwCourse, run: FwRun, t: number, lv: MiniLevel): FwEvent[] {
  const out: FwEvent[] = []; run.t = t; if (run.hot !== isHot(t, c.ms)) { run.hot = !run.hot; if (run.hot) out.push({ type: 'hot' }); }
  run.tubes.forEach((q, i) => { if (q.c < 0 && t >= q.at) { q.c = c.shells[run.next++ % c.shells.length]; out.push({ type: 'load', tube: i }); } });
  for (const r of [...run.rockets]) if (offOf(r, t) > PLAN[lv].reach) {
    if (PLAN[lv].kind) { out.push(...pop(c, run, r, r.t0 + r.T + PLAN[lv].reach, lv)); continue; }
    const at = rocketAt(r, t); run.rockets = run.rockets.filter((x) => x !== r); const broke = run.chain >= 3 ? run.chain : 0; run.chain = 0; run.color = -1; out.push({ type: 'fizz', x: at.x, y: at.y, c: r.c, broke });
  }
  return out;
}
/** 늦게 들어왔거나 화면이 오래 멈췄으면: 날던 것을 비우고 지금부터 */
export function skipFirework(run: FwRun, t: number): void { run.t = t; run.rockets = []; run.tubes.forEach((q) => { q.held = -1; }); run.chain = 0; run.color = -1; }

// ── 결과 숫자 = 점수 × 1000 + 가장 길게 이은 수 × 10 + 그때의 색 ──
export const fwPack = (score: number, best: number, color: number) => score * 1000 + Math.min(99, best) * 10 + Math.max(0, Math.min(9, color));
export const fwOpen = (v: number) => ({ score: Math.floor(v / 1000), best: Math.floor((v % 1000) / 10), color: v % 10 });
/** 지난 시간 동안 낼 수 있는 가장 큰 점수 (넉넉히): 대포 하나가 0.3초에 하나, 쌍둥이까지 */
export function fwMax(c: FwCourse, passed: number): number { return Math.ceil(Math.max(0, passed) / 300) * TUBES.length * 2 * Math.round(POINT[2] * 1.3 * MULT_MAX) + c.lamps.filter((l) => l.at <= passed).reduce((a, l) => a + (l.gold ? GOLD_LAMP : LAMP), 0); }

// ── NPC: 진짜로 쏘고 터뜨린다 (사람처럼 손이 떨리고, 한 번에 하나씩 본다) ──
export interface FwHand { /** 누르는 때의 흔들림 (ms) */ sd: number; /** 한 가지를 하고 다음까지 */ gap: number; /** 같은 색을 고를 확률 */ eye: number; /** 한꺼번에 몇 개까지 */ juggle: number; /** 등불을 노릴 확률 */ aim: number; /** 깜빡하고 놓칠 확률 */ slip: number }
export const FW_HANDS: Record<NpcLevel, FwHand> = {
  easy: { sd: 150, gap: 620, eye: 0.45, juggle: 1, aim: 0.25, slip: 0.1 },
  normal: { sd: 92, gap: 380, eye: 0.72, juggle: 2, aim: 0.45, slip: 0.05 },
  hard: { sd: 60, gap: 235, eye: 0.93, juggle: 3, aim: 0.7, slip: 0.02 },
};
const STEP_MS = 40;
export function playFirework(c: FwCourse, lv: MiniLevel, hand: FwHand, p: Pick, twin = false): FwRun {
  const run = startFirework(c, twin); const plan = PLAN[lv]; const when = new Map<number, number>(); let free = 350; let hold: { tube: number; until: number } | null = null;
  const shake = () => (p.num(-1, 1) + p.num(-1, 1) + p.num(-1, 1)) * hand.sd;
  for (let t = 0; t <= c.ms; t += STEP_MS) {
    stepFirework(c, run, t, lv);
    for (const r of run.rockets) if (!when.has(r.id)) when.set(r.id, p.chance(hand.slip) ? 9e9 : r.t0 + r.T + shake());
    if (t < free) { if (hold && t >= hold.until) { release(c, run, hold.tube, t, lv); hold = null; } continue; }
    const due = run.rockets.find((r) => when.get(r.id)! <= t && offOf(r, t) >= -plan.reach);
    if (due) { tap(c, run, Math.max(t - STEP_MS, when.get(due.id)!), lv); // 누르는 때는 박자와 상관없이
      free = t + hand.gap * 0.4; continue; }
    if (hold) { if (t >= hold.until) { release(c, run, hold.tube, t, lv); hold = null; free = t + hand.gap * 0.4; } continue; }
    // 곧 터뜨릴 것이 있으면 손을 놓고 기다린다
    if (run.rockets.length >= hand.juggle * (twin ? 2 : 1) || run.rockets.some((r) => when.get(r.id)! - t < hand.gap)) continue;
    const ready = run.tubes.map((q, i) => ({ ...q, i })).filter((q) => q.c >= 0); if (!ready.length) continue;
    const good = ready.filter((q) => run.color < 0 || q.c === run.color || q.c === RAINBOW); const from = good.length && p.chance(hand.eye) ? good : ready; let q = p.of(from); let to = p.num(0.55, 1);
    if (p.chance(hand.aim)) { const live = c.lamps.map((l, i) => ({ l, i })).filter(({ l, i }) => !run.lamps[i] && lampOn(l, t + 1_800)).map(({ l }) => lampAt(l, t + 1_800)); let best = 9e9; for (const m of live) for (const k of from) { const d = Math.abs(m.x - TUBES[k.i] - windAt(c, t)); if (d < best) { best = d; q = k; to = Math.max(0.1, Math.min(1, (LOW - m.y) / (LOW - HIGH))); } } }
    press(run, q.i, t); hold = { tube: q.i, until: t + (Math.min(1, Math.max(0.08, to + p.num(-0.1, 0.1))) * plan.charge) / (isHot(t, c.ms) ? HOT_RATE : 1) };
  }
  return run;
}
export const fwNpc = (c: FwCourse, n: NpcLevel, lv: MiniLevel, p: Pick, twin = false): number => { const r = playFirework(c, lv, FW_HANDS[n], p, twin); return fwPack(r.score, r.best, r.bestColor); };
