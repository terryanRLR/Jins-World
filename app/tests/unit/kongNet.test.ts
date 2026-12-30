// 🌱 콩알총 대소동을 폰 여러 대로: 진짜 폰 대신 KongRun 여러 개와 심판 하나를 늦고 들쭉날쭉한 길로 잇는다.
// 보는 것: 폰마다 같은 때 같은 먹깨비를 같은 자리에서 보나 · 내 자리가 안 튀나 · 빠른 길이 막히거나 심판이 바뀌거나 폰이 꺼졌다 와도 되나 · 얼마나 보내나.
import { describe, expect, it } from 'vitest';
import { kong, picking, playNo, type KongAction, type KongSettings, type KongState, type KongView } from '../../src/engine/kong';
import { steer } from '../../src/engine/kong/bot';
import { KongRun, SLICE } from '../../src/engine/kong/run';
import { sift } from '../../src/engine/kong/world';
import { LIVE_OK } from '../../src/engine/live';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
interface Phone { id: string; run: KongRun | null; no: number; lag: number; live: boolean; off: boolean; /** 화면이 꺼져 있다 (소식은 온다) */ dark: boolean; was: [number, number] | null; jump: number; /** 쓰러지거나 일어난 때 */ fell: number; down: boolean; took: string; swaps: number }
interface Opt { lag?: number[]; jit?: number; live?: boolean; npcs?: number; s?: Partial<KongSettings>; seed?: number }

