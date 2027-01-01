// 한 폰이 대장과의 싸움을 굴리는 일. 모는 것 · 쏘는 것 · 남의 탱크를 이어 그리는 것은 쿵쾅 탱크의 TankRun 그대로고, 여기는 대장 쪽만 있다:
//   내가 맞았나(아픈 자리를 폰이 스스로 셈한다) · 내 포탄이 어느 조각을 맞혔나(먼저 보이고, 심판이 셈하면 지운다) · 겨누기 도우미 · 로망 상자 · 마지막 한 방.
import { MUZZLE, PIT_MAX, PIT_MIN, SOFT, at as along, sweep, wrap, type Body, type Hit, type Shot } from '../tank/shell';
import { standZ } from '../tank/drive';
import { copyLand, dig } from '../tank/land';
import { roundOf } from '../tank/arms';
import { TankRun, type Seen, type TankEvent, type TankOut, type TankView } from '../tank/run';
import { GIFT_R, alive, ballsFor, bossR, crushes, rigFor, ruleOf, solids, strike, zonesFor, type RaidAction, type RaidView } from '../raid';
import { rushAt, standAt, touch, type Act, type Zone } from './acts';
import { drag, keepOut, lob, pathClear } from './bot';
import type { Ball, M } from './boss';

export type RaidEvent = TankEvent
  /** 대장을 맞힌 숫자 (full 이면 갑옷 바로) */
  | { k: 'crack'; n: number; full: boolean; plate: number; x: number; y: number; z: number; mine: boolean }
  | { k: 'zone'; z: Zone } | { k: 'warn'; act: Act } | { k: 'slap'; z: Zone; n: number } | { k: 'broke'; plate: number; by: string } | { k: 'layer'; n: number } | { k: 'pods' } | { k: 'podko'; x: number; y: number } | { k: 'gift' } | { k: 'call'; id: number }
  | { k: 'fin' } | { k: 'filled' } | { k: 'blow' } | { k: 'over'; won: boolean } | { k: 'up'; seat: string } | { k: 'down'; seat: string };
export interface RaidOut { act: (a: RaidAction) => void; send: (line: string) => void; fast: () => boolean }
/** 겨눈 곳 */
export interface Mark { plate: number; pod: number; x: number; y: number; z: number; r: number }

export class RaidRun extends TankRun {
  private ok = false; private said = new Set<string>(); private hits: string[] = []; private zs: Zone[] = []; private zkey = ''; private from = 0; private guessed: { pid: string; plate: number; pod: number; n: number; t: number; layer: number }[] = []; private rigs = new Map<number, { m: M[]; b: Ball[]; s: Body[] }>(); private gone = 0; private giftAsk = 0;
  /** 지금 겨누고 있는 조각 · 거기 닿을 힘 */ mark: Mark | null = null; need = -1; /** 마지막 한 방: 내가 누르고 있나 · 놓았나 */ held = false; letGo = false;
  constructor(id: string, st: RaidView, out: RaidOut, T: number) { super(id, st as unknown as TankView, out as unknown as TankOut, T); this.ok = true; this.from = T; this.zones(); for (const z of this.zs) if (z.t <= T) this.said.add(z.id); }
  get rv(): RaidView { return this.st as unknown as RaidView; }
  private tell2(e: RaidEvent): void { (this.events as RaidEvent[]).push(e); }
  /** 그때의 대장 (한 장면에 여러 번 물어도 한 번만 셈한다) */
  boss(T: number): { m: M[]; b: Ball[]; s: Body[] } {
    const k = Math.round(T / 8); let v = this.rigs.get(k); if (!v) { if (this.rigs.size > 24) this.rigs.clear(); const st = this.rv; const b = ballsFor(st, k * 8); v = { m: rigFor(st, k * 8), b, s: solids(this.live(), b, k * 8) }; this.rigs.set(k, v); } return v;
  }
  /** 내가 먼저 셈한 것을 뺀, 지금 보일 힘 */
  live(): RaidView { const st = this.rv; if (!this.ok || !this.guessed.length) return st; return { ...st, plates: st.plates.map((v, i) => Math.max(0, v - this.guessed.reduce((a, g) => a + (g.layer === st.layer && g.plate === i ? g.n : 0), 0))), pods: st.pods.map((p) => ({ ...p, hp: Math.max(0, p.hp - this.guessed.reduce((a, g) => a + (g.pod === p.id ? g.n : 0), 0)) })) }; }
  zones(): Zone[] { const st = this.rv; const key = st.acts.map((a) => `${a.n}${a.d}`).join(); if (key !== this.zkey) { this.zkey = key; this.zs = zonesFor(st); } return this.zs; }

