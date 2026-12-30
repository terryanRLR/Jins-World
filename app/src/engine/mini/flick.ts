// ⚫ 알까기 (오빠가 고름 2026-12-23): 둥근 판 위의 내 알을 튕겨 남의 알을 밀어 떨어뜨린다. 모두 몰래 겨누고 한꺼번에 튕긴다.
// 차례마다 고르는 것: 알 하나 + 방향 + 힘 + 무쇠알(한 번만). 펼칠 때까지 심판만 안다 (MiniState.votes).
// 심판이 여기서 한 번만 셈하고 「구른 길」을 짧은 글자로 적는다. 폰은 그대로 틀기만 해서 모두 똑같이 부딪히고 떨어진다.
// 판이 둥근 까닭: 네모 판은 모서리에 앉은 사람이 불리하다. 둥글면 둘이든 여덟이든 모두 가장자리에서 똑같이 멀다.
// 셈은 더하기 · 곱하기 · 나누기 · 제곱근만 쓴다 (폰마다 조금 다를 수 있는 Math.sin 같은 것은 안 쓴다).
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { r2, type Pick as Dice } from './pick';

/** 판 가운데가 (0, 0). 알 하나 */
export interface Stone { by: string; n: number; x: number; y: number }
export interface FlickState {
  /** 튕기기 전의 알들: "자리:번호:x:y" */
  stones: string[];
  /** 다 구른 뒤에 남은 알들 (펼칠 때만) */
  after: string[];
  /** 판 반지름 · 이번 차례가 끝나면 줄어들 반지름 */
  rad: number;
  cut: number;
  /** 구른 길 조각: "알 순서:언제(ms):x:y:vx:vy". 부딪힐 때마다 새 조각 */
  rolls: string[];
  /** 떨어진 알: "알 순서:언제(ms)" */
  drops: string[];
  /** 부딪힌 때와 세기: "언제:x:y:세기" (소리와 불똥) */
  taps: string[];
  /** 무쇠알을 벌써 쓴 사람 */
  iron: Record<string, boolean>;
  /** 판에 있는 것: "x:y:크기:종류" (pegOf). 판이 작아지면 치운다 (울타리는 남는다) */
  pegs: string[];
  /** 미끄러지다 멈추는 정도. 0 이면 보통 (DRAG) */
  drag: number;
}
export const EMPTY_FLICK: FlickState = { stones: [], after: [], rad: 0, cut: 0, rolls: [], drops: [], taps: [], iron: {}, pegs: [], drag: 0 };
export const fixFlick = (b: Partial<FlickState> | undefined): Omit<FlickState, 'rad' | 'cut' | 'drag'> =>
  ({ stones: Object.values(b?.stones ?? []), after: Object.values(b?.after ?? []), rolls: Object.values(b?.rolls ?? []), drops: Object.values(b?.drops ?? []), taps: Object.values(b?.taps ?? []), iron: b?.iron ?? {}, pegs: Object.values(b?.pegs ?? []) });

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
/** 한 사람의 알 수. 사람이 많으면 적게 */
export const stonesFor = (lv: MiniLevel, n: number) => by(lv, [6, 5, 4, 4, 3, 3, 3], [5, 4, 4, 3, 3, 3, 2], [4, 4, 3, 3, 3, 2, 2])[Math.max(0, Math.min(6, n - 2))];
/** 겨누는 시간. 화면에는 이만큼 보이고, 심판은 늦게 오는 것을 조금 더 기다린다 (AIM_GRACE_MS) */
export const flickMs = (lv: MiniLevel) => by(lv, 20_000, 15_000, 12_000);
export const FLICK_TURNS = 11;
/** 이 차례가 끝날 때부터 판이 깎인다 */
export const cutTurn = (lv: MiniLevel) => by(lv, 5, 4, 3);
export const CUT = 5;
export const RAD = 50;
/** 알 반지름 */
export const SR = 4.6;
/** 가장 센 힘의 빠르기 · 미끄러지다 멈추는 정도 */
export const V_MAX = 118;
export const DRAG = 58;
export const BOUNCE = 0.93;
export const IRON = 2.6;
export const POW_LOW = 8;
/** 겨눈 방향은 반 도씩 (0 이 오른쪽, 아래로 돈다) */
export const HALF = 720;
/** 훈수꾼이 판을 두드린 자리에서 이만큼 안의 알이 밀려난다 */
export const KNOCK_R = 17;
export const KNOCK_V = 44;
/** 펼치기 시작해서 튕길 때까지 · 멈춘 뒤 판이 깎이기까지 · 마지막 */
export const READY_MS = 700;
export const CUT_MS = 900;
export const REST_MS = 1_700;

