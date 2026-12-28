// 🥊 으라차차 링 (오빠 요청 2026-12-29 「각자 원하는 무기를 골라서 링 같은 곳에서 서로 싸워서 떨어트리거나 체력을 다 달게 만들어 이기는 게임」): 집안 물건을 하나씩 들고 하늘에 뜬 링에서 겨룬다.
// 가까이서 치고받는 게임이라 「누가 맞았나」 를 이렇게 나눈다 (늦는 폰도 억울하지 않게):
//   사람이 사람을 친 것: 친 사람의 폰이 「맞혔다」 고 하고, 맞은 사람의 폰이 그때 정말 가까이 있었는지 · 막거나 안 맞는 때였는지 보고 받아들인다.
//   던진 것: 맞는 사람의 폰이 본다 (제 화면에서 피했으면 피한 것). NPC 가 친 것: 미리 정해서 알려 주므로 맞는 사람의 폰이 제때 본다. NPC 가 맞은 것: 친 사람의 폰이 알리고 심판이 받아 적는다.
//   링에서 떨어졌나: 늘 떨어진 사람의 폰이 정한다. 힘 · 목숨 · 점수는 심판이 적는 것이 답이다. 폰끼리 자리를 나누는 길은 카트 · 꽃밭 · 탱크와 같다 (net/live.ts).
import { ARMS, ARM_IDS, HOME_ARMS, HP, away, isArm, moveOf, type ArmId } from './ring/arms';
import { HELD, STUN, blowOf, dangerBlow, dangerTall, hurt, newBody, shotAt, shotEnd, touches, zoneAt, zoneEnd, zoneHits, zoneN, FELL_Z, type Blow, type Body } from './ring/body';
import { AHEAD, LEVELS, STEP, newMind, poseOf, stepBot, type Mind } from './ring/bot';
import { S_AIR, S_DEAD, S_DIVE, S_DOWN, S_GLIDE, S_GUARD, S_HELD, S_ICE, S_STUN, TRAIL_STEP, Track, ackOf, dazed, packAct, readAct, unpackMe, type Act, type Pose } from './ring/line';
import { RINGS, dangers, inside, ringKind, ringOf, sizeAt, spotOf, type Ring } from './ring/rings';
import { fixHinder, hinderSwitch, type Hinder } from './hinder';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

/** side: solo 따로따로 · team 두 편 · robots 가족 대 로봇 / mode: last 끝까지 남기 · score 점수 내기 / help 겨눔 도우미와 발끝 조심 / arms 고를 수 있는 무기 / hinder 구름 위 장난 */
export interface RingSettings { side: 'solo' | 'team' | 'robots'; mode: 'last' | 'score'; ring: string; time: 120 | 180 | 300; rounds: 1 | 3; help: 'on' | 'off'; arms: 'all' | 'home'; hinder: Hinder }
export const RING_DEFAULTS: RingSettings = { side: 'solo', mode: 'last', ring: 'mix', time: 180, rounds: 1, help: 'on', arms: 'all', hinder: 'on' };
/** 이 판에서 고를 수 있는 무기 · 돌아가며 나올 링 */
export const armsOf = (s: Pick<RingSettings, 'arms'>): ArmId[] => (s.arms === 'home' ? HOME_ARMS : ARM_IDS); const MIXES: Record<string, ((r: (typeof RINGS)[number]) => boolean) | undefined> = { mix: () => true, calm: (r) => !r.wild, wild: (r) => !!r.wild };
export const MAX_PLAYERS = 8;
/** 무기 고르기 · 모두 골랐을 때 남는 때 · 결과 · 떨어진 뒤 다시 나올 때까지 · 나온 뒤 안 맞는 때 */
export const READY_MS = 15_000; export const HURRY_MS = 3_500; export const RESULT_MS = 11_000; export const BACK_MS = 2_400; export const SAFE_MS = 2_400;
/** 심판은 끝난 뒤 이만큼 늦은 소식을 기다린다 */
export const LAG = 700; export const KO_POINTS = 50; export const LIVES = 3; export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1]; const CREDIT_MS = 7_000;
/** 구름 위에서 던지는 것: 닿기까지 · 넓이 · 다시 던질 때까지 · 주먹밥이 채우는 힘 */
export const FALL_MS = 1_300; export const POP_R = 1.5; export const TOSS_MS = 7_000; export const HEAL = 25; export const FOOD_R = 0.85; const FOOD_MS = 16_000;

