// 앱 버전. 방 안 폰들의 버전이 다르면 「새 버전이 있어요」를 띄운다 (설계안 2-7).
export const APP_VERSION = '0.101.1';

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

export interface PhoneVersion { appVersion?: string; rulesVersion?: number }
/** 내 자리에 적힌 버전이 이 폰과 다르면 고쳐 적을 것. 새로고침하고 제자리로 돌아온 폰은 옛 버전이 그대로 적혀 있다 */
export function versionFix(mine: PhoneVersion, rulesVersion: number, appVersion = APP_VERSION): PhoneVersion | null {
  return mine.appVersion === appVersion && mine.rulesVersion === rulesVersion ? null : { appVersion, rulesVersion };
}
/** 이 폰보다 옛 버전으로 들어와 있는 자리들 */
export function oldPhones(players: [string, PhoneVersion][], appVersion = APP_VERSION): string[] {
  return players.filter(([, p]) => p.appVersion && compareVersion(p.appVersion, appVersion) < 0).map(([seat]) => seat);
}
