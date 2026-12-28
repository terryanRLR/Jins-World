// 으라차차 링 소리: 무기마다 휘두르는 소리와 맞는 소리가 다르다. 멀리서 나는 것은 작게 (near 1 코앞 ~ 0). 재료는 sfx.ts 의 hit · tone.
import type { ArmId } from '../engine/ring/arms';
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k); const far = (near: number, f: () => void) => { const v = Math.max(0, Math.min(1, near)); if (v > 0.08) playGroup(LEVEL[2] * v, f); };
/** 휙: big 이면 묵직하게 */
export const swing = (arm: ArmId, big: boolean, near = 1) => far(near * 0.7, () => { if (arm === 'gyul') { hit({ dur: 0.09, freq: 1500, to: 700, q: 1.2, gain: 0.3 }); return; } if (arm === 'fan') { hit({ dur: big ? 0.42 : 0.2, freq: 900, to: 320, q: 0.6, gain: 0.5, attack: 0.05 }); return; } hit({ dur: big ? 0.2 : 0.11, freq: j(big ? 900 : 1500), to: big ? 260 : 620, q: 1, gain: big ? 0.45 : 0.3, attack: 0.02 }); if (arm === 'spring') tone(j(300), 0.02, 0.12, 'sine', 0.14, 620); });
/** 맞았다 */
export const smack = (arm: ArmId, big: boolean, near = 1) => far(near, () => {
  if (arm === 'bang') { tone(j(big ? 620 : 820), 0, 0.07, 'square', 0.16, big ? 1500 : 1700); tone(j(1300), 0.06, 0.1, 'sine', 0.24, 520); } else if (arm === 'pan') { for (const [f, g] of [[640, 0.3], [1110, 0.2], [1720, 0.12]]) tone(j(f, 0.02), 0, big ? 0.5 : 0.22, 'sine', g); hit({ dur: 0.03, freq: 3200, q: 1, gain: 0.5 }); } else if (arm === 'hand') { hit({ dur: 0.04, freq: 2600, to: 1400, q: 0.8, gain: 0.7 }); } else if (arm === 'gyul') { tone(j(520), 0, 0.08, 'sine', 0.35, 240); hit({ dur: 0.08, freq: 1700, to: 600, q: 0.8, gain: 0.4 }); } else if (arm === 'fan') hit({ dur: 0.12, freq: 1900, to: 700, q: 0.8, gain: 0.5 }); else hit({ dur: 0.07, freq: 1500, to: 380, q: 0.8, gain: 0.65 });
  if (big) { tone(j(150), 0, 0.24, 'sine', 0.5, 48); hit({ dur: 0.16, freq: 900, to: 120, q: 0.5, gain: 0.55 }); if (arm === 'spring') tone(240, 0.05, 0.32, 'triangle', 0.2, 760); } else tone(j(210), 0, 0.08, 'sine', 0.3, 110);
});
export const ting = (near = 1) => far(near, () => { for (const [f, g] of [[1180, 0.3], [1770, 0.22], [2640, 0.14]]) tone(j(f, 0.015), 0, 0.5, 'sine', g); });
export const leap = (air: boolean) => playGroup(LEVEL[1], () => tone(air ? 520 : 380, 0, 0.12, 'sine', 0.26, air ? 900 : 700));
export const boing = (near = 1) => far(near, () => { tone(190, 0, 0.36, 'triangle', 0.32, 560); tone(380, 0.05, 0.26, 'sine', 0.16, 800); });
export const slam = (near = 1) => far(near, () => { tone(j(120), 0, 0.26, 'sine', 0.55, 42); hit({ dur: 0.2, freq: 800, to: 110, q: 0.5, gain: 0.55 }); });
/** 휘이이 하고 떨어진다 */
export const falling = (near = 1) => far(near, () => { tone(1250, 0, 0.75, 'sine', 0.24, 190); tone(1270, 0.02, 0.75, 'triangle', 0.08, 200); });
export const full = () => playGroup(LEVEL[1], () => { tone(1245, 0, 0.06, 'square', 0.1); });
export const ready = () => playGroup(LEVEL[1], () => { tone(880, 0, 0.07, 'triangle', 0.2); tone(1320, 0.07, 0.12, 'triangle', 0.2); });
export const won = () => playGroup(LEVEL[2], () => { [659, 880, 1319].forEach((f, i) => tone(f, i * 0.075, 0.16, 'triangle', 0.26)); });
export const lost = () => playGroup(LEVEL[2], () => { [392, 311, 233].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.24, f * 0.9)); });
export const splash = (near = 1) => far(near, () => { hit({ dur: 0.3, freq: 1500, to: 480, q: 0.8, gain: 0.5, attack: 0.02 }); for (let i = 0; i < 3; i++) tone(j(620, 0.2), 0.07 + i * 0.06, 0.08, 'sine', 0.12, 880); });
