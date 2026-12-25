// 장보기 카트의 움직임: 한 대를 1/60초씩 굴린다. 내 폰 · NPC · 시험이 모두 이 셈 하나를 쓴다. 순수 함수 (화면도 네트워크도 모른다).
// 늘 저절로 달린다: 손은 방향과 「미끄럼」만. 울타리에 닿아도 튕겨 나가지 않고 따라 미끄러져서 아이도 멈추지 않는다.
import { clamp, findOn, onLap, passed, placeAt, spotAt, wrapA, type Track } from './track';

// ═══ 달리는 느낌을 바꾸고 싶으면 여기만 ═══
/** 셈 한 걸음 (ms) */
export const DT = 1000 / 60;
/** 가장 빠를 때 (m/s) · 사이다를 터뜨렸을 때 · 풀밭에서 */
export const VMAX = 20; export const VBOOST = 27; export const VGRASS = 11.5;
/** 한 번에 도는 빠르기 (rad/s): 그냥 · 미끄럼 */
const TURN = 1.25; const SLIDE = 2.05;
/** 미끄럼을 이만큼 하면 놓을 때 불꽃 힘 (ms): 작은 것 · 큰 것 */
export const CHARGE = [500, 1_200] as const;
const CHARGE_BOOST = [650, 1_250] as const;
export const SODA_MS = 1_500;
/** 참기름을 밟으면 도는 시간 · 그 뒤로 다시 안 밟는 시간 (당하고 또 당하지 않게) */
export const SPIN_MS = 950; export const SAFE_MS = 4_000;
/** 넘어졌다 일어나면 받는 밀어 주기 */
const RISE_MS = 700;
/** 청양고추 한 번 · 우산이 막아 주는 시간 · 방패연을 타는 시간과 빠르기 · 바람 발판 · 뜀틀에서 떠 있는 시간 */
export const CHILI_MS = 850; export const UMBRELLA_MS = 9_000; export const KITE_MS = 3_400; export const VKITE = 29; const PAD_MS = 900; export const PAD_R = 1.7; export const AIR_MS = 850;

export interface Kart {
  x: number; y: number;
  /** 보는 쪽 · 미끄러지는 쪽 (가는 방향) · 빠르기 · 도는 빠르기 */
  a: number; m: number; v: number; w: number;
  /** 지금까지 간 거리 (한 바퀴 = len. 출발선 앞에 서 있으면 음수) · 가운데에서 벗어난 거리 */
  S: number; d: number;
  /** 미끄럼: 0 없음 · −1 오른쪽 · 1 왼쪽, 모은 시간 */
  dr: number; ch: number;
  /** 남은 시간 (ms): 빨라짐 · 빙글 · 안 넘어짐 */
  bo: number; sp: number; safe: number;
  /** 남은 시간 (ms): 우산 · 방패연 · 뜀틀에서 떠 있음. bk 는 무엇으로 빨라졌나 (0 사이다 거품 · 1 고추 불꽃) */
  sh: number; fly: number; air: number; bk: number;
}
export interface Hands { steer: number; slide: boolean }
export type KartEvent = 'slide' | 'spark' | 'fire' | 'boost' | 'wall' | 'grass' | 'rise' | 'pad' | 'jump' | 'land' | 'down';

/** 출발 자리: 두 줄로 엇갈려 선다 */
export const gridSpot = (i: number): { S: number; d: number } => ({ S: -5 - i * 3.6, d: i % 2 ? -2.4 : 2.4 });
export function newKart(t: Track, S: number, d: number): Kart {
  const p = placeAt(t, S, d); return { x: p.x, y: p.y, a: p.a, m: p.a, v: 0, w: 0, S, d, dr: 0, ch: 0, bo: 0, sp: 0, safe: 0, sh: 0, fly: 0, air: 0, bk: 0 };
}
/** 길에서 본 방향 (0 이면 길과 나란히, ±π 면 거꾸로) */
export const headOf = (t: Track, k: Kart): number => wrapA(k.m - spotAt(t, k.S).a);
export const isSpinning = (k: Kart): boolean => k.sp > 0;
export function boost(k: Kart, ms: number, kind = 0): void { if (ms >= k.bo) k.bk = kind; k.bo = Math.max(k.bo, ms); }
/** 참기름을 밟았다. 막 넘어졌던 카트는 괜찮다 */
export function slip(k: Kart): boolean { if (k.safe > 0 || k.sp > 0) return false; k.sp = SPIN_MS; k.safe = SPIN_MS + SAFE_MS; k.dr = 0; k.ch = 0; k.bo = 0; return true; }

