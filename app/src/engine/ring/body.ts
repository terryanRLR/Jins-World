// 으라차차 링의 몸 하나: 걷기 · 뛰기 · 맞고 날아가기 · 끝을 붙잡기 · 떨어지기. 내 폰과 심판의 NPC 가 같은 코드로 굴린다.
// 때린 사람의 폰도 이 코드로 맞은 사람이 날아갈 길을 미리 그려 본다: 답이 오기 전에도 바로 날아가 보인다.
import { ARMS, HP, heavy, lenOf, moveOf, type ArmId, type Move } from './arms';
import { chanceOf, edgeOf, inside, slick, spinOf, windOf, type Danger, type Ring } from './rings';
import { wrap } from '../tank/shell';

export const FREE = 0; export const STUN = 1; export const DOWN = 2; export const HANG = 3; export const HELD = 4;
export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; /** 보는 쪽 */ a: number;
  /** 어떤 상태인가 · 언제까지 · 안 맞는 때 */ st: number; to: number; safe: number;
  /** 공중인가 · 공중에서 더 뛸 수 있는 수 · 이번에 끝을 벌써 붙잡았나 · 맞아서 날아가는 중 */ air: number; jump: number; hung: number; fly: number;
  /** 하는 동작 · 시작한 때 · 모은 힘 · 언제까지 둥실 */ k: string; kt: number; c: number; glide: number;
  /** 들려 있거나 매달린 자리 · 놓으면 날아갈 빠르기 */ hx: number; hy: number; px: number; py: number; pz: number;
  /** 잇달아 맞은 수 · 마지막으로 맞은 때 */ lit: number; lt: number;
  /** 언제까지 얼어 있나 · 언제까지 다시 안 어나 */ ice: number; iced: number;
}
export const GRAV = 17; export const JUMP_V = 6.7; export const DOWN_MS = 430; export const WAKE_MS = 750; export const HANG_MS = 650; export const FELL_Z = -6.5; export const BELOW = -0.95;
/** 고무줄을 넘어가는 빠르기 */
export const OVER_V = 9.4; const ROPE_Z = 1.15;
export const newBody = (x: number, y: number, a: number, z = 0): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, a, st: FREE, to: 0, safe: 0, air: z > 0 ? 1 : 0, jump: 1, hung: 0, fly: 0, k: '', kt: 0, c: 0, glide: 0, hx: 0, hy: 0, px: 0, py: 0, pz: 0, lit: 0, lt: -1e6, ice: 0, iced: 0 });
/** 얼음에 갇혀 있나 */
export const frozen = (b: Body, T: number): boolean => b.st === STUN && T < b.ice;
/** 새 동작을 할 수 있나 (톡톡 이어 치기는 거두는 동안에도) */
export function canAct(b: Body, arm: ArmId, T: number): boolean { if (b.st !== FREE || b.air) return false; if (!b.k || b.k === 'c') return true; const m = moveOf(arm, b.k); return !!m && '12'.includes(b.k) && T >= b.kt + m.wind + m.live + m.rest * 0.35; }
export const guarding = (b: Body, arm: ArmId, T: number): boolean => { const m = b.k ? moveOf(arm, b.k) : null; return !!m?.guard && T < b.kt + m.guard; };
export function begin(b: Body, arm: ArmId, k: string, T: number, a = b.a, c = 0): void { const m = moveOf(arm, k); b.k = k; b.kt = T; b.a = a; b.c = c; if (m?.lift) { b.vz = m.lift; b.air = 1; b.fly = 0; if (b.z < 0) b.hung = 0; } if (m?.glide) b.glide = T + m.glide; if (m?.ghost) b.safe = Math.max(b.safe, T + m.ghost); }
export function leap(b: Body, T: number): boolean {
  if (b.st === HANG) { if (b.to - T > HANG_MS - 160) return false; climb(b, T); b.vz = JUMP_V * 0.8; b.air = 1; b.z = 0.05; return true; }
  if (b.st !== FREE || b.k === 'd') return false; if (b.air && b.jump <= 0) return false; if (b.air) { b.jump--; b.vz = JUMP_V * 0.96; b.fly = 0; } else { b.vz = JUMP_V; b.air = 1; b.z = Math.max(b.z, 0.02); } b.k = ''; b.c = 0; return true;
}
/** 공중에서 내려찍기 */
export function dive(b: Body, T: number): boolean { if (b.st !== FREE || !b.air || b.z < 0.35 || b.k === 'd') return false; b.k = 'd'; b.kt = T; b.vz = -15; b.vx *= 0.3; b.vy *= 0.3; b.glide = 0; return true; }
function climb(b: Body, T: number): void { b.x = b.hx - b.px * 0.75; b.y = b.hy - b.py * 0.75; b.z = 0; b.vx = b.vy = b.vz = 0; b.px = b.py = 0; b.st = FREE; b.air = 0; b.fly = 0; b.jump = 1; b.safe = Math.max(b.safe, T + 420); }

