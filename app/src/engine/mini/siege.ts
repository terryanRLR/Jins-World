// 🎈 물풍선 포격 대결 (오빠 요청 2026-12-23 「다음 배틀 게임 준비해줘」): 언덕 위에서 모두 몰래 조준하고, 물풍선을 한꺼번에 쏜다.
// 차례마다 고르는 것: 한 걸음(왼쪽 · 그대로 · 오른쪽) + 풍선 종류 + 각도 + 힘. 펼칠 때까지 심판만 안다 (MiniState.votes).
// 심판이 여기서 한 번만 셈하고 「날아간 길」을 상태에 적는다. 폰은 그대로 틀기만 해서 모두 똑같은 곳에 떨어진다.
// 셈은 더하기 · 곱하기 · 나누기 · 제곱근만 쓴다 (폰마다 조금 다를 수 있는 Math.sin 같은 것은 안 쓴다).
// 땅 모양 · 풍선 넷 · 공중 충돌 · 차오르는 연못 · 먹구름은 우리가 정한 것이다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { r2, type Pick as Dice } from './pick';

/** n 보통 · b 왕풍선 · t 세 갈래 · u 우산(날아가서 내려앉는다). 날아가는 것에는 s 세 갈래 조각 · c 먹구름의 비도 있다 */
export type Toy = 'n' | 'b' | 't' | 'u';
export type FlyKind = Toy | 's' | 'c';
export const TOYS: Toy[] = ['n', 'b', 't', 'u'];
/** 처음에 하나씩 받는 특별한 풍선 */
export const START_BAG = 'btu';
export const BAG_MAX = 6;

/** 펼칠 때만 쓰는 판의 일부 (battle.ts 의 Battle 에 들어간다) */
export interface SiegeState {
  /** 판의 너비 */
  wide: number;
  /** 땅 높이: 2칸마다 한 글자 (64진수). 펼치는 동안은 쏘기 전의 땅 */
  land: string;
  /** 연못 높이 */
  pond: number;
  /** 바람 세기 (− 왼쪽 · + 오른쪽) */
  wind: number;
  /** 선물 자리 (−1 없음) */
  gift: number;
  /** 남은 특별한 풍선 (글자마다 하나) */
  bag: Record<string, string>;
  /** 날아간 길 (터진 순서대로. flyText) */
  fly: string[];
  /** 누가 언제 얼마나 젖었나 (터진 뒤 0.01초 단위 · 자리 번호 · 하트) */
  hits: string[];
  /** 펼친 뒤 서 있는 자리 */
  to: Record<string, number>;
  /** 이번에 선물을 얻은 사람: 풍선 글자, h 는 하트 */
  won: Record<string, string>;
  /** 남을 적신 하트 수 (비겼을 때 가린다) */
  soak: Record<string, number>;
  /** 펼치는 데 걸리는 ms */
  len: number;
}
export const EMPTY_SIEGE: SiegeState = { wide: 0, land: '', pond: 0, wind: 0, gift: -1, bag: {}, fly: [], hits: [], to: {}, won: {}, soak: {}, len: 0 };
export const fixSiege = (b: Partial<SiegeState> | undefined): Omit<SiegeState, 'wide' | 'land' | 'pond' | 'wind' | 'gift' | 'len'> =>
  ({ bag: b?.bag ?? {}, fly: Object.values(b?.fly ?? []), hits: Object.values(b?.hits ?? []), to: b?.to ?? {}, won: b?.won ?? {}, soak: b?.soak ?? {} });

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
export const siegeHearts = (lv: MiniLevel) => by(lv, 5, 4, 3);
/** 조준하는 시간. 화면에는 이만큼 보이고, 심판은 늦게 오는 것을 조금 더 기다린다 */
export const aimMs = (lv: MiniLevel) => by(lv, 20_000, 16_000, 13_000);
export const AIM_GRACE_MS = 1_200;
export const SIEGE_TURNS = 10;
/** 이 차례부터 연못이 차오른다 */
export const riseTurn = (lv: MiniLevel) => by(lv, 6, 5, 4);
export const RISE = 5;
export const windMax = (lv: MiniLevel) => by(lv, 2, 4, 6);
/** 미리 보이는 길 (초) */
export const peekSec = (lv: MiniLevel) => by(lv, 1.5, 0.8, 0.42);

