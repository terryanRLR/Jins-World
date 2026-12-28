// 한 폰이 링 대결을 굴리는 일: 내 몸은 바로 움직이고, 남은 소식을 받아 이어 그리고, NPC 는 심판이 적은 길을 따라간다.
// 내가 친 것은 내 화면에서 닿으면 닿은 것이다: 곧바로 맞은 모습을 그리고(ghost), 맞은 사람의 폰(사람)이나 심판(NPC)에게 알린다. 답이 오면 진짜 자리로 부드럽게 잇는다.
// 화면도 네트워크도 모른다 (보내기는 넘겨받은 함수로). 폰 여러 대를 흉내 내 시험한다 (tests/unit/ringNet.test.ts).
import { DROP_Z, FALL_MS, FOOD_R, HEAL, POP_R, SAFE_MS, TOSS_MS, foes, groundOf, isSafe, raceNo, readMove, type Drop, type RingAction, type RingState } from '../ring';
import { wrap } from '../tank/shell';
import { ARMS, HP, away, chargeMs, lenOf, moveOf, type ArmId, type Look, type Move } from './arms';
import { FELL_Z, FREE, HELD, STUN, begin, blowOf, canAct, dangerBlow, dangerTall, dive, guarding, hurt, leap, newBody, shotAt, shotEnd, stepBody, touches, zoneAt, zoneEnd, zoneHits, zoneN, type Blow, type Body, type Happen } from './body';
import { LEVELS, SKILL, codeOf } from './bot';
import { S_AIR, S_CHARGE, S_DEAD, S_DIVE, S_FREE, S_GUARD, S_HELD, S_ICE, S_STUN, Track, ackOf, dazed, packAct, packMe, unpackMe, type Act, type MeLine } from './line';
import { WARN, dangers, edgeOf, inside, sizeAt, spinOf, windOf, type Ring } from './rings';

export type RingView = Omit<RingState, 'rng' | 'mind' | 'foodAt' | 'last'>;
export type RingEvent =
  /** 휘두름 · 던짐 */ | { k: 'swing'; by: string; x: number; y: number; z: number; a: number; m: string }
  /** 맞음: by 가 to 를. mine 이면 내가 친 것, me 면 내가 맞은 것 */ | { k: 'smack'; by: string; to: string; n: number; x: number; y: number; z: number; big: boolean; dir: number }
  | { k: 'ting'; by: string; x: number; y: number; z: number } | { k: 'burst'; x: number; y: number; r: number; water: boolean }
  | { k: 'ko'; by: string; to: string; fell: boolean } | { k: 'dead'; fell: boolean } | { k: 'born' } | { k: 'back' } | { k: 'food' } | { k: 'full'; super: boolean } | { k: 'ready' } | { k: 'jump'; air: boolean } | { k: 'do'; h: Happen; by: string; x: number; y: number } | { k: 'wait' }
  /** 바닥에서 터졌다: by 가 없으면 링이 한 것. i 번째 · 다시 타오르는 것인가 · 그 가운데 마지막인가 */ | { k: 'zone'; look: Look; by: string; x: number; y: number; r: number; i: number; burn: boolean; last: boolean };
/** 곧 터질 자리 (그림용). q 0 막 보임 ~ 1 터짐, 그 뒤로는 타오르는 동안 hot */
export interface Mark { look: Look; by: string; x: number; y: number; r: number; q: number; hot: boolean; big: boolean; foe: boolean; fx: number; fy: number; i: number }
/** 화면에 그릴 사람 하나 */
export interface Seen { seat: string; arm: ArmId; side: number; x: number; y: number; z: number; a: number; v: number; s: number; /** 하는 동작 · 시작한 때 (내 화면의 때) · 모은 힘 */ k: string; kt: number; c: number; dead: boolean; safe: boolean; hp: number; me: boolean; /** 날아가는 빠르기 (그림용) */ fly: number }
export interface RingOut { act: (a: RingAction) => void; send: (line: string) => void; fast: () => boolean }
export const SEND_MS = 100; export const IDLE_MS = 600; export const TELL_MS = 350; export const SLOW_MS = 300; export const HOLD_MS = 230;
const DT = 1000 / 60; const LOST_MS = 1_500; const NEVER = -1e9; const LATE_MAX = 380;
interface Peer { l: MeLine; err: number[]; from: number; act: Act | null; actAt: number }
interface Ghost { b: Body; t: number; at: number; id: string; n: number; from: number; err: number[] }
interface Fly { by: string; act: Act; off: number; hit: boolean; shown: boolean; gone: Set<number>; burst: boolean }

export class RingRun {
  st: RingView; readonly race: number; readonly g: Ring; me: Body | null = null; arm: ArmId = 'bang'; events: RingEvent[] = []; flies: Fly[] = [];
  /** 손: 가고 싶은 쪽 (판 위의 방향) · 때리기를 누르고 있나 */ go = { x: 0, y: 0 }; hold = false; spAt = 0; T = 0; /** 이어 친 수 */ combo = 0; comboAt = NEVER;
  private idx: number; private life = 0; private born = 0; private dead = false; private q: number; private wait: { q: number; n: number; t: number }[] = []; private pred: { id: string; to: string; n: number; t: number }[] = [];
  private peers = new Map<string, Peer>(); private tracks = new Map<string, Track>(); private ease = new Map<string, { x: number; y: number; z: number; at: number }>(); private ghosts = new Map<string, Ghost>(); private npc: { by: string; act: Act }[] = [];
  private felt = new Map<string, number>(); private taken = new Map<number, number>(); private popped = new Set<number>(); private swung = new Set<string>(); private hist: { t: number; x: number; y: number; z: number; safe: boolean; guard: boolean }[] = [];
  private acts: (Act | null)[] = [null, null]; private hitNow = new Set<string>(); private ack = ''; private sentAt = NEVER; private toldAt = NEVER; private sig = ''; private asleep = false; private fed: number; private tookAt = NEVER; private want = ''; private wantTo = 0; private jumpTo = 0; private downAt = NEVER; private link = ''; private linkTo = 0; private wasReady = true; private near: Seen[] = []; private deadAt = NEVER; private chase = new Map<string, { t: number; dx: number; dy: number }>(); private bounced = new Map<string, number>();