export interface Drop { id: number; k: 'rice' | 'pop'; x: number; y: number; /** 땅에 닿는 때 */ t: number; by: string }
export interface Life { n: number; x: number; y: number; t: number }
export interface Feed { by: string; to: string; t: number; /** 떨어졌다 */ fell?: boolean }
export interface RingState extends BaseState {
  game: 'ring'; s: RingSettings; /** 이번 링 · 몇 명 크기 */ ring: string; n: number; round: number;
  phase: 'wait' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number; endAt: number; participants: string[]; seed: number;
  side: Record<string, number>; arm: Record<string, ArmId>; want: Record<string, ArmId>; set: Record<string, boolean>;
  hp: Record<string, number>; life: Record<string, Life>; dead: Record<string, number>; out: Record<string, number>; left: Record<string, number>;
  /** 점수 · 이긴 수 · 진 수 · 가장 많이 이어 친 것 */ sc: Record<string, number>; ko: Record<string, number>; down: Record<string, number>;
  last: Record<string, { by: string; t: number }>; seq: Record<string, number>;
  /** NPC 의 동작 (자리 번호 + 동작) · 심판이 받아 적은 「NPC 를 맞혔다」 (맞은 자리 번호 + 답 세 글자) */ moves: string[]; done: string;
  drops: Drop[]; nextDrop: number; foodAt: number; toss: Record<string, number>; feed: Feed[];
  at: Record<string, string>; bot: Record<string, string>; mind: Record<string, Mind>;
  order: string[]; place: Record<string, number>; got: Record<string, number>; points: Record<string, number>; proxy: Record<string, boolean>; rng: number; log: LogEntry[];
}
export type RingAction =
  | { type: 'at'; p: string } | { type: 'pick'; arm: ArmId; go?: boolean }
  /** 내가 맞았다: q 소식 번호 · by 때린 사람 · n 아픈 만큼 */ | { type: 'hurt'; q: number; by: string; n: number; ms: number }
  | { type: 'fall'; q: number; ms: number } | { type: 'take'; q: number; id: number; ms: number }
  /** NPC 를 맞혔다: 동작 한 줄(14글자) · 맞은 때 · 친 사람이 섰던 자리 */ | { type: 'hit'; to: string; act: string; ms: number; x: number; y: number }
  | { type: 'toss'; k: 'rice' | 'pop'; x: number; y: number };

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const groundOf = (st: Pick<RingState, 'ring' | 'n' | 'seed'>): Ring => ringOf(st.ring, st.n, st.seed);
export const raceNo = (st: { seed: number; round: number }): number => (st.seed % 46_655) * 9 + (st.round % 9);
export const isSafe = (st: Pick<RingState, 'life'>, seat: string, t: number): boolean => { const l = st.life[seat]; return !l || t < l.t + SAFE_MS; };
export const foes = (st: Pick<RingState, 'side'>, a: string, b: string): boolean => a !== b && st.side[a] !== st.side[b];
export const living = (st: Pick<RingState, 'participants' | 'dead' | 'out'>): string[] => st.participants.filter((x) => st.dead[x] === undefined && st.out[x] === undefined);
export const readMove = (v: string): { i: number; act: Act } | null => { const act = readAct(v, 1); const i = parseInt(v[0], 36); return act && i >= 0 ? { i, act } : null; };
/** 나올 때는 하늘에서 줄을 타고 내려온다 */
export const DROP_Z = 5.5;

function sides(s: RingSettings, seats: string[], ctx: Ctx): Record<string, number> {
  const npc = (x: string) => !!ctx.seats.find((y) => y.id === x)?.isNpc; const people = seats.filter((x) => !npc(x)); const bots = seats.filter(npc); if (s.side === 'solo') return Object.fromEntries(seats.map((x, i) => [x, i])); if (s.side === 'robots' && people.length && bots.length) return Object.fromEntries(seats.map((x) => [x, npc(x) ? 1 : 0])); return Object.fromEntries([...people, ...bots].map((x, i) => [x, i % 2]));
}
function startRound(st0: RingState, ctx: Ctx): RingState {
  const now = ctx.now; if (st0.round >= st0.s.rounds) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) }; const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id).slice(0, MAX_PLAYERS); if (seats.length < 2) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  const mix = shuffle(seats, st0.rng); const sd = rngInt(mix.state, 1, 2_000_000_000); const P = mix.items; const mixed = MIXES[st0.s.ring]; const l = RINGS.filter(mixed ?? (() => true)).map((w) => w.id).filter((x) => x !== st0.ring); const pick = rngInt(sd.state, 0, l.length - 1); const ring = mixed ? l[pick.value] : ringKind(st0.s.ring).id;
  const each = <T,>(f: (x: string, i: number) => T) => Object.fromEntries(P.map((x, i) => [x, f(x, i)])) as Record<string, T>; const goAt = now + READY_MS; const side = sides(st0.s, P, ctx); const g = ringOf(ring, P.length); const line = [...P].sort((a, b) => side[a] - side[b] || P.indexOf(a) - P.indexOf(b)); const life = Object.fromEntries(line.map((x, i) => [x, { n: 1, ...spotOf(g, i, P.length), t: 0 }]));
  let st: RingState = { ...st0, ring, n: P.length, seed: sd.value, round: st0.round + 1, phase: 'ready', phaseAt: now, goAt, endAt: goAt + st0.s.time * 1000, participants: P, side, arm: {}, want: {}, set: {}, hp: each(() => HP), life, dead: {}, out: {}, left: each(() => LIVES), sc: each(() => 0), ko: {}, down: {}, last: {}, seq: {}, moves: [], done: '', drops: [], nextDrop: 1, foodAt: FOOD_MS, toss: {}, feed: [], at: {}, bot: {}, mind: {}, order: [], place: {}, got: {}, proxy: {}, points: { ...each(() => 0), ...st0.points }, log: pushLog(st0.log, { at: now, kind: 'round', n: st0.round + 1 }), rng: pick.state };
  for (const x of P) { if (st0.want[x] && armsOf(st0.s).includes(st0.want[x]) && !ctx.seats.find((y) => y.id === x)?.isNpc) { st.want[x] = st0.want[x]; continue; } if (!isAuto(ctx, x)) { st.want[x] = armsOf(st0.s).includes('flame') ? 'flame' : 'bang'; continue; } const f = armsOf(st0.s).filter((a) => !Object.values(st.want).includes(a)); const r = rngInt(st.rng, 0, f.length - 1); st = { ...st, rng: r.state }; st.want[x] = f[r.value]; } st.arm = { ...st.want }; return st;
}

