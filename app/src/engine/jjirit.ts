// 찌릿! 통했다 (오빠가 고름 2027-01-02, 후보 4번): 주제를 보고 짝이랑 같은 낱말을 몰래 쓰면 둘 사이에 실이 이어진다.
// 바닐라 = 여섯 판, 30초. 첫 번에 통하면 3점. 안 통한 짝은 서로 쓴 것을 보고 한 번 더 써서, 통하면 1점. 온 가족 실이 다 이어지면 모두 3점 더!
// 짝은 판마다 바뀐다: 가장 적게 만난 사람끼리. 홀수면 한 팀은 셋이고, 셋 가운데 둘만 통하면 남은 한 사람은 첫소리만 보고 따라온다.
// 띄어쓰기 · 잘못 친 글자 · 「티비와 텔레비전」은 같은 말로 본다 (sameWord). 그래도 놓친 것은 가족이 「같은 말!」로 이어 준다 (짝이 아닌 사람 하나를 넣어 둘이 누르면).
// 폰 하나 모드(one)는 쓰지 않고 외친다: 「하나, 둘, 셋」 하고 둘이 같이 말한 다음, 통했는지 누른다.
// 숨은 정보: 열기 전에 쓴 낱말. NPC 도 짝이 쓴 것은 공개된 다음에만 안다.
import { FACE_TOPICS, HEART_TOPICS, canon, known } from '../data/heartTopics';
import { choOf, plain } from './chosung';
import { pickFresh } from './fresh';
import { rngInt, rngNext, shuffle } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SeatInfo, type SettingDef, isSittingOut, needsProxy, pushLog } from './types';

export interface JjiritSettings {
  rounds: 3 | 6 | 10 | number;
  /** mix 골고루 · kid 아이도 쉬운 것 · face 가족 얼굴 고르기만 */
  topic: 'mix' | 'kid' | 'face';
  /** 안 통하면 서로 보고 한 번 더 */
  again: 'on' | 'off';
  time: 20 | 30 | 45 | number;
  /** 폰 하나 모드 (대기실에는 안 보인다) */
  one?: 'on' | 'off';
}
export const JJIRIT_DEFAULTS: JjiritSettings = { rounds: 6, topic: 'mix', again: 'on', time: 30 };
export const READY_MS = 3_400;
/** 다 쓰고 나서 여는 데까지: 숨 한 번 */
export const WRAP_MS = 900;
/** 실을 한 팀씩 여는 사이 */
export const OPEN_MS = 950;
export const LEAD_MS = 500;
export const SHOW_MS = 3_600;
export const RESULT_MS = 8_200;
/** 「같은 말!」을 누가 눌렀으면 적어도 이만큼 더 보여 준다 */
export const VOTE_MS = 4_000;
/** 폰 하나 모드: 생각할 시간과 하나 둘 셋 */
export const THINK_MS = 6_000;
export const COUNT_MS = 3_000;
export const ONE_RESULT_MS = 4_600;
export const POINTS = [3, 1] as const;
export const ALL_BONUS = 3;
/** 이만큼은 모여야 「온 가족」 */
export const ALL_MIN = 4;
export const WORD_MAX = 14;
export const CARDS = 8;
const PROXY_WAIT = 2_500;

