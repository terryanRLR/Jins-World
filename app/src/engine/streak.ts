// 연승 불꽃 (설계안 7-5): 2연승부터 아바타에 🔥, 연승이 길수록 크다. 끊으면 「불 끈 사람 🧯」.
// 순수 코드: 판 결과 기록 줄 하나를 보고 누가 이겼나 · 연승을 고친다. 저장은 오늘의 기록(engine/record.ts)과 함께.
import type { LogEntry } from './types';

/** 불이 꺼진 일 하나 */
export interface FireOut {
  at: number;
  /** 연승이 끊긴 사람 */
  out: string;
  /** 끊기 전 연승 */
  n: number;
  /** 그 판을 이긴 사람 (끊은 사람). 없으면 빈 목록 (딜러 승 · 이월) */
  by: string[];
}

/** Firebase 에서 읽은 것을 안전한 모양으로. 아무도 안 끊은 판은 by 가 빈 목록이라 저장할 때 통째로 사라진다 */
export function fixFire(raw: unknown): FireOut | null {
  const f = raw as Partial<FireOut> | null | undefined;
  return f && typeof f.out === 'string' ? { at: f.at ?? 0, out: f.out, n: f.n ?? 0, by: f.by ?? [] } : null;
}

/** 🔥 가 붙는 연승 */
export const FIRE_FROM = 2;

/**
 * 이 기록 줄이 「한 판이 끝났다」는 줄이면 이긴 사람 목록을, 아니면 null.
 * (주사위 마당 dwin · carry, 추이니우 cres, 블랙잭 bjres, 원카드 owin, 미니게임 mres, 도둑잡기 twin = 가장 먼저 턴 사람, 거짓말 카드 lwin, 요트 주사위 ywin, 훌라 hwin, 세븐 포커 · 텍사스 홀덤 pwin, 인디언 포커 iwin, 라이어 찾기 fwin, 대부호 dfwin = 대부호, 세븐 swin, 윷놀이 uwin, 초성 퀴즈 cqwin = 문제마다가 아니라 게임이 끝났을 때, 빙고 bgwin, 섯다 pwin, 고스톱 gswin, 이어 그리기 rlwin = 게임이 끝났을 때, 땅따먹기 dtwin, 장보기 카트 kartwin)
 */
export function roundWinners(e: LogEntry): string[] | null {
  switch (e.kind) {
    case 'dwin':
    case 'bjres':
    case 'owin':
    case 'mres':
    case 'twin':
    case 'lwin':
    case 'ywin':
    case 'hwin':
    case 'pwin':
    case 'iwin':
    case 'fwin':
    case 'mfgood':
    case 'mfbad':
    case 'dfwin':
    case 'swin':
    case 'uwin':
    case 'cqwin':
    case 'jjwin':
    case 'bgwin':
    case 'rlwin':
    case 'mwwin':
    case 'dtwin':
    case 'gswin':
    case 'kartwin':
    case 'blwin':
    case 'tkwin':
    case 'rgwin':
    case 'btwin':
      return e.seats ?? [];
    case 'carry':
      return [];
    case 'cres':
      return e.seats?.[0] ? [e.seats[0]] : [];
    default:
      return null;
  }
}

/**
 * 한 판 결과로 연승을 고친다 (streak 를 바꾼다). 판에 낀 사람만 바뀐다.
 * 이긴 사람은 +1, 진 사람은 0. 2연승 넘게 하다가 진 사람은 불이 꺼진 일로 돌려준다.
 */
export function applyRound(streak: Record<string, number>, winners: string[], players: string[], at: number): FireOut[] {
  const out: FireOut[] = [];
  for (const p of players) {
    if (winners.includes(p)) {
      streak[p] = (streak[p] ?? 0) + 1;
    } else {
      const n = streak[p] ?? 0;
      if (n >= FIRE_FROM) out.push({ at, out: p, n, by: winners.filter((w) => w !== p) });
      if (n !== 0) streak[p] = 0;
    }
  }
  return out;
}

/** 불 크기 단계: 0 없음 · 1 (2연승) · 2 (3~4연승) · 3 (5연승부터) */
export function fireLevel(n: number): 0 | 1 | 2 | 3 {
  if (n < FIRE_FROM) return 0;
  if (n < 3) return 1;
  if (n < 5) return 2;
  return 3;
}
