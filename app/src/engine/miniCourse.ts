// 같은 시드 코스 (확장안 4-3 · 4-5 · 5-1): 한 명씩 자기 폰에서 하는 「가 길」 미니게임의 문제 · 시간 · 점수 · NPC.
// 심판은 시드 하나와 난이도만 상태에 넣는다. 모두의 폰이 그 시드로 똑같은 코스를 만들어 각자 재고 결과 숫자만 보낸다.
// 새 게임은 COURSE 에 한 칸을 더한다 (문제 만들기는 engine/mini/<게임>.ts). 순수 함수만.
import { type Pick, picker } from './mini/pick';
import { PLAIN, type Span, manyFor } from './mini/span';
import { type FlagCmd, flagsMs, makeFlags } from './mini/flags';
import { BR_MS, bricksMax } from './mini/bricks';
import { SD_MS, sideMax } from './mini/sidedish';
import { type Sudoku, SK_MS, sudokuMax, sudokuSet } from './mini/sudoku';
import { PT_MS, PT_POINT, type Puzzle, patchMax, patchPack, patchSet } from './mini/patch';
import { SHOT_MAX, golfNpc, golfPack, golfPlan, golfSet, golfShots, type Hole } from './mini/golf';
import { PR_MS, pairMax, pairPack, pairSet, pairsNpc, type PairBoard } from './mini/pairs';
import { SC_MS, sachunMax, sachunNpc, sachunPack, sachunSet, type ScBoard } from './mini/sachun';
import { SL_MS, slingMax, slingNpc, slingSet, type Tower } from './mini/sling';
import { FI_MS, fishMax, fishNpc, makeLake, type Lake } from './mini/fishing';
import { SKY_MS, skyCourse, skyMax } from './mini/sky';
import { makeRhythm, rhNotes, rhythmMax, rhythmNpc, type Rhythm } from './mini/rhythm';
import { FW_MS, fwMax, fwNpc, fwOpen, makeFirework, type FwCourse } from './mini/firework';
import { meteorCourse, meteorMax, meteorPlan, meteorRich } from './mini/meteor';
import {
  type MiniKind, type MiniLevel, type Quiz, CAUGHT, FEVER_MS, LOOK_GRACE_MS, MASH_MAX, REACTION_MISS_MS, REACTION_MIN_MS, REACTION_TRIES, SHAKE_MAX, countShakes, countTaps, hasFever, makeQuiz, normal, withFever,
  npcMash, npcReaction, npcShake, reactionAvg,
} from './miniMath';
import { boardOf } from './mini/boards';
import { paceOf, skillOf } from './mini/twist';
import type { NpcLevel } from './types';

export type CourseKind = Exclude<MiniKind, 'nunchi' | 'bomb' | 'vote' | 'balance' | 'wordbomb' | 'ice' | 'snow' | 'siege' | 'flick' | 'war' | 'duel' | 'zoo' | 'pinball' | 'bubble' | 'tangram' | 'bell' | 'draw' | 'tug'>;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const by = <T>(lv: MiniLevel, easy: T, mid: T, hard: T) => (lv === 'easy' ? easy : lv === 'hard' ? hard : mid);
const nth = (n: NpcLevel) => (n === 'easy' ? 0 : n === 'normal' ? 1 : 2);

/** 코스는 화면을 그릴 때마다 다시 만들지 않게 잠깐 기억해 둔다 */
type Make<T> = (seed: number, lv: MiniLevel, sp?: Span) => T;
function memo<T>(make: (seed: number, lv: MiniLevel, sp: Span) => T): Make<T> {
  let key = ''; let val: T;
  return (seed, lv, sp = PLAIN) => { const k = `${seed}:${lv}:${sp.ms}:${sp.life}`; if (k !== key) { val = make(seed, lv, sp); key = k; } return val; };
}

// ── 🚦 신호등 반응속도 (세 번) ──
export interface Signal {
  /** 초록이 되는 때 · 이번 번이 끝나는 때 (go 시작부터 ms) */
  green: number;
  end: number;
  /** 속임수 불빛 */
  fakes: { t: number; c: 'yellow' | 'blue' }[];
}
export const FAKE_MS = 420;
/** 초록 뒤 이만큼 기다린다 */
export const GREEN_MS = 1_300;
export const signalsOf = memo((seed, lv): Signal[] => {
  const p = picker(seed);
  let t = 600;
  return Array.from({ length: REACTION_TRIES }, () => {
    const wait = p.int(1_600, by(lv, 3_400, 3_800, 4_200));
    const green = t + wait;
    const fakes: Signal['fakes'] = [];
    const n = by(lv, 0, p.chance(0.6) ? 1 : 0, p.int(1, 2));
    let at = t + p.int(500, 900);
    for (let i = 0; i < n && at + FAKE_MS + 350 < green; i++) { fakes.push({ t: at, c: lv === 'hard' && p.chance(0.5) ? 'blue' : 'yellow' }); at += FAKE_MS + p.int(300, 800); }
    const s = { green, end: green + GREEN_MS, fakes };
    t = s.end + 500;
    return s;
  });
});

/** 🤡 속임수 잔치: 초록이 되는 때는 그대로 두고, 기다리는 동안을 가짜 불로 채운다 */
export const trickSignals = memo((seed, lv): Signal[] => {
  const p = picker(seed + 77); let from = 600;
  return signalsOf(seed, lv).map((s) => {
    const fakes: Signal['fakes'] = []; let at = from + p.int(350, 600);
    while (at + FAKE_MS + 260 < s.green) { fakes.push({ t: at, c: p.chance(0.5) ? 'blue' : 'yellow' }); at += FAKE_MS + p.int(140, 420); }
    from = s.end + 500; return { ...s, fakes };
  });
});

