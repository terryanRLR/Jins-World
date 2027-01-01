// 💥 쿵쾅 탱크 (오빠 요청 2026-12-29 「포트리스 게임의 강화판」 · 「실시간으로 움직이고 차폐물도 있고 FPS 느낌이 섞인」): 장난감 탱크를 몰고 숨어 다니며 포탄을 쏘는 대결.
// 포탄은 「어디서 어떻게 쐈나」 만 나누면 모든 폰이 같은 길을 그린다 (tank/shell.ts). 어려운 것은 「누가 맞았나」 하나:
//   사람은 그 사람의 폰이 정한다. 내 화면에서 피했으면 피한 것이고, 늦게 온 포탄은 내 화면에서 다 날아온 뒤에 맞는다. NPC 는 심판이 정한다.
// 땅과 블록이 부서진 것은 심판이 적는 것이 답이고, 폰은 기다리지 않고 먼저 부숴 보인다. 폰끼리 자리를 나누는 길은 카트 · 꽃밭과 같다 (net/live.ts).
import { AHEAD, STEP, SKILL as _S, cutTrail, growTrail, newMind, openTrail, packPose, packTrail, poseAt, runBot, type Deeds, type Mind } from './tank/bot';
import { ARMS, ARM_IDS, HEAL, LOOT_IDS, isArm, roundOf, type ArmId, type LootId } from './tank/arms';
import { SINK_MS, standZ } from './tank/drive';
import { WAYS, WET, baseOf, cellOf, dig, flowTo, packLand, sizeOf, unpackLand, wallCells, wayOf, type Base, type Land } from './tank/land';
import { SHOT_LEN, airAt, hurtBy, packShot, pelletsOf, put, sweep, take, unpackShot, type Body, type Hit, type Pellet, type Shot } from './tank/shell';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';
void _S;

/** side: solo 따로따로 · team 두 편 · robots 가족 대 로봇 / mode: score 점수 내기 · last 끝까지 남기 / help 조준 도우미 */
export interface TankSettings { side: 'solo' | 'team' | 'robots'; mode: 'score' | 'last'; way: string; time: 120 | 180 | 300; rounds: 1 | 3; wind: 'on' | 'off'; help: 'on' | 'off' }
export const TANK_DEFAULTS: TankSettings = { side: 'solo', mode: 'score', way: 'mix', time: 180, rounds: 1, wind: 'on', help: 'on' };
export const MAX_PLAYERS = 8;
/** 탱크 고르기 · 모두 골랐을 때 남는 때 · 결과 · 쓰러진 뒤 다시 나올 때까지 · 나온 뒤 안 맞는 때 */
export const READY_MS = 14_000; export const HURRY_MS = 3_500; export const RESULT_MS = 11_000; export const BACK_MS = 3_200; export const SAFE_MS = 2_600;
/** 심판은 이만큼 늦게 셈한다: 늦게 온 포탄과 「내가 맞았다」 를 기다린다 */
export const LAG = 650;
export const KO_POINTS = 50; export const LIVES = 3; export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const CREDIT_MS = 8_000;

export interface Crate { id: number; k: LootId; x: number; y: number; t: number }
export interface Life { /** 몇 번째 목숨 */ n: number; x: number; y: number; /** 나온 때 */ t: number }
export interface Feed { by: string; to: string; t: number; /** 물에 빠졌다 */ sunk?: boolean }

