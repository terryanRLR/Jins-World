// 💐 펑펑 꽃밭을 폰 여러 대로: 진짜 폰 대신 BloomRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 모든 폰이 같은 때 같은 꽃을 보나 · 누가 맞았는지 답이 하나인가 · 남이 얼마나 어긋나 보이나 · 길이 막히거나 심판이 바뀌어도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { LAG, bloom, envOf, speedOf, type BloomAction, type BloomSettings, type BloomState } from '../../src/engine/bloom';
import { planAt, think, type Step } from '../../src/engine/bloom/bot';
import { xOf, yOf, type Dir } from '../../src/engine/bloom/field';
import { BloomRun, type BloomView } from '../../src/engine/bloom/run';
import { cellOf } from '../../src/engine/bloom/walk';
import { LETHAL } from '../../src/engine/bloom/world';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; i: number; run: BloomRun; lag: number; live: boolean; off: boolean; plan: Step[]; due: number; put: number; level: NpcLevel }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<BloomSettings>; seed?: number }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다 */
class Party {
  now = 50_000; st: BloomState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; pops = new Map<string, Map<string, { t: number; arms: string }>>(); hits = 0;
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(bloom.init({ ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return bloom.normalize(JSON.parse(JSON.stringify(s))); } view(): BloomView { return this.wash(bloom.publicView(this.st)); }
  join(id: string, i: number) { const p: Phone = { id, i, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, plan: [], due: 0, put: -1, level: 'normal', run: null as never }; p.run = new BloomRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => this.toAll(p, l), fast: () => p.live }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p; }
  late(p: Phone) { return p.lag + this.rnd() * (this.o.jit ?? 25) + (this.rnd() < 0.03 ? 180 : 0); }
  toRef(p: Phone, a: BloomAction) {
    if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const r = bloom.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; if (!bloom.lazy!(a)) this.publish(); };
    // 심판이 없는 동안 온 행동은 쌓여 있다가 새 심판이 차례로 한다
    this.post.push({ at: this.now + this.late(p), do: () => (this.dead ? void this.queue.push(job) : job()) });
  }
  toAll(p: Phone, l: string) { if (p.off || !p.live) return; expect(LIVE_OK.test(l), l).toBe(true); const up = this.late(p); for (const x of this.phones) if (x !== p && !x.off) { this.bytes.live += l.length; this.post.push({ at: this.now + up + this.late(x), do: () => x.run.hear(p.id, l, this.T) }); } }
  publish() { this.dirty = false; const v = this.view(); const size = JSON.stringify(v).length; for (const x of this.phones) if (!x.off) { this.bytes.state += size; this.post.push({ at: this.now + this.late(x), do: () => { if (!x.off) x.run.sync(this.wash(v), this.T); } }); } }
  /** 심판이 꺼진다 · 새 심판이 이어받는다 (밀린 행동부터) */
  drop() { this.dead = true; } take() { this.dead = false; for (const j of this.queue.splice(0)) j(); }
  /** 사람 흉내: 그 폰에 보이는 것만 보고 걷고 심는다 */
  hand(p: Phone) {
    const R = p.run; const me = R.me; const st = R.st; const T = this.T; if (!me || !R.alive || st.phase !== 'play' || T < 100) { R.want = []; return; } const g = st.gear[p.id];
    if (T >= p.due) { p.due = T + 300; if (!p.plan.length || Math.abs(planAt(p.plan, T).x - me.x) + Math.abs(planAt(p.plan, T).y - me.y) > 1.2) p.plan = [{ c: cellOf(me), t: T }]; const foes = R.seen(T).filter((x) => x.seat !== p.id && !x.out).map((x) => cellOf(x)); const r = think({ seat: p.id, n: st.participants.indexOf(p.id), level: p.level, pace: 1000 / (speedOf(g, st.s) * 0.9), buds: g.s, reach: g.w, field: st.s.mode === 'field', foes, seed: st.seed + p.i }, p.plan, T, R.w, envOf(st)); p.plan = r.plan; if (r.bud) p.put = r.bud.at; }
    if (p.put > 0 && T >= p.put) { p.put = -1; R.plant(); } const to = planAt(p.plan, T + 90); const dx = to.x - me.x; const dy = to.y - me.y; const want: Dir[] = []; if (Math.abs(dx) > 0.08) want.push(dx > 0 ? 1 : 3); if (Math.abs(dy) > 0.08) want.push(dy > 0 ? 2 : 0); if (want.length > 1 && Math.abs(dy) > Math.abs(dx)) want.reverse(); R.want = want;
  }
  /** ms 만큼 흐른다. 한 장면은 1/60초 */
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 60) {
      this.now += 1000 / 60; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = bloom.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      for (const p of this.phones) if (!p.off) { this.hand(p); p.run.step(this.T); for (const e of p.run.events) if (e.k === 'pop') { const m = this.pops.get(e.bud.id) ?? new Map(); this.pops.set(e.bud.id, m); m.set(p.id, { t: this.T, arms: e.bud.arms! }); } else if (e.k === 'ouch') this.hits++; p.run.events = []; } look?.();
    } return this;
  }
  start() { while (this.st.phase !== 'play') this.go(100); return this; }
  finish(max = 200_000) { for (let q = 0; q < max && this.st.phase === 'play'; q += 500) this.go(500); return this; }
  /** 두 폰 넘게 본 꽃 가운데 모양이 같은 비율 · 터진 때가 다른 비율 (늦은 폰이 찬 것이 막 터지는 것과 엇갈릴 때만 생긴다) */
  same() { let all = 0; let ok = 0; let gap = 0; for (const m of this.pops.values()) { const l = [...m.values()]; if (l.length < 2) continue; all++; if (l.every((x) => x.arms === l[0].arms)) ok++; const t = l.map((x) => x.t); if (Math.max(...t) - Math.min(...t) > 120) gap++; } return { all, ok: ok / Math.max(1, all), gap: gap / Math.max(1, all) }; }
  agree() { this.go(1_500); for (const p of this.phones) if (!p.off) { expect(p.run.st.order).toEqual(this.st.order); expect(p.run.st.out).toEqual(this.st.out); expect(p.run.st.hp).toEqual(this.st.hp); } }
}
/** 폰 a 에 보이는 b 와 진짜 b 가 얼마나 다른가 (칸) */
function watch(g: Party, a: string, b: string, ms: number) {
  const err: number[] = []; const jerk: number[] = []; let was: { x: number; y: number } | null = null; const A = () => g.phones.find((x) => x.id === a)!.run; const B = () => g.phones.find((x) => x.id === b)!.run;
  g.go(ms, () => { if (!B().alive || g.st.phase !== 'play') return; const s = A().seen(g.T).find((x) => x.seat === b)!; const m = B().me!; err.push(Math.hypot(s.x - m.x, s.y - m.y)); if (was) jerk.push(Math.hypot(s.x - was.x, s.y - was.y)); was = s; }); const top = (l: number[], p: number) => Math.round(([...l].sort((x, y) => x - y)[Math.floor(l.length * p)] ?? 0) * 100) / 100; return { mid: top(err, 0.5), p95: top(err, 0.95), jerk: top(jerk, 0.995) };
}

