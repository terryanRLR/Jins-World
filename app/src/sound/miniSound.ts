// 미니게임 효과음 (가족 피드백 2026-12-22): 맞힘 · 콤보 · 피버 · 운석 · 떡 · 깃발. 모두 코드로 만든 소리라 파일이 없다.
// 재료(hit · tone)와 크기(LEVEL)는 게임 중 효과음(playSound.ts)과 같이 쓴다. 자주 나는 소리는 1, 큰일은 2.
import { LEVEL, tick } from './playSound';
import { hit, playGroup, tone } from './sfx';

const j = (v: number, k = 0.05) => v * (1 + (Math.random() * 2 - 1) * k);
/** 오음계: 콤보가 쌓이면 한 음씩 올라간다 */
const STEP = [0, 2, 4, 7, 9];
const note = (base: number, n: number) => base * 2 ** ((STEP[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
const bell = (f: number, at: number, d: number, g: number) => { tone(f, at, d, 'sine', 0.2 * g); tone(f * 2.76, at, d * 0.5, 'sine', 0.05 * g); };
const drum = (at: number, g: number, f = 120) => { tone(f, at, 0.3, 'sine', 0.55 * g, f * 0.42); hit({ at, dur: 0.06, freq: 900, q: 0.6, gain: 0.5 * g }); };
const whoosh = (at: number, d: number, g: number, up = true) => hit({ at, dur: d, freq: up ? 500 : 3800, to: up ? 4200 : 420, q: 1.1, gain: 0.42 * g, attack: d * 0.6 });
const small = (f: () => void) => { playGroup(LEVEL[1], f); };
const big = (f: () => void) => { playGroup(LEVEL[2], f); };

/** 5초 남음부터 똑딱 */
export const hurry = (sec: number) => { tick(Math.min(3, sec)); };
/** 소개 3 · 2 · 1 */
export const count = (n: number) => small(() => { tone(n <= 1 ? 880 : 587, 0, 0.12, 'triangle', 0.24); hit({ dur: 0.03, freq: 1800, q: 1.4, gain: 0.35 }); });

// ── 맞힘 · 틀림 ──
/** 맞힐 때마다 한 음씩 높게 */
export const good = (combo = 0) => small(() => { const f = note(523, Math.min(14, combo)); tone(f, 0, 0.11, 'triangle', 0.24); tone(f * 1.5, 0.045, 0.14, 'sine', 0.13); if (combo >= 3 && combo % 5 === 0) { bell(f * 2, 0.08, 0.3, 0.8); bell(f * 3, 0.14, 0.3, 0.6); } });
export const bad = () => small(() => { tone(j(196), 0, 0.17, 'square', 0.13, 120); hit({ dur: 0.07, freq: 420, q: 1, gain: 0.5 }); });
/** 다 해냈다 */
export const clear = () => big(() => { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, i * 0.07, 0.26, 'triangle', 0.2); bell(f * 2, i * 0.07, 0.24, 0.4); }); });
export const giveUp = () => big(() => { [392, 330, 262].forEach((f, i) => tone(f, i * 0.13, 0.2, 'triangle', 0.22, f * 0.94)); });

// ── 신호등 ──
export const lamp = () => small(() => { tone(740, 0, 0.09, 'square', 0.1); });
export const green = () => big(() => { tone(1320, 0, 0.3, 'square', 0.15); tone(1980, 0, 0.18, 'sine', 0.1); });

