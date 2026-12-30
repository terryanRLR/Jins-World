// 콩알총 대소동이 돌아가는 셈. 심판과 모든 폰이 이 코드 하나로 같은 들판을 굴린다. 순수 코드.
// 폰이 나누는 것은 사람마다 「이 박자에 어느 쪽으로 걸었나」 한 글자뿐이다 (Keys). 먹깨비 수백 마리 · 콩알 · 누가 잡았나는 하나도 안 보낸다:
// 같은 글자를 넣으면 어느 폰에서나 같은 들판이 나온다. 그래서 셈에는 정수 자리 · 사칙연산 · Math.sqrt 만 쓰고, 난수는 번호로 뽑는다.
// 심판이 방에 적는 때(열 박자마다)에는 자리를 거칠게 맞춰서(tidy) 짧은 글로 적어도 똑같이 이어지게 한다.
import { ARMS, BAG, BOMBER, BOSS_MORE, COS, DIRS, DRAGON, FAT, FIELD, FLOORS, FOES, GRIND, GUARD, HORN, LAYER, LID, MALLET, MOLE, RUNNER, SEC, SHIELD, SHOTS, SIN, SPAN, SPIT, TASTES, THUNDER, U, dirOf, floorsOf, hash, isBoss, lvOf, modsOf, rocksOf, waveOf, type Arm, type Field, type Floor, type Gear, type Mods, type Rock, type Shot, type Taste, type Wave } from './data';
import { steer } from './bot';
import type { NpcLevel } from '../types';

export interface Env { seed: number; /** 몇 번째 물결인가 (0부터) */ stage: number; /** WAVES 의 번호 */ wave: number; field: Field; gear: Gear[]; level: NpcLevel[]; taste: Taste; /** 남은 「다 같이 일어나기」 */ spare: number }
/** 한 물결 동안 안 바뀌는 것을 미리 셈해 둔 것 */
export interface Plan { e: Env; n: number; mods: Mods[]; arms: { a: Arm; i: number; s: Shot }[][]; rocks: Rock[]; hearts: number[]; walk: number[]; cap: number; end: number; hp: number; boss: number; W: Wave; /** 바닥: 얼음판 · 얕은 물 · 무지개 구름 */ floors: Floor[]; me: number; /** 먹깨비가 느려지는 칸 (1 이면 바닥 위) */ wet: Uint8Array | null; foe: number; /** 먹깨비의 빠르기 */ quick: number }

export const PLAYER_R = 300; const WALK = 178;
export const CAP_E = 600; const CAP_B = 420; const CAP_S = 140; const CAP_N = 220; const CAP_Z = 60; const CAP_I = 8;
export const SAFE = 26; export const HELP_T = 36; export const SELF_T = 14 * SEC; export const TEAM_T = 34; export const HELP_R = 1_500;
export const TIDY = 10; const GRAIN = 40;
/** 사람마다 세는 것 */
export const STATS = ['kill', 'bean', 'help', 'boss', 'walk', 'ouch', 'gift'] as const; export type Stat = (typeof STATS)[number]; const NS = STATS.length;
/** 글자: 0 ~ v 걷는 쪽(32) · . 섬 · * NPC 가 맡음 · - 소식이 안 옴 (유령: 안 맞고, 서서 쏘기만) */
export const STILL = 46; export const AUTO = 42; export const LOST = 45;
export const keyOf = (d: number): string => d.toString(32);
const dirKey = (c: number): number => (c >= 48 && c <= 57 ? c - 48 : c >= 97 && c <= 118 ? c - 87 : -1);

export type Event =
  | { k: 'fire'; t: number; p: number; a: number; x: number; y: number; d: number } | { k: 'kill'; t: number; id: number; f: number; x: number; y: number; p: number } | { k: 'hit'; t: number; id: number; x: number; y: number; p: number; n: number; f: number }
  | { k: 'blast'; t: number; x: number; y: number; r: number; p: number; a: number } | { k: 'zap'; t: number; p: number; l: number[] } | { k: 'ouch' | 'down'; t: number; p: number } | { k: 'up'; t: number; p: number; by: number }
  | { k: 'beam'; t: number; p: number; x: number; y: number; d: number; r: number; l: number } | { k: 'star'; t: number; x: number; y: number; r: number } | { k: 'pop'; t: number; id: number; f: number; x: number; y: number }
  | { k: 'team'; t: number } | { k: 'bean'; t: number; p: number; x: number; y: number; n: number } | { k: 'item'; t: number; p: number; i: number; x: number; y: number } | { k: 'mob'; t: number; how: string; x: number; y: number } | { k: 'boss'; t: number; f: number }
  | { k: 'slam'; t: number; x: number; y: number; r: number } | { k: 'spit'; t: number; x: number; y: number } | { k: 'bossdead'; t: number; f: number; x: number; y: number } | { k: 'over'; t: number; win: boolean };
export type Say = ((e: Event) => void) | null;

export function planOf(e: Env): Plan {
  const n = e.gear.length; const mods = e.gear.map(modsOf); const w = waveOf(e.seed, e.wave); const T = TASTES[e.taste];
  const beatOn = w.twist === 'beat'; const hurry = beatOn ? 0.72 : 1; const F = FLOORS[e.field]; const floors = floorsOf(e.seed, e.stage, e.field); let wet: Uint8Array | null = null; if (F && F.foe !== 1) { wet = new Uint8Array(FIELD * FIELD); for (let y = 0; y < FIELD; y++) for (let x = 0; x < FIELD; x++) if (floors.some((o) => (x * U + 500 - o.x) ** 2 + (y * U + 500 - o.y) ** 2 < o.r * o.r)) wet[y * FIELD + x] = 1; }
  const arms = e.gear.map((g, i) => ARMS.flatMap((a, k) => { const lv = lvOf(g, a); if (!lv) return []; const s = SHOTS[a][lv - 1]; const m = mods[i]; const wide = a === 'bomb' || a === 'whip' || a === 'mine' || a === 'stink' || a === 'tofu' ? m.area : 1; return [{ a, i: k, s: { cd: a === 'tofu' ? 1 : Math.max(2, Math.round(s.cd * m.fast * hurry)), dmg: Math.round(s.dmg * m.dmg), n: s.n, r: Math.round(s.r * wide), pierce: s.pierce } }]; }));
  return { e, n, mods, arms, rocks: rocksOf(e.seed, e.stage), hearts: mods.map((m) => T.hearts + m.hearts), walk: mods.map((m) => Math.round(WALK * m.walk * (beatOn ? 1.12 : 1))), cap: Math.min(CAP_E - 40, 190 + 48 * n), end: w.secs * SEC, hp: w.hp * T.hp * (e.wave > 2 ? 1.1 : 1) * (w.twist === 'swarm' ? 0.5 : w.twist === 'gold' ? 1.15 : 1), boss: w.boss, W: w, floors, me: F?.me ?? 1, wet, foe: F?.foe ?? 1, quick: beatOn ? 1.14 : 1 };
}

