// 미니게임 마당 셈 (설계안 1-5, 6): 순위 · 점수 · 눈치게임 판정 · 폭탄 문제 · NPC
// 순수 함수만. 규칙 코드(minigames.ts) · NPC · 시험 · 화면이 같이 쓴다.
import { rngInt, rngNext } from './rng';
import type { NpcLevel } from './types';

export type MiniKind = 'reaction' | 'nunchi' | 'mash' | 'shake' | 'bomb' | 'vote' | 'balance' | 'stopwatch' | 'touch' | 'flags' | 'colors'
  | 'oddcolor' | 'mathrace' | 'meteor' | 'stack' | 'wordbomb';

export const KINDS: MiniKind[] = [
  'reaction', 'nunchi', 'mash', 'shake', 'bomb', 'vote', 'balance', 'stopwatch', 'touch', 'flags', 'colors',
  'oddcolor', 'mathrace', 'meteor', 'stack', 'wordbomb',
];
/** NPC 가 끼지 않는 게임 (가족 이야기 · 낱말을 가족이 심사해서, 설계안 1-5) */
export const HUMAN_ONLY: MiniKind[] = ['vote', 'balance', 'wordbomb'];
/** 한 명씩 해도 되는 게임 (폰 하나 모드, 설계안 2-6: 반응속도 · 연타 · 흔들기 + 같은 시드 코스) */
export const SOLO_KINDS: MiniKind[] = ['reaction', 'mash', 'shake', 'stopwatch', 'touch', 'flags', 'colors', 'oddcolor', 'mathrace', 'meteor', 'stack'];

export const KIND_INFO: Record<MiniKind, { title: string; emoji: string; how: string }> = {
  reaction: { title: '신호등 반응속도', emoji: '🚦', how: '빨강이 초록으로 바뀌는 순간 누르세요! 초록 전에 누르면 부정출발.' },
  nunchi: { title: '눈치게임', emoji: '👀', how: '1부터 차례로 숫자를 눌러요. 0.3초 안에 둘이 같이 누르면 둘 다 탈락, 끝까지 못 누른 사람도 탈락!' },
  mash: { title: '연타왕', emoji: '👆', how: '10초 동안 버튼을 최대한 많이 누르세요!' },
  shake: { title: '흔들기왕', emoji: '📳', how: '10초 동안 폰을 힘껏 흔드세요! (폰을 꼭 쥐고)' },
  bomb: { title: '폭탄 돌리기', emoji: '💣', how: '폭탄을 받으면 셈 문제를 맞혀서 다음 사람에게 넘겨요. 언제 터질지 몰라요!' },
  vote: { title: '우리 가족 투표', emoji: '🗳️', how: '질문에 맞는 사람을 몰래 골라요. 가장 많이 뽑힌 사람을 고른 사람이 이겨요.' },
  balance: { title: '밸런스 게임', emoji: '⚖️', how: '둘 중 하나를 골라요. 적게 고른 쪽이 져요!' },
  stopwatch: { title: '스톱워치 멈추기', emoji: '⏱', how: '목표 시간에 딱 맞춰 멈춰요! 3초 뒤에는 숫자가 가려져요. 마음속으로 세어요.' },
  touch: { title: '숫자 터치', emoji: '🔢', how: '1부터 25까지 차례로 빨리 눌러요. 30초 안에!' },
  flags: { title: '청기 백기', emoji: '🚩', how: '말하는 대로 깃발을 올리고 내려요. 「~하지 마!」는 그대로 둬요.' },
  colors: { title: '색깔 함정', emoji: '🎨', how: '글자가 아니라 글자 「색」을 눌러요! 20초 동안 맞히면 +1, 틀리면 −1.' },
  oddcolor: { title: '다른 색깔 찾기', emoji: '🔍', how: '한 칸만 색이 살짝 달라요. 찾아서 눌러요! 갈수록 칸이 많아지고 색이 비슷해져요. 20초 동안 몇 개?' },
  mathrace: { title: '암산 레이스', emoji: '🧮', how: '셈 문제를 20초 동안 최대한 많이! 맞히면 +1, 틀리면 −1.' },
  meteor: { title: '운석 피하기', emoji: '☄️', how: '가고 싶은 곳을 누르고 있으면 우주선이 따라가요. 떨어지는 운석을 피해 오래 버텨요!' },
  stack: { title: '시루떡 쌓기', emoji: '🍰', how: '왔다 갔다 하는 떡을 눌러서 떨어뜨려요. 삐져나온 만큼 잘려요. 높이 쌓아요!' },
  wordbomb: { title: '폭탄 낱말 돌리기', emoji: '🧨', how: '폭탄을 받으면 주제에 맞는 낱말을 써서 넘겨요. 가족이 👍 👎 로 심사해요. 언제 터질지 몰라요!' },
};

