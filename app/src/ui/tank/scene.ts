// 쿵쾅 탱크의 한 장면: 눈(탱크 뒤 · 조준경)을 놓고, 땅 · 탱크 · 포탄 · 연기를 그린다. 무엇이 어디 있는지는 TankRun 이 안다.
import type { ArmId } from '../../engine/tank/arms';
import { ARM_IDS } from '../../engine/tank/arms';
import { SEA, WET, topAt, groundAt, cellOf, type Land } from '../../engine/tank/land';
import type { Seen, TankRun } from '../../engine/tank/run';
import { LOOKS, SUN, crateOf, inkOf, kitOf, landMesh, shellOf, type Kit, type Look } from './models';
import { type Batch, type M4, type Painter, type V3, hex, lookM, persp, place, project, times, withFine } from './gl';
import type { Spec } from '../gfx';

export interface Cam { x: number; y: number; z: number; yaw: number; pit: number; fov: number }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; ms: number; s: number; grow: number; c: V3; a: number; g: number; add: boolean }
export interface Mover { face: number; color: V3; /** 바퀴가 덜컹이는 때 · 포신이 물러난 만큼 · 맞아서 번쩍 */ kick: number; flash: number; bob: number; pitch: number; roll: number; z: number; deadAt: number; /** 앞 장면의 빠르기 */ v?: number }
const INK = 0.022;
/** 땅은 이만큼씩 도막 내어 둔다. 포탄에 패이면 그 둘레 도막만 다시 빚는다 */
const PART = 8;

