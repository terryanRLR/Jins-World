// 으라차차 링의 한 장면: 눈을 놓고, 링 · 사람 · 무기 · 날아가는 것 · 별과 먼지를 그린다. 무엇이 어디 있는지는 RingRun 이 안다. 그리는 바탕은 탱크의 gl.ts 를 같이 쓴다.
import { ARM_IDS, moveOf, type ArmId } from '../../engine/ring/arms';
import { FALL_MS, POP_R, type Drop } from '../../engine/ring';
import { S_CHARGE, S_GUARD, S_HANG } from '../../engine/ring/line';
import { edgeOf, inside, turned } from '../../engine/ring/rings';
import type { RingRun, Seen } from '../../engine/ring/run';
import { hex, lookM, persp, place, project, times, type Batch, type M4, type Painter, type V3 } from '../tank/gl';
import { inkOf } from '../tank/models';
import { Shades } from '../tank/scene';
import { BALLOON, BASKET, BIG_FRUIT, BOOT, CANOPY, CLOUD, COIL, FRUIT, GEAR, HOOD, LIMB, LOOKS, PAW, PUNCH, RICE, SASH, TORSO, TWIST, ringMesh, type Look } from './models';
import { poseOf } from './pose';

export interface Mover { face: number; color: V3; flash: number; bob: number; deadAt: number; fell: boolean }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; ms: number; s: number; grow: number; c: V3; a: number; g: number; add: boolean }
interface Wave { x: number; y: number; r: number; c: V3; at: number; ms: number }
const INK = 0.024; const SIZE = 1.12; const SUN: V3 = [-0.4, -0.55, 0.733]; const TAU = Math.PI * 2;
/** 내려다보는 각도 · 화각 */
const PIT = -0.78; const FOV = 0.72;
interface Part { b: Batch; ink: Batch }

