// 거대 대장 토벌의 소리. 대장은 묵직하게, 우리 편은 밝게. 재료는 sfx.ts 의 hit · tone. 탱크 소리(tankSound.ts)와 같이 쓴다.
import type { BossId } from '../engine/raid/boss';
import type { ActKind } from '../engine/raid/acts';
import type { SuperId } from '../engine/raid/deal';
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.05) => v * (1 + (Math.random() * 2 - 1) * k);
const loud = (f: () => void) => playGroup(LEVEL[3], f); const mid = (f: () => void) => playGroup(LEVEL[2], f); const soft = (f: () => void) => playGroup(LEVEL[1], f);
const bell = (f: number, at: number, d: number, g = 0.16) => { tone(f, at, d, 'sine', g); tone(f * 2.76, at, d * 0.4, 'sine', g * 0.3); };
const PITCH: Record<BossId, number> = { robo: 92, drake: 118, octo: 146, fort: 74 };
/** 우어엉 */
export const roar = (b: BossId) => loud(() => { const f = PITCH[b]; tone(f * 1.5, 0, 1.1, 'sawtooth', 0.2, f * 0.6); tone(f, 0.04, 1.15, 'sawtooth', 0.22, f * 0.45); tone(f * 2.02, 0, 0.8, 'square', 0.05, f); hit({ dur: 1.1, freq: 900, to: 180, q: 0.5, gain: 0.6, attack: 0.12 }); if (b === 'robo') for (let i = 0; i < 6; i++) hit({ at: i * 0.09, dur: 0.05, freq: j(2600, 0.2), q: 4, gain: 0.3 }); });
/** 쿵: k 0 가볍게 ~ 1 묵직하게 */
export const stomp = (k: number) => loud(() => { tone(95 - 25 * k, 0, 0.42 + 0.2 * k, 'sine', 0.6, 30); hit({ dur: 0.34 + 0.2 * k, freq: 520, to: 70, q: 0.5, gain: 0.8 }); hit({ at: 0.03, dur: 0.06, freq: 1400, q: 0.8, gain: 0.35 }); });
/** 이제 온다: 짓마다 다른 두 음 */
export const warn = (k: ActKind) => mid(() => { const f = ({ slam: 330, stomp: 262, beam: 523, breath: 392, bombs: 587, rain: 659, rush: 294, spin: 349, legs: 311, whirl: 440, quake: 220 } as Partial<Record<ActKind, number>>)[k] ?? 0; if (!f) return; tone(f, 0, 0.12, 'square', 0.1); tone(f * 1.06, 0.16, 0.2, 'square', 0.12); });
export const beam = () => loud(() => { tone(1_760, 0, 0.25, 'sawtooth', 0.1, 220); tone(110, 0.05, 2.2, 'sawtooth', 0.1, 92); tone(220, 0.05, 2.2, 'square', 0.05, 196); hit({ dur: 2.2, freq: 2_600, to: 1_700, q: 2.5, gain: 0.22, attack: 0.08 }); });
export const flame = () => loud(() => { hit({ dur: 2, freq: 700, to: 380, q: 0.4, gain: 0.7, attack: 0.15 }); hit({ dur: 1.8, freq: 2_800, to: 1_500, q: 0.6, gain: 0.2, attack: 0.2 }); });
export const whoosh = () => mid(() => { hit({ dur: 0.7, freq: 400, to: 1_500, q: 0.8, gain: 0.55, attack: 0.2 }); });
export const drop = () => soft(() => { tone(1_400, 0, 0.55, 'sine', 0.1, 420); });
/** 맞혔다: 갑옷 바로면 땡, 스치면 툭 */
export const clang = (full: boolean) => mid(() => { if (full) { bell(j(1_180, 0.03), 0, 0.2, 0.16); tone(j(590), 0, 0.09, 'triangle', 0.24); hit({ dur: 0.05, freq: 3_200, q: 2, gain: 0.35 }); } else { tone(j(240), 0, 0.07, 'triangle', 0.18, 170); hit({ dur: 0.04, freq: 900, q: 1.2, gain: 0.3 }); } });
/** 갑옷 조각이 튕겨 나갔다 */
export const plate = () => loud(() => { hit({ dur: 0.12, freq: 2_400, to: 700, q: 0.8, gain: 0.7 }); [1_047, 1_319, 1_760].forEach((f, i) => bell(f, 0.03 + i * 0.05, 0.4, 0.15)); for (let i = 0; i < 4; i++) hit({ at: 0.32 + i * (0.13 - i * 0.02), dur: 0.05, freq: j(2_900, 0.12), q: 4, gain: 0.36 - i * 0.07 }); });
/** 한 겹이 다 벗겨졌다 */
export const layer = (n: number) => loud(() => { const b = 392 * 1.122 ** n; [1, 1.26, 1.5, 2, 2.52].forEach((k, i) => { tone(b * k, i * 0.075, 0.32, 'triangle', 0.2); tone(b * k * 2, i * 0.075, 0.18, 'square', 0.035); }); hit({ dur: 0.6, freq: 1_400, to: 160, q: 0.5, gain: 0.6 }); });
export const pods = () => mid(() => { for (let i = 0; i < 6; i++) { hit({ at: i * 0.07, dur: 0.03, freq: 2_100 + i * 160, q: 5, gain: 0.4 }); } tone(330, 0, 0.5, 'triangle', 0.16, 494); });
export const podDown = () => mid(() => { tone(740, 0, 0.16, 'square', 0.09, 185); hit({ dur: 0.22, freq: 1_800, to: 500, q: 0.8, gain: 0.55 }); });
export const gift = () => mid(() => { [784, 988, 1_175, 1_568].forEach((f, i) => bell(f, i * 0.07, 0.3)); });
/** 로망 상자를 열었다 */
export const call = (k: SuperId) => loud(() => {
  [523, 659, 784, 1_047].forEach((f, i) => tone(f, i * 0.06, 0.24, 'triangle', 0.18)); if (k === 'dragon') { tone(196, 0.4, 0.7, 'sawtooth', 0.14, 392); hit({ at: 1.1, dur: 1, freq: 800, to: 400, q: 0.4, gain: 0.6, attack: 0.15 }); }
  else if (k === 'storm') for (let i = 0; i < 6; i++) { hit({ at: 0.5 + i * 0.3, dur: 0.2, freq: j(3_800, 0.3), to: 300, q: 0.6, gain: 0.55 }); tone(70, 0.52 + i * 0.3, 0.25, 'sine', 0.35, 40); }
  else if (k === 'stars') for (let i = 0; i < 9; i++) { bell(j(1_568 + (i % 3) * 260), 0.8 + i * 0.14, 0.25, 0.1); hit({ at: 1 + i * 0.14, dur: 0.08, freq: 900, to: 300, q: 0.8, gain: 0.3 }); }
  else for (let i = 0; i < 9; i++) hit({ at: 0.5 + i * 0.09, dur: 0.06, freq: j(3_600, 0.3), q: 3, gain: 0.4 });
});
export const rescue = () => mid(() => { [440, 554, 659, 880].forEach((f, i) => tone(f, i * 0.07, 0.17, 'triangle', 0.22)); });
/** 힘이 모인다: 0 ~ 1 */
export const gather = (k: number) => soft(() => { const f = 160 + 520 * k; tone(f, 0, 0.2, 'triangle', 0.16, f * 1.12); tone(f * 1.5, 0.04, 0.14, 'sine', 0.08); });
export const brim = () => loud(() => { [880, 1_109, 1_319, 1_760].forEach((f, i) => tone(f, i * 0.05, 0.5, 'square', 0.05)); tone(110, 0, 1.2, 'sawtooth', 0.1, 220); });
export const launch = () => loud(() => { tone(180, 0, 1, 'sawtooth', 0.16, 900); hit({ dur: 1, freq: 300, to: 3_200, q: 0.6, gain: 0.7, attack: 0.1 }); });
/** 퍼엉! */
export const smash = () => loud(() => { tone(82, 0, 1.3, 'sine', 0.7, 26); tone(55, 0.05, 1.5, 'triangle', 0.4, 28); hit({ dur: 1.4, freq: 1_600, to: 60, q: 0.4, gain: 0.95 }); for (let i = 0; i < 8; i++) hit({ at: 0.25 + i * 0.1, dur: 0.14, freq: j(1_100, 0.4), to: 300, q: 0.7, gain: 0.4 }); [523, 659, 784, 1_047, 1_319, 1_568].forEach((f, i) => { tone(f, 0.75 + i * 0.09, 0.5, 'triangle', 0.18); bell(f * 2, 0.75 + i * 0.09, 0.4, 0.07); }); });