export const COL = 2;
export const BODY = 5;
/** 새총에 풍선이 얹히는 높이 */
export const LOAD = 13;
/** 한 걸음 */
export const STEP = 8;
/** 우산을 뺀 풍선이 한 차례에 한 사람을 적실 수 있는 가장 큰 하트 */
export const WET_MAX = 2;
export const G = 76;
/** 바람 한 칸이 미는 힘 */
export const WIND = 2.4;
/** 비가 떨어지기 시작하는 높이 */
export const CLOUD_Y = 120;
/** 펼치기 시작해서 걸음을 옮기고 쏠 때까지 · 마지막에 터진 뒤 */
export const WALK_MS = 900;
export const TAIL_MS = 2_000;
/** 날아가는 풍선 둘이 이만큼 가까우면 부딪힌다 */
export const CLASH = 3.8;
export const POW_MIN = 10;

/** 터지는 크기: r 파이는 반지름 · hit 여기까지 바로 맞음 · wet 여기까지 튀어서 맞음 */
export const SPLASH: Record<Exclude<FlyKind, 'u'>, { r: number; hit: number; wet: number; big: number; small: number }> = {
  n: { r: 9, hit: 7, wet: 13.5, big: 2, small: 1 }, b: { r: 14, hit: 10.5, wet: 21, big: 2, small: 1 }, t: { r: 9, hit: 7, wet: 13.5, big: 2, small: 1 },
  s: { r: 6.5, hit: 9.5, wet: 9.5, big: 1, small: 1 }, c: { r: 5, hit: 8.5, wet: 8.5, big: 1, small: 1 },
};

export const wideOf = (n: number) => [120, 120, 120, 136, 150, 164, 178, 190, 202][Math.min(8, n)];
export const topSpeed = (wide: number) => Math.sqrt(wide * 1.16 * G);

// 1도씩의 사인 (곱하기와 더하기로만 만든다)
const SIN: number[] = [0]; const COS: number[] = [1];
for (let i = 1; i <= 180; i++) { SIN.push(SIN[i - 1] * 0.9998476951563913 + COS[i - 1] * 0.01745240643728351); COS.push(COS[i - 1] * 0.9998476951563913 - SIN[i - 1] * 0.01745240643728351); }

// ── 땅 ──
const ABC = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
export const heightsOf = (land: string) => [...land].map((c) => Math.max(0, ABC.indexOf(c)));
const landOf = (h: number[]) => h.map((v) => ABC[Math.max(0, Math.min(63, Math.round(v)))]).join('');
/** 땅 밑의 바위: 이보다 깊이는 안 파인다 */
export const ROCK = 3;
export function groundAt(h: number[], x: number): number {
  const q = Math.max(0, Math.min(h.length - 1, x / COL)); const i = Math.min(h.length - 2, Math.floor(q)); return h[i] + (h[i + 1] - h[i]) * (q - i);
}
/** 둥글게 파낸다. 위에 남은 흙은 내려앉는다 */
export function dig(h: number[], x: number, y: number, r: number): number[] {
  return h.map((v, i) => { const d = i * COL - x; const q = r * r - d * d; if (q <= 0) return v; const s = Math.sqrt(q); const cut = Math.max(0, Math.min(v, y + s) - Math.max(ROCK, y - s)); return Math.round(Math.max(Math.min(v, ROCK), v - cut)); });
}
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 언덕 만들기: 높낮이 몇 개를 부드럽게 잇는다 */
export function makeLand(wide: number, p: Dice): string {
  const n = Math.round(wide / 2) + 1; const knots = Math.round(wide / 26) + 2; const list: number[] = []; let last = p.int(20, 36);
  for (let i = 0; i < knots; i++) { let v = p.int(16, 42); if (Math.abs(v - last) < 6) v = last > 29 ? last - p.int(7, 13) : last + p.int(7, 13); list.push(v); last = v; }
  return landOf(Array.from({ length: n }, (_, i) => { const q = (i / (n - 1)) * (knots - 1); const k = Math.min(knots - 2, Math.floor(q)); return list[k] + (list[k + 1] - list[k]) * smooth(q - k); }));
}

