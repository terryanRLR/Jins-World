// 으라차차 링의 무기 열여섯. 집안 물건 여덟과 로망 무기 여덟 (오빠 요청 2026-12-29 「불과 관련된 것들이나 다른 로망을 채울 수 있는 화려한 것들」). 센 무기는 없고 저마다 하는 일이 다르다.
// 로망 무기는 재주가 찼을 때 끝까지 모으면 필살기(f)가 나간다. 그 대신 모으는 데 오래 걸리고, 재주까지 같이 쓰고, 끝나면 한참 빈틈이 난다.
// 동작 하나의 이름은 한 글자: 1 2 3 톡톡톡 · h 꾹 모은 것 · s 재주 · t u v 재주에 이어지는 것 · a 엉덩방아(뛰어올라 누르기) · g 프라이팬에 튕긴 것 · c 모으는 중 · d 내려찍는 중 · f 필살기 · w x y z 필살기에 이어지는 것.
export type ArmId = 'bang' | 'hand' | 'spring' | 'pan' | 'fan' | 'gyul' | 'ssireum' | 'umb' | 'flame' | 'bolt' | 'frost' | 'drag' | 'star' | 'shade' | 'rocket' | 'grav';
export const HOME_ARMS: ArmId[] = ['bang', 'hand', 'spring', 'pan', 'fan', 'gyul', 'ssireum', 'umb'];
export const DREAM_ARMS: ArmId[] = ['flame', 'drag', 'bolt', 'frost', 'star', 'grav', 'shade', 'rocket'];
export const ARM_IDS: ArmId[] = [...HOME_ARMS, ...DREAM_ARMS];
/** 어떤 그림과 소리로 터지나. 뒤의 셋은 링이 하는 일 */
export type Look = 'fire' | 'pillar' | 'ball' | 'dragon' | 'bolt' | 'frost' | 'meteor' | 'stars' | 'hole' | 'lift' | 'lava' | 'spout' | 'steam';
/** 바닥에 미리 보이고 조금 뒤에 터지는 자리. way: line 앞으로 줄줄이 · spot 한자리 · rain 그 둘레에 흩어져 */
export interface ZoneDef {
  look: Look; way: 'line' | 'spot' | 'rain'; r: number; /** 몇 번 · 사이 · 처음 터질 때까지 (ms, 휘두르기 전 뒤로) */ n: number; every: number; delay: number;
  /** 얼마나 멀리까지 겨누나 (spot · rain). 0 이면 내 둘레 */ far?: number; /** 줄의 첫 자리 · 사이 */ from?: number; gap?: number; /** 흩어지는 넓이 */ spread?: number;
  /** 이 높이까지 닿는다 (안 적으면 뛰어서 피한다) */ tall?: number; /** 같은 자리에서 더 타오르는 수 */ burn?: number; /** 마지막 한 번만 다르게 */ end?: { n: number; kb: number; up: number; stun: number; ice?: number };
}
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
  /** 자리에 터지는 것 · 얼리는 때 · 뒤로 밀리는 빠르기 · 안 맞고 지나가는 때 · 멈출 수 없는 돌진 */
  zone?: ZoneDef; ice?: number; back?: number; ghost?: number; wild?: boolean;
}
export interface Arm {
  id: ArmId; name: string; emoji: string; text: string;
  speed: number; /** 무게 (무거울수록 덜 날아간다) */ weight: number;
  /** 재주: 이름 · 다시 쓸 수 있을 때까지 */
  trick: { name: string; emoji: string; text: string; rest: number };
  hard: string;
  /** 필살기 (로망 무기만) */ last?: { name: string; text: string };
  /** NPC 가 재주가 찼을 때 서고 싶은 거리 */ keep?: number;
  moves: Record<string, Move>;
}
export const HP = 100; export const BODY_R = 0.42; const ALL = Math.PI;
const m = (wind: number, live: number, rest: number, reach: number, arc: number, n: number, kb: number, up: number, stun: number, o: Partial<Move> = {}): Move => ({ wind, live, rest, reach, arc, n, kb, up, stun, ...o });
/** 뛰어올라 누르면 누구나 하는 것 */
const BUTT = m(0, 70, 330, 1.55, ALL, 9, 5.6, 4.4, 480, { low: true });
/** 프라이팬에 튕겼다 */
const TING = m(0, 60, 0, 2.6, ALL, 5, 6.4, 3.4, 520);
const arm = (id: ArmId, name: string, emoji: string, text: string, speed: number, weight: number, hard: string, trick: Arm['trick'], moves: Record<string, Move>, more: Partial<Arm> = {}): Arm => ({ id, name, emoji, text, speed, weight, hard, trick, moves: { a: BUTT, g: TING, ...moves }, ...more });