/** 들판 하나. 먹깨비 · 콩알 · 씨앗 · 콩은 칸마다 숫자를 줄지어 적는다 (수백 마리를 빨리 셈하고 빨리 베끼게) */
export class World {
  t = 0; credit = 0; mobs = 0; ids = 1; shots = 1; bossId = 0; bossAt = 0; spare = 0; /** 다 쓰러진 때 */ wipe = 0; over: 0 | 1 | 2 = 0; kills = 0; freeze = 0; bag = 0;
  px: Int32Array; py: Int32Array; ox: Int32Array; oy: Int32Array; pd: Int32Array; go: Int32Array; hp: Int32Array; safe: Int32Array; down: Int32Array; res: Int32Array; bd: Int32Array; ghost: Int32Array; cd: Int32Array; did: Int32Array;
  ne = 0; eid = new Int32Array(CAP_E); ek = new Int32Array(CAP_E); ex = new Int32Array(CAP_E); ey = new Int32Array(CAP_E); eox = new Int32Array(CAP_E); eoy = new Int32Array(CAP_E); eh = new Int32Array(CAP_E); eg = new Int32Array(CAP_E); es = new Int32Array(CAP_E); ea = new Int32Array(CAP_E); ed = new Int32Array(CAP_E); ekx = new Int32Array(CAP_E); eky = new Int32Array(CAP_E); em = new Int32Array(CAP_E); ez = new Int32Array(CAP_E);
  nb = 0; bi = new Int32Array(CAP_B); bk = new Int32Array(CAP_B); bo = new Int32Array(CAP_B); bx = new Int32Array(CAP_B); by = new Int32Array(CAP_B); bvx = new Int32Array(CAP_B); bvy = new Int32Array(CAP_B); be = new Int32Array(CAP_B); bp = new Int32Array(CAP_B); bs = new Int32Array(CAP_B);
  ns = 0; sx = new Int32Array(CAP_S); sy = new Int32Array(CAP_S); svx = new Int32Array(CAP_S); svy = new Int32Array(CAP_S); se = new Int32Array(CAP_S);
  nn = 0; nx = new Int32Array(CAP_N); ny = new Int32Array(CAP_N); nv = new Int32Array(CAP_N);
  /** 곧 터지는 자리: k 0 팥 폭탄 · 1 떡메와 벼락과 불길 · 2 도와주는 별똥별. (fx, fy) 에서 날아온다 */ nz = 0; zk = new Int32Array(CAP_Z); zx = new Int32Array(CAP_Z); zy = new Int32Array(CAP_Z); zfx = new Int32Array(CAP_Z); zfy = new Int32Array(CAP_Z); zr = new Int32Array(CAP_Z); zt = new Int32Array(CAP_Z); zo = new Int32Array(CAP_Z);
  ni = 0; ik = new Int32Array(CAP_I); ix = new Int32Array(CAP_I); iy = new Int32Array(CAP_I); it = new Int32Array(CAP_I);
  constructor(public n: number) { const a = () => new Int32Array(n); this.px = a(); this.py = a(); this.ox = a(); this.oy = a(); this.pd = a(); this.go = a(); this.hp = a(); this.safe = a(); this.down = a(); this.res = a(); this.bd = a(); this.ghost = a(); this.cd = new Int32Array(n * ARMS.length); this.did = new Int32Array(n * NS); }
}
const NUMS = ['t', 'credit', 'mobs', 'ids', 'shots', 'bossId', 'bossAt', 'spare', 'wipe', 'over', 'kills', 'freeze', 'bag'] as const;
const P_ARR = ['px', 'py', 'ox', 'oy', 'pd', 'go', 'hp', 'safe', 'down', 'res', 'bd', 'ghost', 'cd', 'did'] as const;
const E_ARR = ['eid', 'ek', 'ex', 'ey', 'eox', 'eoy', 'eh', 'eg', 'es', 'ea', 'ed', 'ekx', 'eky', 'em', 'ez'] as const; const B_ARR = ['bi', 'bk', 'bo', 'bx', 'by', 'bvx', 'bvy', 'be', 'bp', 'bs'] as const;
const S_ARR = ['sx', 'sy', 'svx', 'svy', 'se'] as const; const N_ARR = ['nx', 'ny', 'nv'] as const; const Z_ARR = ['zk', 'zx', 'zy', 'zfx', 'zfy', 'zr', 'zt', 'zo'] as const; const I_ARR = ['ik', 'ix', 'iy', 'it'] as const;
const LISTS = [['ne', E_ARR], ['nb', B_ARR], ['ns', S_ARR], ['nn', N_ARR], ['nz', Z_ARR], ['ni', I_ARR]] as const;
/** from 을 to 에 베낀다 (새로 안 만들고 덮어써서 빠르다) */
export function copyWorld(from: World, to: World = new World(from.n)): World {
  for (const k of NUMS) (to as unknown as Record<string, number>)[k] = from[k]; for (const k of P_ARR) to[k].set(from[k]);
  for (const [n, l] of LISTS) { const m = from[n]; to[n] = m; for (const k of l) { const a = from[k as 'ex']; const b = to[k as 'ex']; for (let i = 0; i < m; i++) b[i] = a[i]; } } return to;
}

export function newWorld(p: Plan): World {
  const w = new World(p.n); w.spare = p.e.spare; const c = SPAN / 2;
  for (let i = 0; i < p.n; i++) { const d = Math.floor((i / p.n) * DIRS); const r = p.n > 1 ? 900 + p.n * 90 : 0; w.px[i] = w.ox[i] = snap(c + COS[d] * r); w.py[i] = w.oy[i] = snap(c + SIN[d] * r); w.pd[i] = d; w.hp[i] = p.hearts[i]; w.bd[i] = -1; for (let k = 0; k < ARMS.length; k++) w.cd[i * ARMS.length + k] = 6 + ((i * 3 + k * 5) % 16); }
  return w;
}
const snap = (v: number): number => Math.round(v / GRAIN) * GRAIN;
const clampX = (v: number, r: number): number => (v < r ? r : v > SPAN - r ? SPAN - r : v);

// ═══ 칸 나누기 ═══ 가까운 먹깨비를 빨리 찾게 한 칸짜리 바둑판에 넣는다 (셈할 때만 쓰고 안 적는다)
const head = new Int16Array(FIELD * FIELD).fill(-1); const next = new Int16Array(CAP_E); const bosses: number[] = [];
const cellOf = (v: number): number => { const c = Math.floor(v / U); return c < 0 ? 0 : c >= FIELD ? FIELD - 1 : c; };
export function sift(w: World): void { head.fill(-1); bosses.length = 0; for (let i = w.ne - 1; i >= 0; i--) { if (w.eh[i] <= 0) continue; if (isBoss(w.ek[i])) { bosses.push(i); continue; } /* 땅속의 두더지깨비는 아무도 못 건드린다 */ if (w.ek[i] === MOLE && w.es[i] === 0) continue; const c = cellOf(w.ey[i]) * FIELD + cellOf(w.ex[i]); next[i] = head[c]; head[c] = i; } }
/** (x, y) 에서 r 안의 먹깨비 (몸 크기까지) 를 하나씩. false 를 돌려주면 그만 */
function near(w: World, x: number, y: number, r: number, f: (i: number, d2: number) => boolean | void): void {
  for (const i of bosses) { if (w.eh[i] <= 0) continue; const dx = w.ex[i] - x; const dy = w.ey[i] - y; const R = r + FOES[w.ek[i]].r; const d = dx * dx + dy * dy; if (d < R * R && f(i, d) === false) return; }
  const R0 = r + 640; const x0 = cellOf(x - R0); const x1 = cellOf(x + R0); const y0 = cellOf(y - R0); const y1 = cellOf(y + R0);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (let i = head[cy * FIELD + cx]; i >= 0; i = next[i]) { if (w.eh[i] <= 0) continue; const dx = w.ex[i] - x; const dy = w.ey[i] - y; const R = r + FOES[w.ek[i]].r; const d = dx * dx + dy * dy; if (d < R * R && f(i, d) === false) return; }
}
/** 이 언저리에 먹깨비가 몇인가 (NPC 가 본다. 대장은 여덟으로 친다) */
export function crowd(w: World, x: number, y: number): number { const cx = Math.floor(x / U); const cy = Math.floor(y / U); let n = 0; for (let j = cy - 1; j <= cy + 1; j++) for (let k = cx - 1; k <= cx + 1; k++) if (j >= 0 && k >= 0 && j < FIELD && k < FIELD) for (let i = head[j * FIELD + k]; i >= 0; i = next[i]) n++; for (const i of bosses) { const dx = w.ex[i] - x; const dy = w.ey[i] - y; if (dx * dx + dy * dy < 7e6) n += 8; } return n; }
/** 가장 가까운 먹깨비 (skip 은 뺀다) */
function nearest(w: World, x: number, y: number, far: number, skip: number[] | null = null): number {
  let best = -1; let top = far * far; const see = (i: number) => { if (w.eh[i] <= 0 || (skip && skip.includes(i))) return; const dx = w.ex[i] - x; const dy = w.ey[i] - y; const d = Math.max(0, dx * dx + dy * dy - (isBoss(w.ek[i]) ? 1.4e6 : 0)); if (d < top) { top = d; best = i; } };
  for (const i of bosses) see(i); const cx = cellOf(x); const cy = cellOf(y); const most = Math.ceil(far / U);
  for (let r = 0; r <= most; r++) {
    if (best >= 0 && (r - 1) * U > 0 && ((r - 1) * U) ** 2 > top) break;
    for (let j = cy - r; j <= cy + r; j++) { if (j < 0 || j >= FIELD) continue; const edge = j === cy - r || j === cy + r; for (let k = cx - r; k <= cx + r; k += edge || r === 0 ? 1 : 2 * r) if (k >= 0 && k < FIELD) for (let i = head[j * FIELD + k]; i >= 0; i = next[i]) see(i); }
  }
  return best;
}

// ═══ 걷기 ═══
/** 바위 밖으로 밀어낸 자리 */
export function outOf(rocks: Rock[], x: number, y: number, r: number): [number, number] { for (const o of rocks) { const dx = x - o.x; const dy = y - o.y; const R = o.r + r; const d = dx * dx + dy * dy; if (d < R * R) { const l = Math.sqrt(d) || 1; x = o.x + Math.round(((dx || 1) * R) / l); y = o.y + Math.round((dy * R) / l); } } return [clampX(Math.round(x), r), clampX(Math.round(y), r)]; }
/** 한 걸음 (part 는 박자의 몇 분의 몇: 화면이 박자 사이를 그릴 때) */
export const pace = (p: Plan, i: number, x: number, y: number, d: number, part = 1): [number, number] => { let v = p.walk[i] * part; for (const o of p.floors) if ((x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) < o.r * o.r) { v *= p.me; break; } return outOf(p.rocks, x + Math.round(COS[d] * v), y + Math.round(SIN[d] * v), PLAYER_R); };

