// 🥁 리듬 장단: 상모 꼬리가 바퀴를 돌고, 꼬리 끝이 점에 닿는 순간 북을 친다. 왼손은 쿵(북편), 오른손은 덕(채편), 둘 다면 덩.
// 장단은 옛날부터 내려오는 넷(굿거리 · 세마치 · 자진모리 · 휘모리)의 기본 가락과, 우리가 거기서 바꾼 가락이다. 있는 노래는 쓰지 않는다.
// 판정은 손가락이 닿은 시각으로 한다. 폰마다 소리와 손이 늦는 만큼은 치는 동안 배워서 빼 준다 (learn).
// 화면 · 소리는 모른다: 시각은 모두 go 부터 지난 ms.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { normal } from '../miniMath';
import { type Pick, picker } from './pick';
import { PLAIN, type Span } from './span';

export type Side = 'L' | 'R';
/** K 쿵 · T 덕 · D 덩(둘 다) · A 아무 데나(쉬움) */
export type Hit = 'K' | 'T' | 'D' | 'A';
export interface RhNote {
  t: number;
  k: Hit;
  /** 몇 번째 바퀴 · 바퀴의 어디 (0~1, 맨 위에서 시계 방향) */
  w: number;
  u: number;
  /** 몸풀기: 점수 없이 손을 맞춘다 */
  warm?: boolean;
  /** 기덕: 앞에 짧은 꾸밈이 붙는다 (치는 것은 한 번) */
  grace?: boolean;
}
/** 마구 두드리는 곳 (더러러러 · 마지막 휘몰아치기) */
export interface RhRoll { t: number; end: number; w: number; u: number; v: number; cap: number }
export type WheelMode = 'warm' | 'rest' | 'play' | 'roll';
export interface Wheel {
  at: number;
  ms: number;
  /** 박 수 (눈금) */
  beats: number;
  mode: WheelMode;
  jd: JdName;
  /** 이 바퀴의 가락 (소박마다 한 글자) */
  pat: string;
}
export interface Rhythm { ms: number; wheels: Wheel[]; notes: RhNote[]; rolls: RhRoll[]; tune: number }

export type JdName = '굿거리' | '세마치' | '자진모리' | '휘모리';
interface Jd {
  /** 소박 하나의 ms (쉬움 · 보통 · 어려움) */
  unit: [number, number, number];
  /** 한 박에 소박 몇 */
  per: number;
  /** 바퀴 수 */
  n: number;
  /** 난이도마다 가락. 맨 앞이 기본 가락이고, 나머지는 우리가 바꾼 것 */
  pats: Record<MiniLevel, string[]>;
}
// 글자: D 덩 · K 쿵 · T 덕 · G 기덕 · R 더러러러(뒤의 ~ 까지) · - 쉼
export const JANGDAN: Record<JdName, Jd> = {
  굿거리: {
    unit: [320, 285, 255], per: 3, n: 4, pats: {
      easy: ['D--K--K--K--', 'D--K-K-K-K--', 'D-K---K-K---', 'D--K--K-K---'],
      normal: ['D-GKR~K-GKR~', 'D--K-TK-TK--', 'D-TK--D-TKR~', 'D--KR~K-GK-T'],
      hard: ['D-GKR~K-GKR~', 'D-GKTTK-GKTT', 'DTKK-TKTKKR~', 'D-GKTKTTKKTK'],
    },
  },
  세마치: {
    unit: [290, 260, 230], per: 3, n: 5, pats: {
      easy: ['D--D--K--', 'D-----K--', 'D--D-K---', 'D--K-K---'],
      normal: ['D--D-TKT-', 'D--D-TK--', 'D--K-TKT-', 'D-TD--KT-'],
      hard: ['D--D-TKT-', 'D-TD-TKTT', 'D-TKTTKT-', 'DTTD-TKTK'],
    },
  },
  자진모리: {
    unit: [222, 198, 172], per: 3, n: 6, pats: {
      easy: ['D--K--K--K--', 'D-----K--K--', 'D--K--K-----', 'D--K--K-K---'],
      normal: ['D--K--K-TK--', 'D--D--D-TK-T', 'D-TK--K-TK--', 'D--K-TK-TK--'],
      hard: ['D--K--K-TK--', 'D-TK-TK-TK-T', 'D-TKTTK-TKTT', 'DTTK-TKTTK-T'],
    },
  },
  휘모리: {
    unit: [205, 178, 150], per: 2, n: 5, pats: {
      easy: ['D---K---D---K-K-', 'D---K-K-D---K---', 'D-K-K---D-K-K---'],
      normal: ['D-D-KTK-D-D-KTK-', 'D-TTKTK-D-D-KTK-', 'D-D-KTK-D-TTKTK-', 'D-D-K---D-D-KTK-'],
      hard: ['D-TTKTK-D-TTKTK-', 'D-TTKTKTD-TTKTKT', 'DTKTD-K-DTKTKTK-', 'D-TTKTTKTTKTKTK-'],
    },
  },
};
const LV: Record<MiniLevel, 0 | 1 | 2> = { easy: 0, normal: 1, hard: 2 };
/** 처음 숨 고르는 시간 · 끝나고 남는 시간 */
export const RH_LEAD = 700;
const RH_TAIL = 900;
/** 몸풀기 바퀴: 여덟 박 가운데 앞 넷은 듣고, 뒤 넷을 친다 */
const WARM_BEAT = 540;

