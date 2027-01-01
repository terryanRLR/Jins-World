// 거대 대장 토벌이 할 때마다 다른 까닭: 대장 · 마당 · 오늘의 버릇 · 갑옷 조각이 번호(seed) 하나에서 나온다. 숫자를 바꾸고 싶으면 여기만 고친다.
import { WAYS, dice } from '../tank/land';
import { BOSSES, BOSS_IDS, type BossId } from './boss';

export type Taste = 'easy' | 'normal' | 'hard';
/** hp 대장의 힘 · hurt 아픈 만큼 · rest 짓 사이의 틈 · spare 모두의 하트 */
export const TASTES: Record<Taste, { hp: number; hurt: number; rest: number; spare: number }> = {
  easy: { hp: 0.66, hurt: 0.6, rest: 1.35, spare: 6 }, normal: { hp: 1, hurt: 1, rest: 1, spare: 4 }, hard: { hp: 1.25, hurt: 1.3, rest: 0.72, spare: 3 },
};
export type TraitId = 'plain' | 'twin' | 'ember' | 'hasty' | 'huge' | 'gears' | 'gift' | 'night';
export interface Trait { id: TraitId; name: string; emoji: string; text: string }
export const TRAITS: Trait[] = [
  { id: 'twin', name: '두 번 쿵', emoji: '👣', text: '내려친 자리를 한 번 더 내려쳐요' },
  { id: 'ember', name: '뜨거운 발자국', emoji: '🔥', text: '터진 자리가 한동안 뜨거워요' },
  { id: 'hasty', name: '성질 급한 날', emoji: '💨', text: '쉬지 않고 덤벼요. 그 대신 덜 아파요' },
  { id: 'huge', name: '밥 많이 먹은 날', emoji: '🍚', text: '더 커다래요. 맞히기는 쉬워요' },
  { id: 'gears', name: '태엽 부자', emoji: '⚙️', text: '지켜 주는 태엽이 더 자주 나와요' },
  { id: 'gift', name: '선물 터진 날', emoji: '🎁', text: '로망 상자가 두 배로 떨어져요' },
  { id: 'night', name: '깜깜한 밤', emoji: '🌙', text: '밤이에요. 빛나는 갑옷을 노려요' },
];
export const PLAIN: Trait = { id: 'plain', name: '', emoji: '', text: '' };
export const traitOf = (id: string): Trait => TRAITS.find((t) => t.id === id) ?? PLAIN;

/** 로망 상자: 밟으면 온 식구 편이 되어 대장을 때린다 */
export type SuperId = 'dragon' | 'storm' | 'stars' | 'ice';
export const SUPERS: Record<SuperId, { name: string; emoji: string; text: string }> = {
  dragon: { name: '아기 용 소환', emoji: '🐲', text: '용이 날아와 불을 뿜어요' }, storm: { name: '번개 폭풍', emoji: '⚡', text: '대장 머리 위로 번개가 쏟아져요' }, stars: { name: '별똥별 소나기', emoji: '🌠', text: '별이 우르르 떨어져요' }, ice: { name: '꽁꽁 얼음', emoji: '🧊', text: '대장이 잠깐 얼어붙어요' },
};
export const SUPER_IDS = Object.keys(SUPERS) as SuperId[];
/** 불러낸 뒤 맞을 때까지 · 모두 보여 주는 동안 */
export const SUPER_HIT = 1_700; export const SUPER_MS = 3_200;

export interface Deal { boss: BossId; way: string; trait: TraitId; picks: number[][]; supers: SuperId[]; size: number }
const dealt = new Map<string, Deal>();
export function dealOf(seed: number, want: 'tour' | BossId): Deal {
  const key = `${seed}:${want}`; let v = dealt.get(key); if (v) return v; const d = dice(seed ^ 0x2f1b); const boss = want === 'tour' ? BOSS_IDS[d.int(0, BOSS_IDS.length - 1)] : (d.num(), want); const way = WAYS[d.int(0, WAYS.length - 1)].id; const trait = TRAITS[d.int(0, TRAITS.length - 1)].id;
  const pick = (all: number, n: number) => { const l = Array.from({ length: all }, (_, i) => i); for (let i = l.length - 1; i > 0; i--) { const j = d.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, n).sort((a, b) => a - b); };
  const picks = BOSSES[boss].layers.map((l) => pick(l.from.length, l.n)); const supers = pick(SUPER_IDS.length, 4).map((i) => SUPER_IDS[i]); for (let i = 3; i > 0; i--) { const j = d.int(0, i); [supers[i], supers[j]] = [supers[j], supers[i]]; }
  v = { boss, way, trait, picks, supers, size: trait === 'huge' ? 1.2 : 1 }; if (dealt.size > 40) dealt.clear(); dealt.set(key, v); return v;
}
/** 요즘 나온 것 (engine/fresh.ts): 대장 0 ~ · 버릇 10 ~ · 마당 20 ~ */
export const dealNos = (seed: number, want: 'tour' | BossId): number[] => { const d = dealOf(seed, want); return [...(want === 'tour' ? [BOSS_IDS.indexOf(d.boss)] : []), 10 + TRAITS.findIndex((t) => t.id === d.trait), 20 + WAYS.findIndex((w) => w.id === d.way)]; };

/** 대장의 힘 (한 겹씩). 사람이 많을수록 는다 */
export const powerOf = (layer: number, n: number, taste: Taste): number => Math.round((260 + 1_170 * n) * TASTES[taste].hp * [0.3, 0.34, 0.36][layer]);
