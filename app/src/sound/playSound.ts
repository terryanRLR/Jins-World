// 게임 중 효과음 (오빠 요청 2026-12-22): 주사위 · 컵 · 카드 · 칩 · 외침 · 두구두구. 모두 코드로 만든 소리라 파일이 없다.
// 크기 차례: 가벼운 동작 < 눈에 띄는 일 < 외침 < 잭팟 (시험 playSound.test.ts 가 진짜로 그려서 잰다).
// 같은 소리가 되풀이돼도 귀에 거슬리지 않게 낼 때마다 높이 · 틈을 조금씩 바꾼다.
import { BOUNCES, ROLL_MS, type Cue, type Moment, type ShoutKind } from '../engine/moments';
import { hit, playGroup, tone } from './sfx';

const r = () => Math.random(); // 바로 담아 두면 시험에서 씨앗을 못 정한다
/** ±k 만큼 흔들기 */
const j = (v: number, k = 0.06) => v * (1 + (r() * 2 - 1) * k);

// ═══ 재료 ═══

/** 주사위가 나무 판에 톡 */
function tock(at: number, g: number) {
  hit({ at, dur: 0.035, freq: j(3100, 0.18), q: 1.6, gain: 1.1 * g });
  tone(j(430, 0.12), at, 0.06, 'triangle', 0.34 * g, 230);
  hit({ at: at + 0.001, dur: 0.05, freq: j(900, 0.15), q: 2, gain: 0.8 * g });
}
/** 컵 속에서 달그락 */
function rattle(at: number, g: number) {
  hit({ at, dur: 0.03, freq: j(2300, 0.25), q: 3.5, gain: 1.2 * g });
  tone(j(760, 0.25), at, 0.04, 'triangle', 0.2 * g, 520);
}
/** 종이 카드가 스윽 */
function slide(at: number, g: number) {
  hit({ at, dur: j(0.11, 0.2), freq: j(1900, 0.15), to: j(5200, 0.12), q: 0.9, gain: 0.55 * g, attack: 0.03 });
}
/** 카드를 탁 */
function slap(at: number, g: number) {
  hit({ at, dur: 0.045, freq: j(1500, 0.12), q: 0.7, gain: 0.95 * g });
  tone(j(185, 0.08), at, 0.075, 'sine', 0.34 * g, 92);
}
/** 배틀칩 둘이 짤깍 */
function clack(at: number, g: number) {
  const f = j(3000, 0.16);
  hit({ at, dur: 0.018, freq: f * 1.4, q: 1.4, gain: 0.7 * g });
  tone(f, at, 0.07, 'triangle', 0.2 * g);
  tone(f * 1.53, at + 0.003, 0.06, 'sine', 0.14 * g);
}
/** 손마디로 나무 상을 똑 */
function knuckle(at: number, g: number) {
  tone(j(235, 0.05), at, 0.075, 'sine', 0.42 * g, 150);
  hit({ at, dur: 0.03, freq: j(1100, 0.1), q: 1.2, gain: 0.75 * g });
}
/** 북 */
function drum(at: number, g: number, f = 120) {
  tone(f, at, 0.34, 'sine', 0.46 * g, f * 0.42);
  hit({ at, dur: 0.07, freq: 900, q: 0.6, gain: 0.52 * g, attack: 0.006 });
}
const bell = (f: number, at: number, d: number, g: number) => { tone(f, at, d, 'sine', 0.2 * g); tone(f * 2.76, at, d * 0.5, 'sine', 0.06 * g); tone(f * 5.4, at, d * 0.2, 'sine', 0.03 * g); };
const brass = (fs: number[], at: number, d: number, g: number, to?: number) => fs.forEach((f) => { tone(f, at, d, 'sawtooth', 0.07 * g, to ? f * to : undefined); tone(f * 1.006, at, d, 'triangle', 0.1 * g, to ? f * to : undefined); });
const whoosh = (at: number, d: number, g: number, up = true) => hit({ at, dur: d, freq: up ? 500 : 3800, to: up ? 4200 : 420, q: 1.1, gain: 0.42 * g, attack: d * 0.6 });


// ═══ 순간마다 ═══

