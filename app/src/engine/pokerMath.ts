// 포커 셈 (세븐 포커): 족보 판정 · 비교 · 이길 확률 어림 · NPC 판단. 순수 함수만.
// 카드 번호는 engine/cards.ts (0~51). 숫자 값은 2 … 10, J = 11, Q = 12, K = 13, A = 14.
import { type Card, rankOf, suitOf, FULL_52 } from './cards';
import { rngInt } from './rng';
import type { NpcLevel } from './types';

export interface HandOpts {
  /** 백스트레이트(A-2-3-4-5)를 마운틴(10-J-Q-K-A) 다음으로 높게 (한국식). 끄면 가장 낮은 스트레이트 */
  backHigh: boolean;
  /** 같은 족보 · 같은 숫자면 무늬로 가린다 (♠ > ◆ > ♥ > ♣) */
  suitTie: boolean;
}
export const POKER_OPTS: HandOpts = { backHigh: true, suitTie: false };

export const CAT_NAME = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];

export interface HandValue {
  cat: number;
  /** 같은 족보끼리 비교할 숫자 (앞에서부터) */
  key: number[];
  /** 족보를 만든 카드 (최대 5장) */
  best: Card[];
  name: string;
}

export const valueOf = (c: Card) => (rankOf(c) === 0 ? 14 : rankOf(c) + 1);
const VNAME: Record<number, string> = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
const vname = (v: number) => VNAME[v] ?? String(v);
/** 무늬 순서 (♠ 3 > ◆ 2 > ♥ 1 > ♣ 0). cards.ts 의 무늬 번호 0 ♠ · 1 ♥ · 2 ♦ · 3 ♣ */
const SUIT_ORDER = [3, 1, 2, 0];
const suitKey = (c: Card) => SUIT_ORDER[suitOf(c)];

/** 이어진 다섯 장 찾기: 가장 높은 것. 값 목록 → 꼭대기 값 (없으면 0). 백스트레이트는 5 */
function straightTop(vals: Set<number>): number {
  for (let top = 14; top >= 6; top--) {
    let ok = true;
    for (let k = 0; k < 5; k++) if (!vals.has(top - k)) { ok = false; break; }
    if (ok) return top;
  }
  if (vals.has(14) && vals.has(2) && vals.has(3) && vals.has(4) && vals.has(5)) return 5;
  return 0;
}

/** 스트레이트 꼭대기를 비교 값으로 (백스트레이트를 높게 칠 때 13.5) */
const straightKey = (top: number, o: HandOpts) => (top === 5 && o.backHigh ? 13.5 : top);

function pickStraight(cards: Card[], top: number): Card[] {
  const want = top === 5 ? [14, 2, 3, 4, 5] : [top, top - 1, top - 2, top - 3, top - 4];
  const out: Card[] = [];
  for (const v of want) {
    const c = cards.filter((x) => valueOf(x) === v).sort((a, b) => suitKey(b) - suitKey(a))[0];
    if (c !== undefined) out.push(c);
  }
  return out;
}

