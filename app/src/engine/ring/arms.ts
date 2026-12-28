// 으라차차 링의 무기 여덟. 모두 집에 있는 물건이다. 센 무기는 없고 저마다 하는 일이 다르다: 멀리 닿기 · 당기기 · 밀기 · 막기 · 던지기 · 메치기 · 날기.
// 동작 하나의 이름은 한 글자: 1 2 3 톡톡톡 · h 꾹 모은 것 · s 재주 · t u v 재주에 이어지는 것 · a 엉덩방아(뛰어올라 누르기) · g 프라이팬에 튕긴 것 · c 모으는 중 · d 내려찍는 중.
export type ArmId = 'bang' | 'hand' | 'spring' | 'pan' | 'fan' | 'gyul' | 'ssireum' | 'umb';
export const ARM_IDS: ArmId[] = ['bang', 'hand', 'spring', 'pan', 'fan', 'gyul', 'ssireum', 'umb'];
export interface ShotDef { /** 빠르기 · 위로 · 떨어지는 힘 */ v: number; vz: number; g: number; /** 날아가는 때 (ms) · 크기 */ ms: number; r: number; /** 여러 개를 나눠 던진다 · 벌어지는 각도 */ fan?: number; spread?: number; /** 떨어진 자리에서 터지는 넓이 */ blast?: number }
export interface Move {
  /** 휘두르기 전 · 닿는 동안 · 거두는 동안 (ms) */
  wind: number; live: number; rest: number;
  /** 닿는 거리(가운데에서 가운데까지) · 반쪽 각도 */
  reach: number; arc: number;
  /** 아픈 만큼 · 옆으로 · 위로 날리는 빠르기 · 멈칫하는 때 */
  n: number; kb: number; up: number; stun: number;
  /** 하는 동안 걷는 몫 · 앞으로 내딛는 빠르기 */
  go?: number; step?: number;
  /** 뛰면 피한다 */
  low?: boolean;
  shot?: ShotDef; /** 잡아 들고 있는 때 */ grab?: number; /** 끌어당긴다 */ pull?: boolean;
  /** 이어지는 동작 · 나를 띄우는 빠르기 · 막는 때 · 둥실 떠 있는 때 */
  then?: string; lift?: number; guard?: number; glide?: number;
}
export interface Arm {
  id: ArmId; name: string; emoji: string; text: string;
  speed: number; /** 무게 (무거울수록 덜 날아간다) */ weight: number;
  /** 재주: 이름 · 다시 쓸 수 있을 때까지 */
  trick: { name: string; emoji: string; text: string; rest: number };
  hard: string;
  moves: Record<string, Move>;
}
export const HP = 100; export const BODY_R = 0.42; const ALL = Math.PI;
const m = (wind: number, live: number, rest: number, reach: number, arc: number, n: number, kb: number, up: number, stun: number, o: Partial<Move> = {}): Move => ({ wind, live, rest, reach, arc, n, kb, up, stun, ...o });
/** 뛰어올라 누르면 누구나 하는 것 */
const BUTT = m(0, 70, 330, 1.55, ALL, 9, 5.6, 4.4, 480, { low: true });
/** 프라이팬에 튕겼다 */
const TING = m(0, 60, 0, 2.6, ALL, 5, 6.4, 3.4, 520);
const arm = (id: ArmId, name: string, emoji: string, text: string, speed: number, weight: number, hard: string, trick: Arm['trick'], moves: Record<string, Move>): Arm => ({ id, name, emoji, text, speed, weight, hard, trick, moves: { a: BUTT, g: TING, ...moves } });

