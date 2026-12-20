// 이름 · 아바타 고르기에 쓰는 목록 (설계안 4-1, 4-2, 4-3)

export const TITLES = [
  '아빠', '엄마', '할머니', '할아버지', '오빠', '언니', '형', '누나',
  '동생', '이모', '삼촌', '고모', '막내',
];

export const MODIFIERS = [
  '번개손', '허풍쟁이', '행운의', '졸린', '배고픈', '무적의', '귀여운', '전설의',
  '소심한', '올인하는', '카이 장인', '원카드 사냥꾼', '주사위 요정', '눈치 백단', '포커페이스',
  '웃음 많은', '승부욕 강한', '느긋한', '용감한', '수줍은', '반짝이는', '꼼꼼한', '씩씩한',
  '잠꾸러기', '먹보', '달리는', '노래하는', '춤추는', '행복한', '신난',
];

export const NAME_EMOJIS = [
  '⚡', '🔥', '🍀', '⭐', '🌈', '🎲', '🃏', '👑', '💖', '😎',
  '🍗', '🍩', '🌸', '🚀', '🎯', '🐾',
];

/** 아바타 얼굴 24종. name 은 이름을 비웠을 때 자동 이름(「토끼1」)에 쓴다. */
export const FACES: { emoji: string; name: string }[] = [
  { emoji: '🐻', name: '곰' }, { emoji: '🦊', name: '여우' }, { emoji: '🐰', name: '토끼' },
  { emoji: '🐯', name: '호랑이' }, { emoji: '🐼', name: '판다' }, { emoji: '🐸', name: '개구리' },
  { emoji: '🐱', name: '고양이' }, { emoji: '🐶', name: '강아지' }, { emoji: '🐧', name: '펭귄' },
  { emoji: '🐢', name: '거북이' }, { emoji: '🦁', name: '사자' }, { emoji: '🐨', name: '코알라' },
  { emoji: '🐷', name: '돼지' }, { emoji: '🐵', name: '원숭이' }, { emoji: '🐮', name: '소' },
  { emoji: '🐔', name: '닭' }, { emoji: '🦉', name: '부엉이' }, { emoji: '🐙', name: '문어' },
  { emoji: '🦄', name: '유니콘' }, { emoji: '🐹', name: '햄스터' }, { emoji: '🐳', name: '고래' },
  { emoji: '🦖', name: '공룡' }, { emoji: '🐿️', name: '다람쥐' }, { emoji: '🦔', name: '고슴도치' },
];

export const BGS = [
  '#ffd6d6', '#ffe8c2', '#fff6b3', '#d9f5c5', '#c8f0ec', '#cfe4ff',
  '#e3d7ff', '#ffd6f0', '#e0e0e0', '#ff8a80', '#4fc3f7', '#81c784',
];

export const ACCS = ['', '👑', '🎩', '🎀', '🕶️', '🧢', '🌸', '🎧', '🪄', '⭐', '🍀', '🎈'];

export const COLORS = [
  '#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#9775fa', '#f783ac',
];

export function faceName(emoji: string): string {
  return FACES.find((f) => f.emoji === emoji)?.name ?? '손님';
}