// ── 연타 · 흔들기 ──
export const pump = (n: number) => small(() => { const f = 220 + Math.min(150, n) * 4.2; tone(j(f, 0.02), 0, 0.06, 'triangle', 0.28, f * 1.35); hit({ dur: 0.03, freq: 1500 + n * 9, q: 1, gain: 0.35 }); });
export const fever = () => big(() => { for (let i = 0; i < 6; i++) tone(i % 2 ? 1175 : 880, i * 0.07, 0.07, 'square', 0.13); whoosh(0.1, 0.4, 0.9); });
export const liftoff = () => big(() => { hit({ dur: 0.9, freq: 180, to: 900, q: 0.5, gain: 0.8, attack: 0.1 }); tone(110, 0, 0.8, 'sawtooth', 0.12, 440); bell(1568, 0.5, 0.4, 0.7); });
export const slosh = () => small(() => { hit({ dur: 0.1, freq: j(700, 0.2), to: 1500, q: 1.2, gain: 0.55, attack: 0.03 }); });
export const cork = () => big(() => { tone(260, 0, 0.09, 'sine', 0.5, 900); hit({ at: 0.03, dur: 0.05, freq: 1600, q: 0.8, gain: 1 }); hit({ at: 0.07, dur: 0.8, freq: 5200, to: 2600, q: 0.4, gain: 0.34, attack: 0.05 }); });

// ── 스톱워치 ──
export const tock = (k: number) => small(() => { tone(k % 2 ? 1175 : 988, 0, 0.035, 'square', 0.1); hit({ dur: 0.02, freq: 3000, q: 2, gain: 0.3 }); });
export const stopped = (off: number) => big(() => { hit({ dur: 0.05, freq: 1400, q: 1, gain: 0.7 }); if (off < 150) [784, 988, 1319, 1568].forEach((f, i) => bell(f, 0.05 + i * 0.06, 0.34, 1)); else tone(off < 500 ? 660 : 392, 0.04, 0.2, 'triangle', 0.2, off < 500 ? 880 : 300); });

// ── 깃발 ──
export const flagUp = (up: boolean) => small(() => { whoosh(0, 0.12, 0.9, up); tone(up ? 440 : 330, 0.02, 0.09, 'triangle', 0.18, up ? 660 : 220); });
export const flagBack = () => small(() => { hit({ dur: 0.12, freq: 1400, to: 700, q: 1, gain: 0.35, attack: 0.04 }); });
/** 호루라기 */
export const whistle = () => small(() => { tone(2100, 0, 0.13, 'square', 0.07, 2350); hit({ dur: 0.13, freq: 2300, q: 7, gain: 0.25 }); });

// ── 운석 ──
export const starUp = (n: number) => small(() => { const f = note(784, n % 10); bell(f, 0, 0.26, 1); bell(f * 1.5, 0.05, 0.3, 0.8); });
export const near = () => small(() => { whoosh(0, 0.16, 1); tone(1400, 0.02, 0.08, 'sine', 0.1, 1900); });
export const shieldOn = () => big(() => { [523, 784, 1047].forEach((f, i) => tone(f, i * 0.05, 0.35, 'sine', 0.15)); });
export const shieldPop = () => big(() => { for (const f of [880, 1320, 1990]) tone(f, 0, 0.3, 'sine', 0.12, f * 0.7); hit({ dur: 0.08, freq: 2600, q: 1, gain: 0.7 }); });
export const blast = (r: number) => big(() => { const k = Math.min(1, r / 14); hit({ dur: 0.45 + 0.3 * k, freq: 900, to: 90, q: 0.5, gain: 0.6 }); tone(110 - 30 * k, 0, 0.5, 'sine', 0.42, 38); hit({ dur: 0.06, freq: 2600, q: 0.7, gain: 0.42 }); });
export const crumble = () => big(() => { hit({ dur: 0.5, freq: 500, to: 120, q: 0.6, gain: 0.75 }); for (let i = 0; i < 6; i++) hit({ at: 0.04 + i * 0.045, dur: 0.05, freq: j(1300, 0.4), q: 1.5, gain: 0.5 }); drum(0, 0.7, 90); });
export const siren = () => small(() => { tone(990, 0, 0.13, 'square', 0.09, 1320); tone(990, 0.17, 0.13, 'square', 0.09, 1320); });
export const zoom = () => small(() => { hit({ dur: 0.35, freq: 5000, to: 500, q: 1.4, gain: 0.5, attack: 0.06 }); });
export const wave = () => big(() => { tone(196, 0, 0.3, 'sawtooth', 0.12, 294); tone(294, 0.16, 0.42, 'sawtooth', 0.12, 392); drum(0, 0.8, 110); drum(0.18, 0.8, 130); });

