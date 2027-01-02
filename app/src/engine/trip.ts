// 🗺️ 온 가족 말판 여행 (오빠 요청 2027-01-02, 다음 작업 후보 6번): 주사위로 말을 옮기고, 멈춘 칸마다 미니게임이나 깜짝 사건이 터진다. 사진을 가장 많이 모은 사람이 이긴다.
// 말판 trip/map.ts · 사건과 도구 trip/events.ts · 상태 trip/types.ts · 놀이 고르기와 점수 trip/plays.ts.
// 놀이(미니게임)는 이 게임 안에서 돈다: 다른 게임의 규칙 코드를 그대로 불러서 상태를 sub 에 담고, 끝나면 등수를 사진으로 바꾼다. 그래서 심판 · 보안 규칙 · 쉬는 시간을 안 고쳐도 된다.
// 흐름은 「줄 서 있는 일」(q) 하나: 일을 하나 꺼내면 한 장면(sc)이 되고, until 이 지나면 다음 일을 꺼낸다. 셈은 장면이 시작할 때 끝나 있고 폰은 그림만 튼다.
import { fixHinder, hinderSwitch } from './hinder';
import { picker } from './mini/pick';
import { isError, needsProxy, pushLog, type BaseState, type Ctx, type GameRules, type SeatInfo, type SettingDef } from './types';
import type { AnyRules } from './registry';
import { boardOf, walk, back as backWalk, type Board, type TripLen } from './trip/map';
import { BAG, EVS, ITEMS, SKIES, TRAPS, evOf, type Look, type Out } from './trip/events';
import { OVER_MS, choose, duelGame, eventNo, scorePlay, subSettings } from './trip/plays';
import { LEN } from './trip/map';
import type { Count, Op, Play, PlayHow, Scene, Snap, TripAction, TripSettings, TripState, TripStep } from './trip/types';

export type { TripState, TripAction, Scene, TripSettings } from './trip/types';
export { boardOf } from './trip/map';

/** 놀이로 부를 수 있는 게임들 (registry.ts 가 넣어 준다. 서로 부르는 고리를 끊으려고) */
let SUBS: Record<string, AnyRules> = {};
export const setSubs = (m: Record<string, AnyRules>): void => { SUBS = m; };
export const subRules = (game: string | undefined): AnyRules | undefined => (game ? SUBS[game] : undefined);

export const MAX_SEATS = 8;
// ── 장면의 길이 (ms) ──
export const HELLO_MS = 9_000; export const DAY_MS = 3_600; export const TURN_MS = 20_000; export const ASK_MS = 15_000; export const DICE_MS = 1_900; export const HOP_MS = 300; export const REST_MS = 550;
export const CARD_MS = 5_600; export const SMALL_MS = 2_400; export const RIDE_MS = 4_600; export const FLY_MS = 1_900; export const NEXT_MS = 22_000; export const GO_MS = 1_500; export const TALLY_MS = 7_500; export const LAST_MS = 5_500;
/** 카드가 나오고 이만큼 뒤에 결과가 보인다 · 이만큼 뒤부터 넘길 수 있다 */
export const REVEAL_MS = 1_500; export const SKIP_MS = 1_300;
/** NPC 와 자리를 비운 사람이 생각하는 시간 */
const NPC_MS: [number, number] = [1_500, 2_500];
const STUCK_MS = 15_000;
export const TICKETS = 3; const CHEER_MAX = 5;
/** 일찍 온 차례대로 받는 사진 */
export const ARRIVE = [10, 7, 5, 4, 3]; const LATE_PTS = 2;

const noCount = (): Count => ({ step: 0, ride: 0, boom: 0, win: 0, play: 0, cheer: 0, lost: 0, gate: 0 });
export const DEFAULTS: TripSettings = { len: 'normal', level: 'normal', hinder: 'on' };
const fixSettings = (raw: unknown): TripSettings => { const r = (raw ?? {}) as Partial<TripSettings>; return { len: r.len && LEN[r.len] ? r.len : DEFAULTS.len, level: r.level === 'easy' || r.level === 'hard' ? r.level : 'normal', hinder: fixHinder(r.hinder) }; };