export interface TankState extends BaseState {
  game: 'tank';
  s: TankSettings;
  /** 이번 전장 · 크기 */
  way: string; n: number;
  round: number;
  phase: 'wait' | 'ready' | 'play' | 'result' | 'final';
  phaseAt: number; goAt: number; endAt: number;
  participants: string[]; seed: number;
  /** 편 번호 (따로따로면 저마다 다르다) */
  side: Record<string, number>;
  arm: Record<string, ArmId>; /** 다음에 나올 때 탈 탱크 · 고르기를 마쳤나 */ want: Record<string, ArmId>; set: Record<string, boolean>;
  hp: Record<string, number>; life: Record<string, Life>; dead: Record<string, number>; out: Record<string, number>; left: Record<string, number>;
  /** 점수 · 쓰러뜨린 수 · 쓰러진 수 */
  sc: Record<string, number>; ko: Record<string, number>; down: Record<string, number>;
  /** 마지막으로 맞힌 사람 (물에 빠지면 그 사람 덕) · 사람마다 몇 번째 소식까지 셈했나 */
  last: Record<string, { by: string; t: number }>; seq: Record<string, number>;
  /** 날아가는 포탄 (자리 번호 + 글자) · 다 셈한 포탄 번호 */
  shots: string[]; done: string;
  /** 달라진 땅 */
  land: string;
  crates: Crate[]; nextCrate: number; crateAt: number;
  feed: Feed[];
  /** 사람: 마지막으로 온 줄 · NPC 와 자리 비운 사람: 앞으로 갈 길과 속마음 */
  at: Record<string, string>; bot: Record<string, string>; mind: Record<string, Mind>;
  /** 솥뚜껑을 쓴 NPC (이때까지) */
  pot: Record<string, number>;
  /** 사람이 바로 맞았다고 알린 포탄 (심판만 안다) */
  struck: Record<string, number[]>;
  /** 심판이 셈한 데까지 */
  seenT: number;
  order: string[]; place: Record<string, number>; got: Record<string, number>; points: Record<string, number>;
  proxy: Record<string, boolean>; rng: number; log: LogEntry[];
}
export type TankAction =
  | { type: 'at'; p: string }
  | { type: 'pick'; arm: ArmId; go?: boolean }
  | { type: 'shot'; s: string }
  /** 내가 맞았다. q 는 내 소식 번호, id 는 포탄, d 면 바로 맞았다(그 자리) */
  | { type: 'hurt'; q: number; id: string; n: number; ms: number; d?: number[] }
  | { type: 'take'; q: number; id: number; ms: number }
  | { type: 'sink'; q: number; ms: number }
  | { type: 'wall'; x: number; y: number; yaw: number; ms: number };

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const baseLand = (st: Pick<TankState, 'way' | 'n' | 'seed'> & { /** 대장과 싸우는 마당 */ yard?: boolean }): Base => baseOf(st.way, st.n, st.seed, !!st.yard);
export const airOf = (st: Pick<TankState, 'seed' | 'way' | 's'>, t: number) => airAt(st.seed, t, st.way, st.s.wind === 'on');
export const raceNo = (st: { seed: number; round: number }): number => (st.seed % 46_655) * 9 + (st.round % 9);
/** 포탄 번호: 자리 번호 1 + 때로 만든 번호 2 + 몇째 갈래 1 */
export const shotNo = (t: number): number => Math.floor(t / 100) % 1296;
export const pidOf = (i: number, no: number, p: number): string => i.toString(36) + put(no, 2) + p.toString(36);
/** 이 사람에게 아픈가: 같은 편 것은 안 아프고, 내 것은 조금만 */
export const pain = (st: Pick<TankState, 'side'>, by: string, to: string, n: number): number => (by === to ? Math.round(n * 0.35) : st.side[by] === st.side[to] ? 0 : n);
export const isSafe = (st: Pick<TankState, 'life'>, seat: string, t: number): boolean => { const l = st.life[seat]; return !l || t < l.t + SAFE_MS; };
export const living = (st: TankState | Omit<TankState, 'rng' | 'mind' | 'struck'>): string[] => st.participants.filter((x) => st.dead[x] === undefined && st.out[x] === undefined);

// ═══ 폰이 보내는 한 줄 ═══ 판4 때4 x2 y2 몸통2 포탑2 포신2 빠르기2+2 하는 일1 힘2 목숨1 + 마지막에 쏜 것 24
export interface MeLine { t: number; x: number; y: number; a: number; yaw: number; pit: number; vx: number; vy: number; /** 1 뛰는 중 · 2 솥뚜껑 · 4 쓰러짐 · 8 물 · 16 힘 모으는 중 */ f: number; hp: number; life: number; shot: string }
const TAU = Math.PI * 2; const nrm = (a: number) => ((a % TAU) + TAU) % TAU;
export const packMe = (race: number, m: MeLine): string => put(race, 4) + put(m.t, 4) + put(m.x * 30, 2) + put(m.y * 30, 2) + put(nrm(m.a) * 200, 2) + put(nrm(m.yaw) * 200, 2) + put((m.pit + 0.3) * 400, 2) + put((m.vx + 7) * 90, 2) + put((m.vy + 7) * 90, 2) + put(m.f, 1) + put(m.hp, 2) + put(m.life % 36, 1) + m.shot;
export function unpackMe(v: unknown, race: number): MeLine | null {
  if (typeof v !== 'string' || (v.length !== 26 && v.length !== 26 + SHOT_LEN) || !/^[0-9a-z]+$/.test(v) || take(v, 0, 4) !== race) return null;
  return { t: take(v, 4, 4), x: take(v, 8, 2) / 30, y: take(v, 10, 2) / 30, a: take(v, 12, 2) / 200, yaw: take(v, 14, 2) / 200, pit: take(v, 16, 2) / 400 - 0.3, vx: take(v, 18, 2) / 90 - 7, vy: take(v, 20, 2) / 90 - 7, f: take(v, 22, 1), hp: take(v, 23, 2), life: take(v, 25, 1), shot: v.slice(26) };
}

