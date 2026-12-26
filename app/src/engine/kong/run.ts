// 콩알총 대소동을 내 폰에서 굴리기. 들판이 셋 있다:
//   base  심판이 굳힌 데까지 굴린 들판 (모든 폰이 똑같다. 지금보다 1~2초 전)
//   w     화면에 보이는 들판. base 에서 지금까지를 「내가 정말 누른 글자 + 남이 바로 알려 준 자리 + 어림」으로 이어 굴린 것
//   next  새 소식을 넣어 다시 굴리는 중인 들판. 한 번에 다 굴리면 화면이 멈칫하니 장면마다 조금씩 굴리고, 지금을 따라잡으면 w 와 바꾼다
// 바꿀 때 어긋난 만큼은 그림에만 잠깐 남겨 두고 조금씩 없앤다(drift). 순수 코드.
import { packLive, unpackLive } from '../live';
import { planFor, playNo, type KongAction, type KongState } from '../kong';
import type { NpcLevel } from '../types';
import { BEAT } from './data';
import { AUTO, LOST, STILL, batchAt, keyAt, loggedKey, packBatch, roll, spotIn, unpackBox, unpackFix, type Batch } from './sync';
import { World, beat, copyWorld, newWorld, pace, unpackWorld, type Event, type Plan } from './world';

export interface Links { act: (a: KongAction) => void; send: (line: string) => void }
export type KongView = Omit<KongState, 'rng'>;
/** 폰끼리 바로 알리는 한 줄: 박자(때) · x · y · 걷는 쪽(32 는 섬) */
const UNITS = [1, 1, 1];
/** 묶음 하나의 박자 수 · 걷는 동안 바로 알리는 틈 · 서 있을 때 (박자) */
export const BATCH = 10; const SAY = 4; const SAY_IDLE = 14;
/** 소식이 끊긴 사람은 이만큼까지만 가던 쪽으로 간다고 본다 (박자) */
const GUESS = 14;
/** 한 장면에 다시 굴리는 박자 수: 폰이 느려도 화면이 안 멈칫하게 */
export const SLICE = 9;
interface Sample { t: number; x: number; y: number; k: number }
const codeOf = (d: number): number => (d >= 0 && d < 32 ? d.toString(32).charCodeAt(0) : STILL);

export class KongRun {
  p: Plan; w: World; /** 이 폰 주인의 번호 (구경하면 -1) */ mine: number; events: Event[] = []; /** 들판을 아직 못 받았다 */ waiting = false;
  /** 걷고 싶은 쪽 (0 ~ 31, 서 있으면 -1) */ want = -1;
  /** 다시 굴린 박자 수 (시험 · 재기) */ redo = 0; swaps = 0;
  private base: World | null = null; private next: World | null = null; private spare: World | null = null; private st: KongView; private no: number; private sent: Batch[] = []; private open: Batch | null = null; private box: Batch[][] = []; private near: Sample[][] = []; private asleep = false; private heard = -99; private lastKey = STILL;
  private off = new Map<number, { x: number; y: number }>(); private slip: { x: number; y: number }[]; private last = 0;
  constructor(private me: string, st: KongView, private levels: Record<string, NpcLevel>, private link: Links, T: number) {
    this.st = st; this.no = playNo(st); this.p = planFor(st, levels); this.mine = st.participants.indexOf(me); this.w = newWorld(this.p); this.near = st.participants.map(() => []); this.slip = st.participants.map(() => ({ x: 0, y: 0 })); this.last = T; this.waiting = st.phase === 'play' && !st.w; this.sync(st, T);
  }
  sleep(on: boolean): void { this.asleep = on; if (on) this.flush(); }
  /** 지금 나를 NPC 가 맡고 있나 */
  get driven(): boolean { return this.asleep; }

