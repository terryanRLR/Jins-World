// 시끌벅적 조종실의 뱃길 여섯과 길에서 벌어지는 일 여섯. 어디로 가고 무슨 일이 언제 나는지는 씨앗에서 나온다.
import { rngInt, rngNext, shuffle } from '../rng';

/** 벌어지는 일: heave 다 같이 영차 · hush 쉿 잠든 용 · hole 물 새는 구멍 · bird 참새 떼 · swap 기우뚱(단추가 섞인다) · move 도깨비(단추가 남의 폰으로) */
export type Hap = 'heave' | 'hush' | 'hole' | 'bird' | 'swap' | 'move';
export const HAPS: Record<Hap, { e: string; title: string; line: string; /** 얼마나 가나 */ ms: number; /** 해내면 더 가는 거리 */ gift: number }> = {
  heave: { e: '💪', title: '다 같이 영차!', line: '하나, 둘, 셋! 소리치면서 다 같이 한꺼번에 눌러요', ms: 11_000, gift: 45 },
  hush: { e: '🐉', title: '쉿! 용이 자요', line: '속삭이는 소리로만! 엉뚱한 단추를 누르면 용이 깨요', ms: 14_000, gift: 45 },
  hole: { e: '💦', title: '물이 새요!', line: '구멍 난 폰은 구멍을 손가락으로 꾹 막아요', ms: 13_000, gift: 30 },
  bird: { e: '🐦', title: '참새 떼다!', line: '단추에 앉은 참새를 톡톡 쳐서 쫓아요', ms: 12_000, gift: 20 },
  swap: { e: '🌀', title: '배가 기우뚱!', line: '내 단추들의 자리가 뒤섞여요', ms: 2_800, gift: 0 },
  move: { e: '👹', title: '도깨비가 왔다!', line: '도깨비가 단추를 옆 사람 폰에 갖다 놔요', ms: 3_200, gift: 0 },
};
/** 섞이고 옮겨지는 때 (알리고 나서) */
export const SHIFT_AT = 1_300;
/** 혼자면 안 나오는 일 */
const TOGETHER: Hap[] = ['heave', 'move'];

export type Sea = 'candy' | 'soup' | 'fair' | 'storm' | 'dragon' | 'whale';
export const SEAS: Record<Sea, { title: string; line: string; sign: Hap }> = {
  candy: { title: '솜사탕 구름 바다', line: '달콤한 구름 사이로 참새 떼가 날아다녀요', sign: 'bird' },
  soup: { title: '된장국 바다', line: '두부 섬 사이로 뜨끈한 국물이 출렁출렁, 배에 구멍이 나기 쉬워요', sign: 'hole' },
  fair: { title: '도깨비 장터 하늘', line: '장난꾸러기 도깨비가 단추를 남의 폰으로 옮겨 놔요', sign: 'move' },
  storm: { title: '천둥 고개', line: '맞바람이 불면 다 같이 영차! 한마음으로 눌러요', sign: 'heave' },
  dragon: { title: '잠자는 용의 골짜기', line: '용이 자는 곳에서는 속삭여야 해요', sign: 'hush' },
  whale: { title: '고래 은하수', line: '커다란 고래가 지나가면 배가 기우뚱 흔들려요', sign: 'swap' },
};
export const SEA_LIST = Object.keys(SEAS) as Sea[];
/** 항해마다 둘 가운데 하나 */
export const TIERS: Sea[][] = [['candy', 'soup'], ['fair', 'storm'], ['dragon', 'whale']];

/** 한 항해에 벌어질 일들. 첫 항해는 가볍게, 갈수록 자주. 그 바다의 일이 맨 먼저, 같은 일이 잇달아 안 나온다 */
export function plotOf(sea: Sea, leg: number, span: number, people: number, seats: number, seed: number): { k: Hap; at: number }[] {
  const ok = (h: Hap) => (h === 'heave' ? people >= 2 : h === 'move' ? seats >= 2 : true); let rng = (seed ^ 0x5ea5) >>> 0;
  const pool: Hap[] = (leg === 0 ? ['bird', 'hole', 'swap'] : leg === 1 ? ['bird', 'hole', 'swap', 'move', 'heave'] : ['heave', 'hush', 'hole', 'bird', 'swap', 'move']).filter((h) => ok(h as Hap)) as Hap[];
  const sign = ok(SEAS[sea].sign) ? SEAS[sea].sign : TOGETHER.includes(SEAS[sea].sign) ? 'hole' : 'swap'; const n = Math.max(1, Math.round((span / 80_000) * [2, 3, 4][Math.min(2, leg)]));
  const first = leg === 0 ? 20_000 : 13_000; const gap = (span - first - 12_000) / n; const out: { k: Hap; at: number }[] = []; let bag: Hap[] = [];
  for (let i = 0; i < n; i++) {
    let k: Hap = sign; if (i) { if (!bag.some((h) => h !== out[i - 1].k)) { const m = shuffle(pool, rng); rng = m.state; bag = [...bag, ...m.items]; } const j = bag.findIndex((h) => h !== out[i - 1].k); k = bag.splice(j, 1)[0]; }
    const r = rngNext(rng); rng = r.state; out.push({ k, at: Math.round(first + i * gap + (i ? (r.value - 0.5) * Math.min(4_000, gap * 0.3) : 0)) });
  }
  return out;
}
/** 구멍 자리 · 참새가 앉는 칸처럼 폰이 스스로 정하는 것 */
export const pickN = (seed: number, n: number, k: number): number[] => shuffle(Array.from({ length: n }, (_, i) => i), seed >>> 0).items.slice(0, k);
export const spotAt = (seed: number): [number, number] => { const a = rngInt(seed >>> 0, 18, 82); const b = rngInt(a.state, 30, 78); return [a.value / 100, b.value / 100]; };
