// 몸으로 말해요: 낱말 묶음 · 숨은 정보 · 누가 누르나 · 편의 크기 · 드나드는 사람 · 점수 · 폰 하나 모드
import { describe, expect, it } from 'vitest';
import { BODY_TOPICS, bodyPool, bodyWord, topicOfWord } from '../../src/data/bodyWords';
import {
  BODY_DEFAULTS, COUNT_MS, LATE_MS, LEVELS, READY_MS, REVIEW_MS, SHORT_TURNS, TEAM_MS, TWISTS, bodytalk, guessersOf, maySee, passesLeft, type BodyAction, type BodySettings, type BodyState, type Level,
} from '../../src/engine/bodytalk';
import type { Seen } from '../../src/engine/fresh';
import { catOf, GAMES } from '../../src/engine/registry';
import { cardsFor } from '../../src/engine/ruleCards';
import { isError, type SeatInfo } from '../../src/engine/types';
import { act, advance, LOCAL_GAMES, pendingHumans, startLocal, viewOf, type LocalSeat, type LocalSession } from '../../src/local/session';

type Any = Record<string, any>;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: 'normal' });
const P = (ids: string) => [...ids].map((x) => human(x));
/** 심판 흉내. 상태는 늘 Firebase 를 다녀온 모양으로 */
class Body {
  now = 1_000_000; st: BodyState; seen: Seen = {};
  constructor(public seats: SeatInfo[], s: Partial<BodySettings> = {}, seed = 5, seen: Seen = {}) { this.seen = seen; this.st = this.wash(bodytalk.init({ ...BODY_DEFAULTS, ...s }, this.ctx(), seed)); }
  ctx() { return { now: this.now, seats: this.seats, chips: {}, seen: this.seen }; }
  wash(x: BodyState) { return (this.st = bodytalk.normalize(JSON.parse(JSON.stringify(x)))); }
  run(ms: number, step = 500) { for (let t = 0; t < ms; t += step) { this.now += step; const n = bodytalk.tick(this.st, this.ctx()); if (n) this.wash(n); } return this; }
  until(p: BodyState['phase'], max = 300_000) { for (let t = 0; t < max && this.st.phase !== p; t += 500) this.run(500); expect(this.st.phase).toBe(p); return this; }
  act(seat: string, a: BodyAction): string | null { const r = bodytalk.apply(this.st, seat, a, this.ctx()); if (isError(r)) return r.error; this.wash(r); return null; }
  team() { if (this.st.phase === 'team') expect(this.act(this.st.participants[0], { type: 'begin' })).toBeNull(); return this; }
  /** 몸짓을 시작한 데까지 */
  play(level: Level = 1) { this.team(); expect(this.act(this.st.actor, { type: 'go', level })).toBeNull(); return this.until('play', 5_000); }
  hit(seat = this.st.judge || this.st.actor, who = this.st.s.side === 'each' ? guessersOf(this.st)[0] : undefined) { return this.act(seat, { type: 'hit', n: this.st.n, ...(who ? { seat: who } : {}) }); }
  next() { this.until('review'); expect(this.act(this.st.actor, { type: 'next' })).toBeNull(); return this; }
}

