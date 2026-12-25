// 🛒 장보기 카트를 폰 여러 대로: 진짜 폰 대신 KartRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 남의 카트가 얼마나 어긋나 보이나 · 뚝뚝 끊기나 · 길이 막혀도 되나 · 다시 들어와도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { LIVE_UNITS, kart, kartAhead, liveOf, raceNo, type KartAction, type KartSettings, type KartState } from '../../src/engine/kart';
import { newKart, type Kart } from '../../src/engine/kart/drive';
import { KartRun, type RunView, type Seen } from '../../src/engine/kart/run';
import { placeAt, spotAt, trackOf, wrapA, clamp } from '../../src/engine/kart/track';
import { Follower, LIVE_OK, packLive, unpackLive } from '../../src/engine/live';
import { isError, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; run: KartRun; lag: number; jit: number; live: boolean; off: boolean; look: number; skill: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<KartSettings>; seed?: number }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다 */
class Party {
  now = 50_000; st: KartState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; writes = 0; dirty = false; tickAt = 0; race: number;
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))];
    this.st = this.wash(kart.init({ track: 'market', laps: 2, ...o.s }, this.ctx(), o.seed ?? 5)); this.race = raceNo(this.st); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return kart.normalize(JSON.parse(JSON.stringify(s))); } view(): RunView { return this.wash(kart.publicView(this.st)); }
  join(id: string, i: number) { const p: Phone = { id, lag: this.o.lag?.[i] ?? 60, jit: this.o.jit ?? 25, live: this.o.live ?? true, off: false, look: 13 + i, skill: 1 - i * 0.02, run: null as never }; p.run = new KartRun(id, this.view(), { act: (a) => this.toRef(p, a), send: (l) => this.toAll(p, l), fast: () => p.live, level: () => 'normal' }, this.T); this.phones = [...this.phones.filter((x) => x.id !== id), p]; return p; }
  late(p: Phone) { return p.lag + this.rnd() * p.jit + (this.rnd() < 0.03 ? 180 : 0); }
  toRef(p: Phone, a: KartAction) { if (p.off) return; this.bytes.act += JSON.stringify(a).length; this.post.push({ at: this.now + this.late(p), do: () => { const r = kart.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; if (!kart.lazy!(a)) this.publish(); } }); }
  toAll(p: Phone, l: string) { if (p.off || !p.live) return; expect(LIVE_OK.test(l)).toBe(true); const up = this.late(p); for (const x of this.phones) if (x !== p && !x.off) { this.bytes.live += l.length; this.post.push({ at: this.now + up + this.late(x), do: () => x.run.hear(p.id, l, this.T) }); } }
  publish() { this.dirty = false; this.writes++; const v = this.view(); const size = JSON.stringify(v).length; for (const x of this.phones) if (!x.off) { this.bytes.state += size; this.post.push({ at: this.now + this.late(x), do: () => { if (!x.off) x.run.sync(v, this.T); } }); } }
  hand(p: Phone) { const k = p.run.k; const t = p.run.t; if (!k) return; const s = spotAt(t, k.S + p.look); const e = wrapA(Math.atan2(s.y - k.y, s.x - k.x) - k.a); const bend = Math.abs(spotAt(t, k.S + 9).k) > 1 / 40; p.run.hands = { steer: clamp(e * 3, -1, 1) * p.skill, slide: bend && (k.dr !== 0 || Math.abs(e) > 0.2) && k.ch < 1_000 }; if (p.run.hold && this.rnd() < 0.02) p.run.use(); }
  /** ms 만큼 흐른다. 한 장면은 1/60초 */
  go(ms: number, look?: () => void) { for (let q = 0; q < ms; q += 1000 / 60) { this.now += 1000 / 60; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); } if (this.now >= this.tickAt) { this.tickAt = this.now + 500; const n = kart.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } for (const p of this.phones) if (!p.off) { this.hand(p); p.run.step(this.T); p.run.events = []; } look?.(); } return this; }
  start() { while (this.st.phase !== 'race') this.go(100); return this; }
  finish(max = 200_000) { for (let q = 0; q < max && this.st.phase === 'race'; q += 500) this.go(500); return this; }
}
/** 폰 a 에 보이는 b 와 진짜 b 가 얼마나 다른가, 한 장면에 얼마나 튀나 */
function watch(g: Party, a: string, b: string, ms: number) {
  const err: number[] = []; const side: number[] = []; const jerk: number[] = []; let was: Seen | null = null; let v0: number | null = null; const A = () => g.phones.find((x) => x.id === a)!; const B = () => g.phones.find((x) => x.id === b)!;
  g.go(ms, () => { const s = A().run.seen(g.T).find((x) => x.seat === b)!; const k = B().run.k!; err.push(Math.abs(s.S - k.S)); side.push(Math.abs(s.d - k.d)); if (was) { const v = (s.S - was.S) * 60; if (v0 !== null) jerk.push(Math.abs(v - v0)); v0 = v; } was = s; });
  const top = (l: number[], p: number) => [...l].sort((x, y) => x - y)[Math.floor(l.length * p)]; return { mid: top(err, 0.5), p95: top(err, 0.95), side: top(side, 0.95), jerk: top(jerk, 0.99), back: 0 };
}

