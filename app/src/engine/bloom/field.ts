// 펑펑 꽃밭의 판: 11 × 13 칸. 장독(#)은 안 부서지고, 덤불(b)은 꽃잎이 닿으면 걷히고, 흙(.)은 걸어 다닌다.
// 판은 글자 143개 한 줄로 적는다 (Firebase 에 가볍게). 순수 코드.
import { rngInt, rngNext, shuffle } from '../rng';

export const W = 11; export const H = 13; export const CELLS = W * H;
export const at = (x: number, y: number): number => y * W + x;
export const xOf = (c: number): number => c % W; export const yOf = (c: number): number => Math.floor(c / W);
export const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;
/** 방향: 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽 */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, 1, 0, -1]; export const DY = [-1, 0, 1, 0];
/** 처음부터 있는 장독 */
export const isJar = (c: number): boolean => xOf(c) % 2 === 1 && yOf(c) % 2 === 1;

/** 출발 자리 (여덟까지). 뒤의 둘은 처음에 비워 두는 칸: 그쪽에 심고 반대쪽으로 꺾어 숨을 수 있다 */
const SPOTS: [number, number, number, number, number, number][] = [
  [0, 0, 1, 0, 0, 1], [10, 12, 9, 12, 10, 11], [10, 0, 9, 0, 10, 1], [0, 12, 1, 12, 0, 11],
  [0, 6, 1, 6, 0, 5], [10, 6, 9, 6, 10, 7], [4, 0, 5, 0, 4, 1], [6, 12, 5, 12, 6, 11],
];
export const startOf = (i: number): number => at(SPOTS[i % 8][0], SPOTS[i % 8][1]);

/** 덤불이 나는 만큼 (첫 꽃밭) */
const BUSHY = 0.8;
export function makeField(seed: number, players: number): string {
  const free = new Set(SPOTS.slice(0, players).flatMap(([a, b, c, d, e, f]) => [at(a, b), at(c, d), at(e, f)])); let s = seed >>> 0; let out = '';
  for (let c = 0; c < CELLS; c++) { const r = rngNext(s); s = r.state; out += isJar(c) ? '#' : !free.has(c) && r.value < BUSHY ? 'b' : '.'; }
  return out;
}

// ═══ 덤불 속에 든 것 ═══
/** 한 글자 이름은 판에 적는 글자. w 는 나오는 무게, most 는 이만큼까지 는다 */
export type Loot = 's' | 'w' | 'v' | 'k' | 'h';
export const LOOT: Record<Loot, { emoji: string; title: string; text: string; w: number; most: number }> = {
  s: { emoji: '🌱', title: '씨앗 주머니', text: '꽃망울을 하나 더 심어요', w: 31, most: 6 },
  w: { emoji: '🚿', title: '물뿌리개', text: '꽃잎이 한 칸 더 멀리 퍼져요', w: 29, most: 8 },
  v: { emoji: '👟', title: '꽃신', text: '발이 빨라져요', w: 20, most: 5 },
  k: { emoji: '🥾', title: '장화', text: '꽃망울을 밀면 뻥 차요', w: 9, most: 1 },
  h: { emoji: '👒', title: '밀짚모자', text: '꽃잎을 한 번 막아 줘요', w: 11, most: 1 },
};
export const LOOT_IDS = Object.keys(LOOT) as Loot[];
const LOOT_RATE = 0.36;
/** 판마다 어느 덤불에 무엇이 들었나. 덤불이 걷혀야 보인다. 고르게 나오게: 몇 개를 넣을지 먼저 정하고 섞는다 */
export function hideLoot(seed: number, grid: string, on: boolean): string {
  const out = Array<string>(CELLS).fill('.'); if (!on) return out.join(''); const bushes = [...grid].flatMap((g, c) => (g === 'b' ? [c] : [])); const n = Math.round(bushes.length * LOOT_RATE); const all = LOOT_IDS.reduce((a, x) => a + LOOT[x].w, 0);
  const bag: Loot[] = []; for (const x of LOOT_IDS) for (let i = 0; i < Math.round((n * LOOT[x].w) / all); i++) bag.push(x); const mix = shuffle(bushes, (seed ^ 0x5bd1e995) >>> 0);
  bag.slice(0, bushes.length).forEach((x, i) => { out[mix.items[i]] = x; }); return out.join('');
}

// ═══ 좁아지는 꽃밭 ═══
/** 바깥부터 빙 돌며 장독이 떨어지는 차례. 가운데 열세 칸은 남는다 */
export const JAR_ORDER: number[] = (() => {
  const out: number[] = []; let [x0, y0, x1, y1] = [0, 0, W - 1, H - 1];
  for (let ring = 0; ring < 4; ring++, x0++, y0++, x1--, y1--) {
    for (let x = x0; x <= x1; x++) out.push(at(x, y0)); for (let y = y0 + 1; y <= y1; y++) out.push(at(x1, y)); for (let x = x1 - 1; x >= x0; x--) out.push(at(x, y1)); for (let y = y1 - 1; y > y0; y--) out.push(at(x0, y));
  }
  return out.filter((c) => !isJar(c));
})();
export const JAR_STEP = 420;
/** 떨어지기 전에 그림자가 보이는 시간 */
export const JAR_WARN = 1_800;

export const pick = (state: number, n: number) => rngInt(state, 0, n - 1);
/** 숫자 여럿으로 정해지는 0~1 (NPC 의 마음. 심판이 바뀌어도 같다) */
export const hash = (...n: number[]): number => { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ (Math.round(x) | 0), 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 2246822507); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