export interface JjiritState extends BaseState {
  game: 'jjirit';
  s: JjiritSettings;
  round: number;
  /** 모두 몇 판 (폰 하나 모드는 한 판에 한 짝이라 더 많다) */
  total: number;
  phase: 'wait' | 'ready' | 'play' | 'judge' | 'show' | 'result' | 'final';
  phaseAt: number;
  deadline: number;
  participants: string[];
  /** 이번 판의 짝들 (둘, 홀수면 한 팀만 셋) */
  groups: string[][];
  /** word 낱말 쓰기 · face 얼굴 고르기 */
  kind: 'word' | 'face';
  /** 주제 번호 (HEART_TOPICS · FACE_TOPICS) */
  topic: number;
  /** 보기 카드: 낱말 (face 면 자리 id) */
  cards: string[];
  /** 몇 번째로 쓰나 */
  turn: 1 | 2;
  /** 이번에 쓴 것 (열기 전에는 숨은 정보) */
  words: Record<string, string>;
  /** 다 썼나 */
  done: Record<string, boolean>;
  /** 한 번 더 할 때: 첫 번에 쓴 것 */
  first: Record<string, string>;
  /** 통한 사람 → 몇 번째에 */
  hit: Record<string, number>;
  /** 팀마다 통한 말 ('' 이면 아직) */
  said: string[];
  /** 팀 번호 → 「같은 말!」을 누른 사람 */
  votes: Record<string, string[]>;
  /** NPC 와 자리 비운 사람이 쓸 때 (시작부터 ms, 숨은 정보) */
  npcDue: Record<string, number>;
  /** 다 써서 곧 여는 때 (0 이면 아직) */
  wrap: number;
  gain: Record<string, number>;
  points: Record<string, number>;
  /** 「같은 말!」로 첫 번에 다 이어져서 바로 결과로 왔다: 벌써 다 열어 봤으니 다시 안 연다 */
  quick: boolean;
  /** 이번 판에 온 가족 실이 다 이어졌나 */
  all: boolean;
  /** 다 이어진 판 수 */
  alls: number;
  /** 만난 횟수 · 통한 정도 (첫 번 2, 한 번 더 1). 「자리|자리」 */
  met: Record<string, number>;
  duo: Record<string, number>;
  /** 셋이 된 횟수 */
  trio: Record<string, number>;
  /** 온 가족이 통한 정도: 사람마다 판마다 2 가 만점 */
  tele: { n: number; max: number };
  /** 나온 주제 번호 (숨은 정보: 앞으로 나올 것의 단서) */
  used: { word: number[]; face: number[] };
  rng: number;
  log: LogEntry[];
}
export type JjiritAction =
  | { type: 'say'; text: string }
  | { type: 'same'; g: number }
  /** 폰 하나 모드 */
  | { type: 'judge'; ok: boolean }
  | { type: 'next' };
export type JjiritView = Omit<JjiritState, 'rng' | 'used' | 'npcDue' | 'wrap'>;

// ═══ 같은 말인가 ═══
const CHO = 19; const JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']; const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const SPLIT: Record<string, string> = { ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ', ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ', ㅐ: 'ㅔ', ㅒ: 'ㅖ', ㅙ: 'ㅚ', ㅞ: 'ㅚ' };
/** 소리로 푼다: 된소리는 예사소리로, ㅐ 와 ㅔ 처럼 귀로 못 가르는 것은 하나로 */
export function jamo(w: string): string {
  return [...w].map((c) => {
    const k = c.charCodeAt(0) - 0xac00; if (k < 0 || k >= 11172) return SPLIT[c] ?? c;
    return [choOf(c), JUNG[Math.floor((k % 588) / 28)], JONG[k % 28]].map((x) => SPLIT[x] ?? x).join('');
  }).join('');
}
/** 글자 하나를 넣거나 빼거나 바꾸면 같아지나 */
export function oneOff(a: string, b: string): boolean {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a]; if (l.length - s.length > 1) return false;
  let i = 0; while (i < s.length && s[i] === l[i]) i++;
  return s.length === l.length ? s.slice(i + 1) === l.slice(i + 1) : s.slice(i) === l.slice(i + 1);
}
/** 답을 다듬는다: 띄어쓰기 · 문장 부호를 빼고 소문자로 */
export const tidy = (text: unknown): string => plain(text).replace(/[()[\]{}<>「」♥♡]/g, '').toLowerCase();
export function sameWord(a0: string, b0: string): boolean {
  const a = canon(tidy(a0)); const b = canon(tidy(b0)); if (!a || !b) return false; if (a === b) return true;
  if (known(a) && known(b)) return false;
  const x = jamo(a); const y = jamo(b); if (x === y) return true;
  // 짧은 말은 한 글자만 달라도 다른 말이다 (감과 밤)
  return Math.min(x.length, y.length) >= 6 && oneOff(x, y);
}
/** 한 팀에서 통한 사람들. 셋이면 둘만 통할 수도 있다 */
export function matched(list: string[], words: Record<string, string>, face: boolean): string[] {
  const eq = (p: string, q: string) => !!words[p] && !!words[q] && (face ? words[p] === words[q] : sameWord(words[p], words[q]));
  let best: string[] = [];
  for (const p of list) { const c = list.filter((q) => q === p || eq(p, q)); if (c.length > best.length) best = c; }
  return best.length > 1 ? best : [];
}

