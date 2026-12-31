// ⏱❤️ 한 판의 방식 (오빠 요청 2027-01-01): 시간제 게임을 목숨제로도 하고, 1분 · 2분 · 3분 · 5분으로 길게도 한다.
// 대기실 스위치 둘(이기는 법 · 한 판 시간)이 모든 게임에 같이 듣는다. 안 맞는 게임은 원래대로 한다.
// 심판이 판 시작 때 { ms, life } 를 정해 상태(span)에 적고, 폰마다 · NPC 까지 그것만 보고 코스를 만든다 (모두 똑같이).
import type { MiniKind, MiniLevel } from '../miniMath';

/** ms = 이번 판의 길이 (0 이면 게임마다 정해진 원래 길이), life = 목숨제 */
export interface Span { ms: number; life: boolean }
export const PLAIN: Span = { ms: 0, life: false };
export type RunLife = 'time' | 'life';
/** 분. 0 은 게임마다 */
export type RunTime = 0 | 1 | 2 | 3 | 5;
export const RUN_TIMES: RunTime[] = [0, 1, 2, 3, 5];

/** 목숨제가 되는 게임: 「놓쳤다 · 틀렸다」가 뚜렷한 것만 */
export const LIFE_KINDS: MiniKind[] = ['bricks', 'pinball', 'bubble', 'sky', 'meteor', 'stack', 'sling', 'fishing', 'mathrace', 'colors', 'oddcolor', 'flags', 'zoo'];
/** 한 판 시간을 바꿀 수 있는 게임 */
export const TIME_KINDS: MiniKind[] = [...LIFE_KINDS, 'dishes', 'sudoku', 'patch', 'pairs', 'sachun', 'firework', 'rhythm', 'bell'];
/** 목숨제에서 시간을 안 골랐으면 아무리 잘해도 여기까지 */
export const LIFE_CAP_MS = 180_000;
/** 하트 수 */
export const heartsOf = (lv: MiniLevel): number => (lv === 'easy' ? 4 : 3);
/** 목숨제에서 사람이 하나만 남으면 이만큼 뒤에 끝난다 (먼저 끝난 사람이 너무 오래 안 기다리게) */
export const LAST_ONE_MS = 60_000;

export const fixLife = (v: unknown): RunLife => (v === 'life' ? 'life' : 'time');
export const fixTime = (v: unknown): RunTime => (RUN_TIMES.includes(Number(v) as RunTime) ? (Number(v) as RunTime) : 0);
/** 이 게임을 이 스위치로 하면. 동물 톡톡 대결의 목숨제는 가시바람이 끝을 내니 제 길이대로 */
export function spanOf(kind: MiniKind | '', s: { life?: unknown; time?: unknown }): Span {
  if (!kind) return PLAIN; const life = fixLife(s.life) === 'life' && LIFE_KINDS.includes(kind); const min = fixTime(s.time);
  if (life) return { ms: kind === 'zoo' ? 0 : min ? min * 60_000 : LIFE_CAP_MS, life };
  return min && TIME_KINDS.includes(kind) ? { ms: min * 60_000, life } : PLAIN;
}
export const fixSpan = (v: Partial<Span> | null | undefined): Span => { const ms = Math.round(Number(v?.ms) || 0); return { ms: ms > 0 ? Math.min(600_000, ms) : 0, life: !!v?.life }; };
/** 원래 count 개를 base ms 에 만들던 것을 이번 길이만큼 */
export const manyFor = (count: number, base: number, sp: Span): number => (sp.ms > base ? Math.ceil((count * sp.ms) / base) : count);
/** 결과 숫자 뒤에 붙이는 「남은 시간」 (0 ~ 999): 점수가 같으면 먼저 끝낸 사람이 위. 원래 길이에서는 0.1초 단위 */
export const tailOf = (last: number, ms: number): number => Math.max(0, Math.min(999, Math.floor((ms - last) * Math.min(1 / 100, 999 / ms))));
/** 3:05 처럼 */
export const clockText = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** 「3분」, 「90초」 */
export const spanText = (ms: number): string => (ms % 60_000 === 0 ? `${ms / 60_000}분` : `${Math.round(ms / 1000)}초`);