// ── 날아가는 길 ──
export interface Fly { by: string; k: FlyKind; t0: number; x: number; y: number; vx: number; vy: number; t1: number;
  /** b 터짐 · x 공중에서 부딪힘 · s 갈라짐 · u 내려앉음 · o 판 밖으로 */
  end: 'b' | 'x' | 's' | 'u' | 'o' }
export const flyText = (P: string[], f: Fly) => [P.indexOf(f.by), f.k, f.t0, f.x, f.y, f.vx, f.vy, f.t1, f.end].join(':');
export function flyOf(P: string[], s: string): Fly {
  const a = s.split(':'); return { by: P[Number(a[0])] ?? '', k: a[1] as FlyKind, t0: Number(a[2]), x: Number(a[3]), y: Number(a[4]), vx: Number(a[5]), vy: Number(a[6]), t1: Number(a[7]), end: a[8] as Fly['end'] };
}
/** 쏜 뒤 s 초의 자리. 비는 바람을 안 탄다 */
export function flyAt(f: Toss, wind: number, s: number): { x: number; y: number } {
  const t = Math.max(0, s - f.t0); const w = f.k === 'c' ? 0 : wind * WIND; return { x: f.x + f.vx * t + 0.5 * w * t * t, y: f.y + f.vy * t - 0.5 * G * t * t };
}
type Toss = Omit<Fly, 't1' | 'end' | 'by'>;
/** 새총에서 나가는 물풍선 */
export function launch(wide: number, h: number[], x: number, k: FlyKind, deg: number, pow: number): Toss {
  const v = (topSpeed(wide) * pow) / 100; return { k, t0: 0, x: r2(x), y: r2(groundAt(h, x) + LOAD), vx: r2(COS[deg] * v), vy: r2(SIN[deg] * v) };
}
const TICK = 1 / 32;
/** 땅이나 물에 닿을 때까지 (사람은 안 본다). 조준 미리보기와 NPC 가 쓴다 */
export function landing(b: { wide: number; pond: number; wind: number }, h: number[], f: Toss): { x: number; t: number } {
  for (let s = f.t0 + TICK; s < 9; s += TICK) { const q = flyAt(f, b.wind, s); if (q.x < -14 || q.x > b.wide + 14) return { x: q.x, t: s }; if (q.y <= Math.max(b.pond, q.x < 0 || q.x > b.wide ? 0 : groundAt(h, q.x))) return { x: q.x, t: s }; }
  return { x: f.x, t: 9 };
}

// ── 고른 것 ──
export interface Aim { toy: Toy; deg: number; pow: number; step: -1 | 0 | 1 }
export const aimText = (a: Aim) => `${a.toy}:${a.deg}:${a.pow}:${a.step}`;
export function readAim(v: string | undefined): Aim | null {
  const m = /^([nbtu]):(\d{1,3}):(\d{1,3}):(-1|0|1)$/.exec(v ?? ''); if (!m) return null;
  const a: Aim = { toy: m[1] as Toy, deg: Number(m[2]), pow: Number(m[3]), step: Number(m[4]) as Aim['step'] };
  return a.deg <= 180 && a.pow >= POW_MIN && a.pow <= 100 ? a : null;
}
export const rainText = (x: number) => `c:${Math.round(x)}`;
export const readRain = (v: string | undefined, wide: number) => { const m = /^c:(\d{1,3})$/.exec(v ?? ''); const x = m ? Number(m[1]) : -1; return m && x <= wide ? x : null; };
/** 걸음을 옮긴 자리 */
export const walkTo = (wide: number, x: number, step: number) => Math.max(4, Math.min(wide - 4, x + step * STEP));

