// 한 폰이 경주를 굴리는 일: 내 카트는 바로 움직이고, 남의 카트는 소식을 받아 이어 그리고, NPC 는 심판이 적은 자리에서 스스로 이어 간다.
// 화면도 네트워크도 모른다 (보내기는 넘겨받은 함수로). 그래서 폰 여러 대를 흉내 내 시험할 수 있다 (tests/unit/kartNet.test.ts).
import { Follower, packLive, unpackLive } from '../live';
import { LIVE_UNITS, farOf, flagsOf, goalOf, kartAhead, liveOf, raceNo, rankOf, rateOf, type KartAction, type KartState } from '../kart';
import { BOX_AT, BOX_R, ONION_MS, drawItem, hitOil, oilS, rollD, stepBots, unpackBot, usesOf, type BotSeat, type Item, type Oil } from './bot';
import { CHILI_MS, DT, SODA_MS, UMBRELLA_MS, boost, gridSpot, isSpinning, newKart, stepKart, strike, takeOff, yieldTo, type Hands, type Kart, type KartEvent } from './drive';
import { clamp, onLap, placeAt, spotAt, trackOf, wrapA, type Track } from './track';
import type { NpcLevel } from '../types';

export type RunView = Omit<KartState, 'rng'>;
export type RunEvent = KartEvent | 'box' | 'soda' | 'chili' | 'open' | 'fly' | 'drop' | 'roll' | 'chop' | 'spin' | 'bonk' | 'block' | 'cry' | 'zap' | 'lap' | 'last' | 'goal' | 'back';
/** 화면에 그릴 카트 하나 */
export interface Seen { seat: string; S: number; d: number; x: number; y: number; a: number; v: number; slide: number; boost: boolean; hot: boolean; spin: boolean; safe: boolean; shield: boolean; fly: boolean; air: boolean }
export interface RunOut {
  /** 심판에게 (느린 길) */
  act: (a: KartAction) => void;
  /** 다른 폰들에게 바로 (빠른 길). 막힌 길이면 받는 쪽이 버린다. fast 가 false 인 동안은 심판에게 더 자주 알린다 */
  send: (line: string) => void;
  fast: () => boolean;
  level: (seat: string) => NpcLevel;
}
/** 빠른 길로 보내는 틈 · 심판에게 알리는 틈 (빠른 길이 있을 때 · 없을 때) */
export const SEND_MS = 120; export const TELL_MS = 1_000; export const SLOW_MS = 400;
/** 이만큼 넘게 멈췄던 폰(전화 · 화면 끔)은 그동안을 굴리지 않고 건너뛴다 */
const LOST_MS = 1_500;

/** 길을 따라가는 손 (들어온 뒤에 저절로 달리기) */
export function autoHands(t: Track, k: Kart, d = 0): Hands { const p = placeAt(t, k.S + 8 + k.v * 0.45, d); return { steer: clamp(wrapA(Math.atan2(p.y - k.y, p.x - k.x) - k.a) * 3, -1, 1), slide: false }; }

export class KartRun {
  st: RunView; readonly t: Track; race: number; /** 경주의 빠르기 */ readonly rate: number;
  /** 내 카트 (구경하는 폰이면 null) */
  k: Kart | null = null;
  hands: Hands = { steer: 0, slide: false };
  hold: Item | null = null;
  /** 남은 번 (고추는 세 번) · 집은 때 · 눈물이 나는 끝 · 방금 일의 상대 (누가 굴렸나 · 누가 맞았나) */
  left = 0; heldAt = -1e9; cryTo = -1e9; who = '';
  /** 바구니 줄마다 마지막으로 집은 것과 때: 나에게만 사라져 보인다 */
  taken: { row: number; i: number; at: number } = { row: -1, i: -1, at: -1e9 };
  events: RunEvent[] = [];
  goalMs: number | null = null;
  private T = 0; private others = new Map<string, Follower>(); private flags = new Map<string, number>();
  private bots: BotSeat[] = []; private botT = 0; private berr = new Map<string, { e: number[]; at: number }>();
  private rows = 0; private sentAt = -1e9; private toldAt = -1e9; private tookAt = -1e9; private spilt: Oil[] = []; private gone = new Set<number>(); private wept = new Set<number>(); private zapped = -1; private asleep = false;