// 반 도씩의 사인 (곱하기와 더하기로만 만든다)
const SIN: number[] = [0]; const COS: number[] = [1];
for (let i = 1; i < HALF; i++) { SIN.push(SIN[i - 1] * 0.9999619230641713 + COS[i - 1] * 0.008726535498373935); COS.push(COS[i - 1] * 0.9999619230641713 - SIN[i - 1] * 0.008726535498373935); }
export const wayOf = (a: number) => ({ x: COS[((a % HALF) + HALF) % HALF], y: SIN[((a % HALF) + HALF) % HALF] });
/** 방향 (x, y) 에 가장 가까운 반 도 */
export const angleOf = (x: number, y: number) => ((Math.round((Math.atan2(y, x) * 360) / Math.PI) % HALF) + HALF) % HALF;

export const stoneText = (P: string[], s: Stone) => [P.indexOf(s.by), s.n, r2(s.x), r2(s.y)].join(':');
export function stonesOf(P: string[], list: string[]): Stone[] { return list.map((t) => { const [i, n, x, y] = t.split(':').map(Number); return { by: P[i] ?? '', n, x, y }; }); }

// ── 고른 것 ──
export interface Flick { n: number; a: number; pow: number; iron: boolean }
export const flickText = (f: Flick) => `${f.n}:${f.a}:${f.pow}:${f.iron ? 1 : 0}`;
export function readFlick(v: string | undefined): Flick | null {
  const m = /^(\d):(\d{1,3}):(\d{1,3}):([01])$/.exec(v ?? ''); if (!m) return null;
  const f = { n: Number(m[1]), a: Number(m[2]), pow: Number(m[3]), iron: m[4] === '1' }; return f.a < HALF && f.pow >= POW_LOW && f.pow <= 100 ? f : null;
}
export const knockText = (x: number, y: number) => `k:${Math.round(x)}:${Math.round(y)}`;
export function readKnock(v: string | undefined, rad: number): { x: number; y: number } | null {
  const m = /^k:(-?\d{1,2}):(-?\d{1,2})$/.exec(v ?? ''); if (!m) return null; const x = Number(m[1]); const y = Number(m[2]); return x * x + y * y <= (rad + 1) * (rad + 1) ? { x, y } : null;
}

// ── 판 (boards.ts 의 flick 순서) ── 모두 사람 수만큼 돌려도 같은 모양이라 어느 자리에 앉아도 똑같다
export const FLICK = { wood: 0, hole: 1, shroom: 2, ice: 3, pins: 4, fence: 5 } as const;
/** h 구멍(가운데가 넘어가면 떨어진다) · m 버섯(더 세게 튕긴다) · p 말뚝 · f 울타리(x, y 는 방향, r 은 벌어진 각의 코사인) */
export interface Peg { x: number; y: number; r: number; k: 'h' | 'm' | 'p' | 'f' }
export const pegOf = (t: string): Peg => { const a = t.split(':'); return { x: Number(a[0]), y: Number(a[1]), r: Number(a[2]), k: a[3] as Peg['k'] }; };
export const HOLE_R = 10;
export const SHROOM_R = 7.5;
export const ICE_DRAG = 27;
/** 판이 이보다 작아지면 구멍 · 버섯 · 말뚝을 치운다 */
export const TINY = 30;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
function pegsFor(map: number, n: number, spin: number): string[] {
  const ring = (count: number, off: number, dist: number, size: number, k: Peg['k']) => Array.from({ length: count }, (_, i) => { const w = wayOf(spin + Math.round((i * HALF) / count + off)); return `${r3(w.x * dist)}:${r3(w.y * dist)}:${size}:${k}`; });
  if (map === FLICK.hole) return [`0:0:${HOLE_R}:h`]; if (map === FLICK.shroom) return [`0:0:${SHROOM_R}:m`];
  // 말뚝은 사람과 사람 사이에, 울타리는 사람 등 뒤에
  if (map === FLICK.pins) { const c = n <= 2 ? n * 2 : n; return ring(c, HALF / c / 2, 20, n >= 6 ? 2.4 : 3, 'p'); }
  if (map === FLICK.fence) return ring(n, 0, 1, r3(wayOf(Math.round((HALF / 2 / n) * 0.47)).x), 'f');
  return [];
}