export class Scene {
  private parts = new Map<string, Part>(); private ring: Batch; readonly look: Look; private bits: Bit[] = []; private waves: Wave[] = []; private buf = new Float32Array(9 * 6 * 1100); t = 0; VP: M4 = new Float32Array(16); /** 눈이 보는 곳 · 거리 */ cx = 0; cy = 0; dist = 0; private far: { x: number; y: number; z: number; s: number }[];
  constructor(readonly p: Painter, private R: RingRun, private full: boolean) {
    this.look = LOOKS[R.g.id]; this.ring = p.mesh(ringMesh(R.g)); const add = (k: string, d: Float32Array) => this.parts.set(k, { b: p.mesh(d), ink: p.mesh(inkOf(d)) }); for (const [k, d] of Object.entries({ TORSO, HOOD, BOOT, LIMB, PAW, BASKET, SASH, CANOPY, FRUIT, BIG_FRUIT, PUNCH, COIL, TWIST, RICE, BALLOON, CLOUD })) add(k, d); for (const a of ARM_IDS) add(a, GEAR[a]);
    let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; this.far = Array.from({ length: 22 }, () => { const a = rnd() * TAU; const r = R.g.R + 3 + rnd() * 16; return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: -5 - rnd() * 6, s: 1.2 + rnd() * 2.4 }; });
  }
  add(b: Partial<Bit> & { x: number; y: number; z: number; c: V3 }): void { if (this.bits.length < 420) this.bits.push({ vx: 0, vy: 0, vz: 0, age: 0, ms: 500, s: 0.2, grow: 0, a: 1, g: 0, add: false, ...b }); }
  private r(k = 1) { return (Math.random() * 2 - 1) * k; }
  star(x: number, y: number, z: number, colors: string[], n = 12, v = 3): void { for (let i = 0; i < n * (this.full ? 1 : 0.5); i++) this.add({ x, y, z, vx: this.r(v), vy: this.r(v), vz: 1 + Math.random() * v, s: 0.07 + Math.random() * 0.09, ms: 620, g: 9, c: hex(colors[i % colors.length]) }); }
  smack(x: number, y: number, z: number, big: boolean): void { this.add({ x, y, z, s: big ? 0.4 : 0.26, grow: big ? 5 : 3.4, ms: 130, c: hex('#fff8d6'), a: 0.95, add: true }); this.star(x, y, z, ['#ffe066', '#ffffff', '#ffa94d'], big ? 16 : 7, big ? 4.2 : 2.6); }
  dust(x: number, y: number, n = 6, c = '#ffffff', v = 1.6): void { for (let i = 0; i < n * (this.full ? 1 : 0.5); i++) this.add({ x: x + this.r(0.2), y: y + this.r(0.2), z: 0.1, vx: this.r(v), vy: this.r(v), vz: 0.4 + Math.random() * 0.7, s: 0.13, grow: 0.5, ms: 380 + Math.random() * 200, c: hex(c), a: 0.55 }); }
  wave(x: number, y: number, r: number, c: string, ms = 320): void { this.waves.push({ x, y, r, c: hex(c), at: this.t, ms }); if (this.waves.length > 20) this.waves.shift(); }
  splash(x: number, y: number): void { this.wave(x, y, POP_R, '#4dabf7', 420); for (let i = 0; i < (this.full ? 22 : 10); i++) this.add({ x, y, z: 0.4, vx: this.r(3.6), vy: this.r(3.6), vz: 2 + Math.random() * 3.6, s: 0.1 + Math.random() * 0.1, ms: 760, g: 12, c: hex(i % 2 ? '#a5d8ff' : '#4dabf7'), a: 0.9 }); }
  trail(x: number, y: number, z: number): void { this.add({ x: x + this.r(0.1), y: y + this.r(0.1), z: z + 0.5, s: 0.16, grow: 0.35, ms: 330, c: hex('#ffffff'), a: 0.5 }); }

  /** 눈 놓기: 볼 사람들이 다 들어오게. px · py 는 화면에서 단추와 글자가 가리는 몫 */
  aim(list: { x: number; y: number; me: boolean }[], w: number, h: number, dt: number, o: { top: number; bottom: number; all: boolean }): void {
    const R = this.R.g.R; const me = list.find((l) => l.me); if (me && !o.all) list = [me, ...list.filter((l) => !l.me).sort((a, b) => (a.x - me.x) ** 2 + (a.y - me.y) ** 2 - (b.x - me.x) ** 2 - (b.y - me.y) ** 2).slice(0, 2)]; let cx = 0; let cy = 0; let hw = R + 0.7; let hh = R + 0.7;
    if (!o.all && list.length) { const mx = list.reduce((a, l) => a + l.x, 0) / list.length; const my = list.reduce((a, l) => a + l.y, 0) / list.length; cx = me ? me.x * 0.55 + mx * 0.45 : mx; cy = me ? me.y * 0.55 + my * 0.45 : my; hw = Math.min(R * 0.86, Math.max(3.7, ...list.map((l) => Math.abs(l.x - cx) + 1.3))); hh = Math.min(R + 0.9, Math.max(3.2, ...list.map((l) => Math.abs(l.y - cy) + 1.4))); if (me) { cx = Math.max(me.x - hw + 1.2, Math.min(me.x + hw - 1.2, cx)); cy = Math.max(me.y - hh + 1.2, Math.min(me.y + hh - 1.2, cy)); } }
    const t = Math.tan(FOV / 2); const free = Math.max(0.42, 1 - o.top - o.bottom); const dist = Math.max(hw / (t * (w / h)), (hh * Math.sin(-PIT)) / (t * free) + hh * 0.35, 6.5); const shift = ((o.bottom - o.top) * t * dist) / Math.sin(-PIT); const k = this.dist ? Math.min(1, dt / 260) : 1; this.cx += (cx - this.cx) * k; this.cy += (cy - shift - this.cy) * k; this.dist += (dist - this.dist) * (this.dist ? Math.min(1, dt / 420) : 1);
  }
  draw(W: number, H: number, all: { s: Seen; m: Mover }[], T: number, dt: number, o: { shake: number; drops: Drop[]; aim?: { x: number; y: number } | null; me: string }): void {
    const p = this.p; const L = this.look; const R = this.R; this.t += dt; const yaw = Math.PI / 2 + (o.shake ? this.r(0.0035) * o.shake : 0); const pit = PIT + (o.shake ? this.r(0.0035) * o.shake : 0); const eye: V3 = [this.cx, this.cy - Math.cos(PIT) * this.dist, 0.5 + Math.sin(-PIT) * this.dist]; this.VP = times(persp(FOV, W / H, 0.5, 120), lookM(eye, yaw, pit)); p.begin(W, H, this.VP, eye, { sun: SUN, amb: L.amb, fog: L.fog, near: 26, far: 70 });
    p.water(-13, L.sea[0], L.sea[1], this.t / 2600, 0, 0); for (const c of this.far) { const x = c.x + Math.sin(this.t / 9000 + c.s) * 1.2; p.draw(this.parts.get('CLOUD')!.b, place(x, c.y, c.z, 1.57, 0, 0, c.s), { glow: [L.sea[1][0], L.sea[1][1], L.sea[1][2], 0.45] }); } p.draw(this.ring, place(0, 0, 0, turned(R.g, T)));
    const sh = new Shades(this.buf); const camR: V3 = [1, 0, 0]; const up: V3 = [0, -Math.sin(PIT), Math.cos(PIT)];
    // 바닥에 붙는 것: 그림자 · 내 자리 · 휘두르는 넓이 · 떨어질 자리
    for (const { s, m } of all) { if (s.dead || !inside(R.g, s.x, s.y) || s.z < -0.1) continue; const q = Math.max(0.35, 1 - s.z * 0.16); sh.flat(s.x, s.y, 0.045, 0.5 * q, [0.1, 0.06, 0.16], 0.42); const mine = s.seat === o.me; sh.ring(s.x, s.y, 0.05, 0.56, mine ? 0.13 : 0.08, mine ? [1, 0.88, 0.3] : m.color, mine ? 1 : 0.85); if (mine) { const a = s.a; const tip = (d: number, w: number): [number, number] => [s.x + Math.cos(a) * d - Math.sin(a) * w, s.y + Math.sin(a) * d + Math.cos(a) * w]; sh.tri([...tip(0.92, 0), 0.055], [...tip(0.64, 0.2), 0.055], [...tip(0.64, -0.2), 0.055], [1, 0.88, 0.3], 1); } this.sweep(sh, s, T); }
    for (const w of this.waves) { const q = (this.t - w.at) / w.ms; if (q < 1) sh.ring(w.x, w.y, 0.07, w.r * (0.25 + 0.75 * Math.sqrt(q)), 0.22 * (1 - q * 0.6), w.c, 0.95 * (1 - q)); } this.waves = this.waves.filter((w) => this.t - w.at < w.ms);
    for (const d of o.drops) { const f = Math.max(0, Math.min(1, (d.t - T) / FALL_MS)); if (d.k === 'pop') { sh.ring(d.x, d.y, 0.06, POP_R, 0.1, [0.2, 0.6, 1], 0.9); sh.flat(d.x, d.y, 0.05, POP_R * (1 - f), [0.2, 0.6, 1], 0.35); } else sh.flat(d.x, d.y, 0.05, 0.45 - f * 0.2, [0.1, 0.06, 0.16], 0.4); }
    if (o.aim) { sh.ring(o.aim.x, o.aim.y, 0.08, POP_R, 0.12, [1, 0.88, 0.3], 1); sh.flat(o.aim.x, o.aim.y, 0.07, 0.25, [1, 0.88, 0.3], 0.9); } p.smoke(this.buf, sh.n);
    for (const d of o.drops) { const f = Math.max(0, (d.t - T) / FALL_MS); const b = this.parts.get(d.k === 'rice' ? 'RICE' : 'BALLOON')!; if (d.k === 'pop' && f <= 0) continue; p.draw(b.b, place(d.x, d.y, f * f * 9 + (f <= 0 ? 0.08 + Math.sin(this.t / 260) * 0.06 : 0), d.k === 'rice' ? this.t / 700 : 0, 0, 0, 1.05), { line: INK, ink: b.ink }); }
    const face: number[] = []; for (const { s, m } of all) this.person(s, m, T, camR, up, face, o.me);
    for (const f of R.shots(T)) this.flying(f); p.faces(face); this.smoke(dt, camR, up);
  }
  /** 휘두르는 넓이를 바닥에 옅게: 어디까지 닿는지 보인다 */
  private sweep(sh: Shades, s: Seen, T: number): void {
    const m = s.k ? moveOf(s.arm, s.k) : null; if (!m || m.shot || m.guard || !m.reach) return; const q = (T - s.kt - m.wind) / m.live; if (q < -0.35 || q > 1.5) return; const a = 0.5 * (q < 0 ? 0.35 : q < 1 ? 1 : 1 - (q - 1) * 2); if (m.arc > 3) { sh.ring(s.x, s.y, 0.06, m.reach, 0.22, [1, 1, 1], a); return; } const n = Math.max(3, Math.round(m.arc * 6)); for (let i = 0; i < n; i++) { const u = s.a - m.arc + (i / n) * m.arc * 2; const v = s.a - m.arc + ((i + 1) / n) * m.arc * 2; const P = (t: number, r: number): V3 => [s.x + Math.cos(t) * r, s.y + Math.sin(t) * r, 0.06]; sh.tri(P(u, 0.4), P(u, m.reach), P(v, m.reach), [1, 1, 1], a); sh.tri(P(u, 0.4), P(v, m.reach), P(v, 0.4), [1, 1, 1], a); }
  }
  private person(s: Seen, m: Mover, T: number, camR: V3, up: V3, face: number[], me: string): void {
    const p = this.p; if (s.z < -6 || (s.dead && m.fell)) return; const gone = s.dead ? (this.t - m.deadAt) / 620 : 0; if (gone >= 1) return; const o = poseOf(s, T, this.t, m.bob); const blink = s.safe && !s.dead && T > 0 && Math.floor(this.t / 90) % 3 === 0; const k = SIZE * (1 - gone * 0.7); const charge = s.s === S_CHARGE || s.k === 'c' ? s.c : 0;
    const glow: [number, number, number, number] = m.flash > 0 ? [1, 1, 1, Math.min(0.9, m.flash)] : blink ? [1, 1, 1, 0.55] : charge > 0.05 ? [1, 0.75, 0.2, charge * (0.28 + 0.2 * Math.sin(this.t / 40))] : s.s === S_GUARD ? [0.6, 0.85, 1, 0.3] : [0, 0, 0, 0]; const z = s.z + o.up + gone * 2.4; const line = INK; const paint = m.color;
    const B = place(s.x, s.y, z, s.a + o.spin, o.lean, o.roll, k, k * o.flat); const D = (part: string, M: M4) => { const q = this.parts.get(part)!; p.draw(q.b, times(B, M), { paint, glow, line, ink: q.ink }); };
    D('TORSO', place(0, 0, 0)); if (s.arm === 'ssireum') D('SASH', place(0, 0, 0)); D('HOOD', place(0.02, 0, 1.34)); D('BOOT', place(o.fr[0], -0.17, o.fr[1])); D('BOOT', place(o.fl[0], 0.17, o.fl[1]));
    for (const [h, y] of [[o.R, -0.27], [o.L, 0.27]] as [V3, number][]) { const a: V3 = [0, y, 0.9]; const d: V3 = [h[0] - a[0], h[1] - a[1], h[2] - a[2]]; const len = Math.hypot(...d) || 0.01; const M = place(a[0], a[1], a[2], Math.atan2(d[1], d[0]), Math.asin(d[2] / len)); const S = new Float32Array(M); S[0] *= len; S[1] *= len; S[2] *= len; D('LIMB', S); if (s.arm !== 'spring' && s.arm !== 'ssireum') D('PAW', place(h[0], h[1], h[2])); }
    const g = place(o.R[0], o.R[1], o.R[2], o.gw, o.gp); if (s.s !== S_HANG) { if (s.arm === 'spring' || s.arm === 'ssireum') { const out = s.arm === 'spring' && s.k === 's' && T - s.kt > 230; if (!out) D(s.arm, place(o.R[0] - 0.08, o.R[1], o.R[2], o.gw, o.gp)); D(s.arm, place(o.L[0] - 0.08, o.L[1], o.L[2], o.gw, o.gp)); } else if (s.arm === 'umb' && o.open) D('CANOPY', g); else if (s.arm === 'gyul') { const mv = s.k ? moveOf('gyul', s.k) : null; if (!mv || T - s.kt < mv.wind) D(s.k === 'h' || charge ? 'BIG_FRUIT' : 'gyul', charge || s.k === 'h' ? times(g, place(0.2, 0, 0.1, 0, 0, 0, 0.5 + charge * 0.5)) : g); D('BASKET', place(o.L[0], o.L[1] + 0.1, o.L[2])); } else D(s.arm, g); }
    // 나올 때 매달린 고무줄
    if (s.z > 0.6 && s.safe && s.v < 1.5 && !s.k) { const q = this.parts.get('LIMB')!; const M = place(s.x, s.y, z + 1.5, 0, Math.PI / 2, 0, 0.5); M[0] *= 24; M[1] *= 24; M[2] *= 24; p.draw(q.b, M, { paint: [1, 0.42, 0.42] }); }
    const c = [B[0] * 0.02 + B[8] * 1.34 + B[12], B[1] * 0.02 + B[9] * 1.34 + B[13], B[2] * 0.02 + B[10] * 1.34 + B[14]]; const z0 = (s.seat === me ? 0.4 : 0.38) * k; const fwd: V3 = [0, -Math.cos(PIT), -Math.sin(PIT)]; const f = 0.5 * k; const e = m.face; const u0 = (e % 4) / 4; const v0 = Math.floor(e / 4) / 2; const ct = Math.cos(o.tw); const st = Math.sin(o.tw); const nudge = Math.cos(s.a) * 0.05;
    const Q = (a: number, b: number): number[] => { const i = a * ct - b * st; const j = a * st + b * ct; return [c[0] + nudge + fwd[0] * f + (camR[0] * i + up[0] * j) * z0, c[1] + fwd[1] * f + (camR[1] * i + up[1] * j) * z0, c[2] + fwd[2] * f + (camR[2] * i + up[2] * j) * z0, u0 + (a * 0.5 + 0.5) / 4, v0 + (0.5 - b * 0.5) / 2]; }; face.push(...Q(-1, -1), ...Q(1, -1), ...Q(1, 1), ...Q(-1, -1), ...Q(1, 1), ...Q(-1, 1));
  }
  private flying(f: { arm: ArmId; k: string; x: number; y: number; z: number; a: number; s: number; i: number }): void {
    const p = this.p; const D = (part: string, M: M4, alpha = 1) => { const q = this.parts.get(part)!; p.draw(q.b, M, alpha < 1 ? { alpha } : { line: INK, ink: q.ink }); }; if (f.arm === 'fan') { D('TWIST', place(f.x, f.y, 0, this.t / 70, 0, 0, 1), 0.78); if (this.full) this.dust(f.x, f.y, 1); return; }
    if (f.arm === 'spring') { D('PUNCH', place(f.x, f.y, f.z, f.a, 0, 0, 1.15)); const n = Math.min(8, Math.floor(f.s * 22)); for (let i = 1; i <= n; i++) D('COIL', place(f.x - Math.cos(f.a) * (0.5 + i * 0.26), f.y - Math.sin(f.a) * (0.5 + i * 0.26), f.z + Math.sin(i * 1.2 + this.t / 40) * 0.03, f.a)); return; }
    D(f.k === 'h' ? 'BIG_FRUIT' : 'FRUIT', place(f.x, f.y, f.z, this.t / 60 + f.i, this.t / 90, 0, f.k === 's' ? 1.3 : 1.15)); if (f.k === 'h') { const e = edgeOf(this.R.g, f.x, f.y); if (e.d > 0 && this.full) this.add({ x: f.x, y: f.y, z: f.z, s: 0.14, grow: 0.2, ms: 260, c: hex('#ffd8a8'), a: 0.6 }); }
  }
  private smoke(dt: number, r: V3, u: V3): void { const s = dt / 1000; for (const add of [false, true]) { const sh = new Shades(this.buf); for (const b of this.bits) { if (b.add !== add) continue; if (!add || dt) { b.x += b.vx * s; b.y += b.vy * s; b.vz -= b.g * s; b.z += b.vz * s; b.age += dt; } const q = b.age / b.ms; if (q < 1) sh.face(b.x, b.y, b.z, r, u, b.s + b.grow * s * 0 + b.grow * (b.age / 1000), b.c, b.a * (1 - q * q)); } this.p.smoke(this.buf, sh.n, add); } this.bits = this.bits.filter((b) => b.age < b.ms); }
  /** 무기 고르기에 쓸 사진 */
  portrait(arm: ArmId, W: number, H: number, color: V3, back: [V3, V3]): void {
    const p = this.p; const eye: V3 = [2.5, 1.5, 1.65]; const VP = times(persp(0.72, W / H, 0.1, 50), lookM(eye, Math.atan2(-eye[1], -eye[0]), -0.25)); p.begin(W, H, VP, eye, { sun: [0.5, 0.3, 0.8], amb: [0.68, 0.68, 0.72], fog: back[1], near: 40, far: 60 }); p.heaven(back[0], back[1], 0.2, 1); const s: Seen = { seat: '', arm, side: 0, x: 0, y: 0, z: 0, a: 0, v: 0, s: 0, k: '', kt: 0, c: 0, dead: false, safe: false, hp: 100, me: false, fly: 0 }; const o = poseOf(s, 0, 0, 0); const B = place(-0.1, arm === 'fan' || arm === 'pan' ? 0.35 : 0.15, 0, -0.35, 0, 0, 1); const D = (part: string, M: M4) => { const q = this.parts.get(part)!; p.draw(q.b, times(B, M), { paint: color, line: INK, ink: q.ink }); };
    const two = arm === 'spring' || arm === 'ssireum'; if (!two && arm !== 'gyul') { o.R = [0.35, -0.42, 0.86]; o.gw = -0.5; o.gp = 0.82; } D('TORSO', place(0, 0, 0)); if (arm === 'ssireum') D('SASH', place(0, 0, 0)); D('HOOD', place(0.02, 0, 1.34)); D('BOOT', place(0.05, -0.17, 0)); D('BOOT', place(-0.05, 0.17, 0)); for (const [h, y] of [[o.R, -0.27], [o.L, 0.27]] as [V3, number][]) { const d: V3 = [h[0], h[1] - y, h[2] - 0.9]; const len = Math.hypot(...d); const S = place(0, y, 0.9, Math.atan2(d[1], d[0]), Math.asin(d[2] / len)); S[0] *= len; S[1] *= len; S[2] *= len; D('LIMB', S); if (!two) D('PAW', place(...h)); }
    if (two) for (const h of [o.R, o.L]) D(arm, place(h[0] - 0.08, h[1], h[2], 0, 0)); else D(arm, place(o.R[0], o.R[1], o.R[2], o.gw, o.gp)); if (arm === 'gyul') D('BASKET', place(o.L[0], o.L[1] + 0.1, o.L[2]));
    for (const y of [-0.15, 0.15]) p.draw(this.parts.get('PAW')!.b, times(B, place(0.42, y, 1.38, 0, 0, 0, 0.45)), { glow: [0.17, 0.11, 0.2, 1] });
  }
  at(x: number, y: number, z: number, w: number, h: number): { x: number; y: number; d: number } | null { return project(this.VP, x, y, z, w, h); }
  /** 화면의 점이 바닥 어디인가 (구름 위에서 던질 때) */
  floor(px: number, py: number, w: number, h: number): { x: number; y: number } { const t = Math.tan(FOV / 2); const u = (px / w) * 2 - 1; const v = 1 - (py / h) * 2; const f: V3 = [0, Math.cos(PIT), Math.sin(PIT)]; const up: V3 = [0, -Math.sin(PIT), Math.cos(PIT)]; const d: V3 = [u * t * (w / h), f[1] + up[1] * v * t, f[2] + up[2] * v * t]; const ez = 0.5 + Math.sin(-PIT) * this.dist; const k = -ez / Math.min(-0.05, d[2]); return { x: this.cx + d[0] * k, y: this.cy - Math.cos(PIT) * this.dist + d[1] * k }; }
}