// ═══ 짝 짓기 ═══
export const duoKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const pairsIn = (g: string[]): [string, string][] => g.flatMap((a, i) => g.slice(i + 1).map((b): [string, string] => [a, b]));
/** 가장 적게 만난 사람끼리. 홀수면 셋이 되어 본 적이 가장 적은 사람들이 셋. 여덟 명까지라 모든 짝을 다 견줘 본다 */
export function makeGroups(seats: string[], met: Record<string, number>, trio: Record<string, number>, rng0: number): { groups: string[][]; rng: number } {
  const mix = shuffle(seats, rng0); const all: { g: string[][]; c: number }[] = [];
  const meet = (g: string[]) => pairsIn(g).reduce((n, [a, b]) => n + ((met[duoKey(a, b)] ?? 0) + 1) ** 2 * 4, 0);
  const go = (left: string[], g: string[][], c: number) => {
    if (!left.length) { all.push({ g, c }); return; }
    const [a, ...rest] = left;
    for (let i = 0; i < rest.length; i++) {
      const two = [a, rest[i]]; const more = rest.filter((_, j) => j !== i);
      go(more, [...g, two], c + meet(two));
    }
  };
  if (mix.items.length % 2 === 0) go(mix.items, [], 0);
  else {
    const n = mix.items.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const three = [mix.items[i], mix.items[j], mix.items[k]];
      go(mix.items.filter((x) => !three.includes(x)), [three], meet(three) + three.reduce((a, x) => a + ((trio[x] ?? 0) + 1) ** 2 * 6, 0));
    }
  }
  const low = Math.min(...all.map((x) => x.c)); const best = all.filter((x) => x.c === low); const r = rngInt(mix.state, 0, Math.max(0, best.length - 1));
  const order = shuffle(best[r.value]?.g ?? [], r.state);
  return { groups: order.items, rng: order.state };
}

// ═══ NPC ═══ 많이들 떠올리는 말부터. 잘하는 NPC 일수록 가장 흔한 말을 고른다
const SPREAD: Record<NpcLevel, number> = { easy: 0.68, normal: 0.55, hard: 0.44 };
function common(n: number, spread: number, rng: number): { i: number; rng: number } {
  const r = rngNext(rng); let left = r.value * (1 - spread ** n); let p = 1 - spread; let i = 0;
  while (i < n - 1 && left > p) { left -= p; p *= spread; i++; }
  return { i, rng: r.state };
}
/** 공개된 것만 보고 쓸 말을 고른다: 주제 · 보기 · 서로 첫 번에 쓴 것 · 통한 둘의 첫소리 */
export function npcWord(v: Pick<JjiritState, 'kind' | 'topic' | 'cards' | 'turn' | 'first' | 'groups' | 'participants' | 'said' | 'hit'>, seat: string, level: NpcLevel, people: string[], rng0: number): { word: string; rng: number } {
  let rng = rng0; const pick = (list: string[]) => { const r = rngInt(rng, 0, list.length - 1); rng = r.state; return list[r.value]; };
  const pool = v.kind === 'face' ? v.cards : HEART_TOPICS[v.topic]?.words ?? v.cards; const gi = v.groups.findIndex((g) => g.includes(seat)); const mates = (v.groups[gi] ?? []).filter((x) => x !== seat);
  const fresh = () => { if (v.kind === 'face') { const near = v.cards.filter((x) => people.includes(x)); return pick(near.length ? near : v.cards); } const c = common(pool.length, SPREAD[level], rng); rng = c.rng; return pool[c.i]; };
  if (v.turn === 2) {
    const hint = v.said[gi];
    if (hint) { const fit = v.kind === 'face' ? [] : pool.filter((w) => choOf(w) === hint); return { word: fit.length ? pick(fit) : fresh(), rng }; }
    const theirs = mates.map((x) => v.first[x]).filter((w) => !!w); const mine = v.first[seat];
    const r = rngNext(rng); rng = r.state;
    if (theirs.length && (r.value < 0.5 || !mine)) return { word: pick(theirs), rng };
    if (mine && r.value < (theirs.length ? 0.82 : 0.9)) return { word: mine, rng };
  }
  return { word: fresh(), rng };
}
const THINK: Record<NpcLevel, [number, number]> = { easy: [5_000, 12_000], normal: [3_500, 10_000], hard: [2_500, 8_000] };