  constructor(private id: string, st: RingView, private out: RingOut, T: number) {
    this.st = st; this.race = raceNo(st); this.g = groundOf(st); this.T = Math.max(0, T); this.idx = st.participants.indexOf(id); this.q = st.seq[id] ?? 0; this.fed = Math.max(0, ...st.feed.map((f) => f.t)); this.spAt = Math.max(2_000, T + 2_000);
    if (this.idx >= 0) { const l = st.life[id]; this.spawn(l.x, l.y, 0); this.life = l.n; this.born = l.t; this.arm = st.arm[id]; const m = unpackMe(st.at[id], this.race); if (m && m.life === l.n % 36 && T > 0 && T - m.t < 60_000 && inside(this.g, m.x, m.y)) Object.assign(this.me!, { x: m.x, y: m.y, a: m.a }); else if (T > l.t + 1_500 && !inside(this.g, l.x, l.y)) this.me!.z = 0; }
    for (const v of st.moves) { const o = readMove(v); if (o && o.act.t < T - 200) this.swung.add(v.slice(0, 6)); } this.sync(st, T);
  }
  private spawn(x: number, y: number, z: number): void { this.me = newBody(x, y, Math.atan2(-y, -x), z); this.wait = []; this.dead = false; this.want = ''; this.link = ''; this.acts = [null, null]; this.hitNow.clear(); this.hist = []; }
  get playing(): boolean { return this.st.phase === 'play'; }
  get alive(): boolean { return !!this.me && !this.dead && this.st.dead[this.id] === undefined && this.st.out[this.id] === undefined; }
  get hp(): number { return Math.max(0, Math.min(HP, (this.st.hp[this.id] ?? HP) - this.wait.reduce((a, w) => a + w.n, 0))); }
  safe(T = this.T): boolean { return T < this.born + SAFE_MS || (!!this.me && T < this.me.safe); }
  sleep(on: boolean): void { this.asleep = on; if (on) this.hold = false; }
  driven(): boolean { return !!this.st.bot[this.id]; }
  get trick() { return ARMS[this.arm].trick; }
  /** 지금 모은 힘 (−1 안 모으는 중) */
  get charge(): number { const b = this.me; return b && b.k === 'c' ? Math.min(1, (this.T - b.kt) / chargeMs(this.arm)) : -1; }
  /** 지금 끝까지 모으면 필살기가 나가나 */
  get super(): boolean { return !!ARMS[this.arm].last && this.T >= this.spAt; }

