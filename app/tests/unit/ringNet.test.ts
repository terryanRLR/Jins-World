// 🥊 으라차차 링을 폰 여러 대로: 진짜 폰 대신 RingRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 남이 얼마나 어긋나 보이나 · 친 것이 정말 맞은 것인가 · 멀리서 맞은 억울한 일은 없나 · 떨어지고 진 답이 하나인가 · 길이 막히거나 심판이 바뀌어도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { ring, type RingAction, type RingSettings, type RingState } from '../../src/engine/ring';
import { ARMS, moveOf, type ArmId } from '../../src/engine/ring/arms';
import { edgeOf } from '../../src/engine/ring/rings';
import { RingRun, type RingEvent, type RingView } from '../../src/engine/ring/run';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; i: number; run: RingRun; lag: number; live: boolean; off: boolean; next: number; let: number; side: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; level?: 'easy' | 'normal' | 'hard'; s?: Partial<RingSettings>; seed?: number; arms?: ArmId[]; calm?: boolean; walk?: boolean; /** 필살기까지 모은다 */ wild?: boolean }
interface Row { id: string; e: RingEvent; T: number; gap?: number }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다 */
export class Party {
  now = 50_000; st: RingState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; last = new Map<string, number>(); log: Row[] = []; hits = 0;
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: o.level ?? 'normal' }))];
    this.st = this.wash(ring.init({ ring: 'sand', ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => { const a = o.arms?.[i]; if (a) this.st = this.wash(ring.apply(this.st, id, { type: 'pick', arm: a }, this.ctx())); }); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return ring.normalize(JSON.parse(JSON.stringify(s))); } view(): RingView { return this.wash(ring.publicView(this.st)); }
  join(id: string, i: number) { const p: Phone = { id, i, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, next: 0, let: 0, side: 1, run: null as never }; p.run = new RingRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => this.toAll(p, l), fast: () => p.live }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p; }
  late(p: Phone) { return p.lag + this.rnd() * (this.o.jit ?? 25) + (this.rnd() < 0.03 ? 180 : 0); }
  /** 같은 폰이 보낸 것은 보낸 차례대로 닿는다 (Firebase 가 그렇다) */
  turn(key: string, at: number) { const t = Math.max(at, (this.last.get(key) ?? 0) + 0.01); this.last.set(key, t); return t; }
  toRef(p: Phone, a: RingAction) {
    if (p.off) return; this.bytes.act += JSON.stringify(a).length; if (a.type === 'hit') this.hits++; const job = () => { const r = ring.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; if (!ring.lazy!(a)) this.publish(); };
    this.post.push({ at: this.turn(`a${p.id}`, this.now + this.late(p)), do: () => (this.dead ? void this.queue.push(job) : job()) });
  }
  /** 빠른 길은 마지막 줄만 남는다: 앞의 것보다 먼저 닿지는 않는다 */
  toAll(p: Phone, l: string) { if (p.off || !p.live) return; expect(LIVE_OK.test(l), l).toBe(true); const up = this.late(p); for (const x of this.phones) if (x !== p && !x.off) { this.bytes.live += l.length; this.post.push({ at: this.turn(`l${p.id}${x.id}`, this.now + up + this.late(x)), do: () => { if (!x.off) x.run.hear(p.id, l, this.T); } }); } }
  publish() { this.dirty = false; const v = this.view(); const size = JSON.stringify(v).length; for (const x of this.phones) if (!x.off) { this.bytes.state += size; this.post.push({ at: this.turn(`s${x.id}`, this.now + this.late(x)), do: () => { if (!x.off) x.run.sync(this.wash(v), this.T); } }); } }
  drop() { this.dead = true; } take() { this.dead = false; for (const j of this.queue.splice(0)) j(); }
  /** 사람 흉내: 그 폰에 보이는 것만 보고 다가가서 친다 */
  hand(p: Phone) {
    const R = p.run; const m = R.me; const T = this.T; if (!m || !R.alive || !R.playing || T < 100) { R.go = { x: 0, y: 0 }; R.hold = false; return; }
    const near = R.seen(T).filter((x) => !x.me && !x.dead && x.side !== R.st.side[p.id]).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
    if (m.air && edgeOf(R.g, m.x, m.y).d < 0) { const e = edgeOf(R.g, m.x, m.y); const L = Math.hypot(e.nx, e.ny) || 1; R.go = { x: -e.nx / L, y: -e.ny / L }; if (m.vz < -2 && this.rnd() < 0.1) R.jump(); return; }
    if (this.o.walk || !near) { if (T >= p.next) { p.next = T + 400 + this.rnd() * 900; const a = this.rnd() * 7; const far = Math.hypot(m.x, m.y) > R.g.R * 0.6; R.go = far ? { x: -m.x / R.g.R, y: -m.y / R.g.R } : { x: Math.cos(a), y: Math.sin(a) }; if (this.rnd() < 0.2) R.jump(); } return; }
    const dx = near.x - m.x; const dy = near.y - m.y; const D = Math.hypot(dx, dy) || 1; const reach = moveOf(R.arm, '1')!.reach || 3; R.go = D > reach * 0.75 ? { x: dx / D, y: dy / D } : { x: (-dy / D) * 0.4 * p.side, y: (dx / D) * 0.4 * p.side }; if (this.o.calm) return;
    if (R.hold && T >= p.let) R.release(); if (T >= p.next && D < reach + 0.7) { p.next = T + 140 + this.rnd() * 260; if (this.rnd() < 0.15) p.side = -p.side; const r = this.rnd(); if (r < 0.14 && T >= R.spAt) R.special(); else { R.press(); p.let = T + (r > 0.86 ? 500 + this.rnd() * 500 + (this.o.wild ? 1_100 : 0) : 70); if (r > 0.86) p.next = p.let + 300; } if (this.rnd() < 0.05) R.jump(); }
  }
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 60) {
      this.now += 1000 / 60; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = ring.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      for (const p of this.phones) if (!p.off) { this.hand(p); p.run.step(this.T); for (const e of p.run.events) { const r: Row = { id: p.id, e, T: this.T }; if (e.k === 'smack' && e.to === p.id) { const s = p.run.seen(this.T).find((x) => x.seat === e.by); if (s) r.gap = Math.hypot(s.x - e.x, s.y - e.y); } this.log.push(r); } p.run.events = []; } look?.();
    } return this;
  }
  start() { while (this.st.phase !== 'play') this.go(100); return this; }
  finish(max = 330_000) { for (let q = 0; q < max && this.st.phase === 'play'; q += 500) this.go(500); return this; }
  run(id: string) { return this.phones.find((x) => x.id === id)!.run; }
  /** 사람이 사람을 친 것: 친 화면에서 맞은 수 · 맞은 폰이 받아들인 수 */
  fair() { const people = this.phones.map((p) => p.id); const said = this.log.filter((r) => r.e.k === 'smack' && r.e.by === r.id && people.includes(r.e.to)).length; const took = this.log.filter((r) => r.e.k === 'smack' && r.e.to === r.id && people.includes(r.e.by)).length; const gaps = this.log.flatMap((r) => (r.e.k === 'smack' && r.e.to === r.id && people.includes(r.e.by) && r.gap !== undefined && !moveOf(this.run(r.e.by).arm, '1')?.shot ? [r.gap] : [])); return { said, took, gap: top(gaps, 0.5), gap95: top(gaps, 0.95) }; }
}
export const top = (l: number[], p: number) => { const s = [...l].sort((x, y) => x - y); return Math.round((s[Math.floor((s.length - 1) * p)] ?? 0) * 100) / 100; };
/** 폰 a 에 보이는 b 와 진짜 b 가 얼마나 다른가 · 한 장면에 얼마나 튀나 */
function watch(g: Party, a: string, b: string, ms: number) {
  const err: number[] = []; const jerk: number[] = []; let was: { x: number; y: number } | null = null; let life = -1;
  g.go(ms, () => { const B = g.run(b); if (!B.alive || g.st.phase !== 'play') { was = null; return; } const s = g.run(a).seen(g.T).find((x) => x.seat === b)!; const n = g.st.life[b].n; if (s.dead || n !== life) { life = n; was = null; return; } err.push(Math.hypot(s.x - B.me!.x, s.y - B.me!.y)); if (was) jerk.push(Math.hypot(s.x - was.x, s.y - was.y)); was = { x: s.x, y: s.y }; }); return { mid: top(err, 0.5), p95: top(err, 0.95), jerk: top(jerk, 0.995) };
}