// ── 🚀 연타왕 · 🍾 흔들기왕 ──
export const RUSH_MS = 10_000;
/** 🌺 무궁화 꽃이 피었습니다: 술래가 돌아보는 동안 [부터, 까지]. 마지막 3초는 안 돌아본다 (전력 질주) */
export const looksOf = memo((seed, lv): [number, number][] => {
  const p = picker(seed + 3); const out: [number, number][] = []; let t = p.int(1_300, 2_100);
  while (t < RUSH_MS - 3_900) { const len = p.int(...by<[number, number]>(lv, [800, 950], [850, 1_100], [950, 1_250])); out.push([t, t + len]); t += len + p.int(...by<[number, number]>(lv, [1_500, 2_300], [1_000, 2_100], [700, 1_700])); }
  return out;
});
export const isLooking = (list: [number, number][], t: number, grace = 0) => list.some(([a, b]) => t >= a + grace && t < b);
/** 연타 점수: 피버를 더하고, 술래가 볼 때 누른 것은 안 세고 하나에 5씩 깎는다. caught 는 들킨 횟수 */
export function tapScore(times: number[], lv: MiniLevel, looks: [number, number][] = [], hot = false): { v: number; caught: number } {
  const ok = times.filter((t) => !isLooking(looks, t)); const all = countTaps(ok); const caught = countTaps(times.filter((t) => isLooking(looks, t, LOOK_GRACE_MS)));
  return { v: Math.max(0, (hot ? all * 2 : withFever(all, all - countTaps(ok.filter((t) => t < RUSH_MS - FEVER_MS)), lv)) - caught * CAUGHT.mash), caught };
}
/** 흔들기 점수: 위와 같고 하나에 3씩 깎는다 */
export function shakeScore(list: { t: number; a: number }[], lv: MiniLevel, looks: [number, number][] = [], hot = false): { v: number; caught: number } {
  const ok = list.filter((x) => !isLooking(looks, x.t)); const all = countShakes(ok); const caught = countShakes(list.filter((x) => isLooking(looks, x.t, LOOK_GRACE_MS)));
  return { v: Math.max(0, (hot ? all * 2 : withFever(all, all - countShakes(ok.filter((x) => x.t < RUSH_MS - FEVER_MS)), lv)) - caught * CAUGHT.shake), caught };
}
/** 💎 보석 광산: 바위가 나오는 자리(3×3) · 몇 번에 깨지나 · 보석 색 */
export interface Ore { at: number; hp: number; c: number }
export const oresOf = memo((seed, lv): Ore[] => {
  const p = picker(seed + 5); let last = 4; return Array.from({ length: 60 }, (_, i) => { let at = i ? p.int(0, 8) : 4; if (i && at === last) at = (at + p.int(1, 8)) % 9; last = at; return { at, hp: p.int(...by<[number, number]>(lv, [7, 11], [5, 9], [4, 7])), c: p.int(0, 4) }; });
});
/** 판마다 NPC 가 얼마나 덜 하나 (사람 손을 어림했다) */
const MASH_EASE = [1, 0.72, 0.85]; const SHAKE_EASE = [1, 0.72];

// ── ⏱ 스톱워치 정확히 멈추기 ──
/** 이만큼만 숫자가 보이고 그다음은 가려진다 */
export const stopShow = (lv: MiniLevel) => by(lv, 3_000, 2_500, 1_500);
/** 목표를 넘겨도 이만큼은 더 기다린다 */
export const STOP_EXTRA_MS = 5_000;
/** 안 누름 */
export const STOP_NONE = 99_999;
/** 쉬움 4~7초(1초씩) · 보통 5~10초(0.5초씩) · 어려움 5~12초(0.1초씩) */
export const targetOf = memo((seed, lv) => { const p = picker(seed); return by(lv, () => p.int(4, 7) * 1_000, () => p.int(10, 20) * 500, () => p.int(50, 120) * 100)(); });

// ── 🔢 숫자 터치 ──
/** 한 줄에 몇 칸 */
export const touchSide = (lv: MiniLevel) => by(lv, 4, 5, 6);
export const touchN = (lv: MiniLevel) => touchSide(lv) ** 2;
export const touchMs = (lv: MiniLevel) => by(lv, 25_000, 30_000, 45_000);
/** 다 못 누르면 결과 = 이 값 + 못 누른 개수 (다 누른 사람보다 늘 아래) */
export const TOUCH_UNFINISHED = 100_000;
/** 칸마다 몇 번째로 누를 것인가 (1부터) */
export const layoutOf = memo((seed, lv) => picker(seed).shuffle(Array.from({ length: touchN(lv) }, (_, i) => i + 1)));
const GANADA = [...'가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오'];
/** 판(boards.ts 의 touch)마다: k 번째로 누를 칸에 적힌 것 · 색(빨강 파랑 판) · 제멋대로 글씨의 크기와 기울기 */
export interface TouchFace { text: string; c?: 0 | 1; size?: number; turn?: number }
export const touchFaces = memo((seed, lv): TouchFace[] => {
  const n = touchN(lv); const p = picker(seed + 9); const bd = boardOf('touch', seed); let v = 0;
  return Array.from({ length: n }, (_, i): TouchFace => {
    if (bd === 1) return { text: String(n - i) }; if (bd === 2) return { text: GANADA[i] }; if (bd === 3) return { text: String(Math.floor(i / 2) + 1), c: (i % 2) as 0 | 1 };
    if (bd === 4) { v += p.int(1, by(lv, 4, 4, 3)); return { text: String(v) }; }
    if (bd === 5) return { text: String(i + 1), size: p.of([0.6, 0.8, 1.05, 1.35]), turn: p.int(-50, 50) }; return { text: String(i + 1) };
  });
});
/** 판마다 NPC 가 얼마나 더 걸리나 (사람 눈을 어림했다) */
const TOUCH_SLOW = [1, 1.08, 1.12, 1.18, 1.2, 1.12];

// ── 🚩 청기 백기 ──
export const flagsOf: Make<FlagCmd[]> = memo(makeFlags);
/** 결과 숫자 하나에 점수와 맞힌 개수를 같이 넣는다 (순위는 점수로) */
export const flagPack = (points: number, right: number) => points * 1000 + right;

// ── 🎨 색깔 함정 ──
export const COLOR_MS = 20_000;
export const COLOR_N = 60;
export const COLOR_NAME = ['빨강', '파랑', '초록', '노랑'];
export const COLOR_HEX = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00'];
export interface ColorItem {
  /** 쓰인 글자 */
  word: number;
  /** 글자 색 */
  ink: number;
  /** 무엇을 누르나: 색 · 글자(어려움에서만) */
  ask: 'ink' | 'word';
}
export const colorAnswer = (c: ColorItem) => (c.ask === 'ink' ? c.ink : c.word);
export const colorsOf = memo((seed, lv, sp): ColorItem[] => {
  const p = picker(seed);
  return Array.from({ length: manyFor(COLOR_N, COLOR_MS, sp) }, (_, i) => {
    const word = p.int(0, 3);
    const ink = p.chance(by(lv, 0.5, 0.75, 0.85)) ? (word + p.int(1, 3)) % 4 : word;
    return { word, ink, ask: lv === 'hard' && i >= 3 && p.chance(0.45) ? 'word' as const : 'ink' as const };
  });
});

/** 맞히면 +1, 틀리면 −1 (0 밑으로는 안 간다) */
export function colorScore(answers: boolean[]): number {
  let s = 0;
  for (const ok of answers) s = Math.max(0, s + (ok ? 1 : -1));
  return s;
}