/** 심판이 아는 자리 */
export function whereIs(st: TankState, seat: string, T: number): { x: number; y: number; vx: number; vy: number } {
  const tr = openTrail(st.bot[seat]); if (tr) { const p = poseAt(tr, T); const q = poseAt(tr, T + 200); return { x: p.x, y: p.y, vx: (q.x - p.x) * 5, vy: (q.y - p.y) * 5 }; }
  const l = unpackMe(st.at[seat], raceNo(st)); const f = st.life[seat]; if (l && (!f || l.life === f.n % 36)) { const s = Math.max(0, Math.min(0.8, (T - l.t) / 1000)); return { x: l.x + l.vx * s, y: l.y + l.vy * s, vx: l.vx, vy: l.vy }; } return { x: f?.x ?? 1, y: f?.y ?? 1, vx: 0, vy: 0 };
}
/** 편 나누기 */
function sides(s: TankSettings, seats: string[], ctx: Ctx): Record<string, number> {
  const npc = (x: string) => !!ctx.seats.find((y) => y.id === x)?.isNpc; const people = seats.filter((x) => !npc(x)); const bots = seats.filter(npc);
  if (s.side === 'solo') return Object.fromEntries(seats.map((x, i) => [x, i])); if (s.side === 'robots' && people.length && bots.length) return Object.fromEntries(seats.map((x) => [x, npc(x) ? 1 : 0]));
  return Object.fromEntries([...people, ...bots].map((x, i) => [x, i % 2]));
}
const free = (st: TankState): ArmId[] => ARM_IDS.filter((a) => !Object.values(st.want).includes(a));

function startRound(st0: TankState, ctx: Ctx): TankState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS); if (seats.length < 2) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  const mix = shuffle(seats, st0.rng); const sd = rngInt(mix.state, 1, 2_000_000_000); const P = mix.items; const ways = WAYS.map((w) => w.id).filter((x) => x !== st0.way); const pick = rngInt(sd.state, 0, ways.length - 1); const way = st0.s.way === 'mix' ? ways[pick.value] : wayOf(st0.s.way).id; let rng = pick.state;
  const each = <T,>(f: (x: string, i: number) => T) => Object.fromEntries(P.map((x, i) => [x, f(x, i)])) as Record<string, T>; const goAt = now + READY_MS; const base = { ...st0, way, n: sizeOf(P.length), seed: sd.value }; const land = baseLand(base); const side = sides(st0.s, P, ctx);
  // 같은 편은 이웃한 자리에서, 남은 멀리서 시작한다
  const ring = land.spots.map((s, i) => ({ s, i, a: Math.atan2(s.y - base.n / 2, s.x - base.n / 2) })).sort((a, b) => a.a - b.a).map((x) => x.s); const line = [...P].sort((a, b) => side[a] - side[b] || P.indexOf(a) - P.indexOf(b)); const life = Object.fromEntries(line.map((x, i) => { const s = ring[Math.floor((i * ring.length) / line.length)]; return [x, { n: 1, x: s.x, y: s.y, t: 0 }]; }));
  let st: TankState = {
    ...base, round: st0.round + 1, phase: 'ready', phaseAt: now, goAt, endAt: goAt + st0.s.time * 1000, participants: P, side, arm: {}, want: {}, set: {}, hp: {}, life, dead: {}, out: {}, left: each(() => LIVES), sc: each(() => 0), ko: {}, down: {}, last: {}, seq: {}, shots: [], done: '', land: '', crates: [], nextCrate: 1, crateAt: 6_000, feed: [], at: {}, bot: {}, mind: {}, pot: {}, struck: {}, seenT: 0,
    order: [], place: {}, got: {}, proxy: {}, points: { ...each(() => 0), ...st0.points }, log: pushLog(st0.log, { at: now, kind: 'round', n: st0.round + 1 }), rng,
  };
  for (const x of P) { if (st0.want[x] && !ctx.seats.find((y) => y.id === x)?.isNpc) { st.want[x] = st0.want[x]; continue; } if (!isAuto(ctx, x)) { st.want[x] = 'can'; continue; } const l = free(st); const f = l.length ? l : ARM_IDS; const r = rngInt(st.rng, 0, f.length - 1); st.rng = r.state; st.want[x] = f[r.value]; }
  st.arm = { ...st.want }; st.hp = each((x) => ARMS[st.arm[x]].hp); return st;
}

// ── 맞기 · 쓰러지기 ──
function knock(st: TankState, to: string, by: string, t: number, ctx: Ctx, sunk = false): TankState {
  if (st.dead[to] !== undefined || st.out[to] !== undefined) return st; const l = st.last[to]; const who = by && by !== to ? by : l && l.by !== to && t - l.t < CREDIT_MS ? l.by : ''; const at = Math.round(t); let n: TankState = { ...st, hp: { ...st.hp, [to]: 0 }, dead: { ...st.dead, [to]: at }, down: { ...st.down, [to]: (st.down[to] ?? 0) + 1 }, feed: [...st.feed, { by: who, to, t: at, ...(sunk ? { sunk: true } : {}) }].slice(-5) };
  if (who && st.side[who] !== st.side[to]) n = { ...n, sc: { ...n.sc, [who]: (n.sc[who] ?? 0) + KO_POINTS }, ko: { ...n.ko, [who]: (n.ko[who] ?? 0) + 1 } }; n = { ...n, log: pushLog(n.log, { at: ctx.now, kind: 'tkko', seats: who ? [to, who] : [to] }, 10) };
  if (st.s.mode === 'last') { const left = Math.max(0, (st.left[to] ?? 1) - 1); n = { ...n, left: { ...n.left, [to]: left } }; if (left === 0) n = { ...n, out: { ...n.out, [to]: at } }; } return n;
}
function damage(st: TankState, to: string, by: string, n0: number, t: number, ctx: Ctx): TankState {
  if (st.dead[to] !== undefined || st.out[to] !== undefined || n0 <= 0) return st; const hp = st.hp[to] ?? 0; const n = Math.min(hp, Math.round(n0)); const foe = by && by !== to && st.side[by] !== st.side[to];
  const o: TankState = { ...st, hp: { ...st.hp, [to]: hp - n }, ...(foe ? { sc: { ...st.sc, [by]: (st.sc[by] ?? 0) + n }, last: { ...st.last, [to]: { by, t: Math.round(t) } } } : {}) }; return o.hp[to] <= 0 ? knock(o, to, by, t, ctx) : o;
}

