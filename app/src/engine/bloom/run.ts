// 한 폰이 꽃밭을 굴리는 일: 나는 바로 움직이고, 남은 소식을 받아 이어 그리고, NPC 는 심판이 적은 길을 따라간다.
// 꽃망울은 모든 폰이 같은 셈(world.ts)으로 같은 때에 터뜨린다. 내가 맞았는지는 내 폰이 보고 심판에게 알린다.
// 화면도 네트워크도 모른다 (보내기는 넘겨받은 함수로). 폰 여러 대를 흉내 내 시험한다 (tests/unit/bloomNet.test.ts).
import { Follower, packLive, unpackLive } from '../live';
import { LIVE_UNITS, SAFE_MS, STUN_MS, envOf, hurts, raceNo, speedOf, type BloomAction, type BloomState } from '../bloom';
import { planAt, unpackPlan, type Step } from './bot';
import { CELLS, JAR_ORDER, W, hideLoot, makeField, startOf, xOf, yOf, type Dir, type Loot } from './field';
import { FUSE, LETHAL, blockOf, budAt, budCell, budId, copyWorld, flameAt, flow, jarTime, kickBud, link, lootAt, put, rollLen, type Bud, type Env, type World } from './world';
import { cellOf, facing, walk, type Walker } from './walk';

export type BloomView = Omit<BloomState, 'rng'>;
export type BloomEvent = { k: 'pop'; bud: Bud } | { k: 'jar'; c: number } | { k: 'plant' } | { k: 'kick' } | { k: 'item'; l: Loot } | { k: 'ouch' } | { k: 'block' } | { k: 'dead'; who: string; by: string } | { k: 'got'; who: string; by: string } | { k: 'back' };
/** 화면에 그릴 사람 하나 */
export interface Seen { seat: string; x: number; y: number; d: number; go: boolean; safe: boolean; stun: boolean; out: boolean; hat: boolean }
export interface BloomOut {
  /** 심판에게 (느린 길) */
  act: (a: BloomAction) => void;
  /** 다른 폰들에게 바로 (빠른 길). fast 가 false 인 동안은 심판에게 더 자주 알린다 */
  send: (line: string) => void;
  fast: () => boolean;
}
/** 빠른 길로 보내는 틈: 걸을 때 · 서 있을 때 (방향이 바뀌면 바로). 심판에게 알리는 틈: 빠른 길이 있을 때 · 없을 때 */
export const SEND_MS = 200; export const IDLE_MS = 900; export const TELL_MS = 1_000; export const SLOW_MS = 350;
/** 알게 된 지 이만큼도 안 돼서 터진 남의 꽃망울에는 안 맞는다 */
export const NOTICE = 600;
/** 심판이 아직 모르는 것을 이만큼 들고 있는다 */
const HOLD = 1_600; const LOST_MS = 1_500; const DT = 1000 / 60; const NEVER = -1e9;

export class BloomRun {
  st: BloomView; readonly race: number; w: World;
  /** 나 (구경하는 폰이면 null) */
  me: Walker | null = null;
  /** 가고 싶은 쪽 (첫째 · 둘째) */
  want: Dir[] = [];
  events: BloomEvent[] = [];
  private env: Env; private T = 0; private others = new Map<string, Follower>(); private face = new Map<string, { d: number; v: number }>(); private plans = new Map<string, Step[]>(); private ease = new Map<string, { x: number; y: number; at: number }>();
  private extra = new Map<string, Bud>(); private kicks = new Map<string, { d: Dir; n: number; at: number }>(); private taken = new Map<number, number>(); private known = new Map<string, number>(); private popped = new Set<string>(); /** 내가 보기에 나는 나갔다 (심판의 답을 기다린다) */ private deadAt: number | null = null; private jars = 0;
  private hidden: string; private safeTo = NEVER; private stunTo = NEVER; private hitId = ''; private hitSeen = ''; private last: Bud | null = null; private sentAt = -1e9; private toldAt = -1e9; private sig = ''; private tookAt = -1e9; private asleep = false; private kickAt = -1e9;

