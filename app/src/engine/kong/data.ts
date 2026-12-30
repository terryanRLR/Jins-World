// 콩알총 대소동의 표: 무기 · 도움 물건 · 먹깨비 · 물결 · 들판. 순수 코드.
// 자리와 거리는 모두 정수다 (한 칸 = 1000). 시간은 박자로 센다 (1초 = 20박자). 그래야 어느 폰에서 셈해도 답이 똑같다.
import { rngNext } from '../rng';

export const U = 1000;
/** 들판 한 변 (칸 · 정수 자리) */
export const FIELD = 44; export const SPAN = FIELD * U;
/** 한 박자 (ms) · 1초의 박자 */
export const BEAT = 50; export const SEC = 1000 / BEAT;
export const MAX_SEATS = 8;

/** 모든 난수는 번호로 뽑는다 (차례로 안 뽑는다): 한 곳이 어긋나도 다른 곳까지 번지지 않게 */
export const hash = (seed: number, a: number, b = 0, c = 0): number => rngNext((seed + Math.imul(a, 7919) + Math.imul(b, 104_729) + Math.imul(c, 1_299_709)) >>> 0).value;

/** 방향 64개. 폰마다 Math.sin 의 끝자리가 다를 수 있어서 여섯째 자리에서 자른다 */
export const DIRS = 64;
export const COS = Array.from({ length: DIRS }, (_, i) => Math.round(Math.cos((i / DIRS) * Math.PI * 2) * 1e6) / 1e6);
export const SIN = Array.from({ length: DIRS }, (_, i) => Math.round(Math.sin((i / DIRS) * Math.PI * 2) * 1e6) / 1e6);
/** 벡터에 가장 가까운 방향 번호 */
export function dirOf(x: number, y: number): number { let best = 0; let top = -Infinity; for (let i = 0; i < DIRS; i++) { const v = x * COS[i] + y * SIN[i]; if (v > top) { top = v; best = i; } } return best; }

