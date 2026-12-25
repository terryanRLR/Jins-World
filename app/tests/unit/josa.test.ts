import { describe, expect, it } from 'vitest';
import { batchim, iga, roOf } from '../../src/engine/josa';
describe('조사', () => {
  it('받침을 보고 이 · 가', () => { expect(['아빠', '엄마', '삼촌', '동생', '느긋한 거북이', '승부사 호랑이', '형'].map(iga)).toEqual(['아빠가', '엄마가', '삼촌이', '동생이', '느긋한 거북이가', '승부사 호랑이가', '형이']); });
  it('이름 끝의 숫자와 이모지', () => { expect(['엄마2', '토끼1', '곰3', '삼촌 ⚡', '번개손 엄마 🐾', '아빠, 삼촌'].map(iga)).toEqual(['엄마2가', '토끼1이', '곰3이', '삼촌 ⚡이', '번개손 엄마 🐾가', '아빠, 삼촌이']); });
  it('모르는 글자면 둘 다 적는다', () => { expect(iga('Jin')).toBe('Jin이(가)'); expect(iga('?')).toBe('?이(가)'); expect(batchim('')).toBeNull(); });
  it('으로 · 로: ㄹ 받침은 로', () => { expect(['강', '길', '나'].map(roOf)).toEqual(['으로', '로', '로']); });
});