type Board = SiegeState & { turn: number; on: Record<string, number>; hp: Record<string, number>; out: Record<string, number>; tired: Record<string, boolean> };
export function siegeOk(b: Board, seat: string, v: string): string | null {
  if (b.out[seat] !== undefined) return b.tired[seat] ? '먹구름은 한 번 쉬어요' : readRain(v, b.wide) === null ? '비를 뿌릴 곳을 골라요' : null;
  const a = readAim(v); if (!a) return '다시 조준해 주세요';
  return a.toy !== 'n' && !(b.bag[seat] ?? '').includes(a.toy) ? '그 풍선은 다 썼어요' : null;
}

/** 판을 만든다: 언덕과 자리. 자리는 섞어서 고르게 벌린다 */
export function siegeStart(P: string[], lv: MiniLevel, p: Dice): Fresh {
  const wide = wideOf(P.length); const spots = p.shuffle(P.map((_, i) => i)); const gap = wide / P.length; const shift = Math.min(3, gap * 0.12);
  return { ...EMPTY_SIEGE, wide, land: makeLand(wide, p), pond: 6, bag: Object.fromEntries(P.map((x) => [x, START_BAG])), on: Object.fromEntries(P.map((x, i) => [x, Math.round((spots[i] + 0.5) * gap + p.num(-shift, shift))])), hp: Object.fromEntries(P.map((x) => [x, siegeHearts(lv)])) };
}
type Fresh = SiegeState & Pick<Board, 'on' | 'hp'>;

/** 펼친 것을 땅에 새긴다: 파인 곳은 터진 순서대로 */
export function scars(P: string[], b: Pick<Board, 'fly' | 'wind'>): { t: number; x: number; y: number; r: number; k: FlyKind; f: Fly }[] {
  return b.fly.map((s) => flyOf(P, s)).filter((f) => f.end === 'b' || f.end === 'x').map((f) => { const q = flyAt(f, b.wind, f.t1); return { t: f.t1, x: q.x, y: q.y, r: SPLASH[f.k as 'n'].r, k: f.k, f }; });
}
export const landAfter = (P: string[], b: Pick<Board, 'fly' | 'wind' | 'land'>, until = 99): number[] => scars(P, b).filter((c) => c.t <= until).reduce((h, c) => dig(h, c.x, c.y, c.r), heightsOf(b.land));

/** 새 차례: 땅과 자리를 옮겨 적고, 바람이 바뀌고, 연못이 차오르고, 가끔 선물이 내려온다 */
/** 🌪️ 돌발 규칙 「태풍 부는 날」의 바람 세기 */
export const stormWind = (lv: MiniLevel): [number, number] => by(lv, [4, 6], [6, 8], [7, 9]);
export function siegeTurn<B extends Board>(b: B, P: string[], lv: MiniLevel, p: Dice, storm = false): B {
  const turn = b.turn + 1; const h = landAfter(P, b); const on = { ...b.on, ...b.to };
  const pond = turn >= riseTurn(lv) ? b.pond + RISE : b.pond; const m = windMax(lv);
  let gift = Object.keys(b.won).length ? -1 : b.gift; if (gift >= 0 && groundAt(h, gift) < pond) gift = -1;
  if (gift < 0 && turn >= 2 && p.chance(0.65)) {
    // 아무에게나 너무 가깝지 않은 마른 땅
    const dry = Array.from({ length: Math.floor(b.wide / 4) - 3 }, (_, i) => 8 + i * 4).filter((x) => groundAt(h, x) > pond + 2); const far = dry.filter((x) => P.every((q) => b.out[q] !== undefined || Math.abs(on[q] - x) > 11));
    if (far.length) gift = p.of(far);
  }
  return { ...b, turn, land: landOf(h), pond, wind: storm ? p.int(...stormWind(lv)) * (p.chance(0.5) ? 1 : -1) : p.int(-m, m), gift, on, to: {}, won: {}, moves: {}, fx: {}, fly: [], hits: [], len: 0 };
}

