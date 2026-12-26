// 김장독을 지켜라가 돌아가는 셈. 심판과 모든 폰이 이 코드 하나로 같은 마당을 굴린다. 순수 코드.
// 한 박자(0.1초)씩 정수로만 센다. 사람이 하는 것은 누름(Tap) 하나뿐이고, 누름은 제때의 박자 사이에 끼워 넣는다.
// 그래서 한 번에 굴리나 나눠 굴리나, 글로 적었다가 이어 굴리나 답이 같다. 둘이 같은 자리에 세우거나 같은 배춧잎을 쓰면 먼저 누른 사람 것이 되고, 같은 때면 앞 번호가 먼저다.
import { ARM, ARMS, THIEF, U, YARDS, comers, hidden, roadsOf, sellOf, spotOn, wavesOf, type Arm, type Kind, type Len, type Yard } from './yard';

export type Mob = 'easy' | 'normal' | 'hard';
export const MOBS: Record<Mob, { label: string; hp: number }> = { easy: { label: '살살', hp: 0.6 }, normal: { label: '보통', hp: 0.85 }, hard: { label: '우르르', hp: 1.35 } };
export interface Env { k: Yard; seats: string[]; /** 몇 번째 마당인가 (솜씨가 돌아가며 바뀐다) */ turn: number; mob: Mob; len: Len }
export const STEP = 100; export const JARS = 10; export const PURSE = 170;
/** 첫 떼까지 · 떼 사이 (박자) */
export const FIRST = 90; export const EVERY = 180; const CALM = 25; const TAIL = 900;

/** 솜씨: 저마다 하나씩, 22초마다 */
export type Skill = 'pepper' | 'ice' | 'dog' | 'drum';
export const SKILLS: Skill[] = ['pepper', 'ice', 'dog', 'drum'];
export const SKILL: Record<Skill, { name: string; emoji: string; line: string; r: number }> = {
  pepper: { name: '고춧가루 팡', emoji: '🌶️', line: '모인 도둑을 한꺼번에', r: 1.7 }, ice: { name: '얼음 동동', emoji: '🧊', line: '도둑을 꽁꽁 얼려요', r: 1.9 },
  dog: { name: '바둑이 출동', emoji: '🐕', line: '도둑을 뒤로 쫓고, 든 독도 놓게 해요', r: 1.7 }, drum: { name: '신나는 꽹과리', emoji: '🥁', line: '둘레의 무기가 두 배로 빨라져요', r: 2.8 },
};
export const skillOf = (e: Env, i: number): Skill => SKILLS[(i + e.turn) % SKILLS.length];
export const SKILL_GAP = 220; const SKILL_FIRST = 100; export const POKE_GAP = 6;
const DRUM_MS = 70; const ICE = 28; const COLD = 22; const HOT = 25; const STUN = 90;
export const pokeOf = (wave: number): number => 8 + Math.floor(1.5 * Math.max(0, wave));