// ── 🔍 다른 하나 찾기 ──
export const ODD_MS = 20_000;
export const ODD_N = 40;
/** 틀리게 누르면 잠깐 못 누른다 */
export const ODD_LOCK_MS = 1_000;
/** 닮은 그림 짝 · 닮은 글자 짝 (앞뒤는 그때그때 바뀐다) */
const PIC_PAIRS: [string, string][] = [['🐻', '🐨'], ['🐯', '🦁'], ['🐭', '🐹'], ['🍎', '🍅'], ['🍊', '🍑'], ['🌕', '🌝'], ['😀', '😃'], ['😄', '😆'], ['🙂', '🙃'], ['🐤', '🐥'], ['🌻', '🌼'], ['🌷', '🌹'], ['🍒', '🍓'], ['🚗', '🚕'], ['🚌', '🚎'], ['⚽', '🏀'], ['🐶', '🐺'], ['🐱', '🐯'], ['🐧', '🐦'], ['🍙', '🍘'], ['🏠', '🏡'], ['🌲', '🌳'], ['🐳', '🐋'], ['🍋', '🍌'], ['🕐', '🕑'], ['🕒', '🕓'], ['🐰', '🐇'], ['🐵', '🙈'], ['🙉', '🙊'], ['🎂', '🍰'], ['🚂', '🚃'], ['💗', '💓']];
const GLYPH_PAIRS: [string, string][] = [...'를틀대데몸뭄곰공웅응밥밤홍흥댕맹귀커유윤닭닮빵뺑강감문운별벌봄볼달탈꽃꽂눈논산신김긴랑량왕윙콩쿵벽벅봉붕형혈냥낭69오우명멍뽀뿌팔필솔술옷웃'].reduce<[string, string][]>((a, c, i, all) => (i % 2 ? a : [...a, [c, all[i + 1]]]), []);
/** 무엇이 다른가: 색 · 그림 · 글자 · 기울기 · 크기 */
export type OddKind = 'color' | 'pic' | 'glyph' | 'tilt' | 'size';
/** 판마다 NPC 가 얼마나 찾나 (사람 눈을 어림했다) */
const ODD_EASE = [1, 1.05, 0.9, 1.05, 0.9, 0.95];
export interface OddItem {
  k: OddKind;
  /** 그림 · 글자: [보통 칸, 다른 칸] */
  mark?: [string, string];
  /** 기울기는 보통 칸의 각도, 크기는 보통 칸의 크기(%). 다른 칸은 d 만큼 다르다 */
  base?: number;
  /** 판 크기 (n×n) */
  n: number;
  /** 다른 칸 */
  at: number;
  /** 색: 색상 · 채도 · 밝기 (%) */
  h: number;
  s: number;
  l: number;
  /** 다른 칸의 밝기 차이 (갈수록 작아진다) */
  d: number;
}
/** 갈수록 칸이 늘고 색 차이는 작아진다. 쉬움 5×5 까지, 보통 7×7, 어려움 8×8 */
/** 긴 판: 열여덟 개쯤에서 가장 어려워지니, 그 뒤로는 열 개마다 한숨 돌리고 찾는 것(색 · 그림 · 글자 …)도 바뀐다 */
export const oddOf = memo((seed, lv, sp): OddItem[] => {
  const p = picker(seed); const bd = boardOf('oddcolor', seed); const pics = p.shuffle(PIC_PAIRS); const glyphs = p.shuffle(GLYPH_PAIRS);
  const long = sp.ms > ODD_MS;
  return Array.from({ length: manyFor(ODD_N, ODD_MS, sp) }, (_, at) => {
    const turn = long && at >= 18 ? 1 + Math.floor((at - 18) / 10) : 0; const i = turn ? Math.min(8 + ((at - 18) % 10) + (sp.life ? turn * 2 : 0), sp.life ? 26 : 17) : at;
    const n = by(lv, Math.min(2 + Math.floor(i / 3), 5), Math.min(2 + Math.floor(i / 2), 7), Math.min(3 + Math.floor(i / 2), 8));
    const size = by(lv, Math.max(9, Math.round(30 - i * 1.2)), Math.max(4, Math.round(24 - i * 1.2)), Math.max(3, Math.round(16 - i)));
    const base: OddItem = { k: 'color', n, at: p.int(0, n * n - 1), h: p.int(0, 359), s: p.int(55, 80), l: p.int(40, 58), d: p.chance(0.5) ? size : -size };
    if (bd === 0 && !turn) return base; const k = bd === 5 ? (['color', 'pic', 'glyph', 'tilt', 'size'] as const)[at % 5] : (['color', 'pic', 'glyph', 'tilt', 'size'] as const)[(bd + turn) % 5]; if (k === 'color') return base;
    const ease = (a: number, b: number) => Math.round(Math.max(b, a - ((a - b) * i) / 18)); const sign = p.chance(0.5) ? 1 : -1;
    if (k === 'tilt') return { ...base, k, base: p.int(0, 7) * 45, d: sign * by(lv, ease(100, 45), ease(80, 26), ease(60, 18)) };
    if (k === 'size') return { ...base, k, base: 62, d: sign * by(lv, ease(26, 14), ease(24, 10), ease(20, 8)) };
    const [a, b] = k === 'pic' ? pics[at % pics.length] : glyphs[at % glyphs.length]; return { ...base, k, mark: sign > 0 ? [a, b] : [b, a] };
  });
});
export const oddColor = (o: OddItem, odd: boolean) => `hsl(${o.h} ${o.s}% ${odd ? o.l + o.d : o.l}%)`;

// ── 🧮 암산 레이스 ──
export const MATH_MS = 25_000;
export const MATH_N = 50;
/** 갈수록 어려워진다: 보통은 쉬운 것 넷으로 시작해 열여섯 번째부터 가끔 어려운 것, 어려움은 보통 셋으로 시작 */
export const quizzesOf = memo((seed, lv, sp): Quiz[] => {
  const p = picker(seed);
  let rng = p.int(1, 2 ** 30);
  return Array.from({ length: manyFor(MATH_N, MATH_MS, sp) }, (_, i) => {
    const use = lv === 'easy' ? (i >= 14 && i % 3 === 0 ? 'normal' : 'easy') : lv === 'normal' ? (i < 4 ? 'easy' : i >= 15 && i % (sp.ms && i >= 45 ? 2 : 3) === 0 ? 'hard' : 'normal') : i < 3 ? 'normal' : 'hard';
    const q = makeQuiz(rng, use);
    rng = q.rng;
    return q.quiz;
  });
});

