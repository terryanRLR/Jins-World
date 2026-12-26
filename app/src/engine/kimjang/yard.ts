// 김장독을 지켜라의 판과 표: 마당 셋(길 · 무기 자리) · 무기 넷 · 도둑들 · 떼가 오는 차례. 순수 코드.
// 길 위의 자리는 「입구에서 몇 걸음」 하나로 적는다 (1000 = 한 칸). 정수만 쓰면 어느 폰에서 굴려도 답이 같다.

export const W = 10; export const H = 13;
/** 길 위 자리의 단위: 한 칸이 1000 */
export const U = 1000;

export type Yard = 'yard' | 'garden' | 'hill';
export const TOUR: Yard[] = ['yard', 'garden', 'hill'];
type P = [number, number];
interface Def { title: string; line: string; /** 걷는 길들 */ roads: P[][]; /** 무기를 세우는 자리 */ spots: P[]; /** 땅굴: 길 번호 · 들어가는 곳 · 나오는 곳 (칸) */ burrow?: [number, P, P][] }
/** 장독대: 도둑이 노리는 곳 */
export const HOME: P = [5, 11.3];
export const YARDS: Record<Yard, Def> = {
  yard: {
    title: '뒷마당', line: '길이 하나예요. 모퉁이 안쪽에 세우면 두 번 쏠 수 있어요.',
    roads: [[[1.6, -0.7], [1.6, 2.1], [8.4, 2.1], [8.4, 5.7], [1.6, 5.7], [1.6, 9.3], [5, 9.3], HOME]],
    spots: [[3.4, 0.76], [5.1, 0.76], [6.8, 0.76], [1.7, 3.9], [3.4, 3.9], [5.1, 3.9], [6.8, 3.9], [3.3, 7.5], [5, 7.5], [6.7, 7.5], [8.4, 7.5], [6.7, 9.4], [6.9, 10.98], [1.4, 11.2], [3, 10.9]],
  },
  garden: {
    title: '텃밭', line: '도둑이 양쪽에서 와요! 까치는 길을 안 지키고 날아와요.',
    roads: [[[-0.7, 1.6], [3, 1.6], [3, 4.8], [5, 4.8], [5, 7.4], [1.7, 7.4], [1.7, 10.2], [5, 10.2], HOME], [[10.7, 1.6], [7, 1.6], [7, 4.8], [5, 4.8], [5, 7.4], [8.3, 7.4], [8.3, 10.2], [5, 10.2], HOME]],
    spots: [[5, 1.4], [5, 3.1], [1.3, 3.3], [8.7, 3.3], [1.4, 5.3], [8.6, 5.3], [3.2, 6.1], [6.8, 6.1], [3.4, 8.8], [5, 8.8], [6.6, 8.8], [1.6, 11.9], [8.4, 11.9]],
  },
  hill: {
    title: '고갯마루', line: '땅굴로 숨으면 못 쏴요. 샛길로 오는 도둑도 있고, 도깨비가 무기를 멈춰요.',
    roads: [[[8.4, -0.7], [8.4, 2], [1.6, 2], [1.6, 5.2], [8.4, 5.2], [8.4, 8.4], [1.8, 8.4], [1.8, 10.6], [5, 10.6], HOME], [[-0.7, 5.2], [1.6, 5.2], [8.4, 5.2], [8.4, 8.4], [1.8, 8.4], [1.8, 10.6], [5, 10.6], HOME]],
    spots: [[3.3, 0.72], [5, 0.72], [6.7, 0.72], [3.3, 3.6], [5, 3.6], [6.7, 3.6], [8.5, 3.6], [1.5, 6.8], [3.2, 6.8], [5, 6.8], [6.7, 6.8], [6.6, 10.1], [8.4, 10.1], [1.5, 12.1]],
    burrow: [[0, [3.6, 5.2], [6.4, 5.2]], [1, [3.6, 5.2], [6.4, 5.2]]],
  },
};