const CUES: Record<Exclude<Cue, 'shout'>, (m: Partial<Moment>) => void> = {
  // 카드 뭉치 둘을 촤르륵 섞고 톡 모은다
  shuffle: (m) => {
    const k = m.loud === 1 ? 12 : 24; const len = m.loud === 1 ? 0.22 : 0.4;
    for (let i = 0; i < k; i++) hit({ at: len * (i / k) ** 0.85, dur: 0.02, freq: j(2600 + 1600 * (i / k), 0.1), q: 1.4, gain: 0.5 + 0.25 * Math.sin((Math.PI * i) / k) });
    if (m.loud !== 1) { slide(len + 0.03, 0.8); slap(len + 0.14, 0.5); }
  },
  deal: (m) => { const k = Math.min(14, (m.seats?.length ?? 2) * Math.min(3, m.n ?? 1)); for (let i = 0; i < k; i++) slide(i * 0.052, 0.75); },
  draw: (m) => { const k = Math.min(8, m.n ?? 1); for (let i = 0; i < k; i++) slide(i * 0.075, 1); if (k > 2) tone(330, 0.05, k * 0.075 + 0.1, 'triangle', 0.07, 150); },
  place: (m) => { const k = m.cards?.length ?? m.n ?? 1; slide(0, 0.5); for (let i = 0; i < Math.min(4, k); i++) slap(0.17 + i * 0.05, i === 0 ? 1 : 0.7); },
  flip: (m) => { const k = Math.min(5, m.n && !m.to?.startsWith('#') ? m.n : 1); const up = m.to?.startsWith('#') ? 1 + (m.n ?? 0) * 0.05 : 1; for (let i = 0; i < k; i++) { hit({ at: i * 0.07, dur: 0.05, freq: 2600 * up, to: 5200 * up, q: 1.2, gain: 0.8, attack: 0.02 }); slap(0.09 + i * 0.07, 0.75); } },
  fold: () => { whoosh(0, 0.2, 0.5, false); slide(0.05, 0.5); },
  pair: (m) => { const k = Math.min(5, m.cards?.length ?? 2); for (let i = 0; i < k; i++) slap(0.06 + i * 0.06, 0.75); bell(1175, 0.12 + k * 0.05, 0.3, 0.6); bell(1568, 0.2 + k * 0.05, 0.34, 0.6); },
  sweep: () => { whoosh(0, 0.26, 0.55); for (let i = 0; i < 4; i++) slide(0.04 + i * 0.05, 0.6); },
  aim: () => tone(j(1250), 0, 0.03, 'sine', 0.12),
  chips: (m) => { const k = Math.min(7, 1 + (m.n ?? 1)); for (let i = 0; i < k; i++) clack(0.2 + i * j(0.042, 0.3), 1); },
  // 한 무더기를 밀어 넣는다
  push: (m) => { hit({ dur: 0.24, freq: 900, to: 1700, q: 0.8, gain: 0.22, attack: 0.1 }); const k = Math.min(16, 5 + (m.n ?? 4)); for (let i = 0; i < k; i++) clack(0.14 + 0.38 * (i / k) + r() * 0.02, 1.15); knuckle(0.2, 0.6); },
  knock: () => { knuckle(0, 1); knuckle(0.12, 0.85); },
  coin: () => { clack(0, 1.1); bell(1568, 0.05, 0.22, 0.55); },
  roll: (m) => { const k = Math.max(1, Math.min(6, (m.dice?.length ?? 2) - (m.held?.filter(Boolean).length ?? 0))); BOUNCES.forEach((b, i) => { for (let d = 0; d < k; d++) tock(Math.max(0, (b * ROLL_MS) / 1000 - 0.02 + (r() - 0.5) * 0.05 + d * 0.012), (1 - i * 0.2) * (k > 3 ? 0.56 : 0.76)); }); },
  // 컵을 쥐고 달그락달그락
  shake: () => { for (let i = 0; i < 17; i++) rattle(i * 0.045 + r() * 0.02, 0.55 + 0.45 * Math.abs(Math.sin(i * 0.8))); drum(0.84, 0.6, 170); hit({ at: 0.84, dur: 0.05, freq: 1300, q: 1, gain: 0.4 }); },
  // 부를수록 높아지는 두 음
  bid: (m) => { const f = 330 * 2 ** (Math.min(12, m.n ?? 0) / 12); knuckle(0, 0.6); tone(f, 0.02, 0.12, 'triangle', 0.14); tone(f * 1.5, 0.1, 0.16, 'triangle', 0.13); },
  open: (m) => { const f = 260 * 2 ** (Math.min(9, m.n ?? 0) / 12); tone(f, 0, 0.13, 'sine', 0.36, f * 2.1); hit({ dur: 0.05, freq: 1000, to: 2400, q: 2, gain: 0.4 }); for (let i = 0; i < 3; i++) rattle(0.09 + i * 0.035, 0.6); },
  spin: () => { for (let i = 0; i < 11; i++) tone(j(1500, 0.02), 0.6 * (i / 11) ** 1.7, 0.03, 'square', 0.09); bell(1319, 0.64, 0.24, 0.6); },
  // 윷가락 넷: 휙 던져서 멍석에 따다닥
  sticks: () => { whoosh(0, 0.3, 0.55); for (let i = 0; i < 4; i++) for (const [t, g] of [[0.76, 1], [0.86, 0.5], [0.93, 0.28]]) { const at = t + i * 0.03 + r() * 0.012; tone(j(880 + i * 120, 0.08), at, 0.07, 'triangle', 0.34 * g, 520); hit({ at, dur: 0.03, freq: j(2300, 0.15), q: 1.8, gain: 0.95 * g }); } },
  // 말이 한 칸씩 톡톡
  hop: (m) => { for (let i = 0; i < Math.min(6, m.n ?? 1); i++) { const at = (i + 0.85) * 0.19; tone(420 * 2 ** ((i * 2) / 12), at, 0.08, 'triangle', 0.26, 300 * 2 ** ((i * 2) / 12)); hit({ at, dur: 0.025, freq: j(1500, 0.1), q: 1.4, gain: 0.55 }); } },
  // 챙! 하고 날아가는 공격
  strike: (m) => { whoosh(0, 0.13, 0.9); for (const f of [2100, 3170, 4430]) tone(j(f, 0.02), 0.12, 0.26, 'triangle', 0.08); hit({ at: 0.12, dur: 0.09, freq: 2600, q: 0.8, gain: 0.6 }); drum(0.13, Math.min(1, 0.6 + (m.n ?? 2) * 0.05), 150); },
  block: () => { drum(0, 0.7, 210); for (const f of [880, 1320, 1990]) tone(f, 0.01, 0.4, 'sine', 0.1); hit({ dur: 0.05, freq: 1800, q: 1, gain: 0.5 }); },
  bust: () => { for (let i = 0; i < 6; i++) hit({ at: i * 0.024, dur: 0.06, freq: j(2100, 0.4), q: 1.5, gain: 0.5 - i * 0.05 }); tone(320, 0.02, 0.42, 'sawtooth', 0.11, 88); drum(0.06, 0.6, 110); },
  out: () => [784, 988, 1175, 1568].forEach((f, i) => bell(f, i * 0.075, 0.26, 0.75)),
  last: () => { tone(740, 0, 0.09, 'square', 0.12); tone(740, 0.13, 0.09, 'square', 0.12); tone(1109, 0.26, 0.24, 'square', 0.13); },
  good: () => { tone(j(660, 0.02), 0, 0.09, 'triangle', 0.16, 880); tone(j(990, 0.02), 0.08, 0.14, 'triangle', 0.15); },
  // 두구두구두구 (점점 크게)
  tension: (m) => { const len = (m.ms ?? 900) / 1000; const k = Math.floor(len / 0.062); for (let i = 0; i < k; i++) { const p = i / k; hit({ at: i * 0.062, dur: 0.05, freq: j(260 + 120 * p, 0.1), q: 1.2, gain: 0.16 + 0.26 * p }); if (i % 2 === 0) tone(j(92, 0.04), i * 0.062, 0.06, 'sine', 0.1 + 0.12 * p, 60); } },
};

