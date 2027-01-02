// 💘 찌릿! 통했다의 소리: 실이 팽팽해지고, 찌릿 이어지고, 툭 끊어진다. 모두 코드로 만든 소리라 파일이 없다.
import { LEVEL } from './playSound';
import { hit, playGroup, tone } from './sfx';

/** 실 튕기기: 기타 줄처럼 */
const pluck = (f: number, at: number, d: number, g: number) => { tone(f, at, d, 'triangle', 0.2 * g); tone(f * 2, at, d * 0.6, 'sine', 0.09 * g); tone(f * 3.01, at, d * 0.3, 'sine', 0.04 * g); };
/** 찌릿! 이어질수록(n) 한 음씩 높게 */
export const zap = (n: number) => playGroup(LEVEL[2], () => {
  const f = 440 * 2 ** ([0, 2, 4, 7][n % 4] / 12);
  for (let i = 0; i < 5; i++) hit({ at: i * 0.028, dur: 0.03, freq: 3200 + (i % 2) * 1500, q: 2.2, gain: 0.42 });
  tone(1200, 0, 0.15, 'square', 0.05, 2600); [1, 1.25, 1.5, 2].forEach((k, i) => pluck(f * k, 0.13 + i * 0.05, 0.42, 1));
});
/** 툭: 혼내는 소리가 아니라 줄이 풀리는 소리 */
export const snap = () => playGroup(LEVEL[1], () => { hit({ dur: 0.03, freq: 1500, q: 1.3, gain: 0.5 }); tone(330, 0.01, 0.26, 'triangle', 0.17, 165); });
/** 온 가족 실이 다 이어졌다 */
export const allTied = () => playGroup(LEVEL[2], () => {
  for (let i = 0; i < 9; i++) hit({ at: i * 0.03, dur: 0.035, freq: 2600 + i * 380, q: 2, gain: 0.34 });
  [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => pluck(f, i * 0.07, 0.7, 1.1)); [523, 784, 1047].forEach((f) => tone(f, 0.46, 0.9, 'triangle', 0.1));
});
/** 짝이 정해졌다: 두 줄이 다가와 만난다 */
export const meet = () => playGroup(LEVEL[1], () => { pluck(392, 0, 0.3, 0.9); pluck(587, 0.16, 0.34, 0.9); });
