// 🛩️ 종이비행기 대작전 (세로 비행 슈팅): 60초 동안 종이접기 친구들을 날려 버리고, 쏟아지는 먹물 방울을 피한다.
// 무엇이 언제 어디서 오는지는 시드로 정해져서 모두 같다. 판은 늘 100×130, 16ms 씩 잘라 셈한다 (느린 폰도 똑같다).
// 대장은 셋(종이용 · 종이문어 · 종이호랑이) 가운데 하나가 나온다 (BOSSES).
// 하트를 다 잃어도 끝나지 않는다: 잠깐 접혔다가 다시 날아오른다 (아이 · 어르신도 끝까지). 순위는 점수로.
import type { MiniLevel } from '../miniMath';
import { iga } from '../josa';
import { picker, r2 } from './pick';
import { PLAIN, type Span } from './span';

export const SKY_W = 100;
export const SKY_H = 130;
export const SKY_MS = 60_000;
const DT = 16;
/** 맞는 크기 (그림보다 훨씬 작다: 가운데 빨간 점) */
export const PLANE_R = 1.5;
export const PLANE_V = 165;
export const PLANE_TOP = 26;
export const PLANE_BOTTOM = 124;
export const PLANE_START = { x: 50, y: 108 };
export const SAFE_MS = 1_800;
/** 하트를 다 잃으면 이만큼 쉬고 다시 */
export const DOWN_MS = 2_600;
export const SHOT_MS = 128;
export const SHOT_V = 185;
export const POWER_MAX = 4;
export const BOMB_MAX = 3;
/** 이만큼 안쪽으로 먹물이 스치면 「아슬!」 */
export const GRAZE = 4.2;
/** 이 시간 안에 또 맞히면 이어진다 */
export const CHAIN_MS = 2_600;
/** 이만큼 이어질 때마다 배수가 하나 오른다 */
export const CHAIN_STEP = 8;
export const BOSS_AT = 39_500;

export type FoeKind = 'moth' | 'crane' | 'frog' | 'boat' | 'wheel' | 'lamp' | 'boss';
export type SkyItem = 'power' | 'bomb' | 'shield';
export const FOE: Record<FoeKind, { hp: number; r: number; pts: number; stars: number }> = {
  moth: { hp: 1, r: 3.8, pts: 5, stars: 0 }, crane: { hp: 3, r: 4.8, pts: 10, stars: 1 }, frog: { hp: 7, r: 5.4, pts: 20, stars: 2 }, boat: { hp: 9, r: 6.2, pts: 25, stars: 2 },
  wheel: { hp: 34, r: 8.4, pts: 80, stars: 6 }, lamp: { hp: 5, r: 5.2, pts: 15, stars: 0 }, boss: { hp: 300, r: 15, pts: 500, stars: 16 },
};
/** 대장 셋: 씨앗으로 정해져서 모두 같은 대장을 만난다. 움직임과 먹물이 저마다 다르다 */
export type BossId = 0 | 1 | 2;
export const BOSSES: Record<BossId, { name: string; emoji: string }> = { 0: { name: '종이용', emoji: '🐉' }, 1: { name: '종이문어', emoji: '🐙' }, 2: { name: '종이호랑이', emoji: '🐯' } };
export const bossOf = (seed: number): BossId => ((Math.abs(Math.floor(seed)) % 3) as BossId);
export const SKY_POINT = { star: 10, graze: 3, grazeMax: 200, item: 50 } as const;

/** 움직임: 시각 t 에 어디 있는지 바로 셈한다 */
export interface Foe {
  id: number;
  k: FoeKind;
  t: number;
  x: number;
  y: number;
  /** wave 물결치며 내려옴 · hold 내려와서 머물다 감 */
  m: 'wave' | 'hold';
  vx: number;
  vy: number;
  amp: number;
  /** 물결 빠르기 (1초에 라디안) · 처음 자리 */
  w: number;
  ph: number;
  /** hold: 머무는 초 */
  stay: number;
  item?: SkyItem;
  /** 색 번호 (그림) */
  c: number;
  /** 대장을 물리친 뒤에만 나오는 축하 손님 (안 쏜다) */
  party?: boolean;
  /** 대장이면 누구인지 */
  b?: BossId;
}
export interface SkyWave { t: number; name: string }
export interface SkyCourse { foes: Foe[]; waves: SkyWave[]; /** 이번 판의 길이 */ ms: number; /** 목숨제: 하트를 다 잃으면 끝난다 */ life: boolean }
/** 긴 판은 1분짜리 하늘을 이어 붙인다. 하늘마다 대장이 바뀌고, 친구들이 늘고, 먹물이 빨라진다 */
const stageOf = (t: number) => Math.floor(Math.max(0, t) / SKY_MS);
const inkOf = (lv: MiniLevel, c: SkyCourse, t: number) => PLAN[lv].ink * (1 + Math.min(4, stageOf(t)) * (c.life ? 0.12 : 0.05));

