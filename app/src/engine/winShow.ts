// 승자 연출 (오빠 요청 2026-12-22): 끝난 판의 상태를 보고 「누가 · 얼마나 · 왜 이겼나」와 연출 단계를 정한다.
// 순수 코드: 화면 · 소리는 ui/WinShow.tsx 와 sound/winSound.ts. 규칙 · 배틀칩 셈은 건드리지 않고 읽기만 한다.
import { RESULT_MS as BJ_MS } from './blackjack';
import { rankOf, RANK_LABEL, isJoker, type Card } from './cards';
import { RESULT_MS as CH_MS, REVEAL_END_MS, REVEAL_STEP_MS } from './chuiniu';
import { RESULT_MS as DICE_MS } from './dice';
import { type Op, handOf, opValue } from './diceMath';
import { RESULT_MS as HD_MS } from './holdem';
import { RESULT_MS as HL_MS } from './hula';
import { RESULT_MS as IN_MS } from './indian';
import { RESULT_MS as LC_MS } from './liar';
import { RESULT_MS as MF_MS } from './mafia';
import { CITIZEN_WIN, LIAR_WIN, RESULT_MS as LF_MS } from './liarfind';
import { RESULT_MS as MG_MS, showOf } from './minigames';
import { type Tug, tugWhy } from './mini/tug';
import { holdMs } from './moments';
import { RESULT_MS as OC_MS } from './onecard';
import { RESULT_MS as PR_MS } from './practice';
import { RESULT_MS as SP_MS } from './sevenpoker';
import { RESULT_MS as SV_MS } from './sevens';
import { RESULT_MS as TH_MS } from './thief';
import { RESULT_MS as DF_MS } from './tycoon';
import { RESULT_MS as YU_MS } from './yut';
import { RESULT_MS as CQ_MS } from './chosung';
import { RESULT_MS as JJ_MS } from './jjirit';
import { RESULT_MS as BG_MS } from './bingo';
import { RESULT_MS as SD_MS } from './seotda';
import { RESULT_MS as DT_MS } from './dots';
import { RESULT_MS as KT_MS } from './kart';
import { RESULT_MS as BL_MS } from './bloom';
import { RESULT_MS as TK_MS } from './tank';
import { RESULT_MS as RG_MS } from './ring';
import { RESULT_MS as BS_MS, daysOf } from './bunsik';
import { RESULT_MS as KJ_MS, yardsOf } from './kimjang';
import { LEGS, RESULT_MS as CK_MS } from './cockpit';
import { RESULT_MS as RD_MS, starsOf as raidStars, type RaidState } from './raid';
import { RESULT_MS as KG_MS, starsOf as kongStars, type KongState } from './kong';
import { count as flowers } from './bloom/world';
import { RESULT_MS as GS_MS, type GostopState } from './gostop';
import { R as SEOTDA_RANK, SPECIAL_NAME, type Special } from './seotdaMath';
import type { BaseState, Chips } from './types';

// ═══ 고치는 곳은 여기 한 군데 ═══

export type WinLevel = 1 | 2 | 3 | 4 | 5;

/** 연출 단계: 한 사람이 번 배틀칩이 from 이상이면 그 단계. ms = 연출 길이, word = 크게 뜨는 말.
 *  처음 배틀칩이 1000 이라 500 은 가진 것의 절반, 1000 은 두 배가 되는 돈이다. */