const add = (w: World, k: number, x: number, y: number, hp: number, g: number): number => { if (w.ne >= CAP_E) return -1; const i = w.ne++; w.eid[i] = w.ids++; w.ek[i] = k; w.ex[i] = w.eox[i] = clampX(Math.round(x), 300); w.ey[i] = w.eoy[i] = clampX(Math.round(y), 300); w.eh[i] = hp; w.eg[i] = g; w.es[i] = 0; w.ea[i] = 0; w.ed[i] = 0; w.ekx[i] = 0; w.eky[i] = 0; w.em[i] = 0; w.ez[i] = 0; return i; };
const alive = (w: World, i: number): boolean => w.down[i] === 0;
const target = (w: World, i: number): boolean => w.down[i] === 0 && !w.ghost[i];
const live = (w: World): number => { let n = 0; for (let i = 0; i < w.n; i++) if (alive(w, i)) n++; return n; };
/** 새 먹깨비가 설 자리: 고른 사람에게서 화면 밖만큼 떨어진 곳 */
function doorway(p: Plan, w: World, salt: number, a: number): [number, number] {
  let x = 0; let y = 0; for (let k = 0; k < 6; k++) {
    const g = a >= 0 ? a : Math.floor(hash(p.e.seed, salt, k, 21 + p.e.stage) * w.n); const d = Math.floor(hash(p.e.seed, salt, k, 22 + p.e.stage) * DIRS); const r = 11_200 + hash(p.e.seed, salt, k, 23) * 1_800; x = w.px[g] + COS[d] * r; y = w.py[g] + SIN[d] * r;
    if (x < 400 || y < 400 || x > SPAN - 400 || y > SPAN - 400) continue; let ok = true; for (let i = 0; i < w.n; i++) if ((w.px[i] - x) ** 2 + (w.py[i] - y) ** 2 < 8.6e7) ok = false; if (ok) break;
  }
  return [x, y];
}
const hpOf = (p: Plan, k: number): number => (isBoss(k) ? Math.round(FOES[k].hp * TASTES[p.e.taste].hp * (0.35 + 0.65 * p.n)) : Math.max(1, Math.round(FOES[k].hp * p.hp)));

function come(p: Plan, w: World, say: Say): void {
  const W = p.W; const many = { gold: 1.12, star: 1.2, swarm: 1.55, beat: 1.2, gift: 1.05, '': 1 }[W.twist]; const t = w.t; const T = TASTES[p.e.taste]; const crew = 0.3 + 0.7 * p.n; const late = t >= p.end; if (t > p.end - 3 * SEC && p.boss < 0) return; if (w.bossAt) return;
  const q = Math.min(1, t / p.end); w.credit += Math.round((W.rate * many * T.rate * crew * (0.65 + 0.7 * q) * (late ? 0.4 : 1) * 1000) / SEC);
  while (w.credit >= 1000) {
    w.credit -= 1000; if (w.ne >= p.cap) continue; const s = w.ids; let v = hash(p.e.seed, s, p.e.stage, 31) * W.mix.reduce((a, b) => a + b, 0); let k = 0; while (k < W.mix.length - 1 && v >= W.mix[k]) { v -= W.mix[k]; k++; } const [x, y] = doorway(p, w, s, -1); add(w, k, x, y, hpOf(p, k), 0);
  }
  const m = W.mobs[w.mobs]; if (m && t >= m.at * p.end) {
    w.mobs++; const g = Math.floor(hash(p.e.seed, w.mobs, p.e.stage, 41) * p.n); const n = Math.min(Math.round(m.n * (W.twist === 'swarm' ? 1.3 : 1) * T.rate * (0.6 + 0.4 * p.n)), CAP_E - 10 - w.ne); const d0 = Math.floor(hash(p.e.seed, w.mobs, p.e.stage, 42) * DIRS); const gx = w.px[g]; const gy = w.py[g]; say?.({ k: 'mob', t, how: m.how, x: gx, y: gy });
    for (let i = 0; i < n; i++) {
      if (m.how === 'ring') { const d = Math.floor(((i / n) * DIRS + d0) % DIRS); add(w, 0, gx + COS[d] * 9_600, gy + SIN[d] * 9_600, hpOf(p, 0), g); }
      else if (m.how === 'pinch') { const u = ((Math.floor(i / 2) % 7) - 3) * 850; const v = (i % 2 ? -1 : 1) * (10_600 + Math.floor(i / 14) * 850); add(w, 0, gx + COS[d0] * v - SIN[d0] * u, gy + SIN[d0] * v + COS[d0] * u, hpOf(p, 0), g); }
      else { const col = m.how === 'rush' ? 5 : 9; const u = ((i % col) - (col - 1) / 2) * 800; const v = 10_800 + Math.floor(i / col) * 850; add(w, m.how === 'rush' ? RUNNER : 0, gx + COS[d0] * v - SIN[d0] * u, gy + SIN[d0] * v + COS[d0] * u, hpOf(p, m.how === 'rush' ? RUNNER : 0), g); }
    }
  }
  // 도와주는 별똥별: 먹깨비가 모인 데로 떨어진다. 잡은 것은 돌아가며 센다
  if (W.twist === 'star' && t % 34 === 0 && w.ne > 4 && w.nz < CAP_Z) { let best = 0; let top = -1; for (let q = 0; q < 8; q++) { const c = Math.floor(hash(p.e.seed, t, q, 65) * w.ne); if (w.eh[c] <= 0) continue; let far = Infinity; for (let j = 0; j < w.n; j++) far = Math.min(far, (w.px[j] - w.ex[c]) ** 2 + (w.py[j] - w.ey[c]) ** 2); if (far > 9e7) continue; const n = crowd(w, w.ex[c], w.ey[c]); if (n > top) { top = n; best = c; } } if (top >= 0) { const z = w.nz++; w.zk[z] = 2; w.zx[z] = snap(w.ex[best]); w.zy[z] = snap(w.ey[best]); w.zfx[z] = Math.max(0, w.zx[z] - 5_000); w.zfy[z] = Math.max(0, w.zy[z] - 9_000); w.zr[z] = 2_300; w.zt[z] = t + 16; w.zo[z] = Math.floor(t / 34) % w.n; } }
  if (w.bag < (W.twist === 'gift' ? 4 : 1) && t >= (W.twist === 'gift' ? 0.1 + 0.2 * w.bag : W.bag) * p.end) { w.bag++; const [x, y] = doorway(p, w, 9_001 + w.bag * 10, -1); const i = add(w, BAG, x, y, hpOf(p, BAG), 0); if (i >= 0) w.ea[i] = t + 22 * SEC; }
  if (p.boss >= 0 && !w.bossId && t >= 3 * SEC) { const [x, y] = doorway(p, w, 9_002, 0); const i = add(w, p.boss, x, y, hpOf(p, p.boss), 0); if (i >= 0) { w.bossId = w.eid[i]; w.ea[i] = t + 90; say?.({ k: 'boss', t, f: p.boss }); } }
}

