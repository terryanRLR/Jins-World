// 으라차차 링 소리: 무기마다 휘두르는 소리와 맞는 소리가 다르다. 멀리서 나는 것은 작게 (near 1 코앞 ~ 0). 재료는 sfx.ts 의 hit · tone.
import type { ArmId, Look } from '../engine/ring/arms';
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k); const far = (near: number, f: () => void) => { const v = Math.max(0, Math.min(1, near)); if (v > 0.08) playGroup(LEVEL[2] * v, f); };
/** 휙: big 이면 묵직하게 */
export const swing = (arm: ArmId, big: boolean, near = 1) => far(near * 0.7, () => { if (arm === 'gyul') { hit({ dur: 0.09, freq: 1500, to: 700, q: 1.2, gain: 0.3 }); return; } if (arm === 'flame' || arm === 'drag') { hit({ dur: big ? 0.45 : 0.24, freq: 520, to: 210, q: 0.4, gain: 0.5, attack: 0.05 }); return; } if (arm === 'rocket' && big) { hit({ dur: 0.7, freq: 420, to: 900, q: 0.5, gain: 0.45, attack: 0.06 }); return; } if (arm === 'fan') { hit({ dur: big ? 0.42 : 0.2, freq: 900, to: 320, q: 0.6, gain: 0.5, attack: 0.05 }); return; } hit({ dur: big ? 0.2 : 0.11, freq: j(big ? 900 : 1500), to: big ? 260 : 620, q: 1, gain: big ? 0.45 : 0.3, attack: 0.02 }); if (arm === 'spring') tone(j(300), 0.02, 0.12, 'sine', 0.14, 620); });
/** 맞았다 */
export const smack = (arm: ArmId, big: boolean, near = 1) => far(near, () => {
  if (arm === 'flame' || arm === 'drag') { hit({ dur: big ? 0.3 : 0.16, freq: 1200, to: 260, q: 0.5, gain: 0.55 }); } else if (arm === 'bolt') { tone(j(1500), 0, 0.05, 'sawtooth', 0.09, 500); tone(j(900), 0.04, 0.07, 'sawtooth', 0.08, 1700); } else if (arm === 'frost') { for (const [f, d] of [[1760, 0], [2350, 0.04]]) tone(j(f, 0.03), d, 0.14, 'sine', 0.16); } else if (arm === 'star') { for (const [f, d] of [[1318, 0], [1760, 0.05]]) tone(j(f, 0.02), d, 0.12, 'triangle', 0.18); } else if (arm === 'grav') { tone(j(300), 0, 0.16, 'sine', 0.35, 90); } else if (arm === 'shade') { hit({ dur: 0.05, freq: 4200, to: 2400, q: 1.4, gain: 0.5 }); } else if (arm === 'rocket') { hit({ dur: 0.1, freq: 1000, to: 300, q: 0.7, gain: 0.6 }); tone(j(420), 0, 0.09, 'triangle', 0.26, 200); }
  else if (arm === 'bang') { tone(j(big ? 620 : 820), 0, 0.07, 'square', 0.16, big ? 1500 : 1700); tone(j(1300), 0.06, 0.1, 'sine', 0.24, 520); } else if (arm === 'pan') { for (const [f, g] of [[640, 0.3], [1110, 0.2], [1720, 0.12]]) tone(j(f, 0.02), 0, big ? 0.5 : 0.22, 'sine', g); hit({ dur: 0.03, freq: 3200, q: 1, gain: 0.5 }); } else if (arm === 'hand') { hit({ dur: 0.04, freq: 2600, to: 1400, q: 0.8, gain: 0.7 }); } else if (arm === 'gyul') { tone(j(520), 0, 0.08, 'sine', 0.35, 240); hit({ dur: 0.08, freq: 1700, to: 600, q: 0.8, gain: 0.4 }); } else if (arm === 'fan') hit({ dur: 0.12, freq: 1900, to: 700, q: 0.8, gain: 0.5 }); else hit({ dur: 0.07, freq: 1500, to: 380, q: 0.8, gain: 0.65 });
  if (big) { tone(j(150), 0, 0.24, 'sine', 0.5, 48); hit({ dur: 0.16, freq: 900, to: 120, q: 0.5, gain: 0.55 }); if (arm === 'spring') tone(240, 0.05, 0.32, 'triangle', 0.2, 760); } else tone(j(210), 0, 0.08, 'sine', 0.3, 110);
});
export const ting = (near = 1) => far(near, () => { for (const [f, g] of [[1180, 0.3], [1770, 0.22], [2640, 0.14]]) tone(j(f, 0.015), 0, 0.5, 'sine', g); });
export const leap = (air: boolean) => playGroup(LEVEL[1], () => tone(air ? 520 : 380, 0, 0.12, 'sine', 0.26, air ? 900 : 700));
export const boing = (near = 1) => far(near, () => { tone(190, 0, 0.36, 'triangle', 0.32, 560); tone(380, 0.05, 0.26, 'sine', 0.16, 800); });
export const slam = (near = 1) => far(near, () => { tone(j(120), 0, 0.26, 'sine', 0.55, 42); hit({ dur: 0.2, freq: 800, to: 110, q: 0.5, gain: 0.55 }); });
/** 휘이이 하고 떨어진다 */
export const falling = (near = 1) => far(near, () => { tone(1250, 0, 0.75, 'sine', 0.24, 190); tone(1270, 0.02, 0.75, 'triangle', 0.08, 200); });
export const full = (last = false) => playGroup(LEVEL[1], () => { if (last) [880, 1175, 1568].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.2)); else tone(1245, 0, 0.06, 'square', 0.1); });
export const ready = () => playGroup(LEVEL[1], () => { tone(880, 0, 0.07, 'triangle', 0.2); tone(1320, 0.07, 0.12, 'triangle', 0.2); });
export const won = () => playGroup(LEVEL[2], () => { [659, 880, 1319].forEach((f, i) => tone(f, i * 0.075, 0.16, 'triangle', 0.26)); });
export const lost = () => playGroup(LEVEL[2], () => { [392, 311, 233].forEach((f, i) => tone(f, i * 0.12, 0.2, 'triangle', 0.24, f * 0.9)); });
export const splash = (near = 1) => far(near, () => { hit({ dur: 0.3, freq: 1500, to: 480, q: 0.8, gain: 0.5, attack: 0.02 }); for (let i = 0; i < 3; i++) tone(j(620, 0.2), 0.07 + i * 0.06, 0.08, 'sine', 0.12, 880); });