export interface Foe { id: number; k: Kind; /** 길 번호 */ r: number; /** 입구에서 간 거리 (U) */ d: number; hp: number; /** 몇째 떼였나 */ v: number; /** 매움 · 차가움 · 얼음이 풀리는 박자 */ hot: number; cold: number; ice: number; /** 3단계 동치미에 맞아 더 느리다 (차가운 동안) */ deep: boolean; /** 들고 가는 독 */ jar: number; /** 돌아가는 중 */ back: boolean }
export interface Tower { k: Arm; lv: number; /** 다시 쏠 수 있는 박자 */ cd: number; /** 멈춰 있는 때까지 */ stun: number; /** 꽹과리 */ up: number; /** 세운 사람 */ by: number }
/** 날아가는 것 하나. x · y 는 쏠 때 겨눈 곳 (칸 × 100) */
export interface Shot { s: number; k: Arm; lv: number; id: number; from: number; at: number; x: number; y: number }
export const STATS = ['catch', 'save', 'build', 'up', 'poke', 'skill', 'fix'] as const;
export type Stat = (typeof STATS)[number];
export interface Hand { /** 마지막으로 받은 누름 */ n: number; poke: number; skill: number; did: number[] }
export interface World {
  t: number; money: number; jars: number; lost: number; caught: number; foes: Foe[]; id: number; towers: (Tower | null)[]; shots: Shot[]; hands: Hand[];
  /** 지금 몇째 떼 (−1 이면 아직) · 시작한 박자 · 그 떼에서 몇이 나왔나 · 다음 떼 */ wave: number; waveAt: number; out: number; nextAt: number; /** 끝난 박자 (0 이면 아직) */ end: number;
}
/** 누름 하나. k 가 무엇인지에 따라 a · b 의 뜻이 다르다 */
export const TAP = { build: 0, up: 1, sell: 2, poke: 3, skill: 4, fix: 5 } as const;
export interface Tap { s: number; n: number; /** TAP */ k: number; /** 자리 · 도둑 번호 · x × 10 */ a: number; /** 무기 번호 · 키울 단계 · y × 10 */ b: number; ms: number }
export type Why = 'poor' | 'taken' | 'wait' | 'full';
/** 화면에 알리는 일. id 가 같으면 같은 일이다 (다시 굴려도 한 번만 알린다) */
export type Event = { id: string; t: number } & (
  | { k: 'build' | 'up' | 'sell'; s: number; at: number; arm: Arm; lv: number; n: number } | { k: 'no'; s: number; why: Why; at: number }
  | { k: 'fire'; at: number; arm: Arm } | { k: 'hit'; arm: Arm; x: number; y: number; big: boolean; mix: boolean }
  | { k: 'poke'; s: number; x: number; y: number } | { k: 'skill'; s: number; skill: Skill; x: number; y: number; n: number }
  | { k: 'down'; kind: Kind; x: number; y: number; pay: number; jar: number; s: number } | { k: 'grab' | 'lost' | 'drop'; kind: Kind; x: number; y: number; n: number }
  | { k: 'wave'; n: number; last: boolean } | { k: 'boss'; kind: Kind } | { k: 'stun'; at: number } | { k: 'fix'; s: number; at: number } | { k: 'call'; x: number; y: number } | { k: 'end'; win: boolean });
export type Say = (e: Event) => void;
const mute: Say = () => {};

/** 사람이 많을수록 도둑이 튼튼하다 (저마다 꿀밤과 솜씨가 있으니까) */
export const crowdHp = (n: number): number => 72 + 17 * Math.min(8, n);
const hpMemo = new Map<string, number>();
export function hpOf(e: Env, k: Kind, v: number): number { const key = `${k}${v}${e.mob}${e.len}${e.k}${e.seats.length}`; let h = hpMemo.get(key); if (h === undefined) { if (hpMemo.size > 2_000) hpMemo.clear(); const deep = { yard: 1.6, garden: 1.62, hill: 1.9 }[e.k]; h = Math.round((THIEF[k].hp * MOBS[e.mob].hp * crowdHp(e.seats.length) * deep * (100 + 32 * v)) / 10_000); hpMemo.set(key, h); } return h; }
export function newWorld(e: Env): World {
  return { t: 0, money: PURSE, jars: JARS, lost: 0, caught: 0, foes: [], id: 1, towers: YARDS[e.k].spots.map(() => null), shots: [], hands: e.seats.map(() => ({ n: 0, poke: 0, skill: SKILL_FIRST, did: STATS.map(() => 0) })), wave: -1, waveAt: 0, out: 0, nextAt: FIRST, end: 0 };
}
export const copyWorld = (w: World): World => ({ ...w, foes: w.foes.map((f) => ({ ...f })), towers: w.towers.map((x) => (x ? { ...x } : null)), shots: w.shots.map((x) => ({ ...x })), hands: w.hands.map((h) => ({ ...h, did: [...h.did] })) });
export const placeOf = (e: Env, f: Pick<Foe, 'r' | 'd'>): [number, number] => spotOn(roadsOf(e.k)[f.r], f.d);
export const unseen = (e: Env, f: Pick<Foe, 'r' | 'd'>): boolean => hidden(roadsOf(e.k)[f.r], f.d);
const near = (ax: number, ay: number, bx: number, by: number, r: number): boolean => (ax - bx) * (ax - bx) + (ay - by) * (ay - by) <= r * r;

/** 이 박자에 이 도둑이 가는 거리 (돌아가면 음수) */
export function paceOf(e: Env, f: Foe, t: number): number {
  if (f.ice > t) return 0; const d = THIEF[f.k]; let v = d.pace; if (f.k === 'B' && (t + f.id * 7) % 75 < 18) v = Math.floor(v * 2.8);
  if (f.cold > t) v = Math.floor(v * (d.boss ? 0.78 : f.deep ? 0.4 : 0.58)); if (f.back) v = -Math.floor(v * 1.5); return v;
}