// ── 🍰 시루떡 쌓기 ──
export const STACK_MS = 40_000;
export const STACK_N = 60;
/** 첫 떡의 너비 (판 너비 100) */
export const stackW0 = (lv: MiniLevel) => by(lv, 60, 54, 46);
export const stackL0 = (lv: MiniLevel) => (100 - stackW0(lv)) / 2;
/** 이만큼 안쪽이면 딱 맞은 것으로 본다 (안 잘린다) */
export const stackSnap = (lv: MiniLevel) => by(lv, 2.6, 1.7, 1.2);
/** 이만큼 이어서 딱 맞추면 떡이 커진다 */
export const STACK_COMBO = 3;
export const STACK_GROW = 6;

/** 층마다 떡이 한 번 왔다 갔다 하는 ms. 갈수록 빨라진다 */
export const cakesOf = memo((seed, lv, sp): number[] => {
  const p = picker(seed); const bd = boardOf('stack', seed); const pace = [1, 1, 1.2, 1.05, 1.1, 0.95][bd];
  const [from, step, low] = by(lv, [2300, 35, 1100], [1850, 50, 720], [1500, 50, 560]);
  // 무지개떡은 층마다 빠르기가 제각각
  // 긴 판: 서른 층 뒤로는 열여섯 층마다 한숨 돌린다. 목숨제는 끝까지 빨라진다
  const long = sp.ms > 0; const at = (i: number) => (!long || i < 30 ? i : sp.life ? i : 14 + ((i - 30) % 16)); const floor = (i: number) => (sp.life && i > 24 ? low * Math.max(0.72, 1 - (i - 24) * 0.008) : low);
  return Array.from({ length: manyFor(STACK_N, STACK_MS, sp) }, (_, i) => Math.round((Math.max(floor(i), from - at(i) * step) + p.int(-100, 100)) * pace * (bd === 1 ? p.of([0.62, 0.8, 1, 1.3, 1.55]) : 1)));
});
/** 판(boards.ts 의 stack)마다 떡이 가는 길: 왔다 갔다의 어디쯤(0 ~ 1)을 바꾼다 */
function pathOf(bd: number, u: number, i: number): number {
  if (bd === 2) return (1 - Math.cos(Math.PI * u)) / 2; // 그네: 끝에서 느리고 가운데에서 빠르다
  if (bd === 5) { const k = 5 + (i % 4); const q = u * k; const f = Math.floor(q); const m = Math.min(1, (q - f) / 0.42); return Math.min(1, (f + m * m * (3 - 2 * m)) / k); } // 멈칫멈칫
  return u;
}
/** 층 i 의 움직이는 떡의 왼쪽 끝 (판마다 다른 길) */
export function cakeX(bd: number, L: number, w: number, period: number, t: number, i: number): number {
  const ph = (((t % period) + period) % period) / period; const tri = pathOf(bd, ph < 0.5 ? ph * 2 : 2 - ph * 2, i); return i % 2 === 0 ? L - w + tri * 2 * w : L + w - tri * 2 * w;
}
/** 흔들흔들 케이크: 쌓은 것이 접시째 옆으로 간 만큼. 높을수록 크게 (t 는 go 부터 ms) */
export const cakeSway = (bd: number, t: number, floors: number) => (bd === 3 ? Math.sin((t / 2_700) * Math.PI * 2) * (2 + 4 * Math.min(1, floors / 8)) : 0);
/** 도깨비떡: 얼마나 보이나 (0 ~ 1) */
export function cakeSeen(bd: number, t: number): number { if (bd !== 4) return 1; const q = ((t % 1_050) + 1_050) % 1_050; return q < 430 ? 1 : q < 560 ? 1 - (q - 430) / 130 : q < 920 ? 0 : (q - 920) / 130; }
/** 판마다 NPC 가 몇 층을 쌓나 (로봇으로 재서) */
const STACK_EASE = [1, 0.95, 0.9, 0.78, 0.8, 0.95];

/** 층 i 의 움직이는 떡의 왼쪽 끝. 아래 떡 바로 옆(안 겹침)에서 시작해 반대쪽 옆까지 갔다가 돌아온다 */
export function slideX(L: number, w: number, period: number, t: number, i: number): number {
  const ph = (((t % period) + period) % period) / period;
  const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2;
  return i % 2 === 0 ? L - w + tri * 2 * w : L + w - tri * 2 * w;
}

/** 떡을 떨어뜨린다: 삐져나온 만큼 잘린다. 하나도 안 겹치면 null (끝) */
export function stackDrop(L: number, w: number, x: number, snap = 1.7): { L: number; w: number; perfect: boolean } | null {
  const d = x - L;
  if (Math.abs(d) <= snap) return { L, w, perfect: true };
  const over = w - Math.abs(d);
  if (over < 1) return null;
  return { L: d > 0 ? x : L, w: over, perfect: false };
}
/** 이어서 딱 맞춘 상: 떡이 양쪽으로 조금 커진다 (첫 떡보다 커지지는 않는다) */
export function stackGrow(L: number, w: number, lv: MiniLevel): { L: number; w: number } {
  const nw = Math.min(stackW0(lv), w + STACK_GROW);
  return { L: clamp(L - (nw - w) / 2, 0, 100 - nw), w: nw };
}

/** 긴 시간제에서 떡이 무너지면 이만큼 쉬고 새 접시에서 이어 쌓는다 */
export const STACK_REST_MS = 2_500;

// ── ☄️ 운석: 결과 숫자 = 점수 × 1000 + 버틴 초 ──
export const meteorPack = (score: number, ms: number) => score * 1000 + Math.min(999, Math.floor(ms / 1000));

// ── 🔲 꼬마 스도쿠 ──
export const sudokuOf: Make<Sudoku[]> = memo(sudokuSet);
// ── 🧵 조각보 맞추기 ──
export const patchOf: Make<Puzzle[]> = memo(patchSet);
// ── ⛳ 미니 골프 · 🃏 같은 그림 찾기 ──
export const golfOf: Make<Hole[]> = memo((s, lv) => golfSet(s, lv));
export const sachunOf: Make<ScBoard[]> = memo(sachunSet);
export const slingOf: Make<Tower[]> = memo(slingSet);
// ── 🎣 얼음낚시 ──
export const lakeOf: Make<Lake> = memo((s, lv, sp) => makeLake(s, lv, false, sp));
// ── 🥁 리듬 장단 ──
export const rhythmOf: Make<Rhythm> = memo(makeRhythm);
const rhythmTop = memo((s, lv, sp) => rhythmMax(rhythmOf(s, lv, sp), lv));
// ── 🎆 새해 불꽃놀이 ──
export const fireworkOf: Make<FwCourse> = memo(makeFirework);
export const pairsOf: Make<PairBoard[]> = memo(pairSet);

