// 💣 폭탄 돌리기의 문제들 (판: boards.ts 의 bomb). 셈 폭탄은 miniMath.ts 의 makeQuiz 그대로, 여기는 눈썰미와 낱말.
// 문제는 글 한 줄(ask)과 보기 넷. 보기가 글이면 names 에 적고 choices 는 0 ~ 3 이다. 문제를 더하려면 아래 표에 한 줄.
import { type MiniLevel, type Quiz, makeQuiz } from '../miniMath';
import { type Pick, picker } from './pick';

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
const BLANK = { a: 0, op: '+' as const, b: 0 };
/** 답이 수인 문제: 가까운 수로 보기를 만든다 */
function num(p: Pick, ask: string, ans: number, gap = 1): Quiz {
  const set = new Set([ans]); for (let k = 0; set.size < 4 && k < 60; k++) { const v = ans + p.of([-3, -2, -1, 1, 2, 3]) * gap; if (v >= 0) set.add(v); }
  return { ...BLANK, ask, ans, choices: p.shuffle([...set]) };
}
/** 답이 글인 문제 */
function word(p: Pick, ask: string, right: string, wrong: string[]): Quiz {
  const names = p.shuffle([right, ...p.shuffle([...new Set(wrong)].filter((w) => w !== right)).slice(0, 3)]); return { ...BLANK, ask, ans: names.indexOf(right), names, choices: names.map((_, i) => i) };
}

// ── 👀 눈썰미 ──
const THINGS = ['🍎', '🍌', '🍇', '🍓', '🐶', '🐱', '🐸', '⭐', '🌸', '🍪', '🚗', '🎈'];
/** 다리 수 */
const LEGS: [string, string, number][] = [['🐶', '강아지', 4], ['🐔', '닭', 2], ['🐜', '개미', 6], ['🕷️', '거미', 8], ['🐘', '코끼리', 4], ['🐧', '펭귄', 2], ['🐝', '벌', 6], ['🐙', '문어', 8]];
function count(p: Pick, lv: MiniLevel): Quiz {
  const [a, b, c] = p.shuffle(THINGS); const n = p.int(...by<[number, number]>(lv, [2, 5], [4, 7], [5, 9])); const more = p.int(...by<[number, number]>(lv, [1, 3], [3, 5], [4, 6]));
  const list = p.shuffle([...Array<string>(n).fill(a), ...Array.from({ length: more }, (_, i) => (lv !== 'easy' && i % 2 ? c : b))]); return num(p, `${list.join('')}\n${a} 는 몇 개?`, n);
}
function legs(p: Pick, lv: MiniLevel): Quiz {
  const list = p.shuffle(LEGS.slice(0, by(lv, 3, 6, 8))); const [x, y] = list; const n = p.int(1, by(lv, 2, 2, 3)); const m = lv === 'easy' ? 0 : p.int(1, by(lv, 1, 2, 3));
  return num(p, `${x[1]} ${n}마리${m ? `, ${y[1]} ${m}마리` : ''}\n다리는 모두 몇 개?`, x[2] * n + (m ? y[2] * m : 0), lv === 'easy' ? 1 : 2);
}
function next(p: Pick, lv: MiniLevel): Quiz {
  const k = p.int(0, by(lv, 1, 2, 3)); const d = p.int(...by<[number, number]>(lv, [1, 3], [2, 6], [3, 9])); const s = p.int(1, by(lv, 6, 12, 20)); let q: number[];
  if (k === 0) q = [0, 1, 2, 3].map((i) => s + d * i); else if (k === 1) q = [0, 1, 2, 3].map((i) => s + d * (3 - i)); else if (k === 2) q = [0, 1, 2, 3].map((i) => p0(lv, d) * 2 ** i); else q = [0, 1, 3, 6].map((v) => s + v);
  return num(p, `${q[0]}, ${q[1]}, ${q[2]}, □\n□ 에 올 수는?`, q[3], k === 2 ? 2 : 1);
}
const p0 = (lv: MiniLevel, d: number) => (lv === 'hard' ? d : Math.min(4, d));
function most(p: Pick, lv: MiniLevel): Quiz {
  const big = p.chance(0.5); const set = new Set<number>(); const top = by(lv, 30, 100, 1000); const mid = p.int(Math.floor(top / 4), top - 10); while (set.size < 4) set.add(lv === 'easy' ? p.int(1, top) : Math.max(1, mid + p.int(-9, 9)));
  const choices = [...set]; return { ...BLANK, ask: `가장 ${big ? '큰' : '작은'} 수는?`, ans: big ? Math.max(...choices) : Math.min(...choices), choices: p.shuffle(choices) };
}
function coins(p: Pick, lv: MiniLevel): Quiz {
  const five = p.int(0, by(lv, 1, 1, 3)); const one = p.int(1, by(lv, 3, 4, 7)); const half = lv === 'easy' ? 0 : p.int(0, by(lv, 0, 1, 3)); const part = [[five, 500], [one, 100], [half, 50]].filter(([n]) => n > 0).map(([n, v]) => `${v}원 ${n}개`);
  return num(p, `${part.join(', ')}\n모두 얼마? (원)`, five * 500 + one * 100 + half * 50, half ? 50 : 100);
}
const EYES = [count, count, legs, next, most, coins];

