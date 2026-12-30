// 🏺 김장독을 지켜라 (오빠 요청 2026-12-26 「디펜스 게임류」): 온 가족이 한편이 되어 길목에 무기를 세우고 김치 도둑 떼를 막는다. 이기고 지는 사람이 없고, 지킨 독만큼 별을 받는다.
// 모두가 마당 하나 · 배춧잎 주머니 하나를 같이 쓴다. 돌아가는 셈은 kimjang/world.ts 하나를 심판과 모든 폰이 같이 쓴다 (분식집과 같은 길).
// 방에 적는 것은 「LAG 전의 마당(w) + 그 뒤에 온 누름들(taps)」. 폰은 거기서 지금까지 스스로 굴린다. 그래서 늦게 온 누름도 제때 누른 것으로 치고, 둘이 같은 자리에 세우면 먼저 누른 사람 것이 된다. 어느 폰에서 봐도 같다.
import { THINK, decide } from './kimjang/bot';
import { LENS, PLACES, SETS, TIERS, TOUR, YARDS, dayFor, type Len, type Yard } from './kimjang/yard';
import { JARS, MOBS, SKILLS, STATS, STEP, TAP, newWorld, packTaps, packWorld, runTaps, tap, unpackTaps, unpackWorld, type Env, type Mob, type Stat, type Tap } from './kimjang/world';
import { freshSeed } from './fresh';
import { rngInt, rngNext, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface KimjangSettings { yard: 'tour' | Yard; len: Len; mob: Mob }
export const KIMJANG_DEFAULTS: KimjangSettings = { yard: 'tour', len: 'normal', mob: 'normal' };
export const MAX_HANDS = 8;
export const READY_MS = 9_000; export const RESULT_MS = 10_000;
/** 심판은 이만큼 늦게 셈을 굳힌다: 조금 늦게 온 누름도 제때 누른 것으로 치게 */
export const LAG = 900;
/** 사람이 있으면 NPC 는 배춧잎이 이만큼 남을 때만 쓴다 */
export const RESERVE = 90;

/** 마당 하나의 끝: 남은 독 · 잃은 독 · 별 · 잡은 도둑 · 몇째 떼까지 */
export interface Bout { k: Yard; jars: number; lost: number; stars: number; caught: number; wave: number; seed: number }
export interface KimjangState extends BaseState {
  game: 'kimjang'; s: KimjangSettings; round: number; phase: 'wait' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number;
  participants: string[]; seed: number; k: Yard; /** 이번 게임에서 차례로 지킬 마당들 */ tour: Yard[]; /** packWorld · packTaps */ w: string; taps: string; bouts: Bout[]; /** 게임 내내 한 일 (STATS 차례) */ did: Record<string, number[]>;
  proxy: Record<string, boolean>; rng: number; log: LogEntry[]; /** 이번 게임에 나온 마당과 무기 (다음 게임에서 쉰다) */ used: number[];
}
export type KimjangAction = { type: 'tap'; n: number; k: number; a: number; b: number; ms: number };
export type KimjangView = Omit<KimjangState, 'rng' | 'used'>;

export const yardsOf = (st: Pick<KimjangState, 's'> & { tour?: Yard[] }): Yard[] => (st.s.yard !== 'tour' ? [st.s.yard] : st.tour?.length ? st.tour : TOUR);
/** 쉬게 할 것의 번호: 마당 0 ~ 5 · 10 부터 무기 넷 · 30 부터 두목 */
const placeNo = (k: Yard): number => PLACES.indexOf(k); const dayNos = (k: Yard, seed: number): number[] => { const d = dayFor(k, seed); return [10 + d.set, 30 + 'RBDTN'.indexOf(d.boss)]; };
/** 세 곳을 고른다: 차례마다 둘 가운데 하나. 지난번에 안 간 곳이 먼저 */
function tourOf(seen: number[], state: number): { tour: Yard[]; rng: number } { let rng = state; const tour = TIERS.map((l) => { const r = rngInt(rng, 0, l.length - 1); rng = r.state; const old = (k: Yard) => seen.lastIndexOf(placeNo(k)); const low = Math.min(...l.map(old)); const best = l.filter((k) => old(k) === low); return best[r.value % best.length]; }); return { tour, rng }; }
export const envOf = (st: Pick<KimjangState, 'k' | 'participants' | 's' | 'round' | 'seed'>): Env => ({ k: st.k, seats: st.participants, turn: st.round + (st.seed % SKILLS.length), mob: st.s.mob, len: st.s.len, seed: st.seed });
/** 판마다 다른 번호 (폰끼리 바로 나누는 줄이 지난 판의 것이 아닌지) */
export const yardNo = (st: Pick<KimjangState, 'seed' | 'round'>): number => (st.seed % 46_655) * 9 + (st.round % 9);
/** 별: 독이 하나라도 남으면 하나, 다섯이면 둘, 여덟이면 셋 */
export const GOALS = [1, 5, 8];
export const starsOf = (jars: number): number => GOALS.filter((g) => jars >= g).length;

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };

function startYard(st0: KimjangState, ctx: Ctx): KimjangState {
  const now = ctx.now; const all = yardsOf(st0); if (st0.round >= all.length) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); if (!seats.length) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  // 사람부터 놓아서 솜씨 넷이 사람끼리 안 겹치게. 차례는 판마다 섞는다
  const mix = shuffle(seats, st0.rng); const order = [...mix.items.filter((x) => !x.isNpc), ...mix.items.filter((x) => x.isNpc)].map((x) => x.id).slice(0, MAX_HANDS); const k = all[st0.round];
  let rng = mix.state; const seed = freshSeed([...(ctx.seen?.kimjang ?? []), ...st0.used].filter((x) => x >= 10), () => { const r = rngInt(rng, 1, 2_000_000_000); rng = r.state; return r.value; }, (x) => dayNos(k, x), 24);
  const st: KimjangState = { ...st0, round: st0.round + 1, phase: 'ready', phaseAt: now, goAt: now + READY_MS, participants: order, seed, rng, k, used: [...st0.used, placeNo(k), ...dayNos(k, seed)], taps: '', proxy: {}, log: pushLog(st0.log, { at: now, kind: 'round', n: st0.round + 1 }) }; return { ...st, w: packWorld(newWorld(envOf(st))) };
}
function play(st0: KimjangState, ctx: Ctx): KimjangState | null {
  const e = envOf(st0); const T = ctx.now - st0.goAt; const w = unpackWorld(e, st0.w); let taps = unpackTaps(st0.taps); const was = w.t; let st = st0;
  if (T - LAG > w.t * STEP) taps = runTaps(e, w, taps, T - LAG); if (w.end) return finish({ ...st, w: packWorld(w), taps: '' }, ctx);
  // 지금까지 굴려 보고 NPC 가 다음 일을 고른다. 고른 것은 사람이 누른 것과 똑같이 taps 에 넣는다
  const now = unpackWorld(e, packWorld(w)); runTaps(e, now, taps, T); const people = st0.participants.filter((x) => !isAuto(ctx, x)).length;
  if (!now.end) st0.participants.forEach((seat, i) => {
    if (!isAuto(ctx, seat)) return; const human = ctx.seats.some((x) => x.id === seat && !x.isNpc); if (human && !st.proxy[seat]) st = { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: [seat] }) };
    const lv = levelOf(ctx, seat); const beat = Math.floor(T / 500); if (rngNext((st0.seed + i * 131 + beat * 7919) >>> 0).value > 5 / THINK[lv].rest) return;
    const m = decide(e, now, i, lv, people ? RESERVE : 0); if (!m) return; const a: Tap = { s: i, n: now.hands[i].n + 1, ...m, ms: Math.round(T) + i }; taps.push(a); tap(e, now, a);
  });
  return w.t !== was || taps.length ? { ...st, w: packWorld(w), taps: packTaps(taps) } : st === st0 ? null : st;
}
function finish(st0: KimjangState, ctx: Ctx): KimjangState {
  const e = envOf(st0); const w = unpackWorld(e, st0.w); const stars = starsOf(w.jars); const did = { ...st0.did }; e.seats.forEach((x, i) => { did[x] = STATS.map((_, k) => (did[x]?.[k] ?? 0) + w.hands[i].did[k]); });
  return { ...st0, phase: 'result', phaseAt: ctx.now, did, bouts: [...st0.bouts, { k: st0.k, jars: w.jars, lost: JARS - w.jars, stars, caught: w.caught, wave: w.wave + 1, seed: st0.seed }], log: pushLog(st0.log, { at: ctx.now, kind: 'kjday', seats: e.seats, n: stars }) };
}

/** 끝나고 한 사람에 하나씩 붙이는 칭찬. 등수가 아니라 저마다 가장 많이 한 일 */
export const PRAISE: Record<Stat, { emoji: string; title: string; unit: string }> = {
  catch: { emoji: '🎯', title: '도둑 잡는 선수', unit: '마리 잡음' }, save: { emoji: '🏺', title: '김장독 수호신', unit: '독 되찾음' }, build: { emoji: '🔨', title: '뚝딱 목수', unit: '개 세움' }, up: { emoji: '✨', title: '손맛 장인', unit: '번 키움' },
  poke: { emoji: '👊', title: '꿀밤 대장', unit: '대 콩!' }, skill: { emoji: '🥁', title: '솜씨 자랑', unit: '번 씀' }, fix: { emoji: '🔧', title: '무기 깨우기', unit: '번 깨움' },
};
export function praiseOf(did: Record<string, number[]>, seats: string[]): Record<string, { stat: Stat; n: number }> {
  const out: Record<string, { stat: Stat; n: number }> = {}; const total = STATS.map((_, k) => Math.max(1, seats.reduce((s, x) => s + (did[x]?.[k] ?? 0), 0))); const pairs = seats.flatMap((x) => STATS.map((_, k) => ({ x, k, n: did[x]?.[k] ?? 0 }))).filter((p) => p.n > 0).sort((a, b) => b.n / total[b.k] - a.n / total[a.k] || a.k - b.k);
  // 전체에서 내 몫이 가장 큰 일부터 짝을 짓는다. 사람이 일보다 많으면 같은 칭찬을 둘이 받는다
  for (const once of [true, false]) { const used = new Set<number>(); for (const p of pairs) if (!out[p.x] && !(once && used.has(p.k))) { out[p.x] = { stat: STATS[p.k], n: p.n }; used.add(p.k); } } for (const x of seats) out[x] ??= { stat: 'poke', n: 0 }; return out;
}
/** 다 끝났을 때 동네 소문 */
export function fameOf(stars: number, most: number): string { const q = stars / Math.max(1, most); return q >= 1 ? '도둑도 울고 간 장독대' : q >= 0.75 ? '온 동네가 부러워하는 장독대' : q >= 0.5 ? '든든한 장독대' : q > 0.2 ? '그래도 김치찌개는 끓이는 집' : '내년 김장이 기대되는 집'; }