// ── 맞기 · 떨어지기 ──
function knock(st: RingState, to: string, by: string, t: number, ctx: Ctx, fell: boolean): RingState {
  if (st.dead[to] !== undefined || st.out[to] !== undefined) return st; const l = st.last[to]; const who = by && by !== to ? by : l && l.by !== to && t - l.t < CREDIT_MS ? l.by : ''; const at = Math.round(t); const { [to]: _b, ...bot } = st.bot; const { [to]: _m, ...mind } = st.mind; let n: RingState = { ...st, bot, mind, hp: { ...st.hp, [to]: 0 }, dead: { ...st.dead, [to]: at }, down: { ...st.down, [to]: (st.down[to] ?? 0) + 1 }, feed: [...st.feed, { by: who, to, t: at, ...(fell ? { fell: true } : {}) }].slice(-5) };
  if (who && foes(st, who, to)) n = { ...n, sc: { ...n.sc, [who]: (n.sc[who] ?? 0) + KO_POINTS }, ko: { ...n.ko, [who]: (n.ko[who] ?? 0) + 1 } }; n = { ...n, log: pushLog(n.log, { at: ctx.now, kind: 'rgko', seats: who ? [to, who] : [to], ...(fell ? { n: 1 } : {}) }, 10) };
  if (st.s.mode === 'last') { const left = Math.max(0, (st.left[to] ?? 1) - 1); n = { ...n, left: { ...n.left, [to]: left } }; if (left === 0) n = { ...n, out: { ...n.out, [to]: at } }; } return n;
}
function damage(st: RingState, to: string, by: string, n0: number, t: number, ctx: Ctx): RingState {
  if (st.dead[to] !== undefined || st.out[to] !== undefined) return st; const hp = st.hp[to] ?? 0; const n = Math.max(0, Math.min(hp, Math.round(n0))); const foe = !!by && foes(st, by, to); const o: RingState = { ...st, hp: { ...st.hp, [to]: hp - n }, ...(foe ? { sc: { ...st.sc, [by]: (st.sc[by] ?? 0) + n }, last: { ...st.last, [to]: { by, t: Math.round(t) } } } : {}) }; return o.hp[to] <= 0 ? knock(o, to, by, t, ctx, false) : o;
}
/** 심판이 아는 사람의 자리 */
function lineOf(st: RingState, seat: string) { const l = unpackMe(st.at[seat], raceNo(st)); const f = st.life[seat]; return l && f && l.life === f.n % 36 ? l : null; }
function poseHere(st: RingState, seat: string, T: number, tracks?: Map<string, Track>): Pose & { hp: number } {
  const tr = tracks?.get(seat) ?? Track.open(st.bot[seat]); const hp = st.hp[seat] ?? 0; if (tr) return { ...tr.at(T), hp }; const l = lineOf(st, seat); const f = st.life[seat]; if (l) { const s = Math.max(0, Math.min(0.35, (T - l.t) / 1000)); return { x: l.x + l.vx * s, y: l.y + l.vy * s, z: l.z, a: l.a, s: l.s, safe: l.safe && T - l.t < 700, hp }; } return { x: f?.x ?? 0, y: f?.y ?? 0, z: 0, a: 0, s: 0, safe: true, hp };
}
/** NPC 의 몸이 때 t 에 맞는다: 그때로 되감고, 앞으로 하려던 것은 없던 일이 된다 */
function strikeBot(st0: RingState, to: string, by: string, act: Act, ax: number, ay: number, t: number, ctx: Ctx, live?: { tracks: Map<string, Track>; minds: Record<string, Mind> }, w0?: Blow): RingState {
  const tr = live?.tracks.get(to) ?? Track.open(st0.bot[to]); const m0 = live?.minds[to] ?? st0.mind[to]; if (!tr || !m0) return st0; const armBy = st0.arm[by] ?? 'bang'; const p = tr.at(t); const w = w0 ?? blowOf(armBy, act.k, act.c, ax, ay, act.a, p.x, p.y, act.m); const st = damage(st0, to, by, w.n, t, ctx); if (st.dead[to] !== undefined) { if (live) { live.tracks.delete(to); delete live.minds[to]; } return st; }
  const back = t < m0.t - STEP; let m: Mind = { ...m0 }; if (back) { const q = tr.at(t - 100); const air = [S_AIR, S_STUN, S_ICE, S_GLIDE, S_DIVE, S_HELD].includes(p.s) && (p.z > 0.08 || !inside(groundOf(st), p.x, p.y)); const b: Body = { ...newBody(p.x, p.y, p.a, p.z), air: air ? 1 : 0, jump: m0.jump, hung: m0.hung, lit: m0.lit, lt: m0.lt, ice: m0.ice, iced: m0.iced, vx: (p.x - q.x) * 10, vy: (p.y - q.y) * 10 }; m = { ...m0, ...b, t: Math.floor(t / STEP) * STEP }; }
  hurt(m, w, st.hp[to], st.arm[to], t); m.fire = Math.max(m.fire, m.to + 250); m.think = Math.min(m.think, m.to); m.hit = `${st.participants.indexOf(by)}${act.t}${act.k}`; tr.cut(m.t); const i = st.participants.indexOf(to).toString(36); const n: RingState = { ...st, moves: st.moves.filter((v) => v[0] !== i || (readMove(v)?.act.t ?? 0) <= t) };
  if (live) { live.minds[to] = m; live.tracks.set(to, tr); return n; } return { ...n, mind: { ...n.mind, [to]: m }, bot: { ...n.bot, [to]: tr.pack() } };
}