const near = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

/** 한꺼번에 쏜다. 심판만 부른다: 날아간 길 · 젖은 사람 · 새 자리를 모두 여기서 정한다 */
export function siegeShow<B extends Board>(b: B, P: string[], votes: Record<string, string>, lv: MiniLevel, p: Dice, together: (hp: Record<string, number>, out: Record<string, number>) => void): B {
  const live = P.filter((x) => b.out[x] === undefined); const at: Record<string, number> = {}; const moves: Record<string, string> = {}; const bag = { ...b.bag }; const tired: Record<string, boolean> = {};
  let h = heightsOf(b.land); type Live = Toss & { by: string }; let sky: Live[] = []; const done: Fly[] = []; const riding = new Set<string>();
  for (const x of live) {
    const v = votes[x]; const a = v !== undefined && siegeOk(b, x, v) === null ? readAim(v) : null;
    at[x] = a ? walkTo(b.wide, b.on[x], a.step) : b.on[x]; if (!a) continue;
    moves[x] = v; if (a.toy !== 'n') bag[x] = (bag[x] ?? '').replace(a.toy, ''); if (a.toy === 'u') riding.add(x);
    sky.push({ by: x, ...launch(b.wide, h, at[x], a.toy, a.deg, a.pow) });
  }
  for (const x of P) { // 먹구름: 고른 곳에 비가 쏟아진다. 뿌리면 한 번 쉰다
    if (b.out[x] === undefined) continue; const v = votes[x]; const to = v !== undefined && siegeOk(b, x, v) === null ? readRain(v, b.wide) : null; if (to === null) continue;
    moves[x] = v; tired[x] = true; sky.push({ by: x, k: 'c', t0: 0.5, x: to, y: CLOUD_Y, vx: 0, vy: -20 });
  }
  const wet: Record<string, number> = {}; const rained: Record<string, boolean> = {}; const hits: string[] = []; const soak = { ...b.soak }; const won: Record<string, string> = {}; let last = 0;
  const body = (x: string) => ({ x: at[x], y: Math.max(groundAt(h, at[x]), b.pond - BODY) + BODY });
  const claim = (x: string) => { if (b.gift >= 0 && !won[x]) won[x] = '?'; };
  const stop = (f: Live, t: number, end: Fly['end']): { x: number; y: number } => {
    const t1 = Math.round(t * 1000) / 1000; const fly: Fly = { ...f, t1, end }; done.push(fly); last = Math.max(last, t1); return flyAt(fly, b.wind, t1);
  };
  const burst = (f: Live, t: number, end: 'b' | 'x') => {
    const q = stop(f, t, end); const c = SPLASH[f.k as 'n']; const mine = b.out[f.by] === undefined;
    for (const x of live) {
      if (riding.has(x)) continue; const o = body(x); const d = near(q.x, q.y, o.x, o.y); if (d > c.wet || (f.k === 'c' && rained[x])) continue;
      if (f.k === 'c') rained[x] = true;
      const n = Math.min(WET_MAX - (wet[x] ?? 0), d <= c.hit ? c.big : c.small); if (n <= 0) continue;
      wet[x] = (wet[x] ?? 0) + n; hits.push(`${Math.round(t * 100)}:${P.indexOf(x)}:${n}`); if (x !== f.by && mine) soak[f.by] = (soak[f.by] ?? 0) + n;
    }
    if (mine && b.gift >= 0 && near(q.x, q.y, b.gift, groundAt(h, b.gift) + 3) <= c.wet) claim(f.by);
    h = dig(h, q.x, q.y, c.r);
  };
  // 닿은 때를 잘게 나눠 찾는다
  const fine = (f: Live, s: number, hit: (q: { x: number; y: number }) => boolean) => { let a = s - TICK; let z = s; for (let i = 0; i < 4; i++) { const m = (a + z) / 2; if (hit(flyAt(f, b.wind, m))) z = m; else a = m; } return z; };
  for (let s = TICK; sky.length && s < 9; s += TICK) {
    const next: Live[] = [];
    for (const f of sky) {
      if (s <= f.t0) { next.push(f); continue; }
      const q = flyAt(f, b.wind, s); const age = s - f.t0;
      if (f.k === 't' && f.vy - G * age <= 0) { // 꼭대기에서 셋으로 갈라진다
        const e = stop(f, s, 's'); const t0 = done[done.length - 1].t1; const vx = f.vx + b.wind * WIND * age; for (const i of [-1, 0, 1]) next.push({ by: f.by, k: 's', t0, x: r2(e.x), y: r2(e.y), vx: r2(vx + i * b.wide * 0.085), vy: r2(4 - i * i * 4) }); continue;
      }
      if (q.x < -14 || q.x > b.wide + 14) { if (f.k === 'u') { at[f.by] = q.x < 0 ? 4 : b.wide - 4; riding.delete(f.by); } stop(f, s, 'o'); continue; }
      const floor = (z: { x: number; y: number }) => z.y <= Math.max(b.pond, z.x < 0 || z.x > b.wide ? 0 : groundAt(h, z.x));
      if (f.k === 'u') { if (floor(q)) { const t = fine(f, s, floor); const e = stop(f, t, 'u'); at[f.by] = Math.round(Math.max(4, Math.min(b.wide - 4, e.x))); riding.delete(f.by); } else next.push(f); continue; }
      const who = live.find((x) => !riding.has(x) && (x !== f.by || age > 0.35) && near(q.x, q.y, body(x).x, body(x).y) < BODY + 1.5);
      if (who || floor(q)) { const o = who ? body(who) : null; burst(f, fine(f, s, (z) => (o ? near(z.x, z.y, o.x, o.y) < BODY + 1.5 : floor(z))), 'b'); continue; }
      next.push(f);
    }
    // 공중에서 부딪힌 풍선은 둘 다 그 자리에서 터진다
    const gone = new Set<Live>();
    for (let i = 0; i < next.length; i++) for (let j = i + 1; j < next.length; j++) {
      const a = next[i]; const c = next[j]; if (a.by === c.by || a.k === 'u' || c.k === 'u' || gone.has(a) || gone.has(c) || s - a.t0 < 0.3 || s - c.t0 < 0.3) continue;
      const A = flyAt(a, b.wind, s); const C = flyAt(c, b.wind, s); if (near(A.x, A.y, C.x, C.y) < CLASH) { gone.add(a); gone.add(c); burst(a, s, 'x'); burst(c, s, 'x'); }
    }
    sky = next.filter((f) => !gone.has(f));
  }
  const to: Record<string, number> = {}; const hp = { ...b.hp }; const out = { ...b.out }; const fx: Record<string, number> = {};
  for (const x of live) {
    to[x] = at[x]; if (b.gift >= 0 && Math.abs(at[x] - b.gift) <= 6) claim(x);
    // 물에 잠겨 있으면 차례마다 하나
    if (groundAt(h, at[x]) < b.pond) { wet[x] = (wet[x] ?? 0) + 1; hits.push(`${Math.round((last + 0.6) * 100)}:${P.indexOf(x)}:1`); }
    hp[x] = Math.max(0, hp[x] - (wet[x] ?? 0)); if (hp[x] === 0) out[x] = b.turn;
  }
  for (const x of live) if (won[x]) { // 선물: 다친 사람은 하트일 때가 많다
    if (out[x] === undefined && hp[x] < siegeHearts(lv) && p.chance(0.5)) { won[x] = 'h'; hp[x]++; } else { won[x] = p.of(['b', 't', 'u']); if ((bag[x] ?? '').length < BAG_MAX) bag[x] = (bag[x] ?? '') + won[x]; }
  }
  together(hp, out);
  for (const x of live) if (hp[x] !== b.hp[x]) fx[x] = hp[x] - b.hp[x];
  return { ...b, step: 'show', moves, bag, tired, fly: done.map((f) => flyText(P, f)), hits, to, won, soak, hp, out, fx, len: Math.round(WALK_MS + last * 1000 + TAIL_MS) };
}

