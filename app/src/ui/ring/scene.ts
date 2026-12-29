// 으라차차 링의 한 장면: 눈을 놓고, 링 · 사람 · 무기 · 날아가는 것 · 별과 먼지를 그린다. 무엇이 어디 있는지는 RingRun 이 안다. 그리는 바탕은 탱크의 gl.ts 를 같이 쓴다.
import { ARM_IDS, moveOf, type ArmId, type Look as Burst } from '../../engine/ring/arms';
import { FALL_MS, POP_R, type Drop } from '../../engine/ring';
import { S_CHARGE, S_GUARD, S_HANG, S_ICE } from '../../engine/ring/line';
import { edgeOf, inside, innerOf, tideOf, turned, windOf } from '../../engine/ring/rings';
import type { Mark, RingRun, Seen } from '../../engine/ring/run';
import { hex, lookM, persp, place, project, times, withFine, type Batch, type M4, type Model, type Painter, type V3 } from '../tank/gl';
import { inkOf } from '../tank/models';
import type { Spec } from '../gfx';
import { Shades } from '../tank/scene';
import { DRAGON, EMBER, FLAME, GUSH, ICEBOX, SLASH, SPIKES, STAR, WING, ZAP, decorOf, lipOf, rimOf } from './dream';
import { BALLOON, BASKET, BIG_FRUIT, BODY, BOOT, CANOPY, CLOUD, COIL, FRUIT, GEAR, LIMB, LOOKS, PAW, PUNCH, RICE, SASH, TWIST, ringMesh, type Look } from './models';
import { HUG, PAIR, poseOf } from './pose';

export interface Mover { face: number; color: V3; flash: number; bob: number; deadAt: number; fell: boolean }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; ms: number; s: number; grow: number; c: V3; a: number; g: number; add: boolean }
interface Wave { x: number; y: number; r: number; c: V3; at: number; ms: number }
const INK = 0.024; const SIZE = 1.12; const SUN: V3 = [-0.4, -0.55, 0.733]; const TAU = Math.PI * 2;
/** 내려다보는 각도 · 화각 */
const PIT = -0.78; const FOV = 0.72;
/** 터진 뒤에 잠깐 남는 것 */
interface Fx { look: Burst; x: number; y: number; r: number; at: number; ms: number; turn: number }
/** 터지는 것마다의 색: 바닥에 미리 보이는 동그라미도 이 색 */
export const TINT: Record<Burst, [string, string]> = { fire: ['#ff7a1a', '#ffd43b'], pillar: ['#ff5a1a', '#ffd43b'], ball: ['#ff7a1a', '#ffd43b'], dragon: ['#ff4a2a', '#ffc02e'], bolt: ['#ffe14a', '#fffbe0'], frost: ['#74c0fc', '#e3f6ff'], meteor: ['#ffd93b', '#ffffff'], stars: ['#ffe066', '#ffd6ff'], hole: ['#9a5cff', '#e5c8ff'], lift: ['#cc7dff', '#ffffff'], lava: ['#ff5a1a', '#ffc02e'], spout: ['#4dabf7', '#ffffff'], steam: ['#ffb38a', '#ffffff'] };
/** 휘두른 자리가 바닥에 남기는 색 */
const SWEEP: Partial<Record<ArmId, V3>> = { flame: hex('#ff9a3c'), drag: hex('#ff9a3c'), bolt: hex('#ffe14a'), frost: hex('#a5dcff'), star: hex('#ffe066'), grav: hex('#cc9bff'), shade: hex('#b9c2ff'), rocket: hex('#ffb38a') };