export const ARMS: Record<ArmId, Arm> = {
  bang: arm('bang', '왕뿅망치', '🔨', '느리지만 한 방에 멀리 날려요', 3.7, 1.1, '쿵! 둘레의 바닥을 울려요', { name: '빙글빙글', emoji: '🌀', text: '망치를 들고 돌며 둘레를 쓸어요', rest: 8_500 }, {
    1: m(200, 90, 230, 1.7, 1.1, 6, 2, 0, 340, { step: 1.4 }), 2: m(180, 90, 240, 1.7, 1.1, 6, 2, 0, 360, { step: 1.6 }), 3: m(260, 100, 380, 1.75, 1.15, 9, 7.2, 4.6, 520, { step: 1.8 }),
    h: m(210, 90, 430, 2.05, ALL, 15, 8.6, 5.4, 620, { low: true }),
    s: m(180, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 't' }), t: m(90, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 'u' }), u: m(90, 140, 70, 1.75, ALL, 4, 1.6, 0, 300, { go: 0.85, then: 'v' }), v: m(90, 140, 420, 1.85, ALL, 7, 8.2, 5, 560, { go: 0.6 }),
  }),
  hand: arm('hand', '효자손', '🪵', '길고 빨라요. 멀리서 톡톡 건드려요', 4.35, 0.94, '쭉 찔러서 밀어내요', { name: '이리 오너라', emoji: '🪝', text: '멀리 있는 상대를 걸어서 코앞으로 당겨요', rest: 6_000 }, {
    1: m(90, 90, 110, 2.25, 0.75, 6, 1.4, 0, 340, { step: 1.8 }), 2: m(90, 90, 110, 2.25, 0.75, 6, 1.4, 0, 340, { step: 1.8 }), 3: m(130, 100, 230, 2.4, 0.95, 10, 8.6, 4.2, 520, { step: 2.4 }),
    h: m(150, 130, 290, 2.9, 0.55, 13, 9.4, 4, 580, { step: 3 }), s: m(180, 150, 180, 4.5, 0.36, 8, 1, 2.6, 820, { pull: true }),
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
  gyul: arm('gyul', '귤 바구니', '🍊', '멀리서 귤을 던져요. 붙으면 약해요', 4.35, 0.94, '왕귤을 높이 던져 터뜨려요', { name: '귤 잔치', emoji: '🎆', text: '사방으로 귤을 뿌려 달라붙은 상대를 떼어 내요', rest: 7_000 }, {
    1: m(110, 50, 170, 0, 0, 4, 1.4, 0, 270, { go: 0.4, shot: { v: 9.5, vz: 1.2, g: 5, ms: 620, r: 0.26 } }), 2: m(110, 50, 170, 0, 0, 4, 1.4, 0, 270, { go: 0.4, shot: { v: 9.5, vz: 1.2, g: 5, ms: 620, r: 0.26 } }), 3: m(180, 50, 420, 0, 0, 5, 5, 3, 400, { shot: { v: 10.5, vz: 1.2, g: 5, ms: 620, r: 0.32 } }),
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

  // ── 로망 무기 ──
  flame: arm('flame', '불타는 검', '🔥', '크고 느려요. 휘두르면 활활 타요', 3.55, 1.08, '불꽃 칼바람이 앞으로 날아가요', { name: '불기둥', emoji: '🌋', text: '앞으로 불기둥이 줄줄이 솟아요', rest: 7_500 }, {
    1: m(220, 100, 230, 2.15, 1.2, 6, 2.2, 0, 350, { step: 1.2 }), 2: m(210, 100, 240, 2.15, 1.2, 6, 2.2, 0, 350, { step: 1.4 }), 3: m(270, 110, 420, 2.2, 1.2, 9, 7.2, 4.4, 520, { step: 1.5 }),
    h: m(260, 70, 430, 0, 0, 11, 7.2, 4.2, 560, { shot: { v: 8.5, vz: 0, g: 0, ms: 540, r: 0.5 } }),
    s: m(240, 60, 330, 0, 0, 9, 3.4, 7.2, 700, { zone: { look: 'pillar', way: 'line', from: 1.5, gap: 1.35, n: 4, every: 150, delay: 260, r: 0.8, tall: 3 } }),
    f: m(420, 90, 640, 0, 0, 17, 9, 6, 700, { zone: { look: 'fire', way: 'line', from: 1.3, gap: 1.5, n: 5, every: 110, delay: 140, r: 1.05, burn: 2 } }),
  }, { last: { name: '용암 가르기', text: '땅을 갈라 불길을 내뿜고, 그 자리가 한동안 타올라요' }, keep: 2.6 }),
  drag: arm('drag', '아기 용', '🐲', '품에 안은 용이 불을 뿜어요. 느려요', 3.8, 1.08, '불덩이를 높이 뱉어요. 떨어진 자리가 타요', { name: '불 뿜기', emoji: '🔥', text: '걸으면서 앞으로 불을 후우 내뿜어요', rest: 8_000 }, {
    1: m(130, 110, 170, 2.1, 0.6, 6, 2, 0, 330, { go: 0.5 }), 2: m(130, 110, 170, 2.1, 0.6, 6, 2, 0, 330, { go: 0.5 }), 3: m(190, 60, 380, 0, 0, 8, 7, 4, 500, { back: 3, shot: { v: 8.5, vz: 0, g: 0, ms: 520, r: 0.4 } }),
    h: m(230, 60, 440, 0, 0, 11, 6.2, 4.6, 560, { back: 4, zone: { look: 'ball', way: 'spot', far: 5.5, n: 1, every: 0, delay: 600, r: 1.4, burn: 2 } }),
    s: m(190, 130, 50, 2.9, 0.55, 5, 1.4, 0, 300, { go: 0.5, then: 't' }), t: m(40, 130, 50, 2.9, 0.55, 5, 1.4, 0, 300, { go: 0.5, then: 'u' }), u: m(40, 130, 50, 2.9, 0.55, 5, 1.4, 0, 300, { go: 0.5, then: 'v' }), v: m(50, 150, 400, 3, 0.6, 7, 8.4, 3.8, 540),
    f: m(420, 80, 760, 0, 0, 17, 9.4, 6.4, 760, { zone: { look: 'dragon', way: 'line', from: 0.9, gap: 1.35, n: 8, every: 110, delay: 760, r: 1.45, tall: 2.4 } }),
  }, { last: { name: '큰 용 소환', text: '하늘에서 커다란 용이 날아와 앞으로 쭉 불을 뿜고 지나가요' }, keep: 2.7 }),
  bolt: arm('bolt', '번개창', '⚡', '길게 콕콕! 번개를 불러 떨어뜨려요', 4.3, 0.9, '번개창을 휙 던져요', { name: '번개 부르기', emoji: '🌩️', text: '노린 자리에 조금 뒤 번개가 떨어져요', rest: 6_500 }, {
    1: m(110, 80, 150, 2.45, 0.52, 6, 1.7, 0, 330, { step: 1.8 }), 2: m(110, 80, 150, 2.45, 0.52, 6, 1.7, 0, 330, { step: 1.8 }), 3: m(160, 90, 280, 2.5, 0.6, 9, 7.8, 3.8, 510, { step: 2 }),
    h: m(180, 50, 430, 0, 0, 11, 7.6, 3.8, 560, { shot: { v: 16, vz: 0, g: 0, ms: 430, r: 0.3 } }),
    s: m(200, 60, 340, 0, 0, 13, 6.4, 5.6, 650, { zone: { look: 'bolt', way: 'spot', far: 6.5, n: 1, every: 0, delay: 540, r: 1.25, tall: 9 } }),
    f: m(380, 80, 620, 0, 0, 11, 5.8, 6, 600, { zone: { look: 'bolt', way: 'rain', far: 5.5, n: 6, every: 340, delay: 420, r: 1.15, spread: 2, tall: 9 } }),
  }, { last: { name: '천둥 잔치', text: '노린 자리 둘레로 번개가 여섯 번 쏟아져요' }, keep: 3.6 }),
  frost: arm('frost', '눈꽃 지팡이', '❄️', '아프진 않지만 꽁꽁 얼려 버려요', 4.1, 0.94, '얼음길이 뻗어 가며 닿은 상대를 얼려요', { name: '꽁꽁 입김', emoji: '🥶', text: '코앞의 상대를 얼음에 가둬요. 때리면 깨져요', rest: 8_000 }, {
    1: m(130, 50, 190, 0, 0, 4, 1.6, 0, 300, { go: 0.35, shot: { v: 9, vz: 0, g: 0, ms: 430, r: 0.28 } }), 2: m(130, 50, 190, 0, 0, 4, 1.6, 0, 300, { go: 0.35, shot: { v: 9, vz: 0, g: 0, ms: 430, r: 0.28 } }), 3: m(190, 60, 340, 0, 0, 8, 7, 4.2, 480, { zone: { look: 'frost', way: 'line', from: 1.1, gap: 0.9, n: 3, every: 70, delay: 40, r: 0.72 } }),
    h: m(220, 60, 430, 0, 0, 7, 1.8, 0, 900, { ice: 950, zone: { look: 'frost', way: 'line', from: 1.2, gap: 1.1, n: 5, every: 90, delay: 60, r: 0.75 } }),
    s: m(180, 160, 300, 2.7, 0.65, 6, 0.8, 0, 1_000, { ice: 1_250 }),
    f: m(360, 80, 580, 0, 0, 4, 1.5, 0, 300, { zone: { look: 'frost', way: 'spot', far: 0, n: 4, every: 330, delay: 140, r: 2.9, end: { n: 8, kb: 0.5, up: 0, stun: 1_000, ice: 1_400 } } }),
  }, { last: { name: '눈보라', text: '내 둘레에 눈보라가 몰아치고 마지막에 모두 얼어붙어요' } }),
  star: arm('star', '별 요술봉', '🌠', '하늘에서 별이 떨어져요. 붙으면 약해요', 4.45, 1, '노린 자리로 별똥별을 떨어뜨려요', { name: '별비', emoji: '✨', text: '노린 자리 둘레로 작은 별이 우수수 쏟아져요', rest: 7_500 }, {
    1: m(120, 80, 160, 1.9, 0.95, 6, 3.4, 0, 340, { step: 1.4 }), 2: m(120, 80, 160, 1.9, 0.95, 6, 3.4, 0, 340, { step: 1.4 }), 3: m(170, 50, 360, 0, 0, 8, 7.4, 4, 500, { shot: { v: 9, vz: 0, g: 0, ms: 480, r: 0.4 } }),
    h: m(200, 60, 390, 0, 0, 15, 8.6, 5, 620, { zone: { look: 'meteor', way: 'spot', far: 6.5, n: 1, every: 0, delay: 600, r: 1.7, tall: 2.2 } }),
    s: m(210, 60, 360, 0, 0, 8, 5.6, 4.4, 500, { zone: { look: 'stars', way: 'rain', far: 5.5, n: 7, every: 130, delay: 380, r: 1, spread: 2.2, tall: 2.2 } }),
    f: m(450, 90, 720, 0, 0, 20, 11, 7, 800, { zone: { look: 'meteor', way: 'spot', far: 6, n: 1, every: 0, delay: 1_150, r: 2.6, tall: 3 } }),
  }, { last: { name: '왕 별똥별', text: '한참 뒤에 집채만 한 별이 떨어져 둘레를 다 날려 버려요' }, keep: 3.4 }),
  grav: arm('grav', '블랙홀 장갑', '🪐', '끌어당기고 둥둥 띄워요. 주먹은 약해요', 4, 1, '앞에 있는 상대를 둥둥 띄워 올려요', { name: '꼬마 블랙홀', emoji: '🕳️', text: '둘레를 빨아들이다가 펑 하고 뱉어 내요', rest: 9_000 }, {
    1: m(100, 90, 140, 1.85, 0.9, 6, 1.5, 0, 330, { step: 2 }), 2: m(100, 90, 140, 1.85, 0.9, 6, 1.5, 0, 330, { step: 2 }), 3: m(160, 100, 280, 2, 1.1, 8, 7.8, 3.8, 500, { step: 2 }),
    h: m(200, 130, 380, 2.7, 0.8, 9, 2.4, 8.8, 800),
    s: m(220, 60, 340, 0, 0, 2, 0, 0, 420, { pull: true, zone: { look: 'hole', way: 'spot', far: 4.5, n: 5, every: 220, delay: 330, r: 2.3, tall: 2.4, end: { n: 8, kb: 6.6, up: 5.2, stun: 600 } } }),
    f: m(420, 90, 660, 0, 0, 6, 0.6, 9.4, 1_000, { zone: { look: 'lift', way: 'spot', far: 0, n: 2, every: 860, delay: 160, r: 3.1, tall: 9, end: { n: 12, kb: 8.6, up: 4, stun: 650 } } }),
  }, { last: { name: '뒤집힌 하늘', text: '둘레의 상대가 모두 하늘로 떠올랐다가 쾅 떨어져요' }, keep: 3 }),
  shade: arm('shade', '그림자 쌍칼', '🌙', '아주 빨라요. 가벼워서 멀리 날아가요', 5, 0.9, '달빛처럼 스윽 파고들어 베어요', { name: '그림자 걸음', emoji: '💨', text: '안 맞으면서 뚫고 지나가 뒤에서 베어요', rest: 6_000 }, {
    1: m(70, 70, 90, 1.65, 0.95, 5, 1.3, 0, 300, { step: 2.8 }), 2: m(70, 70, 90, 1.65, 0.95, 5, 1.3, 0, 300, { step: 2.8 }), 3: m(110, 90, 210, 1.75, 1, 9, 7.8, 3.8, 500, { step: 3.6 }),
    h: m(150, 170, 330, 1.75, 1.1, 12, 8.2, 4.2, 560, { step: 11 }),
    s: m(60, 200, 20, 0, 0, 1, 0, 0, 200, { step: 15, ghost: 330, then: 't' }), t: m(40, 110, 270, 1.95, ALL, 11, 8, 4.6, 560),
    f: m(260, 90, 40, 2.3, ALL, 4, 0.8, 0, 330, { step: 5, then: 'w' }), w: m(40, 90, 40, 2.3, ALL, 4, 0.8, 0, 330, { step: 4, then: 'x' }), x: m(40, 90, 40, 2.3, ALL, 4, 0.8, 0, 330, { step: 4, then: 'y' }), y: m(40, 90, 40, 2.3, ALL, 4, 0.8, 0, 330, { step: 4, then: 'z' }), z: m(80, 120, 580, 2.5, ALL, 9, 9.4, 5.6, 640),
  }, { last: { name: '그림자 난무', text: '그림자 다섯이 번쩍번쩍 베고 마지막에 멀리 날려요' }, keep: 3 }),
  rocket: arm('rocket', '로켓 방망이', '🚀', '너무 세서 나까지 끌려가요', 3.6, 1.02, '부아앙! 앞으로 달려 나가며 휘둘러요', { name: '로켓 발사', emoji: '🚀', text: '방망이를 붙잡고 날아가 들이받아요. 못 멈춰요', rest: 7_000 }, {
    1: m(170, 90, 210, 1.9, 1.05, 6, 2.4, 0, 340, { step: 1.8 }), 2: m(170, 90, 210, 1.9, 1.05, 6, 2.4, 0, 340, { step: 1.8 }), 3: m(230, 100, 390, 1.95, 1.1, 9, 8, 4.4, 520, { step: 3 }),
    h: m(220, 180, 430, 2, 1.1, 13, 8.8, 4.6, 600, { step: 8, wild: true }),
    s: m(260, 700, 400, 1.4, 1.1, 10, 8.4, 4.6, 580, { step: 9, wild: true }),
    f: m(380, 420, 700, 2.3, ALL, 19, 12, 6.5, 800, { step: 4.5, wild: true }),
  }, { last: { name: '달나라 홈런', text: '로켓 힘으로 빙글 돌며 달까지 날려 버려요. 나도 밀려가요' } }),
};
export const isArm = (v: unknown): v is ArmId => ARM_IDS.includes(v as ArmId);
export const moveOf = (a: ArmId, k: string): Move | null => ARMS[a]?.moves[k] ?? null;
export const lenOf = (x: Move): number => x.wind + x.live + x.rest;
/** 손을 떠나 저 혼자 맞히는 것 (맞는 사람의 폰이 본다) */
export const away = (x: Move): boolean => !!(x.shot || x.zone);
/** 모은 힘 c (0 ~ 1) 만큼 세진다 */
export const heavy = (c: number): number => 0.72 + 0.5 * Math.max(0, Math.min(1, c));
/** 다 모으는 데 걸리는 때 */
export const CHARGE_MS = 750; const LONG_MS = 1_050;
export const chargeMs = (a: ArmId): number => (ARMS[a]?.last ? LONG_MS : CHARGE_MS);