function comeBack(st: RingState, seat: string, T: number): RingState {
  const g = groundOf(st); const at = living(st).filter((x) => x !== seat).map((x) => ({ ...poseHere(st, x, T), foe: foes(st, x, seat) })); let best = spotOf(g, 0, 8); let top = -1e9; for (let i = 0; i < 8; i++) { const s = spotOf(g, i, 8); let v = 0; for (const p of at) { const d = Math.sqrt((p.x - s.x) ** 2 + (p.y - s.y) ** 2); v += p.foe ? Math.min(0, d - 5) : -d * 0.1; } if (v > top) { top = v; best = s; } }
  const { [seat]: _d, ...dead } = st.dead; const { [seat]: _l, ...last } = st.last; const arm = st.want[seat] ?? st.arm[seat]; return { ...st, dead, last, arm: { ...st.arm, [seat]: arm }, hp: { ...st.hp, [seat]: HP }, life: { ...st.life, [seat]: { n: st.life[seat].n + 1, x: best.x, y: best.y, t: Math.ceil((T + 200) / STEP) * STEP } } };
}
function takeOver(st: RingState, seat: string, T: number): RingState {
  const l = lineOf(st, seat); const f = st.life[seat]; const t = Math.max(f.t, Math.floor(T / 100) * 100); const fresh = !l && t - f.t < 900; const g = groundOf(st); let { x, y } = l ?? f; let z = l ? l.z : fresh && f.n > 1 ? DROP_Z : 0; if (l && (!inside(g, x, y) || z < 0)) { x = f.x; y = f.y; z = 2; } const m = newMind(x, y, l?.a ?? Math.atan2(-y, -x), t, (st.seed + st.participants.indexOf(seat) * 7_717 + f.n * 131 + st.round) >>> 0, z); m.safe = f.t + SAFE_MS; return { ...st, mind: { ...st.mind, [seat]: m }, bot: { ...st.bot, [seat]: new Track(t, [poseOf(m, st.arm[seat], t)]).pack() } };
}
/** 던져 떨어진 것에 NPC 가 맞거나 줍는다 */
const popBlow = (d: Drop): Act => ({ k: 'g', t: d.t, x: d.x, y: d.y, a: 0, c: 0, m: 0 });

