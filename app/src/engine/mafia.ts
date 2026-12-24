// 🌙 달밤 마피아 (오빠 요청 2026-12-25 「4, 8하고 합치자」의 8번): 밤에는 마피아가 몰래 한 사람을 마을에서 내보내고, 낮에는 다 같이 이야기해서 마피아를 찾는다.
// 가족이 적어도 할 수 있게 NPC 가 자리를 채운다 (모두 넷부터). NPC 와도 이야기가 통하게 「의심돼요 · 믿어요 · 나 경찰인데」를 단추로 말할 수 있다. 사람끼리는 그냥 입으로 하면 된다.
// 밤에는 살아 있는 모두가 똑같이 한 사람을 고르고 눈을 감는다: 시민도 「수상한 사람」을 고르니 손이 움직이는 것만으로는 누가 무엇인지 모른다. 경찰은 눈을 감기 전에 바로 결과를 본다.
// 바닐라 = 마피아 수는 사람 수대로, 경찰과 의사 한 명씩, 첫날 밤은 조용하다 (한 번도 못 해 보고 떠나는 사람이 없게), 떠난 사람이 누구였는지 밝힌다, 이야기 90초, 한 판.
// 떠난 사람도 유령이 되어 투표 때 마피아를 짐작한다 (세지는 않고, 맞히면 1점).
// 숨은 정보: 맡은 일 · 밤에 고른 것 · 경찰이 알아낸 것 · 투표 (다 낼 때까지) · 그때까지 모은 덤 점수. privateView 가 저마다 제 것만 준다. 마피아끼리는 서로 안다.
import { picker, type Pick } from './mini/pick';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export type Role = 'mafia' | 'cop' | 'doctor' | 'citizen';
export const ROLES: Record<Role, { title: string; emoji: string; text: string; night: string }> = {
  mafia: { title: '마피아', emoji: '🕶️', text: '밤마다 한 사람을 마을에서 내보내요. 들키지 마세요!', night: '누구를 마을에서 내보낼까요?' },
  cop: { title: '경찰', emoji: '🔎', text: '밤마다 한 사람이 마피아인지 알아봐요.', night: '누가 마피아인지 알아볼까요?' },
  doctor: { title: '의사', emoji: '💉', text: '밤마다 한 사람을 지켜요. 나를 지켜도 돼요.', night: '누구를 지킬까요?' },
  citizen: { title: '시민', emoji: '🙂', text: '낮에 잘 듣고 마피아를 찾아요.', night: '누가 가장 수상해요?' },
};
export interface MafiaSettings {
  rounds: 1 | 2 | 3;
  /** 낮 이야기 시간 (초) */
  talk: 60 | 90 | 120 | 180;
  /** 마피아 수 (0 = 사람 수대로) */
  mafia: 0 | 1 | 2 | 3;
  /** 경찰 · 의사 */
  jobs: 'both' | 'cop' | 'none';
  /** 첫날 밤: calm 아무도 안 떠난다 · on 첫날부터 */
  first: 'calm' | 'on';
  /** 떠난 사람이 누구였는지 밝히나 */
  reveal: 'on' | 'off';
}
export const MAFIA_DEFAULTS: MafiaSettings = { rounds: 1, talk: 90, mafia: 0, jobs: 'both', first: 'calm', reveal: 'on' };
export const MIN_SEATS = 4;
export const ROLE_MS = 20_000;
export const NIGHT_MS = 30_000;
export const DAWN_MS = 7_000;
export const VOTE_MS = 30_000;
export const VERDICT_MS = 9_000;
export const RESULT_MS = 14_000;
/** 산 사람이 NPC 뿐이면 이야기를 짧게 */
export const NPC_TALK_MS = 14_000;
/** 하루에 단추로 말할 수 있는 만큼 */
export const SAY_MAX = 4;
export const WIN_CITIZEN = 3; export const WIN_MAFIA = 5; export const BONUS = { vote: 1, find: 1, save: 2, alive: 1 } as const;
/** 사람 수대로의 마피아 수 */
export const mafiaFor = (n: number, want = 0) => Math.max(1, Math.min(Math.floor((n - 1) / 2), want || (n <= 5 ? 1 : 2)));