// ═══ 게임마다: 길이 · 받는 범위 · 순위 · NPC · 결과 한 줄 ═══
interface Def {
  /** go 시작부터 끝까지 */
  ms(seed: number, lv: MiniLevel, sp: Span): number;
  /** 끝난 뒤에만 결과를 받나 (아니면 시작한 뒤 언제든) */
  end: boolean;
  /** 받은 숫자를 받을 수 있는 범위로. passed = 시작하고 지난 ms */
  clamp(v: number, seed: number, lv: MiniLevel, passed: number, sp: Span): number;
  /** 순위를 매길 값 (없으면 결과 숫자 그대로): 순위와 상관없는 것이 같이 든 게임 */
  value?(v: number): number;
  /** 작을수록 좋은 게임 */
  low?: boolean;
  /** 긴 판에서는 원래 길이로 뽑은 것을 grow 만큼 늘린다 (whole 이면 긴 판을 통째로 해 본다) */
  npc(n: NpcLevel, lv: MiniLevel, p: Pick, seed: number, sp: Span): number;
  /** 시간이 k 배면 점수는 k 의 몇 제곱 배인가 (갈수록 어려운 게임은 1 보다 작다). 로봇으로 재거나 사람 손을 어림했다 */
  grow?: number;
  whole?: boolean;
  /** 목숨제: 보통 난이도에서 보통 NPC 가 하트를 다 쓰는 때 (초) */
  lasts?: number;
  /** NPC 가 결과를 내는 때 (go 시작부터 ms). 없으면 끝난 직후 */
  npcAt?(v: number, seed: number, lv: MiniLevel): number;
  detail(v: number, seed: number, lv: MiniLevel, sp: Span): string;
}
/** 정규분포 하나 (p 의 난수를 쓴다) */
const bell = (p: Pick, mean: number, sd: number) => normal(p.int(1, 2 ** 31), mean, sd).value;
/** 난이도 셋 × NPC 셋 표에서 뽑아 정수로 */
const table = (rows: Record<MiniLevel, [number, number, number]>, sd: number, lo: number, hi: number) =>
  (n: NpcLevel, lv: MiniLevel, p: Pick) => Math.round(clamp(bell(p, rows[lv][nth(n)], sd), lo, hi));