// ── 순위와 점수 ──
/**
 * 값으로 순위를 매긴다 (값이 클수록 위). 같은 값은 같은 순위 (1, 1, 3 …).
 * 점수 = 나보다 아래 순위인 사람 수.
 */
export function rankBy(values: Record<string, number>): { rank: Record<string, number>; pts: Record<string, number> } {
  const seats = Object.keys(values);
  const rank: Record<string, number> = {};
  const pts: Record<string, number> = {};
  for (const s of seats) {
    rank[s] = 1 + seats.filter((x) => values[x] > values[s]).length;
    pts[s] = seats.filter((x) => values[x] < values[s]).length;
  }
  return { rank, pts };
}

/** 반응속도: 빠를수록 위. 부정출발 · 안 누름은 꼴찌 (설계안 13장) */
export const REACTION_FALSE = -1;
export const REACTION_NONE = -2;
/** 이보다 빠르면 예측한 것으로 보고 부정출발 (육상 규칙과 같다) */
export const REACTION_MIN_MS = 100;
export const REACTION_MAX_MS = 3000;
export function reactionValue(ms: number | undefined): number {
  if (ms === undefined || ms === REACTION_NONE) return -1_000_000;
  if (ms === REACTION_FALSE) return -1_000_000;
  return -ms;
}

/** 화면에서 재는 반응 시간: 초록이 실제로 그려진 때부터 누른 때까지. 초록 전에 누르면 부정출발 */
export function reactionResult(greenPaintAt: number | null, tapAt: number): number {
  if (greenPaintAt === null || tapAt < greenPaintAt) return REACTION_FALSE;
  const ms = Math.round(tapAt - greenPaintAt);
  return ms < REACTION_MIN_MS ? REACTION_FALSE : Math.min(ms, REACTION_MAX_MS);
}

/** 연타: 1초에 25번이 넘으면 무시 → 앞 탭과 40ms 넘게 떨어진 것만 센다 */
export const MASH_GAP_MS = 40;
export const MASH_MAX = 250;
export function countTaps(times: number[]): number {
  let n = 0;
  let last = -Infinity;
  for (const t of [...times].sort((a, b) => a - b)) {
    if (t - last >= MASH_GAP_MS) {
      n++;
      last = t;
    }
  }
  return Math.min(n, MASH_MAX);
}

/** 흔들기: 흔든 세기(중력을 뺀 가속도, m/s²)가 문턱을 넘을 때 1번. 한 번 넘으면 0.12초 쉰다 */
export const SHAKE_THRESHOLD = 13;
export const SHAKE_REST_MS = 120;
export const SHAKE_MAX = 100;
export function countShakes(samples: { t: number; a: number }[]): number {
  let n = 0;
  let last = -Infinity;
  let armed = true;
  for (const s of samples) {
    if (s.a < SHAKE_THRESHOLD * 0.5) armed = true;
    if (armed && s.a >= SHAKE_THRESHOLD && s.t - last >= SHAKE_REST_MS) {
      n++;
      last = s.t;
      armed = false;
    }
  }
  return Math.min(n, SHAKE_MAX);
}

// ── 눈치게임 판정 (설계안 1-5 · 13장: 동시 판정 0.3초) ──
export const NUNCHI_SAME_MS = 300;

export interface Press {
  seat: string;
  /** 서버 시각 */
  at: number;
}

export interface NunchiGroup {
  /** 이 무리가 누른 숫자 */
  n: number;
  seats: string[];
  at: number;
  /** 둘 이상이 0.3초 안에 같이 눌렀다 */
  clash: boolean;
}

/**
 * 누른 시각 순서로 줄 세워 판정한다. 받은 순서와 상관없이 같은 결과가 나온다.
 * 앞 사람과 0.3초 안에 누르면 같은 무리 → 둘 다(모두) 탈락, 그 숫자는 다음 사람이 다시 누른다.
 */
export function judgeNunchi(presses: Press[]): NunchiGroup[] {
  const sorted = [...presses].sort((a, b) => a.at - b.at || (a.seat < b.seat ? -1 : 1));
  const groups: NunchiGroup[] = [];
  let lastAt = -Infinity;
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && p.at - lastAt < NUNCHI_SAME_MS) {
      g.seats.push(p.seat);
      g.clash = true;
    } else {
      const n = groups.filter((x) => !x.clash).length + 1;
      groups.push({ n, seats: [p.seat], at: p.at, clash: false });
    }
    lastAt = p.at;
  }
  // 무리가 부딪혀서 숫자가 비면 뒤 무리의 숫자를 당긴다
  let n = 1;
  for (const g of groups) {
    g.n = n;
    if (!g.clash) n++;
  }
  return groups;
}