// ═══ 맞기 ═══
interface Now { e: Env; w: World; say: Say; dead: boolean }
function hurt(q: Now, f: Foe, dmg: number, by: number, bare = false): void {
  if (f.hp <= 0) return; const { e, w } = q; f.hp -= Math.max(1, dmg - (bare ? 0 : THIEF[f.k].hard)); if (f.hp > 0) return;
  f.hp = 0; q.dead = true; const [x, y] = placeOf(e, f); const pay = THIEF[f.k].pay; w.money += pay; w.caught += 1; const h = w.hands[by]; if (h) h.did[0] += 1;
  if (f.jar) { w.jars += f.jar; if (h) h.did[1] += f.jar; } q.say({ id: `down${f.id}`, t: w.t, k: 'down', kind: f.k, x, y, pay, jar: f.jar, s: by });
}
const sweep = (q: Now) => { if (q.dead) { q.w.foes = q.w.foes.filter((f) => f.hp > 0); q.dead = false; } };

// ═══ 누름 ═══
export function tap(e: Env, w: World, a: Tap, say: Say = mute): void {
  const h = w.hands[a.s]; if (!h) return; h.n = Math.max(h.n, a.n); if (w.end) return; const t = w.t; const id = `${a.s}/${a.n}`; const no = (why: Why, at = a.a) => say({ id: `no${id}`, t, k: 'no', s: a.s, why, at }); const q: Now = { e, w, say, dead: false };
  if (a.k === TAP.build) {
    const arm = ARMS[a.b]; if (!arm || a.a < 0 || a.a >= w.towers.length) return; if (w.towers[a.a]) return no('taken'); const c = ARM[arm].cost[0]; if (w.money < c) return no('poor');
    w.money -= c; w.towers[a.a] = { k: arm, lv: 1, cd: t + 3, stun: 0, up: 0, by: a.s }; h.did[2] += 1; say({ id: `build${id}`, t, k: 'build', s: a.s, at: a.a, arm, lv: 1, n: c });
  } else if (a.k === TAP.up) {
    // 몇 단계로 키우라고 눌렀는지를 같이 본다: 둘이 같이 눌러도 한 단계만 오르고 배춧잎도 한 번만 쓴다
    const x = w.towers[a.a]; if (!x || a.b < 2 || a.b > 3) return; if (x.lv !== a.b - 1) { if (x.lv >= a.b) no('taken'); return; } const c = ARM[x.k].cost[a.b - 1]; if (w.money < c) return no('poor');
    w.money -= c; x.lv = a.b; h.did[3] += 1; say({ id: `up${id}`, t, k: 'up', s: a.s, at: a.a, arm: x.k, lv: a.b, n: c });
  } else if (a.k === TAP.sell) {
    const x = w.towers[a.a]; if (!x || x.lv !== a.b) return; const n = sellOf(x.k, x.lv); w.money += n; w.towers[a.a] = null; say({ id: `sell${id}`, t, k: 'sell', s: a.s, at: a.a, arm: x.k, lv: x.lv, n });
  } else if (a.k === TAP.poke) {
    const f = w.foes.find((x) => x.id === a.a); if (!f || t < h.poke || unseen(e, f)) return; h.poke = t + POKE_GAP; h.did[4] += 1; const [x, y] = placeOf(e, f); say({ id: `poke${id}`, t, k: 'poke', s: a.s, x, y }); hurt(q, f, pokeOf(w.wave), a.s, true); sweep(q);
  } else if (a.k === TAP.fix) {
    const x = w.towers[a.a]; if (!x || x.stun <= t) return; x.stun = 0; h.did[6] += 1; say({ id: `fix${id}`, t, k: 'fix', s: a.s, at: a.a });
  } else if (a.k === TAP.skill) {
    if (t < h.skill) return no('wait', -1); const x = a.a / 10; const y = a.b / 10; const s = skillOf(e, a.s); const r = SKILL[s].r; h.skill = t + SKILL_GAP; h.did[5] += 1; let n = 0;
    if (s === 'drum') w.towers.forEach((o, i) => { const [ox, oy] = YARDS[e.k].spots[i]; if (o && near(ox, oy, x, y, r)) { o.up = t + DRUM_MS; n += 1; } });
    else for (const f of w.foes) {
      const [fx, fy] = placeOf(e, f); if (!near(fx, fy, x, y, r) || unseen(e, f)) continue; n += 1; const boss = !!THIEF[f.k].boss;
      if (s === 'pepper') { f.hot = t + HOT * 2; hurt(q, f, 55 + 14 * Math.max(0, w.wave), a.s, true); } else if (s === 'ice') { f.deep &&= f.cold > t; f.ice = Math.max(f.ice, t + (boss ? 10 : ICE)); f.cold = Math.max(f.cold, t + ICE + COLD * 2); }
      else { const len = roadsOf(e.k)[f.r].len; if (f.jar) { w.jars += f.jar; h.did[1] += f.jar; say({ id: `drop${id}/${f.id}`, t, k: 'drop', kind: f.k, x: fx, y: fy, n: f.jar }); f.jar = 0; } const far = boss ? 1_200 : 3_200; f.d = f.back ? Math.max(1, f.d - far) : Math.max(0, Math.min(len, f.d) - far); }
    }
    sweep(q); say({ id: `skill${id}`, t, k: 'skill', s: a.s, skill: s, x, y, n });
  }
}