const PLAN: Record<MiniLevel, { hearts: number; many: number; ink: number; rate: number; boss: number; bombs: number }> = {
  easy: { hearts: 4, many: 0.75, ink: 27, rate: 1.75, boss: 230, bombs: 2 },
  normal: { hearts: 3, many: 1, ink: 36, rate: 1, boss: 350, bombs: 1 },
  hard: { hearts: 3, many: 1.3, ink: 45, rate: 0.68, boss: 430, bombs: 1 },
};
export const skyPlan = (lv: MiniLevel) => PLAN[lv];
export const foeHp = (f: Foe, lv: MiniLevel) => (f.k === 'boss' ? PLAN[lv].boss : FOE[f.k].hp);

const memo = new Map<string, SkyCourse>();
export function skyCourse(seed: number, lv: MiniLevel, sp: Span = PLAIN): SkyCourse {
  const key = `${seed}:${lv}:${sp.ms}:${sp.life}`; let c = memo.get(key);
  if (!c) { if (memo.size > 8) memo.clear(); c = makeSky(seed, lv, sp); memo.set(key, c); }
  return c;
}

export function makeSky(seed: number, lv: MiniLevel, sp: Span = PLAIN): SkyCourse {
  const ms = sp.ms || SKY_MS; const n = Math.max(1, Math.ceil(ms / SKY_MS)); const foes: Foe[] = []; const waves: SkyWave[] = [];
  for (let i = 0; i < n; i++) {
    const s = oneSky(seed + i * 7_919 * (i ? 3 : 1), lv, 1 + i * (sp.life ? 0.28 : 0.08), bossOf(seed + i), i === n - 1); const from = i * SKY_MS;
    if (i) waves.push({ t: from + 150, name: `${i + 1}번째 하늘! 더 거세져요` });
    for (const f of s.foes) if (from + f.t < ms) foes.push({ ...f, t: from + f.t }); for (const w of s.waves) if (from + w.t < ms) waves.push({ ...w, t: from + w.t });
  }
  foes.sort((a, b) => a.t - b.t); foes.forEach((f, i) => { f.id = i; }); return { foes, waves, ms, life: sp.life };
}
/** 1분짜리 하늘 하나 */
function oneSky(seed: number, lv: MiniLevel, more: number, boss: BossId, last: boolean): { foes: Foe[]; waves: SkyWave[] } {
  const p = picker(seed); const many = PLAN[lv].many * more; const foes: Foe[] = [];
  const add = (k: FoeKind, t: number, x: number, y: number, o: Partial<Foe> = {}) => {
    foes.push({ id: 0, k, t: Math.round(t), x: r2(x), y: r2(y), m: 'wave', vx: 0, vy: 26, amp: 0, w: 0, ph: 0, stay: 0, c: p.int(0, 5), ...o });
  };
  const n = (v: number) => Math.max(2, Math.round(v * many));
  // ── 무리마다 한 가지 모양 ──
  const moths = (t: number) => { const x = p.num(28, 72); const amp = p.num(18, 24); const dir = p.of([-1, 1]); const c = p.int(0, 5); const k = n(9); for (let i = 0; i < k; i++) add('moth', t + i * 210, x, -5, { vy: 34, amp: amp * dir, w: 2.3, c }); };
  const vee = (t: number) => { const x = p.num(34, 66); const c = p.int(0, 5); const k = n(5); for (let i = 0; i < k; i++) { const s = i - (k - 1) / 2; add('crane', t + Math.abs(s) * 330, x + s * 11, -6, { vy: 25, amp: 5, w: 1.6, c }); } };
  const frogs = (t: number) => { const k = n(3); for (let i = 0; i < k; i++) add('frog', t + p.int(0, 700), 14 + (72 * (i + 0.5)) / k, -6, { vy: 19, amp: p.num(5, 9), w: 2.6, ph: i * 2 }); };
  const boats = (t: number) => { const k = n(3); for (let i = 0; i < k; i++) { const side = i % 2 ? 1 : -1; add('boat', t + i * 850, side < 0 ? -8 : 108, 16 + (i % 3) * 13, { vx: -side * 19, vy: 1.5, amp: 0 }); } };
  const wheel = (t: number, x = p.num(28, 72)) => add('wheel', t, x, -9, { m: 'hold', vy: p.num(28, 38), amp: 14, w: 0.9, stay: 6.5 });
  const gates = (t: number) => { const c = p.int(0, 5); const k = n(4); for (let i = 0; i < k; i++) for (const s of [-1, 1]) add('crane', t + i * 420, 50 + s * 41, -6, { vx: -s * 9, vy: 24, c }); };
  const run = (list: ((t: number) => void)[], from: number, gap: number) => p.shuffle(list).forEach((f, i) => f(from + i * gap));
  // 몸풀기 → 옆구리 → 한꺼번에 → 대장
  run([moths, vee, frogs], 1_400, 3_700);
  run([boats, (t) => wheel(t), gates], 12_800, 4_300);
  run([(t) => { vee(t); frogs(t + 900); }, (t) => { wheel(t); moths(t + 700); }, (t) => { boats(t); gates(t + 1_000); }], 25_600, 4_300);
  // 종이등: 터뜨리면 아이템. 첫 번째는 늘 힘
  const bag = p.shuffle<SkyItem>(['power', 'power', 'bomb', 'shield']);
  const lamp = (t: number, item: SkyItem) => add('lamp', t, p.num(20, 80), -7, { vy: 21, amp: 9, w: 1.2, ph: p.num(0, 6), item });
  lamp(3_800, 'power'); [10_800, 17_600, 24_600, 32_500].forEach((t, i) => lamp(t, bag[i])); lamp(38_600, 'power'); lamp(47_500, p.of(['bomb', 'shield'])); lamp(54_000, 'power');
  add('boss', BOSS_AT, 50, -18, { m: 'hold', vy: 32, amp: 25, w: 0.62, stay: last ? 99 : (SKY_MS - BOSS_AT) / 1000 - 2.4, c: p.int(0, 2), b: boss }); // 뒤에 하늘이 더 있으면 못 이긴 대장은 날아간다
  // 대장이 진 뒤의 축하 행렬
  for (let t = BOSS_AT + 3_000, i = 0; t < SKY_MS - 1_800; t += 620, i++) add(i % 5 === 4 ? 'crane' : 'moth', t, 50 + 34 * Math.sin(i * 0.9), -5, { vy: 38, amp: 7, w: 2, c: i % 6, party: true });
  return { foes, waves: [{ t: 12_300, name: '옆에서도 와요!' }, { t: 25_100, name: '한꺼번에 몰려와요!' }, { t: BOSS_AT - 900, name: `대장 ${iga(BOSSES[boss].name)} 나타났다!` }] };
}

