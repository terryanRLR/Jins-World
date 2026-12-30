// 김장독을 지켜라의 판과 표: 마당 여섯(길 · 무기 자리) · 무기 일곱(마당마다 넷) · 도둑들 · 씨앗에서 나오는 떼. 순수 코드.
// 길 위의 자리는 「입구에서 몇 걸음」 하나로 적는다 (1000 = 한 칸). 정수만 쓰면 어느 폰에서 굴려도 답이 같다.

import { rngNext } from '../rng';

export const W = 10; export const H = 13;
/** 길 위 자리의 단위: 한 칸이 1000 */
export const U = 1000;

export type Yard = 'yard' | 'garden' | 'hill' | 'snow' | 'shore' | 'bamboo';
export const PLACES: Yard[] = ['yard', 'garden', 'hill', 'snow', 'shore', 'bamboo'];
/** 세 곳을 차례로 할 때 하루마다 고를 수 있는 마당. 뒤로 갈수록 어렵다 */
export const TIERS: Yard[][] = [['yard', 'snow'], ['garden', 'shore'], ['hill', 'bamboo']];
export const tierOf = (k: Yard): number => TIERS.findIndex((l) => l.includes(k));
export const TOUR: Yard[] = ['yard', 'garden', 'hill'];
/** 마당에 있는 커다란 것: 누르면 온 마당에 큰일이 난다 */
export type Toy = 'ball' | 'whale' | 'pole';
export const TOY: Record<Toy, { name: string; line: string; go: string }> = {
  ball: { name: '큰 눈덩이', line: '눈덩이를 누르면 길을 따라 굴러가며 도둑을 덮쳐요', go: '데굴데굴!' }, whale: { name: '아기 고래', line: '고래를 누르면 물을 뿜어 도둑을 흠뻑 적셔요', go: '푸우우!' }, pole: { name: '장승', line: '장승을 누르면 눈에서 번쩍! 앞선 도둑 여섯을 혼내요', go: '번쩍!' },
};
type P = [number, number];
interface Def { title: string; line: string; /** 걷는 길들 */ roads: P[][]; /** 무기를 세우는 자리 */ spots: P[]; /** 땅굴: 길 번호 · 들어가는 곳 · 나오는 곳 (칸) */ burrow?: [number, P, P][]; /** 빙판: 길 번호 · 어디부터 · 어디까지 */ slick?: [number, P, P][]; /** 밀물에 잠기는 높이 (위 · 아래) */ low?: [number, number]; toy?: { k: Toy; at: P } }
/** 장독대: 도둑이 노리는 곳 */
export const HOME: P = [5, 11.3];
export const YARDS: Record<Yard, Def> = {
  yard: {
    title: '뒷마당', line: '길이 하나예요. 모퉁이 안쪽에 세우면 두 번 쏠 수 있어요.',
    roads: [[[1.6, -0.7], [1.6, 2.1], [8.4, 2.1], [8.4, 5.7], [1.6, 5.7], [1.6, 9.3], [5, 9.3], HOME]],
    spots: [[3.4, 0.76], [5.1, 0.76], [6.8, 0.76], [1.7, 3.9], [3.4, 3.9], [5.1, 3.9], [6.8, 3.9], [3.3, 7.5], [5, 7.5], [6.7, 7.5], [8.4, 7.5], [6.7, 9.4], [6.9, 10.98], [1.4, 11.2], [3, 10.9]],
  },
  garden: {
    title: '텃밭', line: '도둑이 양쪽에서 와요! 왼쪽 오른쪽을 다 막아요.',
    roads: [[[-0.7, 1.6], [3, 1.6], [3, 4.8], [5, 4.8], [5, 7.4], [1.7, 7.4], [1.7, 10.2], [5, 10.2], HOME], [[10.7, 1.6], [7, 1.6], [7, 4.8], [5, 4.8], [5, 7.4], [8.3, 7.4], [8.3, 10.2], [5, 10.2], HOME]],
    spots: [[5, 1.4], [5, 3.1], [1.3, 3.3], [8.7, 3.3], [1.4, 5.3], [8.6, 5.3], [3.2, 6.1], [6.8, 6.1], [3.4, 8.8], [5, 8.8], [6.6, 8.8], [1.6, 11.9], [8.4, 11.9]],
  },
  hill: {
    title: '고갯마루', line: '땅굴로 숨으면 못 쏴요. 샛길로 오는 도둑도 있어요.',
    roads: [[[8.4, -0.7], [8.4, 2], [1.6, 2], [1.6, 5.2], [8.4, 5.2], [8.4, 8.4], [1.8, 8.4], [1.8, 10.6], [5, 10.6], HOME], [[-0.7, 5.2], [1.6, 5.2], [8.4, 5.2], [8.4, 8.4], [1.8, 8.4], [1.8, 10.6], [5, 10.6], HOME]],
    spots: [[3.3, 0.72], [5, 0.72], [6.7, 0.72], [3.3, 3.6], [5, 3.6], [6.7, 3.6], [8.5, 3.6], [1.5, 6.8], [3.2, 6.8], [5, 6.8], [6.7, 6.8], [6.6, 10.1], [8.4, 10.1], [1.5, 12.1]],
    burrow: [[0, [3.6, 5.2], [6.4, 5.2]], [1, [3.6, 5.2], [6.4, 5.2]]],
  },
  snow: {
    title: '눈 오는 산골', line: '빙판에서는 도둑이 쭈르륵 빨라져요. 큰 눈덩이를 눌러 굴려 봐요!',
    roads: [[[1.6, -0.7], [1.6, 8.8], [5, 8.8], [5, 2], [8.4, 2], [8.4, 10.4], [5, 10.4], HOME]],
    spots: [[3.3, 0.9], [3.3, 2.5], [3.3, 4.1], [3.3, 5.7], [3.3, 7.2], [5, 0.7], [6.7, 0.7], [6.7, 3.7], [6.7, 5.3], [6.7, 6.9], [6.7, 8.5], [3.2, 10.5], [1.4, 10.6], [8.6, 12]],
    slick: [[0, [1.6, 3], [1.6, 7]], [0, [8.4, 4], [8.4, 8.4]]], toy: { k: 'ball', at: [8.6, 0.65] },
  },
  shore: {
    title: '갯마을', line: '밀물이 들면 낮은 땅이 잠겨요. 젖은 무기는 쉬고, 물총만 신나요!',
    roads: [[[-0.7, 1.5], [3.3, 1.5], [3.3, 4.5], [1.5, 4.5], [1.5, 9.9], [5, 9.9], HOME], [[10.7, 1.5], [6.7, 1.5], [6.7, 4.5], [8.5, 4.5], [8.5, 9.9], [5, 9.9], HOME]],
    spots: [[5, 1.5], [5, 3.1], [5, 4.7], [1.4, 3], [8.6, 3], [3.3, 6.2], [6.7, 6.2], [3.3, 8], [6.7, 8], [5, 8.6], [1.5, 11.6], [8.5, 11.6]],
    low: [5.5, 8.9], toy: { k: 'whale', at: [5, 6.7] },
  },
  bamboo: {
    title: '달밤 대숲', line: '문이 셋이에요. 떼마다 오는 문이 달라요. 등불이 켜진 문을 봐요!',
    roads: [[[1.6, -0.7], [1.6, 2.4], [5, 2.4], [5, 5], [1.6, 5], [1.6, 8], [8.4, 8], [8.4, 10.4], [5, 10.4], HOME], [[5, -0.7], [5, 5], [1.6, 5], [1.6, 8], [8.4, 8], [8.4, 10.4], [5, 10.4], HOME], [[8.4, -0.7], [8.4, 2.4], [5, 2.4], [5, 5], [1.6, 5], [1.6, 8], [8.4, 8], [8.4, 10.4], [5, 10.4], HOME]],
    spots: [[3.3, 0.75], [6.7, 0.75], [1.6, 3.7], [3.3, 3.7], [6.7, 3.9], [8.4, 3.9], [6.7, 5.6], [5, 6.5], [3.3, 6.5], [5, 9.2], [6.7, 9.2], [3.3, 9.7], [1.6, 9.7]],
    toy: { k: 'pole', at: [8.5, 6.1] },
  },
};