// ═══ 글 ═══
/** 게임마다: 무엇을 하면 하트를 잃나 */
export const LIFE_LOSS: Partial<Record<MiniKind, string>> = {
  bricks: '공을 다 놓치면', pinball: '공을 놓치면', bubble: '방울이 넘쳐서 풍덩 빠지면', sky: '먹물이나 친구들에게 부딪히면', meteor: '운석에 부딪히면', stack: '떡이 하나도 안 겹치면',
  sling: '다 쏘고도 도깨비가 남으면', fishing: '물고기를 놓치면', mathrace: '틀리거나 너무 오래 걸리면', colors: '틀리거나 너무 오래 걸리면', oddcolor: '틀리거나 너무 오래 걸리면', flags: '틀리면', zoo: '밤송이가 가득 차면',
};
/** 긴 시간제에서 달라지는 것 (놓치면 끝나던 게임) */
const LONG_NOTE: Partial<Record<MiniKind, string>> = { meteor: '하트를 다 잃으면 3초 쉬고 다시 날아요.', stack: '무너지면 잠깐 쉬고 새 접시에서 이어 쌓아요.' };
/** 하는 법에 적힌 원래 시간을 이번 판에 맞게 바꾼다 */
export function retime(text: string, sp: Span): string {
  if (!sp.ms) return text;
  // 「마지막 15초」는 이번 판에도 15초다: 잠깐 치워 두었다가 도로 놓는다. 긴 판에서는 「마지막에 두 배」가 1분마다 한 번씩 더 온다
  const last: string[] = []; let s = text.replace(/마지막 (?:10|15)초/g, (m) => { last.push(sp.ms > 90_000 ? `1분마다 한 번, 그리고 ${m}` : m); return '\u0001'; }); const T = '(?:20|25|50|60|80|90|100)초';
  if (!sp.life) s = s.replace(new RegExp(T, 'g'), spanText(sp.ms)).replace('1분쯤 점수', `${spanText(sp.ms)}쯤 점수`);
  else s = s.replace(new RegExp(`${T} 동안 몇 개\\?`, 'g'), '몇 개나 찾을까요?').replace(new RegExp(`${T} 동안 ?`, 'g'), '').replace(new RegExp(`${T} 점수 내기`, 'g'), '점수 내기').replace(/맞히면 \+1, 틀리면 −1\./g, '맞히면 +1.').replace(/ ?공을 놓치면 잠깐 쉬어요\./, '');
  return s.replace(/\u0001/g, () => last.shift() ?? '');
}
/** 소개할 때 붙는 이름표: 목숨제인지, 몇 분인지. 스위치가 기본이면 없다 */
export function spanTag(kind: MiniKind | '', lv: MiniLevel, s: { life?: unknown; time?: unknown }): { emoji: string; title: string; text: string } | null {
  if (!kind) return null; const sp = spanOf(kind, s);
  if (sp.life) return kind === 'zoo' ? { emoji: '❤️', title: '목숨제', text: `${LIFE_LOSS.zoo} 하트를 잃어요. 끝까지 버틴 사람이 이겨요.` } : { emoji: '❤️', title: `목숨제 · 하트 ${heartsOf(lv)}개`, text: `${LIFE_LOSS[kind]} 하트를 잃어요. 길어도 ${spanText(sp.ms)}!` };
  const no = fixLife(s.life) === 'life' ? '이 게임은 목숨제가 없어서 시간제로 해요.' : '';
  if (sp.ms) return { emoji: '⏱', title: `이번 판은 ${spanText(sp.ms)}`, text: [no, LONG_NOTE[kind]].filter(Boolean).join(' ') || (sp.ms > 90_000 ? '뒤로 갈수록 새 판이 나와요.' : '짧고 빠르게!') };
  return no || fixTime(s.time) ? { emoji: '⏱', title: '원래 시간대로', text: no || '이 게임은 시간을 못 바꿔요.' } : null;
}
/** 고르는 화면의 「이기는 법」 뒤에 붙는 말 */
export const spanAbout = (kind: MiniKind): string => (LIFE_KINDS.includes(kind) ? ' 시간을 1분에서 5분까지 고르거나, 하트가 다할 때까지 하는 목숨제로도 할 수 있어요.' : TIME_KINDS.includes(kind) ? ' 시간은 1분에서 5분까지 고를 수 있어요.' : '');