// ── 떡 ──
export const plop = (cut: number) => small(() => { tone(j(210), 0, 0.09, 'sine', 0.45, 130); if (cut > 0) { hit({ at: 0.02, dur: 0.05, freq: 3200, q: 1.4, gain: 0.55 }); whoosh(0.05, 0.2, 0.5, false); } });
export const perfect = (n: number) => small(() => { const f = note(659, n); tone(210, 0, 0.09, 'sine', 0.4, 130); bell(f, 0.02, 0.34, 1.2); bell(f * 1.5, 0.07, 0.34, 0.8); });
export const grow = () => big(() => { tone(330, 0, 0.3, 'triangle', 0.26, 990); [1047, 1319, 1568].forEach((f, i) => bell(f, 0.18 + i * 0.05, 0.3, 0.9)); });
export const fall = () => big(() => { tone(620, 0, 0.55, 'triangle', 0.24, 110); drum(0.5, 0.9, 85); });

// ── 벽돌 깨기 ──
export const brick = (n: number) => small(() => { const f = note(392, Math.min(14, n - 1)); tone(f, 0, 0.09, 'triangle', 0.26, f * 1.2); hit({ dur: 0.05, freq: j(2100, 0.15), q: 1.1, gain: 0.55 }); });
export const chip = () => small(() => { tone(j(300), 0, 0.06, 'triangle', 0.22, 240); hit({ dur: 0.03, freq: 1500, q: 1.4, gain: 0.45 }); });
export const steel = () => small(() => { for (const f of [1480, 2230]) tone(j(f, 0.02), 0, 0.12, 'triangle', 0.09); });
export const paddle = (side: number) => small(() => { const f = 240 * (1 + 0.25 * Math.min(1, Math.abs(side))); tone(j(f, 0.03), 0, 0.09, 'sine', 0.42, f * 1.5); });
export const power = () => big(() => { [523, 659, 880, 1175].forEach((f, i) => tone(f, i * 0.045, 0.12, 'square', 0.075)); bell(1760, 0.18, 0.3, 0.8); });
export const dropBall = () => small(() => { tone(440, 0, 0.3, 'triangle', 0.24, 130); drum(0.22, 0.5, 90); });

// ── 반찬 맞추기 · 스도쿠 ──
export const pickUp = () => small(() => { tone(j(620, 0.03), 0, 0.045, 'sine', 0.2, 760); });
export const flick = () => small(() => { whoosh(0, 0.12, 0.7); });
/** 냠: 이어질수록 높게, 많이 먹을수록 풍성하게 */
export const munch = (chain: number, n: number) => small(() => { for (let i = 0; i < 2; i++) hit({ at: i * 0.07, dur: 0.05, freq: j(1300, 0.2), q: 1.3, gain: 0.55 }); const f = note(523, (chain - 1) * 2); tone(f, 0, 0.13, 'triangle', 0.22); tone(f * 1.25, 0.05, 0.14, 'triangle', 0.16); if (n > 3) tone(f * 1.5, 0.1, 0.18, 'sine', 0.16); if (n > 5) bell(f * 3, 0.14, 0.3, 0.8); });
export const zap = () => big(() => { whoosh(0, 0.28, 1.1); [784, 1175, 1568].forEach((f, i) => bell(f, 0.06 + i * 0.05, 0.3, 0.9)); });
export const land = () => small(() => { tone(j(170), 0, 0.06, 'sine', 0.3, 120); });