export const WIN_STEPS: { level: WinLevel; from: number; ms: number; word: string }[] = [
  { level: 1, from: 0, ms: 1000, word: '승리!' },
  { level: 2, from: 100, ms: 1600, word: '나이스!' },
  { level: 3, from: 250, ms: 2200, word: '크게 땄다!' },
  { level: 4, from: 500, ms: 2900, word: '대박!' },
  { level: 5, from: 1000, ms: 3800, word: '잭팟!' },
];
/** 이기기 전에 가진 배틀칩의 이만큼(반) 넘게 벌면 한 단계 위로: 칩이 얼마 없던 사람의 역전도 크게 */
export const BUMP_RATIO = 0.5;
/** 귀한 족보 · 훌라 같은 특별한 승리나 역전으로 올라갈 수 있는 끝. 잭팟은 진짜 1000 이상일 때만 */
export const BUMP_MAX: WinLevel = 4;
/** 배틀칩을 안 거는 판 (점수 · 주사위 빼기) */
export const PLAIN_LEVEL: WinLevel = 2;
/** 게임이 다 끝났을 때 1등 축하는 적어도 이 단계 */
export const FINAL_MIN: WinLevel = 3;
/** 연출이 끝나고 결과를 조용히 볼 시간. 결과 시간이 짧은 게임은 연출을 그만큼 줄인다 */
export const READ_MS = 1200;
/** 판이 끝나고 이보다 늦게 본 결과는 연출하지 않는다 (다시 들어온 폰 · 화면을 켠 폰) */
export const FRESH_MS = 2500;
/** 이만큼 넘게 잃으면 위로 한마디 */
export const LOSS_STEPS: { from: number; text: string }[] = [
  { from: 1000, text: '지갑에 바람만 분다… 휘이잉 🍂' },
  { from: 500, text: '지갑이 홀쭉해졌어요 👛' },
  { from: 250, text: '앗, 따끔! 다음 판에 되찾아요 💪' },
];

// ═══ 여기부터는 셈 ═══

export type WinUnit = 'chip' | 'point' | 'none';

export interface WinShow {
  /** 판마다 하나. 같은 key 는 한 번만 연출한다 */
  key: string;
  /** 결과가 보이기 시작한 시각 (판의 시계) */
  at: number;
  /** 연출 길이 */
  ms: number;
  /** 주사위가 멈추거나 외침이 지나가기를 기다렸다가 시작하는 시간 */
  hold: number;
  /** win 한 명(여럿) · split 똑같이 나눔 · none 이긴 사람 없음 · caught 도둑처럼 진 사람이 주인공 · final 게임 끝 */
  kind: 'win' | 'split' | 'none' | 'caught' | 'final';
  /** 크게 보일 사람 */
  stars: string[];
  /** 이긴 사람 모두 */
  winners: string[];
  /** 자리마다 이번에 번 것 (+) · 잃은 것 (−). 자리 칸에 보이는 숫자와 같다 */
  delta: Record<string, number>;
  unit: WinUnit;
  /** 이긴 까닭 (족보 등). whoWhy 가 있으면 「이름 + why」 */
  why: string;
  whoWhy?: string;
  level: WinLevel;
  /** 귀한 승리 */
  special: boolean;
  /** 모두 한편인 게임: 누가 이겼다가 아니라 「다 같이 해냈다」 */
  team?: boolean;
}

/** 이 금액의 단계 */
export function levelOf(amount: number): WinLevel {
  let lv: WinLevel = 1;
  for (const s of WIN_STEPS) if (amount >= s.from) lv = s.level;
  return lv;
}

/** 금액 + 역전 · 특별한 승리까지 본 단계. before = 이기기 전에 가진 배틀칩 */
export function winLevel(amount: number, before?: number, special = false): WinLevel {
  const base = levelOf(amount);
  const bump = special || (before !== undefined && amount > 0 && amount >= Math.max(1, before) * BUMP_RATIO);
  return bump && base < BUMP_MAX ? ((base + 1) as WinLevel) : base;
}

export const stepOf = (level: WinLevel) => WIN_STEPS[level - 1];

/** 많이 잃은 사람에게 하는 말. 조금 잃었으면 '' */
export function lossText(lost: number): string {
  return LOSS_STEPS.find((s) => lost >= s.from)?.text ?? '';
}

const RESULT: Record<string, number> = {
  dice: DICE_MS, chuiniu: REVEAL_STEP_MS + REVEAL_END_MS + CH_MS, blackjack: BJ_MS, onecard: OC_MS, thief: TH_MS, liar: LC_MS,
  hula: HL_MS, sevenpoker: SP_MS, holdem: HD_MS, indian: IN_MS, liarfind: LF_MS, mafia: MF_MS, tycoon: DF_MS, sevens: SV_MS, yut: YU_MS, chosung: CQ_MS, jjirit: JJ_MS, bingo: BG_MS, seotda: SD_MS, dots: DT_MS, kart: KT_MS, bloom: BL_MS, bunsik: BS_MS, kimjang: KJ_MS, cockpit: CK_MS, kong: KG_MS, tank: TK_MS, ring: RG_MS, raid: RD_MS, gostop: GS_MS,
  minigames: MG_MS, practice: PR_MS,
};