// ── 💬 낱말 ──
/** 반대말: [쉬움부터] */
const OPPOSITE: [string, string][] = [
  ['크다', '작다'], ['많다', '적다'], ['길다', '짧다'], ['높다', '낮다'], ['빠르다', '느리다'], ['뜨겁다', '차갑다'], ['밝다', '어둡다'], ['열다', '닫다'], ['앉다', '서다'], ['웃다', '울다'], ['가볍다', '무겁다'], ['가깝다', '멀다'],
  ['넓다', '좁다'], ['두껍다', '얇다'], ['깊다', '얕다'], ['강하다', '약하다'], ['부지런하다', '게으르다'], ['맑다', '흐리다'], ['달다', '쓰다'], ['굵다', '가늘다'], ['켜다', '끄다'], ['묶다', '풀다'], ['밀다', '당기다'], ['이기다', '지다'],
  ['칭찬하다', '꾸중하다'], ['찬성하다', '반대하다'], ['늘어나다', '줄어들다'], ['팽팽하다', '느슨하다'], ['거칠다', '부드럽다'], ['단단하다', '무르다'], ['얼다', '녹다'], ['떠나다', '도착하다'], ['잃다', '얻다'], ['기억하다', '잊다'], ['서투르다', '능숙하다'], ['드물다', '흔하다'],
];
const WORDS = ['사과', '나비', '기차', '우산', '바다', '구름', '토끼', '딸기', '포도', '수박', '의자', '연필', '가방', '모자', '시계', '거울', '냉장고', '비행기', '자동차', '코끼리', '무지개', '고양이', '강아지', '호랑이', '해바라기', '미끄럼틀', '고슴도치', '아이스크림', '텔레비전', '할머니', '떡볶이', '김밥', '바나나', '도토리', '놀이터', '선생님', '눈사람', '잠자리', '개구리', '소방차'];
const FIRST = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** 첫소리만: 사과 → ㅅㄱ */
export const soundsOf = (w: string) => [...w].map((c) => FIRST[Math.floor((c.charCodeAt(0) - 0xac00) / 588)] ?? c).join('');
/** 하나만 다른 무리: [이름, 거기에 드는 것] */
const GROUPS: [string, string[]][] = [
  ['과일', ['사과', '배', '포도', '딸기', '귤', '수박', '참외', '복숭아']], ['동물', ['토끼', '곰', '여우', '호랑이', '사슴', '돼지', '염소', '다람쥐']], ['탈것', ['버스', '기차', '배', '비행기', '트럭', '자전거', '지하철']], ['새', ['참새', '까치', '독수리', '비둘기', '제비', '부엉이', '갈매기']],
  ['악기', ['피아노', '북', '기타', '장구', '가야금', '나팔', '바이올린']], ['꽃', ['장미', '튤립', '해바라기', '무궁화', '개나리', '진달래', '백합']], ['옷', ['바지', '치마', '양말', '코트', '조끼', '장갑', '목도리']], ['바다 생물', ['고래', '문어', '새우', '꽃게', '상어', '오징어', '조개']], ['학용품', ['연필', '지우개', '자', '공책', '가위', '풀', '색종이']], ['채소', ['배추', '무', '당근', '오이', '양파', '감자', '시금치']],
];
function opposite(p: Pick, lv: MiniLevel): Quiz {
  const list = OPPOSITE.slice(0, by(lv, 12, 24, 36)); const [a, b] = p.of(list); const flip = p.chance(0.5); const [q, right] = flip ? [b, a] : [a, b]; return word(p, `「${q}」의 반대말은?`, right, list.filter(([x]) => x !== a).map(([x, y]) => (p.chance(0.5) ? x : y)));
}
function sounds(p: Pick, lv: MiniLevel): Quiz {
  const list = WORDS.filter((w) => w.length <= by(lv, 2, 3, 9)); const right = p.of(list); const s = soundsOf(right); return word(p, `첫소리가 「${s}」 인 것은?`, right, list.filter((w) => soundsOf(w) !== s && (lv === 'easy' || w.length === right.length || p.chance(0.3))).concat(list.filter((w) => soundsOf(w) !== s).slice(0, 6)));
}
function letters(p: Pick, lv: MiniLevel): Quiz {
  const list = p.shuffle(WORDS); const n = by(lv, 1, 2, 3); const use = list.slice(0, n); return num(p, n === 1 ? `「${use[0]}」\n몇 글자일까요?` : `「${use.join(' ')}」\n모두 몇 글자?`, use.join('').length);
}
function odd(p: Pick): Quiz {
  const [g, o] = p.shuffle(GROUPS); const right = p.of(o[1].filter((x) => !g[1].includes(x))); return word(p, `${g[0]} 아닌 것은?`, right, p.shuffle(g[1].filter((x) => !o[1].includes(x))).slice(0, 3));
}
function backward(p: Pick, lv: MiniLevel): Quiz {
  const list = WORDS.filter((w) => w.length === by(lv, 2, 3, 3) || (lv === 'hard' && w.length > 3)); const right = p.of(list); return word(p, `「${[...right].reverse().join('')}」\n거꾸로 읽으면?`, right, list.filter((w) => w !== right));
}
const TALKS = [opposite, opposite, sounds, letters, odd, backward];

/** 판 bd 의 문제 하나. 0 셈 · 1 눈썰미 · 2 낱말 · 3 뒤죽박죽 */
export function makeBombQuiz(rng0: number, lv: MiniLevel, bd = 0): { quiz: Quiz; rng: number } {
  if (bd === 0) return makeQuiz(rng0, lv);
  const p = picker(rng0); const kind = bd === 3 ? p.int(0, 2) : bd; if (kind === 0) return makeQuiz(p.state(), lv);
  const quiz = p.of(kind === 1 ? EYES : TALKS)(p, lv); return { quiz, rng: p.state() };
}
