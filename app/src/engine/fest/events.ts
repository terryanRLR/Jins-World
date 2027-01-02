// 온 가족 운동회의 종목 (오빠 요청 2027-01-01): 어떤 게임이 나오고, 어떤 규칙으로 짧게 하고, 몇 초쯤 걸리나.
// 새 게임을 넣는 법: BIG 에 한 줄. 새 미니게임은 아무것도 안 해도 저절로 들어간다 (빼고 싶으면 MINI_OUT 에 까닭과 함께).
// 넣지 않을 큰 게임은 BIG_OUT 에 까닭을 적는다. 둘 다 없으면 시험(fest.test.ts)이 알려 준다.
import { HUMAN_ONLY, KINDS, KIND_SHELVES, type MiniKind } from '../miniMath';
import { courseMs, isCourse } from '../miniCourse';
import { MINI_ABOUT } from '../../data/gameAbout';

/** 종목의 갈래: 순서를 짤 때 비슷한 것이 이어지지 않게, 시상식에서 「무엇을 잘했나」에 쓴다 */
export type FestGroup = 'quick' | 'arcade' | 'brain' | 'battle' | 'light' | 'table' | 'talk' | 'big' | 'coop';
export const GROUP_NAME: Record<FestGroup, string> = {
  quick: '순발력', arcade: '오락실', brain: '머리 쓰기', battle: '배틀', light: '한 판 승부', table: '카드와 보드', talk: '이야기', big: '큰 게임', coop: '다 같이',
};

export type FestLen = 'short' | 'normal' | 'long';
/** 규칙을 정할 때 보는 것. n = 앉은 사람(NPC 도), one = 아무거나 하나 고르기 */
export interface FestTable { n: number; humans: number; one: <T>(list: T[]) => T }

export interface FestEvent {
  /** 'onecard' · 'minigames:golf' (ui/catalog.ts 의 key 와 같다: 그림과 설명을 거기서 찾는다) */
  k: string;
  game: string;
  group: FestGroup;
  /** 사람이 할 때 걸리는 시간 (초). 길이를 맞추는 데 쓴다 */
  sec: number;
  /** 앉은 사람이 적어도 · 많아도 · 진짜 사람이 적어도 */
  min?: number; max?: number; humans?: number;
  /** 이 길이부터 나온다 (오래 걸리는 것) */
  from?: FestLen;
  /** 마지막 종목으로 어울린다 (모두 함께하고, 순위가 갈리고, 볼거리가 있다) */
  fin?: boolean;
  /** 느린 폰에서 버벅이는 3D 게임: 켜야 나온다 */
  d3?: boolean;
  /** 짧게 하려고 바꾼 규칙. 나머지는 그 게임의 기본 */
  set?: (t: FestTable) => Record<string, unknown>;
  /** 평소와 다른 규칙이면 소개에 한 줄 */
  tip?: string;
}

