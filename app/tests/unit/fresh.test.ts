// 방금 나온 것은 한동안 다시 안 나온다 (engine/fresh.ts): 투표 · 밸런스 질문, 라이어 찾기 낱말, 골프 홀, 벽돌 판. 그리고 그 내용이 온전한가.
import { describe, expect, it } from 'vitest';
import { BALANCE_QUESTIONS, VOTE_QUESTIONS } from '../../src/data/questions';
import { LIAR_TOPICS } from '../../src/data/liarWords';
import { addSeen, fixSeen, freshSeed, mergeSeen, pickFresh, type Seen } from '../../src/engine/fresh';
import { SHAPES, STEEL, bricksPicks, bricksStage, startBricks, stepBricks } from '../../src/engine/mini/bricks';
import { HOLES, golfPicks, golfPlan, golfSet } from '../../src/engine/mini/golf';
import { MINI_LEVELS, type MiniLevel } from '../../src/engine/miniMath';
import { INTRO_MS, QUESTION_MAX, minigames, type MiniState } from '../../src/engine/minigames';
import { CHOICES, liarfind, speakerOf, type LiarFindState } from '../../src/engine/liarfind';
import { GAMES } from '../../src/engine/registry';
import { startLocal } from '../../src/local/session';
import { isError, type Ctx, type SeatInfo } from '../../src/engine/types';

const seats: SeatInfo[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false }));
const ctx = (now: number, seen: Seen = {}): Ctx => ({ now, seats, seen });

describe('뽑기', () => {
  it('목록의 열에 여덟이 지나기 전에는 다시 안 나오고, 결국 모두 나온다', () => {
    let rng = 7; let seen: number[] = []; const out: number[] = [];
    for (let i = 0; i < 300; i++) { const r = pickFresh(30, seen, rng); rng = r.state; seen = addSeen(seen, [r.value]); out.push(r.value); }
    out.forEach((x, i) => expect(out.slice(Math.max(0, i - 24), i)).not.toContain(x)); expect(new Set(out).size).toBe(30);
  });
  it('하나뿐이거나 둘뿐이어도 멈추지 않고, 목록이 줄어도 된다', () => {
    expect(pickFresh(1, [0], 3).value).toBe(0); for (let s = 1; s < 30; s++) { expect(pickFresh(2, [0, 1], s).value).toBe(0); expect(pickFresh(5, [80, 81, 82], s).value).toBeLessThan(5); }
  });
  it('방에서 읽은 것을 바로잡고, 같은 것을 두 번 더해도 그대로다', () => {
    expect(fixSeen({ vote: { 0: 3, 1: 4 }, bad: ['x', -1, 2.5], none: null })).toEqual({ vote: [3, 4] }); expect(fixSeen(null)).toEqual({});
    const a = mergeSeen({ vote: [1, 2, 3] }, { vote: [2], golf: [5] }); expect(a).toEqual({ vote: [1, 3, 2], golf: [5] }); expect(mergeSeen(a, { vote: [2], golf: [5] })).toEqual(a);
  });
  it('시드는 요즘 나온 것이 덜 든 것으로 고른다', () => {
    let n = 0; const draw = () => { n = (n * 1103515245 + 12345) % 2147483647; return n + 1; }; for (const lv of MINI_LEVELS) { const old = golfPicks(5, lv); const s = freshSeed(old, draw, (x) => golfPicks(x, lv)); expect(golfPicks(s, lv).some((x) => old.includes(x))).toBe(false); }
  });
});

/** 게임을 여러 번 이어 한다. 심판처럼 나온 것을 모아 다음 게임에 넘긴다 */
function night(pick: string, level: MiniLevel, games: number, take: (st: MiniState) => number[]): number[][] {
  let seen: Seen = {}; const out: number[][] = []; let now = 1_000;
  for (let g = 0; g < games; g++) { const c = ctx(now, seen); const st = minigames.init({ twist: 'off', pick: pick as 'vote', rounds: 1, level }, c, g * 7717 + 3); now += INTRO_MS + 100; const go = minigames.tick(st, { ...c, now })!; out.push(take(go)); seen = mergeSeen(seen, minigames.seen!(minigames.normalize(JSON.parse(JSON.stringify(go))))); now += 60_000; }
  return out;
}
const again = (list: number[][], back: number) => list.some((x, i) => list.slice(Math.max(0, i - back), i).some((y) => y.some((v) => x.includes(v))));

