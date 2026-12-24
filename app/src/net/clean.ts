// Firebase 는 값이 undefined 인 칸이 하나라도 있으면 쓰기를 통째로 거절한다 (push 가 바로 에러를 던짐).
// 화면이 「없음」을 undefined 로 넘겨도 행동이 사라지지 않게, 보내기 전에 그런 칸을 뺀다.
export function cleanForDb<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : cleanForDb(x))) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (x !== undefined) out[k] = cleanForDb(x);
    return out as T;
  }
  return v;
}

// 방에 보내는 행동 한 묶음에는 「누가 했나」(seat)가 늘 붙는다. 고른 사람을 seat 에 담는 행동(투표 · 밤에 고르기)은
// 그 자리를 뺏겨서 늘 나를 고른 것이 됐다 (라이어 찾기 투표 · 달밤 마피아). 고른 사람은 who 로 옮겨 싣고, 심판이 도로 푼다.
export function packAction(action: Record<string, unknown>, seat: string, uid: string): Record<string, unknown> {
  const { seat: who, ...rest } = cleanForDb(action);
  return { ...rest, ...(who === undefined ? {} : { who }), seat, uid };
}
/** 심판 쪽: 보낸 사람 표시를 떼고 게임이 보낸 모양 그대로 */
export function unpackAction(a: Record<string, unknown>): Record<string, unknown> & { type: string } {
  const { seat: _s, uid: _u, at: _at, who, ...rest } = a;
  return { ...rest, ...(who === undefined ? {} : { seat: who }) } as Record<string, unknown> & { type: string };
}
