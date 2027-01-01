// 앱 버전. 방 안 폰들의 버전이 다르면 「새 버전이 있어요」를 띄운다 (설계안 2-7).
export const APP_VERSION = '0.100.0';

/** '0.10.0' > '0.9.1' 처럼 숫자로 비교한다. a 가 더 새로우면 양수 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