// ═══ 흐름 ═══
const level = (x: SeatInfo | undefined): NpcLevel => x?.npcLevel ?? 'normal';
/** NPC 는 모두에게 보이는 것만 본다 */
const seen = (st: JjiritState) => jjirit.publicView(st) as JjiritView;
const isBot = (x: SeatInfo | undefined) => !x || x.isNpc || needsProxy(x);
const humansOf = (ctx: Ctx, among: string[]) => among.filter((x) => { const i = ctx.seats.find((y) => y.id === x); return i && !i.isNpc; });
/** 지금 써야 하는 사람: 첫 번에는 모두, 한 번 더에는 아직 안 통한 사람 */
export const writers = (st: Pick<JjiritState, 'groups' | 'turn' | 'hit'>): string[] => { const all = st.groups.flat(); return st.turn === 1 ? all : all.filter((x) => !st.hit[x]); };
export const groupDone = (g: string[], hit: Record<string, number>): boolean => g.length > 0 && g.every((x) => !!hit[x]);
/** 이번에 새로 여는 팀들 (한 번 더에서는 안 통했던 팀만) */
export const openGroups = (st: Pick<JjiritState, 'groups' | 'turn' | 'hit'>): number[] => st.groups.map((_, i) => i).filter((i) => st.turn === 1 || st.groups[i].some((x) => st.hit[x] !== 1));
export const openMs = (st: Pick<JjiritState, 'groups' | 'turn' | 'hit' | 'quick'>): number => LEAD_MS + (st.quick ? 0 : openGroups(st).length * OPEN_MS);

function startRound(st: JjiritState, ctx: Ctx): JjiritState {
  const now = ctx.now; const one = st.s.one === 'on';
  if (st.round > 0 && st.round >= st.total) return finish(st, now);
  const participants = ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x)).map((x) => x.id);
  if (participants.length < 2) return { ...st, phase: 'wait', phaseAt: now, participants };
  let rng = st.rng; const round = st.round + 1; const people = humansOf(ctx, participants);
  // 주제: 얼굴 고르기는 진짜 가족이 셋은 있어야 재미있다. 골고루에서는 네 판에 한 번쯤, 이어서는 안 나온다
  const r = rngNext(rng); rng = r.state;
  const face = st.s.topic === 'face' || (people.length >= 3 && round > 1 && st.kind !== 'face' && r.value < (st.s.topic === 'kid' ? 0.25 : 0.34));
  const ids = face ? FACE_TOPICS.map((_, i) => i) : HEART_TOPICS.map((_, i) => i).filter((i) => st.s.topic !== 'kid' || HEART_TOPICS[i].kid);
  const key = face ? 'face' : 'word'; const was = [...(ctx.seen?.[face ? 'jjface' : 'jjword'] ?? []), ...st.used[key]];
  const p = pickFresh(ids.length, was.map((x) => ids.indexOf(x)).filter((x) => x >= 0), rng); rng = p.state; const topic = ids[p.value];
  let cards = participants;
  if (!face) { const w = HEART_TOPICS[topic].words; const tail = shuffle(w.slice(4), rng); const c = shuffle([...w.slice(0, 4), ...tail.items.slice(0, CARDS - 4)], tail.state); rng = c.state; cards = c.items; }
  let groups: string[][]; let trio = st.trio;
  if (one) {
    // 폰 하나 모드: 한 판에 한 짝. 사람이 든 짝 가운데 가장 적게 만난 둘
    const list = pairsIn(participants).filter(([a, b]) => !people.length || people.includes(a) || people.includes(b)).filter(([a, b]) => people.length < 2 || (people.includes(a) && people.includes(b)));
    const turns = (x: string) => Object.entries(st.met).reduce((n, [k, v]) => n + (k.split('|').includes(x) ? v : 0), 0);
    const cost = ([a, b]: [string, string]) => (st.met[duoKey(a, b)] ?? 0) * 3 + turns(a) + turns(b); const low = Math.min(...list.map(cost)); const best = list.filter((x) => cost(x) === low);
    const i = rngInt(rng, 0, best.length - 1); rng = i.state; groups = [best[i.value]];
  } else {
    const g = makeGroups(participants, st.met, st.trio, rng); rng = g.rng; groups = g.groups;
    const three = groups.find((x) => x.length === 3); if (three) { trio = { ...trio }; for (const x of three) trio[x] = (trio[x] ?? 0) + 1; }
  }
  const met = { ...st.met }; for (const g of groups) for (const [a, b] of pairsIn(g)) met[duoKey(a, b)] = (met[duoKey(a, b)] ?? 0) + 1;
  const points = { ...st.points }; for (const x of participants) points[x] = points[x] ?? 0;
  const total = st.total || (one ? Math.min(24, st.s.rounds * Math.max(1, Math.floor(Math.max(2, people.length) / 2))) : st.s.rounds);
  return {
    ...st, round, total, phase: 'ready', phaseAt: now, deadline: now + READY_MS, participants, groups, kind: face ? 'face' : 'word', topic, cards, turn: 1, words: {}, done: {}, first: {}, hit: {}, said: groups.map(() => ''), votes: {}, npcDue: {}, wrap: 0,
    gain: {}, points, quick: false, all: false, met, trio, used: { ...st.used, [key]: [...st.used[key], topic] }, rng, log: pushLog(st.log, { at: now, kind: 'jjround', n: round }),
  };
}