export class Scene {
  protected kits = new Map<ArmId, { hull: Batch; turret: Batch; gun: Batch; k: Kit }>(); protected shells = new Map<string, Batch>(); protected crates = new Map<string, Batch>(); protected land: { b: Batch; x: number; y: number; r: number }[] = []; protected seen?: Uint8Array; protected landNo = -1; spec!: Spec; protected tick = false; look: Look; protected bits: Bit[] = []; protected buf = new Float32Array(9 * 6 * 900); /** 장면의 시계 (ms) */ t = 0; VP: M4 = new Float32Array(16); w = 1; h = 1; cam: Cam = { x: 0, y: 0, z: 5, yaw: 0, pit: 0, fov: 1 }; protected marks: { x: number; y: number; z: number; r: number; at: number }[] = [];
  /** 멀리 있는 것: 구름 · 별 */
  protected far: { a: number; h: number; s: number; d: number }[] = [];
  constructor(readonly p: Painter, protected R: TankRun, spec: Spec) {
    this.look = LOOKS[R.st.way] ?? LOOKS.sand; this.setSpec(spec);
    const moon = R.st.way === 'moon'; let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; this.far = Array.from({ length: moon ? 90 : 16 }, () => ({ a: rnd() * Math.PI * 2, h: moon ? 0.06 + rnd() * 1.1 : 0.1 + rnd() * 0.26, s: moon ? 0.12 + rnd() * 0.3 : 3 + rnd() * 5, d: rnd() }));
  }
  /** 그리는 단계를 바꾼다: 덩어리를 그 촘촘함으로 다시 올린다 */
  setSpec(spec: Spec): void {
    const p = this.p; const was = this.spec as Spec | undefined; this.spec = spec; p.rich = spec.sea; if (was && was.fine === spec.fine && was.gear === spec.gear && !was.ink === !spec.ink) return;
    for (const k of this.kits.values()) for (const b of [k.hull, k.turret, k.gun]) p.drop(b); for (const b of [...this.shells.values(), ...this.crates.values()]) p.drop(b);
    const up = (d: Float32Array): Batch => p.mesh(d, undefined, spec.ink ? inkOf(d) : undefined);
    for (const id of ARM_IDS) { const k = kitOf(id, spec.fine); this.kits.set(id, { hull: up(k.hull), turret: up(k.turret), gun: up(k.gun), k }); withFine(spec.gear, () => { this.shells.set(id, p.mesh(shellOf(id, false))); this.shells.set(id + 2, p.mesh(shellOf(id, true))); }); }
    withFine(spec.gear, () => { for (const k of ['heal', 'wind', 'big'] as const) this.crates.set(k, p.mesh(crateOf(k))); });
  }
  /** 땅: 처음에는 모두, 그 뒤로는 높이가 바뀐 칸 둘레만 다시 빚는다 (그늘이 두 칸까지 드리워서 그만큼 넓게) */
  protected dig(): void {
    const w = this.R.land; const n = w.n; const m = Math.ceil(n / PART); let hit: Set<number> | null = null; const old = this.seen; const now = new Uint8Array(n * n * 2); now.set(w.g); now.set(w.b, n * n);
    if (old && old.length === now.length) { hit = new Set(); for (let i = 0; i < n * n; i++) if (old[i] !== now[i] || old[i + n * n] !== now[i + n * n]) { const x = i % n; const y = (i - x) / n; for (const a of [x - 2, x + 3]) for (const b of [y - 2, y + 3]) hit.add(Math.floor(Math.max(0, Math.min(n - 1, b)) / PART) * m + Math.floor(Math.max(0, Math.min(n - 1, a)) / PART)); } }
    for (let k = 0; k < m * m; k++) { if (hit && !hit.has(k)) continue; const x = (k % m) * PART; const y = Math.floor(k / m) * PART; const x1 = Math.min(n, x + PART); const y1 = Math.min(n, y + PART); const d = landMesh(w, this.R.base, this.look, x, y, x1, y1); this.land[k] = { b: this.p.mesh(d, this.land[k]?.b), x: (x + x1) / 2, y: (y + y1) / 2, r: Math.hypot(x1 - x, y1 - y) / 2 + 0.6 }; }
    this.seen = now;
  }
  add(b: Partial<Bit> & { x: number; y: number; z: number; c: V3 }): void { if (this.bits.length < 420) this.bits.push({ vx: 0, vy: 0, vz: 0, age: 0, ms: 500, s: 0.2, grow: 0, a: 1, g: 0, add: false, ...b }); }
  protected r(k = 1) { return (Math.random() * 2 - 1) * k; }
  boom(x: number, y: number, z: number, r: number, water: boolean, dug: boolean): void {
    const n = this.spec.bits; if (water) { for (let i = 0; i < 16 * n; i++) this.add({ x, y, z, vx: this.r(2.2), vy: this.r(2.2), vz: 3 + Math.random() * 4.5, s: 0.13 + Math.random() * 0.12, ms: 850, g: 12, c: this.look.sea[1], a: 0.95 }); return; }
    this.add({ x, y, z: z + 0.3, s: r * 0.4, grow: r * 2.6, ms: 170, c: hex('#fff3bf'), a: 0.95, add: true }); for (let i = 0; i < 9 * n; i++) this.add({ x: x + this.r(r * 0.3), y: y + this.r(r * 0.3), z: z + 0.2 + Math.random() * 0.5, vx: this.r(2.4), vy: this.r(2.4), vz: 0.8 + Math.random() * 2, s: r * 0.2, grow: 0.7, ms: 300 + Math.random() * 160, c: i % 2 ? hex('#ff922b') : hex('#ffd43b'), a: 0.95 });
    for (let i = 0; i < 8 * n; i++) this.add({ x: x + this.r(r * 0.4), y: y + this.r(r * 0.4), z: z + 0.4, vx: this.r(1.2), vy: this.r(1.2), vz: 0.9 + Math.random() * 1.2, s: r * 0.17, grow: 0.38, ms: 600 + Math.random() * 450, c: hex(i % 3 ? '#a39dab' : '#7c7587'), a: 0.42 });
    if (dug) for (let i = 0; i < 16 * n; i++) this.add({ x, y, z: z + 0.2, vx: this.r(4.4), vy: this.r(4.4), vz: 2.5 + Math.random() * 5, s: 0.09 + Math.random() * 0.13, ms: 900, g: 13, c: i % 2 ? this.look.side : this.look.top2 }); this.marks.push({ x, y, z, r: r * 0.95, at: this.t });
  }
  puff(x: number, y: number, z: number, yaw: number, big: boolean): void { const c = Math.cos(yaw); const s = Math.sin(yaw); this.add({ x: x + c, y: y + s, z, s: big ? 0.62 : 0.42, grow: 2.2, ms: 90, c: hex('#fff3bf'), add: true }); for (let i = 0; i < Math.max(2, 7 * this.spec.bits); i++) this.add({ x: x + c * 1.05, y: y + s * 1.05, z, vx: c * (1.5 + Math.random() * 2.5) + this.r(0.7), vy: s * (1.5 + Math.random() * 2.5) + this.r(0.7), vz: 0.3 + Math.random() * 0.8, s: 0.12, grow: 0.45, ms: 320 + Math.random() * 220, c: hex('#f1f3f5'), a: 0.5 }); }
  star(x: number, y: number, z: number, colors: string[], n = 14): void { for (let i = 0; i < n * Math.max(0.35, this.spec.bits); i++) this.add({ x, y, z, vx: this.r(2.6), vy: this.r(2.6), vz: 1.5 + Math.random() * 3.6, s: 0.08 + Math.random() * 0.1, ms: 800, g: 9, c: hex(colors[i % colors.length]) }); }
  clear(): void { this.bits = []; }