  constructor(private id: string, st: BloomView, private out: BloomOut, T: number) {
    this.st = st; this.env = envOf(st); this.race = raceNo(st); this.T = Math.max(0, T); this.hidden = hideLoot(st.seed, makeField(st.seed, st.participants.length), st.s.items === 'on'); this.w = copyWorld(st.w);
    const i = st.participants.indexOf(id); if (i >= 0) { const c = startOf(i); this.me = { x: xOf(c), y: yOf(c), d: yOf(c) > 6 ? 0 : 2, go: false }; const l = unpackLive(st.at[id], this.race, LIVE_UNITS); if (l) Object.assign(this.me, { x: Math.round(l.p[0]), y: Math.round(l.p[1]), d: l.p[2] as Dir }); }
    for (const b of st.w.buds) { this.known.set(b.id, -1e9); if (b.x !== undefined) this.popped.add(b.id); } this.hitSeen = this.hitKey(st); this.jars = st.w.jars; this.sync(st, T);
  }
  private hitKey(st: BloomView): string { return st.hit ? `${st.hit.to}${st.hit.at}` : ''; }
  get alive(): boolean { return !!this.me && this.st.out[this.id] === undefined && this.deadAt === null; }
  get playing(): boolean { return this.st.phase === 'play'; }
  /** 지금 심을 수 있는 수 */
  left(): number { const g = this.st.gear[this.id]; return g ? Math.max(0, g.s - this.w.buds.filter((b) => b.by === this.id && b.x === undefined).length) : 0; }
  stunned(T = this.T): boolean { return T < Math.max(this.stunTo, this.st.stun[this.id] ?? NEVER); }
  sleep(on: boolean): void { this.asleep = on; }
  /** 지금 나를 NPC 가 맡고 있나 */
  driven(): boolean { return this.asleep && !!this.st.bot[this.id]; }