const opt = <T extends string>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<KimjangSettings>): KimjangSettings => { const s = { ...KIMJANG_DEFAULTS, ...r }; const one = <K extends keyof KimjangSettings>(k: K, l: readonly string[]) => (l.includes(s[k]) ? s[k] : KIMJANG_DEFAULTS[k]); return { yard: one('yard', ['tour', ...PLACES]), len: one('len', Object.keys(LENS)), mob: one('mob', Object.keys(MOBS)) } as KimjangSettings; };
const int = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b;

export const kimjang: GameRules<KimjangState, KimjangAction, Partial<KimjangSettings>> = {
  id: 'kimjang',
  title: '김장독을 지켜라',
  rulesVersion: 2,
  defaultSettings: KIMJANG_DEFAULTS,
  settingsSchema: [
    { key: 'yard', label: '마당', help: '여섯 곳 가운데 세 곳을 돌아요. 무기와 도둑은 판마다 달라져요', options: opt([['tour', '세 곳 차례로'], ...PLACES.map((k): [Yard, string] => [k, YARDS[k].title])]) },
    { key: 'len', label: '길이', options: (['normal', 'short', 'long'] as Len[]).map((x) => ({ value: x, label: LENS[x].label })) },
    { key: 'mob', label: '도둑', help: '살살은 도둑이 금방 쓰러져요', options: (['normal', 'easy', 'hard'] as Mob[]).map((x) => ({ value: x, label: MOBS[x].label })) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s = fixSet(settings ?? {}); const t = tourOf(ctx.seen?.kimjang ?? [], seed >>> 0);
    return startYard({ game: 'kimjang', s, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, participants: [], seed: 1, k: s.yard === 'tour' ? t.tour[0] : s.yard, tour: t.tour, w: '', taps: '', bouts: [], did: {}, proxy: {}, rng: t.rng, log: [], used: [] }, ctx);
  },
  apply(st, seat, a, ctx) {
    if (a?.type !== 'tap') return { error: '모르는 행동이에요' }; const i = st.participants.indexOf(seat); if (i < 0 || st.phase !== 'play' || typeof a.ms !== 'number' || !Number.isFinite(a.ms) || !int(a.n, 1, 1e6) || !int(a.k, 0, TAP.toy) || !int(a.a, -20, 1e6) || !int(a.b, -20, 1e3)) return st;
    const w = unpackWorld(envOf(st), st.w); const taps = unpackTaps(st.taps); const T = ctx.now - st.goAt; if (a.n <= Math.max(w.hands[i].n, ...taps.filter((x) => x.s === i).map((x) => x.n))) return st;
    const ms = Math.round(Math.min(T + 200, Math.max(w.t * STEP, 0, a.ms))); const { [seat]: _p, ...proxy } = st.proxy; return { ...st, taps: packTaps([...taps, { s: i, n: a.n, k: a.k, a: a.a, b: a.b, ms }]), proxy: st.proxy[seat] ? proxy : st.proxy };
  },
  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'wait') { const n = startYard(st, ctx); return n.phase === 'wait' ? null : n; }
    if (st.phase === 'ready') return now >= st.goAt ? { ...st, phase: 'play', phaseAt: now } : null;
    if (st.phase === 'play') return play(st, ctx);
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startYard(st, ctx) : null;
    return null;
  },
  lazy: (a) => a?.type === 'tap',
  publicView(st) { const { rng: _r, used: _u, ...v } = st; return v; },
  privateView: () => null,
  seen: (st) => ({ kimjang: st.used }),
  normalize(raw) {
    const r = (raw ?? {}) as Partial<KimjangState>; const s = fixSet(r.s ?? {}); const tour = r.tour?.length ? r.tour.filter((x) => YARDS[x]) : TOUR; const k = r.k && YARDS[r.k] ? r.k : yardsOf({ s, tour })[0];
    return { game: 'kimjang', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, participants: r.participants ?? [], seed: r.seed ?? 1, k, tour, w: r.w ?? '', taps: r.taps ?? '', bouts: r.bouts ?? [], did: r.did ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 1, log: r.log ?? [], used: r.used ?? [] };
  },
};