  protected lift = 0; protected dist = 5;
  /** 눈 놓기: 탱크 뒤에서. 벽에 가리면 위로 들어 올려 내려다보고, 그래도 막히면 당긴다 */
  behind(x: number, y: number, z: number, yaw: number, pit: number, w: number, h: number, near = 0, dt = 1e4, up2 = 0, back = 0): Cam {
    const land = this.R.land; const n = land.n; const tall = h > w; const low = Math.max(-0.5, Math.min(0.12, pit * 0.24 - (tall ? 0.38 : 0.3) + up2)); const hz = z + (tall ? 2 : 1.9); const far = (tall ? 5.1 : 4.6) + back - near * 1.2; const rx = Math.sin(yaw); const ry = -Math.cos(yaw); const side = 0.42;
    const eye = (pt: number, q: number): V3 => { const s = side * Math.min(1, q / 2); return [x + rx * s - Math.cos(yaw) * Math.cos(pt) * q, y + ry * s - Math.sin(yaw) * Math.cos(pt) * q, hz + (0.06 - Math.sin(pt)) * q]; };
    const reach = (pt: number): number => { for (let q = 0.5; q <= far; q += 0.22) { const [a, b, c] = eye(pt, q); if (Math.min(a, b) < 0.3 || Math.max(a, b) > n - 0.3 || [0, 0.32, -0.32].some((k) => topAt(land, a + rx * k, b + ry * k) + 0.24 > c)) return Math.max(0.7, q - 0.4); } return far; };
    // 눈에서 탱크 몸통까지 트여 있나 (턱에 가려 얼굴만 보이지 않게)
    const open = (pt: number, d: number): boolean => { const [a, b, c] = eye(pt, d); for (let k = 0.16; k < 0.95; k += 0.08) if (topAt(land, x + (a - x) * k, y + (b - y) * k) > z + 0.35 + (c - z - 0.35) * k) return false; return true; };
    let best = 0; let top = -1e9; for (const l of [0, 0.2, 0.4, 0.6, 0.8]) { const d = reach(low - l); const v = d - l * 1.6 - (open(low - l, d) ? 0 : 1.4); if (v > top + 0.01) { top = v; best = l; } if (d >= far && v > far - l * 1.6 - 0.1) break; }
    this.lift += (best - this.lift) * Math.min(1, dt / 190); const pt = low - this.lift; const d = Math.min(reach(pt), this.dist + dt * 0.007); this.dist = d; const [cx, cy, cz] = eye(pt, d); return { x: cx, y: cy, z: Math.max(cz, topAt(land, cx, cy) + 0.3, SEA + 0.3), yaw, pit: pt, fov: fovOf(w, h, 58, 1) };
  }
  /** 덧그릴 것 (거대 대장 토벌): 바닥에 붙는 것 · 덩어리 · 반투명 조각 · 빛나는 조각 */
  protected decals(_s: Shades, _T: number): void { /* 탱크에는 없다 */ }
  protected things(_T: number, _camR: V3, _up: V3): void { /* 탱크에는 없다 */ }
  protected mist(_s: Shades, _r: V3, _u: V3): void { /* 탱크에는 없다 */ }
  protected glows(_s: Shades, _r: V3, _u: V3): void { /* 탱크에는 없다 */ }
  /** 쓰러진 탱크가 뒤집힌 채 남아 있나 */ protected stays = false;
  /** 포수의 눈: 조준경 */
  scope(x: number, y: number, z: number, yaw: number, pit: number, w: number, h: number): Cam { return { x: x + Math.cos(yaw) * 0.55, y: y + Math.sin(yaw) * 0.55, z: z + 1.5, yaw, pit: Math.max(-0.35, Math.min(0.24, pit * 0.22 - 0.07)), fov: fovOf(w, h, 27, 0.52) }; }