// ── 포탄 셈하기 ──
interface Flying { s: Shot; i: number; p: number; pid: string; q: Pellet; h: Hit | null }
export const readShot = (st: { participants: string[] }, v: string): { i: number; s: Shot } | null => { const i = parseInt(v[0], 36); const by = st.participants[i]; const s = by ? unpackShot(v.slice(1), by) : null; return s ? { i, s } : null; };
function settle(st0: TankState, S: number, ctx: Ctx): TankState {
  if (S <= st0.seenT || !st0.shots.length) return S > st0.seenT ? { ...st0, seenT: S } : st0; let st = st0; const base = baseLand(st); const w = unpackLand(st.land, base); const done = new Set(st.done.match(/.{4}/g) ?? []); const list: Flying[] = [];
  for (const v of st.shots) { const o = readShot(st, v); if (!o) continue; pelletsOf(o.s, airOf(st, o.s.t)).forEach((q, p) => { const pid = pidOf(o.i, o.s.no, p); if (!done.has(pid)) list.push({ s: o.s, i: o.i, p, pid, q, h: null }); }); }
  if (list.length) {
    // NPC 들이 그때 어디 있었나를 50ms 마다 한 번씩만 읽어 둔다
    const t0 = Math.min(...list.map((f) => f.s.t)); const bots = st.participants.filter((x) => st.bot[x]); const grid: Body[][] = []; const tr = bots.map((x) => openTrail(st.bot[x])!);
    const bodiesAt = (t: number): Body[] => { const k = Math.max(0, Math.round((t - t0) / 50)); return (grid[k] ??= bots.flatMap((id, j) => { const at = t0 + k * 50; const l = st0.life[id]; if ((st.dead[id] !== undefined && at > st.dead[id]) || !l || at < l.t) return []; const p = poseAt(tr[j], at); return [{ id, x: p.x, y: p.y, z: standZ(w, p.x, p.y) + (p.air ? 1.8 : 0) }]; })); };
    const fly = (f: Flying) => { const hit = sweep(w, f.q, 0, Math.max(0, (S - f.s.t) / 1000), (s) => bodiesAt(f.s.t + s * 1000), f.s.by); const k = st.struck[f.pid]; f.h = k && (!hit || hit.s + 0.05 >= k[3]) ? { x: k[0], y: k[1], z: k[2], s: k[3], on: '#' } : hit; };
    list.forEach(fly);
    for (let guard = 0; guard < 80; guard++) {
      let f: Flying | null = null; for (const x of list) if (x.h && (!f || x.s.t + x.h.s * 1000 < f.s.t + f.h!.s * 1000)) f = x; if (!f) break; const h = f.h!; const t = f.s.t + h.s * 1000; list.splice(list.indexOf(f), 1); done.add(f.pid); const r = roundOf(f.s.arm, f.s.k);
      for (const b of bodiesAt(t)) { const n = pain(st, f.s.by, b.id, hurtBy(w, r, h, b)); if (n > 0 && !isSafe(st, b.id, t) && !(st.pot[b.id] > t && t > st.pot[b.id] - 3_100)) { const was = st.dead[b.id]; st = damage(st, b.id, f.s.by, n, t, ctx); if (st.dead[b.id] !== was) grid.length = 0; } }
      if (dig(w, base.m, h.x, h.y, h.z, r.dig, r.deep, r.hard)) { grid.length = 0; list.forEach(fly); }
    }
  }
  // 다 터진 것도 조금 남겨 둔다: 빠른 길이 막힌 폰은 이것으로 안다
  const shots = st.shots.filter((v) => { const o = readShot(st, v); return !!o && (S - o.s.t < 1_600 || list.some((f) => f.i === o.i && f.s.no === o.s.no && S - f.s.t < 8_000)); }); const struck = Object.fromEntries(Object.entries(st.struck).filter(([k]) => !done.has(k)));
  return { ...st, shots, done: [...done].slice(-48).join(''), land: packLand(w, base), struck, seenT: S };
}
export const addShot = (st: TankState, seat: string, s: Shot): TankState => ({ ...st, shots: [...st.shots, st.participants.indexOf(seat).toString(36) + packShot(s)].slice(-40) });
/** 벽 세우기 */
export function build(st: TankState, cells: number[], T: number): TankState {
  const base = baseLand(st); const w = unpackLand(st.land, base); const who = living(st).map((x) => whereIs(st, x, T)); let n = 0; for (const c of cells) { const x = (c % w.n) + 0.5; const y = Math.floor(c / w.n) + 0.5; if (w.b[c] > 0 || w.g[c] <= WET || who.some((p) => Math.abs(p.x - x) < 1.05 && Math.abs(p.y - y) < 1.05)) continue; w.b[c] = 4; n++; } return n ? { ...st, land: packLand(w, base) } : st;
}
export function grab(st: TankState, seat: string, id: number): TankState { const c = st.crates.find((x) => x.id === id); if (!c) return st; const top = ARMS[st.arm[seat]].hp; return { ...st, crates: st.crates.filter((x) => x.id !== id), ...(c.k === 'heal' && st.dead[seat] === undefined ? { hp: { ...st.hp, [seat]: Math.min(top, (st.hp[seat] ?? 0) + HEAL) } } : {}) }; }

