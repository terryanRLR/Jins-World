// 🌱 콩알총 대소동 (오빠 요청 2026-12-26 「총쏘는 2d 무쌍류」): 온 가족이 한편이 되어, 콩밭으로 몰려드는 먹깨비 떼를 쓸어버리며 버틴다.
// 나는 걷기만 하고 총은 저절로 나간다. 물결 하나를 막을 때마다 카드를 골라 무기를 키운다. 이기고 지는 사람이 없다.
// 먹깨비 수백 마리를 폰마다 똑같이 보이게 하는 법: 아무것도 안 보내고 저마다 똑같이 셈한다 (kong/world.ts). 방에는 사람마다 「어느 쪽으로 걸었나」 글자만 적는다.
// 심판은 LAG 만큼 늦게 글자를 굳히고(log), 폰은 굳은 데까지 굴린 들판에서 지금까지를 내 글자와 남의 소식으로 이어 굴린다 (kong/run.ts).
import { ARMS, BEAT, CARDS, FIELDS, FIELD_NAME, HELPS, INFO, MAX_ARMS, MAX_HELPS, MAX_LV, NEW_GEAR, ROUTES, TASTES, WAVES, dealNos, dealOf, hash, isArm, lvOf, ownedOf, raise, type Card, type Field, type Gear, type Length, type Taste } from './kong/data';
import { AUTO, LOG, LOST, batchAt, keyAt, packBox, packFix, packKeys, roll, spotIn, unpackBatch, unpackBox, unpackFix, type Fix } from './kong/sync';
import { STATS, TIDY, newWorld, packWorld, planOf, unpackWorld, type Env, type Plan, type Stat } from './kong/world';
import { freshSeed, type Seen } from './fresh';
import { rngInt, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface KongSettings { taste: Taste; len: Length; field: 'tour' | Field }
export const KONG_DEFAULTS: KongSettings = { taste: 'normal', len: 'normal', field: 'tour' };
export const MAX_PLAYERS = 8;
export const READY_MS = 3_600; export const RESULT_MS = 8_000;
/** 카드 고르는 시간: 처음과 한 장마다 */
export const PICK_MS = 9_000; export const PICK_EACH = 9_000; const PICK_NPC = 1_300; const DONE_MS = 900;
/** 심판은 이만큼 늦게 글자를 굳힌다: 조금 늦게 온 걸음도 제때 걸은 것으로 치게 */
export const LAG = 1_300;
/** 들판을 통째로 적는 틈 (박자). 그 사이에는 글자만 적는다. 방금 들어온 폰은 이만큼까지 기다린다 */
export const SNAP = 80;

/** 물결 하나의 끝. fled: 막기는 했는데 대장은 못 잡았다 */
export interface Past { wave: number; win: boolean; kills: number; beans: number; secs: number; fled?: boolean }
export interface KongState extends BaseState {
  game: 'kong'; s: KongSettings; /** 몇 번째 물결 (1부터) */ round: number; phase: 'wait' | 'pick' | 'ready' | 'play' | 'result' | 'final'; phaseAt: number; goAt: number; endAt: number;
  participants: string[]; seed: number; gear: Record<string, Gear>; spare: number;
  /** 식구가 다 같이 모은 콩 · 콩주머니가 찬 횟수 */ beans: number; lv: number;
  /** 카드: 이번에 몇 장 고르나 · 누가 몇 장 골랐나 · 다 고른 때 */ deal: number; took: Record<string, number>; done: number;
  /** 심판이 굳힌 박자 · 그때의 들판 · 들판을 마지막으로 내보낸 박자 */ t: number; w: string; snap: number;
  /** 굳은 글자 (사람마다 마지막 len 박자) · 바로잡은 자리 */ keys: Record<string, string>; len: number; fix: string;
  /** 아직 안 굳은 글자 */ box: Record<string, string>;
  past: Past[]; did: Record<string, number[]>; proxy: Record<string, boolean>; rng: number; log: LogEntry[];
}
export type KongAction = { type: 'k'; b: string } | { type: 'pick'; n: number; c: Card };
export type KongView = Omit<KongState, 'rng'>;

export const routeOf = (s: KongSettings): readonly number[] => ROUTES[s.len];
export const waveNo = (st: Pick<KongState, 'round' | 's'>): number => routeOf(st.s)[Math.max(0, st.round - 1)] ?? 0;
export const fieldOf = (st: Pick<KongState, 'round' | 's' | 'seed'>): Field => (st.s.field === 'tour' ? dealOf(st.seed).fields[Math.floor((Math.max(0, st.round - 1) * 3) / routeOf(st.s).length) % 3] : st.s.field);
export const playNo = (st: Pick<KongState, 'seed' | 'round'>): number => (st.seed % 46_655) * 9 + (st.round % 9);
const levelOf = (ctx: Ctx, seat: string): NpcLevel => { const i = ctx.seats.find((x) => x.id === seat); return i?.isNpc ? i.npcLevel ?? 'normal' : 'normal'; };
const isAuto = (ctx: Ctx, seat: string): boolean => { const i = ctx.seats.find((x) => x.id === seat); return !i || i.isNpc || needsProxy(i); };

// ═══ 콩주머니 ═══
/** 콩주머니가 k 번째로 차는 데 모두 몇 알이 드나 (n 명) */
export const sackAt = (k: number, n: number): number => Math.round((26 * k + 9 * k * k) * (0.4 + 0.6 * n));
export const sacksOf = (beans: number, n: number): number => { let k = 0; while (sackAt(k + 1, n) <= beans && k < 60) k++; return k; };

// ═══ 카드 ═══
/** 이 사람이 n 번째로 받는 세 장. 가진 것에 따라 달라지고, 어느 폰에서 셈해도 같다 */
export function offerOf(st: Pick<KongState, 'seed' | 'round' | 'participants' | 'gear'>, seat: string, n: number): Card[] {
  const g = st.gear[seat] ?? NEW_GEAR; const who = st.participants.indexOf(seat); const first = st.round <= 1 && n === 0; const own = ownedOf(g); const arms = own.filter((x) => isArm(x.c)).length; const helps = own.length - arms;
  const open = dealOf(st.seed).arms; const pool = CARDS.map((c) => { const lv = lvOf(g, c); if (lv >= MAX_LV || (isArm(c) && !lv && !open.includes(c))) return { c, w: 0 }; if (first) return { c, w: isArm(c) && !lv ? 1 : 0 }; if (lv) return { c, w: isArm(c) ? 3.4 : 2.2 }; return { c, w: isArm(c) ? (arms < MAX_ARMS ? 1.5 : 0) : helps < MAX_HELPS ? 1.3 : 0 }; }).filter((x) => x.w > 0);
  const out: Card[] = []; for (let k = 0; k < 3 && pool.length; k++) { let v = hash(st.seed, st.round * 100 + n, who, 91 + k) * pool.reduce((a, x) => a + x.w, 0); let i = 0; while (i < pool.length - 1 && v >= pool[i].w) { v -= pool[i].w; i++; } out.push(pool[i].c); pool.splice(i, 1); } return out;
}
/** NPC 가 고르는 카드: 둘째 무기까지는 새 무기를, 그다음은 많이 키운 것을 마저 */
export function choose(g: Gear, l: Card[], level: NpcLevel, luck: number): Card { if (level === 'easy' && luck < 0.6) return l[Math.floor(luck * 10) % l.length]; const arms = ownedOf(g).filter((x) => isArm(x.c)).length; const v = (c: Card) => { const lv = lvOf(g, c); return isArm(c) ? (lv ? 4 + lv : arms < 3 ? 6.5 : 3) : c === 'salt' || c === 'oil' ? 5 + lv * 0.5 : c === 'heart' ? 3.5 : 2.5 + lv * 0.2; }; return [...l].sort((a, b) => v(b) - v(a))[0]; }

export function envOf(st: Pick<KongState, 'seed' | 'round' | 's' | 'participants' | 'gear' | 'spare' | 'proxy'>, level: Record<string, NpcLevel>): Env { return { seed: st.seed, stage: st.round, wave: waveNo(st), field: fieldOf(st), gear: st.participants.map((x) => st.gear[x] ?? NEW_GEAR), level: st.participants.map((x) => level[x] ?? 'normal'), taste: st.s.taste, spare: st.spare }; }
/** NPC 의 난이도는 자리에서 온다. 폰은 방 사람들의 표(players)에서 같은 것을 읽는다 */
export const planFor = (st: Parameters<typeof envOf>[0], level: Record<string, NpcLevel>): Plan => planOf(envOf(st, level));
const levels = (st: KongState, ctx: Ctx): Record<string, NpcLevel> => Object.fromEntries(st.participants.map((x) => [x, levelOf(ctx, x)]));

// ═══ 흐름 ═══ 카드 고르기(pick) → 준비(ready) → 싸움(play) → 다시 카드 … → 끝(result · final)
function begin(st0: KongState, ctx: Ctx): KongState {
  const seats = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)); if (!seats.length) return { ...st0, phase: 'wait', phaseAt: ctx.now, participants: [] };
  // 자리가 여덟을 넘으면 사람부터 앉힌다
  const mix = shuffle(seats, st0.rng); const P = [...mix.items.filter((x) => !x.isNpc), ...mix.items.filter((x) => x.isNpc)].map((x) => x.id).slice(0, MAX_PLAYERS); let rng = mix.state; const seed = freshSeed(ctx.seen?.kong, () => { const r = rngInt(rng, 1, 2_000_000_000); rng = r.state; return r.value; }, dealNos, 160); const sd = { value: seed, state: rng };
  return cards({ ...st0, participants: P, seed: sd.value, rng: sd.state, spare: TASTES[st0.s.taste].spare + (P.length <= 2 ? 1 : 0), gear: Object.fromEntries(P.map((x) => [x, NEW_GEAR])) }, ctx, 1);
}
/** 다음 물결 앞의 카드 고르기 */
function cards(st0: KongState, ctx: Ctx, deal: number): KongState {
  // 새로 앉은 사람도 다음 물결부터 같이 한다: 지금까지 고른 카드의 수만큼 한꺼번에 고르게 하지는 않고, 식구들 가운데 가장 덜 키운 사람만큼 채워 준다
  const here = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id); const P = [...st0.participants.filter((x) => here.includes(x)), ...here.filter((x) => !st0.participants.includes(x))].slice(0, MAX_PLAYERS); if (!P.length) return { ...st0, phase: 'wait', phaseAt: ctx.now };
  const gear = { ...st0.gear }; const sum = (g: Gear) => [...g].reduce((a, v) => a + Number(v), 0); const low = Math.min(...st0.participants.map((x) => sum(gear[x] ?? NEW_GEAR)), 99); for (const x of P) if (!gear[x]) { let g = NEW_GEAR; for (let k = 0; sum(g) < low && k < 40; k++) { const l = offerOf({ ...st0, participants: P, gear: { [x]: g } }, x, 50 + k); if (!l.length) break; g = raise(g, choose(g, l, 'normal', 1)); } gear[x] = g; }
  return { ...st0, round: st0.round + 1, phase: 'pick', phaseAt: ctx.now, endAt: ctx.now + PICK_MS + PICK_EACH * deal, participants: P, gear, deal, took: {}, done: 0, proxy: {}, t: 0, w: '', snap: 0, keys: {}, len: 0, fix: '', box: {}, log: pushLog(st0.log, { at: ctx.now, kind: 'round', n: st0.round + 1 }) };
}
const left = (st: KongState, x: string): number => (offerOf(st, x, st.took[x] ?? 0).length ? st.deal - (st.took[x] ?? 0) : 0);
export const picking = (st: Pick<KongState, 'phase' | 'deal' | 'took' | 'seed' | 'round' | 'participants' | 'gear'>, x: string): Card[] => (st.phase === 'pick' && st.participants.includes(x) && (st.took[x] ?? 0) < st.deal ? offerOf(st, x, st.took[x] ?? 0) : []);
const take = (st: KongState, x: string, c: Card): KongState => ({ ...st, gear: { ...st.gear, [x]: raise(st.gear[x], c) }, took: { ...st.took, [x]: (st.took[x] ?? 0) + 1 } });
function choosing(st0: KongState, ctx: Ctx): KongState | null {
  let st = st0; const now = ctx.now; const late = now >= st.endAt;
  for (const x of st.participants) for (let k = 0; k < 40 && left(st, x) > 0; k++) { const auto = isAuto(ctx, x); const n = st.took[x] ?? 0; if (!late && !(auto && now >= st.phaseAt + PICK_NPC * (n + 1) + 300 * st.participants.indexOf(x))) break; const l = offerOf(st, x, n); st = take(st, x, choose(st.gear[x], l, levelOf(ctx, x), hash(st.seed, st.round, n, st.participants.indexOf(x)))); }
  if (!st.done && st.participants.every((x) => left(st, x) <= 0)) st = { ...st, done: now };
  if (st.done && now >= st.done + (late ? 0 : DONE_MS)) { const p = planFor(st, levels(st, ctx)); return { ...st, phase: 'ready', phaseAt: now, goAt: now + READY_MS, w: packWorld(newWorld(p)), t: 0, snap: 0 }; } return st === st0 ? null : st;
}
function play(st0: KongState, ctx: Ctx): KongState | null {
  const T = ctx.now - st0.goAt; const to = Math.floor((T - LAG) / BEAT / TIDY) * TIDY; if (to <= st0.t) return null; let st = st0; const P = st.participants; const p = planFor(st, levels(st, ctx)); const w = unpackWorld(P.length, st.w) ?? newWorld(p); const auto = P.map((x) => isAuto(ctx, x)); const box = P.map((x) => unpackBox(st.box[x]));
  P.forEach((x, i) => { const human = ctx.seats.find((s) => s.id === x && !s.isNpc); if (auto[i] && human && !st.proxy[x]) st = { ...st, proxy: { ...st.proxy, [x]: true }, log: pushLog(st.log, { at: ctx.now, kind: 'proxy', seats: [x] }) }; else if (!auto[i] && st.proxy[x]) { const { [x]: _p, ...proxy } = st.proxy; st = { ...st, proxy }; } });
  const lines = P.map((x) => { const s = st.keys[x] ?? ''; return s.length === 1 ? s.repeat(Math.min(LOG, st.len)) : s; }); const fixes: Fix[] = unpackFix(st.fix); const now: Fix[] = []; let last = P.map((_, i) => (lines[i] ? lines[i].charCodeAt(lines[i].length - 1) : 46));
  // 글자가 끊겼다 이어지는 때 · 새 묶음이 시작되는 때에 그 폰이 적은 자리와 견주어, 다르면 옮긴다
  const key = (i: number, t: number): number => { if (auto[i]) return AUTO; const b = batchAt(box[i], t); return b ? keyAt(b, t) : LOST; };
  const each = (t: number) => { P.forEach((_, i) => { if (auto[i] || w.down[i]) return; const b = batchAt(box[i], t); if (!b) return; if (t !== b.t + 1 && last[i] !== LOST && last[i] !== AUTO) return; const [x, y] = spotIn(p, i, b, t); if (x !== w.px[i] || y !== w.py[i]) { now.push({ t, i, x, y }); w.px[i] = x; w.py[i] = y; } }); last = P.map((_, i) => key(i, t)); last.forEach((c, i) => { lines[i] += String.fromCharCode(c); }); };
  const from = w.t; roll(p, w, to, key, [], null, each);
  const len = Math.min(LOG, st.len + w.t - from); const keys = Object.fromEntries(P.map((x, i) => [x, packKeys(lines[i].slice(-len))])); const fresh = w.t - st.snap >= SNAP || w.t - from > LOG - 10 || w.over > 0;
  // 다 굳은 묶음은 버린다. 유령으로 지나간 묶음은 마지막 자리만 남긴다
  const rest = Object.fromEntries(P.flatMap((x, i) => { const l = box[i].filter((b) => b.t + b.d.length > w.t); return l.length ? [[x, packBox(l)]] : []; }));
  st = { ...st, t: w.t, w: packWorld(w), snap: fresh ? w.t : st.snap, keys, len, fix: packFix([...fixes, ...now].filter((f) => f.t > w.t - LOG)), box: rest }; return w.over ? close(st, ctx) : st;
}
/** 물결이 끝났다 */
function close(st0: KongState, ctx: Ctx): KongState {
  const P = st0.participants; const w = unpackWorld(P.length, st0.w)!; const NS = STATS.length; const did = { ...st0.did }; P.forEach((x, i) => { did[x] = STATS.map((_, k) => (did[x]?.[k] ?? 0) + w.did[i * NS + k]); }); const got = P.reduce((a, _, i) => a + w.did[i * NS + STATS.indexOf('bean')], 0); const win = w.over === 1;
  const beans = st0.beans + got; const lv = Math.max(st0.lv, sacksOf(beans, P.length)); const fled = win && WAVES[waveNo(st0)].boss >= 0 && !w.bossAt; const past: Past[] = [...st0.past, { wave: waveNo(st0), win, kills: w.kills, beans: got, secs: Math.round((w.t * BEAT) / 1000), ...(fled ? { fled } : {}) }]; const st: KongState = { ...st0, did, beans, lv, past, spare: w.spare };
  if (win && st.round < routeOf(st.s).length) return cards({ ...st, log: pushLog(st.log, { at: ctx.now, kind: 'kgwave', n: st.round }) }, ctx, 1 + Math.min(3, lv - st0.lv));
  // kghold: 다 막았는데 마지막 대왕을 놓쳐서 별 둘. 칭호 「콩밭 대장군」은 다 막은 것으로 센다
  return { ...st, phase: 'result', phaseAt: ctx.now, log: pushLog(st.log, { at: ctx.now, kind: win && fledOf(st) ? 'kghold' : 'kgend', seats: P, n: starsOf(st) }) };
}
/** 끝까지 막았는데 마지막 물결의 대왕을 못 잡았나. 앞 물결의 대장은 별에 안 친다 (무기가 약할 때라 NPC 넷도 자주 놓친다) */
export const fledOf = (st: Pick<KongState, 'past' | 's'>): boolean => st.past.length >= routeOf(st.s).length && st.past[st.past.length - 1].fled === true;
/** 별: 다 막고 마지막 대왕까지 잡으면 셋, 대왕을 놓쳤거나 마지막 물결에서 쓰러졌으면 둘, 반을 막았으면 하나 */
export function starsOf(st: Pick<KongState, 'past' | 's'>): number { const all = routeOf(st.s).length; const n = st.past.filter((x) => x.win).length; return n >= all && !fledOf(st) ? 3 : n >= all - 1 ? 2 : n * 2 >= all ? 1 : 0; }