/** 심판 하나와 폰 여럿. 시계는 하나고, 소식은 저마다 늦게 간다. 폰 주인은 NPC 의 머리를 빌려 제 화면만 보고 걷는다 */
class Party {
  now = 50_000; st: KongState; seats: SeatInfo[]; phones: Phone[] = []; post: { at: number; do: () => void }[] = []; rnd: () => number; bytes = { live: 0, state: 0, act: 0 }; tickAt = 0; dirty = false; dead = false; queue: (() => void)[] = []; lv: Record<string, NpcLevel> = {};
  constructor(n: number, public o: Opt = {}) {
    let q = (o.seed ?? 5) * 7919 + 1; this.rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; const ids = Array.from({ length: n }, (_, i) => `p${i}`); this.seats = [...ids.map((x) => seat(x)), ...Array.from({ length: o.npcs ?? 0 }, (_, i) => seat(`N${i}`, { isNpc: true, npcLevel: 'normal' }))]; for (const x of this.seats) if (x.isNpc) this.lv[x.id] = 'normal';
    this.st = this.wash(kong.init({ taste: 'mild', ...o.s }, this.ctx(), o.seed ?? 5)); ids.forEach((id, i) => this.join(id, i));
  }
  ctx() { return { now: this.now, seats: this.seats }; } get T() { return this.now - this.st.goAt; }
  wash(s: unknown) { return kong.normalize(JSON.parse(JSON.stringify(s))); }
  late(p: Phone) { return p.lag * (1 + (this.o.jit ?? 0.5) * (this.rnd() * 2 - 0.6)) + (this.rnd() < 0.03 ? p.lag * 2 : 0); }
  mail(p: Phone, f: () => void) { this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (!p.off) f(); } }); }
  join(id: string, i: number) { const p: Phone = { id, lag: this.o.lag?.[i] ?? 60, live: this.o.live ?? true, off: false, dark: false, run: null, no: -1, was: null, jump: 0, fell: -1e9, down: false, took: '', swaps: 0 }; this.phones = [...this.phones.filter((x) => x.id !== id), p]; this.see(p, this.wash(kong.publicView(this.st))); return p; }
  see(p: Phone, v: KongView) {
    const no = playNo(v); if ((v.phase === 'ready' || v.phase === 'play' || v.phase === 'result') && p.no !== no) { p.no = no; p.was = null; p.swaps += p.run?.swaps ?? 0; p.run = new KongRun(p.id, v, this.lv, { act: (a) => this.toRef(p, a), send: (l) => { expect(LIVE_OK.test(l), l).toBe(true); if (!p.live || p.off) return; this.bytes.live += l.length; for (const x of this.phones) if (x !== p && x.live) this.mail(p, () => this.mail(x, () => x.run?.hear(p.id, l))); } }, this.now - v.goAt); } else p.run?.sync(v, this.now - v.goAt);
  }
  toRef(p: Phone, a: KongAction) { if (p.off) return; this.bytes.act += JSON.stringify(a).length; const job = () => { const r = kong.apply(this.st, p.id, a, this.ctx()); if (isError(r)) throw new Error(r.error); this.st = this.wash(r); this.dirty = true; }; this.post.push({ at: this.now + Math.max(5, this.late(p)), do: () => { if (this.dead) this.queue.push(job); else job(); } }); }
  publish() { this.dirty = false; const v = JSON.stringify(kong.publicView(this.st)); this.bytes.state += v.length; for (const p of this.phones) this.mail(p, () => this.see(p, this.wash(JSON.parse(v)))); }
  revive() { this.dead = false; const l = this.queue; this.queue = []; for (const f of l) f(); }
  go(ms: number, look?: () => void, until?: () => boolean) {
    for (let q = 0; q < ms; q += 1000 / 30) {
      this.now += 1000 / 30; const due = this.post.filter((x) => x.at <= this.now); if (due.length) { this.post = this.post.filter((x) => x.at > this.now); for (const x of due.sort((a, b) => a.at - b.at)) x.do(); }
      if (this.now >= this.tickAt) { this.tickAt = this.now + 500; if (!this.dead) { const n = kong.tick(this.st, this.ctx()); if (n) { this.st = this.wash(n); this.publish(); } else if (this.dirty) this.publish(); } }
      if (this.st.phase === 'pick') for (const p of this.phones) { const l = picking(this.st, p.id); const n = this.st.took[p.id] ?? 0; const k = `${this.st.round}/${n}`; if (l.length && !p.off && p.took !== k) { p.took = k; this.toRef(p, { type: 'pick', n, c: l[0] }); } }
      for (const p of this.phones) if (!p.off && !p.dark && p.run) this.play(p, p.run); look?.(); if (until?.()) return;
    }
  }
  play(p: Phone, R: KongRun) {
    const T = this.T; if (T < 0 || this.st.phase !== 'play') { p.was = null; return; } if (R.mine >= 0 && !R.waiting && R.w.t % 5 === 0) { sift(R.w); const d = steer(R.p, R.w, R.mine); R.want = d < 0 ? -1 : d >> 1; } R.step(T); R.events = [];
    // 내 자리가 한 장면에 걸음보다 멀리 튀나. 쓰러졌는지를 심판과 다르게 본 때는 미끄러져 돌아가므로 뺀다
    if (R.mine >= 0 && !R.waiting) { const down = R.w.down[R.mine] > 0; if (down !== p.down) { p.down = down; p.fell = T; } const at = R.spot(R.mine, R.part(T)); if (p.was && !down && T - p.fell > 1_500) p.jump = Math.max(p.jump, Math.hypot(at[0] - p.was[0], at[1] - p.was[1])); p.was = at; }
  }
}
const at = (a: number[], q: number): number => { const l = [...a].sort((x, y) => x - y); return l[Math.floor((l.length - 1) * q)] ?? 0; };
/** 폰끼리 같은 박자에 견준다: 내 둘레의 먹깨비가 남의 폰에서도 살아 있나 · 자리가 얼마나 다른가 (칸) */
function agree(o: Opt, n = 3, ms = 100_000) {
  const g = new Party(n, o); const foe: number[] = []; let miss = 0; let all = 0; let hp = 0; let k = 0; let pairs = 0;
  g.go(ms, () => {
    if (g.st.phase !== 'play' || g.T < 3_000 || k++ % 8) return; const l = g.phones.filter((p) => p.run && !p.run.waiting && p.no === g.phones[0].no).map((p) => p.run!);
    for (const A of l) for (const B of l) { if (A === B || A.w.t !== B.w.t) continue; const i = A.mine; const m = new Map<number, number>(); for (let j = 0; j < B.w.ne; j++) m.set(B.w.eid[j], j); pairs++; if (A.w.hp[i] !== B.w.hp[i]) hp++; for (let j = 0; j < A.w.ne; j++) { if (Math.abs(A.w.ex[j] - A.w.px[i]) > 6_000 || Math.abs(A.w.ey[j] - A.w.py[i]) > 10_000) continue; all++; const q = m.get(A.w.eid[j]); if (q === undefined || A.w.ek[j] !== B.w.ek[q]) { miss++; continue; } foe.push(Math.hypot(A.w.ex[j] - B.w.ex[q], A.w.ey[j] - B.w.ey[q]) / 1000); } }
  });
  return { g, mid: at(foe, 0.5), p95: at(foe, 0.95), miss: miss / all, hp: hp / pairs, jump: Math.max(...g.phones.map((p) => p.jump)) / 1000 };
}
const tell = (name: string, r: ReturnType<typeof agree>) => console.log(name, `자리 ${r.mid.toFixed(2)} · ${r.p95.toFixed(2)}칸, 한쪽에만 있음 ${(r.miss * 100).toFixed(1)}%, 하트 다름 ${(r.hp * 100).toFixed(1)}%, 내 튐 ${r.jump.toFixed(2)}칸`, JSON.stringify(r.g.bytes));