// ═══ 한 박자 ═══
/** 무기가 겨눌 도둑: 독을 들고 나가는 도둑이 먼저, 그다음은 장독대에 가까운 차례. 무 투석기는 튼튼한 것부터, 동치미는 안 언 것부터 */
export function aim(e: Env, w: World, at: number, skip = -1): Foe | null {
  const x = w.towers[at]!; const d = ARM[x.k]; const [tx, ty] = YARDS[e.k].spots[at]; const r = d.range[x.lv - 1]; const roads = roadsOf(e.k); let best: Foe | null = null; let top = -1;
  for (const f of w.foes) {
    if (f.id === skip) continue; const road = roads[f.r]; if ((road.air && !d.air) || hidden(road, f.d)) continue; const [fx, fy] = spotOn(road, f.d); if (!near(fx, fy, tx, ty, r)) continue;
    let v = f.jar ? 200_000 - f.d : f.back ? 0 : 100_000 - (road.len - f.d); if (x.k === 'm') v += f.hp * 40; if (x.k === 'w' && f.cold > w.t + 4) v -= 90_000; if (v > top) { top = v; best = f; }
  }
  return best;
}
function shoot(e: Env, w: World, at: number, f: Foe, say: Say): void { const x = w.towers[at]!; const [tx, ty] = YARDS[e.k].spots[at]; const [fx, fy] = placeOf(e, f); const far = Math.sqrt((tx - fx) * (tx - fx) + (ty - fy) * (ty - fy)); w.shots.push({ s: at, k: x.k, lv: x.lv, id: f.id, from: w.t, at: w.t + Math.max(1, Math.ceil(far / ARM[x.k].fly)), x: Math.round(fx * 100), y: Math.round(fy * 100) }); say({ id: `fire${at}/${w.t}`, t: w.t, k: 'fire', at, arm: x.k }); }
function land(q: Now, o: Shot): void {
  const { e, w } = q; const t = w.t; const d = ARM[o.k]; const lv = o.lv - 1; const by = w.towers[o.s]?.by ?? -1; const goal = w.foes.find((f) => f.id === o.id && f.hp > 0); const [x, y] = goal ? placeOf(e, goal) : [o.x / 100, o.y / 100]; const r = d.splash[lv]; let mix = false; const roads = roadsOf(e.k);
  const list = r ? w.foes.filter((f) => { const [fx, fy] = placeOf(e, f); return f.hp > 0 && near(fx, fy, x, y, r) && (d.air || !roads[f.r].air) && !unseen(e, f); }) : goal ? [goal] : [];
  for (const f of list) {
    let n = d.dmg[lv]; if (o.k === 'g') f.hot = t + HOT; if (o.k === 'c' && f.hot > t) { n = Math.floor(n * 1.5); mix = true; } if (o.k === 'm') { if (f.cold > t) { n = Math.floor(n * 1.5); mix = true; } if (o.lv === 3) f.ice = Math.max(f.ice, t + (THIEF[f.k].boss ? 3 : 9)); }
    if (o.k === 'w') { f.deep = o.lv === 3 || (f.deep && f.cold > t); f.cold = Math.max(f.cold, t + COLD); } hurt(q, f, n, by);
  }
  if (list.length || r) q.say({ id: `hit${o.s}/${o.at}/${o.id}`, t, k: 'hit', arm: o.k, x, y, big: r > 0, mix });
}
function beat(e: Env, w: World, say: Say): void {
  w.t += 1; const t = w.t; const roads = roadsOf(e.k); const all = wavesOf(e.k, e.len).length; const q: Now = { e, w, say, dead: false };
  // 떼
  const list = w.wave >= 0 ? comers(e.k, e.len, w.wave) : []; if (w.wave + 1 < all && t >= w.nextAt) { w.wave += 1; w.waveAt = t; w.out = 0; w.nextAt = t + EVERY; if (w.wave) w.money += 40 + 8 * w.wave; say({ id: `wave${w.wave}`, t, k: 'wave', n: w.wave, last: w.wave === all - 1 }); }
  const come = w.waveAt === t ? comers(e.k, e.len, w.wave) : list; if (w.wave >= 0) while (w.out < come.length && t >= w.waveAt + come[w.out][0]) { const [, k, r] = come[w.out++]; w.foes.push({ id: w.id++, k, r, d: 0, hp: hpOf(e, k, w.wave), v: w.wave, hot: 0, cold: 0, ice: 0, deep: false, jar: 0, back: false }); if (THIEF[k].boss) say({ id: `boss${w.wave}`, t, k: 'boss', kind: k }); }
  // 도둑
  const more: Foe[] = []; let gone = false;
  for (const f of w.foes) {
    f.d += paceOf(e, f, t); const road = roads[f.r];
    if (!f.back && f.d >= road.len) { f.d = road.len; const n = Math.min(THIEF[f.k].grab, w.jars); f.back = true; f.jar = n; w.jars -= n; if (n) { const p = spotOn(road, f.d); say({ id: `grab${f.id}/${t}`, t, k: 'grab', kind: f.k, x: p[0], y: p[1], n }); } }
    else if (f.back && f.d <= 0) { f.hp = -1; gone = true; if (f.jar) { w.lost += f.jar; const p = spotOn(road, 400); say({ id: `lost${f.id}`, t, k: 'lost', kind: f.k, x: p[0], y: p[1], n: f.jar }); } }
    if (f.hp <= 0) continue; const tune = t + f.id * 7;
    if (f.k === 'R' && tune % 65 === 0 && !f.back) { for (const back of [500, 1_000]) more.push({ id: w.id++, k: 'm', r: f.r, d: Math.max(0, f.d - back), hp: hpOf(e, 'm', f.v), v: f.v, hot: 0, cold: 0, ice: 0, deep: false, jar: 0, back: false }); const p = spotOn(road, f.d); say({ id: `call${f.id}/${t}`, t, k: 'call', x: p[0], y: p[1] }); }
    if (f.k === 'D' && tune % 60 === 0 && !hidden(road, f.d)) { const p = spotOn(road, f.d); let at = -1; let top = 1e9; w.towers.forEach((o, i) => { if (!o || o.stun > t) return; const [ox, oy] = YARDS[e.k].spots[i]; const far = (ox - p[0]) ** 2 + (oy - p[1]) ** 2; if (far < 12 && far < top) { top = far; at = i; } }); if (at >= 0) { w.towers[at]!.stun = t + STUN; say({ id: `stun${at}/${t}`, t, k: 'stun', at }); } }
  }
  if (gone) w.foes = w.foes.filter((f) => f.hp > 0); w.foes.push(...more);
  // 날아가던 것이 닿는다
  if (w.shots.some((o) => o.at <= t)) { const due = w.shots.filter((o) => o.at <= t); w.shots = w.shots.filter((o) => o.at > t); for (const o of due) land(q, o); sweep(q); }
  // 쏘기
  w.towers.forEach((x, i) => { if (!x || t < x.cd || x.stun > t) return; const f = aim(e, w, i); if (!f) return; shoot(e, w, i, f, say); if (x.k === 'g' && x.lv === 3) { const g = aim(e, w, i, f.id); if (g) shoot(e, w, i, g, say); } const gap = ARM[x.k].gap[x.lv - 1]; x.cd = t + (x.up > t ? Math.ceil(gap / 2) : gap); });
  // 다 잡았으면 다음 떼를 당기고, 마지막 떼까지 다 잡았거나 독이 하나도 없으면 끝
  const out = w.wave >= 0 && w.out >= comers(e.k, e.len, w.wave).length; if (!w.foes.length && out && w.wave + 1 < all) w.nextAt = Math.min(w.nextAt, t + CALM);
  const held = w.foes.some((f) => f.jar); if ((!w.jars && !held) || (!w.foes.length && out && w.wave === all - 1) || (w.wave === all - 1 && t > w.waveAt + TAIL)) { if (w.jars || held) for (const f of w.foes) w.lost += f.jar; w.end = t; say({ id: 'end', t, k: 'end', win: w.jars > 0 }); }
}
/** 마당을 to(ms)까지 흘린다 (w 를 바꾼다) */
export function flow(e: Env, w: World, to: number, say: Say = mute): World { while (!w.end && (w.t + 1) * STEP <= to) beat(e, w, say); return w; }
/** 누름을 때 차례로 넣으면서 to 까지 굴린다. 아직 때가 안 된 누름을 돌려준다 */
export function runTaps(e: Env, w: World, taps: Tap[], to: number, say: Say = mute): Tap[] {
  const l = [...taps].sort((a, b) => a.ms - b.ms || a.s - b.s || a.n - b.n); let k = 0; for (; k < l.length && l[k].ms <= to; k++) { flow(e, w, l[k].ms, say); tap(e, w, l[k], say); } flow(e, w, to, say); return l.slice(k);
}

