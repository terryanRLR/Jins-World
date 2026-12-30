// 🎣 얼음낚시의 소리: 까딱 · 쑥 · 챙 · 드르륵 감기 · 끼익 팽팽한 줄 · 첨벙 · 얼음 밑의 쿠르릉. 모두 코드로 만든 소리라 파일이 없다.
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.05) => v * (1 + (Math.random() * 2 - 1) * k);
const small = (f: () => void) => { playGroup(LEVEL[1], f); };
const big = (f: () => void) => { playGroup(LEVEL[2], f); };
const splash = (at: number, d: number, g: number) => { hit({ at, dur: d, freq: 2600, to: 700, q: 0.5, gain: 0.5 * g, attack: 0.02 }); hit({ at: at + 0.03, dur: d * 0.7, freq: 5200, to: 2400, q: 0.7, gain: 0.2 * g }); };
const chime = (f: number, at: number, d: number, g: number) => { tone(f, at, d, 'sine', 0.2 * g); tone(f * 2.76, at, d * 0.5, 'sine', 0.05 * g); };

/** 미끼를 퐁당 */
export const cast = () => small(() => { tone(j(420), 0, 0.08, 'sine', 0.24, 190); hit({ at: 0.01, dur: 0.09, freq: 1900, to: 900, q: 0.8, gain: 0.26 }); });
/** 가짜 입질: 까딱. 진짜보다 높고 작다 */
export const nibble = () => small(() => { tone(j(880, 0.03), 0, 0.05, 'sine', 0.14, 760); });
/** 진짜 입질: 쑤욱! 낮고 크게 */
export const dive = () => big(() => { tone(620, 0, 0.2, 'sine', 0.5, 130); splash(0.02, 0.2, 0.9); tone(988, 0.1, 0.09, 'square', 0.07); });
/** 챙! 바늘이 걸렸다 */
export const strike = (just: boolean) => big(() => { hit({ dur: 0.05, freq: 3000, q: 0.8, gain: 0.6 }); tone(330, 0, 0.13, 'triangle', 0.3, 660); if (just) for (const [i, f] of [1047, 1568].entries()) chime(f, 0.05 + i * 0.06, 0.32, 1); });
/** 얼레가 도는 소리. 자주 나니까 아주 작고 짧게, 팽팽할수록 높게 */
export const reel = (pull: number) => small(() => { hit({ dur: 0.018, freq: j(1700 + 1500 * pull, 0.06), q: 2.2, gain: 0.26 }); tone(j(240 + 260 * pull, 0.03), 0, 0.022, 'triangle', 0.09); });
/** 끊어질 것 같은 줄: 끼이익 */
export const creak = () => small(() => { tone(j(1240, 0.04), 0, 0.09, 'sawtooth', 0.075, 1560); hit({ dur: 0.05, freq: 3600, q: 3, gain: 0.16 }); });
/** 물고기가 푸드덕 */
export const thrash = (giant: boolean) => (giant ? big : small)(() => { splash(0, 0.24, giant ? 1 : 0.7); for (let i = 0; i < 3; i++) tone(j(giant ? 120 : 210), i * 0.07, 0.06, 'triangle', 0.24, giant ? 70 : 130); });
/** 툭! 줄이 끊어졌다 */
export const snap = () => big(() => { hit({ dur: 0.03, freq: 4200, q: 0.8, gain: 0.8 }); tone(1500, 0, 0.16, 'triangle', 0.22, 240); tone(262, 0.16, 0.2, 'triangle', 0.18, 196); });
export const away = () => small(() => { hit({ dur: 0.14, freq: 1500, to: 600, q: 0.7, gain: 0.3, attack: 0.02 }); tone(330, 0.02, 0.16, 'triangle', 0.16, 220); });
/** 첨벙! 낚았다. 이을수록 한 음씩 높다 */
export const landed = (chain: number) => big(() => { splash(0, 0.26, 0.9); const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, Math.max(0, chain - 1))] / 12); [1, 1.26, 1.5].forEach((k, i) => { tone(f * k, 0.06 + i * 0.06, 0.14, 'triangle', 0.2); }); chime(f * 2, 0.22, 0.3, 0.8); });
/** 장화를 건졌다: 뿌웅 */
export const junk = () => small(() => { tone(180, 0, 0.16, 'square', 0.1, 140); tone(140, 0.18, 0.2, 'square', 0.1, 95); });
/** 얼음 밑에서 뭔가 온다: 쿠르르릉 */
export const omen = () => big(() => { tone(58, 0, 1, 'sine', 0.5, 44); tone(87, 0.1, 0.8, 'triangle', 0.2, 62); hit({ dur: 0.9, freq: 160, to: 90, q: 0.6, gain: 0.5, attack: 0.3 }); for (const at of [0.3, 0.52, 0.7]) hit({ at, dur: 0.05, freq: j(2900, 0.2), q: 1.8, gain: 0.28 }); });
/** 얼음이 쩌억 */
export const crack = () => big(() => { for (let i = 0; i < 6; i++) hit({ at: i * 0.035, dur: 0.05, freq: j(3000, 0.4), q: 1.8, gain: 0.5 }); tone(140, 0, 0.3, 'sine', 0.4, 52); });
/** 엄청 큰 놈이 솟구친다: 쿠앙 → 빰빠바밤 */
export const leap = () => big(() => { tone(92, 0, 0.5, 'sine', 0.55, 36); splash(0, 0.7, 1.1); for (const [i, f] of [523, 523, 659, 784, 1047].entries()) tone(f, 0.24 + i * 0.09, i === 4 ? 0.36 : 0.1, 'square', 0.085); for (const [i, f] of [1319, 1568, 2093].entries()) chime(f, 0.62 + i * 0.06, 0.34, 0.8); });
