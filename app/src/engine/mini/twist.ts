// 🎪 돌발 규칙 (오빠가 고름 2026-12-31 「미니게임 반복성 저감」): 판이 시작될 때 가끔 한 판짜리 규칙이 튀어나온다.
// 지키는 것 셋:
//   ① 모두에게 똑같이: 심판이 하나를 정해 상태(tw)에 적고, 사람도 NPC 도 같은 규칙으로 한다. 누구를 골라 괴롭히지 않는다.
//   ② 한 판에 하나만. 시작 전에 크게 알려 주고(소개가 그만큼 길다) 하는 동안에도 위에 늘 보인다.
//   ③ 기록은 그대로: 바뀐 규칙에서 나올 수 있는 점수까지만 받는다(clampResult).
// 새 규칙을 더하려면 TWISTS 에 한 칸(붙는 게임과 글), 게임 쪽에서 st.tw 를 본다. NPC 가 힘들어지는 만큼은 HARDER 에.
import { type MiniKind, type MiniLevel, KINDS } from '../miniMath';
import type { Pick } from './pick';

export type TwistId = 'double' | 'fast' | 'mirror' | 'dark' | 'flip' | 'gray' | 'blind' | 'fever' | 'swap' | 'trick' | 'hop' | 'minor' | 'wide' | 'nine'
  | 'crack' | 'ammo' | 'heart' | 'storm' | 'iron' | 'mono' | 'moon' | 'balls' | 'rainbow' | 'twin' | 'bull' | 'huge';

interface Twist {
  emoji: string;
  title: string;
  /** 한 줄 설명. 게임마다 다르면 표로 (없는 게임은 all) */
  text: string | ({ all: string } & Partial<Record<MiniKind, string>>);
  kinds: readonly MiniKind[];
  /** 난이도나 사람 수에 따라 안 어울릴 때 */
  ok?: (kind: MiniKind, lv: MiniLevel, people: number) => boolean;
}