describe('낱말 묶음', () => {
  it('겹치는 낱말이 없고, 낱말마다 그림이 있고, 어느 주제 어느 어려움이든 넉넉하다', () => {
    const all = BODY_TOPICS.flatMap((t) => t.words.flat()); expect(all.length).toBeGreaterThan(450); expect(new Set(all.map((w) => w.text)).size).toBe(all.length); expect(new Set(all.map((w) => w.id)).size).toBe(all.length);
    for (const w of all) { expect(w.emoji, w.text).toMatch(/\p{Extended_Pictographic}/u); expect(w.text).toMatch(/^[가-힣0-9 ,!?]+$/); expect(w.text.length, w.text).toBeLessThanOrEqual(20); expect(bodyWord(w.id)).toBe(w); expect(topicOfWord(w.id)!.words[w.level]).toContain(w); }
    for (const t of ['mix', ...BODY_TOPICS.map((x) => x.id)]) for (const l of [0, 1, 2] as const) expect(bodyPool(t, l).length, `${t} ${l}`).toBeGreaterThanOrEqual(12);
  });
  it('쉬운 낱말은 아이가 한눈에 읽게 짧다', () => { for (const w of bodyPool('mix', 0)) expect(w.text.length, w.text).toBeLessThanOrEqual(10); });
  it('고른 어려움에서 나오고, 한 판에서도 다음 판에서도 같은 낱말이 안 나온다', () => {
    for (const lv of [0, 1, 2] as const) {
      let seen: Seen = {}; const got: number[] = [];
      for (let g = 0; g < 2; g++) { const b = new Body(P('ABCD'), { pass: 99 }, 9 + g, seen).play(lv); for (let i = 0; i < 30; i++) { expect(bodyWord(b.st.word)!.level).toBe(lv); got.push(b.st.word); b.act(b.st.judge, { type: i % 3 ? 'hit' : 'pass', n: b.st.n }); } seen = bodytalk.seen!(b.st)!; }
      expect(new Set(got).size).toBe(got.length);
    }
  });
  it('주제를 고르면 그 주제만, 섞어서면 여러 주제가 섞인다', () => {
    const run = (topic: string) => { const b = new Body(P('ABCD'), { topic }).play(0); const t: string[] = []; for (let i = 0; i < 12; i++) { t.push(topicOfWord(b.st.word)!.id); b.hit(); } return t; };
    expect(new Set(run('animal'))).toEqual(new Set(['animal'])); const mix = run('mix'); expect(new Set(mix).size).toBeGreaterThan(4); expect(mix.some((x, i) => i && x === mix[i - 1])).toBe(false);
  });
});

describe('숨은 정보', () => {
  const pub = (b: Body) => JSON.stringify(bodytalk.publicView(b.st));
  it('낱말은 몸짓하는 사람과 상대 편에게만 간다. 모두가 보는 것에는 없다', () => {
    const b = new Body([...P('ABCDE'), human('W', { role: 'spectator' })], {}).play(2); const text = bodyWord(b.st.word)!.text;
    for (const x of 'ABCDEW') { const v = bodytalk.privateView(b.st, x) as Any | null; if (maySee(b.st, x)) expect(v!.word).toBe(b.st.word); else expect(v).toBeNull(); }
    for (const g of guessersOf(b.st)) expect(maySee(b.st, g)).toBe(false); expect(maySee(b.st, 'W')).toBe(false); expect(maySee(b.st, b.st.judge)).toBe(true);
    // 낱말만 바꿔도 모두에게 가는 것은 글자 하나 안 달라진다 (주제는 일부러 알려 준다)
    const same = topicOfWord(b.st.word)!.words[2].find((w) => w.id !== b.st.word)!; const before = pub(b); b.st = { ...b.st, word: same.id, used: {}, rng: 1 }; expect(pub(b)).toBe(before); expect(before).not.toContain(text); expect(before).not.toContain('"used"');
  });
  it('셋 세는 동안에도 맞힐 사람에게는 주제조차 안 간다', () => { const b = new Body(P('ABCD')).team(); b.act(b.st.actor, { type: 'go', level: 1 }); expect(b.st.phase).toBe('count'); expect(JSON.parse(pub(b)).hint).toBe(''); expect(bodytalk.privateView(b.st, b.st.actor)).toMatchObject({ word: b.st.word }); });
  it('저마다면 몸짓하는 사람만 본다', () => { const b = new Body(P('ABC')).play(); for (const x of 'ABC') expect(maySee(b.st, x)).toBe(x === b.st.actor); });
});

