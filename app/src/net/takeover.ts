// 자리 비움 판정과 「심판 · 방장 넘겨받기」 결정 (설계안 2-2, 2-5). 순수 함수라서 시험한다.

export interface Presence {
  online?: boolean;
  /** 접속 / 끊김이 마지막으로 바뀐 서버 시각 */
  at?: number;
  /** 화면을 뒤로 보낸 서버 시각. 보고 있으면 없음 */
  awayAt?: number | null;
}

export interface PlayerLite {
  uid: string;
  isNpc?: boolean;
  role?: string;
  joinedAt?: number;
  brb?: boolean;
}

/** 자리를 비운 시간(ms). 접속해서 화면을 보고 있으면 0. 기록이 없으면 아주 큰 값. */
export function awayMs(p: Presence | undefined, now: number): number {
  if (!p) return Number.MAX_SAFE_INTEGER;
  if (!p.online) return Math.max(0, now - (p.at ?? 0));
  if (typeof p.awayAt === 'number') return Math.max(0, now - p.awayAt);
  return 0;
}

export function isGone(p: Presence | undefined, now: number, ms: number): boolean {
  return awayMs(p, now) > ms;
}

export const REF_GONE_MS = 5_000;
export const HOST_GONE_MS = 30_000;
export const RECLAIM_MS = 10_000;

export interface Role {
  seat: string;
  uid: string;
}

/**
 * 지금 접속해서 화면을 보는 사람 중 가장 먼저 들어온 사람만 넘겨받기를 시도한다.
 * 그래야 여러 폰이 동시에 심판 자리를 가져가려고 다투지 않는다.
 */
export function decideTakeover(args: {
  ref: Role | undefined;
  host: Role | undefined;
  players: Record<string, PlayerLite>;
  presence: Record<string, Presence>;
  now: number;
  myUid: string;
}): { ref: boolean; host: boolean } {
  const { ref, host, players, presence, now, myUid } = args;
  const active = Object.entries(players)
    .filter(([, p]) => !p.isNpc && awayMs(presence[p.uid], now) === 0)
    .sort(([a, pa], [b, pb]) => (pa.joinedAt ?? 0) - (pb.joinedAt ?? 0) || a.localeCompare(b));
  const first = active[0];
  if (!first || first[1].uid !== myUid) return { ref: false, host: false };
  return {
    ref: !!ref && ref.uid !== myUid && isGone(presence[ref.uid], now, REF_GONE_MS),
    host: !!host && host.uid !== myUid && isGone(presence[host.uid], now, HOST_GONE_MS),
  };
}

/** 「돌아온 사람인가요?」 목록: 사람 자리 중 주인이 10초 넘게 자리를 비운 곳 */
export function reclaimableSeats(
  players: Record<string, PlayerLite>,
  presence: Record<string, Presence>,
  now: number,
  myUid: string,
): string[] {
  return Object.entries(players)
    .filter(([, p]) => !p.isNpc && p.uid !== myUid && isGone(presence[p.uid], now, RECLAIM_MS))
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0))
    .map(([seat]) => seat);
}
