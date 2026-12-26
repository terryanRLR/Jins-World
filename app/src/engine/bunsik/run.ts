// 분식집을 내 폰에서 굴리기: 심판이 적은 부엌(w) + 그 뒤의 누름들(taps) + 내가 막 누른 것 + 남의 폰이 바로 알려 준 것을 합쳐서 지금 모습까지 굴린다.
// 내가 누른 것은 기다리지 않고 바로 움직인다. 심판의 답이 다르면 부엌은 심판을 따르고, 사람 그림만 미끄러지듯 제자리로 간다. 순수 코드.
import { packLive, unpackLive } from '../live';
import { dayNo, envOf, type BunsikAction, type BunsikView } from '../bunsik';
import { copyWorld, placeOf, planFor, runTaps, unpackTaps, unpackWorld, type Env, type Event, type Tap, type World } from './world';
import type { Plan } from './kitchen';

export interface Links { act: (a: BunsikAction) => void; send: (line: string) => void }
/** 폰끼리 바로 알리는 한 줄: 누름 번호 · 자리 번호(-1 마루 · -2 고양이) · 마루의 x · y */
const UNITS = [1, 1, 10, 10];
/** 심판이 이만큼 지나도 모르는 누름은 버린다 */
const FORGET = 8_000; const FRESH = 1_300;
const id = (a: { s: number; n: number }) => `${a.s}/${a.n}`;

export class BunsikRun {
  e: Env; p: Plan; w: World; /** 이 폰 주인의 부엌 번호 (구경하면 -1) */ mine: number; events: Event[] = [];
  private base: World; private known: Tap[] = []; private extra = new Map<string, Tap>(); private rest: Tap[] = []; private dirty = true; private seq = 0; private raw = ''; private race: number; private seen = new Set<string>(); private drift: { x: number; y: number }[]; private last = 0;
  constructor(me: string, st: BunsikView, private link: Links, T: number) {
    this.e = envOf(st); this.p = planFor(this.e); this.mine = st.participants.indexOf(me); this.race = dayNo(st); this.base = unpackWorld(this.e, st.w); this.w = copyWorld(this.base); this.drift = this.e.seats.map(() => ({ x: 0, y: 0 })); this.last = T; this.sync(st, T); this.build(T, true);
  }
  /** 심판이 새로 적은 것 */
  sync(st: BunsikView, T: number): void {
    const raw = `${st.w}|${st.taps}`; if (raw === this.raw || dayNo(st) !== this.race) return; this.raw = raw; this.base = unpackWorld(this.e, st.w); this.known = unpackTaps(st.taps);
    const top = this.base.cooks.map((c, i) => Math.max(c.n, ...this.known.filter((a) => a.s === i).map((a) => a.n))); if (this.mine >= 0) this.seq = Math.max(this.seq, top[this.mine]);
    for (const [k, a] of this.extra) if (a.n <= top[a.s] || a.ms < T - FORGET) this.extra.delete(k); this.dirty = true;
  }
  /** 남의 폰이 바로 알려 준 누름 */
  hear(seat: string, line: string, T: number): void {
    const s = this.e.seats.indexOf(seat); const v = unpackLive(line, this.race, UNITS); if (s < 0 || s === this.mine || !v) return; const [n, at, x, y] = v.p; const to = at === -2 ? 'cat' : at === -1 ? `@${Math.round(x * 10)}_${Math.round(y * 10)}` : this.p.list[at]?.id; if (!to || n <= this.base.cooks[s].n || v.t > T + 1_000) return;
    const a: Tap = { s, n, to, ms: Math.max(v.t, this.base.t) }; if (this.known.some((k) => id(k) === id(a)) || this.extra.has(id(a))) return; this.extra.set(id(a), a); this.dirty = true;
  }
  /** 내가 눌렀다 */
  press(to: string, T: number): void {
    if (this.mine < 0) return; const a: Tap = { s: this.mine, n: ++this.seq, to, ms: Math.round(T) }; this.extra.set(id(a), a); this.dirty = true; this.link.act({ type: 'tap', n: a.n, to, ms: a.ms });
    const [x, y] = to[0] === '@' ? to.slice(1).split('_').map((v) => Number(v) / 10) : [0, 0]; this.link.send(packLive(this.race, { t: a.ms, p: [a.n, to === 'cat' ? -2 : to[0] === '@' ? -1 : this.p.list.findIndex((s) => s.id === to), x, y] }, UNITS));
  }
  private say = (T: number, quiet: boolean) => (ev: Event) => { const k = `${ev.k}${'s' in ev ? ev.s : ''}${'to' in ev ? ev.to : ''}@${Math.round(ev.t / 400)}`; if (this.seen.has(k) || this.seen.has(k.replace(/@.*/, `@${Math.round(ev.t / 400) - 1}`))) return; this.seen.add(k); if (!quiet && ev.t > T - FRESH) this.events.push(ev); };
  private build(T: number, first = false): void {
    const was = first ? [] : this.e.seats.map((_, i) => this.spot(i, this.last)); const all = new Map<string, Tap>(); for (const a of this.extra.values()) all.set(id(a), a); for (const a of this.known) all.set(id(a), a);
    this.w = copyWorld(this.base); this.rest = runTaps(this.e, this.w, [...all.values()], T, this.say(T, first)); this.dirty = false;
    // 어긋난 만큼을 잠깐 남겨 두고 조금씩 없앤다
    was.forEach((q, i) => { const now = placeOf(this.p, this.w, i, this.last); const x = q.x - now.x; const y = q.y - now.y; this.drift[i] = Math.hypot(x, y) > 5 ? { x: 0, y: 0 } : { x, y }; });
  }
  step(T: number): void {
    if (this.dirty) this.build(T); else if (T > this.w.t) this.rest = runTaps(this.e, this.w, this.rest, T, this.say(T, false)); const k = Math.exp(-Math.max(0, T - this.last) / 150); for (const d of this.drift) { d.x *= k; d.y *= k; } this.last = T; if (this.seen.size > 900) this.seen = new Set([...this.seen].slice(-300));
  }
  /** 화면에 그릴 자리 */
  spot(i: number, T: number): { x: number; y: number; go: boolean } { const q = placeOf(this.p, this.w, i, T); const d = this.drift[i]; return { x: q.x + d.x, y: q.y + d.y, go: q.go || Math.hypot(d.x, d.y) > 0.08 }; }
}
