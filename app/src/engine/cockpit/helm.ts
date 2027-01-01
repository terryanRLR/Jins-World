// 폰 한 대의 조종대: 내가 누른 것을 기다리지 않고 바로 보여 주고, 다 누른 것만 심판에게 보낸다. 화면(ui/CockpitGame.tsx)과 시험이 같이 쓴다.
//   톡 · 고르기  누르는 순간 보낸다          여러 번  손을 떼고 SETTLE 뒤에 「몇 번」 하나만 보낸다
//   꾹          HOLD 만큼 누르고 있으면       구멍     PLUG 만큼 막고 있으면 (떼었다 막아도 이어진다)        참새  앉은 칸마다 PECK 번
import type { CockpitAction, CockpitView, Knob } from '../cockpit';
import { readDeck } from '../cockpit';
import { GEAR, keeps } from './gear';
import { pickN, spotAt } from './sea';

export const SETTLE = 620; export const HOLD = 1_100; export const PLUG = 3_000; export const PECK = 2;
/** 내가 누른 값을 심판이 알려 줄 때까지 이만큼은 내 것을 보인다 */
const TRUST = 2_000;
export type Hit = { k: 'knob'; c: number; seg: number } | { k: 'hole' } | { k: 'heave' } | { k: 'call' };
/** 화면이 소리와 그림으로 알릴 것. hit 는 누가 시킨 것을 맞혔다 (심판의 답보다 먼저) */
export type HelmEvent = { k: 'tap' | 'set' | 'held' | 'early' | 'peck' | 'shoo' | 'sent'; c: number; hit: boolean } | { k: 'beat'; c: number; n: number; hit: boolean } | { k: 'plug' | 'heave' | 'call'; hit: boolean };

export class Helm {
  events: HelmEvent[] = []; /** 구멍을 막은 시간 */ plug = 0; /** 내가 영차를 누른 때 */ heaveAt = -1e9; private own = new Map<number, { v: number; till: number }>(); private beats = new Map<number, { n: number; at: number }>(); private hands = new Map<number, { k: 'hold'; c: number; from: number; sent: boolean } | { k: 'hole' }>(); private pecks = new Map<number, number>(); private evAt = -1; private fixed = -1; private last = 0;
  constructor(readonly me: string, public st: CockpitView, private act: (a: CockpitAction) => void) { this.turn(); }
  private turn(): void { const at = this.st.ev?.at ?? -1; if (at !== this.evAt) { this.evAt = at; this.plug = 0; this.heaveAt = -1e9; this.pecks.clear(); this.birds = this.perch(); } }
  sync(st: CockpitView, T: number): void { this.st = st; this.turn(); const l = readDeck(st.decks[this.me]); for (const [c, o] of [...this.own]) { const k = l.find((x) => x.c === c); if (!k || k.v === o.v || T > o.till) this.own.delete(c); } }
  get mine(): number { return this.st.participants.indexOf(this.me); }
  deck(): Knob[] { return readDeck(this.st.decks[this.me]).map((k) => ({ c: k.c, v: this.own.get(k.c)?.v ?? k.v })); }
  /** 지금까지 두드린 수 */ beatOf(c: number): number { return this.beats.get(c)?.n ?? 0; }
  /** 꾹 누른 만큼 0 ~ 1 */ holdOf(c: number, T: number): number { for (const h of this.hands.values()) if (h.k === 'hold' && h.c === c) return Math.min(1, (T - h.from) / HOLD); return 0; }
  /** 참새가 앉은 단추들 (단추 번호) */ birds: number[] = [];
  private perch(): number[] { const e = this.st.ev; if (e?.k !== 'bird' || !e.who.includes(this.me)) return []; const l = readDeck(this.st.decks[this.me]); return pickN(this.st.seed + this.st.evNo * 31 + this.mine * 7, l.length, Math.max(1, Math.min(4, l.length - 1))).map((i) => l[i].c); }
  /** 이 단추에 참새가 있나 */ perched(c: number): boolean { return this.st.ev?.k === 'bird' && this.birds.includes(c) && (this.pecks.get(c) ?? 0) < PECK; }
  /** 내 배에 난 구멍의 자리 (그림판의 0 ~ 1). 없으면 null */
  hole(): [number, number] | null { const e = this.st.ev; return e?.k === 'hole' && e.who.includes(this.me) && e.ok[this.me] === undefined && this.fixed !== this.st.evNo ? spotAt(this.st.seed + this.st.evNo * 53 + this.mine * 11) : null; }
  plugging(): boolean { return [...this.hands.values()].some((h) => h.k === 'hole'); }
  private wanted(c: number, v: number): boolean { return Object.values(this.st.ords).some((o) => o.c === c && o.v === v); }
  private send(c: number, v: number, T: number): boolean { const hit = this.wanted(c, v); this.act({ type: 'do', c, v, ms: Math.round(T) }); return hit; }

