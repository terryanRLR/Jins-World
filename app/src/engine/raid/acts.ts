// 대장이 하는 짓과, 그 짓이 만드는 아픈 자리(Zone). 심판은 「무엇을 · 언제 · 어디서」 한 줄만 미리 적고,
// 폰은 그것으로 바닥의 표시와 터지는 때를 스스로 셈한다. 내가 맞았는지는 내 폰이 정한다: 내 화면에서 피했으면 피한 것이다.
import { clear, dice, type Land } from '../tank/land';
import { standZ } from '../tank/drive';
import type { BossId } from './boss';

export type ActKind = 'enter' | 'walk' | 'roar' | 'daze' | 'froze' | 'kneel' | 'slam' | 'stomp' | 'beam' | 'breath' | 'bombs' | 'rush' | 'spin' | 'rain' | 'legs' | 'whirl' | 'quake';
export interface Act {
  n: number; k: ActKind; /** 시작한 때 · 모두 얼마나 · 겁주는 동안(ms) */ t: number; d: number; w: number;
  /** 처음 자리와 보는 쪽 · 끝난 자리 */ x: number; y: number; a: number; X: number; Y: number; A: number;
  /** 세기 (겹이 벗겨질수록 1 → 3) · 제비 · 노리는 자리들 */ l: number; s: number; p: number[];
  /** 갑옷이 벗겨져서 하던 것을 멈췄다 */ cut?: boolean; /** 잘리기 전의 길이: 자세와 광선은 이걸로 셈해야 잘려도 안 튄다 */ d0?: number;
}
/** 짓마다: 겁주는 동안 · 이름 · 어떻게 피하나 (시작할 때 잠깐 보인다) */
export const MOVES: Record<ActKind, { w: number; name: string; hint?: string }> = {
  enter: { w: 900, name: '' }, walk: { w: 0, name: '' }, roar: { w: 0, name: '' }, daze: { w: 0, name: '' }, froze: { w: 0, name: '' }, kneel: { w: 0, name: '' },
  slam: { w: 1_350, name: '내려찍기', hint: '빨간 자리에서 나와요' }, stomp: { w: 1_250, name: '쿵쿵 발구르기', hint: '초록 틈에 서요' }, beam: { w: 1_500, name: '빙그르르 광선', hint: '벽 뒤에 숨어요' }, breath: { w: 1_600, name: '불 뿜기', hint: '옆으로 달려요' }, bombs: { w: 1_100, name: '폭탄 비', hint: '빨간 자리에서 나와요' }, rush: { w: 1_350, name: '돌진', hint: '길에서 비켜요' },
  spin: { w: 1_250, name: '휘두르기', hint: '멀리 떨어져요' }, rain: { w: 1_300, name: '별똥별 비', hint: '빨간 자리에서 나와요' }, legs: { w: 1_350, name: '다리 내려치기', hint: '다리와 다리 사이로' }, whirl: { w: 1_000, name: '소용돌이', hint: '바깥으로 달려요' }, quake: { w: 1_350, name: '땅 뒤집기', hint: '빈 칸으로 옮겨요' },
};
/** 대장마다 겹에 따라 하는 짓 (앞의 것이 자주 나온다) */
export const PLAN: Record<BossId, ActKind[][]> = {
  robo: [['slam', 'stomp', 'bombs'], ['slam', 'beam', 'stomp', 'bombs'], ['beam', 'quake', 'slam', 'rush', 'stomp']],
  drake: [['breath', 'spin', 'bombs'], ['breath', 'rain', 'spin', 'rush'], ['rain', 'breath', 'rush', 'stomp', 'spin']],
  octo: [['legs', 'bombs', 'stomp'], ['legs', 'whirl', 'slam', 'bombs'], ['whirl', 'legs', 'beam', 'bombs', 'stomp']],
  fort: [['rush', 'bombs', 'stomp'], ['rush', 'bombs', 'quake', 'beam'], ['quake', 'rush', 'bombs', 'beam', 'stomp']],
};