type Board = FlickState & { turn: number; hp: Record<string, number>; out: Record<string, number>; tired: Record<string, boolean>; soak: Record<string, number>; moves: Record<string, string>; len: number };
export function flickOk(b: Board, P: string[], seat: string, v: string): string | null {
  if (b.out[seat] !== undefined) return b.tired[seat] ? '훈수꾼은 한 번 쉬어요' : readKnock(v, b.rad) ? null : '판 위를 두드려요';
  const f = readFlick(v); if (!f) return '다시 겨눠 주세요';
  if (!stonesOf(P, b.stones).some((s) => s.by === seat && s.n === f.n)) return '그 알은 이제 없어요';
  return f.iron && b.iron[seat] ? '무쇠알은 한 번만 써요' : null;
}

/** 알을 놓는다: 사람마다 가장자리에서 똑같이 먼 자리에 둥글게 */
export function flickStart(P: string[], lv: MiniLevel, p: Dice, map = 0): FlickState & Pick<Board, 'hp'> {
  const n = P.length; const m = stonesFor(lv, n); const spin = p.int(0, HALF - 1); const order = p.shuffle(P); const stones: Stone[] = [];
  order.forEach((x, i) => {
    const w = wayOf(spin + Math.round((i * HALF) / n)); const put = (k: number, r: number, side: number) => stones.push({ by: x, n: k, x: r2(w.x * r - w.y * side), y: r2(w.y * r + w.x * side) });
    // 자리가 좁으면 한 알은 안쪽으로 (세모꼴)
    if (n >= 7 && m === 3) { put(0, 36, -6); put(1, 23, 0); put(2, 36, 6); } else for (let k = 0; k < m; k++) put(k, m >= 5 ? 33 : 35, (k - (m - 1) / 2) * (m >= 5 ? 11.5 : 12));
  });
  // 순서가 자리를 알려 주지 않게 앉은 차례로 적는다
  stones.sort((a, b) => P.indexOf(a.by) - P.indexOf(b.by) || a.n - b.n);
  return { ...EMPTY_FLICK, pegs: pegsFor(map, n, spin), drag: map === FLICK.ice ? ICE_DRAG : 0, rad: RAD, cut: RAD, stones: stones.map((s) => stoneText(P, s)), hp: Object.fromEntries(P.map((x) => [x, m])) };
}
/** 울타리는 5번째부터 모두 똑같이 짧아지다가 9번째에 없어진다 (여럿이 하면 안 끝나서) */
function fewer(pegs: string[], turn: number): string[] {
  if (turn < 5) return pegs; return pegs.flatMap((t) => { const q = pegOf(t); if (q.k !== 'f') return [t]; return turn >= 9 ? [] : [`${q.x}:${q.y}:${r3(Math.cos(Math.acos(Math.min(1, q.r)) * 0.68))}:f`]; });
}
export function flickTurn<B extends Board>(b: B, lv: MiniLevel): B {
  const turn = b.turn + 1; const rad = b.turn ? b.cut : b.rad; const stones = b.turn ? b.after : b.stones;
  return { ...b, turn, rad, pegs: fewer(rad < TINY ? b.pegs.filter((t) => t.endsWith(':f')) : b.pegs, turn), cut: turn >= cutTurn(lv) ? rad - CUT : rad, stones, after: [], rolls: [], drops: [], taps: [], moves: {}, fx: {}, len: 0 };
}