describe('게임을 새로 시작해도 이어진다', () => {
  it('투표와 밸런스는 아흔 번 동안 같은 질문이 안 나온다', () => {
    const v = night('vote', 'normal', 100, (st) => [VOTE_QUESTIONS.indexOf(st.question)]); expect(v.flat()).not.toContain(-1); expect(again(v, 90)).toBe(false);
    const b = night('balance', 'normal', 100, (st) => [BALANCE_QUESTIONS.findIndex(([x, y]) => x === st.optA && y === st.optB)]); expect(b.flat()).not.toContain(-1); expect(again(b, 90)).toBe(false);
  });
  it('골프는 세 게임 동안 같은 홀이 안 나오고, 벽돌은 여섯 게임 동안 첫 세 판이 안 겹친다', () => {
    for (const lv of MINI_LEVELS) { const g = night('golf', lv, 12, (st) => golfPicks(st.seed, lv)); expect(again(g.slice(0, 3), 2), lv).toBe(false); expect(again(g, 1), lv).toBe(false); }
    expect(again(night('bricks', 'normal', 6, (st) => bricksPicks(st.seed)), 5)).toBe(false);
  });
  it('적어 둔 번호가 진짜로 나오는 홀 · 판과 같다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s < 20; s++) expect(golfPicks(s, lv).map((i) => HOLES[lv][i].name).sort()).toEqual(golfSet(s, lv).map((h) => h.name).sort());
    for (let s = 1; s < 20; s++) bricksPicks(s).forEach((k, n) => { const cells = SHAPES[k].join('').replace(/[.3]/g, '').length; expect(bricksStage(s, 'easy', n)).toHaveLength(cells); });
  });
  it('무엇이 나왔는지는 화면으로 안 보낸다. 감싼 게임과 폰 하나 모드에서도 이어진다', () => {
    for (const id of ['minigames', 'liarfind']) { const g = GAMES[id]; const st = g.init({ pick: 'golf', rounds: 5 }, ctx(0), 5); expect(g.seen, id).toBeTypeOf('function'); expect(st).toHaveProperty('used'); expect(g.publicView(st)).not.toHaveProperty('used'); for (const s of seats) expect(g.privateView(st, s.id) ?? {}).not.toHaveProperty('used'); }
    const P = seats.map((s) => ({ id: s.id, name: s.id, face: '', bg: '', color: '', isNpc: false })); const a = startLocal('liarfind', P, {}, 1, undefined, { vote: [4] }); expect(a.seen.vote).toEqual([4]); expect(a.seen.liar).toHaveLength(1); const b = startLocal('liarfind', P, {}, 2, a); expect(b.seen.liar).toHaveLength(2);
  });
});

describe('🕵️ 라이어 찾기', () => {
  const step = (st: LiarFindState, who: string, a: Parameters<typeof liarfind.apply>[2], c: Ctx) => { const r = liarfind.apply(st, who, a, c); if (isError(r)) throw new Error(r.error); return r; };
  it('한 주제만 스무 판을 해도 낱말이 안 겹치고, 룰렛은 여덟 판 동안 다른 주제다', () => {
    const run = (topic: string, mode: 'liar' | 'fool') => { let seen: Seen = {}; const words: string[] = []; const topics: string[] = []; for (let g = 0; g < 4; g++) { let st = liarfind.init({ topic, mode, rounds: 5 }, ctx(0, seen), g + 11); for (let r = 0; r < 5; r++) { words.push(st.word, ...(st.liarWord ? [st.liarWord] : [])); topics.push(st.topic); expect(st.liarWord).not.toBe(st.word); st = liarfind.tick({ ...st, phase: 'result', phaseAt: 0 }, ctx(100_000, seen)) as LiarFindState; } seen = mergeSeen(seen, st.used); } return { words, topics }; };
    expect(new Set(run('food', 'liar').words).size).toBe(20); const fool = run('animal', 'fool').words.slice(0, 24); expect(new Set(fool).size).toBe(24);
    const t = run('roulette', 'liar').topics; t.forEach((x, i) => expect(t.slice(Math.max(0, i - 8), i)).not.toContain(x));
  });
  it('마지막 기회의 보기에는 앞에서 나온 낱말이 안 섞인다 (지워서 맞힐 수 없게)', () => {
    const old = Array.from({ length: 15 }, (_, i) => i); const seen = { 'liar:food': old }; const food = LIAR_TOPICS[0].words;
    for (let s = 1; s < 25; s++) { const c = ctx(1_000, seen); let st = liarfind.init({ topic: 'food' }, c, s); expect(old).not.toContain(food.indexOf(st.word)); for (const x of st.participants) st = step(st, x, { type: 'seen' }, c); while (st.phase === 'talk') st = step(st, speakerOf(st), { type: 'done' }, c); for (const x of st.participants) st = step(st, x, { type: 'vote', seat: x === st.liar ? st.participants.find((y) => y !== x)! : st.liar }, c); expect(st.phase).toBe('guess'); expect(new Set(st.choices).size).toBe(CHOICES); expect(st.choices).toContain(st.word); for (const w of st.choices) expect(old).not.toContain(food.indexOf(w)); }
  });
  it('주제 열여섯, 주제마다 다른 낱말 서른', () => {
    expect(LIAR_TOPICS).toHaveLength(16); expect(new Set(LIAR_TOPICS.map((t) => t.id)).size).toBe(16); expect(new Set(LIAR_TOPICS.map((t) => t.emoji)).size).toBe(16); for (const t of LIAR_TOPICS) { expect(new Set(t.words).size, t.title).toBe(30); for (const w of t.words) expect(w.length, w).toBeLessThanOrEqual(10); }
  });
});