describe('남의 카트 이어 그리기', () => {
  it('줄인 글자를 되살리고, 다른 판의 것은 버린다', () => { const t = trackOf('market'); const k = newKart(t, 123.4, -1.5) as Kart; k.v = 19; const l = packLive(77, { t: 5_000, p: liveOf(t, k) }, LIVE_UNITS); expect(unpackLive(l, 77, LIVE_UNITS)!.p[0]).toBeCloseTo(123.4, 1); expect(unpackLive(l, 78, LIVE_UNITS)).toBeNull(); expect(unpackLive({ a: 1 }, 77, LIVE_UNITS)).toBeNull(); expect(unpackLive('77.<b>', 77, LIVE_UNITS)).toBeNull(); });
  it('늦게 온 옛 소식은 안 듣고, 어긋난 것은 튀지 않게 없앤다', () => {
    const f = new Follower({ ahead: kartAhead }); f.feed({ t: 1_000, p: [10, 0, 0, 20, 0] }, 1_100); expect(f.at(1_100)[0]).toBeCloseTo(12, 5); expect(f.feed({ t: 900, p: [500, 0, 0, 20, 0] }, 1_100)).toBe(false);
    const b = f.at(1_200)[0]; f.feed({ t: 1_150, p: [15, 0, 0, 20, 0] }, 1_200); expect(f.at(1_200)[0]).toBeCloseTo(b, 5); expect(f.at(2_300)[0]).toBeCloseTo(15 + 20 * 1.15, 0); f.feed({ t: 3_000, p: [200, 0, 0, 20, 0] }, 3_000); expect(f.at(3_000)[0]).toBeCloseTo(200, 5);
  });
  it('보통 길(왕복 0.12초쯤)에서는 반 미터쯤, 느린 길(0.4초)에서도 두어 미터 안이고 튀지 않는다', () => {
    const fast = new Party(2, { lag: [50, 60] }).start().go(3_000); const a = watch(fast, 'p0', 'p1', 20_000); expect(a.mid).toBeLessThan(0.6); expect(a.p95).toBeLessThan(2); expect(a.side).toBeLessThan(1.2); expect(a.jerk).toBeLessThan(8);
    const slow = new Party(2, { lag: [200, 220], jit: 120 }).start().go(3_000); const b = watch(slow, 'p0', 'p1', 20_000); expect(b.mid).toBeLessThan(1.2); expect(b.p95).toBeLessThan(4); expect(b.jerk).toBeLessThan(9);
    console.info('빠른 길', a, '느린 길', b);
  });
  it('빠른 길이 막혀도(보안 규칙을 게시하기 전) 심판이 적는 자리로 따라간다', () => { const g = new Party(2, { live: false, lag: [60, 60] }).start().go(3_000); const a = watch(g, 'p0', 'p1', 20_000); console.info('막힌 길', a); expect(a.mid).toBeLessThan(2); expect(a.p95).toBeLessThan(6); expect(g.bytes.live).toBe(0); g.finish(); expect(Object.keys(g.st.goal)).toHaveLength(2); });
});