// ── 구르는 길 ── 부딪히기 전까지는 곧게 가며 고르게 느려진다: 시각을 넣으면 자리가 바로 나온다
export interface Roll { i: number; t0: number; x: number; y: number; vx: number; vy: number }
export const rollText = (r: Roll) => [r.i, r.t0, r.x, r.y, r.vx, r.vy].join(':');
export function rollOf(s: string): Roll { const [i, t0, x, y, vx, vy] = s.split(':').map(Number); return { i, t0, x, y, vx, vy }; }
export function rollAt(r: Omit<Roll, 'i'>, ms: number, drag = DRAG): { x: number; y: number; v: number } {
  const v = Math.sqrt(r.vx * r.vx + r.vy * r.vy); if (v < 1e-6) return { x: r.x, y: r.y, v: 0 };
  if (ms - r.t0 >= (v / drag) * 1000) { const d = v / (2 * drag); return { x: r.x + r.vx * d, y: r.y + r.vy * d, v: 0 }; } // 다 섰다 (아주 조금 남은 빠르기 때문에 9초를 다 기다리지 않게)
  const t = Math.min(Math.max(0, ms - r.t0) / 1000, v / drag); const d = (v * t - 0.5 * drag * t * t) / v; return { x: r.x + r.vx * d, y: r.y + r.vy * d, v: Math.max(0, v - drag * t) };
}
const speedOf = (pow: number) => (V_MAX * pow) / 100;
/** 힘 pow 로 튕기면 아무것도 안 맞을 때 가는 거리 */
export const reachOf = (pow: number, drag = DRAG) => { const v = speedOf(pow); return (v * v) / (2 * drag); };

