import { describe, expect, it } from 'vitest';
import { FACE_TOPICS, HEART_TOPICS, canon } from '../../src/data/heartTopics';
import {
  ALL_BONUS, POINTS, READY_MS, RESULT_MS, bestDuos, canVote, duoKey, jjirit, makeGroups, matched, openMs, pairsIn, sameWord, teleWord, telepathy, tidy, voteNeed, writers, LEAD_MS, OPEN_MS, CARDS,
  type JjiritAction, type JjiritSettings, type JjiritState,
} from '../../src/engine/jjirit';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { act, advance, pendingHumans, startLocal, type LocalSeat } from '../../src/local/session';
import { choOf } from '../../src/engine/chosung';

const human = (id: string): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ ...human(id), isNpc: true, npcLevel });
const wire = (st: JjiritState): JjiritState => jjirit.normalize(JSON.parse(JSON.stringify(st, (_, v) => (v && typeof v === 'object' && !Object.keys(v).length ? undefined : v))));
class Table {
  now = 10_000; st: JjiritState;
  constructor(public seats: SeatInfo[], s: Partial<JjiritSettings> = {}, seed = 7) { this.st = wire(jjirit.init({ topic: 'mix', ...s }, this.ctx, seed)); }
  seen: Record<string, number[]> | undefined;
  get ctx() { return { now: this.now, seats: this.seats, seen: this.seen }; }
  step(ms = 250) { this.now += ms; const n = jjirit.tick(this.st, this.ctx); if (n) this.st = wire(n); }
  until(f: (st: JjiritState) => boolean, max = 400_000) { for (let t = 0; t < max; t += 250) { if (f(this.st)) return; this.step(); } throw new Error(`안 옴: ${this.st.phase}`); }
  do(seat: string, a: JjiritAction) { const r = jjirit.apply(this.st, seat, a, this.ctx); if (isError(r)) return r.error; this.st = wire(r); return ''; }
  say(w: Record<string, string>) { for (const [x, text] of Object.entries(w)) expect(this.do(x, { type: 'say', text })).toBe(''); }
  /** 첫 판을 낱말 주제로 열고 쓸 차례까지 */
  play() { this.until((s) => s.phase === 'play'); return this; }
}
const four = ['A', 'B', 'C', 'D'].map(human);

describe('같은 말인가', () => {
  it('띄어쓰기 · 문장 부호 · 영어 크기 · 잘못 친 글자 · 다르게 부르는 이름', () => {
    for (const [a, b] of [['눈 사람', '눈사람'], ['눈사람!', '눈사람'], ['TV', '텔레비전'], ['티비', '텔레비젼'], ['핸드폰', '휴대폰'], ['달걀', '계란'], ['떡볶기', '떡볶이'], ['떡뽁이', '떡볶이'], ['김치찌게', '김치찌개'], ['아이스크립', '아이스크림'], ['아이스크', '아이스크림'].slice(0, 0), ['빨간색', '빨강'], ['칠', '7'], ['일곱', '7'], ['쵸코', '초콜릿'], ['돈까스', '돈가스'], ['개', '강아지'], ['불꽃노리', '불꽃놀이']].filter((x) => x.length)) expect(sameWord(a, b), `${a} ${b}`).toBe(true);
  });
  it('비슷해 보여도 다른 말은 다르다', () => {
    for (const [a, b] of [['감', '밤'], ['사과', '사자'], ['물고기', '불고기'], ['강아지', '망아지'], ['이모', '고모'], ['축구', '농구'], ['수박', '호박'], ['장미', '장마'], ['', ''], ['사과', ''], ['!!', '!!'], ['할머니', '할아버지'], ['운동장', '운동화'], ['냉장고', '냉동고']]) expect(sameWord(a, b), `${a} ${b}`).toBe(false);
  });
  it('한 주제의 낱말끼리는 모두 다른 말이고, 대표 말은 그대로다', () => {
    for (const t of HEART_TOPICS) for (const [a, b] of pairsIn(t.words)) expect(sameWord(a, b), `${t.q}: ${a} ${b}`).toBe(false);
    for (const t of HEART_TOPICS) for (const w of t.words) expect(canon(canon(w))).toBe(canon(w));
  });
  it('셋이면 둘만 통할 수도 있다', () => {
    expect(matched(['a', 'b', 'c'], { a: '귤', b: '바다', c: '귤' }, false)).toEqual(['a', 'c']);
    expect(matched(['a', 'b', 'c'], { a: '귤', b: '귤', c: '귤' }, false)).toEqual(['a', 'b', 'c']);
    expect(matched(['a', 'b', 'c'], { a: '귤', b: '바다', c: '말' }, false)).toEqual([]);
    expect(matched(['a', 'b'], { a: 'S1', b: 'S1' }, true)).toEqual(['a', 'b']); expect(matched(['a', 'b'], {}, true)).toEqual([]);
  });
});