export type ZoneKind = 'blast' | 'fan' | 'line' | 'wave' | 'beam' | 'cone' | 'rush' | 'burn' | 'pull';
export interface Zone {
  id: string; k: ZoneKind; act: ActKind; x: number; y: number; /** 바닥에 보이기 시작 · 아프기 시작 · 끝 */ w0: number; t: number; e: number; n: number;
  /** 바깥 · 안쪽 반지름 */ r: number; ri: number; /** 부채의 가운데와 반쪽 각도, 광선은 처음과 끝 각도 */ a: number; b: number;
  /** 두께 · 빠르기 */ w: number; v: number; /** 물결의 틈: [가운데 각도, 반쪽] */ gaps: [number, number][]; X: number; Y: number;
  /** 벽을 허문다 */ dig: boolean;
}
const TAU = Math.PI * 2; const wrap = (a: number) => a - TAU * Math.round(a / TAU);
export const LINE_L = 15; export const FAN_R = 17; export const BEAM_L = 24; export const CONE_L = 13.5; export const CONE_B = 0.35; export const WAVE_W = 0.7; export const WAVE_V = 7.8; export const STOMP_MS = 800; export const RUSH_V = 13;
/** 아픈 만큼 (보통맛에서). 탱크의 힘은 80 ~ 150 */
const HURT = { blast: 26, small: 22, wave: 18, beam: 28, cone: 11, rush: 32, line: 26, fan: 28, burn: 7, whirl: 34 };
export interface Rule { /** 아픈 만큼의 배 */ hurt: number; /** 한 번 더 쿵 · 터진 자리가 뜨겁다 */ twin: boolean; ember: boolean; R: number }

/** 이 짓이 만드는 아픈 자리들 */
export function zonesOf(c: Act, o: Rule): Zone[] {
  const out: Zone[] = []; const T = c.t + c.w; const D = c.d0 ?? c.d; const add = (k: ZoneKind, z: Partial<Zone>) => { out.push({ id: `${c.n}.${out.length}`, k, act: c.k, x: c.X, y: c.Y, w0: c.t, t: T, e: T + 60, n: 0, r: 0, ri: 0, a: 0, b: 0, w: 0, v: 0, gaps: [], X: c.X, Y: c.Y, dig: false, ...z, ...(z.n ? { n: Math.round(z.n * o.hurt) } : {}) }); };
  const d = dice(c.s * 7_919 + 13); // 물결마다 틈이 넷. 이어서 오는 물결의 틈은 조금씩만 옮겨 간다: 틈 안에서 살살 따라 돌면 된다
  const g0 = d.num() * TAU; const drift = d.chance(0.5) ? 0.27 : -0.27; const wave = (x: number, y: number, t: number, w0: number, R: number, i = 0) => add('wave', { x, y, t, w0, v: WAVE_V, e: t + (R / WAVE_V) * 1_000, r: R, w: WAVE_W, n: HURT.wave, gaps: [0, 1, 2, 3].map((k): [number, number] => [g0 + (k / 4) * TAU + (k % 2 ? 0.22 : 0) + i * drift, 0.38]) });
  const boom = (x: number, y: number, r: number, t: number, w0: number, n: number) => { add('blast', { x, y, r, t, w0, n, dig: true }); if (o.twin) add('blast', { x, y, r: r * 1.15, t: t + 950, w0: t + 150, e: t + 1_010, n: n * 0.7 }); if (o.ember || c.k === 'rain') add('burn', { x, y, r: r * 0.8, t: t + 260, w0: t, e: t + (o.ember ? 4_600 : 2_200), n: HURT.burn }); };
  switch (c.k) {
    case 'slam': boom(c.p[0], c.p[1], 3.1, T, c.t, HURT.blast); if (c.l > 1) wave(c.p[0], c.p[1], T + 60, T - 500, o.R * 0.75); break;
    case 'stomp': for (let i = 0; i < c.l; i++) wave(c.X, c.Y, T + i * STOMP_MS, i ? T + i * STOMP_MS - 700 : c.t, o.R, i); add('blast', { r: 4.3, n: HURT.small, dig: true }); break;
    case 'beam': add('beam', { a: c.p[0], b: c.p[1], r: BEAM_L, w: 0.65, n: HURT.beam, e: c.t + D - 800, w0: c.t + 300 }); break;
    case 'breath': add('cone', { a: c.p[0], b: c.p[1], r: CONE_L, w: CONE_B, n: HURT.cone, e: c.t + D - 800 }); break;
    case 'bombs': for (let i = 0; i * 2 + 1 < c.p.length; i++) boom(c.p[i * 2], c.p[i * 2 + 1], 2.2, T + 750 + i * 170, T - 250 + i * 170, HURT.small); break;
    case 'rain': for (let i = 0; i * 2 + 1 < c.p.length; i++) boom(c.p[i * 2], c.p[i * 2 + 1], 2.5, T + 1_000 + Math.floor(i / 4) * 1_150 + (i % 4) * 130, T - 250 + Math.floor(i / 4) * 1_150, HURT.small); break;
    case 'rush': add('rush', { x: c.x, y: c.y, X: c.X, Y: c.Y, w: 2.9, v: RUSH_V, n: HURT.rush, e: c.t + D - 800, dig: true }); break;
    // 안쪽을 한 번, 더 세지면 그다음은 바깥쪽: 안으로 뛰어든다
    case 'spin': add('blast', { r: 7.4, n: HURT.fan, e: T + 120 }); if (c.l > 1) add('blast', { r: 14, ri: 6.8, t: T + 1_300, w0: T + 250, e: T + 1_420, n: HURT.fan }); break;
    case 'legs': for (let v = 0; v < c.l; v++) for (let i = 0; i < 6; i++) add('line', { a: c.p[0] + (v % 2 ? TAU / 12 : 0) + (i / 6) * TAU, r: LINE_L, w: 1.15, t: T + v * 1_000, w0: v ? T + v * 1_000 - 780 : c.t, e: T + v * 1_000 + 60, n: HURT.line }); break;
    case 'whirl': add('pull', { t: c.t + 600, w0: c.t, e: c.t + D - 1_000, r: 14, v: 2.3 + c.l * 0.25 }); add('blast', { r: 6.4, t: c.t + D - 1_000, w0: c.t, e: c.t + D - 940, n: HURT.whirl }); break;
    case 'quake': for (let v = 0; v < (c.l > 1 ? 3 : 2); v++) for (let i = 0; i < 3; i++) add('fan', { a: c.p[0] + (i / 3) * TAU + (v % 2 ? TAU / 6 : 0), b: TAU / 12, r: FAN_R, t: T + v * 1_100, w0: v ? T + v * 1_100 - 900 : c.t, e: T + v * 1_100 + 60, n: HURT.fan, dig: v === 0 }); break;
  }
  if (!c.cut) return out; const end = c.t + c.d; return out.filter((z) => z.t < end).map((z) => ({ ...z, e: Math.min(z.e, end) }));
}