// ── 폭탄 문제 ──
export interface Quiz {
  a: number;
  op: '+' | '-' | '×';
  b: number;
  choices: number[];
}

export const quizAnswer = (q: Pick<Quiz, 'a' | 'op' | 'b'>) => (q.op === '+' ? q.a + q.b : q.op === '-' ? q.a - q.b : q.a * q.b);

/** 아이도 어르신도 풀 수 있는 셈: 20 안쪽 더하기 · 빼기, 구구단. 보기 넷 */
export function makeQuiz(rng0: number): { quiz: Quiz; rng: number } {
  let rng = rng0;
  const pick = (lo: number, hi: number) => {
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    return r.value;
  };
  const kind = pick(0, 2);
  let a: number;
  let b: number;
  let op: Quiz['op'];
  if (kind === 0) { a = pick(2, 15); b = pick(2, 20 - a > 2 ? 20 - a : 3); op = '+'; }
  else if (kind === 1) { a = pick(6, 20); b = pick(1, a - 1); op = '-'; }
  else { a = pick(2, 9); b = pick(2, 9); op = '×'; }
  const ans = quizAnswer({ a, op, b });
  const set = new Set<number>([ans]);
  for (let guard = 0; set.size < 4 && guard < 50; guard++) {
    const d = pick(1, op === '×' ? 9 : 4) * (pick(0, 1) === 0 ? -1 : 1);
    if (ans + d >= 0) set.add(ans + d);
  }
  for (let x = ans + 5; set.size < 4; x++) set.add(x);
  // 보기 순서 섞기
  const choices = [...set];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = pick(0, i);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { quiz: { a, op, b, choices }, rng };
}

// ── NPC (설계안 1-5: 반응속도는 쉬움 450±120ms, 보통 330±80ms, 어려움 250±50ms) ──
/** 정규분포 (Box–Muller) */
export function normal(rng0: number, mean: number, sd: number): { value: number; rng: number } {
  const u1 = rngNext(rng0);
  const u2 = rngNext(u1.state);
  const z = Math.sqrt(-2 * Math.log(Math.max(u1.value, 1e-9))) * Math.cos(2 * Math.PI * u2.value);
  return { value: mean + sd * z, rng: u2.state };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function npcReaction(level: NpcLevel, rng: number): { ms: number; rng: number } {
  const [m, sd] = level === 'easy' ? [450, 120] : level === 'normal' ? [330, 80] : [250, 50];
  const r = normal(rng, m, sd);
  return { ms: Math.round(clamp(r.value, 160, REACTION_MAX_MS)), rng: r.rng };
}

/** 10초 연타 횟수 (사람은 보통 1초에 6~8번) */
export function npcMash(level: NpcLevel, rng: number): { n: number; rng: number } {
  const m = level === 'easy' ? 55 : level === 'normal' ? 68 : 80;
  const r = normal(rng, m, 12);
  return { n: Math.round(clamp(r.value, 10, MASH_MAX)), rng: r.rng };
}

/** 10초 흔들기 횟수 */
export function npcShake(level: NpcLevel, rng: number): { n: number; rng: number } {
  const m = level === 'easy' ? 20 : level === 'normal' ? 27 : 33;
  const r = normal(rng, m, 6);
  return { n: Math.round(clamp(r.value, 3, SHAKE_MAX)), rng: r.rng };
}

/** 폭탄 문제를 푸는 시간과 맞힐 확률 */
export function npcQuiz(level: NpcLevel, rng0: number): { ms: number; right: boolean; rng: number } {
  const [lo, hi, miss] = level === 'easy' ? [3000, 6000, 20] : level === 'normal' ? [1800, 4000, 10] : [1000, 2500, 3];
  const t = rngInt(rng0, lo, hi);
  const m = rngInt(t.state, 1, 100);
  return { ms: t.value, right: m.value > miss, rng: m.state };
}

/**
 * 눈치게임 NPC 가 누를 시각 (시작부터 ms).
 * 쉬움은 아무 때나, 보통 · 어려움은 남이 막 누른 순간을 피한다 (규칙 코드가 tick 에서 미룬다).
 */
export function npcNunchiDelay(level: NpcLevel, rng: number): { ms: number; rng: number } {
  const [lo, hi] = level === 'easy' ? [600, 9000] : level === 'normal' ? [800, 8000] : [700, 7000];
  const r = rngInt(rng, lo, hi);
  return { ms: r.value, rng: r.state };
}