// ═══ 일하는 동안의 묶음 ═══
/** 상태 하나를 베껴서 고치는 손. 놀이의 상태(sub)는 크고 안 고치니 그대로 둔다 */
class W {
  st: TripState; rnd; b: Board;
  constructor(st0: TripState, public ctx: Ctx) { const { sub, ...rest } = st0; this.st = { ...(JSON.parse(JSON.stringify(rest)) as Omit<TripState, 'sub'>), sub } as TripState; this.rnd = picker(this.st.rng); this.b = boardOf(this.st.seed, this.st.s.len, this.st.crowd); }
  done(): TripState { this.st.rng = this.rnd.state(); return this.st; }
  get now() { return this.ctx.now; }
  info(s: string): SeatInfo | undefined { return this.ctx.seats.find((x) => x.id === s); }
  auto(s: string): boolean { const i = this.info(s); return !i || i.isNpc || i.role !== 'player' || needsProxy(i); }
  scene(step: TripStep, ms: number, sc: Scene) { Object.assign(this.st, { step, at: this.now, until: this.now + ms, sc }); }
  log(kind: string, seats: string[] = [], n?: number) { this.st.log = pushLog(this.st.log, { at: this.now, kind, ...(seats.length ? { seats } : {}), ...(n === undefined ? {} : { n }) }); }
  onRoad(s: string) { return this.st.pos[s] !== this.b.goal; }
  get seats() { return this.st.participants; }
  think() { return this.rnd.int(NPC_MS[0], NPC_MS[1]); }
  snap(x: Omit<Snap, 'day'>) { this.st.album = [...this.st.album, { ...x, day: this.st.round }].slice(-36); }
  /** 사진을 주고 뺀다. 오늘의 하늘과 렌즈까지 셈해서 진짜 바뀐 수를 돌려준다. plain = 덤을 안 붙인다 (놀이 결과) */
  give(d: Record<string, number> | undefined, plain = false): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [s, n0] of Object.entries(d ?? {})) {
      if (!n0 || this.st.ph[s] === undefined) continue; let n = n0;
      if (n > 0 && !plain) { if (this.st.sky === 'photo') n += 1; if (this.st.lens && s === this.st.turn) n *= 2; }
      n = Math.max(-this.st.ph[s], n); if (!n) continue; this.st.ph[s] += n; out[s] = n;
      if (n < 0) this.st.cnt[s].lost -= n; else if (!plain && s === this.st.turn) this.st.gain += n;
    }
    return out;
  }
  /** 새 고장에 들어섰으면 명소 사진 */
  gates(moved: string[]): { d: Record<string, number>; snap: Record<string, number> } {
    const d: Record<string, number> = {}; const snap: Record<string, number> = {};
    for (const s of moved) { const r = this.b.spots[this.st.pos[s]].r; for (let x = this.st.best[s] + 1; x <= r; x++) { const first = !this.st.first[`r${x}`]; if (first) this.st.first[`r${x}`] = s; d[s] = (d[s] ?? 0) + (first ? 3 : 2); snap[s] = x; this.st.cnt[s].gate++; } this.st.best[s] = Math.max(this.st.best[s], r); }
    return { d, snap };
  }
  /** 말을 길대로 옮긴 장면. 도착한 사람은 도착 카드를 줄 세운다 */
  move(mv: Record<string, number[]>, sc: Scene, ms: number) {
    const go = Object.fromEntries(Object.entries(mv).filter(([, p]) => p.length)); const full: Record<string, number[]> = {}; const went = Object.keys(go);
    for (const s of went) { full[s] = [this.st.pos[s], ...go[s]]; this.st.cnt[s].step += go[s].length; this.st.pos[s] = go[s][go[s].length - 1]; }
    const g = this.gates(went); const d = this.give({ ...g.d }); this.scene('move', ms, { ...sc, mv: full, ...(Object.keys(d).length ? { d } : {}), ...(Object.keys(g.snap).length ? { snap: g.snap } : {}) });
    const came = went.filter((s) => this.st.pos[s] === this.b.goal && !this.st.goal.includes(s));
    if (came.length) { this.st.q = [...came.map((s): Op => ({ o: 'goal', s })), ...this.st.q.filter((x) => !(('s' in x) && came.includes(x.s) && (x.o === 'land' || x.o === 'go' || x.o === 'back')))]; }
  }
  look(pot = 0): Look {
    const { st } = this; const me = st.turn; const road = this.seats.filter((s) => this.onRoad(s)); const left = (s: string) => this.b.spots[st.pos[s]].left; const order = this.rnd.shuffle(this.seats);
    const by = [...order].sort((a, b) => st.ph[b] - st.ph[a]);
    return {
      b: this.b, me, rnd: this.rnd, pos: st.pos, ph: st.ph, road, others: this.seats.filter((s) => s !== me), top: by[0], low: by[by.length - 1],
      ahead: road.filter((s) => left(s) < left(me)).sort((a, b) => left(b) - left(a)), behind: road.filter((s) => left(s) > left(me)).sort((a, b) => left(a) - left(b)),
      canPlay: !st.played, canCoop: !st.played && !st.coop && st.s.len !== 'short' && st.round > 1, hinder: st.s.hinder !== 'off', pot,
    };
  }
  /** 가방에 도구 하나. 가득 찼으면 사진으로 */
  addItem(s: string): { item?: string; d?: Record<string, number> } {
    const bag = this.st.bag[s] ?? []; if (bag.length >= BAG) return { d: this.give({ [s]: 3 }) };
    const item = this.rnd.of(Object.keys(ITEMS).filter((k) => !bag.includes(k) && (this.st.s.hinder !== 'off' || !ITEMS[k].hinder))); this.st.bag[s] = [...bag, item]; return { item };
  }
  /** 우산이 있으면 하나 쓰고 막는다 */
  umbrella(s: string | undefined): boolean { if (!s || !this.st.bag[s]?.includes('umb')) return false; this.st.bag[s] = this.st.bag[s].filter((x) => x !== 'umb'); return true; }
}

