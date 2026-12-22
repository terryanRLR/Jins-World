// 업적과 칭호 (설계안 7-1)
// 순수 코드: 방의 공개 상태(state)와 내 자리만 보고 「이번에 무엇을 해냈나」를 고른다.
// 저장(폰 · 서버)은 profile/progress.ts 와 net/profiles.ts 가 한다.
import type { LogEntry } from './types';
import { COLOR_JOKER } from './onecardMath';

export interface AchDef {
  id: string;
  title: string;
  emoji: string;
  /** 얻는 법 (화면에 보인다) */
  how: string;
  /** 이 횟수를 채우면 얻는다 */
  need: number;
}

export const ACHIEVEMENTS: AchDef[] = [
  { id: 'bjgod', title: '블랙잭 귀신', emoji: '👻', how: '블랙잭으로 5번 이기기', need: 5 },
  { id: 'greedy', title: '욕심쟁이', emoji: '🤑', how: '블랙잭에서 3판 연속 버스트', need: 1 },
  { id: 'liedet', title: '거짓말 탐지기', emoji: '🕵️', how: '추이니우에서 카이 성공 5번', need: 5 },
  { id: 'bluff', title: '허풍선이', emoji: '🎈', how: '추이니우에서 내 컵에 없는 눈을 불러서 이기기', need: 1 },
  { id: 'joker', title: '조커 피해자', emoji: '🃏', how: '원카드에서 컬러 조커 공격 받기', need: 1 },
  { id: 'flash', title: '번개손', emoji: '⚡', how: '반응속도 평균 230ms 미만', need: 1 },
  { id: 'math', title: '수학 천재', emoji: '🧮', how: '주사위 마당에서 목표 숫자를 딱 맞추기 3번', need: 3 },
  { id: 'loan', title: '가족 은행 단골', emoji: '🏦', how: '가족 대출 3번', need: 3 },
  { id: 'tomato', title: '토마토 투수', emoji: '🍅', how: '토마토 50개 던지기', need: 50 },
];

export const achById = (id: string): AchDef | undefined => ACHIEVEMENTS.find((a) => a.id === id);

/** 이름 아래에 붙는 칭호 글 (모르는 id 면 빈 글) */
export function titleText(id: string | undefined): string {
  const a = id ? achById(id) : undefined;
  return a ? `${a.emoji} ${a.title}` : '';
}

export const FLASH_MS = 230;
const BJ_BUST_STREAK = 3;

/** 방 하나를 보는 동안 기억하는 것 (어떤 기록을 이미 봤나 · 연속 버스트) */
export interface Tracker {
  started: boolean;
  seen: Set<string>;
  streak: number;
}

export const newTracker = (): Tracker => ({ started: false, seen: new Set(), streak: 0 });

// 화면에 오는 상태는 게임마다 모양이 달라서, 필요한 칸만 느슨하게 읽는다
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyState = { game?: string; log?: LogEntry[]; [k: string]: any };

/** 기록 줄마다 고유한 이름. 같은 순간에 같은 줄이 두 번 있으면 (대출 두 번) 번호를 붙인다 */
function signatures(log: LogEntry[]): string[] {
  const count = new Map<string, number>();
  return log.map((e) => {
    const base = `${e.at}:${e.kind}:${(e.seats ?? []).join(',')}:${e.n ?? ''}`;
    const k = count.get(base) ?? 0;
    count.set(base, k + 1);
    return `${base}#${k}`;
  });
}

function wasProxy(st: AnyState, me: string): boolean {
  if (st.proxy && typeof st.proxy === 'object' && st.proxy[me] === true) return true;
  return st.players?.[me]?.proxy === true;
}

/**
 * 새로 생긴 기록 줄을 보고 내가 해낸 일의 id 목록을 돌려준다 (같은 id 가 여러 번 나올 수 있다).
 * 처음 부를 때는 이미 있던 기록을 「본 것」으로만 표시한다 (들어오기 전 일은 세지 않는다).
 * 상태를 봐야 하는 일은 그 줄이 가장 최근 순간일 때만 센다 (늦게 받은 옛 줄을 지금 상태로 잘못 세지 않게).
 */
export function scan(t: Tracker, st: AnyState, me: string): string[] {
  const log = st.log ?? [];
  const sigs = signatures(log);
  if (!t.started) {
    t.started = true;
    for (const s of sigs) t.seen.add(s);
    return [];
  }
  const latest = log.reduce((m, e) => Math.max(m, e.at), 0);
  const out: string[] = [];
  log.forEach((e, i) => {
    if (t.seen.has(sigs[i])) return;
    t.seen.add(sigs[i]);
    const fresh = e.at >= latest;
    const mine = (e.seats ?? []).includes(me);
    switch (e.kind) {
      case 'loan':
        if (mine) out.push('loan');
        break;
      case 'bjres': {
        if (!fresh || st.game !== 'blackjack' || wasProxy(st, me)) break;
        const hands: { outcome?: string }[] = st.players?.[me]?.hands ?? [];
        if (!st.participants?.includes(me) || hands.length === 0) break;
        if (hands.some((h) => h.outcome === 'bj')) out.push('bjgod');
        if (hands.some((h) => h.outcome === 'bust')) {
          t.streak += 1;
          if (t.streak >= BJ_BUST_STREAK) { out.push('greedy'); t.streak = 0; }
        } else t.streak = 0;
        break;
      }
      case 'cres': {
        if (!fresh || st.game !== 'chuiniu' || wasProxy(st, me)) break;
        const winner = e.seats?.[0];
        if (winner !== me) break;
        if (st.caller === me) out.push('liedet');
        if (st.bidder === me && st.counts?.[me] === 0) out.push('bluff');
        break;
      }
      case 'otake': {
        if (!fresh || st.game !== 'onecard' || e.seats?.[0] !== me || wasProxy(st, me)) break;
        const pile: number[] = st.pile ?? [];
        if (pile[pile.length - 1] === COLOR_JOKER) out.push('joker');
        break;
      }
      case 'mres': {
        if (!fresh || st.game !== 'minigames' || st.kind !== 'reaction' || wasProxy(st, me)) break;
        const ms = st.res?.[me];
        if (typeof ms === 'number' && ms >= 0 && ms < FLASH_MS) out.push('flash');
        break;
      }
      case 'dwin':
      case 'carry': {
        if (!fresh || st.game !== 'dice' || st.s?.mode !== 'target' || wasProxy(st, me)) break;
        const p = st.players?.[me];
        if (st.participants?.includes(me) && typeof p?.value === 'number' && p.value === st.target) out.push('math');
        break;
      }
      default:
        break;
    }
  });
  return out;
}