  draw(cam: Cam, W: number, H: number, all: { s: Seen; m: Mover }[], T: number, dt: number, o: { hideMe?: boolean; ring?: { x: number; y: number; z: number; hot: boolean; r: number } | null; crates: { k: string; x: number; y: number; t: number; id: number }[]; shake: number }): void {
    const R = this.R; const p = this.p; const L = this.look; this.t += dt; this.w = W; this.h = H; const c = { ...cam }; if (o.shake > 0) { c.yaw += this.r(0.004) * o.shake; c.pit += this.r(0.004) * o.shake; } this.cam = c;
    this.tick = !this.tick; if (this.landNo !== R.landNo) { this.landNo = R.landNo; this.dig(); }
    const eye: V3 = [c.x, c.y, c.z]; this.VP = times(persp(c.fov, W / H, 0.12, 150), lookM(eye, c.yaw, c.pit)); p.begin(W, H, this.VP, eye, { sun: SUN, amb: L.amb, fog: L.fog, near: R.st.n * 0.75, far: R.st.n * 2.1 }); const t2 = Math.tan(c.fov / 2); 
    // 땅을 먼저, 그 뒤의 하늘과 물은 나중에: 땅에 가려지는 점은 칠하지 않게 된다. 눈 뒤에 있는 도막은 건너뛴다 (가까운 것부터)
    const fx0 = Math.cos(c.yaw); const fy0 = Math.sin(c.yaw); const deep = Math.cos(c.pit) - t2 * Math.abs(Math.sin(c.pit)); const wide = deep > 0.1 ? Math.atan((t2 * W) / H / deep) : 1.57; const sw = Math.sin(wide); const cw = Math.cos(wide); const flat = place(0, 0, 0);
    for (const q of this.land.map((q) => ({ q, d: (q.x - eye[0]) ** 2 + (q.y - eye[1]) ** 2 })).sort((a, b) => a.d - b.d)) { const dx = q.q.x - eye[0]; const dy = q.q.y - eye[1]; const f = dx * fx0 + dy * fy0; const side = Math.abs(dx * fy0 - dy * fx0); if (f < -q.q.r || side * cw - f * sw > q.q.r) continue; p.draw(q.q.b, flat); }
    p.heaven(L.sky[0], L.sky[1], Math.max(-3, Math.min(3, -Math.tan(c.pit) / t2)), 0.62 / t2); this.sky(eye, L); p.water(SEA, L.sea[0], L.sea[1], this.t / 900, R.st.n / 2, R.st.n / 2);
    const face: number[] = []; const shade = new Shades(this.buf); const camR: V3 = [Math.sin(c.yaw), -Math.cos(c.yaw), 0]; const up: V3 = [-Math.sin(c.pit) * Math.cos(c.yaw), -Math.sin(c.pit) * Math.sin(c.yaw), Math.cos(c.pit)];
    // 땅에 붙는 것: 그림자 · 그을음 · 떨어질 자리
    this.marks = this.marks.filter((m) => this.t - m.at < 9_000).slice(-14); for (const m of this.marks) shade.flat(m.x, m.y, this.floor(m.x, m.y) + 0.03, m.r, [0.16, 0.1, 0.12], 0.32 * (1 - (this.t - m.at) / 9_000)); for (const { s } of all) if (!s.dead) shade.flat(s.x, s.y, this.floor(s.x, s.y) + 0.035, 0.86, [0.1, 0.06, 0.16], 0.42);
    for (const b of o.crates) { const f = Math.max(0, 1 - (T - b.t) / 900); shade.flat(b.x, b.y, this.floor(b.x, b.y) + 0.03, 0.6 - f * 0.3, [0.1, 0.06, 0.16], 0.4); } if (o.ring) { const q = o.ring; const z = this.floor(q.x, q.y) + 0.06; const k = 1 + 0.06 * Math.sin(this.t / 90); const col: V3 = q.hot ? [1, 0.25, 0.22] : [1, 0.95, 0.6]; shade.ring(q.x, q.y, Math.max(z, SEA + 0.05), q.r * k, 0.13, col, 0.95); shade.ring(q.x, q.y, Math.max(z, SEA + 0.05), 0.3, 0.1, col, 0.95); } this.decals(shade, T); p.smoke(this.buf, shade.n); this.things(T, camR, up);
    for (const b of o.crates) { const f = Math.max(0, 1 - (T - b.t) / 900); const z = this.floor(b.x, b.y) + f * f * 9 + 0.06 + Math.sin(this.t / 300 + b.id) * 0.06; p.draw(this.crates.get(b.k)!, place(b.x, b.y, z, this.t / 900 + b.id, 0, 0, 1.05), { line: this.spec.ink > 1 ? INK : 0 }); }
    for (const { s, m } of all) {
      if (o.hideMe && s.me) continue; const kit = this.kits.get(s.arm)!; const over = s.dead && this.stays ? Math.min(1, (this.t - m.deadAt) / 420) : 0; const gone = s.dead && !this.stays ? (this.t - m.deadAt) / 700 : 0; if (gone >= 1) continue; if (s.safe && !s.dead && T > 0 && Math.floor(this.t / 110) % 3 === 0) continue; const sink = R.land.g[cellOf(R.land, s.x, s.y)] <= WET && !s.air ? -0.18 : 0; const z = m.z + sink + (over ? 1.12 * over + Math.sin(over * Math.PI) * 1.1 : s.dead ? 0.2 : Math.sin(m.bob) * 0.012); const roll = m.roll + over * Math.PI; const glow: [number, number, number, number] = m.flash > 0 ? [1, 1, 1, Math.min(0.85, m.flash)] : over ? [0.25, 0.2, 0.28, 0.35] : s.dead ? [0.2, 0.15, 0.2, 0.75] : [0, 0, 0, 0]; const k = 1 - gone * 0.9; const near = Math.hypot(s.x - c.x, s.y - c.y); const line = this.spec.ink && near < 24 ? INK + near * 0.0011 : 0;
      p.draw(kit.hull, place(s.x, s.y, z, s.a, m.pitch, roll, k), { paint: m.color, glow, line }); p.draw(kit.turret, place(s.x, s.y, z, s.yaw, m.pitch * 0.4, over * Math.PI, k), { paint: m.color, glow, line }); const back = m.kick * 0.24; const cy = Math.cos(s.yaw); const sy = Math.sin(s.yaw); p.draw(kit.gun, place(s.x + cy * (kit.k.gx - back * Math.cos(s.pit)) * k, s.y + sy * (kit.k.gx - back * Math.cos(s.pit)) * k, z + (kit.k.gz * (1 - 2 * over) - back * Math.sin(s.pit)) * k, s.yaw, over ? 0 : s.pit, over * Math.PI, k), { paint: m.color, glow, line });
      if (!s.dead) { const z0 = 0.3; const fx = s.x + cy * kit.k.fx; const fy = s.y + sy * kit.k.fx; const fz = z + kit.k.fz + 0.06; const e = m.face; const u0 = (e % 4) / 4; const v0 = Math.floor(e / 4) / 2; const q = (a: number, b: number): number[] => [fx + (camR[0] * a + up[0] * b) * z0, fy + (camR[1] * a + up[1] * b) * z0, fz + (camR[2] * a + up[2] * b) * z0, u0 + (a * 0.5 + 0.5) / 4, v0 + (0.5 - b * 0.5) / 2]; face.push(...q(-1, -1), ...q(1, -1), ...q(1, 1), ...q(-1, -1), ...q(1, 1), ...q(-1, 1)); }
    }
    for (const s of R.shells(T)) { const y = Math.atan2(s.vy, s.vx); const q = Math.atan2(s.vz, Math.hypot(s.vx, s.vy)); p.draw(this.shells.get(s.arm + (s.k === 2 || (s.k === 1 && s.n === 1) ? 2 : ''))!, place(s.x, s.y, s.z, y, q, this.t / 60, 1.25), { line: this.spec.ink > 1 ? INK : 0 }); if (this.spec.bits > 0.9 || (this.tick && this.spec.bits > 0.3)) this.add({ x: s.x, y: s.y, z: s.z, s: s.n > 1 ? 0.07 : 0.11, grow: 0.25, ms: 380, c: s.k === 1 ? hex('#ffd8a8') : hex('#ffffff'), a: 0.45 }); }
    p.faces(face); this.smoke(dt, camR, up, all, eye);
  }
  protected floor(x: number, y: number): number { return Math.max(SEA, groundAt(this.R.land, x, y)); }
  protected sky(eye: V3, L: Look): void {
    const s = new Shades(this.buf); const cy = this.cam.yaw; const r: V3 = [Math.sin(cy), -Math.cos(cy), 0]; const moon = this.R.st.way === 'moon'; for (const f of this.far) { const a = f.a + (moon ? 0 : this.t / 900_000); if (Math.cos(a - cy) < 0.1) continue; const D = 95; const x = eye[0] + Math.cos(a) * D; const y = eye[1] + Math.sin(a) * D; const z = eye[2] + f.h * D; if (moon) s.face(x, y, z, r, [0, 0, 1], f.s, [1, 1, 0.92], 0.55 + 0.45 * Math.sin(this.t / 700 + f.d * 9)); else for (const [p, q, k] of [[0, 0, 1], [-0.9, -0.15, 0.7], [0.95, -0.2, 0.75], [0.35, 0.35, 0.7]]) s.face(x + r[0] * p * f.s, y + r[1] * p * f.s, z + q * f.s, r, [0, 0, 1], f.s * k, [1, 1, 1], 0.8); }
    if (moon) { const a = 0.9; const x = eye[0] + Math.cos(a) * 90; const y = eye[1] + Math.sin(a) * 90; const z = eye[2] + 34; s.face(x, y, z, r, [0, 0, 1], 11, hex('#4dabf7'), 1); s.face(x + r[0] * 3, y + r[1] * 3, z + 2, r, [0, 0, 1], 4.6, hex('#69db7c'), 0.95); s.face(x - r[0] * 4, y - r[1] * 4, z - 3, r, [0, 0, 1], 3.6, hex('#69db7c'), 0.95); s.face(x + r[0] * 1, y + r[1] * 1, z - 6, r, [0, 0, 1], 3, hex('#ffffff'), 0.7); } void L; this.p.smoke(this.buf, s.n);
  }
  protected smoke(dt: number, r: V3, u: V3, all: { s: Seen; m: Mover }[], eye: V3): void {
    const s = dt / 1000; const list: Bit[] = []; for (const b of this.bits) { b.age += dt; if (b.age >= b.ms) continue; b.vz -= b.g * s; b.x += b.vx * s; b.y += b.vy * s; b.z += b.vz * s; b.s += b.grow * s; list.push(b); } this.bits = list; const far = (b: Bit) => (b.x - eye[0]) ** 2 + (b.y - eye[1]) ** 2; const q = new Shades(this.buf); for (const b of list.filter((x) => !x.add).sort((a, b) => far(b) - far(a))) q.face(b.x, b.y, b.z, r, u, b.s, b.c, b.a * Math.min(1, (1 - b.age / b.ms) * 2));
    for (const { s: x } of all) if (x.pot && !x.dead) q.face(x.x, x.y, x.z + 0.7, r, u, 1.25, [0.55, 0.85, 1], 0.42); this.mist(q, r, u); if (this.R.st.way === 'snow') for (let i = 0; i < 60 * this.spec.bits; i++) { const a = i * 2.39996; const d = 1.5 + (i % 12) * 0.9; const z = 6 - (((this.t / 1000) * (0.7 + (i % 5) * 0.12) + i * 0.37) % 6.5); q.face(eye[0] + Math.cos(a + this.t / 9_000) * d, eye[1] + Math.sin(a + this.t / 9_000) * d, eye[2] + z - 3, r, u, 0.035, [1, 1, 1], 0.85); } this.p.smoke(this.buf, q.n);
    const g = new Shades(this.buf); for (const b of list) if (b.add) g.face(b.x, b.y, b.z, r, u, b.s, b.c, b.a * (1 - b.age / b.ms)); this.glows(g, r, u); this.p.smoke(this.buf, g.n, true);
  }
  /** 탱크 고르기에 쓸 사진: 한 대를 비스듬히 놓고 찍는다 */
  portrait(arm: ArmId, W: number, H: number, color: V3, back: [V3, V3]): void {
    const p = this.p; const k = this.kits.get(arm)!; const eye: V3 = [2.35, 1.75, 1.72]; const yaw = Math.atan2(-eye[1], -eye[0]); const pit = -0.41; const fov = 0.66; const VP = times(persp(fov, W / H, 0.1, 50), lookM(eye, yaw, pit)); p.begin(W, H, VP, eye, { sun: SUN, amb: [0.62, 0.62, 0.68], fog: back[1], near: 40, far: 60 }); p.heaven(back[0], back[1], 0.2, 1); const m = place(0.1, 0, 0, 0.12); const t = place(0.1, 0, 0, -0.1);
    p.draw(k.hull, m, { paint: color, line: INK }); p.draw(k.turret, t, { paint: color, line: INK }); p.draw(k.gun, place(0.1 + Math.cos(-0.1) * k.k.gx, Math.sin(-0.1) * k.k.gx, k.k.gz, -0.1, 0.22), { paint: color, line: INK });
  }
  /** 빈 하늘 앞에서 한 장 */
  protected shoot(c: Cam, W: number, H: number, f: () => void): void { const eye: V3 = [c.x, c.y, c.z]; const VP = times(persp(c.fov, W / H, 0.1, 80), lookM(eye, c.yaw, c.pit)); this.p.begin(W, H, VP, eye, { sun: SUN, amb: [0.66, 0.66, 0.72], fog: hex('#fff3bf'), near: 60, far: 90 }); this.p.heaven(hex('#a5d8ff'), hex('#fff3bf'), -0.2, 1.2); f(); }
  /** 판 위의 점이 화면 어디인가 (px) */
  at(x: number, y: number, z: number, w: number, h: number): { x: number; y: number; d: number } | null { return project(this.VP, x, y, z, w, h); }
}
/** 움직이는 대로 덜컹이고 기운다 (장면마다 탱크 하나) */
export function rideOn(m: Mover, x: Seen, land: Land, dt: number): void { m.v ??= x.v; const q = Math.min(1, dt / 90); m.z = x.air || Math.abs(x.z - m.z) > 1.6 ? x.z : m.z + (x.z - m.z) * q; m.kick = Math.max(0, m.kick - dt / 230); m.flash = Math.max(0, m.flash - dt / 170); m.bob += x.v * dt * 0.011; const a = (x.v - m.v) * 0.045; const cx = Math.cos(x.a) * 0.45; const cy = Math.sin(x.a) * 0.45; const G = (dx: number, dy: number) => (x.air ? 0 : groundAt(land, x.x + dx, x.y + dy)); const lean = (d: number) => Math.max(-0.42, Math.min(0.42, d * 0.42)); m.pitch += (Math.max(-0.13, Math.min(0.13, a + (x.air ? 0.12 : 0))) + lean(G(cx, cy) - G(-cx, -cy)) - m.pitch) * q * 0.6; m.roll += (lean(G(-cy, cx) - G(cy, -cx)) - m.roll) * q * 0.6; m.v += (x.v - m.v) * q * 0.5; }
/** 세워도 눕혀도 옆이 너무 좁지 않게: 세로 각도를 정한다 */
export function fovOf(w: number, h: number, v: number, side: number): number { const a = w / h; const t = Math.max(Math.tan((v * Math.PI) / 360), Math.tan((47 * side * Math.PI) / 360) / a); return Math.min(1.5, 2 * Math.atan(t)); }

