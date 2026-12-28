// 💥 쿵쾅 탱크를 폰 여러 대로: 진짜 폰 대신 TankRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 남이 얼마나 어긋나 보이나 · 땅이 모두에게 같은가 · 누가 맞고 쓰러졌는지 답이 하나인가 · 피한 사람은 안 맞나 · 길이 막히거나 심판이 바뀌어도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { LAG, tank, type TankAction, type TankSettings, type TankState } from '../../src/engine/tank';
import { ARMS, type ArmId } from '../../src/engine/tank/arms';
import { solve } from '../../src/engine/tank/bot';
import { standZ } from '../../src/engine/tank/drive';
import { unpackLand, baseOf } from '../../src/engine/tank/land';
import { airOf } from '../../src/engine/tank';
import { wrap } from '../../src/engine/tank/shell';
import { TankRun, type TankEvent, type TankView } from '../../src/engine/tank/run';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; i: number; run: TankRun; lag: number; live: boolean; off: boolean; plan: { yaw: number; pit: number; pow: number } | null; turn: number; dir: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<TankSettings>; seed?: number; arms?: ArmId[]; still?: boolean; calm?: boolean }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다 */
export class Party {
  now = 50_000; st: TankState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; log: { id: string; e: TankEvent; T: number }[] = [];
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(tank.init({ way: 'sand', ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => { const a = o.arms?.[i]; if (a) this.st = this.wash(tank.apply(this.st, id, { type: 'pick', arm: a }, this.ctx())); }); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return tank.normalize(JSON.parse(JSON.stringify(s))); } view(): TankView { return this.wash(tank.publicView(this.st)); }
  join(id: string, i: number) { const p: Phone = { id, i, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, plan: null, turn: 0, dir: 0, run: null as never }; p.run = new TankRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => this.toAll(p, l), fast: () => p.live }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p; }
  late(p: Phone) { return p.lag + this.rnd() * (this.o.jit ?? 25) + (this.rnd() < 0.03 ? 180 : 0); }
  toRef(p: Phone, a: TankAction) {
    if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const r = tank.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; if (!tank.lazy!(a)) this.publish(); };
    this.post.push({ at: this.now + this.late(p), do: () => (this.dead ? void this.queue.push(job) : job()) });
  }
  toAll(p: Phone, l: string) { if (p.off || !p.live) return; expect(LIVE_OK.test(l), l).toBe(true); const up = this.late(p); for (const x of this.phones) if (x !== p && !x.off) { this.bytes.live += l.length; this.post.push({ at: this.now + up + this.late(x), do: () => x.run.hear(p.id, l, this.T) }); } }
  publish() { this.dirty = false; const v = this.view(); const size = JSON.stringify(v).length; for (const x of this.phones) if (!x.off) { this.bytes.state += size; this.post.push({ at: this.now + this.late(x), do: () => { if (!x.off) x.run.sync(this.wash(v), this.T); } }); } }
  drop() { this.dead = true; } take() { this.dead = false; for (const j of this.queue.splice(0)) j(); }
  /** 사람 흉내: 그 폰에 보이는 것만 보고 몰고 쏜다 */
  hand(p: Phone) {
    const R = p.run; const m = R.me; const T = this.T; if (!m || !R.alive || !R.playing || T < 200) { R.go = { x: 0, y: 0 }; return; }
    if (!this.o.still) { if (T >= p.turn) { p.turn = T + 500 + this.rnd() * 1_300; p.dir = this.rnd() * Math.PI * 2; if (Math.hypot(m.x - R.st.n / 2, m.y - R.st.n / 2) > R.st.n * 0.36) p.dir = Math.atan2(R.st.n / 2 - m.y, R.st.n / 2 - m.x); } R.go = this.rnd() < 0.002 ? { x: 0, y: 0 } : { x: Math.cos(p.dir), y: Math.sin(p.dir) }; }
    if (this.o.calm) return; if (!p.plan && T >= R.fireAt) { const f = R.seen(T).filter((x) => !x.me && !x.dead && x.side !== R.st.side[p.id]).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]; if (f) { const s = solve(R.land, R.arm, 0, m.x, m.y, standZ(R.land, m.x, m.y), f.x, f.y, f.z, airOf(R.st, T)); if (s && s.off < 2.5) p.plan = s; } }
    if (p.plan) { R.look(Math.max(-0.12, Math.min(0.12, wrap(p.plan.yaw - m.yaw))), Math.max(-0.05, Math.min(0.05, p.plan.pit - m.pit))); if (Math.abs(wrap(p.plan.yaw - m.yaw)) < 0.05) R.hold = true; if (R.pow >= p.plan.pow - 1) { R.fire(); p.plan = null; } } if (this.rnd() < 0.004) R.special();
  }
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 60) {
      this.now += 1000 / 60; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = tank.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      for (const p of this.phones) if (!p.off) { this.hand(p); p.run.step(this.T); for (const e of p.run.events) this.log.push({ id: p.id, e, T: this.T }); p.run.events = []; } look?.();
    } return this;
  }
  start() { while (this.st.phase !== 'play') this.go(100); return this; }
  finish(max = 330_000) { for (let q = 0; q < max && this.st.phase === 'play'; q += 500) this.go(500); return this; }
  run(id: string) { return this.phones.find((x) => x.id === id)!.run; }
  /** 두 폰에서 다르게 보이는 칸의 비율 */
  holes(a: string, b: string) { const A = this.run(a).land; const B = this.run(b).land; let n = 0; for (let i = 0; i < A.g.length; i++) if (A.g[i] !== B.g[i] || A.b[i] !== B.b[i]) n++; return n; }
}
const top = (l: number[], p: number) => { const s = [...l].sort((x, y) => x - y); return Math.round((s[Math.floor((s.length - 1) * p)] ?? 0) * 100) / 100; };
/** 폰 a 에 보이는 b 와 진짜 b 가 얼마나 다른가 (칸) · 한 장면에 얼마나 튀나 */
function watch(g: Party, a: string, b: string, ms: number) {
  const err: number[] = []; const jerk: number[] = []; let was: { x: number; y: number } | null = null; let life = -1;
  g.go(ms, () => { const B = g.run(b); if (!B.alive || g.st.phase !== 'play') { was = null; return; } const s = g.run(a).seen(g.T).find((x) => x.seat === b)!; const n = g.st.life[b].n; if (s.dead || n !== life) { life = n; was = null; return; } err.push(Math.hypot(s.x - B.me!.x, s.y - B.me!.y)); if (was) jerk.push(Math.hypot(s.x - was.x, s.y - was.y)); was = { x: s.x, y: s.y }; }); return { mid: top(err, 0.5), p95: top(err, 0.95), jerk: top(jerk, 0.995) };
}