  /** 심판이 적은 새 상태 */
  sync(st: BloomView, T: number): void {
    const spots = new Map([...this.plans].map(([x, p]) => [x, this.botAt(x, p, T)])); this.st = st;
    for (const x of st.participants) if (x !== this.id && !st.bot[x]) this.hear(x, st.at[x], T);
    // NPC 의 길: 새 길이 있던 곳과 어긋나면 그만큼을 조금씩 없앤다
    this.plans = new Map(st.participants.flatMap((x) => (st.bot[x] ? [[x, unpackPlan(st.bot[x])] as [string, Step[]]] : []))); for (const [x, p] of this.plans) { const o = spots.get(x) ?? this.others.get(x)?.at(T); const n = planAt(p, T); const [ox, oy] = Array.isArray(o) ? o : o ? [o.x, o.y] : [n.x, n.y]; if (Math.abs(ox - n.x) + Math.abs(oy - n.y) > 0.02) this.ease.set(x, { x: ox - n.x, y: oy - n.y, at: T }); else this.ease.delete(x); }
    this.build(T);
    const h = this.hitKey(st); if (st.hit && h !== this.hitSeen) { this.hitSeen = h; const { to, by, hat } = st.hit; if (st.out[to] !== undefined) this.events.push({ k: 'dead', who: to, by }); else if (by === this.id && to !== this.id && !hat) this.events.push({ k: 'got', who: to, by }); }
    // 내가 나갔다고 알렸는데 심판이 다 셈하고도 아니라고 한다: 심판을 따른다
    if (this.deadAt !== null && st.out[this.id] === undefined && st.w.t > this.deadAt + 1_500) this.deadAt = null;
    // 자리를 비운 사이 NPC 가 움직이고 있었다: 거기서 이어받는다
    const plan = this.plans.get(this.id); if (plan && this.me && !this.asleep && st.phase === 'play' && this.alive && T - this.tookAt > 2_500) { this.tookAt = T; const p = planAt(plan, T); Object.assign(this.me, { x: Math.round(p.x), y: Math.round(p.y), d: p.d, go: false }); this.T = T; this.events.push({ k: 'back' }); this.tell(T, true); }
  }
  /** 심판의 세상에 아직 심판이 모르는 것(내가 막 심은 것 · 남이 막 심었다고 알린 것 · 내가 막 찬 것)을 얹어 지금까지 흘린다 */
  private build(T: number): void {
    const base = this.st.w; const w = copyWorld(base); w.loot = [...base.loot].map((l, c) => (base.grid[c] === 'b' ? this.hidden[c] : l)).join('');
    for (const [id, b] of this.extra) { if (base.buds.some((x) => x.id === id) || T > b.at + FUSE + 1_500 || (base.t > b.at + 1_200 && base.t < b.at + FUSE)) this.extra.delete(id); else w.buds.push({ ...b }); }
    for (const b of base.buds) if (!this.known.has(b.id)) this.known.set(b.id, T);
    for (const [id, k] of this.kicks) { const b = w.buds.find((x) => x.id === id); if (!b || b.x !== undefined || T - k.at > HOLD || (b.k && b.k.at >= k.at - 5)) this.kicks.delete(id); else kickBud(w, b, k.d, k.n, k.at); }
    for (const [c, t] of this.taken) if (T - t > HOLD) this.taken.delete(c); else if (w.grid[c] === '.') w.loot = put(w.loot, c, '.');
    link(w); this.w = w; this.roll(Math.max(T, 0));
  }
  /** 세상을 흘리고, 새로 터진 것을 알린다 */
  private roll(T: number): void {
    if (this.st.phase !== 'play' && this.st.phase !== 'result') return; const end = this.st.phase === 'result' ? this.st.w.t : T; flow(this.w, end, this.env);
    for (const b of this.w.buds) if (b.x !== undefined && !this.popped.has(b.id)) { this.popped.add(b.id); if (T - b.x < 700) this.events.push({ k: 'pop', bud: b }); }
    while (this.jars < this.w.jars) { this.events.push({ k: 'jar', c: JAR_ORDER[this.jars] }); this.jars++; }
  }
  /** 다른 폰에서 온 자리 (마지막에 심은 꽃망울도 같이 온다: 심판보다 빠르고, 심판이 바뀌는 동안에도 온다) */
  hear(seat: string, line: unknown, T: number): void {
    if (seat === this.id || !this.st.participants.includes(seat)) return; const s = unpackLive(line, this.race, LIVE_UNITS); if (!s || s.t > T + 2_000) return;
    let f = this.others.get(seat); if (!f) { f = new Follower({ ahead: (p, ms) => this.guess(p, ms), tau: 110, most: 450, jump: 2.5 }); this.others.set(seat, f); } if (f.feed({ t: s.t, p: s.p.slice(0, 4) }, T)) this.face.set(seat, { d: s.p[2], v: s.p[3] });
    const [, , , , c1, ms, r] = s.p; if (c1 > 0 && c1 <= CELLS && r > 0) { const id = budId(seat, ms); if (!this.known.has(id) && !this.st.w.buds.some((b) => b.id === id) && T - ms < FUSE + 500 && ms <= T + 500) { this.known.set(id, T); const b: Bud = { id, by: seat, c: c1 - 1, at: ms, r }; this.extra.set(id, b); if (this.w.grid[b.c] === '.' && !budAt(this.w, b.c, ms)) { this.w.buds.push({ ...b }); link(this.w); this.roll(T); } } }
  }
  /** 남이 ms 뒤에 어디쯤인가: 가던 쪽으로, 벽 앞까지 */
  private guess(p: number[], ms: number): number[] { if (p[3] <= 0) return p; const q: Walker = { x: p[0], y: p[1], d: p[2] as Dir, go: true }; walk(q, [p[2] as Dir], (p[3] * ms) / 1000, (c) => (blockOf(this.w, c, this.T) === 2 ? 2 : 0)); return [q.x, q.y, p[2], p[3]]; }