// ═══ 길 ═══
export interface Road { pts: P[]; /** 꺾이는 곳마다 입구에서의 거리 (U) */ at: number[]; len: number; air: boolean; /** 땅굴 구간 (U) */ dig: [number, number][] }
const lay = (pts: P[], air = false): Road => { const at = [0]; for (let i = 1; i < pts.length; i++) { const x = pts[i][0] - pts[i - 1][0]; const y = pts[i][1] - pts[i - 1][1]; at.push(at[i - 1] + Math.round(Math.sqrt(x * x + y * y) * U)); } return { pts, at, len: at[at.length - 1], air, dig: [] }; };
/** 길 위 d 만큼 간 곳 */
export function spotOn(r: Road, d0: number): P { const d = Math.max(0, Math.min(r.len, d0)); let i = 1; while (i < r.at.length - 1 && d > r.at[i]) i++; const [ax, ay] = r.pts[i - 1]; const [bx, by] = r.pts[i]; const q = (d - r.at[i - 1]) / Math.max(1, r.at[i] - r.at[i - 1]); return [ax + (bx - ax) * q, ay + (by - ay) * q]; }
/** 이 자리가 길에서 몇 걸음째인가 (땅굴 어귀 찾기) */
function along(r: Road, p: P): number { for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1]; const [bx, by] = r.pts[i]; const l = r.at[i] - r.at[i - 1]; const k = ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2); if (k >= 0 && k <= 1 && Math.abs(ax + (bx - ax) * k - p[0]) + Math.abs(ay + (by - ay) * k - p[1]) < 0.01) return Math.round(r.at[i - 1] + l * k); } return 0; }
const roadsMemo = new Map<Yard, Road[]>();
/** 걷는 길들, 그 뒤에 그만큼의 하늘길 (입구에서 장독대로 곧장) */
export function roadsOf(k: Yard): Road[] {
  let l = roadsMemo.get(k); if (l) return l; const def = YARDS[k]; const walk = def.roads.map((p) => lay(p)); for (const [i, a, b] of def.burrow ?? []) walk[i].dig.push([along(walk[i], a), along(walk[i], b)]);
  // 까치는 위쪽 구석에서 온다 (길마다 하나, 길이 하나면 양쪽)
  l = [...walk, ...([[0.4, -0.7], [9.6, -0.7]] as P[]).map((p) => lay([p, [p[0] < 5 ? 2.6 : 7.4, 5.4], HOME], true))]; roadsMemo.set(k, l); return l;
}
export const airFrom = (k: Yard): number => YARDS[k].roads.length;
export const hidden = (r: Road, d: number): boolean => r.dig.some(([a, b]) => d > a && d < b);

// ═══ 무기 ═══
export type Arm = 'g' | 'c' | 'w' | 'm';
export const ARMS: Arm[] = ['g', 'c', 'w', 'm'];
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
};
/** 되팔면 돌려받는 것 */
export const sellOf = (k: Arm, lv: number): number => Math.floor(ARM[k].cost.slice(0, lv).reduce((a, b) => a + b, 0) * 0.07) * 10;

// ═══ 도둑 ═══
export type Kind = 'm' | 'r' | 'b' | 'k' | 't' | 'R' | 'B' | 'D';
export interface ThiefDef { name: string; line: string; hp: number; /** 한 박자에 가는 거리 (U) */ pace: number; /** 한 번에 집는 독 */ grab: number; pay: number; /** 맞을 때마다 이만큼 덜 아프다 */ hard: number; /** 그림 크기 (칸) */ size: number; boss?: boolean }
export const THIEF: Record<Kind, ThiefDef> = {
  m: { name: '쪼르르 생쥐', line: '약하지만 빨라요', hp: 24, pace: 175, grab: 1, pay: 4, hard: 0, size: 0.8 },
  r: { name: '슬금 너구리', line: '김치라면 어디든 와요', hp: 62, pace: 112, grab: 1, pay: 7, hard: 0, size: 1.05 },
  t: { name: '냄비 두더지', line: '냄비를 써서 고추총이 잘 안 통해요', hp: 80, pace: 95, grab: 1, pay: 10, hard: 6, size: 1 },
  k: { name: '얌체 까치', line: '길을 안 따라오고 날아와요', hp: 46, pace: 120, grab: 1, pay: 8, hard: 0, size: 0.95 },
  b: { name: '우당탕 멧돼지', line: '튼튼하고, 독을 두 개씩 들어요', hp: 260, pace: 74, grab: 2, pay: 20, hard: 2, size: 1.35 },
  R: { name: '너구리 두목', line: '생쥐를 자꾸 불러내요', hp: 700, pace: 60, grab: 3, pay: 60, hard: 1, size: 1.9, boss: true },
  B: { name: '산적 멧돼지', line: '갑자기 와다다 달려요', hp: 900, pace: 55, grab: 3, pay: 60, hard: 3, size: 2, boss: true },
  D: { name: '밥도둑 도깨비', line: '방망이로 무기를 멈춰요. 멈춘 무기를 눌러 깨워요', hp: 1100, pace: 54, grab: 4, pay: 80, hard: 3, size: 2, boss: true },
};