// ── 배틀: 살얼음판 · 눈싸움 · 운석 전쟁 ──
export const hop = () => small(() => { tone(j(360), 0, 0.09, 'sine', 0.3, 640); });
export const iceBreak = () => big(() => { for (let i = 0; i < 7; i++) hit({ at: i * 0.028, dur: 0.05, freq: j(3400, 0.35), q: 1.8, gain: 0.5 }); for (const f of [1870, 2490, 3130]) tone(j(f, 0.03), 0.02, 0.16, 'triangle', 0.06); drum(0.02, 0.5, 100); });
export const plunge = () => big(() => { tone(320, 0, 0.22, 'sine', 0.36, 90); hit({ at: 0.1, dur: 0.5, freq: 1500, to: 500, q: 0.6, gain: 0.5, attack: 0.05 }); });
export const yum = () => small(() => { tone(660, 0, 0.09, 'triangle', 0.22, 880); tone(988, 0.08, 0.16, 'triangle', 0.2); });
export const pack = () => small(() => { for (let i = 0; i < 3; i++) hit({ at: i * 0.06, dur: 0.05, freq: j(1100, 0.2), q: 0.8, gain: 0.42 }); });
export const hurl = () => small(() => { whoosh(0, 0.24, 1.1); });
export const poof = () => big(() => { hit({ dur: 0.16, freq: 1500, to: 480, q: 0.5, gain: 0.6 }); tone(190, 0, 0.12, 'sine', 0.36, 90); });
export const thud = () => small(() => { tone(260, 0, 0.12, 'triangle', 0.34, 170); hit({ dur: 0.05, freq: 900, q: 1, gain: 0.5 }); });
export const incoming = () => big(() => { [880, 698, 880, 698].forEach((f, i) => tone(f, i * 0.09, 0.08, 'square', 0.09)); whoosh(0.1, 0.4, 0.8, false); });

// ── 택배 블록 대결 ──
export const nudge = () => small(() => { hit({ dur: 0.022, freq: j(1500, 0.1), q: 1.6, gain: 0.3 }); tone(j(300), 0, 0.03, 'sine', 0.12, 260); });
export const turnBox = () => small(() => { hit({ dur: 0.05, freq: j(1900, 0.1), to: 2700, q: 1.2, gain: 0.34, attack: 0.015 }); tone(j(430, 0.03), 0, 0.05, 'triangle', 0.13, 540); });
/** 종이 상자가 놓이는 소리. 쿵 내리면 더 묵직하게 */
export const putBox = (hard: boolean) => small(() => { tone(j(hard ? 190 : 235), 0, 0.08, 'sine', hard ? 0.36 : 0.24, 105); hit({ dur: hard ? 0.075 : 0.045, freq: j(hard ? 640 : 880, 0.12), q: 0.8, gain: hard ? 0.55 : 0.38 }); });
/** 발송! 테이프 찍 → 경적 빵빵 → 이어질수록 높은 음 */
export const shipOut = (n: number, combo: number) => big(() => {
  hit({ dur: 0.13, freq: 2600, to: 4200, q: 1.4, gain: 0.34, attack: 0.03 });
  for (const at of n > 1 ? [0.1, 0.24] : [0.1]) { tone(415, at, 0.1, 'square', 0.07); tone(523, at, 0.1, 'square', 0.07); }
  for (let i = 0; i < Math.min(4, n); i++) bell(note(523, Math.min(9, combo - 1) + i * 2), 0.12 + i * 0.07, 0.3, 0.75);
});
/** 반품이 올라온다: 드르륵 + 도장 쾅 */
export const comeBack = (n: number) => big(() => { for (let i = 0; i < Math.min(4, n); i++) { tone(150 - i * 8, i * 0.06, 0.1, 'triangle', 0.3, 95); hit({ at: i * 0.06, dur: 0.05, freq: j(520, 0.15), q: 0.8, gain: 0.5 }); } hit({ at: 0.24, dur: 0.05, freq: 1200, q: 0.7, gain: 0.6 }); });
/** 반품을 막았다 */
export const blocked = () => small(() => { tone(740, 0, 0.08, 'triangle', 0.2, 1110); tone(1110, 0.07, 0.13, 'sine', 0.16); });
/** 대목 시작: 종 댕댕댕 */
export const rushBell = () => big(() => { for (let i = 0; i < 3; i++) { bell(988, i * 0.16, 0.3, 0.9); bell(1319, i * 0.16 + 0.08, 0.26, 0.7); } drum(0, 0.6, 120); drum(0.32, 0.6, 140); });
/** 와르르 → 빗자루 */
export const spillOver = () => big(() => { for (let i = 0; i < 6; i++) hit({ at: i * 0.05, dur: 0.07, freq: j(700, 0.35), q: 0.9, gain: 0.45 }); drum(0.05, 0.7, 95); for (const at of [0.5, 0.72]) hit({ at, dur: 0.16, freq: 2400, to: 3600, q: 0.9, gain: 0.3, attack: 0.08 }); });