describe('남이 어디 있나', () => {
  it('보통 길에서는 반 칸 안, 느린 길에서도 한 칸 남짓이고 튀지 않는다', () => {
    const fast = new Party(3, { lag: [50, 60, 60], s: { mode: 'field' } }).start().go(2_000); const a = watch(fast, 'p0', 'p1', 25_000); console.info('빠른 길', a); expect(a.mid).toBeLessThan(0.3); expect(a.p95).toBeLessThan(1); expect(a.jerk).toBeLessThan(0.45);
    const slow = new Party(3, { lag: [200, 220, 200], jit: 120, s: { mode: 'field' } }).start().go(2_000); const b = watch(slow, 'p0', 'p1', 25_000); console.info('느린 길', b); expect(b.mid).toBeLessThan(1.1); expect(b.p95).toBeLessThan(2.3); expect(b.jerk).toBeLessThan(0.6);
    const shut = new Party(3, { live: false, lag: [60, 60, 60], s: { mode: 'field' } }).start().go(2_000); const c = watch(shut, 'p0', 'p1', 25_000); console.info('막힌 길', c); expect(shut.bytes.live).toBe(0); expect(c.mid).toBeLessThan(1); expect(c.p95).toBeLessThan(2.6);
  });
  it('NPC 는 모든 폰에서 같은 자리에 있다', () => { const g = new Party(2, { npcs: 3, lag: [40, 220], jit: 60, s: { mode: 'field' } }).start().go(5_000); const gap: number[] = []; g.go(12_000, () => { const [a, b] = g.phones.map((p) => p.run.seen(g.T)); for (const x of ['N0', 'N1', 'N2']) { const [u, v] = [a, b].map((l) => l.find((q) => q.seat === x)!); gap.push(Math.hypot(u.x - v.x, u.y - v.y)); } }); gap.sort((x, y) => x - y); expect(gap[Math.floor(gap.length * 0.99)]).toBeLessThan(0.6); });
});

