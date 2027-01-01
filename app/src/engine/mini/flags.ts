// 🚩 청기 백기: 깃발은 명령마다 「제자리」(가운데)에서 시작한다. 올리거나 · 내리거나 · 그대로 둔다.
// 명령 하나가 끝나면 맞았는지 보여 주는 동안 둘 다 제자리로 돌아온다 (가족 피드백 2026-12-22).
import type { MiniLevel } from '../miniMath';
import { picker } from './pick';
import { PLAIN, type Span } from './span';

/** 깃발 자리: 1 올림 · 0 제자리 · −1 내림 */
export type FlagPos = -1 | 0 | 1;
export interface FlagCmd {
  text: string;
  /** 명령이 끝날 때 있어야 할 자리: [청기, 백기] */
  want: [FlagPos, FlagPos];
  /** 명령이 보이기 시작하는 때 · 채점하는 때 (go 시작부터 ms) */
  from: number;
  to: number;
  /** 「~하지 마」 「~말고」 가 든 함정 */
  trap: boolean;
}

export const FLAG_LEAD_MS = 1_200;
/** 채점하고 둘 다 제자리로 돌아오는 시간 */
export const FLAG_REST_MS = 750;
const PLAN: Record<MiniLevel, { n: number; slow: number; fast: number }> = {
  easy: { n: 8, slow: 3_000, fast: 2_500 },
  normal: { n: 12, slow: 2_200, fast: 1_500 },
  hard: { n: 16, slow: 1_700, fast: 1_050 },
};
type Shape = 'one' | 'both' | 'cross' | 'dont' | 'other' | 'twist' | 'stay2';
/** 난이도마다 나오는 명령 모양 (많이 적힐수록 자주) */
const SHAPES: Record<MiniLevel, Shape[]> = {
  easy: ['one', 'one', 'one', 'one', 'one', 'one', 'both', 'dont'],
  normal: ['one', 'one', 'one', 'both', 'cross', 'cross', 'dont', 'dont', 'other', 'other'],
  hard: ['one', 'both', 'cross', 'cross', 'dont', 'other', 'other', 'twist', 'twist', 'stay2'],
};
const NAME = ['청기', '백기'];

const LEVELS: MiniLevel[] = ['easy', 'normal', 'hard'];
/** 긴 판의 i 번째 명령이 얼마나 빠른가 (0 느림 ~ 1 빠름): 열 개마다 한숨 돌리고 다시 빨라진다. 목숨제는 쉬지 않고 더 빨라진다 */
const rushOf = (i: number, n: number, life: boolean) => (i < n ? i / (n - 1) : life ? Math.min(2.1, 1 + (i - n) * 0.035) : 0.45 + ((i - n) % 10) * 0.065 + Math.min(0.3, Math.floor((i - n) / 10) * 0.05));
export function makeFlags(seed: number, lv: MiniLevel, sp: Span = PLAIN): FlagCmd[] {
  const p = picker(seed);
  const { n, slow, fast } = PLAN[lv];
  const out: FlagCmd[] = [];
  let t = FLAG_LEAD_MS;
  for (let i = 0; sp.ms ? t + 3_600 + FLAG_REST_MS <= sp.ms : i < n; i++) {
    // 긴 판: 한참 하면 한 단계 어려운 말도 섞인다
    const words = SHAPES[i >= n * 2 && i % 3 === 2 ? LEVELS[Math.min(2, LEVELS.indexOf(lv) + 1)] : lv];
    let c: Pick<FlagCmd, 'text' | 'want' | 'trap'>;
    // 첫 명령은 쉬운 것으로, 같은 말이 붙어 나오지 않게
    do { c = say(i === 0 ? 'one' : p.of(words), p.int(0, 1), p.chance(0.5) ? 1 : -1); } while (c.text === out[i - 1]?.text);
    const ms = Math.max(650, Math.round(slow + (fast - slow) * rushOf(i, n, sp.life))) + (c.text.length > 11 ? 250 : 0);
    out.push({ ...c, from: t, to: t + ms });
    t += ms + FLAG_REST_MS;
  }
  return out;
}

function say(shape: Shape, f: number, d: 1 | -1): Pick<FlagCmd, 'text' | 'want' | 'trap'> {
  const g = 1 - f;
  const back = -d as 1 | -1;
  const want: [FlagPos, FlagPos] = [0, 0];
  const go = (x: 1 | -1) => (x > 0 ? '올려!' : '내려!');
  const and = (x: 1 | -1) => (x > 0 ? '올리고' : '내리고');
  const not = (x: 1 | -1) => (x > 0 ? '올리지' : '내리지');
  switch (shape) {
    case 'one': want[f] = d; return { text: `${NAME[f]} ${go(d)}`, want, trap: false };
    case 'both': return { text: `둘 다 ${go(d)}`, want: [d, d], trap: false };
    case 'cross': want[f] = d; want[g] = back; return { text: `${NAME[f]} ${and(d)} ${NAME[g]} ${go(back)}`, want, trap: false };
    case 'dont': return { text: `${NAME[f]} ${not(d)} 마!`, want, trap: true };
    case 'other': want[g] = d; return { text: `${NAME[f]} 말고 ${NAME[g]} ${go(d)}`, want, trap: true };
    case 'twist': want[f] = back; return { text: `${NAME[f]} ${not(d)} 말고 ${go(back)}`, want, trap: true };
    default: return { text: `둘 다 ${not(d)} 마!`, want, trap: true };
  }
}

export const flagsMs = (cmds: FlagCmd[]) => (cmds.length ? cmds[cmds.length - 1].to + FLAG_REST_MS : FLAG_LEAD_MS);

/** 지금 몇 번째 명령이고, 고르는 중인지 채점 · 제자리로 가는 중인지 */
export function flagStep(cmds: FlagCmd[], t: number): { i: number; phase: 'ready' | 'ask' | 'rest' } {
  if (cmds.length === 0 || t < cmds[0].from) return { i: 0, phase: 'ready' };
  for (let i = cmds.length - 1; i >= 0; i--) if (t >= cmds[i].from) return { i, phase: t < cmds[i].to ? 'ask' : 'rest' };
  return { i: 0, phase: 'ready' };
}

/** 명령 하나의 점수: 틀리면 0, 맞으면 10 + 빠르기 0~5 (그대로 둬야 하는 것은 늘 13) */
export function flagPoints(c: FlagCmd, up: [FlagPos, FlagPos], lastTap: number | null): number {
  if (up[0] !== c.want[0] || up[1] !== c.want[1]) return 0;
  if (c.want[0] === 0 && c.want[1] === 0) return 13;
  const used = lastTap === null ? 1 : (lastTap - c.from) / (c.to - c.from);
  return 10 + Math.round(5 * Math.max(0, Math.min(1, 1.15 - used)));
}