describe('폰 여러 대', () => {
  it('보통 인터넷이면 거의 같은 싸움을 본다', () => { const r = agree({ lag: [40, 70, 100], npcs: 1 }); tell('보통', r); expect(r.g.st.past.length).toBeGreaterThan(0); expect(r.mid).toBeLessThan(0.1); expect(r.p95).toBeLessThan(0.7); expect(r.miss).toBeLessThan(0.05); expect(r.hp).toBeLessThan(0.05); /* 얼음판과 구름에서는 걸음이 빨라서 그만큼 더 */ expect(r.jump).toBeLessThan(0.75); expect(r.g.phones[0].swaps + r.g.phones[0].run!.swaps).toBeGreaterThan(5); }, 60_000);
  it('느리고 들쭉날쭉해도 할 만하고, 내 자리는 안 튄다', () => { const r = agree({ lag: [80, 250, 400], jit: 0.9, npcs: 1, seed: 8 }); tell('느림', r); expect(r.mid).toBeLessThan(0.25); expect(r.miss).toBeLessThan(0.15); expect(r.hp).toBeLessThan(0.12); expect(r.jump).toBeLessThan(0.75); }, 60_000);
  it('빠른 길이 막혀도 심판이 적는 것만으로 된다', () => { const r = agree({ lag: [60, 90, 120], live: false, npcs: 1, seed: 4 }); tell('막힘', r); expect(r.g.bytes.live).toBe(0); expect(r.mid).toBeLessThan(0.2); expect(r.miss).toBeLessThan(0.12); expect(r.jump).toBeLessThan(0.75); }, 60_000);
  it('심판과 모든 폰이 굳힌 들판은 끝까지 똑같다', () => {
    const g = new Party(3, { lag: [50, 120, 200], npcs: 2, seed: 12 }); g.go(120_000, undefined, () => g.st.round === 2 && g.st.phase === 'play' && g.st.t > 500); expect(g.st.t).toBeGreaterThan(500); const base = g.phones.map((p) => (p.run as unknown as { base: { t: number; kills: number; ids: number } }).base); for (const b of base) { expect(b).not.toBeNull(); expect(g.st.t - b.t).toBeLessThan(40); }
    // 같은 박자까지 온 폰끼리는 글자 하나도 안 다르다
    const same = new Map<number, string>(); let n = 0; g.go(8_000, () => { for (const p of g.phones) { const b = (p.run as unknown as { base: Parameters<typeof JSON.stringify>[0] & { t: number; ne: number; ex: Int32Array; eh: Int32Array; px: Int32Array; hp: Int32Array } }).base; if (!b) continue; const s = [b.ne, [...b.ex.slice(0, b.ne)].join(), [...b.eh.slice(0, b.ne)].join(), [...b.px].join(), [...b.hp].join()].join('|'); const o = same.get(b.t); if (o === undefined) same.set(b.t, s); else { expect(s).toBe(o); n++; } } }); expect(n).toBeGreaterThan(100);
  }, 60_000);
  it('심판 폰이 꺼졌다가 바뀌어도 이어지고, 꺼졌던 폰은 돌아와서 이어받는다', () => {
    const g = new Party(3, { lag: [50, 80, 120], npcs: 1, seed: 6 }); g.go(60_000, undefined, () => g.st.phase === 'play' && g.st.t > 240); const kills = g.phones[1].run!.w.kills; g.dead = true; g.phones[0].off = true; g.go(6_500); const [, b] = g.phones; expect(b.run!.w.kills).toBeGreaterThan(kills); const seen = b.run!.w.kills; g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, awayMs: 12_000 } : x)); g.revive(); g.go(3_000); expect(g.st.keys.p0.endsWith('*')).toBe(true); expect(Math.abs(b.run!.w.kills - seen)).toBeLessThan(120);
    // 걸었던 글자가 안 없어졌다: 살아 있던 폰은 유령이 되지 않는다
    expect((g.st.keys.p1.match(/-/g) ?? []).length).toBe(0); g.seats = g.seats.map((x) => ({ ...x, awayMs: 0 })); const back = g.join('p0', 0); g.go(5_000); expect(back.run!.waiting).toBe(false); expect(g.st.keys.p0.endsWith('*')).toBe(false); const [x, y] = [back.run!.w.px[back.run!.mine], back.run!.w.py[back.run!.mine]]; const o = b.run!; const i = g.st.participants.indexOf('p0'); expect(Math.hypot(o.w.px[i] - x, o.w.py[i] - y)).toBeLessThan(2_500); g.go(60_000, undefined, () => g.st.round === 2 || g.st.phase === 'result'); expect(g.st.past.length).toBe(1);
  }, 60_000);
  it('화면을 잠깐 껐다 켜도 멈추지 않고 따라잡는다. 한 장면에 다시 굴리는 양은 정해져 있다', () => {
    const g = new Party(2, { lag: [50, 80], npcs: 1, seed: 3 }); g.go(60_000, undefined, () => g.st.phase === 'play' && g.st.t > 200); const p = g.phones[0]; p.dark = true; g.go(6_000); p.dark = false; g.go(1_500); expect(Math.abs(p.run!.w.t - g.T / 50)).toBeLessThan(3); let most = 0; let was = p.run!.redo; g.go(8_000, () => { most = Math.max(most, p.run!.redo - was); was = p.run!.redo; }); expect(most).toBeLessThanOrEqual(SLICE); expect((g.st.keys.p0.slice(-20).match(/-/g) ?? []).length).toBe(0);
  }, 60_000);
  it('🚽 를 누르면 NPC 가 맡고, 돌아오면 그 자리에서 이어받는다', () => { const g = new Party(2, { npcs: 1, seed: 7 }); g.go(60_000, undefined, () => g.st.phase === 'play' && g.st.t > 100); const R = g.phones[0].run!; R.sleep(true); g.seats = g.seats.map((x) => (x.id === 'p0' ? { ...x, brb: true } : x)); g.go(6_000); expect(g.st.keys.p0.endsWith('*')).toBe(true); R.sleep(false); g.seats = g.seats.map((x) => ({ ...x, brb: false })); g.phones[0].was = null; g.phones[0].jump = 0; g.go(3_000); expect(g.st.keys.p0.endsWith('*')).toBe(false); expect(g.phones[0].jump).toBeLessThan(700); }, 60_000);
  it('여덟이 해도 폰 하나가 받는 양이 작다', () => { const g = new Party(8, { seed: 2 }); g.go(110_000); const mb = (g.bytes.state + (g.bytes.live / 8) * 7) / 1e6; console.log('여덟', mb.toFixed(2), 'MB', JSON.stringify(g.bytes), `물결 ${g.st.past.length}`); expect(g.st.past.length).toBeGreaterThan(1); expect(mb).toBeLessThan(0.9); }, 60_000);
});
