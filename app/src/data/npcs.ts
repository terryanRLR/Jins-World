// NPC 성격 · 난이도 (설계안 6-1). 대기실과 폰 하나 모드가 함께 쓴다 (네트워크를 모른다).
import type { NpcLevel } from '../engine/types';

export interface NpcPick { npc: string; name: string; face: string; bg: string; level: NpcLevel }

/** 성격마다 어울리는 난이도가 있지만, 넣을 때 난이도를 따로 고를 수 있다 */
export const NPCS: NpcPick[] = [
  { npc: 'turtle', name: '느긋한 거북이', face: '🐢', bg: '#d9f5c5', level: 'easy' },
  { npc: 'owl', name: '꼼꼼 부엉이', face: '🦉', bg: '#e3d7ff', level: 'normal' },
  { npc: 'fox', name: '허풍 여우', face: '🦊', bg: '#ffe8c2', level: 'hard' },
  { npc: 'rabbit', name: '겁쟁이 토끼', face: '🐰', bg: '#ffd6f0', level: 'easy' },
  { npc: 'tiger', name: '승부사 호랑이', face: '🐯', bg: '#fff6b3', level: 'normal' },
];

export const LEVELS: NpcLevel[] = ['easy', 'normal', 'hard'];
export const LEVEL_LABEL: Record<NpcLevel, string> = { easy: '쉬움', normal: '보통', hard: '어려움' };
export const LEVEL_EMOJI: Record<NpcLevel, string> = { easy: '🌱', normal: '⭐', hard: '🔥' };

/** 다음 난이도 (쉬움 → 보통 → 어려움 → 쉬움) */
export const nextLevel = (l: NpcLevel | undefined): NpcLevel => LEVELS[(LEVELS.indexOf(l ?? 'normal') + 1) % LEVELS.length];

/**
 * 넣을 NPC 고르기: 아직 안 쓴 성격 중에서 고른 난이도와 어울리는 성격을 먼저, 없으면 안 쓴 첫 성격.
 * 다 썼으면 난이도와 어울리는 성격 (같은 성격이 둘이 될 수 있다). 난이도는 늘 고른 것.
 */
export function pickNpc(used: Iterable<string | undefined>, level?: NpcLevel): NpcPick {
  const u = new Set(used);
  const free = NPCS.filter((n) => !u.has(n.npc));
  const want = level ?? free[0]?.level ?? 'normal';
  const pick = free.find((n) => n.level === want) ?? free[0] ?? NPCS.find((n) => n.level === want) ?? NPCS[0];
  return { ...pick, level: want };
}
