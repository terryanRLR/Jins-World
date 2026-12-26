// 🥁 리듬 장단의 소리: 장구 · 징 · 꽹과리 · 가야금 비슷한 뜯는 소리. 모두 코드로 만든 소리라 파일이 없다.
// 반주는 화면을 그릴 때마다 조금 앞의 것까지 소리 시계에 미리 걸어 둔다. 그래서 화면이 버벅여도 박자는 안 흔들린다.
import type { RhSound, Side } from '../engine/mini/rhythm';
import { LEVEL } from './playSound';
import { hit, playGroup, soundClock, tone } from './sfx';

// ── 재료 ──
const kung = (g: number, at = 0) => { tone(138, at, 0.3, 'sine', 0.62 * g, 58); tone(82, at, 0.22, 'triangle', 0.2 * g, 50); hit({ at, dur: 0.05, freq: 520, q: 0.7, gain: 0.42 * g }); };
const deok = (g: number, at = 0) => { hit({ at, dur: 0.055, freq: 2500, q: 0.9, gain: 0.72 * g }); tone(760, at, 0.06, 'triangle', 0.22 * g, 430); hit({ at, dur: 0.02, freq: 5200, q: 1.2, gain: 0.3 * g }); };
const gong = (g: number) => { for (const [f, d, k] of [[98, 2.2, 0.26], [147.6, 1.7, 0.13], [233, 1.2, 0.07], [311, 0.8, 0.045]] as const) tone(f, 0, d, 'sine', k * g, f * 0.985); hit({ dur: 0.3, freq: 420, q: 0.7, gain: 0.2 * g, attack: 0.02 }); };
const clang = (g: number) => { for (const [f, k] of [[1240, 0.07], [1830, 0.05], [2620, 0.035]] as const) tone(f, 0, 0.12, 'triangle', k * g, f * 0.99); hit({ dur: 0.04, freq: 5600, q: 1.4, gain: 0.16 * g }); };
const tick = (g: number) => { tone(1050, 0, 0.05, 'triangle', 0.22 * g, 820); hit({ dur: 0.025, freq: 2100, q: 2, gain: 0.4 * g }); };
/** 줄을 뜯는다: 처음에 살짝 높았다가 제자리로 */
const pluck = (f: number, d: number, g: number) => { const k = Math.min(1.1, d * 1.5 + 0.18); tone(f * 1.012, 0, k, 'triangle', 0.17 * g, f); tone(f * 2, 0, k * 0.55, 'sine', 0.05 * g); hit({ dur: 0.014, freq: 2600, q: 1.2, gain: 0.16 * g }); };

/** 반주 한 소리를 delay 초 뒤에 */
export function sing(s: RhSound, delay: number): void {
  playGroup(LEVEL[1], () => {
    switch (s.k) {
      case 'deong': kung(0.8 * s.g); deok(0.55 * s.g); break;
      case 'kung': kung(0.8 * s.g); break;
      case 'deok': deok(0.62 * s.g); break;
      case 'gideok': deok(0.26 * s.g); deok(0.62 * s.g, 0.05); break;
      case 'roll': deok(0.3 * s.g); break;
      case 'gong': gong(s.g); break;
      case 'clang': clang(s.g); break;
      case 'tick': tick(s.g); break;
      case 'pluck': pluck(s.f, s.d, s.g); break;
    }
  }, delay);
}
/** 꾸밈이 앞에 붙는 소리는 그만큼 먼저 낸다 (초) */
const EARLY: Partial<Record<RhSound['k'], number>> = { gideok: 0.05 };

/** 이만큼(ms) 앞의 소리까지 미리 걸어 둔다 */
const AHEAD = 170;
/** 이보다 늦었으면 안 낸다 (초): 박자를 놓친 소리는 안 나는 것이 낫다 */
const LATE = 0.03;

export interface Conductor { pump(t: number): void; /** 지금 이 폰이 스스로 알려 준 늦음 (초) */ lag(): number }
/**
 * 반주를 화면 시계 t(ms)에 맞춘다. 소리 시계는 조금씩 뭉텅이로 가는 폰이 있어서, 최근 것 가운데 가장 앞선 값을 믿는다.
 * 폰이 알려 준 늦음만큼 먼저 내서, 귀에는 꼬리 끝이 닿는 순간에 들린다.
 */
export function conduct(song: RhSound[], clock = soundClock, emit: (s: RhSound, delay: number) => void = sing): Conductor {
  let i = 0; let seen: number[] = []; let lag = 0;
  return {
    lag: () => lag,
    pump(t) {
      const c = clock(); if (!c) { while (i < song.length && song[i].t < t) i++; seen = []; return; }
      lag = c.lag; const at = c.now - t / 1000;
      // 소리 시계가 멈췄다가 돌아왔으면(전화 · 다른 앱) 예전 것은 버린다
      if (seen.length && at < Math.max(...seen) - 0.1) seen = [];
      seen.push(at); if (seen.length > 45) seen.shift();
      const zero = Math.max(...seen); // t = 0 인 순간의 소리 시계
      while (i < song.length && song[i].t <= t + AHEAD + lag * 1000) {
        const s = song[i++]; const delay = zero + s.t / 1000 - (EARLY[s.k] ?? 0) - lag - c.now;
        if (delay > -LATE) emit(s, Math.max(0, delay));
      }
    },
  };
}

// ── 내가 치는 소리 ── 누른 뒤에야 낼 수 있어서 폰이 늦으면 따로 논다. 많이 늦는 폰(무선 이어폰)에서는 안 내고 반주만 듣는다
export const TOO_LATE = 0.13;
export const strike = (s: Side | 'both', just: boolean, combo: number) => playGroup(LEVEL[1], () => {
  if (s !== 'R') kung(just ? 1 : 0.7); if (s !== 'L') deok(just ? 0.95 : 0.65);
  if (just) { const f = 1047 * 2 ** ([0, 2, 5, 7, 9][combo % 5] / 12); tone(f, 0, 0.09, 'sine', 0.07); }
});
export const rattle = () => playGroup(LEVEL[1], () => { deok(0.6); });
/** 헛손질: 북 테두리 */
export const rim = () => playGroup(LEVEL[1], () => { tone(330, 0, 0.05, 'triangle', 0.16, 240); hit({ dur: 0.03, freq: 900, q: 1.4, gain: 0.3 }); });
/** 얼쑤! 한 장단을 다 맞혔다 */
export const cheer = () => playGroup(LEVEL[1], () => { [784, 1047, 1175].forEach((f, i) => tone(f, i * 0.06, 0.16, 'triangle', 0.12)); });