  down(id: number, h: Hit, T: number): void {
    if (this.mine < 0 || this.st.phase !== 'play' || T < 0) return;
    if (h.k === 'heave') { if (this.st.ev?.k !== 'heave' || T < this.st.ev.at + 300 || T - this.heaveAt < 500) return; this.heaveAt = T; this.act({ type: 'heave', ms: Math.round(T) }); this.events.push({ k: 'heave', hit: true }); return; }
    if (h.k === 'hole') { if (this.hole()) this.hands.set(id, { k: 'hole' }); return; }
    if (h.k === 'call') { if (this.st.ords[this.me] && this.st.ords[this.me].sh === undefined && (this.st.horns[this.me] ?? 0) > 0) { this.act({ type: 'call' }); this.events.push({ k: 'call', hit: true }); } return; }
    if (this.st.ev?.k === 'heave') return; const { c, seg } = h; const g = GEAR[c]; if (!g) return;
    if (this.perched(c)) { const n = (this.pecks.get(c) ?? 0) + 1; this.pecks.set(c, n); this.events.push({ k: n < PECK ? 'peck' : 'shoo', c, hit: false }); if (this.birds.every((x) => (this.pecks.get(x) ?? 0) >= PECK) && this.fixed !== this.st.evNo) { this.fixed = this.st.evNo; this.act({ type: 'fix', n: this.st.evNo }); } return; }
    if (keeps(g)) { const now = this.deck().find((k) => k.c === c)?.v; if (now === undefined || now === seg || seg < 0 || seg >= g.opts!.length) return; const hit = this.send(c, seg, T); this.own.set(c, { v: seg, till: T + TRUST }); this.events.push({ k: 'set', c, hit }); }
    else if (g.k === 'tap') this.events.push({ k: 'tap', c, hit: this.send(c, 1, T) });
    else if (g.k === 'beat') { const n = Math.min(9, this.beatOf(c) + 1); this.beats.set(c, { n, at: T }); this.events.push({ k: 'beat', c, n, hit: false }); }
    else this.hands.set(id, { k: 'hold', c, from: T, sent: false });
  }
  up(id: number, T: number): void { const h = this.hands.get(id); this.hands.delete(id); if (h?.k === 'hold' && !h.sent && T - h.from > 60) this.events.push({ k: 'early', c: h.c, hit: false }); }
  /** 매 장면 */
  step(T: number): void {
    const dt = Math.max(0, Math.min(200, T - this.last)); this.last = T; if (this.st.phase !== 'play') { this.hands.clear(); this.beats.clear(); return; }
    for (const [c, b] of [...this.beats]) if (T - b.at >= SETTLE) { this.beats.delete(c); this.events.push({ k: 'sent', c, hit: this.send(c, b.n, b.at) }); }
    for (const h of this.hands.values()) if (h.k === 'hold' && !h.sent && T - h.from >= HOLD) { h.sent = true; this.events.push({ k: 'held', c: h.c, hit: this.send(h.c, 1, T) }); }
    if (this.hole()) { if (this.plugging()) this.plug += dt; if (this.plug >= PLUG) { this.fixed = this.st.evNo; this.act({ type: 'fix', n: this.st.evNo }); this.events.push({ k: 'plug', hit: true }); } }
  }
}