  constructor(private me: string, st: RunView, private out: RunOut, T: number) {
    this.st = st; this.t = trackOf(st.way); this.rate = rateOf(st); this.race = raceNo(st); this.T = Math.max(0, T); const i = st.participants.indexOf(me);
    if (i >= 0) {
      const g = gridSpot(i); this.k = newKart(this.t, g.S, g.d); const l = unpackLive(st.at[me], this.race, LIVE_UNITS);
      // 새로고침했거나 다시 들어온 폰: 심판이 마지막으로 아는 자리에서 잇는다
      if (l && T > 0) this.place(kartAhead(l.p, clamp(T - l.t, 0, 1_500))); this.rows = this.rowsAt(this.k.S); this.goalMs = st.goal[me] ?? null;
    }
    for (const o of st.onions) this.wept.add(o.id); this.zapped = st.zap?.id ?? -1; this.sync(st, T);
  }
  private rowsAt(S: number): number { return S <= 0 ? 0 : Math.floor(S / this.t.len) * this.t.boxes.length + this.t.boxes.filter((b) => b * this.t.len <= onLap(this.t, S)).length; }
  private place(p: number[]): void { const k = this.k!; Object.assign(k, newKart(this.t, p[0], p[1])); k.v = p[3] / this.rate; k.a = k.m = wrapA(spotAt(this.t, p[0]).a + p[2]); }
  get racing(): boolean { return this.st.phase === 'race' || this.st.phase === 'ready'; }
  /** 자리 비움을 누른 동안은 NPC 에게 맡긴다 */
  sleep(on: boolean): void { this.asleep = on; }

  /** 심판이 적은 새 상태 */
  sync(st: RunView, T: number): void {
    this.st = st; for (const x of st.participants) if (x !== this.me && !st.bot[x]) this.hear(x, st.at[x], T);
    const was = new Map(this.bots.map((b) => [b.id, this.botAt(b, T)])); const ids = st.participants.filter((x) => st.bot[x]);
    this.bots = ids.flatMap((id) => { const b = unpackBot(st.bot[id]); return b ? [{ id, n: st.participants.indexOf(id), level: this.out.level(id), b }] : []; }); this.botT = st.botT; this.roll(T);
    for (const b of this.bots) { const o = was.get(b.id) ?? (this.others.has(b.id) ? this.others.get(b.id)!.at(T) : null); const n = this.raw(b); this.berr.set(b.id, { e: o && Math.abs(o[0] - n[0]) < 25 ? [o[0] - n[0], o[1] - n[1], wrapA(o[2] - n[2])] : [0, 0, 0], at: T }); }
    this.gone = new Set([...this.gone].filter((id) => st.oils.some((o) => o.id === id))); this.spilt = this.spilt.filter((o) => T - o.at < 1_500 && !st.oils.some((q) => q.by === this.me && q.k === o.k && Math.abs(q.at - o.at) < 1_500));
    // 양파: 우산이 있으면 막고, 연을 타고 있어도 눈물은 난다. 맞힌 소식은 굴린 사람에게
    if (this.k && this.goalMs === null) for (const o of st.onions) if (!this.wept.has(o.id)) { this.wept.add(o.id); if (o.to.includes(this.me) && T - o.at < ONION_MS) { this.who = o.by; if (this.k.sh > 0) { this.k.sh = 0; this.events.push('block'); } else { this.cryTo = T + ONION_MS; this.events.push('cry'); } } }
    if (st.zap && st.zap.id !== this.zapped) { this.zapped = st.zap.id; if (st.zap.by === this.me) { this.who = st.zap.to; this.events.push('zap'); } }
    if (st.goal[this.me] !== undefined) this.goalMs = st.goal[this.me];
    // 자리를 비운 사이 NPC 가 몰고 있었다: 거기서 이어받는다
    const mine = this.bots.find((b) => b.id === this.me); if (mine && this.k && !this.asleep && this.goalMs === null && st.phase === 'race' && T - this.tookAt > 2_500) { this.tookAt = T; Object.assign(this.k, mine.b.k); this.T = T; this.rows = this.rowsAt(this.k.S); this.events.push('back'); this.tell(T, true); }
  }
  /** 다른 폰에서 온 자리 */
  hear(seat: string, line: unknown, T: number): void {
    if (seat === this.me) return; const s = unpackLive(line, this.race, LIVE_UNITS); if (!s || s.t > T + 2_000) return; let f = this.others.get(seat); if (!f) { f = new Follower({ ahead: kartAhead, most: 1_600 }); this.others.set(seat, f); }
    if (f.feed(s, T)) this.flags.set(seat, s.p[4]);
  }