const HOLD_IN = 1.1;
/** 종이호랑이의 한 바퀴(초): 어슬렁거리다 → 웅크리고 → 뛰어내려 → 버티고 → 올라간다. 뛰어내리는 자리는 웅크릴 때 보여 준다 */
export const TIGER = { prowl: 4.2, crouch: 5.1, land: 5.45, stay: 5.8, all: 6.8, floor: 101 } as const;
export type TigerStep = 'in' | 'prowl' | 'crouch' | 'leap' | 'land' | 'climb';
/** 지금 무엇을 하나 · 그 동작이 얼마나 됐나(0 ~ 1) · 어슬렁거린 초 */
export function tigerAt(f: Foe, t: number): { step: TigerStep; k: number; walk: number } {
  const h = (t - f.t) / 1000 - HOLD_IN; if (h < 0) return { step: 'in', k: 0, walk: 0 };
  const n = Math.floor(h / TIGER.all); const c = h - n * TIGER.all; const walk = n * TIGER.prowl + Math.min(c, TIGER.prowl); const at = (a: number, b: number) => (c - a) / (b - a);
  if (c < TIGER.prowl) return { step: 'prowl', k: at(0, TIGER.prowl), walk }; if (c < TIGER.crouch) return { step: 'crouch', k: at(TIGER.prowl, TIGER.crouch), walk }; if (c < TIGER.land) return { step: 'leap', k: at(TIGER.crouch, TIGER.land), walk };
  return c < TIGER.stay ? { step: 'land', k: at(TIGER.land, TIGER.stay), walk } : { step: 'climb', k: at(TIGER.stay, TIGER.all), walk };
}
/** 시각 t 의 자리. 떠났거나 아직이면 null */
export function foeAt(f: Foe, t: number): { x: number; y: number } | null {
  const s = (t - f.t) / 1000; if (s < 0) return null;
  const R = FOE[f.k].r; let x = f.x + f.vx * s; let y: number;
  if (f.m === 'hold') {
    const q = Math.min(1, s / HOLD_IN); y = f.y + (f.vy - f.y) * (1 - (1 - q) ** 3); const h = s - HOLD_IN;
    if (h > 0 && f.b === 1) { x += 28 * Math.sin(0.55 * h); y += 8 * Math.sin(1.1 * h); } // 문어: 여덟 자를 그리며 떠다닌다
    else if (h > 0 && f.b === 2) { const q2 = tigerAt(f, t); x += 30 * Math.sin(0.85 * q2.walk); y += q2.step === 'crouch' ? -5 * Math.sin(q2.k * Math.PI * 0.5) : q2.step === 'leap' ? -5 + (TIGER.floor - f.vy + 5) * q2.k ** 1.6 : q2.step === 'land' ? TIGER.floor - f.vy : q2.step === 'climb' ? (TIGER.floor - f.vy) * (1 - q2.k) ** 2 : 0; }
    else if (h > 0) x += f.amp * Math.sin(f.w * h); if (h > f.stay) y -= 42 * (h - f.stay) ** 1.4;
    if (y < -R - 4 && h > 0) return null;
  } else { x += f.amp * (Math.sin(f.w * s + f.ph) - Math.sin(f.ph)); y = f.y + f.vy * s; if (y > SKY_H + R) return null; }
  if ((f.vx > 0 && x > SKY_W + R + 2) || (f.vx < 0 && x < -R - 2)) return null;
  return { x, y };
}

