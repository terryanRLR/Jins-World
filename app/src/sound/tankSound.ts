// 쿵쾅 탱크 소리. 멀리서 나는 것은 작게 낸다 (near 1 코앞 ~ 0 안 들림). 재료는 sfx.ts 의 hit · tone.
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k);
const far = (near: number, f: () => void) => { const v = Math.max(0, Math.min(1, near)); if (v > 0.06) playGroup(LEVEL[2] * v, f); };
/** 쾅: k 0 보통 · 1 가벼운 것 · 2 묵직한 것 */
export const cannon = (k: number, near = 1) => far(near, () => { const f = k === 1 ? 190 : k === 2 ? 95 : 135; tone(j(f), 0, 0.22, 'sine', 0.5, f * 0.34); hit({ dur: 0.16, freq: 1500, to: 240, q: 0.6, gain: 0.62 }); hit({ dur: 0.03, freq: 3600, q: 0.8, gain: 0.32 }); });
/** 펑: r 넓이 */
export const boom = (r: number, near = 1, dug = true) => far(near, () => { const k = Math.min(1, r / 3.2); tone(j(104 - 34 * k), 0, 0.36 + 0.22 * k, 'sine', 0.5, 34); hit({ dur: 0.3 + 0.26 * k, freq: 1000, to: 100, q: 0.5, gain: 0.62 }); if (dug) for (let i = 0; i < 4; i++) hit({ at: 0.09 + i * 0.05, dur: 0.04, freq: j(1200, 0.4), q: 1.6, gain: 0.26 }); });
export const splash = (near = 1) => far(near, () => { hit({ dur: 0.34, freq: 1500, to: 480, q: 0.8, gain: 0.5, attack: 0.03 }); for (let i = 0; i < 3; i++) tone(j(620, 0.2), 0.09 + i * 0.07, 0.08, 'sine', 0.12, 880); });
/** 맞혔다: 많이 아플수록 높게 */
export const mark = (n: number) => playGroup(LEVEL[2], () => { const f = 760 + Math.min(60, n) * 9; tone(f, 0, 0.07, 'square', 0.13); tone(f * 1.5, 0.055, 0.11, 'triangle', 0.24); });
/** 내가 맞았다 */
export const ouch = () => playGroup(LEVEL[3], () => { tone(j(230), 0, 0.2, 'sawtooth', 0.17, 88); hit({ dur: 0.13, freq: 2100, to: 500, q: 1.8, gain: 0.6 }); });
/** 장전 끝: 철컥 */
export const loaded = () => playGroup(LEVEL[1] * 0.7, () => { hit({ dur: 0.02, freq: 2700, q: 3, gain: 0.5 }); hit({ at: 0.06, dur: 0.03, freq: 1700, q: 3, gain: 0.6 }); });
/** 힘이 다 찼다 */
export const full = () => playGroup(LEVEL[1], () => { tone(1245, 0, 0.06, 'square', 0.1); });
export const scope = (on: boolean) => playGroup(LEVEL[1], () => { hit({ dur: 0.03, freq: on ? 3100 : 2200, q: 4, gain: 0.5 }); tone(on ? 900 : 700, 0.03, 0.06, 'sine', 0.12, on ? 1300 : 480); });
/** 쓰러뜨렸다 */
export const knocked = () => playGroup(LEVEL[2], () => { [659, 880, 1319].forEach((f, i) => tone(f, i * 0.075, 0.16, 'triangle', 0.26)); });
/** 내가 쓰러졌다 */
export const down = () => playGroup(LEVEL[2], () => { [392, 311, 233].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.24, f * 0.9)); });
