// 🚢 시끌벅적 조종실의 소리: 단추마다 다른 살림 소리. 모두 코드로 만든 소리라 파일이 없다.
// 크기는 다른 게임과 같은 단계(LEVEL). 단추 소리는 자주 나서 1, 큰일은 miniSound.ts 의 것을 쓴다.
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k);
const puff = (at: number, d: number, f: number, to: number, g: number, q = 1) => hit({ at, dur: d, freq: f, to, q, gain: g, attack: d * 0.4 });
const knock = (at: number, f = 220, g = 1) => { tone(j(f), at, 0.08, 'triangle', 0.32 * g, f * 0.7); hit({ at, dur: 0.03, freq: 1300, q: 1.2, gain: 0.5 * g }); };
/** 방귀: 낮은 톱니가 부르르 떨리며 내려간다 */
const fart = () => { const d = 0.34 + Math.random() * 0.2; for (let i = 0; i < 11; i++) tone(j(118 - i * 4, 0.12), (i * d) / 11, d / 9, 'sawtooth', 0.2, 72); puff(0, d, 420, 180, 0.22, 0.8); };
const SND: Record<string, () => void> = {
  fart, drip: () => { tone(1250, 0, 0.07, 'sine', 0.24, 620); tone(1500, 0.1, 0.06, 'sine', 0.14, 760); }, splat: () => { hit({ dur: 0.12, freq: 900, to: 300, q: 0.6, gain: 0.7 }); tone(190, 0, 0.12, 'sine', 0.3, 80); },
  sneeze: () => { puff(0, 0.24, 900, 2600, 0.24); hit({ at: 0.27, dur: 0.22, freq: 3600, to: 1500, q: 0.6, gain: 0.8 }); tone(420, 0.27, 0.15, 'square', 0.09, 210); }, bee: () => { for (let i = 0; i < 7; i++) tone(j(228, 0.09), i * 0.05, 0.07, 'sawtooth', 0.1); },
  bubble: () => { for (let i = 0; i < 5; i++) tone(j(420 + i * 90, 0.15), i * 0.055, 0.06, 'sine', 0.22, 900 + i * 90); }, rooster: () => { [[620, 0, 0.09], [780, 0.1, 0.09], [980, 0.2, 0.2], [820, 0.42, 0.24]].forEach(([f, t, d]) => { tone(f, t, d, 'sawtooth', 0.09, f * 0.93); tone(f * 2, t, d, 'sine', 0.05); }); },
  whistle: () => { tone(1100, 0, 0.18, 'sine', 0.2, 2100); tone(2100, 0.2, 0.26, 'sine', 0.2, 1000); }, click: () => { hit({ dur: 0.02, freq: 3600, q: 1.5, gain: 0.9 }); hit({ at: 0.07, dur: 0.025, freq: 2400, q: 1.4, gain: 0.8 }); }, pop: () => { hit({ dur: 0.05, freq: 1800, q: 0.7, gain: 1 }); tone(320, 0, 0.09, 'sine', 0.36, 760); },
  frog: () => { for (const t of [0, 0.13]) for (let i = 0; i < 4; i++) tone(j(150 + i * 14), t + i * 0.022, 0.03, 'square', 0.12); }, flush: () => { hit({ dur: 0.75, freq: 1500, to: 300, q: 0.7, gain: 0.6, attack: 0.08 }); for (let i = 0; i < 4; i++) tone(j(260 - i * 30), 0.45 + i * 0.09, 0.08, 'sine', 0.2, 140); }, kiss: () => { hit({ dur: 0.05, freq: 2600, to: 4200, q: 4, gain: 0.7, attack: 0.03 }); tone(1300, 0.03, 0.06, 'sine', 0.16, 2000); },
  bell: () => { for (const [f, g] of [[440, 0.26], [1214, 0.1], [2376, 0.05]]) tone(f, 0, 0.55, 'sine', g, f * 0.995); hit({ dur: 0.03, freq: 2600, q: 1, gain: 0.4 }); }, drum: () => { tone(128, 0, 0.28, 'sine', 0.6, 54); hit({ dur: 0.05, freq: 800, q: 0.6, gain: 0.5 }); }, thud: () => { tone(170, 0, 0.12, 'sine', 0.5, 70); hit({ dur: 0.08, freq: 500, to: 220, q: 0.6, gain: 0.6 }); }, scratch: () => { for (const t of [0, 0.09]) puff(t, 0.08, 2200, 3400, 0.5, 1.6); },
  boing: () => tone(j(240), 0, 0.24, 'triangle', 0.32, 690), clap: () => { hit({ dur: 0.045, freq: 1500, q: 0.8, gain: 1 }); hit({ at: 0.012, dur: 0.04, freq: 1100, q: 0.8, gain: 0.6 }); }, pump: () => { puff(0, 0.14, 500, 1200, 0.55); tone(150, 0, 0.09, 'sine', 0.3, 230); },
  lid: () => { for (const [f, t] of [[640, 0], [910, 0.004], [1430, 0.008]]) tone(f, t, 0.3, 'triangle', 0.12, f * 0.98); hit({ dur: 0.04, freq: 2200, q: 1, gain: 0.7 }); }, flip: () => { hit({ dur: 0.03, freq: 1700, q: 1.4, gain: 0.7 }); tone(520, 0.02, 0.06, 'triangle', 0.2, 700); }, brolly: () => { puff(0, 0.13, 700, 3200, 0.55); hit({ at: 0.13, dur: 0.03, freq: 1500, q: 1, gain: 0.8 }); },
  dog: () => { for (const t of [0, 0.17]) { tone(430, t, 0.09, 'sawtooth', 0.14, 240); hit({ at: t, dur: 0.06, freq: 900, q: 1, gain: 0.4 }); } }, knock: () => { knock(0); knock(0.11, 200); }, chain: () => { for (let i = 0; i < 6; i++) hit({ at: i * 0.045, dur: 0.03, freq: j(3100, 0.2), q: 4, gain: 0.7 }); },
  dial: () => { for (let i = 0; i < 3; i++) hit({ at: i * 0.035, dur: 0.018, freq: 2500, q: 3, gain: 0.8 }); }, fire: () => { hit({ dur: 0.4, freq: 300, to: 900, q: 0.6, gain: 0.6, attack: 0.1 }); for (let i = 0; i < 4; i++) hit({ at: 0.08 + i * 0.07, dur: 0.015, freq: j(3000, 0.3), q: 2, gain: 0.6 }); }, splash: () => { hit({ dur: 0.28, freq: 1700, to: 700, q: 0.6, gain: 0.6 }); tone(700, 0.04, 0.09, 'sine', 0.16, 320); }, radio: () => { hit({ dur: 0.12, freq: 2800, to: 1200, q: 3, gain: 0.4 }); [659, 784, 880].forEach((f, i) => tone(f, 0.1 + i * 0.06, 0.08, 'square', 0.07)); },
  zap: () => { for (let i = 0; i < 4; i++) tone(j(900, 0.4), i * 0.03, 0.03, 'square', 0.1); tone(330, 0, 0.16, 'sawtooth', 0.09, 990); }, rocket: () => { hit({ dur: 0.5, freq: 200, to: 1400, q: 0.5, gain: 0.7, attack: 0.12 }); }, whoosh: () => puff(0, 0.42, 500, 2600, 0.5), pick: () => { hit({ dur: 0.02, freq: 2100, q: 1.6, gain: 0.7 }); tone(700, 0.01, 0.08, 'sine', 0.2, 930); }, wheel: () => { for (let i = 0; i < 4; i++) { hit({ at: i * 0.05, dur: 0.03, freq: 900 + i * 160, q: 3, gain: 0.7 }); } },
  munch: () => { for (const t of [0, 0.13]) hit({ at: t, dur: 0.07, freq: j(1500, 0.15), to: 700, q: 1.1, gain: 0.8 }); }, song: () => [523, 659, 587, 784].forEach((f, i) => tone(f, i * 0.09, 0.11, 'triangle', 0.2)), kettle: () => { for (let i = 0; i < 6; i++) tone(j(210 + i * 18, 0.2), i * 0.05, 0.05, 'sine', 0.26, 380); tone(1800, 0.25, 0.3, 'sine', 0.09, 2300); }, purr: () => { for (let i = 0; i < 9; i++) hit({ at: i * 0.045, dur: 0.035, freq: 180, q: 1, gain: 0.7 }); tone(720, 0.42, 0.2, 'triangle', 0.14, 540); },
  steam: () => hit({ dur: 0.5, freq: 5200, to: 3000, q: 0.5, gain: 0.4, attack: 0.06 }), wind: () => { for (let i = 0; i < 8; i++) hit({ at: i * 0.04, dur: 0.016, freq: 1500 + i * 220, q: 3, gain: 0.7 }); }, grind: () => { for (let i = 0; i < 7; i++) hit({ at: i * 0.06, dur: 0.06, freq: j(420, 0.25), q: 1, gain: 0.7 }); }, inflate: () => { puff(0, 0.32, 600, 2400, 0.45); tone(260, 0.05, 0.3, 'sine', 0.2, 620); }, buzz: () => { for (let i = 0; i < 10; i++) tone(j(96, 0.05), i * 0.04, 0.03, 'square', 0.13); },
};
/** 이 단추의 소리. 시험이 빠진 것이 없나 본다 */
export const hasSound = (snd: string): boolean => !!SND[snd];
export const knobSound = (snd: string) => playGroup(LEVEL[1], () => (SND[snd] ?? SND.flip)());
/** 새 명령이 왔다: 짧은 뱃고동 「뿌」 */
export const newOrder = () => playGroup(LEVEL[1], () => { tone(392, 0, 0.09, 'triangle', 0.2); tone(587, 0.08, 0.13, 'triangle', 0.24); });
/** 떠나고 닿을 때의 뱃고동 「뿌우」 */
export const shipHorn = () => playGroup(LEVEL[2], () => { for (const f of [147, 185, 220]) { tone(f, 0, 0.8, 'sawtooth', 0.08, f * 0.99); tone(f, 0, 0.8, 'triangle', 0.12); } });
/** 나팔 「빠밤」 */
export const callSound = () => playGroup(LEVEL[2], () => { for (const [f, t, d] of [[523, 0, 0.1], [784, 0.11, 0.28]]) { tone(f, t, d, 'sawtooth', 0.11); tone(f * 1.5, t, d, 'triangle', 0.1); } });
/** 다 같이 「영차!」 */
export const heaveSound = () => playGroup(LEVEL[2], () => { hit({ dur: 0.05, freq: 3300, q: 0.9, gain: 0.34 }); for (const v of [1, 1.26, 1.5]) tone(262 * v, 0.02, 0.22, 'triangle', 0.17, 208 * v); tone(118, 0, 0.28, 'sine', 0.6, 50); });
/** 용이 드르렁 */
export const snore = () => playGroup(LEVEL[1], () => { hit({ dur: 0.7, freq: 160, to: 260, q: 1.4, gain: 0.6, attack: 0.3 }); tone(620, 0.85, 0.4, 'sine', 0.08, 420); });
/** 참새 짹 */
export const chirp = () => playGroup(LEVEL[1], () => { for (const t of [0, 0.09]) tone(j(2700, 0.1), t, 0.06, 'sine', 0.16, 3600); });