// ═══ 일 하나씩 ═══ 장면을 만들었으면 true
const DO: { [K in Op['o']]: (w: W, op: Extract<Op, { o: K }>) => boolean } = {
  day(w) {
    const { st } = w; syncSeats(w); st.ti = -1; st.turn = '';
    if (!w.seats.length) { st.q = [{ o: 'end' }]; return false; }
    if (w.seats.every((s) => !w.onRoad(s)) || (st.last && st.round >= st.last) || st.round >= LEN[st.s.len].days) { st.q = [{ o: 'close' }]; return false; }
    st.round += 1; if (!st.last && st.round >= LEN[st.s.len].days) st.last = st.round;
    // 놀이가 없는 날이 이어지면 놀이의 날로
    st.dry = st.played || st.round === 1 ? 0 : st.dry + 1; st.played = false;
    const pool = Object.entries(SKIES).filter(([k, x]) => x.w > 0 && k !== st.sky && !(k === 'play' && st.round < 3));
    let roll = w.rnd.num(0, pool.reduce((a, [, x]) => a + x.w, 0)); let sky = pool[0][0]; for (const [k, x] of pool) { roll -= x.w; if (roll < 0) { sky = k; break; } }
    st.sky = st.last === st.round ? 'last' : st.round === 1 ? 'sun' : st.dry >= 1 ? 'play' : sky; st.q = [{ o: 'turn' }];
    const sc: Scene = { k: 'day', id: st.sky, n: st.round }; if (st.sky === 'gift') { sc.items = {}; for (const s of w.seats) { const g = w.addItem(s); if (g.item) sc.items[s] = g.item; else sc.d = { ...sc.d, ...g.d }; } }
    if (st.sky === 'play') st.q = [{ o: 'play', how: 'all', by: '' }, { o: 'turn' }];
    w.log('tday', [], st.round); w.scene('day', DAY_MS, sc); return true;
  },
  turn(w) {
    const { st } = w; st.ti += 1; while (st.ti < w.seats.length && !w.ctx.seats.some((x) => x.id === w.seats[st.ti] && x.role === 'player')) st.ti += 1;
    if (st.ti >= w.seats.length) { st.q = [{ o: 'day' }]; return false; }
    st.turn = w.seats[st.ti]; st.turnNo += 1; st.cheer = {}; st.gain = 0; st.lens = false; st.chain = 0; st.ev = ''; st.q = []; ready(w, false); return true;
  },
  /** 요정이 준 한 번 더 */
  again(w) { if (!w.onRoad(w.st.turn)) return false; w.st.chain = 0; ready(w, true); return true; },
  after(w) {
    const { st } = w; const fans = Object.keys(st.cheer).filter((s) => st.ph[s] !== undefined); const n = Math.min(CHEER_MAX, st.gain); st.q = [...st.q, { o: 'turn' }]; st.cheer = {}; st.lens = false;
    if (!fans.length) return false; if (n <= 0) { w.scene('card', SMALL_MS, { k: 'cheer', s: st.turn, n: 0, ask: fans }); return true; }
    const d = w.give(Object.fromEntries(fans.map((s) => [s, n])), true); for (const s of fans) st.cnt[s].cheer += n; w.scene('card', SMALL_MS + 300, { k: 'cheer', s: st.turn, n, d, ask: fans }); return true;
  },
  go(w, op) {
    const { st } = w; if (!w.onRoad(op.s)) return false;
    const r = walk(w.b, st.pos[op.s], op.n, op.way); const fork = r.rest > 0;
    st.q.unshift(...(fork ? [{ o: 'go', s: op.s, n: r.rest, land: op.land, k: 'fork' } as Op] : op.land ? [{ o: 'land', s: op.s } as Op] : []));
    if (!r.path.length) { st.q.shift(); if (!fork) return false; askFork(w, op.s, r.rest); st.q.unshift({ o: 'go', s: op.s, n: r.rest, land: op.land } as Op); return true; }
    const mv: Record<string, number[]> = { [op.s]: r.path };
    if (op.w && w.onRoad(op.w)) mv[op.w] = walkAny(w, st.pos[op.w], op.n);
    w.move(mv, { k: op.dice ? 'roll' : 'walk', s: op.s, ...(op.w ? { to: op.w } : {}), n: op.n, ...(op.dice ? { dice: op.dice } : {}), ...(op.plus ? { plus: op.plus } : {}) }, (op.dice ? DICE_MS : 250) + Math.max(r.path.length, mv[op.w ?? '']?.length ?? 0) * HOP_MS + REST_MS); return true;
  },
  back(w, op) { if (!w.onRoad(op.s)) return false; const p = backWalk(w.b, w.st.pos[op.s], op.n); if (!p.length) return false; w.move({ [op.s]: p }, { k: 'walk', s: op.s, n: -p.length }, 250 + p.length * HOP_MS + REST_MS); return true; },
  to(w, op) { if (!w.onRoad(op.s) || w.st.pos[op.s] === op.i) return false; if (op.land) w.st.q.unshift({ o: 'land', s: op.s }); w.move({ [op.s]: [op.i] }, { k: 'fly', s: op.s }, FLY_MS); return true; },
  many(w, op) {
    const mv: Record<string, number[]> = {}; for (const [s, n] of Object.entries(op.m)) if (w.onRoad(s)) mv[s] = n >= 0 ? walkAny(w, w.st.pos[s], n) : backWalk(w.b, w.st.pos[s], -n);
    const most = Math.max(0, ...Object.values(mv).map((p) => p.length)); if (!most) return false; w.move(mv, { k: 'walk', s: w.st.turn }, 250 + most * HOP_MS + REST_MS); return true;
  },
  swap(w, op) { const { pos } = w.st; if (!w.onRoad(op.a) || !w.onRoad(op.b) || pos[op.a] === pos[op.b]) return false; w.move({ [op.a]: [pos[op.b]], [op.b]: [pos[op.a]] }, { k: 'swap', s: op.a, to: op.b }, FLY_MS); return true; },
  buff(w, op) { w.st.buff[op.s] = true; return false; },
  item(w, op) { const g = w.addItem(op.s); w.scene('card', SMALL_MS + 500, { k: 'gift', s: op.s, ...g }); return true; },
  goal(w, op) {
    const { st } = w; if (st.goal.includes(op.s)) return false; const n = st.goal.length; st.goal = [...st.goal, op.s]; const d = w.give({ [op.s]: ARRIVE[Math.min(n, ARRIVE.length - 1)] }, true);
    if (n === 0 && !st.last) st.last = Math.min(LEN[st.s.len].days, st.round + 1);
    w.snap({ c: 'goal', s: op.s, n: n + 1 }); w.log('tgoal', [op.s], n + 1); w.scene('card', CARD_MS, { k: 'goal', s: op.s, n: n + 1, d }); return true;
  },
  land(w, op) {
    const { st } = w; const s = op.s; if (!w.onRoad(s)) return false; const spot = w.b.spots[st.pos[s]]; const land = w.b.lands[spot.r]; st.chain += 1; if (st.chain > 3) return false;
    switch (spot.k) {
      case 'snack': { const n = w.rnd.int(1, 3); w.scene('card', SMALL_MS, { k: 'snack', s, id: land, r: w.rnd.int(0, 2), d: w.give({ [s]: n }) }); return true; }
      case 'fork': w.scene('card', SMALL_MS, { k: 'sign', s, d: w.give({ [s]: 1 }) }); return true;
      case 'gift': st.q.unshift({ o: 'item', s }); return false;
      case 'trap': {
        const i = w.rnd.int(0, 1); const t = TRAPS[land][i]; if (w.umbrella(s)) { w.scene('card', SMALL_MS + 400, { k: 'umb', s }); return true; }
        if (t.back) st.q.unshift({ o: 'back', s, n: t.back }); w.scene('card', SMALL_MS + 400, { k: 'trap', s, id: land, r: i, ...(t.lose ? { d: w.give({ [s]: -t.lose }) } : {}) }); return true;
      }
      case 'ride': { st.cnt[s].ride += 1; st.q.unshift({ o: 'land', s }); w.snap({ c: `ride:${land}`, s }); w.log('tride', [s]); w.move({ [s]: [spot.to!] }, { k: 'ride', s, id: land }, RIDE_MS); return true; }
      case 'play': if (!st.played) { st.q.unshift({ o: 'play', how: 'all', by: s }); return false; } break;
      case 'duel': if (!st.played && w.seats.length > 1) { st.q.unshift({ o: 'duel', by: s }); return false; } break;
      case 'boom': return boom(w, s);
      default: return false;
    }
    w.scene('card', SMALL_MS, { k: 'closed', s, id: spot.k, d: w.give({ [s]: 1 }) }); return true;
  },
  play(w, op) {
    const { st } = w; if (st.played && op.how !== 'fin') return false; st.played = true; if (op.how === 'coop') st.coop = true;
    const list = choose(w.rnd, op.how, { seats: w.ctx.seats.filter((x) => w.seats.includes(x.id)), len: st.s.len, hinder: st.s.hinder, games: st.games, seen: w.ctx.seen?.fest ?? [], has: (g) => !!SUBS[g] });
    if (!list.length) return false; const g: Play = { k: list[0], how: op.how, by: op.by, duo: [], bet: {}, ok: {} }; st.g = g;
    // 멈춘 사람이 셋 가운데 고른다. 놀이의 날과 마지막 놀이는 저절로
    if (op.by && op.how === 'all' && list.length > 1) { ask(w, 'pick', op.by, list, {}); return true; }
    intro(w); return true;
  },
  duel(w, op) { const foes = w.rnd.shuffle(w.seats.filter((s) => s !== op.by)); if (!foes.length || w.st.played) return false; w.st.played = true; ask(w, 'rival', op.by, w.seats.filter((s) => s !== op.by), {}); return true; },
  close(w) {
    const { st } = w; st.turn = ''; const late = w.seats.filter((s) => w.onRoad(s)); st.q = [{ o: 'play', how: 'fin', by: '' }, { o: 'end' }]; if (!late.length) return false;
    const mv: Record<string, number[]> = {}; for (const s of late) { mv[s] = [st.pos[s], w.b.goal]; st.pos[s] = w.b.goal; st.best[s] = w.b.spots[w.b.goal].r; } st.goal = [...st.goal, ...late];
    w.snap({ c: 'last', s: late[0] }); w.scene('last', LAST_MS, { k: 'last', mv, d: w.give(Object.fromEntries(late.map((s) => [s, LATE_PTS])), true), ask: late }); return true;
  },
  end(w) { const { st } = w; const top = Math.max(0, ...w.seats.map((s) => st.ph[s])); const won = w.seats.filter((s) => st.ph[s] === top); if (top > 0 && won.length < w.seats.length) w.log('tripwin', won, top); w.log('final'); w.scene('end', 0, { k: 'end' }); st.phase = 'final'; st.phaseAt = w.now; st.points = { ...st.ph }; st.q = []; st.g = null; return true; },
};
/** 갈림길을 아무 쪽으로나 (남이 데려가는 말은 묻지 않는다) */
function walkAny(w: W, from: number, n: number): number[] { const out: number[] = []; let at = from; for (let i = 0; i < n; i++) { const nx = w.b.spots[at].next; if (!nx.length) break; at = nx.length > 1 ? w.rnd.of(nx) : nx[0]; out.push(at); } return out; }
function ask(w: W, k: string, s: string, list: string[], more: Partial<Scene>) { w.scene('ask', w.auto(s) ? w.think() + (k === 'pick' || k === 'rival' ? 400 : 0) : ASK_MS, { k, s, ask: list, ...more }); }
const askFork = (w: W, s: string, n: number) => ask(w, 'fork', s, ['0', '1'], { n });
/** 굴릴 차례. 도착한 사람은 축제장에서 뽑기를 한다 */
function ready(w: W, again: boolean) {
  const s = w.st.turn; const npc = w.info(s)?.isNpc; const fans = !again && npc && w.seats.some((x) => !w.auto(x) && (w.st.tk[x] ?? 0) > 0);
  w.scene('turn', w.auto(s) ? w.think() + (fans ? 900 : 0) : TURN_MS, { k: 'turn', s, ...(again ? { r: 1 } : {}) });
}
function boom(w: W, s: string): boolean {
  const { st } = w; const L = w.look(); const land = w.b.lands[w.b.spots[st.pos[s]].r]; st.cnt[s].boom += 1;
  const can = EVS.filter((e) => (!e.only || e.only === land) && (st.s.hinder !== 'off' || !e.hinder) && (st.sky !== 'luck' || e.tone === 'good') && (!e.can || e.can(L))); const fresh = can.filter((e) => !st.used.includes(e.id)); const from = fresh.length ? fresh : can;
  // 그 고장에서만 생기는 일이 먼저 나온다
  const only = from.filter((e) => e.only); const ev = only.length && w.rnd.chance(0.6) ? w.rnd.of(only) : w.rnd.of(from); if (!ev) return false;
  st.used = [...st.used.filter((x) => x !== ev.id), ev.id]; st.ev = ev.id;
  if (ev.opts) { ask(w, 'event', s, ['0', '1'], { id: ev.id, pot: 0 }); return true; }
  happen(w, ev.do(L, 0), ev.id); return true;
}
/** 사건의 결과를 셈하고 카드로 */
function happen(w: W, o: Out, id: string) {
  const { st } = w; const me = st.turn; const ev = evOf(id)!; const asked = !!ev.opts;
  if (o.bad && w.umbrella(me)) { w.scene('card', CARD_MS - 800, { k: 'event', id, s: me, r: -1, ...(o.dice ? { dice: o.dice } : {}) }); return; }
  if (o.hit && o.hit !== me && w.umbrella(o.hit)) { w.scene('card', CARD_MS, { k: 'event', id, s: me, to: o.hit, r: -2 }); return; }
  const d = w.give(o.d); if (o.ops) st.q.unshift(...o.ops); if (ev.show) w.snap({ c: `ev:${id}`, s: me, ...(o.to ? { to: o.to } : {}), ...(o.n !== undefined ? { n: o.n } : {}) });
  w.log('tev', [me], EVS.indexOf(ev));
  w.scene('card', asked ? CARD_MS - 1_200 : CARD_MS, { k: 'event', id, s: me, r: o.r ?? 0, ...(o.to ? { to: o.to } : {}), ...(o.n !== undefined ? { n: o.n } : {}), ...(o.dice ? { dice: o.dice } : {}), ...(Object.keys(d).length ? { d } : {}) });
}
/** 놀이 소개 */
function intro(w: W) { const g = w.st.g!; w.st.games = [...w.st.games, g.k]; w.scene('next', w.seats.every((s) => w.auto(s)) ? 2_500 : g.how === 'duel' ? NEXT_MS - 4_000 : NEXT_MS, { k: g.how, s: g.by, id: g.k }); if (g.how === 'duel') for (const s of w.seats) if (!g.duo.includes(s) && w.auto(s)) g.bet[s] = w.rnd.of(g.duo); }