export interface Ink { x: number; y: number; vx: number; vy: number; r: number; c: number; g?: boolean; /** 큰 방울: 이때 작은 방울로 흩어진다 */ pop?: number }
export interface Shot { x: number; y: number; vx: number; vy: number; d: number }
export interface Drop { k: 'star' | SkyItem; x: number; y: number; vx: number; vy: number; pull?: boolean }
export interface Live { f: Foe; hp: number; n: number; m: number; x: number; y: number; hit: number }
export interface SkyRun {
  t: number;
  x: number;
  y: number;
  hp: number;
  safe: number;
  /** 접혀서 쉬는 중이면 다시 날 때 */
  down: number;
  shield: boolean;
  power: number;
  bombs: number;
  /** 폭죽이 퍼지기 시작한 때 */
  boom: number;
  score: number;
  chain: number;
  chainAt: number;
  best: number;
  kills: number;
  graze: number;
  crashes: number;
  boss: 'no' | 'here' | 'down';
  /** 물리친 대장 */
  wins: number;
  live: Live[];
  ink: Ink[];
  shots: Shot[];
  drops: Drop[];
  next: number;
  fireAt: number;
  over: boolean;
}
export type SkyEvent = { type: 'shot' | 'tick' | 'kill' | 'star' | 'item' | 'graze' | 'hurt' | 'block' | 'crash' | 'back' | 'boom' | 'boss' | 'bossDown' | 'rage' | 'growl' | 'stomp' | 'split' | 'up' | 'over'; x: number; y: number; k?: FoeKind; item?: SkyItem; n?: number; c?: number };

export const startSky = (lv: MiniLevel): SkyRun => ({
  t: 0, ...PLANE_START, hp: PLAN[lv].hearts, safe: 0, down: 0, shield: false, power: 1, bombs: PLAN[lv].bombs, boom: -9_999, score: 0, chain: 0, chainAt: 0, best: 0, kills: 0, graze: 0, crashes: 0,
  boss: 'no', wins: 0, live: [], ink: [], shots: [], drops: [], next: 0, fireAt: 0, over: false,
});
export const chainMult = (chain: number) => 1 + Math.min(4, Math.floor(chain / CHAIN_STEP));
/** 결과 숫자: 점수 × 2 + 대장을 이겼나 (순위는 점수로, 같으면 대장을 이긴 쪽) */
export const skyPack = (r: Pick<SkyRun, 'score' | 'boss'> & { wins?: number }) => r.score * 2 + (r.boss === 'down' || r.wins ? 1 : 0);

/** 하다가 다시 들어온 폰: 지난 친구들은 건너뛰고 지금부터 */
export function skipSky(r: SkyRun, c: SkyCourse, t: number): void {
  r.t = Math.floor(t / DT) * DT; r.safe = r.t + SAFE_MS; r.fireAt = r.t; while (r.next < c.foes.length && c.foes[r.next].t < r.t - 6_000 && c.foes[r.next].k !== 'boss') r.next++;
}