/** 단추로 한 말. bad 는 「나 경찰인데」의 결과 (true 면 마피아) */
export interface Say { day: number; by: string; k: 'sus' | 'trust' | 'cop'; to: string; bad?: boolean }
export interface DayLog { day: number; votes: Record<string, string>; out: string }
export interface Reveal { win: 'citizens' | 'mafia'; roles: Record<string, Role>; got: Record<string, number> }
export interface MafiaState extends BaseState {
  game: 'mafia';
  s: MafiaSettings;
  round: number;
  phase: 'wait' | 'role' | 'night' | 'dawn' | 'day' | 'vote' | 'verdict' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  /** 며칠째 (첫날 밤이 1) */
  day: number;
  participants: string[];
  /** 마을에 숨은 마피아 수 (공개) */
  count: number;
  /** 맡은 일 (숨은 정보) */
  roles: Record<string, Role>;
  /** 내 일을 봤다고 누른 사람 · 눈을 감은 사람 · 이야기를 끝낸 사람 (공개) */
  seen: Record<string, boolean>;
  closed: Record<string, boolean>;
  done: Record<string, boolean>;
  /** 밤에 고른 사람 · 경찰이 알아낸 것 · 의사가 어젯밤 지킨 사람 (숨은 정보) */
  picks: Record<string, string>;
  found: Record<string, boolean>;
  kept: string;
  /** 떠난 사람: 며칠째 밤 · 낮, 밝힌 일 (밝히지 않으면 '') */
  gone: Record<string, { day: number; by: 'night' | 'vote'; role: Role | '' }>;
  /** 지난밤에 떠난 사람 ('' 이면 아무도) */
  dawn: string;
  says: Say[];
  /** 투표 (숨은 정보, 다 내면 hist 로). '-' 는 아무도 안 고름 */
  votes: Record<string, string>;
  hist: DayLog[];
  /** 모아 둔 덤 점수 (숨은 정보, 끝날 때 공개) */
  bonus: Record<string, number>;
  reveal: Reveal | null;
  points: Record<string, number>;
  proxy: Record<string, boolean>;
  /** NPC · 대리가 할 때 (숨은 정보) */
  npcDue: Record<string, number>;
  rng: number;
  log: LogEntry[];
}
export type MafiaAction =
  | { type: 'seen' }
  | { type: 'pick'; seat: string }
  | { type: 'close' }
  | { type: 'say'; k: Say['k']; seat: string; bad?: boolean }
  | { type: 'done' }
  | { type: 'vote'; seat: string };

// ── 도우미 ──
const seatsIn = (ctx: Ctx) => ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } { const info = ctx.seats.find((x) => x.id === seat); const npc = !!info?.isNpc; return { auto: npc || !info || needsProxy(info), npc, level: npc ? info!.npcLevel ?? 'normal' : 'normal' }; }
type Pub = Pick2<MafiaState, 'participants' | 'gone'>;
type Pick2<T, K extends keyof T> = { [P in K]: T[P] };
export const living = (st: Pub) => st.participants.filter((x) => !st.gone[x]);
export const isGone = (st: Pub, seat: string) => !!st.gone[seat];
/** 하루에 한 말 수 */
export const saidToday = (st: Pick2<MafiaState, 'says' | 'day'>, seat: string) => st.says.filter((x) => x.day === st.day && x.by === seat).length;
function markProxy(st: MafiaState, seat: string, now: number): MafiaState { return st.proxy[seat] ? st : { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) }; }