describe('누르기', () => {
  it('상대 편 한 사람과 몸짓하는 사람만 누른다. 둘이 같이 눌러도 한 번만 센다', () => {
    const b = new Body(P('ABCDEF')).play(); const { n, judge, actor } = b.st; expect(b.st.sides[judge]).not.toBe(b.st.sides[actor]);
    for (const x of 'ABCDEF') if (x !== judge && x !== actor) expect(b.act(x, { type: 'hit', n })).toMatch(/누르는 사람만/);
    expect(b.act(judge, { type: 'hit', n })).toBeNull(); expect(b.act(actor, { type: 'hit', n })).toBeNull(); expect(b.act(judge, { type: 'pass', n })).toBeNull();
    expect(b.st.done).toHaveLength(1); expect(b.st.n).toBe(n + 1);
  });
  it('통과는 정한 만큼만. 마음껏이면 계속', () => {
    const b = new Body(P('ABCD'), { pass: 1 }).play(); expect(passesLeft(b.st)).toBe(1); expect(b.act(b.st.judge, { type: 'pass', n: b.st.n })).toBeNull(); expect(b.act(b.st.judge, { type: 'pass', n: b.st.n })).toMatch(/다 썼어요/); expect(b.hit()).toBeNull();
    const c = new Body(P('ABCD'), { pass: 99 }).play(); for (let i = 0; i < 20; i++) expect(c.act(c.st.judge, { type: 'pass', n: c.st.n })).toBeNull(); expect(c.st.done).toHaveLength(20);
  });
  it('끝나는 순간에 누른 「맞혔다」는 받아 주고, 더 늦으면 안 받는다', () => {
    for (const [late, ok] of [[1_000, true], [LATE_MS + 500, false]] as const) { const b = new Body(P('ABCD')).play(); const { n, judge } = b.st; b.until('review'); b.now = b.st.phaseAt + late; b.act(judge, { type: 'hit', n }); expect(b.st.done.at(-1)).toMatchObject({ ok, last: true }); }
  });
  it('차례가 끝나면 잘못 누른 것을 누구나 고친다. 고친 대로 점수가 된다', () => {
    const b = new Body(P('ABCD')).play(2); b.hit(); b.hit(); b.act(b.st.judge, { type: 'pass', n: b.st.n }); b.until('review'); const k = b.st.sides[b.st.actor]; const other = guessersOf(b.st)[0];
    b.act(other, { type: 'fix', i: 0, ok: false }); b.act(other, { type: 'fix', i: 2, ok: true }); b.act(other, { type: 'fix', i: 3, ok: true }); b.act(other, { type: 'next' });
    expect(b.st.score[k]).toBe(3 * LEVELS[2].pts); expect(b.st.score[1 - k]).toBe(0); expect(b.st.phase).toBe('ready');
  });
  it('이상한 값을 보내도 안 깨진다', () => {
    const b = new Body(P('ABCD')).team(); for (const a of [{ type: 'go', level: 7 }, { type: 'go' }, { type: 'x' }, {}, null, { type: 'fix', i: 99, ok: true }, { type: 'move', seat: 'zz' }] as unknown as BodyAction[]) { b.act(b.st.actor, a); expect(b.st.phase).toBe('ready'); }
    b.play(); const n = b.st.n; for (const a of [{ type: 'hit' }, { type: 'hit', n: '1' }, { type: 'pass', n: -1 }] as unknown as BodyAction[]) b.act(b.st.judge, a); expect(b.st.n).toBe(n); expect(b.act('없는 사람', { type: 'hit', n })).toMatch(/다음 차례/);
  });
});

describe('점수', () => {
  it('저마다: 몸짓한 사람과 맞힌 사람이 같이 받고, 어려울수록 많이 받는다', () => {
    const b = new Body(P('ABC')); expect(b.st.s.side).toBe('each'); const turns: number[] = [];
    for (const lv of [0, 1, 2] as const) { b.play(lv); const me = b.st.actor; const [x, y] = guessersOf(b.st); const was = { ...b.st.points }; b.hit(me, x); b.hit(me, x); b.hit(me, y); expect(b.act(me, { type: 'hit', n: b.st.n, seat: me })).toMatch(/골라/); expect(b.act(me, { type: 'hit', n: b.st.n })).toMatch(/골라/); b.next(); const p = LEVELS[lv].pts; expect([b.st.points[me] - was[me], b.st.points[x] - was[x], b.st.points[y] - was[y]]).toEqual([3 * p, 2 * p, p]); turns.push(lv); }
    expect(b.st.phase).toBe('final'); expect(b.st.log.at(-1)).toMatchObject({ kind: 'btwin' });
  });
  it('두 편: 이긴 편이 모두 1등이다. 비기면 모두 비긴다', () => {
    const b = new Body(P('ABCD')); b.team(); const win = b.st.sides[b.st.actor]; while (b.st.phase !== 'final') { b.play(); if (b.st.sides[b.st.actor] === win) b.hit(); b.next(); }
    const winners = [...'ABCD'].filter((x) => b.st.sides[x] === win); expect(b.st.log.at(-1)).toMatchObject({ kind: 'btwin', seats: winners, n: 4 }); expect(b.st.points).toEqual(Object.fromEntries([...'ABCD'].map((x) => [x, winners.includes(x) ? 4 : 0])));
    const d = new Body(P('ABCD')); while (d.st.phase !== 'final') { d.play(); d.hit(); d.next(); } expect(d.st.log.at(-1)?.seats ?? []).toEqual([]);
  });
});

