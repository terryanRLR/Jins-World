// 🪢 줄다리기의 소리: 「영 — 차!」 하고 외치는 소리 · 큰북 · 징 · 황소. 모두 코드로 만든 소리라 파일이 없다.
// 북소리는 리듬 장단의 지휘자(conduct)가 소리 시계에 미리 걸어 둔다. 화면이 버벅여도 박자는 안 흔들린다.
import type { TugSong } from '../engine/mini/tug';
import { LEVEL } from './playSound';
import { type Conductor, conduct } from './rhythmSound';
import { hit, playGroup, soundClock, tone } from './sfx';

interface Snd { t: number; k: 'yeong' | 'cha' | 'tick' | 'tap' | 'roll' | 'gong'; g: number }

/** 여럿이 같이 외치는 소리: 조금씩 어긋난 목소리 셋 */
const VOICE = [1, 1.26, 1.5];
const yeong = (g: number) => { VOICE.forEach((v, i) => { tone(172 * v, i * 0.012, 0.2, 'triangle', 0.13 * g, 196 * v); tone(172 * v * 2, i * 0.012, 0.15, 'sine', 0.045 * g, 196 * v * 2); }); };
const cha = (g: number) => {
  hit({ dur: 0.05, freq: 3300, q: 0.9, gain: 0.34 * g }); // 「ㅊ」
  VOICE.forEach((v, i) => { tone(262 * v, 0.02 + i * 0.008, 0.2, 'triangle', 0.17 * g, 208 * v); tone(262 * v * 2.6, 0.02, 0.13, 'sine', 0.05 * g, 208 * v * 2.6); });
  tone(120, 0, 0.26, 'sine', 0.6 * g, 52); hit({ dur: 0.05, freq: 420, q: 0.7, gain: 0.4 * g }); // 큰북
};
const EMIT: Record<Snd['k'], (g: number) => void> = {
  yeong, cha,
  tick: (g) => { tone(1050, 0, 0.05, 'triangle', 0.2 * g, 820); hit({ dur: 0.025, freq: 2100, q: 2, gain: 0.35 * g }); },
  tap: (g) => { hit({ dur: 0.045, freq: 2500, q: 0.9, gain: 0.45 * g }); tone(760, 0, 0.05, 'triangle', 0.14 * g, 430); },
  roll: (g) => { tone(150, 0, 0.09, 'sine', 0.42 * g, 80); hit({ dur: 0.03, freq: 700, q: 0.8, gain: 0.3 * g }); },
  gong: (g) => { for (const [f, d, k] of [[98, 1.8, 0.26], [147.6, 1.4, 0.13], [233, 1, 0.07]] as const) tone(f, 0, d, 'sine', k * g, f * 0.985); hit({ dur: 0.3, freq: 420, q: 0.7, gain: 0.2 * g, attack: 0.02 }); },
};
/** 이 판의 북과 외침 */
export function tugSounds(s: TugSong): Snd[] {
  const out: Snd[] = [{ t: s.chunks[0].at, k: 'gong', g: 0.9 }]; const cry = new Set(s.calls.filter((c) => c.word === '차').map((c) => Math.round(c.t)));
  for (const c of s.calls) { out.push({ t: c.t, k: c.mode === 0 ? 'tick' : c.word === '영' ? 'yeong' : 'cha', g: c.mode === 1 ? 0.7 : c.mode === 3 ? 0.85 : 1 }); }
  for (const n of s.notes) { if (n.k === 'r') { const step = (n.end - n.t) / 16; for (let i = 0; i < 16; i++) out.push({ t: n.t + i * step, k: 'roll', g: 0.5 + i * 0.03 }); } else { if (n.c >= 0 && !cry.has(n.t)) out.push({ t: n.t, k: 'tap', g: 0.7 }); if (n.k === 'h') out.push({ t: n.end, k: 'tap', g: 0.9 }); } }
  return out.sort((a, b) => a.t - b.t);
}
export const leadTug = (s: TugSong): Conductor => conduct(tugSounds(s) as never, soundClock, ((x: Snd, delay: number) => { playGroup(LEVEL[1], () => EMIT[x.k](x.g), delay); }) as never);

/** 내가 당겼다: 잘 맞을수록 묵직하게 */
export const pullSound = (q: number, combo: number) => playGroup(LEVEL[1], () => { const g = 0.4 + q / 15; tone(196, 0, 0.12, 'triangle', 0.3 * g, 110); hit({ dur: 0.06, freq: 900, q: 0.8, gain: 0.45 * g }); if (q >= 8) tone(1047 * 2 ** ([0, 2, 5, 7, 9][combo % 5] / 12), 0, 0.09, 'sine', 0.08); });
/** 손이 미끄러졌다 */
export const slipSound = () => playGroup(LEVEL[1], () => { tone(520, 0, 0.14, 'triangle', 0.14, 260); hit({ dur: 0.1, freq: 2600, to: 900, q: 1.2, gain: 0.25 }); });
/** 황소: 음매 하고 땅을 구른다 */
export const bullSound = (mine: boolean) => playGroup(LEVEL[mine ? 2 : 1], () => { tone(98, 0, 0.75, 'sawtooth', 0.15, 131); tone(196, 0.02, 0.7, 'triangle', 0.14, 262); hit({ dur: 0.7, freq: 500, to: 260, q: 1.4, gain: 0.3, attack: 0.1 }); for (let i = 0; i < 4; i++) { tone(90, 0.5 + i * 0.11, 0.09, 'sine', 0.45, 50); hit({ at: 0.5 + i * 0.11, dur: 0.05, freq: 300, q: 0.7, gain: 0.4 }); } });
/** 한 판이 끝났다: 와아! */
export const cheerSound = (win: boolean) => playGroup(LEVEL[2], () => { hit({ dur: 1.1, freq: win ? 1500 : 700, to: win ? 2300 : 400, q: 0.6, gain: 0.34, attack: 0.16 }); (win ? [523, 659, 784, 1047] : [392, 349, 294]).forEach((f, i) => tone(f, 0.06 + i * 0.09, 0.22, 'triangle', 0.17)); tone(110, 0, 0.35, 'sine', 0.6, 45); });
