// 🏺 김장독을 지켜라를 폰 여러 대로: 진짜 폰 대신 KimjangRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다 (분식집 시험과 같은 틀).
// 보는 것: 모든 폰이 같은 때 같은 마당을 보나 · 둘이 같은 자리에 세우거나 같은 배춧잎을 쓸 때 답이 하나인가 · 길이 막히거나 심판이 바뀌어도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { kimjang, type KimjangAction, type KimjangSettings, type KimjangState, type KimjangView } from '../../src/engine/kimjang';
import { decide } from '../../src/engine/kimjang/bot';
import { KimjangRun } from '../../src/engine/kimjang/run';
import { TAP } from '../../src/engine/kimjang/world';
import { ARM } from '../../src/engine/kimjang/yard';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; run: KimjangRun; lag: number; live: boolean; off: boolean; due: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<KimjangSettings>; seed?: number }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다. 폰 주인은 NPC 의 머리를 빌려 제 화면만 보고 누른다 */
class Party {
  now = 50_000; st: KimjangState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = [];
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(kimjang.init({ yard: 'garden', len: 'short', ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return kimjang.normalize(JSON.parse(JSON.stringify(s))); } view(): KimjangView { return this.wash(kimjang.publicView(this.st)); }
  late(p: Phone) { return p.lag * (1 + (this.o.jit ?? 0.5) * (this.rnd() * 2 - 0.6)) + (this.rnd() < 0.03 ? p.lag * 2 : 0); }
  mail(p: Phone, f: () => void) { this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (!p.off) f(); } }); }
  join(id: string, i: number) {
    const p: Phone = { id, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, due: 0, run: null as never }; p.run = new KimjangRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => { expect(LIVE_OK.test(l), l).toBe(true); if (!p.live || p.off) return; this.bytes.live += l.length; for (const x of this.phones) if (x !== p && x.live) this.mail(p, () => this.mail(x, () => x.run.hear(id, l, this.T))); } }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p;
  }
  toRef(p: Phone, a: KimjangAction) { if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const r = kimjang.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; }; this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (this.dead) this.queue.push(job); else job(); } }); }
  publish() { this.dirty = false; const v = JSON.stringify(kimjang.publicView(this.st)); this.bytes.state += v.length; for (const p of this.phones) this.mail(p, () => p.run.sync(this.wash(JSON.parse(v)), this.T)); }
  revive() { this.dead = false; const l = this.queue; this.queue = []; for (const f of l) f(); }
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 30) {
      this.now += 1000 / 30; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = kimjang.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      if (this.st.phase === 'play') for (const p of this.phones) if (!p.off) this.play(p); look?.(); if (this.st.phase === 'result') return;
    }
  }
  play(p: Phone) { const R = p.run; const T = this.T; if (T < 0) return; R.step(T); R.events = []; if (T < p.due) return; const m = decide(R.e, R.w, R.mine, 'hard', 0); if (m) R.press(m.k, m.a, m.b, T); p.due = T + 600 + this.rnd() * 700; }
}
/** 폰이 보는 마당에서 견줄 것: 배춧잎 · 독 · 무기 · 도둑들 */
const look = (R: KimjangRun) => JSON.stringify([R.w.money, R.w.jars, R.w.towers.map((x) => (x ? x.k + x.lv : '')), R.w.foes.map((f) => f.id)]);
const builds = (R: KimjangRun) => JSON.stringify(R.w.towers.map((x) => (x ? [x.k, x.lv, x.by] : 0)));

/** 폰끼리 같은 때 같은 것을 보는 비율, 같은 도둑이 얼마나 떨어져 보이나 (칸) */
function agree(o: Opt, n = 3) {
  const g = new Party(n, o); let same = 0; let all = 0; let guns = 0; let gap: number[] = [];
  g.go(200_000, () => { if (g.st.phase !== 'play' || g.T < 500 || Math.floor(g.now / 33.4) % 3) return; const l = g.phones.map((p) => look(p.run)); all += 1; if (l.every((x) => x === l[0])) same += 1; const b = g.phones.map((p) => builds(p.run)); if (b.every((x) => x === b[0])) guns += 1; const [a, c] = [g.phones[0].run, g.phones[n - 1].run]; const m = new Map(c.w.foes.map((f) => [f.id, c.at(f, g.T)])); for (const f of a.w.foes) { const q = m.get(f.id); if (q !== undefined) gap.push(Math.abs(a.at(f, g.T) - q) / 1_000); } });
  gap = gap.sort((a, b) => a - b); return { g, same: same / all, guns: guns / all, mid: gap[Math.floor(gap.length / 2)], p95: gap[Math.floor(gap.length * 0.95)], most: gap[gap.length - 1] };
}
const tell = (tag: string, r: ReturnType<typeof agree>) => console.log(tag, '모두 같음', r.same.toFixed(3), '무기 같음', r.guns.toFixed(3), '도둑 자리 가운데 · 95% · 가장 큼', r.mid.toFixed(2), r.p95.toFixed(2), r.most.toFixed(2), JSON.stringify(r.g.st.bouts), JSON.stringify(r.g.bytes));