// ═══ 길 ═══
export interface Road { pts: P[]; /** 꺾이는 곳마다 입구에서의 거리 (U) */ at: number[]; len: number; air: boolean; /** 땅굴 구간 (U) */ dig: [number, number][]; /** 빙판 구간 (U) */ ice: [number, number][] }
const lay = (pts: P[], air = false): Road => { const at = [0]; for (let i = 1; i < pts.length; i++) { const x = pts[i][0] - pts[i - 1][0]; const y = pts[i][1] - pts[i - 1][1]; at.push(at[i - 1] + Math.round(Math.sqrt(x * x + y * y) * U)); } return { pts, at, len: at[at.length - 1], air, dig: [], ice: [] }; };
/** 길 위 d 만큼 간 곳 */
export function spotOn(r: Road, d0: number): P { const d = Math.max(0, Math.min(r.len, d0)); let i = 1; while (i < r.at.length - 1 && d > r.at[i]) i++; const [ax, ay] = r.pts[i - 1]; const [bx, by] = r.pts[i]; const q = (d - r.at[i - 1]) / Math.max(1, r.at[i] - r.at[i - 1]); return [ax + (bx - ax) * q, ay + (by - ay) * q]; }
/** 이 자리가 길에서 몇 걸음째인가 (땅굴 어귀 찾기) */
function along(r: Road, p: P): number { for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1]; const [bx, by] = r.pts[i]; const l = r.at[i] - r.at[i - 1]; const k = ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2); if (k >= 0 && k <= 1 && Math.abs(ax + (bx - ax) * k - p[0]) + Math.abs(ay + (by - ay) * k - p[1]) < 0.01) return Math.round(r.at[i - 1] + l * k); } return 0; }
const roadsMemo = new Map<Yard, Road[]>();
/** 걷는 길들, 그 뒤에 그만큼의 하늘길 (입구에서 장독대로 곧장) */
export function roadsOf(k: Yard): Road[] {
  let l = roadsMemo.get(k); if (l) return l; const def = YARDS[k]; const walk = def.roads.map((p) => lay(p)); for (const [i, a, b] of def.burrow ?? []) walk[i].dig.push([along(walk[i], a), along(walk[i], b)]); for (const [i, a, b] of def.slick ?? []) walk[i].ice.push([along(walk[i], a), along(walk[i], b)]);
  // 까치는 위쪽 구석에서 온다 (길마다 하나, 길이 하나면 양쪽)
  l = [...walk, ...([[0.4, -0.7], [9.6, -0.7]] as P[]).map((p) => lay([p, [p[0] < 5 ? 2.6 : 7.4, 5.4], HOME], true))]; roadsMemo.set(k, l); return l;
}
export const airFrom = (k: Yard): number => YARDS[k].roads.length;
export const hidden = (r: Road, d: number): boolean => r.dig.some(([a, b]) => d > a && d < b);
export const slippy = (r: Road, d: number): boolean => r.ice.some(([a, b]) => d > a && d < b);
/** 밀물: 이만큼마다 이만큼 동안 잠긴다 (박자) */
export const TIDE = 260; const TIDE_IN = 175; const TIDE_OUT = 252;
export const flooded = (k: Yard, t: number): boolean => !!YARDS[k].low && t % TIDE >= TIDE_IN && t % TIDE < TIDE_OUT;
export const tideIn = (t: number): number => (TIDE_IN - (t % TIDE) + TIDE) % TIDE;
export const isLow = (k: Yard, y: number): boolean => { const l = YARDS[k].low; return !!l && y > l[0] && y < l[1]; };