function begin(st: JjiritState, ctx: Ctx, turn: 1 | 2): JjiritState {
  const now = ctx.now; const one = st.s.one === 'on'; let rng = st.rng; const npcDue: Record<string, number> = {};
  const ms = one ? THINK_MS + COUNT_MS - (turn === 2 ? 2_000 : 0) : turn === 1 ? st.s.time * 1000 : Math.max(10_000, Math.round(st.s.time * 700));
  const next: JjiritState = { ...st, phase: 'play', phaseAt: now, deadline: now + ms, turn, first: turn === 2 ? st.words : {}, words: {}, done: {}, votes: {}, wrap: 0 };
  // 통한 사람이 쓴 말은 그대로 둔다 (다음에 열 때 같이 보인다)
  if (turn === 2) for (const x of Object.keys(st.hit)) next.words[x] = st.words[x] ?? '';
  for (const x of writers(next)) { const i = ctx.seats.find((y) => y.id === x); if (!i?.isNpc) continue; const [a, b] = THINK[level(i)]; const r = rngNext(rng); rng = r.state; npcDue[x] = Math.round(Math.min(ms - 1_500, (a + (b - a) * r.value) * (turn === 2 ? 0.7 : 1))); }
  return { ...next, npcDue, rng };
}

const write = (st: JjiritState, seat: string, word: string): JjiritState => ({ ...st, words: { ...st.words, [seat]: word }, done: { ...st.done, [seat]: true } });

/** 통한 사람을 적는다 */
function link(st: JjiritState): JjiritState {
  const hit = { ...st.hit }; const said = [...st.said];
  st.groups.forEach((g, i) => {
    if (groupDone(g, hit)) return;
    for (const x of matched(g, st.words, st.kind === 'face')) if (!hit[x]) { hit[x] = st.turn; if (!said[i]) said[i] = st.words[x]; }
  });
  return { ...st, hit, said };
}
/** 점수를 (다시) 셈한다. 「같은 말!」로 뒤늦게 이어져도 처음부터 다시 셈하니 두 번 더해지지 않는다 */
function score(st: JjiritState, now: number): JjiritState {
  const points = { ...st.points }; for (const [x, n] of Object.entries(st.gain)) points[x] = (points[x] ?? 0) - n;
  const all = st.participants.length >= ALL_MIN && st.s.one !== 'on' && st.groups.every((g) => groupDone(g, st.hit)); const gain: Record<string, number> = {};
  for (const x of st.groups.flat()) { const n = (st.hit[x] ? POINTS[st.hit[x] - 1] : 0) + (all ? ALL_BONUS : 0); if (n) gain[x] = n; }
  for (const [x, n] of Object.entries(gain)) points[x] = (points[x] ?? 0) + n;
  let log = st.log; const old = new Set(log.filter((e) => e.kind === 'jjhit' && e.at >= st.phaseAt).flatMap((e) => e.seats ?? []));
  for (const g of st.groups) for (const k of [1, 2]) { const on = g.filter((x) => st.hit[x] === k && !old.has(x)); if (on.length) log = pushLog(log, { at: now, kind: 'jjhit', seats: on, n: k }); }
  if (all && !st.all) log = pushLog(log, { at: now, kind: 'jjall', n: st.round });
  return { ...st, gain, points, all, alls: st.alls + (all && !st.all ? 1 : 0), log };
}
/** 판의 끝: 짝마다 · 온 가족이 얼마나 통했는지는 다음으로 넘어갈 때 한 번만 더한다 */
function settle(st: JjiritState): JjiritState {
  const duo = { ...st.duo }; let n = 0; const seats = st.groups.flat();
  for (const g of st.groups) for (const [a, b] of pairsIn(g)) if (st.hit[a] && st.hit[b]) duo[duoKey(a, b)] = (duo[duoKey(a, b)] ?? 0) + (st.hit[a] === 1 && st.hit[b] === 1 ? 2 : 1);
  for (const x of seats) n += st.hit[x] ? 3 - st.hit[x] : 0;
  return { ...st, duo, tele: { n: st.tele.n + n, max: st.tele.max + seats.length * 2 } };
}
const missed = (st: JjiritState) => st.groups.some((g) => !groupDone(g, st.hit));
const toResult = (st: JjiritState, now: number): JjiritState => {
  const next: JjiritState = { ...st, phase: 'result', phaseAt: now, deadline: now + (st.s.one === 'on' ? ONE_RESULT_MS : RESULT_MS), votes: {}, wrap: 0 }; return score(next, now);
};
/** 쓴 것을 연다 */
function open(st0: JjiritState, ctx: Ctx): JjiritState {
  const st = link(st0); const now = ctx.now;
  if (st.turn === 1 && st.s.again === 'on' && missed(st)) return { ...st, phase: 'show', phaseAt: now, deadline: now + openMs(st) + SHOW_MS, votes: {}, wrap: 0 };
  return toResult(st, now);
}
function finish(st: JjiritState, now: number): JjiritState {
  const list = Object.keys(st.points); const best = Math.max(0, ...list.map((x) => st.points[x])); const top = best > 0 ? list.filter((x) => st.points[x] === best) : [];
  return { ...st, phase: 'final', phaseAt: now, deadline: 0, log: pushLog(st.log, { at: now, kind: 'jjwin', seats: top.length < list.length ? top : [], n: best }) };
}