describe('남이 어디 있나', () => {
  it('보통 길에서는 반 칸 안, 느린 길에서도 탱크 하나 남짓이고 튀지 않는다', () => {
    const fast = new Party(3, { lag: [50, 60, 60], calm: true }).start(); const a = watch(fast, 'p0', 'p1', 25_000); console.info('빠른 길', a); expect(a.mid).toBeLessThan(0.5); expect(a.p95).toBeLessThan(1.3); expect(a.jerk).toBeLessThan(0.4);
    const slow = new Party(3, { lag: [200, 220, 200], jit: 120, calm: true }).start(); const b = watch(slow, 'p0', 'p1', 25_000); console.info('느린 길', b); expect(b.mid).toBeLessThan(1.4); expect(b.p95).toBeLessThan(3); expect(b.jerk).toBeLessThan(0.5);
    const shut = new Party(3, { live: false, lag: [60, 60, 60], calm: true }).start(); const c = watch(shut, 'p0', 'p1', 25_000); console.info('막힌 길', c); expect(shut.bytes.live).toBe(0); expect(c.mid).toBeLessThan(2); expect(c.p95).toBeLessThan(4);
  });
  it('NPC 는 모든 폰에서 같은 자리에 있다', () => { const g = new Party(2, { npcs: 3, lag: [40, 220], jit: 60, calm: true }).start().go(4_000); const gap: number[] = []; g.go(15_000, () => { const [a, b] = g.phones.map((p) => p.run.seen(g.T)); for (const x of ['N0', 'N1', 'N2']) { const [u, v] = [a, b].map((l) => l.find((q) => q.seat === x)!); if (!u.dead && !v.dead) gap.push(Math.hypot(u.x - v.x, u.y - v.y)); } }); expect(top(gap, 0.98)).toBeLessThan(0.5); });
});