const SHOUTS: Record<ShoutKind, () => void> = {
  // 큰북 + 쨍한 징
  kai: () => { whoosh(0, 0.1, 0.8); drum(0.08, 1, 130); drum(0.24, 0.8, 100); for (const f of [523, 789, 1245, 1870]) tone(j(f, 0.01), 0.1, 0.85, 'triangle', 0.085, f * 0.97); hit({ at: 0.09, dur: 0.5, freq: 4200, q: 0.5, gain: 0.26 }); },
  pi: () => { drum(0, 0.9, 150); brass([294, 440, 587], 0.06, 0.28, 1.4, 1.5); drum(0.3, 0.9, 150); brass([440, 659, 880], 0.32, 0.42, 1.4); },
  fanpi: () => { [0, 0.12, 0.24].forEach((t, i) => drum(t, 0.7 + i * 0.12, 140 + i * 18)); brass([330, 494], 0.24, 0.18, 1.2); brass([440, 659, 880], 0.44, 0.55, 1.25); },
  // 빠밤!
  onecard: () => { brass([523, 659], 0, 0.11, 1.35); brass([784, 988, 1175], 0.13, 0.55, 1.35); bell(2349, 0.16, 0.5, 0.9); drum(0.13, 0.6, 140); },
  catch: () => { tone(1900, 0, 0.16, 'square', 0.12, 2500); tone(1900, 0.18, 0.3, 'square', 0.12, 2600); hit({ dur: 0.42, freq: 2600, q: 6, gain: 0.2 }); drum(0.2, 0.8, 150); },
  // 히히히 + 쾅
  joker: () => { [880, 784, 932, 831, 988].forEach((f, i) => tone(f, i * 0.07, 0.075, 'square', 0.075, f * 1.12)); drum(0.38, 1, 105); hit({ at: 0.38, dur: 0.45, freq: 900, to: 180, q: 0.5, gain: 0.36, attack: 0.03 }); brass([196, 277], 0.41, 0.55, 1.15, 0.8); },
  // 끼익! 두둥
  liar: () => { hit({ dur: 0.14, freq: 900, to: 3600, q: 4, gain: 0.8, attack: 0.08 }); hit({ at: 0.13, dur: 0.1, freq: 3400, to: 700, q: 4, gain: 0.7, attack: 0.03 }); drum(0.27, 1, 125); brass([233, 277, 392], 0.27, 0.6, 1.15); },
  hula: () => { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, i * 0.045, 0.4, 'triangle', 0.17); tone(f * 2, i * 0.045, 0.2, 'sine', 0.06); }); [523, 659, 784, 1319].forEach((f, i) => tone(f, 0.38 + i * 0.03, 0.6, 'triangle', 0.16)); hit({ at: 0.36, dur: 0.4, freq: 6000, q: 0.6, gain: 0.14 }); drum(0.36, 0.7, 140); },
  thanks: () => { [1047, 1319, 1568, 2093].forEach((f, i) => bell(f, i * 0.07, 0.42, 1.05)); slap(0, 0.9); },
  stop: () => { brass([392, 494, 784], 0, 0.14, 1.6); brass([392, 494, 784], 0.2, 0.46, 1.6); drum(0.012, 0.8, 140); drum(0.212, 0.8, 120); },
  // 뒤집히는 소리: 내려갔다 치솟는다
  rev: () => { tone(900, 0, 0.32, 'sawtooth', 0.09, 130); whoosh(0.05, 0.4, 0.9); drum(0.4, 1, 105); drum(0.55, 0.9, 120); brass([220, 330, 440, 554], 0.44, 0.62, 0.92); hit({ at: 0.41, dur: 0.5, freq: 3600, q: 0.5, gain: 0.2, attack: 0.03 }); },
  blackjack: () => { for (let i = 0; i < 5; i++) clack(i * 0.03, 1.1); [494, 622, 740, 932].forEach((f, i) => tone(f, 0.12 + i * 0.02, 0.55, 'triangle', 0.13)); bell(1865, 0.2, 0.55, 1); bell(2489, 0.32, 0.5, 0.8); drum(0.12, 0.5, 150); },
  bust: () => { for (let i = 0; i < 8; i++) hit({ at: i * 0.03, dur: 0.09, freq: j(1700, 0.4), q: 1.2, gain: 0.62 }); tone(420, 0.05, 0.75, 'sawtooth', 0.12, 58); drum(0.3, 1, 95); },
  // 칩을 몽땅 와르르
  allin: () => { for (let i = 0; i < 20; i++) clack(0.026 * i + r() * 0.012, 1); hit({ dur: 0.5, freq: 600, to: 1500, q: 0.7, gain: 0.28, attack: 0.22 }); drum(0.54, 1, 110); brass([294, 440, 587], 0.56, 0.55, 1.15); },
  yacht: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, i * 0.07, 0.3, 1)); brass([523, 784, 1047], 0.4, 0.6, 1.2); drum(0.4, 0.7, 130); tone(196, 0.4, 0.55, 'sawtooth', 0.05); },
  tie: () => { brass([440, 554, 880], 0, 0.16, 1.5); brass([440, 554, 880], 0.18, 0.18, 1.5); bell(1319, 0.36, 0.5, 1); drum(0, 0.6, 150); drum(0.18, 0.6, 150); },
  // 얼쑤! 장구 가락에 태평소
  yut: () => { drum(0, 0.8, 150); drum(0.14, 0.7, 190); drum(0.24, 0.9, 130); brass([440, 659], 0.24, 0.14, 1.4); brass([587, 880], 0.38, 0.5, 1.4); bell(1760, 0.4, 0.5, 0.8); },
  mo: () => { [0, 0.1, 0.2, 0.3].forEach((t, i) => drum(t, 0.6 + i * 0.1, 130 + i * 22)); brass([440, 659], 0.16, 0.12, 1.4); brass([587, 880], 0.28, 0.12, 1.4); brass([659, 988, 1319], 0.42, 0.62, 1.2); [1760, 2093, 2637].forEach((f, i) => bell(f, 0.44 + i * 0.07, 0.5, 0.8)); },
  // 빙고! 종을 와르르 울리고 빠밤
  go: () => { drum(0, 1, 120); drum(0.16, 1, 150); brass([392, 523, 659], 0.16, 0.16, 1.2); brass([523, 659, 784], 0.36, 0.16, 1.3); },
  bingo: () => { [784, 988, 1175, 1568, 1976].forEach((f, i) => bell(f, i * 0.055, 0.3, 1)); drum(0.3, 0.8, 140); brass([523, 659, 784], 0.3, 0.14, 1.3); brass([659, 784, 1047], 0.48, 0.55, 1.3); bell(2349, 0.5, 0.5, 0.8); },
  boom: () => { drum(0, 0.8, 90); hit({ dur: 0.6, freq: 1200, to: 120, q: 0.4, gain: 0.5, attack: 0.015 }); tone(260, 0.1, 0.55, 'triangle', 0.14, 70); },
};