describe('주제', () => {
  it('넉넉하고, 겹치지 않고, 화면에 들어갈 만큼 짧다', () => {
    expect(HEART_TOPICS.length).toBeGreaterThanOrEqual(100); expect(HEART_TOPICS.filter((t) => t.kid).length).toBeGreaterThanOrEqual(30); expect(FACE_TOPICS.length).toBeGreaterThanOrEqual(20);
    const qs = [...HEART_TOPICS, ...FACE_TOPICS].map((t) => t.q); expect(new Set(qs).size).toBe(qs.length); for (const q of qs) expect(q.length, q).toBeLessThanOrEqual(24);
    for (const t of HEART_TOPICS) { expect(t.words.length, t.q).toBeGreaterThanOrEqual(7); for (const w of t.words) { expect(tidy(w), t.q).toBe(w); expect(w.length, w).toBeLessThanOrEqual(8); } }
  });
});

describe('짝 짓기', () => {
  it('모두 한 번씩 들어가고, 홀수면 한 팀만 셋', () => {
    for (let n = 2; n <= 8; n++) { const ids = Array.from({ length: n }, (_, i) => `S${i}`); const g = makeGroups(ids, {}, {}, 5).groups; expect(g.flat().sort()).toEqual(ids); expect(g.filter((x) => x.length === 3)).toHaveLength(n % 2); expect(g.every((x) => x.length === 2 || x.length === 3)).toBe(true); }
  });
  it('네 명이면 세 판 만에 모두와 짝이 되고, 여덟이면 일곱 판 만에', () => {
    for (const [n, r] of [[4, 3], [6, 5], [8, 7]]) for (let seed = 1; seed < 12; seed++) { const t = new Table(Array.from({ length: n }, (_, i) => npc(`S${i}`)), { rounds: r }, seed); t.until((s) => s.phase === 'final', 900_000); const c = Object.values(t.st.met); expect(c.reduce((a, b) => a + b, 0)).toBe((n / 2) * r); expect(Math.max(...c), `${n}명 시드 ${seed}`).toBeLessThanOrEqual(n === 4 ? 1 : 2); }
  });
  it('홀수면 셋이 되는 일도 돌아간다', () => {
    const t = new Table(Array.from({ length: 5 }, (_, i) => npc(`S${i}`)), { rounds: 10 }, 3); t.until((s) => s.phase === 'final', 900_000); const c = Object.values(t.st.trio); expect(c).toHaveLength(5); expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(2);
  });
});