  /** 시각 T (출발부터 ms, 출발 전이면 음수) 까지 굴린다 */
  step(T: number): void {
    if (T <= 0) return; if (T - this.T > LOST_MS) this.T = T; const me = this.st.participants.indexOf(this.me);
    if (this.k && this.st.phase === 'race' && !this.driven()) {
      const k = this.k; const env = this.st.s; const goal = goalOf(this.st); const near = this.seen(T).filter((x) => x.seat !== this.me); let n = 0;
      while (this.T + DT <= T && n++ < 120) {
        this.T += DT; const S0 = k.S; const done = this.goalMs !== null; stepKart(this.t, k, done ? autoHands(this.t, k, 2) : this.hands, done ? 0.75 : 1, done || env.help === 'on', this.events as KartEvent[], this.rate); for (const o of near) yieldTo(this.t, k, o.S, o.d);
        if (done) continue;
        if (env.items === 'on') {
          const row = this.rowsAt(k.S); if (row > this.rows) { this.rows = row; const i = BOX_AT.findIndex((b) => Math.abs(b - k.d) < BOX_R + 0.35); if (i >= 0 && k.fly <= 0) { this.taken = { row: (row - 1) % this.t.boxes.length, i, at: this.T }; if (!this.hold) { this.hold = drawItem(this.st.seed, me, row, this.rank(this.T).indexOf(this.me) + 1, this.st.participants.length, env.hinder === 'on'); this.left = usesOf(this.hold); this.heldAt = this.T; } this.events.push('box'); } }
          for (const o of this.oils()) if (o.by !== this.me && hitOil(this.t, k, o, this.T)) { const r = strike(k); if (!r) continue; this.gone.add(o.id); this.who = o.by; this.events.push(r === 'shield' ? 'block' : o.k ? 'bonk' : 'spin'); this.out.act({ type: 'slip', id: o.id, ...(r === 'shield' ? { ok: false } : {}) }); }
        }
        const lap = Math.floor(k.S / this.t.len); if (k.S > 1 && lap > Math.floor(S0 / this.t.len) && k.S < goal) this.events.push(lap === env.laps - 1 ? 'last' : 'lap');
        if (S0 < goal && k.S >= goal) { this.goalMs = Math.round(this.T + DT * ((goal - S0) / Math.max(1e-6, k.S - S0) - 1)); this.events.push('goal'); this.tell(this.T, true); this.out.act({ type: 'goal', ms: this.goalMs }); }
      }
      this.tell(T);
    } else this.T = T;
    this.roll(T);
  }
  /** 지금 내 카트를 NPC 가 몰고 있나 */
  driven(): boolean { return this.asleep && !!this.st.bot[this.me]; }
  use(): void {
    const k = this.k; if (!k || !this.hold || isSpinning(k) || this.goalMs !== null || this.st.phase !== 'race' || this.T <= 0 || k.fly > 0) return; const it = this.hold; if (--this.left <= 0) this.hold = null;
    if (it === 'soda') { boost(k, SODA_MS); this.events.push('soda'); }
    else if (it === 'chili') { boost(k, CHILI_MS, 1); this.events.push('chili'); }
    else if (it === 'umbrella') { k.sh = UMBRELLA_MS; this.events.push('open'); }
    else if (it === 'kite') { takeOff(k); this.events.push('fly'); }
    else if (it === 'onion') { this.out.act({ type: 'onion' }); this.events.push('chop'); }
    else if (it === 'melon') { const o: Oil = { id: -1 - Math.round(this.T), by: this.me, S: onLap(this.t, k.S + 2.6), d: rollD(this.t, k.d), at: this.T, k: this.rate }; this.spilt.push(o); this.out.act({ type: 'melon', S: Math.round(o.S * 10) / 10, d: Math.round(o.d * 10) / 10, ms: Math.round(this.T) }); this.events.push('roll'); }
    else { const o = { id: -1 - Math.round(this.T), by: this.me, S: onLap(this.t, k.S - 2.6), d: k.d, at: this.T }; this.spilt.push(o); this.out.act({ type: 'oil', S: Math.round(o.S * 10) / 10, d: Math.round(o.d * 10) / 10 }); this.events.push('drop'); }
  }
  oils(): Oil[] { return [...this.st.oils.filter((o) => !this.gone.has(o.id)), ...this.spilt]; }
  /** 뒤에서 굴러오는 수박까지의 거리 (없으면 null) */
  danger(T: number): number | null { const k = this.k; if (!k || this.goalMs !== null) return null; let best: number | null = null; for (const o of this.oils()) if (o.k && o.by !== this.me && T >= o.at) { const gap = onLap(this.t, k.S - oilS(o, T)); if (gap < 32 && Math.abs(o.d - k.d) < 2.2 && (best === null || gap < best)) best = gap; } return best; }