// ═══ 때리기 ═══
function drop(w: World, x: number, y: number, v: number): void { if (w.nn >= CAP_N) { w.nv[(w.t * 7) % CAP_N] = Math.min(35, w.nv[(w.t * 7) % CAP_N] + v); return; } const i = w.nn++; w.nx[i] = clampX(snap(x), 0); w.ny[i] = clampX(snap(y), 0); w.nv[i] = v; }
/** i 번 먹깨비가 맞았다. (kx, ky) 는 밀리는 쪽 */
function hurt(p: Plan, w: World, i: number, dmg: number, by: number, kx: number, ky: number, say: Say): void {
  if (w.eh[i] <= 0) return; const k = w.ek[i]; const f = FOES[k]; if (k === SHIELD) dmg = Math.max(2, dmg - GUARD); const real = Math.min(dmg, w.eh[i]); w.eh[i] -= dmg; if (isBoss(k)) w.did[by * NS + 3] += real; else if (k !== FAT) { w.ekx[i] = Math.max(-640, Math.min(640, w.ekx[i] + Math.round(kx))); w.eky[i] = Math.max(-640, Math.min(640, w.eky[i] + Math.round(ky))); }
  if (w.eh[i] > 0) { say?.({ k: 'hit', t: w.t, id: w.eid[i], x: w.ex[i], y: w.ey[i], p: by, n: dmg, f: k }); return; }
  w.eh[i] = 0; w.kills++; w.did[by * NS] += 1; const x = w.ex[i]; const y = w.ey[i]; const id = w.eid[i]; say?.({ k: 'kill', t: w.t, id, f: k, x, y, p: by });
  if (isBoss(k)) { for (let j = 0; j < 12; j++) { const d = Math.floor((j / 12) * DIRS); drop(w, x + COS[d] * 1_300, y + SIN[d] * 1_300, Math.round(f.bean / 12)); } if (id === w.bossId) { w.bossAt = w.t; say?.({ k: 'bossdead', t: w.t, f: k, x, y }); } return; }
  drop(w, x, y, f.bean * (p.W.twist === 'gold' ? 2 : 1)); if (k === BOMBER) { say?.({ k: 'pop', t: w.t, id, f: k, x, y }); blast(p, w, x, y, 1_700, Math.round(26 * p.hp), by, 420, say, 14); } if (k === LAYER) for (let j = 0; j < 3; j++) { const d = (id * 5 + j * 21) % DIRS; const m = add(w, RUNNER, x + COS[d] * 420, y + SIN[d] * 420, hpOf(p, RUNNER), w.eg[i]); if (m >= 0) { w.ekx[m] = Math.round(COS[d] * 260); w.eky[m] = Math.round(SIN[d] * 260); } }
  if (k === BAG && w.ni < CAP_I) { const j = w.ni++; w.ik[j] = Math.floor(hash(p.e.seed, id, p.e.stage, 51) * 4); w.ix[j] = snap(x); w.iy[j] = snap(y); w.it[j] = w.t + 25 * SEC; w.did[by * NS + 6] += 1; }
}
/** 둘레를 한꺼번에 때린다 */
function blast(p: Plan, w: World, x: number, y: number, r: number, dmg: number, by: number, push: number, say: Say, a = -1): void { say?.({ k: 'blast', t: w.t, x, y, r, p: by, a }); near(w, x, y, r, (i, d2) => { const d = Math.sqrt(d2) || 1; hurt(p, w, i, dmg, by, ((w.ex[i] - x) / d) * push, ((w.ey[i] - y) / d) * push, say); }); }
function shoot(w: World, k: number, o: number, x: number, y: number, vx: number, vy: number, life: number, pierce: number, s = 0): void { if (w.nb >= CAP_B) return; const i = w.nb++; w.bi[i] = w.shots++; w.bk[i] = k; w.bo[i] = o; w.bx[i] = Math.round(x); w.by[i] = Math.round(y); w.bvx[i] = Math.round(vx / 2) * 2; w.bvy[i] = Math.round(vy / 2) * 2; w.be[i] = w.t + life; w.bp[i] = pierce; w.bs[i] = s; }
/** 광선이 뻗는 길이 */
export const BEAM = 9_000;
export const TOFU_TURN = 0.62;
/** t 박자에 i 번째 두부가 도는 자리 (방향 64칸, 소수) */
export const tofuAt = (t: number, i: number, n: number): number => (((t * TOFU_TURN + (i * DIRS) / n) % DIRS) + DIRS) % DIRS;

function fire(p: Plan, w: World, i: number, say: Say): void {
  const x = w.px[i]; const y = w.py[i]; const t = w.t; const NA = ARMS.length;
  for (const { a, i: k, s } of p.arms[i]) {
    if (a === 'tofu') { if (t % 2) continue; for (let j = 0; j < s.n; j++) { const d = Math.floor(tofuAt(t, j, s.n)); const tx = x + COS[d] * s.r; const ty = y + SIN[d] * s.r; const mark = 2e6 + i * 5_000 + Math.floor(t / 9); near(w, tx, ty, 330, (e) => { if (w.em[e] === mark) return; w.em[e] = mark; hurt(p, w, e, s.dmg, i, COS[d] * 200, SIN[d] * 200, say); }); for (let q = w.ns - 1; q >= 0; q--) if ((w.sx[q] - tx) ** 2 + (w.sy[q] - ty) ** 2 < 250_000) w.se[q] = 0; } continue; }
    if (w.cd[i * NA + k] > t) continue; const again = () => { w.cd[i * NA + k] = t + s.cd; };
    if (a === 'stink') { again(); near(w, x, y, s.r, (e) => { w.ez[e] = t + 14; hurt(p, w, e, s.dmg, i, 0, 0, say); }); continue; }
    if (a === 'mine') { again(); for (let j = 0; j < s.n; j++) { const d = (w.pd[i] + 32 + (j - (s.n - 1) / 2) * 10 + DIRS) % DIRS; const r = j || s.n > 1 ? 900 : 200; shoot(w, k, i, x + COS[d] * r, y + SIN[d] * r, 0, 0, 16 * SEC, 0); } say?.({ k: 'fire', t, p: i, a: k, x, y, d: w.pd[i] }); continue; }
    if (a === 'whip') {
      if (nearest(w, x, y, s.r + 500) < 0) { w.cd[i * NA + k] = t + 2; continue; } again(); const flip = s.n > 1 ? 0 : 1; const e0 = nearest(w, x, y, s.r + 500); const d = dirOf(w.ex[e0] - x, w.ey[e0] - y); say?.({ k: 'fire', t, p: i, a: k, x, y, d });
      near(w, x, y, s.r, (e, d2) => { const l = Math.sqrt(d2) || 1; const ux = (w.ex[e] - x) / l; const uy = (w.ey[e] - y) / l; if (flip && ux * COS[d] + uy * SIN[d] < 0.1) return; hurt(p, w, e, s.dmg, i, ux * 520, uy * 520, say); }); continue;
    }
    if (a === 'fan') { if (nearest(w, x, y, 6_500) < 0) { w.cd[i * NA + k] = t + 2; continue; } again(); const both = s.n >= 14; const m = both ? s.n / 2 : s.n; for (let j = 0; j < s.n; j++) { const d = (Math.round(w.pd[i] + (both && j >= m ? 32 : 0) + ((j % m) - (m - 1) / 2) * 2.6) + DIRS * 2) % DIRS; shoot(w, k, i, x - COS[d] * 100, y - SIN[d] * 100, COS[d] * 440, SIN[d] * 440, 13, s.pierce); } say?.({ k: 'fire', t, p: i, a: k, x, y, d: w.pd[i] }); continue; }
    const e = nearest(w, x, y, a === 'pea' ? 8_200 : a === 'puff' || a === 'dragon' ? 9_000 : a === 'beam' ? 8_000 : 7_000); if (e < 0) { w.cd[i * NA + k] = t + 2; continue; } again(); const dx = w.ex[e] - x; const dy = w.ey[e] - y; const l = Math.sqrt(dx * dx + dy * dy) || 1; const ux = dx / l; const uy = dy / l; const d = dirOf(dx, dy); if (a !== 'zap' && a !== 'beam') say?.({ k: 'fire', t, p: i, a: k, x, y, d });
    // 쏜 박자에 바로 한 걸음 날아가므로, 코앞의 먹깨비를 건너뛰지 않게 조금 뒤에서 나간다
    if (a === 'pea') for (let j = 0; j < s.n; j++) { const o = (j - (s.n - 1) / 2) * 300; const c = (j - (s.n - 1) / 2) * 26; shoot(w, k, i, x - ux * 160 - uy * o, y - uy * 160 + ux * o, ux * 500 - uy * c, uy * 500 + ux * c, 19, s.pierce); }
    else if (a === 'boom') for (let j = 0; j < s.n; j++) { const f = s.n >= 4 ? (d + j * 16) % DIRS : (d + (j ? 7 : 0)) % DIRS; const v = s.n >= 4 || s.r >= 340 ? 420 : 350; shoot(w, k, i, x, y, COS[f] * v, SIN[f] * v, 60, 99, 1); }
    // 용은 저마다 조금 다른 쪽으로 나가서, 날면서 스스로 먹깨비를 찾는다
    else if (a === 'dragon') for (let j = 0; j < s.n; j++) { const f = (d + j * 21 + DIRS) % DIRS; shoot(w, k, i, x, y, COS[f] * 360, SIN[f] * 360, s.n >= 2 && s.r >= 720 ? 74 : 54, 99); }
    else if (a === 'beam') for (let j = 0; j < s.n; j++) { const f = (d + j * 16) % DIRS; const bx = COS[f]; const by = SIN[f]; const mark = 3e6 + t * 8 + j; for (let q = 0; q * s.r * 1.4 < BEAM; q++) near(w, x + bx * q * s.r * 1.4, y + by * q * s.r * 1.4, s.r, (c) => { if (w.em[c] === mark) return; w.em[c] = mark; hurt(p, w, c, s.dmg, i, bx * 260, by * 260, say); }); say?.({ k: 'beam', t, p: i, x, y, d: f, r: s.r, l: BEAM }); }
    else if (a === 'puff') for (let j = 0; j < s.n; j++) shoot(w, k, i, x, y, ux * 290 * (j ? -1 : 1), uy * 290 * (j ? -1 : 1), 42, 99);
    else if (a === 'bomb') for (let j = 0; j < s.n && w.nz < CAP_Z; j++) {
      // 모인 곳을 고른다: 몇 마리를 찍어 보고 둘레가 가장 붐비는 데로
      let best = e; let top = -1; for (let q = 0; q < 6 && w.ne; q++) { const c = Math.floor(hash(p.e.seed, t, i * 10 + j, 61 + q) * w.ne); if (w.eh[c] <= 0) continue; const d2 = (w.ex[c] - x) ** 2 + (w.ey[c] - y) ** 2; if (d2 > 4.5e7) continue; const n = crowd(w, w.ex[c], w.ey[c]) + (isBoss(w.ek[c]) ? 6 : 0); if (n > top) { top = n; best = c; } }
      const z = w.nz++; w.zk[z] = 0; w.zfx[z] = x; w.zfy[z] = y; w.zx[z] = snap(w.ex[best]); w.zy[z] = snap(w.ey[best]); w.zr[z] = s.r; w.zt[z] = t + 14 + j * 3; w.zo[z] = i;
    } else {
      const hit: number[] = []; const pts = [x, y]; let cx = x; let cy = y; let c = e; for (let j = 0; j < s.n && c >= 0; j++) { hit.push(c); cx = w.ex[c]; cy = w.ey[c]; pts.push(cx, cy); c = nearest(w, cx, cy, s.r, hit); } say?.({ k: 'zap', t, p: i, l: pts }); for (const h of hit) hurt(p, w, h, s.dmg, i, 0, 0, say);
    }
  }
}
/** 콩알 · 부메랑 · 뻥튀기 · 지뢰가 날아가서 맞힌다 */
function fly(p: Plan, w: World, say: Say): void {
  let m = 0; const BOOM = 4; const PUFF = 6; const MINE = 7; const SNAKE = 10; const shotOf = (o: number, k: number): Shot => p.arms[o].find((x) => x.i === k)?.s ?? SHOTS[ARMS[k]][0];
  for (let i = 0; i < w.nb; i++) {
    const k = w.bk[i]; const o = w.bo[i]; const s = shotOf(o, k); let dead = w.be[i] <= w.t;
    if (k === BOOM) { const left = w.be[i] - w.t; if (left < 44) { const dx = w.px[o] - w.bx[i]; const dy = w.py[o] - w.by[i]; const l = Math.sqrt(dx * dx + dy * dy) || 1; if (l < 700 && left < 38) dead = true; const f = left < 32 ? 1 : 0.35; const v = left < 32 ? 460 : 240; w.bvx[i] = Math.round((w.bvx[i] * (1 - f) + (dx / l) * v * f) / 2) * 2; w.bvy[i] = Math.round((w.bvy[i] * (1 - f) + (dy / l) * v * f) / 2) * 2; if (w.bs[i] === 1) { w.bs[i] = 2; w.bi[i] = w.shots++; } } }
    if (k === SNAKE && !dead) { const e = nearest(w, w.bx[i] + w.bvx[i] * 4, w.by[i] + w.bvy[i] * 4, 6_000); if (e >= 0) { const dx = w.ex[e] - w.bx[i]; const dy = w.ey[e] - w.by[i]; const l = Math.sqrt(dx * dx + dy * dy) || 1; const nx = w.bvx[i] * 0.78 + (dx / l) * 90; const ny = w.bvy[i] * 0.78 + (dy / l) * 90; const m0 = Math.sqrt(nx * nx + ny * ny) || 1; w.bvx[i] = Math.round((nx / m0) * 180) * 2; w.bvy[i] = Math.round((ny / m0) * 180) * 2; } if (w.t % 7 === 0) w.bi[i] = w.shots++; }
    w.bx[i] += w.bvx[i]; w.by[i] += w.bvy[i]; const x = w.bx[i]; const y = w.by[i]; if (x < 0 || y < 0 || x > SPAN || y > SPAN) dead = true;
    if (!dead && k === MINE) { let hot = false; near(w, x, y, 260, () => { hot = true; return false; }); if (hot) { dead = true; blast(p, w, x, y, s.r, s.dmg, o, 330, say, k); } }
    else if (!dead) { const v = Math.sqrt(w.bvx[i] ** 2 + w.bvy[i] ** 2) || 1; const push = k === PUFF ? 300 : k === BOOM ? 90 : k === SNAKE ? 60 : 120; near(w, x, y, s.r, (e) => { if (w.em[e] === w.bi[i]) return; w.em[e] = w.bi[i]; hurt(p, w, e, s.dmg, o, (w.bvx[i] / v) * push, (w.bvy[i] / v) * push, say); if (k === BOOM || k === PUFF || k === SNAKE) return; if (w.bp[i] <= 0) { dead = true; return false; } w.bp[i]--; }); }
    if (dead) continue; if (m !== i) for (const a of B_ARR) w[a][m] = w[a][i]; m++;
  }
  w.nb = m; m = 0;
  for (let i = 0; i < w.nz; i++) { if (w.zt[i] > w.t) { if (m !== i) for (const a of Z_ARR) w[a][m] = w[a][i]; m++; continue; } const o = w.zo[i]; if (w.zk[i] === 0) blast(p, w, w.zx[i], w.zy[i], w.zr[i], shotOf(o, 2).dmg, o, 260, say, 2); else if (w.zk[i] === 2) { say?.({ k: 'star', t: w.t, x: w.zx[i], y: w.zy[i], r: w.zr[i] }); blast(p, w, w.zx[i], w.zy[i], w.zr[i], Math.round(34 * p.hp), o, 420, say, 15); } else { say?.({ k: 'slam', t: w.t, x: w.zx[i], y: w.zy[i], r: w.zr[i] }); for (let j = 0; j < w.n; j++) if ((w.px[j] - w.zx[i]) ** 2 + (w.py[j] - w.zy[i]) ** 2 < (w.zr[i] + 120) ** 2) ouch(w, j, say); } }
  w.nz = m;
}