// ── 눈치 · 폭탄 ──
export const pressed = (n: number, clash: boolean) => (clash ? big(() => { drum(0, 0.9, 140); tone(233, 0, 0.32, 'sawtooth', 0.13, 165); tone(247, 0, 0.32, 'sawtooth', 0.13, 175); }) : small(() => { const f = note(440, n); tone(f, 0, 0.13, 'triangle', 0.26, f * 1.25); }));
export const fuse = () => small(() => { hit({ dur: 0.09, freq: j(4600, 0.2), q: 1.6, gain: 0.26 }); tone(1480, 0, 0.03, 'square', 0.07); });
export const toss = () => small(() => { whoosh(0, 0.2, 1.1); tone(330, 0.04, 0.16, 'sine', 0.2, 620); });

// ── 물풍선 포격 대결 ──
/** 고무줄이 늘어나는 끼익. 세게 당길수록 높다 */
export const stretch = (p: number) => small(() => { const f = 190 + 260 * p; tone(j(f, 0.03), 0, 0.045, 'triangle', 0.17, f * 1.12); hit({ dur: 0.02, freq: 900 + 900 * p, q: 2.4, gain: 0.24 }); });
/** 퉁! 하고 놓는 소리 */
export const twang = () => big(() => { tone(330, 0, 0.17, 'triangle', 0.3, 120); tone(660, 0, 0.07, 'square', 0.05, 240); whoosh(0.02, 0.3, 0.85); });
/** 철퍼덕. 클수록 낮고 길다 */
export const splat = (r: number) => big(() => { const k = Math.min(1, r / 14); hit({ dur: 0.07, freq: 1900, q: 0.6, gain: 0.5 }); hit({ at: 0.02, dur: 0.26 + 0.28 * k, freq: 2300 - 700 * k, to: 520, q: 0.55, gain: 0.46, attack: 0.02 }); tone(170 - 50 * k, 0, 0.16 + 0.1 * k, 'sine', 0.34, 62); for (let i = 0; i < 4; i++) tone(j(980 + i * 170, 0.12), 0.14 + i * 0.05, 0.045, 'sine', 0.07, 620); });
/** 공중에서 둘이 부딪혀 펑 */
export const popAir = () => big(() => { hit({ dur: 0.045, freq: 2700, q: 0.6, gain: 0.7 }); tone(880, 0, 0.09, 'triangle', 0.18, 1560); hit({ at: 0.05, dur: 0.34, freq: 4200, to: 1900, q: 0.5, gain: 0.26, attack: 0.03 }); });
export const brolly = () => small(() => { whoosh(0, 0.24, 0.8); [523, 659, 784].forEach((f, i) => tone(f, 0.05 + i * 0.06, 0.12, 'sine', 0.13)); });
export const drizzle = () => small(() => { hit({ dur: 0.42, freq: 4800, to: 3600, q: 0.5, gain: 0.24, attack: 0.08 }); for (let i = 0; i < 5; i++) tone(j(1500, 0.25), i * 0.07, 0.03, 'sine', 0.07, 900); });
/** 꼬르륵: 물이 차오른다 · 물에 잠겼다 */
export const glug = () => big(() => { for (let i = 0; i < 5; i++) tone(j(210 + i * 34, 0.06), i * 0.1, 0.1, 'sine', 0.3, 390 + i * 46); hit({ dur: 0.6, freq: 700, to: 1500, q: 0.6, gain: 0.26, attack: 0.2 }); });