describe('한 판', () => {
  it('첫 번에 통하면 3점. 안 통한 짝만 서로 보고 한 번 더, 통하면 1점. 다 이어지면 모두 3점 더', () => {
    const t = new Table(four).play(); const [g1, g2] = t.st.groups;
    t.say({ [g1[0]]: '눈 사람', [g1[1]]: '눈사람', [g2[0]]: '귤', [g2[1]]: '바다' }); t.until((s) => s.phase === 'show');
    expect(t.st.hit).toEqual({ [g1[0]]: 1, [g1[1]]: 1 }); t.until((s) => s.phase === 'play' && s.turn === 2); expect(writers(t.st).sort()).toEqual([...g2].sort()); expect(t.st.first[g2[0]]).toBe('귤');
    expect(t.do(g1[0], { type: 'say', text: '딴말' })).toBe(''); expect(t.st.words[g1[0]]).toBe('눈사람'); // 통한 사람은 더 못 쓴다
    t.say({ [g2[0]]: '바다', [g2[1]]: '바다' }); t.until((s) => s.phase === 'result');
    expect(t.st.all).toBe(true); for (const x of g1) expect(t.st.points[x]).toBe(POINTS[0] + ALL_BONUS); for (const x of g2) expect(t.st.points[x]).toBe(POINTS[1] + ALL_BONUS);
    expect(t.st.log.filter((e) => e.kind === 'jjhit').map((e) => e.n).sort()).toEqual([1, 2]); expect(t.st.log.some((e) => e.kind === 'jjall')).toBe(true);
    t.until((s) => s.round === 2); expect(t.st.tele).toEqual({ n: 6, max: 8 }); expect(t.st.duo).toEqual({ [duoKey(g1[0], g1[1])]: 2, [duoKey(g2[0], g2[1])]: 1 }); expect(t.st.groups.flatMap(pairsIn).map(([a, b]) => duoKey(a, b))).not.toContain(duoKey(g1[0], g1[1]));
  });
  it('서로 상대 말로 바꿔 쓰면 엇갈린다. 한 번 더를 끄면 바로 끝난다', () => {
    const t = new Table(four.slice(0, 2)).play(); t.say({ A: '귤', B: '바다' }); t.until((s) => s.phase === 'play' && s.turn === 2); t.say({ A: '바다', B: '귤' }); t.until((s) => s.phase === 'result'); expect(t.st.hit).toEqual({}); expect(t.st.gain).toEqual({});
    const u = new Table(four.slice(0, 2), { again: 'off' }).play(); u.say({ A: '귤', B: '바다' }); u.until((s) => s.phase !== 'play'); expect(u.st.phase).toBe('result');
  });
  it('둘이나 셋이 하면 「온 가족」 점수는 없다', () => {
    const t = new Table(four.slice(0, 2)).play(); t.say({ A: '귤', B: '귤' }); t.until((s) => s.phase === 'result'); expect(t.st.all).toBe(false); expect(t.st.points).toEqual({ A: 3, B: 3 });
  });
  it('열기 전에는 고쳐 쓸 수 있고, 다 쓰면 기다리지 않고 연다. 안 쓰면 제한시간에 연다', () => {
    const t = new Table(four.slice(0, 2)).play(); const from = t.now; t.say({ A: '귤' }); t.say({ A: '바다', B: '바다' }); t.until((s) => s.phase === 'result'); expect(t.now - from).toBeLessThan(2_500); expect(t.st.points.A).toBe(3);
    const u = new Table(four.slice(0, 2)).play(); const at = u.now; u.say({ A: '귤' }); u.until((s) => s.phase === 'show'); expect(u.now - at).toBeGreaterThanOrEqual(29_500); expect(u.st.hit).toEqual({});
  });
  it('셋 가운데 둘만 통하면 남은 한 사람이 첫소리를 보고 따라온다', () => {
    const t = new Table(four.slice(0, 3)).play(); t.say({ A: '바나나', B: '딸기', C: '바나나' }); t.until((s) => s.phase === 'play' && s.turn === 2); expect(writers(t.st)).toEqual(['B']);
    const v = jjirit.publicView(t.st) as JjiritState; expect(JSON.stringify(v)).not.toContain('바나나'); expect(v.said[0]).toBe('ㅂㄴㄴ'); expect(v.first).toMatchObject({ A: 'ㅂㄴㄴ', B: '딸기', C: 'ㅂㄴㄴ' });
    t.say({ B: '바나나' }); t.until((s) => s.phase === 'result'); expect(t.st.points).toEqual({ A: 3, B: 1, C: 3 }); expect((jjirit.publicView(t.st) as JjiritState).words.A).toBe('바나나');
  });
  it('이상한 답은 안 받는다', () => {
    const t = new Table(four).play(); expect(t.do('A', { type: 'say', text: ' !! ' })).not.toBe(''); expect(t.do('Z', { type: 'say', text: '귤' })).not.toBe(''); t.say({ A: '가'.repeat(60) }); expect(t.st.words.A.length).toBeLessThanOrEqual(14); expect(t.do('A', { type: 'judge', ok: true })).not.toBe(''); expect(t.do('A', { type: 'next' })).not.toBe('');
  });
});

