// 이름 만들기 (설계안 4-1): [꾸밈말] + [호칭] + [이모지]. 세 칸 모두 비워도 된다.
import { faceName, MODIFIERS, NAME_EMOJIS } from '../data/names';

export interface NameParts {
  mod: string;
  title: string;
  emoji: string;
}

export const NAME_MAX = 12;

/** 글자 수는 이모지 하나를 한 글자로 센다. */
export function charCount(s: string): number {
  return Array.from(s).length;
}

export function clampChars(s: string, max: number): string {
  return Array.from(s).slice(0, max).join('');
}

export interface ComposedName {
  text: string;
  /** 세 칸을 다 비워서 아바타 동물 이름을 쓴 경우. 방 안에서 숫자가 붙는다(「토끼1」). */
  auto: boolean;
}

export function composeName(parts: NameParts, face: string): ComposedName {
  const words = [parts.mod, parts.title, parts.emoji]
    .map((w) => w.replace(/\s+/g, ' ').trim())
    .filter((w) => w.length > 0);
  if (words.length === 0) return { text: faceName(face), auto: true };
  return { text: clampChars(words.join(' '), NAME_MAX), auto: false };
}

export interface NamedSeat {
  id: string;
  name: string;
  auto?: boolean;
  joinedAt?: number;
}

/**
 * 방 안에서 보이는 이름을 정한다.
 * - 자동 이름은 늘 숫자가 붙는다: 토끼1, 토끼2
 * - 직접 지은 이름이 겹치면 먼저 들어온 사람은 그대로, 다음 사람부터 엄마2, 엄마3
 */
export function displayNames(seats: NamedSeat[]): Record<string, string> {
  const sorted = [...seats].sort(
    (a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0) || a.id.localeCompare(b.id),
  );
  const count: Record<string, number> = {};
  const out: Record<string, string> = {};
  for (const s of sorted) {
    const key = (s.auto ? 'auto:' : 'name:') + s.name;
    const n = (count[key] ?? 0) + 1;
    count[key] = n;
    if (s.auto) out[s.id] = `${s.name}${n}`;
    else out[s.id] = n === 1 ? s.name : `${s.name}${n}`;
  }
  return out;
}

/** 🎲 버튼: 꾸밈말과 이모지를 무작위로 추천한다. */
export function suggestParts(random: () => number = Math.random): Pick<NameParts, 'mod' | 'emoji'> {
  return {
    mod: MODIFIERS[Math.floor(random() * MODIFIERS.length)],
    emoji: NAME_EMOJIS[Math.floor(random() * NAME_EMOJIS.length)],
  };
}
