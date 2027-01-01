// 쿵쾅 탱크의 포탄: 한 번 쏘면 바람과 떨어지는 힘으로만 날아간다. 어디서 어떻게 쐈는지만 알면 모든 폰이 같은 길을 그린다.
import { type ArmId, type Round, roundOf } from './arms';
import { type Land, SEA, clear, groundAt, topAt, wayOf } from './land';

export const G = 13;
/** 포구 높이 · 탱크 몸통 가운데 높이와 크기 · 가장 약하게 쏠 때 (가장 셀 때에 견줘) */
export const MUZZLE = 1.18; export const BODY_Z = 0.55; export const BODY_R = 0.88; export const SOFT = 0.38;
export const PIT_MIN = -0.2; export const PIT_MAX = 1.15;
export interface Shot { by: string; no: number; k: number; arm: ArmId; /** 쏜 때 (시작부터 ms) */ t: number; x: number; y: number; z: number; yaw: number; pit: number; pow: number }
export interface Pellet { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: number; ay: number; g: number; ghost: boolean }
export interface Air { ax: number; ay: number; g: number }

/** 바람은 20초마다 바뀐다. 모든 폰이 판 번호로 스스로 안다 */
export const WIND_MS = 20_000;
export function windAt(seed: number, t: number, way: string, on: boolean): { x: number; y: number; v: number } {
  const w = wayOf(way).wind; if (!on || !w) return { x: 0, y: 0, v: 0 }; let s = (Math.imul(seed + Math.floor(Math.max(0, t) / WIND_MS) * 101, 2654435761) >>> 0) / 4294967296; const a = s * Math.PI * 2; s = (s * 977) % 1; const v = Math.round(s * 4) / 4 * 1.9 * w; return { x: Math.cos(a) * v, y: Math.sin(a) * v, v };
}
export const airAt = (seed: number, t: number, way: string, wind: boolean): Air => { const w = windAt(seed, t, way, wind); return { ax: w.x, ay: w.y, g: G * wayOf(way).grav }; };
export const speedAt = (r: Round, pow: number): number => r.v * (SOFT + (1 - SOFT) * Math.max(0, Math.min(1, pow / 100)));

export function pelletsOf(s: Shot, air: Air): Pellet[] {
  const r = roundOf(s.arm, s.k); const v = speedAt(r, s.pow) * Math.sqrt(air.g / G); return Array.from({ length: r.n }, (_, i): Pellet => {
    // 여럿이면 부챗살로. 아홉이면 두 줄로 벌어진다
    const row = r.n > 5 ? i % 2 : 0; const a = s.yaw + (i - (r.n - 1) / 2) * r.fan; const p = s.pit + row * 0.09; const c = Math.cos(p); return { x: s.x, y: s.y, z: s.z, vx: Math.cos(a) * c * v, vy: Math.sin(a) * c * v, vz: Math.sin(p) * v, ax: air.ax, ay: air.ay, g: air.g, ghost: !!r.ghost };
  });
}
export const at = (p: Pellet, s: number): [number, number, number] => [p.x + p.vx * s + 0.5 * p.ax * s * s, p.y + p.vy * s + 0.5 * p.ay * s * s, p.z + p.vz * s - 0.5 * p.g * s * s];

