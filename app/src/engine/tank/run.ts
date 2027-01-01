// 한 폰이 탱크 대결을 굴리는 일: 내 탱크는 바로 움직이고, 남은 소식을 받아 이어 그리고, NPC 는 심판이 적은 길을 따라간다.
// 포탄은 모두 여기서 날린다. 내가 맞았는지는 내 폰이 보고 심판에게 알린다. 남이 쏜 것은 늦게 알게 된 만큼 늦게 출발시킨다: 내 눈앞에서 다 날아온 뒤에 맞는다.
// 화면도 네트워크도 모른다 (보내기는 넘겨받은 함수로). 폰 여러 대를 흉내 내 시험한다 (tests/unit/tankNet.test.ts).
import { SAFE_MS, airOf, baseLand, isSafe, packMe, pain, pidOf, raceNo, readShot, shotNo, unpackMe, type Crate, type MeLine, type TankAction, type TankState } from '../tank';
import { ARMS, BIG_SHOTS, HEAL, LOOT_R, POT_MS, RUSH_MS, roundOf, type ArmId, type LootId, type Round } from './arms';
import { openTrail, poseAt, type Trail } from './bot';
import { HOP_MS, SINK_MS, hop, hopZ, inWater, newDrive, standZ, stepDrive, type Drive, type Push } from './drive';
import { clear, copyLand, dig, unpackLand, wallCells, type Base, type Land } from './land';
import { BODY_R, GROUND, MUZZLE, PIT_MAX, PIT_MIN, WATER, at, hurtBy, norm, packShot, pelletsOf, sweep, unpackShot, wrap, type Body, type Hit, type Pellet, type Shot } from './shell';

export type TankView = Omit<TankState, 'rng' | 'mind' | 'struck' | 'crateAt' | 'last'>;
export type TankEvent =
  | { k: 'fire'; by: string; x: number; y: number; z: number; yaw: number; big: number }
  | { k: 'boom'; by: string; x: number; y: number; z: number; r: number; on: string; dug: number }
  /** 내가 맞힌 숫자 · 내가 맞은 숫자(온 쪽) */
  | { k: 'mark'; to: string; n: number; x: number; y: number; z: number } | { k: 'ouch'; by: string; n: number; dir: number }
  | { k: 'ko'; by: string; to: string; sunk: boolean } | { k: 'dead' } | { k: 'born' } | { k: 'back' } | { k: 'loot'; l: LootId } | { k: 'splash' } | { k: 'hop' } | { k: 'pot' } | { k: 'wall' } | { k: 'full' } | { k: 'ready' } | { k: 'blocked' };
/** 화면에 그릴 탱크 하나 */
export interface Seen { seat: string; arm: ArmId; side: number; x: number; y: number; z: number; a: number; yaw: number; pit: number; v: number; air: boolean; pot: boolean; wet: boolean; hold: boolean; dead: boolean; safe: boolean; hp: number; top: number; me: boolean }
export interface TankOut { act: (a: TankAction) => void; send: (line: string) => void; fast: () => boolean }
/** 빠른 길로 보내는 틈: 움직일 때 · 가만히 있을 때. 심판에게 알리는 틈: 빠른 길이 있을 때 · 없을 때 */
export const SEND_MS = 120; export const IDLE_MS = 700; export const TELL_MS = 700; export const SLOW_MS = 350;
/** 이보다 짧게 누르면 「톡」 */
export const TAP_MS = 190;
const DT = 1000 / 60; const LOST_MS = 1_500; const NEVER = -1e9;
/** 늦게 알게 된 포탄을 늦게 출발시키는 만큼의 끝 */
const LATE_MAX = 900;

interface Fly { s: Shot; r: Round; off: number; list: { p: number; pid: string; q: Pellet; s: number; hit: boolean }[] }
interface Boom { pid: string; t: number; x: number; y: number; z: number; r: Round }
interface Peer { l: MeLine; err: number[]; from: number; heard: number; airT: number; hp: number }