// ═══ 먹깨비가 움직인다 ═══
function spit(w: World, x: number, y: number, vx: number, vy: number, life = 90): void { if (w.ns >= CAP_S) return; const i = w.ns++; w.sx[i] = Math.round(x); w.sy[i] = Math.round(y); w.svx[i] = Math.round(vx / 2) * 2; w.svy[i] = Math.round(vy / 2) * 2; w.se[i] = w.t + life; }
function swarm(p: Plan, w: World, say: Say): void {
  const t = w.t; const cold = t < w.freeze;
  for (let i = 0; i < w.ne; i++) {
    w.eox[i] = w.ex[i]; w.eoy[i] = w.ey[i]; const k = w.ek[i]; const f = FOES[k]; const id = w.eid[i];
    if ((t + id) % 10 === 0 || !target(w, w.eg[i])) { let top = Infinity; for (let j = 0; j < w.n; j++) { if (!target(w, j)) continue; const d = (w.px[j] - w.ex[i]) ** 2 + (w.py[j] - w.ey[i]) ** 2; if (d < top) { top = d; w.eg[i] = j; } } }
    let kx = w.ekx[i]; let ky = w.eky[i]; let mx = 0; let my = 0; const g = w.eg[i]; let dx = w.px[g] - w.ex[i]; let dy = w.py[g] - w.ey[i]; let l = Math.sqrt(dx * dx + dy * dy) || 1; let v = f.v * p.quick * (w.ez[i] > t ? 0.6 : 1); if (p.wet && p.wet[cellOf(w.ey[i]) * FIELD + cellOf(w.ex[i])] && k !== MOLE && !isBoss(k)) v *= p.foe;
    if (cold && !isBoss(k)) v = 0;
    else if (isBoss(k)) [mx, my] = chief(p, w, i, dx / l, dy / l, l, cold ? 0.4 : 1, say);
    else if (k === HORN && w.es[i]) { if (w.es[i] === 1) { v = 0; if (t >= w.ea[i]) { w.es[i] = 2; w.ea[i] = t + 13; } } else if (w.es[i] === 2) { mx = COS[w.ed[i]] * 330; my = SIN[w.ed[i]] * 330; v = 0; if (t >= w.ea[i]) { w.es[i] = 3; w.ea[i] = t + 50; } } else if (t >= w.ea[i]) w.es[i] = 0; }
    else if (k === HORN && l < 4_600) { w.es[i] = 1; w.ea[i] = t + 14; w.ed[i] = dirOf(dx, dy); v = 0; }
    else if (k === SPIT) { if (l < 6_200) { v = l < 4_200 ? -v * 0.8 : 0; if (w.ea[i] <= t) { if (w.ea[i]) { spit(w, w.ex[i], w.ey[i], (dx / l) * 132, (dy / l) * 132); say?.({ k: 'spit', t, x: w.ex[i], y: w.ey[i] }); } w.ea[i] = t + 56 + (id % 13); } } }
    else if (k === BAG) { if (l < 7_500) v = -v; else if (l < 9_500) { mx = -(dy / l) * v; my = (dx / l) * v; v = 0; } if (t >= w.ea[i]) w.eh[i] = -1; }
    else if (k === MOLE && w.es[i] < 2) { if (w.es[i] === 0) { v *= 1.75; if (l < 2_700) { w.es[i] = 1; w.ea[i] = t + 15; say?.({ k: 'pop', t, id, f: k, x: w.ex[i], y: w.ey[i] }); } } if (w.es[i] === 1) { v = 0; if (t >= w.ea[i]) w.es[i] = 2; } }
    else if (l > 2_600) { const o = (id * 37) % DIRS; dx += COS[o] * 1_500; dy += SIN[o] * 1_500; l = Math.sqrt(dx * dx + dy * dy) || 1; }
    if (v) { mx = (dx / l) * v; my = (dy / l) * v; }
    // 겹치면 서로 조금씩 비킨다
    if (!isBoss(k)) { const x = w.ex[i]; const y = w.ey[i]; const cx = cellOf(x); const cy = cellOf(y); let n = 0; for (let j = cy > 0 ? cy - 1 : 0; j <= cy + 1 && j < FIELD && n < 7; j++) for (let c = cx > 0 ? cx - 1 : 0; c <= cx + 1 && c < FIELD && n < 7; c++) for (let e = head[j * FIELD + c]; e >= 0 && n < 7; e = next[e]) { if (e === i) continue; const ax = x - w.ex[e]; const ay = y - w.ey[e]; const R = (f.r + FOES[w.ek[e]].r) * 0.86; const d2 = ax * ax + ay * ay; if (d2 >= R * R) continue; n++; const d = Math.sqrt(d2); const q = d < 1 ? 60 : ((R - d) * 0.16) / d; mx += d < 1 ? COS[(id * 13) % DIRS] * q : ax * q; my += d < 1 ? SIN[(id * 13) % DIRS] * q : ay * q; } }
    let x = w.ex[i] + Math.round(mx) + kx; let y = w.ey[i] + Math.round(my) + ky; kx = Math.trunc(kx * 0.62); ky = Math.trunc(ky * 0.62); w.ekx[i] = kx; w.eky[i] = ky;
    if (!isBoss(k) && !(k === MOLE && !w.es[i])) for (const o of p.rocks) { const ax = x - o.x; const ay = y - o.y; const R = o.r + f.r * 0.7; const d = ax * ax + ay * ay; if (d < R * R) { const q = Math.sqrt(d) || 1; x = o.x + Math.round(((ax - ay * 0.35) * R) / q); y = o.y + Math.round(((ay + ax * 0.35) * R) / q); } }
    w.ex[i] = clampX(x, 200); w.ey[i] = clampX(y, 200);
  }
}
/** 대장 셋의 버릇. 이번 박자에 가는 만큼을 돌려준다 */
function chief(p: Plan, w: World, i: number, ux: number, uy: number, l: number, slow: number, say: Say): [number, number] {
  const k = w.ek[i]; const t = w.t; const v = FOES[k].v * slow; const mad = w.eh[i] * 2 < hpOf(p, k); const pick = (m: number): number => { const c = []; for (let j = 0; j < w.n; j++) if (target(w, j)) c.push(j); return c.length ? c[m % c.length] : w.eg[i]; };
  if (k === LID) {
    // 노려보다가(1) 데굴데굴(2) 두 번 이어 구른다
    if (w.es[i] === 1) { if (t >= w.ea[i]) { w.es[i] = 2; w.ea[i] = t + 22; } return [0, 0]; } if (w.es[i] === 2) { if (t >= w.ea[i]) { w.es[i] = 0; w.ea[i] = t + (mad ? 26 : 54); for (let j = 0; j < 8; j++) { const d = j * 8 + (t % 8); spit(w, w.ex[i], w.ey[i], COS[d] * 120, SIN[d] * 120, 60); } } return [COS[w.ed[i]] * 400, SIN[w.ed[i]] * 400]; }
    if (t >= w.ea[i] && l < 12_000) { const g = pick(Math.floor(t / 20)); w.eg[i] = g; w.es[i] = 1; w.ea[i] = t + 18; w.ed[i] = dirOf(w.px[g] - w.ex[i], w.py[g] - w.ey[i]); return [0, 0]; } return [ux * v, uy * v];
  }
  if (k === MALLET) {
    if (w.es[i] === 1) { if (t >= w.ea[i]) { w.es[i] = 0; w.ea[i] = t + (mad ? 34 : 58); } return [0, 0]; }
    if (t >= w.ea[i] && l < 11_000) { w.es[i] = 1; w.ea[i] = t + 26; const n = Math.min(CAP_Z - w.nz, (mad ? 3 : 2) + Math.floor(p.n / 2)); for (let j = 0; j < n; j++) { const g = pick(j); const near0 = j < w.n; const d = Math.floor(hash(p.e.seed, t, j, 71) * DIRS); const z = w.nz++; w.zk[z] = 1; w.zx[z] = clampX(snap(w.px[g] + (near0 ? 0 : COS[d] * 2_600)), 0); w.zy[z] = clampX(snap(w.py[g] + (near0 ? 0 : SIN[d] * 2_600)), 0); w.zfx[z] = w.ex[i]; w.zfy[z] = w.ey[i]; w.zr[z] = 1_800; w.zt[z] = t + 24 + (near0 ? 0 : 8); w.zo[z] = 0; } return [0, 0]; }
    return [ux * v, uy * v];
  }
  if (k === GRIND) {
    // 노려보다가(1) 빙글빙글(2) 돌면서 다가오며 씨앗을 소용돌이로 흩뿌린다
    if (w.es[i] === 1) { if (t >= w.ea[i]) { w.es[i] = 2; w.ea[i] = t + 48; } return [0, 0]; }
    if (w.es[i] === 2) { if (t >= w.ea[i]) { w.es[i] = 0; w.ea[i] = t + (mad ? 26 : 48); return [0, 0]; } if (t % (mad ? 4 : 5) === 0) { const m = mad ? 4 : 3; for (let j = 0; j < m; j++) { const d = Math.floor((j / m) * DIRS + t * 1.4) % DIRS; spit(w, w.ex[i], w.ey[i], COS[d] * 118, SIN[d] * 118, 74); } say?.({ k: 'spit', t, x: w.ex[i], y: w.ey[i] }); } return [ux * v * 1.7, uy * v * 1.7]; }
    if (t >= w.ea[i] && l < 11_000) { w.eg[i] = pick(Math.floor(t / 20)); w.es[i] = 1; w.ea[i] = t + 18; return [0, 0]; } return [ux * v, uy * v];
  }
  if (k === THUNDER) {
    // 북을 들고(1) 사람 쪽으로 한 줄, 화나면 가로로도 한 줄 벼락을 부른다
    if (w.es[i] === 1) { if (t >= w.ea[i]) { w.es[i] = 0; w.ea[i] = t + (mad ? 36 : 56); } return [0, 0]; }
    if (t >= w.ea[i] && l < 11_500) { w.es[i] = 1; w.ea[i] = t + 24; const lines = Math.min(w.n, 1 + (mad ? 1 : 0) + Math.floor(p.n / 3)); for (let j = 0; j < lines; j++) { const g = pick(j + Math.floor(t / 40)); const d = (dirOf(w.px[g] - w.ex[i], w.py[g] - w.ey[i]) + (j % 2 ? 16 : 0)) % DIRS; for (let q = -2; q <= 2 && w.nz < CAP_Z; q++) { const x = w.px[g] + COS[d] * q * 1_950; const y = w.py[g] + SIN[d] * q * 1_950; if (x < 0 || y < 0 || x > SPAN || y > SPAN) continue; const z = w.nz++; w.zk[z] = 1; w.zx[z] = snap(x); w.zy[z] = snap(y); w.zfx[z] = snap(x); w.zfy[z] = 0; w.zr[z] = 1_080; w.zt[z] = t + 25 + (q + 2) * 2; w.zo[z] = 0; } } return [0, 0]; }
    return [ux * v, uy * v];
  }
  if (k === DRAGON) {
    // 0 불 뿜기 · 1 졸개 · 2 하늘에서 내리꽂기(3 노려보기 → 4 돌진)
    if (w.es[i] === 3) { if (t >= w.ea[i]) { w.es[i] = 4; w.ea[i] = t + 20; } return [0, 0]; }
    if (w.es[i] === 4) { if (t >= w.ea[i]) { w.es[i] = 0; w.ea[i] = t + (mad ? 26 : 42); return [0, 0]; } if (t % 5 === 0) for (const o of [16, 48]) { const d = (w.ed[i] + o) % DIRS; spit(w, w.ex[i], w.ey[i], COS[d] * 96, SIN[d] * 96, 34); } return [COS[w.ed[i]] * 440, SIN[w.ed[i]] * 440]; }
    if (t >= w.ea[i]) {
      const a = w.es[i]; w.ea[i] = t + (mad ? 32 : 48);
      if (a === 0) { const g = pick(Math.floor(t / 30)); const d0 = dirOf(w.px[g] - w.ex[i], w.py[g] - w.ey[i]); const m = mad ? 11 : 8; for (let j = 0; j < m; j++) { const d = (d0 + Math.round((j - (m - 1) / 2) * 2.4) + DIRS) % DIRS; const q = 112 + (j % 2) * 26; spit(w, w.ex[i], w.ey[i], COS[d] * q, SIN[d] * q, 80); } say?.({ k: 'spit', t, x: w.ex[i], y: w.ey[i] }); for (let j = 0; j < Math.min(w.n, 4) && w.nz < CAP_Z; j++) { const h = pick(j); const z = w.nz++; w.zk[z] = 1; w.zx[z] = snap(w.px[h]); w.zy[z] = snap(w.py[h]); w.zfx[z] = w.ex[i]; w.zfy[z] = w.ey[i]; w.zr[z] = 1_400; w.zt[z] = t + 27; w.zo[z] = 0; } w.es[i] = 1; }
      else if (a === 1) { for (let j = 0; j < 4 + p.n && w.ne < CAP_E - 8; j++) { const d = Math.floor((j / (4 + p.n)) * DIRS); const m = add(w, j % 2 ? 0 : RUNNER, w.ex[i] + COS[d] * 1_900, w.ey[i] + SIN[d] * 1_900, hpOf(p, j % 2 ? 0 : RUNNER), w.eg[i]); if (m >= 0) { w.ekx[m] = Math.round(COS[d] * 300); w.eky[m] = Math.round(SIN[d] * 300); } } w.es[i] = 2; }
      else { const g = pick(Math.floor(t / 20)); w.eg[i] = g; w.es[i] = 3; w.ea[i] = t + 20; w.ed[i] = dirOf(w.px[g] - w.ex[i], w.py[g] - w.ey[i]); return [0, 0]; }
    }
    return [ux * v, uy * v];
  }
  // 먹보 대왕: 씨앗 돌려 뱉기 → 졸개 부르기 → 배로 쿵
  if (t >= w.ea[i]) {
    const s = w.es[i] % 3; w.es[i] = (w.es[i] + 1) % 30; w.ea[i] = t + (mad ? 34 : 52);
    if (s === 0) { const n = mad ? 18 : 13; for (let j = 0; j < n; j++) { const d = Math.floor(((j / n) * DIRS + w.es[i] * 3) % DIRS); spit(w, w.ex[i], w.ey[i], COS[d] * 122, SIN[d] * 122); } say?.({ k: 'spit', t, x: w.ex[i], y: w.ey[i] }); }
    else if (s === 1) { for (let j = 0; j < 5 + p.n && w.ne < CAP_E - 8; j++) { const d = Math.floor((j / (5 + p.n)) * DIRS); const m = add(w, j % 3 ? 0 : RUNNER, w.ex[i] + COS[d] * 1_900, w.ey[i] + SIN[d] * 1_900, hpOf(p, j % 3 ? 0 : RUNNER), w.eg[i]); if (m >= 0) { w.ekx[m] = Math.round(COS[d] * 300); w.eky[m] = Math.round(SIN[d] * 300); } } }
    else for (let j = 0; j < Math.min(w.n, 5) && w.nz < CAP_Z; j++) { const g = pick(j); const z = w.nz++; w.zk[z] = 1; w.zx[z] = snap(w.px[g]); w.zy[z] = snap(w.py[g]); w.zfx[z] = w.ex[i]; w.zfy[z] = w.ey[i]; w.zr[z] = 1_600; w.zt[z] = t + 26; w.zo[z] = 0; }
  }
  return [ux * v, uy * v];
}