/** 남이 한 일은 조금 작게. 외침은 누가 해도 같다 */
export const OTHERS = 0.6;
/** 겹쳐 들려도 외침이 앞서게 눌러 두는 크기 */
export const LEVEL: Record<1 | 2 | 3, number> = { 1: 0.55, 2: 0.72, 3: 0.8 };

export function soundOf(m: Moment, mine: boolean): () => void {
  const vol = LEVEL[m.loud] * (m.loud === 3 || mine || !m.seat ? 1 : OTHERS);
  return playGroup(vol, () => (m.cue === 'shout' ? SHOUTS[m.shout!]() : CUES[m.cue](m)), m.at / 1000);
}

/** 버튼을 누르자마자: 손안에서 달그락 (구르는 소리는 결과가 오면) */
export const shakeInHand = () => playGroup(LEVEL[1], () => { for (let i = 0; i < 6; i++) rattle(i * 0.04 + r() * 0.012, 0.8); });
/** 시간이 얼마 안 남음: 똑 · 딱 · 똑 (끝날수록 높게) */
export const tick = (left: number) => playGroup(LEVEL[2], () => { const f = left <= 1 ? 1760 : left % 2 ? 1175 : 1319; tone(f, 0, 0.06, 'square', 0.14); hit({ dur: 0.02, freq: 3200, q: 2, gain: 0.3 }); });

/**
 * 이 폰이 소리를 낼까. 한자리 모드면 한 일마다 폰 한 대에서만: 그 일을 한 사람 폰, NPC 나 모두의 일이면 방장 폰.
 * 따로 있으면 모든 폰이 낸다.
 */
export function hears(m: Pick<Moment, 'seat'>, me: string, together: boolean, isHuman: (seat: string) => boolean, host: string): boolean {
  if (!together) return true;
  return (m.seat && isHuman(m.seat) ? m.seat : host) === me;
}