export class TankRun {
  st: TankView; readonly race: number; readonly base: Base; land: Land; /** 땅이 바뀔 때마다 오른다 (그림을 새로 만든다) */ landNo = 0;
  me: Drive | null = null; arm: ArmId = 'can'; events: TankEvent[] = []; flies: Fly[] = [];
  /** 손: 가고 싶은 쪽(판 위의 방향) · 쏘기를 누르고 있나 */
  go: Push = { x: 0, y: 0 }; hold = false;
  /** 모은 힘 (−1 안 모으는 중) · 다시 쏠 수 있는 때 · 특기 */
  pow = -1; fireAt = 0; spAt = 0; rushTo = NEVER; big = 0; potTo = NEVER;
  /** 떨어질 곳 (힘을 모으는 동안) */
  guess: Hit | null = null; /** 겨누고 있는 상대 */ foe = '';
  T = 0;
  protected idx: number; protected life = 0; protected born = 0; protected calmTo = 1e12; protected dead = false; protected q: number; protected wait: { q: number; n: number; t: number }[] = []; protected booms: Boom[] = []; protected pred: { pid: string; to: string; n: number; t: number }[] = []; protected known = new Map<string, number>();
  protected peers = new Map<string, Peer>(); protected trails = new Map<string, Trail>(); protected ease = new Map<string, { x: number; y: number; at: number }>(); protected taken = new Map<number, number>(); protected sentAt = NEVER; protected toldAt = NEVER; protected sig = ''; protected lastShot = ''; protected asleep = false; protected stick = 0; protected lookAt = NEVER; protected fed: number; protected pots = new Map<string, number>(); protected sunkAsk = NEVER; protected tookAt = NEVER; protected near: Seen[] = []; protected wasReady = true; protected aired = new Map<string, number>();

  constructor(protected id: string, st: TankView, protected out: TankOut, T: number) {
    this.st = st; this.race = raceNo(st); this.base = baseLand(st); this.land = copyLand(this.base); this.T = Math.max(0, T); this.idx = st.participants.indexOf(id); this.q = st.seq[id] ?? 0; this.fed = Math.max(0, ...st.feed.map((f) => f.t)); this.spAt = Math.max(3_000, T + 3_000);
    if (this.idx >= 0) { const l = st.life[id]; this.spawn(l.x, l.y); this.life = l.n; this.born = l.t; this.arm = st.arm[id]; const m = unpackMe(st.at[id], this.race); if (m && m.life === l.n % 36 && T > 0 && T - m.t < 60_000) Object.assign(this.me!, { x: m.x, y: m.y, a: m.a, yaw: m.yaw, pit: m.pit }); }
    for (const v of st.shots) { const o = readShot(st, v); if (o) this.known.set(o.i.toString(36) + o.s.no, T); } this.sync(st, T);
  }
  protected spawn(x: number, y: number): void { const c = this.st.n / 2; this.me = newDrive(x, y, Math.atan2(c - y, c - x)); this.pow = -1; this.hold = false; this.rushTo = this.potTo = NEVER; this.big = 0; this.wait = []; this.dead = false; this.soon = false; this.fireAt = this.T + 300; }
  get playing(): boolean { return this.st.phase === 'play'; }
  get alive(): boolean { return !!this.me && !this.dead && this.st.dead[this.id] === undefined && this.st.out[this.id] === undefined; }
  /** 내 힘: 심판이 셈한 데서 아직 안 셈한 것을 뺀다 */
  get hp(): number { const top = ARMS[this.arm].hp; return Math.max(0, Math.min(top, (this.st.hp[this.id] ?? top) - this.wait.reduce((a, w) => a + w.n, 0))); }
  safe(T = this.T): boolean { return T < Math.min(this.born + SAFE_MS, this.calmTo); }
  sleep(on: boolean): void { this.asleep = on; if (on) this.pow = -1; }
  driven(): boolean { return !!this.st.bot[this.id]; }
  reload(): number { return ARMS[this.arm].reload * (this.T < this.rushTo ? 0.5 : 1); }

