// 🏰 거대 대장 토벌을 폰 여러 대로: 진짜 폰 대신 RaidRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 대장이 모든 폰에서 같은 데 서 있나 · 내가 맞힌 조각과 심판이 셈한 조각이 같은가 · 피한 사람은 안 맞나 · 땅이 같은가 · 심판이 바뀌거나 길이 막혀도 끝까지 가나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { living, raid, starsOf, type RaidAction, type RaidSettings, type RaidState, type RaidView } from '../../src/engine/raid';
import { hitTime, standAt } from '../../src/engine/raid/acts';
import { RaidRun, type RaidEvent } from '../../src/engine/raid/run';
import { cellOf, flowTo } from '../../src/engine/tank/land';
import { wrap } from '../../src/engine/tank/shell';
import type { ArmId } from '../../src/engine/tank/arms';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; run: RaidRun; lag: number; live: boolean; off: boolean; goal: number; turn: number; tapAt: number; letAt: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<RaidSettings>; seed?: number; arms?: ArmId[]; /** 표시를 보고 피한다 */ dodge?: boolean; still?: boolean; calm?: boolean }

class Party {
  now = 50_000; st: RaidState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0, most: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; log: { id: string; e: RaidEvent; T: number }[] = [];
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(raid.init({ ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => { this.st = this.wash(raid.apply(this.st, id, { type: 'pick', arm: o.arms?.[i] ?? 'can', go: true }, this.ctx())); }); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return raid.normalize(JSON.parse(JSON.stringify(s))); } view(): RaidView { return this.wash(raid.publicView(this.st)); }
  join(id: string, i: number) { const p: Phone = { id, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, goal: -1, turn: 0, tapAt: 0, letAt: 0, run: null as never }; p.run = new RaidRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => this.toAll(p, l), fast: () => p.live }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p; }
  late(p: Phone) { return p.lag + this.rnd() * (this.o.jit ?? 25) + (this.rnd() < 0.03 ? 180 : 0); }
  toRef(p: Phone, a: RaidAction) {
    if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const was = this.st; const r = raid.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); const n = this.wash(r); this.st = n; this.dirty = true; if (!raid.lazy!(a, was, n)) this.publish(); };
    this.post.push({ at: this.now + this.late(p), do: () => (this.dead ? void this.queue.push(job) : job()) });
  }
  toAll(p: Phone, l: string) { if (p.off || !p.live) return; expect(LIVE_OK.test(l), l).toBe(true); const up = this.late(p); for (const x of this.phones) if (x !== p && !x.off) { this.bytes.live += l.length; this.post.push({ at: this.now + up + this.late(x), do: () => x.run.hear(p.id, l, this.T) }); } }
  publish() { this.dirty = false; const v = this.view(); const size = JSON.stringify(v).length; this.bytes.most = Math.max(this.bytes.most, size); for (const x of this.phones) if (!x.off) { this.bytes.state += size; this.post.push({ at: this.now + this.late(x), do: () => { if (!x.off) x.run.sync(this.wash(v) as never, this.T); } }); } }
  drop() { this.dead = true; } take() { this.dead = false; for (const j of this.queue.splice(0)) j(); }
  /** 사람 흉내: 그 폰에 보이는 것만 보고 몰고 쏜다 */
  hand(p: Phone) {
    const R = p.run; const m = R.me; const T = this.T; const st = R.rv; if (!m || !R.playing || T < 200) return;
    if (st.fin) { R.go = { x: 0, y: 0 }; if (!st.fin.full) { if (!R.held && T > st.fin.t + 500) R.press(); } else if (R.held) { p.letAt ||= T + 200 + this.rnd() * 500; if (T >= p.letAt) R.fire(); } return; }
    if (!R.alive) { R.go = { x: 0, y: 0 }; return; }
    if (T >= p.turn && !this.o.still) {
      // 갈 수 있는 칸 가운데 덜 위험한 데로. 벽은 돌아간다
      p.turn = T + 200; const w = R.land; const n = w.n; const zs = R.zones().filter((z) => z.w0 <= T && z.n && z.e > T); const risk = (x: number, y: number, at: number) => zs.reduce((a, z) => a + (hitTime(z, x, y, at, T + 3_000, w) ? z.n : 0), 0); const here = cellOf(w, m.x, m.y); const reach = flowTo(w, here); const b = standAt(st.acts, T); const c = n / 2;
      const bad = this.o.dodge ? risk(m.x, m.y, T) : 0; if (p.goal < 0 || p.goal === here || bad || (this.o.dodge && zs.length && risk((p.goal % n) + 0.5, Math.floor(p.goal / n) + 0.5, T + reach[p.goal] * 220))) { let best = bad || !zs.length ? 1e9 : 0; let to = here;
        if (best) for (let i = 0; i < n * n; i++) { if (reach[i] < 0 || reach[i] > 9 || w.b[i]) continue; const x = (i % n) + 0.5; const y = Math.floor(i / n) + 0.5; const v = (this.o.dodge ? risk(x, y, T + reach[i] * 220) * 3 : 0) + Math.abs(Math.hypot(x - b.x, y - b.y) - 10) * 0.6 + Math.max(0, Math.hypot(x - c, y - c) - c + 4) * 3 + reach[i] * (bad ? 1.5 : 0.2) + this.rnd() * 1.5; if (v < best) { best = v; to = i; } } p.goal = to; }
      const f = flowTo(w, p.goal); let low = f[here]; let gx = 0; let gy = 0; if (low > 0) for (const [q, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = here + q + r * n; if (f[j] >= 0 && f[j] < low) { low = f[j]; gx = (here % n) + q + 0.5 - m.x; gy = Math.floor(here / n) + r + 0.5 - m.y; } } const L = Math.hypot(gx, gy) || 1; R.go = { x: gx / L, y: gy / L };
    }
    if (this.o.calm) return; const k = R.mark ?? R.marks(T)[0]; if (k) { const to = wrap(Math.atan2(k.y - m.y, k.x - m.x) - m.yaw); if (Math.abs(to) > 0.25) R.look(Math.sign(to) * 0.05, 0); } if (R.pow < 0 && !R.hold && T >= R.fireAt && k) { R.press(); p.tapAt = T; } else if (R.pow >= 0 && ((R.hot && T - p.tapAt > 250) || R.pow >= (R.need >= 0 ? R.need : 75))) R.fire(); if (this.rnd() < 0.004) R.special();
  }
  go(ms: number, look?: () => void) {
    for (let q = 0; q < ms; q += 1000 / 60) {
      this.now += 1000 / 60; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = raid.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      for (const p of this.phones) if (!p.off) { this.hand(p); p.run.step(this.T); for (const e of p.run.events as RaidEvent[]) this.log.push({ id: p.id, e, T: this.T }); p.run.events = []; } look?.();
    } return this;
  }
  start() { while (this.st.phase !== 'play') this.go(100); return this; }
  finish(max = 420_000, look?: () => void) { for (let q = 0; q < max && this.st.phase === 'play'; q += 500) this.go(500, look); return this; }
  run(id: string) { return this.phones.find((x) => x.id === id)!.run; }
  holes(a: string, b: string) { const A = this.run(a).land; const B = this.run(b).land; let n = 0; for (let i = 0; i < A.g.length; i++) if (A.g[i] !== B.g[i] || A.b[i] !== B.b[i]) n++; return n; }
}
const top = (l: number[], p: number) => { const s = [...l].sort((x, y) => x - y); return Math.round((s[Math.floor((s.length - 1) * p)] ?? 0) * 100) / 100; };