/** 족보 (1~7장. 다섯 장이 안 되면 페어 · 트리플 · 하이카드만) */
export function evalHand(cards: Card[], o: HandOpts = POKER_OPTS): HandValue {
  const bySuit: Card[][] = [[], [], [], []];
  for (const c of cards) bySuit[suitOf(c)].push(c);
  // 스트레이트 플러시 · 플러시
  for (const s of bySuit) {
    if (s.length < 5) continue;
    const top = straightTop(new Set(s.map(valueOf)));
    if (top) {
      const best = pickStraight(s, top);
      const name = top === 14 ? '로열 스트레이트 플러시' : top === 5 ? '백스트레이트 플러시' : '스트레이트 플러시';
      return { cat: 8, key: [straightKey(top, o), ...(o.suitTie ? [suitKey(s[0])] : [])], best, name };
    }
  }
  const flushSuit = bySuit.find((s) => s.length >= 5);
  const counts = new Map<number, Card[]>();
  for (const c of cards) {
    const v = valueOf(c);
    counts.set(v, [...(counts.get(v) ?? []), c]);
  }
  const groups = [...counts.entries()].map(([v, cs]) => ({ v, cs: cs.sort((a, b) => suitKey(b) - suitKey(a)) }))
    .sort((a, b) => b.cs.length - a.cs.length || b.v - a.v);
  const kick = (skip: Set<number>, n: number) => [...cards].filter((c) => !skip.has(valueOf(c)))
    .sort((a, b) => valueOf(b) - valueOf(a) || suitKey(b) - suitKey(a)).slice(0, n);
  const tieSuit = (c: Card | undefined) => (o.suitTie && c !== undefined ? [suitKey(c)] : []);
  // 포카드
  if (groups[0]?.cs.length === 4) {
    const k = kick(new Set([groups[0].v]), 1);
    return { cat: 7, key: [groups[0].v, ...k.map(valueOf)], best: [...groups[0].cs, ...k], name: `${vname(groups[0].v)} 포카드` };
  }
  // 풀하우스
  if (groups[0]?.cs.length === 3 && groups.length > 1 && groups[1].cs.length >= 2) {
    const pair = groups.slice(1).filter((g) => g.cs.length >= 2).sort((a, b) => b.v - a.v)[0];
    return { cat: 6, key: [groups[0].v, pair.v], best: [...groups[0].cs, ...pair.cs.slice(0, 2)], name: `${vname(groups[0].v)} 풀하우스` };
  }
  if (flushSuit) {
    const best = [...flushSuit].sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 5);
    return { cat: 5, key: [...best.map(valueOf), ...tieSuit(best[0])], best, name: `${vname(valueOf(best[0]))} 플러시` };
  }
  const top = straightTop(new Set(cards.map(valueOf)));
  if (top) {
    const best = pickStraight(cards, top);
    const name = top === 14 ? '마운틴' : top === 5 ? '백스트레이트' : `${vname(top)} 스트레이트`;
    return { cat: 4, key: [straightKey(top, o), ...tieSuit(best[0])], best, name };
  }
  if (groups[0]?.cs.length === 3) {
    const k = kick(new Set([groups[0].v]), 2);
    return { cat: 3, key: [groups[0].v, ...k.map(valueOf)], best: [...groups[0].cs, ...k], name: `${vname(groups[0].v)} 트리플` };
  }
  if (groups[0]?.cs.length === 2 && groups[1]?.cs.length === 2) {
    const [hi, lo] = groups.filter((g) => g.cs.length === 2).slice(0, 2);
    const k = kick(new Set([hi.v, lo.v]), 1);
    return {
      cat: 2, key: [hi.v, lo.v, ...k.map(valueOf), ...tieSuit(hi.cs[0])], best: [...hi.cs, ...lo.cs, ...k],
      name: `${vname(hi.v)} · ${vname(lo.v)} 투 페어`,
    };
  }
  if (groups[0]?.cs.length === 2) {
    const k = kick(new Set([groups[0].v]), 3);
    return { cat: 1, key: [groups[0].v, ...k.map(valueOf), ...tieSuit(groups[0].cs[0])], best: [...groups[0].cs, ...k], name: `${vname(groups[0].v)} 원 페어` };
  }
  const k = kick(new Set(), 5);
  return { cat: 0, key: [...k.map(valueOf), ...tieSuit(k[0])], best: k, name: k.length ? `${vname(valueOf(k[0]))} 하이` : '없음' };
}