  /** 심판이 새로 적은 것 */
  sync(st: KongView, T: number): void {
    if (playNo(st) !== this.no) return; const was = this.st; this.st = st; if (st.phase !== 'play' && st.phase !== 'ready' && st.phase !== 'result') return; this.box = st.participants.map((x) => unpackBox(st.box[x])); const n = this.p.n;
    // 통째로 온 들판이 있으면 그것을, 아니면 굳은 글자를 넣어 스스로 굴린다. 놓친 글자가 있으면 다음에 통째로 올 때까지 기다린다
    if (st.w && (!this.base || st.t > this.base.t || (st.t === this.base.t && was === st))) { const b = unpackWorld(n, st.w); if (b) this.base = b; }
    else if (this.base && st.t > this.base.t) { if (this.base.t >= st.t - st.len) { const s = st.participants.map((x) => st.keys[x]); roll(this.p, this.base, st.t, (i, t) => loggedKey(s[i], st.len, st.t, t), unpackFix(st.fix)); } else this.base = null; }
    else return;
    if (!this.base) return; if (this.waiting || this.base.t >= this.w.t) { const fresh = this.waiting; copyWorld(this.base, this.w); this.waiting = false; this.next = null; if (fresh) { this.off.clear(); } } else { this.next = copyWorld(this.base, this.spare ?? new World(n)); this.spare = null; } void T;
    this.sent = this.sent.filter((b) => b.t + b.d.length > this.base!.t - 20);
  }
  /** 남의 폰이 바로 알려 준 자리 */
  hear(seat: string, line: string): void {
    const i = this.st.participants.indexOf(seat); const v = unpackLive(line, this.no, UNITS); if (i < 0 || i === this.mine || !v) return; const [x, y, d] = v.p; const l = this.near[i]; const s: Sample = { t: v.t, x, y, k: codeOf(d) }; if (l.length && s.t <= l[l.length - 1].t) return; if (s.t > this.w.t + 60) return; l.push(s); if (l.length > 24) l.shift();
    if (this.waiting || this.w.down[i] || this.w.t < s.t) return; let [px, py] = [x, y]; const late = Math.min(GUESS, this.w.t - s.t); if (d < 32) for (let k = 0; k < late; k++) [px, py] = pace(this.p, i, px, py, d * 2); this.slide(i, px, py);
  }
  /** 사람을 옮기되 그림은 미끄러지게 */
  private slide(i: number, x: number, y: number): void { const w = this.w; const dx = w.px[i] - x; const dy = w.py[i] - y; if (!dx && !dy) return; const s = this.slip[i]; s.x += dx; s.y += dy; if (s.x * s.x + s.y * s.y > 3.6e7) { s.x = 0; s.y = 0; } w.px[i] = x; w.py[i] = y; w.ox[i] -= dx; w.oy[i] -= dy; }
  /** 아직 안 굳은 t 박자에 i 번째 사람이 누른 글자 */
  private key(i: number, t: number): number {
    const x = this.st.participants[i]; if (i === this.mine) { if (this.asleep) return AUTO; const b = this.mineAt(t); return b ? keyAt(b, t) : LOST; } if (this.levels[x] || this.st.proxy[x]) return AUTO;
    const b = batchAt(this.box[i], t); if (b) return keyAt(b, t); const l = this.near[i]; for (let k = l.length - 1; k >= 0; k--) if (l[k].t < t) return t - l[k].t <= GUESS ? l[k].k : STILL; const e = this.box[i][this.box[i].length - 1]; if (e && t > e.t + e.d.length && t - e.t - e.d.length <= GUESS) return e.d.charCodeAt(e.d.length - 1);
    const g = this.st.keys[x]; const c = g ? g.charCodeAt(g.length - 1) : STILL; return t - this.st.t <= GUESS && c !== AUTO && c !== LOST ? c : STILL;
  }
  private mineAt(t: number): Batch | null { if (this.open && t > this.open.t) return t <= this.open.t + this.open.d.length ? this.open : null; return batchAt(this.sent, t); }
  /** 다시 굴릴 때 저마다 적어 보낸 자리에 맞춘다 */
  private place(w: World, t: number): void {
    for (let i = 0; i < this.p.n; i++) { if (w.down[i]) continue; let at: [number, number] | null = null; if (i === this.mine) { if (this.asleep) continue; const b = this.mineAt(t); if (b && (t === b.t + 1 || t === this.base!.t + 1)) at = spotIn(this.p, i, b, t); } else { const b = batchAt(this.box[i], t); if (b) { if (t === b.t + 1 || t === this.base!.t + 1) at = spotIn(this.p, i, b, t); } else { const s = this.near[i].find((q) => q.t === t - 1); if (s) at = [s.x, s.y]; } } if (at) { w.px[i] = at[0]; w.py[i] = at[1]; } }
  }
  private flush(): void { const b = this.open; if (!b || !b.d.length) return; this.open = null; this.sent.push(b); if (this.sent.length > 60) this.sent.shift(); this.link.act({ type: 'k', b: packBatch(b) }); }
  private tell(k: number): void { const t = this.w.t; const walk = k !== STILL; if (k === this.lastKey && t - this.heard < (walk ? SAY : SAY_IDLE)) return; this.lastKey = k; this.heard = t; this.link.send(packLive(this.no, { t, p: [this.w.px[this.mine], this.w.py[this.mine], k === STILL ? 32 : this.want] }, UNITS)); }