describe('폰 여러 대로 대장과 싸우기', () => {
  it('셋이 끝까지: 대장은 모두에게 같은 데 있고, 내가 맞힌 만큼을 심판도 센다', () => {
    const g = new Party(3, { lag: [50, 90, 160], jit: 60, dodge: true, arms: ['can', 'frog', 'owl'] }).start(); const gap: number[] = []; let tick = 0;
    g.finish(420_000, () => { if (tick++ % 30) return; const l = ['p0', 'p1', 'p2'].map((x) => standAt(g.run(x).rv.acts, g.T)); gap.push(Math.hypot(l[0].x - l[2].x, l[0].y - l[2].y)); });
    const mine = ['p0', 'p1', 'p2'].map((id) => g.log.filter((q) => q.id === id && q.e.k === 'crack' && q.e.mine && q.e.plate >= 0).reduce((a, q) => a + (q.e as { n: number }).n, 0)); const ref = ['p0', 'p1', 'p2'].map((x) => g.st.did[x][0]); const secs = Math.round(g.T / 1000);
    console.info('셋', { won: g.st.over?.won, 별: starsOf(g.st), secs: g.st.secs, mine, ref, gap: top(gap, 0.98), 폰하나가받는KB초: Math.round((g.bytes.state + g.bytes.live) / 3 / secs / 10.24) / 100, 가장큰: g.bytes.most, 쓰러짐: g.log.filter((q) => q.id === 'p0' && q.e.k === 'down').length });
    expect(g.st.over).not.toBeNull(); expect(top(gap, 0.98)).toBeLessThan(0.6); mine.forEach((m, i) => expect(Math.abs(m - ref[i]) / Math.max(1, ref[i]), `${m} ${ref[i]}`).toBeLessThan(0.3)); expect(g.bytes.most).toBeLessThan(9_000); expect(g.log.some((q) => q.e.k === 'blow')).toBe(g.st.over!.won);
  });
  it('피하는 사람은 서 있는 사람보다 훨씬 덜 맞는다', () => {
    const pain = (o: Opt) => (['robo', 'drake', 'octo', 'fort'] as const).map((boss, i) => new Party(3, { seed: 8 + i, calm: true, s: { boss }, ...o }).start().go(50_000).log.filter((q) => q.e.k === 'slap').map((q) => (q.e as { z: { act: string } }).z.act)).flat(); const count = (l: string[]) => l.reduce((a: Record<string, number>, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}); const still = pain({ still: true }); const dodge = pain({ dodge: true }); console.info('맞은 수', count(still), count(dodge)); expect(still.length).toBeGreaterThan(14); expect(dodge.length).toBeLessThan(still.length * 0.5);
  });
  it('심판 폰이 싸우는 가운데 꺼져도 이어지고, 빠른 길이 막혀도 끝난다', () => {
    const g = new Party(3, { live: false, dodge: true, npcs: 1, seed: 21 }).start().go(20_000); g.drop(); g.phones[0].off = true; g.seats[0].awayMs = 12_000; g.go(7_000); g.take(); const hp = [...g.st.plates]; g.go(25_000); expect(g.st.layer > 0 || g.st.plates.some((v, i) => v < hp[i])).toBe(true); expect(g.st.bot.p0).toBeDefined(); expect(g.holes('p1', 'p2')).toBeLessThan(12);
    // 돌아온 폰은 NPC 가 몰던 데서 이어받는다
    g.seats[0].awayMs = 0; const p = g.join('p0', 0); g.go(4_000); if (g.st.dead.p0 === undefined && g.st.phase === 'play' && !g.st.fin) { expect(g.st.bot.p0).toBeUndefined(); expect(p.run.alive).toBe(true); } g.finish(); expect(g.st.phase).toBe('result'); console.info('심판 바뀜', g.st.over, starsOf(g.st), living(g.st).length);
  });
});