const NPC_BRICKS: Record<MiniLevel, [number, number, number]> = { easy: [750, 1_100, 1_500], normal: [650, 1_000, 1_400], hard: [500, 800, 1_200] };
export const COURSE: Record<CourseKind, Def> = {
  reaction: {
    ms: (s, lv) => signalsOf(s, lv)[REACTION_TRIES - 1].end, end: true, low: true,
    clamp: (v) => clamp(v, REACTION_MIN_MS, REACTION_MISS_MS),
    npc: (n, lv, p) => reactionAvg(Array.from({ length: REACTION_TRIES }, () => (p.chance(by(lv, 0.01, 0.04, 0.08) * (3 - nth(n))) ? -1 : npcReaction(n, p.int(1, 2 ** 31)).ms))),
    detail: (v) => `평균 ${v}ms`,
  },
  mash: {
    ms: () => RUSH_MS, end: true, clamp: (v) => clamp(v, 0, MASH_MAX),
    npc: (n, lv, p, s) => { const bd = boardOf('mash', s); return Math.round(npcMash(n, p.int(1, 2 ** 31)).n * (hasFever(lv) ? 1.3 : 1) * (lv === 'hard' && bd !== 2 ? 0.85 : 1) * MASH_EASE[bd]); },
    detail: (v) => `${v}회`,
  },
  shake: {
    ms: () => RUSH_MS, end: true, clamp: (v) => clamp(v, 0, SHAKE_MAX),
    npc: (n, lv, p, s) => Math.round(npcShake(n, p.int(1, 2 ** 31)).n * (hasFever(lv) ? 1.3 : 1) * SHAKE_EASE[boardOf('shake', s)]),
    detail: (v) => `${v}회`,
  },
  stopwatch: {
    ms: (s, lv) => targetOf(s, lv) + STOP_EXTRA_MS, end: false, low: true, clamp: (v) => clamp(v, 0, STOP_NONE),
    npc: (n, _lv, p) => Math.round(Math.abs(bell(p, 0, [600, 350, 180][nth(n)]))),
    npcAt: (_v, s, lv) => targetOf(s, lv) + 300,
    detail: (v) => (v >= STOP_NONE ? '안 누름' : `${(v / 1000).toFixed(2)}초 차이`),
  },
  touch: {
    ms: (_s, lv) => touchMs(lv), end: false, low: true,
    clamp: (v, _s, lv, passed) => (v >= TOUCH_UNFINISHED ? clamp(v, TOUCH_UNFINISHED, TOUCH_UNFINISHED + touchN(lv)) : clamp(v, 1_000, touchMs(lv)) > passed + 1_500 ? TOUCH_UNFINISHED + touchN(lv) : clamp(v, 1_000, touchMs(lv))),
    npc: (n, lv, p, s) => {
      const k = by(lv, 0.6, 1, 1.55) * TOUCH_SLOW[boardOf('touch', s)];
      const ms = Math.round(clamp(bell(p, [26_000, 20_000, 15_000][nth(n)] * k, [4_000, 3_000, 2_500][nth(n)] * k), 5_000, 90_000));
      // 시간 안에 못 끝내면 그때까지 누른 개수만큼
      return ms <= touchMs(lv) ? ms : TOUCH_UNFINISHED + (touchN(lv) - Math.floor((touchMs(lv) / ms) * touchN(lv)));
    },
    npcAt: (v, _s, lv) => (v < TOUCH_UNFINISHED ? v : touchMs(lv) + 300),
    detail: (v, _s, lv) => (v >= TOUCH_UNFINISHED ? `${touchN(lv) - (v - TOUCH_UNFINISHED)}칸까지` : `${(v / 1000).toFixed(1)}초`),
  },
  flags: {
    ms: (s, lv, sp) => sp.ms || flagsMs(flagsOf(s, lv)), end: true, grow: 0.96, lasts: 60,
    clamp: (v, s, lv, _t, sp) => { const n = flagsOf(s, lv, sp).length; const right = clamp(v % 1000, 0, n); return flagPack(clamp(Math.floor(v / 1000), 0, right * 15), right); },
    npc: (n, lv, p, s) => { const len = flagsOf(s, lv).length; const right = Math.round(clamp(bell(p, [[0.75, 0.87, 0.96], [0.6, 0.75, 0.9], [0.5, 0.68, 0.86]][by(lv, 0, 1, 2)][nth(n)] * len, 1.2), 0, len)); return flagPack(right * [11, 12, 13][nth(n)] + p.int(0, Math.min(right, 6)), right); },
    detail: (v, s, lv, sp) => `${Math.floor(v / 1000)}점 · ${sp.life ? `${v % 1000}개 맞힘` : `${v % 1000}/${flagsOf(s, lv, sp).length}`}`,
  },
  colors: {
    ms: (_s, _lv, sp) => sp.ms || COLOR_MS, end: true, grow: 1, lasts: 48, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, manyFor(COLOR_N, COLOR_MS, sp)),
    npc: table({ easy: [10, 14, 18], normal: [9, 13, 17], hard: [7, 11, 15] }, 2.5, 0, COLOR_N), detail: (v) => `${v}점`,
  },
  oddcolor: {
    ms: (_s, _lv, sp) => sp.ms || ODD_MS, end: true, grow: 0.86, lasts: 50, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, manyFor(ODD_N, ODD_MS, sp)),
    npc: (n, lv, p, s) => Math.min(ODD_N, Math.round(table({ easy: [10, 14, 18], normal: [7, 11, 15], hard: [5, 8, 12] }, 2, 0, ODD_N)(n, lv, p) * ODD_EASE[boardOf('oddcolor', s)])), detail: (v) => `${v}개 찾음`,
  },
  mathrace: {
    ms: (_s, _lv, sp) => sp.ms || MATH_MS, end: true, grow: 0.92, lasts: 60, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, manyFor(MATH_N, MATH_MS, sp)),
    npc: table({ easy: [10, 14, 19], normal: [7, 11, 15], hard: [4, 7, 10] }, 2, 0, MATH_N), detail: (v) => `${v}점`,
  },
  meteor: {
    ms: (_s, lv, sp) => sp.ms || meteorPlan(lv).ms, end: false, grow: 1.05, lasts: 46,
    clamp: (v, s, lv, passed, sp) => { const c = meteorCourse(s, lv, sp); const t = Math.min(c.ms, passed + 1_500); return meteorPack(clamp(Math.floor(v / 1000), 0, meteorMax(c, t)), Math.min((v % 1000) * 1000, t)); },
    npc: (n, lv, p, s) => {
      const full = meteorPlan(lv).ms;
      const t = clamp(bell(p, [[0.8, 0.97, 1.1], [0.5, 0.8, 1.02], [0.3, 0.6, 0.92]][by(lv, 0, 1, 2)][nth(n)] * full, full * 0.14), 4_000, full);
      const rate = [[14, 17, 20], [15, 18, 21], [16, 19, 22]][by(lv, 0, 1, 2)][nth(n)];
      const got = Math.round(((t / 1000) * rate + p.int(-15, 15)) * meteorRich(s, lv));
      return meteorPack(clamp(got, 0, meteorMax(meteorCourse(s, lv), Math.floor(t / 1000) * 1000)), t);
    },
    npcAt: (v, _s, lv) => Math.min((v % 1000) * 1000, meteorPlan(lv).ms) + 400,
    detail: (v, _s, lv, sp) => `${Math.floor(v / 1000)}점${sp.ms && !sp.life ? '' : ` · ${(v % 1000) * 1000 >= (sp.ms || meteorPlan(lv).ms) ? '끝까지!' : `${v % 1000}초`}`}`,
  },
  stack: {
    ms: (_s, _lv, sp) => sp.ms || STACK_MS, end: false, grow: 0.85, lasts: 62, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, manyFor(STACK_N, STACK_MS, sp)),
    npc: (n, lv, p, s) => Math.max(1, Math.round(table({ easy: [9, 14, 20], normal: [7, 12, 18], hard: [5, 9, 15] }, 2.6, 1, STACK_N)(n, lv, p) * STACK_EASE[boardOf('stack', s)])), detail: (v) => `${v}층`,
  },
  bricks: {
    ms: (_s, _lv, sp) => sp.ms || BR_MS, end: true, grow: 1.25, lasts: 95, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, bricksMax(sp.ms || BR_MS)),
    npc: table(NPC_BRICKS, 130, 60, 6_000), detail: (v) => `${v}점`,
  },
  dishes: {
    ms: (_s, _lv, sp) => sp.ms || SD_MS, end: true, clamp: (v, _s, _lv, _t, sp) => clamp(v, 0, sideMax(sp.ms || SD_MS)),
    npc: (n, lv, p) => Math.round(table({ easy: [1_100, 1_700, 2_500], normal: [900, 1_400, 2_100], hard: [650, 1_050, 1_650] }, 220, 200, 9_000)(n, lv, p) / 5) * 5, detail: (v) => `${v}점`,
  },
  sudoku: {
    ms: (_s, lv, sp) => sp.ms || SK_MS[lv], end: true, grow: 0.94, clamp: (v, s, lv, _t, sp) => clamp(v, 0, sudokuMax(sudokuOf(s, lv, sp))),
    npc: (n, lv, p) => Math.round(table({ easy: [170, 290, 430], normal: [150, 270, 410], hard: [120, 220, 350] }, 40, 20, 900)(n, lv, p) / 5) * 5, detail: (v) => `${v}점`,
  },
  patch: {
    // 결과 숫자 = 점수 × 1000 + 마지막 장을 끝내고 남은 시간 (patchPack)
    ms: (_s, _lv, sp) => sp.ms || PT_MS, end: false, grow: 0.92, clamp: (v, s, lv, _t, sp) => clamp(v, 0, patchMax(patchOf(s, lv, sp))),
    npc: (n, lv, p, s) => {
      // 조각 하나에 걸리는 시간으로 앞에서부터 몇 장을 덮나. 덜 덮은 장은 놓은 조각만큼
      const per = by(lv, [4_300, 3_000, 2_100], [5_600, 3_900, 2_700], [7_600, 5_400, 3_700])[nth(n)]; let t = 0; let last = 0; let score = 0;
      for (const q of patchOf(s, lv)) { const k = q.cuts.length; const use = k * per * p.num(0.7, 1.35) * (1 + (k - 4) * 0.07) + 1_200; if (t + use > PT_MS) { score += Math.floor(((PT_MS - t) / use) * (k - 1)) * 5; break; } t += use; last = t; score += k * PT_POINT; }
      return patchPack(score, last);
    },
    npcAt: () => PT_MS + 300,
    detail: (v) => (v < 1000 ? '0점' : `${Math.floor(v / 1000)}점`),
  },
  golf: {
    // 결과 숫자 = 친 수 × 10000 + 걸린 시간 (golfPack). 작을수록 위
    ms: (_s, lv) => golfPlan(lv).ms, end: false, low: true,
    clamp: (v, _s, lv, passed) => { const { n, ms } = golfPlan(lv); const shots = clamp(golfShots(v), n, n * SHOT_MAX); return golfPack(shots, clamp((v % 10_000) * 100, 0, Math.min(ms, passed + 1_500))); },
    npc: (n, lv, p, s) => golfNpc(n, lv, golfOf(s, lv), p),
    npcAt: (v) => (v % 10_000) * 100 + 400,
    detail: (v, s, lv) => { const d = golfShots(v) - golfOf(s, lv).reduce((a, h) => a + h.par, 0); return `${golfShots(v)}타 (${d === 0 ? '파' : d > 0 ? `+${d}` : `−${-d}`})`; },
  },
  pairs: {
    // 결과 숫자 = 점수 × 1000 + 마지막 짝을 찾고 남은 시간 (pairPack)
    ms: (_s, _lv, sp) => sp.ms || PR_MS, end: false, clamp: (v, s, lv, passed, sp) => clamp(v, 0, pairMax(pairsOf(s, lv, sp), Math.min(sp.ms || PR_MS, passed + 1_500)) * 1000 + 999),
    npc: (n, lv, p, s) => { const r = pairsNpc(pairsOf(s, lv), n, p); return pairPack(r.score, r.last); },
    npcAt: () => PR_MS + 300,
    detail: (v) => `${Math.floor(v / 1000)}점`,
  },
  sachun: {
    // 결과 숫자 = 점수 × 1000 + 마지막 짝을 찾고 남은 시간 (sachunPack)
    ms: (_s, _lv, sp) => sp.ms || SC_MS, end: false, grow: 0.96, clamp: (v, _s, lv, passed, sp) => clamp(v, 0, sachunMax(lv, Math.min(sp.ms || SC_MS, passed + 1_500), sp) * 1000 + 999),
    npc: (n, lv, p, s) => { const r = sachunNpc(sachunOf(s, lv), n, s, p); return sachunPack(r.score, r.last); },
    npcAt: () => SC_MS + 300,
    detail: (v) => `${Math.floor(v / 1000)}점`,
  },
  sling: {
    ms: (_s, _lv, sp) => sp.ms || SL_MS, end: false, grow: 0.98, lasts: 105, clamp: (v, s, lv, passed, sp) => clamp(v, 0, slingMax(slingOf(s, lv, sp), Math.min(sp.ms || SL_MS, passed + 1_500))),
    npc: (n, lv, p, s) => slingNpc(n, lv, p, slingOf(s, lv)),
    npcAt: () => SL_MS + 300,
    detail: (v) => `${v.toLocaleString()}점`,
  },
  rhythm: {
    // 결과 숫자 = 점수 × 1000 + 「딱」의 수 (rhPack)
    ms: (s, lv, sp) => rhythmOf(s, lv, sp).ms, end: true, whole: true, clamp: (v, s, lv, _t, sp) => clamp(v, 0, rhythmTop(s, lv, sp) * 1000 + Math.min(999, rhNotes(rhythmOf(s, lv, sp)))),
    npc: (n, lv, p, s, sp) => rhythmNpc(rhythmOf(s, lv, sp), n, lv, p),
    detail: (v, s, lv, sp) => `${Math.floor(v / 1000).toLocaleString()}점 · 딱 ${v % 1000}/${rhNotes(rhythmOf(s, lv, sp))}`,
  },
  firework: {
    // 결과 숫자 = 점수 × 1000 + 가장 길게 이은 수 × 10 + 그때의 색 (fwPack). 색은 합동 불꽃에만 쓰고 순위에는 안 넣는다
    ms: (_s, _lv, sp) => sp.ms || FW_MS, end: true, grow: 1.02, value: (v) => Math.floor(v / 10),
    clamp: (v, s, lv, passed, sp) => (v <= 0 ? 0 : clamp(Math.floor(v / 1000), 0, fwMax(fireworkOf(s, lv, sp), Math.min(sp.ms || FW_MS, passed + 1_500))) * 1000 + (v % 1000)),
    npc: (n, lv, p, s) => fwNpc(fireworkOf(s, lv), n, lv, p),
    detail: (v) => { const r = fwOpen(v); return `${r.score.toLocaleString()}점${r.best > 1 ? ` · 최고 ${r.best}번 이음` : ''}`; },
  },
  fishing: {
    // 결과 숫자 = 점수 × 1000 + 가장 큰 놈 cm (fishPack)
    ms: (_s, _lv, sp) => sp.ms || FI_MS, end: true, grow: 1.05, lasts: 75, clamp: (v, _s, _lv, passed, sp) => clamp(v, 0, fishMax(Math.min(sp.ms || FI_MS, passed + 1_500))),
    npc: (n, lv, p, s) => fishNpc(lakeOf(s, lv), n, lv, p),
    detail: (v) => `${Math.floor(v / 1000).toLocaleString()}점${v % 1000 ? ` · ${v % 1000 >= 100 ? '👑' : '🐟'} ${v % 1000}cm` : ''}`,
  },
  sky: {
    // 결과 숫자 = 점수 × 2 + 대장을 이겼나 (skyPack)
    ms: (_s, _lv, sp) => sp.ms || SKY_MS, end: true, grow: 1.12, lasts: 55, clamp: (v, s, lv, passed, sp) => clamp(v, 0, skyMax(skyCourse(s, lv, sp), lv, Math.min(sp.ms || SKY_MS, passed + 1_500))),
    npc: (n, lv, p) => {
      const boss = p.chance([[0.85, 0.97, 1], [0.45, 0.8, 0.97], [0.15, 0.5, 0.88]][by(lv, 0, 1, 2)][nth(n)]);
      return table({ easy: [1_900, 2_500, 3_100], normal: [1_600, 2_500, 3_400], hard: [1_300, 2_100, 3_200] }, 300, 300, 5_500)(n, lv, p) * 2 + (boss ? 1 : 0);
    },
    detail: (v) => `${Math.floor(v / 2)}점${v % 2 ? ' · 👑 대장 물리침' : ''}`,
  },
};