// ── 판 시작 ──
function startRound(st: MafiaState, ctx: Ctx): MafiaState {
  if (st.round >= st.s.rounds) return { ...st, phase: 'final', phaseAt: ctx.now, deadline: 0, npcDue: {}, log: pushLog(st.log, { at: ctx.now, kind: 'final' }) };
  const P = seatsIn(ctx); if (P.length < MIN_SEATS) return { ...st, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: P };
  const p = picker(st.rng); const count = mafiaFor(P.length, st.s.mafia); const deck: Role[] = Array.from({ length: P.length }, (_, i) => (i < count ? 'mafia' : i === count && st.s.jobs !== 'none' ? 'cop' : i === count + 1 && st.s.jobs === 'both' ? 'doctor' : 'citizen'));
  const mix = p.shuffle(deck); const round = st.round + 1; const points = { ...st.points }; for (const x of P) points[x] = points[x] ?? 0;
  return { ...st, round, phase: 'role', phaseAt: ctx.now, deadline: ctx.now + ROLE_MS, day: 0, participants: P, count, roles: Object.fromEntries(P.map((x, i) => [x, mix[i]])), seen: {}, closed: {}, done: {}, picks: {}, found: {}, kept: '', gone: {}, dawn: '', says: [], votes: {}, hist: [], bonus: {}, reveal: null, points, proxy: {}, npcDue: {}, rng: p.state(), log: pushLog(st.log, { at: ctx.now, kind: 'round', n: round }) };
}
/** NPC 와 자리 비운 사람이 할 때를 정한다. 맡은 일과 상관없이 똑같이 흩어서, 빠르기로는 아무것도 모른다 */
function plan(st: MafiaState, ctx: Ctx, who: string[], lo: number, hi: number): MafiaState { const p = picker(st.rng); const due: Record<string, number> = {}; let out = st; for (const x of who) { const a = autoOf(ctx, x); if (!a.auto) continue; due[x] = ctx.now + p.int(lo, hi); if (!a.npc) out = markProxy(out, x, ctx.now); } return { ...out, npcDue: due, rng: p.state() }; }
const toNight = (st: MafiaState, ctx: Ctx): MafiaState => plan({ ...st, phase: 'night', phaseAt: ctx.now, deadline: ctx.now + NIGHT_MS, day: st.day + 1, picks: {}, closed: {}, done: {}, votes: {}, dawn: '' }, ctx, living(st), 2_500, 9_000);
const quiet = (st: Pick2<MafiaState, 's' | 'day'>) => st.s.first === 'calm' && st.day <= 1;
const hooks = (st: MafiaState, x: string, n: number) => ({ ...st.bonus, [x]: (st.bonus[x] ?? 0) + n });