// ── 종이비행기 대작전 ──
/** 톡톡톡: 1초에 여덟 번이라 아주 짧고 작게 */
export const pew = () => small(() => { tone(j(1080, 0.03), 0, 0.03, 'triangle', 0.075, 620); });
/** 종이 찢어지는 소리. 이어질수록 음이 올라간다 */
export const rip = (n: number, large: boolean) => (large ? big : small)(() => { hit({ dur: large ? 0.34 : 0.09, freq: j(2900, 0.15), to: large ? 900 : 4300, q: 0.9, gain: large ? 0.6 : 0.4 }); const f = note(440, n % 12); tone(f, 0.01, 0.09, 'triangle', 0.2, f * 1.2); if (large) { drum(0, 0.7, 110); bell(f * 2, 0.1, 0.3, 0.8); } });
/** 폭죽: 슈웅 펑 타다닥 */
export const firework = () => big(() => { drum(0, 0.9, 120); hit({ dur: 0.4, freq: 1700, to: 420, q: 0.5, gain: 0.55 }); for (let i = 0; i < 9; i++) hit({ at: 0.12 + i * 0.045, dur: 0.03, freq: j(4200, 0.3), q: 1.6, gain: 0.34 }); [1047, 1319, 1568].forEach((f, i) => bell(f, 0.1 + i * 0.07, 0.3, 0.7)); });
/** 용이 으르렁 */
export const roar = () => big(() => { tone(130, 0, 0.5, 'sawtooth', 0.15, 72); tone(196, 0, 0.45, 'sawtooth', 0.1, 110); hit({ dur: 0.5, freq: 700, to: 260, q: 0.7, gain: 0.5, attack: 0.08 }); });

// ── 조각보 맞추기 ──
/** 천이 착 붙고 실이 두 땀 */
export const stitch = (n: number) => small(() => { tone(j(250), 0, 0.07, 'sine', 0.34, 170); hit({ dur: 0.04, freq: j(1300), q: 1, gain: 0.45 }); const f = note(523, n); tone(f, 0.05, 0.1, 'triangle', 0.19); tone(f * 1.5, 0.11, 0.12, 'triangle', 0.13); });
/** 한 장 완성: 천을 탁 펼치고 가야금처럼 또르르 */
export const quiltDone = () => big(() => { whoosh(0, 0.3, 1); [523, 587, 698, 784, 880, 1047, 1175].forEach((f, i) => { tone(f, 0.08 + i * 0.055, 0.3, 'triangle', 0.17); bell(f * 2, 0.08 + i * 0.055, 0.22, 0.3); }); });
export const unfold = () => small(() => { whoosh(0, 0.2, 0.9); });

// ── 열 만들기 종 · 그림 맞히기 ──
/** 탁자 위 종을 땡! 길게 남는 쇳소리 */
export const ding = () => big(() => { hit({ dur: 0.025, freq: 3600, q: 1.2, gain: 0.5 }); for (const [f, d, g] of [[1568, 0.9, 1], [2093, 0.6, 0.5], [3950, 0.35, 0.35]] as const) { tone(f, 0, d, 'sine', 0.19 * g); tone(f * 1.004, 0, d * 0.8, 'sine', 0.07 * g); } });
/** 카드를 탁 뒤집는다. 2초마다 나니까 작게 */
export const card = () => small(() => { hit({ dur: 0.035, freq: j(2300, 0.12), to: 3400, q: 1.1, gain: 0.3, attack: 0.008 }); hit({ at: 0.045, dur: 0.03, freq: j(820, 0.1), q: 0.9, gain: 0.4 }); });
/** 누가 먼저였을까: 두구두구 */
export const roll = () => small(() => { for (let i = 0; i < 7; i++) hit({ at: i * 0.055, dur: 0.04, freq: j(300, 0.08), q: 1.1, gain: 0.34 + i * 0.03 }); });
/** 남이 정답을 맞혔다 */
export const gotIt = () => small(() => { tone(784, 0, 0.09, 'triangle', 0.2); tone(1175, 0.07, 0.16, 'triangle', 0.18); });