// ═══ 무기와 도움 물건 ═══ 저마다 다섯 단계. 다섯째 단계는 「특제」
/** 총알에 적는 번호의 차례. 새 무기는 뒤에만 붙인다 */
export const ARMS = ['pea', 'fan', 'bomb', 'whip', 'boom', 'tofu', 'puff', 'mine', 'zap', 'stink', 'dragon', 'beam'] as const;
export const HELPS = ['salt', 'oil', 'shoe', 'bowl', 'heart', 'sieve'] as const;
export type Arm = (typeof ARMS)[number]; export type Help = (typeof HELPS)[number]; export type Card = Arm | Help;
export const CARDS: Card[] = [...ARMS, ...HELPS];
export const MAX_LV = 5; export const MAX_ARMS = 4; export const MAX_HELPS = 3;
export const isArm = (c: Card): c is Arm => (ARMS as readonly string[]).includes(c);
/** ups[i] = i + 2 단계에서 좋아지는 것 */
export interface CardInfo { name: string; best: string; text: string; ups: [string, string, string, string] }
export const INFO: Record<Card, CardInfo> = {
  pea: { name: '콩알총', best: '콩알 기관총', text: '가까운 먹깨비에게 저절로 쏴요', ups: ['콩알이 두 발씩', '먹깨비를 뚫고 가요', '콩알이 세 발씩', '두두두두 쉬지 않고!'] },
  fan: { name: '완두 부채', best: '완두 소나기', text: '걷는 쪽으로 콩을 부채처럼 뿌려요', ups: ['다섯 발씩', '더 세게', '일곱 발씩', '앞뒤로 한꺼번에!'] },
  bomb: { name: '팥 폭탄', best: '단팥 폭죽', text: '먹깨비가 모인 곳에 던져서 펑!', ups: ['더 넓게', '두 개씩', '더 세게', '세 개씩, 더 크게!'] },
  whip: { name: '콩나물 채찍', best: '콩나물 회오리', text: '둘레를 휘둘러서 멀리 밀쳐요', ups: ['더 길게', '더 세게', '더 자주', '한 바퀴 빙글!'] },
  boom: { name: '강낭콩 부메랑', best: '쌍둥이 부메랑', text: '날아갔다가 돌아오며 두 번 때려요', ups: ['더 세게', '두 개씩', '더 멀리', '네 개를 사방으로!'] },
  tofu: { name: '두부 방패', best: '두부 성벽', text: '내 둘레를 빙빙 돌며 막아요', ups: ['두부 셋', '더 세게', '두부 넷', '두부 여섯!'] },
  puff: { name: '뻥튀기 대포', best: '왕뻥튀기 대포', text: '커다란 뻥튀기가 다 뚫고 굴러가요', ups: ['더 세게', '더 크게', '더 자주', '두 방향으로!'] },
  mine: { name: '땅콩 지뢰', best: '땅콩 밭', text: '지나온 길에 심어요. 밟으면 쾅!', ups: ['더 자주', '더 넓게', '더 세게', '세 개씩 심어요!'] },
  zap: { name: '번쩍콩', best: '벼락콩', text: '번개가 이 먹깨비 저 먹깨비로 옮아가요', ups: ['넷까지 옮아요', '더 세게', '여섯까지', '열까지 번쩍!'] },
  stink: { name: '청국장 구름', best: '묵은 청국장', text: '구수한 냄새에 닿으면 느려지고 아파요', ups: ['더 넓게', '더 세게', '더 넓게', '아주 넓게, 아주 진하게!'] },
  dragon: { name: '콩 용', best: '황금 콩 용', text: '콩으로 빚은 용이 먹깨비 떼를 휘젓고 다녀요', ups: ['더 세게', '두 마리!', '더 오래 날아요', '세 마리가 한꺼번에!'] },
  beam: { name: '들기름 광선', best: '무지개 광선', text: '번쩍! 한 줄로 늘어선 먹깨비를 다 꿰뚫어요', ups: ['더 세게', '더 굵게', '더 자주', '앞뒤 양옆 네 줄기!'] },
  salt: { name: '깨소금', best: '볶은 깨소금', text: '모든 무기가 15% 더 세져요', ups: ['15% 더', '15% 더', '15% 더', '30% 더!'] },
  oil: { name: '참기름', best: '갓 짠 참기름', text: '모든 무기가 8% 더 자주 나가요', ups: ['8% 더', '8% 더', '8% 더', '12% 더!'] },
  shoe: { name: '짚신', best: '꽃 짚신', text: '걸음이 7% 빨라져요', ups: ['7% 더', '7% 더', '7% 더', '10% 더!'] },
  bowl: { name: '함지박', best: '왕 함지박', text: '폭발 · 채찍 · 구름이 10% 커져요', ups: ['10% 더', '10% 더', '10% 더', '15% 더!'] },
  heart: { name: '누룽지', best: '꿀 누룽지', text: '하트가 하나 늘어요', ups: ['하트 하나 더', '하트 하나 더', '하트 하나 더', '하트 둘 더!'] },
  sieve: { name: '대나무 체', best: '도깨비 체', text: '콩을 멀리서도 끌어모아요', ups: ['더 멀리서', '더 멀리서', '더 멀리서', '아주 멀리서!'] },
};
/** 가진 것: CARDS 차례로 단계 하나씩 적은 글 */
export type Gear = string;
export const NEW_GEAR: Gear = '1' + '0'.repeat(CARDS.length - 1);
export const lvOf = (g: Gear, c: Card): number => Number(g[CARDS.indexOf(c)] ?? 0) || 0;
export const raise = (g: Gear, c: Card): Gear => { const i = CARDS.indexOf(c); return i < 0 ? g : g.slice(0, i) + Math.min(MAX_LV, (Number(g[i]) || 0) + 1) + g.slice(i + 1); };
export const ownedOf = (g: Gear): { c: Card; lv: number }[] => CARDS.map((c) => ({ c, lv: lvOf(g, c) })).filter((x) => x.lv > 0);
export const cardName = (c: Card, lv: number): string => (lv >= MAX_LV ? INFO[c].best : INFO[c].name);
/** 이 카드를 집으면 무엇이 좋아지나 */
export const cardText = (c: Card, lv: number): string => (lv === 0 ? INFO[c].text : INFO[c].ups[lv - 1] ?? '');
const step = (lv: number, each: number, last: number): number => (lv >= MAX_LV ? each * 4 + last : each * lv);
/** 도움 물건으로 달라지는 값 */
export interface Mods { dmg: number; fast: number; walk: number; area: number; hearts: number; reach: number }
export function modsOf(g: Gear): Mods {
  return { dmg: 1 + step(lvOf(g, 'salt'), 0.15, 0.3), fast: 1 - step(lvOf(g, 'oil'), 0.08, 0.12), walk: 1 + step(lvOf(g, 'shoe'), 0.07, 0.1), area: 1 + step(lvOf(g, 'bowl'), 0.1, 0.15), hearts: step(lvOf(g, 'heart'), 1, 2), reach: 1 + step(lvOf(g, 'sieve'), 0.35, 0.8) };
}
/** 무기의 수: cd 몇 박자마다 · dmg 한 번에 · n 몇 개 · r 크기나 닿는 거리 · pierce 몇을 더 뚫나 */
export interface Shot { cd: number; dmg: number; n: number; r: number; pierce: number }
const S = (cd: number, dmg: number, n: number, r: number, pierce = 0): Shot => ({ cd, dmg, n, r, pierce });
export const SHOTS: Record<Arm, [Shot, Shot, Shot, Shot, Shot]> = {
  pea: [S(11, 10, 1, 160), S(11, 10, 2, 160), S(10, 11, 2, 160, 1), S(10, 12, 3, 160, 1), S(4, 13, 2, 170, 2)],
  fan: [S(26, 9, 3, 150), S(26, 9, 5, 150), S(24, 12, 5, 150, 1), S(24, 12, 7, 150, 1), S(20, 14, 14, 160, 1)],
  bomb: [S(46, 24, 1, 1_450), S(44, 26, 1, 1_800), S(44, 26, 2, 1_800), S(42, 36, 2, 1_900), S(38, 42, 3, 2_300)],
  whip: [S(28, 14, 1, 2_300), S(28, 15, 1, 2_800), S(26, 22, 1, 2_900), S(20, 23, 1, 3_000), S(16, 28, 2, 3_300)],
  boom: [S(38, 13, 1, 300), S(38, 18, 1, 320), S(36, 18, 2, 320), S(34, 21, 2, 340), S(32, 24, 4, 380)],
  tofu: [S(1, 10, 2, 1_700), S(1, 10, 3, 1_750), S(1, 15, 3, 1_800), S(1, 15, 4, 1_850), S(1, 21, 6, 2_000)],
  puff: [S(66, 28, 1, 620), S(64, 40, 1, 640), S(62, 42, 1, 900), S(48, 46, 1, 920), S(42, 54, 2, 1_100)],
  mine: [S(34, 32, 1, 1_250), S(24, 32, 1, 1_300), S(24, 34, 1, 1_650), S(22, 48, 1, 1_700), S(26, 52, 3, 1_800)],
  zap: [S(34, 15, 3, 3_000), S(32, 16, 4, 3_000), S(32, 24, 4, 3_100), S(28, 25, 6, 3_200), S(22, 28, 10, 3_400)],
  stink: [S(10, 4, 1, 1_600), S(10, 5, 1, 1_900), S(10, 8, 1, 2_000), S(10, 9, 1, 2_400), S(10, 13, 1, 3_000)],
  dragon: [S(100, 12, 1, 640), S(96, 17, 1, 660), S(94, 16, 2, 680), S(90, 19, 2, 720), S(84, 23, 3, 800)],
  beam: [S(54, 24, 1, 420), S(52, 34, 1, 440), S(50, 36, 1, 640), S(42, 42, 1, 660), S(38, 46, 4, 760)],
};