/** 다시 나올 자리: 살아 있는 상대에게서 가장 먼 곳 */
function comeBack(st: TankState, seat: string, T: number): TankState {
  const w = unpackLand(st.land, baseLand(st)); const spots = baseLand(st).spots; const foes = living(st).filter((x) => x !== seat); const at = foes.map((x) => ({ ...whereIs(st, x, T), foe: st.side[x] !== st.side[seat] })); let best = spots[0]; let top = -1e9;
  for (const s of spots) { if (w.b[cellOf(w, s.x, s.y)]) continue; let v = 0; for (const p of at) { const d = Math.sqrt((p.x - s.x) ** 2 + (p.y - s.y) ** 2); if (d < 2.4) v -= 50; v += p.foe ? Math.min(0, d - 14) * 2 : -d * 0.1; } if (v > top) { top = v; best = s; } }
  const arm = st.want[seat] ?? st.arm[seat]; const { [seat]: _d, ...dead } = st.dead; const { [seat]: _b, ...bot } = st.bot; const { [seat]: _m, ...mind } = st.mind; const { [seat]: _l, ...last } = st.last; const t = Math.ceil((T + 200) / STEP) * STEP;
  return { ...st, dead, bot, mind, last, arm: { ...st.arm, [seat]: arm }, hp: { ...st.hp, [seat]: ARMS[arm].hp }, life: { ...st.life, [seat]: { n: st.life[seat].n + 1, x: best.x, y: best.y, t } } };
}
export function takeOver(st: TankState, seat: string, T: number): TankState {
  const l = unpackMe(st.at[seat], raceNo(st)); const f = st.life[seat]; const live = l && l.life === f.n % 36; const p = whereIs(st, seat, T); const t = Math.max(f.t, Math.floor(T / STEP) * STEP); const m = newMind(p.x, p.y, live ? l.a : Math.atan2(st.n / 2 - p.y, st.n / 2 - p.x), t, (st.seed + st.participants.indexOf(seat) * 7_717 + f.n * 131 + st.round) >>> 0); if (live) m.yaw = l.yaw; const t0 = Math.ceil(t / 200) * 200;
  return { ...st, mind: { ...st.mind, [seat]: m }, bot: { ...st.bot, [seat]: packTrail(t0, packPose(m)) } };
}