// ── 큰 게임 (한 줄에 하나) ──
const dice = (mode: string, sec: number): FestEvent => ({ k: `dice:${mode}`, game: 'dice', group: 'light', sec, set: () => ({ mode, rounds: 3 }), tip: '세 라운드만 해요' });
export const BIG: FestEvent[] = [
  dice('big', 50), dice('duel', 40), dice('hand', 50), dice('guess', 45), dice('target', 60),
  { k: 'bingo', game: 'bingo', group: 'light', sec: 80, set: () => ({ size: 4, lines: 1, time: 15, rounds: 1 }), tip: '4 × 4 판에 한 줄이면 빙고!' },
  { k: 'onecard', game: 'onecard', group: 'table', sec: 210, set: () => ({ rounds: 1, time: 10 }), tip: '딱 한 판이에요' },
  { k: 'thief', game: 'thief', group: 'table', sec: 200, min: 3, set: () => ({ rounds: 1, time: 10 }), tip: '딱 한 판! 도둑만 안 되면 돼요' },
  { k: 'sevens', game: 'sevens', group: 'table', sec: 180, min: 3, set: () => ({ rounds: 1, time: 15 }), tip: '딱 한 판이에요' },
  { k: 'dots', game: 'dots', group: 'table', sec: 170, set: () => ({ size: 4, time: 15, rounds: 1 }), tip: '4 × 4 작은 판이에요' },
  { k: 'yut', game: 'yut', group: 'table', sec: 190, set: (t) => ({ pieces: 2, time: 15, rounds: 1, mode: t.n >= 4 ? 'team' : 'solo' }), tip: '말 두 개만 내보내면 이겨요. 넷부터는 두 편으로!' },
  { k: 'liar', game: 'liar', group: 'table', sec: 260, min: 3, from: 'long', set: () => ({ rounds: 1, time: 15, callTime: 3 }), tip: '딱 한 판이에요' },
  { k: 'yacht', game: 'yacht', group: 'table', sec: 300, from: 'long', set: () => ({ time: 30 }), tip: '한 차례에 30초예요' },
  { k: 'chosung', game: 'chosung', group: 'talk', sec: 130, set: () => ({ rounds: 5 }), tip: '다섯 문제예요' },
  { k: 'jjirit', game: 'jjirit', group: 'talk', sec: 125, min: 4, set: () => ({ rounds: 3, time: 20 }), tip: '세 판만 해요. 짝은 판마다 바뀌어요' },
  { k: 'liarfind', game: 'liarfind', group: 'talk', sec: 330, humans: 4, from: 'long', set: () => ({ rounds: 3, talk: 15 }), tip: '세 판만 해요' },
  { k: 'bodytalk', game: 'bodytalk', group: 'talk', sec: 290, humans: 4, from: 'long', set: () => ({ side: 'team', time: 45, laps: 0 }), tip: '편마다 두 번씩 몸짓해요. 폰을 내려놓고 일어나요!' },
  { k: 'relay', game: 'relay', group: 'talk', sec: 270, min: 4, humans: 3, from: 'long', set: () => ({ steps: 4, time: 45 }), tip: '네 번만 이어요' },
  { k: 'kart', game: 'kart', group: 'big', sec: 90, fin: true, set: () => ({ laps: 2, rounds: 1 }), tip: '두 바퀴예요' },
  { k: 'bloom', game: 'bloom', group: 'big', sec: 110, fin: true, set: () => ({ time: 60, rounds: 1 }), tip: '1분 뒤부터 꽃밭이 좁아져요' },
  { k: 'tank', game: 'tank', group: 'big', sec: 150, d3: true, set: () => ({ time: 120, rounds: 1 }), tip: '2분 동안이에요' },
  { k: 'ring', game: 'ring', group: 'big', sec: 130, d3: true, set: () => ({ time: 120, rounds: 1 }), tip: '2분 동안이에요' },
  { k: 'bunsik', game: 'bunsik', group: 'coop', sec: 125, set: (t) => ({ shop: t.one(['alley', 'beach', 'school', 'market', 'train', 'moon']), time: 90 }), tip: '하루만 장사해요. 별을 모은 만큼 모두 점수!' },
  { k: 'cockpit', game: 'cockpit', group: 'coop', sec: 245, max: 8, humans: 2, from: 'long', set: () => ({ time: 60 }), tip: '내 명령을 큰 소리로 외쳐 주세요. 별을 모은 만큼 모두 점수!' },
  { k: 'raid', game: 'raid', group: 'coop', sec: 210, from: 'long', d3: true, max: 8, set: () => ({ taste: 'easy', boss: 'tour' }), tip: '순한맛 대장이 나와요. 별을 모은 만큼 모두 점수!' },
  { k: 'kong', game: 'kong', group: 'coop', sec: 370, from: 'long', set: () => ({ len: 'short' }), tip: '별을 모은 만큼 모두 점수!' },
];
export const BIG_OUT: Record<string, string> = {
  trip: '여러 미니게임을 묶은 큰 여행이라 종목 하나로는 너무 길다',
  practice: '연습용이라 겨루지 않는다',
  minigames: '한 가지씩 따로 종목이 된다 (아래 MINI)',
  kimjang: '한 마당만 해도 8분이 넘는다',
  mafia: '먼저 떠난 사람이 오래 기다린다',
  mywords: '낱말을 미리 내야 해서 오래 걸린다',
  chuiniu: '규칙을 알아야 해서 처음 하는 사람에게 어렵다',
  hula: '규칙을 알아야 해서 처음 하는 사람에게 어렵다',
  tycoon: '규칙을 알아야 하고, 여러 판을 해야 맛이 난다',
  blackjack: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
  sevenpoker: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
  holdem: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
  indian: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
  seotda: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
  gostop: '배틀칩을 거는 게임이라 한 판 순위로 겨루기에 안 맞는다',
};

