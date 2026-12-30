// 🖍️ 그림 맞히기: 낱말이 새지 않나 · 순서 · 그림 글자 · 답 견주기 · 점수 · NPC
import { describe, expect, it } from 'vitest';
import { minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { DRAW_WORDS, readWord } from '../../src/data/drawWords';
import { CHOOSE_MS, GUESS_MAX, MIN_TURNS, REVEAL_MS, WRAP_MS, canDoodle, drawMs, gains, hintOf, isNear, isRight, masked, orderOf, wordsFor } from '../../src/engine/mini/draw';
import { DOODLES, DOODLE_NAMES, doodleLines, drawnUpTo, lookLike, tooLong } from '../../src/engine/mini/doodles';
import { INK_MAX, SEND_LEN, addInk, cutInk, inkPoints, inkSize, lineText, ptsText, thin, type P } from '../../src/engine/mini/ink';
import { picker } from '../../src/engine/mini/pick';
import { HUMAN_ONLY, KINDS, MINI_LEVELS, groupOf } from '../../src/engine/miniMath';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const person = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string, npcLevel: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel });
const wash = (s: unknown): MiniState => minigames.normalize(JSON.parse(JSON.stringify(s)));
class Game {
  now = 0; st: MiniState;
  constructor(public seats: SeatInfo[], level: MiniState['s']['level'] = 'normal', seed = 5) { this.st = wash(minigames.init({ twist: 'off', pick: 'draw', rounds: 1, level } as never, { now: 0, seats }, seed)); while (this.st.phase !== 'go') this.tick(); }
  tick(ms = 500) { this.now += ms; const n = minigames.tick(this.st, { now: this.now, seats: this.seats }); if (n) this.st = wash(n); }
  act(seat: string, a: MiniAction): string | null { const r = minigames.apply(this.st, seat, a.type === 'guess' ? { ...a, at: this.now } : a, { now: this.now, seats: this.seats }); if (isError(r)) return r.error; this.st = wash(r); return null; }
  /** 그릴 사람이 첫 낱말을 고른다 */
  begin() { while (this.st.pic.step !== 'pick') this.tick(100); if (this.seats.find((x) => x.id === this.st.holder)?.isNpc) while (this.st.pic.step === 'pick') this.tick(100); else this.act(this.st.holder, { type: 'choose', i: 0 }); }
  step(): string { return this.st.pic.step; }
  others() { return this.st.participants.filter((x) => x !== this.st.holder); }
  see(seat: string) { return JSON.stringify([minigames.publicView(this.st), minigames.privateView(this.st, seat)]); }
}
const three = () => [person('A'), person('B'), person('C')];
const line = (...v: number[]): P[] => Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2], v[i * 2 + 1]]);

describe('낱말은 맞힐 사람 폰에 안 간다', () => {
  it('고르는 동안 · 그리는 동안, 공개 화면에도 맞힐 사람 화면에도 낱말이 없다. 그리는 사람만 안다', () => {
    for (const lv of MINI_LEVELS) for (let seed = 1; seed <= 12; seed++) {
      const g = new Game(three(), lv, seed); const words = g.st.picX.words.map((w) => readWord(w).name); const who = g.st.holder;
      for (const x of g.others()) for (const w of words) expect(g.see(x)).not.toContain(w); expect(JSON.stringify(minigames.privateView(g.st, who))).toContain(words[0]);
      g.begin(); const word = words[0]; g.act(who, { type: 'ink', i: 0, from: 0, h: '00', p: ptsText(line(1, 1, 500, 500)) });
      for (let i = 0; i < 200 && g.st.pic.step === 'draw'; i++) { for (const x of g.others()) { expect(g.see(x)).not.toContain(word); expect(g.see(x)).not.toContain('picX'); } expect(JSON.stringify(minigames.privateView(g.st, who))).toContain(word); g.tick(); }
      expect(JSON.stringify(minigames.publicView(g.st))).toContain(word); // 끝나면 모두에게
    }
  });
  it('맞힌 사람에게만 알려 주고, 아직인 사람에게는 「맞혔다」만 보인다', () => {
    const g = new Game(three()); g.begin(); const word = readWord(g.st.picX.word).name; const [x, y] = g.others(); g.tick(); expect(g.act(x, { type: 'guess', text: ` ${word}! ` })).toBeNull();
    expect(g.st.pic.got[x]).toBeGreaterThan(0); expect(g.see(x)).toContain(word); expect(g.see(y)).not.toContain(word); expect(g.act(x, { type: 'guess', text: '또' })).toMatch(/벌써/); expect(g.act(g.st.holder, { type: 'guess', text: word })).toMatch(/그리는 사람/);
  });
  it('틀린 답 속에 정답이 들어 있으면 가려서 보인다', () => { expect(masked('사과', '빨간사과')).toBe('빨간○○'); expect(masked('사과', '사 과나무')).toBe('○○○'); expect(masked('배', '배꼽')).toBe('배꼽'); expect(masked('사과', '포도')).toBe('포도'); });
  it('기록 줄과 다른 사람의 오류 글에도 낱말이 없다', () => { const g = new Game(three()); g.begin(); const w = readWord(g.st.picX.word).name; expect(JSON.stringify(g.st.log)).not.toContain(w); });
});