/** 딱 · 좋아 로 치는 폭 (±ms) */
export const RH_WIN: Record<MiniLevel, { just: number; ok: number }> = { easy: { just: 80, ok: 165 }, normal: { just: 55, ok: 115 }, hard: { just: 42, ok: 82 } };
export const P_JUST = 10;
export const P_OK = 6;
/** 덩을 양손으로 다 쳤을 때 더 · 마구 두드리기 한 번 · 한 바퀴를 하나도 안 놓쳤을 때 · 헛손질 */
export const P_BOTH = 5;
export const P_ROLL = 3;
export const P_WHEEL = 20;
export const P_STRAY = 4;
/** 열 번 이을 때마다 한 점씩 더 (다섯까지) */
export const rhGain = (just: boolean, combo: number) => (just ? P_JUST : P_OK) + Math.min(5, Math.floor(combo / 10));
/** 마구 두드리기는 이보다 빠르면 안 센다 */
export const ROLL_GAP = 70;

export function makeRhythm(seed: number, lv: MiniLevel, sp: Span = PLAIN): Rhythm {
  const p = picker(seed); const i = LV[lv]; const wheels: Wheel[] = []; const notes: RhNote[] = []; const rolls: RhRoll[] = [];
  let t = RH_LEAD;
  const wheel = (jd: JdName, mode: WheelMode, pat: string, unit: number, per: number) => {
    const w = wheels.length; const N = pat.length; const ms = N * unit; wheels.push({ at: t, ms, beats: N / per, mode, jd, pat });
    for (let k = 0; k < N; k++) {
      const c = pat[k]; if (c === '-' || c === '~') continue; const at = t + k * unit;
      if (c === 'R') { let e = k + 1; while (pat[e] === '~') e++; const len = (e - k) * unit; rolls.push({ t: at, end: at + len, w, u: k / N, v: e / N, cap: Math.max(2, Math.round(len / (lv === 'easy' ? 190 : lv === 'normal' ? 150 : 125))) }); continue; }
      const note: RhNote = { t: at, k: lv === 'easy' || mode === 'warm' ? 'A' : c === 'G' ? 'T' : (c as Hit), w, u: k / N }; if (mode === 'warm') note.warm = true; if (c === 'G') note.grace = true; notes.push(note);
    }
    t += ms;
  };
  const first = p.of(['굿거리', '세마치'] as const);
  wheel(first, 'warm', '----KKKK', WARM_BEAT, 1);
  const songs: JdName[] = [first, '자진모리', '휘모리'];
  // 긴 판: 1분쯤 뒤부터 장단을 더 잇는다. 한 바퀴 돌 때마다 조금 빨라지고, 가락은 다시 섞는다
  const paceAt = (s: number) => Math.max(0.86, 1 - 0.04 * Math.floor(s / 3)); const size = (name: JdName, s = 0) => { const J = JANGDAN[name]; return J.pats[lv][0].length * J.unit[i] * paceAt(s) * (J.n + 1); };
  const room = sp.ms - RH_TAIL - 16 * JANGDAN.휘모리.unit[i]; let long = 2 * RH_LEAD + 8 * WARM_BEAT + songs.reduce((a, x) => a + size(x), 0) - JANGDAN[first].pats[lv][0].length * JANGDAN[first].unit[i];
  const round: JdName[] = [first === '굿거리' ? '세마치' : '굿거리', '자진모리', '휘모리', first, '자진모리', '휘모리']; for (let k = 0; sp.ms > 0 && long + size(round[k % 6], k + 3) <= room; k++) { songs.push(round[k % 6]); long += size(round[k % 6], k + 3); }
  songs.forEach((name, s) => {
    const J = JANGDAN[name]; const unit = Math.round(J.unit[i] * paceAt(s)); const base = J.pats[lv][0]; const more = p.shuffle(J.pats[lv].slice(1));
    if (s) wheel(name, 'rest', '-'.repeat(base.length), unit, J.per); // 새 장단으로 넘어가며 한 바퀴 숨 고르기
    // 기본 가락을 두 번 익히고 나서 바꾼 가락. 마지막에서 두 번째는 다시 기본으로
    for (let k = 0; k < J.n; k++) wheel(name, 'play', k < 2 || (k === J.n - 2 && J.n > 4) ? base : more[(k - 2) % more.length], unit, J.per);
  });
  const H = JANGDAN.휘모리; wheel('휘모리', 'roll', `R${'~'.repeat(15)}`, H.unit[i], H.per);
  return { ms: Math.round(t + RH_TAIL), wheels, notes, rolls, tune: p.int(1, 2 ** 30) };
}