  sync(st: RingView, T: number): void {
    const was = new Map<string, Seen>(); if (this.tracks.size) for (const s of this.seen(T)) if (this.tracks.has(s.seat)) was.set(s.seat, s); const alive = this.alive; const old = this.st; this.st = st;
    for (const x of st.participants) if (x !== this.id && !st.bot[x]) this.hear(x, st.at[x], T, true);
    this.tracks = new Map(st.participants.flatMap((x) => { const t = Track.open(st.bot[x]); return t && (x !== this.id || this.asleep || this.driven()) ? [[x, t] as [string, Track]] : []; })); this.npc = st.moves.flatMap((v) => { const o = readMove(v); return o ? [{ by: st.participants[o.i], act: o.act }] : []; }).filter((o) => o.by && (o.by !== this.id || this.driven()));
    // 심판이 받아 적은 것은 내 어림을 거두고 진짜 길로 잇는다
    const done = new Set(st.done.match(/.{4}/g) ?? []); this.pred = this.pred.filter((p) => !done.has(p.id) && T - p.t < 2_600); for (const [x, g] of this.ghosts) if (this.tracks.has(x) && (done.has(g.id) || T - g.at > 1_900 || st.life[x]?.n !== old.life[x]?.n)) this.ghosts.delete(x);
    for (const [x, tr] of this.tracks) { const o = was.get(x); if (this.ghosts.has(x)) continue; const n = tr.at(T); if (o && !o.dead && Math.abs(o.x - n.x) + Math.abs(o.y - n.y) + Math.abs(o.z - n.z) < 6) { const dx = o.x - n.x; const dy = o.y - n.y; const dz = o.z - n.z; if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.03) { this.ease.set(x, { x: dx, y: dy, z: dz, at: T }); continue; } } this.ease.delete(x); }
    for (const o of this.npc) { const m = moveOf(st.arm[o.by], o.act.k); if (m && away(m)) this.learn(o.by, o.act, T); }
    for (const f of st.feed) if (f.t > this.fed) this.events.push({ k: 'ko', by: f.by, to: f.to, fell: !!f.fell }); this.fed = Math.max(this.fed, ...st.feed.map((f) => f.t));
    this.wait = this.wait.filter((w) => w.q > (st.seq[this.id] ?? 0)); if (!this.me) return; const l = st.life[this.id];
    if (l && l.n !== this.life) { this.life = l.n; this.born = l.t; this.arm = st.arm[this.id]; this.spawn(l.x, l.y, DROP_Z); this.spAt = Math.min(this.spAt, T + 1_500); this.events.push({ k: 'born' }); this.tell(T, true); }
    if (st.phase === 'ready') this.arm = st.arm[this.id]; if (alive && !this.alive && !this.dead) this.fall(false); if (this.dead && st.dead[this.id] === undefined && !this.wait.length && this.hp > 0 && l.n === this.life && T - this.deadAt > 3_000) { this.dead = false; if (this.me.z < -1) Object.assign(this.me, newBody(l.x, l.y, 0, 3)); }
    const tr = Track.open(st.bot[this.id]); if (tr && !this.asleep && st.phase === 'play' && this.alive && T - this.tookAt > 2_500) { this.tookAt = T; const p = tr.at(T); const ok = inside(this.g, p.x, p.y) && p.z > -0.1; Object.assign(this.me, newBody(ok ? p.x : l.x, ok ? p.y : l.y, p.a, ok ? Math.max(0, p.z) : 2)); this.T = T; this.events.push({ k: 'back' }); this.tell(T, true); }
  }
  private fall(fell: boolean): void { this.dead = true; this.deadAt = this.T; this.hold = false; this.want = ''; this.events.push({ k: 'dead', fell }); }

  // ── 남의 소식 ──
  /** 다른 폰에서 온 줄: 자리 · 하는 동작 · 누구를 맞혔나. late 면 심판을 거쳐 늦게 온 것 */
  hear(seat: string, line: unknown, T: number, late = false): void {
    if (seat === this.id) return; const l = unpackMe(line, this.race); if (!l || l.t > T + 2_000) return; const i = this.st.participants.indexOf(seat); if (i < 0) return;
    for (const [n, a] of l.acts.entries()) if (a) { const m = moveOf(this.st.arm[seat], a.k); if (!m) continue; if (away(m)) this.learn(seat, a, T); if (this.idx >= 0 && (a.m >> this.idx) & 1) this.claimed(seat, a, l, T, late, n); }
    const o = this.peers.get(seat); if (o && l.t <= o.l.t) return; const p: Peer = { l, err: [0, 0, 0, 0], from: T, act: o?.act ?? null, actAt: o?.actAt ?? NEVER }; const a = l.acts[0]; if (a && (!o?.act || a.t !== o.act.t || a.k !== o.act.k)) { p.act = a; p.actAt = T - Math.min(90, Math.max(0, T - a.t)); if (!this.swung.has(`${i}${a.k}${a.t}`)) { this.swung.add(`${i}${a.k}${a.t}`); if (a.k !== 'g') this.events.push({ k: 'swing', by: seat, x: l.x, y: l.y, z: l.z, a: a.a, m: a.k }); } }
    if (o) { const b = this.seenPeer(o, T); this.peers.set(seat, p); const g = this.ghosts.get(seat); if (g && (l.ack === g.id || l.life !== o.l.life || T - g.at > 750)) { const n = this.seenPeer(p, T); p.err = [g.b.x - n[0], g.b.y - n[1], g.b.z - n[2], 0]; this.ghosts.delete(seat); } else if (!g) { const n = this.seenPeer(p, T); if (o.l.life === l.life && Math.abs(b[0] - n[0]) + Math.abs(b[1] - n[1]) < 5) p.err = [b[0] - n[0], b[1] - n[1], b[2] - n[2], wrap(b[3] - n[3])]; } } else this.peers.set(seat, p);
  }
  private seenPeer(p: Peer, T: number): number[] {
    const l = p.l; const s0 = Math.max(0, Math.min(0.9, (T - l.t) / 1000)); const s = s0 < 0.3 ? s0 : 0.3 + (s0 - 0.3) * 0.5; const k = Math.exp(-Math.max(0, T - p.from) / 95); const air = [S_AIR, S_STUN, S_ICE, S_DIVE, 8].includes(l.s) && (l.z > 0.02 || !inside(this.g, l.x, l.y)); let x = l.x + l.vx * s; let y = l.y + l.vy * s; let z = l.z; if (air) { z = l.z + l.vz * s0 - (l.s === 8 ? 0 : 8.5 * s0 * s0); if (z < 0 && l.z >= 0 && inside(this.g, x, y)) z = 0; z = Math.max(FELL_Z, z); } else if (l.s === S_FREE && s > 0) { const w = spinOf(this.g, T) * s; x -= l.y * w; y += l.x * w; const v = windOf(this.g, T); x += v.x * s; y += v.y * s; const e = edgeOf(this.g, x, y); if (e.d < 0 && edgeOf(this.g, l.x, l.y).d >= 0) { x += e.nx * e.d; y += e.ny * e.d; } }
    return [x + p.err[0] * k, y + p.err[1] * k, z + p.err[2] * k, l.a + p.err[3] * k];
  }
  /** 「너를 맞혔다」 는 소식: 그때 정말 가까이 있었고 안 막았으면 받아들인다 */
  private claimed(seat: string, a: Act, l: MeLine, T: number, late: boolean, nth: number): void {
    const key = `${seat}${a.k}${a.t}`; if (this.felt.has(key) || !this.me) return; this.felt.set(key, T); if (this.felt.size > 200) for (const [k, t] of this.felt) if (T - t > 20_000) this.felt.delete(k);
    if (!this.alive || !this.playing || this.driven() || !foes(this.st, seat, this.id)) return; const m = moveOf(this.st.arm[seat], a.k)!; if (T - a.t - m.wind > (late ? 1_900 : 1_000)) return; if (a.k === 'g' && T - (this.bounced.get(seat) ?? NEVER) < 900) return;
    const t0 = a.t + m.wind - 420; const t1 = a.t + m.wind + m.live + 80; const then = this.hist.filter((h) => h.t >= t0 && h.t <= t1); const reach = m.reach + (nth ? 2.4 : 1.3) + (late ? 0.8 : 0); if (then.length && !then.some((h) => (h.x - l.x) ** 2 + (h.y - l.y) ** 2 < reach * reach || (h.x - a.x) ** 2 + (h.y - a.y) ** 2 < reach * reach)) return;
    const hit = then.filter((h) => h.t >= a.t + m.wind - 60); if (this.safe(T) || (hit.length > 0 && hit.every((h) => h.safe)) || this.me.st === HELD) return; if (!m.grab && (guarding(this.me, this.arm, T) || (hit.length > 0 && hit.every((h) => h.guard)))) { this.ting(seat, T); return; }
    // 뛰어서 넘긴 바닥 울림 · 그 사이에 이미 멀리 가 버린 것 (멀리서 뜬금없이 맞지 않게)
    const now = this.near.find((x) => x.seat === seat); if (now && !m.pull && (now.x - this.me.x) ** 2 + (now.y - this.me.y) ** 2 > (m.reach + 1.7) ** 2) return;
    if (m.low && hit.length && hit.every((h) => h.z > 0.55)) return; this.feel(seat, a, l.x, l.y, T);
  }
  private ting(by: string, T: number): void { this.events.push({ k: 'ting', by: this.id, x: this.me!.x, y: this.me!.y, z: this.me!.z + 0.8 }); this.note({ k: 'g', t: Math.round(T), x: this.me!.x, y: this.me!.y, a: this.me!.a, c: 0, m: 0 }); const i = this.st.participants.indexOf(by); if (this.tracks.has(by)) { const s = this.near.find((x) => x.seat === by); if (s) this.claim(s, 'g'); } else this.acts[0]!.m |= 1 << i; this.tell(T, true); }
  /** 내가 맞는다 */
  private feel(by: string, a: Act, ax: number, ay: number, T: number, w0 = blowOf(this.st.arm[by] ?? 'bang', a.k, a.c, ax, ay, a.a, this.me!.x, this.me!.y)): void {
    const m = this.me!; const q = ++this.q; this.wait.push({ q, n: w0.n, t: T }); this.out.act({ type: 'hurt', q, by, n: w0.n, ms: Math.round(T) }); this.ack = ackOf(Math.max(0, this.st.participants.indexOf(by)), Math.round(a.t)); this.hold = false; this.want = ''; this.link = ''; this.combo = 0;
    this.events.push({ k: 'smack', by, to: this.id, n: w0.n, x: m.x, y: m.y, z: m.z + 0.8, big: w0.up > 0 || !!w0.hold, dir: w0.dir }); hurt(m, w0, this.hp, this.arm, T); if (this.hp <= 0) this.fall(false); this.tell(T, true);
  }

  // ── 내 몸 ──
  step(T: number): void {
    if (T <= 0) { this.T = T; return; } if (T - this.T > LOST_MS) this.T = T - DT; if (this.st.phase !== 'play') { this.T = T; return; } this.g.R = sizeAt(this.g, T); this.near = this.seen(T); const from = this.T;
    if (this.me && !this.driven()) { let n = 0; while (this.T + DT <= T && n++ < 100) { this.T += DT; if (this.alive) this.one(); } this.tell(T); } else this.T = T;
    for (const [x, g] of this.ghosts) { let n = 0; while (g.t + DT <= T && n++ < 60) { g.t += DT; stepBody(g.b, this.g, this.st.arm[x], { x: 0, y: 0 }, g.t, DT, true); } if (!this.tracks.has(x) && T - g.at > 900) { const p = this.peers.get(x); if (p) { const v = this.seenPeer({ ...p, err: [0, 0, 0, 0] }, T); p.err = [g.b.x - v[0], g.b.y - v[1], g.b.z - v[2], 0]; p.from = T; } this.ghosts.delete(x); } }
    this.swings(T); this.threats(from, T); this.fliesOn(T); this.dropsOn(from, T); this.wildOn(from, T);
  }
  private say = (h: Happen): void => { const m = this.me!; if (h === 'fell') { if (!this.dead) { this.q++; this.out.act({ type: 'fall', q: this.q, ms: Math.round(this.T) }); this.fall(true); this.tell(this.T, true); } return; } if (h === 'slam') { this.note({ k: 'a', t: Math.round(this.T), x: m.x, y: m.y, a: m.a, c: 0, m: 0 }); this.events.push({ k: 'swing', by: this.id, x: m.x, y: m.y, z: m.z, a: m.a, m: 'a' }); this.tell(this.T, true); } this.events.push({ k: 'do', h, by: this.id, x: m.x, y: m.y }); };
  private one(): void {
    const m = this.me!; const T = this.T; const help = this.st.s.help === 'on'; const ready = T >= this.spAt; if (ready && !this.wasReady) this.events.push({ k: 'ready' }); this.wasReady = ready;
    if (this.jumpTo > T) { const air = !!m.air; const m1 = m.k ? moveOf(this.arm, m.k) : null; if (!m1 || ('123'.includes(m.k) && T > m.kt + m1.wind + m1.live)) if (leap(m, T)) { this.jumpTo = 0; this.events.push({ k: 'jump', air }); this.tell(T, true); } }
    if (this.want && this.wantTo > T) { if (m.air) { if (dive(m, T)) this.want = ''; } else if (canAct(m, this.arm, T) && m.k !== 'c') { const k = this.link && T < this.linkTo ? this.link : '1'; this.want = ''; this.act(k); } }
    // 꾹 누르고 있으면 힘을 모은다
    if (this.hold && T - this.downAt > HOLD_MS && !m.k && !m.air && m.st === FREE) { m.k = 'c'; m.kt = T; if (help) this.face(3.4); } else if (!this.hold && m.k === 'c') { const c = Math.min(1, (T - m.kt) / chargeMs(this.arm)); if (c >= 1 && this.super) { this.act('f', 1); this.spAt = T + this.trick.rest; this.wasReady = false; } else this.act('h', c); } if (m.k === 'c' && T - m.kt >= chargeMs(this.arm) && T - m.kt < chargeMs(this.arm) + DT) this.events.push({ k: 'full', super: this.super });
    const was = m.k; const kt = m.kt; const brake = help || Math.sqrt(this.go.x ** 2 + this.go.y ** 2) < 0.1; stepBody(m, this.g, this.arm, this.go, T, DT, brake, this.say); if (m.k && m.k !== was && !'cda'.includes(m.k)) this.began(m.k); if (!m.k && '12'.includes(was) && was) { this.link = was === '1' ? '2' : '3'; this.linkTo = T + 380; }
    void kt; for (const x of this.near) { if (x.me || x.dead || x.z - m.z > 1.2 || x.z - m.z < -1.2 || m.st === HELD || x.s === S_HELD) continue; const dx = m.x - x.x; const dy = m.y - x.y; const d2 = dx * dx + dy * dy; if (d2 < 0.55 && d2 > 1e-5) { const d = Math.sqrt(d2); const p = (0.74 - d) * 0.16; const nx = m.x + (dx / d) * p; const ny = m.y + (dy / d) * p; if (m.air || edgeOf(this.g, nx, ny).d > 0.1) { m.x = nx; m.y = ny; } } }
    if (!this.hist.length || T - this.hist[this.hist.length - 1].t >= 30) { this.hist.push({ t: T, x: m.x, y: m.y, z: m.z, safe: this.safe(T), guard: guarding(m, this.arm, T) }); if (this.hist.length > 70) this.hist.shift(); }
    for (const d of this.st.drops) if (d.k === 'rice' && T >= d.t && !m.air && !this.taken.has(d.id) && (d.x - m.x) ** 2 + (d.y - m.y) ** 2 < FOOD_R ** 2) { this.taken.set(d.id, T); const q = ++this.q; this.out.act({ type: 'take', q, id: d.id, ms: Math.round(T) }); this.wait.push({ q, n: -HEAL, t: T }); this.events.push({ k: 'food' }); }
  }
  /** 가장 칠 만한 상대 쪽으로 돌아선다 (도우미) */
  private face(far: number): number { const m = this.me!; const L = Math.sqrt(this.go.x ** 2 + this.go.y ** 2); const look = L > 0.25 ? Math.atan2(this.go.y, this.go.x) : m.a; if (this.st.s.help !== 'on') { m.a = look; let q = 0; for (const x of this.near) { if (x.me || x.dead || !foes(this.st, this.id, x.seat)) continue; const d = Math.sqrt((x.x - m.x) ** 2 + (x.y - m.y) ** 2); if (d <= far && (!q || d < q) && Math.abs(wrap(Math.atan2(x.y - m.y, x.x - m.x) - look)) < 0.6) q = d; } return q; } let best = 1e9; let to = look; let gap = 0; for (const x of this.near) { if (x.me || x.dead || !foes(this.st, this.id, x.seat) || x.z < -1.2) continue; const d = Math.sqrt((x.x - m.x) ** 2 + (x.y - m.y) ** 2); if (d > far) continue; const dir = Math.atan2(x.y - m.y, x.x - m.x); const off = Math.abs(wrap(dir - look)); if (L > 0.25 && off > 1.9) continue; const v = d + off * 0.9 + (x.safe ? 2 : 0); if (v < best) { best = v; to = dir; gap = d; } } m.a = to; return gap; }
  private act(k: string, c = 0): void { const m = this.me!; const mv = moveOf(this.arm, k)!; const s = mv.shot; const z = mv.zone; const d = this.face(s ? Math.min(6.5, (s.v * s.ms) / 1000 + 1) : z ? (z.far || 5) + 1 : mv.wild || mv.ghost ? 6 : mv.reach + 1.5); if (z) c = z.far ? Math.round(Math.min(1, (d || z.far * 0.6) / z.far) * 35) / 35 : 1; begin(m, this.arm, k, this.T, m.a, c); if ('12'.includes(k)) this.link = ''; this.began(k); }
  private began(k: string): void { const m = this.me!; const a: Act = { k, t: Math.round(m.kt), x: m.x, y: m.y, a: m.a, c: m.c, m: 0 }; this.hitNow.clear(); this.note(a); const mv = moveOf(this.arm, k)!; if (away(mv)) this.learn(this.id, a, this.T); this.events.push({ k: 'swing', by: this.id, x: m.x, y: m.y, z: m.z, a: m.a, m: k }); this.tell(this.T, true); }
  /** 줄에 실어 보낼 동작 (마지막 둘) */
  private note(a: Act): void { this.acts = [a, this.acts[0]]; }

  /** 때리기를 눌렀다 */
  press(): void { this.hold = true; this.downAt = this.T; this.want = 'l'; this.wantTo = this.T + 260; }
  release(): void { this.hold = false; }
  cancel(): void { this.hold = false; this.want = ''; if (this.me?.k === 'c') this.me.k = ''; }
  jump(): void { this.jumpTo = this.T + 190; }
  special(): boolean {
    const m = this.me; if (!m || !this.alive || !this.playing || this.driven() || this.T <= 0) return false; if (this.T < this.spAt) { this.events.push({ k: 'wait' }); return false; } const up = !!moveOf(this.arm, 's')!.lift; if (m.st !== FREE || (m.air && !up) || m.k === 'd') return false; const cur = m.k ? moveOf(this.arm, m.k) : null; if (cur && !(up && m.air) && !canAct(m, this.arm, this.T) && this.T < m.kt + cur.wind + cur.live) return false;
    this.hold = false; this.act('s'); this.spAt = this.T + this.trick.rest; this.wasReady = false; return true;
  }
  /** 구름 위에서 던지기 */
  toss(k: 'rice' | 'pop', x: number, y: number): boolean { if (this.st.out[this.id] === undefined || !inside(this.g, x, y) || !this.playing || this.T < this.tossAt) return false; this.tossed = this.T; this.out.act({ type: 'toss', k: this.st.s.hinder === 'on' ? k : 'rice', x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }); return true; }
  private tossed = NEVER; get tossAt(): number { return Math.max(this.tossed, this.st.toss[this.id] ?? NEVER) + TOSS_MS; }

  // ── 치기 ──
  /** 내가 휘두르는 것이 지금 보이는 누구에게 닿나 */
  private swings(T: number): void {
    const m = this.me; if (!m || !this.alive || this.driven() || !m.k) return; const mv = moveOf(this.arm, m.k); if (!mv || away(mv) || mv.guard || !mv.reach) return; const q = T - m.kt; if (q < mv.wind || q > mv.wind + mv.live + DT) return;
    for (const x of this.near) {
      if (x.me || x.dead || x.safe || x.s === S_HELD || !foes(this.st, this.id, x.seat) || this.hitNow.has(x.seat) || !touches(mv, m.x, m.y, m.z, m.a, x.x, x.y, x.z)) continue; if (mv.grab && this.hitNow.size) break; this.hitNow.add(x.seat);
      if (x.s === S_GUARD && !mv.grab) { this.bounced.set(x.seat, T); const a: Act = { k: 'g', t: Math.round(T), x: x.x, y: x.y, a: x.a, c: 0, m: 0 }; this.events.push({ k: 'ting', by: x.seat, x: x.x, y: x.y, z: x.z + 0.8 }); this.feel(x.seat, a, x.x, x.y, T, { ...blowOf('pan', 'g', 0, x.x, x.y, x.a, m.x, m.y) }); return; } this.claim(x, m.k);
    }
  }
  /** 맞혔다: 바로 맞은 모습을 그리고 알린다 */
  private claim(x: Seen, k: string, a: Act | null = this.acts.find((o) => o?.k === k) ?? null, ax = this.me!.x, ay = this.me!.y): void {
    if (!a) return; const T = this.T; const w = blowOf(this.arm, k, a.c, ax, ay, a.a, x.x, x.y, a.m); const i = this.st.participants.indexOf(x.seat); const id = ackOf(this.idx, a.t); const bot = this.tracks.has(x.seat); const left = Math.max(0, x.hp - w.n);
    if (bot) { this.pred.push({ id: i.toString(36) + id, to: x.seat, n: w.n, t: T }); this.out.act({ type: 'hit', to: x.seat, act: packAct(a), ms: Math.round(T), x: Math.round(ax * 100) / 100, y: Math.round(ay * 100) / 100 }); } else a.m |= 1 << i;
    const o = this.ghosts.get(x.seat); const b = o ? o.b : { ...newBody(x.x, x.y, x.a, Math.max(x.z, 0)), air: x.z > 0.08 ? 1 : 0, z: x.z }; hurt(b, w, left, this.st.arm[x.seat], T); this.ghosts.set(x.seat, { b, t: T, at: T, id: bot ? i.toString(36) + id : id, n: (o?.n ?? 0) + (bot ? 0 : w.n), from: T, err: [0, 0, 0] });
    this.combo = T - this.comboAt < 1_800 ? this.combo + 1 : 1; this.comboAt = T; this.events.push({ k: 'smack', by: this.id, to: x.seat, n: w.n, x: x.x, y: x.y, z: x.z + 0.8, big: w.up > 0 || !!w.hold, dir: w.dir }); this.tell(T, true); this.near = this.near.map((s) => (s.seat === x.seat ? { ...s, hp: left, s: S_STUN } : s));
  }
  /** NPC 가 휘두른 것이 나에게 닿나 */
  private threats(from: number, T: number): void {
    for (const o of this.npc) {
      const m = moveOf(this.st.arm[o.by], o.act.k); if (!m) continue; const key = `${this.st.participants.indexOf(o.by)}${o.act.k}${o.act.t}`; if (T >= o.act.t && !this.swung.has(key)) { this.swung.add(key); if (T - o.act.t < 600) { const p = this.near.find((x) => x.seat === o.by); if (p && !p.dead) this.events.push({ k: 'swing', by: o.by, x: p.x, y: p.y, z: p.z, a: o.act.a, m: o.act.k }); } }
      if (away(m) || m.guard || !m.reach || !this.me || !this.alive || this.driven() || !foes(this.st, o.by, this.id)) continue; const a = o.act.t + m.wind; if (T < a || from > a + m.live) continue; const fk = `${o.by}${o.act.k}${o.act.t}`; if (this.felt.has(fk)) continue; const g = this.ghosts.get(o.by); if (g && g.at < a) continue; const p = this.near.find((x) => x.seat === o.by); if (!p || p.dead || dazed(p.s)) continue; const b = this.me;
      const dir = o.act.m % 3 && Math.floor(o.act.m / 3) - 1 === this.idx ? Math.atan2(b.y - p.y, b.x - p.x) : o.act.a; const aim = Math.abs(wrap(dir - o.act.a)) < 1 ? dir : o.act.a; if (!touches(m, p.x, p.y, p.z, aim, b.x, b.y, b.z)) continue; this.felt.set(fk, T); if (this.safe(T) || b.st === HELD) continue; if (guarding(b, this.arm, T) && !m.grab) { this.ting(o.by, T); continue; } this.feel(o.by, { ...o.act, a: aim }, p.x, p.y, T);
    }
  }
  // ── 던진 것 ──
  private learn(by: string, act: Act, T: number): void { const key = `s${by}${act.k}${act.t}`; if (this.felt.has(key)) { const f = this.flies.find((o) => !o.shown && o.by === by && o.act.k === act.k && o.act.t === act.t); if (f && by !== this.id) { f.act.x = act.x; f.act.y = act.y; } return; } this.felt.set(key, T); const m = moveOf(this.st.arm[by], act.k)!; const late = T - act.t - m.wind; if (m.zone ? T - act.t > zoneEnd(m) : late > 1_500) return; this.flies.push({ by, act, off: by === this.id ? 0 : Math.max(0, Math.min(LATE_MAX, late - (m.zone?.delay ?? 0))), hit: false, shown: false, gone: new Set(), burst: false }); }
  private fliesOn(T: number): void {
    for (const f of this.flies) {
      const m = moveOf(this.st.arm[f.by], f.act.k); if (!m || !away(m)) { f.hit = true; continue; } const s = (T - f.act.t - m.wind - f.off) / 1000; if (s < 0) { if (f.by === this.id && this.me && this.me.k !== f.act.k) f.hit = true; else { const p = this.near.find((x) => x.seat === f.by); const g = this.ghosts.get(f.by); if (p && f.by !== this.id && (p.dead || (g && g.at > f.act.t))) f.hit = true; } continue; } if (f.by === this.id && !f.shown) { f.act.x = this.me?.x ?? f.act.x; f.act.y = this.me?.y ?? f.act.y; this.tell(T, true); } f.shown = true; const mine = f.by === this.id; if (m.zone) { this.zoneOn(f, m, T, mine); continue; } const end = shotEnd(m); const q = m.shot!;
      if (s >= end) { if (q.blast) { const e = shotAt(m, 0, f.act.x, f.act.y, f.act.a, end); if (inside(this.g, e.x, e.y)) { this.events.push({ k: 'burst', x: e.x, y: e.y, r: q.blast, water: false }); for (const x of this.near) if (!x.dead && !x.safe && foes(this.st, f.by, x.seat) && x.z < 1 && (x.x - e.x) ** 2 + (x.y - e.y) ** 2 < q.blast ** 2) this.struck(f, x, e.x, e.y, T, mine); } } f.hit = true; continue; }
      for (let i = 0; i < (q.fan ?? 1); i++) { if (f.gone.has(i)) continue; const e = shotAt(m, i, f.act.x, f.act.y, f.act.a, s); const R = q.r + 0.42; for (const x of this.near) { if (x.dead || x.safe || x.s === S_HELD || !foes(this.st, f.by, x.seat)) continue; if ((x.x - e.x) ** 2 + (x.y - e.y) ** 2 < R * R && Math.abs(e.z - x.z - 0.7) < q.r + 0.75) { f.gone.add(i); if (q.blast) { this.events.push({ k: 'burst', x: e.x, y: e.y, r: q.blast, water: false }); f.hit = true; } this.struck(f, x, f.act.x, f.act.y, T, mine); break; } } if (f.hit) break; } if (f.gone.size >= (q.fan ?? 1)) f.hit = true;
    } this.flies = this.flies.filter((f) => !f.hit);
  }
  /** 자리에 터지는 것: 때가 되면 그 자리에 있던 사람이 맞는다 */
  private zoneOn(f: Fly, m: Move, T: number, mine: boolean): void {
    const z = m.zone!; const n = zoneN(m); for (let i = 0; i < n; i++) {
      if (f.gone.has(i)) continue; const e = zoneAt(m, f.act, i); const late = T - f.act.t - e.t - f.off; if (late < 0) continue; f.gone.add(i); if (late > 450 || !inside(this.g, e.x, e.y)) continue; this.events.push({ k: 'zone', look: z.look, by: f.by, x: e.x, y: e.y, r: z.r, i, burn: i >= z.n, last: i % z.n === z.n - 1 });
      for (const x of this.near) if (!x.dead && !x.safe && x.s !== S_HELD && foes(this.st, f.by, x.seat) && zoneHits(z.r, z.tall, e.x, e.y, x.x, x.y, x.z)) this.struck({ ...f, act: { ...f.act, t: f.act.t + i * 10, m: i } }, x, e.x, e.y, T, mine);
    } if (f.gone.size >= n && (z.look !== 'dragon' || T - f.act.t - f.off > zoneEnd(m) + 600)) f.hit = true;
  }
  /** 링이 스스로 하는 일 (불덩이 · 번개 · 물줄기 · 김) */
  private wildOn(from: number, T: number): void {
    for (const d of dangers(this.g, Math.max(from, T - 600), T)) {
      if (!inside(this.g, d.x, d.y)) continue; this.events.push({ k: 'zone', look: d.k, by: '', x: d.x, y: d.y, r: d.r, i: 0, burn: false, last: true }); const m = this.me; if (!m || !this.alive || this.driven() || this.safe(T) || m.st === HELD || !zoneHits(d.r, dangerTall(d), d.x, d.y, m.x, m.y, m.z)) continue;
      if (guarding(m, this.arm, T)) { this.events.push({ k: 'ting', by: this.id, x: m.x, y: m.y, z: m.z + 0.8 }); continue; } this.feel('', { k: 'g', t: Math.round(d.t), x: d.x, y: d.y, a: 0, c: 0, m: 0 }, d.x, d.y, T, dangerBlow(d, m.x, m.y));
    }
  }
  /** 바닥에 미리 보일 자리들 (그림용) */
  marks(T: number): Mark[] {
    const out: Mark[] = dangers(this.g, T, T + WARN).map((d) => ({ look: d.k, by: '', x: d.x, y: d.y, r: d.r, q: 1 - (d.t - T) / WARN, hot: false, big: true, foe: true, fx: d.x, fy: d.y, i: d.i }));
    for (const f of this.flies) {
      const m = moveOf(this.st.arm[f.by], f.act.k); const z = m?.zone; if (!m || !z) continue; const foe = foes(this.st, f.by, this.id); const t = T - f.act.t - f.off; if (t < m.wind) continue; const each = (i: number) => { const e = zoneAt(m, f.act, i); if (inside(this.g, e.x, e.y)) return e; return null; };
      const one = z.way === 'spot'; for (let k = 0; k < (one ? 1 : z.n); k++) { const e = each(k); if (!e) continue; const end = zoneAt(m, f.act, one ? z.n - 1 : k).t; const burnt = z.burn ? end + z.burn * 620 : end; if (t < e.t) out.push({ look: z.look, by: f.by, x: e.x, y: e.y, r: z.r, q: (t - m.wind) / Math.max(1, e.t - m.wind), hot: false, big: z.r > 1.8, foe, fx: f.act.x, fy: f.act.y, i: k }); else if (t < burnt) out.push({ look: z.look, by: f.by, x: e.x, y: e.y, r: z.r, q: (t - e.t) / Math.max(1, burnt - e.t), hot: true, big: z.r > 1.8, foe, fx: f.act.x, fy: f.act.y, i: k }); }
    } return out;
  }
  /** 날아가는 큰 용 (그림용): 불이 솟는 자리 바로 위를 지난다 */
  beasts(T: number): { x: number; y: number; z: number; a: number; up: number; fire: boolean }[] {
    return this.flies.flatMap((f) => { const m = moveOf(this.st.arm[f.by], f.act.k); const z = m?.zone; if (!m || z?.look !== 'dragon') return []; const t = T - f.act.t - f.off - m.wind; if (t < 0) return []; const q = (t - z.delay) / z.every; const d = (z.from ?? 1) + q * (z.gap ?? 1) - 2.4; const all = z.n + 1; const high = q < 0 ? Math.min(5, q * q * 0.11) : q > all - 3 ? (q - all + 3) ** 2 * 0.16 : 0; const a = f.act.a; return [{ x: f.act.x + Math.cos(a) * d, y: f.act.y + Math.sin(a) * d, z: 3.2 + high, a, up: q < 0 ? -0.35 * Math.min(1, -q / 5) : q > all - 3 ? 0.4 : 0, fire: q > -1.2 && q < all - 1 }]; });
  }
  private struck(f: Fly, x: Seen, ax: number, ay: number, T: number, mine: boolean): void {
    const z = moveOf(this.st.arm[f.by], f.act.k)?.zone; // 줄줄이 솟는 것은 한 번만 맞는다
    const key = z && z.way === 'line' && f.act.m < z.n ? `${f.by}${f.act.k}${f.act.t - f.act.m * 10}L>${x.seat}` : `${f.by}${f.act.k}${f.act.t}>${x.seat}`; if (this.felt.has(key)) return; this.felt.set(key, T);
    if (x.me && this.me && this.alive && !this.driven()) { if (guarding(this.me, this.arm, T)) { this.events.push({ k: 'ting', by: this.id, x: x.x, y: x.y, z: x.z + 0.8 }); return; } const w: Blow = blowOf(this.st.arm[f.by] ?? 'bang', f.act.k, f.act.c, ax, ay, f.act.a, this.me.x, this.me.y, f.act.m); this.feel(f.by, f.act, ax, ay, T, w); return; }
    if (x.s === S_GUARD) { this.events.push({ k: 'ting', by: x.seat, x: x.x, y: x.y, z: x.z + 0.8 }); return; } if (mine && this.tracks.has(x.seat) && this.alive) this.claim(x, f.act.k, f.act, ax, ay); else if (mine) { const w = blowOf(this.arm, f.act.k, f.act.c, ax, ay, f.act.a, x.x, x.y, f.act.m); this.events.push({ k: 'smack', by: this.id, to: x.seat, n: w.n, x: x.x, y: x.y, z: x.z + 0.8, big: w.up > 0, dir: w.dir }); }
  }
  // ── 구름 위에서 떨어지는 것 ──
  private dropsOn(from: number, T: number): void { for (const d of this.st.drops) { if (d.k !== 'pop' || T < d.t || this.popped.has(d.id)) continue; this.popped.add(d.id); if (T - d.t > 900) continue; this.events.push({ k: 'burst', x: d.x, y: d.y, r: POP_R, water: true }); const m = this.me; if (!m || !this.alive || this.driven() || this.safe(T) || !foes(this.st, d.by, this.id) || m.z > 1.3 || (m.x - d.x) ** 2 + (m.y - d.y) ** 2 > POP_R ** 2 || from < 0) continue; if (guarding(m, this.arm, T)) { this.events.push({ k: 'ting', by: this.id, x: m.x, y: m.y, z: m.z + 0.8 }); continue; } this.feel(d.by, { k: 'g', t: d.t, x: d.x, y: d.y, a: 0, c: 0, m: 0 }, d.x, d.y, T, blowOf('pan', 'g', 0, d.x, d.y, 0, m.x, m.y)); } }
  drops(T: number): Drop[] { return this.st.drops.filter((d) => T > d.t - FALL_MS - 300 && !(this.taken.has(d.id) && T - this.taken.get(d.id)! < 5_000) && !(d.k === 'pop' && T >= d.t)); }

  // ── 알리기 ──
  private line(T: number): string { const m = this.me!; return packMe(this.race, { t: T, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, a: m.a, s: this.alive ? codeOf(m, this.arm, T) : S_DEAD, safe: this.safe(T), hp: this.hp, life: this.life, ack: this.ack, acts: this.acts.map((a) => (a && T - a.t < 2_500 ? a : null)) }); }
  private tell(T: number, now = false): void {
    if (!this.me || this.st.phase !== 'play' || (this.driven() && T - this.tookAt > 100) || T <= 0) return; const m = this.me; const busy = Math.abs(m.vx) + Math.abs(m.vy) > 0.3 || !!m.air || !!m.k || m.st !== FREE; const sig = `${Math.round(m.a * 6)}`; const gap = busy || sig !== this.sig ? SEND_MS : IDLE_MS;
    if (now || T - this.sentAt >= gap) { this.sentAt = T; this.sig = sig; this.out.send(this.line(T)); } if (now && !this.out.fast() ? T - this.toldAt > 60 : T - this.toldAt >= (this.out.fast() ? TELL_MS : SLOW_MS)) { this.toldAt = T; this.out.act({ type: 'at', p: this.line(T) }); }
  }

  /** 지금 보이는 모든 사람 */
  seen(T: number): Seen[] {
    const st = this.st; return st.participants.map((seat): Seen => {
      const mine = seat === this.id && !!this.me && !this.driven(); const arm = mine ? this.arm : st.arm[seat] ?? 'bang'; const life = st.life[seat]; const base = { seat, arm, side: st.side[seat] ?? 0, me: false, k: '', kt: 0, c: 0, fly: 0 }; const gone = st.out[seat] !== undefined || (st.dead[seat] !== undefined && T >= st.dead[seat]);
      if (mine) { const m = this.me!; return { ...base, x: m.x, y: m.y, z: m.z, a: m.a, v: Math.sqrt(m.vx ** 2 + m.vy ** 2), s: codeOf(m, arm, T), k: m.k, kt: m.kt, c: m.k === 'c' ? Math.max(0, this.charge) : m.c, dead: !this.alive, safe: this.safe(T), hp: this.hp, me: true, fly: m.fly }; }
      const g = this.ghosts.get(seat); const tr = this.tracks.get(seat); const lost = this.pred.reduce((a, x) => a + (x.to === seat ? x.n : 0), 0);
      if (tr) {
        const p = tr.at(T); const hp = Math.max(0, (st.hp[seat] ?? HP) - lost); if (g) return { ...base, x: g.b.x, y: g.b.y, z: g.b.z, a: g.b.a, v: Math.sqrt(g.b.vx ** 2 + g.b.vy ** 2), s: codeOf(g.b, arm, T), dead: gone || hp <= 0 || g.b.z <= FELL_Z, safe: T < g.b.safe, hp, fly: g.b.fly }; const n = tr.at(T + 90); const e = this.ease.get(seat); if (e) { const k = Math.exp(-Math.max(0, T - e.at) / 110); p.x += e.x * k; p.y += e.y * k; p.z += e.z * k; }
        // 하고 있는 동작 · 나를 노리는 것이면 휘두르기 전에 살짝 따라붙는다
        let act: Act | null = null; for (const o of this.npc) if (o.by === seat && o.act.t <= T && (!act || o.act.t >= act.t)) act = o.act; const m = act ? moveOf(arm, act.k) : null; if (act && m && T < act.t + lenOf(m) && !dazed(p.s)) { this.lean(seat, p, act, m.wind + m.live, m.reach, away(m) || !!m.guard || !m.reach, T); base.k = act.k; base.kt = act.t; base.c = act.c; } else { if (p.s === S_CHARGE) { base.k = 'c'; base.kt = T - 300; base.c = 0.5; } else if (p.s === S_DIVE) base.k = 'd'; this.lean(seat, p, null, 0, 0, true, T); }
        return { ...base, x: p.x, y: p.y, z: p.z, a: p.a, v: Math.sqrt((n.x - p.x) ** 2 + (n.y - p.y) ** 2) / 0.09, s: p.s, dead: gone || hp <= 0 || (!!life && T < life.t), safe: p.safe || isSafe(st, seat, T), hp, me: seat === this.id, fly: p.s === S_STUN ? 1 : 0 };
      }
      const p = this.peers.get(seat); if (p && life && p.l.life === life.n % 36) {
        const l = p.l; const hp = Math.max(0, l.hp - (g?.n ?? 0)); if (g) return { ...base, x: g.b.x, y: g.b.y, z: g.b.z, a: g.b.a, v: Math.sqrt(g.b.vx ** 2 + g.b.vy ** 2), s: codeOf(g.b, arm, T), dead: gone || l.s === S_DEAD, safe: false, hp, fly: g.b.fly };
        const v = this.seenPeer(p, T); const m = p.act ? moveOf(arm, p.act.k) : null; const on = p.act && m && p.act.k !== 'g' && T < p.actAt + lenOf(m) && !dazed(l.s); if (on) { base.k = p.act!.k; base.kt = p.actAt; base.c = p.act!.c; } else if (l.s === S_CHARGE) { base.k = 'c'; base.kt = p.l.t; base.c = Math.min(1, (T - p.l.t) / chargeMs(arm) + 0.2); } else if (l.s === S_DIVE) base.k = 'd';
        return { ...base, x: v[0], y: v[1], z: v[2], a: v[3], v: Math.sqrt(l.vx ** 2 + l.vy ** 2), s: l.s, dead: gone || l.s === S_DEAD, safe: l.safe && T - l.t < 1_500, hp, fly: l.s === S_STUN ? 1 : 0 };
      }
      const x = life?.x ?? 0; const y = life?.y ?? 0; const e = this.peers.get(seat); return { ...base, x, y, z: life && life.n > 1 ? DROP_Z : 0, a: Math.atan2(-y, -x), v: 0, s: S_FREE, dead: gone || (!!e && !!life && life.n > 1 && T < life.t), safe: true, hp: st.hp[seat] ?? HP };
    });
  }
  /** NPC 가 나를 노리고 휘두를 때 조금 따라붙는다 (심판이 아는 내 자리는 조금 옛것이라서) */
  private lean(seat: string, p: { x: number; y: number; a: number }, act: Act | null, len: number, reach: number, none: boolean, T: number): void {
    const o = this.chase.get(seat) ?? { t: T, dx: 0, dy: 0 }; const dt = Math.max(0, Math.min(60, T - o.t)); let wx = 0; let wy = 0; const b = this.me; if (act && !none && b && this.alive && act.m >= 3 && Math.floor(act.m / 3) - 1 === this.idx && T < act.t + len) { const most = SKILL[LEVELS[act.m % 3]].chase; const dx = b.x - p.x; const dy = b.y - p.y; const d = Math.sqrt(dx * dx + dy * dy); const need = Math.min(most, Math.max(0, d - reach * 0.8)); if (d < reach + most + 0.6 && need > 0) { wx = (dx / d) * need; wy = (dy / d) * need; const e = edgeOf(this.g, p.x + wx, p.y + wy); if (e.d < 0.1) { wx = 0; wy = 0; } } if (d > 0.1 && Math.abs(wrap(Math.atan2(dy, dx) - p.a)) < 1.2) p.a = wrap(p.a + wrap(Math.atan2(dy, dx) - p.a) * 0.7); }
    const k = Math.min(1, dt / (act && !none ? 90 : 170)); o.dx += (wx - o.dx) * k; o.dy += (wy - o.dy) * k; o.t = T; this.chase.set(seat, o); p.x += o.dx; p.y += o.dy;
  }
  /** 날아가는 것들 (그림용) */
  shots(T: number): { by: string; arm: ArmId; k: string; x: number; y: number; z: number; a: number; r: number; i: number; s: number }[] { return this.flies.flatMap((f) => { const arm = this.st.arm[f.by]; const m = moveOf(arm, f.act.k); if (!m?.shot) return []; const s = (T - f.act.t - m.wind - f.off) / 1000; if (s < 0 || s > shotEnd(m)) return []; return Array.from({ length: m.shot.fan ?? 1 }, (_, i) => i).filter((i) => !f.gone.has(i)).map((i) => ({ by: f.by, arm, k: f.act.k, ...shotAt(m, i, f.act.x, f.act.y, f.act.a, s), a: f.act.a, r: m.shot!.r, i, s })); }); }
}
