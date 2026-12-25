// 말풍선 꾸미기 (설계안 5-2): 말풍선 모양 8종 · 글자색 6종 · 등장 효과 8종 (없음 포함)
// 대부분은 처음부터 열려 있고, 몇 개는 업적(설계안 7-1)을 얻으면 열린다.
// 순수 코드: 고를 수 있는 것 · 열렸나 · 이상한 값 고치기. 그림은 ui/styles.css.
import { achById } from '../engine/achievements';

export interface Deco {
  bubble: string;
  text: string;
  entrance: string;
}

/** 열리는 조건: 그 업적을 얻었거나, 업적을 n개 넘게 얻었거나 */
export type Unlock = { ach: string } | { count: number };

export interface DecoItem {
  id: string;
  name: string;
  icon: string;
  unlock?: Unlock;
}

export const BUBBLES: DecoItem[] = [
  { id: 'basic', name: '기본', icon: '💬' },
  { id: 'cloud', name: '구름', icon: '☁️' },
  { id: 'heart', name: '하트', icon: '💗' },
  { id: 'bolt', name: '번개', icon: '⚡', unlock: { ach: 'flash' } },
  { id: 'star', name: '별', icon: '⭐', unlock: { ach: 'bjgod' } },
  { id: 'hanji', name: '한지', icon: '📜' },
  { id: 'neon', name: '네온', icon: '🌃', unlock: { count: 3 } },
  { id: 'hand', name: '손글씨', icon: '✍️' },
];

/** 글자색: 내 색이 기본. dark 는 흰 말풍선 위 글자, light 는 네온처럼 어두운 말풍선 위 글자 */
export interface TextColor { id: string; name: string; dark: string; light: string }
export const TEXT_COLORS: TextColor[] = [
  { id: 'mine', name: '내 색', dark: '', light: '' },
  { id: 'black', name: '검정', dark: '#222222', light: '#ffffff' },
  { id: 'red', name: '빨강', dark: '#c92a2a', light: '#ff8787' },
  { id: 'blue', name: '파랑', dark: '#1864ab', light: '#74c0fc' },
  { id: 'green', name: '초록', dark: '#2b8a3e', light: '#8ce99a' },
  { id: 'purple', name: '보라', dark: '#6741d9', light: '#b197fc' },
];

export const ENTRANCES: DecoItem[] = [
  { id: 'zzan', name: '짠!', icon: '✨' },
  { id: 'fireworks', name: '폭죽', icon: '🎆', unlock: { count: 1 } },
  { id: 'door', name: '문 열고 등장', icon: '🚪' },
  { id: 'parachute', name: '낙하산', icon: '🪂' },
  { id: 'rocket', name: '로켓', icon: '🚀' },
  { id: 'cart', name: '카트 타고', icon: '🛒', unlock: { ach: 'racer' } },
  { id: 'royal', name: '왕의 행차', icon: '👑', unlock: { count: 10 } },
  { id: 'none', name: '없음', icon: '✕' },
];

export const DEFAULT_DECO: Deco = { bubble: 'basic', text: 'mine', entrance: 'zzan' };

export function isOpen(item: { unlock?: Unlock }, got: Record<string, number>): boolean {
  const u = item.unlock;
  if (!u) return true;
  if ('ach' in u) return got[u.ach] !== undefined;
  return Object.keys(got).length >= u.count;
}

/** 잠긴 것의 설명 (예: 「⚡ 번개손 칭호를 얻으면 열려요」) */
export function unlockText(item: { unlock?: Unlock }): string {
  const u = item.unlock;
  if (!u) return '';
  if ('ach' in u) {
    const a = achById(u.ach);
    return a ? `${a.emoji} ${a.title} 칭호를 얻으면 열려요` : '';
  }
  return `칭호를 ${u.count}개 얻으면 열려요`;
}

/** 모르는 값은 기본값으로. got 을 주면 잠긴 것도 기본값으로 (내 프로필을 저장할 때) */
export function normalizeDeco(raw: unknown, got?: Record<string, number>): Deco {
  const r = (raw ?? {}) as Partial<Deco>;
  const pick = (list: { id: string; unlock?: Unlock }[], v: unknown, d: string) => {
    const item = list.find((x) => x.id === v);
    if (!item) return d;
    if (got && !isOpen(item, got)) return d;
    return item.id;
  };
  return {
    bubble: pick(BUBBLES, r.bubble, DEFAULT_DECO.bubble),
    text: pick(TEXT_COLORS, r.text, DEFAULT_DECO.text),
    entrance: pick(ENTRANCES, r.entrance, DEFAULT_DECO.entrance),
  };
}

/** 옛 브라우저는 color-mix 를 몰라서, 내 색 글자는 검정으로 보인다 */
const MIX_OK = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', 'color-mix(in srgb, red 50%, black)');

/** 말풍선 글자색 (my 는 그 사람의 내 색) */
export function textColorOf(deco: Deco, my: string): { dark: string; light: string } {
  const c = TEXT_COLORS.find((x) => x.id === deco.text);
  if (!c || c.id === 'mine') return { dark: MIX_OK ? `color-mix(in srgb, ${my} 60%, #000)` : '#222222', light: my };
  return { dark: c.dark, light: c.light };
}
