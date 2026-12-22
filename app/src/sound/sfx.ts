// 효과음 · 진동 (설계안 8장). 0단계는 모두 코드로 합성한다: 파일이 없어서 용량 0, 저작권 걱정 0.
// 녹음 소리(카드 섞기 · 주사위 컵)는 카드 게임 단계에서 CC0 파일로 더한다.
import { loadSettings } from '../profile/store';

let ac: AudioContext | null = null;
/** 잠깐 다른 곳으로 모으는 길 (승자 연출: 통째로 작게 · 멈추게). 없으면 바로 스피커로 */
let bus: AudioNode | null = null;

/** 아이폰은 첫 터치 뒤에만 소리가 난다. 입장 버튼 같은 첫 터치 때 부른다. */
export function unlockAudio() {
  try {
    if (!ac) ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = null;
  }
}

export function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18, slideTo?: number) {
  if (!ac) return;
  const t = ac.currentTime + start;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus ?? ac.destination);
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
  src.connect(f).connect(g).connect(bus ?? ac.destination);
  src.start(ac.currentTime + start);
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

/** 여러 소리를 한 묶음으로 낸다 (크기 vol). 돌려주는 함수를 부르면 남은 소리까지 부드럽게 멈춘다 */
export function playGroup(vol: number, make: () => void): () => void {
  if (!loadSettings().sound) return () => {};
  unlockAudio();
  if (!ac) return () => {};
  const g = ac.createGain();
  try {
    g.gain.value = vol;
    g.connect(ac.destination);
    bus = g;
    make();
  } catch {
    /* 소리가 안 나도 게임은 된다 */
  } finally {
    bus = null;
  }
  const from = ac;
  return () => {
    try {
      g.gain.cancelScheduledValues(from.currentTime);
      g.gain.setTargetAtTime(0, from.currentTime, 0.04);
    } catch { /* 이미 끝났다 */ }
  };
}