// ═══ 먹깨비 ═══
export interface Foe { name: string; hp: number; /** 한 박자에 가는 거리 */ v: number; r: number; /** 떨구는 콩 */ bean: number; text: string }
export const FOES: Foe[] = [
  { name: '먹깨비', hp: 10, v: 62, r: 400, bean: 1, text: '우르르 몰려와요' },
  { name: '쪼르깨비', hp: 6, v: 116, r: 310, bean: 1, text: '작고 아주 빨라요' },
  { name: '뚱깨비', hp: 80, v: 42, r: 640, bean: 4, text: '느리지만 튼튼해요' },
  { name: '뿔깨비', hp: 26, v: 60, r: 430, bean: 2, text: '멈칫하면 곧 돌진해요. 옆으로 피해요' },
  { name: '퉤깨비', hp: 18, v: 56, r: 400, bean: 2, text: '멀리서 씨앗을 퉤! 뱉어요' },
  { name: '겹깨비', hp: 28, v: 58, r: 500, bean: 1, text: '터지면 쪼르깨비 셋이 나와요' },
  { name: '보따리깨비', hp: 60, v: 96, r: 440, bean: 6, text: '달아나기 전에 잡으면 선물을 떨궈요' },
  { name: '솥뚜껑 대장', hp: 2_000, v: 70, r: 1_250, bean: 40, text: '솥뚜껑을 쓰고 데굴데굴 굴러와요' },
  { name: '떡메 대장', hp: 3_800, v: 58, r: 1_350, bean: 40, text: '떡메로 쿵! 빨간 동그라미에서 나와요' },
  { name: '먹보 대왕', hp: 9_000, v: 54, r: 1_650, bean: 80, text: '씨앗을 사방에 뱉고 졸개를 불러요' },
  { name: '맷돌 대장', hp: 2_000, v: 62, r: 1_250, bean: 40, text: '빙글빙글 돌면서 씨앗을 흩뿌려요. 도는 틈새로 피해요' },
  { name: '천둥 대장', hp: 3_600, v: 56, r: 1_350, bean: 40, text: '북을 치면 벼락이 한 줄로 떨어져요. 줄 밖으로 비켜요' },
  { name: '용깨비 대왕', hp: 8_200, v: 60, r: 1_600, bean: 80, text: '불을 뿜고 하늘에서 내리꽂아요. 빨간 길을 피해요' },
  { name: '방패깨비', hp: 26, v: 54, r: 440, bean: 2, text: '방패가 콩알을 튕겨요. 센 무기로 때려요' },
  { name: '폭탄깨비', hp: 14, v: 64, r: 400, bean: 1, text: '잡으면 펑! 둘레의 먹깨비까지 날려요' },
  { name: '두더지깨비', hp: 24, v: 58, r: 420, bean: 2, text: '땅속으로 와서 코앞에서 불쑥 나와요' },
];
export const RUNNER = 1; export const FAT = 2; export const HORN = 3; export const SPIT = 4; export const LAYER = 5; export const BAG = 6; export const LID = 7; export const MALLET = 8; export const KING = 9; export const GRIND = 10; export const THUNDER = 11; export const DRAGON = 12; export const SHIELD = 13; export const BOMBER = 14; export const MOLE = 15;
export const isBoss = (k: number): boolean => k >= LID && k <= DRAGON;
/** 방패가 한 번에 막아 주는 만큼 */
export const GUARD = 7;