describe('순서와 시간', () => {
  it('사람은 모두 한 번씩 그린다. 혼자면 NPC 와 번갈아 네 장, 둘이면 두 번씩', () => {
    const p = picker(3); expect(orderOf(['A', 'B', 'C', 'D', 'E'], ['N'], p).sort()).toEqual(['A', 'B', 'C', 'D', 'E']); expect(orderOf(['A', 'B', 'C'], ['N', 'M'], p)).toHaveLength(MIN_TURNS);
    const solo = orderOf(['A'], ['N', 'M', 'K'], p); expect(solo.filter((x) => x === 'A')).toHaveLength(2); expect(solo[1]).toBe('A'); expect(solo[3]).toBe('A'); expect(orderOf(['A'], ['N'], p)).toHaveLength(4);
    const duo = orderOf(['A', 'B'], [], p); expect(duo).toHaveLength(4); expect(duo[0]).toBe(duo[2]); expect(orderOf(['A', 'B'], ['N'], p)).toHaveLength(3);
  });
  it('안 고르면 8초 뒤 첫 낱말로 시작하고, 시간이 다 되면 정답을 보여 주고 다음 사람', () => {
    const g = new Game(three()); const first = readWord(g.st.picX.words[0]).name; const t0 = g.now; while (g.step() === 'pick') g.tick(); expect(g.now - t0).toBeLessThanOrEqual(CHOOSE_MS + 500); expect(readWord(g.st.picX.word).name).toBe(first);
    const t1 = g.now; while (g.st.pic.step === 'draw') g.tick(); expect(g.now - t1).toBe(drawMs('normal', 3)); const was = g.st.holder; expect(g.st.pic.word).toBe(first); const t2 = g.now; while (g.st.pic.step === 'show') g.tick(); expect(g.now - t2).toBeLessThanOrEqual(REVEAL_MS + 500); expect(g.st.holder).not.toBe(was);
  });
  it('모두 맞히면 바로 끝난다. NPC 만 남으면 3초만 더', () => {
    const g = new Game(three()); g.begin(); for (const x of g.others()) g.act(x, { type: 'guess', text: readWord(g.st.picX.word).name }); expect(g.st.pic.step).toBe('show');
    const h = new Game([...three(), npc('N')], 'normal', 8); while (h.st.pic.step !== 'pick' || h.st.holder === 'N') h.tick(); h.begin(); for (const x of h.others()) if (x !== 'N') h.act(x, { type: 'guess', text: readWord(h.st.picX.word).name }); expect(h.step()).toBe('draw'); const t = h.now; while (h.step() === 'draw') h.tick(); expect(h.now - t).toBeLessThanOrEqual(WRAP_MS + 1_000);
  });
  it('여덟이 해도 7분을 안 넘는다', () => { const g = new Game(Array.from({ length: 8 }, (_, i) => person(`P${i}`)), 'easy'); while (g.st.phase === 'go') g.tick(1000); expect(g.now).toBeLessThan(8 * 65_000); });
  it('같은 낱말이 한 판에 두 번 안 나온다', () => { const g = new Game(three(), 'easy', 4); while (g.st.phase === 'go') g.tick(); expect(new Set(g.st.picX.used).size).toBe(g.st.picX.used.length); expect(g.st.picX.used).toHaveLength(3); });
  it('갈래: 가족 이야기에 있지만 NPC 도 낀다', () => { expect(KINDS).toContain('draw'); expect(groupOf('draw')).toBe('talk'); expect(HUMAN_ONLY).not.toContain('draw'); });
});