export const TWISTS: Record<TwistId, Twist> = {
  double: { emoji: '🎁', title: '점수 두 배', text: '이번 판은 받는 점수가 모두 두 배예요!', kinds: KINDS },
  fast: { emoji: '⚡', title: '1.5배 빠르게', text: { all: '모든 것이 1.5배 빨라요! 정신 바짝 차려요.', flags: '명령이 1.5배 빨라요! 정신 바짝 차려요.', stack: '떡이 1.5배 빨리 왔다 갔다 해요!', firework: '불꽃이 1.5배 빨리 올라가요! 눈을 떼지 마요.', fishing: '물고기도 줄도 1.5배 빨라요! 정신 바짝 차려요.' }, kinds: ['meteor', 'sky', 'stack', 'bricks', 'flags', 'firework', 'fishing'], ok: (k, lv) => k !== 'firework' || lv !== 'hard' },
  mirror: {
    emoji: '🪞', title: '좌우 반대',
    text: { all: '왼쪽으로 움직이면 오른쪽으로 가요!', pinball: '왼쪽을 누르면 오른쪽 방망이가 움직여요!', rhythm: '빨강 「쿵」은 오른쪽, 파랑 「덕」은 왼쪽을 쳐요!', duel: '◀ 를 누르면 오른쪽, ▶ 를 누르면 왼쪽으로 가요!', golf: '당긴 쪽의 왼쪽과 오른쪽이 바뀌어서 날아가요!', firework: '왼쪽 대포를 누르면 오른쪽 대포가 나가요!' },
    kinds: ['meteor', 'sky', 'bricks', 'war', 'pinball', 'rhythm', 'duel', 'golf', 'firework'], ok: (k, lv) => k !== 'rhythm' || lv !== 'easy',
  },
  dark: { emoji: '🔦', title: '깜깜한 밤', text: '불이 꺼졌어요! 손전등이 비추는 곳만 환하게 보여요.', kinds: ['touch', 'pairs', 'sachun', 'golf', 'stack', 'sling', 'patch', 'zoo', 'tangram', 'dishes'] },
  flip: {
    emoji: '🙃', title: '거꾸로 세상',
    text: { all: '판이 거꾸로 뒤집혔어요!', stack: '떡이 아래로 아래로 쌓여요!', mathrace: '문제가 거꾸로 나와요! 6과 9를 조심해요.', bomb: '문제가 거꾸로 나와요! 6과 9를 조심해요.', touch: '숫자판이 거꾸로예요! 6과 9를 조심해요.', sudoku: '숫자판이 거꾸로예요!', flags: '도우미가 물구나무를 섰어요! 올리고 내리는 건 도우미 기준이에요.', colors: '글자가 거꾸로 나와요!' },
    kinds: ['touch', 'colors', 'mathrace', 'sudoku', 'stack', 'flags', 'bomb'],
  },
  gray: { emoji: '🎞️', title: '흑백 영화', text: { all: '색이 모두 사라졌어요! 그림만 보고 찾아요.', oddcolor: '색이 모두 사라졌어요! 밝기만 보고 찾아요.', firework: '색이 모두 사라졌어요! 불꽃에 그려진 무늬를 보고 이어요.' }, kinds: ['oddcolor', 'pairs', 'sachun', 'dishes', 'firework'], ok: (k, lv) => k !== 'pairs' || lv !== 'hard' },
  blind: { emoji: '🙈', title: '안 보여 줘요', text: { all: '처음부터 안 보여 줘요!', stopwatch: '처음부터 숫자가 가려져 있어요. 마음속으로 세어요!', pairs: '이번에는 미리 안 보여 줘요. 뒤집어 가며 외워요!', tug: '매듭이 손에 닿기 전에 사라져요! 「영차」 소리에 맞춰 당겨요.' }, kinds: ['stopwatch', 'pairs', 'tug'] },
  fever: { emoji: '🔥', title: '끝까지 피버', text: { all: '처음부터 끝까지 피버! 한 번이 두 번이에요.' }, kinds: ['mash', 'shake'] },
  swap: { emoji: '👐', title: '왼손 오른손', text: '왼쪽과 오른쪽을 번갈아 눌러야 올라가요!', kinds: ['mash'], ok: (_k, lv) => lv !== 'hard' },
  trick: { emoji: '🤡', title: '속임수 잔치', text: '가짜 불이 쉴 새 없이 켜져요! 초록일 때만 눌러요.', kinds: ['reaction'] },
  hop: { emoji: '🐇', title: '아무에게나 폴짝', text: '폭탄이 다음 사람이 아니라 아무에게나 튀어요!', kinds: ['bomb', 'wordbomb'], ok: (_k, _lv, n) => n >= 3 },
  minor: { emoji: '🐜', title: '적은 쪽이 이겨요', text: { all: '적게 고른 쪽이 이겨요! 남들이 안 고를 것을 골라요.', vote: '가장 적게 뽑힌 사람을 고른 사람이 이겨요!' }, kinds: ['vote', 'balance'], ok: (_k, _lv, n) => n >= 3 },
  wide: { emoji: '😳', title: '스치기만 해도 쾅', text: '0.7초 안에 같이 누르면 부딪혀요! 넉넉히 떨어져서 눌러요.', kinds: ['nunchi'] },
  nine: { emoji: '9️⃣', title: '오늘은 아홉', text: '열이 아니라 같은 과일이 딱 아홉 개일 때 종을 쳐요!', kinds: ['bell'] },
  crack: { emoji: '🧊', title: '금이 쩍쩍', text: '처음부터 얼음에 금이 잔뜩 갔어요! 조심조심.', kinds: ['ice'] },
  ammo: { emoji: '☃️', title: '눈이 펑펑', text: '눈뭉치 셋을 들고 시작하고, 차례마다 하나씩 더 생겨요!', kinds: ['snow'] },
  heart: { emoji: '💔', title: '하트는 딱 하나', text: '모두 하트 하나로 시작해요. 한 번도 다치면 안 돼요!', kinds: ['ice', 'snow', 'war'] },
  storm: { emoji: '🌪️', title: '태풍 부는 날', text: '차례마다 아주 센 바람이 불어요! 바람을 꼭 봐요.', kinds: ['siege'] },
  iron: { emoji: '⚙️', title: '모두 무쇠알', text: '무거운 무쇠알을 차례마다 쓸 수 있어요!', kinds: ['flick'] },
  mono: { emoji: '✏️', title: '연필 하나로', text: '색이 없어요! 까만 연필 하나로만 그려요.', kinds: ['draw'] },
  moon: { emoji: '🌙', title: '달나라에서', text: '여기는 달나라! 감자가 둥실둥실 멀리 날아가요.', kinds: ['sling'] },
  balls: { emoji: '🎱', title: '공이 우르르', text: { all: '공이 셋씩 나와요!', bricks: '공이 셋씩 나와요! 하나라도 살리면 돼요.', pinball: '공이 둘씩 떨어져요! 바쁘게 쳐요.' }, kinds: ['bricks', 'pinball'] },
  rainbow: { emoji: '🌈', title: '무지개 방울', text: '세 번째 방울마다 무지개 방울이에요! 아무 색에나 붙어요.', kinds: ['bubble'] },
  twin: { emoji: '👯', title: '쌍둥이 불꽃', text: '한 번 쏘면 불꽃이 둘씩 올라가요! 하나씩 톡, 톡 터뜨려요.', kinds: ['firework'] },
  bull: { emoji: '🐂', title: '황소 대잔치', text: '기합이 두 배 넘게 빨리 차요! 황소가 자꾸자꾸 나와서 도와줘요.', kinds: ['tug'] },
  huge: { emoji: '🐋', title: '큰 놈만 문다', text: '오늘은 큰 놈만 물어요! 엄청 큰 놈도 세 번이나 와요. 천천히 밀당해요.', kinds: ['fishing'] },
};
export const TWIST_IDS = Object.keys(TWISTS) as TwistId[];
export const isTwist = (v: unknown): v is TwistId => typeof v === 'string' && v in TWISTS;
export const twistText = (id: TwistId, kind: MiniKind | ''): string => { const { text } = TWISTS[id]; return typeof text === 'string' ? text : (kind && text[kind]) || text.all; };