/** 연출 길이: 단계의 길이. 결과 시간에서 READ_MS 는 남긴다 */
export function showMs(level: WinLevel, resultMs?: number): number {
  const ms = stepOf(level).ms;
  return resultMs === undefined ? ms : Math.min(ms, Math.max(600, resultMs - READ_MS));
}

/** 늦게 본 결과인가 */
export const isFresh = (w: Pick<WinShow, 'at'>, now: number) => now - w.at <= FRESH_MS;

/** 이 결과를 연출할까. seen = 이 폰이 마지막으로 본 판 (null 이면 게임 화면을 처음 그림).
 *  처음 그린 화면에 이미 있던 결과 · 늦게 본 결과 · 화면이 꺼져 있던 결과는 지난 일이라 다시 틀지 않는다 */
export function watchWin(seen: string | null, win: Pick<WinShow, 'key' | 'at'> | null, now: number, hidden = false): { seen: string; play: boolean } {
  if (!win) return { seen: seen ?? '', play: false };
  if (seen === win.key) return { seen, play: false };
  return { seen: win.key, play: seen !== null && !hidden && isFresh(win, now) };
}

// 게임 상태는 게임마다 달라서 쓰는 것만 느슨하게 읽는다 (공개 화면에 있는 것만)
interface Raw extends BaseState {
  session?: number;
  round?: number;
  phase: string;
  phaseAt: number;
  participants?: string[];
  winners?: string[];
  payout?: Record<string, number>;
  bank?: Record<string, Chips>;
  startNet?: Record<string, number>;
  s?: Record<string, unknown>;
  [k: string]: unknown;
}
type Part = Pick<WinShow, 'kind' | 'stars' | 'winners' | 'delta' | 'unit' | 'why'> & Partial<Pick<WinShow, 'whoWhy' | 'special' | 'level' | 'at' | 'team'>> & {
  /** 단계를 정할 때 쓰는 금액 (없으면 이긴 사람 delta 중 가장 큰 것) */
  net?: number;
};

const obj = <T>(v: unknown) => (v ?? {}) as Record<string, T>;
const arr = <T>(v: unknown) => (v ?? []) as T[];
const maxOf = (d: Record<string, number>, seats: string[]) => Math.max(0, ...seats.map((x) => d[x] ?? 0));
const nobody = (why: string, delta: Record<string, number> = {}): Part => ({ kind: 'none', stars: [], winners: [], delta, unit: 'chip', why });

/** 판돈을 나눠 가졌나: 이긴 사람이 여럿이고 번 것이 (나머지 한 닢까지) 같다 */
function winOrSplit(winners: string[], delta: Record<string, number>): 'win' | 'split' {
  if (winners.length < 2) return 'win';
  const v = winners.map((x) => delta[x] ?? 0);
  return Math.max(...v) - Math.min(...v) <= 1 ? 'split' : 'win';
}

function poker(st: Raw, alone: string): Part {
  const w = arr<string>(st.winners);
  const delta = obj<number>(st.payout);
  const hand = obj<{ name: string; cat: number }>(st.shown)[w[0]];
  return { kind: winOrSplit(w, delta), stars: w, winners: w, delta, unit: 'chip', why: hand?.name ?? alone, special: (hand?.cat ?? 0) >= 6 };
}

/** 한 사람이 다 가져가는 카드 게임 (원카드 · 거짓말 카드 · 세븐) */
function takeAll(st: Raw, w: string, why: string): Part {
  return { kind: 'win', stars: [w], winners: [w], delta: obj<number>(st.payout), unit: 'chip', why };
}