// ═══ 무기 ═══
export type Arm = 'g' | 'c' | 'w' | 'm' | 'o' | 'f' | 'z';
/** 누름에 적는 번호의 차례. 새 무기는 뒤에만 붙인다 */
export const ARMS: Arm[] = ['g', 'c', 'w', 'm', 'o', 'f', 'z'];
/** 마당마다 고르는 넷: 고추총 · 여럿 때리기 하나 · 늦추기 하나 · 센 것 하나 */
export const SETS: Arm[][] = (['c', 'f'] as Arm[]).flatMap((a) => (['w', 'o'] as Arm[]).flatMap((b) => (['m', 'z'] as Arm[]).map((c): Arm[] => ['g', a, b, c])));
export interface ArmDef {
  name: string; emoji: string; line: string; /** 세우는 값 · 2단계 · 3단계로 키우는 값 */ cost: [number, number, number];
  dmg: [number, number, number]; /** 몇 박자마다 쏘나 */ gap: [number, number, number]; /** 닿는 거리 (칸) */ range: [number, number, number];
  /** 터지는 넓이 (칸, 0 이면 하나만) */ splash: [number, number, number]; /** 날아가는 빠르기 (칸/박자) */ fly: number; /** 하늘을 나는 것도 맞히나 */ air: boolean; /** 3단계에서 좋아지는 것 */ top: string;
}
export const ARM: Record<Arm, ArmDef> = {
  g: { name: '고추총', emoji: '🌶️', line: '빨라요. 까치도 맞혀요', cost: [50, 50, 90], dmg: [8, 13, 15], gap: [5, 5, 4], range: [2.4, 2.6, 2.9], splash: [0, 0, 0], fly: 1.3, air: true, top: '둘을 한꺼번에 쏴요' },
  c: { name: '배추 대포', emoji: '🥬', line: '여럿을 한 번에! 까치는 못 맞혀요', cost: [80, 75, 130], dmg: [20, 34, 56], gap: [16, 15, 14], range: [2.6, 2.8, 3.1], splash: [1, 1.1, 1.5], fly: 0.6, air: false, top: '더 넓게 터져요' },
  w: { name: '동치미 물총', emoji: '🧊', line: '맞으면 느려져요. 까치도 맞혀요', cost: [60, 55, 100], dmg: [4, 7, 12], gap: [10, 9, 8], range: [2.3, 2.5, 2.8], splash: [0.8, 0.9, 1.2], fly: 0.9, air: true, top: '훨씬 더 느려져요' },
  m: { name: '무 투석기', emoji: '🪨', line: '멀리, 아주 세게! 대신 느려요', cost: [110, 100, 170], dmg: [70, 120, 200], gap: [30, 28, 25], range: [3.7, 4, 4.4], splash: [0, 0, 0.7], fly: 0.55, air: true, top: '맞으면 잠깐 어질어질' },
  o: { name: '참기름 단지', emoji: '🫙', line: '미끄덩! 도둑이 뒤로 쭉 밀려나요', cost: [60, 60, 105], dmg: [9, 15, 24], gap: [18, 16, 14], range: [2.5, 2.7, 3], splash: [0.8, 0.95, 1.2], fly: 0.7, air: false, top: '훨씬 더 멀리 미끄러져요' },
  f: { name: '마늘 폭죽', emoji: '🎆', line: '멀리서 펑펑! 까치도 맞혀요', cost: [90, 80, 140], dmg: [18, 30, 48], gap: [18, 17, 16], range: [3.2, 3.5, 3.9], splash: [0.95, 1.1, 1.5], fly: 0.75, air: true, top: '하늘 가득 크게 터져요' },
  z: { name: '벼락 솥뚜껑', emoji: '⚡', line: '번개가 옆 도둑에게 옮겨 가요', cost: [110, 100, 170], dmg: [37, 62, 98], gap: [22, 20, 18], range: [2.6, 2.8, 3.2], splash: [0, 0, 0], fly: 99, air: true, top: '번개가 다섯까지 옮겨 가요' },
};
/** 참기름에 미끄러지는 거리 (U) · 두목 */
export const SLIP = [650, 850, 1_200]; export const SLIP_BOSS = 160;
/** 벼락이 모두 몇에게 옮겨 가나 */
export const CHAIN = [3, 4, 5];
/** 되팔면 돌려받는 것 */
export const sellOf = (k: Arm, lv: number): number => Math.floor(ARM[k].cost.slice(0, lv).reduce((a, b) => a + b, 0) * 0.07) * 10;