  private tell(T: number, now = false): void {
    if (!this.k || this.st.phase !== 'race') return; const fast = this.out.fast(); const line = () => packLive(this.race, { t: T, p: liveOf(this.t, this.k!, this.rate) }, LIVE_UNITS);
    if (now || T - this.sentAt >= SEND_MS) { this.sentAt = T; this.out.send(line()); }
    if (now || T - this.toldAt >= (fast ? TELL_MS : SLOW_MS)) { this.toldAt = T; this.out.act({ type: 'at', p: line() }); }
  }
  /** NPC 들을 T 까지 이어 굴린다 (심판과 같은 셈) */
  private roll(T: number): void {
    if (this.st.phase !== 'race' || !this.bots.length) return; if (T - this.botT > 6_000) return; const env = { t: this.t, seed: this.st.seed, items: this.st.s.items === 'on', hinder: this.st.s.hinder === 'on', goal: goalOf(this.st), onions: this.st.onions, rate: this.rate }; const oils = this.st.oils; let n = 0;
    while (this.botT + DT <= T && n++ < 400) { stepBots(env, this.bots, this.botT, oils); this.botT += DT; }
  }
  private raw(b: BotSeat): number[] { const k = b.b.k; return [k.S, k.d, wrapA(k.a - spotAt(this.t, k.S).a), k.v * this.rate]; }
  private botAt(b: BotSeat, T: number): number[] { const p = this.raw(b); const q = this.berr.get(b.id); if (q) { const e = Math.exp(-Math.max(0, T - q.at) / 200); for (let i = 0; i < 3; i++) p[i] += q.e[i] * e; } return p; }

  /** 지금 보이는 모든 카트 */
  seen(T: number): Seen[] {
    const st = this.st; return st.participants.map((seat, i): Seen => {
      if (seat === this.me && this.k && !this.driven()) { const k = this.k; return { seat, S: k.S, d: k.d, x: k.x, y: k.y, a: k.a, v: k.v * this.rate, slide: k.dr, boost: k.bo > 0, hot: k.bk === 1, spin: k.sp > 0, safe: k.safe > 0, shield: k.sh > 0, fly: k.fly > 0, air: k.air > 0 }; }
      const b = this.bots.find((x) => x.id === seat); let p: number[]; let f = 0; let safe = false;
      if (b) { p = this.botAt(b, T); f = flagsOf(b.b.k); safe = b.b.k.safe > 0; } else { const o = this.others.get(seat); if (o) { p = o.at(T); f = T - o.heard < 2_500 ? this.flags.get(seat) ?? 0 : 0; } else { const g = gridSpot(i); p = [g.S, g.d, 0, 0]; } }
      const slide = f & 1 ? 1 : f & 2 ? -1 : 0; const q = placeAt(this.t, p[0], p[1]); return { seat, S: p[0], d: p[1], x: q.x, y: q.y, a: q.a + p[2] + (b ? 0 : slide * 0.32), v: p[3], slide, boost: (f & 4) > 0, hot: (f & 64) > 0, spin: (f & 8) > 0, safe, shield: (f & 16) > 0, fly: (f & 32) > 0, air: (f & 128) > 0 };
    });
  }
  /** 지금 순위 (1등부터) */
  rank(T: number): string[] { const far = new Map(this.st.participants.map((x) => [x, x === this.me && this.k && !this.driven() ? this.k.S : this.farAt(x, T)])); const goal = this.goalMs === null ? this.st.goal : { ...this.st.goal, [this.me]: this.goalMs }; return rankOf(this.st.participants, goal, (x) => far.get(x) ?? 0); }
  private farAt(seat: string, T: number): number { const b = this.bots.find((x) => x.id === seat); return b ? this.botAt(b, T)[0] : this.others.get(seat)?.at(T)[0] ?? farOf(this.st as KartState, seat); }
}
