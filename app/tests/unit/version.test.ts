import { describe, expect, it } from 'vitest';
import { compareVersion, oldPhones, versionFix } from '../../src/version';

describe('방 안 폰들의 버전', () => {
  it('숫자로 비교한다', () => { expect(compareVersion('0.100.0', '0.99.1')).toBeGreaterThan(0); expect(compareVersion('0.9.1', '0.10.0')).toBeLessThan(0); expect(compareVersion('0.100.0', '0.100.0')).toBe(0); });
  it('새로고침하고 제자리로 돌아온 폰은 옛 버전을 고쳐 적는다. 같으면 아무것도 안 적는다', () => {
    expect(versionFix({ appVersion: '0.99.0', rulesVersion: 70 }, 72, '0.100.1')).toEqual({ appVersion: '0.100.1', rulesVersion: 72 });
    expect(versionFix({ appVersion: '0.100.0', rulesVersion: 72 }, 72, '0.100.1')).toEqual({ appVersion: '0.100.1', rulesVersion: 72 });
    expect(versionFix({ appVersion: '0.100.1', rulesVersion: 72 }, 72, '0.100.1')).toBeNull(); expect(versionFix({}, 72, '0.100.1')).not.toBeNull();
  });
  it('아직 새로고침 안 한 폰만 고른다', () => expect(oldPhones([['a', { appVersion: '0.100.1' }], ['b', { appVersion: '0.99.0' }], ['c', {}], ['d', { appVersion: '0.101.0' }]], '0.100.1')).toEqual(['b']));
});