// ═══ 방에 적는 모양 ═══ 짧은 글 한 줄로 (빈 칸을 Firebase 가 지우지 않게, 양도 적게). 지난 때는 0 으로 적는다
export function packWorld(w: World): string {
  const t = w.t; const due = (v: number) => (v > t ? v - t : 0);
  return JSON.stringify([
    [t, w.money, w.jars, w.lost, w.caught, w.id, w.wave, w.waveAt, w.out, w.nextAt, w.end], w.foes.map((f) => [f.id, f.k, f.r, f.d, f.hp, f.v, due(f.hot), due(f.cold), due(f.ice), f.jar, (f.back ? 1 : 0) + (f.deep && f.cold > t ? 2 : 0)].join(' ')).join(';'),
    w.towers.map((x) => (x ? [x.k, x.lv, due(x.cd), due(x.stun), due(x.up), x.by].join(' ') : '')).join(';'), w.shots.map((o) => [o.s, o.k, o.lv, o.id, o.from - t, o.at - t, o.x, o.y].join(' ')).join(';'), w.hands.map((h) => [h.n, due(h.poke), due(h.skill), ...h.did].join(' ')).join(';'),
  ]);
}
export function unpackWorld(e: Env, raw: string): World {
  const w = newWorld(e); let v: [number[], string, string, string, string]; try { v = JSON.parse(raw); } catch { return w; } if (!Array.isArray(v) || v.length < 5 || !Array.isArray(v[0])) return w;
  const [[t, money, jars, lost, caught, id, wave, waveAt, out, nextAt, end], foes, towers, shots, hands] = v; const cut = (s: string) => (s ? s.split(';').map((x) => x.split(' ')) : []); const due = (s: string) => (Number(s) ? t + Number(s) : 0); const tl = towers.split(';'); const hl = cut(hands);
  return {
    t, money, jars, lost, caught, id, wave, waveAt, out, nextAt, end,
    foes: cut(foes).map((x) => ({ id: Number(x[0]), k: x[1] as Kind, r: Number(x[2]), d: Number(x[3]), hp: Number(x[4]), v: Number(x[5]), hot: due(x[6]), cold: due(x[7]), ice: due(x[8]), jar: Number(x[9]), back: Number(x[10]) % 2 === 1, deep: Number(x[10]) > 1 })),
    towers: w.towers.map((_, i) => { const x = tl[i]?.split(' ') ?? []; return x.length > 5 ? { k: x[0] as Arm, lv: Number(x[1]), cd: due(x[2]), stun: due(x[3]), up: due(x[4]), by: Number(x[5]) } : null; }),
    shots: cut(shots).map((x) => ({ s: Number(x[0]), k: x[1] as Arm, lv: Number(x[2]), id: Number(x[3]), from: t + Number(x[4]), at: t + Number(x[5]), x: Number(x[6]), y: Number(x[7]) })),
    hands: w.hands.map((h, i) => { const x = hl[i]?.map(Number); return x ? { n: x[0], poke: due(String(x[1])), skill: due(String(x[2])), did: STATS.map((_, k) => x[3 + k] ?? 0) } : h; }),
  };
}
export const packTaps = (l: Tap[]): string => l.map((a) => [a.s, a.n, a.k, a.a, a.b, a.ms].join(',')).join(';');
export const unpackTaps = (raw: string): Tap[] => (raw ? raw.split(';').map((x) => { const [s, n, k, a, b, ms] = x.split(',').map(Number); return { s, n, k, a, b, ms }; }).filter((a) => Number.isFinite(a.s + a.n + a.k + a.a + a.b + a.ms)) : []);