describe('폰 여러 대', () => {
  it('보통 인터넷이면 거의 늘 같은 마당을 보고, 결과는 똑같다', () => { const r = agree({ lag: [40, 70, 100], npcs: 1 }); tell('보통', r); expect(r.g.st.phase).toBe('result'); expect(r.g.st.bouts[0].caught).toBeGreaterThan(30); expect(r.same).toBeGreaterThan(0.8); expect(r.p95).toBeLessThan(0.3); }, 60_000);
  it('느리고 들쭉날쭉해도 할 만하다', () => { const r = agree({ lag: [80, 250, 400], jit: 0.9, npcs: 1, seed: 8 }); tell('느림', r); expect(r.g.st.phase).toBe('result'); expect(r.same).toBeGreaterThan(0.5); expect(r.mid).toBeLessThan(0.2); }, 60_000);
  it('빠른 길이 막혀도 심판이 적는 것만으로 된다', () => { const r = agree({ lag: [60, 90, 120], live: false, npcs: 1, seed: 4 }); tell('막힘', r); expect(r.g.st.phase).toBe('result'); expect(r.same).toBeGreaterThan(0.4); }, 60_000);
  it('둘이 같은 자리에 같은 때 세우면 답이 하나고, 배춧잎은 한 번만 나간다', () => {
    const won = new Set<string>(); for (let s = 1; s <= 12; s++) { const g = new Party(2, { lag: [60, 180], seed: s }); g.phones.forEach((p) => { p.due = 1e9; }); g.go(9_800); expect(g.st.phase).toBe('play'); g.phones[0].run.press(TAP.build, 4, 0, g.T); g.go(35 * (s % 4)); g.phones[1].run.press(TAP.build, 4, 1, g.T); g.go(3_000); const b = g.phones.map((p) => builds(p.run)); expect(b[0]).toBe(b[1]); const t = g.phones[0].run.w.towers[4]!; const money = g.phones.map((p) => p.run.w.money); expect(money).toEqual([170 - ARM[t.k].cost[0], 170 - ARM[t.k].cost[0]]); expect(g.st.participants[t.by]).toBe(t.k === 'g' ? 'p0' : 'p1'); won.add(t.k); } expect(won.size).toBeGreaterThan(0);
  }, 30_000);
  it('둘이 마지막 배춧잎을 같이 써도 모자란 수가 안 되고, 모든 폰이 같은 것을 본다', () => { for (let s = 1; s <= 10; s++) { const g = new Party(3, { lag: [50, 150, 260], seed: s + 20 }); g.phones.forEach((p) => { p.due = 1e9; }); g.go(9_800); g.phones.forEach((p, i) => { p.run.press(TAP.build, i + 2, 0, g.T); p.run.press(TAP.build, i + 6, 0, g.T); }); g.go(3_000); const b = g.phones.map((p) => builds(p.run)); expect(new Set(b).size).toBe(1); expect(g.phones[0].run.w.towers.filter(Boolean).length).toBe(3); expect(g.phones[0].run.w.money).toBe(20); } }, 30_000);
  it('심판 폰이 꺼졌다가 바뀌어도 누른 것이 안 없어지고 끝까지 간다', () => {
    const g = new Party(3, { lag: [50, 80, 120], npcs: 1, seed: 6, s: { yard: 'hill' } }); g.go(40_000); g.dead = true; const p = g.phones[0]; p.off = true; g.go(4_000); const mid = g.phones[1]; mid.run.press(TAP.poke, mid.run.w.foes[0]?.id ?? 1, 0, g.T); g.go(1_000); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, awayMs: 12_000 } : x)); g.revive(); g.go(700); g.go(5_000); expect(g.st.phase).toBe('play'); const live = g.phones.filter((x) => !x.off); expect(live[0].run.w.jars).toBe(live[1].run.w.jars);
    g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, awayMs: 0 } : x)); const back = g.join('p0', 0); g.go(1_500); expect(Math.abs(back.run.w.money - live[0].run.w.money)).toBeLessThan(200); g.go(200_000); expect(g.st.phase).toBe('result'); expect(g.st.bouts.length).toBe(1);
  }, 60_000);
});
