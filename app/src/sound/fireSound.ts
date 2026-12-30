// 새해 불꽃놀이 소리: 꾹 누르는 동안 차오르는 소리 · 피유웅 · 펑 · 타다닥 · 등불 · 합동 불꽃. 재료는 sfx.ts 의 hit · tone.
// 펑 소리는 이을수록 낮고 길고, 딱 맞추면 위에 종소리가 얹힌다 (오음계로 한 음씩 올라간다).
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.05) => v * (1 + (Math.random() * 2 - 1) * k);
const STEP = [0, 2, 4, 7, 9]; const note = (base: number, n: number) => base * 2 ** ((STEP[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
const small = (f: () => void, k = 1) => { playGroup(LEVEL[1] * k, f); }; const big = (f: () => void, k = 1) => { playGroup(LEVEL[2] * k, f); };
const bell = (f: number, at: number, d: number, g: number) => { tone(f, at, d, 'sine', 0.17 * g); tone(f * 2.76, at, d * 0.45, 'sine', 0.04 * g); };
const crackle = (at: number, n: number, d: number, g: number) => { for (let i = 0; i < n; i++) hit({ at: at + (i / n) * d + Math.random() * 0.04, dur: 0.022, freq: j(4600, 0.35), q: 1.7, gain: g * (1 - (i / n) * 0.6) }); };

/** 힘이 차오른다: 한 칸마다 조금씩 높게 */
export const charge = (p: number) => small(() => { tone(180 + 420 * p, 0, 0.05, 'triangle', 0.13, 200 + 470 * p); });
export const full = () => small(() => { tone(880, 0, 0.09, 'triangle', 0.17, 1175); });
/** 피유우웅 */
export const launch = (p: number, sec: number) => small(() => { tone(150, 0, 0.12, 'sine', 0.42, 62); hit({ dur: 0.09, freq: 700, q: 0.6, gain: 0.5 }); const d = Math.min(1.1, sec * 0.72); tone(j(620, 0.06), 0.05, d, 'sine', 0.1, 1500 + 700 * p); hit({ at: 0.03, dur: d, freq: 1600, to: 3600, q: 2.2, gain: 0.13, attack: d * 0.35 }); });
export const empty = () => small(() => { hit({ dur: 0.03, freq: 900, q: 1.2, gain: 0.35 }); });
export const load = () => small(() => { tone(j(330), 0, 0.05, 'sine', 0.16, 250); }, 0.7);
/** 펑! size 는 0 ~ 1, grade 2 는 딱 */
export const boom = (size: number, grade: number, chain: number) => big(() => {
  const k = Math.max(0, Math.min(1, size)); tone(j(135 - 55 * k), 0, 0.28 + 0.4 * k, 'sine', 0.42 + 0.18 * k, 34); hit({ dur: 0.05, freq: 2200, q: 0.6, gain: 0.5 }); hit({ at: 0.01, dur: 0.3 + 0.5 * k, freq: 900 - 300 * k, to: 130, q: 0.5, gain: 0.5 });
  if (grade === 2) { const f = note(659, Math.min(12, chain - 1)); bell(f, 0.03, 0.4, 0.9); bell(f * 1.5, 0.09, 0.34, 0.6); }
  crackle(0.22, 5 + Math.round(9 * k), 0.3 + 0.5 * k, 0.22 + 0.1 * k);
}, grade === 0 ? 0.6 : 1);
export const fizz = () => small(() => { hit({ dur: 0.4, freq: 2600, to: 700, q: 0.7, gain: 0.34, attack: 0.02 }); tone(420, 0, 0.32, 'triangle', 0.12, 150); });
export const lamp = (n: number, gold: boolean) => small(() => { const f = note(784, n % 8); bell(f, 0, 0.4, 1); bell(f * 1.25, 0.07, 0.4, 0.8); if (gold) for (let i = 0; i < 4; i++) bell(note(1047, i * 2), 0.12 + i * 0.06, 0.36, 0.8); });
/** 이어지기가 커졌다 */
export const grow = (chain: number) => small(() => { [0, 2, 4].forEach((s, i) => tone(note(523, chain + s), i * 0.055, 0.14, 'triangle', 0.15)); });
/** 마무리 불꽃 시작: 둥둥둥 */
export const hot = () => big(() => { for (let i = 0; i < 4; i++) tone(i === 3 ? 150 : 110, i * 0.13, 0.22, 'sine', 0.5, 52); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.05 + i * 0.09, 0.2, 'square', 0.06)); });
/** 합동 불꽃의 마지막: 우르릉 쾅, 별이 쏟아지고 화음이 남는다 */
export const grand = () => big(() => { for (const [at, f] of [[0, 90], [0.16, 74], [0.36, 62]] as const) { tone(f, at, 0.8, 'sine', 0.5, 30); hit({ at, dur: 0.7, freq: 700, to: 100, q: 0.45, gain: 0.5 }); } crackle(0.3, 26, 1.8, 0.3); [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, 0.35 + i * 0.05, 1.5, 'triangle', 0.09); bell(f * 2, 0.5 + i * 0.11, 0.9, 0.5); }); });
/** 와아: 사람들 소리처럼 부푸는 바람 소리 */
export const cheer = () => small(() => { hit({ dur: 0.9, freq: 1100, to: 1500, q: 0.8, gain: 0.26, attack: 0.3 }); hit({ at: 0.1, dur: 0.8, freq: 760, to: 980, q: 1.1, gain: 0.2, attack: 0.3 }); });