const STEP = 4;
/** 한꺼번에 튕긴다. 심판만 부른다 */
export function flickShow<B extends Board>(b: B, P: string[], votes: Record<string, string>, p: Dice, together: (hp: Record<string, number>, out: Record<string, number>) => void): B {
  const S = stonesOf(P, b.stones); const drag = b.drag || DRAG; const pegs = b.pegs.map(pegOf); const holes = pegs.filter((q) => q.k === 'h'); const posts = pegs.filter((q) => q.k === 'm' || q.k === 'p'); const walls = pegs.filter((q) => q.k === 'f'); const live = P.filter((x) => b.out[x] === undefined); const moves: Record<string, string> = {}; const iron = { ...b.iron }; const tired: Record<string, boolean> = {};
  const push = S.map(() => ({ x: 0, y: 0 })); const mass = S.map(() => 1);
  for (const x of P) {
    const v = votes[x]; if (v === undefined || flickOk(b, P, x, v) !== null) continue; moves[x] = v;
    if (b.out[x] !== undefined) { // 훈수꾼: 두드린 자리 가까이의 알이 바깥으로 밀린다
      const k = readKnock(v, b.rad)!; tired[x] = true;
      S.forEach((s, i) => { const dx = s.x - k.x; const dy = s.y - k.y; const d = Math.sqrt(dx * dx + dy * dy); if (d >= KNOCK_R) return; const f = KNOCK_V * (1 - d / KNOCK_R); const ux = d > 0.2 ? dx / d : 1; const uy = d > 0.2 ? dy / d : 0; push[i].x += ux * f; push[i].y += uy * f; });
      continue;
    }
    const f = readFlick(v)!; const i = S.findIndex((s) => s.by === x && s.n === f.n); const w = wayOf(f.a); push[i].x += w.x * speedOf(f.pow); push[i].y += w.y * speedOf(f.pow); if (f.iron) { iron[x] = true; mass[i] = IRON; }
  }
  const rolls: string[] = []; const drops: string[] = []; const taps: string[] = []; const now: Roll[] = S.map((s, i) => ({ i, t0: 0, x: s.x, y: s.y, vx: r2(push[i].x), vy: r2(push[i].y) })); const on = S.map(() => true); let last = 0;
  for (const r of now) if (r.vx || r.vy) rolls.push(rollText(r));
  /** 누가 밀었나: 남의 알을 떨어뜨린 사람을 가린다 */
  const cred = S.map((s) => s.by); const soak = { ...b.soak };
  const fall = (i: number, t: number) => { on[i] = false; drops.push(`${i}:${t}`); last = Math.max(last, t + 250); if (cred[i] && cred[i] !== S[i].by) soak[cred[i]] = (soak[cred[i]] ?? 0) + 1; };
  /** 지금 빠르기의 방향까지 */
  const going = (i: number, v: number) => { const r = now[i]; const w = Math.sqrt(r.vx * r.vx + r.vy * r.vy); const q = w > 1e-6 ? v / w : 0; return { x: r.vx * q, y: r.vy * q }; };
  /** 알 i 가 (nx, ny) 쪽을 보는 벽에 부딪혔다. e 만큼 되튄다 */
  const bounce = (i: number, t: number, p0: { x: number; y: number; v: number }, nx: number, ny: number, e: number, least: number, k: string): boolean => {
    const v = going(i, p0.v); const into = -(v.x * nx + v.y * ny); if (into <= 0.02) return false; const out = Math.min(V_MAX, Math.max(least, into * e)); const j = into + out;
    now[i] = { i, t0: t, x: r2(p0.x), y: r2(p0.y), vx: r2(v.x + j * nx), vy: r2(v.y + j * ny) }; rolls.push(rollText(now[i])); if (into > 3) taps.push(`${t}:${Math.round(p0.x - nx * SR)}:${Math.round(p0.y - ny * SR)}:${Math.round(into)}:${k}`); return true;
  };
  for (let t = 0; t <= 9_000; t += STEP) {
    const at = now.map((r) => rollAt(r, t, drag)); let moving = false;
    if (pegs.length) for (let i = 0; i < S.length; i++) if (on[i]) {
      const q = at[i]; const d2 = q.x * q.x + q.y * q.y;
      if (holes.some((h) => (q.x - h.x) * (q.x - h.x) + (q.y - h.y) * (q.y - h.y) < h.r * h.r)) { fall(i, t); continue; }
      if (q.v <= 0) continue;
      for (const o of posts) { const dx = q.x - o.x; const dy = q.y - o.y; const e2 = dx * dx + dy * dy; if (e2 >= (o.r + SR) * (o.r + SR) || e2 < 1e-9) continue; const d = Math.sqrt(e2); if (bounce(i, t, q, dx / d, dy / d, o.k === 'm' ? 1.35 : 0.82, o.k === 'm' ? 46 : 0, o.k)) at[i] = rollAt(now[i], t, drag); }
      if (walls.length && d2 > (b.rad - SR * 0.6) * (b.rad - SR * 0.6)) { const d = Math.sqrt(d2); if (walls.some((f) => (q.x * f.x + q.y * f.y) / d > f.r) && bounce(i, t, q, -q.x / d, -q.y / d, 0.72, 0, 'f')) at[i] = rollAt(now[i], t, drag); }
    }
    for (let i = 0; i < S.length; i++) if (on[i]) { if (at[i].x * at[i].x + at[i].y * at[i].y > b.rad * b.rad) { fall(i, t); continue; } if (at[i].v > 0) { moving = true; last = Math.max(last, t); } }
    if (!moving) break;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      if (!on[i] || !on[j] || (at[i].v === 0 && at[j].v === 0) || rolls.length > 240) continue;
      const dx = at[j].x - at[i].x; const dy = at[j].y - at[i].y; const d2 = dx * dx + dy * dy; if (d2 >= 4 * SR * SR || d2 < 1e-9) continue;
      const d = Math.sqrt(d2); const nx = dx / d; const ny = dy / d; const a = going(i, at[i].v); const c = going(j, at[j].v); const near = (a.x - c.x) * nx + (a.y - c.y) * ny; if (near <= 0.02) continue;
      const J = ((1 + BOUNCE) * near) / (1 / mass[i] + 1 / mass[j]);
      if (at[i].v >= at[j].v) cred[j] = cred[i]; else cred[i] = cred[j];
      now[i] = { i, t0: t, x: r2(at[i].x), y: r2(at[i].y), vx: r2(a.x - (J / mass[i]) * nx), vy: r2(a.y - (J / mass[i]) * ny) }; now[j] = { i: j, t0: t, x: r2(at[j].x), y: r2(at[j].y), vx: r2(c.x + (J / mass[j]) * nx), vy: r2(c.y + (J / mass[j]) * ny) };
      rolls.push(rollText(now[i]), rollText(now[j])); if (near > 3) taps.push(`${t}:${Math.round(at[i].x + nx * SR)}:${Math.round(at[i].y + ny * SR)}:${Math.round(near)}`); at[i] = rollAt(now[i], t, drag); at[j] = rollAt(now[j], t, drag);
    }
  }
  const end = now.map((r) => rollAt(r, 99_000, drag)); let stop = last;
  if (b.cut < b.rad) { stop = last + CUT_MS; S.forEach((_, i) => { if (on[i] && end[i].x * end[i].x + end[i].y * end[i].y > b.cut * b.cut) { on[i] = false; drops.push(`${i}:${stop}`); } }); }
  const hp = { ...b.hp }; const out = { ...b.out }; const fx: Record<string, number> = {}; const after: Stone[] = S.flatMap((s, i) => (on[i] ? [{ ...s, x: r2(end[i].x), y: r2(end[i].y) }] : []));
  for (const x of live) { hp[x] = after.filter((s) => s.by === x).length; if (hp[x] === 0) out[x] = b.turn; }
  together(hp, out);
  // 다 같이 떨어졌으면 마지막에 떨어진 알 하나씩을 판에 도로 올린다
  for (const x of live) if (hp[x] > 0 && !after.some((s) => s.by === x)) {
    const i = Number([...drops].reverse().find((d) => S[Number(d.split(':')[0])].by === x)!.split(':')[0]); const r = Math.max(SR * 2, Math.min(b.cut - 12, 30)); let a = p.int(0, HALF - 1);
    for (let k = 0; k < 40 && after.some((s) => { const w = wayOf(a); const dx = s.x - w.x * r; const dy = s.y - w.y * r; return dx * dx + dy * dy < 5 * SR * SR; }); k++) a += 47;
    const w = wayOf(a); after.push({ ...S[i], x: r2(w.x * r), y: r2(w.y * r) });
  }
  after.sort((a, c) => P.indexOf(a.by) - P.indexOf(c.by) || a.n - c.n);
  for (const x of live) if (hp[x] !== b.hp[x]) fx[x] = hp[x] - b.hp[x];
  return { ...b, step: 'show', moves, iron, tired, rolls, drops, taps, after: after.map((s) => stoneText(P, s)), hp, out, soak, fx, len: Math.round(READY_MS + stop + REST_MS) };
}

