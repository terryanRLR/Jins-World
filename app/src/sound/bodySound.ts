// 🤸 몸으로 말해요의 소리: 차례가 끝나는 징. 나머지(셋 세기 · 맞힘 · 넘김 · 똑딱)는 miniSound.ts 의 것을 쓴다.
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

/** 시간 끝: 징이 크게 한 번 */
export const timeUp = () => { playGroup(LEVEL[2], () => { for (const [f, g, d] of [[196, 0.34, 1.3], [294, 0.16, 1.1], [523, 0.1, 0.9], [831, 0.06, 0.7]]) tone(f, 0, d, 'sine', g, f * 0.985); hit({ dur: 0.5, freq: 2400, to: 900, q: 0.5, gain: 0.55 }); hit({ dur: 0.05, freq: 500, q: 0.6, gain: 0.8 }); }); };