export interface Body { id: string; x: number; y: number; z: number; /** 탱크보다 큰 것(대장의 몸)의 반지름. 있으면 z 는 가운데 높이다 */ r?: number }
export interface Hit { /** 쏜 뒤 몇 초 */ s: number; x: number; y: number; z: number; /** 맞은 탱크 · 물 · 땅 */ on: string }
export const WATER = '~'; export const GROUND = '';
const DT = 1 / 60; export const LIFE = 7;
/** from 초부터 to 초까지 가 보고 무엇에 닿는지. 안 닿았으면 null. bodies 는 그때의 탱크들 (쏜 사람은 0.3초 뒤부터) */
export function sweep(w: Land, p: Pellet, from: number, to: number, bodies?: (s: number) => Body[], own = ''): Hit | null {
  let a = at(p, from); for (let s = from; s < to;) {
    const e = Math.min(to, s + DT); const b = at(p, e); const list = bodies?.(e);
    if (list) for (const t of list) { if (t.id === own && e < 0.3) continue; const dx = b[0] - t.x; const dy = b[1] - t.y; const dz = b[2] - (t.r ? t.z : t.z + BODY_Z); const R = t.r ?? BODY_R; if (dx * dx + dy * dy + dz * dz < R * R) return { s: e, x: b[0], y: b[1], z: b[2], on: t.id }; }
    const top = p.ghost ? groundAt(w, b[0], b[1]) : topAt(w, b[0], b[1]); if (b[2] <= Math.max(SEA, top)) {
      // 닿은 데를 조금 더 잘게
      let lo = s; let hi = e; for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; const q = at(p, m); if (q[2] <= Math.max(SEA, p.ghost ? groundAt(w, q[0], q[1]) : topAt(w, q[0], q[1]))) hi = m; else lo = m; } a = at(p, hi); return { s: hi, x: a[0], y: a[1], z: Math.max(SEA, a[2]), on: top < SEA ? WATER : GROUND };
    }
    if (e >= LIFE) return { s: e, x: b[0], y: b[1], z: b[2], on: WATER }; s = e;
  } return null;
}
/** 이 탱크가 얼마나 아픈가. 벽 뒤에 있으면 튄 것은 거의 안 맞는다 */
export function hurtBy(w: Land, r: Round, h: Hit, b: Body): number {
  if (h.on === b.id) return r.dmg; const z = b.z + BODY_Z; const d = Math.max(0, Math.sqrt((h.x - b.x) ** 2 + (h.y - b.y) ** 2 + (h.z - z) ** 2) - 0.6); if (d >= r.r) return 0;
  return Math.round(r.dmg * 0.75 * (1 - d / r.r) * (r.ghost || clear(w, h.x, h.y, h.z + 0.35, b.x, b.y, z + 0.3) ? 1 : 0.3));
}

// ── 글자로 ── 정해진 자릿수의 36진수 (보안 규칙이 받는 글자만)
export const put = (v: number, w: number): string => Math.max(0, Math.min(36 ** w - 1, Math.round(v))).toString(36).padStart(w, '0');
export const take = (s: string, i: number, w: number): number => parseInt(s.slice(i, i + w), 36);
const TAU = Math.PI * 2; export const norm = (a: number): number => ((a % TAU) + TAU) % TAU; export const wrap = (a: number): number => { const v = norm(a); return v > Math.PI ? v - TAU : v; };
/** 번호2 종류1 탱크1 때4 x3 y3 z2 돌림3 각도3 힘2 = 24글자 */
export const SHOT_LEN = 24; const ARM_KEYS: ArmId[] = ['can', 'mole', 'frog', 'pot', 'hog', 'owl'];
export const packShot = (s: Shot): string => put(s.no % 1296, 2) + s.k + ARM_KEYS.indexOf(s.arm) + put(s.t, 4) + put(s.x * 200, 3) + put(s.y * 200, 3) + put(s.z * 100, 2) + put(norm(s.yaw) * 7_000, 3) + put((s.pit + 1) * 7_000, 3) + put(s.pow * 10, 2);
export function unpackShot(v: string, by: string): Shot | null {
  if (typeof v !== 'string' || v.length !== SHOT_LEN) return null; const q = [take(v, 0, 2), take(v, 2, 1), take(v, 3, 1), take(v, 4, 4), take(v, 8, 3) / 200, take(v, 11, 3) / 200, take(v, 14, 2) / 100, take(v, 16, 3) / 7_000, take(v, 19, 3) / 7_000 - 1, take(v, 22, 2) / 10];
  if (q.some((x) => !Number.isFinite(x)) || q[1] > 2 || q[2] > 5 || q[9] > 100) return null; return { by, no: q[0], k: q[1], arm: ARM_KEYS[q[2]], t: q[3], x: q[4], y: q[5], z: q[6], yaw: q[7], pit: q[8], pow: q[9] };
}