/** 판(boards.ts)과 안 어울리는 돌발 규칙: 글이 안 맞거나, 둘이 겹치면 못 하게 어렵다. 굴은 너무 빠르고, 도깨비떡은 안 그래도 안 보인다 */
export const clash = (id: TwistId, kind: MiniKind, bd: number): boolean => bd > 0 && (id === 'gray' ? kind === 'oddcolor' : id === 'swap' ? bd === 2 : id === 'fast' ? kind === 'meteor' || (kind === 'stack' && bd === 1)
  : id === 'dark' ? kind === 'stack' && bd === 4 : id === 'flip' ? kind === 'bomb' || (kind === 'touch' && (bd === 2 || bd === 5)) : id === 'crack' ? kind === 'ice' && bd === 4 : false);
/** 이 판에 나올 수 있는 것 */
export const twistsFor = (kind: MiniKind, lv: MiniLevel, people: number, bd = 0): TwistId[] =>
  TWIST_IDS.filter((id) => { const t = TWISTS[id]; return t.kinds.includes(kind) && !clash(id, kind, bd) && (!t.ok || t.ok(kind, lv, people)); });

// ═══ 얼마나 자주 ═══
/** 첫 판에 나올 확률 · 안 나온 판마다 이만큼 더 (5판이면 두 번쯤) */
const FIRST = 0.3; const MORE = 0.2;
/** 한 판짜리 게임에서는 */
const ONE = 0.45;
/** 마지막 판의 돌발은 이만큼이 「점수 두 배」: 끝까지 모른다 */
const LAST_DOUBLE = 0.6;
/** 요즘 나온 것은 이만큼 쉰다 */
export const TWIST_REST = 6;