export class Scene {
  private parts = new Map<string, Batch>(); private ring: Batch | null = null; readonly look: Look; private bits: Bit[] = []; private waves: Wave[] = []; private buf = new Float32Array(9 * 6 * 1700); private fxs: Fx[] = []; private decor: Batch | null = null; private rim: Batch | null = null; private lip: Batch | null = null; private iced: M4[] = []; private spark = 0; private tick = false; /** 이번 장면에서 몸을 흔들 만큼 */ quake = 0; t = 0; VP: M4 = new Float32Array(16); /** 눈이 보는 곳 · 거리 */ cx = 0; cy = 0; dist = 0; private far: { x: number; y: number; z: number; s: number }[];
  private bitsK = 1;
  constructor(readonly p: Painter, private R: RingRun, public spec: Spec) {
    this.look = LOOKS[R.g.id]; this.setSpec(spec);
    let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; this.far = Array.from({ length: 22 }, () => { const a = rnd() * TAU; const r = R.g.R1 + 3 + rnd() * 16; return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: -5 - rnd() * 6, s: 1.2 + rnd() * 2.4 }; });
  }
  /** 그리는 단계를 정한다 (ui/gfx.ts). 도는 중에 바뀌어도 된다 */
  setSpec(spec: Spec): void {
    const p = this.p; this.spec = spec; this.bitsK = spec.bits; p.rich = spec.sea; for (const b of [...this.parts.values(), this.ring, this.decor, this.rim, this.lip]) if (b) p.drop(b); this.parts.clear(); const g = this.R.g;
    withFine(spec.fine, () => { this.ring = p.mesh(ringMesh(g)); const deco = decorOf(g); this.decor = deco && p.mesh(deco); this.rim = g.id === 'temple' ? p.mesh(rimOf(g)) : null; this.lip = g.id === 'temple' ? p.mesh(lipOf(g)) : null; });
    const add = (k: string, m: Model, fine: number, ink: boolean) => { const d = m(fine); this.parts.set(k, p.mesh(d, undefined, ink ? inkOf(d) : undefined)); }; for (const [k, m] of Object.entries({ BODY, BOOT, LIMB, PAW, SASH, CLOUD })) add(k, m, spec.fine, k === 'CLOUD' || k === 'BODY' || k === 'SASH' ? spec.ink > 0 && k !== 'CLOUD' : spec.ink > 1);
    // 무기와 터지는 것은 덜 줄인다: 무엇인지 한눈에 보여야 한다
    for (const [k, m] of Object.entries({ BASKET, CANOPY, FRUIT, BIG_FRUIT, PUNCH, COIL, TWIST, RICE, BALLOON, FLAME, SLASH, ZAP, SPIKES, ICEBOX, STAR, EMBER, GUSH, DRAGON, WING, ...GEAR })) add(k, m, spec.gear, spec.ink > 0);
  }
  add(b: Partial<Bit> & { x: number; y: number; z: number; c: V3 }): void { if (this.bits.length < 420 * this.bitsK) this.bits.push({ vx: 0, vy: 0, vz: 0, age: 0, ms: 500, s: 0.2, grow: 0, a: 1, g: 0, add: false, ...b }); }
  /** 테두리 두께: 몸과 무기 · 팔다리 */
  private get line(): number { return this.spec.ink > 0 ? INK : 0; }
  private get thin(): number { return this.spec.ink > 1 ? INK : 0; }
  private r(k = 1) { return (Math.random() * 2 - 1) * k; }
  star(x: number, y: number, z: number, colors: string[], n = 12, v = 3): void { for (let i = 0; i < n * this.bitsK; i++) this.add({ x, y, z, vx: this.r(v), vy: this.r(v), vz: 1 + Math.random() * v, s: 0.07 + Math.random() * 0.09, ms: 620, g: 9, c: hex(colors[i % colors.length]) }); }
  smack(x: number, y: number, z: number, big: boolean): void { this.add({ x, y, z, s: big ? 0.4 : 0.26, grow: big ? 5 : 3.4, ms: 130, c: hex('#fff8d6'), a: 0.95, add: true }); this.star(x, y, z, ['#ffe066', '#ffffff', '#ffa94d'], big ? 16 : 7, big ? 4.2 : 2.6); }
  dust(x: number, y: number, n = 6, c = '#ffffff', v = 1.6): void { for (let i = 0; i < n * this.bitsK; i++) this.add({ x: x + this.r(0.2), y: y + this.r(0.2), z: 0.1, vx: this.r(v), vy: this.r(v), vz: 0.4 + Math.random() * 0.7, s: 0.13, grow: 0.5, ms: 380 + Math.random() * 200, c: hex(c), a: 0.55 }); }
  wave(x: number, y: number, r: number, c: string, ms = 320): void { this.waves.push({ x, y, r, c: hex(c), at: this.t, ms }); if (this.waves.length > 20) this.waves.shift(); }
  splash(x: number, y: number): void { this.wave(x, y, POP_R, '#4dabf7', 420); for (let i = 0; i < 22 * this.bitsK; i++) this.add({ x, y, z: 0.4, vx: this.r(3.6), vy: this.r(3.6), vz: 2 + Math.random() * 3.6, s: 0.1 + Math.random() * 0.1, ms: 760, g: 12, c: hex(i % 2 ? '#a5d8ff' : '#4dabf7'), a: 0.9 }); }
  trail(x: number, y: number, z: number): void { this.add({ x: x + this.r(0.1), y: y + this.r(0.1), z: z + 0.5, s: 0.16, grow: 0.35, ms: 330, c: hex('#ffffff'), a: 0.5 }); }

  /** 바닥에서 터졌다. 번쩍이는 것은 그 자리에서만, 천천히 사라지게 (화면 전체를 번쩍이지 않는다) */
  burst(look: Burst, x: number, y: number, r: number, last: boolean, hot: boolean): void {
    const [a, b] = TINT[look]; const fx = (ms: number) => { this.fxs.push({ look, x, y, r, at: this.t, ms, turn: Math.random() * TAU }); if (this.fxs.length > 26) this.fxs.shift(); };
    if (hot) { this.star(x, y, 0.3, [a, b], 5, 2); return; }
    switch (look) {
      case 'fire': case 'pillar': case 'dragon': fx(look === 'pillar' ? 620 : 420); this.wave(x, y, r, a, 300); this.star(x, y, 0.4, [a, b], look === 'pillar' ? 7 : 5, 3); break;
      case 'ball': this.wave(x, y, r * 1.1, a, 420); this.star(x, y, 0.4, [a, b, '#ffffff'], 18, 4); break;
      case 'bolt': fx(360); this.wave(x, y, r, a, 380); this.star(x, y, 0.3, [a, b], 11, 4); break;
      case 'frost': fx(620); if (last) this.wave(x, y, r, a, 380); this.star(x, y, 0.4, [a, b], r > 2 ? 14 : 4, 2.6); break;
      case 'meteor': this.wave(x, y, r * 1.15, a, 520); this.wave(x, y, r * 0.7, '#ffffff', 380); this.star(x, y, 0.5, [a, b, '#ffa94d'], r > 2 ? 34 : 18, r > 2 ? 6 : 4); this.dust(x, y, r > 2 ? 16 : 8, '#ffe8a3', 3); break;
      case 'stars': this.wave(x, y, r, a, 300); this.star(x, y, 0.4, [a, b], 7, 2.6); break;
      case 'hole': fx(last ? 420 : 240); if (last) { this.wave(x, y, r * 1.1, '#cc9bff', 420); this.star(x, y, 0.8, [a, b, '#ffffff'], 18, 5); } break;
      case 'lift': this.wave(x, y, r, last ? '#ffffff' : a, 520); for (let i = 0; i < 20 * this.bitsK; i++) { const w = Math.random() * TAU; const d = Math.sqrt(Math.random()) * r; this.add({ x: x + Math.cos(w) * d, y: y + Math.sin(w) * d, z: last ? 2.6 : 0.1, vz: last ? -7 : 3 + Math.random() * 3, s: 0.09, ms: 620, c: hex(i % 2 ? a : b), a: 0.9 }); } break;
      case 'lava': this.wave(x, y, r * 1.1, a, 460); this.star(x, y, 0.4, [a, b, '#5a3434'], 18, 4.4); this.dust(x, y, 6, '#ffb38a', 2); fx(500); break;
      case 'spout': fx(950); this.wave(x, y, r * 1.15, a, 520); for (let i = 0; i < 20 * this.bitsK; i++) this.add({ x, y, z: 2.8, vx: this.r(3), vy: this.r(3), vz: 3 + Math.random() * 3, s: 0.11, ms: 900, g: 12, c: hex(i % 2 ? '#a5d8ff' : '#ffffff'), a: 0.9 }); break;
      case 'steam': this.wave(x, y, r, a, 380); for (let i = 0; i < 12 * this.bitsK; i++) this.add({ x: x + this.r(0.25), y: y + this.r(0.25), z: 0.1 + i * 0.16, vx: this.r(0.5), vy: this.r(0.5), vz: 4 + Math.random() * 3, s: 0.24, grow: 0.8, ms: 560 + i * 30, c: hex('#ffffff'), a: 0.5 }); break;
    }
  }
  /** 얼음이 깨졌다 */
  shatter(x: number, y: number, z: number): void { this.star(x, y, z + 0.8, ['#e3f6ff', '#8fd0ff', '#ffffff'], 16, 3.4); }

  /** 눈 놓기: 볼 사람들이 다 들어오게. px · py 는 화면에서 단추와 글자가 가리는 몫 */
  aim(list: { x: number; y: number; me: boolean }[], w: number, h: number, dt: number, o: { top: number; bottom: number; all: boolean }): void {
    const R = this.R.g.R1; const me = list.find((l) => l.me); if (me && !o.all) list = [me, ...list.filter((l) => !l.me).sort((a, b) => (a.x - me.x) ** 2 + (a.y - me.y) ** 2 - (b.x - me.x) ** 2 - (b.y - me.y) ** 2).slice(0, 2)]; let cx = 0; let cy = 0; let hw = R + 0.7; let hh = R + 0.7;
    if (!o.all && list.length) { const mx = list.reduce((a, l) => a + l.x, 0) / list.length; const my = list.reduce((a, l) => a + l.y, 0) / list.length; cx = me ? me.x * 0.55 + mx * 0.45 : mx; cy = me ? me.y * 0.55 + my * 0.45 : my; hw = Math.min(R * 0.86, Math.max(3.7, ...list.map((l) => Math.abs(l.x - cx) + 1.3))); hh = Math.min(R + 0.9, Math.max(3.2, ...list.map((l) => Math.abs(l.y - cy) + 1.4))); if (me) { cx = Math.max(me.x - hw + 1.2, Math.min(me.x + hw - 1.2, cx)); cy = Math.max(me.y - hh + 1.2, Math.min(me.y + hh - 1.2, cy)); } }
    const t = Math.tan(FOV / 2); const free = Math.max(0.42, 1 - o.top - o.bottom); const dist = Math.max(hw / (t * (w / h)), (hh * Math.sin(-PIT)) / (t * free) + hh * 0.35, 6.5); const shift = ((o.bottom - o.top) * t * dist) / Math.sin(-PIT); const k = this.dist ? Math.min(1, dt / 260) : 1; this.cx += (cx - this.cx) * k; this.cy += (cy - shift - this.cy) * k; this.dist += (dist - this.dist) * (this.dist ? Math.min(1, dt / 420) : 1);
  }
  draw(W: number, H: number, all: { s: Seen; m: Mover }[], T: number, dt: number, o: { shake: number; drops: Drop[]; aim?: { x: number; y: number } | null; me: string }): void {
    const p = this.p; const L = this.look; const R = this.R; this.t += dt; const yaw = Math.PI / 2 + (o.shake ? this.r(0.0035) * o.shake : 0); const pit = PIT + (o.shake ? this.r(0.0035) * o.shake : 0); const eye: V3 = [this.cx, this.cy - Math.cos(PIT) * this.dist, 0.5 + Math.sin(-PIT) * this.dist]; this.VP = times(persp(FOV, W / H, 0.5, 120), lookM(eye, yaw, pit)); p.begin(W, H, this.VP, eye, { sun: SUN, amb: L.amb, fog: L.fog, near: 26, far: 70 });
    const tide = tideOf(R.g, T); const jit = tide.shake && this.bitsK > 0.3 ? this.r(0.02) * tide.shake : 0; if (this.ring) p.draw(this.ring, place(0, 0, 0, turned(R.g, T))); if (this.decor) p.draw(this.decor, place(0, 0, 0));
    if (this.rim) { const warn = tide.shake ? 0.26 + 0.2 * Math.sin(T / 190) * tide.shake : 0; const z = tide.back ? -7 * (1 - tide.back) ** 2 : tide.gone >= 0 ? -5.5 * (tide.gone / 1000) ** 2 : 0; if (z > -14) p.draw(this.rim, place(jit, jit, z, 0, tide.gone > 0 ? tide.gone * 0.00012 : 0), warn > 0.01 ? { glow: [1, 0.35, 0.2, warn] } : {}); if (tide.gone >= 0 && this.lip) p.draw(this.lip, place(0, 0, 0)); }
    // 멀리 있는 것은 나중에: 링에 가려지는 점은 칠하지 않게 된다. 화면 밖 구름은 건너뛴다
    const cloud = this.parts.get('CLOUD')!; const glow: [number, number, number, number] = [L.sea[1][0], L.sea[1][1], L.sea[1][2], 0.45]; const step = this.spec.ink ? 1 : 2; for (let i = 0; i < this.far.length; i += step) { const c = this.far[i]; const x = c.x + Math.sin(this.t / 9000 + c.s) * 1.2; const q = project(this.VP, x, c.y, c.z, 1, 1); const pad = q ? (c.s * 1.2) / q.d : 0; if (!q || q.x < -pad || q.x > 1 + pad || q.y < -pad || q.y > 1 + pad) continue; p.draw(cloud, place(x, c.y, c.z, 1.57, 0, 0, c.s), { glow }); }
    p.water(-13, L.sea[0], L.sea[1], this.t / 2600, 0, 0);
    this.spark += dt; this.tick = this.spark > 45 / this.bitsK; if (this.tick) this.spark = 0; this.iced = []; const marks = R.marks(T); this.gusts(T);
    const sh = new Shades(this.buf); const camR: V3 = [1, 0, 0]; const up: V3 = [0, -Math.sin(PIT), Math.cos(PIT)];
    // 바닥에 붙는 것: 그림자 · 내 자리 · 휘두르는 넓이 · 떨어질 자리
    for (const { s, m } of all) { if (s.dead || !inside(R.g, s.x, s.y) || s.z < -0.1) continue; const q = Math.max(0.35, 1 - s.z * 0.16); sh.flat(s.x, s.y, 0.045, 0.5 * q, [0.1, 0.06, 0.16], 0.42); const mine = s.seat === o.me; sh.ring(s.x, s.y, 0.05, 0.56, mine ? 0.13 : 0.08, mine ? [1, 0.88, 0.3] : m.color, mine ? 1 : 0.85); if (mine) { const a = s.a; const tip = (d: number, w: number): [number, number] => [s.x + Math.cos(a) * d - Math.sin(a) * w, s.y + Math.sin(a) * d + Math.cos(a) * w]; sh.tri([...tip(0.92, 0), 0.055], [...tip(0.64, 0.2), 0.055], [...tip(0.64, -0.2), 0.055], [1, 0.88, 0.3], 1); } this.sweep(sh, s, T); }
    this.floorMarks(sh, marks); this.fxs = this.fxs.filter((f) => this.t - f.at < f.ms); for (const f of this.fxs) if (f.look === 'hole') { const q = (this.t - f.at) / f.ms; sh.ring(f.x, f.y, 0.09, f.r * (1 - q) + 0.2, 0.16, hex('#cc9bff'), 0.7 * (1 - q)); }
    for (const w of this.waves) { const q = (this.t - w.at) / w.ms; if (q < 1) sh.ring(w.x, w.y, 0.07, w.r * (0.25 + 0.75 * Math.sqrt(q)), 0.22 * (1 - q * 0.6), w.c, 0.95 * (1 - q)); } this.waves = this.waves.filter((w) => this.t - w.at < w.ms);
    for (const d of o.drops) { const f = Math.max(0, Math.min(1, (d.t - T) / FALL_MS)); if (d.k === 'pop') { sh.ring(d.x, d.y, 0.06, POP_R, 0.1, [0.2, 0.6, 1], 0.9); sh.flat(d.x, d.y, 0.05, POP_R * (1 - f), [0.2, 0.6, 1], 0.35); } else sh.flat(d.x, d.y, 0.05, 0.45 - f * 0.2, [0.1, 0.06, 0.16], 0.4); }
    if (o.aim) { sh.ring(o.aim.x, o.aim.y, 0.08, POP_R, 0.12, [1, 0.88, 0.3], 1); sh.flat(o.aim.x, o.aim.y, 0.07, 0.25, [1, 0.88, 0.3], 0.9); } p.smoke(this.buf, sh.n);
    for (const d of o.drops) { const f = Math.max(0, (d.t - T) / FALL_MS); const b = this.parts.get(d.k === 'rice' ? 'RICE' : 'BALLOON')!; if (d.k === 'pop' && f <= 0) continue; p.draw(b, place(d.x, d.y, f * f * 9 + (f <= 0 ? 0.08 + Math.sin(this.t / 260) * 0.06 : 0), d.k === 'rice' ? this.t / 700 : 0, 0, 0, 1.05), { line: this.line }); }
    this.things(marks, T); const face: number[] = []; for (const { s, m } of all) this.person(s, m, T, camR, up, face, o.me);
    for (const f of R.shots(T)) this.flying(f); p.faces(face); for (const M of this.iced) p.draw(this.parts.get('ICEBOX')!, M, { alpha: 0.5 }); this.smoke(dt, camR, up);
  }
  /** 바람 (번개 구름): 부는 쪽으로 흰 줄기가 흐른다 */
  private gusts(T: number): void { const w = windOf(this.R.g, T); const v = Math.hypot(w.x, w.y); if (!this.tick || v < 0.25) return; const R = this.R.g.R1; for (let i = 0; i < 2; i++) this.add({ x: this.r(R), y: this.r(R), z: 0.3 + Math.random() * 1.2, vx: w.x * 6, vy: w.y * 6, s: 0.07, ms: 620, c: hex('#ffffff'), a: 0.6 * Math.min(1, v) }); }
  /** 곧 터질 자리: 테두리가 먼저 보이고 안이 차오른다. 다 차면 터진다. 상대의 것과 링의 것은 진하게 */
  private floorMarks(sh: Shades, marks: Mark[]): void {
    for (const k of marks) {
      const c = hex(TINT[k.look][0]); if (k.look === 'hole' && k.hot) { sh.flat(k.x, k.y, 0.055, k.r, hex('#2b1a4d'), 0.5); sh.flat(k.x, k.y, 0.06, k.r * 0.42, [0.04, 0.02, 0.1], 0.9); for (let i = 0; i < 3; i++) { const q = 1 - ((this.t / 620 + i / 3) % 1); sh.ring(k.x, k.y, 0.065, k.r * q, 0.1, hex('#cc9bff'), 0.75 * (1 - q * 0.6)); } continue; }
      if (k.hot) { sh.flat(k.x, k.y, 0.055, k.r, c, 0.3 * (1 - k.q * 0.6)); continue; } const strong = k.foe ? 1 : 0.55; const q = Math.min(1, k.q); sh.flat(k.x, k.y, 0.052, k.r, c, 0.16 * strong); sh.flat(k.x, k.y, 0.056, k.r * q, c, 0.34 * strong); sh.ring(k.x, k.y, 0.06, k.r, 0.09, k.foe ? hex(k.look === 'bolt' || k.look === 'meteor' || k.look === 'stars' ? '#ffb000' : TINT[k.look][0]) : c, 0.95 * strong);
    }
  }
  /** 바닥에 터지는 것들의 몸: 떨어지는 별 · 불덩이 · 솟는 불꽃 · 얼음 · 번개 · 물기둥 · 큰 용 */
  private things(marks: Mark[], T: number): void {
    const p = this.p; const D = (part: string, M: M4, o: { alpha?: number; glow?: [number, number, number, number]; line?: boolean } = {}) => { const q = this.parts.get(part)!; p.draw(q, M, { alpha: o.alpha, glow: o.glow, line: o.line === false || (o.alpha ?? 1) < 1 ? 0 : this.line }); }; const t = this.t;
    for (const k of marks) {
      if (k.hot) { if (k.look === 'fire' || k.look === 'ball') { const die = Math.min(1, (1 - k.q) * 3); for (let i = 0; i < 4; i++) { const a = k.i * 1.7 + i * 1.57; const d = i ? k.r * 0.55 : 0; const h = (0.55 + 0.16 * Math.sin(t / 85 + i * 2 + k.i)) * die; D('FLAME', place(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, 0, 0.3 * Math.sin(t / 300 + i), 0, 0, 0.62 * die + 0.05, h + 0.05)); } } continue; }
      const f = 1 - Math.min(1, k.q); if (k.look === 'meteor') { const s = k.r * 0.42; const z = f * 9.5 + s * 0.6; D('STAR', place(k.x - f * 3, k.y + f * 2, z, t / 260, 0.3, 0, s)); if (this.tick) for (let i = 0; i < (k.r > 2 ? 3 : 1); i++) this.add({ x: k.x - f * 3 + this.r(s), y: k.y + f * 2 + this.r(s), z: z + s, vz: 2, s: s * 0.32, grow: 0.3, ms: 420, c: hex(i % 2 ? '#ffffff' : '#ffd93b'), a: 0.6 }); }
      else if (k.look === 'stars') { if (k.q > 0.45) { const q = (1 - k.q) / 0.55; D('STAR', place(k.x - q * 1.6, k.y + q * 2, q * 9 + 0.25, t / 90 + k.i, 0, 0, 0.26)); } }
      else if (k.look === 'lava') { const z = f * 13 + 0.3; D('EMBER', place(k.x, k.y + f * 2, z, t / 200, t / 260, 0, 1.15)); if (this.tick) this.add({ x: k.x + this.r(0.2), y: k.y + f * 2, z: z + 0.5, vz: 2, s: 0.3, grow: 0.2, ms: 460, c: hex('#ff8a2e'), a: 0.6 }); }
      else if (k.look === 'ball') { const q = k.q; const x = k.fx + (k.x - k.fx) * q; const y = k.fy + (k.y - k.fy) * q; const z = 1 - q * 0.7 + Math.sin(q * Math.PI) * 2.6; D('EMBER', place(x, y, z, t / 120, t / 150, 0, 0.85)); if (this.tick) this.add({ x, y, z, vz: 0.8, s: 0.24, grow: 0.3, ms: 380, c: hex('#ff9a2e'), a: 0.7 }); }
      else if (k.look === 'spout' && this.tick) this.add({ x: k.x + this.r(0.3), y: k.y + this.r(0.3), z: 0.05, vz: 1 + k.q * 2.4, s: 0.12, ms: 380, c: hex('#d0ebff'), a: 0.8 }); else if (k.look === 'steam' && this.tick) this.add({ x: k.x + this.r(0.2), y: k.y + this.r(0.2), z: 0.05, vz: 0.8 + k.q * 1.6, s: 0.13, grow: 0.3, ms: 460, c: hex('#ffffff'), a: 0.4 }); else if (k.look === 'bolt' && this.tick) this.add({ x: k.x + this.r(k.r * 0.7), y: k.y + this.r(k.r * 0.7), z: 0.1, vz: 1.6, s: 0.07, ms: 260, c: hex('#ffe14a'), a: 0.9 });
    }
    for (const f of this.fxs) {
      const q = (t - f.at) / f.ms; const pop = Math.min(1, q * 6); const out = Math.min(1, (1 - q) * 2.6);
      if (f.look === 'pillar') for (let i = 0; i < 3; i++) D('FLAME', place(f.x + Math.cos(i * 2.1 + f.turn) * 0.22, f.y + Math.sin(i * 2.1 + f.turn) * 0.22, 0, 0.4 * Math.sin(t / 160 + i * 2), 0, 0, (1.2 - i * 0.2) * out, (2.9 - i * 0.6 + Math.sin(t / 45 + i) * 0.2) * pop * out + 0.05)); else if (f.look === 'fire' || f.look === 'lava') D('FLAME', place(f.x, f.y, 0, 0.2 * Math.sin(f.turn), 0, 0, f.r * 1.25 * out, (1.7 + Math.sin(t / 50) * 0.15) * pop * out + 0.05)); else if (f.look === 'dragon') for (let i = 0; i < 3; i++) D('FLAME', place(f.x + Math.cos(i * 2.1 + f.turn) * f.r * 0.5, f.y + Math.sin(i * 2.1 + f.turn) * f.r * 0.5, 0, 0.3 * Math.sin(f.turn + i), 0, 0, 1.25 * out, (1.5 + Math.sin(t / 45 + i) * 0.2) * pop * out + 0.05));
      else if (f.look === 'bolt') D('ZAP', place(f.x, f.y, 0, 0, 0, 0, 9, 9), { alpha: Math.min(0.95, out), line: false }); else if (f.look === 'frost') { const n = f.r > 2 ? 9 : 1; for (let i = 0; i < n; i++) { const a = f.turn + (i / n) * TAU; const d = n > 1 ? f.r * (i % 2 ? 0.8 : 0.45) : 0; D('SPIKES', place(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 0, a, 0, 0, 0.95, (n > 1 ? 0.8 : 1.15) * pop * out + 0.03)); } } else if (f.look === 'spout') D('GUSH', place(f.x, f.y, 0, t / 200, 0, 0, 1.25 * (0.6 + 0.4 * out), (4.4 + Math.sin(t / 60) * 0.2) * Math.min(1, q * 5) * out + 0.05), { alpha: 0.88 });
    }
    for (const b of this.R.beasts(T)) { const flap = Math.sin(t / 95); const M = place(b.x, b.y, b.z, b.a, b.up, 0, 1); D('DRAGON', M); const w = 0.5 + flap * 0.5; D('WING', times(M, place(0.1, 0.2, 0.42, 0, 0, w))); const mir = place(0.1, -0.2, 0.42, 0, 0, -w); mir[4] *= -1; mir[5] *= -1; mir[6] *= -1; D('WING', times(M, mir), { line: false, glow: [1, 0.5, 0.15, 0.5] }); if (b.fire && (this.bitsK > 0.5 || this.tick)) for (let i = 0; i < 2; i++) this.add({ x: b.x + Math.cos(b.a) * 2.6 + this.r(0.2), y: b.y + Math.sin(b.a) * 2.6 + this.r(0.2), z: b.z + 0.1, vx: Math.cos(b.a) * 5 + this.r(1.2), vy: Math.sin(b.a) * 5 + this.r(1.2), vz: -7 + this.r(1), s: 0.28, grow: 0.9, ms: 330, c: hex(i ? '#ff7a1a' : '#ffc02e'), a: 0.75 }); }
  }
  /** 휘두르는 넓이를 바닥에 옅게: 어디까지 닿는지 보인다 */
  private sweep(sh: Shades, s: Seen, T: number): void {
    const m = s.k ? moveOf(s.arm, s.k) : null; if (!m || m.shot || m.zone || m.guard || !m.reach) return; const q = (T - s.kt - m.wind) / m.live; if (q < -0.35 || q > 1.5) return; const a = 0.5 * (q < 0 ? 0.35 : q < 1 ? 1 : 1 - (q - 1) * 2); const tint = SWEEP[s.arm] ?? [1, 1, 1]; if (m.arc > 3) { sh.ring(s.x, s.y, 0.06, m.reach, 0.22, tint, a); return; } const n = Math.max(3, Math.round(m.arc * 6)); for (let i = 0; i < n; i++) { const u = s.a - m.arc + (i / n) * m.arc * 2; const v = s.a - m.arc + ((i + 1) / n) * m.arc * 2; const P = (t: number, r: number): V3 => [s.x + Math.cos(t) * r, s.y + Math.sin(t) * r, 0.06]; sh.tri(P(u, 0.4), P(u, m.reach), P(v, m.reach), tint, a); sh.tri(P(u, 0.4), P(v, m.reach), P(v, 0.4), tint, a); }
  }
  private person(s: Seen, m: Mover, T: number, camR: V3, up: V3, face: number[], me: string): void {
    const p = this.p; if (s.z < -6 || (s.dead && m.fell)) return; const gone = s.dead ? (this.t - m.deadAt) / 620 : 0; if (gone >= 1) return; const o = poseOf(s, T, this.t, m.bob); const blink = s.safe && !s.dead && T > 0 && Math.floor(this.t / 90) % 3 === 0; const k = SIZE * (1 - gone * 0.7); const charge = s.s === S_CHARGE || s.k === 'c' ? s.c : 0;
    const glow: [number, number, number, number] = m.flash > 0 ? [1, 1, 1, Math.min(0.9, m.flash)] : blink ? [1, 1, 1, 0.55] : charge > 0.05 ? [1, 0.75, 0.2, charge * (0.28 + 0.2 * Math.sin(this.t / 40))] : s.s === S_GUARD ? [0.6, 0.85, 1, 0.3] : s.s === S_ICE ? [0.6, 0.86, 1, 0.45] : [0, 0, 0, 0]; const z = s.z + o.up + gone * 2.4; const paint = m.color;
    const B = place(s.x, s.y, z, s.a + o.spin, o.lean, o.roll, k, k * o.flat); const D = (part: string, M: M4) => { p.draw(this.parts.get(part)!, times(B, M), { paint, glow, line: part === 'BOOT' || part === 'LIMB' || part === 'PAW' ? this.thin : this.line }); };
    p.draw(this.parts.get('BODY')!, B, { paint, glow, line: this.line }); if (s.arm === 'ssireum') D('SASH', place(0, 0, 0)); D('BOOT', place(o.fr[0], -0.17, o.fr[1])); D('BOOT', place(o.fl[0], 0.17, o.fl[1]));
    for (const [h, y] of [[o.R, -0.27], [o.L, 0.27]] as [V3, number][]) { const a: V3 = [0, y, 0.9]; const d: V3 = [h[0] - a[0], h[1] - a[1], h[2] - a[2]]; const len = Math.hypot(...d) || 0.01; const M = place(a[0], a[1], a[2], Math.atan2(d[1], d[0]), Math.asin(d[2] / len)); const S = new Float32Array(M); S[0] *= len; S[1] *= len; S[2] *= len; D('LIMB', S); if (s.arm !== 'spring' && s.arm !== 'ssireum' && s.arm !== 'grav') D('PAW', place(h[0], h[1], h[2])); }
    const g = place(o.R[0], o.R[1], o.R[2], o.gw, o.gp); if (s.s !== S_HANG) { if (PAIR.includes(s.arm)) { const out = s.arm === 'spring' && s.k === 's' && T - s.kt > 230; if (!out) D(s.arm, place(o.R[0] - 0.08, o.R[1], o.R[2], o.gw, o.gp)); D(s.arm, place(o.L[0] - 0.08, o.L[1], o.L[2], o.gw, o.gp)); } else if (s.arm === 'umb' && o.open) D('CANOPY', g); else if (s.arm === 'gyul') { const mv = s.k ? moveOf('gyul', s.k) : null; if (!mv || T - s.kt < mv.wind) D(s.k === 'h' || charge ? 'BIG_FRUIT' : 'gyul', charge || s.k === 'h' ? times(g, place(0.2, 0, 0.1, 0, 0, 0, 0.5 + charge * 0.5)) : g); D('BASKET', place(o.L[0], o.L[1] + 0.1, o.L[2])); } else D(s.arm, g); }
    if (s.arm === 'drag' && s.k) { const m = moveOf('drag', s.k); const q = m?.reach ? (T - s.kt - m.wind) / m.live : -1; if (m && q > 0 && q < 1.05) { const L = (m.reach - 0.75) * Math.min(1, q * 4); const f = this.parts.get('FLAME')!; for (const w of [-0.3, 0, 0.3]) p.draw(f, place(s.x + Math.cos(s.a) * 0.95, s.y + Math.sin(s.a) * 0.95, s.z + 1, s.a + w * m.arc * 2, -1.5, 0, 0.75 + Math.sin(this.t / 30 + w * 9) * 0.1, L * (w ? 0.85 : 1)), { line: this.line }); } }
    if (s.s === S_ICE) this.iced.push(place(s.x, s.y, s.z, s.a, 0, 0, 1.1)); this.shine(s, T, times(B, g), charge);
    // 나올 때 매달린 고무줄
    if (s.z > 0.6 && s.safe && s.v < 1.5 && !s.k) { const q = this.parts.get('LIMB')!; const M = place(s.x, s.y, z + 1.5, 0, Math.PI / 2, 0, 0.5); M[0] *= 24; M[1] *= 24; M[2] *= 24; p.draw(q, M, { paint: [1, 0.42, 0.42] }); }
    const c = [B[0] * 0.02 + B[8] * 1.34 + B[12], B[1] * 0.02 + B[9] * 1.34 + B[13], B[2] * 0.02 + B[10] * 1.34 + B[14]]; const z0 = (s.seat === me ? 0.4 : 0.38) * k; const fwd: V3 = [0, -Math.cos(PIT), -Math.sin(PIT)]; const f = 0.5 * k; const e = m.face; const u0 = (e % 4) / 4; const v0 = Math.floor(e / 4) / 2; const ct = Math.cos(o.tw); const st = Math.sin(o.tw); const nudge = Math.cos(s.a) * 0.05;
    const Q = (a: number, b: number): number[] => { const i = a * ct - b * st; const j = a * st + b * ct; return [c[0] + nudge + fwd[0] * f + (camR[0] * i + up[0] * j) * z0, c[1] + fwd[1] * f + (camR[1] * i + up[1] * j) * z0, c[2] + fwd[2] * f + (camR[2] * i + up[2] * j) * z0, u0 + (a * 0.5 + 0.5) / 4, v0 + (0.5 - b * 0.5) / 2]; }; face.push(...Q(-1, -1), ...Q(1, -1), ...Q(1, 1), ...Q(-1, -1), ...Q(1, 1), ...Q(-1, 1));
  }
  /** 로망 무기에서 새어 나오는 빛: 칼끝의 불똥 · 로켓 불 · 눈꽃 · 그림자. 필살기를 모으면 발밑에서 빛이 오른다 */
  private shine(s: Seen, T: number, G: M4, charge: number): void {
    if (!this.tick || s.dead) return; const at = (d: number): [number, number, number] => [G[0] * d + G[12], G[1] * d + G[13], G[2] * d + G[14]]; const swing = s.k && !'cd'.includes(s.k); const c = SWEEP[s.arm]; if (!c) return;
    if (s.arm === 'flame') for (let i = 0; i < (swing ? 3 : 1); i++) { const [x, y, z] = at(0.5 + Math.random() * 0.9); this.add({ x, y, z, vx: this.r(0.4), vy: this.r(0.4), vz: 1.2 + Math.random(), s: 0.1 + Math.random() * 0.08, ms: 340, c: hex(i % 2 ? '#ffc02e' : '#ff7a1a'), a: 0.85 }); }
    else if (s.arm === 'rocket') { const m = s.k ? moveOf('rocket', s.k) : null; const q = m ? T - s.kt - m.wind : -1; if (m?.wild && q > -120 && q < m.live) for (let i = 0; i < 3; i++) { const [x, y, z] = at(-0.1); this.add({ x, y, z, vx: -Math.cos(s.a) * 5 + this.r(1), vy: -Math.sin(s.a) * 5 + this.r(1), vz: this.r(0.8), s: 0.2, grow: 0.6, ms: 360, c: hex(['#ffc02e', '#ff7a1a', '#ffffff'][i]), a: 0.8 }); } }
    else if (s.arm === 'drag') { const m = s.k ? moveOf('drag', s.k) : null; const q = m ? (T - s.kt - m.wind) / m.live : -1; if (m?.reach && q > 0 && q < 1.1) for (let i = 0; i < 7 * this.bitsK; i++) { const a = s.a + this.r(m.arc * 0.75); const v = m.reach * 3.2; this.add({ x: s.x + Math.cos(s.a) * 1, y: s.y + Math.sin(s.a) * 1, z: s.z + 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: this.r(0.8), s: 0.2, grow: 1.5, ms: 320, c: hex(i % 2 ? '#ffc02e' : '#ff6a1a'), a: 0.75 }); } }
    else if (s.arm === 'frost') { const m = s.k === 's' ? moveOf('frost', 's') : null; const q = m ? (T - s.kt - m.wind) / m.live : -1; if (m && q > 0 && q < 1.2) for (let i = 0; i < 5 * this.bitsK; i++) { const a = s.a + this.r(m.arc); this.add({ x: s.x + Math.cos(s.a) * 0.7, y: s.y + Math.sin(s.a) * 0.7, z: s.z + 0.9, vx: Math.cos(a) * 8, vy: Math.sin(a) * 8, s: 0.18, grow: 0.9, ms: 330, c: hex(i % 2 ? '#ffffff' : '#a5dcff'), a: 0.7 }); } else if (Math.random() < 0.3) { const [x, y, z] = at(1.25); this.add({ x, y, z, vz: -0.6, s: 0.06, ms: 480, c: hex('#ffffff'), a: 0.9 }); } }
    else if (s.arm === 'shade') { if (s.k && 'hsfwxyz'.includes(s.k)) for (let i = 0; i < 2; i++) this.add({ x: s.x + this.r(0.3), y: s.y + this.r(0.3), z: s.z + 0.3 + Math.random() * 1.2, s: 0.34, ms: 340, c: hex(i ? '#5b62a8' : '#9aa4f2'), a: 0.5 }); }
    else if (Math.random() < (swing ? 0.8 : 0.22)) { const [x, y, z] = at(s.arm === 'grav' ? 0.3 : 1.1); this.add({ x, y, z, vx: this.r(0.7), vy: this.r(0.7), vz: this.r(0.7), s: 0.07, ms: 340, c, a: 0.95 }); }
    if (charge >= 1 && moveOf(s.arm, 'f')) for (let i = 0; i < 2; i++) { const w = Math.random() * TAU; this.add({ x: s.x + Math.cos(w) * 0.75, y: s.y + Math.sin(w) * 0.75, z: s.z + 0.1, vz: 3.4, s: 0.1, ms: 420, c: i ? c : hex('#ffffff'), a: 0.9 }); }
  }
  private flying(f: { arm: ArmId; k: string; x: number; y: number; z: number; a: number; s: number; i: number }): void {
    const p = this.p; const D = (part: string, M: M4, alpha = 1) => { const q = this.parts.get(part)!; p.draw(q, M, alpha < 1 ? { alpha } : { line: this.line }); }; if (f.arm === 'flame') { D('SLASH', place(f.x, f.y, 0.85, f.a, 0.12, 0.35 * Math.sin(this.t / 40), 1.05)); if (this.tick) for (let i = 0; i < 4 * this.bitsK; i++) { const w = this.r(0.8); this.add({ x: f.x - Math.sin(f.a) * w, y: f.y + Math.cos(f.a) * w, z: f.z, vz: 0.8, s: 0.24, grow: 0.4, ms: 380, c: hex(i % 2 ? '#ffc02e' : '#ff7a1a'), a: 0.7 }); } return; }
    if (f.arm === 'drag') { D('EMBER', place(f.x, f.y, f.z, this.t / 90, this.t / 120, 0, 0.8)); if (this.tick) this.add({ x: f.x, y: f.y, z: f.z, s: 0.26, grow: 0.3, ms: 320, c: hex('#ff9a2e'), a: 0.7 }); return; }
    if (f.arm === 'bolt') { D('bolt', place(f.x, f.y, f.z, f.a, 0, this.t / 60, 1.15)); if (this.tick) this.add({ x: f.x, y: f.y, z: f.z, vx: this.r(1.5), vy: this.r(1.5), s: 0.1, ms: 260, c: hex('#ffe14a'), a: 0.9 }); return; }
    if (f.arm === 'frost') { D('SPIKES', place(f.x, f.y, f.z, f.a, -1.4, this.t / 120, 0.55)); return; } if (f.arm === 'star') { D('STAR', place(f.x, f.y, f.z, this.t / 80, 0, 0, 0.36)); return; }
    if (f.arm === 'fan') { D('TWIST', place(f.x, f.y, 0, this.t / 70, 0, 0, 1), 0.78); if (this.tick || this.bitsK > 0.5) this.dust(f.x, f.y, 1); return; }
    if (f.arm === 'spring') { D('PUNCH', place(f.x, f.y, f.z, f.a, 0, 0, 1.15)); const n = Math.min(8, Math.floor(f.s * 22)); for (let i = 1; i <= n; i++) D('COIL', place(f.x - Math.cos(f.a) * (0.5 + i * 0.26), f.y - Math.sin(f.a) * (0.5 + i * 0.26), f.z + Math.sin(i * 1.2 + this.t / 40) * 0.03, f.a)); return; }
    D(f.k === 'h' ? 'BIG_FRUIT' : 'FRUIT', place(f.x, f.y, f.z, this.t / 60 + f.i, this.t / 90, 0, f.k === 's' ? 1.3 : 1.15)); if (f.k === 'h') { const e = edgeOf(this.R.g, f.x, f.y); if (e.d > 0 && (this.tick || this.bitsK > 0.5)) this.add({ x: f.x, y: f.y, z: f.z, s: 0.14, grow: 0.2, ms: 260, c: hex('#ffd8a8'), a: 0.6 }); }
  }
  private smoke(dt: number, r: V3, u: V3): void { const s = dt / 1000; for (const add of [false, true]) { const sh = new Shades(this.buf); for (const b of this.bits) { if (b.add !== add) continue; if (!add || dt) { b.x += b.vx * s; b.y += b.vy * s; b.vz -= b.g * s; b.z += b.vz * s; b.age += dt; } const q = b.age / b.ms; if (q < 1) sh.face(b.x, b.y, b.z, r, u, b.s + b.grow * s * 0 + b.grow * (b.age / 1000), b.c, b.a * (1 - q * q)); } this.p.smoke(this.buf, sh.n, add); } this.bits = this.bits.filter((b) => b.age < b.ms); }
  /** 무기 고르기에 쓸 사진 */
  portrait(arm: ArmId, W: number, H: number, color: V3, back: [V3, V3]): void {
    const p = this.p; const eye: V3 = [2.5, 1.5, 1.65]; const VP = times(persp(0.72, W / H, 0.1, 50), lookM(eye, Math.atan2(-eye[1], -eye[0]), -0.25)); p.begin(W, H, VP, eye, { sun: [0.5, 0.3, 0.8], amb: [0.68, 0.68, 0.72], fog: back[1], near: 40, far: 60 }); p.heaven(back[0], back[1], 0.2, 1); const s: Seen = { seat: '', arm, side: 0, x: 0, y: 0, z: 0, a: 0, v: 0, s: 0, k: '', kt: 0, c: 0, dead: false, safe: false, hp: 100, me: false, fly: 0 }; const o = poseOf(s, 0, 0, 0); const B = place(-0.1, arm === 'fan' || arm === 'pan' ? 0.35 : 0.15, 0, -0.35, 0, 0, 1); const D = (part: string, M: M4) => { const q = this.parts.get(part)!; p.draw(q, times(B, M), { paint: color, line: this.line }); };
    const two = PAIR.includes(arm); const hug = HUG.includes(arm); if (hug) { o.R = [0.46, -0.08, 0.84]; o.L = [0.34, 0.26, 0.78]; o.gw = 0.25; o.gp = 0.1; } if (!two && !hug && arm !== 'gyul') { o.R = [0.35, -0.42, 0.86]; o.gw = -0.5; o.gp = 0.82; } D('BODY', place(0, 0, 0)); if (arm === 'ssireum') D('SASH', place(0, 0, 0)); D('BOOT', place(0.05, -0.17, 0)); D('BOOT', place(-0.05, 0.17, 0)); for (const [h, y] of [[o.R, -0.27], [o.L, 0.27]] as [V3, number][]) { const d: V3 = [h[0], h[1] - y, h[2] - 0.9]; const len = Math.hypot(...d); const S = place(0, y, 0.9, Math.atan2(d[1], d[0]), Math.asin(d[2] / len)); S[0] *= len; S[1] *= len; S[2] *= len; D('LIMB', S); if (!two) D('PAW', place(...h)); }
    if (two) for (const h of [o.R, o.L]) D(arm, place(h[0] - 0.08, h[1], h[2], 0, 0)); else D(arm, place(o.R[0], o.R[1], o.R[2], o.gw, o.gp)); if (arm === 'gyul') D('BASKET', place(o.L[0], o.L[1] + 0.1, o.L[2]));
    for (const y of [-0.15, 0.15]) p.draw(this.parts.get('PAW')!, times(B, place(0.42, y, 1.38, 0, 0, 0, 0.45)), { glow: [0.17, 0.11, 0.2, 1] });
  }
  at(x: number, y: number, z: number, w: number, h: number): { x: number; y: number; d: number } | null { return project(this.VP, x, y, z, w, h); }
  /** 화면의 점이 바닥 어디인가 (구름 위에서 던질 때) */
  floor(px: number, py: number, w: number, h: number): { x: number; y: number } { const t = Math.tan(FOV / 2); const u = (px / w) * 2 - 1; const v = 1 - (py / h) * 2; const f: V3 = [0, Math.cos(PIT), Math.sin(PIT)]; const up: V3 = [0, -Math.sin(PIT), Math.cos(PIT)]; const d: V3 = [u * t * (w / h), f[1] + up[1] * v * t, f[2] + up[2] * v * t]; const ez = 0.5 + Math.sin(-PIT) * this.dist; const k = -ez / Math.min(-0.05, d[2]); return { x: this.cx + d[0] * k, y: this.cy - Math.cos(PIT) * this.dist + d[1] * k }; }
}