function bots(st0: RingState, ctx: Ctx, T: number): RingState {
  let st = st0; const auto = living(st).filter((x) => st.mind[x]); if (!auto.length) return st; const g = groundOf(st); const until = Math.min(Math.floor((T + AHEAD) / STEP) * STEP, st.endAt - st.goAt + 400); const P = st.participants;
  const tracks = new Map<string, Track>(); const minds: Record<string, Mind> = {}; for (const x of auto) { const tr = Track.open(st.bot[x]); let m = { ...st.mind[x] }; if (!tr) continue; if (until - m.t > 4_000) { m = { ...m, t: Math.floor((until - 1_000) / 100) * 100, k: '' }; if (m.st !== 0 || m.air) m = { ...m, st: 0, air: 0, z: 0, fly: 0, x: st.life[x].x, y: st.life[x].y }; } tracks.set(x, tr); minds[x] = m; }
  const people = living(st).filter((x) => !minds[x]).map((x) => ({ id: x, p: poseHere(st, x, T) })); let acts = st.moves.flatMap((v) => { const o = readMove(v); return o ? [{ i: o.i, v, act: o.act }] : []; }); const wrapMoves = () => { acts = st.moves.flatMap((v) => { const o = readMove(v); return o ? [{ i: o.i, v, act: o.act }] : []; }); };
  // 곧 터질 자리: 링이 하는 것과 NPC 가 부른 것. 사람이 부른 것은 그 사람 폰이 맞힌다
  const wild = dangers(g, T - 600, until + 1_600); const hot = (x: string, t: number) => [...wild.filter((d) => d.t > t && d.t < t + 1_500), ...acts.flatMap((a) => { const by = P[a.i]; const mv = by && foes(st, by, x) ? moveOf(st.arm[by], a.act.k) : null; if (!mv?.zone || mv.zone.look === 'hole' || a.act.t > t) return []; return Array.from({ length: mv.zone.n }, (_, i) => zoneAt(mv, a.act, i)).filter((q) => a.act.t + q.t > t).map((q) => ({ x: q.x, y: q.y, r: mv.zone!.r, t: a.act.t + q.t })); })];
  for (let guard = 0; guard < 900; guard++) {
    const ids = Object.keys(minds); if (!ids.length) break; const t = Math.min(...ids.map((x) => minds[x].t)); if (t >= until) break; const x = ids.find((y) => minds[y].t === t)!; const m = minds[x]; const lv = levelOf(ctx, x); const i = P.indexOf(x); const arm = st.arm[x]; g.R = sizeAt(g, t);
    const others = [...ids.filter((y) => y !== x).map((y) => ({ id: y, p: { ...tracks.get(y)!.at(t), hp: st.hp[y] } })), ...people]; const eyes = (y: string) => ids.reduce((a, z) => a + (z !== x && minds[z].foe === y ? 1 : 0), 0);
    const near = (y: string, p: Pose) => acts.some((a) => P[a.i] === y && a.act.t <= t && t < a.act.t + 260) && (p.x - m.x) ** 2 + (p.y - m.y) ** 2 < 6;
    const later = sizeAt(g, t + 1_500); const r = stepBot(m, { g, soon: later < g.R ? { ...g, R: later } : undefined, hot: hot(x, t), arm, level: lv, hp: st.hp[x], open: 900, food: st.drops.filter((d) => d.k === 'rice' && t > d.t - 500), pals: others.map((o) => o.p), foes: others.filter((o) => foes(st, o.id, x)).map((o) => ({ id: o.id, x: o.p.x, y: o.p.y, z: o.p.z, hp: o.p.hp, safe: o.p.safe || isSafe(st, o.id, t), weak: dazed(o.p.s) || o.p.s === S_DOWN, eyes: eyes(o.id), near: near(o.id, o.p) })) });
    if (r.acts.length) { const k = (P.indexOf(m.foe) + 1) * 3 + LEVELS.indexOf(lv); for (const a of r.acts) { const v = i.toString(36) + packAct({ ...a, m: k }); st = { ...st, moves: [...st.moves, v].slice(-60) }; acts.push({ i, v, act: readAct(v, 1)! }); } }
    if (r.fell) { tracks.delete(x); delete minds[x]; st = knock(st, x, '', m.t, ctx, true); continue; } const now = m.t; if (now % TRAIL_STEP === 0) tracks.get(x)!.add(now, poseOf(m, arm, now));
    // 다른 NPC 가 친 것 · 던진 것
    const me = poseOf(m, arm, now); if (!me.safe && !isSafe(st, x, now) && m.st !== HELD) for (const a of acts) {
      const by = P[a.i]; if (!by || !foes(st, by, x) || !st.bot[by] && !tracks.has(by)) continue; const mv = moveOf(st.arm[by], a.act.k); if (!mv || mv.guard || (!mv.zone && m.hit === `${a.i}${a.act.t}${a.act.k}`)) continue; const q = now - a.act.t - mv.wind; if (q < 0) continue; let hit = false; let ax = a.act.x; let ay = a.act.y; let act = a.act;
      if (mv.zone) { for (let k = zoneN(mv) - 1; k >= 0 && !hit; k--) { const e = zoneAt(mv, a.act, k); const w = now - a.act.t - e.t; const once = mv.zone.way === 'line' && k < mv.zone.n; if (w < 0 || w >= STEP || (once && m.hit === `${a.i}${a.act.t}${a.act.k}`) || !inside(g, e.x, e.y) || !zoneHits(mv.zone.r, mv.zone.tall, e.x, e.y, m.x, m.y, m.z)) continue; hit = true; ax = e.x; ay = e.y; act = { ...a.act, t: a.act.t + (once ? 0 : k * 10), m: k }; } if (!hit) continue; }
      else if (mv.shot) { const s = q / 1000; const end = shotEnd(mv); if (s > end + 0.05) continue; if (mv.shot.blast && s >= end) { const e = shotAt(mv, 0, ax, ay, a.act.a, end); hit = m.z < 1 && (e.x - m.x) ** 2 + (e.y - m.y) ** 2 < mv.shot.blast ** 2; if (hit) { ax = e.x; ay = e.y; } } else for (let k = 0; k < (mv.shot.fan ?? 1) && !hit; k++) { const e = shotAt(mv, k, ax, ay, a.act.a, s); const R = mv.shot.r + 0.42; hit = (e.x - m.x) ** 2 + (e.y - m.y) ** 2 < R * R && Math.abs(e.z - m.z - 0.7) < mv.shot.r + 0.75; } }
      else { if (q > mv.live) continue; const p = tracks.get(by)?.at(now); if (!p) continue; ax = p.x; ay = p.y; hit = touches(mv, p.x, p.y, p.z, a.act.a, m.x, m.y, m.z); }
      if (!hit) continue; m.hit = `${a.i}${a.act.t}${a.act.k}`; if (me.s === S_GUARD && !mv.grab) { if (!away(mv) && minds[by] && Math.abs(minds[by].t - now) < 400) { st = strikeBot(st, by, x, { k: 'g', t: now, x: m.x, y: m.y, a: 0, c: 0, m: 0 }, m.x, m.y, now, ctx, { tracks, minds }); wrapMoves(); } break; }
      st = strikeBot(st, x, by, act, ax, ay, now, ctx, { tracks, minds }); wrapMoves(); break;
    }
    if (minds[x] && !me.safe && !isSafe(st, x, now) && minds[x].st !== HELD) for (const w of wild) if (w.t <= now && now - w.t < STEP) { const b = minds[x]; if (!inside(g, w.x, w.y) || !zoneHits(w.r, dangerTall(w), w.x, w.y, b.x, b.y, b.z)) continue; if (me.s === S_GUARD) break; st = strikeBot(st, x, '', { k: 'g', t: Math.round(w.t), x: w.x, y: w.y, a: 0, c: 0, m: 0 }, w.x, w.y, now, ctx, { tracks, minds }, dangerBlow(w, b.x, b.y)); wrapMoves(); break; }
    if (!minds[x]) continue; for (const d of st.drops) { const b = minds[x]; if (d.k === 'rice') { if (now >= d.t && !b.air && (d.x - b.x) ** 2 + (d.y - b.y) ** 2 < FOOD_R ** 2) { st = grab(st, x, d.id); break; } } else if (now >= d.t && now - STEP < d.t && foes(st, d.by, x) && !me.safe && b.z < 1.3 && (d.x - b.x) ** 2 + (d.y - b.y) ** 2 < POP_R ** 2) { st = strikeBot(st, x, d.by, popBlow(d), d.x, d.y, now, ctx, { tracks, minds }); wrapMoves(); break; } }
  }
  const bot = { ...st.bot }; const mind = { ...st.mind }; const r3 = (v: number) => Math.round(v * 1000) / 1000; for (const x of Object.keys(minds)) { const o = { ...minds[x] }; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'a', 'px', 'py', 'pz', 'hx', 'hy', 'c'] as const) o[k] = r3(o[k]); for (const k of ['to', 'safe', 'kt', 'glide', 'lt', 'fire', 'sp', 'cu', 'think', 'ice', 'iced'] as const) o[k] = Math.round(o[k]); mind[x] = o; bot[x] = tracks.get(x)!.pack(T - 1_300); } return { ...st, bot, mind };
}
function grab(st: RingState, seat: string, id: number): RingState { const c = st.drops.find((x) => x.id === id && x.k === 'rice'); if (!c) return st; return { ...st, drops: st.drops.filter((x) => x.id !== id), ...(st.dead[seat] === undefined ? { hp: { ...st.hp, [seat]: Math.min(HP, (st.hp[seat] ?? 0) + HEAL) } } : {}) }; }

