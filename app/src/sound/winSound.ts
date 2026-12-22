// 승자 연출 소리 (오빠 요청 2026-12-22): 단계가 오를수록 길고 화려하게. 모두 코드로 만든 소리라 파일이 없다.
import type { WinLevel, WinShow } from '../engine/winShow';
import { buzz, noise, playGroup, tone } from './sfx';

/** 이 폰이 낼 소리: mine 내가 이김 · other 남이 이김 · small 짧게 · lose 살짝 웃기게 · none 아무도 못 이김 · off */
export type WinVoice = { main: 'mine' | 'other' | 'small' | 'none' | 'off'; lose: boolean };

/**
 * 한자리 모드(together)면 큰 소리는 폰 한 대(lead)에서만 난다: 이긴 사람 폰, NPC 가 이겼으면 방장 폰.
 * 따로 있으면 저마다 낸다. 많이 잃은 사람 소리는 그 사람 폰에서만.
 */
export function winVoice(w: Pick<WinShow, 'kind' | 'winners' | 'delta' | 'unit'>, me: string, lead: string, together: boolean, bigLoss: number): WinVoice {
  const won = w.winners.includes(me);
  const lose = w.unit === 'chip' && w.kind !== 'final' && -(w.delta[me] ?? 0) >= bigLoss;
  if (w.kind === 'none') return { main: !together || me === lead ? 'none' : 'off', lose };
  if (together && me !== lead) return { main: won ? 'small' : 'off', lose };
  return { main: won ? 'mine' : 'other', lose };
}

/** 칩이 부딪히는 짤랑 */
function clink(at: number, i: number) {
  const f = 2600 + ((i * 977) % 1500);
  tone(f, at, 0.07, 'triangle', 0.05);
  tone(f * 1.52, at + 0.004, 0.05, 'sine', 0.035);
}
const clinks = (from: number, len: number, n: number) => { for (let i = 0; i < n; i++) clink(from + (len * i) / n, i); };
const run = (fs: number[], at: number, gap: number, dur: number, gain = 0.15) => fs.forEach((f, i) => tone(f, at + i * gap, dur, 'triangle', gain));
const chord = (fs: number[], at: number, dur: number, gain = 0.09) => fs.forEach((f, i) => { const t = at + i * 0.007; tone(f, t, dur, 'triangle', gain); tone(f * 1.003, t, dur, 'sawtooth', gain * 0.16); });
const thump = (at: number) => { tone(130, at, 0.4, 'sine', 0.24, 46); noise(at, 0.16, 0.1, 900); };

const SONG: Record<WinLevel, () => void> = {
  1: () => { run([784, 1047], 0, 0.08, 0.16, 0.13); clinks(0.12, 0.3, 3); },
  2: () => { run([523, 659, 784, 1047], 0, 0.085, 0.22); clinks(0.2, 0.7, 7); },
  3: () => {
    run([523, 659, 784], 0, 0.1, 0.18);
    chord([523, 784, 1047, 1319], 0.34, 0.7);
    clinks(0.3, 1.2, 13);
    run([1568, 2093], 0.95, 0.09, 0.25, 0.08);
  },
  4: () => {
    tone(180, 0, 0.42, 'sawtooth', 0.05, 720);
    noise(0, 0.4, 0.06, 1800);
    thump(0.4);
    chord([392, 587, 784], 0.4, 0.16); chord([392, 587, 784], 0.6, 0.16);
    chord([523, 784, 1047, 1319], 0.8, 0.95, 0.1);
    clinks(0.5, 1.8, 22);
    run([1047, 1319, 1568, 2093, 2637], 1.35, 0.075, 0.26, 0.08);
  },
  5: () => {
    for (let i = 0; i < 9; i++) tone(92 + i * 3, i * 0.055, 0.09, 'sine', 0.1 + i * 0.018, 70);
    tone(160, 0, 0.55, 'sawtooth', 0.05, 960);
    noise(0.05, 0.5, 0.07, 2000);
    thump(0.55);
    chord([392, 587, 784], 0.55, 0.16); chord([440, 659, 880], 0.75, 0.16); chord([494, 740, 988], 0.95, 0.16);
    thump(1.2);
    chord([523, 784, 1047, 1319, 1568], 1.2, 1.3, 0.1);
    clinks(0.6, 2.6, 36);
    run([1047, 1319, 1568, 2093, 2637, 3136], 1.6, 0.07, 0.28, 0.08);
    run([1319, 1568, 2093, 2637, 3136, 4186], 2.15, 0.07, 0.34, 0.07);
  },
};

/** 빠-밤-빠아… 살짝 웃기게 (혼내는 소리가 아니라) */
function wah(at: number) {
  [[392, 0.2], [370, 0.2], [349, 0.2]].forEach(([f, d], i) => tone(f, at + i * 0.24, d, 'triangle', 0.11));
  tone(330, at + 0.72, 0.6, 'triangle', 0.12, 262);
}

/** 남이 이긴 소리는 조금 작게 */
export const OTHER_VOLUME = 0.55;

/** 게임 중 외침(playSound)보다 잭팟이 늘 크게. 겹쳐서 넘치는 것은 sfx 의 리미터가 누른다 */
export const WIN_GAIN: Record<WinLevel, number> = { 1: 1.5, 2: 1.5, 3: 1.6, 4: 1.7, 5: 1.6 };

/** 단계에 맞는 소리. 돌려주는 함수로 멈춘다 (눌러서 넘기기) */
export function playWin(level: WinLevel, v: WinVoice): () => void {
  const stops: (() => void)[] = [];
  if (v.main === 'mine') stops.push(playGroup(WIN_GAIN[level], SONG[level]));
  if (v.main === 'other') stops.push(playGroup(OTHER_VOLUME * WIN_GAIN[level], SONG[level]));
  if (v.main === 'small') stops.push(playGroup(1, SONG[1]));
  if (v.main === 'none') stops.push(playGroup(1, () => run([440, 392], 0, 0.14, 0.2, 0.08)));
  if (v.lose) stops.push(playGroup(1, () => wah(v.main === 'off' ? 0.1 : 0.35)));
  return () => stops.forEach((f) => f());
}

const BUZZ: Record<WinLevel, number[]> = {
  1: [25],
  2: [30, 40, 40],
  3: [40, 40, 40, 40, 90],
  4: [30, 30, 30, 30, 60, 60, 180],
  5: [30, 25, 30, 25, 30, 25, 60, 60, 120, 60, 320],
};
/** 진동은 이긴 사람 폰에서만 크게, 많이 잃은 사람은 톡 한 번 */
export function buzzWin(level: WinLevel, won: boolean, lose: boolean) {
  if (won) buzz(BUZZ[level]);
  else if (lose) buzz([20, 80, 20]);
}