const INK_MAX = 170;
/** 친구들이 먹물을 뿌리는 법: 첫 발까지 ms · 다음 발까지 ms */
const FIRE: Partial<Record<FoeKind, [number, number]>> = { crane: [1_300, 2_600], frog: [900, 1_900], boat: [700, 850], wheel: [1_300, 260] };

/** 먹물을 쏘는 사이. 목숨제는 늦게 나온 친구일수록 자주 쏜다 */
const rateOf = (lv: MiniLevel, c: SkyCourse, f: Foe) => PLAN[lv].rate * (c.life ? Math.max(0.5, 1 - (f.t / 60_000) * 0.22) : 1);
export function stepSky(r: SkyRun, c: SkyCourse, lv: MiniLevel, goal: { x: number; y: number }, to: number, wantBoom = false): SkyEvent[] {
  const out: SkyEvent[] = []; const plan = PLAN[lv]; const S = DT / 1000; let press = wantBoom;
  const ink = (x: number, y: number, a: number, v: number, rad: number, col: number, pop?: number) => { if (r.ink.length < INK_MAX) r.ink.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rad, c: col, ...(pop ? { pop } : {}) }); };
  const aim = (x: number, y: number) => Math.atan2(r.y - y, r.x - x);
  const stars = (x: number, y: number, n: number) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * (n > 8 ? 0.4 : 0.55); const v = 16 + ((i * 7) % 5) * 4; r.drops.push({ k: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v }); } };
  const kill = (q: Live) => {
    const { f } = q; const info = FOE[f.k]; r.kills++; r.chain++; r.chainAt = r.t; r.best = Math.max(r.best, r.chain); const m = chainMult(r.chain); const gain = info.pts * m; r.score += gain;
    if (r.chain % CHAIN_STEP === 0 && r.chain <= CHAIN_STEP * 4) out.push({ type: 'up', x: r.x, y: r.y, n: m });
    stars(q.x, q.y, info.stars); if (f.item) r.drops.push({ k: f.item, x: q.x, y: q.y, vx: 0, vy: -14 });
    if (f.k === 'boss') { r.boss = 'down'; r.wins++; r.ink = []; for (const l of r.live) if (l !== q) l.hp = Math.min(l.hp, 0.5); out.push({ type: 'bossDown', x: q.x, y: q.y, n: gain, k: f.k, c: f.c }); } else out.push({ type: 'kill', x: q.x, y: q.y, k: f.k, n: gain, c: f.c });
  };
  const hurtFoe = (q: Live, d: number) => { if (q.hp <= 0) return; const was = q.hp; q.hp -= d; q.hit = r.t; if (q.f.k === 'boss') { r.score += Math.max(0, Math.ceil(was) - Math.max(0, Math.ceil(q.hp))); const M = plan.boss; for (const e of [0.66, 0.33]) if (was > M * e && q.hp <= M * e && q.hp > 0) out.push({ type: 'rage', x: q.x, y: q.y }); } if (q.hp <= 0) kill(q); };
  type Every = (ms: number, key: 'n' | 'm', fn: (i: number) => void) => void; const three = (a: number, b: number, d: number) => (lv === 'easy' ? a : lv === 'normal' ? b : d);
  // 종이문어: 한 군데만 뚫린 먹물 커튼 → 구불구불한 두 줄기와 터지는 큰 방울 → 커튼과 소용돌이
  const octopus = (q: Live, left: number, v: number, col: number, every: Every) => {
    const curtain = (i: number) => { const gap = 50 + 34 * Math.sin(i * 2.4 + q.f.c * 2); const half = three(18, 14, 11.5); for (let x = 3; x <= 97; x += 7.8) if (Math.abs(x - gap) > half) ink(x, 1, Math.PI / 2, v * 0.78, 1.9, col); };
    if (left > 0.66) { every(2_000, 'n', curtain); every(1_150, 'm', () => ink(q.x, q.y + 9, aim(q.x, q.y), v * 1.15, 1.8, col + 1)); }
    else if (left > 0.33) { every(135, 'n', (i) => { for (const s of [-1, 1]) ink(q.x + s * 11, q.y + 8, Math.PI / 2 + s * 0.62 * Math.sin(i * 0.17), v * 0.95, 1.6, col + (s > 0 ? 1 : 0)); }); every(1_900, 'm', () => ink(q.x, q.y + 9, aim(q.x, q.y), v * 0.85, 3.9, col + 2, r.t + 1_250)); }
    else { every(2_300, 'n', curtain); every(230, 'm', (i) => ink(q.x, q.y + 4, i * 0.55, v * 0.8, 1.7, col + 1)); }
  };
  // 종이호랑이: 발톱 자국 네 줄. 웅크렸다 뛰어내리면 바닥에서 먹물이 튄다. 화나면 줄무늬 비, 더 화나면 「어흥」 고리(양옆에 틈이 있다)
  const tiger = (q: Live, left: number, v: number, col: number, every: Every) => {
    const now2 = tigerAt(q.f, r.t).step; const was = tigerAt(q.f, r.t - DT).step;
    if (now2 === 'crouch' && was === 'prowl') out.push({ type: 'growl', x: q.x, y: TIGER.floor }); if (now2 === 'land' && was === 'leap') { out.push({ type: 'stomp', x: q.x, y: q.y }); const k = three(9, 13, 17); for (let i = 0; i < k; i++) ink(q.x, q.y, ((i + 0.5) / k) * Math.PI * 2, v * 0.85, 1.7, col); }
    if (now2 !== 'prowl') return;
    const claw = () => { const a = aim(q.x, q.y); for (const o of [-10.5, -3.5, 3.5, 10.5]) for (const w of lv === 'easy' ? [1.35] : [1.45, 1.3]) ink(q.x - Math.sin(a) * o, q.y + 6 + Math.cos(a) * o, a, v * w, 1.6, col); };
    if (left > 0.66) every(1_250, 'n', claw);
    else if (left > 0.33) { every(1_500, 'n', claw); every(420, 'm', (i) => { const o = 7 + (i % 4) * 8; for (const s of [-1, 1]) ink(q.x + s * o, q.y, Math.PI / 2, v, 1.6, col + 1); }); }
    else { every(1_350, 'n', (i) => { const k = three(14, 20, 26); const hole = aim(q.x, q.y) + (i % 2 ? 0.42 : -0.42); for (let j = 0; j < k; j++) { const a = (j / k) * Math.PI * 2; const d = Math.abs(((a - hole + Math.PI * 5) % (Math.PI * 2)) - Math.PI); if (d > three(0.4, 0.32, 0.26)) ink(q.x, q.y + 4, a, v * 0.95, 1.8, col + 1); } }); every(1_900, 'm', claw); }
  };
  const boom = () => { r.bombs--; r.boom = r.t; r.ink = []; r.safe = Math.max(r.safe, r.t + 1_400); out.push({ type: 'boom', x: r.x, y: r.y }); for (const q of [...r.live]) if (q.y > -4) hurtFoe(q, q.f.k === 'boss' ? plan.boss * 0.1 : 16); };
  const hurt = () => {
    if (r.shield) { r.shield = false; r.safe = r.t + 1_100; out.push({ type: 'block', x: r.x, y: r.y }); r.ink = r.ink.filter((b) => Math.hypot(b.x - r.x, b.y - r.y) > 20); return; }
    // 쉬움: 폭죽이 남아 있으면 저절로 터져서 지켜 준다
    if (lv === 'easy' && r.bombs > 0) { boom(); return; }
    r.hp--; r.chain = 0; r.power = Math.max(1, r.power - 1); r.safe = r.t + SAFE_MS; r.ink = r.ink.filter((b) => Math.hypot(b.x - r.x, b.y - r.y) > 26);
    if (r.hp > 0) { out.push({ type: 'hurt', x: r.x, y: r.y, n: r.hp }); return; }
    r.crashes++; out.push({ type: 'crash', x: r.x, y: r.y }); if (c.life) { r.over = true; return; } r.down = r.t + DOWN_MS;
  };

  while (!r.over && r.t + DT <= to) {
    r.t += DT; const t = r.t;
    // ── 비행기 ──
    if (r.down) {
      if (t >= r.down) { r.down = 0; r.hp = plan.hearts; r.x = PLANE_START.x; r.y = SKY_H; r.safe = t + 2_200; r.bombs = Math.max(1, r.bombs); out.push({ type: 'back', x: r.x, y: r.y }); }
    } else {
      const dx = goal.x - r.x; const dy = goal.y - r.y; const d = Math.hypot(dx, dy); const step = PLANE_V * S;
      if (d <= step) { r.x = goal.x; r.y = goal.y; } else { r.x += (dx / d) * step; r.y += (dy / d) * step; }
      r.x = Math.max(3, Math.min(SKY_W - 3, r.x)); r.y = Math.max(PLANE_TOP, Math.min(PLANE_BOTTOM, r.y));
      if (press && r.bombs > 0) boom();
      if (t >= r.fireAt) {
        r.fireAt = t + SHOT_MS; const y = r.y - 5; const s = (x: number, a: number, d2 = 1) => r.shots.push({ x: r.x + x, y: y + Math.abs(x) * 0.5, vx: Math.sin(a) * SHOT_V, vy: -Math.cos(a) * SHOT_V, d: d2 });
        s(-1.7, 0); s(1.7, 0); if (r.power >= 2) s(0, 0); if (r.power >= 3) { s(-3, -0.16); s(3, 0.16); } if (r.power >= 4) { s(-9, 0); s(9, 0); }
        out.push({ type: 'shot', x: r.x, y });
      }
    }
    press = false;
    if (r.chain && t - r.chainAt > CHAIN_MS) r.chain = 0;
    // ── 새로 온 친구들 ──
    while (r.next < c.foes.length && c.foes[r.next].t <= t) { const f = c.foes[r.next++]; if (f.party && r.boss !== 'down') continue; if (f.k === 'boss') { r.boss = 'here'; out.push({ type: 'boss', x: f.x, y: f.y }); } r.live.push({ f, hp: foeHp(f, lv), n: 0, m: 0, x: f.x, y: f.y, hit: -999 }); }
    for (const q of r.live) {
      const at = foeAt(q.f, t); if (!at) { q.hp = 0; continue; } q.x = at.x; q.y = at.y; const age = t - q.f.t; const col = q.f.c;
      if (q.f.party || r.down) continue;
      if (q.f.k === 'boss') {
        if (age < 1_500) continue; const left = q.hp / plan.boss; const v = inkOf(lv, c, r.t); const every = (ms: number, key: 'n' | 'm', fn: (i: number) => void) => { const due = Math.floor((age - 1_500) / (ms * Math.sqrt(rateOf(lv, c, q.f)))); const was = q[key]; q[key] = due; if (due > was) fn(due); }; // 화가 나서 뿌리는 사이가 길어지면 세던 수가 줄어든다: 거기서부터 다시 센다
        if (q.f.b === 1) octopus(q, left, v, col, every); else if (q.f.b === 2) tiger(q, left, v, col, every);
        else if (left > 0.66) { every(1_050, 'n', () => { const a = aim(q.x, q.y); for (let i = -2; i <= 2; i++) ink(q.x, q.y + 8, a + i * 0.26, v * 1.1, 1.9, col); }); every(430, 'm', (i) => ink(q.x + (i % 2 ? 13 : -13), q.y + 2, Math.PI / 2, v * 0.9, 1.6, col + 1)); }
        else if (left > 0.33) { every(150, 'n', (i) => { const a = i * 0.41; ink(q.x, q.y + 3, a, v * 0.85, 1.7, col); if (lv !== 'easy') ink(q.x, q.y + 3, a + Math.PI, v * 0.85, 1.7, col + 1); }); }
        else { every(1_350, 'n', (i) => { const k = lv === 'easy' ? 12 : lv === 'normal' ? 18 : 24; for (let j = 0; j < k; j++) ink(q.x, q.y + 3, ((j + (i % 2) / 2) / k) * Math.PI * 2, v * 0.85, 1.8, col); }); every(900, 'm', () => { const a = aim(q.x, q.y); for (let i = -1; i <= 1; i++) ink(q.x, q.y + 8, a + i * 0.16, v * 1.35, 1.6, col + 1); }); }
        continue;
      }
      const fire = FIRE[q.f.k]; if (!fire || q.y < 2 || q.y > 84) continue;
      const due = Math.floor((age - fire[0] - (q.f.id % 5) * 130) / (fire[1] * rateOf(lv, c, q.f))) + 1; if (due <= q.n) continue; q.n = due; const v = inkOf(lv, c, r.t);
      if (q.f.k === 'crane') { if (q.f.id % 2 === 0 || lv === 'hard') ink(q.x, q.y + 3, aim(q.x, q.y), v, 1.6, col); }
      else if (q.f.k === 'frog') { const a = aim(q.x, q.y); for (const s of lv === 'easy' ? [0] : [-0.24, 0, 0.24]) ink(q.x, q.y + 3, a + s, v, 1.7, col); }
      else if (q.f.k === 'boat') ink(q.x, q.y + 4, Math.PI / 2, v * 1.05, 1.8, col);
      else for (let i = 0; i < 2; i++) ink(q.x, q.y, due * 0.52 + i * Math.PI, v * 0.8, 1.6, col);
    }
    // ── 내 총알 ──
    for (const s of r.shots) { s.x += s.vx * S; s.y += s.vy * S; for (const q of r.live) if (q.hp > 0 && q.y > -3 && Math.hypot(q.x - s.x, q.y - s.y) < FOE[q.f.k].r + 1.1) { s.y = -99; out.push({ type: 'tick', x: s.x, y: q.y + FOE[q.f.k].r * 0.5 }); hurtFoe(q, s.d); break; } }
    r.shots = r.shots.filter((s) => s.y > -4 && s.x > -3 && s.x < SKY_W + 3);
    // ── 먹물과 부딪힘 ──
    const can = !r.down && t >= r.safe; let hit = false;
    for (const b of r.ink.filter((o) => o.pop && t >= o.pop)) { const k = three(6, 8, 10); out.push({ type: 'split', x: b.x, y: b.y }); r.ink = r.ink.filter((o) => o !== b); for (let i = 0; i < k; i++) ink(b.x, b.y, (i / k) * Math.PI * 2, inkOf(lv, c, r.t) * 0.8, 1.5, b.c); }
    for (const b of r.ink) { b.x += b.vx * S; b.y += b.vy * S; if (!can || hit) continue; const d = Math.hypot(b.x - r.x, b.y - r.y) - b.r - PLANE_R; if (d < 0) { hit = true; b.y = 999; } else if (d < GRAZE && !b.g) { b.g = true; if (r.graze < SKY_POINT.grazeMax * (1 + stageOf(t))) { r.graze++; r.score += SKY_POINT.graze; out.push({ type: 'graze', x: r.x, y: r.y }); } } }
    if (can && !hit) for (const q of r.live) if (q.hp > 0 && !q.f.party && Math.hypot(q.x - r.x, q.y - r.y) < FOE[q.f.k].r * 0.75 + PLANE_R) { hit = true; hurtFoe(q, 8); break; }
    if (hit && !r.over) hurt();
    r.ink = r.ink.filter((b) => b.y < SKY_H + 4 && b.y > -8 && b.x > -5 && b.x < SKY_W + 5);
    r.live = r.live.filter((q) => q.hp > 0);
    // ── 떨어지는 것: 가까우면 끌려온다 ──
    for (const d of r.drops) {
      const gap = Math.hypot(d.x - r.x, d.y - r.y); if (!r.down && gap < (d.k === 'star' ? 19 : 14)) d.pull = true;
      if (d.pull && !r.down) { const v = 120 * S; d.x += ((r.x - d.x) / Math.max(gap, 0.01)) * Math.min(v, gap); d.y += ((r.y - d.y) / Math.max(gap, 0.01)) * Math.min(v, gap); } else { d.vx *= 0.985; d.vy += ((d.k === 'star' ? 26 : 19) - d.vy) * 1.7 * S; d.x = Math.max(4, Math.min(SKY_W - 4, d.x + d.vx * S)); d.y += d.vy * S; }
      if (r.down || gap > 5.5) continue;
      d.y = 999; if (d.k === 'star') { r.score += SKY_POINT.star; out.push({ type: 'star', x: r.x, y: r.y }); continue; }
      const full = d.k === 'power' ? r.power >= POWER_MAX : d.k === 'bomb' ? r.bombs >= BOMB_MAX : r.shield;
      if (full) r.score += SKY_POINT.item; else if (d.k === 'power') r.power++; else if (d.k === 'bomb') r.bombs++; else r.shield = true;
      out.push({ type: 'item', x: r.x, y: r.y, item: d.k, n: full ? SKY_POINT.item : 0 });
    }
    r.drops = r.drops.filter((d) => d.y < SKY_H + 6);
    if (!r.over && t + DT > c.ms) { r.over = true; out.push({ type: 'over', x: r.x, y: r.y }); }
  }
  return out;
}

/** 지난 시간 안에 낼 수 있는 가장 큰 결과 숫자 (말이 안 되는 결과를 자른다) */
export function skyMax(c: SkyCourse, lv: MiniLevel, t: number): number {
  let v = SKY_POINT.graze * SKY_POINT.grazeMax * (1 + stageOf(Math.min(t, c.ms - 1))); let boss = 0;
  for (const f of c.foes) { if (f.t > t) break; v += FOE[f.k].pts * 5 + FOE[f.k].stars * SKY_POINT.star + (f.item ? SKY_POINT.item : 0); if (f.k === 'boss') { v += PLAN[lv].boss; boss = 1; } }
  return v * 2 + boss;
}
