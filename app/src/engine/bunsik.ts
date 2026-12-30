// 🍢 우당탕 분식집 (오빠 요청 2026-12-26): 온 가족이 한편이 되어 밀려드는 주문을 쳐내는 협동 게임. 이기고 지는 사람이 없고, 다 같이 별을 모은다.
// 모두가 부엌 하나를 같이 본다. 누른 곳으로 내 캐릭터가 달려가서 일을 한다. 부엌이 돌아가는 셈은 bunsik/world.ts 하나를 심판과 모든 폰이 같이 쓴다.
// 방에 적는 것은 「LAG 전의 부엌(w) + 그 뒤에 온 누름들(taps)」. 폰은 거기서 지금까지 스스로 굴린다. 그래서 늦게 온 누름도 제때 누른 것으로 치고,
// 둘이 같은 것을 집으러 가면 먼저 닿은 사람이 집는다. 어느 폰에서 봐도 같다.
import { THINK, decide, shoos } from './bunsik/bot';
import { KITCHENS, SHOPS, TIERS, TOUR, dayFor, type Kitchen } from './bunsik/kitchen';
import { CROWDS, STATS, newWorld, packTaps, packWorld, planFor, runTaps, tap, unpackTaps, unpackWorld, type Crowd, type Env, type Stat, type Tap } from './bunsik/world';
import { freshSeed } from './fresh';
import { rngInt, rngNext, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface BunsikSettings { shop: 'tour' | Kitchen; time: 60 | 90 | 120; crowd: Crowd }
export const BUNSIK_DEFAULTS: BunsikSettings = { shop: 'tour', time: 90, crowd: 'normal' };
export const MAX_COOKS = 8;
export const READY_MS = 9_000; export const RESULT_MS = 10_000;
/** 심판은 이만큼 늦게 셈을 굳힌다: 조금 늦게 온 누름도 제때 누른 것으로 치게 */
export const LAG = 900;
/** 문 닫은 뒤 남은 손님을 이만큼까지 더 받는다 */
export const LAST_MS = 14_000;

/** 하루의 끝: 부엌 · 매출 · 별 · 받은 손님 · 놓친 손님 · 가장 길었던 연속 */
export interface Day { k: Kitchen; seed: number; money: number; stars: number; served: number; lost: number; best: number }
export interface BunsikState extends BaseState {
  game: 'bunsik'; s: BunsikSettings; round: number; phase: 'wait' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number;
  /** 자리 차례가 부엌에서의 번호 (갈라진 부엌에서는 짝수가 불 쪽) */
  participants: string[]; seed: number; k: Kitchen; /** 이번 게임에서 차례로 열 가게들 */ tour: Kitchen[];
  /** packWorld · packTaps */
  w: string; taps: string; days: Day[]; /** 게임 내내 한 일 (STATS 차례) */ did: Record<string, number[]>;
  proxy: Record<string, boolean>; rng: number; log: LogEntry[]; /** 이번 게임에 나온 가게와 메뉴 (다음 게임에서 쉰다) */ used: number[];
}
export type BunsikAction = { type: 'tap'; n: number; to: string; ms: number };
export type BunsikView = Omit<BunsikState, 'rng' | 'used'>;

export const daysOf = (st: Pick<BunsikState, 's'> & { tour?: Kitchen[] }): Kitchen[] => (st.s.shop !== 'tour' ? [st.s.shop] : st.tour?.length ? st.tour : TOUR);
/** 쉬게 할 것의 번호: 가게 0 ~ 5, 그 뒤로 가게마다 메뉴 */
const shopNo = (k: Kitchen): number => SHOPS.indexOf(k); const menuNo = (k: Kitchen, seed: number): number => 10 + shopNo(k) * 10 + dayFor(k, seed).no;
/** 세 곳을 고른다: 날마다 둘 가운데 하나. 지난번에 안 간 곳이 먼저 */
function tourOf(seen: number[], state: number): { tour: Kitchen[]; rng: number } { let rng = state; const tour = TIERS.map((l) => { const r = rngInt(rng, 0, l.length - 1); rng = r.state; const old = (k: Kitchen) => seen.lastIndexOf(shopNo(k)); const low = Math.min(...l.map(old)); const best = l.filter((k) => old(k) === low); return best[r.value % best.length]; }); return { tour, rng }; }
export const envOf = (st: Pick<BunsikState, 'k' | 'participants' | 'seed' | 's'>): Env => ({ k: st.k, seats: st.participants, seed: st.seed, crowd: st.s.crowd, span: st.s.time * 1000 });
/** 판마다 다른 번호 (폰끼리 바로 나누는 줄이 지난 판의 것이 아닌지) */
export const dayNo = (st: Pick<BunsikState, 'seed' | 'round'>): number => (st.seed % 46_655) * 9 + (st.round % 9);

/** 별 셋을 받는 매출 (90초 · 보통 손님, 1명부터 8명). NPC 들끼리 해 본 매출로 정했다 */
export const TOP: Record<Kitchen, number[]> = { alley: [39e3, 77e3, 121e3, 144e3, 147e3, 202e3, 210e3, 212e3], school: [28e3, 59e3, 98e3, 121e3, 144e3, 203e3, 225e3, 242e3], market: [25e3, 44e3, 58e3, 97e3, 116e3, 139e3, 150e3, 164e3], beach: [34e3, 66e3, 113e3, 146e3, 165e3, 219e3, 246e3, 268e3], train: [35e3, 68e3, 118e3, 146e3, 171e3, 212e3, 237e3, 264e3], moon: [47e3, 94e3, 156e3, 194e3, 227e3, 274e3, 298e3, 308e3] };
/** 메뉴마다 얼마나 더 (덜) 팔리나 (KITCHENS 의 menus 차례) */
export const MENU_PAY: Record<Kitchen, number[]> = { alley: [1.11, 0.94, 1.07, 0.9], school: [0.97, 1.02, 0.95, 1.05], market: [0.97, 1.01, 0.99, 1.03], beach: [1.03, 1.03, 1.02, 0.92], train: [0.98, 1.11, 0.99, 0.93], moon: [0.91, 1.04, 1.07, 0.99] };
const SHARE = [0.4, 0.68, 1];
export function goalsOf(k: Kitchen, n: number, s: BunsikSettings, seed: number): number[] { const top = TOP[k][Math.min(8, Math.max(1, n)) - 1] * MENU_PAY[k][dayFor(k, seed).no] * (s.time / 90) * { easy: 0.95, normal: 1, busy: 1.05 }[s.crowd]; return SHARE.map((x) => Math.round((top * x) / 1_000) * 1_000); }
export const starsOf = (money: number, goals: number[]): number => goals.filter((g) => money >= g).length;

const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };

function startDay(st0: BunsikState, ctx: Ctx): BunsikState {
  const now = ctx.now; const all = daysOf(st0); if (st0.round >= all.length) return { ...st0, phase: 'final', phaseAt: now, log: pushLog(st0.log, { at: now, kind: 'final' }) };
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); if (!seats.length) return { ...st0, phase: 'wait', phaseAt: now, participants: [] };
  // 날마다 자리를 섞되, 갈라진 부엌에서 사람과 NPC 가 양쪽에 고루 서게 사람부터 놓는다
  const mix = shuffle(seats, st0.rng); const order = [...mix.items.filter((x) => !x.isNpc), ...mix.items.filter((x) => x.isNpc)].map((x) => x.id).slice(0, MAX_COOKS); const k = all[st0.round];
  let rng = mix.state; const seed = freshSeed([...(ctx.seen?.bunsik ?? []), ...st0.used].filter((x) => Math.floor(x / 10) - 1 === shopNo(k)), () => { const r = rngInt(rng, 1, 2_000_000_000); rng = r.state; return r.value; }, (x) => [menuNo(k, x)], 24); const sd = { value: seed, state: rng };
  // 짝수면 어느 쪽부터인지도 날마다 바꾼다 (혼자 하는 사람이 늘 재료 쪽에만 서지 않게)
  if (order.length % 2 === 0 && sd.value % 2) for (let i = 0; i < order.length; i += 2) [order[i], order[i + 1]] = [order[i + 1], order[i]];
  const st: BunsikState = { ...st0, round: st0.round + 1, phase: 'ready', phaseAt: now, goAt: now + READY_MS, participants: order, seed: sd.value, rng: sd.state, k, used: [...st0.used, shopNo(k), menuNo(k, seed)], taps: '', proxy: {}, log: pushLog(st0.log, { at: now, kind: 'round', n: st0.round + 1 }) };
  return { ...st, w: packWorld(newWorld(envOf(st))) };
}