/** 일어난 일: 땅에 닿음 · 벌러덩 · 붙잡음 · 올라옴 · 줄에 튕김 · 엉덩방아 · 떨어짐 · 메쳐짐 */
export type Happen = 'land' | 'down' | 'hang' | 'climb' | 'boing' | 'slam' | 'fell' | 'tossed';
/** dt(ms) 만큼. go 는 가고 싶은 쪽 (길이 0 ~ 1), brake 면 스스로 걸어서는 안 떨어진다 */
export function stepBody(b: Body, g: Ring, arm: ArmId, go: { x: number; y: number }, T: number, dt: number, brake: boolean, on: (h: Happen) => void = () => {}): void {
  const s = dt / 1000; const A = ARMS[arm]; if (b.z <= FELL_Z) return;
  if (b.st === HELD) { b.x += (b.hx - b.x) * Math.min(1, s * 14); b.y += (b.hy - b.y) * Math.min(1, s * 14); b.z += (1.75 - b.z) * Math.min(1, s * 14); if (T >= b.to) { b.st = STUN; b.to = T + 480; b.vx = b.px; b.vy = b.py; b.vz = b.pz; b.px = b.py = b.pz = 0; b.air = 1; b.fly = 1; on('tossed'); } return; }
  if (b.st === HANG) { b.x = b.hx; b.y = b.hy; b.z = BELOW; if (T >= b.to) { climb(b, T); on('climb'); } return; }
  if (b.st === DOWN && T >= b.to) { b.st = FREE; b.safe = Math.max(b.safe, T + WAKE_MS); b.lit = 0; } if (b.st === STUN && T >= b.to && (b.air || !b.fly)) b.st = FREE;
  // 동작
  let share = b.st === FREE ? 1 : 0; let lunge = 0; let wild = false; const m = b.k ? moveOf(arm, b.k) : null; if (b.k === 'c') share *= 0.45; else if (b.k === 'd') share = 0; else if (m) { const q = T - b.kt; if (q >= lenOf(m)) { if (m.then) begin(b, arm, m.then, b.kt + lenOf(m)); else { b.k = ''; b.c = 0; } } else { share *= m.go ?? 0; if (m.step && q >= m.wind * 0.5 && q < m.wind + m.live) lunge = m.step; else if (m.back && q >= m.wind && q < m.wind + m.live + 90) lunge = -m.back; if (m.wild && lunge) wild = true; } }
  const L = Math.sqrt(go.x * go.x + go.y * go.y); const q = L > 1 ? 1 / L : 1; let wx = go.x * q * A.speed * share; let wy = go.y * q * A.speed * share; if (share > 0.3 && L > 0.2 && b.k !== 'h') { const t = wrap(Math.atan2(go.y, go.x) - b.a); b.a = wrap(b.a + Math.sign(t) * Math.min(Math.abs(t), s * 16)); }
  // 로켓에 끌려갈 때는 손을 미는 쪽으로 조금씩만 돈다
  if (wild && L > 0.2) { const t = wrap(Math.atan2(go.y, go.x) - b.a); b.a = wrap(b.a + Math.sign(t) * Math.min(Math.abs(t), s * 1.7)); }
  if (!b.air) {
    const ice = slick(g, b.x); const air = windOf(g, T); if (lunge) { wx = Math.cos(b.a) * lunge; wy = Math.sin(b.a) * lunge; } const rate = lunge ? 26 : b.st === FREE ? (ice ? (L > 0.1 && share > 0 ? 3.4 : 1.5) : 15) : ice ? 1 : b.st === DOWN ? 6 : 4.2; const k = Math.min(1, rate * s); b.vx += (wx - b.vx) * k; b.vy += (wy - b.vy) * k;
    if (b.st === FREE && brake) { const e = edgeOf(g, b.x, b.y); const out = b.vx * e.nx + b.vy * e.ny; if (e.d < 0.2 && out > 0) { const less = wild ? Math.max(0, 1 - 3 / out) : e.d < 0.08 ? 1 : 0.8; b.vx -= e.nx * out * less; b.vy -= e.ny * out * less; } }
    b.x += (b.vx + air.x) * s; b.y += (b.vy + air.y) * s; const w = spinOf(g, T) * s; if (w) { const c = Math.cos(w); const d = Math.sin(w); const x = b.x * c - b.y * d; b.y = b.x * d + b.y * c; b.x = x; b.a = wrap(b.a + w); }
    if (g.id === 'rope') ropes(b, g, on); if (!inside(g, b.x, b.y)) { if (b.st === FREE && brake && !wild && edgeOf(g, b.x, b.y).d > -0.25) { const e = edgeOf(g, b.x, b.y); b.x -= e.nx * (0.02 - e.d); b.y -= e.ny * (0.02 - e.d); } else { b.air = 1; b.vz = 0; b.jump = Math.max(b.jump, 1); if (b.k !== 'c' && b.k) b.k = ''; } }
    return;
  }
  // 공중
  const was = b.z; const slow = T < b.glide && b.vz < 0; b.vz -= GRAV * s; if (slow) b.vz = Math.max(b.vz, -1.35); if (b.vz < -16) b.vz = -16;
  if (b.st === FREE && b.k !== 'd') { const k = Math.min(1, (b.fly ? 1.7 : 3.4) * s); const pull = L > 0.1 ? 1 : 0.25; b.vx += (wx - b.vx) * k * pull; b.vy += (wy - b.vy) * k * pull; } else { const k = Math.min(1, 0.35 * s); b.vx -= b.vx * k; b.vy -= b.vy * k; }
  const blow = windOf(g, T); b.x += (b.vx + blow.x) * s; b.y += (b.vy + blow.y) * s; b.z += b.vz * s; if (g.id === 'rope') ropes(b, g, on); const over = inside(g, b.x, b.y);
  if (over && was >= -0.02 && b.z <= 0 && b.vz <= 0) { b.z = 0; b.vz = 0; b.air = 0; b.jump = 1; b.hung = 0; b.glide = 0; if (b.k === 'd') { begin(b, arm, 'a', T); b.vx = b.vy = 0; on('slam'); } else if (b.fly) { b.st = DOWN; b.to = T + DOWN_MS; b.vx *= 0.5; b.vy *= 0.5; b.k = ''; b.fly = 0; on('down'); } else { if (b.k && !moveOf(arm, b.k)) b.k = ''; on('land'); } b.fly = 0; return; }
  // 링 옆구리에 부딪히기 · 끝 붙잡기
  if (b.z < 0) {
    const e = edgeOf(g, b.x, b.y); if (b.k === 'd') b.k = ''; if (e.d > 0 && e.d < 0.7 && b.z > -0.9) { b.x += e.nx * (e.d + 0.02); b.y += e.ny * (e.d + 0.02); const v = b.vx * e.nx + b.vy * e.ny; if (v < 0) { b.vx -= e.nx * v; b.vy -= e.ny * v; } }
    if (b.st === FREE && !b.hung && b.vz < 0 && b.z < -0.3 && b.z > -1.7 && e.d > -0.8) { b.hung = 1; b.st = HANG; b.to = T + HANG_MS; b.px = e.nx; b.py = e.ny; b.hx = b.x + e.nx * (e.d + 0.3); b.hy = b.y + e.ny * (e.d + 0.3); b.vx = b.vy = b.vz = 0; b.fly = 0; b.k = ''; b.a = Math.atan2(-e.ny, -e.nx); b.safe = Math.max(b.safe, T + 350); on('hang'); return; }
  }
  if (b.z <= FELL_Z) { b.z = FELL_Z; on('fell'); }
}
function ropes(b: Body, g: Ring, on: (h: Happen) => void): void {
  const lim = g.R - 0.28; const one = (p: number, v: number, q: number): [number, number] => { if (Math.abs(p) <= lim || Math.sign(p) !== Math.sign(v || p) || Math.abs(p) > g.R + 0.1 || Math.abs(q) > g.R - g.gap || b.z > ROPE_Z || b.z < -0.05) return [p, v]; const fast = Math.abs(v); if (b.st !== FREE && fast > OVER_V) { b.air = 1; b.vz = Math.max(b.vz, 3.4); return [p, v]; } if (b.st !== FREE && fast > 1.2) { on('boing'); return [Math.sign(p) * lim, -Math.sign(p) * Math.max(3.8, fast * 0.85)]; } return [Math.sign(p) * lim, 0]; };
  [b.x, b.vx] = one(b.x, b.vx, b.y); [b.y, b.vy] = one(b.y, b.vy, b.x);
}