  override sync(st0: TankView, T: number): void {
    const was = this.ok ? this.rv : null; super.sync(st0, T); if (!was) return; const st = this.rv; this.rigs.clear(); this.zones(); const done = new Set(st.done.match(/.{4}/g) ?? []); this.guessed = this.guessed.filter((g) => !done.has(g.pid) && T - g.t < 3_500 && g.layer === st.layer);
    for (const b of st.broke) if (!was.broke.some((x) => x.t === b.t && x.plate === b.plate)) this.tell2({ k: 'broke', plate: b.plate, by: b.by }); if (st.layer !== was.layer) this.tell2({ k: 'layer', n: st.layer }); if (st.pods.length && !was.pods.length) this.tell2({ k: 'pods' });
    for (const p of was.pods) { const q = st.pods.find((x) => x.id === p.id); if (p.hp > 0 && q && q.hp <= 0) this.tell2({ k: 'podko', x: p.x, y: p.y }); } if (st.gift && st.gift.id !== was.gift?.id) this.tell2({ k: 'gift' }); for (const c of st.calls) if (!was.calls.some((x) => x.id === c.id)) this.tell2({ k: 'call', id: c.id });
    for (const x of st.participants) { if (st.dead[x] !== undefined && was.dead[x] === undefined) this.tell2({ k: 'down', seat: x }); if (was.dead[x] !== undefined && st.dead[x] === undefined && was.participants.includes(x)) this.tell2({ k: 'up', seat: x }); }
    if (st.fin && !was.fin) { const on = this.hold; this.cancel(); this.tell2({ k: 'fin' }); /* 쏘려고 누르고 있던 손은 그대로 마지막 한 방을 모은다 */ if (on && !st.fin.full) { this.held = true; this.askHold(T); } } if (st.fin?.full && !was.fin?.full) this.tell2({ k: 'filled' }); if (st.fin?.fire && !was.fin?.fire) this.tell2({ k: 'blow' }); if (st.over && !was.over) this.tell2({ k: 'over', won: st.over.won }); if (st.fin && this.held && !st.fin.full && !st.fin.on[this.id] && T - this.askAt > 1_500) this.askHold(T);
  }
  private askAt = -1e9; private askHold(T: number): void { this.askAt = T; (this.out as unknown as RaidOut).act({ type: 'hold', on: true }); }