/** 지금 어느 바퀴의 어디인가. 시작 전에는 첫 바퀴 앞 (u < 0) */
export function wheelAt(c: Rhythm, t: number): { w: number; u: number } {
  let w = 0; while (w + 1 < c.wheels.length && t >= c.wheels[w + 1].at) w++;
  const W = c.wheels[w]; return { w, u: Math.min(1, (t - W.at) / W.ms) };
}

// ═══ 치기 ═══
/** 0 아직 · 1 좋아 · 2 딱 · −1 놓침 */
export type Got = 0 | 1 | 2 | -1;
export interface RhRun {
  got: Got[];
  /** 덩을 어느 손으로 먼저 쳤나 · 두 손 다 쳤나 */
  side: Record<number, Side | 'both'>;
  rolls: number[];
  rollAt: number;
  score: number;
  combo: number;
  best: number;
  just: number;
  /** 아직 안 끝난 첫 점 · 셈이 끝난 바퀴 */
  next: number;
  wheel: number;
  /** 이 바퀴에서 틀렸나 */
  slip: boolean;
  /** 이 폰(과 이 손)이 늦는 만큼 (ms). 이만큼 빼고 판정한다 */
  bias: number;
  raws: number[];
}
export const startRhythm = (c: Rhythm, bias = 0): RhRun => ({ got: c.notes.map(() => 0), side: {}, rolls: c.rolls.map(() => 0), rollAt: -9e9, score: 0, combo: 0, best: 0, just: 0, next: 0, wheel: 0, slip: false, bias, raws: [] });

export type RhEvent =
  | { type: 'hit'; i: number; just: boolean; gain: number; combo: number; off: number }
  | { type: 'both'; i: number; gain: number }
  | { type: 'roll'; i: number; n: number; gain: number }
  | { type: 'miss'; i: number }
  | { type: 'stray'; lost: number }
  | { type: 'free' }
  | { type: 'wheel'; w: number; gain: number };