// ── NPC ── 공개된 것(알 자리 · 판 크기)만 보고, 난이도만큼 손이 떨린다. 남이 무엇을 겨눴는지는 모른다
const SHAKY: Record<NpcLevel, [number, number]> = { easy: [15, 16], normal: [6, 9], hard: [2, 4] };
export function flickNpc(b: Board, P: string[], seat: string, n: NpcLevel, p: Dice): string {
  const S = stonesOf(P, b.stones); const foes = S.filter((s) => s.by !== seat); const mine = S.filter((s) => s.by === seat); const len = (x: number, y: number) => Math.sqrt(x * x + y * y); const g = () => (p.num(-1, 1) + p.num(-1, 1) + p.num(-1, 1)) * 0.6;
  if (b.out[seat] !== undefined) {
    if (b.tired[seat] || !foes.length) return ''; // 가장자리에 가까운 알의 안쪽을 두드린다
    const edge = [...foes].sort((u, v) => len(v.x, v.y) - len(u.x, u.y)); const s = n === 'easy' ? p.of(foes) : p.of(edge.slice(0, 3)); const d = Math.max(1, len(s.x, s.y)); const k = Math.max(0, d - 6 + g() * (n === 'easy' ? 6 : 2)) / d; return knockText(s.x * k, s.y * k);
  }
  if (!mine.length) return ''; const drag = b.drag || DRAG;
  if (!foes.length) return flickText({ n: mine[0].n, a: 0, pow: POW_LOW, iron: false });
  type Shot = { s: Stone; a: number; pow: number; cost: number }; const list: Shot[] = [];
  for (const s of mine) for (const f of foes) {
    const dx = f.x - s.x; const dy = f.y - s.y; const d = len(dx, dy); const ux = dx / d; const uy = dy / d;
    const blocked = S.some((o) => { if (o === s || o === f) return false; const ox = o.x - s.x; const oy = o.y - s.y; const along = ox * ux + oy * uy; return along > 0 && along < d && Math.abs(ox * uy - oy * ux) < SR * 1.95; });
    // 맞은 알이 그 방향으로 가장자리까지 가야 할 거리
    const dot = f.x * ux + f.y * uy; const need = -dot + Math.sqrt(Math.max(0, dot * dot - (f.x * f.x + f.y * f.y) + b.rad * b.rad)) + 3; const hit = Math.sqrt(2 * drag * need) / ((1 + BOUNCE) / 2); const v = Math.sqrt(hit * hit + 2 * drag * Math.max(0, d - 2 * SR));
    const out = Math.max(0, len(s.x, s.y) - b.cut + 3); list.push({ s, a: angleOf(ux, uy), pow: Math.min(100, (v / V_MAX) * 100), cost: v / V_MAX + (blocked ? 1.2 : 0) + p.num(0, n === 'easy' ? 1.5 : n === 'normal' ? 0.5 : 0.15) - (out > 0 ? 0.25 : 0) });
  }
  list.sort((u, v) => u.cost - v.cost); let best = list[0]; const [da, dp] = SHAKY[n];
  // 마음속으로 몇 번 튕겨 본다 (남은 모두 가만히 있다고 치고): 남의 알을 떨어뜨리고 내 알은 안쪽에 남는 것으로
  const tries = { easy: 0, normal: 3, hard: 7 }[n];
  if (tries) {
    let top = -1e9; for (const q of list.slice(0, tries)) for (const k of [0.86, 1.02, 1.2]) {
      const pow = Math.max(POW_LOW, Math.min(100, Math.round(q.pow * k))); const r = stonesOf(P, flickShow({ ...b, cut: b.rad }, P, { [seat]: flickText({ n: q.s.n, a: q.a, pow, iron: false }) }, p, () => {}).after);
      const own = r.filter((s) => s.by === seat); const v = (S.length - r.length) - (mine.length - own.length) * 2.4 - own.filter((s) => len(s.x, s.y) > b.cut - 6).length * 0.45 - q.cost * 0.1 + p.num(0, n === 'normal' ? 0.6 : 0.1); if (v > top) { top = v; best = { ...q, pow }; }
    }
  }
  // 곧 깎일 자리에 있는 알은 안쪽으로 들여놓을 때도 있다
  const risky = mine.filter((s) => len(s.x, s.y) > b.cut - 1); if (risky.length && best.s !== risky[0] && p.chance({ easy: 0.15, normal: 0.45, hard: 0.7 }[n])) { const s = p.of(risky); const d = len(s.x, s.y); best = { s, a: angleOf(-s.x, -s.y), pow: Math.min(60, (Math.sqrt(2 * drag * (d - b.cut + 12)) / V_MAX) * 100), cost: 0 }; }
  const heavy = !b.iron[seat] && b.turn >= 2 && best.pow > (b.drag ? 38 : 55) && p.chance({ easy: 0.15, normal: 0.3, hard: 0.5 }[n]);
  return flickText({ n: best.s.n, a: (((best.a + Math.round(g() * da * 2)) % HALF) + HALF) % HALF, pow: Math.max(POW_LOW, Math.min(100, Math.round(best.pow + g() * dp))), iron: heavy });
}