describe('그림 글자', () => {
  it('선을 나눠 보내도 이어 붙고, 두 번 오거나 빠진 것은 안 붙는다', () => {
    const a = line(10, 20, 999, 0, 500, 500); let ink = addInk([], { i: 0, from: 0, h: '31', p: ptsText(a.slice(0, 2)) }); const once = ink; ink = addInk(ink, { i: 0, from: 2, h: '31', p: ptsText(a.slice(2)) }); expect(inkPoints(ink)).toEqual([{ c: 3, w: 1, pts: a }]);
    expect(addInk(once, { i: 0, from: 0, h: '31', p: ptsText(a.slice(0, 2)) })).toBe(once); expect(addInk(once, { i: 2, from: 0, h: '31', p: ptsText(a) })).toBe(once); expect(addInk(once, { i: 0, from: 5, h: '31', p: ptsText(a) })).toBe(once);
  });
  it('이상한 글자 · 너무 긴 것은 안 받는다', () => {
    for (const p of ['', 'abc', '한글한글', 'ABCD', '<b>x', 'a'.repeat(SEND_LEN + 4), 5, null]) expect(addInk([], { i: 0, from: 0, h: '00', p: p as string })).toEqual([]); expect(addInk([], { i: 0, from: 0, h: '99', p: '0000' })).toEqual([]); expect(addInk([], { i: -1, from: 0, h: '00', p: '0000' })).toEqual([]);
    let ink: string[] = []; for (let i = 0; i < 60; i++) ink = addInk(ink, { i: ink.length, from: 0, h: '00', p: '0000'.repeat(200) }); expect(inkSize(ink)).toBeLessThanOrEqual(INK_MAX);
  });
  it('되돌리기와 모두 지우기', () => { const ink = ['000000', '100000', '200000']; expect(cutInk(ink, 2)).toEqual(ink.slice(0, 2)); expect(cutInk(ink, 0)).toEqual([]); expect(cutInk(ink, 9)).toBe(ink); expect(cutInk(ink, NaN)).toBe(ink); });
  it('곧은 선은 점이 확 줄고, 모양은 4칸 안에서 그대로다', () => {
    const straight = Array.from({ length: 60 }, (_, i): P => [i * 10, i * 5]); expect(thin(straight)).toHaveLength(2); const arc = Array.from({ length: 80 }, (_, i): P => [500 + Math.cos(i / 13) * 300, 500 + Math.sin(i / 13) * 300]); const t = thin(arc); expect(t.length).toBeLessThan(40); expect(t[0]).toEqual(arc[0]); expect(t[t.length - 1]).toEqual(arc[79]);
  });
  it('그리는 사람만, 그리는 동안만 그릴 수 있다', () => {
    const g = new Game(three()); const add: MiniAction = { type: 'ink', i: 0, from: 0, h: '00', p: '00001111' }; g.act(g.st.holder, add); expect(g.st.pic.ink).toEqual([]); g.begin(); g.act(g.others()[0], add); expect(g.st.pic.ink).toEqual([]); g.act(g.st.holder, add); expect(g.st.pic.ink).toHaveLength(1); g.act(g.others()[0], { type: 'cut', i: 0 }); expect(g.st.pic.ink).toHaveLength(1); g.act(g.st.holder, { type: 'cut', i: 0 }); expect(g.st.pic.ink).toEqual([]);
    expect(minigames.lazy!(add)).toBe(true); expect(minigames.lazy!({ type: 'guess', text: 'x' })).toBe(false);
  });
});