/** a 가 크면 양수, 같으면 0 */
export function compareHands(a: HandValue, b: HandValue): number {
  if (a.cat !== b.cat) return a.cat - b.cat;
  for (let i = 0; i < Math.max(a.key.length, b.key.length); i++) {
    const d = (a.key[i] ?? 0) - (b.key[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

// ── 이길 확률 어림 (몬테카를로) ──

/** 빠른 무작위 (시드로 시작, 같은 시드면 같은 결과) */
function fastRand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export interface EquityInput {
  /** 내 카드 (숨긴 것 + 공개한 것) */
  mine: Card[];
  /** 아직 판에 남은 상대마다 공개된 카드 */
  opens: Card[][];
  /** 내가 아는 다른 카드 (내가 버린 카드 등) */
  dead: Card[];
  /** 한 사람이 끝에 가질 장수 (7) */
  total: number;
}

/** sims 번 남은 카드를 뽑아 보고 내가 이기는 비율 (비기면 나눠서) */
export function equity(inp: EquityInput, sims: number, seed: number, o: HandOpts = POKER_OPTS): number {
  if (inp.opens.length === 0) return 1;
  const known = new Set<Card>([...inp.mine, ...inp.dead, ...inp.opens.flat()]);
  const pool = FULL_52.filter((c) => !known.has(c));
  const rand = fastRand(seed);
  let win = 0;
  for (let t = 0; t < sims; t++) {
    const p = [...pool];
    let i = 0;
    const draw = () => {
      const j = i + Math.floor(rand() * (p.length - i));
      const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
      return p[i++];
    };
    const me = [...inp.mine];
    while (me.length < inp.total) me.push(draw());
    const mv = evalHand(me, o);
    let best = 1;
    let ties = 1;
    for (const op of inp.opens) {
      const h = [...op];
      while (h.length < inp.total) h.push(draw());
      const d = compareHands(mv, evalHand(h, o));
      if (d < 0) { best = 0; break; }
      if (d === 0) ties++;
    }
    if (best) win += 1 / ties;
  }
  return win / sims;
}

export interface BoardEquityInput {
  /** 내 카드 2장 */
  hole: Card[];
  /** 가운데 카드 (0 · 3 · 4 · 5장, 모두 같이 쓴다) */
  board: Card[];
  /** 아직 판에 남은 상대 수 */
  opps: number;
}

/** 텍사스 홀덤: 가운데를 5장까지 한 번 채우고, 상대마다 2장씩 뽑아 보며 내가 이기는 비율 (비기면 나눠서) */
export function boardEquity(inp: BoardEquityInput, sims: number, seed: number, o: HandOpts = POKER_OPTS): number {
  if (inp.opps <= 0) return 1;
  const known = new Set<Card>([...inp.hole, ...inp.board]);
  const pool = FULL_52.filter((c) => !known.has(c));
  const rand = fastRand(seed);
  let win = 0;
  for (let t = 0; t < sims; t++) {
    const p = [...pool];
    let i = 0;
    const draw = () => {
      const j = i + Math.floor(rand() * (p.length - i));
      const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
      return p[i++];
    };
    const board = [...inp.board];
    while (board.length < 5) board.push(draw());
    const mv = evalHand([...inp.hole, ...board], o);
    let best = 1;
    let ties = 1;
    for (let k = 0; k < inp.opps; k++) {
      const d = compareHands(mv, evalHand([draw(), draw(), ...board], o));
      if (d < 0) { best = 0; break; }
      if (d === 0) ties++;
    }
    if (best) win += 1 / ties;
  }
  return win / sims;
}

// ── NPC ──
export type BetKind = 'check' | 'bbing' | 'call' | 'ddadang' | 'half' | 'die';

export interface BetView {
  equity: number;
  /** 지금 콜하려면 낼 돈 */
  toCall: number;
  pot: number;
  /** 이번 바퀴에 아직 올릴 수 있나 */
  canRaise: boolean;
  /** 아직 아무도 안 걸었나 (체크 · 삥) */
  open: boolean;
  /** 내 지금 족보 (공개 + 숨긴 카드) */
  cat: number;
  /** 마지막 바퀴인가 */
  last: boolean;
}

/** 베팅 고르기. 쉬움은 족보만 보고, 보통 · 어려움은 이길 확률과 판돈 비율을 본다 */
export function npcBet(v: BetView, level: NpcLevel, rng0: number): { kind: BetKind; rng: number } {
  const r = rngInt(rng0, 0, 99);
  const p = r.value;
  const rng = r.state;
  const free = v.toCall === 0;
  const pass = (): BetKind => (free ? 'check' : 'die');
  if (level === 'easy') {
    if (v.cat >= 2 && v.canRaise && p < 40) return { kind: v.open ? 'bbing' : 'ddadang', rng };
    if (v.cat >= 1 || p < 55) return { kind: free ? 'check' : 'call', rng };
    return { kind: pass(), rng };
  }
  const odds = v.toCall / (v.pot + v.toCall || 1);
  const strong = level === 'hard' ? 0.62 : 0.68;
  const good = level === 'hard' ? 0.42 : 0.5;
  if (v.equity >= strong && v.canRaise) return { kind: level === 'hard' && v.equity >= 0.75 ? 'half' : v.open ? 'bbing' : 'ddadang', rng };
  if (v.equity >= good && v.canRaise && v.open && !v.last) return { kind: 'bbing', rng };
  // 어려움은 가끔 허세 (마지막 바퀴 전, 판돈이 작을 때)
  if (level === 'hard' && v.canRaise && !v.last && p < 7 && v.toCall <= v.pot / 4) return { kind: v.open ? 'bbing' : 'ddadang', rng };
  if (free) return { kind: 'check', rng };
  const margin = level === 'hard' ? 0 : 0.05;
  return { kind: v.equity >= odds + margin ? 'call' : 'die', rng };
}

/** 처음 4장에서 버릴 카드 · 보일 카드 고르기 (남는 3장이 좋게, 보이는 카드는 덜 알려 주게) */
export function npcPick(cards: Card[], level: NpcLevel, rng0: number, o: HandOpts = POKER_OPTS): { discard: Card; open: Card; rng: number } {
  let rng = rng0;
  const rnd = (n: number) => { const r = rngInt(rng, 0, n - 1); rng = r.state; return r.value; };
  if (level === 'easy') {
    const d = cards[rnd(cards.length)];
    const rest = cards.filter((c) => c !== d);
    return { discard: d, open: rest[rnd(rest.length)], rng };
  }
  const score3 = (h: Card[]) => {
    const v = evalHand(h, o);
    let s = v.cat * 100 + (v.key[0] ?? 0);
    const suits = new Set(h.map(suitOf)).size;
    if (suits === 1) s += 40;
    const vals = h.map(valueOf).sort((a, b) => a - b);
    if (vals[2] - vals[0] <= 4 && new Set(vals).size === 3) s += 30;
    return s;
  };
  let bestD = cards[0];
  let best = -1;
  for (const d of cards) {
    const s = score3(cards.filter((c) => c !== d));
    if (s > best) { best = s; bestD = d; }
  }
  const rest = cards.filter((c) => c !== bestD);
  // 보일 카드: 페어를 이루는 카드는 숨기고, 가장 덜 중요한 카드
  const pairVals = new Set(rest.map(valueOf).filter((v, i, a) => a.indexOf(v) !== i));
  const cand = rest.filter((c) => !pairVals.has(valueOf(c)));
  const pool = cand.length ? cand : rest;
  const open = level === 'hard'
    ? [...pool].sort((a, b) => valueOf(a) - valueOf(b))[0]
    : pool[rnd(pool.length)];
  return { discard: bestD, open, rng };
}

/** 단계별 확률 뽑는 횟수 */
export const SIMS: Record<NpcLevel, number> = { easy: 0, normal: 120, hard: 300 };