/** 겨눈 길: 처음 닿는 알까지 (다른 알이 모두 가만히 있다고 치고). 말뚝 · 버섯 · 구멍에서도 멈춘다. far 는 미리 보여 줄 가장 먼 거리 */
export function sight(S: Stone[], from: Stone, a: number, pow: number, far: number, o: { pegs?: string[]; drag?: number } = {}): { d: number; hit: Stone | null; push: { x: number; y: number } | null } {
  const w = wayOf(a); let d = Math.min(far, reachOf(pow, o.drag || DRAG)); let hit: Stone | null = null;
  /** (x, y) 에서 r 만큼 떨어진 곳까지 가는 거리 */
  const until = (x: number, y: number, r: number) => { const ox = x - from.x; const oy = y - from.y; const along = ox * w.x + oy * w.y; const off2 = ox * ox + oy * oy - along * along; return along <= 0 || off2 >= r * r ? Infinity : along - Math.sqrt(r * r - off2); };
  for (const q of S) { if (q === from || (q.by === from.by && q.n === from.n)) continue; const t = until(q.x, q.y, 2 * SR); if (t < d) { d = Math.max(0, t); hit = q; } }
  for (const q of (o.pegs ?? []).map(pegOf)) if (q.k !== 'f') { const t = until(q.x, q.y, q.k === 'h' ? q.r : q.r + SR); if (t < d) { d = Math.max(0, t); hit = null; } }
  if (!hit) return { d, hit: null, push: null }; const nx = hit.x - (from.x + w.x * d); const ny = hit.y - (from.y + w.y * d); const l = Math.sqrt(nx * nx + ny * ny) || 1; return { d, hit, push: { x: nx / l, y: ny / l } };
}
/** 미리 보이는 거리 */
export const sightFar = (lv: MiniLevel) => by(lv, 130, 60, 24);