function play(st0: RingState, ctx: Ctx): RingState {
  const now = ctx.now; const T = now - st0.goAt; let st = st0; const over = now >= st.endAt; if (over && T - LAG >= st.endAt - st.goAt) return finish(st, ctx);
  if (!over) for (const x of st.participants) if (st.dead[x] !== undefined && st.out[x] === undefined && T >= st.dead[x] + BACK_MS) st = comeBack(st, x, T);
  const moves = st.moves.filter((v) => { const o = readMove(v); if (!o) return false; const m = moveOf(st.arm[st.participants[o.i]] ?? 'bang', o.act.k); return T - o.act.t < (m?.zone ? Math.max(2_600, zoneEnd(m) + 900) : 2_600); }); const drops = st.drops.filter((d) => (d.k === 'rice' ? T - d.t < 14_000 : T - d.t < 900)); if (moves.length !== st.moves.length || drops.length !== st.drops.length) st = { ...st, moves, drops };
  // 가끔 떨어지는 주먹밥: 링 위에 하나씩만
  if (!over && T >= st.foodAt) { const a = rngInt(st.rng, 0, 359); const b = rngInt(a.state, 0, 100); const c = rngInt(b.state, 0, 6_000); const g = groundOf(st); const r = g.r0 + 0.8 + (g.R - g.r0 - 1.8) * Math.sqrt(b.value / 100); const w = (a.value * Math.PI) / 180; st = { ...st, rng: c.state, foodAt: Math.round(T) + FOOD_MS + c.value }; if (!st.drops.some((d) => d.k === 'rice')) st = { ...st, nextDrop: st.nextDrop + 1, drops: [...st.drops, { id: st.nextDrop, k: 'rice', x: Math.round(Math.cos(w) * r * 100) / 100, y: Math.round(Math.sin(w) * r * 100) / 100, t: Math.round(T) + FALL_MS + 300, by: '' }] }; }
  for (const x of living(st)) if (!st.mind[x] && isAuto(ctx, x) && T >= st.life[x].t) { const human = ctx.seats.find((y) => y.id === x && !y.isNpc); st = takeOver(st, x, T); if (human && !st.proxy[x]) st = { ...st, proxy: { ...st.proxy, [x]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [x] }) }; }
  if (!over) st = bots(st, ctx, T);
  if (st.s.mode === 'last' && !over) { const alive = new Set(st.participants.filter((x) => st.out[x] === undefined).map((x) => st.side[x])); if (alive.size <= 1) st = { ...st, endAt: Math.min(st.endAt, now + 1_400) }; else if (st.participants.some((x) => !isAuto(ctx, x)) && st.participants.filter((x) => st.out[x] === undefined).every((x) => isAuto(ctx, x))) st = { ...st, endAt: Math.min(st.endAt, now + 12_000) }; }
  return st;
}
/** 순위: 편마다. 끝까지 남기는 늦게 나간 차례 → 남은 목숨 → 남은 힘 → 점수 */
export function rankOf(st: Pick<RingState, 'participants' | 's' | 'side' | 'sc' | 'ko' | 'out' | 'left' | 'hp'>): { order: string[]; place: Record<string, number> } {
  const P = st.participants; const mates = (x: string) => P.filter((y) => st.side[y] === st.side[x]); const all = (x: string, f: (y: string) => number) => mates(x).reduce((a, y) => a + f(y), 0); const late = (x: string) => Math.max(...mates(x).map((y) => st.out[y] ?? 1e12)); const last = st.s.mode === 'last';
  const key = (x: string): number[] => (last ? [late(x), all(x, (y) => st.left[y] ?? 0), all(x, (y) => (st.out[y] === undefined ? st.hp[y] ?? 0 : 0)), all(x, (y) => st.sc[y] ?? 0)] : [all(x, (y) => st.sc[y] ?? 0), all(x, (y) => st.ko[y] ?? 0)]); const cmp = (a: string, b: string) => { const A = key(a); const B = key(b); for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return B[i] - A[i]; return 0; };
  const order = [...P].sort((a, b) => cmp(a, b) || (st.sc[b] ?? 0) - (st.sc[a] ?? 0) || P.indexOf(a) - P.indexOf(b)); const place: Record<string, number> = {}; const heads: string[] = []; for (const x of order) { const i = heads.findIndex((y) => cmp(x, y) === 0); if (i >= 0) place[x] = i; else { heads.push(x); place[x] = heads.length - 1; } } return { order, place };
}
function finish(st: RingState, ctx: Ctx): RingState {
  const now = ctx.now; const { order, place } = rankOf(st); const solo = st.s.side === 'solo'; const teams = new Set(Object.values(st.side)).size; const got = Object.fromEntries(order.map((x) => [x, solo ? POINTS[place[x]] ?? 1 : place[x] === 0 ? 10 : Math.max(1, 10 - Math.round(7 / Math.max(1, teams - 1)) * place[x])])); const points = { ...st.points }; for (const x of order) points[x] = (points[x] ?? 0) + got[x];
  return { ...st, phase: 'result', phaseAt: now, order, place, got, points, bot: {}, mind: {}, moves: [], drops: [], log: pushLog(st.log, { at: now, kind: 'rgwin', seats: order.filter((x) => place[x] === 0) }) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<RingSettings>): RingSettings => { const s = { ...RING_DEFAULTS, ...r }; const one = <K extends keyof RingSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : RING_DEFAULTS[k]); return { side: one('side', ['solo', 'team', 'robots']), mode: one('mode', ['last', 'score']), ring: one('ring', ['mix', 'calm', 'wild', ...RINGS.map((w) => w.id)]), time: one('time', [120, 180, 300]), rounds: one('rounds', [1, 3]), help: one('help', ['on', 'off']), arms: one('arms', ['all', 'home']), hinder: fixHinder(s.hinder) } as RingSettings; };

