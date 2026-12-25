// 손패(private)에도 몇 번째 판인지 붙인다. 상태(state)와 손패는 따로 도착해서, 다음 게임이 시작되면
// 바로 전 게임의 손패가 잠깐 남는다. 둘 다 1판째면 게임 화면이 제 손패로 알고 그리다가 터졌다 (원카드의 조커 → 세븐 포커).

/** 심판이 쓸 때: 손패에 판 번호를 붙인다 */
export const tagPriv = (pv: unknown, session: number): unknown =>
  (pv && typeof pv === 'object' && !Array.isArray(pv) ? { ...pv, session } : pv);

/** 화면이 읽을 때: 지금 상태와 다른 판의 손패면 없는 것으로. 번호가 없으면 (옛 버전 폰이 심판) 그대로 */
export function privOf(priv: unknown, session: number | undefined): unknown {
  if (!priv || typeof priv !== 'object' || Array.isArray(priv) || !('session' in priv)) return priv;
  const { session: of, ...mine } = priv as { session: unknown };
  return of === session ? mine : null;
}