describe('폰 여러 대로 한 판', () => {
  it.each([['보통', [40, 60, 80, 50], 30], ['들쭉날쭉', [30, 120, 260, 60], 80], ['모두 느림', [220, 240, 260, 230], 150]] as const)('%s 인터넷: 힘과 점수와 땅의 답이 하나다', (name, lag, jit) => {
    const g = new Party(4, { lag: [...lag], jit, npcs: 2, seed: 3, s: { time: 120 } }).start(); let far = 0; let n = 0; g.go(90_000, () => { if (n++ % 60 || g.T < 5_000) return; far = Math.max(far, g.holes('p0', 'p2')); }); g.finish(); expect(g.st.phase).toBe('result'); g.go(1_500);
    for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.st.sc).toEqual(g.st.sc); } const w = unpackLand(g.st.land, baseOf(g.st.way, g.st.n, g.st.seed)); for (const p of g.phones) expect([...p.run.land.g].join()).toBe([...w.g].join());
    const ouch = g.log.filter((x) => x.e.k === 'ouch').length; const dead = g.log.filter((x) => x.e.k === 'dead').length; const downs = g.phones.reduce((a, p) => a + (g.st.down[p.id] ?? 0), 0); console.info(name, '맞음', ouch, '쓰러짐', dead, '심판', downs, '점수', g.st.sc, '땅 차이(칸)', far); expect(ouch).toBeGreaterThan(6); expect(Math.abs(dead - downs)).toBeLessThanOrEqual(1);
  }, 60_000);
  it('쏜 사람 화면에서 맞았으면 거의 맞은 것이고, 숫자가 뜬다', () => { const g = new Party(2, { still: true, seed: 6, arms: ['can', 'can'], s: { way: 'moon', time: 120, wind: 'off' } }).start().go(60_000); const marks = g.log.filter((x) => x.e.k === 'mark').length; const ouch = g.log.filter((x) => x.e.k === 'ouch').length; console.info('숫자', marks, '맞음', ouch); expect(ouch).toBeGreaterThan(3); expect(marks / ouch).toBeGreaterThan(0.8); });
  it('늦게 온 포탄도 내 화면에서 날아온 뒤에 맞는다', () => {
    const g = new Party(2, { lag: [450, 40], jit: 0, still: true, seed: 6, s: { way: 'moon', time: 120, wind: 'off' } }).start(); const seenAt = new Map<string, number>(); const ouch: number[] = []; const R = g.run('p1'); g.go(50_000, () => { for (const s of R.flies) { const k = `${s.s.by}${s.s.no}`; if (s.s.by === 'p0' && !seenAt.has(k)) seenAt.set(k, g.T); } }); for (const x of g.log) if (x.id === 'p1' && x.e.k === 'ouch') { const first = Math.max(...[...seenAt.values()].filter((t) => t <= x.T)); ouch.push(x.T - first); } console.info('본 뒤 맞기까지(ms)', ouch.map(Math.round)); expect(ouch.length).toBeGreaterThan(1); expect(Math.min(...ouch)).toBeGreaterThan(200);
  });
  it('심판 폰이 6초 꺼져도 서로 쏘고, 새 심판이 밀린 것을 셈한다', () => { const g = new Party(3, { seed: 4, npcs: 1 }).start().go(12_000); g.drop(); const n = g.log.filter((x) => x.e.k === 'fire').length; g.go(6_000); expect(g.log.filter((x) => x.e.k === 'fire').length).toBeGreaterThan(n + 2); g.take(); g.go(2_500); expect(g.st.seenT).toBeGreaterThan(g.T - LAG - 1_200); expect(g.holes('p0', 'p1')).toBeLessThan(14); g.finish(); expect(g.st.phase).toBe('result'); }, 60_000);
  it('빠른 길이 막혀도 끝까지 된다', () => { const g = new Party(3, { live: false, npcs: 1, seed: 2, s: { time: 120 } }).start().finish(); expect(g.st.phase).toBe('result'); expect(g.log.filter((x) => x.e.k === 'ouch').length).toBeGreaterThan(4); }, 60_000);
  it('새로고침하면 있던 곳에서 잇는다', () => { const g = new Party(3, { calm: true }).start().go(8_000); const p = g.phones[1]; const { x, y } = p.run.me!; p.off = true; g.go(1_500); const q = g.join('p1', 1); expect(Math.hypot(q.run.me!.x - x, q.run.me!.y - y)).toBeLessThan(4.5); expect(q.run.alive).toBe(true); });
  it('한 폰이 꺼지면 NPC 가 맡고, 돌아오면 거기서 다시 한다', () => {
    const g = new Party(3, { calm: true }).start().go(5_000); const p = g.phones[2]; p.off = true; g.go(10_000); g.seats = g.seats.map((x) => (x.id === 'p2' ? { ...x, awayMs: 10_500 } : x)); g.go(6_000); expect(g.st.proxy.p2).toBe(true); expect(g.st.mind.p2).toBeDefined();
    p.off = false; g.seats = g.seats.map((x) => ({ ...x, awayMs: 0 })); g.go(3_000); expect(g.st.mind.p2).toBeUndefined(); const s = g.phones[0].run.seen(g.T).find((x) => x.seat === 'p2')!; expect(Math.hypot(s.x - p.run.me!.x, s.y - p.run.me!.y)).toBeLessThan(2.5);
  });
  it('자리 비움을 누르면 NPC 에게 맡기고 구경한다', () => { const g = new Party(2, { npcs: 1 }).start().go(3_000); const p = g.phones[0]; p.run.sleep(true); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, brb: true } : x)); g.go(4_000); expect(g.st.proxy.p0).toBe(true); expect(p.run.driven()).toBe(true); });
  it('구경하는 폰도 같은 것을 본다', () => { const g = new Party(3, { npcs: 1 }).start().go(6_000); const w = g.join('구경', 3); g.go(9_000); expect(w.run.me).toBeNull(); expect(g.holes('구경', 'p0')).toBeLessThan(16); expect(w.run.seen(g.T)).toHaveLength(4); });
  it('보내는 양이 적다', () => { const g = new Party(6, { npcs: 2 }).start().go(30_000); const mb = (g.bytes.live + g.bytes.state + g.bytes.act) / 1e6; console.info('30초에', mb.toFixed(2), 'MB', g.bytes); expect(mb).toBeLessThan(3); });
  it('탱크마다 힘이 다르다', () => { expect(new Set(Object.values(ARMS).map((a) => `${a.hp}${a.speed}${a.reload}`)).size).toBe(6); });
});