  override step(T: number): void {
    super.step(T); if (!this.playing || T <= 0) { this.from = T; return; } if (T - this.from > 1_500) this.from = T - 50; const t0 = this.from; this.from = T; const st = this.rv; const zs = this.zones();
    for (const a of st.acts) if (a.t <= T && a.t > T - 700 && !this.said.has(`a${a.n}`)) { this.said.add(`a${a.n}`); this.tell2({ k: 'warn', act: a }); } for (const z of zs) if (z.t <= T && z.t > T - 500 && !this.said.has(z.id)) { this.said.add(z.id); this.tell2({ k: 'zone', z }); } if (this.said.size > 500) this.said = new Set([...this.said].slice(-200));
    // 대장이 허무는 벽을 먼저 허문다
    const done = st.done.match(/.{4}/g) as string[] | null; const cr = crushes(zs, t0, T).filter((c) => !done?.includes(c.pid) && !this.booms.some((b) => b.pid === c.pid)); if (cr.length) { const w = copyLand(this.land); let n = 0; for (const c of cr) { n += dig(w, this.base.m, c.x, c.y, c.z, c.r.dig, c.r.deep, c.r.hard); this.booms.push({ pid: c.pid, t: T, x: c.x, y: c.y, z: c.z, r: c.r }); } if (n) { this.land = w; this.landNo++; } }
    if (this.me && !this.driven() && this.alive && !st.fin && !st.over) { this.feel(t0, T, zs); this.pick(T); } if (T - this.gone > 60_000) this.gone = T;
  }
  /** 내가 아픈 자리에 닿았나 */
  private feel(t0: number, T: number, zs: Zone[]): void {
    const m = this.me!; for (const z of zs) {
      if (z.t > T || z.e < t0 - 20) continue; const id = touch(z, t0, T, m.x, m.y, m.air > 0, this.land); if (!id || this.hits.includes(id)) continue; this.hits = [...this.hits, id].slice(-40); if (this.safe(T)) continue; if (T < this.potTo) { this.tell2({ k: 'blocked' }); continue; }
      const q = ++this.q; this.wait.push({ q, n: z.n, t: T }); (this.out as unknown as RaidOut).act({ type: 'hurt', q, id, n: z.n, ms: Math.round(T) }); this.tell2({ k: 'slap', z, n: z.n });
      // 튕겨 나간다
      if (z.k === 'blast' || z.k === 'rush' || z.k === 'fan' || z.k === 'line') { const [bx, by] = z.k === 'rush' ? rushAt(z, T) : [z.x, z.y]; const a = Math.atan2(m.y - by, m.x - bx); const f = z.k === 'rush' ? 9 : 5; m.vx += Math.cos(a) * f; m.vy += Math.sin(a) * f; } if (this.hp <= 0) this.fall(); this.tell(T, true);
    }
  }
  private pick(T: number): void { const g = this.rv.gift; const m = this.me!; if (!g || this.giftAsk === g.id || T < g.t + 900 || m.air > 0 || (g.x - m.x) ** 2 + (g.y - m.y) ** 2 > GIFT_R * GIFT_R) return; this.giftAsk = g.id; (this.out as unknown as RaidOut).act({ type: 'gift', id: g.id, ms: Math.round(T) }); }
  get gift() { const g = this.rv.gift; return g && this.giftAsk !== g.id ? g : null; }