// ═══ 도둑 ═══
export type Kind = 'm' | 'r' | 'b' | 'k' | 't' | 'f' | 'h' | 'j' | 'o' | 'u' | 'p' | 'R' | 'B' | 'D' | 'T' | 'N';
export interface ThiefDef { name: string; line: string; hp: number; /** 한 박자에 가는 거리 (U) */ pace: number; /** 한 번에 집는 독 */ grab: number; pay: number; /** 맞을 때마다 이만큼 덜 아프다 */ hard: number; /** 그림 크기 (칸) */ size: number; boss?: boolean; /** 떼를 짤 때의 무게 · 몇 박자마다 하나씩 */ load: number; gap: number }
export const THIEF: Record<Kind, ThiefDef> = {
  m: { name: '쪼르르 생쥐', line: '약하지만 빨라요', hp: 24, pace: 175, grab: 1, pay: 4, hard: 0, size: 0.8, load: 34, gap: 7 },
  r: { name: '슬금 너구리', line: '김치라면 어디든 와요', hp: 62, pace: 112, grab: 1, pay: 7, hard: 0, size: 1.05, load: 62, gap: 11 },
  t: { name: '냄비 두더지', line: '냄비를 써서 고추총이 잘 안 통해요', hp: 80, pace: 95, grab: 1, pay: 10, hard: 6, size: 1, load: 95, gap: 12 },
  k: { name: '얌체 까치', line: '길을 안 따라오고 날아와요', hp: 46, pace: 120, grab: 1, pay: 8, hard: 0, size: 0.95, load: 62, gap: 12 },
  b: { name: '우당탕 멧돼지', line: '튼튼하고, 독을 두 개씩 들어요', hp: 260, pace: 74, grab: 2, pay: 20, hard: 2, size: 1.35, load: 270, gap: 24 },
  f: { name: '살금 여우', line: '덤불인 척해요. 눌러서 들춰요!', hp: 74, pace: 100, grab: 1, pay: 10, hard: 0, size: 1.05, load: 95, gap: 16 },
  h: { name: '데굴 고슴도치', line: '몸을 말면 딱딱해져요', hp: 96, pace: 118, grab: 1, pay: 11, hard: 0, size: 1, load: 115, gap: 14 },
  j: { name: '깡충 토끼', line: '갑자기 껑충 뛰어요', hp: 40, pace: 88, grab: 1, pay: 6, hard: 0, size: 0.95, load: 52, gap: 9 },
  o: { name: '뒤뚱 오리 엄마', line: '잡으면 아기 오리 셋이 쏟아져요', hp: 120, pace: 84, grab: 1, pay: 9, hard: 0, size: 1.25, load: 185, gap: 26 },
  u: { name: '아기 오리', line: '엄마를 따라왔어요', hp: 26, pace: 140, grab: 1, pay: 3, hard: 0, size: 0.7, load: 34, gap: 7 },
  p: { name: '복돼지', line: '독은 안 훔쳐요. 잡으면 배춧잎이 와르르!', hp: 150, pace: 125, grab: 0, pay: 70, hard: 0, size: 1.15, load: 0, gap: 1 },
  R: { name: '너구리 두목', line: '생쥐를 자꾸 불러내요', hp: 700, pace: 60, grab: 3, pay: 60, hard: 1, size: 1.9, boss: true, load: 0, gap: 1 },
  B: { name: '산적 멧돼지', line: '갑자기 와다다 달려요', hp: 900, pace: 55, grab: 3, pay: 60, hard: 3, size: 2, boss: true, load: 0, gap: 1 },
  D: { name: '밥도둑 도깨비', line: '방망이로 무기를 재워요. 눌러 깨워요', hp: 1100, pace: 54, grab: 4, pay: 80, hard: 3, size: 2, boss: true, load: 0, gap: 1 },
  T: { name: '곶감 무서운 호랑이', line: '어흥! 하면 무기가 멈춰요. 눌러 깨워요', hp: 950, pace: 57, grab: 3, pay: 70, hard: 2, size: 2, boss: true, load: 0, gap: 1 },
  N: { name: '꼬리 아홉 구미호', line: '스르륵 사라져요. 콕 누르면 들켜요!', hp: 900, pace: 58, grab: 4, pay: 80, hard: 1, size: 2, boss: true, load: 0, gap: 1 },
};
/** 고슴도치가 몸을 말았나 · 토끼가 뛰는 중인가 (tune 은 박자 + 번호 × 7) */
export const curled = (k: Kind, tune: number): boolean => k === 'h' && tune % 90 < 28; export const CURL = 12;
export const HOP_EVERY = 26; export const HOP = 5; export const leaping = (k: Kind, tune: number): boolean => k === 'j' && tune % HOP_EVERY < HOP;