// ═══ 사람 ═══
function ouch(w: World, i: number, say: Say): void {
  if (!target(w, i) || w.safe[i] > w.t || w.over) return; w.hp[i]--; w.safe[i] = w.t + SAFE; w.did[i * NS + 5] += 1; near(w, w.px[i], w.py[i], 1_500, (e, d2) => { if (isBoss(w.ek[e])) return; const d = Math.sqrt(d2) || 1; w.ekx[e] = Math.round(((w.ex[e] - w.px[i]) / d) * 420); w.eky[e] = Math.round(((w.ey[e] - w.py[i]) / d) * 420); });
  if (w.hp[i] > 0) { say?.({ k: 'ouch', t: w.t, p: i }); return; } w.hp[i] = 0; w.down[i] = w.t; w.res[i] = 0; say?.({ k: 'down', t: w.t, p: i });
}
function rise(p: Plan, w: World, i: number, by: number, hp: number, say: Say): void { w.down[i] = 0; w.res[i] = 0; w.hp[i] = Math.min(p.hearts[i], hp); w.safe[i] = w.t + 50; say?.({ k: 'up', t: w.t, p: i, by }); blast(p, w, w.px[i], w.py[i], 2_600, 30, by >= 0 ? by : i, 560, say); if (by >= 0 && by !== i) w.did[by * NS + 2] += 1; }
function folk(p: Plan, w: World, say: Say): void {
  const t = w.t;
  for (let i = 0; i < w.n; i++) {
    if (!alive(w, i)) { let n = 0; let by = -1; for (let j = 0; j < w.n; j++) if (j !== i && alive(w, j) && (w.px[j] - w.px[i]) ** 2 + (w.py[j] - w.py[i]) ** 2 < HELP_R * HELP_R) { n++; if (by < 0 || !w.ghost[j]) by = j; } w.res[i] = n ? w.res[i] + n : Math.max(0, w.res[i] - 1); if (w.res[i] >= HELP_T) rise(p, w, i, by, 3, say); else if (t - w.down[i] >= SELF_T && live(w) > 0) rise(p, w, i, -1, 2, say); continue; }
    if (w.safe[i] <= t && !w.ghost[i]) { let bad = false; near(w, w.px[i], w.py[i], PLAYER_R * 0.62, (e, d2) => { const R = FOES[w.ek[e]].r * 0.86 + PLAYER_R * 0.62; if (w.ek[e] === BAG || t < w.freeze || d2 > R * R) return; bad = true; return false; }); if (bad) ouch(w, i, say); }
  }
  let m = 0; for (let i = 0; i < w.ns; i++) { let dead = w.se[i] <= t; w.sx[i] += w.svx[i]; w.sy[i] += w.svy[i]; for (let j = 0; j < w.n && !dead; j++) if (target(w, j) && (w.px[j] - w.sx[i]) ** 2 + (w.py[j] - w.sy[i]) ** 2 < 150_000) { dead = true; ouch(w, j, say); } if (dead || w.sx[i] < 0 || w.sy[i] < 0 || w.sx[i] > SPAN || w.sy[i] > SPAN) continue; if (m !== i) for (const a of S_ARR) w[a][m] = w[a][i]; m++; } w.ns = m;
  // 콩과 선물 줍기
  if (t % 2 === 0) { m = 0; for (let i = 0; i < w.nn; i++) { let got = -1; for (let j = 0; j < w.n; j++) if (alive(w, j)) { const r = 1_250 * p.mods[j].reach; if ((w.px[j] - w.nx[i]) ** 2 + (w.py[j] - w.ny[i]) ** 2 < r * r) { got = j; break; } } if (got >= 0) { w.did[got * NS + 1] += w.nv[i]; say?.({ k: 'bean', t, p: got, x: w.nx[i], y: w.ny[i], n: w.nv[i] }); continue; } if (m !== i) for (const a of N_ARR) w[a][m] = w[a][i]; m++; } w.nn = m; }
  m = 0; for (let i = 0; i < w.ni; i++) { let got = -1; for (let j = 0; j < w.n; j++) if (target(w, j) && (w.px[j] - w.ix[i]) ** 2 + (w.py[j] - w.iy[i]) ** 2 < 810_000) got = j; if (got >= 0) gift(p, w, got, w.ik[i], w.ix[i], w.iy[i], say); if (got >= 0 || w.it[i] <= t) continue; if (m !== i) for (const a of I_ARR) w[a][m] = w[a][i]; m++; } w.ni = m;
  if (live(w) === 0) { if (!w.wipe) w.wipe = t; else if (t - w.wipe >= TEAM_T) { if (w.spare > 0) { w.spare--; w.wipe = 0; say?.({ k: 'team', t }); w.ns = 0; for (let i = 0; i < w.n; i++) rise(p, w, i, -1, 4, say); } else { w.over = 2; say?.({ k: 'over', t, win: false }); } } } else w.wipe = 0;
}
function gift(p: Plan, w: World, by: number, i: number, x: number, y: number, say: Say): void {
  say?.({ k: 'item', t: w.t, p: by, i, x, y }); if (i === 0) for (let j = 0; j < w.n; j++) { if (alive(w, j)) w.hp[j] = Math.min(p.hearts[j], w.hp[j] + 2); } else if (i === 1) for (let j = 0; j < w.n; j++) { if (alive(w, j)) blast(p, w, w.px[j], w.py[j], 6_500, Math.round(60 * p.hp), j, 500, say); } else if (i === 2) { for (let j = 0; j < w.nn; j++) w.did[by * NS + 1] += w.nv[j]; say?.({ k: 'bean', t: w.t, p: by, x, y, n: w.nn }); w.nn = 0; } else w.freeze = w.t + 5 * SEC;
}