function roundOf(st: Raw, now: number): Part | null {
  const P = arr<string>(st.participants);
  const winners = arr<string>(st.winners);
  const pay = obj<number>(st.payout);
  const s = st.s ?? {};
  // 추이니우는 컵을 다 열면 (결과 단계 전에) 이미 승패가 보인다
  if (st.game === 'chuiniu') {
    if (st.phase !== 'reveal' && st.phase !== 'result') return null;
    const openAt = st.phase === 'reveal' ? st.phaseAt + Math.max(0, P.length - 1) * REVEAL_STEP_MS : st.phaseAt - REVEAL_STEP_MS - REVEAL_END_MS;
    if (now < openAt || winners.length === 0) return null;
    const lost = arr<string>(st.losers)[0] ?? '';
    const mult = Number(st.mult ?? 1);
    const how = mult > 1 ? ` ×${mult}` : '';
    if (s.lose === 'dice') {
      const out = (obj<number>(st.alive)[lost] ?? 0) === 0;
      return { kind: 'win', stars: [winners[0]], winners, delta: {}, unit: 'none', whoWhy: lost, why: `주사위 −${mult}${out ? ' · 탈락!' : ''}`, level: out ? 3 : PLAIN_LEVEL, at: openAt };
    }
    return { kind: 'win', stars: [winners[0]], winners, delta: pay, unit: 'chip', why: `${st.caller === winners[0] ? '거짓말을 잡았다!' : '진짜였다!'}${how}`, special: mult >= 4, at: openAt };
  }
  if (st.phase !== 'result') return null;
  switch (st.game) {
    case 'dice': {
      if (s.mode === 'greed') {
        const run = obj<{ run?: number }>(st.players);
        const delta = Object.fromEntries(winners.map((x) => [x, run[x]?.run ?? 0]));
        return winners.length === 0 ? { ...nobody('이번 라운드는 아무도 저금 못 했어요 🐷'), unit: 'point' }
          : { kind: 'win', stars: winners, winners, delta, unit: 'point', why: '이번 라운드 최고 저금 🐷', level: PLAIN_LEVEL };
      }
      if (winners.length === 0) return nobody(`아무도 못 이겼어요 · 🪙 ${st.carry ?? 0} 이월!`);
      const bet = Number(s.bet ?? 0);
      // 자리 칸에는 받은 것 전부가 보인다. 단계는 내가 건 돈을 뺀 진짜 번 돈으로
      const delta = Object.fromEntries(P.map((x) => [x, winners.includes(x) ? pay[x] ?? 0 : -bet]));
      const d = obj<{ dice?: number[]; value?: number }>(st.players)[winners[0]];
      const roll = d?.dice ?? [];
      const why = roll.length === 0 ? (s.mode === 'guess' ? '맞혔다! 🎯' : s.mode === 'target' ? '목표에 가장 가까워요' : '')
        : s.mode === 'hand' ? handOf(roll).label : s.mode === 'big' ? `${opValue((st.op || 'sum') as Op, roll)}점` : s.mode === 'duel' ? `주사위 ${roll[0]}` : '';
      return { kind: winOrSplit(winners, delta), stars: winners, winners, delta, unit: 'chip', why, net: maxOf(delta, winners) - bet };
    }
    case 'blackjack': {
      const pl = obj<{ net: number; hands?: { outcome?: string }[] }>(st.players);
      const delta = Object.fromEntries(P.map((x) => [x, pl[x]?.net ?? 0]));
      const won = P.filter((x) => delta[x] > 0).sort((a, b) => delta[b] - delta[a]);
      if (won.length === 0) return nobody(P.some((x) => delta[x] < 0) ? '딜러가 이겼어요 🤵' : '딜러와 비겼어요 🤝', delta);
      const bj = won.find((x) => arr<{ outcome?: string }>(pl[x]?.hands).some((h) => h.outcome === 'bj'));
      return { kind: 'win', stars: won, winners: won, delta, unit: 'chip', why: bj ? '블랙잭!' : '딜러를 이겼다!', special: !!bj, ...(bj && won.length > 1 ? { whoWhy: bj } : {}) };
    }
    case 'onecard':
    case 'liar': {
      const w = winners[0];
      if (!w) return null;
      const left = arr(obj<unknown[]>(st.hands)[w]).length;
      return takeAll(st, w, left === 0 ? '손패를 다 냈다!' : '손패가 가장 적어요');
    }
    case 'hula': {
      const w = winners[0];
      if (!w) return null;
      const by = String(st.stopBy ?? '');
      const p = takeAll(st, w, st.how === 'hula' ? '🀄 훌라!' : st.how === 'stop' ? (by === w ? '✋ 스톱 성공' : '스톱 실패!') : st.how === 'deck' ? '점수가 가장 낮아요' : '손패를 다 냈다!');
      return { ...p, special: st.how === 'hula', ...(st.how === 'stop' && by !== w ? { whoWhy: by } : {}) };
    }
    case 'holdem':
      return winners.length ? poker(st, '모두 폴드해서') : null;
    case 'sevenpoker':
      return winners.length ? poker(st, '모두 다이해서') : null;
    case 'indian': {
      if (!winners.length) return null;
      const c = obj<Card>(st.cards)[winners[0]];
      const live = P.filter((x) => !obj<boolean>(st.folded)[x]);
      const why = live.length > 1 && c !== undefined ? `이마에 ${isJoker(c) ? '조커' : RANK_LABEL[rankOf(c)]} 🙈` : '모두 폴드해서';
      return { kind: winOrSplit(winners, pay), stars: winners, winners, delta: pay, unit: 'chip', why };
    }
    case 'thief': {
      const bad = arr<string>(st.thieves);
      if (bad.length === 0) return nobody('도둑이 없어요 🦹', pay);
      return { kind: 'caught', stars: bad, winners: P.filter((x) => !bad.includes(x)), delta: pay, unit: 'chip', why: '도둑 카드를 못 버렸어요' };
    }
    case 'tycoon': {
      const w = arr<string>(st.out)[0];
      return w ? { ...takeAll(st, w, '👑 이번 판 대부호'), winners: P.filter((x) => (pay[x] ?? 0) > 0) } : null;
    }
    case 'sevens': {
      const w = arr<string>(st.ranking)[0];
      return w ? { ...takeAll(st, w, '가장 먼저 다 냈다!'), winners: P.filter((x) => (pay[x] ?? 0) > 0) } : null;
    }
    case 'yut':
      return winners.length ? { kind: 'win', stars: winners, winners, delta: pay, unit: 'chip', why: '말이 모두 났다!' } : null;
    case 'chosung': {
      const got = obj<number>(st.got); const gain = obj<number>(st.gain); const w = Object.keys(got).sort((a, b) => got[a] - got[b])[0];
      if (!w) return { ...nobody(`정답은 「${String(st.answer ?? '')}」`), unit: 'point' };
      return { kind: 'win', stars: [w], winners: [w], delta: gain, unit: 'point', why: `「${String(st.answer ?? '')}」 가장 먼저!`, level: 1 };
    }
    case 'jjirit': {
      // 누가 이긴 것이 아니라 통한 것: 온 가족이 다 이어졌을 때만 크게
      const hit = obj<number>(st.hit); const on = P.filter((x) => hit[x]); const gain = obj<number>(st.gain);
      if (!on.length) return { ...nobody('이번에는 아무도 안 통했어요'), unit: 'point' };
      return st.all ? { kind: 'win', stars: on, winners: on, delta: gain, unit: 'point', why: '온 가족 실이 다 이어졌어요!', level: FINAL_MIN, team: true } : { kind: 'win', stars: on, winners: on, delta: gain, unit: 'point', why: '찌릿! 통했다', level: 1 };
    }
    case 'bingo':
      return winners.length ? { kind: winOrSplit(winners, pay), stars: winners, winners, delta: pay, unit: 'chip', why: `${Math.max(...winners.map((x) => obj<number>(st.count)[x] ?? 0))}줄 빙고!` } : null;
    case 'seotda': {
      if (!winners.length) return null;
      const h = obj<{ name: string; rank: number }>(st.shown)[winners[0]]; const by = st.by as Special | '';
      const why = by ? `${SPECIAL_NAME[by]}${by === 'spy' ? '가 광땡을' : '가 땡을'} 잡았다!` : h?.name ?? '모두 다이해서';
      return { kind: winOrSplit(winners, pay), stars: winners, winners, delta: pay, unit: 'chip', why, special: !!by || (h?.rank ?? 0) >= SEOTDA_RANK.jang };
    }
    case 'gostop': {
      const w = st.win as GostopState['win']; if (!w) return nobody(Number(st.carried ?? 0) > 0 ? '나가리! 다음 판은 두 배' : '나가리! 아무도 못 이겼어요', pay);
      const best = [...w.parts].sort((x, y) => y.n - x.n)[0]?.name ?? ''; return { ...takeAll(st, w.seat, `${w.go ? `${w.go}고 ` : ''}${best} · ${w.points}점`), special: st.why !== 'stop' || w.go >= 3 || w.parts.some((p) => p.name === '오광' || p.name === '고도리') };
    }
    case 'kart': {
      const w = arr<string>(st.order)[0]; const ms = obj<number>(st.goal)[w]; return w ? { kind: 'win', stars: [w], winners: [w], delta: obj<number>(st.got), unit: 'point', why: ms === undefined ? '가장 멀리 갔다!' : '가장 먼저 골인!', level: PLAIN_LEVEL } : null;
    }
    case 'bloom': {
      const place = obj<number>(st.place); const w = arr<string>(st.order).filter((x) => place[x] === 0); const field = st.s?.mode === 'field'; if (!w.length) return null;
      const n = field ? flowers(String((st.w as { paint?: string } | undefined)?.paint ?? ''), P.indexOf(w[0])) : 0; return { kind: w.length > 1 ? 'split' : 'win', stars: w, winners: w, delta: obj<number>(st.got), unit: 'point', why: field ? `꽃 ${n}칸을 피웠다!` : w.length > 1 ? '끝까지 비겼다!' : '끝까지 남았다!', level: PLAIN_LEVEL };
    }
    case 'ring': {
      const place = obj<number>(st.place); const w = arr<string>(st.order).filter((x) => place[x] === 0); if (!w.length) return null; const side = obj<number>(st.side); const tie = new Set(w.map((x) => side[x])).size > 1; const ko = w.reduce((a, x) => a + (obj<number>(st.ko)[x] ?? 0), 0);
      return { kind: tie ? 'split' : 'win', stars: w, winners: w, delta: obj<number>(st.got), unit: 'point', why: tie ? '끝까지 비겼다!' : st.s?.mode === 'score' ? `${ko}번 날려 버렸다!` : '링에 끝까지 남았다!', level: PLAIN_LEVEL };
    }
    case 'tank': {
      const place = obj<number>(st.place); const w = arr<string>(st.order).filter((x) => place[x] === 0); if (!w.length) return null; const side = obj<number>(st.side); const tie = new Set(w.map((x) => side[x])).size > 1; const sc = w.reduce((a, x) => a + (obj<number>(st.sc)[x] ?? 0), 0);
      return { kind: tie ? 'split' : 'win', stars: w, winners: w, delta: obj<number>(st.got), unit: 'point', why: tie ? '끝까지 비겼다!' : st.s?.mode === 'last' ? '끝까지 남았다!' : `${sc}점을 쐈다!`, level: PLAIN_LEVEL };
    }
    case 'bunsik': {
      // 온 가족이 한편: 별을 하나라도 받으면 모두가 해낸 것
      const d = arr<{ stars: number }>(st.days).slice(-1)[0]; if (!d) return null; if (!d.stars) return { ...nobody('아깝다! 다음에는 별을 받아요 💪'), unit: 'none' };
      return { kind: 'win', stars: P, winners: P, delta: {}, unit: 'none', why: `별 ${['하나', '둘', '셋'][d.stars - 1]}!`, level: (d.stars + 1) as WinLevel, team: true };
    }
    case 'kimjang': {
      const d = arr<{ stars: number }>(st.bouts).slice(-1)[0]; if (!d) return null; if (!d.stars) return { ...nobody('아깝다! 다음에는 꼭 지켜요 💪'), unit: 'none' };
      return { kind: 'win', stars: P, winners: P, delta: {}, unit: 'none', why: `별 ${['하나', '둘', '셋'][d.stars - 1]}!`, level: (d.stars + 1) as WinLevel, team: true };
    }
    case 'cockpit': {
      const d = arr<{ stars: number }>(st.legs).slice(-1)[0]; if (!d) return null; if (!d.stars) return { ...nobody('아깝다! 다음에는 더 멀리 가요 💪'), unit: 'none' };
      return { kind: 'win', stars: P, winners: P, delta: {}, unit: 'none', why: `별 ${['하나', '둘', '셋'][d.stars - 1]}!`, level: (d.stars + 1) as WinLevel, team: true };
    }
    case 'kong': {
      // 온 가족이 한편: 다 막으면 모두가 이긴 것
      const n = kongStars(st as unknown as KongState); if (!n) return { ...nobody('아깝다! 다음에는 더 버텨요 💪'), unit: 'none' };
      return { kind: 'win', stars: P, winners: P, delta: {}, unit: 'none', why: n >= 3 ? '콩밭을 지켰다!' : `별 ${['하나', '둘'][n - 1]}!`, level: (n + 1) as WinLevel, team: true };
    }
    case 'raid': {
      // 온 가족이 한편: 대장을 쓰러뜨리면 모두가 이긴 것
      const r = st as unknown as RaidState; if (!r.over?.won) return { ...nobody('아깝다! 다음에는 꼭 쓰러뜨려요 💪'), unit: 'none' }; const n = raidStars(r);
      return { kind: 'win', stars: P, winners: P, delta: {}, unit: 'none', why: n >= 3 ? '완벽한 토벌대!' : '대장을 물리쳤다!', level: (n + 1) as WinLevel, team: true };
    }
    case 'dots':
      return winners.length ? { kind: winOrSplit(winners, pay), stars: winners, winners, delta: pay, unit: 'chip', why: `땅 ${obj<number>(st.score)[winners[0]] ?? 0}${st.s?.star === 'on' ? '점' : '칸'}!` } : null;
    case 'liarfind': {
      const r = st.reveal as { liar: string } | null;
      if (!r) return null;
      const liarWon = st.outcome === 'liar';
      const w = liarWon ? [r.liar] : P.filter((x) => x !== r.liar);
      const n = liarWon ? LIAR_WIN : CITIZEN_WIN;
      return {
        kind: 'win', stars: w, winners: w, delta: Object.fromEntries(w.map((x) => [x, n])), unit: 'point',
        why: liarWon ? '🤥 라이어가 이겼다!' : '🎉 라이어를 찾았다!', level: liarWon ? 3 : PLAIN_LEVEL,
      };
    }
    case 'mafia': {
      const r = st.reveal as { win: string; roles: Record<string, string>; got: Record<string, number> } | null; if (!r) return null; const bad = r.win === 'mafia'; const w = P.filter((x) => (r.roles[x] === 'mafia') === bad);
      return { kind: 'win', stars: w, winners: w, delta: r.got, unit: 'point', why: bad ? '🕶️ 마피아가 이겼다!' : '🎉 마피아를 다 찾았다!', level: PLAIN_LEVEL };
    }
    case 'minigames': {
      // 합동 불꽃이 터지는 동안은 누가 이겼는지 아껴 둔다
      const at = st.phaseAt + showOf(st as { phase?: string; kind?: string }); if (now < at) return null;
      const rank = obj<number>(st.rank);
      const pts = obj<number>(st.pts);
      const w = P.filter((x) => rank[x] === 1);
      const boom = st.kind === 'bomb' || st.kind === 'wordbomb';
      if (w.length === 0 || (w.length === P.length && P.length > 1)) return { ...nobody('모두 똑같아요 🤝', pts), unit: 'point', at };
      return {
        kind: 'win', stars: w, winners: w, delta: Object.fromEntries(P.map((x) => [x, pts[x] ?? 0])), unit: 'point', level: PLAIN_LEVEL, at,
        ...(boom && st.loser ? { whoWhy: String(st.loser), why: '펑! 💥' } : { why: st.kind === 'tug' ? tugWhy(st.tug as Tug) : '이번 판 1등' }),
      };
    }
    case 'practice': {
      if (winners.length === 0) return { ...nobody('이번 판은 아무도 없어요'), unit: 'none' };
      const r = obj<number[]>(st.rolls)[winners[0]] ?? [];
      return { kind: 'win', stars: winners, winners, delta: {}, unit: 'none', why: r.length ? `합 ${r.reduce((a, b) => a + b, 0)}` : '', level: 1 };
    }
    default:
      return null;
  }
}