// ═══ 맞았나 ═══
export const waveR = (z: Zone, t: number): number => ((t - z.t) / 1_000) * z.v;
export const sweepA = (z: Zone, t: number): number => z.a + (z.b - z.a) * Math.max(0, Math.min(1, (t - z.t) / Math.max(1, z.e - z.t)));
export const breathA = (z: Zone, t: number): number => { const q = Math.max(0, Math.min(1, (t - z.t) / Math.max(1, z.e - z.t))); return z.a + (z.b - z.a) * q; };
export const rushAt = (z: Zone, t: number): [number, number] => { const L = Math.hypot(z.X - z.x, z.Y - z.y) || 1; const q = Math.max(0, Math.min(1, (((t - z.t) / 1_000) * z.v) / L)); return [z.x + (z.X - z.x) * q, z.y + (z.Y - z.y) * q]; };
export const inGap = (z: Zone, a: number): boolean => z.gaps.some(([g, b]) => Math.abs(wrap(a - g)) < b);
/** 벽 뒤에 숨었나 (땅에서 ground 만큼 위로 지나가는 것에서) */
export const hidden = (w: Land, zx: number, zy: number, x: number, y: number): boolean => !clear(w, zx, zy, 2.75, x, y, standZ(w, x, y) + 0.75);
/** t0 ~ t1 사이에 (x, y) 에 있던 탱크에 닿았나. 닿았으면 그 이름 (같은 이름은 한 번만 아프다) */
export function touch(z: Zone, t0: number, t1: number, x: number, y: number, air: boolean, w: Land): string {
  if (t1 < z.t || t0 > z.e || !z.n) return ''; const dx = x - z.x; const dy = y - z.y; const D = Math.sqrt(dx * dx + dy * dy); const a = Math.atan2(dy, dx); const t = Math.max(z.t, Math.min(z.e, t1));
  switch (z.k) {
    case 'blast': return t0 <= z.t + 40 && D < z.r + 0.25 && D > z.ri - 0.1 && !(air && z.act !== 'bombs' && z.act !== 'rain') ? z.id : '';
    case 'fan': return !air && t0 <= z.t + 40 && D < z.r && Math.abs(wrap(a - z.a)) < z.b + 0.02 ? z.id : '';
    case 'line': { if (air || t0 > z.t + 40) return ''; const q = wrap(a - z.a); return Math.abs(q) < 1.5 && D * Math.cos(q) < z.r && Math.abs(D * Math.sin(q)) < z.w + 0.35 ? z.id : ''; }
    case 'wave': { if (air) return ''; const r1 = waveR(z, t); const r0 = waveR(z, Math.max(z.t, t0)); return D < r1 + z.w * 0.6 && D > r0 - z.w * 0.6 && D < z.r && D > 0.5 && !inGap(z, a) && !hidden(w, z.x, z.y, x, y) ? z.id : ''; }
    case 'beam': { if (D > z.r) return ''; const p = sweepA(z, Math.max(z.t, t0)); const q = sweepA(z, t); const m = (p + q) / 2; const half = Math.abs(q - p) / 2 + Math.asin(Math.min(0.9, (z.w + 0.45) / Math.max(1, D))); return Math.abs(wrap(a - m)) < half && !hidden(w, z.x, z.y, x, y) ? z.id : ''; }
    case 'cone': return D < z.r && D > 1.5 && Math.abs(wrap(a - breathA(z, t))) < z.w + 0.05 && !hidden(w, z.x, z.y, x, y) ? `${z.id}.${Math.floor((t - z.t) / 420)}` : '';
    case 'burn': return !air && D < z.r + 0.1 ? `${z.id}.${Math.floor((t - z.t) / 700)}` : '';
    case 'rush': { const [px, py] = rushAt(z, t); const [qx, qy] = rushAt(z, Math.max(z.t, t0)); return Math.min((x - px) ** 2 + (y - py) ** 2, (x - qx) ** 2 + (y - qy) ** 2) < z.w * z.w ? z.id : ''; }
    default: return '';
  }
}
/** 가만히 서 있으면 언제 맞나 (ms 때). from 부터 to 까지만 본다. 안 맞으면 0 */
export function hitTime(z: Zone, x: number, y: number, from: number, to: number, w: Land): number {
  if (!z.n) return 0; const a = Math.max(from, z.t); const b = Math.min(to, z.e); if (a > b + 1) return 0; if (z.k === 'blast' || z.k === 'fan' || z.k === 'line') return from <= z.t + 40 && touch(z, z.t, z.t, x, y, false, w) ? z.t : 0;
  // 먼저 거리로 거른다
  const D = Math.hypot(x - z.x, y - z.y); if (z.k !== 'rush' && D > z.r + 0.5) return 0; if (z.k === 'wave') { const t = z.t + (D / z.v) * 1_000; return t >= a - 50 && t <= b + 50 && touch(z, t - 40, t + 40, x, y, false, w) ? t : 0; }
  for (let t = a; t <= b; t += 90) if (touch(z, t - 90, t, x, y, false, w)) return t; return 0;
}
/** 대장이 서 있는 자리와 보는 쪽 */
export function standAt(acts: Act[], t: number): { x: number; y: number; a: number; act: Act | null } {
  let c: Act | null = null; for (const v of acts) if (v.t <= t || !c) c = v; if (!c) return { x: 0, y: 0, a: 0, act: null }; const d = c.d0 ?? c.d; const u = Math.min(t - c.t, c.cut ? c.d : 1e9); const turn = Math.max(0, Math.min(1, u / Math.min(550, d))); const k = turn * turn * (3 - 2 * turn); const a = c.a + wrap(c.A - c.a) * k;
  if (c.k === 'rush') { const L = Math.hypot(c.X - c.x, c.Y - c.y) || 1; const q = Math.max(0, Math.min(1, (((u - c.w) / 1_000) * RUSH_V) / L)); return { x: c.x + (c.X - c.x) * q, y: c.y + (c.Y - c.y) * q, a, act: c }; }
  const q = c.k === 'walk' ? Math.max(0, Math.min(1, u / d)) : u < 0 ? 0 : 1; return { x: c.x + (c.X - c.x) * q, y: c.y + (c.Y - c.y) * q, a, act: c };
}
export { wrap };