describe('편 나누기', () => {
  it('넷부터 두 편, 둘 셋은 저마다, 혼자면 기다린다. NPC 는 안 센다', () => {
    expect(new Body(P('ABCD')).st.phase).toBe('team'); for (const ids of ['AB', 'ABC']) expect(new Body([...P(ids), npc('n'), npc('m')]).st).toMatchObject({ phase: 'ready', participants: [...ids], s: { side: 'each' } });
    const b = new Body([...P('A'), npc('n')]); expect(b.st.phase).toBe('wait'); b.run(60_000); expect(b.st.phase).toBe('wait'); b.seats = [...b.seats, human('B')]; b.run(500); expect(b.st.phase).toBe('ready');
    expect(new Body(P('ABCDE'), { side: 'each' }).st.phase).toBe('ready');
  });
  it('사람을 눌러 편을 옮기고 섞는다. 한 편에 둘은 있어야 시작한다', () => {
    const b = new Body(P('ABCD')); const k = b.st.sides.A; expect(b.act('B', { type: 'move', seat: 'A' })).toBeNull(); expect(b.st.sides.A).toBe(1 - k); expect(b.act('B', { type: 'begin' })).toMatch(/두 명/);
    b.act('C', { type: 'mix' }); expect([...'ABCD'].filter((x) => b.st.sides[x] === 0)).toHaveLength(2); expect(b.act('D', { type: 'begin' })).toBeNull(); expect(b.st.phase).toBe('ready');
  });
  it('아무도 안 눌러도 시작하고, 한쪽에 몰아 두었으면 둘은 되게 맞춘다', () => { const b = new Body(P('ABCD')); for (const x of 'ABCD') if (b.st.sides[x]) b.act('A', { type: 'move', seat: x }); b.run(TEAM_MS + 31_000); expect(b.st.phase).not.toBe('team'); expect([...'ABCD'].filter((x) => b.st.sides[x] === 1)).toHaveLength(2); });
  it('편의 크기가 달라도 차례 수는 같다. 모두 한 번은 몸짓하고, 작은 편은 돌아가며 한 번 더 한다', () => {
    for (const ids of ['ABCDE', 'ABCDEFG']) {
      const b = new Body(P(ids)); const by: string[] = []; const side: number[] = []; while (b.st.phase !== 'final') { b.play(0); by.push(b.st.actor); side.push(b.st.sides[b.st.actor]); b.next(); }
      expect(side.filter((k) => k === 0)).toHaveLength(side.length / 2); side.forEach((k, i) => i && expect(k).not.toBe(side[i - 1])); expect(new Set(by).size).toBe(ids.length); for (const x of ids) expect(by.filter((y) => y === x).length).toBeLessThanOrEqual(2); expect(b.st.total).toBe(by.length);
    }
    // 둘과 다섯으로 나눠도
    const b = new Body(P('ABCDEFG')); for (const x of 'ABCDEFG') if (b.st.sides[x] === 1) b.act('A', { type: 'move', seat: x }); b.act('A', { type: 'move', seat: 'F' }); b.act('A', { type: 'move', seat: 'G' }); b.team(); expect(b.st.total).toBe(10);
  });
  it('누르는 사람도 상대 편에서 돌아가며 한다', () => { const b = new Body(P('ABCDEF')); const j: string[] = []; while (b.st.phase !== 'final') { b.play(0); j.push(b.st.judge); b.next(); } expect(new Set(j).size).toBe(6); });
  it('짧게: 편마다 두 차례. 저마다면 한 번씩', () => { const b = new Body(P('ABCDEFGH'), { laps: 0 }).team(); expect(b.st.total).toBe(SHORT_TURNS * 2); const c = new Body(P('ABC'), { laps: 0 }); expect(c.st.total).toBe(3); });
});

