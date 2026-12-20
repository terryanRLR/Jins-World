// 「놓친 일 요약」(설계안 2-5의 1번): 자리 비운 동안 게임 기록을 사람 말로 바꾼다.
import type { LogEntry } from '../engine/types';

export function describe(e: LogEntry, names: Record<string, string>): string | null {
  const who = (e.seats ?? []).map((s) => names[s] ?? '나간 사람').join(', ');
  switch (e.kind) {
    case 'round':
      return `${e.n}라운드 시작`;
    case 'proxyRoll':
      return `${who} 대신 NPC가 굴림 (${e.n})`;
    case 'win':
      return who ? `🏆 ${who} 승리 (합 ${e.n})` : null;
    case 'proxy':
      return `${who} 대신 NPC가 했어요`;
    case 'dwin':
      return `🏆 ${who} +${e.n} 🪙`;
    case 'carry':
      return `아무도 못 이겨서 🪙 ${e.n} 이월`;
    case 'tie':
      return `동점! ${who} 다시 굴림`;
    case 'loan':
      return `${who} 가족 대출 🪙 ${e.n}`;
    case 'final':
      return '🏁 게임 끝!';
    default:
      return null;
  }
}

/** since(서버 시각) 뒤의 기록 중 마지막 max 개 */
export function missedSince(log: LogEntry[] | undefined, since: number, names: Record<string, string>, max = 5): string[] {
  return (log ?? [])
    .filter((e) => e.at > since)
    .map((e) => describe(e, names))
    .filter((t): t is string => !!t)
    .slice(-max);
}
