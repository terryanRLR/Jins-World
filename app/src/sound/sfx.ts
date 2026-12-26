// 효과음 · 진동 (설계안 8장). 0단계는 모두 코드로 합성한다: 파일이 없어서 용량 0, 저작권 걱정 0.
// 카드 · 주사위 · 칩 · 외침 소리도 녹음 파일 없이 만든다 (playSound.ts).
import { loadSettings } from '../profile/store';

let ac: AudioContext | null = null;
/** 잠깐 다른 곳으로 모으는 길 (승자 연출: 통째로 작게 · 멈추게). 없으면 바로 스피커로 */
let bus: AudioNode | null = null;
/** 지금 만드는 묶음을 이만큼(초) 뒤에 시작 */
let later = 0;
/** 모든 소리가 지나는 끝: 소리 크기 설정 → 여러 소리가 겹쳐도 찢어지지 않게 누르는 리미터 →
 *  리미터가 미처 못 누른 첫 순간까지 둥글게 막는 마지막 문(CEIL 을 절대 안 넘는다) → 스피커 */
let master: GainNode | null = null;
let hiss: AudioBuffer | null = null;

/** ⚙ 소리 크기. 리미터가 전체를 조금 키워서(+4.5dB) 크게도 1 보다 작다 */
export const VOLUME = { low: 0.26, mid: 0.48, high: 0.8 } as const;

/** 스피커로 나가는 가장 큰 값. 찢어지는 것은 1 부터 */
export const CEIL = 0.92;
/** KNEE 까지는 그대로, 그 위는 둥글게 휘어서 CEIL 에서 멈춘다 */
const KNEE = 0.76;
export function gateCurve(n = 1025): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (2 * i) / (n - 1) - 1; const a = Math.abs(x); const w = CEIL - KNEE; c[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + w * Math.tanh((a - KNEE) / w)); }
  return c;
}

function out(): AudioNode {
  if (bus) return bus;
  const c = ac!;
  if (!master || master.context !== c) {
    master = c.createGain();
    const l = c.createDynamicsCompressor();
    l.threshold.value = -8; l.knee.value = 6; l.ratio.value = 14; l.attack.value = 0.002; l.release.value = 0.12;
    const gate = c.createWaveShaper();
    gate.curve = gateCurve();
    master.connect(l).connect(gate).connect(c.destination);
  }
  master.gain.value = VOLUME[loadSettings().volume ?? 'high'];
  return master;
}
/** 묶음 소리(playGroup)도 끝을 거치게 */
function outside(): AudioNode { const b = bus; bus = null; const o = out(); bus = b; return o; }

/** 아이폰은 첫 터치 뒤에만 소리가 난다. 입장 버튼 같은 첫 터치 때 부른다. */
export function unlockAudio() {
  try {
    if (!ac) ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = null;
  }
}

/** 소리 시계 (초) 와, 낸 소리가 귀에 닿기까지 이 폰이 스스로 알려 준 늦음(초). 박자 게임이 소리를 미리 내려고 쓴다. 소리를 껐거나 아직 잠겨 있으면 null */
export function soundClock(): { now: number; lag: number } | null {
  if (!ac || ac.state !== 'running' || !loadSettings().sound) return null;
  const lag = (ac.baseLatency || 0) + ((ac as { outputLatency?: number }).outputLatency || 0);
  return { now: ac.currentTime, lag: Number.isFinite(lag) ? Math.min(0.4, Math.max(0, lag)) : 0 };
}

export function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18, slideTo?: number) {
  if (!ac) return;
  const t = ac.currentTime + start + later;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out());
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function noise(start: number, dur: number, gain = 0.12, freq = 2400) {
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  const g = ac.createGain();
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  src.buffer = buf;
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out());
  src.start(ac.currentTime + start + later);
}