  sync(st: TankView, T: number): void {
    const was = new Map<string, { x: number; y: number }>(); for (const [x, tr] of this.trails) { const p = this.botAt(x, tr, T); was.set(x, { x: p.x, y: p.y }); } const alive = this.alive; this.st = st;
    for (const x of st.participants) if (x !== this.id && !st.bot[x]) this.hear(x, st.at[x], T);
    this.trails = new Map(st.participants.flatMap((x) => { const t = openTrail(st.bot[x]); return t && (x !== this.id || this.asleep || this.driven()) ? [[x, t] as [string, Trail]] : []; }));
    for (const [x, tr] of this.trails) { const o = was.get(x); const n = poseAt(tr, T); if (o && Math.abs(o.x - n.x) + Math.abs(o.y - n.y) < 4) { const dx = o.x - n.x; const dy = o.y - n.y; if (Math.abs(dx) + Math.abs(dy) > 0.02) { this.ease.set(x, { x: dx, y: dy, at: T }); continue; } } this.ease.delete(x); }
    for (const v of st.shots) { const o = readShot(st, v); if (o && o.s.by !== this.id) this.learn(o.s, T); else if (o && this.driven()) this.learn(o.s, T); }
    // 땅: 심판이 적은 것 위에, 심판이 아직 모르는 내 화면의 구멍을 얹는다
    if (st.phase === 'result') { this.booms = []; this.flies = []; } const done = new Set(st.done.match(/.{4}/g) ?? []); this.booms = this.booms.filter((b) => !done.has(b.pid) && T - b.t < 3_000); this.pred = this.pred.filter((p) => !done.has(p.pid) && T - p.t < 3_000); const w = unpackLand(st.land, this.base); for (const b of this.booms) dig(w, this.base.m, b.x, b.y, b.z, b.r.dig, b.r.deep, b.r.hard);
    let same = true; for (let i = 0; i < w.g.length; i++) if (w.g[i] !== this.land.g[i] || w.b[i] !== this.land.b[i]) { same = false; break; } if (!same) { this.land = w; this.landNo++; }
    for (const f of st.feed) if (f.t > this.fed) { this.events.push({ k: 'ko', by: f.by, to: f.to, sunk: !!f.sunk }); } this.fed = Math.max(this.fed, ...st.feed.map((f) => f.t));
    this.wait = this.wait.filter((w) => w.q > (st.seq[this.id] ?? 0)); if (this.me) {
      const l = st.life[this.id]; if (l && l.n !== this.life) { this.life = l.n; this.born = l.t; this.calmTo = 1e12; this.arm = st.arm[this.id]; this.T = Math.max(this.T, 0); this.spawn(l.x, l.y); this.spAt = Math.min(this.spAt, T + 2_000); this.events.push({ k: 'born' }); this.tell(T, true); }
      if (st.phase === 'ready') { this.arm = st.arm[this.id]; this.calmTo = 1e12; }
      if (alive && !this.alive && !this.dead) this.fall(); if (this.dead && st.dead[this.id] === undefined && this.hp > 0 && !this.wait.length && l.n === this.life && T - this.sunkAsk > 2_500) this.dead = false;
      // 자리를 비운 사이 NPC 가 몰고 있었다: 거기서 이어받는다
      const tr = openTrail(st.bot[this.id]); if (tr && !this.asleep && st.phase === 'play' && this.alive && T - this.tookAt > 2_500) { this.tookAt = T; const p = poseAt(tr, T); Object.assign(this.me, { x: p.x, y: p.y, a: p.a, yaw: p.yaw, pit: p.pit, vx: 0, vy: 0 }); this.T = T; this.events.push({ k: 'back' }); this.tell(T, true); }
    }
  }
  protected fall(): void { this.dead = true; this.pow = -1; this.guess = null; this.events.push({ k: 'dead' }); }