  /** 시각 T (시작부터 ms) 까지 */
  step(T: number): void {
    const dt = Math.max(0, T - this.last); this.last = T; const q = Math.exp(-dt / 110); for (const s of this.slip) { s.x *= q; s.y *= q; } for (const [k, o] of this.off) { o.x *= q; o.y *= q; if (Math.abs(o.x) + Math.abs(o.y) < 20) this.off.delete(k); }
    if (T < 0 || this.waiting || this.st.phase !== 'play') return; const to = Math.floor(T / BEAT); const w = this.w; const gap = to - w.t; const n = Math.min(gap, 30); const keys = new Uint8Array(this.p.n); const say = (e: Event) => { if (gap < 20) this.events.push(e); }; const from = this.mine >= 0 ? [w.px[this.mine], w.py[this.mine], w.down[this.mine]] : null;
    for (let j = 0; j < n && !w.over; j++) {
      const t = w.t + 1; const m = this.mine; if (m >= 0 && !this.asleep && gap <= 20) { if (!this.open) this.open = { t: w.t, x: w.px[m], y: w.py[m], d: '' }; this.open.d += String.fromCharCode(codeOf(this.want)); } else if (this.open) this.flush();
      for (let i = 0; i < this.p.n; i++) keys[i] = this.key(i, t); beat(this.p, w, keys, say); if (m >= 0 && !this.asleep && gap <= 20) this.tell(codeOf(this.want)); if (this.open && this.open.d.length >= BATCH) this.flush();
    }
    // 여러 박자를 한꺼번에 따라잡았으면 (시작 소식이 늦게 온 때) 내 그림은 미끄러져 간다
    if (from && n > 3 && !from[2] && !w.down[this.mine]) { const s = this.slip[this.mine]; s.x += from[0] - w.px[this.mine]; s.y += from[1] - w.py[this.mine]; if (s.x * s.x + s.y * s.y > 3.6e7) { s.x = 0; s.y = 0; } }
    if (w.over && this.open) this.flush(); this.rebuild();
  }
  private rebuild(): void {
    const n = this.next; if (!n) return; const to = Math.min(this.w.t, n.t + SLICE); this.redo += to - n.t; roll(this.p, n, to, (i, t) => this.key(i, t), [], null, (t) => this.place(n, t)); if (n.t < this.w.t && !n.over) return;
    // 따라잡았다: 바꾼다. 그림이 있던 자리와의 차이를 남겨 둔다
    const old = this.w; const at = new Map<number, number>(); for (let i = 0; i < old.ne; i++) at.set(old.eid[i], i); for (let i = 0; i < n.ne; i++) { const id = n.eid[i]; const j = at.get(id); if (j === undefined || n.ek[i] !== old.ek[j]) continue; at.delete(id); const dx = old.ex[j] - n.ex[i]; const dy = old.ey[j] - n.ey[i]; if (!dx && !dy) continue; const o = this.off.get(id); const x = (o?.x ?? 0) + dx; const y = (o?.y ?? 0) + dy; if (x * x + y * y > 9e6 || x * x + y * y < 900) this.off.delete(id); else this.off.set(id, { x, y }); }
    // 화면에는 있었는데 이미 잡힌 먹깨비
    for (const [id, j] of at) if (old.eh[j] > 0) this.events.push({ k: 'kill', t: n.t, id, f: old.ek[j], x: old.ex[j], y: old.ey[j], p: -1 });
    for (let i = 0; i < n.n; i++) { this.slip[i].x += old.px[i] - n.px[i]; this.slip[i].y += old.py[i] - n.py[i]; if (this.slip[i].x ** 2 + this.slip[i].y ** 2 > 3.6e7) this.slip[i] = { x: 0, y: 0 }; if (n.down[i] && !old.down[i]) this.events.push({ k: 'down', t: n.t, p: i }); else if (!n.down[i] && old.down[i]) this.events.push({ k: 'up', t: n.t, p: i, by: -1 }); }
    if (n.over && !old.over) this.events.push({ k: 'over', t: n.t, win: n.over === 1 }); this.w = n; this.spare = old; this.next = null; this.swaps++;
  }

  /** 박자와 박자 사이 어디쯤인가 (0 ~ 1) */
  part(T: number): number { return T < 0 || this.w.over || this.st.phase !== 'play' ? 1 : Math.max(0, Math.min(1, T / BEAT - this.w.t)); }
  /** 화면에 그릴 사람 자리. 나는 앞당겨 그린다 (손가락을 바로 따라오게) */
  spot(i: number, f: number): [number, number] {
    const w = this.w; const s = this.slip[i]; if (i === this.mine && !this.asleep && !w.down[i] && this.st.phase === 'play' && !w.over) { const [x, y] = this.want >= 0 ? pace(this.p, i, w.px[i], w.py[i], this.want * 2, f) : [w.px[i], w.py[i]]; return [x + s.x, y + s.y]; } return [w.ox[i] + (w.px[i] - w.ox[i]) * f + s.x, w.oy[i] + (w.py[i] - w.oy[i]) * f + s.y];
  }
  /** 먹깨비 그림이 비켜난 만큼 */
  drift(id: number): { x: number; y: number } | undefined { return this.off.get(id); }
  /** 어느 자리의 주인인가 (시험용) */
  get seat(): string { return this.me; }
}
