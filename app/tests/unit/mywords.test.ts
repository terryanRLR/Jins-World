import { describe, expect, it } from 'vitest';
import { TOPICS, topicOf } from '../../src/data/topics';
import {
  DRAW_POINT, MYWORDS_DEFAULTS, OWNER_POINT, READY_MS, TOPIC_MS, WORD_MAX, WRITE_MS, cleanWord, drawable, gainsOf, mywords, npcGuess, planTurns, topicsFor, withAlso, wordOk, type MywordsAction, type MywordsSettings, type MywordsState,
} from '../../src/engine/mywords';
import { canDoodle, isRight, npcPlan, planAt, EMPTY_PIC, plain } from '../../src/engine/mini/draw';
import { picker } from '../../src/engine/mini/pick';
import { RULE_CARDS, standings } from '../../src/engine/ruleCards';
import { isError, type Ctx, type NpcLevel, type SeatInfo } from '../../src/engine/types';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const human = (id: string): SeatInfo => ({ id, name: id, online: true, role: 'player' } as unknown as SeatInfo);
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ ...human(id), isNpc: true, npcLevel } as SeatInfo);
class Table {
  now = 1_000_000; st: MywordsState;
  constructor(public seats: SeatInfo[], s: Partial<MywordsSettings> = {}, seed = 5) { this.st = mywords.normalize(mywords.init({ ...MYWORDS_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx(): Ctx { return { now: this.now, seats: this.seats, chips: Object.fromEntries(this.seats.map((x) => [x.id, { n: 100, debt: 0 }])) } as unknown as Ctx; }
  wash(x: MywordsState) { this.st = mywords.normalize(JSON.parse(JSON.stringify(x))); return this; }
  tick(ms = 500) { this.now += ms; const n = mywords.tick(this.st, this.ctx()); if (n) this.wash(n); return this; }
  run(ms: number) { for (let t = 0; t < ms; t += 500) this.tick(); return this; }
  until(f: (s: MywordsState) => boolean, ms = 900_000) { for (let t = 0; t < ms && !f(this.st); t += 500) this.tick(); expect(f(this.st)).toBe(true); return this; }
  act(seat: string, a: Any): string | null { const r = mywords.apply(this.st, seat, a as MywordsAction, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
}
const three = () => [human('A'), human('B'), human('C')];
/** 주제 고르고 셋이 낱말을 내서 첫 사람이 낱말을 받은 데까지 */
const dealt = (s: Partial<MywordsSettings> = {}, seed = 5) => { const t = new Table(three(), s, seed); t.act(t.st.chooser, { type: 'topic', id: t.st.choices[0] }); t.tick(2_000); t.act('A', { type: 'word', text: '떡볶이' }); t.act('B', { type: 'word', text: '우주선' }); t.act('C', { type: 'word', text: '할머니 손' }); return t; };

describe('내 낱말을 그려 줘 · 주제와 낱말', () => {
  it('주제는 스무 가지, 낱말은 짧고 안 겹치고, NPC 와 하는 주제에는 그릴 줄 아는 것이 넉넉하다', () => {
    expect(TOPICS.length).toBeGreaterThanOrEqual(20); expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
    for (const t of TOPICS) { expect(t.words.length).toBeGreaterThanOrEqual(12); expect(new Set(t.words.map(plain)).size).toBe(t.words.length); for (const w of t.words) expect([...w].length).toBeLessThanOrEqual(WORD_MAX + 2); if (!t.human) expect(drawable(t).length, t.title).toBeGreaterThanOrEqual(5); }
    expect(topicsFor(false).some((t) => t.human)).toBe(false); expect(topicsFor(true)).toHaveLength(TOPICS.length);
  });
  it('낱말 다듬기: 빈칸 · 이상한 글자, 달리 불러도 맞는 말', () => {
    expect(cleanWord('  떡  볶이| ')).toBe('떡 볶이'); expect(cleanWord('가'.repeat(30))).toHaveLength(WORD_MAX); expect(wordOk('!!', true)).not.toBeNull(); expect(wordOk('', true)).not.toBeNull(); expect(wordOk('우리 아빠', true)).toBeNull(); expect(wordOk('우리 아빠', false)).toMatch(/NPC/); expect(wordOk('사과', false)).toBeNull();
    expect(withAlso('태양')).toBe('태양|해'); expect(isRight(withAlso('태양'), '해')).toBe(true); expect(withAlso('할머니')).toBe('할머니');
  });
});

describe('점수 · 나눠 갖기', () => {
  it('빨리 맞힐수록, 많이 맞힐수록 크고 낸 사람도 조금', () => {
    const g = gainsOf({ A: 6_000, B: 48_000 }, ['A', 'B', 'E'], 'C', 'D', 60_000); expect(g.A).toBeGreaterThan(g.B); expect(g.B).toBeGreaterThanOrEqual(10); expect(g.C).toBe(Math.round((DRAW_POINT * 2) / 3)); expect(g.D).toBe(OWNER_POINT);
    expect(gainsOf({ A: 1, B: 2, E: 3 }, ['A', 'B', 'E'], 'C', 'D', 60_000).C).toBe(DRAW_POINT); expect(gainsOf({}, ['A', 'B'], 'C', 'D', 60_000)).toEqual({});
  });
  it('사람 셋 이상: 모두 한 장씩, 제 낱말은 절대 안 받는다', () => {
    for (let seed = 1; seed <= 60; seed++) for (const n of [3, 4, 6, 8]) {
      const H = [...'ABCDEFGH'].slice(0, n); const words = Object.fromEntries(H.map((x) => [x, `낱말${x}`])); const plan = planTurns(H, n < 8 ? ['N1'] : [], words, topicOf('food'), picker(seed));
      const mine = plan.filter((t) => H.includes(t.seat)); expect(mine.map((t) => t.seat).sort()).toEqual(H); for (const t of mine) { expect(t.by).not.toBe(t.seat); expect(t.w).toBe(words[t.by]); } expect(new Set(plan.map((t) => t.w)).size).toBe(plan.length); if (n === 3) expect(plan).toHaveLength(4);
    }
  });
  it('사람이 적으면: 사람은 NPC 낱말을, NPC 는 사람 낱말을 그린다. NPC 가 그릴 것은 늘 아는 그림', () => {
    for (let seed = 1; seed <= 60; seed++) for (const H of [['A'], ['A', 'B']]) for (const N of [['N1'], ['N1', 'N2', 'N3']]) {
      if (H.length + N.length < 3) continue; const words = Object.fromEntries(H.map((x, i) => [x, ['사과', '피자'][i]])); const plan = planTurns(H, N, words, topicOf('food'), picker(seed)); expect(plan).toHaveLength(4);
      for (const t of plan) { if (N.includes(t.seat)) expect(canDoodle(t.w)).toBe(true); else expect(N).toContain(t.by); } for (const x of H) expect(plan.some((t) => t.by === x && N.includes(t.seat))).toBe(true); expect(new Set(plan.map((t) => t.w)).size).toBe(4);
    }
  });
});

describe('판 흐름', () => {
  it('주제는 고르는 사람만, 셋 중에 또는 직접. 안 고르면 저절로', () => {
    const t = new Table(three()); expect(t.st.phase).toBe('topic'); const other = t.st.participants.find((x) => x !== t.st.chooser)!; expect(t.act(other, { type: 'topic', id: t.st.choices[0] })).toMatch(/다른 사람/); expect(t.act(t.st.chooser, { type: 'topic', id: 'nope' })).toMatch(/셋/); expect(t.act(t.st.chooser, { type: 'topic', text: ' ' })).not.toBeNull();
    expect(t.act(t.st.chooser, { type: 'topic', text: '할머니 댁' })).toBeNull(); expect(t.st).toMatchObject({ phase: 'write', topic: '', title: '할머니 댁' });
    const u = new Table(three()); u.run(TOPIC_MS); expect(u.st.phase).toBe('write'); expect(u.st.topic).toBe(u.st.choices[0]); const m = new Table(three(), { who: 'mix' }); expect(m.st.phase).toBe('write'); expect(m.st.chooser).toBe('');
  });
  it('낱말은 고칠 수 있고, 남이 낸 것은 못 낸다. 다 내면 바로, 안 내면 시간이 되어 넘어간다', () => {
    const t = new Table(three()); t.act(t.st.chooser, { type: 'topic', id: t.st.choices[0] }); t.tick(2_000); t.act('A', { type: 'word', text: '떡볶이' }); expect(t.act('B', { type: 'word', text: '떡 볶이' })).toMatch(/벌써/); expect(t.act('A', { type: 'word', text: '김밥' })).toBeNull(); t.act('B', { type: 'word', text: '떡볶이' }); expect(t.st.phase).toBe('write'); t.act('C', { type: 'word', text: '라면' }); expect(t.st.phase).toBe('turn'); expect(t.st.plan.map((x) => x.w).sort()).toEqual(['김밥', '떡볶이', '라면']);
    const u = new Table(three()); u.act(u.st.chooser, { type: 'topic', id: u.st.choices[0] }); u.act('A', { type: 'word', text: '김밥' }); u.run(WRITE_MS + 500); expect(u.st.phase).toBe('turn'); expect(u.st.plan).toHaveLength(3); expect(u.st.plan.every((x) => x.w)).toBe(true);
  });
  it('그리기: 받은 사람만 긋고, 낸 사람은 답할 수 없고, 다 맞히면 정답이 열린다', () => {
    const t = dealt(); const { holder, author } = t.st; const third = ['A', 'B', 'C'].find((x) => x !== holder && x !== author)!; const w = t.st.picX.word.split('|')[0];
    expect(author).not.toBe(holder); expect(t.st.pic.step).toBe('pick'); t.act(holder, { type: 'choose', i: 0 }); expect(t.st.pic.step).toBe('draw'); t.act(holder, { type: 'ink', i: 0, from: 0, h: '00', p: '00505050' }); expect(t.st.pic.ink).toHaveLength(1); t.act(third, { type: 'ink', i: 1, from: 0, h: '00', p: '00505050' }); expect(t.st.pic.ink).toHaveLength(1);
    expect(t.act(author, { type: 'guess', text: w })).toMatch(/쉿/); expect(t.act(holder, { type: 'guess', text: w })).not.toBeNull(); t.act(third, { type: 'guess', text: '이건 아니지' }); expect(t.st.pic.said).toHaveLength(1); t.tick(5_000); t.act(third, { type: 'guess', text: w }); expect(t.st.pic.step).toBe('show');
    expect(t.st.points[holder]).toBe(DRAW_POINT); expect(t.st.points[author]).toBe(OWNER_POINT); expect(t.st.points[third]).toBeGreaterThan(15); t.run(6_000); expect(t.st.pic.turn).toBe(2); expect(t.st.holder).not.toBe(holder);
  });
  it('안 누르고 있어도 저절로 시작하고, 나간 사람 차례는 건너뛴다', () => {
    const t = dealt(); t.run(READY_MS); expect(t.st.pic.step).toBe('draw'); const next = t.st.plan[1].seat; t.seats = t.seats.filter((x) => x.id !== next); t.until((s) => s.pic.turn === 3); expect(t.st.holder).toBe(t.st.plan[2].seat);
  });
  it('자리를 비우면 NPC 가 대신한다: 못 그리는 낱말이면 얼른 넘어간다', () => {
    const t = dealt(); const h = t.st.holder; t.seats = t.seats.map((x) => (x.id === h ? { ...x, online: false, away: true } as SeatInfo : x)); t.now += 0; t.until((s) => s.pic.turn >= 2 || s.pic.step === 'show', 120_000);
  });
  it('첫소리 힌트 · NPC 답은 주제 안에서 글자 수가 맞는 것', () => {
    for (let s = 1; s < 40; s++) { const p = picker(s); const pic = { ...EMPTY_PIC, ink: planAt(npcPlan('수박', p), 1), hint: 'ㅅ○', said: [{ n: 1, seat: 'x', text: '수박바' }] } as Any; const g = npcGuess(pic, topicOf('food'), 'normal', p); if (g) { expect([...g]).toHaveLength(2); expect(topicOf('food')!.words).toContain(g); } }
    let hit = 0; for (let s = 1; s <= 200; s++) { const p = picker(s); if (npcGuess({ ...EMPTY_PIC, ink: planAt(npcPlan('자전거', p), 1), hint: '○○○' } as Any, topicOf('ride'), 'normal', p) === '자전거') hit += 1; } expect(hit).toBeGreaterThan(30);
  });
  it.each([[['A'], ['N1', 'N2']], [['A', 'B'], ['N1']], [['A', 'B', 'C'], ['N1']], [[], ['N1', 'N2', 'N3']]] as [string[], string[]][])('사람 %j + NPC %j: 손을 안 대도 끝까지 간다', (H, N) => {
    for (const seed of [1, 7, 23]) { const t = new Table([...H.map(human), ...N.map((x) => npc(x))], { rounds: 2 }, seed); t.until((s) => s.phase === 'final'); expect(t.st.round).toBe(2); expect(t.st.base + t.st.total).toBeGreaterThanOrEqual(H.length ? 6 : 4); const top = Math.max(...Object.values(t.st.points)); if (top > 0) expect(Object.keys(t.st.bonus).length).toBeGreaterThan(0); expect(standings(t.st as Any)).toEqual(t.st.points); expect(mywords.tick(t.st, t.ctx())).toBeNull(); }
  });
  it('NPC 끼리: 잘하는 NPC 가 점수를 더 얻는다', () => {
    const sum: Record<string, number> = { E: 0, N: 0, H: 0 }; for (let seed = 1; seed <= 60; seed++) { const t = new Table([npc('E', 'easy'), npc('N', 'normal'), npc('H', 'hard')], { rounds: 3 }, seed * 7); t.until((s) => s.phase === 'final'); for (const x of 'ENH') sum[x] += t.st.points[x]; }
    expect(sum.H).toBeGreaterThan(sum.E);
  }, 60_000);
  it('둘뿐이면 기다리고, NPC 가 오면 시작한다', () => { const t = new Table([human('A'), human('B')]); t.run(5_000); expect(t.st.phase).toBe('wait'); t.seats.push(npc('N1')); t.tick(); expect(t.st.phase).toBe('topic'); expect(t.st.swap).toBe(false); expect(t.act(t.st.chooser, { type: 'topic', text: '아무 말' })).toMatch(/셋 이상/); });
  it('룰 카드: 힌트 적게', () => { const c = RULE_CARDS.find((x) => x.id === 'mw-hard')!; expect(c.apply({ ...MYWORDS_DEFAULTS } as Any, 'mywords')).toMatchObject({ level: 'hard' }); });
});

describe('숨은 정보', () => {
  it('공개 화면에는 낱말도, 누가 냈는지도, 다음 차례도 없다', () => {
    const t = dealt(); const seen = () => mywords.publicView(t.st) as Any; const hide = () => { const v = seen(); for (const k of ['words', 'plan', 'picX', 'rng', 'npcDue']) expect(v[k]).toBeUndefined(); const s = JSON.stringify(v); for (const w of ['떡볶이', '우주선', '할머니 손']) expect(s).not.toContain(w); };
    const { holder, author } = t.st; const third = ['A', 'B', 'C'].find((x) => x !== holder && x !== author)!; const w = t.st.picX.word.split('|')[0]; const priv = (x: string) => mywords.privateView!(t.st, x) as Any;
    hide(); expect(seen().author).toBe(''); expect(priv(holder).pic.words).toEqual([w]); expect(priv(third).pic).toMatchObject({ words: [], word: '' }); expect(priv(third).owns).toBe(false); t.act(holder, { type: 'choose', i: 0 }); hide(); expect(priv(author)).toMatchObject({ owns: true, pic: { word: w } }); expect(priv(third).pic.word).toBe(''); expect(priv(holder).pic.word).toBe(w); expect(priv('손님')).toBeNull();
    // 답에 낱말이 들어 있으면 가려서 보인다
    t.act(third, { type: 'guess', text: `${w}인가` }); hide(); t.act(third, { type: 'guess', text: w }); expect(seen()).toMatchObject({ author, pic: { word: w, step: 'show' } });
  });
});