  /** 시각 T (시작부터 ms, 시작 전이면 음수) 까지 */
  step(T: number): void {
    if (T <= 0 || this.st.phase !== 'play') { if (this.st.phase === 'result') this.roll(T); return; } if (T - this.T > LOST_MS) this.T = T; const me = this.me; const g = this.st.gear[this.id];
    if (!me || !g || !this.alive || this.driven()) { this.T = T; this.roll(T); return; }
    while (this.T + 1 < T) {
      const dt = Math.min(DT, T - this.T); this.T += dt; const now = this.T; this.roll(now); this.push(me);
      if (!this.stunned(now)) { const dist = (speedOf(g, this.st.s) * dt) / 1000; if (this.want.length) { if (g.k > 0) this.tryKick(me, now); walk(me, this.want, dist, (c) => blockOf(this.w, c, now)); } else me.go = false; } else me.go = false;
      const c = cellOf(me); if (jarTime(c, this.env) <= now) { this.deadAt = now; this.events.push({ k: 'ouch' }); this.out.act({ type: 'hit', id: 'jar', ms: Math.round(now) }); this.tell(now, true); return; }
      if (now >= Math.max(this.safeTo, this.st.safe[this.id] ?? NEVER)) { const b = flameAt(this.w, c, now, LETHAL); if (b && b.id !== this.hitId && hurts(this.st.s, b.by, this.id) && (b.by === this.id || b.x! - (this.known.get(b.id) ?? -1e9) >= NOTICE)) this.struck(b, now); if (!this.alive) return; }
      if (lootAt(this.w, c, now) && !this.taken.has(c)) { const l = lootAt(this.w, c, now) as Loot; this.taken.set(c, now); this.w.loot = put(this.w.loot, c, '.'); this.events.push({ k: 'item', l }); this.out.act({ type: 'take', c, ms: Math.round(now) }); }
    }
    this.tell(T);
  }
  private struck(b: Bud, now: number): void {
    this.hitId = b.id; const hat = this.st.gear[this.id].h > 0; this.safeTo = now + (hat ? 1_500 : SAFE_MS); if (!hat && this.st.s.mode === 'field') this.stunTo = now + STUN_MS; if (!hat && this.st.s.mode === 'last' && this.st.hp[this.id] <= 1) this.deadAt = now;
    this.events.push({ k: hat ? 'block' : 'ouch' }); this.out.act({ type: 'hit', id: b.id, ms: Math.round(now) }); this.tell(now, true);
  }
  /** 장독이 옆 칸에 떨어져서 걸쳐 있으면 밀려난다 */
  private push(me: Walker): void { const c = cellOf(me); for (const [k, v] of [['x', me.x], ['y', me.y]] as const) if (Math.abs(v - Math.round(v)) > 1e-4) { const o = v > Math.round(v) ? 1 : -1; const n = k === 'x' ? c + o : c + o * W; if (this.w.grid[n] === '#') me[k] = Math.round(v); } }
  private tryKick(me: Walker, now: number): void {
    const d = this.want[0]; const c = facing(me, d); if (c === null || now - this.kickAt < 250) return; const b = budAt(this.w, c, now); if (!b || b.k && now < b.k.at + 200) return; const n = rollLen(this.w, b, d, now); if (n < 1) return;
    this.kickAt = now; this.kicks.set(b.id, { d, n, at: Math.round(now) }); kickBud(this.w, b, d, n, Math.round(now)); this.events.push({ k: 'kick' }); this.out.act({ type: 'kick', id: b.id, d, n, ms: Math.round(now) });
  }
  /** 심기. 못 심으면 false */
  plant(): boolean {
    const me = this.me; const g = this.st.gear[this.id]; const now = this.T; if (!me || !g || !this.alive || !this.playing || now <= 0 || this.stunned() || this.driven() || this.left() < 1) return false; const c = cellOf(me); if (this.w.grid[c] !== '.' || budAt(this.w, c, now)) return false;
    const ms = Math.round(now); const b: Bud = { id: budId(this.id, ms), by: this.id, c, at: ms, r: g.w }; if (this.w.buds.some((x) => x.id === b.id)) return false; this.extra.set(b.id, b); this.known.set(b.id, ms); this.last = b; this.w.buds.push({ ...b }); this.events.push({ k: 'plant' }); this.out.act({ type: 'bud', c, ms }); this.tell(now, true); return true;
  }
  private tell(T: number, now = false): void {
    const me = this.me; if (!me || this.st.phase !== 'play') return; const v = me.go ? speedOf(this.st.gear[this.id], this.st.s) : 0; const b = this.last && T - this.last.at < 4_000 ? this.last : null; const line = () => packLive(this.race, { t: T, p: [me.x, me.y, me.d, v, b ? b.c + 1 : 0, b ? b.at : 0, b ? b.r : 0] }, LIVE_UNITS);
    const sig = `${me.d}${me.go}`; const turn = sig !== this.sig; if (now || (turn && T - this.sentAt >= 40) || T - this.sentAt >= (me.go ? SEND_MS : IDLE_MS)) { this.sentAt = T; this.sig = sig; this.out.send(line()); }
    if (now && !this.out.fast() || T - this.toldAt >= (this.out.fast() ? TELL_MS : SLOW_MS)) { this.toldAt = T; this.out.act({ type: 'at', p: line() }); }
  }
  private botAt(seat: string, plan: Step[], T: number): { x: number; y: number; d: number; go: boolean } { const p = planAt(plan, T); const e = this.ease.get(seat); if (!e) return p; const k = Math.exp(-Math.max(0, T - e.at) / 110); return { ...p, x: p.x + e.x * k, y: p.y + e.y * k }; }