/** 참기름 · 수박에 닿았다: 우산이 있으면 우산이 대신 뒤집히고, 떠 있거나 막 넘어졌던 카트는 지나간다 */
export function strike(k: Kart): 'slip' | 'shield' | null { if (k.fly > 0 || k.air > 0 || k.safe > 0 || k.sp > 0) return null; if (k.sh > 0) { k.sh = 0; k.safe = 1_200; return 'shield'; } return slip(k) ? 'slip' : null; }
/** 방패연: 길을 따라 저절로 날아간다. 아무것도 안 밟고, 내리면서 한 번 밀어 준다 */
export function takeOff(k: Kart): void { k.fly = KITE_MS; k.dr = 0; k.ch = 0; k.sp = 0; k.air = 0; }
function glide(t: Track, k: Kart, dt: number, out?: KartEvent[]): void {
  const s = dt / 1000; k.v += (VKITE - k.v) * Math.min(1, 3 * s); k.S += k.v * s; k.d *= Math.exp(-1.6 * s); const p = placeAt(t, k.S, k.d); k.x = p.x; k.y = p.y; k.a = wrapA(k.a + wrapA(p.a - k.a) * Math.min(1, 9 * s)); k.m = p.a; k.w = 0;
  k.bo = Math.max(0, k.bo - dt); k.safe = Math.max(0, k.safe - DT); k.sh = Math.max(0, k.sh - DT); k.fly = Math.max(0, k.fly - dt); if (k.fly === 0) { k.a = k.m; k.safe = Math.max(k.safe, 1_500); boost(k, RISE_MS); out?.push('down'); }
}

/** 한 걸음. top = 이 카트의 빠르기 배수, help = 손을 놓으면 길을 따라가 주기.
 * rate = 경주의 빠르기 (방 규칙): 시계를 그만큼 빨리 돌린다. 그래서 도는 크기 · 미끄럼 · 아이템으로 가는 거리는 그대로고 모든 것이 빨라진다. 막아 주는 시간(우산 · 안 넘어짐)만 진짜 시간으로 잰다 */