// ═══ 떼 ═══
/** 한 무리: 무엇이 · 몇이나 · 몇 박자마다 · 어느 길로(-1 이면 번갈아) · 떼가 시작되고 몇 박자 뒤 */
export type Pack = [Kind, number, number, number, number];
const WAVES: Record<Yard, Pack[][]> = {
  yard: [
    [['r', 5, 16, 0, 0]],
    [['m', 9, 8, 0, 0]],
    [['r', 6, 13, 0, 0], ['m', 5, 7, 0, 70]],
    [['b', 1, 1, 0, 0], ['r', 6, 12, 0, 20]],
    [['m', 12, 6, 0, 0], ['r', 5, 10, 0, 60]],
    [['b', 2, 45, 0, 0], ['m', 8, 6, 0, 40]],
    [['r', 5, 10, 0, 0], ['R', 1, 1, 0, 50]],
  ],
  garden: [
    [['r', 6, 14, -1, 0]],
    [['k', 4, 18, -1, 0], ['m', 6, 9, -1, 20]],
    [['t', 5, 16, -1, 0], ['m', 6, 7, -1, 50]],
    [['b', 2, 20, -1, 0], ['k', 5, 12, -1, 40]],
    [['r', 10, 8, -1, 0], ['t', 4, 12, -1, 50]],
    [['k', 9, 9, -1, 0], ['b', 2, 20, -1, 30]],
    [['m', 10, 6, -1, 0], ['B', 1, 1, 1, 40], ['t', 5, 12, 0, 60]],
  ],
  hill: [
    [['r', 6, 12, 0, 0], ['m', 5, 7, 0, 60]],
    [['t', 6, 13, 0, 0], ['k', 3, 16, -1, 30]],
    [['m', 12, 6, 1, 0], ['r', 5, 11, 0, 20]],
    [['b', 3, 24, 0, 0], ['k', 5, 10, -1, 30]],
    [['t', 6, 10, 1, 0], ['r', 8, 8, 0, 10]],
    [['b', 3, 20, -1, 0], ['m', 12, 5, 1, 40], ['k', 4, 10, -1, 60]],
    [['t', 5, 10, 1, 0], ['D', 1, 1, 0, 30], ['r', 6, 10, 0, 60]],
  ],
};
export type Len = 'short' | 'normal' | 'long';
/** 길이마다 몇째 떼들을 쓰나 (대장은 늘 맨 끝) */
export const LENS: Record<Len, { label: string; use: number[] }> = { short: { label: '짧게 (다섯 떼)', use: [0, 1, 3, 4, 6] }, normal: { label: '보통 (일곱 떼)', use: [0, 1, 2, 3, 4, 5, 6] }, long: { label: '길게 (열 떼)', use: [0, 1, 2, 3, 2, 4, 5, 3, 5, 6] } };
export const wavesOf = (k: Yard, len: Len): Pack[][] => LENS[len].use.map((i) => WAVES[k][i]);
/** 떼 하나에서 나오는 차례: [박자, 무엇, 길] */
export function comers(k: Yard, len: Len, i: number): [number, Kind, number][] {
  const roads = YARDS[k].roads.length; const out: [number, Kind, number][] = [];
  for (const [kind, n, gap, road, from] of wavesOf(k, len)[i] ?? []) for (let j = 0; j < n; j++) out.push([from + j * gap, kind, kind === 'k' ? roads + (j % 2) : road < 0 ? j % roads : road]);
  return out.map((x, j) => ({ x, j })).sort((a, b) => a.x[0] - b.x[0] || a.j - b.j).map((a) => a.x);
}
