// 게임 중 연출 (오빠 요청 2026-12-22): 앞 화면과 지금 화면을 견줘서 「방금 무슨 일이 있었나」를 뽑는다.
// 순수 코드. **모두에게 보이는 공개 화면(publicView)만 받는다** → 숨은 카드 · 거짓말 · NPC 손이 연출로 새지 않는다.
// 그림은 ui/Moments.tsx, 소리는 sound/playSound.ts. 규칙 · 시간은 건드리지 않고 읽기만 한다.
import { handValue } from './blackjackMath';
import { isJoker, rankOf, suitOf, SUIT_LABEL, type Card } from './cards';
import { REVEAL_STEP_MS } from './chuiniu';
import type { BaseState, Chips, LogEntry } from './types';
import { R as SEOTDA_RANK, SPECIAL_NAME, type Special } from './seotdaMath';
import { openMs } from './jjirit';
import { STEP_MS, THROW_MS } from './yut';

// ═══ 순간의 종류 ═══

/** 가벼운 동작 1 (짧고 작게) · 눈에 띄는 일 2 · 외침 3 (판 전체를 가로지르는 큰 글자). 잭팟은 늘 이보다 크다 */
export type Loud = 1 | 2 | 3;
export type Cue =
  | 'shuffle' | 'deal' | 'draw' | 'place' | 'flip' | 'fold' | 'pair' | 'sweep' | 'aim'
  | 'chips' | 'push' | 'knock' | 'coin'
  | 'roll' | 'shake' | 'bid' | 'open' | 'spin'
  | 'sticks' | 'hop'
  | 'strike' | 'block' | 'bust' | 'out' | 'last' | 'good' | 'tension' | 'shout';
export type ShoutKind =
  | 'kai' | 'pi' | 'fanpi' | 'onecard' | 'catch' | 'joker' | 'liar' | 'hula' | 'thanks' | 'stop' | 'rev'
  | 'blackjack' | 'bust' | 'allin' | 'yacht' | 'tie' | 'boom' | 'yut' | 'mo' | 'bingo' | 'go';

/** 화면의 자리: 사람 자리는 @자리id, 판의 카드 한 칸은 #카드 번호 */
export type Spot = `@${string}` | `#${number}` | 'deck' | 'pile' | 'pot' | 'mid' | 'dealer';

export interface Moment {
  cue: Cue;
  loud: Loud;
  /** 바뀐 화면이 온 뒤 몇 ms 에 시작하나 */
  at: number;
  /** 한 사람 (소리를 낼 폰 · 얼굴) */
  seat?: string;
  from?: Spot;
  to?: Spot;
  /** 여러 사람에게 한꺼번에 (나눠 주기 · 판돈 내기) */
  seats?: string[];
  /** 카드 · 칩 · 개수 */
  n?: number;
  /** 앞면이 모두에게 보이는 카드만 */
  cards?: Card[];
  dice?: number[];
  /** 굴리지 않고 남겨 둔 주사위 */
  held?: boolean[];
  /** 자리 옆에 뜨는 짧은 말 */
  tag?: string;
  /** 외침 */
  shout?: ShoutKind;
  word?: string;
  sub?: string;
  /** 길이가 있는 것 (두구두구) */
  ms?: number;
}

/** 새 판을 이보다 늦게 봤으면 섞기 · 나누기를 틀지 않는다 */
export const START_FRESH_MS = 2500;
/** 한 번에 이보다 많이 바뀌었으면 (오래 못 본 화면) 큰 것만 */
export const MOMENT_MAX = 8;
/** 주사위가 굴러서 멈추는 시간 */
export const ROLL_MS = 760;
/** 구르는 동안 바닥에 튀는 때 (0~1). 그림과 소리가 같이 쓴다 */
export const BOUNCES = [0.42, 0.68, 0.86, 1];
/** 가려 둔 주사위를 함께 열기 전에 두구두구 하는 시간 */
export const OPEN_MS = 520;
/** 외침이 떠 있는 시간 */
export const SHOUT_MS = 1100;

export const SHOUT_WORD: Record<ShoutKind, string> = {
  kai: '카이!', pi: '피!', fanpi: '판피!', onecard: '원카드!', catch: '잡았다!', joker: '조커 공격!', liar: '거짓말!',
  hula: '훌라!', thanks: '땡큐!', stop: '스톱!', rev: '혁명!', blackjack: '블랙잭!', bust: '파산!', allin: '올인!', yacht: '요트!', tie: '동점!', boom: '꽝!', yut: '윷!', mo: '모!', bingo: '빙고!', go: '고!',
};

// ═══ 읽기 ═══

interface Raw extends BaseState {
  session?: number;
  round?: number;
  phase: string;
  phaseAt: number;
  participants?: string[];
  s?: Record<string, unknown>;
  [k: string]: unknown;
}
const obj = <T>(v: unknown) => (v ?? {}) as Record<string, T>;
const arr = <T>(v: unknown) => (v ?? []) as T[];
const seatsOf = (st: Raw) => arr<string>(st.participants);
const at = (x: string): Spot => `@${x}`;
const shout = (kind: ShoutKind, seat: string | undefined, when = 0, more: Partial<Moment> = {}): Moment =>
  ({ cue: 'shout', loud: 3, at: when, shout: kind, word: SHOUT_WORD[kind], ...(seat ? { seat } : {}), ...more });