export const ring: GameRules<RingState, RingAction, Partial<RingSettings>> = {
  id: 'ring', title: '으라차차 링', rulesVersion: 2, defaultSettings: RING_DEFAULTS,
  settingsSchema: [
    { key: 'side', label: '편', help: '가족 대 로봇은 사람이 모두 한편이 되어 NPC와 겨뤄요', options: opt([['solo', '👤 따로따로'], ['team', '🤝 두 편'], ['robots', '👨‍👩‍👧 가족 대 로봇']]) },
    { key: 'mode', label: '겨루기', help: '끝까지 남기는 목숨이 셋이에요. 점수 내기는 떨어져도 금방 다시 나와요', options: opt([['last', '끝까지 남기'], ['score', '점수 내기']]) },
    { key: 'arms', label: '무기', help: '로망 무기는 불칼 · 아기 용 · 번개창 같은 것들이에요. 필살기가 있지만 빈틈도 커요', options: opt([['all', '🔥 로망 무기까지'], ['home', '🏠 집안 물건만']]) },
    { key: 'ring', label: '링', help: '얌전한 링은 가만히 있고, 화려한 링은 불덩이 · 번개 · 고래 물줄기가 나와요', options: [{ value: 'mix', label: '🎲 돌아가며' }, { value: 'calm', label: '🌤️ 얌전한 링만' }, { value: 'wild', label: '🎆 화려한 링만' }, ...RINGS.map((w) => ({ value: w.id, label: `${w.emoji} ${w.name}` }))] },
    { key: 'time', label: '시간', options: opt([[180, '3분'], [120, '2분'], [300, '5분']]) },
    { key: 'rounds', label: '판 수', help: '세 판이면 점수를 더해서 겨뤄요', options: opt([[1, '1판'], [3, '3판']]) },
    { key: 'help', label: '도우미', help: '가까운 상대 쪽으로 돌아서서 치고, 걷다가 링에서 떨어지지 않아요', options: opt([['on', '켬'], ['off', '끔']]) },
    hinderSwitch('끄면 목숨을 다 쓴 사람이 구름 위에서 물풍선은 못 던지고 주먹밥만 던져요', (s) => s.mode !== 'score'),
  ] as SettingDef[],

  init(settings, ctx, seed) { return startRound({ game: 'ring', s: fixSet(settings ?? {}), ring: '', n: 2, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 0, side: {}, arm: {}, want: {}, set: {}, hp: {}, life: {}, dead: {}, out: {}, left: {}, sc: {}, ko: {}, down: {}, last: {}, seq: {}, moves: [], done: '', drops: [], nextDrop: 1, foodAt: 0, toss: {}, feed: [], at: {}, bot: {}, mind: {}, order: [], place: {}, got: {}, points: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx); },

  apply(st0, seat, a, ctx) {
    if (!['at', 'pick', 'hurt', 'fall', 'take', 'hit', 'toss'].includes(a?.type)) return { error: '모르는 행동이에요' }; if (!st0.participants.includes(seat)) return st0;
    if (a.type === 'pick') { if (!isArm(a.arm) || !armsOf(st0.s).includes(a.arm) || (st0.phase !== 'ready' && st0.phase !== 'play')) return st0; let st: RingState = { ...st0, want: { ...st0.want, [seat]: a.arm } }; if (st.phase !== 'ready') return st; st = { ...st, arm: { ...st.arm, [seat]: a.arm }, set: { ...st.set, [seat]: !!a.go || !!st.set[seat] } }; const all = st.participants.every((x) => st.set[x] || isAuto(ctx, x)); const goAt = Math.min(st.goAt, ctx.now + HURRY_MS); return all && goAt < st.goAt ? { ...st, goAt, endAt: goAt + st.s.time * 1000 } : st; }
    if (st0.phase !== 'play') return st0; const T = ctx.now - st0.goAt; const race = raceNo(st0); const lim = 24;
    if (a.type === 'at') {
      const n = unpackMe(a.p, race); const old = unpackMe(st0.at[seat], race); if (!n || (old && n.t <= old.t) || n.t > T + 3_000 || Math.abs(n.x) > lim || Math.abs(n.y) > lim) return st0; if (st0.mind[seat]) { const p = poseHere(st0, seat, n.t); if (n.life !== st0.life[seat].n % 36 || Math.abs(p.x - n.x) + Math.abs(p.y - n.y) > 5) return st0; }
      const { [seat]: _b, ...bot } = st0.bot; const { [seat]: _m, ...mind } = st0.mind; const { [seat]: _p, ...proxy } = st0.proxy; const i = st0.participants.indexOf(seat).toString(36); return { ...st0, at: { ...st0.at, [seat]: a.p }, bot, mind, proxy, ...(st0.mind[seat] ? { moves: st0.moves.filter((v) => v[0] !== i) } : {}) };
    }
    if (a.type === 'toss') {
      if (st0.out[seat] === undefined || T - (st0.toss[seat] ?? -1e9) < TOSS_MS - 400 || !num(a.x) || !num(a.y) || !inside(groundOf(st0), a.x, a.y) || st0.drops.length > 5) return st0; const k = a.k === 'pop' && st0.s.hinder === 'on' ? 'pop' : 'rice';
      return { ...st0, toss: { ...st0.toss, [seat]: Math.round(T) }, nextDrop: st0.nextDrop + 1, drops: [...st0.drops, { id: st0.nextDrop, k, x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100, t: Math.round(T) + FALL_MS, by: seat }] };
    }
    if (a.type === 'hit') {
      const act = typeof a.act === 'string' ? readAct(a.act) : null; const { to } = a; if (!act || !num(a.ms) || !num(a.x) || !num(a.y) || !foes(st0, seat, to) || !st0.mind[to] || st0.dead[to] !== undefined || a.ms > T + 1_500 || a.ms < T - 3_500) return st0; const mv = moveOf(st0.arm[seat], act.k); const i = st0.participants.indexOf(to).toString(36); const id = i + ackOf(st0.participants.indexOf(seat), act.t); const all: string[] = st0.done.match(/.{4}/g) ?? []; const st: RingState = { ...st0, done: [...all.filter((x) => x !== id), id].slice(-32).join('') }; if (!mv || all.includes(id) || mv.guard) return st;
      // 심판이 아는 때로 맞춘다: 아직 안 정한 앞날이면 정해 둔 끝에서
      const tr = Track.open(st.bot[to])!; const t = Math.max(tr.t0, Math.min(a.ms, st.mind[to].t)); const p = tr.at(t); if (p.safe || isSafe(st, to, t) || p.s === S_HELD || p.z <= FELL_Z + 1) return st; if (!mv.shot && Math.sqrt((p.x - a.x) ** 2 + (p.y - a.y) ** 2) > (mv.zone ? mv.zone.r + 0.8 : mv.reach) + 2.2) return st; if (p.s === S_GUARD && !mv.grab) return st; return strikeBot(st, to, seat, act, a.x, a.y, t, ctx);
    }
    const q = Number(a.q); const ms = Number(a.ms); if (!num(q) || q <= (st0.seq[seat] ?? 0) || !num(ms)) return st0; const st: RingState = { ...st0, seq: { ...st0.seq, [seat]: q } }; if (st.dead[seat] !== undefined || st.mind[seat]) return st;
    if (a.type === 'take') return grab(st, seat, Number(a.id)); if (a.type === 'fall') return knock(st, seat, '', Math.min(ms, T), ctx, true); if ((a.by !== '' && !st.participants.includes(a.by)) || !num(a.n)) return st; return damage(st, seat, a.by, Math.max(0, Math.min(40, a.n)), Math.min(ms, T), ctx);
  },

  tick(st, ctx) {
    const now = ctx.now; switch (st.phase) {
      case 'wait': return ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).length >= 2 ? startRound(st, ctx) : null;
      case 'ready': return now >= st.goAt ? play({ ...st, phase: 'play', phaseAt: st.goAt }, ctx) : null;
      case 'play': return play(st, ctx); case 'result': return now - st.phaseAt >= RESULT_MS ? startRound(st, ctx) : null; default: return null;
    }
  },
  publicView(st) { const { rng: _r, mind: _m, foodAt: _c, last: _l, ...rest } = st; return rest; },
  privateView: () => null,
  lazy: (a) => a.type !== 'pick' && a.type !== 'toss',
  normalize(raw) {
    const r = (raw ?? {}) as Partial<RingState>; const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, T>);
    return { game: 'ring', s: fixSet(r.s ?? {}), ring: ringKind(r.ring ?? '').id, n: r.n ?? 2, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: list(r.participants), seed: r.seed ?? 0, side: r.side ?? {}, arm: r.arm ?? {}, want: r.want ?? {}, set: r.set ?? {}, hp: r.hp ?? {}, life: r.life ?? {}, dead: r.dead ?? {}, out: r.out ?? {}, left: r.left ?? {}, sc: r.sc ?? {}, ko: r.ko ?? {}, down: r.down ?? {}, last: r.last ?? {}, seq: r.seq ?? {}, moves: list(r.moves), done: r.done ?? '', drops: list(r.drops), nextDrop: r.nextDrop ?? 1, foodAt: r.foodAt ?? 0, toss: r.toss ?? {}, feed: list(r.feed), at: r.at ?? {}, bot: r.bot ?? {}, mind: Object.fromEntries(Object.entries(r.mind ?? {}).map(([k, m]) => [k, { ...m, k: m.k ?? '', foe: m.foe ?? '', hit: m.hit ?? '' }])), order: list(r.order), place: r.place ?? {}, got: r.got ?? {}, points: r.points ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 0, log: r.log ?? [] };
  },
};
export { AHEAD, STUN, S_DEAD };
