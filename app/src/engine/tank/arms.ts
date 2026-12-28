// 쿵쾅 탱크의 탱크 여섯과 포탄. 숫자를 바꾸고 싶으면 여기만 고친다.
export type ArmId = 'can' | 'mole' | 'frog' | 'pot' | 'hog' | 'owl';
/** 한 발: v 가장 센 빠르기 · dmg 바로 맞음 · r 튀는 넓이 · dig/deep/hard 파는 넓이 · 깊이 · 블록 허물기 · n 갈래 · fan 벌어지는 각도 · ghost 블록을 뚫는다 */
export interface Round { v: number; dmg: number; r: number; dig: number; deep: number; hard: number; n: number; fan: number; ghost?: boolean }
export interface Arm {
  id: ArmId; name: string; emoji: string; text: string; hp: number; speed: number; /** 다시 쏠 때까지 · 힘이 다 차는 데 (ms) */ reload: number; charge: number; main: Round;
  special: { name: string; emoji: string; text: string; rest: number; kind: 'wall' | 'shot' | 'hop' | 'pot'; round?: Round };
}
const R = (v: number, dmg: number, r: number, dig: number, deep: number, hard: number, o: Partial<Round> = {}): Round => ({ v, dmg, r, dig, deep, hard, n: 1, fan: 0, ...o });
export const ARMS: Record<ArmId, Arm> = {
  can: { id: 'can', name: '깡통이', emoji: '🥫', text: '무엇이든 고르게 잘해요', hp: 100, speed: 4.6, reload: 1_400, charge: 1_000, main: R(22, 34, 2.4, 1.5, 0.9, 1.2), special: { name: '뚝딱 벽', emoji: '🧱', text: '바로 앞에 벽을 세워서 숨어요', rest: 11_000, kind: 'wall' } },
  mole: { id: 'mole', name: '땅굴이', emoji: '⛏️', text: '땅을 깊이 파서 물에 빠뜨려요', hp: 110, speed: 4.1, reload: 1_700, charge: 1_050, main: R(21, 27, 2.6, 2.1, 1.4, 1.5), special: { name: '왕구덩이', emoji: '🕳️', text: '아주 큰 구덩이를 파는 포탄', rest: 13_000, kind: 'shot', round: R(20, 22, 3.2, 3.1, 2.1, 2) } },
  frog: { id: 'frog', name: '폴짝이', emoji: '🐸', text: '가볍고 빠르고, 빨리 쏴요', hp: 80, speed: 5.9, reload: 950, charge: 700, main: R(20, 22, 1.9, 1.2, 0.6, 0.9), special: { name: '폴짝', emoji: '🦘', text: '벽도 웅덩이도 훌쩍 뛰어넘어요', rest: 7_000, kind: 'hop' } },
  pot: { id: 'pot', name: '무쇠솥', emoji: '🍲', text: '느리지만 아주 튼튼하고 세요', hp: 150, speed: 3.5, reload: 2_100, charge: 1_250, main: R(20, 45, 3, 1.8, 1, 1.8), special: { name: '솥뚜껑', emoji: '🛡️', text: '3초 동안 아무것도 안 아파요', rest: 14_000, kind: 'pot' } },
  hog: { id: 'hog', name: '고슴이', emoji: '🦔', text: '밤송이 셋을 한꺼번에 쏴요', hp: 100, speed: 4.6, reload: 1_600, charge: 900, main: R(20, 16, 1.7, 1.1, 0.5, 0.8, { n: 3, fan: 0.075 }), special: { name: '밤송이 세례', emoji: '🌰', text: '앞쪽을 밤송이 아홉으로 뒤덮어요', rest: 12_000, kind: 'shot', round: R(18, 15, 1.7, 1.1, 0.4, 0.8, { n: 9, fan: 0.085 }) } },
  owl: { id: 'owl', name: '부엉이', emoji: '🦉', text: '멀리서 곧고 빠르게 쏴요', hp: 80, speed: 4.4, reload: 2_300, charge: 1_100, main: R(34, 48, 1.3, 1, 0.5, 1), special: { name: '꿰뚫기', emoji: '🪶', text: '벽 뒤에 숨어도 맞는 포탄', rest: 13_000, kind: 'shot', round: R(34, 40, 1.3, 0.8, 0.3, 0, { ghost: true }) } },
};
export const ARM_IDS = Object.keys(ARMS) as ArmId[];
export const isArm = (v: unknown): v is ArmId => typeof v === 'string' && v in ARMS;

/** 쏜 것의 종류: 0 보통 · 1 특기 · 2 왕포탄 */
export type Kind = 0 | 1 | 2;
export function roundOf(arm: ArmId, k: number): Round { const a = ARMS[arm]; if (k === 1 && a.special.round) return a.special.round; if (k !== 2) return a.main; const m = a.main; return { ...m, dmg: Math.round(m.dmg * 1.45), r: m.r * 1.3, dig: m.dig * 1.35, deep: m.deep * 1.4, hard: m.hard * 1.6 }; }

/** 떨어지는 상자 */
export type LootId = 'heal' | 'wind' | 'big';
export const LOOT: Record<LootId, { name: string; emoji: string; text: string }> = {
  heal: { name: '반창고', emoji: '🩹', text: '40만큼 고쳐져요' },
  wind: { name: '태엽', emoji: '⚙️', text: '9초 동안 두 배로 빨리 쏴요' },
  big: { name: '왕포탄', emoji: '💥', text: '다음 세 발이 크고 세져요' },
};
export const LOOT_IDS = Object.keys(LOOT) as LootId[];
export const HEAL = 40; export const RUSH_MS = 9_000; export const BIG_SHOTS = 3; export const POT_MS = 3_000; export const LOOT_R = 1.15;
