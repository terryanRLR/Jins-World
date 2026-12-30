// 🍢 우당탕 분식집을 폰 여러 대로: 진짜 폰 대신 BunsikRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 모든 폰이 같은 때 같은 부엌을 보나 · 둘이 같은 것을 집으려 할 때 답이 하나인가 · 내 화면에서 집은 것이 나중에 뒤집히나 · 길이 막히거나 심판이 바뀌어도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { bunsik, type BunsikAction, type BunsikSettings, type BunsikState, type BunsikView } from '../../src/engine/bunsik';
import { decide } from '../../src/engine/bunsik/bot';
import { BunsikRun } from '../../src/engine/bunsik/run';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; run: BunsikRun; lag: number; live: boolean; off: boolean; due: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<BunsikSettings>; seed?: number; rush?: boolean }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다. 폰 주인은 NPC 의 머리를 빌려 제 화면만 보고 누른다 */
class Party {
  now = 50_000; st: BunsikState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; claims = new Map<string, { t: number; h: string }>();
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(bunsik.init({ shop: 'school', time: 60, ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return bunsik.normalize(JSON.parse(JSON.stringify(s))); } view(): BunsikView { return this.wash(bunsik.publicView(this.st)); }
  late(p: Phone) { return p.lag * (1 + (this.o.jit ?? 0.5) * (this.rnd() * 2 - 0.6)) + (this.rnd() < 0.03 ? p.lag * 2 : 0); }
  mail(p: Phone, f: () => void) { this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (!p.off) f(); } }); }
  join(id: string, i: number) {
    const p: Phone = { id, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, due: 0, run: null as never }; p.run = new BunsikRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => { expect(LIVE_OK.test(l), l).toBe(true); if (!p.live || p.off) return; this.bytes.live += l.length; for (const x of this.phones) if (x !== p && x.live) this.mail(p, () => this.mail(x, () => x.run.hear(id, l, this.T))); } }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p;
  }
  toRef(p: Phone, a: BunsikAction) { if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const r = bunsik.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; if (!bunsik.lazy!(a)) this.publish(); }; this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (this.dead) this.queue.push(job); else job(); } }); }
  publish() { this.dirty = false; const v = JSON.stringify(bunsik.publicView(this.st)); this.bytes.state += v.length; for (const p of this.phones) this.mail(p, () => p.run.sync(this.wash(JSON.parse(v)), this.T)); }
  /** 심판 폰이 꺼졌다가 다른 폰이 이어받는다: 마지막으로 적은 상태에서, 안 지워진 행동을 다시 읽는다 */
  revive() { this.dead = false; const l = this.queue; this.queue = []; for (const f of l) f(); }
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 30) {
      this.now += 1000 / 30; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = bunsik.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      if (this.st.phase === 'play') for (const p of this.phones) if (!p.off) this.play(p); look?.(); if (this.st.phase === 'result') return;
    }
  }
  play(p: Phone) {
    const R = p.run; const T = this.T; if (T < 0) return; R.step(T); for (const e of R.events) if ((e.k === 'take' || e.k === 'grab') && e.s === R.mine) this.claims.set(`${p.id}/${Math.round(e.t)}`, { t: e.t, h: e.h }); R.events = [];
    if (T < p.due) return; const c = R.w.cooks[R.mine]; const k = R.w.cat; if (k && !k.off && T > k.at + 1_500) { R.press('cat', T); p.due = T + 1_200; return; } if (c.q.length) return; const l = decide(R.e, R.w, R.mine, 'hard'); l.forEach((x) => R.press(x, T)); p.due = T + 350 + this.rnd() * 500;
  }
}
/** 폰이 보는 부엌에서 견줄 것: 손에 든 것 · 조리대에 든 것 · 매출 */
const look = (R: BunsikRun) => JSON.stringify([R.w.cooks.map((c) => c.h), Object.values(R.w.bench).map((b) => b.c), R.w.money, R.w.clean]);

