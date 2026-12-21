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