/** 줄에서 꺼내 장면이 나올 때까지 */
function run(w: W) { for (let i = 0; i < 60; i++) { const op = w.st.q.shift() ?? { o: 'turn' as const }; if ((DO[op.o] as (w: W, op: Op) => boolean)(w, op)) return; } }

/** 새 날 아침: 나간 사람은 적어 두고, 새로 온 사람과 돌아온 사람을 앉힌다 */
function syncSeats(w: W) {
  const { st } = w; const live = w.ctx.seats.filter((x) => x.role === 'player');
  for (const s of [...w.seats]) if (!live.some((x) => x.id === s)) { st.gone[s] = { u: st.uid[s] ?? '', pos: st.pos[s], ph: st.ph[s], best: st.best[s], bag: st.bag[s] ?? [], tk: st.tk[s] ?? 0, cnt: st.cnt[s] }; st.participants = st.participants.filter((x) => x !== s); for (const m of [st.pos, st.ph, st.best, st.bag, st.tk, st.cnt] as Record<string, unknown>[]) delete m[s]; }
  for (const x of live) {
    if (w.seats.includes(x.id) || w.seats.length >= MAX_SEATS) continue;
    const was = Object.entries(st.gone).find(([s, g]) => s === x.id || (!!g.u && !x.isNpc && g.u === x.uid));
    if (was) { const [old, g] = was; delete st.gone[old]; Object.assign(st.pos, { [x.id]: g.pos }); st.ph[x.id] = g.ph; st.best[x.id] = g.best; st.bag[x.id] = g.bag ?? []; st.tk[x.id] = g.tk; st.cnt[x.id] = { ...noCount(), ...g.cnt }; st.goal = st.goal.map((s) => (s === old ? x.id : s)); }
    else { const road = w.seats.filter((s) => w.onRoad(s)); const tail = road.sort((a, b) => w.b.spots[st.pos[b]].left - w.b.spots[st.pos[a]].left)[0]; st.pos[x.id] = tail ? st.pos[tail] : 0; st.ph[x.id] = w.seats.length ? Math.min(...w.seats.map((s) => st.ph[s])) : 0; st.best[x.id] = tail ? st.best[tail] : 0; st.bag[x.id] = []; st.tk[x.id] = TICKETS; st.cnt[x.id] = noCount(); }
    st.participants = [...st.participants, x.id]; if (!x.isNpc && x.uid) st.uid[x.id] = x.uid;
  }
}
/** 놀이에 보이는 자리: 안 하는 사람은 구경하는 사람으로 */
const subCtx = (st: TripState, ctx: Ctx): Ctx => { const on = st.g?.duo.length ? st.g.duo : st.participants; return { now: ctx.now, ...(ctx.at === undefined ? {} : { at: ctx.at }), seen: ctx.seen, chips: {}, seats: ctx.seats.map((x) => (on.includes(x.id) ? x : { ...x, role: 'spectator' as const })) }; };
function openPlay(w: W) {
  const { st } = w; const g = st.g!; const rules = SUBS[g.k.split(':')[0]]; if (!rules) { st.g = null; run(w); return; }
  const on = subCtx(st, w.ctx); const set = { ...(rules.defaultSettings as object), ...subSettings(g.k, on.seats.filter((x) => x.role === 'player'), st.s, w.rnd) };
  st.subNo += 1; st.sub = rules.init(set, on, w.rnd.int(1, 2_000_000_000)); w.scene('play', 0, { k: g.how, id: g.k });
}
/** 놀이가 끝났다: 등수를 사진으로 */
function tally(w: W, skip = false) {
  const { st } = w; const g = st.g!; const sub = st.sub; st.sub = null;
  if (skip || !sub) { st.g = null; run(w); return; }
  const r = scorePlay(g, sub, w.seats); const x = st.sky === 'party' && g.how !== 'fin' ? 2 : 1; const d: Record<string, number> = {};
  for (const [s, n] of Object.entries(r.l.p)) d[s] = (d[s] ?? 0) + n * x;
  const won = Object.keys(r.l.r ?? {}).filter((s) => r.l.r![s] === 1); for (const s of won) st.cnt[s].win += 1; for (const s of Object.keys(r.l.p)) st.cnt[s].play += 1;
  // 놀이 칸을 연 사람이 이기면 덤
  if (g.how === 'all' && g.by && won.includes(g.by) && won.length < w.seats.length) d[g.by] += 2;
  if (g.how === 'duel' && won.length === 1) for (const [s, v] of Object.entries(g.bet)) if (v === won[0]) d[s] = (d[s] ?? 0) + 2;
  if (won.length === 1) w.snap({ c: `win:${g.k}`, s: won[0] }); st.plays = [...st.plays, { ...r.l, p: d, ...(x > 1 ? { x } : {}) }]; w.log('tplay', won, st.plays.length);
  const got = w.give(d, true); w.scene('tally', w.seats.every((s) => w.auto(s)) ? 3_000 : TALLY_MS, { k: g.how, id: g.k, d: got, ...(r.l.r ? { rk: r.l.r } : {}), ...(r.l.star !== undefined ? { star: r.l.star } : {}), ...(x > 1 ? { n: x } : {}) });
}
/** 굴린다 */
function roll(w: W, use?: { i?: string; who?: string; n?: number }) {
  const { st } = w; const s = st.turn; const pre: Op[] = [];
  if (!w.onRoad(s)) { const n = w.rnd.int(1, 6); const won = Math.ceil(n / 2); st.q = [{ o: 'after' }]; w.scene('card', SMALL_MS + 1_200, { k: 'fair', s, dice: [n], d: w.give({ [s]: won }) }); return; }
  let item = use?.i && st.bag[s]?.includes(use.i) && !ITEMS[use.i]?.auto ? use.i : ''; let pal = ''; if (item && ITEMS[item].ask === 'who') { pal = use?.who ?? ''; if (!w.seats.includes(pal) || pal === s || !w.onRoad(pal)) item = ''; } const pick = Number(use?.n); if (item === 'pick' && !(pick >= 1 && pick <= 6)) item = '';
  if (item === 'swap' && w.umbrella(pal)) { st.bag[s] = st.bag[s].filter((x) => x !== item); st.q = [...st.q]; w.scene('card', SMALL_MS + 400, { k: 'umb', s: pal, to: s }); st.q.unshift({ o: 'again' }); return; }
  if (item) st.bag[s] = st.bag[s].filter((x) => x !== item); if (item === 'swap') pre.push({ o: 'swap', a: s, b: pal }); if (item === 'lens') st.lens = true;
  const two = item === 'twin' || !!st.buff[s] || st.sky === 'last'; if (st.buff[s]) delete st.buff[s]; const most = st.sky === 'slow' && !two ? 3 : 6;
  const dice = item === 'pick' ? [Math.floor(pick)] : Array.from({ length: two ? 2 : 1 }, () => w.rnd.int(1, most)); const plus = (st.sky === 'wind' ? 1 : 0) + (item === 'wing' ? 3 : 0);
  const n = dice.reduce((a, b) => a + b, 0) + plus; w.log('troll', [s], n); if (st.sky === 'slow') pre.push();
  const tail = st.q.filter((x) => x.o !== 'after'); st.q = [...pre, { o: 'go', s, n, land: 1, dice, ...(plus ? { plus } : {}), ...(item === 'hand' ? { w: pal } : {}) }, ...tail, { o: 'after' }];
  if (st.sky === 'slow') { const d = w.give({ [s]: 2 }); run(w); st.sc = { ...st.sc, d: addAll(d, st.sc.d) }; return; } run(w);
}
const addAll = (a: Record<string, number>, b?: Record<string, number>) => { const o = { ...a }; for (const [k, v] of Object.entries(b ?? {})) o[k] = (o[k] ?? 0) + v; return o; };
/** 물어본 것에 답했다 */
function answer(w: W, v: string) {
  const { st } = w; const { sc } = st;
  switch (sc.k) {
    case 'fork': { const g = st.q.shift(); if (g?.o === 'go') st.q.unshift({ ...g, way: v === '1' ? 1 : 0 }); run(w); return; }
    case 'event': {
      const ev = evOf(sc.id)!; const o = ev.do(w.look(sc.pot ?? 0), v === '1' ? 1 : 0);
      if (o.pot) { ask(w, 'event', st.turn, ['0', '1'], { id: ev.id, pot: o.pot, n: o.pot, r: o.r ?? 0 }); return; }
      happen(w, o, ev.id); return;
    }
    case 'pick': st.g!.k = v; intro(w); return;
    case 'rival': { const k = duelGame(w.rnd, st.games, w.ctx.seen?.fest ?? [], (g) => !!SUBS[g]); st.g = { k, how: 'duel', by: sc.s!, duo: [sc.s!, v], bet: {}, ok: {} }; intro(w); return; }
    default: run(w);
  }
}
/** 대신 고르기: NPC · 자리를 비운 사람 · 시간이 다 된 사람 */
function autoAnswer(w: W) {
  const { st } = w; const { sc } = st; const list = sc.ask ?? []; let v = list.length ? w.rnd.of(list) : '';
  if (sc.k === 'event' && sc.id === 'chest') v = (sc.pot ?? 0) >= 4 && w.rnd.chance(0.55) ? '1' : '0';
  if (sc.k === 'rival') { const npc = list.filter((s) => s !== st.turn); v = w.rnd.of(npc.length ? npc : list); }
  answer(w, v);
}
function autoRoll(w: W) {
  const { st } = w; const s = st.turn; const npc = w.info(s)?.isNpc; const bag = (st.bag[s] ?? []).filter((x) => !ITEMS[x].auto);
  if (!npc || !bag.length || !w.rnd.chance(0.45) || !w.onRoad(s)) return roll(w);
  const i = w.rnd.of(bag); const L = w.look(); const pals = w.seats.filter((x) => x !== s && w.onRoad(x));
  if (i === 'swap') return L.ahead.length ? roll(w, { i, who: L.ahead[L.ahead.length - 1] }) : roll(w);
  if (i === 'hand') return pals.length ? roll(w, { i, who: L.behind[L.behind.length - 1] ?? w.rnd.of(pals) }) : roll(w);
  if (i === 'pick') { const good = [1, 2, 3, 4, 5, 6].filter((n) => { const p = walk(w.b, st.pos[s], n, 0).path; const k = w.b.spots[p[p.length - 1] ?? 0].k; return k === 'ride' || k === 'goal' || k === 'gift'; }); return roll(w, { i, n: good.length ? w.rnd.of(good) : 6 }); }
  return roll(w, { i });
}