describe('폰 여러 대로 한 판', () => {
  it.each([['보통', [40, 60, 80, 50], 30], ['들쭉날쭉', [30, 120, 260, 60], 80], ['모두 느림', [220, 240, 260, 230], 150]] as const)('%s 인터넷: 같은 꽃을 같은 때 보고, 누가 나갔는지 답이 하나다', (name, lag, jit) => {
    let ok = 0; let all = 0; let hits = 0; for (const seed of [3, 8]) {
      const g = new Party(4, { lag: [...lag], jit, npcs: 2, seed }).start();
      g.finish().agree(); const s = g.same(); expect(s.gap, '터진 때가 0.12초 넘게 다른 비율').toBeLessThan(0.05); ok += s.ok * s.all; all += s.all; hits += g.hits; expect(g.st.phase).toBe('result'); expect(Object.keys(g.st.place)).toHaveLength(6);
    } console.info(name, '같은 모양', Math.round((ok / all) * 1000) / 10, '% /', all, '맞음', hits); expect(ok / all).toBeGreaterThan(name === '모두 느림' ? 0.93 : 0.97);
  });
  it('심판 폰이 6초 꺼져도 꽃망울은 제때 터지고, 새 심판이 밀린 것을 그대로 셈한다', () => {
    const g = new Party(4, { seed: 4, s: { mode: 'field' } }).start().go(10_000); g.drop(); const n = g.pops.size; g.go(6_000); expect(g.pops.size).toBeGreaterThan(n + 2); g.take(); g.go(1_500); const a = g.phones[0].run; const b = g.phones[1].run; expect(a.st.w.t).toBeGreaterThan(g.T - LAG - 1_500); expect(a.w.grid).toBe(b.w.grid); const s = g.same(); expect(s.ok).toBeGreaterThan(0.9); g.finish().agree();
  });
  it('빠른 길이 막혀도 끝까지 된다', () => { const g = new Party(3, { live: false, npcs: 1, seed: 2 }).start().finish(); g.agree(); expect(g.same().ok).toBeGreaterThan(0.95); });
  it('새로고침하면 있던 곳에서 잇는다', () => { const g = new Party(3, { s: { mode: 'field' } }).start().go(12_000); const p = g.phones[1]; const was = cellOf(p.run.me!); p.off = true; g.go(2_000); const q = g.join('p1', 1); const c = cellOf(q.run.me!); expect(Math.abs(xOf(c) - xOf(was)) + Math.abs(yOf(c) - yOf(was))).toBeLessThanOrEqual(3); g.finish().agree(); });
  it('한 폰이 꺼지면 NPC 가 맡고, 돌아오면 거기서 다시 한다', () => {
    const g = new Party(3, { s: { mode: 'field', time: 60 } }).start().go(5_000); const p = g.phones[2]; p.off = true; g.go(10_000); g.seats = g.seats.map((x) => (x.id === 'p2' ? { ...x, awayMs: 10_500 } : x)); g.go(8_000); expect(g.st.proxy.p2).toBe(true); expect(g.st.bot.p2).toBeDefined();
    p.off = false; g.seats = g.seats.map((x) => ({ ...x, awayMs: 0 })); g.go(2_500); expect(g.st.bot.p2).toBeUndefined(); const s = g.phones[0].run.seen(g.T).find((x) => x.seat === 'p2')!; expect(Math.hypot(s.x - p.run.me!.x, s.y - p.run.me!.y)).toBeLessThan(1.5); g.finish().agree();
  });
  it('자리 비움을 누르면 NPC 에게 맡기고 구경한다', () => { const g = new Party(2, { npcs: 1, s: { mode: 'field' } }).start().go(3_000); const p = g.phones[0]; p.run.sleep(true); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, brb: true } : x)); g.go(4_000); expect(g.st.proxy.p0).toBe(true); expect(p.run.driven()).toBe(true); });
  it('구경하는 폰도 같은 것을 본다', () => { const g = new Party(3, { s: { mode: 'field' } }).start().go(3_000); const w = g.join('구경', 3); g.go(8_000); expect(w.run.me).toBeNull(); expect(w.run.w.grid).toBe(g.phones[0].run.w.grid); });
  it('늦게 알게 된 꽃망울에는 안 맞는다', () => {
    const g = new Party(2, { lag: [2_200, 40], jit: 0, s: { mode: 'field' }, seed: 9 }).start(); const [a, b] = g.phones; g.hand = () => {}; g.go(2_500); Object.assign(a.run.me!, { x: 0, y: 0 }); Object.assign(b.run.me!, { x: 0, y: 1 }); g.go(100); expect(a.run.plant()).toBe(true); const id = [...a.run.w.buds].pop()!.id; let hurt = false; g.go(2_500 + LETHAL + 60, () => { hurt ||= b.run.seen(g.T).find((x) => x.seat === 'p1')!.stun; }); expect(b.run.w.buds.some((x) => x.id === id)).toBe(true); expect(hurt).toBe(false);
  });
  it('보내는 양이 적다', () => { const g = new Party(6, { npcs: 2, s: { mode: 'field' } }).start().go(30_000); const mb = (g.bytes.live + g.bytes.state + g.bytes.act) / 1e6; console.info('30초에', mb.toFixed(2), 'MB', g.bytes); expect(mb).toBeLessThan(2.5); });
});
