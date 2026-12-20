// 던지기 (설계안 5-4): 다른 사람 아바타를 길게 누르면 던질 것이 나온다.
// 순수 코드: 던질 수 있나 · 맞으면 어떤 자국인가. 보내기는 net/room.ts, 그림은 ui/Throw.tsx.

export type MarkKind = 'tomato' | 'heart' | 'water' | 'flower' | 'hammer';

export interface Throwable {
  emoji: string;
  name: string;
  mark: MarkKind;
  /** 맞은 자리에 남는 그림 */
  stain: string;
}

export const THROWABLES: Throwable[] = [
  { emoji: '🍅', name: '토마토', mark: 'tomato', stain: '🍅' },
  { emoji: '💖', name: '하트', mark: 'heart', stain: '😍' },
  { emoji: '💦', name: '물풍선', mark: 'water', stain: '💧' },
  { emoji: '🌸', name: '꽃', mark: 'flower', stain: '🌸' },
  { emoji: '🔨', name: '뿅망치', mark: 'hammer', stain: '💫' },
];

export const throwableOf = (emoji: string): Throwable | undefined => THROWABLES.find((t) => t.emoji === emoji);

/** 한 번 던지면 이만큼 기다린다 */
export const THROW_COOLDOWN_MS = 3_000;
/** 날아가는 시간 · 자국이 남는 시간 */
export const FLY_MS = 600;
export const MARK_MS = 2_000;
/** 길게 누르기 */
export const LONG_PRESS_MS = 450;

export interface ThrowTarget {
  isNpc?: boolean;
  noThrow?: boolean;
}

export type ThrowBlock = 'self' | 'gone' | 'blocked' | 'cooldown' | null;

/** 던질 수 있나. 못 하면 까닭을 돌려준다 */
export function throwBlock(from: string, to: string, target: ThrowTarget | undefined, lastAt: number, now: number): ThrowBlock {
  if (from === to) return 'self';
  if (!target) return 'gone';
  if (target.noThrow) return 'blocked';
  if (now - lastAt < THROW_COOLDOWN_MS) return 'cooldown';
  return null;
}

export const BLOCK_TEXT: Record<Exclude<ThrowBlock, null>, string> = {
  self: '나한테는 못 던져요',
  gone: '그 자리에 아무도 없어요',
  blocked: '이 사람은 「나한테 던지기 금지」를 켰어요',
  cooldown: '3초에 한 번만 던질 수 있어요',
};

/** 맞았을 때 NPC 가 하는 리액션 (설계안 6-2: 토마토를 맞으면 😱) */
export function npcReaction(emoji: string): string | null {
  const t = throwableOf(emoji);
  if (!t) return null;
  if (t.mark === 'heart' || t.mark === 'flower') return '🥰';
  return '😱';
}