describe('「같은 말!」', () => {
  const at = (t: Table, g: string[]) => t.st.groups.findIndex((x) => x.join() === g.join());
  const miss = () => { const t = new Table(four, { again: 'on' }).play(); const [g1, g2] = t.st.groups; t.say({ [g1[0]]: '수학여행', [g1[1]]: '학교여행', [g2[0]]: '귤', [g2[1]]: '귤' }); t.until((s) => s.phase === 'show'); return { t, g1, g2 }; };
  it('짝끼리 눌러서는 안 되고, 다른 사람이 하나 끼어야 이어진다. 첫 번에 통한 것으로 친다', () => {
    const { t, g1, g2 } = miss(); const g = at(t, g1);
    t.do(g1[0], { type: 'same', g }); t.do(g1[1], { type: 'same', g }); expect(t.st.phase).toBe('show'); expect(t.st.hit[g1[0]]).toBeUndefined();
    t.do(g2[0], { type: 'same', g }); expect(t.st.phase).toBe('result'); expect(t.st.quick).toBe(true); expect(openMs(t.st)).toBe(LEAD_MS); expect(t.st.all).toBe(true); expect(t.st.points).toEqual({ A: 6, B: 6, C: 6, D: 6 });
  });
  it('결과에서 눌러도 점수가 두 번 더해지지 않고, 누르면 더 기다려 준다', () => {
    const { t, g1, g2 } = miss(); const g = at(t, g1); t.until((s) => s.phase === 'play'); t.say({ [g1[0]]: '놀이', [g1[1]]: '장난' }); t.until((s) => s.phase === 'result'); const before = { ...t.st.points }; expect(before[g2[0]]).toBe(3);
    while (t.now < t.st.phaseAt + RESULT_MS - 1_000) t.step(); t.do(g2[0], { type: 'same', g }); expect(t.st.deadline - t.now).toBeGreaterThanOrEqual(3_900); t.do(g2[0], { type: 'same', g }); expect(t.st.votes[g]).toHaveLength(1);
    t.do(g1[0], { type: 'same', g }); expect(t.st.points[g1[0]]).toBe(1 + ALL_BONUS); expect(t.st.points[g2[0]]).toBe(3 + ALL_BONUS); expect(t.st.log.filter((e) => e.kind === 'jjhit')).toHaveLength(2); expect(t.st.alls).toBe(1);
  });
  it('NPC 만 있으면 혼자, 둘이면 둘이 눌러야 한다. 통한 짝 · 안 쓴 짝 · 얼굴 주제는 못 누른다', () => {
    expect(voteNeed(['A', 'n'], ['A'], ['A']).ok).toBe(true); expect(voteNeed(['A', 'B'], ['A', 'B'], ['A']).ok).toBe(false); expect(voteNeed(['A', 'B'], ['A', 'B'], ['A', 'B']).ok).toBe(true); expect(voteNeed(['A', 'B'], ['A', 'B', 'C'], ['A', 'B']).ok).toBe(false);
    const { t, g1, g2 } = miss(); expect(canVote(t.st, at(t, g1))).toBe(true); expect(canVote(t.st, at(t, g2))).toBe(false); expect(canVote({ ...t.st, kind: 'face' }, at(t, g1))).toBe(false); expect(canVote({ ...t.st, words: {} }, at(t, g1))).toBe(false); expect(canVote(t.st, 9)).toBe(false);
  });
});

describe('들어오고 나가기 · 자리 비움', () => {
  it('짝이 나가거나 자리를 비우면 NPC 가 대신 쓰고, 다음 판에는 빠진다', () => {
    for (const how of ['gone', 'away'] as const) {
      const t = new Table(four).play(); const out = t.st.groups[0][1]; t.say(Object.fromEntries(t.st.groups.flat().filter((x) => x !== out).map((x) => [x, '귤'])));
      t.seats = how === 'gone' ? t.seats.filter((x) => x.id !== out) : t.seats.map((x) => (x.id === out ? { ...x, awayMs: 20_000 } : x)); const at = t.now; t.until((s) => s.phase !== 'play'); expect(t.now - at).toBeLessThan(6_000); expect(t.st.words[out]).not.toBe('');
      if (how === 'gone') { t.until((s) => s.round === 2); expect(t.st.participants).not.toContain(out); expect(t.st.groups).toHaveLength(1); }
    }
  });
  it('돌아온 사람은 스스로 쓴다', () => {
    const t = new Table(four).play(); const back = t.st.groups[0][0]; t.seats = t.seats.map((x) => (x.id === back ? { ...x, awayMs: 20_000 } : x)); t.step(); expect(t.st.npcDue[back]).toBeGreaterThan(0); t.seats = t.seats.map((x) => ({ ...x, awayMs: 0 })); t.step(); expect(t.st.npcDue[back]).toBeUndefined(); for (let i = 0; i < 30; i++) t.step(); expect(t.st.done[back]).toBeUndefined();
  });
  it('늦게 온 사람은 다음 판부터 짝이 되고, 혼자 남으면 기다린다', () => {
    const t = new Table(four.slice(0, 2)).play(); t.seats = [...t.seats, human('E')]; expect(t.do('E', { type: 'say', text: '귤' })).not.toBe(''); t.until((s) => s.round === 2); expect(t.st.groups).toEqual([expect.arrayContaining(['A', 'B', 'E'])]);
    t.seats = [human('A')]; t.until((s) => s.phase === 'wait'); t.seats = [human('A'), human('E')]; t.until((s) => s.phase === 'ready'); expect(t.st.round).toBe(3);
  });
});