/** 게임이 다 끝났을 때 1등. 결과판(FinalBoard)의 첫 줄과 같은 사람 */
function finalOf(st: Raw): Part | null {
  if (st.phase !== 'final') return null;
  const top = (score: Record<string, number>) => {
    const seats = Object.keys(score);
    const max = Math.max(...seats.map((x) => score[x]));
    return max > 0 ? seats.filter((x) => score[x] === max) : [];
  };
  const make = (w: string[], delta: Record<string, number>, unit: WinUnit, level?: WinLevel): Part | null => {
    if (w.length === 0) return null;
    const lv = level ?? levelOf(maxOf(delta, w));
    return { kind: 'final', stars: w, winners: w, delta, unit, why: '', level: Math.max(FINAL_MIN, lv) as WinLevel };
  };
  if (st.game === 'yacht') return make(arr<string>(st.winners), obj<number>(st.payout), 'chip');
  if (st.game === 'minigames') return make(top(obj<number>(st.total)), obj<number>(st.total), 'point', FINAL_MIN);
  if (st.game === 'liarfind' || st.game === 'chosung' || st.game === 'jjirit' || st.game === 'relay' || st.game === 'mywords' || st.game === 'mafia' || st.game === 'bodytalk' || st.game === 'kart' || st.game === 'bloom' || st.game === 'tank' || st.game === 'ring') return make(top(obj<number>(st.points)), obj<number>(st.points), 'point', FINAL_MIN);
  if (st.game === 'bunsik') { const n = arr<{ stars: number }>(st.days).reduce((x, d) => x + d.stars, 0); const all = Object.keys(obj<number[]>(st.did)); const part = n > 0 ? make(all, {}, 'none', n >= daysOf(st as never).length * 3 ? 4 : FINAL_MIN) : null; return part && { ...part, team: true }; }
  if (st.game === 'kimjang') { const n = arr<{ stars: number }>(st.bouts).reduce((x, d) => x + d.stars, 0); const all = Object.keys(obj<number[]>(st.did)); const part = n > 0 ? make(all, {}, 'none', n >= yardsOf(st as never).length * 3 ? 4 : FINAL_MIN) : null; return part && { ...part, team: true }; }
  if (st.game === 'cockpit') { const n = arr<{ stars: number }>(st.legs).reduce((x, d) => x + d.stars, 0); const all = Object.keys(obj<number[]>(st.did)); const part = n > 0 ? make(all, {}, 'none', n >= LEGS * 3 ? 4 : FINAL_MIN) : null; return part && { ...part, team: true }; }
  if (st.game === 'raid') { const r = st as unknown as RaidState; const n = r.over?.won ? raidStars(r) : 0; const part = n > 0 ? make(Object.keys(obj<number[]>(st.did)), {}, 'none', n >= 3 ? 4 : FINAL_MIN) : null; return part && { ...part, team: true }; }
  if (st.game === 'kong') { const n = kongStars(st as unknown as KongState); const part = n > 0 ? make(Object.keys(obj<number[]>(st.did)), {}, 'none', n >= 3 ? 4 : FINAL_MIN) : null; return part && { ...part, team: true }; }
  if (st.game === 'chuiniu' && st.s?.lose === 'dice') return make(top(obj<number>(st.alive)), {}, 'none', FINAL_MIN);
  const bank = obj<Chips>(st.bank);
  const start = obj<number>(st.startNet);
  const gain = Object.fromEntries(Object.keys(bank).map((x) => [x, bank[x].n - (bank[x].debt ?? 0) - (start[x] ?? bank[x].n)]));
  return make(top(gain), gain, 'chip');
}