  /** 다른 폰에서 온 줄: 자리와 마지막에 쏜 것 */
  hear(seat: string, line: unknown, T: number): void {
    if (seat === this.id) return; const l = unpackMe(line, this.race); if (!l || l.t > T + 2_000) return; const o = this.peers.get(seat); if (l.shot) { const s = unpackShot(l.shot, seat); if (s) this.learn(s, T); }
    if (o && l.t <= o.l.t) return; const p: Peer = { l, err: [0, 0, 0, 0, 0], from: T, heard: T, airT: o?.airT ?? NEVER, hp: l.hp }; if (l.f & 1 && !(o && o.l.f & 1)) p.airT = Math.min(T, l.t + 60);
    if (o) { const a = this.peerAt(o, T); this.peers.set(seat, p); const b = this.peerAt(p, T); if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 4 && o.l.life === l.life) p.err = [a[0] - b[0], a[1] - b[1], wrap(a[2] - b[2]), wrap(a[3] - b[3]), a[4] - b[4]];
      // 내가 쏜 것 가까이 있던 사람의 힘이 줄었다: 맞힌 것
      if (o.l.life === l.life && l.hp < o.l.hp) { const n = o.l.hp - l.hp; const h = this.mine.find((x) => T - x.t < 1_600 && (x.x - l.x) ** 2 + (x.y - l.y) ** 2 < (x.r + 2.2) ** 2); if (h && this.st.side[seat] !== this.st.side[this.id]) this.events.push({ k: 'mark', to: seat, n, x: l.x, y: l.y, z: h.z }); }
    } else this.peers.set(seat, p); if (l.f & 2) this.pots.set(seat, T + 400);
  }
  protected mine: { x: number; y: number; z: number; r: number; t: number }[] = [];
  protected peerAt(p: Peer, T: number): number[] { const l = p.l; const s = Math.max(0, Math.min(0.9, (T - l.t) / 1000)); const k = Math.exp(-Math.max(0, T - p.from) / 130); const fade = s < 0.35 ? s : 0.35 + (s - 0.35) * 0.5; return [l.x + l.vx * fade + p.err[0] * k, l.y + l.vy * fade + p.err[1] * k, l.a + p.err[2] * k, l.yaw + p.err[3] * k, l.pit + p.err[4] * k]; }
  protected botAt(seat: string, tr: Trail, T: number): { x: number; y: number; a: number; yaw: number; pit: number; air: number } { const p = poseAt(tr, T); const e = this.ease.get(seat); if (e) { const k = Math.exp(-Math.max(0, T - e.at) / 160); p.x += e.x * k; p.y += e.y * k; } return p; }
  /** 새 포탄을 알게 됐다 */
  protected learn(s: Shot, T: number): void {
    const key = this.st.participants.indexOf(s.by).toString(36) + s.no; const k = this.known.get(key); if (k !== undefined && T - k < 60_000) return; this.known.set(key, T); if (this.known.size > 260) for (const [x, t] of this.known) if (T - t > 60_000) this.known.delete(x);
    const late = T - s.t; if (late > 2_600) return; this.launch(s, Math.max(0, Math.min(LATE_MAX, late - 60)));
  }
  protected launch(s: Shot, off: number): void { const i = this.st.participants.indexOf(s.by); this.flies.push({ s, r: roundOf(s.arm, s.k), off, list: pelletsOf(s, airOf(this.st, s.t)).map((q, p) => ({ p, pid: pidOf(i, s.no, p), q, s: 0, hit: false })) }); if (this.T >= s.t + off - 30) this.muzzle(s); }
  protected muzzle(s: Shot): void { this.events.push({ k: 'fire', by: s.by, x: s.x, y: s.y, z: s.z, yaw: s.yaw, big: s.k }); this.shown.add(`${s.by}${s.no}`); if (this.shown.size > 200) this.shown.clear(); }
  protected shown = new Set<string>();

  /** 시각 T 까지 굴린다 */
  step(T: number): void {
    if (T <= 0) { this.T = T; return; } if (T - this.T > LOST_MS) this.T = T - DT; if (this.st.phase !== 'play') { this.T = T; return; } this.near = this.seen(T);
    if (this.me && !this.driven()) { const pals = this.near.filter((x) => !x.me && !x.dead); let n = 0; while (this.T + DT <= T && n++ < 100) { this.T += DT; if (this.alive) this.one(pals); } this.aim(); this.tell(T); } else this.T = T;
    this.fliesOn(T);
  }
  protected one(pals: Seen[]): void {
    const m = this.me!; const T = this.T; const wasAir = m.air > 0; if (stepDrive(this.land, m, this.arm, this.go, DT, pals)) this.events.push({ k: 'splash' }); if (wasAir && m.air <= 0) this.events.push({ k: 'splash' });
    if (m.wet >= SINK_MS && T - this.sunkAsk > 3_000) { this.sunkAsk = T; this.q++; this.out.act({ type: 'sink', q: this.q, ms: Math.round(T) }); this.fall(); return; }
    if (this.wait.length === 0 || m.air <= 0) for (const c of this.crates(T)) if (T > c.t + 900 && (c.x - m.x) ** 2 + (c.y - m.y) ** 2 < LOOT_R * LOOT_R && m.air <= 0) { this.taken.set(c.id, T); this.q++; this.out.act({ type: 'take', q: this.q, id: c.id, ms: Math.round(T) }); if (c.k === 'heal') this.wait.push({ q: this.q, n: -HEAL, t: T }); else if (c.k === 'wind') this.rushTo = T + RUSH_MS; else this.big = BIG_SHOTS; this.events.push({ k: 'loot', l: c.k }); }
    // 힘 모으기: 떨어질 곳이 상대에 닿으면 잠깐 천천히 찬다 (조준 도우미)
    const ready = T >= this.fireAt; if (ready && !this.wasReady) this.events.push({ k: 'ready' }); this.wasReady = ready; if (this.soon && ready) { this.soon = false; if (m.air <= 0) { this.pow = 0; this.downAt = T; this.fire(); return; } } if (this.hold && ready && m.air <= 0) { if (this.pow < 0) { this.pow = 0; this.stick = 900; } const slow = this.st.s.help === 'on' && this.stick > 0 && this.onFoe(); if (slow) this.stick -= DT; const was = this.pow; this.pow = Math.min(100, this.pow + (DT / ARMS[this.arm].charge) * 100 * (slow ? 0.1 : 1)); if (this.pow >= 100 && was < 100) this.events.push({ k: 'full' }); } else if (this.hold && m.air > 0) this.pow = -1;
  }
  protected onFoe(): boolean { const g = this.guess; return !!g && this.near.some((x) => !x.me && !x.dead && x.side !== this.st.side[this.id] && (x.x - g.x) ** 2 + (x.y - g.y) ** 2 < (g.on === x.seat ? 9 : 1.7)); }
  /** 손으로 포탑을 돌린다 (라디안) */
  look(dx: number, dy: number): void { const m = this.me; if (!m || !this.alive) return; m.yaw = wrap(m.yaw + dx); m.pit = Math.max(PIT_MIN, Math.min(PIT_MAX, m.pit + dy)); this.lookAt = this.T; }
  /** 지금 상태로 쏘면 어디 떨어지나, 그리고 조준 도우미 */
  protected aimT = 0;
  protected aim(): void {
    const m = this.me!; const dt = Math.min(60, Math.max(0, this.T - this.aimT)); this.aimT = this.T; this.guess = null; this.foe = ''; if (!this.alive) return; const mz = standZ(this.land, m.x, m.y) + MUZZLE;
    // 가장 가운데 가까운 상대
    let best = 0.62; let to = 0; let far = 0; let tz = 0; for (const x of this.near) { if (x.me || x.dead || x.side === this.st.side[this.id]) continue; const d = Math.sqrt((x.x - m.x) ** 2 + (x.y - m.y) ** 2); if (d > 26 || d < 0.5) continue; const off = wrap(Math.atan2(x.y - m.y, x.x - m.x) - m.yaw); const v = Math.abs(off) + d * 0.008; if (v < best) { best = v; to = off; far = d; this.foe = x.seat; tz = x.z; } }
    if (this.foe && this.st.s.help === 'on') {
      const quiet = this.T - this.lookAt; const pull = quiet > 450 ? 1 : quiet > 120 ? 0.3 : 0.12; const f = this.near.find((x) => x.seat === this.foe)!; const see = clear(this.land, m.x, m.y, mz, f.x, f.y, tz + 0.8); if (pull > 0.2 || Math.abs(to) < 0.1) m.yaw = wrap(m.yaw + Math.sign(to) * Math.min(Math.abs(to), (see ? 1.5 : 0.6) * pull * (dt / 1000)));
      // 손을 놓고 있으면 포신도: 보이면 낮게, 벽에 가렸으면 높이
      if (quiet > 700) { const want = !see ? 0.78 : far > 15 ? 0.42 : 0.2; m.pit += Math.max(-1, Math.min(1, want - m.pit)) * Math.min(1, dt / 380); }
    }
    if (this.pow >= 0) this.guess = this.land1(this.shotNow(this.pow));
  }
  protected pellets(s: Shot): Pellet[] { return pelletsOf(s, airOf(this.st, s.t)); }
  protected land1(s: Shot): Hit | null { const p = pelletsOf(s, airOf(this.st, s.t)); const q = p[(p.length - 1) >> 1]; const b: Body[] = this.near.filter((x) => !x.me && !x.dead).map((x) => ({ id: x.seat, x: x.x, y: x.y, z: x.z })); return sweep(this.land, q, 0, 6, () => b, this.id); }
  /** 포탄이 갈 길 (그림용): 점 여럿 */
  arc(n = 26): [number, number, number][] { const g = this.guess; if (!g || !this.me) return []; const s = this.shotNow(this.pow); const p = pelletsOf(s, airOf(this.st, s.t)); const q = p[(p.length - 1) >> 1]; return Array.from({ length: n }, (_, i) => at(q, (g.s * (i + 1)) / (n + 1))); }
  protected shotNow(pow: number): Shot { const m = this.me!; const T = Math.round(this.T); return { by: this.id, no: shotNo(T), k: this.big > 0 ? 2 : 0, arm: this.arm, t: T, x: m.x, y: m.y, z: standZ(this.land, m.x, m.y) + MUZZLE, yaw: norm(m.yaw), pit: m.pit, pow }; }
  protected shoot(s0: Shot): void {
    // 남이 받아서 셈할 것과 똑같이: 글자로 바꿨다 되돌린 것을 쏜다
    const v = packShot(s0); const s = unpackShot(v, this.id)!; this.lastShot = v; this.known.set(this.idx.toString(36) + s.no, this.T); this.launch(s, 0); this.out.act({ type: 'shot', s: v }); this.calmTo = Math.min(this.calmTo, this.T); this.tell(this.T, true);
  }
  /** 쏘기 단추를 눌렀다 */
  press(): void { this.hold = true; this.soon = false; this.downAt = this.T; if (this.pow < 0 && this.alive && this.playing && !this.driven() && this.T >= this.fireAt && this.me!.air <= 0 && this.T > 0) { this.pow = 0; this.stick = 900; } }
  protected downAt = NEVER; /** 장전이 끝나기 조금 전에 톡 눌렀다: 끝나는 대로 쏜다 */ protected soon = false;
  /** 쏘기 단추에서 손을 뗐다. 조준 도우미가 켜져 있을 때 톡 누르기만 하면 겨눈 상대에게 닿을 만큼 어림잡아 쏜다 (조금씩 빗나간다) */
  fire(): boolean {
    let p = this.pow; const tap = this.T - this.downAt < TAP_MS; this.hold = false; this.pow = -1; if (!this.alive || !this.playing || this.driven()) return false; if (p < 0) { this.soon = tap && this.T < this.fireAt && this.fireAt - this.T < 450; return false; }
    if (tap && this.st.s.help === 'on' && this.foe) p = Math.max(0, Math.min(100, this.foePow(this.big > 0 ? 2 : 0) + (((Math.round(this.T) * 7_919) % 1_000) / 1_000 - 0.5) * 18)); const s = this.shotNow(p); if (this.big > 0) this.big--; this.fireAt = this.T + this.reload(); this.wasReady = false; this.shoot(s); return true; }
  /** 모으던 힘을 버린다 */
  cancel(): void { this.hold = false; this.pow = -1; }
  special(): boolean {
    const m = this.me; if (!m || !this.alive || !this.playing || this.T < this.spAt || m.air > 0 || this.driven() || this.T <= 0) return false; const a = ARMS[this.arm]; const kind = a.special.kind;
    if (kind === 'shot') { const s = { ...this.shotNow(this.pow >= 0 ? this.pow : this.foePow()), k: 1 }; this.cancel(); this.fireAt = Math.max(this.fireAt, this.T + 700); this.wasReady = false; this.shoot(s); }
    else if (kind === 'wall') { const c = wallCells(this.land, m.x, m.y, m.yaw); if (c.length < 2) { this.events.push({ k: 'blocked' }); return false; } this.out.act({ type: 'wall', x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100, yaw: Math.round(m.yaw * 1000) / 1000, ms: Math.round(this.T) }); const w = copyLand(this.land); for (const i of c) w.b[i] = 4; this.land = w; this.landNo++; this.events.push({ k: 'wall' }); }
    else if (kind === 'hop') { const L = Math.sqrt(this.go.x ** 2 + this.go.y ** 2); hop(m, L > 0.3 ? Math.atan2(this.go.y, this.go.x) : m.yaw); this.cancel(); this.events.push({ k: 'hop' }); }
    else { this.potTo = this.T + POT_MS; this.events.push({ k: 'pot' }); }
    this.spAt = this.T + a.special.rest; this.tell(this.T, true); return true;
  }
  /** 힘을 안 모으고 특기를 쐈을 때: 겨눈 상대까지 닿을 힘 */
  protected foePow(k = 1): number { const f = this.near.find((x) => x.seat === this.foe); if (!f) return 45; let best = 45; let off = 1e9; for (let p = 0; p <= 100; p += 5) { const h = this.land1({ ...this.shotNow(p), k }); if (!h) continue; const d = (h.x - f.x) ** 2 + (h.y - f.y) ** 2; if (d < off) { off = d; best = p; } } return best; }
  crates(T: number): Crate[] { for (const [id, t] of this.taken) if (T - t > 4_000 && !this.st.crates.some((c) => c.id === id)) this.taken.delete(id); return this.st.crates.filter((c) => !(this.taken.has(c.id) && T - this.taken.get(c.id)! < 4_000)); }

  // ── 포탄 날리기 ──
  protected fliesOn(T: number): void {
    if (!this.flies.length) return; const all = this.seen(T); const w = this.land; const keep: { b: Body[] | null } = { b: null }; const bods = () => (keep.b ??= all.filter((x) => !x.dead).map((x) => ({ id: x.seat, x: x.x, y: x.y, z: x.z })));
    for (const f of this.flies) {
      const s = (T - f.off - f.s.t) / 1000; if (s <= 0) continue; if (!this.shown.has(`${f.s.by}${f.s.no}`)) this.muzzle(f.s);
      for (const p of f.list) { if (p.hit) continue; const h = sweep(w, p.q, p.s, s, bods, f.s.by); p.s = s; if (!h) continue; p.hit = true; p.s = h.s; this.boom(f, p.pid, h, bods(), T); keep.b = null; }
    } this.flies = this.flies.filter((f) => f.list.some((p) => !p.hit));
  }
  protected boom(f: Fly, pid: string, h: Hit, bodies: Body[], T: number): void {
    const { by } = f.s; const r = f.r; const done = (this.st.done.match(/.{4}/g) as string[] | null)?.includes(pid) ?? false; let dug = 0;
    // 내가 맞았나 (땅이 파이기 전의 벽으로 가린다)
    for (const b of bodies) {
      const n = pain(this.st, by, b.id, hurtBy(this.land, r, h, b)); if (n <= 0) continue;
      if (b.id === this.id && this.me && !this.driven()) { if (!this.alive || this.safe(T) || T < this.potTo) { if (T < this.potTo) this.events.push({ k: 'blocked' }); continue; } const q = ++this.q; this.wait.push({ q, n, t: T }); this.out.act({ type: 'hurt', q, id: pid, n, ms: Math.round(T), ...(h.on === this.id ? { d: [h.x, h.y, h.z, h.s].map((v) => Math.round(v * 1000) / 1000) } : {}) }); this.events.push({ k: 'ouch', by, n, dir: Math.atan2(f.s.y - this.me.y, f.s.x - this.me.x) }); if (this.hp <= 0) this.fall(); this.tell(T, true); }
      else if (this.st.bot[b.id] && !done && !isSafe(this.st, b.id, T) && !((this.st.pot[b.id] ?? 0) > T)) { this.pred.push({ pid, to: b.id, n, t: T }); if (by === this.id && this.st.side[b.id] !== this.st.side[this.id]) this.events.push({ k: 'mark', to: b.id, n, x: b.x, y: b.y, z: b.z + 1 }); }
    }
    if (by === this.id && h.on !== WATER) this.mine = [...this.mine.filter((x) => T - x.t < 2_000), { x: h.x, y: h.y, z: h.z, r: r.r, t: T }];
    if (!done) { const w = copyLand(this.land); dug = dig(w, this.base.m, h.x, h.y, h.z, r.dig, r.deep, r.hard); if (dug) { this.land = w; this.landNo++; } this.booms.push({ pid, t: T, x: h.x, y: h.y, z: h.z, r }); }
    this.events.push({ k: 'boom', by, x: h.x, y: h.y, z: h.z, r: r.r, on: h.on, dug });
  }

  // ── 알리기 ──
  protected line(T: number): string { const m = this.me!; const f = (m.air > 0 ? 1 : 0) + (T < this.potTo ? 2 : 0) + (this.alive ? 0 : 4) + (m.wet > 0 ? 8 : 0) + (this.pow >= 0 ? 16 : 0); return packMe(this.race, { t: T, x: m.x, y: m.y, a: m.a, yaw: m.yaw, pit: m.pit, vx: m.air > 0 ? Math.max(-7, Math.min(7, m.hx)) : m.vx, vy: m.air > 0 ? Math.max(-7, Math.min(7, m.hy)) : m.vy, f, hp: this.hp, life: this.life, shot: this.lastShot }); }
  protected tell(T: number, now = false): void {
    if (!this.me || this.st.phase !== 'play' || this.driven() && T - this.tookAt > 100 || T <= 0) return; const m = this.me; const busy = Math.abs(m.vx) + Math.abs(m.vy) > 0.3 || m.air > 0; const sig = `${Math.round(m.yaw * 25)}${Math.round(m.pit * 20)}${this.pow >= 0}`; const gap = busy || sig !== this.sig ? SEND_MS : IDLE_MS;
    if (now || T - this.sentAt >= gap) { this.sentAt = T; this.sig = sig; this.out.send(this.line(T)); } if (now ? T - this.toldAt > 250 : T - this.toldAt >= (this.out.fast() ? TELL_MS : SLOW_MS)) { this.toldAt = T; this.out.act({ type: 'at', p: this.line(T) }); }
  }

  /** 지금 보이는 모든 탱크 */
  seen(T: number): Seen[] {
    const st = this.st; const w = this.land; return st.participants.map((seat): Seen => {
      const arm = seat === this.id && this.me ? this.arm : st.arm[seat] ?? 'can'; const life = st.life[seat]; const top = ARMS[arm].hp; const base = { seat, arm, side: st.side[seat] ?? 0, top, me: false }; const gone = st.out[seat] !== undefined || (st.dead[seat] !== undefined && T >= st.dead[seat]);
      if (seat === this.id && this.me && !this.driven()) { const m = this.me; return { ...base, x: m.x, y: m.y, z: standZ(w, m.x, m.y) + hopZ(m.air), a: m.a, yaw: m.yaw, pit: m.pit, v: Math.sqrt(m.vx * m.vx + m.vy * m.vy), air: m.air > 0, pot: T < this.potTo, wet: m.wet > 0, hold: this.pow >= 0, dead: !this.alive, safe: this.safe(T), hp: this.hp, me: true }; }
      const tr = this.trails.get(seat); if (tr) { const p = this.botAt(seat, tr, T); const q = poseAt(tr, T + 120); const n = this.pred.reduce((a, x) => a + (x.to === seat ? x.n : 0), 0); const hp = Math.max(0, (st.hp[seat] ?? top) - n); let z = standZ(w, p.x, p.y); if (p.air) { const a0 = this.aired.get(seat); const t0 = a0 !== undefined && T - a0 < HOP_MS + 200 ? a0 : T; if (t0 === T) this.aired.set(seat, T); z += hopZ(Math.max(0, HOP_MS - (T - t0))); } return { ...base, x: p.x, y: p.y, z, a: p.a, yaw: p.yaw, pit: p.pit, v: Math.sqrt((q.x - p.x) ** 2 + (q.y - p.y) ** 2) / 0.12, air: !!p.air, pot: (st.pot[seat] ?? 0) > T && T > st.pot[seat] - POT_MS, wet: inWater(w, p.x, p.y), hold: false, dead: gone || hp <= 0 || (!!life && T < life.t), safe: isSafe(st, seat, T), hp, me: seat === this.id }; }
      const p = this.peers.get(seat); if (p && life && p.l.life === life.n % 36) { const v = this.peerAt(p, T); const air = (p.l.f & 1) > 0 && T - p.airT < HOP_MS; const x = Math.max(1.4, Math.min(st.n - 1.4, v[0])); const y = Math.max(1.4, Math.min(st.n - 1.4, v[1])); return { ...base, x, y, z: standZ(w, x, y) + (air ? hopZ(HOP_MS - (T - p.airT)) : 0), a: v[2], yaw: v[3], pit: v[4], v: Math.sqrt(p.l.vx ** 2 + p.l.vy ** 2), air, pot: (p.l.f & 2) > 0 && T < (this.pots.get(seat) ?? 0) + 300, wet: (p.l.f & 8) > 0, hold: (p.l.f & 16) > 0, dead: gone || (p.l.f & 4) > 0, safe: isSafe(st, seat, T), hp: p.l.hp }; }
      const x = life?.x ?? 2; const y = life?.y ?? 2; const c = st.n / 2; const a = Math.atan2(c - y, c - x); return { ...base, x, y, z: standZ(w, x, y), a, yaw: a, pit: 0.2, v: 0, air: false, pot: false, wet: false, hold: false, dead: gone, safe: true, hp: st.hp[seat] ?? top };
    });
  }
  /** 날아가는 포탄들 (그림용) */
  shells(T: number): { x: number; y: number; z: number; vx: number; vy: number; vz: number; by: string; arm: ArmId; k: number; n: number }[] {
    return this.flies.flatMap((f) => { const s = (T - f.off - f.s.t) / 1000; return s <= 0 ? [] : f.list.filter((p) => !p.hit).map((p) => { const [x, y, z] = at(p.q, s); return { x, y, z, vx: p.q.vx + p.q.ax * s, vy: p.q.vy + p.q.ay * s, vz: p.q.vz - p.q.g * s, by: f.s.by, arm: f.s.arm, k: f.s.k, n: f.list.length }; }); });
  }
  /** 나를 향해 날아오는 포탄이 있나 (몇 초 뒤 · 어느 쪽에서) */
  danger(T: number): { s: number; dir: number } | null { const m = this.me; if (!m || !this.alive) return null; let best: { s: number; dir: number } | null = null; for (const f of this.flies) { if (this.st.side[f.s.by] === this.st.side[this.id]) continue; const s0 = Math.max(0, (T - f.off - f.s.t) / 1000); for (const p of f.list) { if (p.hit) continue; for (let s = s0; s < s0 + 0.9; s += 0.1) { const q = at(p.q, s); if ((q[0] - m.x) ** 2 + (q[1] - m.y) ** 2 + (q[2] - standZ(this.land, m.x, m.y) - 0.5) ** 2 < 3.2) { if (!best || s - s0 < best.s) best = { s: s - s0, dir: Math.atan2(f.s.y - m.y, f.s.x - m.x) }; break; } } } } return best; }
}
export { BODY_R, GROUND, WATER };