function play(st0: BunsikState, ctx: Ctx): BunsikState | null {
  const e = envOf(st0); const T = ctx.now - st0.goAt; const w = unpackWorld(e, st0.w); let taps = unpackTaps(st0.taps); const was = w.t; let st = st0;
  if (T - LAG > w.t) taps = runTaps(e, w, taps, T - LAG);
  // 지금까지 굴려 보고 NPC 가 다음 일을 고른다. 고른 것은 사람이 누른 것과 똑같이 taps 에 넣는다
  const now = unpackWorld(e, packWorld(w)); const later = runTaps(e, now, taps, T);
  st0.participants.forEach((seat, i) => {
    if (!isAuto(ctx, seat)) return; const human = ctx.seats.find((x) => x.id === seat && !x.isNpc); if (human && !st.proxy[seat]) st = { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: [seat] }) };
    const c = now.cooks[i]; const lv = levelOf(ctx, seat); if (later.some((a) => a.s === i)) return; const put = (to: string, ms: number) => { const a: Tap = { s: i, n: c.n + 1, to, ms }; taps.push(a); tap(e, now, a, () => {}); };
    if (shoos(now, lv, T)) { put('cat', Math.round(T)); return; }
    if (c.q.length) return; const rest = THINK[lv].rest * (0.7 + 0.6 * rngNext((st0.seed + i * 131 + Math.floor(T / 700)) >>> 0).value); const at = Math.round(Math.max(T, c.t + rest)); if (at > T + 500) return; decide(e, now, i, lv).forEach((to, k) => put(to, at + k));
  });
  const empty = now.win.every((o) => !o); if (T >= e.span + LAST_MS || (T >= e.span && empty)) return finish({ ...st, taps: packTaps(taps) }, ctx);
  return w.t !== was || taps.length ? { ...st, w: packWorld(w), taps: packTaps(taps) } : st === st0 ? null : st;
}
function finish(st0: BunsikState, ctx: Ctx): BunsikState {
  const e = envOf(st0); const w = unpackWorld(e, st0.w); runTaps(e, w, unpackTaps(st0.taps), Math.min(ctx.now - st0.goAt, e.span + LAST_MS)); const stars = starsOf(w.money, goalsOf(st0.k, e.seats.length, st0.s, st0.seed));
  const did = { ...st0.did }; e.seats.forEach((x, i) => { did[x] = STATS.map((_, k) => (did[x]?.[k] ?? 0) + w.cooks[i].did[k]); });
  return { ...st0, phase: 'result', phaseAt: ctx.now, w: packWorld(w), taps: '', did, days: [...st0.days, { k: st0.k, seed: st0.seed, money: w.money, stars, served: w.served, lost: w.lost, best: w.best }], log: pushLog(st0.log, { at: ctx.now, kind: 'bsday', seats: e.seats, n: stars }) };
}