function play(st0: TankState, ctx: Ctx): TankState {
  const now = ctx.now; const T = now - st0.goAt; let st = settle(st0, Math.min(T - LAG, st0.endAt - st0.goAt), ctx); const over = now >= st.endAt;
  if (over && T - LAG >= st.endAt - st.goAt) return finish(st, ctx);
  // 다시 나오기
  if (!over) for (const x of st.participants) if (st.dead[x] !== undefined && st.out[x] === undefined && T >= st.dead[x] + BACK_MS) st = comeBack(st, x, T);
  // 떨어지는 상자
  if (!over && T >= st.crateAt) {
    const r0 = rngInt(st.rng, 7_000, 12_000); let rng = r0.state; const most = Math.min(6, 2 + Math.floor(st.participants.length / 2)); let crates = st.crates.filter((c) => T - c.t < 45_000); if (crates.length < most) {
      const w = unpackLand(st.land, baseLand(st)); const reach = flowTo(w, cellOf(w, baseLand(st).spots[0].x, baseLand(st).spots[0].y)); for (let i = 0; i < 24; i++) { const a = rngInt(rng, 2, st.n - 3); const b = rngInt(a.state, 2, st.n - 3); rng = b.state; const c = b.value * st.n + a.value; if (reach[c] < 0 || crates.some((q) => Math.abs(q.x - a.value) + Math.abs(q.y - b.value) < 5)) continue; const k = rngInt(rng, 0, 9); rng = k.state; crates = [...crates, { id: st.nextCrate, k: LOOT_IDS[k.value < 5 ? 0 : k.value < 7 ? 1 : 2], x: a.value + 0.5, y: b.value + 0.5, t: Math.round(T) }]; break; }
    } st = { ...st, rng, crates, nextCrate: st.nextCrate + 1, crateAt: Math.round(T) + r0.value };
  }
  // 누구를 대신 움직이나: NPC 와 자리를 비운 사람. 돌아온 사람은 제 폰이 줄을 보내오면 넘겨준다 (apply)
  for (const x of living(st)) if (!st.mind[x] && isAuto(ctx, x) && T >= st.life[x].t) { const human = ctx.seats.find((y) => y.id === x && !y.isNpc); st = takeOver(st, x, T); if (human && !st.proxy[x]) st = { ...st, proxy: { ...st.proxy, [x]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [x] }) }; }
  const auto = living(st).filter((x) => st.mind[x]);
  if (auto.length && !over) {
    let w: Land = unpackLand(st.land, baseLand(st)); const spots = Object.fromEntries(living(st).map((x) => [x, whereIs(st, x, T)])); const eyes: Record<string, number> = {}; for (const x of auto) { const f = st.mind[x].foe; if (f) eyes[f] = (eyes[f] ?? 0) + 1; }
    for (const x of auto) {
      if (st.dead[x] !== undefined) continue; const deeds: Deeds = { shots: [], walls: [], took: [], pots: [] }; const m0 = st.mind[x]; const until = Math.min(Math.floor((T + AHEAD) / STEP) * STEP, st.endAt - st.goAt + 1_000);
      // 심판이 바뀌는 동안 길게 비었으면 그만큼은 건너뛴다
      const m = until - m0.t > 4_000 ? { ...m0, t: Math.floor((until - 1_000) / 200) * 200 } : m0; const others = living(st).filter((y) => y !== x);
      const r = runBot(m, { w, arm: st.arm[x], level: levelOf(ctx, x), hp: st.hp[x], air: airOf(st, T), seed: st.seed, open: 2_600, loot: st.crates.filter((c) => T > c.t + 900), pals: others.map((y) => spots[y]), mates: others.filter((y) => st.side[y] === st.side[x]).map((y) => spots[y]), foes: others.filter((y) => st.side[y] !== st.side[x]).map((y) => ({ id: y, ...spots[y], hp: st.hp[y], safe: isSafe(st, y, T), eyes: (eyes[y] ?? 0) - (m0.foe === y ? 1 : 0) })) }, until, deeds);
      st = { ...st, mind: { ...st.mind, [x]: r.m }, bot: { ...st.bot, [x]: growTrail(st.bot[x], r.points, r.m.t) } };
      for (const s of deeds.shots) st = addShot(st, x, { ...s, by: x, no: shotNo(s.t) }); for (const c of deeds.walls) { st = build(st, c, T); w = unpackLand(st.land, baseLand(st)); } for (const c of deeds.took) st = grab(st, x, c.id); if (deeds.pots.length) st = { ...st, pot: { ...st.pot, [x]: deeds.pots[deeds.pots.length - 1] } };
      if (r.m.wet >= SINK_MS) st = knock(st, x, '', Math.min(r.m.t, T + 300), ctx, true);
    }
  }
  if (st.s.mode === 'last' && !over) { const alive = new Set(st.participants.filter((x) => st.out[x] === undefined).map((x) => st.side[x])); if (alive.size <= 1) st = { ...st, endAt: Math.min(st.endAt, now + 1_300) }; else if (st.participants.some((x) => !isAuto(ctx, x)) && st.participants.filter((x) => st.out[x] === undefined).every((x) => isAuto(ctx, x))) st = { ...st, endAt: Math.min(st.endAt, now + 9_000) }; }
  return st;
}
/** 순위: 편마다 더해서. 끝까지 남기는 남은 목숨과 늦게 나간 차례 */
export function rankOf(st: Pick<TankState, 'participants' | 's' | 'side' | 'sc' | 'ko' | 'out' | 'left' | 'hp'>): { order: string[]; place: Record<string, number> } {
  const P = st.participants; const all = (x: string, f: (y: string) => number) => P.filter((y) => st.side[y] === st.side[x]).reduce((a, y) => a + f(y), 0); const late = (x: string) => Math.max(...P.filter((y) => st.side[y] === st.side[x]).map((y) => st.out[y] ?? 1e12)); const last = st.s.mode === 'last';
  const key = (x: string): number[] => (last ? [late(x), all(x, (y) => st.left[y] ?? 0), all(x, (y) => st.sc[y] ?? 0)] : [all(x, (y) => st.sc[y] ?? 0), all(x, (y) => st.ko[y] ?? 0)]); const cmp = (a: string, b: string) => { const A = key(a); const B = key(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return B[i] - A[i]; return 0; };
  const order = [...P].sort((a, b) => cmp(a, b) || (st.sc[b] ?? 0) - (st.sc[a] ?? 0) || P.indexOf(a) - P.indexOf(b)); const place: Record<string, number> = {}; const heads: string[] = []; for (const x of order) { const i = heads.findIndex((y) => cmp(x, y) === 0); if (i >= 0) place[x] = i; else { heads.push(x); place[x] = heads.length - 1; } } return { order, place };
}
function finish(st: TankState, ctx: Ctx): TankState {
  const now = ctx.now; const { order, place } = rankOf(st); const solo = st.s.side === 'solo'; const teams = new Set(Object.values(st.side)).size; const got = Object.fromEntries(order.map((x) => [x, solo ? POINTS[place[x]] ?? 1 : place[x] === 0 ? 10 : Math.max(1, 10 - Math.round(7 / Math.max(1, teams - 1)) * place[x])])); const points = { ...st.points }; for (const x of order) points[x] = (points[x] ?? 0) + got[x];
  return { ...st, phase: 'result', phaseAt: now, order, place, got, points, shots: [], bot: {}, mind: {}, struck: {}, crates: [], log: pushLog(st.log, { at: now, kind: 'tkwin', seats: order.filter((x) => place[x] === 0) }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<TankSettings>): TankSettings => { const s = { ...TANK_DEFAULTS, ...r }; const one = <K extends keyof TankSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : TANK_DEFAULTS[k]); return { side: one('side', ['solo', 'team', 'robots']), mode: one('mode', ['score', 'last']), way: one('way', ['mix', ...WAYS.map((w) => w.id)]), time: one('time', [120, 180, 300]), rounds: one('rounds', [1, 3]), wind: one('wind', ['on', 'off']), help: one('help', ['on', 'off']) } as TankSettings; };

export const tank: GameRules<TankState, TankAction, Partial<TankSettings>> = {
  id: 'tank',
  title: '쿵쾅 탱크',
  rulesVersion: 1,
  defaultSettings: TANK_DEFAULTS,
  settingsSchema: [
    { key: 'side', label: '편', help: '가족 대 로봇은 사람이 모두 한편이 되어 NPC와 겨뤄요', options: opt([['solo', '👤 따로따로'], ['team', '🤝 두 편'], ['robots', '👨‍👩‍👧 가족 대 로봇']]) },
    { key: 'mode', label: '겨루기', help: '점수 내기는 쓰러져도 금방 다시 나와요. 끝까지 남기는 목숨이 셋이에요', options: opt([['score', '점수 내기'], ['last', '끝까지 남기']]) },
    { key: 'way', label: '전장', help: '돌아가며: 판마다 다른 전장이 나와요', options: [{ value: 'mix', label: '🎲 돌아가며' }, ...WAYS.map((w) => ({ value: w.id, label: `${w.emoji} ${w.name}` }))] },
    { key: 'time', label: '시간', options: opt([[180, '3분'], [120, '2분'], [300, '5분']]) },
    { key: 'rounds', label: '판 수', help: '세 판이면 점수를 더해서 겨뤄요', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'wind', label: '바람', help: '포탄이 바람에 밀려요. 20초마다 바뀌어요', options: opt([['on', '켬'], ['off', '끔']]) },
    { key: 'help', label: '조준 도우미', help: '떨어질 곳을 보여 주고, 포탑이 상대 쪽으로 슬쩍 돌아가요', options: opt([['on', '켬'], ['off', '끔']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    return startRound({ game: 'tank', s: fixSet(settings ?? {}), way: '', n: 28, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 0, side: {}, arm: {}, want: {}, set: {}, hp: {}, life: {}, dead: {}, out: {}, left: {}, sc: {}, ko: {}, down: {}, last: {}, seq: {}, shots: [], done: '', land: '', crates: [], nextCrate: 1, crateAt: 0, feed: [], at: {}, bot: {}, mind: {}, pot: {}, struck: {}, seenT: 0, order: [], place: {}, got: {}, points: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx);
  },

  apply(st0, seat, a, ctx) {
    if (!['at', 'pick', 'shot', 'hurt', 'take', 'sink', 'wall'].includes(a?.type)) return { error: '모르는 행동이에요' }; if (!st0.participants.includes(seat)) return st0;
    if (a.type === 'pick') {
      if (!isArm(a.arm) || (st0.phase !== 'ready' && st0.phase !== 'play')) return st0; let st: TankState = { ...st0, want: { ...st0.want, [seat]: a.arm } }; if (st.phase !== 'ready') return st;
      st = { ...st, arm: { ...st.arm, [seat]: a.arm }, hp: { ...st.hp, [seat]: ARMS[a.arm].hp }, set: { ...st.set, [seat]: !!a.go || !!st.set[seat] } }; const all = st.participants.every((x) => st.set[x] || isAuto(ctx, x)); const goAt = Math.min(st.goAt, ctx.now + HURRY_MS); return all && goAt < st.goAt ? { ...st, goAt, endAt: goAt + st.s.time * 1000 } : st;
    }
    if (st0.phase !== 'play') return st0; const T = ctx.now - st0.goAt; const race = raceNo(st0);
    if (a.type === 'at') {
      const n = unpackMe(a.p, race); const old = unpackMe(st0.at[seat], race); if (!n || (old && n.t <= old.t) || n.t > T + 3_000 || n.x > st0.n || n.y > st0.n) return st0;
      // 돌아온 폰이 비우기 전의 옛 자리를 보냈다: NPC 가 간 곳에서 이어받을 때까지(tank/run.ts) 안 받는다
      if (st0.mind[seat]) { const p = whereIs(st0, seat, n.t); if (n.life !== st0.life[seat].n % 36 || Math.abs(p.x - n.x) + Math.abs(p.y - n.y) > 3.5) return st0; } const { [seat]: _b, ...bot } = st0.bot; const { [seat]: _m, ...mind } = st0.mind; const { [seat]: _p, ...proxy } = st0.proxy; return { ...st0, at: { ...st0.at, [seat]: a.p }, bot, mind, proxy };
    }
    if (a.type === 'shot') {
      const s = unpackShot(a.s, seat); if (!s || s.t > T + 3_000 || s.t < T - 12_000 || s.t > st0.endAt - st0.goAt || s.arm !== st0.arm[seat] || st0.out[seat] !== undefined) return st0; const v = st0.participants.indexOf(seat).toString(36) + a.s;
      // 너무 잦은 것은 안 받는다 (두 폰이 같은 자리로 들어왔을 때)
      if (st0.shots.some((x) => x[0] === v[0] && Math.abs((readShot(st0, x)?.s.t ?? -1e9) - s.t) < ARMS[s.arm].reload * 0.35)) return st0; return { ...st0, shots: [...st0.shots, v].slice(-40) };
    }
    if (a.type === 'wall') { if (st0.arm[seat] !== 'can' || st0.dead[seat] !== undefined || ![a.x, a.y, a.yaw].every(num)) return st0; return build(st0, wallCells(unpackLand(st0.land, baseLand(st0)), a.x, a.y, a.yaw), T); }
    // 여기부터는 번호가 붙은 소식: 셈했다고 적어 줘야 그 폰이 제 하트를 맞춘다
    const q = Number(a.q); const ms = Number(a.ms); if (!num(q) || q <= (st0.seq[seat] ?? 0) || !num(ms)) return st0; const st: TankState = { ...st0, seq: { ...st0.seq, [seat]: q } }; if (st.dead[seat] !== undefined || st.mind[seat]) return st;
    if (a.type === 'take') return grab(st, seat, Number(a.id)); if (a.type === 'sink') return knock(st, seat, '', Math.min(ms, T), ctx, true);
    const by = st.participants[parseInt(String(a.id)[0], 36)]; if (!by || !num(a.n)) return st; const d = a.d; const next = Array.isArray(d) && d.length === 4 && d.every(num) ? { ...st, struck: { ...st.struck, [String(a.id).slice(0, 4)]: d } } : st; return damage(next, seat, by, Math.max(0, Math.min(90, a.n)), Math.min(ms, T), ctx);
  },

  tick(st, ctx) {
    const now = ctx.now;
    switch (st.phase) {
      case 'wait': return ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).length >= 2 ? startRound(st, ctx) : null;
      case 'ready': return now >= st.goAt ? play({ ...st, phase: 'play', phaseAt: st.goAt }, ctx) : null;
      case 'play': return play(st, ctx);
      case 'result': return now - st.phaseAt >= RESULT_MS ? startRound(st, ctx) : null;
      default: return null;
    }
  },

  // NPC 의 속마음과 난수는 안 넘긴다. 지나간 길도 잘라서 가볍게
  publicView(st) { const { rng: _r, mind: _m, struck: _s, crateAt: _c, last: _l, ...rest } = st; const T = st.seenT + LAG; return { ...rest, bot: Object.fromEntries(Object.entries(st.bot).map(([k, v]) => [k, cutTrail(v, T - 500)])) }; },
  privateView: () => null,
  // 자주 오는 것은 모아서 쓴다: 남에게는 폰끼리 나누는 빠른 길로 먼저 간다
  lazy: (a) => a.type !== 'pick' && a.type !== 'wall',
  normalize(raw) {
    const r = (raw ?? {}) as Partial<TankState>; const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, T>);
    return {
      game: 'tank', s: fixSet(r.s ?? {}), way: wayOf(r.way ?? '').id, n: r.n ?? 28, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: list(r.participants), seed: r.seed ?? 0, side: r.side ?? {}, arm: r.arm ?? {}, want: r.want ?? {}, set: r.set ?? {}, hp: r.hp ?? {}, life: r.life ?? {}, dead: r.dead ?? {}, out: r.out ?? {}, left: r.left ?? {}, sc: r.sc ?? {}, ko: r.ko ?? {}, down: r.down ?? {}, last: r.last ?? {}, seq: r.seq ?? {},
      shots: list(r.shots), done: r.done ?? '', land: r.land ?? '', crates: list(r.crates), nextCrate: r.nextCrate ?? 1, crateAt: r.crateAt ?? 0, feed: list(r.feed), at: r.at ?? {}, bot: r.bot ?? {}, mind: Object.fromEntries(Object.entries(r.mind ?? {}).map(([k, m]) => [k, { ...m, aim: m.aim ?? null }])), pot: r.pot ?? {}, struck: Object.fromEntries(Object.entries(r.struck ?? {}).map(([k, v]) => [k, list<number>(v)])), seenT: r.seenT ?? 0,
      order: list(r.order), place: r.place ?? {}, got: r.got ?? {}, points: r.points ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 0, log: r.log ?? [],
    };
  },
};