// ── 로망 무기와 화려한 링 ──
/** 바닥에서 터지는 소리. 여러 번 이어 터지는 것은 하나하나를 작게 */
export const blast = (look: Look, last: boolean, burn: boolean, near = 1) => far(near * (burn ? 0.35 : 0.9), () => {
  switch (look) {
    case 'fire': case 'pillar': case 'dragon': hit({ dur: 0.34, freq: 700, to: 180, q: 0.4, gain: burn ? 0.3 : 0.5, attack: 0.03 }); break;
    case 'ball': case 'lava': hit({ dur: 0.4, freq: 800, to: 110, q: 0.5, gain: 0.6 }); tone(j(120), 0, 0.3, 'sine', 0.45, 45); break;
    case 'bolt': hit({ dur: 0.06, freq: 3400, to: 1500, q: 0.7, gain: 0.45 }); hit({ dur: 0.55, freq: 420, to: 90, q: 0.5, gain: 0.5, attack: 0.02 }); break;
    case 'frost': tone(j(1900, 0.1), 0, 0.12, 'sine', 0.13, 2500); hit({ dur: 0.09, freq: 4200, to: 2600, q: 1.2, gain: 0.25 }); break;
    case 'meteor': tone(j(95), 0, 0.5, 'sine', 0.6, 34); hit({ dur: 0.5, freq: 900, to: 90, q: 0.4, gain: 0.6 }); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.05 + i * 0.05, 0.16, 'triangle', 0.13)); break;
    case 'stars': tone(j(1500, 0.18), 0, 0.12, 'triangle', 0.18); break;
    case 'hole': if (last) { tone(140, 0, 0.3, 'sine', 0.5, 420); hit({ dur: 0.25, freq: 1400, to: 200, q: 0.6, gain: 0.5 }); } else tone(210, 0, 0.2, 'sine', 0.28, 80); break;
    case 'lift': if (last) { tone(110, 0, 0.35, 'sine', 0.6, 38); hit({ dur: 0.3, freq: 700, to: 90, q: 0.5, gain: 0.55 }); } else tone(240, 0, 0.6, 'sine', 0.3, 760); break;
    case 'spout': hit({ dur: 0.7, freq: 600, to: 1700, q: 0.6, gain: 0.5, attack: 0.05 }); break;
    case 'steam': hit({ dur: 0.45, freq: 3600, to: 2200, q: 0.6, gain: 0.32, attack: 0.03 }); break;
  }
});
/** 필살기가 나갈 때 */
export const finale = (arm: ArmId, near = 1) => far(near, () => { if (arm === 'drag') { tone(150, 0, 0.7, 'sawtooth', 0.16, 78); tone(226, 0.05, 0.6, 'sawtooth', 0.1, 110); hit({ dur: 0.7, freq: 500, to: 260, q: 0.7, gain: 0.4, attack: 0.12 }); } else if (arm === 'rocket') hit({ dur: 0.8, freq: 300, to: 1300, q: 0.5, gain: 0.5, attack: 0.12 }); [523, 784, 1047].forEach((f, i) => tone(f, i * 0.06, 0.22, 'triangle', 0.2)); });
export const freeze = (near = 1) => far(near, () => { [2637, 2093, 1568].forEach((f, i) => tone(f, i * 0.04, 0.16, 'sine', 0.16)); });
export const crack = (near = 1) => far(near, () => { for (let i = 0; i < 3; i++) hit({ dur: 0.05, freq: j(3800, 0.2), to: 2000, q: 1.4, gain: 0.35 }); });
export const rumble = () => playGroup(LEVEL[1], () => { hit({ dur: 1.4, freq: 160, to: 90, q: 0.6, gain: 0.6, attack: 0.2 }); });