  /** 지금 보이는 모든 사람 */
  seen(T: number): Seen[] {
    const st = this.st; return st.participants.map((seat, i): Seen => {
      const mine = seat === this.id && this.me && !this.driven(); const base = { seat, out: st.out[seat] !== undefined || (seat === this.id && !this.alive), stun: T < (seat === this.id ? Math.max(this.stunTo, st.stun[seat] ?? NEVER) : st.stun[seat] ?? NEVER), hat: (st.gear[seat]?.h ?? 0) > 0 && !(seat === this.id && T < this.safeTo), safe: T < Math.max(st.safe[seat] ?? NEVER, seat === this.id ? this.safeTo : NEVER) };
      if (mine) return { ...base, x: this.me!.x, y: this.me!.y, d: this.me!.d, go: this.me!.go }; const plan = this.plans.get(seat);
      // NPC 가 꽃잎 위에 있으면 심판이 알려 주기 전에 먼저 반짝인다 (같은 셈이라 곧 같은 답이 온다)
      if (plan) { const p = this.botAt(seat, plan, T); const f = !base.out && T > 0 && flameAt(this.w, cellOf(p), T, LETHAL); return { ...base, ...p, safe: base.safe || (!!f && hurts(st.s, f.by, seat)) }; }
      const o = this.others.get(seat); if (o) { const p = o.at(T); const f = this.face.get(seat)!; return { ...base, x: p[0], y: p[1], d: f.d, go: f.v > 0 && T - o.heard < 700 }; } const c = startOf(i); return { ...base, x: xOf(c), y: yOf(c), d: yOf(c) > 6 ? 0 : 2, go: false };
    });
  }
  /** 이 칸에 있는 꽃망울 (시험용) */
  budOn(c: number): Bud | null { return this.w.buds.find((b) => b.x === undefined && budCell(b, this.T) === c) ?? null; }
}