describe('질문', () => {
  it('투표와 밸런스가 백스무 개씩이고 겹치지 않으며 화면에 들어간다', () => {
    expect(new Set(VOTE_QUESTIONS).size).toBe(120); for (const q of VOTE_QUESTIONS) { expect(q.endsWith('사람은?'), q).toBe(true); expect(q.length).toBeLessThanOrEqual(QUESTION_MAX); }
    expect(new Set(BALANCE_QUESTIONS.map((q) => [...q].sort().join('|'))).size).toBe(120); for (const [a, b] of BALANCE_QUESTIONS) { expect(a).not.toBe(b); expect(Math.max(a.length, b.length)).toBeLessThanOrEqual(20); }
  });
});

describe('🧱 벽돌 판 모양', () => {
  it('열 칸 · 아홉 줄 안이고, 쇠벽돌에 갇힌 벽돌이 없다', () => {
    expect(SHAPES).toHaveLength(24); expect(new Set(SHAPES.map((s) => s.join('/'))).size).toBe(24);
    SHAPES.forEach((rows, k) => {
      expect(rows.length).toBeLessThanOrEqual(9); for (const r of rows) expect(r, `${k}`).toMatch(/^[.123]{10}$/);
      // 아래에서 물을 채우듯: 쇠벽돌이 아닌 칸으로만 갈 수 있는 곳
      const at = (c: number, r: number) => (r >= rows.length ? '.' : rows[r][c]); const seen = new Set<string>(); const list: [number, number][] = [[0, rows.length]]; while (list.length) { const [c, r] = list.pop()!; const id = `${c}:${r}`; if (c < 0 || c > 9 || r < 0 || r > rows.length || seen.has(id) || at(c, r) === '3') continue; seen.add(id); list.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]); }
      rows.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === '1' || ch === '2') expect(seen.has(`${c}:${r}`), `${k} ${c}:${r}`).toBe(true); }));
    });
  });
  it('어느 모양이든 세 난이도 모두 60초 안에 다 깰 수 있다', () => {
    /** 첫 판을 다 깨는 데 걸린 때 (공을 따라가는 손). 못 깨면 Infinity */
    const clear = (seed: number, lv: MiniLevel, off: number) => { const r = startBricks(seed, lv); let k = 0; for (let t = 0; t <= 60_000; t += 16) { const b = [...r.balls].filter((q) => q.vy > 0).sort((x, y) => y.y - x.y)[0]; stepBricks(r, seed, lv, b ? b.x + (k++ % 40 < 20 ? off : -off) : r.bar, t); if (r.stage > 0) return t; } return Infinity; };
    const first = new Map<number, number[]>(); for (let s = 1; s < 2_000; s++) { const k = bricksPicks(s)[0]; const l = first.get(k) ?? []; if (l.length < 12) first.set(k, [...l, s]); }
    for (const lv of MINI_LEVELS) for (let k = 0; k < SHAPES.length; k++) expect(first.get(k)!.some((s, i) => clear(s, lv, i % 2 ? 7 : 4) < 60_000), `${lv} ${k}`).toBe(true);
    expect(bricksStage(1, 'normal', 0).some((b) => b.hp === STEEL)).toBe(false);
  });
});

describe('⛳ 홀의 수', () => {
  it('난이도마다 네 게임을 안 겹치게 할 만큼 있다', () => { for (const lv of MINI_LEVELS) expect(HOLES[lv].length, lv).toBeGreaterThanOrEqual(golfPlan(lv).n * 4); });
});
