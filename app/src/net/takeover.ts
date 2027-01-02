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
  // 화면을 끈 폰은 조금 뒤에 연결도 끊긴다: 끊긴 때가 아니라 화면을 끈 때부터 센다 (안 그러면 그 순간 돌아온 것처럼 보인다)
  if (!p.online) return Math.max(0, now - Math.min(p.at ?? 0, p.awayAt ?? Infinity));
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

/** 그 자리를 맡은 폰이 없어졌나. 나가기를 눌러 방에 자리가 아예 없으면 안 기다리고, 잠깐 끊긴 것이면 ms 만큼 기다린다 */
function vacant(role: Role, players: Record<string, PlayerLite>, presence: Record<string, Presence>, now: number, ms: number): boolean {
  const seated = Object.values(players).some((p) => p.uid === role.uid);
  return (!seated && !presence[role.uid]?.online) || isGone(presence[role.uid], now, ms);
}

/**
 * 지금 접속해서 화면을 보는 사람만 넘겨받는다. NPC 는 절대 안 된다. 앉아 있는 사람이 구경하는 사람보다 먼저고, 그중 먼저 들어온 순서다.
 * 한 사람만 시도해야 여러 폰이 동시에 심판 자리를 가져가려고 다투지 않는다.
 * 방장이 다른 폰으로 제 자리에 돌아왔으면 그 사람이 다시 방장이다.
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
    .sort(([a, pa], [b, pb]) => Number(pa.role === 'spectator') - Number(pb.role === 'spectator') || (pa.joinedAt ?? 0) - (pb.joinedAt ?? 0) || a.localeCompare(b));
  const first = active[0]?.[1].uid;
  const back = active.find(([seat]) => seat === host?.seat)?.[1].uid;
  return {
    ref: !!ref && first === myUid && ref.uid !== myUid && vacant(ref, players, presence, now, REF_GONE_MS),
    host: !!host && (back ?? first) === myUid && host.uid !== myUid && vacant(host, players, presence, now, HOST_GONE_MS),
  };
}

/**
 * 방장이 지금 앉은 자리 (👑 를 붙일 곳). 방장이 나갔다 오면 새 자리에 앉는데 적힌 자리는 옛것이라, 사람(uid)으로 먼저 찾는다.
 * 못 찾으면 적힌 자리를 그대로 쓴다 (다른 폰으로 제 자리에 막 돌아온 때).
 */
export function hostSeatOf(host: Role | undefined, players: Record<string, PlayerLite>): string | undefined {
  if (!host) return undefined;
  const sits = (seat: string) => !!players[seat] && !players[seat].isNpc && players[seat].uid === host.uid;
  return sits(host.seat) ? host.seat : Object.keys(players).find(sits) ?? host.seat;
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