// ═══ 줍는 것 ═══
export const ITEMS = [
  { emoji: '🍙', name: '주먹밥', text: '모두 하트 둘' }, { emoji: '🎆', name: '뻥튀기 한 방', text: '둘레의 먹깨비를 다 날려요' },
  { emoji: '🧲', name: '자석', text: '떨어진 콩을 다 모아요' }, { emoji: '🍧', name: '팥빙수', text: '먹깨비가 꽁꽁 얼어요' },
] as const;

// ═══ 물결 ═══
export type Taste = 'mild' | 'normal' | 'hot';
export const TASTES: Record<Taste, { label: string; hearts: number; spare: number; hp: number; rate: number }> = {
  mild: { label: '순한맛', hearts: 7, spare: 2, hp: 0.75, rate: 0.8 }, normal: { label: '보통맛', hearts: 5, spare: 1, hp: 1, rate: 1 }, hot: { label: '매운맛', hearts: 4, spare: 0, hp: 1.15, rate: 1.2 },
};
/** 몰려오는 모양: 둘러싸기 · 한쪽에서 · 쪼르깨비 떼 · 앞뒤에서 */
export type Mob = 'ring' | 'side' | 'rush' | 'pinch';
/** 물결의 별난 일 */
export type Twist = 'gold' | 'star' | 'swarm' | 'beat' | 'gift';
export const TWISTS: Record<Twist, { name: string; emoji: string; text: string }> = {
  gold: { name: '황금 물결', emoji: '✨', text: '먹깨비가 콩을 두 배로 떨궈요' }, star: { name: '별똥별 지원', emoji: '🌠', text: '하늘에서 별똥별이 떨어져 먹깨비를 날려요' }, swarm: { name: '바글바글', emoji: '🐜', text: '훨씬 많이 와요. 대신 아주 약해요' },
  beat: { name: '신나는 장단', emoji: '🥁', text: '총도 걸음도 빨라져요. 먹깨비도 신나서 빨라요' }, gift: { name: '보따리 잔치', emoji: '🎁', text: '보따리깨비가 넷이나 와요' },
};
/** 물결 하나: secs 길이 · rate 1초에 몇 (한 사람일 때) · mix 누가 얼마나 (FOES 차례) · mob 한꺼번에 몰려오는 때와 모양 · boss */
export interface Wave { secs: number; rate: number; hp: number; mix: number[]; mobs: { at: number; how: Mob; n: number }[]; bag: number; boss: number; line: string; twist: Twist | '' }
const W = (secs: number, rate: number, hp: number, mix: number[], mobs: Wave['mobs'], line: string, boss = -1, bag = 0.35): Wave => ({ secs, rate, hp, mix, mobs, bag, boss, line, twist: '' });
const ring = (at: number, n: number) => ({ at, how: 'ring' as const, n }); const side = (at: number, n: number) => ({ at, how: 'side' as const, n }); const rush = (at: number, n: number) => ({ at, how: 'rush' as const, n });
export const WAVES: Wave[] = [
  W(35, 3.6, 1, [10], [side(0.4, 20), ring(0.75, 26)], '먹깨비가 콩밭에 나타났어요!'),
  W(40, 5, 1.2, [10, 4], [rush(0.3, 20), ring(0.65, 36)], '쪼르깨비도 쪼르르!'),
  W(45, 5, 1.5, [10, 3, 0.8], [side(0.3, 30)], '솥뚜껑 대장이 굴러와요!', LID),
  W(40, 7, 1.9, [10, 3, 1.1, 1.6], [ring(0.22, 40), side(0.5, 40), rush(0.8, 30)], '뿔깨비가 멈칫하면 피해요!'),
  W(45, 8, 2.4, [10, 4, 1.1, 1.4, 1.1], [side(0.22, 44), ring(0.52, 50), rush(0.8, 40)], '퉤깨비가 씨앗을 뱉어요!'),
  W(50, 7, 3, [10, 3, 1.4, 1.4, 1], [ring(0.3, 46)], '떡메 대장이 쿵쿵 내려쳐요!', MALLET),
  W(45, 9.5, 3.7, [10, 4, 1.4, 1.6, 1.1, 1.6], [rush(0.2, 46), ring(0.45, 60), side(0.75, 60)], '겹깨비는 터지면 셋이 돼요!'),
  W(60, 8, 4.4, [10, 4, 1.4, 1.6, 1.1, 1.6], [ring(0.3, 56), side(0.6, 56)], '먹보 대왕이 콩밭을 통째로 먹으러 왔어요!', KING),
];
/** 대장이 나오는 물결마다 고를 수 있는 대장 둘 */
const CHIEFS: Record<number, [number, number]> = { 2: [LID, GRIND], 5: [MALLET, THUNDER], 7: [KING, DRAGON] };
const CHIEF_LINE: Record<number, string> = { [LID]: '솥뚜껑 대장이 굴러와요!', [MALLET]: '떡메 대장이 쿵쿵 내려쳐요!', [KING]: '먹보 대왕이 콩밭을 통째로 먹으러 왔어요!', [GRIND]: '맷돌 대장이 빙글빙글 돌며 와요!', [THUNDER]: '천둥 대장이 둥둥 북을 쳐요!', [DRAGON]: '하늘에서 용깨비 대왕이 내려와요!' };
const ODD_LINE: Record<number, string> = { [HORN]: '뿔깨비가 멈칫하면 피해요!', [SPIT]: '퉤깨비가 씨앗을 뱉어요!', [LAYER]: '겹깨비는 터지면 셋이 돼요!', [SHIELD]: '방패깨비가 줄지어 와요!', [BOMBER]: '폭탄깨비다! 모였을 때 터뜨려요!', [MOLE]: '땅이 들썩들썩! 두더지깨비예요!' };
/** 별난 먹깨비가 물결에 섞이는 몫 */
const ODD_SHARE: Record<number, number> = { [HORN]: 1.5, [SPIT]: 1.1, [LAYER]: 1.6, [SHIELD]: 1.7, [BOMBER]: 2, [MOLE]: 1.5 };
const TWIST_IDS = Object.keys(TWISTS) as Twist[];
/** 씨앗 하나로 정해지는 이번 게임의 꾸밈: 들판 셋 · 대장 셋 · 별난 먹깨비의 차례 · 고를 수 있는 무기 · 물결마다의 별난 일 */
export interface Deal { fields: Field[]; chiefs: number[]; odd: number[]; arms: Arm[]; twists: Twist[] }
const shuffled = <T,>(l: readonly T[], seed: number, salt: number): T[] => { const out = [...l]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(hash(seed, i, salt, 201) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const deals = new Map<number, Deal>();
export function dealOf(seed: number): Deal {
  let d = deals.get(seed); if (d) return d;
  d = { fields: shuffled(FIELDS, seed, 1).slice(0, 3), chiefs: [2, 5, 7].map((w) => CHIEFS[w][hash(seed, w, 2, 202) < 0.5 ? 0 : 1]), odd: shuffled([HORN, SPIT, LAYER, SHIELD, BOMBER, MOLE], seed, 3), arms: ['pea', ...shuffled(ARMS.slice(1), seed, 4).slice(0, 8)], twists: shuffled(TWIST_IDS, seed, 5) };
  if (deals.size > 60) deals.clear(); deals.set(seed, d); return d;
}
/** 다음 게임에서 쉬게 할 번호들: 들판 0 ~ · 대장 10 ~ · 별난 먹깨비 30 ~ · 별난 일 50 ~ */
export const dealNos = (seed: number): number[] => { const d = dealOf(seed); return [...d.fields.map((f) => FIELDS.indexOf(f)), ...d.chiefs.map((k) => 10 + k), ...d.odd.slice(0, 3).map((k) => 30 + k), ...d.twists.slice(0, 2).map((x) => 50 + TWIST_IDS.indexOf(x))]; };
const wavesMemo = new Map<string, Wave>();
/** 이번 게임의 i 번 물결 (WAVES 의 번호). 세기는 표를 따르고, 누가 어떻게 오는지가 판마다 다르다 */
export function waveOf(seed: number, i: number): Wave {
  const key = `${seed}/${i}`; const got = wavesMemo.get(key); if (got) return got; const b = WAVES[i]; const d = dealOf(seed); const R = (a: number) => hash(seed, i, a, 203); const mix = Array<number>(FOES.length).fill(0); mix[0] = b.mix[0]; if (i > 0) mix[RUNNER] = Math.round(b.mix[RUNNER] * (0.6 + 0.8 * R(1)) * 10) / 10; if (b.mix[FAT]) mix[FAT] = Math.round(b.mix[FAT] * (0.75 + 0.5 * R(2)) * 100) / 100;
  // 별난 먹깨비는 뒤로 갈수록 가짓수가 는다. 둘째 물결에도 어쩌다 하나
  const n = i < 3 ? 0 : i === 3 ? 1 : i < 6 ? 2 : 3; for (const k of d.odd.slice(0, n)) mix[k] = ODD_SHARE[k]; const early = d.odd.find((k) => k === BOMBER || k === SHIELD); if ((i === 1 || i === 2) && early !== undefined && R(3) < 0.5) mix[early] = 0.9;
  const boss = b.boss < 0 ? -1 : d.chiefs[[2, 5, 7].indexOf(i)]; const twist: Twist | '' = b.boss >= 0 || i === 0 ? '' : d.twists[[1, 3, 4, 6].indexOf(i)] ?? '';
  const mobs = b.mobs.map((m, j) => { const x = R(10 + j); const how: Mob = i === 0 ? m.how : x < 0.3 ? 'ring' : x < 0.55 ? 'side' : x < 0.75 && i > 1 ? 'pinch' : x < 0.75 ? 'side' : 'rush'; return { at: Math.round((m.at + (R(20 + j) - 0.5) * 0.1) * 1_000) / 1_000, how, n: Math.round((m.how === 'rush' ? m.n / 0.8 : m.n) * (how === 'rush' ? 0.8 : 1)) }; });
  const fresh = i === 3 ? d.odd[0] : i === 4 ? d.odd[1] : i === 6 ? d.odd[2] : -1; const w: Wave = { ...b, mix, mobs, boss, twist, bag: 0.25 + 0.2 * R(4), line: boss >= 0 ? CHIEF_LINE[boss] : fresh >= 0 ? ODD_LINE[fresh] : b.line };
  if (wavesMemo.size > 200) wavesMemo.clear(); wavesMemo.set(key, w); return w;
}
/** 놀이 길이마다 어떤 물결을 차례로 하나 */
export const ROUTES = { short: [0, 1, 2, 4, 7], normal: [0, 1, 2, 3, 5, 7], long: [0, 1, 2, 3, 4, 5, 6, 7] } as const;
export type Length = keyof typeof ROUTES;
/** 대장이 안 쓰러지면 물결 끝에서 이만큼 더 (초) */
export const BOSS_MORE = 40;

// ═══ 들판 ═══
export const FIELDS = ['bean', 'market', 'moon', 'snow', 'beach', 'cloud'] as const; export type Field = (typeof FIELDS)[number];
export const FIELD_NAME: Record<Field, string> = { bean: '한낮 콩밭', market: '노을 장터', moon: '달밤 논두렁', snow: '눈 덮인 들', beach: '여름 바닷가', cloud: '무지개 구름 위' };
/** 들판마다 다른 바닥. 사람은 걸음이 이만큼, 먹깨비는 저만큼 */
export const FLOORS: Record<Field, { n: number; r: [number, number]; me: number; foe: number; text: string } | null> = {
  bean: null, market: null, moon: null, snow: { n: 11, r: [2_000, 3_300], me: 1.38, foe: 1, text: '얼음판 위에서는 씽씽 빨라져요' }, beach: { n: 9, r: [2_300, 3_900], me: 0.8, foe: 0.5, text: '얕은 물에 들어가면 먹깨비가 훨씬 느려져요' }, cloud: { n: 16, r: [1_300, 2_000], me: 1.75, foe: 1, text: '무지개 구름을 밟으면 붕 날듯이 달려요' },
};
export interface Floor { x: number; y: number; r: number }
export function floorsOf(seed: number, stage: number, field: Field): Floor[] {
  const F = FLOORS[field]; const out: Floor[] = []; if (!F) return out; for (let i = 0; i < 80 && out.length < F.n; i++) { const r = Math.round((F.r[0] + hash(seed, i, stage, 16) * (F.r[1] - F.r[0])) / 40) * 40; const x = Math.round(2 * U + hash(seed, i, stage, 14) * (SPAN - 4 * U)); const y = Math.round(2 * U + hash(seed, i, stage, 15) * (SPAN - 4 * U)); if (out.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r + 700) ** 2)) continue; out.push({ x, y, r }); } return out;
}
/** 막는 것: 볏짚 · 항아리 · 바위. 가운데는 비워 둔다 */
export interface Rock { x: number; y: number; r: number; k: number }
export function rocksOf(seed: number, stage: number): Rock[] {
  const out: Rock[] = []; for (let i = 0; i < 60 && out.length < 13; i++) {
    const x = Math.round(3 * U + hash(seed, i, stage, 11) * (SPAN - 6 * U)); const y = Math.round(3 * U + hash(seed, i, stage, 12) * (SPAN - 6 * U)); const k = Math.floor(hash(seed, i, stage, 13) * 3); const r = [1_050, 720, 860][k];
    if (Math.abs(x - SPAN / 2) < 4 * U && Math.abs(y - SPAN / 2) < 4 * U) continue; if (out.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r + 2_600) ** 2)) continue; out.push({ x, y, r, k });
  }
  return out;
}