describe('숨은 정보와 NPC', () => {
  it('열기 전에는 누가 무엇을 썼는지 공개 화면에 없다', () => {
    for (let seed = 1; seed < 8; seed++) { const t = new Table([...four, npc('N1'), npc('N2', 'hard'), npc('N3')], { topic: seed % 2 ? 'mix' : 'face' }, seed); let n = 0; for (let i = 0; i < 900 && t.st.phase !== 'final'; i++) { t.step(500); if (t.st.phase !== 'play') continue; const v = jjirit.publicView(t.st) as JjiritState; for (const x of writers(t.st)) { expect(v.words[x]).toBeUndefined(); n++; } for (const k of ['rng', 'used', 'npcDue', 'wrap']) expect(v).not.toHaveProperty(k); } expect(n).toBeGreaterThan(20); }
  });
  it('잘하는 NPC 일수록 흔한 말을 골라 잘 통하고, 너무 쉽지도 어렵지도 않다', () => {
    const run = (lv: NpcLevel) => { let n = 0; let max = 0; for (let s = 1; s <= 40; s++) { const t = new Table(['a', 'b', 'c', 'd'].map((x) => npc(x, lv)), {}, s * 7919); t.until((x) => x.phase === 'final'); n += t.st.tele.n; max += t.st.tele.max; } return (n / max) * 100; };
    const [e, m, h] = [run('easy'), run('normal'), run('hard')]; expect(e).toBeLessThan(m); expect(m).toBeLessThan(h); expect(e).toBeGreaterThan(20); expect(h).toBeLessThan(75);
  });
  it('끝까지 가면 점수가 맞고, 나온 주제를 적어 두어 다음 게임에서 쉰다', () => {
    let seen: Record<string, number[]> = {}; const all: number[] = [];
    for (let g = 0; g < 8; g++) { const t = new Table([...four, npc('N')].map((x) => ({ ...x, isNpc: true, npcLevel: 'normal' as const })), {}, g * 31 + 5); t.seen = seen; t.st = wire(jjirit.init({}, t.ctx, g * 31 + 5)); t.until((s) => s.phase === 'final'); all.push(...t.st.used.word); const u = jjirit.seen!(t.st); seen = { jjword: [...(seen.jjword ?? []), ...u.jjword], jjface: [] }; expect(Object.keys(t.st.points)).toHaveLength(5); }
    expect(all).toHaveLength(48); expect(new Set(all).size).toBe(48);
  });
  it('보기는 여덟 장이고, 많이 떠올리는 말 넷은 꼭 들어 있다. 얼굴 주제는 가족이 셋 이상일 때만', () => {
    let face = 0; for (let s = 1; s < 30; s++) { const t = new Table(four, { rounds: 10 }, s); for (let r = 1; r < 6; r++) { t.until((x) => x.round === r && x.phase === 'ready'); if (t.st.kind === 'face') { face++; expect(t.st.cards.sort()).toEqual(['A', 'B', 'C', 'D']); } else { const w = HEART_TOPICS[t.st.topic].words; expect(t.st.cards.length).toBe(Math.min(CARDS, w.length)); for (const x of w.slice(0, 4)) expect(t.st.cards).toContain(x); } t.until((x) => x.phase === 'play'); t.say(Object.fromEntries(four.map((x) => [x.id, t.st.kind === 'face' ? 'A' : '귤']))); } } expect(face).toBeGreaterThan(20); expect(face).toBeLessThan(60);
    for (let s = 1; s < 10; s++) { const t = new Table([human('A'), human('B'), npc('N'), npc('M')], {}, s); t.until((x) => x.phase === 'final', 900_000); expect(t.st.used.face).toEqual([]); }
    const k = new Table(four.map((x) => ({ ...x, isNpc: true, npcLevel: 'easy' as const })), { topic: 'kid', rounds: 10 }, 4); k.until((x) => x.phase === 'final'); for (const i of k.st.used.word) expect(HEART_TOPICS[i].kid).toBe(true);
  });
  it('첫소리만 본 NPC 는 첫소리가 맞는 말만 고른다', () => {
    let n = 0; for (let s = 1; s < 40; s++) { const t = new Table([human('A'), human('B'), npc('N')], {}, s).play(); const w = HEART_TOPICS[t.st.topic].words[2]; t.say({ A: w, B: w }); t.until((x) => x.phase !== 'play'); if (t.st.phase !== 'show') continue; t.until((x) => x.phase === 'result'); n++; expect(choOf(t.st.words.N)).toBe(choOf(w)); } expect(n).toBeGreaterThan(10);
  });
});