/** 앞 화면 뒤로 새로 생긴 기록 줄 */
function newLogs(a: Raw, b: Raw): LogEntry[] {
  const old = new Set(arr<LogEntry>(a.log).map((e) => JSON.stringify([e.at, e.kind, e.seats ?? [], e.n ?? 0])));
  return arr<LogEntry>(b.log).filter((e) => !old.has(JSON.stringify([e.at, e.kind, e.seats ?? [], e.n ?? 0])));
}
/** 자리마다 손패 장수가 얼마나 바뀌었나 */
function countDiff(a: Raw, b: Raw): Record<string, number> {
  const p = obj<number>(a.counts); const n = obj<number>(b.counts);
  return Object.fromEntries(seatsOf(b).map((x) => [x, (n[x] ?? 0) - (p[x] ?? 0)]));
}
const added = (a: unknown, b: unknown) => { const o = arr<string>(a); return arr<string>(b).filter((x) => !o.includes(x)); };
/** 가진 배틀칩을 다 걸었나 */
const broke = (a: Raw, b: Raw, x: string) => (obj<Chips>(a.bank)[x]?.n ?? 0) > 0 && (obj<Chips>(b.bank)[x]?.n ?? 1) === 0;

// ═══ 새 판 ═══

const CARD_GAMES = new Set(['onecard', 'thief', 'liar', 'hula', 'sevenpoker', 'holdem', 'indian', 'tycoon', 'sevens', 'seotda', 'gostop']);