describe('드나드는 사람', () => {
  it('몸짓할 사람이 자리에 없으면 기다렸다가 같은 편의 다른 사람이 한다. 나가면 바로', () => {
    const b = new Body(P('ABCDEF')).team(); const first = b.st.actor; const k = b.st.sides[first]; b.seats = b.seats.map((x) => (x.id === first ? { ...x, awayMs: 60_000 } : x)); b.run(READY_MS + 1_000); expect(b.st.phase).toBe('ready'); expect(b.st.actor).not.toBe(first); expect(b.st.sides[b.st.actor]).toBe(k);
    const second = b.st.actor; b.seats = b.seats.filter((x) => x.id !== second); b.run(1_000); expect(b.st.actor).not.toBe(second); expect(b.st.sides[b.st.actor]).toBe(k); expect(b.st.round).toBe(1);
  });
  it('자리에 있는데 안 누르면 쉬움으로 시작한다', () => { const b = new Body(P('ABCD')).team(); b.run(READY_MS + 1_000); expect(b.st).toMatchObject({ phase: 'count', level: 0 }); });
  it('몸짓하다 나가면 그 차례를 끝내고, 맞힌 것은 센다', () => { const b = new Body(P('ABCDE')).play(); const k = b.st.sides[b.st.actor]; b.hit(); b.seats = b.seats.filter((x) => x.id !== b.st.actor); b.run(500); expect(b.st.phase).toBe('review'); b.run(REVIEW_MS + 500); expect(b.st.score[k]).toBe(2); });
  it('누르는 사람이 나가도 몸짓하는 사람이 누를 수 있다', () => { const b = new Body(P('ABCDE')).play(); b.seats = b.seats.filter((x) => x.id !== b.st.judge); b.run(500); expect(b.st.phase).toBe('play'); expect(b.hit(b.st.actor)).toBeNull(); expect(b.st.done).toHaveLength(1); });
  it('넷이 안 남으면 거기까지의 점수로 끝난다. 나간 사람의 점수도 남는다', () => { const b = new Body(P('ABCD')).play(); b.hit(); b.until('review'); b.seats = b.seats.slice(0, 3); b.run(REVIEW_MS + 1_000); expect(b.st.phase).toBe('final'); expect(Object.keys(b.st.points)).toHaveLength(4); });
  it('늦게 온 사람은 다음 차례부터, 사람이 적은 편으로. 저마다에서도 혼자 몰아서 하지 않는다', () => {
    const b = new Body(P('ABCDE')).play(); b.seats = [...b.seats, human('Z')]; b.run(500); expect(b.act('Z', { type: 'hit', n: b.st.n })).toMatch(/다음 차례/); expect(bodytalk.privateView(b.st, 'Z')).toBeNull(); b.next(); expect(b.st.participants).toContain('Z'); expect([...'ABCDEZ'].filter((x) => b.st.sides[x] === 0)).toHaveLength(3);
    const c = new Body(P('ABC'), { laps: 2 }); for (let i = 0; i < 4; i++) { c.play(0); c.next(); } c.seats = [...c.seats, human('Z')]; const by: string[] = []; while (c.st.phase !== 'final') { c.play(0); by.push(c.st.actor); c.next(); } expect(by.filter((x) => x === 'Z')).toHaveLength(1);
  });
  it('쉬는 사람은 빠지고, 돌아오면 다시 낀다', () => { const b = new Body(P('ABCDE')).play(0); b.seats = b.seats.map((x) => (x.id === 'E' ? { ...x, brb: true, awayMs: 400_000 } : x)); b.next(); expect(b.st.participants).not.toContain('E'); b.seats = P('ABCDE'); b.play(0).next(); expect(b.st.participants).toContain('E'); });
  it('아무도 아무것도 안 눌러도 끝까지 간다', () => { for (const ids of ['AB', 'ABC', 'ABCD', 'ABCDEFGH']) { const b = new Body(P(ids), { laps: 2 }); b.until('final', 90 * 60_000); expect(b.st.hist.length).toBe(b.st.round); expect(b.st.log.at(-1)).toMatchObject({ kind: 'btwin', n: 0 }); } });
  it('제멋대로 드나들고 눌러도 안 깨진다', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let r = seed * 7919; const rnd = (n: number) => (r = (r * 48271) % 2147483647) % n; const b = new Body(P('ABCDEF'), { side: seed % 3 ? 'team' : 'each', laps: seed % 4, twist: seed % 2 ? 'on' : 'off' }, seed); let i = 0;
      for (; i < 9_000 && b.st.phase !== 'final'; i++) {
        b.run(500); const x = 'ABCDEFG'[rnd(7)]; const k = rnd(60);
        if (k === 0) b.seats = b.seats.some((s) => s.id === x) ? b.seats.filter((s) => s.id !== x) : [...b.seats, human(x)]; if (k === 1) b.seats = b.seats.map((s) => (s.id === x ? { ...s, awayMs: s.awayMs ? 0 : 60_000 } : s));
        if (k > 40) b.act(x, ([{ type: 'go', level: rnd(3) }, { type: 'hit', n: b.st.n, seat: 'ABCDEFG'[rnd(7)] }, { type: 'pass', n: b.st.n }, { type: 'next' }, { type: 'begin' }, { type: 'mix' }, { type: 'move', seat: x }, { type: 'fix', i: rnd(4), ok: !!rnd(2), seat: 'A' }] as BodyAction[])[rnd(8)]);
        if (b.st.phase === 'play') { expect(b.st.word).toBeGreaterThanOrEqual(0); if (b.st.s.side === 'team') for (const g of guessersOf(b.st)) expect(bodytalk.privateView(b.st, g)).toBeNull(); }
        if (b.seats.filter((s) => s.role === 'player').length < 2 && b.st.phase === 'wait') b.seats = P('ABCDEF');
      }
      expect(b.st.phase, `seed ${seed}`).toBe('final'); for (const v of Object.values(b.st.points)) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('몸짓 약속 · 룰 카드 · 그 밖', () => {
  it('켜면 차례마다 약속이 하나씩, 바로 앞과 다르게', () => { const b = new Body(P('ABC'), { twist: 'on', laps: 3 }); let was = ''; while (b.st.phase !== 'final') { expect(TWISTS.some((t) => t.id === b.st.twist)).toBe(true); expect(b.st.twist).not.toBe(was); was = b.st.twist; b.play(0); b.next(); } expect(new Body(P('ABC')).st.twist).toBe(''); });
  it('셋 세기와 한 차례의 길이', () => { const b = new Body(P('ABCD'), { time: 45 }).team(); b.act(b.st.actor, { type: 'go', level: 0 }); expect(b.st.deadline - b.st.phaseAt).toBe(COUNT_MS); b.until('play'); expect(b.st.deadline - b.st.phaseAt).toBe(45_000); });
  it('파티 게임이고, 꼴찌가 고를 룰 카드가 있다. 카드를 골라도 끝까지 간다', () => {
    expect(catOf('bodytalk')).toBe('party'); const cards = cardsFor('bodytalk', BODY_DEFAULTS as unknown as Any); expect(cards.length).toBeGreaterThanOrEqual(3); const R = GAMES.bodytalk;
    for (const c of cards) { let now = 1_000; const ctx = () => ({ now, seats: P('ABCD'), chips: {} }); let st = R.normalize(JSON.parse(JSON.stringify(R.init({ ...BODY_DEFAULTS, _card: c.id }, ctx(), 3)))) as Any; while (st.phase !== 'final' && now < 5_000_000) { now += 1_000; st = (R.tick(st as never, ctx()) as Any) ?? st; } expect(st.phase, c.id).toBe('final'); }
  });
});

describe('폰 하나 모드', () => {
  const seats = (n: number, npcs = 0): LocalSeat[] => [...'ABCDEFGH'].slice(0, n + npcs).map((id, i) => ({ id, name: id, face: '🐻', bg: '#fff', color: '#000', isNpc: i >= n }));
  const ok = (r: LocalSession | { error: string }): LocalSession => { if ('error' in r) throw new Error(r.error); return r; };
  it.each([2, 3, 4, 5, 8])('%s 명이 폰 하나로 끝까지 한다. 고르는 동안은 시계가 서고, 몸짓하는 동안은 흐른다', (n) => {
    expect(LOCAL_GAMES).toContain('bodytalk'); let s = startLocal('bodytalk', seats(n, 1), {}, 7); let hits = 0; const stood = new Set<string>();
    for (let i = 0; i < 5_000 && (s.full as Any).phase !== 'final'; i++) {
      const st = s.full as unknown as BodyState; const who = pendingHumans(s)[0];
      if (who) { const t = s.clock; stood.add(st.phase); s = advance(s, 60_000); expect(s.clock).toBe(t); s = ok(act(s, who, st.phase === 'team' ? { type: 'begin' } : st.phase === 'ready' ? { type: 'go', level: i % 3 } : { type: 'next' })); continue; }
      if (st.phase === 'play' && i % 7 === 0) { const g = guessersOf(st)[0]; s = ok(act(s, st.actor, { type: 'hit', n: st.n, ...(st.s.side === 'each' ? { seat: g } : {}) })); hits++; } else s = advance(s, 1_000);
      if ((s.full as Any).phase === 'play') { const v = viewOf(s, (s.full as Any).actor) as Any; expect(v.mine?.word ?? v.word ?? (s.full as Any).word).toBe((s.full as Any).word); }
    }
    expect((s.full as Any).phase).toBe('final'); expect(hits).toBeGreaterThan(n); expect([...stood].sort()).toEqual(n >= 4 ? ['ready', 'review', 'team'] : ['ready', 'review']);
  });
});