/** 끝나고 한 사람에 하나씩 붙이는 칭찬. 등수가 아니라 저마다 가장 많이 한 일 */
export const PRAISE: Record<Stat, { emoji: string; title: string; unit: string }> = {
  kill: { emoji: '🎯', title: '콩알 명사수', unit: '마리 잡음' }, boss: { emoji: '👑', title: '대장 사냥꾼', unit: '만큼 대장을 때림' }, help: { emoji: '🤝', title: '식구 지킴이', unit: '번 일으킴' }, bean: { emoji: '🧺', title: '콩 줍기 달인', unit: '알 모음' }, gift: { emoji: '🎁', title: '보따리 추격자', unit: '번 잡음' }, walk: { emoji: '👟', title: '콩밭 달리기왕', unit: '걸음' }, ouch: { emoji: '🛡️', title: '몸으로 막은 방패', unit: '번 막아섬' },
};
export function praiseOf(did: Record<string, number[]>, seats: string[]): Record<string, { stat: Stat; n: number }> {
  const out: Record<string, { stat: Stat; n: number }> = {}; const W = [1.15, 0.9, 1, 1, 0.7, 0.4, 0.45]; const total = STATS.map((_, k) => Math.max(1, seats.reduce((s, x) => s + (did[x]?.[k] ?? 0), 0))); const rest = new Set(seats); const used = new Set<number>();
  while (rest.size) { let b: { x: string; k: number; v: number } = { x: [...rest][0], k: 0, v: -1 }; for (const x of rest) STATS.forEach((_, k) => { const n = did[x]?.[k] ?? 0; if (!n) return; const v = (n / total[k]) * W[k] * (used.has(k) ? 0.3 : 1); if (v > b.v) b = { x, k, v }; }); out[b.x] = { stat: STATS[b.k], n: did[b.x]?.[b.k] ?? 0 }; rest.delete(b.x); used.add(b.k); } return out;
}
export const fameOf = (stars: number): string => ['내일 다시 지키는 콩밭', '절반은 지킨 콩밭', '거의 다 지킨 콩밭', '먹깨비도 도망가는 콩밭'][stars] ?? '';

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const fixSet = (r: Partial<KongSettings>): KongSettings => { const s = { ...KONG_DEFAULTS, ...r }; const one = <K extends keyof KongSettings>(k: K, l: readonly unknown[]) => (l.includes(s[k]) ? s[k] : KONG_DEFAULTS[k]); return { taste: one('taste', Object.keys(TASTES)), len: one('len', Object.keys(ROUTES)), field: one('field', ['tour', ...FIELDS]) } as KongSettings; };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const kong: GameRules<KongState, KongAction, Partial<KongSettings>> = {
  id: 'kong',
  title: '콩알총 대소동',
  rulesVersion: 2,
  defaultSettings: KONG_DEFAULTS,
  settingsSchema: [
    { key: 'taste', label: '매운맛', help: '순한맛은 하트가 많고 먹깨비가 약해요. 매운맛은 많이 나오고 하트가 적어요', options: opt([['normal', '보통맛'], ['mild', '순한맛'], ['hot', '매운맛']]) },
    { key: 'len', label: '길이', help: '물결마다 카드를 골라 무기를 키워요', options: opt([['normal', '물결 6 (7분쯤)'], ['short', '물결 5 (6분쯤)'], ['long', '물결 8 (10분쯤)']]) },
    { key: 'field', label: '들판', help: '대장과 먹깨비, 고를 수 있는 무기는 할 때마다 달라져요', options: opt([['tour', '돌아가며'], ...FIELDS.map((k): [Field, string] => [k, FIELD_NAME[k]])] as [string, string][]) },
  ] as SettingDef[],

  init(settings, ctx, seed) { return begin({ game: 'kong', s: fixSet(settings ?? {}), round: 0, phase: 'wait', phaseAt: ctx.now, goAt: 0, endAt: 0, participants: [], seed: 1, gear: {}, spare: 0, beans: 0, lv: 0, deal: 1, took: {}, done: 0, t: 0, w: '', snap: 0, keys: {}, len: 0, fix: '', box: {}, past: [], did: {}, proxy: {}, rng: seed >>> 0, log: [] }, ctx); },
  apply(st, seat, a, ctx) {
    if (a?.type !== 'k' && a?.type !== 'pick') return { error: '모르는 행동이에요' }; const i = st.participants.indexOf(seat); if (i < 0) return st;
    if (a.type === 'pick') { const l = picking(st, seat); if (!num(a.n) || a.n !== (st.took[seat] ?? 0) || !l.includes(a.c)) return st; return take(st, seat, a.c); }
    if (st.phase !== 'play' && st.phase !== 'ready') return st; const b = unpackBatch(a.b); if (!b) return st; const now = Math.floor((ctx.now - st.goAt) / BEAT); if (b.t > now + 60 || b.t < now - 1_200 || b.d.length > 200) return st;
    const l = unpackBox(st.box[seat]); const last = l[l.length - 1]; if (last && b.t < last.t + last.d.length && b.t + b.d.length <= last.t + last.d.length) return st; const box = packBox([...l, b]); return box.length > 1_500 ? st : { ...st, box: { ...st.box, [seat]: box } };
  },
  tick(st, ctx) {
    const now = ctx.now;
    switch (st.phase) {
      case 'wait': { const n = begin(st, ctx); return n.phase === 'wait' ? null : n; }
      case 'pick': return choosing(st, ctx);
      case 'ready': return now >= st.goAt ? { ...st, phase: 'play', phaseAt: st.goAt } : null;
      case 'play': return play(st, ctx);
      case 'result': return now >= st.phaseAt + RESULT_MS ? { ...st, phase: 'final', phaseAt: now, w: '', log: pushLog(st.log, { at: now, kind: 'final' }) } : null;
      default: return null;
    }
  },
  lazy: (a) => a?.type === 'k',
  // 들판은 통째로 적을 차례일 때만 보인다 (폰마다 스스로 굴리니 늘 받을 까닭이 없다)
  publicView(st) { const { rng: _r, ...v } = st; return st.phase === 'play' && st.snap !== st.t ? { ...v, w: '' } : v; },
  privateView: () => null,
  seen: (st): Seen => (st.round ? { kong: dealNos(st.seed) } : {}),
  normalize(raw) {
    const r = (raw ?? {}) as Partial<KongState>; const gear = Object.fromEntries(Object.entries(r.gear ?? {}).map(([k, g]) => [k, typeof g === 'string' && g.length === CARDS.length ? g : NEW_GEAR]));
    return { game: 'kong', s: fixSet(r.s ?? {}), round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, goAt: r.goAt ?? 0, endAt: r.endAt ?? 0, participants: Object.values(r.participants ?? {}), seed: r.seed ?? 1, gear, spare: r.spare ?? 0, beans: r.beans ?? 0, lv: r.lv ?? 0, deal: r.deal ?? 1, took: r.took ?? {}, done: r.done ?? 0, t: r.t ?? 0, w: r.w ?? '', snap: r.snap ?? 0, keys: r.keys ?? {}, len: r.len ?? 0, fix: r.fix ?? '', box: r.box ?? {}, past: Object.values(r.past ?? {}), did: Object.fromEntries(Object.entries(r.did ?? {}).map(([k, v]) => [k, Object.values(v ?? {})])), proxy: r.proxy ?? {}, rng: r.rng ?? 1, log: r.log ?? [] };
  },
};
export { ARMS, HELPS, INFO, WAVES };