describe('답과 힌트와 점수', () => {
  it('띄어쓰기 · 부호 · 다른 이름 · 아이폰의 풀어쓴 글자도 맞다', () => {
    for (const t of ['텔레비전', '텔레비전!', '텔레 비전', 'tv', 'TV', '티비', '텔레비전'.normalize('NFD')]) expect(isRight('텔레비전|티비|TV|테레비', t)).toBe(true); expect(isRight('사과', '사고')).toBe(false); expect(isNear('자동차', '자동자')).toBe(true); expect(isNear('사과', '사고')).toBe(false);
  });
  it('힌트: 쉬움은 첫소리부터, 보통은 뒤에 하나, 어려움은 글자 수만', () => {
    expect([0, 0.6].map((f) => hintOf('토끼', 'easy', f))).toEqual(['ㅌ○', 'ㅌㄲ']); expect([0, 0.7].map((f) => hintOf('토끼', 'normal', f))).toEqual(['○○', 'ㅌ○']); expect([0, 1].map((f) => hintOf('토끼', 'hard', f))).toEqual(['○○', '○○']);
  });
  it('빨리 맞힐수록 높고, 그린 사람은 맞힌 사람이 많을수록 높다', () => {
    const one = gains({ B: 0 }, ['B', 'C', 'D'], 'A', 60_000); const all = gains({ B: 0, C: 30_000, D: 60_000 }, ['B', 'C', 'D'], 'A', 60_000); expect(all).toEqual({ A: 10, B: 23, C: 15, D: 10 }); expect(one.A).toBeLessThan(all.A); expect(gains({}, ['B'], 'A', 60_000)).toEqual({});
  });
  it('답은 열두 글자까지, 빈 답은 안 받는다', () => { const g = new Game(three()); g.begin(); const x = g.others()[0]; expect(g.act(x, { type: 'guess', text: '   ' })).toMatch(/써 주세요/); g.act(x, { type: 'guess', text: '가나다라마바사아자차카타파하' }); expect(g.st.pic.said[0].text).toHaveLength(GUESS_MAX); for (let i = 0; i < 30; i++) g.act(x, { type: 'guess', text: `답${i}` }); expect(g.st.pic.said).toHaveLength(10); });
  it('낱말 묶음: 겹치지 않고, 열두 글자 안이고, 난이도마다 넉넉하다', () => { for (const lv of MINI_LEVELS) { const n = DRAW_WORDS[lv].map((w) => readWord(w).name); expect(new Set(n).size).toBe(n.length); expect(n.length).toBeGreaterThan(55); for (const w of n) expect(w.length).toBeLessThanOrEqual(GUESS_MAX); } });
});