/** 끝나고 한 사람에 하나씩 붙이는 칭찬. 등수가 아니라 저마다 가장 많이 한 일 */
export const PRAISE: Record<Stat, { emoji: string; title: string; unit: string }> = {
  serve: { emoji: '🍽️', title: '번개 서빙', unit: '번 내줌' }, cook: { emoji: '🍳', title: '냄비 앞 대장', unit: '번 넣음' }, roll: { emoji: '🍙', title: '김밥 달인', unit: '줄 말았음' }, wash: { emoji: '🫧', title: '설거지 요정', unit: '개 씻음' },
  fix: { emoji: '🧯', title: '사고 해결사', unit: '번 고침' }, cat: { emoji: '🐈', title: '고양이 지킴이', unit: '번 쫓음' }, walk: { emoji: '👟', title: '부지런한 발', unit: '걸음' },
};
export function praiseOf(did: Record<string, number[]>, seats: string[]): Record<string, { stat: Stat; n: number }> {
  const out: Record<string, { stat: Stat; n: number }> = {}; const total = STATS.map((_, k) => Math.max(1, seats.reduce((s, x) => s + (did[x]?.[k] ?? 0), 0))); const left = new Set(seats); const used = new Set<number>();
  // 걸음은 누구나 많으니 맨 나중에. 전체에서 내 몫이 가장 큰 일부터 짝을 짓는다
  while (left.size) {
    let best: { x: string; k: number; v: number } | null = null; for (const x of left) STATS.forEach((_, k) => { const n = did[x]?.[k] ?? 0; if (!n || (used.has(k) && used.size < STATS.length - 1)) return; const v = (n / total[k]) * (k === 6 ? 0.05 : 1) * (used.has(k) ? 0.5 : 1); if (!best || v > best.v) best = { x, k, v }; });
    const b = best as { x: string; k: number; v: number } | null; if (!b) { for (const x of left) out[x] = { stat: 'walk', n: did[x]?.[6] ?? 0 }; break; } out[b.x] = { stat: STATS[b.k], n: did[b.x][b.k] }; left.delete(b.x); used.add(b.k);
  }
  return out;
}
/** 다 끝났을 때 가게 소문 */
export function fameOf(stars: number, most: number): string { const q = stars / Math.max(1, most); return q >= 1 ? '전설의 분식집' : q >= 0.75 ? '줄 서서 먹는 분식집' : q >= 0.5 ? '동네에 소문난 분식집' : q > 0.2 ? '정이 넘치는 분식집' : '내일이 기대되는 분식집'; }

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<BunsikSettings>): BunsikSettings => { const s = { ...BUNSIK_DEFAULTS, ...r }; const one = <K extends keyof BunsikSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : BUNSIK_DEFAULTS[k]); return { shop: one('shop', ['tour', ...SHOPS]), time: one('time', [60, 90, 120]), crowd: one('crowd', Object.keys(CROWDS)) } as BunsikSettings; };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const bunsik: GameRules<BunsikState, BunsikAction, Partial<BunsikSettings>> = {
  id: 'bunsik',
  title: '우당탕 분식집',
  rulesVersion: 2,
  defaultSettings: BUNSIK_DEFAULTS,
  settingsSchema: [
    { key: 'shop', label: '가게', help: '여섯 가게 가운데 세 곳을 돌아요. 메뉴와 자리와 일어나는 일이 할 때마다 달라요', options: opt([['tour', '세 곳 차례로'], ['alley', '골목'], ['beach', '바닷가'], ['school', '학교 앞'], ['train', '열차'], ['market', '장날'], ['moon', '달나라']]) },
    { key: 'time', label: '하루 길이', options: opt([[90, '1분 30초'], [60, '1분'], [120, '2분']]) },
    { key: 'crowd', label: '손님', help: '느긋하게는 손님이 오래 기다려 줘요', options: (['normal', 'easy', 'busy'] as Crowd[]).map((x) => ({ value: x, label: CROWDS[x].label })) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s = fixSet(settings ?? {}); const { tour, rng } = tourOf(ctx.seen?.bunsik ?? [], seed >>> 0);
    return startDay({ game: 'bunsik', s, round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, participants: [], seed: 1, k: daysOf({ s, tour })[0], tour, w: '', taps: '', days: [], did: {}, proxy: {}, rng, log: [], used: [] }, ctx);
  },
  apply(st, seat, a, ctx) {
    if (a?.type !== 'tap') return { error: '모르는 행동이에요' }; const i = st.participants.indexOf(seat); if (i < 0 || st.phase !== 'play' || !num(a.ms) || !num(a.n) || typeof a.to !== 'string') return st;
    const e = envOf(st); if (!(a.to === 'cat' || /^@-?\d{1,3}_-?\d{1,3}$/.test(a.to) || planFor(e).at[a.to])) return st;
    const w = unpackWorld(e, st.w); const taps = unpackTaps(st.taps); const T = ctx.now - st.goAt; const last = Math.max(w.cooks[i].n, ...taps.filter((x) => x.s === i).map((x) => x.n)); if (a.n <= last) return st;
    const ms = Math.round(Math.min(T + 200, Math.max(w.t, 0, a.ms))); const { [seat]: _p, ...proxy } = st.proxy; return { ...st, taps: packTaps([...taps, { s: i, n: a.n, to: a.to, ms }]), proxy: st.proxy[seat] ? proxy : st.proxy };
  },
  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'wait') { const n = startDay(st, ctx); return n.phase === 'wait' ? null : n; }
    if (st.phase === 'ready') return now >= st.goAt ? { ...st, phase: 'play', phaseAt: now } : null;
    if (st.phase === 'play') return play(st, ctx);
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startDay(st, ctx) : null;
    return null;
  },
  lazy: (a) => a?.type === 'tap',
  seen: (st) => ({ bunsik: st.used }),
  publicView(st) { const { rng: _r, used: _u, ...v } = st; return v; },
  privateView: () => null,
  normalize(raw) {
    const r = (raw ?? {}) as Partial<BunsikState>; const s = fixSet(r.s ?? {}); const tour = Object.values(r.tour ?? {}).filter((x) => KITCHENS[x]); const k = r.k && KITCHENS[r.k] ? r.k : daysOf({ s, tour })[0];
    return { game: 'bunsik', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, participants: r.participants ?? [], seed: r.seed ?? 1, k, tour, w: r.w ?? '', taps: r.taps ?? '', days: r.days ?? [], did: r.did ?? {}, proxy: r.proxy ?? {}, rng: r.rng ?? 1, log: r.log ?? [], used: Object.values(r.used ?? {}) };
  },
};
