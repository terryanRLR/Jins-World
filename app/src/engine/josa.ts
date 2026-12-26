// 이름 뒤의 조사: 받침이 있으면 「이 · 을 · 으로」, 없으면 「가 · 를 · 로」. 이름 끝의 숫자와 이모지도 안다 (엄마2 → 엄마2가, 삼촌⚡ → 삼촌⚡이).
/** 숫자를 읽을 때 받침이 있나: 영 일 삼 육 칠 팔 */
const DIGIT_BATCHIM = '013678';

/** 마지막 글자의 받침: 0 없음 · 8 은 ㄹ. 모르는 글자면 null */
export function batchim(word: string): number | null {
  for (const ch of Array.from(word).reverse()) {
    if (ch >= '가' && ch <= '힣') return (ch.charCodeAt(0) - 0xac00) % 28;
    if (ch >= '0' && ch <= '9') return DIGIT_BATCHIM.includes(ch) ? ('178'.includes(ch) ? 8 : 1) : 0;
    if (/[\p{L}]/u.test(ch)) return null; // 영어 이름은 읽는 법을 모른다
  }
  return null;
}
const pick = (word: string, yes: string, no: string, both: string) => { const b = batchim(word); return b === null ? both : b ? yes : no; };

/** 조사만: 이 / 가 */
export const igaOf = (word: string) => pick(word, '이', '가', '이(가)');
/** 이름과 함께: 아빠가 · 삼촌이 */
export const iga = (word: string) => word + igaOf(word);
/** 을 / 를, 이름과 함께: 종이용을 · 종이문어를 */
export const eul = (word: string) => word + pick(word, '을', '를', '을(를)');
/** 로 / 으로 (ㄹ 받침은 로) */
export const roOf = (word: string) => (batchim(word) === 8 ? '로' : pick(word, '으로', '로', '(으)로'));