/** 지금 상태에서 보일 승자. 판이 아직 안 끝났으면 null. now 는 판의 시계 (온라인은 서버 시각) */
export function winShow(state: unknown, now: number): WinShow | null {
  const st = state as Raw | null;
  if (!st || !st.game || !st.phase) return null;
  const last = st.phase === 'final';
  const p = last ? finalOf(st) : roundOf(st, now);
  if (!p) return null;
  const { net, ...part } = p;
  const amount = net ?? maxOf(part.delta, part.kind === 'caught' ? part.winners : part.stars);
  const star = part.stars[0];
  const chips = st.bank?.[star]?.n;
  // 번 뒤 숫자에서 번 만큼 빼면 이기기 전 배틀칩
  const before = part.unit === 'chip' && part.kind !== 'caught' && chips !== undefined ? chips - (part.delta[star] ?? 0) : undefined;
  const special = part.special ?? false;
  const level = part.level ?? (part.kind === 'none' ? 1 : winLevel(amount, before, special));
  return {
    ...part, special, level,
    key: `${st.game}:${st.session ?? 0}:${last ? 'final' : st.round ?? 0}`,
    at: part.at ?? st.phaseAt,
    ms: showMs(level, last ? undefined : RESULT[st.game] - holdMs(st)), hold: holdMs(st),
  };
}

/** 자리마다 배틀칩이 어디서 어디로 가나: 낸 사람 → 받은 사람 (칩 날아가는 그림) */
export function chipFlow(w: WinShow): { from: string[]; to: string[] } {
  if (w.unit !== 'chip' || w.kind === 'none') return { from: [], to: [] };
  const seats = Object.keys(w.delta);
  return { from: seats.filter((x) => w.delta[x] < 0), to: w.winners.filter((x) => (w.delta[x] ?? 0) > 0) };
}
