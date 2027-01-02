// 온 가족 말판 여행의 소리: 데굴데굴 주사위, 한 칸마다 한 음씩 오르는 발소리, 고장마다 다른 탈것의 나팔. 모두 코드로 만든 소리다.
import type { LandId } from '../engine/trip/map';
import { buzz, hit, playGroup, tone } from './sfx';

const small = (f: () => void) => { playGroup(0.9, f); }; const big = (f: () => void) => { playGroup(1.25, f); };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; const note = (base: number, n: number) => base * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, n))] / 12); const bell = (f: number, at: number, d = 0.35, g = 0.14) => { tone(f, at, d, 'sine', g); tone(f * 2.01, at, d * 0.6, 'sine', g * 0.4); };
/** 나무 위를 구르다가 멈춘다 */
export const roll = (n: number) => small(() => { for (let i = 0; i < 9; i++) { const at = i * 0.075 + i * i * 0.006; hit({ at, dur: 0.045, freq: 1500 - i * 70 + (i % 2) * 260, q: 2.2, gain: 0.75 - i * 0.05 }); } for (let i = 1; i < n; i++) hit({ at: 0.1 + i * 0.09, dur: 0.05, freq: 1100, q: 2, gain: 0.5 }); });
export const stop = (sum: number) => small(() => { hit({ dur: 0.07, freq: 640, q: 1, gain: 0.9 }); const f = note(392, Math.min(8, sum - 1)); tone(f, 0.05, 0.16, 'triangle', 0.24); bell(f * 2, 0.12, 0.3); });
/** 몇 칸째 */
export const hop = (i: number) => small(() => { const f = note(392, (i - 1) % 11); tone(f, 0, 0.09, 'triangle', 0.24, f * 1.14); hit({ dur: 0.03, freq: 900, q: 1, gain: 0.35 }); });
export const myTurn = () => { small(() => { bell(784, 0); bell(1047, 0.12); bell(1319, 0.24, 0.5); }); buzz([30, 50, 30]); };
export const day = () => small(() => { [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.1, 0.4, 0.12)); });
export const good = () => small(() => { [659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.2, 'triangle', 0.2)); bell(1568, 0.3, 0.45); });
export const bad = () => { small(() => { tone(392, 0, 0.5, 'triangle', 0.24, 150); hit({ at: 0.45, dur: 0.12, freq: 300, q: 0.7, gain: 0.9 }); }); buzz(60); };
export const wild = () => small(() => { for (let i = 0; i < 8; i++) tone(440 * (i % 2 ? 1.5 : 1) * (1 + i * 0.06), i * 0.055, 0.08, 'square', 0.07); bell(1175, 0.48, 0.5); });
/** 두구두구… 무슨 일일까 */
export const wonder = () => small(() => { for (let i = 0; i < 12; i++) hit({ at: i * 0.085, dur: 0.06, freq: 190, q: 0.8, gain: 0.35 + i * 0.05, type: 'lowpass' }); tone(330, 0.1, 0.9, 'sine', 0.1, 660); });
export const shutter = () => small(() => { hit({ dur: 0.03, freq: 3600, q: 1.4, gain: 0.8 }); hit({ at: 0.07, dur: 0.05, freq: 2200, q: 1.4, gain: 0.8 }); bell(1568, 0.14, 0.3, 0.09); });
export const snack = () => small(() => { for (let i = 0; i < 2; i++) hit({ at: i * 0.1, dur: 0.06, freq: 1400, q: 1.3, gain: 0.6 }); tone(784, 0.2, 0.14, 'triangle', 0.18, 1047); });
export const cheer = () => small(() => { [523, 523, 784].forEach((f, i) => tone(f, i * 0.11, 0.12, 'square', 0.08)); hit({ at: 0.3, dur: 0.5, freq: 2600, q: 0.5, gain: 0.3, attack: 0.1 }); });
export const swap = () => small(() => { tone(300, 0, 0.5, 'sine', 0.24, 1200); tone(1200, 0.25, 0.5, 'sine', 0.2, 300); });
const TUNE: Record<LandId, [number[], OscillatorType]> = { town: [[392, 392, 523, 659, 784], 'square'], sea: [[262, 392, 523, 784, 1047], 'sine'], dino: [[196, 233, 294, 392, 466], 'sawtooth'], sky: [[440, 587, 698, 880, 1175], 'triangle'], snow: [[784, 988, 1175, 1568, 1976], 'sine'], night: [[330, 392, 440, 587, 659], 'square'], star: [[523, 698, 932, 1244, 1397], 'sawtooth'], candy: [[659, 523, 659, 784, 1319], 'triangle'], goal: [[523, 659, 784, 1047, 1319], 'triangle'] };
/** 탈것이 온다: 바람 가르는 소리 위로 그 고장의 나팔 */
export const ride = (land: LandId) => { big(() => { const [fs, type] = TUNE[land] ?? TUNE.goal; hit({ dur: 1.5, freq: 500, to: 2600, q: 0.5, gain: 0.45, attack: 0.3 }); fs.forEach((f, i) => tone(f, 0.15 + i * 0.13, i === fs.length - 1 ? 0.6 : 0.15, type, type === 'sine' ? 0.24 : 0.1)); [1, 1.25, 1.5].forEach((m) => tone(fs[fs.length - 1] * m, 0.95, 0.7, 'triangle', 0.1)); hit({ at: 1.9, dur: 1, freq: 2400, to: 400, q: 0.5, gain: 0.35, attack: 0.1 }); }); buzz([20, 30, 40, 30, 80]); };
export const arrive = () => { big(() => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(f, i * 0.09, 0.28, 'triangle', 0.18); bell(f * 2, i * 0.09, 0.3, 0.06); }); for (const at of [0.7, 1.05, 1.5, 2]) { hit({ at, dur: 0.5, freq: 900, to: 120, q: 0.5, gain: 0.55 }); hit({ at: at + 0.06, dur: 0.6, freq: 4800, q: 0.6, gain: 0.18, attack: 0.04 }); } }); buzz([40, 40, 40, 40, 120]); };
export const lastBus = () => big(() => { for (const at of [0, 0.32]) { tone(349, at, 0.24, 'square', 0.1); tone(440, at, 0.24, 'square', 0.1); } hit({ at: 0.6, dur: 2, freq: 220, q: 0.6, gain: 0.5, attack: 0.2, type: 'lowpass' }); });