/** 한 박자. keys 는 사람마다 글자 하나(코드), fix 는 심판이 바로잡은 자리 */
export function beat(p: Plan, w: World, keys: ArrayLike<number>, say: Say = null): void {
  if (w.over) return; w.t++; const t = w.t; sift(w);
  for (let i = 0; i < w.n; i++) {
    w.ox[i] = w.px[i]; w.oy[i] = w.py[i]; const c = keys[i] ?? LOST; w.ghost[i] = c === LOST ? 1 : 0; let d = -1; if (alive(w, i)) { if (c === AUTO) { if ((t + i) % { easy: 7, normal: 4, hard: 2 }[p.e.level[i]] === 0) w.bd[i] = steer(p, w, i); d = w.bd[i]; } else { const k = dirKey(c); d = k < 0 ? -1 : k * 2; } } w.go[i] = d >= 0 ? 1 : 0;
    if (d >= 0) { const [x, y] = pace(p, i, w.px[i], w.py[i], d); w.did[i * NS + 4] += 1; w.px[i] = x; w.py[i] = y; w.pd[i] = d; }
  }
  come(p, w, say); swarm(p, w, say); sift(w); for (let i = 0; i < w.n; i++) if (alive(w, i)) fire(p, w, i, say); fly(p, w, say); folk(p, w, say);
  let m = 0; for (let i = 0; i < w.ne; i++) { if (w.eh[i] <= 0) continue; if (m !== i) for (const a of E_ARR) w[a][m] = w[a][i]; m++; } w.ne = m;
  if (!w.over && (p.boss < 0 ? t >= p.end : w.bossAt ? t >= w.bossAt + 70 : t >= p.end + BOSS_MORE * SEC)) { w.over = 1; say?.({ k: 'over', t, win: true }); }
  if (t % TIDY === 0) tidy(w);
}
/** 짧은 글로 적어도 똑같이 이어지게 맞춘다. 모든 폰이 같은 박자에 한다 */
function tidy(w: World): void {
  for (let i = 0; i < w.ne; i++) { w.ex[i] = snap(w.ex[i]); w.ey[i] = snap(w.ey[i]); w.em[i] = 0; if (Math.abs(w.ekx[i]) + Math.abs(w.eky[i]) < 24) { w.ekx[i] = 0; w.eky[i] = 0; } if (w.ez[i] <= w.t) w.ez[i] = 0; }
  for (let i = 0; i < w.nb; i++) { w.bx[i] = snap(w.bx[i]); w.by[i] = snap(w.by[i]); w.bi[i] = i + 1; } w.shots = w.nb + 1; for (let i = 0; i < w.ns; i++) { w.sx[i] = snap(w.sx[i]); w.sy[i] = snap(w.sy[i]); }
}