function roundStart(st: Raw): Moment[] {
  const P = seatsOf(st);
  if (CARD_GAMES.has(st.game)) {
    const n = Math.max(1, ...P.map((x) => obj<number>(st.counts)[x] ?? 0), st.game === 'holdem' ? 2 : 0);
    const out: Moment[] = [
      { cue: 'shuffle', loud: 2, at: 0, to: 'mid' },
      { cue: 'deal', loud: 1, at: 520, from: 'mid', seats: P, n: Math.min(n, 7) },
    ];
    const paid = P.filter((x) => (obj<number>(st.bets)[x] ?? 0) + (obj<number>(st.inPot)[x] ?? 0) > 0);
    const ante = paid.length > 0 ? paid : (st.game === 'indian' || st.game === 'sevenpoker' || st.game === 'seotda') && Number(st.pot ?? 0) > 0 ? P : [];
    if (ante.length > 0) out.push({ cue: 'chips', loud: 1, at: 1000, seats: ante, to: 'pot', n: 1 });
    return out;
  }
  if (st.game === 'chuiniu') return [{ cue: 'shake', loud: 2, at: 0, seats: P }];
  if (st.game === 'dice') {
    if (st.s?.mode === 'target' && arr<number>(st.shared).length > 0) return [{ cue: 'roll', loud: 2, at: 0, to: 'mid', dice: arr<number>(st.shared) }];
    return st.op || st.dir || st.question ? [{ cue: 'spin', loud: 1, at: 0, to: 'mid' }] : [];
  }
  if (st.game === 'liarfind') return [{ cue: 'flip', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'jjirit') return [{ cue: 'spin', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'chosung') return [{ cue: 'spin', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'bodytalk') return [{ cue: 'spin', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'bingo') return [{ cue: 'shuffle', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'mafia') return [{ cue: 'flip', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'mywords') return [{ cue: 'spin', loud: 1, at: 0, to: 'mid' }];
  if (st.game === 'relay') return [{ cue: 'flip', loud: 1, at: 0, to: 'mid' }];
  return [];
}

// ═══ 게임마다 ═══

type Diff = (a: Raw, b: Raw, nowA: number, nowB: number) => Moment[];

/** 홀덤 · 세븐 포커 · 인디언 포커가 같이 쓰는 걸기 */
function bets(a: Raw, b: Raw): Moment[] {
  type Last = { seat: string; kind: string; amount: number; at: number } | null;
  const l = b.last as Last; const p = a.last as Last;
  if (!l || (p && p.at === l.at && p.seat === l.seat)) return [];
  const base = { at: 0, seat: l.seat, from: at(l.seat) } as const;
  if (l.kind === 'check') return [{ ...base, cue: 'knock', loud: 1 }];
  if (l.kind === 'fold' || l.kind === 'die') return [{ ...base, cue: 'fold', loud: 1, to: 'mid' }];
  const up: Record<string, string> = { raise: '레이즈!', ddadang: '따당!', half: '하프!', pot: '팟!' };
  const n = Math.max(1, Math.min(12, Math.ceil(l.amount / 25)));
  const move: Moment = up[l.kind]
    ? { ...base, cue: 'push', loud: 2, to: 'pot', n: Math.max(4, n), tag: up[l.kind] }
    : { ...base, cue: 'chips', loud: 1, to: 'pot', n };
  if (l.amount > 0 && broke(a, b, l.seat)) return [{ ...move, tag: undefined }, shout('allin', l.seat, 160)];
  return [move];
}
/** 끝까지 남은 사람이 둘 이상이면 마지막에 카드를 연다 */
const showdown = (a: Raw, b: Raw) => a.phase !== 'result' && b.phase === 'result' && seatsOf(b).filter((x) => !obj<boolean>(b.folded)[x]).length > 1;

/** 두구두구 → 가려 둔 주사위를 모두 한꺼번에 연다. 다 열린 때를 돌려준다 */
function openCups(out: Moment[], seats: string[]): number {
  // 마지막 사람이 막 굴렸으면 그 주사위가 멈춘 다음에
  const t = out.some((m) => m.cue === 'roll') ? ROLL_MS : OPEN_MS;
  out.push({ cue: 'tension', loud: 1, at: 0, ms: t - 60 }, { cue: 'open', loud: 2, at: t, seats, n: 5 });
  return t + 380;
}

const DIFF: Record<string, Diff> = {
  dice(a, b) {
    const out: Moment[] = [];
    if (b.s?.mode === 'greed') {
      const n = arr<number>(b.gRolls).length;
      if (n > arr<number>(a.gRolls).length) {
        const v = arr<number>(b.gRolls)[n - 1];
        out.push({ cue: 'roll', loud: 2, at: 0, to: 'mid', dice: [v] });
        if (v === Number(b.s.bad ?? 1)) out.push(shout('boom', undefined, ROLL_MS - 60, { sub: '안 멈춘 사람은 0점' }));
      }
      const pa = obj<{ out?: string }>(a.players); const pb = obj<{ out?: string }>(b.players);
      for (const x of seatsOf(b)) if (pb[x]?.out === 'stop' && pa[x]?.out !== 'stop') out.push({ cue: 'coin', loud: 1, at: 0, seat: x, tag: '저금!' });
      return out;
    }
    const pa = obj<{ dice?: number[]; rolled?: boolean }>(a.players); const pb = obj<{ dice?: number[]; rolled?: boolean }>(b.players);
    const cups: string[] = [];
    for (const x of seatsOf(b)) {
      const d = arr<number>(pb[x]?.dice); const o = arr<number>(pa[x]?.dice);
      // 남의 주사위는 굴릴 때 컵만 흔들고, 모두 끝나면 한꺼번에 연다
      if (d.length === 0 && pb[x]?.rolled && !pa[x]?.rolled) out.push({ cue: 'shake', loud: 1, at: 0, seats: [x] });
      else if (d.length > 0 && o.length === 0 && pa[x]?.rolled && b.phase !== 'play') cups.push(x);
      else if (d.length > 0 && d.join() !== o.join()) out.push({ cue: 'roll', loud: 2, at: 0, seat: x, to: at(x), dice: d, ...(o.length ? { held: d.map((v, i) => v === o[i]) } : {}) });
    }
    if (arr<number>(b.shared).length > 0 && arr<number>(a.shared).join() !== arr<number>(b.shared).join()) out.push({ cue: 'roll', loud: 2, at: 0, to: 'mid', dice: arr<number>(b.shared) });
    const wait = cups.length ? openCups(out, cups) : 0;
    // 동점: 다시 굴린다
    const ta = obj<number[]>(a.tieRolls); const tb = obj<number[]>(b.tieRolls);
    if (b.phase === 'tiebreak' && (a.phase !== 'tiebreak' || a.tieTries !== b.tieTries)) out.push(shout('tie', undefined, wait || (out.length ? ROLL_MS : 0), { sub: '한 번 더 굴려요' }));
    for (const x of Object.keys(tb)) if (arr(tb[x]).length > 0 && arr(ta[x]).join() !== arr(tb[x]).join()) out.push({ cue: 'roll', loud: 2, at: 0, seat: x, to: at(x), dice: tb[x] });
    return out;
  },

  yacht(a, b) {
    const out: Moment[] = [];
    type P = { dice?: number[]; held?: boolean[]; rolls?: number; done?: boolean; rolled?: boolean };
    const pa = obj<P>(a.players); const pb = obj<P>(b.players);
    for (const x of seatsOf(b)) {
      const n = pb[x]; const o = pa[x];
      if (n?.dice?.length && (n.rolls ?? 0) > 0 && ((n.rolls ?? 0) !== (o?.rolls ?? 0) || a.turn !== b.turn)) {
        out.push({ cue: 'roll', loud: 2, at: 0, seat: x, to: at(x), dice: n.dice, ...((n.rolls ?? 0) > 1 ? { held: n.held } : {}) });
      } else if (n?.done && !o?.done && a.turn === b.turn) out.push({ cue: 'coin', loud: 1, at: 0, seat: x });
      else if (n?.rolled && !o?.rolled && a.turn === b.turn && !n.dice?.length) out.push({ cue: 'shake', loud: 1, at: 0, seats: [x] });
    }
    // 모두 골랐으면 지난 차례에 낸 것을 함께 연다
    const wait = a.turn !== b.turn ? openCups(out, seatsOf(b)) : 0;
    for (const e of newLogs(a, b)) if (e.kind === 'yyacht') out.push(shout('yacht', e.seats?.[0], wait, { sub: '다섯 개가 모두 같아요' }));
    return out;
  },
  practice(a, b) {
    const out: Moment[] = [];
    const pa = obj<boolean>(a.rolled); const pb = obj<boolean>(b.rolled);
    const mine = obj<number[]>(a.rolls);
    if (b.phase === 'result' && a.phase === 'roll') openCups(out, seatsOf(b).filter((x) => !mine[x]));
    else for (const x of seatsOf(b)) if (pb[x] && !pa[x]) out.push({ cue: 'shake', loud: 1, at: 0, seats: [x] });
    return out;
  },

  chuiniu(a, b, nowA, nowB) {
    const out: Moment[] = [];
    type Bid = { seat: string; count: number };
    const bids = arr<Bid>(b.bids);
    if (bids.length > arr(a.bids).length) { const l = bids[bids.length - 1]; out.push({ cue: 'bid', loud: 1, at: 0, seat: l.seat, n: Math.round((10 * l.count) / Math.max(1, Number(b.maxCount ?? 10))) }); }
    if (a.phase === 'play' && b.phase === 'pi') out.push(shout('pi', String(b.caller), 0, { sub: '벌칙 두 배!' }));
    if (a.phase !== 'reveal' && b.phase === 'reveal') {
      if (a.phase === 'pi') { if (Number(b.mult) >= 4) out.push(shout('fanpi', String(b.bidder), 0, { sub: '벌칙 네 배!' })); }
      else out.push(shout('kai', String(b.caller), 0, { sub: '거짓말이지?' }));
    }
    // 컵을 한 사람씩 연다 (900ms 마다)
    const P = seatsOf(b);
    const step = (st: Raw, now: number) => (st.phase === 'reveal' ? Math.min(P.length, Math.floor((now - st.phaseAt) / REVEAL_STEP_MS) + 1) : st.phase === 'result' || st.phase === 'final' ? P.length : 0);
    const from = step(a, nowA); const to = step(b, nowB);
    for (let i = from; i < to; i++) out.push({ cue: 'open', loud: 2, at: i === 0 ? 420 : (i - from) * 160, seat: P[i], n: i });
    if (from === 0 && to > 0 && P.length > 1 && b.phase === 'reveal') out.push({ cue: 'tension', loud: 1, at: 700, ms: Math.max(400, (P.length - 1) * REVEAL_STEP_MS - 700) });
    return out;
  },

  blackjack(a, b) {
    const out: Moment[] = [];
    type H = { cards?: Card[]; doubled?: boolean; surrender?: boolean; fromSplit?: boolean };
    type P = { bet?: number; hands?: H[] };
    const pa = obj<P>(a.players); const pb = obj<P>(b.players);
    const P = seatsOf(b);
    const size = (p?: P) => arr<H>(p?.hands).reduce((n, h) => n + arr(h.cards).length, 0);
    const total = (h?: H) => handValue(arr<Card>(h?.cards)).total;
    if (newLogs(a, b).some((e) => e.kind === 'shuffle')) out.push({ cue: 'shuffle', loud: 2, at: 0, to: 'mid' });
    const bet = P.filter((x) => (pb[x]?.bet ?? 0) > 0 && !(pa[x]?.bet ?? 0));
    for (const x of bet) out.push({ cue: 'chips', loud: 1, at: 0, seat: x, from: at(x), to: 'dealer', n: Math.max(1, Math.min(8, Math.ceil((pb[x].bet ?? 0) / 25))) });
    if (P.every((x) => size(pa[x]) === 0) && P.some((x) => size(pb[x]) > 0)) {
      out.push({ cue: 'deal', loud: 1, at: 150, from: 'mid', seats: P.filter((x) => size(pb[x]) > 0), n: 2 });
      const bj = P.filter((x) => arr<H>(pb[x]?.hands).some((h) => !h.fromSplit && arr(h.cards).length === 2 && total(h) === 21));
      if (bj.length > 0) out.push(shout('blackjack', bj[0], 800));
    } else {
      for (const x of P) {
        const na = arr<H>(pa[x]?.hands); const nb = arr<H>(pb[x]?.hands);
        if (nb.length > na.length && na.length > 0) out.push({ cue: 'push', loud: 2, at: 0, seat: x, from: at(x), to: 'dealer', n: 5, tag: '스플릿!' });
        else if (nb.some((h, i) => h.doubled && !na[i]?.doubled)) out.push({ cue: 'push', loud: 2, at: 0, seat: x, from: at(x), to: 'dealer', n: 6, tag: '더블!' });
        if (size(pb[x]) > size(pa[x])) out.push({ cue: 'draw', loud: 1, at: 0, seat: x, from: 'mid', to: at(x), n: Math.min(3, size(pb[x]) - size(pa[x])) });
        if (nb.some((h, i) => total(h) > 21 && !(total(na[i]) > 21))) out.push({ cue: 'bust', loud: 2, at: 260, seat: x, to: at(x), tag: '버스트!' });
        if (nb.some((h, i) => h.surrender && !na[i]?.surrender)) out.push({ cue: 'fold', loud: 1, at: 0, seat: x, from: at(x), to: 'mid' });
      }
    }
    const da = arr<Card>(a.dealer); const db = arr<Card>(b.dealer);
    if (b.holeShown && !a.holeShown) out.push({ cue: 'flip', loud: 2, at: 0, to: 'dealer', n: 1 });
    else if (b.holeShown && db.length > da.length) out.push({ cue: 'draw', loud: 1, at: 0, from: 'mid', to: 'dealer', n: 1 });
    if (b.holeShown && handValue(db).total > 21 && !(handValue(da).total > 21)) out.push({ cue: 'bust', loud: 2, at: 260, to: 'dealer', tag: '딜러 버스트!' });
    return out;
  },

  onecard(a, b) {
    const out: Moment[] = [];
    const d = countDiff(a, b); const logs = newLogs(a, b);
    const who = String(b.lastSeat ?? ''); const cards = arr<Card>(b.lastCards);
    const played = cards.length > 0 && (d[who] ?? 0) < 0;
    const atkA = Number(a.attack ?? 0); const atkB = Number(b.attack ?? 0);
    if (logs.some((e) => e.kind === 'oshuffle')) out.push({ cue: 'shuffle', loud: 1, at: 0, to: 'deck' });
    if (played) {
      out.push({ cue: 'place', loud: 1, at: 0, seat: who, from: at(who), to: 'pile', cards });
      const top = cards[cards.length - 1]; const s = b.s ?? {};
      if (atkB > atkA) {
        if (isJoker(top)) out.push(shout('joker', who, 180, { sub: `${atkB}장 먹어라!` }));
        else out.push({ cue: 'strike', loud: 2, at: 180, seat: who, to: b.turn ? at(String(b.turn)) : 'pile', n: atkB, tag: `공격 ${atkB}장!` });
      } else if (atkA > 0 && atkB === 0) out.push({ cue: 'block', loud: 2, at: 180, seat: who, to: 'pile', tag: '막았다!' });
      else if (!isJoker(top)) {
        const r = rankOf(top);
        const t = r === 10 && s.j === 'on' ? '건너뛰기!' : r === 11 && s.q === 'on' ? '거꾸로!' : r === 12 && s.k === 'on' ? '한 번 더!'
          : r === 6 && s.seven === 'on' && Number(b.suit) !== suitOf(top) && Number(b.suit) >= 0 ? `${SUIT_LABEL[Number(b.suit)]} 로 바꿔!` : '';
        if (t) out.push({ cue: 'good', loud: 1, at: 160, seat: who, tag: t });
      }
      const left = obj<number>(b.counts)[who] ?? 0;
      if (left === 1 && b.phase === 'play' && (s.call === 'off')) out.push(shout('onecard', who, 220));
      else if (b.callSeat && b.callSeat !== a.callSeat) out.push({ cue: 'last', loud: 2, at: 220, seat: String(b.callSeat), tag: '1장 남았다!' });
    }
    for (const x of seatsOf(b)) if ((d[x] ?? 0) > 0) out.push({ cue: 'draw', loud: (d[x] ?? 0) > 2 ? 2 : 1, at: 0, seat: x, from: 'deck', to: at(x), n: Math.min(8, d[x]), ...((d[x] ?? 0) > 1 ? { tag: `+${d[x]}장` } : {}) });
    for (const e of logs) {
      if (e.kind === 'ocall') out.push(shout('onecard', e.seats?.[0]));
      if (e.kind === 'ocatch') out.push(shout('catch', e.seats?.[0], 0, { sub: '한 장 더 받아요' }));
      if (e.kind === 'obust') out.push(shout('bust', e.seats?.[0], 200));
    }
    return out;
  },

  thief(a, b) {
    const out: Moment[] = [];
    if (b.lastAt !== a.lastAt && b.lastSeat) {
      const s = String(b.lastSeat);
      out.push({ cue: 'draw', loud: 1, at: 0, seat: s, from: at(String(b.lastFrom)), to: at(s), n: 1 });
      const pair = arr<Card>(b.lastPair);
      if (pair.length > 0) out.push({ cue: 'pair', loud: 2, at: 380, seat: s, from: at(s), to: 'pile', cards: pair });
    } else if (Number(b.aim ?? -1) >= 0 && b.aim !== a.aim) out.push({ cue: 'aim', loud: 1, at: 0, seat: String(b.turn) });
    const sa = obj<number>(a.shuffledAt);
    for (const [x, t] of Object.entries(obj<number>(b.shuffledAt))) if (t !== sa[x]) out.push({ cue: 'shuffle', loud: 1, at: 0, seat: x, to: at(x) });
    if (b.phase === 'play') for (const x of added(a.out, b.out)) out.push({ cue: 'out', loud: 2, at: 700, seat: x, tag: `${arr<string>(b.out).indexOf(x) + 1}등 탈출!` });
    return out;
  },

  liar(a, b) {
    const out: Moment[] = [];
    type C = { seat: string; n: number; at: number } | null;
    type R = { caller: string; seat: string; cards: Card[]; lie: boolean; taker: string; n: number; at: number } | null;
    const c = b.claim as C; const r = b.reveal as R;
    // 몇 장 냈는지만 안다. 참인지 거짓인지는 열기 전까지 이 화면에 없다
    if (c && c.at !== (a.claim as C)?.at) out.push({ cue: 'place', loud: 1, at: 0, seat: c.seat, from: at(c.seat), to: 'pile', n: c.n });
    if (r && r.at !== (a.reveal as R)?.at) {
      out.push(shout('liar', r.caller, 0));
      out.push({ cue: 'flip', loud: 2, at: 650, to: 'mid', n: r.cards.length });
      out.push(r.lie ? { cue: 'bust', loud: 2, at: 1050, seat: r.seat, to: at(r.seat), tag: '들켰다!' } : { cue: 'good', loud: 2, at: 1050, seat: r.seat, tag: '진짜였다!' });
      out.push({ cue: 'sweep', loud: 1, at: 1400, seat: r.taker, from: 'mid', to: at(r.taker), n: Math.min(6, r.n), tag: `+${r.n}장` });
    }
    return out;
  },

  hula(a, b) {
    const out: Moment[] = [];
    type L = { seat: string; card: Card; at: number } | null;
    type M = { id: number; owner: string; cards: Card[] };
    const logs = newLogs(a, b);
    for (const e of logs) if (e.kind === 'hthanks') out.push(shout('thanks', e.seats?.[0]));
    const l = b.lastDiscard as L;
    const ma = new Map(arr<M>(a.melds).map((m) => [m.id, arr(m.cards).length]));
    const grown = arr<M>(b.melds).filter((m) => arr(m.cards).length > (ma.get(m.id) ?? 0));
    const turn = String(b.turn ?? '');
    if (b.drew === 'deck' && a.drew !== 'deck') out.push({ cue: 'draw', loud: 1, at: 0, seat: turn, from: 'deck', to: at(turn), n: 1 });
    if (b.drew === 'discard' && a.drew !== 'discard') out.push({ cue: 'draw', loud: 1, at: 0, seat: turn, from: 'pile', to: at(turn), n: 1 });
    for (const m of grown) {
      const who = a.turn && obj<number>(b.counts)[String(a.turn)] !== obj<number>(a.counts)[String(a.turn)] ? String(a.turn) : m.owner;
      out.push({ cue: 'pair', loud: 2, at: 120, seat: who, from: at(who), to: 'mid', cards: arr<Card>(m.cards).slice(ma.get(m.id) ?? 0).slice(0, 5), tag: ma.has(m.id) ? '붙이기!' : '등록!' });
    }
    if (l && l.at !== (a.lastDiscard as L)?.at) out.push({ cue: 'place', loud: 1, at: 0, seat: l.seat, from: at(l.seat), to: 'pile', cards: [l.card] });
    for (const e of logs) {
      if (e.kind === 'hhula') out.push(shout('hula', e.seats?.[0], 0, { sub: '한 번에 다 냈다!' }));
      if (e.kind === 'hstop') out.push(shout('stop', e.seats?.[0], 0, { sub: '모두 카드를 열어요' }));
    }
    return out;
  },

  holdem(a, b) {
    const out = bets(a, b);
    const n = arr(a.board).length; const m = arr(b.board).length;
    const wait = out.length ? 340 : 0;
    for (let i = n; i < m; i++) out.push({ cue: 'flip', loud: 2, at: wait + (i - n) * 230, to: `#${arr<Card>(b.board)[i]}`, n: i });
    if (showdown(a, b)) out.push({ cue: 'flip', loud: 2, at: wait + (m - n) * 230, n: 5, seats: seatsOf(b).filter((x) => !obj<boolean>(b.folded)[x]) });
    return out;
  },

  sevenpoker(a, b) {
    const out = bets(a, b);
    const d = countDiff(a, b); const got = seatsOf(b).filter((x) => (d[x] ?? 0) > 0);
    const wait = out.length ? 340 : 0;
    if (a.phase === 'pick' && b.phase !== 'pick') out.push({ cue: 'flip', loud: 2, at: 0, seats: seatsOf(b) });
    if (got.length > 0) out.push({ cue: 'deal', loud: 1, at: wait, from: 'mid', seats: got, n: 1 });
    if (a.phase === 'pick' && b.phase === 'pick') for (const x of seatsOf(b)) if (obj<boolean>(b.picked)[x] && !obj<boolean>(a.picked)[x]) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
    if (showdown(a, b)) out.push({ cue: 'flip', loud: 2, at: wait, n: 5, seats: seatsOf(b).filter((x) => !obj<boolean>(b.folded)[x]) });
    return out;
  },

  indian(a, b) {
    const out = bets(a, b);
    if (showdown(a, b)) out.push({ cue: 'flip', loud: 2, at: out.length ? 300 : 0, n: 5, seats: seatsOf(b).filter((x) => !obj<boolean>(b.folded)[x]) });
    return out;
  },

  tycoon(a, b) {
    const out: Moment[] = [];
    type T = { cards: Card[]; by: string } | null;
    const d = countDiff(a, b); const t = b.table as T;
    if (a.phase === 'trade' && b.phase === 'play') out.push({ cue: 'deal', loud: 1, at: 0, from: 'mid', seats: seatsOf(b).filter((x) => (d[x] ?? 0) !== 0), n: 1 });
    if (a.phase === 'play') {
      const who = seatsOf(b).find((x) => (d[x] ?? 0) < 0);
      if (who) {
        const n = -(d[who] ?? 0);
        out.push({ cue: 'place', loud: n >= 3 ? 2 : 1, at: 0, seat: who, from: at(who), to: 'pile', ...(t && t.by === who ? { cards: t.cards } : { n }) });
        if (!t && b.phase === 'play' && b.s?.eight === 'on') out.push({ cue: 'strike', loud: 2, at: 200, seat: who, to: 'pile', tag: '8 자르기!' });
      }
      for (const x of added(a.passed, b.passed)) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
      if (a.table && !t && !who) out.push({ cue: 'sweep', loud: 1, at: 200, from: 'pile', to: 'mid', n: 3 });
      for (const e of newLogs(a, b)) if (e.kind === 'dfrev') out.push(shout('rev', e.seats?.[0], 180, { sub: b.rev ? '약한 숫자가 세져요' : '원래대로 돌아가요' }));
      if (b.phase === 'play') for (const x of added(a.out, b.out)) out.push({ cue: 'out', loud: 2, at: 350, seat: x, tag: `${arr<string>(b.out).indexOf(x) + 1}등!` });
    }
    return out;
  },

  sevens(a, b) {
    const out: Moment[] = [];
    type L = { seat: string; card: Card | null; at: number } | null;
    const l = b.last as L; const p = a.last as L;
    if (l && (l.at !== p?.at || l.seat !== p?.seat)) {
      out.push(l.card === null || l.card === undefined ? { cue: 'knock', loud: 1, at: 0, seat: l.seat, from: at(l.seat) }
        : { cue: 'place', loud: 1, at: 0, seat: l.seat, from: at(l.seat), to: `#${l.card}`, cards: [l.card] });
    }
    if (b.phase === 'play') {
      for (const x of added(a.done, b.done)) out.push({ cue: 'out', loud: 2, at: 350, seat: x, tag: `${arr<string>(b.done).indexOf(x) + 1}등!` });
      for (const x of added(a.out, b.out)) out.push({ cue: 'bust', loud: 2, at: 0, seat: x, to: at(x), tag: '빠져요!' });
    }
    return out;
  },

  yut(a, b) {
    const out: Moment[] = [];
    type T = { seat: string; v: number; nak: boolean; at: number } | null;
    type M = { seat: string; path: number[]; caught: unknown[]; stacked: boolean; out: number; at: number } | null;
    const m = b.moved as M; const l = b.last as T;
    // 도 · 개 · 걸과 업기 · 나기의 글자는 말판(yutArt)이 쓴다. 여기서는 소리와 큰 외침만
    if (m && m.at !== (a.moved as M)?.at) {
      const t = m.path.length * STEP_MS;
      out.push({ cue: 'hop', loud: 1, at: 0, seat: m.seat, n: m.path.length });
      if (m.caught.length) out.push(shout('catch', m.seat, t, { sub: b.s?.again === 'on' ? '한 번 더 던져요!' : '처음부터 다시!' }));
      else if (m.out) out.push({ cue: 'out', loud: 2, at: t, seat: m.seat });
      else if (m.stacked) out.push({ cue: 'good', loud: 1, at: t, seat: m.seat });
    }
    if (l && l.at !== (a.last as T)?.at) {
      out.push({ cue: 'sticks', loud: 2, at: 0, seat: l.seat, n: l.nak ? 0 : l.v });
      if (!l.nak && l.v >= 4) out.push(shout(l.v === 4 ? 'yut' : 'mo', l.seat, THROW_MS - 160, { sub: '한 번 더!' }));
      else if (l.nak || l.v < 0) out.push({ cue: 'aim', loud: 1, at: THROW_MS - 100, seat: l.seat });
    }
    return out;
  },

  chosung(a, b) {
    const out: Moment[] = []; const ga = obj<number>(a.got); const gb = obj<number>(b.got);
    if (a.phase === 'ready' && b.phase === 'play') out.push({ cue: 'flip', loud: 1, at: 0, to: 'mid' });
    if (a.phase !== 'judge') for (const x of Object.keys(gb).filter((y) => ga[y] === undefined).sort((x, y) => gb[x] - gb[y])) {
      const n = Object.values(gb).filter((v) => v < gb[x]).length + 1; out.push({ cue: n === 1 ? 'out' : 'good', loud: n === 1 ? 2 : 1, at: 0, seat: x, tag: n === 1 ? '정답!' : `${n}등!` });
    }
    // 힌트 글자가 열렸다
    if (a.phase === 'play' && b.phase === 'play' && a.hint !== b.hint) out.push({ cue: 'aim', loud: 1, at: 0 });
    return out;
  },

  // 실이 이어지고 끊기는 것은 화면(ui/JjiritGame.tsx)이 한 팀씩 차례로 보여 준다. 여기서는 누가 다 썼나만
  jjirit(a, b) {
    if (b.phase !== 'play') return [];
    if (a.phase !== 'play' || a.turn !== b.turn) return [{ cue: 'flip', loud: 1, at: 0, to: 'mid' }];
    return Object.keys(obj(b.done)).filter((x) => !obj<boolean>(a.done)[x]).map((x) => ({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) }));
  },

  bingo(a, b) {
    const out: Moment[] = []; type L = { seat: string; item: number; at: number } | null; const l = b.last as L;
    if (a.phase === 'set' && b.phase === 'set') for (const x of Object.keys(obj(b.ready))) if (!obj<boolean>(a.ready)[x]) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
    if (!l || l.at === (a.last as L)?.at) return out;
    out.push({ cue: 'bid', loud: 1, at: 0, seat: l.seat, n: arr(b.called).length });
    if (b.phase === 'result') return [...out, shout('bingo', arr<string>(b.winners)[0], 260, { sub: arr<string>(b.winners).length > 1 ? '함께 이겼어요!' : `${obj<number>(b.count)[arr<string>(b.winners)[0]] ?? ''}줄 완성` })];
    for (const x of seatsOf(b)) {
      const n = obj<number>(b.count)[x] ?? 0;
      if (obj<boolean>(b.near)[x] && !obj<boolean>(a.near)[x]) out.push({ cue: 'last', loud: 2, at: 260, seat: x, tag: '한 칸 남음!' });
      else if (n > (obj<number>(a.count)[x] ?? 0)) out.push({ cue: 'good', loud: 1, at: 200, seat: x, tag: `${n}줄!` });
    }
    return out;
  },

  seotda(a, b) {
    const out = bets(a, b); const wait = out.length ? 340 : 0; const live = seatsOf(b).filter((x) => !obj<boolean>(b.folded)[x]); const shown = obj<{ name: string; rank: number }>(b.shown);
    // 다시: 새로 섞어서 남은 사람에게
    if (b.redo !== a.redo) return [{ cue: 'shuffle', loud: 2, at: 0, to: 'mid' }, { cue: 'deal', loud: 1, at: 420, from: 'mid', seats: live, n: Number(b.street) }];
    if (b.phase === 'bet' && Number(b.street) > Number(a.street)) out.push({ cue: 'deal', loud: 1, at: wait, from: 'mid', seats: live, n: 1 });
    if (a.phase === 'bet' && b.phase !== 'bet' && live.length > 1) {
      out.push({ cue: 'flip', loud: 2, at: wait, n: 2, seats: live });
      if (b.phase === 'again') out.push(shout('tie', undefined, wait + 520, { word: b.again === 'tie' ? '비겼다!' : `${SPECIAL_NAME[b.again as Special]}!`, sub: '판돈은 두고 다시' }));
      else { const w = arr<string>(b.winners)[0]; const by = b.by as Special | ''; if (w && (by || (shown[w]?.rank ?? 0) >= SEOTDA_RANK.jang)) out.push(shout('blackjack', w, wait + 420, { word: `${by ? SPECIAL_NAME[by] : shown[w].name}!` })); }
    }
    return out;
  },

  dots(a, b) {
    type L = { seat: string; boxes?: number[]; at: number } | null; const l = b.last as L; if (!l || l.at === (a.last as L)?.at) return [];
    const n = arr(l.boxes).length; return n ? [{ cue: 'good', loud: 2, at: 120, seat: l.seat, tag: n > 1 ? '한 번에 두 칸!' : '내 땅!' }] : [{ cue: 'place', loud: 1, at: 0, seat: l.seat }];
  },

  gostop(a, b) {
    type L = { seat: string; at: number; played: number[]; took: number[]; stole: number[]; words: string[] } | null; const l = b.last as L; const p = a.last as L; const out: Moment[] = [];
    // 고!
    for (const x of seatsOf(b)) { const n = obj<number>(b.go)[x] ?? 0; if (n > (obj<number>(a.go)[x] ?? 0)) out.push(shout('go', x, 0, { word: `${n}고!`, sub: n >= 3 ? '두 배씩 커져요' : '' })); }
    if (!l || (l.at === p?.at && l.seat === p?.seat)) return out;
    // 뒤집은 장으로 무엇을 가져갈지 고른 다음이면 손패를 내는 소리는 이미 났다
    const picked = a.phase === 'pick'; if (!picked) { out.push({ cue: 'place', loud: 1, at: 0, seat: l.seat, from: at(l.seat), to: 'mid', n: Math.max(1, l.played.length) }); out.push({ cue: 'flip', loud: 1, at: 260, to: 'mid' }); }
    const big = b.phase === 'pick' ? [] : l.words; const t = picked ? 0 : 480;
    if (big.includes('뻑')) out.push({ cue: 'bust', loud: 2, at: t, seat: l.seat, to: at(l.seat), tag: '뻑!' });
    else if (big.length) out.push({ cue: 'good', loud: 2, at: t, seat: l.seat, tag: `${big[big.length - 1]}!` });
    else if (l.took.length && b.phase !== 'pick') out.push({ cue: 'good', loud: 1, at: t, seat: l.seat });
    return out;
  },

  relay(a, b) {
    const out: Moment[] = [];
    if (a.phase === 'work' && b.phase === 'work') { if (a.step !== b.step) return [{ cue: 'sweep', loud: 1, at: 0, to: 'mid' }]; for (const x of Object.keys(obj(b.done))) if (!obj<boolean>(a.done)[x]) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) }); return out; }
    if (b.phase === 'show' && (a.phase !== 'show' || a.book !== b.book || a.open !== b.open)) out.push({ cue: 'flip', loud: 1, at: 0, to: 'mid' });
    // 펼친 장이 앞 낱말과 통했다
    const hits = obj<number>(b.hits); const was = obj<number>(a.hits); for (const x of seatsOf(b)) if ((hits[x] ?? 0) > (was[x] ?? 0)) out.push({ cue: 'good', loud: 2, at: 260, seat: x, tag: '통했다!' });
    const got = obj<number>(b.got); const had = obj<number>(a.got); for (const x of seatsOf(b)) { const n = (got[x] ?? 0) - (had[x] ?? 0); if (n > 0) out.push({ cue: 'good', loud: 1, at: 0, seat: x, tag: `👏 ${n}` }); }
    return out;
  },

  mywords(a, b) {
    const out: Moment[] = []; type Pic = { step: string; turn: number; got: Record<string, number> };
    if (a.phase !== b.phase && (b.phase === 'topic' || b.phase === 'write')) out.push({ cue: 'spin', loud: 1, at: 0, to: 'mid' });
    if (a.phase === 'write' && b.phase === 'write') for (const x of Object.keys(obj(b.wrote))) if (!obj<boolean>(a.wrote)[x]) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
    if (a.phase === 'write' && b.phase === 'turn') return [{ cue: 'shuffle', loud: 1, at: 0, to: 'mid' }];
    const p = a.pic as Pic; const q = b.pic as Pic; if (a.phase !== 'turn' || b.phase !== 'turn' || p.turn !== q.turn) return out;
    const was = obj<number>(p.got); const got = obj<number>(q.got); for (const x of Object.keys(got).filter((y) => was[y] === undefined).sort((x, y) => got[x] - got[y])) { const n = Object.values(got).filter((v) => v < got[x]).length + 1; out.push({ cue: n === 1 ? 'out' : 'good', loud: n === 1 ? 2 : 1, at: 0, seat: x, tag: n === 1 ? '정답!' : `${n}등!` }); }
    return out;
  },

  mafia(a, b) {
    const out: Moment[] = []; if (a.phase !== b.phase && (b.phase === 'day' || b.phase === 'night')) out.push({ cue: 'spin', loud: 1, at: 0, to: 'mid' });
    const was = Object.keys(obj(a.votes)); if (b.phase === 'vote') for (const x of Object.keys(obj(b.votes))) if (!was.includes(x)) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
    if (a.phase === 'vote' && b.phase === 'verdict') { const h = arr<{ out?: string }>(b.hist); const x = h[h.length - 1]?.out ?? ''; const r = x ? obj<{ role?: string }>(b.gone)[x]?.role : ''; if (r === 'mafia') out.push(shout('catch', undefined, 0, { word: '마피아 발견!', sub: '마을이 해냈어요', seat: x })); else if (x) out.push({ cue: 'out', loud: 2, at: 0, seat: x }); }
    return out;
  },

  liarfind(a, b) {
    const out: Moment[] = [];
    const va = Object.keys(obj(a.votes)); 
    if (b.phase === 'vote') for (const x of Object.keys(obj(b.votes))) if (!va.includes(x)) out.push({ cue: 'knock', loud: 1, at: 0, seat: x, from: at(x) });
    if (a.phase === 'word' && b.phase === 'talk') out.push({ cue: 'spin', loud: 1, at: 0, to: 'mid' });
    if (a.phase === 'vote' && b.phase === 'guess' && b.accused) out.push(shout('catch', undefined, 0, { word: '라이어 발견!', sub: '낱말을 맞히면 뒤집혀요', seat: String(b.accused) }));
    return out;
  },
};

/** 두 공개 화면 사이에 일어난 일. prev 가 없으면 (게임이 막 시작) 새 판만 본다 */
export function momentsOf(prev: unknown, next: unknown, nowPrev: number, now: number): Moment[] {
  const b = next as Raw | null; const a = prev as Raw | null;
  if (!b || !b.phase || b.phase === 'wait' || b.phase === 'final') return [];
  const same = !!a && a.game === b.game && a.session === b.session && a.round === b.round && a.phase !== 'wait' && a.phase !== 'final';
  if (!same) {
    if (now - b.phaseAt > START_FRESH_MS || b.phase === 'result') return [];
    return roundStart(b);
  }
  const list = DIFF[b.game]?.(a, b, nowPrev, now) ?? [];
  return list.length > MOMENT_MAX ? list.sort((x, y) => y.loud - x.loud).slice(0, MOMENT_MAX) : list;
}

/** 결과 화면이 떠도 승자 연출이 조금 기다리는 시간: 주사위가 멈추고, 외침이 지나가고, 카드가 뒤집힌 다음에.
 *  결과 단계의 길이는 그대로다 (승자 연출이 그만큼 짧아진다) */
export function holdMs(state: unknown): number {
  const st = state as Raw | null;
  if (!st || st.phase !== 'result') return 0;
  if (st.game === 'dice') return st.s?.mode === 'target' ? 0 : st.s?.mode === 'guess' ? ROLL_MS + 100 : ROLL_MS + 480;
  if (st.game === 'yut') return arr((st.moved as { path?: number[] } | null)?.path).length * STEP_MS + 450;
  if (st.game === 'bingo') return SHOUT_MS + 100;
  if (st.game === 'seotda') return seatsOf(st).filter((x) => !obj<boolean>(st.folded)[x]).length < 2 ? 0 : st.by || Object.values(obj<{ rank: number }>(st.shown)).some((h) => h.rank >= SEOTDA_RANK.jang) ? 1_300 : 700;
  if (st.game === 'jjirit') return st.s?.one === 'on' ? 400 : openMs(st as never);
  if (st.game === 'dots') return 500;
  if (st.game === 'gostop') return 700;
  if (st.game === 'hula') return st.how === 'hula' || st.how === 'stop' ? SHOUT_MS - 100 : 0;
  if (st.game === 'liar') return (st.reveal as { at?: number } | null)?.at === st.phaseAt ? 1300 : 0;
  if (st.game === 'holdem' || st.game === 'sevenpoker' || st.game === 'indian') return seatsOf(st).filter((x) => !obj<boolean>(st.folded)[x]).length > 1 ? 700 : 0;
  return 0;
}