/** 「같은 말!」을 누를 수 있는 팀인가: 쓴 말이 둘 이상이고, 아직 다 안 이어졌고, 말이 다 보인다 (셋 가운데 둘만 통해서 한 번 더 할 팀은 말을 가려 두었다) */
export function canVote(st: Pick<JjiritState, 'phase' | 'kind' | 'groups' | 'hit' | 'words' | 's'>, g: number): boolean {
  const list = st.groups[g] ?? [];
  if (st.kind === 'face' || st.s.one === 'on' || groupDone(list, st.hit)) return false;
  if (st.phase !== 'result' && !(st.phase === 'show' && !list.some((x) => st.hit[x]))) return false;
  return list.filter((x) => !!st.words[x]).length >= 2;
}
/** 이만큼 눌러야 이어진다: 사람이 둘 이상이면 둘. 짝이 아닌 사람이 있으면 그 가운데 하나는 들어야 한다 */
export function voteNeed(g: string[], people: string[], votes: string[]): { n: number; other: boolean; ok: boolean } {
  const other = people.some((x) => !g.includes(x)); const n = Math.min(2, Math.max(1, people.length));
  return { n, other, ok: votes.length >= n && (!other || votes.some((x) => !g.includes(x))) };
}

const opt = <T extends string | number>(list: [T, string][]) => list.map(([value, label]) => ({ value, label }));
const map = <T>(v: unknown): Record<string, T> => ({ ...((v ?? {}) as Record<string, T>) });
const list = <T>(v: unknown): T[] => Object.values((v ?? []) as T[]);
export const jjirit: GameRules<JjiritState, JjiritAction, Partial<JjiritSettings>> = {
  id: 'jjirit',
  title: '찌릿! 통했다',
  rulesVersion: 1,
  defaultSettings: JJIRIT_DEFAULTS,
  settingsSchema: [
    { key: 'topic', label: '주제', help: '가족이 셋 이상이면 「누구일까?」 하고 얼굴을 고르는 주제도 나와요', options: opt([['mix', '🎲 골고루'], ['kid', '🧸 아이도 쉬운 것'], ['face', '😊 가족 얼굴만']]) },
    { key: 'again', label: '안 통하면', help: '서로 쓴 것을 보고 한 번 더 써요. 이때 통하면 1점이에요', options: opt([['on', '한 번 더'], ['off', '그대로 끝']]) },
    { key: 'rounds', label: '판 수', options: opt([[6, '6판'], [3, '3판'], [10, '10판']]) },
    { key: 'time', label: '쓰는 시간', help: '다 쓰면 바로 열어요', options: opt([[30, '30초'], [20, '20초'], [45, '45초']]) },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s: JjiritSettings = { ...JJIRIT_DEFAULTS, ...(settings ?? {}) };
    return startRound({
      game: 'jjirit', s, round: 0, total: 0, phase: 'wait', phaseAt: ctx.now, deadline: 0, participants: [], groups: [], kind: 'word', topic: 0, cards: [], turn: 1, words: {}, done: {}, first: {}, hit: {}, said: [], votes: {}, npcDue: {}, wrap: 0,
      gain: {}, points: {}, quick: false, all: false, alls: 0, met: {}, duo: {}, trio: {}, tele: { n: 0, max: 0 }, used: { word: [], face: [] }, rng: seed >>> 0, log: [],
    }, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) return { error: '다음 판부터 같이 해요' };
    if (a?.type === 'judge') {
      if (st.phase !== 'judge') return { error: '지금은 고를 수 없어요' };
      if (a.ok) { const hit = { ...st.hit }; for (const x of st.groups[0] ?? []) hit[x] = st.turn; return toResult({ ...st, hit }, now); }
      return st.turn === 1 && st.s.again === 'on' ? begin(st, ctx, 2) : toResult(st, now);
    }
    if (a?.type === 'next') return st.s.one === 'on' && st.phase === 'result' ? { ...st, deadline: now } : { error: '지금은 할 수 없어요' };
    if (a?.type === 'same') {
      const g = Number(a.g); if (!canVote(st, g)) return st;
      const had = st.votes[g] ?? []; if (had.includes(seat)) return st;
      const votes: Record<string, string[]> = { ...st.votes, [g]: [...had, seat] }; const wait = { ...st, votes, deadline: Math.max(st.deadline, now + VOTE_MS) };
      const people = humansOf(ctx, st.participants).filter((x) => !needsProxy(ctx.seats.find((y) => y.id === x)!));
      if (!voteNeed(st.groups[g], people, votes[g]).ok) return wait;
      const hit = { ...st.hit }; const said = [...st.said]; for (const x of st.groups[g]) if (st.words[x] && !hit[x]) hit[x] = st.turn; if (!said[g]) said[g] = st.groups[g].map((x) => st.words[x]).filter(Boolean)[0];
      const next = { ...wait, hit, said }; return st.phase === 'result' ? score(next, now) : missed(next) ? next : toResult({ ...next, quick: true }, now);
    }
    if (a?.type !== 'say') return { error: '모르는 행동이에요' };
    // 여는 순간에 엇갈려 온 것은 조용히 버린다
    if (st.phase !== 'play' || st.s.one === 'on' || !writers(st).includes(seat)) return st;
    if (st.kind === 'face') { if (!st.cards.includes(a.text)) return { error: '얼굴을 골라 주세요' }; return write(st, seat, a.text); }
    const text = plain(a.text).slice(0, WORD_MAX); if (!tidy(text)) return { error: '낱말을 써 주세요' };
    return write(st, seat, text);
  },

  tick(st, ctx) {
    const now = ctx.now; const info = (x: string) => ctx.seats.find((y) => y.id === x);
    if (st.phase === 'final') return null;
    if (st.phase === 'wait') { const next = startRound(st, ctx); return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next; }
    if (st.phase === 'ready') return now >= st.deadline ? begin(st, ctx, 1) : null;
    if (st.phase === 'result') return now >= st.deadline ? startRound(settle(st), ctx) : null;
    if (st.phase === 'show') return now >= st.deadline ? begin(st, ctx, 2) : null;
    if (st.phase === 'judge') {
      // 사람이 없는 짝은 NPC 끼리 견준다
      const g = st.groups[0] ?? []; if (g.some((x) => info(x) && !info(x)!.isNpc) || now < st.phaseAt + 1_500) return null;
      if (groupDone(g, link(st).hit)) return toResult(link(st), now); return st.turn === 1 && st.s.again === 'on' ? begin(st, ctx, 2) : toResult(st, now);
    }
    let next = st; const t = now - st.phaseAt; const people = humansOf(ctx, st.participants);
    if (st.s.one === 'on') {
      if (now < st.deadline) return null;
      // 셋! 사람은 외치고, NPC 가 떠올린 말은 화면에 나온다
      for (const x of st.groups[0] ?? []) if (info(x)?.isNpc) { const w = npcWord(seen(next), x, level(info(x)), people, next.rng); next = { ...write(next, x, w.word), rng: w.rng }; }
      return { ...next, phase: 'judge', phaseAt: now, deadline: 0 };
    }
    for (const x of writers(st)) {
      if (next.done[x]) continue; const i = info(x);
      if (!isBot(i)) { if (next.npcDue[x] !== undefined) { const { [x]: _gone, ...npcDue } = next.npcDue; next = { ...next, npcDue }; } continue; }
      // 자리를 비우거나 나간 사람은 NPC 가 대신 쓴다: 남은 짝이 혼자가 되지 않게
      if (next.npcDue[x] === undefined) { next = { ...next, npcDue: { ...next.npcDue, [x]: Math.min(t + PROXY_WAIT, st.deadline - st.phaseAt - 600) } }; continue; }
      if (t >= next.npcDue[x]) { const w = npcWord(seen(next), x, level(i), people, next.rng); next = { ...write(next, x, w.word), rng: w.rng }; }
    }
    const ready = writers(next).every((x) => next.done[x]);
    if (ready && !next.wrap) next = { ...next, wrap: now + WRAP_MS };
    if (now >= st.deadline || (ready && next.wrap && now >= next.wrap)) return open(next, ctx);
    return next === st ? null : next;
  },

  // 고쳐 쓴 것은 모아서 쓴다
  lazy: (a, before, after) => a?.type === 'say' && !!before && !!after && before.phase === after.phase && Object.keys(before.done).length === Object.keys(after.done).length,

  publicView(st) {
    const { rng: _r, used: _u, npcDue: _n, wrap: _w, ...rest } = st; const live = st.phase === 'play' || st.phase === 'ready'; const words = { ...st.words }; const first = { ...st.first }; const said = [...st.said]; const veil = (w: string) => (st.kind === 'face' ? '?' : choOf(w));
    st.groups.forEach((g, i) => {
      // 셋 가운데 둘만 통했고 남은 한 사람이 한 번 더 할 때: 통한 말은 첫소리만 (얼굴이면 안 보인다)
      const chase = said[i] && !groupDone(g, st.hit) && (st.phase === 'show' || (live && st.turn === 2));
      for (const x of g) if (live && !st.hit[x]) delete words[x]; else if (chase && st.hit[x]) { if (words[x]) words[x] = veil(words[x]); if (first[x]) first[x] = veil(first[x]); }
      if (chase) said[i] = veil(said[i]);
    });
    return { ...rest, words, first, said };
  },
  privateView(st, seat) { return { round: st.round, turn: st.turn, word: st.phase === 'play' ? st.words[seat] ?? '' : '' }; },
  seen(st) { return { jjword: st.used.word, jjface: st.used.face }; },

  normalize(raw) {
    const r = (raw ?? {}) as Partial<JjiritState>; const D = JJIRIT_DEFAULTS; const s: JjiritSettings = { ...D, ...(r.s ?? {}) };
    s.rounds = Math.max(1, Math.min(20, Math.round(Number(s.rounds)) || D.rounds)); s.topic = (['mix', 'kid', 'face'] as const).find((x) => x === s.topic) ?? D.topic; s.again = s.again === 'off' ? 'off' : 'on'; s.time = Math.max(5, Number(s.time) || D.time);
    const groups = list<unknown>(r.groups).map((g) => list<string>(g)); const said = groups.map((_, i) => String((r.said as unknown as Record<number, string>)?.[i] ?? '')); const votes: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(r.votes ?? {})) votes[k] = list<string>(v);
    return {
      game: 'jjirit', s, round: r.round ?? 0, total: r.total ?? 0, phase: r.phase ?? 'wait', phaseAt: r.phaseAt ?? 0, deadline: r.deadline ?? 0, participants: list(r.participants), groups, kind: r.kind === 'face' ? 'face' : 'word', topic: r.topic ?? 0, cards: list(r.cards),
      turn: r.turn === 2 ? 2 : 1, words: map(r.words), done: map(r.done), first: map(r.first), hit: map(r.hit), said, votes, npcDue: map(r.npcDue), wrap: r.wrap ?? 0, gain: map(r.gain), points: map(r.points), quick: !!r.quick, all: !!r.all, alls: r.alls ?? 0,
      met: map(r.met), duo: map(r.duo), trio: map(r.trio), tele: { n: r.tele?.n ?? 0, max: r.tele?.max ?? 0 }, used: { word: list(r.used?.word), face: list(r.used?.face) }, rng: r.rng ?? 1, log: r.log ?? [],
    };
  },
};

// ═══ 끝 화면 ═══
/** 가장 잘 통한 짝 (같으면 여럿). 아무도 안 통했으면 빈 목록 */
export function bestDuos(st: Pick<JjiritState, 'duo' | 'met'>): { seats: [string, string]; n: number }[] {
  const all = Object.entries(st.duo).map(([k, n]) => ({ seats: k.split('|') as [string, string], n })); const top = Math.max(0, ...all.map((x) => x.n));
  return top > 0 ? all.filter((x) => x.n === top) : [];
}
export const telepathy = (t: { n: number; max: number }): number => (t.max > 0 ? Math.round((t.n / t.max) * 100) : 0);
export function teleWord(pct: number): string {
  return pct >= 70 ? '눈빛만 봐도 통하는 사이!' : pct >= 50 ? '척하면 척, 한마음이에요' : pct >= 30 ? '슬슬 마음이 통하고 있어요' : pct >= 15 ? '저마다 생각이 또렷한 집이에요' : '알아 갈 게 많아서 설레는 사이';
}