/** 밤이 끝났다: 마피아가 가장 많이 고른 사람이 떠난다. 의사가 지켰으면 그대로 */
function toDawn(st0: MafiaState, ctx: Ctx): MafiaState {
  let st = st0; const live = living(st); const p = picker(st.rng); const n: Record<string, number> = {}; for (const x of live) if (st.roles[x] === 'mafia' && st.picks[x]) n[st.picks[x]] = (n[st.picks[x]] ?? 0) + 1;
  const top = Math.max(0, ...Object.values(n)); const aim = top && !quiet(st) ? p.of(Object.keys(n).filter((x) => n[x] === top).sort()) : ''; const doc = live.find((x) => st.roles[x] === 'doctor'); const kept = doc ? st.picks[doc] ?? '' : '';
  let out = aim; if (aim && aim === kept) { out = ''; st = { ...st, bonus: hooks(st, doc!, BONUS.save) }; }
  const gone = out ? { ...st.gone, [out]: { day: st.day, by: 'night' as const, role: st.s.reveal === 'on' ? st.roles[out] : ('' as const) } } : st.gone;
  return { ...st, phase: 'dawn', phaseAt: ctx.now, deadline: ctx.now + DAWN_MS, picks: {}, closed: {}, npcDue: {}, kept, dawn: out, gone, rng: p.state(), log: pushLog(st.log, out ? { at: ctx.now, kind: 'mfgone', seats: [out], n: st.day } : { at: ctx.now, kind: 'mfquiet', n: st.day }) };
}
/** 끝났나: 마피아가 다 떠났거나, 마피아가 나머지만큼 남았다 */
export function winnerOf(st: MafiaState): '' | 'citizens' | 'mafia' { const live = living(st); const m = live.filter((x) => st.roles[x] === 'mafia').length; return m === 0 ? 'citizens' : m >= live.length - m ? 'mafia' : ''; }
function finish(st: MafiaState, win: 'citizens' | 'mafia', now: number): MafiaState {
  const got: Record<string, number> = {}; const points = { ...st.points }; const w: string[] = [];
  for (const x of st.participants) { const bad = st.roles[x] === 'mafia'; const mine = bad === (win === 'mafia'); if (mine) w.push(x); got[x] = (mine ? (bad ? WIN_MAFIA : WIN_CITIZEN) : 0) + (st.gone[x] ? 0 : BONUS.alive) + (st.bonus[x] ?? 0); points[x] = (points[x] ?? 0) + got[x]; }
  return { ...st, phase: 'result', phaseAt: now, deadline: 0, npcDue: {}, points, reveal: { win, roles: st.roles, got }, log: pushLog(st.log, { at: now, kind: win === 'mafia' ? 'mfbad' : 'mfgood', seats: w }) };
}
function toDay(st0: MafiaState, ctx: Ctx): MafiaState {
  const win = winnerOf(st0); if (win) return finish(st0, win, ctx.now);
  const live = living(st0); const real = live.some((x) => !autoOf(ctx, x).auto); const ms = real ? st0.s.talk * 1000 : NPC_TALK_MS; let st: MafiaState = { ...st0, phase: 'day', phaseAt: ctx.now, deadline: ctx.now + ms, done: {}, votes: {} };
  // NPC 는 하루에 한두 번 말한다. 이야기 앞쪽에
  st = plan(st, ctx, live, 2_500, Math.min(26_000, ms * 0.6)); return st;
}
const toVote = (st: MafiaState, ctx: Ctx): MafiaState => plan({ ...st, phase: 'vote', phaseAt: ctx.now, deadline: ctx.now + VOTE_MS, votes: {} }, ctx, st.participants, 1_800, 8_500);
/** 투표 세기: 가장 많이 받은 한 사람. 같거나 「아무도」가 더 많거나 같으면 '' */
export function tally(votes: Record<string, string>): string { const n: Record<string, number> = {}; for (const v of Object.values(votes)) if (v) n[v] = (n[v] ?? 0) + 1; const top = Math.max(0, ...Object.values(n)); const who = Object.keys(n).filter((x) => n[x] === top); return top > 0 && who.length === 1 && who[0] !== '-' ? who[0] : ''; }
function toVerdict(st: MafiaState, now: number): MafiaState {
  const live = living(st); const real = Object.fromEntries(live.map((x) => [x, st.votes[x] ?? '-'])); const out = tally(real); let bonus = st.bonus;
  for (const x of st.participants) if (st.roles[x] !== 'mafia' && st.roles[st.votes[x]] === 'mafia') bonus = { ...bonus, [x]: (bonus[x] ?? 0) + BONUS.vote };
  const gone = out ? { ...st.gone, [out]: { day: st.day, by: 'vote' as const, role: st.s.reveal === 'on' ? st.roles[out] : ('' as const) } } : st.gone;
  return { ...st, phase: 'verdict', phaseAt: now, deadline: now + VERDICT_MS, npcDue: {}, bonus, gone, votes: {}, hist: [...st.hist, { day: st.day, votes: real, out }], log: pushLog(st.log, out ? { at: now, kind: 'mfout', seats: [out], n: st.day } : { at: now, kind: 'mfnone', n: st.day }) };
}

