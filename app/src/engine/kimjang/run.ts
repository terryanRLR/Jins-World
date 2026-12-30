// 김장독을 내 폰에서 굴리기 (분식집과 같은 길): 심판이 적은 마당(w) + 그 뒤의 누름들(taps) + 내가 막 누른 것 + 남의 폰이 바로 알려 준 것을 합쳐서 지금 모습까지 굴린다.
// 내가 누른 것은 기다리지 않고 바로 보인다. 심판의 답이 다르면 심판을 따르고, 도둑 그림만 미끄러지듯 제자리로 간다. 순수 코드.
import { packLive, unpackLive } from '../live';
import { envOf, yardNo, type KimjangAction, type KimjangView } from '../kimjang';
import { STEP, copyWorld, paceOf, runTaps, unpackTaps, unpackWorld, type Env, type Event, type Foe, type Tap, type World } from './world';
import { roadsOf } from './yard';

export interface Links { act: (a: KimjangAction) => void; send: (line: string) => void }
/** 폰끼리 바로 알리는 한 줄: 누름 번호 · 무엇 · a · b */
const UNITS = [1, 1, 1, 1];
/** 심판이 이만큼 지나도 모르는 누름은 버린다 · 이보다 옛일은 화면에 안 알린다 */
const FORGET = 8_000; const FRESH = 1_300;
const id = (a: { s: number; n: number }) => `${a.s}/${a.n}`;

export class KimjangRun {
  e: Env; w: World; /** 이 폰 주인의 번호 (구경하면 -1) */ mine: number; events: Event[] = [];
  private base: World; private known: Tap[] = []; private extra = new Map<string, Tap>(); private rest: Tap[] = []; private dirty = true; private seq = 0; private raw = ''; private race: number; private seen = new Set<string>(); private slip = new Map<number, number>(); private last = 0;
  constructor(me: string, st: KimjangView, private link: Links, T: number) {
    this.e = envOf(st); this.mine = st.participants.indexOf(me); this.race = yardNo(st); this.base = unpackWorld(this.e, st.w); this.w = copyWorld(this.base); this.last = T; this.sync(st, T); this.build(T, true);
  }
  /** 심판이 새로 적은 것 */
  sync(st: KimjangView, T: number): void {
    const raw = `${st.w}|${st.taps}`; if (raw === this.raw || yardNo(st) !== this.race) return; this.raw = raw; this.base = unpackWorld(this.e, st.w); this.known = unpackTaps(st.taps);
    const top = this.base.hands.map((h, i) => Math.max(h.n, ...this.known.filter((a) => a.s === i).map((a) => a.n))); if (this.mine >= 0) this.seq = Math.max(this.seq, top[this.mine]);
    for (const [k, a] of this.extra) if (a.n <= top[a.s] || a.ms < T - FORGET) this.extra.delete(k); this.dirty = true;
  }
  /** 남의 폰이 바로 알려 준 누름 */
  hear(seat: string, line: string, T: number): void {
    const s = this.e.seats.indexOf(seat); const v = unpackLive(line, this.race, UNITS); if (s < 0 || s === this.mine || !v) return; const [n, k, a, b] = v.p; if (n <= this.base.hands[s].n || v.t > T + 1_000) return;
    const x: Tap = { s, n, k, a, b, ms: Math.max(v.t, this.base.t * STEP) }; if (this.known.some((q) => id(q) === id(x)) || this.extra.has(id(x))) return; this.extra.set(id(x), x); this.dirty = true;
  }
  /** 내가 눌렀다 */
  press(k: number, a: number, b: number, T: number): void {
    if (this.mine < 0) return; const x: Tap = { s: this.mine, n: ++this.seq, k, a, b, ms: Math.max(0, Math.round(T)) }; this.extra.set(id(x), x); this.dirty = true;
    this.link.act({ type: 'tap', n: x.n, k, a, b, ms: x.ms }); this.link.send(packLive(this.race, { t: x.ms, p: [x.n, k, a, b] }, UNITS));
  }
  private say = (T: number, quiet: boolean) => (ev: Event) => { if (this.seen.has(ev.id)) return; this.seen.add(ev.id); if (!quiet && ev.t * STEP > T - FRESH) this.events.push(ev); };
  /** 박자 사이까지 이어서 본 도둑의 자리 (U) */
  private raws(f: Foe, T: number): number { const ms = Math.min(STEP, Math.max(0, T - this.w.t * STEP)); return this.w.end ? f.d : f.d + (paceOf(this.e, f, this.w.t + 1) * ms) / STEP; }
  private build(T: number, first = false): void {
    const was = new Map<number, number>(); if (!first) for (const f of this.w.foes) was.set(f.id, this.at(f, this.last)); const all = new Map<string, Tap>(); for (const a of this.extra.values()) all.set(id(a), a); for (const a of this.known) all.set(id(a), a);
    this.w = copyWorld(this.base); this.rest = runTaps(this.e, this.w, [...all.values()], T, this.say(T, first)); this.dirty = false;
    // 어긋난 만큼을 잠깐 남겨 두고 조금씩 없앤다
    this.slip.clear(); for (const f of this.w.foes) { const q = was.get(f.id); if (q === undefined) continue; const off = q - this.raws(f, T) + (paceOf(this.e, f, this.w.t + 1) * Math.min(200, T - this.last)) / STEP; if (Math.abs(off) > 1) this.slip.set(f.id, off); }
  }
  step(T: number): void {
    if (this.dirty) this.build(T); else if (T > this.w.t * STEP) { const was = new Map(this.w.foes.map((f) => [f.id, { d: f.d, back: f.back }])); this.rest = runTaps(this.e, this.w, this.rest, T, this.say(T, false)); for (const f of this.w.foes) { const q = was.get(f.id); /* 바둑이에게 쫓기거나 기름에 미끄러져 온 쪽으로 밀려난 것 */ if (q && q.back === f.back && (f.back ? f.d - q.d : q.d - f.d) > 250) this.slip.set(f.id, q.d - f.d + (this.slip.get(f.id) ?? 0)); } }
    const k = Math.exp(-Math.max(0, T - this.last) / 160); for (const [i, v] of this.slip) { if (Math.abs(v) < 4) this.slip.delete(i); else this.slip.set(i, v * k); } this.last = T; if (this.seen.size > 1_500) this.seen = new Set([...this.seen].slice(-600));
  }
  /** 화면에 그릴 자리 (입구에서 간 거리) */
  at(f: Foe, T: number): number { return Math.max(0, Math.min(roadsOf(this.e.k)[f.r].len, this.raws(f, T) + (this.slip.get(f.id) ?? 0))); }
}