// ── NPC ── 공개된 것(땅 · 자리 · 바람 · 하트)만 보고, 난이도만큼 손이 떨린다
const SHAKY: Record<NpcLevel, [number, number]> = { easy: [14, 9], normal: [6.5, 4.5], hard: [1.8, 1.4] };
export function siegeNpc(b: Board, P: string[], seat: string, n: NpcLevel, p: Dice): string {
  const h = heightsOf(b.land); const foes = P.filter((x) => x !== seat && b.out[x] === undefined); const g2 = () => p.num(-1, 1) + p.num(-1, 1) + p.num(-1, 1);
  const pickFoe = () => { const low = Math.min(...foes.map((x) => b.hp[x])); const weak = foes.filter((x) => b.hp[x] === low); return p.of(n === 'hard' && p.chance(0.4) ? weak : foes); };
  if (b.out[seat] !== undefined) return b.tired[seat] || !foes.length ? '' : rainText(Math.max(0, Math.min(b.wide, b.on[pickFoe()] + g2() * { easy: 12, normal: 8, hard: 6 }[n])));
  if (!foes.length) return aimText({ toy: 'n', deg: 90, pow: 20, step: 0 });
  const x0 = b.on[seat]; const level = (x: number) => groundAt(h, x); const low = level(x0) < b.pond + (n === 'easy' ? 0 : 5) + 1;
  // 걸음: 물가면 높은 쪽으로, 아니면 가끔 옮겨 다닌다
  let step: Aim['step'] = 0; const L = level(walkTo(b.wide, x0, -1)); const R = level(walkTo(b.wide, x0, 1));
  if (low && Math.max(L, R) > level(x0)) step = L > R ? -1 : 1; else if (p.chance({ easy: 0.25, normal: 0.5, hard: 0.66 }[n])) { step = p.chance(0.5) ? -1 : 1; if (n !== 'easy' && level(walkTo(b.wide, x0, step)) < b.pond + 4) step = 0; }
  const x = walkTo(b.wide, x0, step); const bag = b.bag[seat] ?? '';
  let toy: Toy = 'n'; let goal = b.on[pickFoe()];
  if (bag.includes('u') && level(x) < b.pond + 4 && n !== 'easy') { const all = Array.from({ length: Math.floor(b.wide / 4) }, (_, i) => 4 + i * 4).filter((v) => v < b.wide - 3); const top = Math.max(...all.map(level)); goal = p.of(all.filter((v) => level(v) >= top - 3)); toy = 'u'; }
  else {
    if (b.gift >= 0 && p.chance(n === 'hard' ? 0.18 : 0.12)) goal = b.gift; else goal += p.of(n === 'hard' ? [-1, 0, 0, 0, 1] : [-1, 0, 0, 1]) * STEP * (n === 'easy' ? 0 : 1);
    const special = [...bag].filter((c) => c !== 'u') as Toy[]; if (special.length && p.chance(b.turn >= 3 ? 0.4 : 0.22)) toy = p.of(special);
  }
  // 각도 몇 개를 마음속으로 쏴 보고 가장 가까운 것으로
  const right = goal >= x; let best = { deg: right ? 60 : 120, pow: 50, off: 1e9 };
  for (const lean of [p.int(38, 52), p.int(53, 66), p.int(67, 78)]) { const deg = right ? lean : 180 - lean; for (let pow = 16; pow <= 100; pow += 3) { const off = Math.abs(landing(b, h, launch(b.wide, h, x, toy === 't' ? 'n' : toy, deg, pow)).x - goal); if (off < best.off - 0.5) best = { deg, pow, off }; } }
  const calm = Math.max(0.6, 1 - 0.08 * (b.turn - 1)); const [dp, dd] = SHAKY[n];
  return aimText({ toy, deg: Math.max(2, Math.min(178, Math.round(best.deg + g2() * dd * calm))), pow: Math.max(POW_MIN, Math.min(100, Math.round(best.pow + g2() * dp * calm))), step });
}