// ═══ NPC 의 생각 ═══ 남들도 다 아는 것(한 말 · 지난 투표 · 밝혀진 일)과 자기가 아는 것만 쓴다
/** 저마다 얼마나 수상한가 (클수록 수상) */
export function suspicion(st: MafiaState, me: string, level: NpcLevel, p: Pick): Record<string, number> {
  const role = st.roles[me]; const out: Record<string, number> = {}; const noise = level === 'easy' ? 2.6 : level === 'hard' ? 0.7 : 1.3; for (const x of st.participants) out[x] = p.num(0, noise);
  const known = (x: string): Role | '' => st.gone[x]?.role ?? ''; const cops = [...new Set(st.says.filter((q) => q.k === 'cop').map((q) => q.by))];
  const lied = (x: string) => st.says.some((q) => q.by === x && q.k === 'cop' && known(q.to) && (known(q.to) === 'mafia') !== !!q.bad) || (known(x) && known(x) !== 'cop');
  for (const q of st.says) {
    if (q.by === me) continue; const k = known(q.to); const by = known(q.by);
    if (q.k === 'cop') {
      if (lied(q.by)) { if (!st.gone[q.by]) out[q.by] += 5; continue; } if (role === 'cop') { out[q.by] += 6; continue; } // 내가 경찰인데!
      const trust = by === 'cop' ? 1.8 : cops.filter((x) => !lied(x)).length > 1 ? 0.45 : 1; out[q.to] += (q.bad ? 6 : -3) * trust; out[q.by] -= 1.2 * trust; continue;
    }
    if (by === 'mafia') { out[q.to] += q.k === 'sus' ? -0.8 : 1; continue; }
    if (k === 'mafia') out[q.by] += q.k === 'sus' ? -1.4 : 1.4; else if (k) out[q.by] += q.k === 'sus' ? 0.5 : -0.3; else if (q.day === st.day) out[q.to] += q.k === 'sus' ? 0.7 : -0.5;
  }
  for (const h of st.hist) for (const [x, v] of Object.entries(h.votes)) { const k = known(v); if (k === 'mafia') out[x] -= 1.3; else if (k) out[x] += 0.3; }
  if (role === 'cop') for (const [x, bad] of Object.entries(st.found)) out[x] = bad ? 100 : -100;
  for (const x of st.participants) if (role === 'mafia' && st.roles[x] === 'mafia') out[x] = -100;
  out[me] = -999; return out;
}
const best = (list: string[], v: Record<string, number>) => [...list].sort((a, b) => v[b] - v[a])[0] ?? '';
export function npcNight(st: MafiaState, me: string, level: NpcLevel, p: Pick): string {
  const others = living(st).filter((x) => x !== me); const v = suspicion(st, me, level, p); const claims = st.says.filter((q) => q.k === 'cop').map((q) => q.by);
  switch (st.roles[me]) {
    case 'mafia': {
      const mates = others.filter((x) => st.roles[x] === 'mafia'); const said = mates.map((x) => st.picks[x]).find(Boolean); if (said) return said; const prey = others.filter((x) => st.roles[x] !== 'mafia'); const cop = prey.filter((x) => claims.includes(x));
      if (cop.length && p.chance(level === 'easy' ? 0.3 : 0.75)) return cop[0]; return level === 'easy' ? p.of(prey) : best(prey, Object.fromEntries(prey.map((x) => [x, -v[x]])));
    }
    case 'cop': return best(others.filter((x) => st.found[x] === undefined), v) || p.of(others);
    case 'doctor': { const ok = [...others, me].filter((x) => x !== st.kept); const cop = ok.filter((x) => x !== me && claims.includes(x)); if (cop.length && p.chance(level === 'easy' ? 0.4 : 0.85)) return p.of(cop); if (ok.includes(me) && p.chance(0.4)) return me; return level === 'easy' ? p.of(ok) : best(ok.filter((x) => x !== me), Object.fromEntries(ok.map((x) => [x, -v[x]]))) || me; }
    default: return best(others, v);
  }
}
export function npcVote(st: MafiaState, me: string, level: NpcLevel, p: Pick): string {
  const v = suspicion(st, me, level, p); const list = living(st).filter((x) => x !== me); const x = best(list, v); if (!x) return '-';
  if (st.roles[me] === 'mafia') return p.chance(0.1) && !st.gone[me] ? '-' : x; const lead = v[x] - (list.length > 1 ? [...list].map((y) => v[y]).sort((a, b) => b - a)[1] : 0); return !st.gone[me] && lead < 0.35 && p.chance(0.3) ? '-' : x;
}
/** NPC 가 낮에 하는 말 (없으면 null) */
export function npcSay(st: MafiaState, me: string, level: NpcLevel, p: Pick): Omit<Say, 'day' | 'by'> | null {
  const v = suspicion(st, me, level, p); const list = living(st).filter((x) => x !== me); const mine = st.says.filter((q) => q.by === me && q.k === 'cop'); const hot = st.says.filter((q) => q.day === st.day && q.to === me && (q.k === 'sus' || q.bad)).length;
  if (st.roles[me] === 'cop') {
    // 마피아를 알아냈거나, 이미 경찰이라고 말했거나, 몰리면 결과를 말한다
    const fresh = Object.keys(st.found).filter((x) => !mine.some((q) => q.to === x)).sort((a, b) => Number(st.found[b]) - Number(st.found[a])); const bad = fresh.find((x) => st.found[x] && !st.gone[x]);
    if (bad && p.chance(level === 'easy' ? 0.6 : 0.92)) return { k: 'cop', to: bad, bad: true }; if (fresh.length && (mine.length > 0 || hot >= 2)) return { k: 'cop', to: fresh[0], bad: st.found[fresh[0]] };
  }
  if (st.roles[me] === 'mafia') { // 경찰에게 걸리면 가끔 거꾸로 우긴다
    const by = st.says.find((q) => q.k === 'cop' && q.bad && q.to === me && !st.gone[q.by]); if (by && mine.length === 0 && p.chance(level === 'hard' ? 0.6 : level === 'normal' ? 0.25 : 0)) return { k: 'cop', to: by.by, bad: true };
  }
  const x = best(list, v); if (!x) return null; const low = [...list].filter((y) => st.roles[me] !== 'mafia' || st.roles[y] !== 'mafia').sort((a, b) => v[a] - v[b])[0]; const said = (k: Say['k'], to: string) => st.says.some((q) => q.day === st.day && q.by === me && q.k === k && q.to === to);
  if (p.chance(0.72)) return said('sus', x) ? null : { k: 'sus', to: x }; return !low || low === x || said('trust', low) ? null : { k: 'trust', to: low };
}
function runNpc(st0: MafiaState, ctx: Ctx): MafiaState {
  let st = st0; const now = ctx.now;
  for (const x of st.participants) {
    const a = autoOf(ctx, x); const due = st.npcDue[x]; if (!a.auto) { if (due !== undefined) { const { [x]: _x, ...rest } = st.npcDue; st = { ...st, npcDue: rest }; } continue; }
    const busy = st.phase === 'night' ? !st.gone[x] && !st.closed[x] : st.phase === 'vote' ? st.votes[x] === undefined : st.phase === 'day' ? !st.gone[x] && due !== undefined : false; if (!busy) continue;
    if (due === undefined) { st = markProxy({ ...st, npcDue: { ...st.npcDue, [x]: now + 1_500 } }, x, now); continue; } if (due > now) continue;
    const p = picker(st.rng); const { [x]: _x, ...rest } = st.npcDue;
    if (st.phase === 'night') { const to = st.picks[x] || npcNight(st, x, a.level, p); st = { ...pickAt(st, x, to), closed: { ...st.closed, [x]: true }, npcDue: rest, rng: p.state() }; }
    else if (st.phase === 'vote') st = { ...st, votes: { ...st.votes, [x]: npcVote(st, x, a.level, p) }, npcDue: rest, rng: p.state() };
    else { const q = npcSay(st, x, a.level, p); const more = saidToday(st, x) < 1 && p.chance(0.45) && st.deadline - now > 16_000; if (q) st = { ...st, says: [...st.says, { day: st.day, by: x, ...q }] }; st = { ...st, npcDue: more ? { ...rest, [x]: now + p.int(9_000, 22_000) } : rest, rng: p.state() }; }
  }
  return st;
}
/** 밤에 한 사람 고르기. 경찰은 고르는 순간 알아낸다 */
function pickAt(st: MafiaState, seat: string, to: string): MafiaState {
  if (!to) return st; const next = { ...st, picks: { ...st.picks, [seat]: to } }; if (st.roles[seat] !== 'cop') return next; const bad = st.roles[to] === 'mafia';
  return { ...next, found: { ...st.found, [to]: bad }, bonus: bad && st.found[to] === undefined ? hooks(st, seat, BONUS.find) : st.bonus };
}
/** 고를 수 없는 까닭 (없으면 null) */
export function pickError(st: Pub & { kept: string }, role: Role, seat: string, to: string): string | null {
  if (!st.participants.includes(to) || st.gone[to]) return '마을에 있는 사람을 골라요'; if (to === seat && role !== 'doctor') return '다른 사람을 골라요'; if (role === 'doctor' && to === st.kept) return '같은 사람을 이틀 이어서는 못 지켜요'; return null;
}