export function stepKart(t: Track, k: Kart, h: Hands, top = 1, help = true, out?: KartEvent[], rate = 1): void {
  const dt = DT * rate; if (k.fly > 0) return glide(t, k, dt, out); const S0 = k.S;
  const s = dt / 1000; const steer = k.sp > 0 ? 0 : clamp(h.steer, -1, 1); const grass = k.air <= 0 && Math.abs(k.d) > t.half;
  // 미끄럼 시작 · 끝
  if (h.slide && k.dr === 0 && Math.abs(steer) > 0.25 && k.v > 9 && k.sp <= 0) { k.dr = Math.sign(steer); k.ch = 0; out?.push('slide'); }
  else if (k.dr !== 0 && (!h.slide || k.v < 7 || k.sp > 0)) {
    const lv = k.ch >= CHARGE[1] ? 1 : k.ch >= CHARGE[0] ? 0 : -1; if (lv >= 0 && k.sp <= 0) { boost(k, CHARGE_BOOST[lv as 0 | 1]); out?.push('boost'); }
    k.dr = 0; k.ch = 0;
  }
  // 빠르기
  let want = (k.bo > 0 ? VBOOST : grass ? VGRASS : VMAX * (1 - 0.14 * Math.abs(steer) * (k.dr ? 0.35 : 1))) * top; if (k.sp > 0) want = 5;
  k.v += (want - k.v) * Math.min(1, (want > k.v ? (k.bo > 0 ? 3.2 : 1.15) : k.sp > 0 ? 3.5 : grass ? 1.9 : 1.3) * s);
  // 방향
  const grip = clamp(k.v / 7, 0, 1); let w = steer * TURN * grip;
  if (k.dr) { w = k.dr * clamp(1.12 + 0.95 * steer * k.dr, 0.12, SLIDE) * grip; const was = k.ch; k.ch += dt * (0.55 + 0.45 * Math.max(0, steer * k.dr)); if (was < CHARGE[0] && k.ch >= CHARGE[0]) out?.push('spark'); if (was < CHARGE[1] && k.ch >= CHARGE[1]) out?.push('fire'); }
  const ahead = spotAt(t, k.S + 3 + k.v * 0.25); const off = wrapA(ahead.a - k.a);
  // 도우미: 손을 놓으면 길을 따라간다. 거꾸로 가면 누구나 돌려세운다
  if (Math.abs(off) > 1.9) w = Math.sign(off) * 2.2; else if (help && !k.dr && k.sp <= 0) w += clamp(off * 2.6 - k.d * 0.03, -1.1, 1.1) * (1 - Math.min(1, Math.abs(steer) * 1.6)) * 0.8 * grip;
  k.w += (w - k.w) * Math.min(1, 11 * s); k.a = wrapA(k.a + k.w * s);
  k.m = wrapA(k.m + wrapA(k.a - k.m) * Math.min(1, (k.sp > 0 ? 1 : k.dr ? 4.2 : 12) * s));
  // 자리
  k.x += Math.cos(k.m) * k.v * s; k.y += Math.sin(k.m) * k.v * s; const p = findOn(t, k.x, k.y, k.S); const lim = t.half + t.edge - 0.6;
  let go = p.s - onLap(t, k.S); if (go > t.len / 2) go -= t.len; else if (go < -t.len / 2) go += t.len; k.S += go; const was = Math.abs(k.d) > t.half; k.d = p.d; if (!was && Math.abs(k.d) > t.half) out?.push('grass');
  // 울타리: 길 쪽으로 밀고, 부딪힌 만큼만 느려지고, 울타리를 따라 방향을 돌린다
  if (Math.abs(k.d) > lim) {
    const e = Math.sign(k.d); const q = placeAt(t, k.S, e * lim); k.x = q.x; k.y = q.y; k.d = e * lim; const into = Math.sin(wrapA(k.m - q.a)) * e;
    if (into > 0) { if (into > 0.25) { out?.push('wall'); k.v *= 1 - 0.35 * into; } const back = q.a - e * 0.06; k.m = wrapA(k.m + wrapA(back - k.m) * 0.5); k.a = wrapA(k.a + wrapA(back - k.a) * 0.22); }
  }
  // 발판과 뜀틀 (느릿느릿 가면 안 뜬다)
  if (k.air <= 0 && k.sp <= 0) {
    for (const [at, d] of t.pads) if (Math.abs(k.d - d) < PAD_R && passed(t, S0, k.S, at)) { boost(k, PAD_MS); out?.push('pad'); }
    if (k.v > 9) for (const at of t.jumps) if (passed(t, S0, k.S, at)) { k.air = AIR_MS + dt; boost(k, AIR_MS); out?.push('jump'); }
  }
  k.bo = Math.max(0, k.bo - dt); k.safe = Math.max(0, k.safe - DT); k.sh = Math.max(0, k.sh - DT); if (k.air > 0) { k.air = Math.max(0, k.air - dt); if (k.air === 0) out?.push('land'); } if (k.sp > 0) { k.sp = Math.max(0, k.sp - dt); if (k.sp === 0) { boost(k, RISE_MS); out?.push('rise'); } }
}

/** 옆 카트와 겹치면 살짝 옆으로 비킨다. 부딪혀 튕기지 않는다 */
export function yieldTo(t: Track, k: Kart, S: number, d: number): void {
  if (k.fly > 0) return; const ds = Math.abs(k.S - S); const dd = k.d - d; if (ds > 2.4 || Math.abs(dd) > 1.7) return;
  const push = (1.7 - Math.abs(dd)) * (1 - ds / 2.4) * 2.6 * (DT / 1000) * (dd === 0 ? (k.S > S ? 1 : -1) : Math.sign(dd)); const a = spotAt(t, k.S).a; k.d += push; k.x -= Math.sin(a) * push; k.y += Math.cos(a) * push;
}

// ═══ 글자로 줄이기 ═══ 심판이 NPC 카트를 0.5초마다 적는다. 칸마다 정한 자릿수로 줄인다
const KEYS: (keyof Kart)[] = ['x', 'y', 'a', 'm', 'v', 'w', 'S', 'd', 'dr', 'ch', 'bo', 'sp', 'safe', 'sh', 'fly', 'air', 'bk'];
const UNIT = [100, 100, 1000, 1000, 100, 1000, 100, 100, 1, 1, 1, 1, 1, 1, 1, 1, 1];
export const packNums = (v: number[], unit: number[]): string => v.map((n, i) => Math.round(n * unit[i]).toString(36)).join('.');
export const unpackNums = (s: string, unit: number[]): number[] | null => { const v = s.split('.').map((x, i) => parseInt(x, 36) / unit[i]); return v.length === unit.length && v.every(Number.isFinite) ? v : null; };
export const packKart = (k: Kart): string => packNums(KEYS.map((x) => k[x]), UNIT);
export function unpackKart(s: string | undefined): Kart | null { const v = unpackNums(s ?? '', UNIT); return v && (Object.fromEntries(KEYS.map((x, i) => [x, v[i]])) as unknown as Kart); }