describe('남이 어디 있나', () => {
  it('보통 길에서는 반 몸, 느린 길에서도 한두 몸이고 튀지 않는다', () => {
    const a = watch(new Party(3, { lag: [50, 60, 60], walk: true }).start(), 'p0', 'p1', 25_000); console.info('빠른 길', a); expect(a.mid).toBeLessThan(0.45); expect(a.p95).toBeLessThan(1.2); expect(a.jerk).toBeLessThan(0.35);
    const b = watch(new Party(3, { lag: [180, 200, 180], jit: 100, walk: true }).start(), 'p0', 'p1', 25_000); console.info('느린 길', b); expect(b.mid).toBeLessThan(1.2); expect(b.p95).toBeLessThan(2.6); expect(b.jerk).toBeLessThan(0.45);
    const c = watch(new Party(3, { live: false, walk: true }).start(), 'p0', 'p1', 25_000); console.info('막힌 길', c); expect(c.mid).toBeLessThan(1.7); expect(c.p95).toBeLessThan(3.4);
  });
  it('NPC 는 모든 폰에서 같은 자리에 있다', () => { const g = new Party(2, { npcs: 3, lag: [40, 220], jit: 60, walk: true, s: { mode: 'score' } }).start().go(4_000); const gap: number[] = []; g.go(15_000, () => { const [a, b] = g.phones.map((p) => p.run.seen(g.T)); for (const x of ['N0', 'N1', 'N2']) { const [u, v] = [a, b].map((l) => l.find((q) => q.seat === x)!); if (!u.dead && !v.dead) gap.push(Math.hypot(u.x - v.x, u.y - v.y)); } }); console.info('NPC 차이', top(gap, 0.5), top(gap, 0.95)); expect(top(gap, 0.9)).toBeLessThan(1.2); });
});