  protected override one(pals: Seen[]): void { super.one(pals); const m = this.me!; const b = standAt(this.rv.acts, this.T); keepOut(this.land, m, b, bossR(this.rv), 1000 / 60); if (m.air <= 0) for (const z of this.zones()) if (z.k === 'pull' && this.T >= z.t && this.T < z.e) drag(this.land, m, z, 1000 / 60); }
  /** 쏠 만한 것들: 태엽이 있으면 태엽, 아니면 이번 겹의 조각 */
  marks(T: number): Mark[] { const st = this.live(); const pods = st.pods.filter((p) => p.hp > 0 && T >= p.t); return [...pods.map((p): Mark => ({ plate: -1, pod: p.id, x: p.x, y: p.y, z: 2.9, r: 0.95 })), ...this.boss(T).b.filter((b) => alive(st, b.plate)).map((b): Mark => ({ plate: b.plate, pod: 0, x: b.x, y: b.y, z: b.z, r: b.r }))]; }
  protected override aim(): void {
    const m = this.me!; const dt = Math.min(60, Math.max(0, this.T - this.aimT)); this.aimT = this.T; this.guess = null; this.foe = ''; this.mark = null; this.need = -1; const st = this.rv; if (!this.alive || st.over) return; const mz = standZ(this.land, m.x, m.y) + MUZZLE; const T = this.T;
    if (st.fin) { const b = standAt(st.acts, T); const to = wrap(Math.atan2(b.y - m.y, b.x - m.x) - m.yaw); m.yaw = wrap(m.yaw + Math.sign(to) * Math.min(Math.abs(to), dt * 0.0022)); m.pit += (0.5 - m.pit) * Math.min(1, dt / 500); return; }
    // 가운데에 가장 가까운 것. 등 뒤에 숨은 조각은 조금 뒤로 미룬다
    const list = this.marks(T); const body = standAt(st.acts, T); let best = 0.75; for (const q of list) { const d = Math.hypot(q.x - m.x, q.y - m.y); const off = wrap(Math.atan2(q.y - m.y, q.x - m.x) - m.yaw); const behind = q.pod ? 0 : Math.max(0, d - Math.hypot(body.x - m.x, body.y - m.y)) * 0.05; const v = Math.abs(off) + behind + (q.pod ? -0.08 : 0) + d * 0.004; if (v < best) { best = v; this.mark = q; } }
    const q = this.mark; const quiet = T - this.lookAt; if (q) {
      const dx = q.x - m.x; const dy = q.y - m.y; const D = Math.hypot(dx, dy); const to = wrap(Math.atan2(dy, dx) - m.yaw); const pull = quiet > 450 ? 1 : quiet > 120 ? 0.35 : 0.14; if (pull > 0.2 || Math.abs(to) < 0.12) m.yaw = wrap(m.yaw + Math.sign(to) * Math.min(Math.abs(to), 1.7 * pull * (dt / 1000)));
      // 손을 놓고 있으면 포신도 닿는 각도로: 힘을 칠 할쯤 모으면 맞게. 벽에 막히면 높이 넘긴다
      const g = this.gravity(); const top = roundOf(this.arm, this.big > 0 ? 2 : 0).v * Math.sqrt(g / 13); if (quiet > 600) { const v = top * (SOFT + (1 - SOFT) * 0.72); let want = -9; for (const p of lob(D, q.z - mz, v, g)) if (p <= PIT_MAX && p >= PIT_MIN && (want < -8 || !pathClear(this.land, m.x, m.y, mz, Math.atan2(dy, dx), want, v, g, D))) want = p; if (want > -8) m.pit += Math.max(-1, Math.min(1, want - m.pit)) * Math.min(1, dt / 320); }
      this.need = this.powFor(D, q.z - mz, m.pit, top, g);
    }
    if (this.pow >= 0) this.guess = this.land1(this.shotNow(this.pow));
  }
  private gravity(): number { return 13 * (this.rv.way === 'moon' ? 0.55 : 1); }
  /** 지금 각도로 그 거리와 높이를 지나갈 힘 (못 닿으면 −1) */
  private powFor(D: number, H: number, pit: number, top: number, g: number): number { const c = Math.cos(pit); const q = D * Math.tan(pit) - H; if (q <= 0.05) return -1; const v = Math.sqrt((g * D * D) / (2 * c * c * q)); const p = ((v / top - SOFT) / (1 - SOFT)) * 100; return p < -12 || p > 112 ? -1 : Math.max(0, Math.min(100, p)); }
  protected override onFoe(): boolean { return !!this.guess && (this.guess.on[0] === '@' || (this.guess.on[0] === '#' && !!this.boss(this.T).b[Number(this.guess.on.slice(1))] && alive(this.live(), this.boss(this.T).b[Number(this.guess.on.slice(1))].plate))); }
  /** 떨어질 곳이 갑옷이나 태엽인가 (조준점이 붉어진다) */
  get hot(): boolean { return this.onFoe(); }
  protected override land1(s: Shot): Hit | null { return this.fly1(s, this.boss(this.T).s); }
  private fly1(s: Shot, b: Body[]): Hit | null { const p = this.pellets(s); const q = p[(p.length - 1) >> 1]; return sweep(this.land, q, 0, 6, () => b, this.id); }
  protected override foePow(): number { return this.need >= 0 ? this.need : 62; }
  override press(): void { const f = this.rv.fin; if (f) { if (!f.full || !this.letGo) { this.held = true; if (!f.full) this.askHold(this.T); } return; } super.press(); }
  override fire(): boolean {
    const f = this.rv.fin; if (f) { if (this.held) { this.held = false; if (f.full && this.T >= f.full - 350) { if (!this.letGo) { this.letGo = true; (this.out as unknown as RaidOut).act({ type: 'let' }); return true; } } else (this.out as unknown as RaidOut).act({ type: 'hold', on: false }); } return false; }
    // 톡 누르기: 겨눈 것이 있으면 어림잡아
    if (this.mark && this.T - this.downAt < 190 && this.pow >= 0) this.foe = '*'; const ok = super.fire(); this.foe = ''; return ok;
  }
  override special(): boolean { return this.rv.fin || this.rv.over ? false : super.special(); }