export const ARMS: Record<ArmId, Arm> = {
  bang: arm('bang', '왕뿅망치', '🔨', '느리지만 한 방에 멀리 날려요', 3.7, 1.1, '쿵! 둘레의 바닥을 울려요', { name: '빙글빙글', emoji: '🌀', text: '망치를 들고 돌며 둘레를 쓸어요', rest: 8_500 }, {
    1: m(200, 90, 230, 1.7, 1.1, 6, 2, 0, 340, { step: 1.4 }), 2: m(180, 90, 240, 1.7, 1.1, 6, 2, 0, 360, { step: 1.6 }), 3: m(260, 100, 380, 1.75, 1.15, 9, 7.2, 4.6, 520, { step: 1.8 }),
    h: m(210, 90, 430, 2.05, ALL, 15, 8.6, 5.4, 620, { low: true }),
    s: m(180, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 't' }), t: m(90, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 'u' }), u: m(90, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 'v' }), v: m(90, 140, 420, 1.85, ALL, 7, 8.2, 5, 560, { go: 0.6 }),
  }),
  hand: arm('hand', '효자손', '🪵', '길고 빨라요. 멀리서 톡톡 건드려요', 4.35, 0.94, '쭉 찔러서 밀어내요', { name: '이리 오너라', emoji: '🪝', text: '멀리 있는 상대를 걸어서 코앞으로 당겨요', rest: 6_000 }, {
    1: m(90, 90, 110, 2.25, 0.75, 6, 1.4, 0, 340, { step: 1.8 }), 2: m(90, 90, 110, 2.25, 0.75, 6, 1.4, 0, 340, { step: 1.8 }), 3: m(130, 100, 230, 2.4, 0.95, 10, 8.6, 4.2, 520, { step: 2.4 }),
    h: m(150, 130, 290, 2.9, 0.55, 13, 9.4, 4, 580, { step: 3 }), s: m(180, 150, 180, 4.5, 0.36, 9, 1, 2.6, 950, { pull: true }),
  }),
  spring: arm('spring', '용수철 장갑', '🥊', '가까이서 다다다! 위로 띄워 올려요', 4.2, 1, '아래에서 위로 번쩍 띄워요', { name: '주먹 발사', emoji: '👊', text: '주먹이 용수철째 앞으로 날아가요', rest: 5_500 }, {
    1: m(80, 80, 110, 1.5, 0.9, 6, 1.8, 0, 320, { step: 2 }), 2: m(80, 80, 110, 1.5, 0.9, 6, 1.8, 0, 320, { step: 2 }), 3: m(130, 90, 240, 1.6, 0.95, 9, 7.8, 3.8, 500, { step: 2.8 }),
    h: m(150, 110, 340, 1.65, 1, 15, 6, 7.6, 780, { step: 3.2 }), s: m(210, 60, 300, 0, 0, 11, 8.8, 4, 560, { shot: { v: 11.5, vz: 0, g: 0, ms: 500, r: 0.42 } }),
  }),
  pan: arm('pan', '프라이팬', '🍳', '막고 치는 든든한 무기예요', 3.95, 1.08, '홈런! 옆으로 멀리 쳐 내요', { name: '팅! 막기', emoji: '🛡️', text: '잠깐 모든 것을 막아요. 때린 사람이 튕겨 나가요', rest: 6_500 }, {
    1: m(120, 90, 160, 1.6, 0.95, 6, 1.8, 0, 330, { step: 1.5 }), 2: m(120, 90, 160, 1.6, 0.95, 6, 1.8, 0, 330, { step: 1.5 }), 3: m(180, 90, 290, 1.65, 1, 8, 7, 4, 500, { step: 1.8 }),
    h: m(270, 100, 400, 1.75, 1.05, 14, 10, 4, 600, { step: 2 }), s: m(0, 950, 160, 0, 0, 0, 0, 0, 0, { guard: 950, go: 0.35 }),
  }),
  fan: arm('fan', '왕부채', '🪭', '덜 아프지만 바람으로 잘 밀어내요', 4.6, 0.86, '앞쪽 넓게 큰 바람을 일으켜요', { name: '회오리', emoji: '🌪️', text: '느릿느릿 가는 회오리가 상대를 높이 띄워요', rest: 6_500 }, {
    1: m(100, 90, 120, 1.9, 1.05, 4, 3.2, 0, 300, { step: 1.2 }), 2: m(100, 90, 120, 1.9, 1.05, 4, 3.2, 0, 300, { step: 1.2 }), 3: m(140, 110, 240, 2.2, 1.15, 6, 8.6, 3.2, 460, { step: 1.2 }),
    h: m(210, 160, 300, 3.8, 0.66, 5, 9.6, 2.8, 540), s: m(210, 60, 300, 0, 0, 6, 3.4, 8.2, 800, { shot: { v: 4.6, vz: 0, g: 0, ms: 1_350, r: 0.72 } }),
  }),
  gyul: arm('gyul', '귤 바구니', '🍊', '멀리서 귤을 던져요. 붙으면 약해요', 4.3, 0.92, '왕귤을 높이 던져 터뜨려요', { name: '귤 잔치', emoji: '🎆', text: '사방으로 귤을 뿌려 달라붙은 상대를 떼어 내요', rest: 7_000 }, {
    1: m(110, 50, 170, 0, 0, 3, 1.4, 0, 250, { go: 0.4, shot: { v: 9.5, vz: 1.2, g: 5, ms: 620, r: 0.26 } }), 2: m(110, 50, 170, 0, 0, 3, 1.4, 0, 250, { go: 0.4, shot: { v: 9.5, vz: 1.2, g: 5, ms: 620, r: 0.26 } }), 3: m(180, 50, 420, 0, 0, 5, 5, 3, 400, { shot: { v: 10.5, vz: 1.2, g: 5, ms: 620, r: 0.32 } }),
    h: m(200, 50, 420, 0, 0, 11, 6.4, 4.6, 560, { shot: { v: 5.6, vz: 6.6, g: 16, ms: 1_200, r: 0.5, blast: 1.5 } }), s: m(190, 50, 380, 0, 0, 7, 6.4, 4, 500, { shot: { v: 7.5, vz: 0.8, g: 4, ms: 420, r: 0.34, fan: 10, spread: Math.PI * 2 } }),
  }),
  ssireum: arm('ssireum', '씨름 샅바', '🎽', '몸으로 붙어요. 무거워서 잘 안 밀려요', 3.9, 1.26, '어깨로 밀고 들어가요', { name: '으라차차', emoji: '💪', text: '붙은 상대를 번쩍 들어 내던져요. 막기도 안 통해요', rest: 6_500 }, {
    1: m(110, 80, 150, 1.35, 0.95, 6, 2, 0, 330, { step: 2 }), 2: m(110, 80, 150, 1.35, 0.95, 6, 2, 0, 330, { step: 2 }), 3: m(170, 90, 280, 1.4, 1, 8, 7.2, 3.6, 500, { step: 2.4 }),
    h: m(160, 330, 330, 1.2, 1.1, 12, 8.2, 3.8, 560, { step: 8.5 }), s: m(150, 130, 560, 1.5, 0.95, 14, 10.5, 5.4, 700, { grab: 560, step: 2.6 }),
  }),
  umb: arm('umb', '접이 우산', '☂️', '가볍게 날아요. 떨어질 뻔해도 잘 돌아와요', 4.4, 0.9, '우산을 활짝 펴서 밀어내요', { name: '둥실둥실', emoji: '🎈', text: '솟아올라 우산을 타고 천천히 내려와요. 떨어질 때도 쓸 수 있어요', rest: 7_000 }, {
    1: m(90, 80, 140, 1.8, 0.62, 5, 1.7, 0, 310, { step: 1.4 }), 2: m(90, 80, 140, 1.8, 0.62, 5, 1.7, 0, 310, { step: 1.4 }), 3: m(150, 90, 270, 1.9, 0.7, 7, 6.8, 4, 490, { step: 2 }),
    h: m(210, 130, 340, 1.9, 1.3, 10, 9, 3.4, 540), s: m(40, 160, 60, 1.5, ALL, 7, 4.6, 6, 560, { lift: 9.2, glide: 1_900, go: 1 }),
  }),
};
export const isArm = (v: unknown): v is ArmId => ARM_IDS.includes(v as ArmId);
export const moveOf = (a: ArmId, k: string): Move | null => ARMS[a]?.moves[k] ?? null;
export const lenOf = (x: Move): number => x.wind + x.live + x.rest;
/** 모은 힘 c (0 ~ 1) 만큼 세진다 */
export const heavy = (c: number): number => 0.72 + 0.5 * Math.max(0, Math.min(1, c));
/** 다 모으는 데 걸리는 때 */
export const CHARGE_MS = 750;