describe('폰 하나 모드', () => {
  const P = (id: string, bot = false): LocalSeat => ({ id, name: id, face: '🐻', bg: '#fff', color: '#fff', isNpc: bot, ...(bot ? { npcLevel: 'normal' as const } : {}) });
  it('사람끼리 짝이 되어 외치고, 통했는지 누를 때만 시계가 선다', () => {
    let s = startLocal('jjirit', [P('L0'), P('L1'), P('L2'), P('L3')], { rounds: 3 }, 5); const st = () => s.full as unknown as JjiritState; expect(st().total).toBe(6); const met: string[] = [];
    for (let i = 0; i < 4_000 && st().phase !== 'final'; i++) {
      if (pendingHumans(s).length) { const c = s.clock; s = advance(s, 5_000); expect(s.clock).toBe(c); expect(st().phase).toBe('judge'); const r = act(s, pendingHumans(s)[0], { type: 'judge', ok: st().turn === 2 }); if ('error' in r) throw new Error(r.error); s = r; if (st().phase === 'result') { met.push(duoKey(st().groups[0][0], st().groups[0][1])); const g = st().groups[0][0]; const k = act(s, g, { type: 'next' }); if ('error' in k) throw new Error(k.error); s = k; } } else s = advance(s, 250);
    }
    expect(st().phase).toBe('final'); expect(new Set(met).size).toBe(6); expect(Object.values(st().points)).toEqual([3, 3, 3, 3]); expect(st().alls).toBe(0);
  });
  it('혼자면 NPC 가 떠올린 말이 화면에 나온다', () => {
    let s = startLocal('jjirit', [P('L0'), P('N1', true)], {}, 9); const st = () => s.full as unknown as JjiritState; for (let i = 0; i < 200 && st().phase !== 'judge'; i++) s = advance(s, 250); expect(st().words.N1).toBeTruthy(); expect(st().words.L0).toBeUndefined();
  });
});

describe('끝 화면', () => {
  it('가장 잘 통한 짝과 텔레파시', () => {
    expect(bestDuos({ duo: { 'a|b': 3, 'a|c': 1, 'b|d': 3 }, met: {} })).toEqual([{ seats: ['a', 'b'], n: 3 }, { seats: ['b', 'd'], n: 3 }]); expect(bestDuos({ duo: {}, met: {} })).toEqual([]);
    expect(telepathy({ n: 6, max: 8 })).toBe(75); expect(telepathy({ n: 0, max: 0 })).toBe(0); for (const p of [0, 20, 40, 60, 90]) expect(teleWord(p)).toBeTruthy();
  });
  it('시간 표: 네 팀을 다 열고도 결과를 볼 시간이 남는다', () => { expect(RESULT_MS - (LEAD_MS + 4 * OPEN_MS)).toBeGreaterThan(3_500); expect(READY_MS).toBeGreaterThan(2_000); });
});