// ═══ 방에 적는 모양 ═══ 숫자마다 정해진 글자 수로 (36진수)
const enc = (v: number, n: number): string => { const s = Math.max(0, Math.min(36 ** n - 1, Math.round(v))).toString(36); return s.length < n ? '0'.repeat(n - s.length) + s : s; };
/** 때는 지금부터 남은 만큼으로 (0 은 없음) */
export function packWorld(w: World): string {
  const t = w.t; const left = (v: number, n = 2) => enc(v > t ? v - t : 0, n); const g = (v: number) => enc(v / GRAIN, 2); let E = ''; let B = ''; let S0 = ''; let N = ''; let Z = ''; let I = '';
  for (let i = 0; i < w.ne; i++) { const st = w.es[i] || w.ea[i] || w.ed[i] ? 1 : 0; const kn = w.ekx[i] || w.eky[i] ? 2 : 0; const sl = w.ez[i] ? 4 : 0; const big = w.eh[i] >= 1296 ? 8 : 0; E += enc(w.eid[i], 3) + enc(w.ek[i], 1) + g(w.ex[i]) + g(w.ey[i]) + enc(st | kn | sl | big, 1) + enc(w.eh[i], big ? 4 : 2) + enc(w.eg[i], 1) + (st ? enc(w.es[i], 1) + (w.ea[i] ? enc(w.ea[i], 3) : '000') + enc(w.ed[i], 2) : '') + (kn ? enc(w.ekx[i] + 648, 2) + enc(w.eky[i] + 648, 2) : '') + (sl ? left(w.ez[i]) : ''); }
  for (let i = 0; i < w.nb; i++) B += enc(w.bk[i], 1) + enc(w.bo[i], 1) + g(w.bx[i]) + g(w.by[i]) + enc(w.bvx[i] / 2 + 648, 2) + enc(w.bvy[i] / 2 + 648, 2) + left(w.be[i]) + enc(Math.min(35, w.bp[i]), 1) + enc(w.bs[i], 1);
  for (let i = 0; i < w.ns; i++) S0 += g(w.sx[i]) + g(w.sy[i]) + enc(w.svx[i] / 2 + 648, 2) + enc(w.svy[i] / 2 + 648, 2) + left(w.se[i]);
  for (let i = 0; i < w.nn; i++) N += g(w.nx[i]) + g(w.ny[i]) + enc(w.nv[i], 1);
  for (let i = 0; i < w.nz; i++) Z += enc(w.zk[i], 1) + g(w.zx[i]) + g(w.zy[i]) + enc(w.zfx[i], 4) + enc(w.zfy[i], 4) + enc(w.zr[i], 3) + left(w.zt[i]) + enc(w.zo[i], 1);
  for (let i = 0; i < w.ni; i++) I += enc(w.ik[i], 1) + g(w.ix[i]) + g(w.iy[i]) + left(w.it[i]);
  const P = Array.from({ length: w.n }, (_, i) => enc(w.px[i], 4) + enc(w.py[i], 4) + enc(w.pd[i], 2) + enc(w.hp[i], 1) + left(w.safe[i]) + (w.down[i] ? enc(w.down[i], 3) : '000') + enc(w.res[i], 2) + enc(w.bd[i] + 1, 2) + enc(w.ghost[i], 1) + enc(w.go[i], 1) + ARMS.map((_a, k) => left(w.cd[i * ARMS.length + k])).join('') + STATS.map((_s, k) => enc(w.did[i * NS + k], 4)).join('')).join('');
  return [NUMS.map((k) => w[k]).join(','), P, E, B, S0, N, Z, I].join('|');
}
export function unpackWorld(n: number, raw: string): World | null {
  const l = typeof raw === 'string' ? raw.split('|') : []; if (l.length !== 8) return null; const w = new World(n); const nums = l[0].split(',').map(Number); if (nums.length !== NUMS.length || !nums.every(Number.isFinite)) return null; NUMS.forEach((k, i) => { (w as unknown as Record<string, number>)[k] = nums[i]; });
  const t = w.t; let s = ''; let at = 0; const open = (x: string) => { s = x; at = 0; }; const q = (m: number): number => { const v = parseInt(s.slice(at, at + m), 36); at += m; return v || 0; }; const left = (m = 2): number => { const v = q(m); return v ? t + v : 0; }; const g = () => q(2) * GRAIN;
  open(l[1]); for (let i = 0; i < n; i++) { w.px[i] = w.ox[i] = q(4); w.py[i] = w.oy[i] = q(4); w.pd[i] = q(2); w.hp[i] = q(1); w.safe[i] = left(); w.down[i] = q(3); w.res[i] = q(2); w.bd[i] = q(2) - 1; w.ghost[i] = q(1); w.go[i] = q(1); for (let k = 0; k < ARMS.length; k++) w.cd[i * ARMS.length + k] = left(); for (let k = 0; k < NS; k++) w.did[i * NS + k] = q(4); } if (at !== s.length) return null;
  open(l[2]); while (at < s.length && w.ne < CAP_E) { const i = w.ne++; w.eid[i] = q(3); w.ek[i] = Math.min(FOES.length - 1, q(1)); w.ex[i] = w.eox[i] = g(); w.ey[i] = w.eoy[i] = g(); const f = q(1); w.eh[i] = q(f & 8 ? 4 : 2); w.eg[i] = Math.min(n - 1, q(1)); if (f & 1) { w.es[i] = q(1); w.ea[i] = q(3); w.ed[i] = q(2); } if (f & 2) { w.ekx[i] = q(2) - 648; w.eky[i] = q(2) - 648; } if (f & 4) w.ez[i] = left(); }
  open(l[3]); while (at < s.length && w.nb < CAP_B) { const i = w.nb++; w.bk[i] = q(1); w.bo[i] = Math.min(n - 1, q(1)); w.bx[i] = g(); w.by[i] = g(); w.bvx[i] = (q(2) - 648) * 2; w.bvy[i] = (q(2) - 648) * 2; w.be[i] = left(); w.bp[i] = q(1); w.bs[i] = q(1); w.bi[i] = i + 1; }
  open(l[4]); while (at < s.length && w.ns < CAP_S) { const i = w.ns++; w.sx[i] = g(); w.sy[i] = g(); w.svx[i] = (q(2) - 648) * 2; w.svy[i] = (q(2) - 648) * 2; w.se[i] = left(); }
  open(l[5]); while (at < s.length && w.nn < CAP_N) { const i = w.nn++; w.nx[i] = g(); w.ny[i] = g(); w.nv[i] = q(1); }
  open(l[6]); while (at < s.length && w.nz < CAP_Z) { const i = w.nz++; w.zk[i] = q(1); w.zx[i] = g(); w.zy[i] = g(); w.zfx[i] = q(4); w.zfy[i] = q(4); w.zr[i] = q(3); w.zt[i] = left(); w.zo[i] = Math.min(n - 1, q(1)); }
  open(l[7]); while (at < s.length && w.ni < CAP_I) { const i = w.ni++; w.ik[i] = q(1) % 4; w.ix[i] = g(); w.iy[i] = g(); w.it[i] = left(); }
  return w;
}