describe('폰 여러 대로 한 판', () => {
  it.each([['보통', [40, 60, 80, 50], 30], ['들쭉날쭉', [30, 120, 260, 60], 80], ['모두 느림', [200, 220, 240, 210], 120]] as const)('%s 인터넷: 친 것은 거의 맞은 것이고, 멀리서 맞지 않고, 답이 하나다', (name, lag, jit) => {
    const g = new Party(4, { lag: [...lag], jit, npcs: 1, seed: 3, s: { time: 120, mode: 'score', arms: 'home' } }).start().finish(); g.go(2_000); expect(g.st.phase).toBe('result'); for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.st.sc).toEqual(g.st.sc); }
    const f = g.fair(); const dead = g.log.filter((x) => x.e.k === 'dead').length; const downs = g.phones.reduce((a, p) => a + (g.st.down[p.id] ?? 0), 0); console.info(name, f, '진 수', dead, downs, '점수', g.st.sc, '떨어짐', g.log.filter((x) => x.e.k === 'dead' && x.e.fell).length); expect(f.took).toBeGreaterThan(20); expect(f.took / f.said).toBeGreaterThan(name === '모두 느림' ? 0.7 : 0.78); expect(f.gap95).toBeLessThan(name === '모두 느림' ? 3.6 : 3); expect(Math.abs(dead - downs)).toBeLessThanOrEqual(1);
  }, 60_000);
  it('NPC 를 친 것을 심판도 맞았다고 적는다', () => { const g = new Party(1, { npcs: 2, seed: 4, arms: ['spring'], s: { time: 120, mode: 'score' } }).start().finish(); const dealt = g.log.filter((r) => r.e.k === 'smack' && r.e.by === 'p0').reduce((a, r) => a + (r.e.k === 'smack' ? r.e.n : 0), 0); const hits = g.log.filter((r) => r.e.k === 'smack' && r.e.by === 'p0').length; console.info('친 것', hits, dealt, '심판', g.st.sc, g.st.ko, g.st.down); expect(hits).toBeGreaterThan(8); expect(g.st.sc.p0 - (g.st.ko.p0 ?? 0) * 50).toBeGreaterThan(dealt * 0.75); }, 60_000);
  it('심판 폰이 6초 꺼져도 서로 치고, 새 심판이 밀린 것을 셈한다', () => { const g = new Party(3, { seed: 4, npcs: 1, s: { mode: 'score', time: 120 } }).start().go(10_000); g.drop(); const n = g.log.filter((x) => x.e.k === 'smack').length; g.go(6_000); expect(g.log.filter((x) => x.e.k === 'smack').length).toBeGreaterThan(n + 4); g.take(); g.finish(); expect(g.st.phase).toBe('result'); }, 60_000);
  it('빠른 길이 막혀도 끝까지 된다', () => { const g = new Party(3, { live: false, npcs: 1, seed: 2, s: { time: 120, mode: 'score' } }).start().finish(); expect(g.st.phase).toBe('result'); const f = g.fair(); console.info('막힌 길', f); expect(f.took).toBeGreaterThan(4); }, 60_000);
  it('새로고침하면 있던 곳에서 잇는다', () => { const g = new Party(3, { walk: true, s: { mode: 'score' } }).start().go(8_000); const p = g.phones[1]; const { x, y } = p.run.me!; p.off = true; g.go(1_200); const q = g.join('p1', 1); expect(Math.hypot(q.run.me!.x - x, q.run.me!.y - y)).toBeLessThan(3); expect(q.run.alive).toBe(true); });
  it('한 폰이 꺼지면 NPC 가 맡고, 돌아오면 거기서 다시 한다', () => {
    const g = new Party(3, { walk: true, s: { mode: 'score' } }).start().go(5_000); const p = g.phones[2]; p.off = true; g.go(3_000); g.seats = g.seats.map((x) => (x.id === 'p2' ? { ...x, awayMs: 10_500 } : x)); g.go(5_000); expect(g.st.proxy.p2).toBe(true);
    p.off = false; g.seats = g.seats.map((x) => ({ ...x, awayMs: 0 })); g.go(5_000); expect(g.st.mind.p2).toBeUndefined(); const s = g.phones[0].run.seen(g.T).find((x) => x.seat === 'p2')!; if (!s.dead) expect(Math.hypot(s.x - p.run.me!.x, s.y - p.run.me!.y)).toBeLessThan(2.5);
  });
  it('자리 비움을 누르면 NPC 에게 맡기고 구경한다', () => { const g = new Party(2, { npcs: 1, s: { mode: 'score' } }).start().go(3_000); const p = g.phones[0]; p.run.sleep(true); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, brb: true } : x)); g.go(3_000); expect(g.st.proxy.p0).toBe(true); expect(p.run.driven() || g.st.dead.p0 !== undefined).toBe(true); });
  it('구경하는 폰도 같은 것을 본다', () => { const g = new Party(3, { npcs: 1 }).start().go(6_000); const w = g.join('구경', 3); g.go(6_000); expect(w.run.me).toBeNull(); expect(w.run.seen(g.T)).toHaveLength(4); });
  it('보내는 양이 적다', () => { const g = new Party(6, { npcs: 2, s: { mode: 'score' } }).start().go(30_000); const mb = (g.bytes.live + g.bytes.state + g.bytes.act) / 1e6; console.info('30초에', mb.toFixed(2), 'MB', g.bytes); expect(mb).toBeLessThan(3); });
  it('무기마다 하는 일이 다르다', () => { expect(new Set(Object.values(ARMS).map((a) => JSON.stringify(a.moves))).size).toBe(16); });
  it.each([['불 · 번개 · 얼음', ['flame', 'drag', 'bolt', 'frost'], 'lava', [40, 60, 80, 50], 30], ['별 · 그림자 · 로켓', ['star', 'grav', 'shade', 'rocket'], 'whale', [30, 120, 220, 60], 80], ['신전', ['flame', 'rocket', 'star', 'frost'], 'temple', [40, 60, 90, 50], 30], ['바람', ['bolt', 'shade', 'drag', 'grav'], 'storm', [40, 60, 90, 50], 30]] as const)('로망 무기 (%s): 필살기가 나가고, 터진 자리에 있던 사람만 맞고, 답이 하나다', (name, arms, where, lag, jit) => {
    const far: number[] = []; const g = new Party(4, { lag: [...lag], jit, npcs: 1, seed: 6, arms: [...arms], wild: true, s: { time: 120, mode: 'score', ring: where } }).start().finish(); g.go(3_500); expect(g.st.phase).toBe('result'); for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.st.sc).toEqual(g.st.sc); }
    // 내가 맞은 때마다 내 화면에서 바로 앞서 터진 자리나 가까운 상대가 있었나
    for (const r of g.log) if (r.e.k === 'smack' && r.e.to === r.id) { const e = r.e; const near = g.log.filter((q) => q.id === r.id && q.e.k === 'zone' && q.e.by === e.by && Math.abs(q.T - r.T) < 40).map((q) => (q.e.k === 'zone' ? Math.hypot(q.e.x - e.x, q.e.y - e.y) - q.e.r : 9)); if (near.length) far.push(Math.max(0, Math.min(...near))); }
    const f = g.fair(); const zones = g.log.filter((r) => r.id === 'p0' && r.e.k === 'zone').length; const last = g.log.filter((r) => r.e.k === 'swing' && r.e.m === 'f' && r.e.by === r.id).length; console.info(name, f, '터짐', zones, '필살기', last, '점수', g.st.sc, top(far, 0.95)); expect(zones).toBeGreaterThan(20); expect(last).toBeGreaterThan(1); expect(f.took / Math.max(1, f.said)).toBeGreaterThan(0.6); if (far.length > 5) expect(top(far, 0.9)).toBeLessThan(0.6);
    const dead = g.log.filter((x) => x.e.k === 'dead').length; const downs = g.phones.reduce((a, p) => a + (g.st.down[p.id] ?? 0), 0); expect(Math.abs(dead - downs)).toBeLessThanOrEqual(1);
  }, 60_000);
});