// ═══ 떼 ═══ 마당과 씨앗에서 나온다. 무게(load)의 합은 정해져 있고, 무엇이 어떻게 오는지가 판마다 다르다
/** 한 무리: 무엇이 · 몇이나 · 몇 박자마다 · 어느 길들로 (번갈아) · 떼가 시작되고 몇 박자 뒤 */
export type Pack = [Kind, number, number, number[], number];
/** 떼마다의 무게. 맨 끝은 두목 곁에 오는 무리 */
const LOAD: Record<Yard, number[]> = {
  yard: [310, 320, 540, 640, 720, 810, 310], garden: [370, 450, 680, 840, 1000, 1080, 780], hill: [540, 750, 760, 1110, 1066, 1440, 850],
  snow: [310, 320, 540, 640, 720, 810, 310], shore: [370, 450, 680, 840, 1000, 1080, 780], bamboo: [540, 750, 760, 1110, 1066, 1440, 850],
};
const ODD: Kind[] = ['t', 'k', 'f', 'h', 'j', 'o']; const BOSSES: Kind[][] = [['R', 'B'], ['B', 'T', 'R'], ['D', 'N', 'T']];
/** 오늘의 마당: 고를 무기 넷 · 오늘 오는 별난 도둑들 · 두목 · 떼 일곱 */
export interface Day { set: number; arms: Arm[]; odd: Kind[]; boss: Kind; waves: Pack[][] }
const dayMemo = new Map<string, Day>();
export function dayFor(k: Yard, seed: number): Day {
  const key = `${k}${seed}`; const got = dayMemo.get(key); if (got) return got; let q = (seed ^ 0x3c6ef372) >>> 0; const r = () => { const x = rngNext(q); q = x.state; return x.value; }; const pick = <T,>(l: readonly T[]): T => l[Math.floor(r() * l.length)];
  const tier = tierOf(k); const bag = [...ODD]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } const odd = bag.slice(0, 2 + tier); const set = Math.floor(r() * SETS.length); const boss = pick(BOSSES[tier]);
  const roads = YARDS[k].roads.length; let was = -1;
  /** 이 떼가 쓰는 길들 */
  const ways = (): number[] => { if (roads === 1) return [0]; const x = r(); if (k === 'hill') return x < 0.6 ? [0] : x < 0.82 ? [0, 1] : [1]; if (roads === 2) return x < 0.6 ? [0, 1] : x < 0.8 ? [0] : [1]; let a = Math.floor(r() * 3); if (a === was) a = (a + 1) % 3; was = a; return x < 0.5 ? [a] : [a, (a + 1 + Math.floor(r() * 2)) % 3]; };
  const small = odd.filter((x) => THIEF[x].load < 60); const mid = odd.filter((x) => THIEF[x].load >= 60 && x !== 'o'); const lead: Kind[] = [];
  const pack = (kind: Kind, load: number, way: number[], from: number): Pack => { const n = Math.max(1, Math.min(14, Math.round(load / THIEF[kind].load))); const gap = Math.max(5, Math.min(Math.round(THIEF[kind].gap * (0.85 + r() * 0.35)), Math.floor((165 - from) / n))); return [kind, n, gap, way, from]; };
  const waves: Pack[][] = LOAD[k].map((load, i) => {
    const way = ways(); const fresh = (l: Kind[]) => { const c = l.filter((x) => x !== lead[lead.length - 1]); return pick(c.length ? c : l); };
    if (i === 6) { const a = fresh(['r', ...odd]); const b = pick(['m', ...small, ...mid] as Kind[]); return [pack(a, load * 0.6, way, 0), [boss, 1, 1, [way[0]], 38 + Math.floor(r() * 14)], pack(b, load * 0.4, ways(), 62)]; }
    if (i === 0) { const a = fresh(['r', 'm', ...small, ...mid.filter((x) => x !== 'f')]); lead.push(a); return r() < 0.6 ? [pack(a, load, way, 0)] : [pack(a, load * 0.6, way, 0), pack(a === 'm' ? 'r' : 'm', load * 0.4, way, 60)]; }
    // 셋째 다음부터는 큰 것이 하나씩 섞인다
    const heavy = i >= 3 && (i === 3 || i === 5 || r() < 0.3); const x = r(); const out: Pack[] = [];
    if (heavy) { const big: Kind = odd.includes('o') && r() < 0.4 ? 'o' : 'b'; const n = Math.max(1, Math.round((load * (0.36 + 0.2 * r())) / THIEF[big].load)); out.push([big, n, Math.min(28, Math.floor(120 / n)), way, Math.floor(r() * 30)]); lead.push(big); const left = load - n * THIEF[big].load; if (left > 60) out.push(pack(fresh(['r', 'm', ...small, ...mid]), left, r() < 0.6 ? way : ways(), 20 + Math.floor(r() * 25))); }
    else if (x < 0.25) { const a = fresh(['m', ...(small.length ? small : ['m' as Kind])]); lead.push(a); out.push(pack(a, load * 0.62, way, 0), pack('r', load * 0.38, way, 55)); }
    else { const a = fresh(['r', ...mid, ...mid]); lead.push(a); const l: Kind[] = ['m', 'r', ...small, ...mid]; out.push(pack(a, load * 0.55, way, 0), pack(pick(l.filter((z) => z !== a)), load * 0.45, r() < 0.5 ? way : ways(), 45 + Math.floor(r() * 25))); }
    return out;
  });
  // 복돼지는 하루에 한 번, 어쩌다 두 번
  for (const i of r() < 0.3 ? [2, 5] : [2 + Math.floor(r() * 3)]) waves[i] = [...waves[i], ['p', 1, 1, [Math.floor(r() * (k === 'hill' ? 1 : roads))], 50 + Math.floor(r() * 50)]];
  const d: Day = { set, arms: SETS[set], odd, boss, waves }; if (dayMemo.size > 200) dayMemo.clear(); dayMemo.set(key, d); return d;
}
export type Len = 'short' | 'normal' | 'long';
/** 길이마다 몇째 떼들을 쓰나 (대장은 늘 맨 끝) */
export const LENS: Record<Len, { label: string; use: number[] }> = { short: { label: '짧게 (다섯 떼)', use: [0, 1, 3, 4, 6] }, normal: { label: '보통 (일곱 떼)', use: [0, 1, 2, 3, 4, 5, 6] }, long: { label: '길게 (열 떼)', use: [0, 1, 2, 3, 2, 4, 5, 3, 5, 6] } };
export const countOf = (len: Len): number => LENS[len].use.length;
export const wavesOf = (k: Yard, len: Len, seed: number): Pack[][] => LENS[len].use.map((i) => dayFor(k, seed).waves[i]);
const comeMemo = new Map<string, [number, Kind, number][]>();
/** 떼 하나에서 나오는 차례: [박자, 무엇, 길] */
export function comers(k: Yard, len: Len, i: number, seed: number): [number, Kind, number][] {
  const key = `${k}${len}${i}/${seed}`; const got = comeMemo.get(key); if (got) return got; const roads = YARDS[k].roads.length; const out: [number, Kind, number][] = [];
  for (const [kind, n, gap, way, from] of wavesOf(k, len, seed)[i] ?? []) for (let j = 0; j < n; j++) out.push([from + j * gap, kind, kind === 'k' ? roads + (j % 2) : way[j % way.length]]);
  const l = out.map((x, j) => ({ x, j })).sort((a, b) => a.x[0] - b.x[0] || a.j - b.j).map((a) => a.x); if (comeMemo.size > 400) comeMemo.clear(); comeMemo.set(key, l); return l;
}
