// 으라차차 링에서 오가는 글자들: 폰이 보내는 한 줄(58글자, 보안 규칙의 64글자 안) · 동작 하나(14글자) · NPC 가 앞으로 갈 길.
import { put, take, wrap } from '../tank/shell';

const TAU = Math.PI * 2; const nrm = (a: number) => ((a % TAU) + TAU) % TAU; const P = (v: number) => put((v + 20) * 32, 2); const Q = (s: string, i: number) => take(s, i, 2) / 32 - 20; const Z = (v: number) => put((v + 8) * 60, 2); const W = (s: string, i: number) => take(s, i, 2) / 60 - 8;
/** 동작 하나: 무엇을 · 언제 · 어디서 · 어느 쪽으로 · 얼마나 모아서 했고, 누구를 맞혔나 (참가자 번호의 비트). NPC 의 것은 m 에 노리는 사람이 적힌다 */
export interface Act { k: string; t: number; x: number; y: number; a: number; c: number; m: number }
export const ACT_LEN = 14;
export const packAct = (o: Act | null): string => (o && o.k ? o.k + put(o.t, 4) + P(o.x) + P(o.y) + put(nrm(o.a) * 200, 2) + put(o.c * 35, 1) + put(o.m, 2) : '0'.repeat(ACT_LEN));
export const readAct = (s: string, i = 0): Act | null => (!s[i] || s[i] === '0' ? null : { k: s[i], t: take(s, i + 1, 4), x: Q(s, i + 5), y: Q(s, i + 7), a: wrap(take(s, i + 9, 2) / 200), c: take(s, i + 11, 1) / 35, m: take(s, i + 12, 2) });

/** 몸이 하는 것 (그림과 셈에 쓰는 번호) */
export const S_FREE = 0; export const S_AIR = 1; export const S_STUN = 2; export const S_DOWN = 3; export const S_HANG = 4; export const S_HELD = 5; export const S_CHARGE = 6; export const S_GUARD = 7; export const S_GLIDE = 8; export const S_DIVE = 9; export const S_DEAD = 10; export const S_ICE = 11;
/** 맞아서 아무것도 못 하나 */
export const dazed = (s: number): boolean => s === S_STUN || s === S_ICE;
/** 판4 때4 자리6 빠르기6 보는쪽2 하는것1 안맞음1 힘2 목숨1 답3 + 동작 둘 28 */
export interface MeLine { t: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; s: number; safe: boolean; hp: number; life: number; /** 마지막으로 맞았다고 받아들인 것 (때린 사람 번호 + 때의 끝 두 글자) */ ack: string; acts: (Act | null)[] }
export const LINE_LEN = 30 + ACT_LEN * 2;
export const ackOf = (i: number, t: number): string => i.toString(36) + put(Math.floor(t / 10) % 1296, 2);
export const packMe = (race: number, m: MeLine): string => put(race, 4) + put(m.t, 4) + P(m.x) + P(m.y) + Z(m.z) + P(m.vx) + P(m.vy) + P(m.vz) + put(nrm(m.a) * 200, 2) + put(m.s, 1) + (m.safe ? '1' : '0') + put(m.hp, 2) + put(m.life % 36, 1) + (m.ack || 'zzz') + packAct(m.acts[0] ?? null) + packAct(m.acts[1] ?? null);
export function unpackMe(v: unknown, race: number): MeLine | null {
  if (typeof v !== 'string' || v.length !== LINE_LEN || !/^[0-9a-z]+$/.test(v) || take(v, 0, 4) !== race) return null;
  return { t: take(v, 4, 4), x: Q(v, 8), y: Q(v, 10), z: W(v, 12), vx: Q(v, 14), vy: Q(v, 16), vz: Q(v, 18), a: wrap(take(v, 20, 2) / 200), s: take(v, 22, 1), safe: v[23] === '1', hp: take(v, 24, 2), life: take(v, 26, 1), ack: v.slice(27, 30), acts: [readAct(v, 30), readAct(v, 30 + ACT_LEN)] };
}

// ── NPC 가 갈 길 ── 100ms 마다 한 점, 여덟 글자: 자리 6 · 보는 쪽 1 · 하는 것 1
export const TRAIL_STEP = 100; const TL = 8;
export interface Pose { x: number; y: number; z: number; a: number; s: number; safe: boolean }
export const packPose = (p: Pose): string => P(p.x) + P(p.y) + Z(p.z) + put(nrm(p.a) / TAU * 36 % 36 >= 35.5 ? 0 : (nrm(p.a) / TAU) * 36, 1) + put(p.s + (p.safe ? 18 : 0), 1);
const readPose = (s: string, i: number): Pose => { const f = take(s, i + 7, 1); return { x: Q(s, i), y: Q(s, i + 2), z: W(s, i + 4), a: wrap((take(s, i + 6, 1) / 36) * TAU), s: f % 18, safe: f >= 18 }; };
export class Track {
  constructor(public t0: number, public p: Pose[]) {}
  static open(v: string | undefined): Track | null { const i = v?.indexOf('.') ?? -1; if (!v || i <= 0) return null; const s = v.slice(i + 1); const p: Pose[] = []; for (let k = 0; k + TL <= s.length; k += TL) p.push(readPose(s, k)); return p.length ? new Track(parseInt(v.slice(0, i), 36) * TRAIL_STEP, p) : null; }
  pack(from = -1e9): string { const k = Math.max(0, Math.min(this.p.length - 2, Math.floor((from - this.t0) / TRAIL_STEP))); return `${Math.round(this.t0 / TRAIL_STEP + k).toString(36)}.${this.p.slice(k).map(packPose).join('')}`; }
  get end(): number { return this.t0 + (this.p.length - 1) * TRAIL_STEP; }
  at(t: number): Pose { const q = Math.max(0, Math.min(this.p.length - 1, (t - this.t0) / TRAIL_STEP)); const i = Math.floor(q); const a = this.p[i]; const b = this.p[i + 1]; if (!b) return { ...a }; const k = q - i; if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 4) return { ...a }; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, a: a.a + wrap(b.a - a.a) * k, s: k < 0.5 ? a.s : b.s, safe: a.safe }; }
  /** 때 t 의 점을 적는다. 그 뒤에 적어 둔 것은 버린다 */
  add(t: number, p: Pose): void { const i = Math.round((t - this.t0) / TRAIL_STEP); if (i < 0) return; if (i > this.p.length) { const l = this.p[this.p.length - 1]; while (this.p.length < i) this.p.push(l); } this.p.length = i; this.p.push(p); }
  /** t 뒤를 버린다 */
  cut(t: number): void { this.p.length = Math.max(1, Math.min(this.p.length, Math.floor((t - this.t0) / TRAIL_STEP) + 1)); }
}