/** 몸풀기는 폭을 넓게: 소리가 많이 늦는 폰도 여기서 배운다 */
const WARM_OK = 250;
export const BIAS_MAX = 230;
const okOf = (n: RhNote, lv: MiniLevel) => (n.warm ? WARM_OK : RH_WIN[lv].ok);
const fits = (n: RhNote, s: Side) => n.k === 'A' || n.k === 'D' || (n.k === 'K') === (s === 'L');
const median = (l: number[]) => { const a = [...l].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

/** 늦는 만큼을 배운다: 가장 가까운 점과의 차이를 모아서 가운데 값 쪽으로 다가간다. 고르게 늦는 것만 빠지고, 들쭉날쭉한 것은 그대로 남는다 */
function learn(c: Rhythm, r: RhRun, raw: number): void {
  let near = Infinity; let gap = Infinity;
  for (let i = 0; i < c.notes.length; i++) { const d = raw - r.bias - c.notes[i].t; if (d < -600) break; if (Math.abs(d) < Math.abs(near)) { near = d; gap = Math.min(i ? c.notes[i].t - c.notes[i - 1].t : 9e9, i + 1 < c.notes.length ? c.notes[i + 1].t - c.notes[i].t : 9e9); } }
  if (Math.abs(near) > Math.min(WARM_OK, gap * 0.45)) return;
  r.raws.push(near + r.bias); if (r.raws.length > 11) r.raws.shift();
  if (r.raws.length < 3) return;
  r.bias += (Math.max(-BIAS_MAX, Math.min(BIAS_MAX, median(r.raws))) - r.bias) * (r.raws.length < 6 ? 0.6 : 0.3);
}

/** t0 = 손가락이 닿은 시각 */
export function tapRhythm(c: Rhythm, r: RhRun, t0: number, s: Side, lv: MiniLevel): RhEvent[] {
  const out = stepRhythm(c, r, t0, lv);
  // 마구 두드리는 동안의 손은 박자가 아니니 배우지 않는다
  if (!c.rolls.some((x) => t0 - r.bias >= x.t + 90 && t0 - r.bias <= x.end - 60)) learn(c, r, t0);
  const t = t0 - r.bias;
  // 치는 점 고르기: 손이 맞는 것 가운데 가장 가까운 것
  let at = -1; let far = Infinity; let extra = -1; let twin = false;
  for (let i = r.next; i < c.notes.length; i++) {
    const n = c.notes[i]; const ok = okOf(n, lv); if (n.t - t > ok) break; const d = Math.abs(t - n.t); if (d > ok) continue;
    if (r.got[i] > 0) { if (n.k === 'D' && r.side[i] !== s && r.side[i] !== 'both') extra = i; else if (n.k === 'A') twin = true; continue; }
    if (r.got[i] === 0 && fits(n, s) && d < far) { far = d; at = i; }
  }
  if (extra >= 0 && (at < 0 || Math.abs(t - c.notes[extra].t) <= far)) { r.side[extra] = 'both'; r.score += P_BOTH; out.push({ type: 'both', i: extra, gain: P_BOTH }); return out; }
  if (at >= 0) {
    const n = c.notes[at]; const just = far <= (n.warm ? RH_WIN[lv].just * 1.4 : RH_WIN[lv].just); r.got[at] = just ? 2 : 1; r.side[at] = s; let gain = 0;
    if (!n.warm) { r.combo++; r.best = Math.max(r.best, r.combo); if (just) r.just++; gain = rhGain(just, r.combo); r.score += gain; }
    out.push({ type: 'hit', i: at, just, gain, combo: r.combo, off: Math.round(t - n.t) }); return out;
  }
  const k = c.rolls.findIndex((x) => t >= x.t - 90 && t <= x.end + 90);
  if (k >= 0) { if (t0 - r.rollAt >= ROLL_GAP && r.rolls[k] < c.rolls[k].cap) { r.rollAt = t0; r.rolls[k]++; r.score += P_ROLL; out.push({ type: 'roll', i: k, n: r.rolls[k], gain: P_ROLL }); } else out.push({ type: 'free' }); return out; }
  // 두 엄지로 같이 누른 쉬움 · 몸풀기와 쉬는 바퀴에서는 마음껏 쳐도 된다
  const m = c.wheels[wheelAt(c, t).w].mode; if (twin || m !== 'play') { out.push({ type: 'free' }); return out; }
  const lost = Math.min(r.score, P_STRAY); r.score -= lost; r.combo = 0; r.slip = true; out.push({ type: 'stray', lost }); return out;
}

/** 시간이 간다: 지나간 점은 놓친 것, 다 돈 바퀴는 상 */
export function stepRhythm(c: Rhythm, r: RhRun, t0: number, lv: MiniLevel): RhEvent[] {
  const out: RhEvent[] = []; const t = t0 - r.bias;
  while (r.next < c.notes.length) { const n = c.notes[r.next]; closeWheels(c, r, n.w, out); if (t - n.t <= okOf(n, lv)) break; if (r.got[r.next] === 0) { r.got[r.next] = -1; if (!n.warm) { r.combo = 0; r.slip = true; } out.push({ type: 'miss', i: r.next }); } r.next++; }
  if (r.next >= c.notes.length) closeWheels(c, r, c.wheels.length, out);
  return out;
}
/** w 앞의 바퀴는 모든 점이 끝났다 */
function closeWheels(c: Rhythm, r: RhRun, w: number, out: RhEvent[]): void {
  while (r.wheel < w) { const W = c.wheels[r.wheel]; if (W.mode === 'play') { if (!r.slip) { r.score += P_WHEEL; out.push({ type: 'wheel', w: r.wheel, gain: P_WHEEL }); } r.slip = false; } r.wheel++; }
}

/** 결과 숫자 하나에 점수와 「딱」의 수를 같이 넣는다: 점수가 같으면 딱이 많은 사람이 위 */
export const rhPack = (score: number, just: number) => score * 1000 + Math.min(999, just);
export const rhNotes = (c: Rhythm) => c.notes.filter((n) => !n.warm).length;

/** 솜씨 하나로 처음부터 끝까지 쳐 본다 (NPC · 시험). late = 이 폰이 늦는 만큼 */
export function playThrough(c: Rhythm, lv: MiniLevel, o: { sd: number; miss: number; both: number; roll: number; late?: number }, p: Pick): RhRun {
  const r = startRhythm(c); const late = o.late ?? 0; const taps: { t: number; s: Side }[] = [];
  const off = () => (o.sd ? normal(p.int(1, 2 ** 31), 0, o.sd).value : 0);
  for (const n of c.notes) { if (p.chance(o.miss)) continue; const s: Side = n.k === 'T' ? 'R' : 'L'; const t = n.t + off(); taps.push({ t, s }); if (n.k === 'D' && p.chance(o.both)) taps.push({ t: t + p.int(4, 18), s: 'R' }); }
  for (const q of c.rolls) for (let t = q.t + 10; t < q.end; t += o.roll * p.num(0.85, 1.15)) taps.push({ t, s: 'R' });
  for (const x of taps.sort((a, b) => a.t - b.t)) tapRhythm(c, r, x.t + late, x.s, lv);
  stepRhythm(c, r, c.ms + 1_000, lv); return r;
}
/** 하나도 안 틀렸을 때의 점수 (이보다 큰 결과는 자른다) */
export function rhythmMax(c: Rhythm, lv: MiniLevel): number { return playThrough(c, lv, { sd: 0, miss: 0, both: 1, roll: ROLL_GAP + 14 }, picker(1)).score; }

/** NPC 솜씨: 손 떨림 · 놓치는 비율 · 양손 덩 · 두드리는 틈 */
const NPC: Record<NpcLevel, { sd: number; miss: number; both: number; roll: number }> = { easy: { sd: 78, miss: 0.16, both: 0.25, roll: 230 }, normal: { sd: 48, miss: 0.07, both: 0.55, roll: 170 }, hard: { sd: 27, miss: 0.02, both: 0.85, roll: 130 } };
export function rhythmNpc(c: Rhythm, n: NpcLevel, lv: MiniLevel, p: Pick): number { const k = NPC[n]; const day = p.num(0.85, 1.2); const r = playThrough(c, lv, { ...k, sd: k.sd * day, miss: k.miss * day }, p); return rhPack(r.score, r.just); }

// ═══ 반주 ═══ 무엇을 언제 울리나 (소리는 sound/rhythmSound.ts). 가락은 오음계에서 시드로 짓는다
export type RhSound = { t: number; k: 'deong' | 'kung' | 'deok' | 'gideok' | 'roll' | 'gong' | 'clang' | 'tick'; g: number } | { t: number; k: 'pluck'; f: number; d: number; g: number };
/** 오음계 (솔 라 도 레 미) 의 반음 */
const SCALE = [0, 2, 5, 7, 9];
const pitch = (base: number, n: number) => base * 2 ** ((SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
const STROKE: Record<string, 'deong' | 'kung' | 'deok' | 'gideok' | 'roll' | undefined> = { D: 'deong', K: 'kung', T: 'deok', G: 'gideok', R: 'roll' };
export function songOf(c: Rhythm): RhSound[] {
  const p = picker(c.tune); const out: RhSound[] = []; const base = [196, 220, 233.08][p.int(0, 2)];
  // 장단마다 짧은 가락 둘: 가 가 나 가
  const tunes = new Map<JdName, [number, number, number][][]>();
  const phrase = (per: number, beats: number) => { let n = p.int(3, 6); const l: [number, number, number][] = []; for (let b = 0; b < beats; b++) { l.push([b * per, n, per]); n = Math.max(0, Math.min(10, n + p.of([-2, -1, -1, 1, 1, 2]))); if (per > 1 && b % 2 === 1 && p.chance(0.7)) { l.push([b * per + per - 1, n, 1]); n = Math.max(0, Math.min(10, n + p.of([-1, 1]))); } } return l; };
  let song = 0; let was: JdName | '' = '';
  c.wheels.forEach((W) => {
    const N = W.pat.length; const unit = W.ms / N; const per = N / W.beats; if (W.jd !== was && W.mode !== 'warm') { was = W.jd; song = 0; tunes.delete(W.jd); }
    for (let b = 0; b < W.beats; b++) { const t = W.at + (b * W.ms) / W.beats; if (W.mode === 'warm') { out.push({ t, k: 'tick', g: b % 4 ? 0.8 : 1.1 }); if (b >= 4) out.push({ t, k: 'kung', g: 1 }); } else if (W.mode === 'rest') out.push({ t, k: 'tick', g: b ? 0.8 : 1.1 }); else out.push({ t, k: 'clang', g: b ? 0.5 : 0.85 }); }
    if (W.mode === 'rest') { out.push({ t: W.at, k: 'gong', g: 1 }); return; }
    if (W.mode === 'warm') return;
    if (song % 2 === 0) out.push({ t: W.at, k: 'gong', g: 0.7 });
    [...W.pat].forEach((ch, k) => { const kind = STROKE[ch]; if (!kind) return; if (kind === 'roll') { let e = k + 1; while (W.pat[e] === '~') e++; for (let t = W.at + k * unit; t < W.at + e * unit - 30; t += 86) out.push({ t, k: 'roll', g: 0.7 }); } else out.push({ t: W.at + k * unit, k: kind, g: 1 }); });
    if (!tunes.has(W.jd)) tunes.set(W.jd, [phrase(per, W.beats), phrase(per, W.beats)]);
    if (W.mode === 'play') for (const [k, n, d] of tunes.get(W.jd)![song % 4 === 2 ? 1 : 0]) out.push({ t: W.at + k * unit, k: 'pluck', f: pitch(base, n), d: (d * unit) / 1000, g: 1 });
    song++;
  });
  const end = c.wheels.at(-1)!; out.push({ t: end.at + end.ms, k: 'gong', g: 1.2 }, { t: end.at + end.ms, k: 'deong', g: 1.3 }, { t: end.at + end.ms, k: 'pluck', f: pitch(base, 5), d: 0.8, g: 1.2 });
  return out.sort((a, b) => a.t - b.t);
}