export const COURSE_KINDS = Object.keys(COURSE) as CourseKind[];
export const isCourse = (k: string): k is CourseKind => k in COURSE;
/** 돌발 규칙 「1.5배 빠르게」면 그만큼 일찍 끝난다 */
export const courseMs = (kind: CourseKind, seed: number, lv: MiniLevel, tw = '', sp: Span = PLAIN) => Math.round(COURSE[kind].ms(seed, lv, sp) / paceOf(tw));

/** 받은 결과를 받을 수 있는 범위로. 돌발 규칙에서는 그 규칙으로 나올 수 있는 데까지 */
export function clampResult(kind: CourseKind, v: number, seed: number, lv: MiniLevel, passed = Infinity, tw = '', sp: Span = PLAIN): number {
  if (tw === 'fever' && (kind === 'mash' || kind === 'shake')) return clamp(v, 0, kind === 'mash' ? 500 : 200);
  return COURSE[kind].clamp(v, seed, lv, passed * paceOf(tw), sp);
}

/** 순위 값 (클수록 위). 안 낸 사람은 꼴찌 */
export function courseValue(kind: CourseKind, v: number | undefined): number {
  if (v === undefined) return -1e9;
  return COURSE[kind].low ? -v : COURSE[kind].value?.(v) ?? v;
}