/** 짧은 잡음 한 톨: 종이 스치기 · 나무 두드리기 · 플라스틱 달그락의 재료. 잡음은 한 번만 만들어 돌려쓴다 */
export function hit(o: { at?: number; dur: number; freq: number; to?: number; q?: number; gain: number; type?: BiquadFilterType; attack?: number }) {
  if (!ac) return;
  if (!hiss || hiss.sampleRate !== ac.sampleRate) {
    const len = Math.floor(ac.sampleRate * 1.5);
    hiss = ac.createBuffer(1, len, ac.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + (o.at ?? 0) + later;
  const src = ac.createBufferSource();
  const f = ac.createBiquadFilter();
  const g = ac.createGain();
  src.buffer = hiss;
  f.type = o.type ?? 'bandpass';
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  g.gain.value = 0.0001; g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.003));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(out());
  // 긴 소리도 재료(1.5초) 안에서 나게 되감는다
  src.loop = o.dur > 0.4;
  src.start(t, Math.random() * Math.max(0, 1.5 - Math.min(1.4, o.dur + 0.05)));
  src.stop(t + o.dur + 0.03);
}

export type Sfx = 'tap' | 'ding' | 'pop' | 'dice' | 'win' | 'lose' | 'join' | 'react' | 'error' | 'beep' | 'boom' | 'splat' | 'splash' | 'boing';

const SOUNDS: Record<Sfx, () => void> = {
  tap: () => tone(880, 0, 0.05, 'triangle', 0.08),
  ding: () => { tone(988, 0, 0.18, 'sine', 0.2); tone(784, 0.16, 0.28, 'sine', 0.2); },
  pop: () => tone(520, 0, 0.08, 'sine', 0.15, 900),
  dice: () => { for (let i = 0; i < 5; i++) noise(i * 0.06, 0.04, 0.1); tone(300, 0.32, 0.05, 'square', 0.05); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.16)),
  lose: () => tone(330, 0, 0.5, 'sawtooth', 0.08, 140),
  join: () => { tone(660, 0, 0.1, 'sine', 0.14); tone(990, 0.08, 0.16, 'sine', 0.14); },
  react: () => tone(700 + Math.random() * 500, 0, 0.12, 'sine', 0.12, 1400),
  error: () => tone(200, 0, 0.18, 'square', 0.06),
  // 미니게임 신호 「삐—!」 (설계안 8-2)
  beep: () => tone(1320, 0, 0.45, 'square', 0.1),
  boom: () => { noise(0, 0.6, 0.3); tone(90, 0, 0.6, 'sawtooth', 0.2, 40); },
  // 던지기 맞는 소리 (설계안 8-2: 🍅 철퍽, 💦 첨벙)
  splat: () => { noise(0, 0.12, 0.25); tone(180, 0, 0.15, 'sine', 0.15, 70); },
  splash: () => { noise(0, 0.35, 0.18); tone(900, 0.02, 0.2, 'sine', 0.06, 300); },
  boing: () => tone(240, 0, 0.3, 'square', 0.1, 720),
};

export function play(name: Sfx) {
  if (!loadSettings().sound) return;
  unlockAudio();
  try {
    SOUNDS[name]();
  } catch {
    /* 소리가 안 나도 게임은 된다 */
  }
}

/** 진동은 안드로이드에서만 된다. 아이폰 사파리는 지원하지 않는다 (설계안 8-4). */
export function buzz(pattern: number | number[]) {
  if (!loadSettings().vibrate) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* 없으면 넘어간다 */
  }
}

/** 여러 소리를 한 묶음으로 낸다 (크기 vol, delay 초 뒤에). 돌려주는 함수를 부르면 남은 소리까지 부드럽게 멈춘다 */
export function playGroup(vol: number, make: () => void, delay = 0): () => void {
  if (!loadSettings().sound) return () => {};
  unlockAudio();
  if (!ac) return () => {};
  const g = ac.createGain();
  try {
    g.gain.value = vol;
    g.connect(outside());
    bus = g;
    later = delay;
    make();
  } catch {
    /* 소리가 안 나도 게임은 된다 */
  } finally {
    bus = null;
    later = 0;
  }
  const from = ac;
  return () => {
    try {
      g.gain.cancelScheduledValues(from.currentTime);
      g.gain.setTargetAtTime(0, from.currentTime, 0.04);
    } catch { /* 이미 끝났다 */ }
  };
}