// ── 때리기 ──
export interface Blow { n: number; kb: number; up: number; stun: number; dir: number; hold: number; hx: number; hy: number; /** 얼리는 때 */ ice?: number }
/** 이 동작에 맞으면: (ax, ay) 에서 a 쪽을 보고 c 만큼 모아 친 것 */
export function blowOf(arm: ArmId, k: string, c: number, ax: number, ay: number, a: number, x: number, y: number, i = 0): Blow {
  const m = moveOf(arm, k) ?? moveOf(arm, '1')!; if (m.zone) return zoneBlow(m, i, ax, ay, a, x, y); const q = k === 'h' ? heavy(c) : 1; const dx = x - ax; const dy = y - ay; const d = Math.sqrt(dx * dx + dy * dy); const round = m.arc > 3 && !m.shot; let dir = round && d > 0.05 ? Math.atan2(dy, dx) : d > 0.05 && !m.shot && !m.grab ? a + wrap(Math.atan2(dy, dx) - a) * 0.4 : a; let kb = m.kb * q;
  if (m.shot?.fan && d > 0.05) dir = Math.atan2(dy, dx); if (m.pull) { dir = Math.atan2(-dy, -dx); kb = Math.max(1, Math.min(8, (d - 1.1) * 2.9)); } return { n: Math.round(m.n * q), kb, up: m.up * (k === 'h' ? 0.8 + 0.25 * c : 1), stun: m.stun, dir, hold: m.grab ?? 0, hx: ax, hy: ay, ice: m.ice };
}
/** 타오르는 자리를 밟았다: 앗 뜨거! 하고 바깥으로 뛴다 */
const HOT = { n: 4, kb: 3, up: 3, stun: 260 };
export const BURN_MS = 620;
/** 자리에 터지는 것의 i 번째에 맞았다. (ax, ay) 는 그 자리의 가운데 */
function zoneBlow(m: Move, i: number, ax: number, ay: number, a: number, x: number, y: number): Blow {
  const z = m.zone!; const dx = x - ax; const dy = y - ay; const d = Math.sqrt(dx * dx + dy * dy); const out = d > 0.08 ? Math.atan2(dy, dx) : a; const base = { hold: 0, hx: ax, hy: ay }; if (i >= z.n) return { ...base, ...HOT, dir: out }; if (z.end && i === z.n - 1) return { ...base, ...z.end, dir: out };
  if (m.pull) return { ...base, n: m.n, kb: Math.min(5.5, d * 2.6), up: 0, stun: m.stun, dir: out + Math.PI }; return { ...base, n: m.n, kb: m.kb, up: m.up, stun: m.stun, dir: z.way === 'line' ? a + wrap(out - a) * 0.5 : out, ice: m.ice };
}
/** 자리에 터지는 것이 모두 몇 번인가 */
export const zoneN = (m: Move): number => m.zone!.n * (1 + (m.zone!.burn ?? 0));
/** i 번째가 터지는 자리와 때 (동작을 시작한 뒤 ms). 가운데까지의 거리는 act.c 에 실려 온다 */
export function zoneAt(m: Move, o: { t: number; x: number; y: number; a: number; c: number }, i: number): { x: number; y: number; t: number } {
  const z = m.zone!; const k = i % z.n; const t = m.wind + z.delay + k * z.every + Math.floor(i / z.n) * BURN_MS; const c = Math.cos(o.a); const s = Math.sin(o.a); if (z.way === 'line') { const d = (z.from ?? 1) + k * (z.gap ?? 1); return { x: o.x + c * d, y: o.y + s * d, t }; }
  const d = o.c * (z.far ?? 0); let x = o.x + c * d; let y = o.y + s * d; if (z.way === 'rain' && k) { const w = chanceOf(Math.round(o.t), k * 2) * Math.PI * 2; const r = (z.spread ?? 1) * Math.sqrt(0.15 + 0.85 * chanceOf(Math.round(o.t), k * 2 + 1)); x += Math.cos(w) * r; y += Math.sin(w) * r; } return { x, y, t };
}
export const zoneEnd = (m: Move): number => m.wind + m.zone!.delay + (m.zone!.n - 1) * m.zone!.every + (m.zone!.burn ?? 0) * BURN_MS;
/** 그 자리에 있으면 맞나 (안 적힌 것은 뛰어서 피한다) */
export const zoneHits = (r: number, tall: number | undefined, cx: number, cy: number, x: number, y: number, z: number): boolean => z > -1 && z < (tall ?? 0.75) && (x - cx) ** 2 + (y - cy) ** 2 < (r + 0.2) ** 2;
/** 링이 스스로 하는 일에 맞았다 */
const NATURE: Record<Danger['k'], { n: number; kb: number; up: number; stun: number; tall: number }> = { lava: { n: 12, kb: 5.4, up: 5, stun: 520, tall: 2 }, bolt: { n: 11, kb: 4, up: 5.4, stun: 620, tall: 9 }, spout: { n: 3, kb: 1.4, up: 10.6, stun: 700, tall: 2.4 }, steam: { n: 7, kb: 3.2, up: 7.4, stun: 560, tall: 2 } };
export const dangerTall = (d: Danger): number => NATURE[d.k].tall;
export const dangerBlow = (d: Danger, x: number, y: number): Blow => { const { tall: _t, ...w } = NATURE[d.k]; const dx = x - d.x; const dy = y - d.y; return { ...w, dir: dx * dx + dy * dy > 0.01 ? Math.atan2(dy, dx) : 0, hold: 0, hx: d.x, hy: d.y }; };
/** 힘이 없을수록 멀리 날아간다: 다 있으면 0.68배, 바닥이면 1.65배 */
export const farther = (hp: number): number => 0.68 + 0.97 * (1 - Math.max(0, Math.min(HP, hp)) / HP);
/** 몸이 맞는다. hp 는 맞은 뒤 남은 힘 */
export function hurt(b: Body, w: Blow, hp: number, arm: ArmId, T: number): void {
  const k = farther(hp) / ARMS[arm].weight; b.k = ''; b.c = 0; b.glide = 0; const cold = !!w.ice && T >= b.iced; b.ice = 0; const c = Math.cos(w.dir); const d = Math.sin(w.dir); b.a = wrap(w.dir + Math.PI); b.lit = T - b.lt < 1_500 ? b.lit + 1 : 1; b.lt = T;
  if (w.hold) { b.st = HELD; b.to = T + w.hold; b.hx = w.hx; b.hy = w.hy; b.px = c * w.kb * k; b.py = d * w.kb * k; b.pz = w.up * (0.85 + 0.15 * k); b.vx = b.vy = b.vz = 0; b.air = 1; b.lit = 0; return; }
  let { kb, up } = w; if (!up && b.lit >= 5 && !cold) { up = 4; kb = 5.6; } b.st = STUN; b.to = T + (w.ice && !cold ? 380 : w.stun); if (cold) { b.ice = b.to = T + w.ice!; b.iced = b.ice + 3_200; }
  if (up > 0) { b.vx = c * kb * k; b.vy = d * kb * k; b.vz = up * (0.86 + 0.14 * k); b.air = 1; b.z = Math.max(b.z, 0.05); b.fly = 1; b.to = T + Math.max(w.stun, 260 + 190 * k); if (b.z >= 0) b.hung = 0; b.jump = Math.max(b.jump, 1); b.lit = 0; }
  else { b.vx = c * kb; b.vy = d * kb; if (b.air) { b.vz = Math.max(b.vz, 2.4); b.fly = 1; } }
}
/** 휘두른 것이 닿나 */
export function touches(m: Move, ax: number, ay: number, az: number, a: number, x: number, y: number, z: number): boolean {
  if (m.low && z - az > 0.4) return false; if (z - az > 1.45 || z - az < -1.3) return false; const dx = x - ax; const dy = y - ay; const d2 = dx * dx + dy * dy; if (d2 > m.reach * m.reach) return false; if (m.arc > 3 || d2 < 0.4) return true; return Math.abs(wrap(Math.atan2(dy, dx) - a)) <= m.arc;
}
/** 던진 것이 s 초 뒤에 어디 있나 (i 번째) */
export function shotAt(m: Move, i: number, x0: number, y0: number, a: number, s: number): { x: number; y: number; z: number } { const q = m.shot!; const f = q.fan ?? 1; const d = a + (f > 1 ? (i / f - 0.5) * (q.spread ?? 1) + (q.spread ?? 1) / f / 2 : 0); const r = 0.5 + q.v * s; return { x: x0 + Math.cos(d) * r, y: y0 + Math.sin(d) * r, z: 0.85 + q.vz * s - (q.g / 2) * s * s }; }
/** 던진 것이 땅에 닿는 때 (초). 안 닿으면 날아가는 때 끝 */
export const shotEnd = (m: Move): number => { const q = m.shot!; const e = q.ms / 1000; if (!q.g) return e; const t = (q.vz + Math.sqrt(q.vz * q.vz + 2 * q.g * 0.85)) / q.g; return Math.min(e, t); };
