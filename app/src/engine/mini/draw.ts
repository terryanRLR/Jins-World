// 🖍️ 그림 맞히기의 셈: 돌아가며 한 사람이 그리고 나머지가 낱말을 맞힌다.
// 낱말은 심판만 알고(PicX), 그리는 사람과 이미 맞힌 사람에게만 따로 보낸다. 나머지 폰에는 글자 수와 힌트만 간다.
// NPC 도 같다: 그릴 때는 아는 그림(doodles.ts)을 천천히 그리고, 맞힐 때는 모두에게 보이는 선만 보고 비슷한 것을 말한다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { DRAW_WORDS, readWord } from '../../data/drawWords';
import { DOODLE_NAMES, doodleLines, drawnUpTo, lookLike } from './doodles';
import { inkPoints, lineText } from './ink';
import type { Pick } from './pick';

/** 낱말 셋 중에 고르는 시간 · 정답을 보여 주는 시간 */
export const CHOOSE_MS = 8_000;
export const REVEAL_MS = 4_500;
/** 사람이 다 맞힌 뒤 NPC 를 기다려 주는 시간 */
export const WRAP_MS = 3_000;
export const GUESS_MAX = 12;
/** 혼자(나머지 NPC)거나 둘이면 이만큼 채워서 그린다 */
export const MIN_TURNS = 4;
/** 틀린 답을 이만큼만 남긴다 */
const SAID = 10;

export interface Said { n: number; seat: string; text: string }
export interface Pic {
  step: 'pick' | 'draw' | 'show';
  /** 몇 번째 그림 (1부터) · 그리는 순서 */
  turn: number;
  order: string[];
  /** 그림 (ink.ts) · 자리를 비워서 NPC 가 대신 그리는 중 */
  ink: string[];
  auto: boolean;
  /** 낱말 모양: 글자마다 ○, 힌트가 나오면 첫소리 ㅅ */
  hint: string;
  /** 맞힌 사람 → 그리기 시작부터 ms */
  got: Record<string, number>;
  /** 틀린 답 (모두에게 보인다) */
  said: Said[];
  nsaid: number;
  score: Record<string, number>;
  /** show 때만: 이번 그림의 낱말과 점수 */
  word: string;
  gain: Record<string, number>;
}
/** 심판만 아는 것 */
export interface PicX {
  /** 고를 낱말 셋 · 고른 낱말 (다른 이름은 | 뒤에) */
  words: string[];
  word: string;
  used: string[];
  /** NPC 가 그릴 선 · 그리기 시작한 때 */
  plan: string[];
  from: number;
  /** 마지막으로 그림을 내보낸 때 */
  inkAt: number;
  /** NPC 가 다음에 말할 때 */
  say: Record<string, number>;
  /** 사람이 다 맞혀서 곧 끝나는 때 (0 이면 아직) */
  wrap: number;
  /** 거의 맞은 사람에게만 알려 줄 것 */
  near: Record<string, string>;
}
export const EMPTY_PIC: Pic = { step: 'pick', turn: 0, order: [], ink: [], auto: false, hint: '', got: {}, said: [], nsaid: 0, score: {}, word: '', gain: {} };
export const EMPTY_PICX: PicX = { words: [], word: '', used: [], plan: [], from: 0, inkAt: 0, say: {}, wrap: 0, near: {} };
export const fixPic = (b: Partial<Pic> | null | undefined): Pic => ({ ...EMPTY_PIC, ...(b ?? {}), order: b?.order ?? [], ink: Object.values(b?.ink ?? []), got: b?.got ?? {}, said: Object.values(b?.said ?? []), score: b?.score ?? {}, gain: b?.gain ?? {} });
export const fixPicX = (b: Partial<PicX> | null | undefined): PicX => ({ ...EMPTY_PICX, ...(b ?? {}), words: b?.words ?? [], used: b?.used ?? [], plan: b?.plan ?? [], say: b?.say ?? {}, near: b?.near ?? {} });

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
/** 한 그림 그리는 시간. 사람이 많으면 조금 줄여서 전체가 늘어지지 않게 */
export const drawMs = (lv: MiniLevel, turns: number) => Math.round((by(lv, 70_000, 60_000, 55_000) * (turns <= 5 ? 1 : Math.max(0.7, 1 - (turns - 5) * 0.1))) / 1000) * 1000;

/** 그리는 순서: 사람은 모두 한 번씩. 넷이 안 되면 NPC 를 끼우거나 한 바퀴 더 (혼자면 NPC 와 번갈아) */
export function orderOf(humans: string[], npcs: string[], p: Pick): string[] {
  const H = p.shuffle(humans); const N = p.shuffle(npcs);
  if (H.length === 0) return N.slice(0, MIN_TURNS);
  if (H.length === 1) return N.length ? [N[0], H[0], N[1 % N.length], H[0]] : H;
  if (H.length >= 3) { const list = [...H]; for (const x of N) if (list.length < MIN_TURNS) list.push(x); return list; }
  if (!N.length) return [...H, ...H];
  return [H[0], N[0], H[1], ...(N[1] ? [N[1]] : [])];
}