// ── 규칙 ──
export const mafia: GameRules<MafiaState, MafiaAction, Partial<MafiaSettings>> = {
  id: 'mafia',
  title: '달밤 마피아',
  rulesVersion: 1,
  defaultSettings: MAFIA_DEFAULTS,
  settingsSchema: [
    { key: 'rounds', label: '판 수', options: [1, 2, 3].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'talk', label: '낮 이야기', options: [90, 60, 120, 180].map((v) => ({ value: v, label: `${v}초` })) },
    { key: 'mafia', label: '마피아 수', help: '알아서: 다섯까지는 하나, 여섯부터는 둘', options: [{ value: 0, label: '알아서' }, { value: 1, label: '하나' }, { value: 2, label: '둘' }, { value: 3, label: '셋' }] },
    { key: 'jobs', label: '경찰과 의사', options: [{ value: 'both', label: '둘 다' }, { value: 'cop', label: '경찰만' }, { value: 'none', label: '없음' }] },
    { key: 'first', label: '첫날 밤', help: '조용히: 첫날 밤에는 아무도 안 떠나요', options: [{ value: 'calm', label: '조용히' }, { value: 'on', label: '첫날부터' }] },
    { key: 'reveal', label: '떠난 사람', help: '마을을 떠난 사람이 마피아였는지 알려 줘요', options: [{ value: 'on', label: '누구였는지 밝힘' }, { value: 'off', label: '안 밝힘' }] },
  ] as SettingDef[],

  init(settings, ctx, seed) { return startRound(mafia.normalize({ game: 'mafia', s: { ...MAFIA_DEFAULTS, ...(settings ?? {}) } as MafiaSettings, phaseAt: ctx.now, rng: seed >>> 0 }), ctx); },

  apply(st, seat, a, ctx) {
    const now = ctx.now; if (!st.participants.includes(seat)) return { error: '이번 판은 다음부터 참가해요' }; const role = st.roles[seat]; const out = !!st.gone[seat]; const to = String((a as { seat?: string })?.seat ?? '');
    switch (a?.type) {
      case 'seen': { if (st.phase !== 'role') return { error: '지금은 볼 때가 아니에요' }; const next = { ...st, seen: { ...st.seen, [seat]: true } }; return next; }
      case 'pick': {
        if (st.phase !== 'night') return { error: '지금은 밤이 아니에요' }; if (out) return { error: '유령은 구경만 해요' }; if (st.closed[seat]) return { error: '벌써 눈을 감았어요' }; if (role === 'cop' && st.picks[seat]) return { error: '하룻밤에 한 사람만 알아봐요' };
        const e = pickError(st, role, seat, to); return e ? { error: e } : pickAt(st, seat, to);
      }
      case 'close': if (st.phase !== 'night') return { error: '지금은 밤이 아니에요' }; if (out) return st; if (!st.picks[seat]) return { error: '먼저 한 사람을 골라요' }; return { ...st, closed: { ...st.closed, [seat]: true } };
      case 'say': {
        if (st.phase !== 'day') return { error: '지금은 이야기할 때가 아니에요' }; if (out) return { error: '유령은 말할 수 없어요' }; if (!['sus', 'trust', 'cop'].includes(a.k)) return { error: '모르는 말이에요' }; if (to === seat || !st.participants.includes(to) || (st.gone[to] && a.k !== 'cop')) return { error: '다른 사람을 골라요' };
        if (saidToday(st, seat) >= SAY_MAX) return { error: `단추로는 하루에 ${SAY_MAX}번까지 말해요` }; if (st.says.some((q) => q.day === st.day && q.by === seat && q.to === to && q.k === a.k && !!q.bad === !!a.bad)) return { error: '벌써 한 말이에요' };
        // 같은 사람을 두고 반대로 말하면 앞의 말을 바꾼 것으로
        const says = st.says.filter((q) => !(q.day === st.day && q.by === seat && q.to === to && a.k !== 'cop' && q.k !== 'cop')); return { ...st, says: [...says, { day: st.day, by: seat, k: a.k, to, ...(a.k === 'cop' ? { bad: !!a.bad } : {}) }] };
      }
      case 'done': if (st.phase !== 'day') return { error: '지금은 이야기할 때가 아니에요' }; if (out) return st; return { ...st, done: { ...st.done, [seat]: true } };
      case 'vote': if (st.phase !== 'vote') return { error: '지금은 투표할 때가 아니에요' }; if (st.votes[seat]) return { error: '벌써 투표했어요' }; if (to !== '-' && (to === seat || !st.participants.includes(to) || st.gone[to])) return { error: '마을에 있는 다른 사람을 골라요' }; return { ...st, votes: { ...st.votes, [seat]: to } };
      default: return { error: '모르는 행동이에요' };
    }
  },

  tick(st0, ctx) {
    const now = ctx.now; let st = st0; if (st.phase === 'final') return null; const late = now >= st.deadline; const human = (x: string) => !autoOf(ctx, x).auto;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'result') return now >= st.phaseAt + RESULT_MS ? startRound(st, ctx) : null;
    if (st.phase === 'role') return late || st.participants.every((x) => st.seen[x] || !human(x)) && now >= st.phaseAt + 2_500 ? toNight(st, ctx) : null;
    if (st.phase === 'dawn') return late ? toDay(st, ctx) : null;
    if (st.phase === 'verdict') { if (!late) return null; const win = winnerOf(st); return win ? finish(st, win, now) : toNight(st, ctx); }
    st = runNpc(st, ctx); const live = living(st);
    if (st.phase === 'night' && (late || live.every((x) => st.closed[x]))) return toDawn(st, ctx);
    if (st.phase === 'day' && (late || (live.some(human) && live.filter(human).every((x) => st.done[x]) && now >= st.phaseAt + 4_000))) return toVote(st, ctx);
    // 유령의 짐작은 기다리지 않는다
    if (st.phase === 'vote' && (late || live.every((x) => st.votes[x]))) return toVerdict(st, now);
    return st === st0 ? null : st;
  },

  publicView(st) {
    const { rng: _r, roles: _o, picks: _p, found: _f, kept: _k, bonus: _b, npcDue: _n, votes, ...rest } = st;
    return { ...rest, votes: Object.fromEntries(Object.keys(votes).map((x) => [x, '?'])) };
  },
  privateView(st, seat) {
    const role = st.roles[seat]; if (!role || st.phase === 'wait' || st.phase === 'result' || st.phase === 'final') return null;
    const mates = role === 'mafia' ? st.participants.filter((x) => x !== seat && st.roles[x] === 'mafia') : [];
    return { round: st.round, role, pick: st.picks[seat] ?? '', vote: st.votes[seat] ?? '', ...(role === 'mafia' ? { mates, team: Object.fromEntries(mates.filter((x) => !st.gone[seat] && st.picks[x]).map((x) => [x, st.picks[x]])) } : {}), ...(role === 'cop' ? { found: st.found } : {}), ...(role === 'doctor' ? { kept: st.kept } : {}) };
  },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<MafiaState>; const s: MafiaSettings = { ...MAFIA_DEFAULTS, ...(r.s ?? {}) }; const of = <T,>(v: unknown, list: readonly T[], d: T): T => list.find((x) => String(x) === String(v)) ?? d;
    s.rounds = of(s.rounds, [1, 2, 3] as const, 1); s.talk = of(s.talk, [60, 90, 120, 180] as const, 90); s.mafia = of(s.mafia, [0, 1, 2, 3] as const, 0); s.jobs = of(s.jobs, ['both', 'cop', 'none'] as const, 'both'); s.first = of(s.first, ['calm', 'on'] as const, 'calm'); s.reveal = of(s.reveal, ['on', 'off'] as const, 'on');
    const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as Record<string, T>); const rv = r.reveal;
    return {
      game: 'mafia', s, round: r.round ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, day: r.day ?? 0, participants: list<string>(r.participants), count: r.count ?? 0, roles: r.roles ?? {}, seen: r.seen ?? {}, closed: r.closed ?? {}, done: r.done ?? {}, picks: r.picks ?? {}, found: r.found ?? {}, kept: r.kept ?? '',
      gone: r.gone ?? {}, dawn: r.dawn ?? '', says: list<Say>(r.says), votes: r.votes ?? {}, hist: list<DayLog>(r.hist).map((h) => ({ day: h.day ?? 0, votes: h.votes ?? {}, out: h.out ?? '' })), bonus: r.bonus ?? {}, reveal: rv ? { win: rv.win ?? 'citizens', roles: rv.roles ?? {}, got: rv.got ?? {} } : null, points: r.points ?? {}, proxy: r.proxy ?? {}, npcDue: r.npcDue ?? {}, rng: r.rng ?? 1, log: list<LogEntry>(r.log),
    };
  },
};