/** 반투명 조각을 한 자리에 모아 적는다 */
export class Shades {
  n = 0; constructor(private b: Float32Array) {}
  private v(x: number, y: number, z: number, c: V3, a: number, u: number, w: number): void { const i = this.n * 9; const b = this.b; if (i + 9 > b.length) return; b[i] = x; b[i + 1] = y; b[i + 2] = z; b[i + 3] = c[0]; b[i + 4] = c[1]; b[i + 5] = c[2]; b[i + 6] = a; b[i + 7] = u; b[i + 8] = w; this.n++; }
  face(x: number, y: number, z: number, r: V3, u: V3, s: number, c: V3, a: number): void { const p = (i: number, j: number) => this.v(x + (r[0] * i + u[0] * j) * s, y + (r[1] * i + u[1] * j) * s, z + (r[2] * i + u[2] * j) * s, c, a, i, j); p(-1, -1); p(1, -1); p(1, 1); p(-1, -1); p(1, 1); p(-1, 1); }
  tri(p: V3, q: V3, r: V3, c: V3, a: number): void { for (const o of [p, q, r]) this.v(o[0], o[1], o[2], c, a, 0, 0); }
  flat(x: number, y: number, z: number, s: number, c: V3, a: number): void { this.face(x, y, z, [1, 0, 0], [0, 1, 0], s, c, a); }
  ring(x: number, y: number, z: number, r: number, w: number, c: V3, a: number): void { const n = 28; for (let i = 0; i < n; i++) { const p = (i / n) * Math.PI * 2; const q = ((i + 1) / n) * Math.PI * 2; const A = [Math.cos(p), Math.sin(p)]; const B = [Math.cos(q), Math.sin(q)]; const o = r; const m = r - w; this.v(x + A[0] * m, y + A[1] * m, z, c, a, 0, 0); this.v(x + A[0] * o, y + A[1] * o, z, c, a, 0, 0); this.v(x + B[0] * o, y + B[1] * o, z, c, a, 0, 0); this.v(x + A[0] * m, y + A[1] * m, z, c, a, 0, 0); this.v(x + B[0] * o, y + B[1] * o, z, c, a, 0, 0); this.v(x + B[0] * m, y + B[1] * m, z, c, a, 0, 0); } }
}