// ═══ 낱말 ═══
/** 고를 낱말 셋. drawable 이면 NPC 가 아는 낱말에서만 (NPC 가 그리거나, 맞힐 사람이 NPC 뿐일 때) */
export function wordsFor(lv: MiniLevel, drawable: boolean, used: string[], p: Pick): string[] {
  const all = [...DRAW_WORDS.easy, ...DRAW_WORDS.normal, ...DRAW_WORDS.hard]; const list = drawable ? DOODLE_NAMES.map((n) => all.find((w) => readWord(w).name === n) ?? n) : lv === 'easy' ? DRAW_WORDS.easy : lv === 'normal' ? [...DRAW_WORDS.normal, ...p.shuffle(DRAW_WORDS.easy).slice(0, 20)] : [...DRAW_WORDS.hard, ...p.shuffle(DRAW_WORDS.normal).slice(0, 25)];
  const fresh = list.filter((w) => !used.includes(readWord(w).name)); return p.shuffle(fresh.length >= 3 ? fresh : list).slice(0, 3);
}
/** 답을 견줄 때: 띄어쓰기 · 문장 부호 · 대소문자는 안 본다. 아이폰이 자모를 풀어 보내도 같게 */
export const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\s.,!?~'"·\-_]/g, '');
export const isRight = (word: string, text: string) => word.split('|').some((w) => plain(w) === plain(text));
/** 한 글자만 다르면 「아까워요」 (세 글자부터) */
export function isNear(word: string, text: string): boolean {
  const b = [...plain(text)]; return word.split('|').some((w) => { const a = [...plain(w)]; return a.length >= 3 && a.length === b.length && a.filter((c, i) => c !== b[i]).length === 1; });
}
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
const cho = (c: string) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; };
/** 지금 보여 줄 낱말 모양. frac = 지난 시간 (0 ~ 1). 쉬움은 첫소리 하나로 시작해 반쯤에 모두, 보통은 뒤에 하나, 어려움은 글자 수만 */
export function hintOf(word: string, lv: MiniLevel, frac: number): string {
  const c = [...readWord(word).name]; const open = lv === 'easy' ? (frac >= 0.5 ? c.length : 1) : lv === 'normal' ? (frac >= 0.6 ? 1 : 0) : 0;
  return c.map((x, i) => (x === ' ' ? ' ' : i < open ? cho(x) : '○')).join('');
}

// ═══ 점수 ═══ 맞힌 사람은 빠를수록 (10 ~ 20, 가장 먼저 +3), 그린 사람은 모두가 얻은 것의 평균에 0.7
export function gains(got: Record<string, number>, guessers: string[], drawer: string, ms: number): Record<string, number> {
  const out: Record<string, number> = {}; const first = Math.min(Infinity, ...Object.values(got)); let sum = 0;
  for (const x of guessers) if (got[x] !== undefined) { const v = 10 + Math.round(10 * Math.max(0, 1 - got[x] / ms)); sum += v; out[x] = v + (got[x] === first && guessers.length > 1 ? 3 : 0); }
  if (sum > 0) out[drawer] = Math.round((0.7 * sum) / guessers.length); return out;
}

// ═══ NPC ═══
/** 그림을 다 그리는 데 걸리는 몫 */
export const NPC_DRAW = 0.62;
export const npcPlan = (word: string, p: Pick): string[] => doodleLines(readWord(word).name, p).map(lineText);
export const canDoodle = (word: string) => DOODLE_NAMES.includes(readWord(word).name);
export const planAt = (plan: string[], frac: number) => drawnUpTo(plan, frac / NPC_DRAW);
/** 다음에 말할 때까지 */
const SAY: Record<NpcLevel, [number, number, number, number]> = { easy: [13_000, 19_000, 8_000, 13_000], normal: [10_000, 15_000, 6_500, 10_500], hard: [8_000, 12_000, 5_000, 8_500] };
export const npcSayMs = (n: NpcLevel, first: boolean, p: Pick) => (first ? p.int(SAY[n][0], SAY[n][1]) : p.int(SAY[n][2], SAY[n][3]));
/** 그림을 보고 떠오른 낱말. 글자 수와 첫소리 힌트에 맞는 것 가운데 비슷한 순서로, 이미 나온 답은 빼고. 서투를수록 엉뚱한 것을 말한다 */
export function npcGuess(pic: Pic, n: NpcLevel, p: Pick): string | null {
  const h = [...pic.hint]; if (inkPoints(pic.ink).reduce((s, l) => s + l.pts.length, 0) < 6) return null;
  const said = pic.said.map((s) => plain(s.text)); const list = DOODLE_NAMES.filter((w) => { const c = [...w]; return c.length === h.length && c.every((x, i) => h[i] === '○' || h[i] === cho(x)) && !said.includes(plain(w)); });
  const best = lookLike(pic.ink, list).slice(0, { easy: 9, normal: 5, hard: 3 }[n]); if (!best.length) return null;
  // 앞에 있는 것(더 비슷한 것)을 더 자주
  return best[Math.min(best.length - 1, Math.floor(p.num(0, 1) ** ({ easy: 1.1, normal: 1.5, hard: 1.9 }[n]) * best.length))];
}
/** 틀린 답 속에 정답이 들어 있으면(「빨간 사과」) 그 부분은 가린다: 모두에게 보이니까 */
export function masked(word: string, text: string): string {
  let out = text; for (const w of word.split('|')) if (w.length >= 2) out = out.split(w).join('○'.repeat(w.length)); return plain(out) !== '' && word.split('|').some((w) => w.length >= 2 && plain(out).includes(plain(w))) ? '○○○' : out;
}
export const addSaid = (pic: Pic, seat: string, text: string): Pic => ({ ...pic, nsaid: pic.nsaid + 1, said: [...pic.said, { n: pic.nsaid + 1, seat, text }].slice(-SAID) });