/** 폰끼리 같은 때 같은 것을 보는 비율 */
function agree(o: Opt, n = 3) {
  const g = new Party(n, o); let same = 0; let all = 0; let gap: number[] = []; g.go(90_000, () => { if (g.st.phase !== 'play' || g.T < 500 || Math.floor(g.now / 33.4) % 3) return; const l = g.phones.map((p) => look(p.run)); all += 1; if (l.every((x) => x === l[0])) same += 1; for (const p of g.phones) for (const q of g.phones) if (p !== q) { const i = p.run.mine; const a = p.run.spot(i, g.T); const b = q.run.spot(i, g.T); gap.push(Math.hypot(a.x - b.x, a.y - b.y)); } }); gap = gap.sort((a, b) => a - b); return { g, same: same / all, mid: gap[Math.floor(gap.length / 2)], p95: gap[Math.floor(gap.length * 0.95)] };
}
/** 폰에서 집었다고 본 것이 끝에 정말 그렇게 됐나 (손에 든 것의 수로 견준다) */
describe('폰 여러 대', () => {
  it('보통 인터넷이면 거의 늘 같은 부엌을 보고, 결과는 똑같다', () => { const r = agree({ lag: [40, 70, 100], npcs: 1 }); expect(r.g.st.phase).toBe('result'); expect(r.g.st.days[0].served).toBeGreaterThan(6); expect(r.same).toBeGreaterThan(0.8); expect(r.mid).toBeLessThan(0.05); console.log('보통', r.same.toFixed(3), r.mid.toFixed(2), r.p95.toFixed(2), JSON.stringify(r.g.st.days), JSON.stringify(r.g.bytes)); }, 30_000);
  it('느리고 들쭉날쭉해도 할 만하다', () => { const r = agree({ lag: [80, 250, 400], jit: 0.9, npcs: 1, seed: 8 }); expect(r.g.st.phase).toBe('result'); expect(r.g.st.days[0].served).toBeGreaterThan(5); expect(r.same).toBeGreaterThan(0.5); expect(r.mid).toBeLessThan(0.4); console.log('느림', r.same.toFixed(3), r.mid.toFixed(2), r.p95.toFixed(2), JSON.stringify(r.g.st.days)); }, 30_000);
  it('빠른 길이 막혀도 심판이 적는 것만으로 된다', () => { const r = agree({ lag: [60, 90, 120], live: false, npcs: 1, seed: 4 }); expect(r.g.st.phase).toBe('result'); expect(r.g.st.days[0].served).toBeGreaterThan(5); expect(r.same).toBeGreaterThan(0.45); console.log('막힘', r.same.toFixed(3), r.mid.toFixed(2), r.p95.toFixed(2)); }, 30_000);
  it('둘이 같은 것을 동시에 집으면 답이 하나고, 잠시 뒤에는 모든 폰이 같은 사람 손을 본다', () => {
    let once = 0; for (let s = 1; s <= 12; s++) { const g = new Party(2, { lag: [60, 180], seed: s, s: { shop: 'school' } }); g.phones.forEach((p) => { p.due = 1e9; }); g.go(9_600); const at = g.T; expect(g.st.phase).toBe('play'); for (const p of g.phones) p.run.press('s0', at); g.go(2_500); const { p0, p1 } = Object.fromEntries(g.phones.map((p) => [p.id, p.run])); p0.press('js', g.T); g.go(200); p0.press('s0', g.T); g.go(4_000); expect(p0.w.bench.s0.c).toBe('S'); g.go(1_500); p0.press('s0', g.T); g.go(40 * (s % 5)); p1.press('s0', g.T); g.go(3_500); const h = g.phones.map((p) => p.run.w.cooks.map((c) => c.h).join('/')); expect(h[0]).toBe(h[1]); expect(h[0].replace('/', '')).toBe('S'); if (h[0] === 'S/') once++; } expect(once).toBeGreaterThan(0);
  }, 30_000);
  it('심판 폰이 꺼졌다가 바뀌어도 누른 것이 안 없어지고 끝까지 간다', () => { const g = new Party(3, { lag: [50, 80, 120], npcs: 1, seed: 6, s: { shop: 'market' } }); g.go(24_000); const was = g.st.days.length; g.dead = true; const p = g.phones[0]; p.off = true; const money = Math.max(...g.phones.map((x) => x.run.w.money)); g.go(4_000); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, awayMs: 12_000 } : x)); g.revive(); g.go(6_000); expect(g.st.phase).toBe('play'); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, awayMs: 0 } : x)); const back = g.join('p0', 0); g.go(800); expect(back.run.w.money).toBeGreaterThanOrEqual(money); const l = g.phones.map((x) => x.run.w.money); expect(Math.max(...l) - Math.min(...l)).toBeLessThan(12_000); g.go(70_000); expect(g.st.phase).toBe('result'); expect(g.st.days.length).toBe(was + 1); expect(g.st.days[0].served).toBeGreaterThan(3); }, 30_000);
  it('여덟이 해도 폰 하나가 받는 양이 작다', () => { const g = new Party(8, { seed: 2, s: { shop: 'market' } }); g.go(90_000); expect(g.st.phase).toBe('result'); const mb = (g.bytes.state + (g.bytes.live / 8) * 7) / 1e6; console.log('여덟', mb.toFixed(2), 'MB', JSON.stringify(g.bytes), JSON.stringify(g.st.days)); expect(mb).toBeLessThan(0.7); }, 40_000);
});