// ═══ 규칙 ═══
const opt = (l: [string, string][]) => l.map(([value, label]) => ({ value, label }));
const humansHere = (st: TripState, ctx: Ctx) => ctx.seats.filter((x) => st.participants.includes(x.id) && !x.isNpc && !needsProxy(x));
const DROP: (keyof TripState)[] = ['rng', 'q', 'used', 'gone', 'uid', 'games'];

export const trip: GameRules<TripState, TripAction, Partial<TripSettings>> = {
  id: 'trip', title: '온 가족 말판 여행', rulesVersion: 1, defaultSettings: DEFAULTS,
  settingsSchema: [
    { key: 'len', label: '여행 길이', help: '사람이 많으면 조금 더 걸려요', options: (['normal', 'short', 'long'] as TripLen[]).map((v) => ({ value: v, label: `${LEN[v].title} · ${LEN[v].min}` })) },
    { key: 'level', label: '놀이 난이도', help: '쉬움은 아이 · 어르신도 편해요', options: opt([['normal', '🙂 보통'], ['easy', '🌱 쉬움'], ['hard', '🔥 어려움']]) },
    hinderSwitch('끄면 남의 사진을 가져가거나 자리를 바꾸는 사건과 도구가 안 나오고, 놀이에서도 방해를 안 보내요'),
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const st: TripState = {
      game: 'trip', s: fixSettings(settings), phase: 'wait', phaseAt: ctx.now, rng: seed >>> 0, seed: (seed ^ 0x5bd1e995) >>> 0, crowd: 0, round: 0, sky: 'sun', participants: [], ti: -1, turn: '', turnNo: 0,
      step: 'wait', at: ctx.now, until: 0, sc: { k: 'wait' }, q: [], pos: {}, ph: {}, bag: {}, tk: {}, best: {}, buff: {}, cnt: {}, cheer: {}, gain: 0, lens: false, chain: 0, ev: '', used: [], played: false, dry: 0, coop: false,
      first: {}, goal: [], last: 0, g: null, sub: null, subNo: 0, games: [], plays: [], uid: {}, gone: {}, album: [], points: {}, log: [],
    };
    return start(st, ctx) ?? st;
  },

  apply(st, seat, a, ctx) {
    if (a?.type !== 'trip') {
      const rules = st.step === 'play' && st.sub ? SUBS[st.sub.game] : undefined; if (!rules) return { error: '지금은 할 수 없어요' };
      const on = subCtx(st, ctx); if (on.seats.find((x) => x.id === seat)?.role !== 'player') return { error: '이번 놀이는 구경해요' };
      const r = rules.apply(st.sub!, seat, a, on); return isError(r) ? r : { ...st, sub: r };
    }
    if (st.phase !== 'play') return { error: '여행이 끝났어요' };
    const host = ctx.host === undefined || ctx.host === seat; const mine = st.participants.includes(seat); if (!mine && !(host && (a.do === 'skip' || a.do === 'finish' || a.do === 'next'))) return { error: '다음 날부터 같이 여행해요' };
    const w = new W(st, ctx);
    switch (a.do) {
      case 'roll': if (st.step !== 'turn' || st.turn !== seat) return { error: '내 차례가 아니에요' }; roll(w, a); break;
      case 'pick': if (st.step !== 'ask' || st.sc.s !== seat) return { error: '지금은 고를 수 없어요' }; if (!st.sc.ask?.includes(String(a.v))) return { error: '없는 것이에요' }; answer(w, String(a.v)); break;
      case 'cheer': if (st.step !== 'turn' || st.turn === seat || st.cheer[seat]) return { error: '지금은 응원할 수 없어요' }; if (!((st.tk[seat] ?? 0) > 0)) return { error: '응원권을 다 썼어요' }; w.st.tk[seat] -= 1; w.st.cheer[seat] = true; break;
      case 'ok': {
        if (st.step !== 'next' || !w.st.g) { if (st.step !== 'hello') return st; w.st.cheer[seat] = true; if (humansHere(st, ctx).every((x) => w.st.cheer[x.id])) w.st.until = Math.min(st.until, ctx.now + 300); break; }
        w.st.g.ok[seat] = true; hurry(w); break;
      }
      case 'bet': if (st.step !== 'next' || !st.g?.duo.length || st.g.duo.includes(seat)) return { error: '지금은 맞힐 수 없어요' }; if (!st.g.duo.includes(String(a.v))) return { error: '없는 사람이에요' }; w.st.g!.bet[seat] = String(a.v); w.st.g!.ok[seat] = true; hurry(w); break;
      case 'next': // 카드를 일찍 넘기기: 그 차례의 사람과 방장
        if (!['card', 'day', 'tally', 'hello', 'next', 'last'].includes(st.step) || !(host || seat === st.turn) || ctx.now < st.at + SKIP_MS) return st; if (st.step === 'next' && !host) return st; if (st.step === 'card' && st.sc.k === 'event' && !host && ctx.now < st.at + REVEAL_MS + 700) return st; w.st.until = ctx.now; break;
      case 'skip': if (!host) return { error: '방장만 건너뛸 수 있어요' }; if (st.step === 'play' || st.step === 'over' || st.step === 'next') tally(w, true); else return st; break;
      case 'finish': if (!host) return { error: '방장만 끝낼 수 있어요' }; w.st.sub = null; w.st.g = null; w.st.q = [{ o: 'end' }]; run(w); break;
      default: return { error: '모르는 행동이에요' };
    }
    return w.done();
  },

  tick(st, ctx) {
    const now = ctx.now;
    if (st.phase === 'final') return null; if (st.phase === 'wait') return start(st, ctx);
    if (st.step === 'play') {
      const rules = SUBS[st.sub?.game ?? '']; if (!rules || !st.sub) { const w = new W(st, ctx); tally(w, true); return w.done(); }
      const on = subCtx(st, ctx); const phase = (st.sub as { phase?: string }).phase;
      if (phase === 'final') return { ...st, step: 'over', at: now, until: now + OVER_MS(st.sub.game) };
      if (phase === 'wait' && now - Math.max(st.at, (st.sub as { phaseAt?: number }).phaseAt ?? 0) > STUCK_MS) { const w = new W(st, ctx); tally(w, true); return w.done(); }
      const r = rules.tick(st.sub, on); return r ? { ...st, sub: r } : null;
    }
    const s = st.step === 'turn' ? st.turn : st.step === 'ask' ? st.sc.s ?? '' : '';
    // 사람이 자리를 비우면 오래 안 기다린다
    if (s && now < st.until) { const i = ctx.seats.find((x) => x.id === s); if (!i || i.role !== 'player' || (!i.isNpc && needsProxy(i))) { if (now < st.at + NPC_MS[1]) return null; } else return null; } else if (now < st.until) {
      // NPC 의 차례에는 다른 NPC 가 가끔 응원한다
      return null;
    }
    const w = new W(st, ctx);
    switch (st.step) {
      case 'turn': npcCheer(w); autoRoll(w); break;
      case 'ask': autoAnswer(w); break;
      case 'next': openPlay(w); break;
      case 'over': tally(w); break;
      case 'tally': w.st.g = null; run(w); break;
      default: run(w);
    }
    return w.done();
  },

  lazy(a, before, after) { if (!before || !after) return false; const sub = before.step === 'play' && after.step === 'play' && a?.type !== 'trip' && before.sub && after.sub ? SUBS[before.sub.game] : undefined; return !!sub?.lazy?.(a, before.sub!, after.sub!); },
  publicView(st) { const v = Object.fromEntries(Object.entries(st).filter(([k]) => !DROP.includes(k as keyof TripState))) as Record<string, unknown>; return { ...v, sub: st.sub ? SUBS[st.sub.game]?.publicView(st.sub) ?? null : null }; },
  privateView(st, seat) { return st.sub ? SUBS[st.sub.game]?.privateView(st.sub, seat) ?? null : null; },
  seen(st) { return { ...(st.sub ? SUBS[st.sub.game]?.seen?.(st.sub) ?? {} : {}), ...(st.games.length ? { fest: st.games.map(eventNo) } : {}) }; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<TripState>; const list = <T,>(v: unknown): T[] => Object.values((v ?? {}) as object) as T[]; const P = list<string>(r.participants); const sc = (r.sc ?? { k: 'wait' }) as Scene; const g = r.g as Partial<Play> | null | undefined; const sub = r.sub as BaseState | null | undefined;
    const fill = <T,>(m: Record<string, T> | undefined, none: () => T): Record<string, T> => ({ ...Object.fromEntries(P.map((s) => [s, none()])), ...(m ?? {}) });
    return {
      game: 'trip', s: fixSettings(r.s), phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, rng: r.rng ?? 1, seed: r.seed ?? 1, crowd: r.crowd ?? 0, round: r.round ?? 0, sky: r.sky && SKIES[r.sky] ? r.sky : 'sun', participants: P, ti: r.ti ?? -1, turn: r.turn ?? '', turnNo: r.turnNo ?? 0,
      step: r.step ?? 'wait', at: r.at ?? 0, until: r.until ?? 0, q: list<Op>(r.q), sc: { ...sc, ...(sc.mv ? { mv: Object.fromEntries(Object.entries(sc.mv).map(([s, p]) => [s, list<number>(p)])) } : {}), ...(sc.ask ? { ask: list<string>(sc.ask) } : {}), ...(sc.dice ? { dice: list<number>(sc.dice) } : {}) },
      pos: fill(r.pos, () => 0), ph: fill(r.ph, () => 0), tk: fill(r.tk, () => 0), best: fill(r.best, () => 0), bag: Object.fromEntries(P.map((s) => [s, list<string>(r.bag?.[s])])), buff: r.buff ?? {}, cnt: Object.fromEntries([...new Set([...P, ...Object.keys(r.cnt ?? {})])].map((s) => [s, { ...noCount(), ...(r.cnt?.[s] ?? {}) }])),
      cheer: r.cheer ?? {}, gain: r.gain ?? 0, lens: !!r.lens, chain: r.chain ?? 0, ev: r.ev ?? '', used: list(r.used), played: !!r.played, dry: r.dry ?? 0, coop: !!r.coop, first: r.first ?? {}, goal: list(r.goal), last: r.last ?? 0,
      g: g?.k ? { k: g.k, how: (g.how ?? 'all') as PlayHow, by: g.by ?? '', duo: list(g.duo), bet: g.bet ?? {}, ok: g.ok ?? {} } : null,
      sub: sub?.game && SUBS[sub.game] ? ({ ...sub, ...SUBS[sub.game].normalize(sub) } as BaseState) : null, subNo: r.subNo ?? 0, games: list(r.games), plays: list<TripState['plays'][number]>(r.plays).map((l) => ({ ...l, p: l.p ?? {} })),
      uid: r.uid ?? {}, gone: Object.fromEntries(Object.entries(r.gone ?? {}).map(([s, x]) => [s, { ...x, bag: list<string>(x.bag), cnt: { ...noCount(), ...x.cnt } }])), album: list(r.album), points: r.points ?? {}, log: list(r.log),
    };
  },
};
/** 둘이 모이면 떠난다 */
function start(st: TripState, ctx: Ctx): TripState | null {
  const live = ctx.seats.filter((x) => x.role === 'player' && !x.brb); if (live.length < 2) return null;
  const w = new W({ ...st, crowd: Math.min(MAX_SEATS, live.length) }, ctx); syncSeats(w); w.st.participants = w.rnd.shuffle(w.seats); w.st.phase = 'play'; w.st.phaseAt = ctx.now; w.st.q = [{ o: 'day' }]; w.scene('hello', w.seats.every((s) => w.auto(s)) ? 1_500 : HELLO_MS, { k: 'hello' }); return w.done();
}
/** 모두 준비했으면 얼른 */
function hurry(w: W) { const { st } = w; const g = st.g!; if (humansHere(st, w.ctx).every((x) => g.ok[x.id])) st.until = Math.min(st.until, w.now + GO_MS); }
/** NPC 도 가끔 응원권을 쓴다 */
function npcCheer(w: W) { const { st } = w; for (const s of w.seats) if (s !== st.turn && w.info(s)?.isNpc && (st.tk[s] ?? 0) > 0 && !st.cheer[s] && w.rnd.chance(0.1)) { st.tk[s] -= 1; st.cheer[s] = true; } }