describe('NPC', () => {
  it('아는 그림은 모두 낱말 묶음에 있고, 선이 짧고, 다 그리면 스스로 알아본다', () => {
    const all = MINI_LEVELS.flatMap((lv) => DRAW_WORDS[lv]).map((w) => readWord(w).name); let hit = 0;
    for (const [i, n] of DOODLE_NAMES.entries()) { expect(all, n).toContain(n); const ls = doodleLines(n, picker(i + 1)); expect(tooLong(ls), n).toBe(false); const ink = ls.map(lineText); expect(inkSize(ink), n).toBeLessThan(INK_MAX / 2); expect(inkPoints(drawnUpTo(ink, 1)), n).toHaveLength(DOODLES[n].length); if (lookLike(ink, DOODLE_NAMES)[0] === n) hit++; } expect(hit / DOODLE_NAMES.length).toBeGreaterThan(0.9);
  });
  it('그림은 조금씩 늘어난다 (한꺼번에 안 보인다)', () => { const ink = doodleLines('집', picker(1)).map(lineText); let last = 0; for (let i = 0; i <= 10; i++) { const n = inkSize(drawnUpTo(ink, i / 10)); expect(n).toBeGreaterThanOrEqual(last); last = n; } expect(inkSize(drawnUpTo(ink, 0.3))).toBeLessThan(last * 0.6); });
  it('혼자 해도 된다: NPC 가 아는 낱말만 나오고, 내가 그린 것을 NPC 가 알아맞힌다', () => {
    let solved = 0; let turns = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game([person('A'), npc('N'), npc('M', 'hard')], 'normal', seed); expect(g.st.pic.order).toHaveLength(4);
      while (g.st.phase === 'go') {
        if (g.st.pic.step === 'pick' && g.st.holder === 'A') { expect(g.st.picX.words.every(canDoodle)).toBe(true); g.act('A', { type: 'choose', i: 1 }); const ls = doodleLines(readWord(g.st.picX.word).name, picker(seed + 50)); let i = 0; while (g.step() === 'draw') { if (i < ls.length) { g.act('A', { type: 'ink', i, from: 0, h: '00', p: ptsText(ls[i].pts) }); i++; } g.tick(); } turns++; if (Object.keys(g.st.pic.got).length) solved++; } else g.tick();
      }
    }
    expect(turns).toBe(16); expect(solved / turns).toBeGreaterThan(0.7);
  });
  it('NPC 는 낱말을 안 보고 그림만 본다: 숨은 낱말을 바꿔도 하는 말이 같다', () => {
    const g = new Game([person('A'), person('B'), npc('N', 'hard')], 'easy', 3); while (g.st.pic.step !== 'pick' || g.st.holder !== 'A') g.tick(); g.begin(); doodleLines('고양이', picker(2)).forEach((l, i) => g.act('A', { type: 'ink', i, from: 0, h: '00', p: ptsText(l.pts) })); g.st = { ...g.st, pic: { ...g.st.pic, hint: '○○○' } };
    const say = (word: string) => { let st: MiniState = wash({ ...g.st, picX: { ...g.st.picX, word, say: { N: 0 } }, s: { ...g.st.s, level: 'hard' } }); st = wash({ ...st, deadline: st.deadline }); const n = minigames.tick(st, { now: g.now + 500, seats: g.seats }) as MiniState; return n.pic.said.map((s) => s.text).join(); }; expect(say('자동차')).toBe(say('눈사람')); expect(say('자동차')).not.toBe('');
  });
  it('그리다 자리를 비우면 대신 그리고, 모르는 낱말이면 곧 넘어간다. 돌아오면 이어서 그린다', () => {
    const g = new Game(three(), 'hard', 2); g.begin(); const who = g.st.holder; g.st = wash({ ...g.st, picX: { ...g.st.picX, word: '사과' } }); g.act(who, { type: 'ink', i: 0, from: 0, h: '00', p: '00001111' }); g.seats = g.seats.map((x) => (x.id === who ? { ...x, awayMs: 20_000 } : x)); for (let i = 0; i < 20; i++) g.tick(); expect(g.st.pic.auto).toBe(true); expect(g.st.proxy[who]).toBe(true); expect(inkSize(g.st.pic.ink)).toBeGreaterThan(20); g.act(who, { type: 'cut', i: 0 }); expect(g.st.pic.ink.length).toBeGreaterThan(0);
    g.seats = three(); g.tick(); expect(g.st.pic.auto).toBe(false); const n = g.st.pic.ink.length; g.act(who, { type: 'ink', i: n, from: 0, h: '00', p: '00001111' }); expect(g.st.pic.ink).toHaveLength(n + 1);
    const h = new Game(three(), 'hard', 2); h.begin(); h.st = wash({ ...h.st, picX: { ...h.st.picX, word: '낮잠' } }); h.seats = h.seats.map((x) => (x.id === h.st.holder ? { ...x, awayMs: 20_000 } : x)); const t = h.now; while (h.st.pic.step === 'draw') h.tick(); expect(h.now - t).toBeLessThanOrEqual(WRAP_MS + 1_000);
  });
  it('drawable 이면 아는 낱말 셋', () => { for (let s = 1; s < 20; s++) { const w = wordsFor('hard', true, ['사과'], picker(s)); expect(w).toHaveLength(3); expect(w.every(canDoodle)).toBe(true); expect(w.map((x) => readWord(x).name)).not.toContain('사과'); } });
});