  // ── 포탄 ── 남의 포탄은 늦게 출발해도, 대장은 「그 포탄이 정말 거기 있던 때」의 자세로 가린다: 심판과 같은 데가 맞는다
  protected override fliesOn(T: number): void {
    if (!this.flies.length) return; const w = this.land; for (const f of this.flies) {
      const s = (T - f.off - f.s.t) / 1000; if (s <= 0) continue; if (!this.shown.has(`${f.s.by}${f.s.no}`)) this.muzzle(f.s);
      for (const p of f.list) { if (p.hit) continue; const h = sweep(w, p.q, p.s, s, (e) => this.boss(f.s.t + e * 1000).s, f.s.by); p.s = s; if (!h) continue; p.hit = true; p.s = h.s; const t = f.s.t + h.s * 1000; const done = (this.st.done.match(/.{4}/g) as string[] | null)?.includes(p.pid) ?? false; let dug = 0;
        const b = this.boss(t).b; const hit = strike(this.live(), b, f.r, h, t); if (hit) { const n = Math.round(hit.n); const mine = f.s.by === this.id; if (!done) this.guessed.push({ pid: p.pid, plate: hit.pod ? -1 : hit.plate, pod: hit.pod, n, t: T, layer: this.rv.layer }); this.tell2({ k: 'crack', n, full: hit.full, plate: hit.pod ? -1 : hit.plate, x: h.x, y: h.y, z: h.z, mine }); this.rigs.clear(); }
        if (!done && h.on === '') { const g = copyLand(this.land); dug = dig(g, this.base.m, h.x, h.y, h.z, f.r.dig, f.r.deep, f.r.hard); if (dug) { this.land = g; this.landNo++; } this.booms.push({ pid: p.pid, t: T, x: h.x, y: h.y, z: h.z, r: f.r }); }
        this.events.push({ k: 'boom', by: f.s.by, x: h.x, y: h.y, z: h.z, r: f.r.r * (h.on[0] === '#' ? 0.7 : 1), on: h.on === '~' ? '~' : '', dug });
      }
    } this.flies = this.flies.filter((f) => f.list.some((p) => !p.hit));
  }
  /** 곧 나를 때릴 것이 있나 (몇 초 뒤) */
  threat(T: number): number { const m = this.me; if (!m || !this.alive || this.rv.fin) return -1; let best = -1; for (const z of this.zones()) { if (!z.n || z.k === 'wave' || z.w0 > T || z.e < T) continue; const s = (z.t - T) / 1000; if (s > 1.4) continue; const t = Math.max(T, z.t); if (touch(z, t, t + 30, m.x, m.y, false, this.land) && (best < 0 || s < best)) best = Math.max(0, s); } return best; }
  /** 포탄 길 위의 점 (그림용) */
  override arc(n = 26): [number, number, number][] { const g = this.guess; if (!g || !this.me) return []; const p = this.pellets(this.shotNow(this.pow)); const q = p[(p.length - 1) >> 1]; return Array.from({ length: n }, (_, i) => along(q, (g.s * (i + 1)) / (n + 1))); }
  rule() { return ruleOf(this.rv); }
}