/** 여행을 떠난 뒤에 온 사람은 부탁하지 않아도 다음 날 아침부터 같이 간다 (심판이 지도 화면일 때 앉힌다). 처음부터 구경하던 사람은 그대로 */
export function lateTrip(st: Pick<TripState, 'phase' | 'step' | 'phaseAt'>, players: Record<string, { role: string; isNpc?: boolean; joinedAt?: number }>, approval?: boolean): string[] {
  if (approval || st.phase !== 'play' || ['play', 'over', 'next'].includes(st.step)) return []; const all = Object.entries(players); const room = MAX_SEATS - all.filter(([, p]) => p.role === 'player').length;
  return all.filter(([, p]) => !p.isNpc && p.role === 'spectator' && (p.joinedAt ?? 0) > st.phaseAt).map(([s]) => s).slice(0, Math.max(0, room));
}

// ═══ 화면과 같이 쓰는 셈 ═══
/** 놀이 중이면 그 놀이의 화면 상태 (방 화면이 그 게임인 것처럼 그린다). session 은 놀이마다 다르게 */
export function innerOf(view: unknown, priv: unknown, seat: string | null, session: number): (BaseState & { session: number }) | null {
  const v = view as Partial<TripState> | null; if (v?.game !== 'trip' || (v.step !== 'play' && v.step !== 'over') || !v.sub) return null; const rules = SUBS[v.sub.game];
  const inner = { ...v.sub, session: session * 1000 + (v.subNo ?? 0) } as BaseState & { session: number }; return seat && rules?.withMine ? { ...(rules.withMine(inner, priv, seat) as BaseState), session: inner.session } : inner;
}
/** 사진이 많은 차례. 같으면 나란히 */
export function ranks(ph: Record<string, number>, seats: string[]): { seat: string; n: number; place: number }[] { const l = seats.map((seat) => ({ seat, n: ph[seat] ?? 0 })).sort((a, b) => b.n - a.n); return l.map((x) => ({ ...x, place: 1 + l.filter((o) => o.n > x.n).length })); }