// ── 알까기 · 미니 골프 ──
/** 바둑알끼리 딱! 셀수록 크고 높다 */
export const clack = (v: number) => small(() => { const k = Math.min(1, v / 90); hit({ dur: 0.018 + 0.02 * k, freq: j(3300 + 900 * k, 0.08), q: 1.5, gain: 0.35 + 0.4 * k }); tone(j(1750 + 500 * k, 0.05), 0, 0.045, 'triangle', 0.08 + 0.13 * k, 1100); tone(j(420), 0, 0.05, 'sine', 0.12 + 0.12 * k, 260); });
/** 손톱으로 튕긴다 */
export const flickOff = () => big(() => { hit({ dur: 0.03, freq: 2400, q: 1, gain: 0.7 }); tone(520, 0, 0.07, 'triangle', 0.22, 240); whoosh(0.02, 0.22, 0.6); });
/** 판에서 떨어져 바닥에 또르르 */
export const tumble = () => small(() => { for (let i = 0; i < 4; i++) { hit({ at: 0.12 + i * (0.1 - i * 0.014), dur: 0.03, freq: j(1500, 0.15), q: 1.3, gain: 0.5 - i * 0.1 }); tone(j(330), 0.12 + i * (0.1 - i * 0.014), 0.05, 'sine', 0.22 - i * 0.045, 200); } });
/** 판 가장자리가 깎여 나간다 */
export const chop = () => big(() => { drum(0, 0.7, 110); for (let i = 0; i < 5; i++) hit({ at: 0.03 + i * 0.05, dur: 0.05, freq: j(900, 0.3), q: 0.9, gain: 0.45 }); });
/** 훈수꾼이 판을 톡톡 */
export const knock = () => small(() => { for (const at of [0, 0.11]) { tone(210, at, 0.07, 'sine', 0.4, 130); hit({ at, dur: 0.03, freq: 700, q: 0.9, gain: 0.55 }); } });
/** 공을 톡 친다 */
export const putt = (p: number) => small(() => { hit({ dur: 0.022, freq: 1900 + 900 * p, q: 1.2, gain: 0.45 + 0.35 * p }); tone(j(620), 0, 0.05, 'triangle', 0.2, 380); });
export const cushion = (v: number) => small(() => { const k = Math.min(1, v / 90); tone(j(240), 0, 0.07, 'sine', 0.16 + 0.2 * k, 160); hit({ dur: 0.03, freq: j(1100, 0.1), q: 1, gain: 0.25 + 0.3 * k }); });
export const boing = () => small(() => { tone(j(330, 0.08), 0, 0.17, 'triangle', 0.28, 820); tone(660, 0.02, 0.1, 'sine', 0.1, 1200); });
export const sandy = () => small(() => { hit({ dur: 0.2, freq: 3000, to: 1500, q: 0.6, gain: 0.32, attack: 0.04 }); });
/** 구멍에 달그락 쏙 */
export const cupIn = () => big(() => { for (let i = 0; i < 3; i++) hit({ at: i * 0.05, dur: 0.025, freq: 1500 - i * 260, q: 1.4, gain: 0.6 }); tone(300, 0.1, 0.12, 'sine', 0.36, 170); [659, 880, 1319].forEach((f, i) => bell(f, 0.2 + i * 0.07, 0.34, 0.9)); });