/** 이번 판의 돌발 규칙을 뽑는다. '' 이면 그냥 판. past = 이번 게임의 지난 판들 (안 나온 판은 '-'), tired = 요즘 나온 것 (오래된 것부터) */
export function drawTwist(kind: MiniKind, lv: MiniLevel, people: number, round: number, rounds: number, past: string[], tired: string[], p: Pick, bd = 0): TwistId | '' {
  const list = twistsFor(kind, lv, people, bd); if (!list.length) return '';
  let dry = 0; while (dry < past.length && past[past.length - 1 - dry] === '-') dry++;
  const last = rounds > 1 && round >= rounds;
  // 세 판 넘게 하는데 끝까지 하나도 안 나왔으면 마지막 판에는 꼭
  const must = last && rounds >= 3 && !past.some((x) => x !== '-');
  if (!p.chance(must ? 1 : rounds === 1 ? ONE : FIRST + MORE * dry)) return '';
  if (last && p.chance(LAST_DOUBLE)) return 'double';
  // 그 게임만의 규칙을 먼저: 「두 배」는 다른 것이 없거나 가끔만. 방금 나온 것은 빼고, 요즘 안 나온 것부터
  const own = list.filter((x) => x !== 'double' && x !== tired[tired.length - 1]); if (!own.length || p.chance(0.15)) return 'double';
  const age = (x: TwistId) => tired.lastIndexOf(x); const low = Math.min(...own.map(age)); return p.of(own.filter((x) => age(x) === low));
}

// ═══ 셈에 쓰는 수 ═══
/** 빠르게: 놀이 시계가 이만큼 빨리 간다 (판은 그만큼 일찍 끝난다) */
export const PACE = 1.5;
export const paceOf = (tw: string): number => (tw === 'fast' ? PACE : 1);
/** 점수 두 배 */
export const timesOf = (tw: string): number => (tw === 'double' ? 2 : 1);
/** 눈치게임: 이 안에 같이 누르면 부딪힌다 */
export const sameMs = (tw: string): number => (tw === 'wide' ? 700 : 300);
/** 종: 몇 개를 만드나 */
export const goalOf = (tw: string): number => (tw === 'nine' ? 9 : 10);

/**
 * NPC 에게 이 규칙이 얼마나 힘든가 (1 보다 작으면 못하고, 크면 잘한다). 사람과 같은 규칙으로 겨루게 NPC 의 결과에 곱한다.
 * 공 · 달나라 · 무지개 · 큰 놈과 빠른 벽돌 · 시루떡은 로봇으로 재서 맞췄고 (miniTwist.test.ts), 나머지는 사람 손을 어림했다.
 */
const HARDER: Partial<Record<TwistId, number | ({ all: number } & Partial<Record<MiniKind, number>>)>> = {
  fast: { all: 0.85, bricks: 0.88, stack: 0.7 }, balls: { all: 1.7, pinball: 1.6 }, rainbow: 1.35, moon: 0.9, huge: 1.32,
  mirror: { all: 0.8, golf: 0.9, rhythm: 0.85, firework: 0.92 }, dark: { all: 0.85, golf: 0.95, stack: 0.8 }, flip: { all: 0.85, mathrace: 0.8, stack: 0.9, sudoku: 0.8 }, gray: { all: 0.85, sachun: 0.95, firework: 0.9 },
  blind: { all: 0.75, pairs: 1, tug: 0.85 }, swap: 0.85, trick: 0.8,
};
export function skillOf(tw: string, kind: MiniKind | ''): number {
  const v = isTwist(tw) ? HARDER[tw] : undefined; return v === undefined ? 1 : typeof v === 'number' ? v : (kind && v[kind]) || v.all;
}