/** NPC 의 결과를 솜씨 k 배로 (돌발 규칙이 힘들면 1 보다 작다). 결과 숫자에 여러 가지를 담은 게임은 점수 쪽만 */
export function easeResult(kind: CourseKind, v: number, k: number, seed: number, lv: MiniLevel, sp: Span = PLAIN): number {
  if (k === 1) return v;
  const head = (m: number) => Math.round(Math.floor(v / m) * k) * m + (v % m);
  switch (kind) {
    case 'reaction': return Math.round(Math.min(REACTION_MISS_MS, v / k));
    case 'stopwatch': return v >= STOP_NONE ? v : Math.round(v / k);
    case 'touch': { // 늦어져서 시간 안에 못 끝내면 그때까지 누른 개수만큼
      if (v >= TOUCH_UNFINISHED) return TOUCH_UNFINISHED + Math.min(touchN(lv), Math.round(touchN(lv) - (touchN(lv) - (v - TOUCH_UNFINISHED)) * k));
      const ms = Math.round(v / k); return ms <= touchMs(lv) ? ms : TOUCH_UNFINISHED + (touchN(lv) - Math.floor((touchMs(lv) / ms) * touchN(lv)));
    }
    case 'golf': return golfPack(Math.min(golfPlan(lv).n * SHOT_MAX, Math.round(golfShots(v) / k)), (v % 10_000) * 100);
    case 'flags': { const right = Math.min(flagsOf(seed, lv, sp).length, Math.round((v % 1000) * k)); return flagPack(Math.min(right * 15, Math.round(Math.floor(v / 1000) * k)), right); }
    case 'meteor': return meteorPack(Math.round(Math.floor(v / 1000) * k), Math.min(1, k) * (v % 1000) * 1000);
    case 'sky': return Math.round(Math.floor(v / 2) * k) * 2 + (v % 2);
    case 'pairs': case 'sachun': case 'patch': case 'rhythm': case 'firework': case 'fishing': return head(1000);
    case 'dishes': case 'sudoku': return Math.round((v * k) / 5) * 5;
    case 'sling': return Math.round((v * k) / 10) * 10;
    default: return Math.round(v * k);
  }
}

/** 목숨제: NPC 가 하트를 다 쓰는 때 (ms). 끝까지 버티면 full */
export function npcLasts(sec: number, n: NpcLevel, lv: MiniLevel, full: number, p: Pick): number {
  const mid = sec * [0.6, 1, 1.75][nth(n)] * by(lv, 1.35, 1, 0.8); return Math.round(Math.min(full, Math.max(9_000, mid * 1000 * Math.exp(clamp(bell(p, 0, 0.36), -0.9, 0.9)))));
}

/** NPC 가 얼마나 했고 언제 내나 (go 시작부터 ms) */
export function npcCourse(kind: CourseKind, level: NpcLevel, rng0: number, seed: number, lv: MiniLevel, tw = '', sp: Span = PLAIN): { v: number; at: number; rng: number } {
  const p = picker(rng0);
  const d = COURSE[kind];
  // 🙈 같은 그림 찾기는 NPC 도 정말 안 보고 한다
  const raw = kind === 'pairs' && tw === 'blind' ? (() => { const r = pairsNpc(pairsOf(seed, lv), level, p, undefined, true); return pairPack(r.score, r.last); })() : kind === 'firework' && tw === 'twin' ? fwNpc(fireworkOf(seed, lv), level, lv, p, true) : d.npc(level, lv, p, seed, sp);
  const fever = tw === 'fever' ? (hasFever(lv) ? 2 / 1.3 : 2) : 1;
  const v = tw ? clampResult(kind, easeResult(kind, raw, skillOf(tw, kind) * fever, seed, lv, sp), seed, lv, Infinity, tw, sp) : raw;
  if (sp.ms && !d.whole) {
    // 긴 판 · 목숨제: 원래 길이로 해 본 것을 버틴 시간만큼 늘린다
    const base = d.ms(seed, lv, PLAIN); const full = d.ms(seed, lv, sp); const t = sp.life ? npcLasts(d.lasts ?? 60, level, lv, full, p) : full;
    let w = easeResult(kind, raw, (t / base) ** (sp.life ? Math.min(1, d.grow ?? 1) : d.grow ?? 1) * skillOf(tw, kind) * fever, seed, lv, sp); if (kind === 'meteor') w = meteorPack(Math.floor(w / 1000), t);
    return { v: clampResult(kind, w, seed, lv, Infinity, tw, sp), at: Math.round((t + (t < full ? 400 : 300)) / paceOf(tw)), rng: p.state() };
  }
  return { v, at: Math.round((d.npcAt ? d.npcAt(v, seed, lv) : d.ms(seed, lv, sp) + 300) / paceOf(tw)), rng: p.state() };
}

/** 결과 화면 한 줄 */
export const courseDetail = (kind: CourseKind, v: number | undefined, seed: number, lv: MiniLevel, sp: Span = PLAIN) => (v === undefined ? '안 함' : COURSE[kind].detail(v, seed, lv, sp));

/** 목숨제의 한 문제 제한 시간 (ms): 너무 오래 재면 하트를 잃는다. 풀수록 짧아진다 */
export function askMs(kind: 'mathrace' | 'colors' | 'oddcolor', lv: MiniLevel, i: number): number {
  const [from, low, n] = { mathrace: by(lv, [12_000, 6_000, 40], [10_000, 4_200, 40], [12_000, 5_200, 40]), colors: by(lv, [5_000, 2_200, 50], [4_000, 1_400, 60], [4_000, 1_500, 60]), oddcolor: by(lv, [12_000, 6_000, 40], [10_000, 4_500, 40], [10_000, 4_500, 40]) }[kind];
  return Math.round(from + (low - from) * Math.min(1, i / n));
}