// ── 미니게임: 하나가 한 종목 (한 판) ──
export const MINI_OUT: Partial<Record<MiniKind, string>> = {
  shake: '컴퓨터나 흔들기를 허락하지 않은 폰은 못 한다',
  balance: '적게 고른 쪽이 지는 것이라 실력으로 겨루는 것이 아니다',
};
const SHELF_GROUP: FestGroup[] = ['arcade', 'brain', 'quick', 'battle', 'talk'];
/** 코스가 아닌 미니게임이 걸리는 시간 (초). 없으면 100 */
const MINI_SEC: Partial<Record<MiniKind, number>> = {
  reaction: 25, nunchi: 20, mash: 22, bomb: 45, vote: 45, wordbomb: 55, ice: 80, snow: 80, siege: 110, flick: 110, war: 50, duel: 120, zoo: 103, pinball: 103, bubble: 103, tangram: 180, bell: 100, draw: 210, tug: 85,
};
const MINI_MORE: Partial<Record<MiniKind, Partial<FestEvent>>> = {
  tangram: { from: 'long' }, draw: { from: 'long', min: 3, max: 6, humans: 2 }, vote: { humans: 3 }, wordbomb: { humans: 3 }, nunchi: { min: 3 }, bomb: { min: 3 }, snow: { min: 3 }, tug: { min: 4, fin: true },
  firework: { fin: true }, fishing: { fin: true }, sling: { fin: true }, pinball: { fin: true }, bubble: { fin: true }, sky: { fin: true },
};
const MINI: FestEvent[] = KINDS.filter((k) => !MINI_OUT[k]).map((k) => {
  const shelf = KIND_SHELVES.findIndex((s) => s.list.includes(k));
  const sec = MINI_SEC[k] ?? (isCourse(k) ? Math.round(courseMs(k, 1, 'normal') / 1000) + 12 : 100);
  return { k: `minigames:${k}`, game: 'minigames', group: SHELF_GROUP[shelf] ?? 'arcade', sec, ...(HUMAN_ONLY.includes(k) ? { humans: 2 } : {}), ...MINI_MORE[k], set: () => ({ pick: k, rounds: 1 }) };
});

export const EVENTS: FestEvent[] = [...BIG, ...MINI];
export const eventOf = (k: string): FestEvent | undefined => EVENTS.find((e) => e.k === k);

/** 소개에 나오는 이기는 법. 게임 고르기 목록의 글에는 「시간과 목숨제를 고를 수 있다」가 붙어 있는데, 운동회에서는 못 고르니 뺀다 */
export const winText = (k: string, listed: string): string => (k.startsWith('minigames:') ? MINI_ABOUT[k.slice(10) as MiniKind]?.win ?? listed : listed);

// ── 길이 ──
/** 사이 화면(결과 · 다음 소개)에 드는 시간 (초) */
export const GAP_SEC = 30;
/** 갈래의 차례. 첫째와 마지막은 그대로 두고 가운데는 섞는다. FIN = 마지막에 어울리는 것 */
type Slot = FestGroup | 'FIN';
export const LENS: Record<FestLen, { title: string; emoji: string; min: number; slots: Slot[] }> = {
  short: { title: '짧게', emoji: '⚡', min: 10, slots: ['quick', 'arcade', 'light', 'battle', 'brain', 'FIN'] },
  normal: { title: '보통', emoji: '🙂', min: 20, slots: ['quick', 'arcade', 'table', 'battle', 'coop', 'brain', 'light', 'quick', 'battle', 'FIN'] },
  long: { title: '길게', emoji: '🔥', min: 40, slots: ['quick', 'arcade', 'table', 'battle', 'coop', 'brain', 'light', 'talk', 'big', 'quick', 'table', 'arcade', 'talk', 'battle', 'FIN'] },
};
const RANK: FestLen[] = ['short', 'normal', 'long'];
/** 어울리는 종목이 없을 때 대신 찾아볼 갈래 */
export const INSTEAD: FestGroup[] = ['arcade', 'battle', 'brain', 'quick', 'light', 'table', 'big', 'coop', 'talk'];
export const slotGroups = (s: Slot): FestGroup[] => (s === 'FIN' ? [] : [s]);
export type { Slot };

export interface FestOpts {
  /** 남을 방해하는 것 (engine/hinder.ts) */
  hinder: 'on' | 'off';
  /** 3D 게임도 나오게 */
  d3: boolean;
  /** 빼고 싶은 종목 */
  off: string[];
}
/** 지금 모인 사람으로 이 종목을 할 수 있나 */
export function fits(e: FestEvent, t: { n: number; humans: number; len: FestLen; opts: FestOpts }): boolean {
  return t.n >= (e.min ?? 2) && t.n <= (e.max ?? 99) && t.humans >= (e.humans ?? 0) && (!e.d3 || t.opts.d3) && !t.opts.off.includes(e.k) && RANK.indexOf(t.len) >= RANK.indexOf(e.from ?? 'short');
}