describe('폰 여러 대로 한 판', () => {
  it('폰마다 늦기가 달라도 끝까지 가고, 순위와 기록이 모든 폰에서 같다', () => {
    const g = new Party(5, { lag: [30, 80, 140, 260, 60], jit: 60, npcs: 2 }).start().finish(); expect(g.st.phase).toBe('result'); g.go(1_500); for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.goalMs).toBe(g.st.goal[p.id]); } expect(Object.keys(g.st.goal)).toHaveLength(7); const ms = g.st.order.map((x) => g.st.goal[x]); expect([...ms].sort((a, b) => a - b)).toEqual(ms);
  });
  it('NPC 는 심판과 폰에서 거의 같은 자리에 있다', () => { const g = new Party(2, { npcs: 3, lag: [40, 150] }).start().go(20_000); let worst = 0; g.go(5_000, () => { const [a, b] = g.phones.map((p) => p.run.seen(g.T)); for (const x of ['N0', 'N1', 'N2']) worst = Math.max(worst, Math.abs(a.find((q) => q.seat === x)!.S - b.find((q) => q.seat === x)!.S)); }); expect(worst).toBeLessThan(2.5); });
  it('달리다가 새로고침하면 가던 곳에서 잇는다', () => { const g = new Party(3).start().go(15_000); const S0 = g.phones[1].run.k!.S; g.phones[1].off = true; g.go(2_500); g.join('p1', 1); const S1 = g.phones.find((p) => p.id === 'p1')!.run.k!.S; expect(S1).toBeGreaterThan(S0 - 25); expect(S1).toBeLessThan(S0 + 30); g.finish(); expect(g.st.goal.p1).toBeDefined(); });
  it('한 폰이 꺼지면 NPC 가 몰고, 돌아오면 거기서 다시 몬다', () => {
    const g = new Party(3, { s: { laps: 3 } }).start().go(8_000); const p = g.phones[2]; p.off = true; g.go(10_000); g.seats = g.seats.map((x) => (x.id === 'p2' ? { ...x, awayMs: 10_500 } : x)); g.go(8_000); expect(g.st.proxy.p2).toBe(true); const far = g.phones[0].run.seen(g.T).find((x) => x.seat === 'p2')!.S; expect(far).toBeGreaterThan(p.run.k!.S + 80);
    p.off = false; g.seats = g.seats.map((x) => ({ ...x, awayMs: 0 })); g.go(2_500); expect(g.st.bot.p2).toBeUndefined(); expect(Math.abs(p.run.k!.S - g.phones[0].run.seen(g.T).find((x) => x.seat === 'p2')!.S)).toBeLessThan(4); expect(p.run.k!.S).toBeGreaterThan(far); g.finish(); expect(g.st.goal.p2).toBeDefined();
  });
  it('잠깐 끊긴 폰은 이어서 달리고, 남의 화면에서 엉뚱한 데로 안 간다', () => { const g = new Party(2, { s: { laps: 3 } }).start().go(6_000); const p = g.phones[1]; p.live = false; const act = g.toRef.bind(g); g.toRef = (q, a) => { if (q !== p) act(q, a); }; g.go(3_500); g.toRef = act; p.live = true; g.go(1_500); expect(Math.abs(p.run.k!.S - g.phones[0].run.seen(g.T).find((x) => x.seat === 'p1')!.S)).toBeLessThan(4); });
  it('자리 비움을 누르면 NPC 에게 맡기고 구경한다', () => { const g = new Party(2).start().go(5_000); const p = g.phones[0]; p.run.sleep(true); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, brb: true } : x)); g.go(8_000); expect(g.st.proxy.p0).toBe(true); expect(p.run.driven()).toBe(true); const k = p.run.seen(g.T).find((x) => x.seat === 'p0')!; const o = g.phones[1].run.seen(g.T).find((x) => x.seat === 'p0')!; expect(Math.abs(k.S - o.S)).toBeLessThan(2.5); });
  it('구경하는 폰도 달리는 것을 본다', () => { const g = new Party(2).start().go(3_000); const w = g.join('구경', 2); g.go(3_000); expect(w.run.k).toBeNull(); expect(Math.abs(w.run.seen(g.T).find((x) => x.seat === 'p0')!.S - g.phones[0].run.k!.S)).toBeLessThan(3); });
  it.each(['river', 'night', 'snow'])('새 길 %s 도 여러 폰이 끝까지 달리고 기록이 같다', (track) => { const g = new Party(4, { lag: [40, 90, 160, 60], jit: 40, npcs: 2, s: { track } }).start().finish(); expect(g.st.phase).toBe('result'); g.go(1_500); for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.goalMs).toBe(g.st.goal[p.id]); } expect(Object.keys(g.st.goal)).toHaveLength(6); });
  it.each(['slow', 'fast', 'turbo'] as const)('빠르기 %s 로도 남의 카트가 튀지 않고 기록이 같다', (speed) => { const g = new Party(3, { lag: [50, 70, 120], npcs: 2, s: { speed, laps: 3, track: 'night' } }).start().go(3_000); const a = watch(g, 'p0', 'p1', 12_000); console.info(speed, a); expect(a.mid).toBeLessThan(1); expect(a.p95).toBeLessThan(3.5); g.finish().go(1_500); for (const p of g.phones) { expect(p.run.st.order).toEqual(g.st.order); expect(p.run.goalMs).toBe(g.st.goal[p.id]); } expect(Object.keys(g.st.goal)).toHaveLength(5); });
  it('굴린 수박이 다른 폰의 카트에 맞고, 굴린 폰에 명중이 뜬다. 우산이 있으면 막는다', () => {
    for (const shield of [false, true]) { const g = new Party(2, { lag: [60, 80], s: { laps: 3 } }).start().go(6_000); const [a, b] = g.phones; const put = (p: Phone, S: number) => { Object.assign(p.run.k!, newKart(p.run.t, S, 0)); p.run.k!.v = 19; }; put(a, 20); put(b, 34); g.go(400); const ev: string[] = []; const step = (p: Phone) => { const f = p.run.step.bind(p.run); p.run.step = (T) => { f(T); ev.push(...p.run.events.map((e) => p.id + e)); }; }; step(a); step(b); g.hand = (p) => { p.run.hands = { steer: 0, slide: false }; p.run.k!.d = 0; const q = placeAt(p.run.t, p.run.k!.S, 0); p.run.k!.x = q.x; p.run.k!.y = q.y; }; if (shield) b.run.k!.sh = 9_000; a.run.hold = 'melon'; a.run.left = 1; a.run.use(); let warn = false; g.go(2_500, () => { warn ||= b.run.danger(g.T) !== null; });
      expect(warn).toBe(true); expect(ev).toContain(shield ? 'p1block' : 'p1bonk'); expect(ev.includes('p0zap')).toBe(!shield); expect(g.st.oils.filter((o) => o.k)).toEqual([]); }
  });
  it('양파를 썰면 앞선 폰에 눈물이 난다', () => { const g = new Party(3, { lag: [50, 70, 90], s: { laps: 3 } }).start().go(9_000); const order = g.phones[0].run.rank(g.T); const last = g.phones.find((p) => p.id === order[2])!; last.run.hold = 'onion'; last.run.left = 1; last.run.use(); g.go(500); for (const p of g.phones) expect(p.run.cryTo > g.T).toBe(p !== last); g.go(3_500); for (const p of g.phones) expect(p.run.cryTo > g.T).toBe(false); });
  it('고추는 세 번 쓴다', () => { const g = new Party(1, { s: { laps: 3 } }).start().go(3_000); const r = g.phones[0].run; g.hand = () => {}; r.hold = 'chili'; r.left = 3; for (let i = 0; i < 3; i++) { expect(r.hold).toBe('chili'); r.use(); expect(r.k!.bk).toBe(1); g.go(300); } expect(r.hold).toBeNull(); });
  it('여덟이 한 판을 해도 받는 양이 작다 (한 달 10기가의 천분의 일쯤)', () => {
    const g = new Party(8, { lag: [40, 60, 80, 50, 70, 90, 45, 65], s: { laps: 3 } }).start(); const T0 = g.now; g.finish(); const sec = (g.now - T0) / 1000; const live = g.bytes.live / sec; const lines = live / 30;
    // 한 줄마다 Firebase 가 덧붙이는 주소와 껍데기를 110바이트로 잡는다
    const mb = ((g.bytes.live + (g.bytes.live / 30) * 110 + g.bytes.state + g.writes * 8 * 110) / 1e6); console.info(`${sec.toFixed(0)}초, 1초에 ${lines.toFixed(0)}줄, 한 판 ${mb.toFixed(1)}MB, 상태 ${g.writes}번`); expect(mb).toBeLessThan(15);
  });
});
