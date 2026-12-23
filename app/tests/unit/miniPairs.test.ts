// 🃏 같은 그림 찾기: 판 만들기 · 뒤집기와 점수 · 자리 바꾸기 · NPC 는 본 카드만 안다.
import { describe, expect, it } from 'vitest';
import { DOODLES } from '../../src/engine/mini/doodles';
import { PICS, PR_CLEAR, PR_MS, PR_POINT, comboGain, flipCard, nextBoard, pairMax, pairPack, pairSet, pairsNpc, samePic, startPairs, type PairBoard } from '../../src/engine/mini/pairs';
import { picker } from '../../src/engine/mini/pick';
import { clampResult, courseDetail, courseMs, courseValue, npcCourse, pairsOf } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';

const seeds = Array.from({ length: 40 }, (_, i) => i * 131 + 7);
const twinOf = (cards: { pic: string; hue: number }[], i: number) => cards.findIndex((c, k) => k !== i && samePic(c, cards[i]));

describe('🃏 판', () => {
  it('같은 시드면 같은 판이고, 카드마다 짝이 꼭 하나 있다', () => {
    for (const lv of MINI_LEVELS) for (const s of seeds) { const a = pairSet(s, lv); expect(pairSet(s, lv)).toEqual(a); for (const b of a) { expect(b.cards).toHaveLength(b.w * b.h); b.cards.forEach((c, i) => { expect(DOODLES[c.pic], c.pic).toBeDefined(); expect(b.cards.filter((q, k) => k !== i && samePic(q, c))).toHaveLength(1); }); } }
    expect(new Set(PICS).size).toBe(PICS.length);
  });
  it('쉬움과 보통은 그림이 모두 다르고, 어려움에는 색만 다른 쌍둥이가 섞인다', () => {
    const twins = (lv: 'easy' | 'normal' | 'hard') => seeds.reduce((n, s) => n + pairSet(s, lv).flatMap((b) => b.cards).filter((c) => c.hue === 1).length, 0); expect(twins('easy')).toBe(0); expect(twins('normal')).toBe(0); expect(twins('hard')).toBeGreaterThan(200); for (const s of seeds) for (const b of pairSet(s, 'hard')) for (const c of b.cards) if (c.hue) expect(b.cards.some((q) => q.pic === c.pic && !q.hue)).toBe(true);
  });
});

describe('🃏 뒤집기', () => {
  it('같으면 점수, 이어서 맞히면 더. 틀리면 이어진 것만 끊긴다. 다 찾으면 다음 판', () => {
    const set = pairSet(5, 'easy'); const r = startPairs(set); const n = r.cards.length; expect(flipCard(set, r, 0, 100)).toEqual([{ type: 'up', i: 0 }]); expect(flipCard(set, r, 0, 100)).toEqual([]); const b = twinOf(r.cards, 0); expect(flipCard(set, r, b, 900).at(-1)).toMatchObject({ type: 'match', a: 0, b, gain: PR_POINT, combo: 1 }); expect(r).toMatchObject({ score: PR_POINT, found: 1, last: 900, up: -1 }); expect(flipCard(set, r, b, 1_000)).toEqual([]);
    const c = r.gone.indexOf(false); flipCard(set, r, c, 1_100); const wrong = r.cards.findIndex((q, i) => !r.gone[i] && i !== c && !samePic(q, r.cards[c])); expect(flipCard(set, r, wrong, 1_200).at(-1)).toMatchObject({ type: 'miss' }); expect(r).toMatchObject({ combo: 0, score: PR_POINT, up: -1 });
    let ev: ReturnType<typeof flipCard> = []; while (r.gone.includes(false)) { const i = r.gone.indexOf(false); flipCard(set, r, i, 2_000); ev = flipCard(set, r, twinOf(r.cards, i), 2_000); } expect(ev.at(-1)).toEqual({ type: 'clear' }); let want = PR_POINT + PR_CLEAR; for (let k = 1; k < n / 2; k++) want += comboGain(k); expect(r.score).toBe(want); expect(comboGain(99)).toBe(comboGain(5));
    expect(nextBoard(set, r)).toBe(true); expect(r.cards).toEqual(set[1].cards); expect(r.gone.every((g) => !g)).toBe(true); for (let k = 2; k < set.length; k++) expect(nextBoard(set, r)).toBe(true); expect(nextBoard(set, r)).toBe(false); expect(flipCard(set, r, 0, 1)).toEqual([]);
  });
  it('어려움: 짝을 찾으면 남은 두 장이 자리를 바꾸고, 그래도 짝은 그대로 있다', () => {
    for (const s of seeds) { const set = pairSet(s, 'hard'); const r = startPairs(set); let swaps = 0; while (r.gone.includes(false)) { const i = r.gone.indexOf(false); flipCard(set, r, i, 1); const before = [...r.cards]; const ev = flipCard(set, r, twinOf(r.cards, i), 1); const w = ev.find((e) => e.type === 'swap'); if (w?.type === 'swap') { swaps++; expect(w.a).not.toBe(w.b); expect(r.gone[w.a] || r.gone[w.b]).toBe(false); expect(r.cards[w.a]).toBe(before[w.b]); expect(r.cards[w.b]).toBe(before[w.a]); } } expect(swaps).toBe(r.cards.length / 2 - 2 + 0); }
  });
});

describe('🃏 점수와 NPC', () => {
  it('경쟁 갈래에 있고, 폰 하나 모드에서도 된다', () => { expect(KINDS).toContain('pairs'); expect(groupOf('pairs')).toBe('race'); expect(SOLO_KINDS).toContain('pairs'); expect(courseMs('pairs', 1, 'easy')).toBe(PR_MS); });
  it('점수가 같으면 먼저 찾은 사람이 위. 나올 수 없는 점수는 깎는다', () => {
    expect(courseValue('pairs', pairPack(100, 20_000))).toBeGreaterThan(courseValue('pairs', pairPack(100, 40_000))); expect(pairPack(110, 74_000)).toBeGreaterThan(pairPack(100, 1_000)); expect(pairPack(0, 0)).toBe(0); expect(courseDetail('pairs', pairPack(130, 5), 1, 'normal')).toBe('130점');
    const set = pairsOf(3, 'normal'); expect(clampResult('pairs', 1e12, 3, 'normal')).toBe(pairMax(set, PR_MS + 1_500) * 1000 + 999); expect(pairMax(set, 3_000)).toBeLessThan(pairMax(set)); expect(clampResult('pairs', -5, 3, 'normal')).toBe(0);
  });
  it('NPC 는 난이도 순서대로 잘하고, 늘 받을 수 있는 결과를 낸다', () => {
    for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => seeds.reduce((a, s) => { const x = npcCourse('pairs', n, s * 7, s, lv); expect(clampResult('pairs', x.v, s, lv)).toBe(x.v); expect(x.at).toBe(PR_MS + 300); return a + x.v / 1000; }, 0) / seeds.length); expect(mean[0]).toBeLessThan(mean[1]); expect(mean[1]).toBeLessThan(mean[2]); expect(mean[0]).toBeGreaterThan(40); }
  });
  it('NPC 는 뒤집어 보지 않은 카드를 모른다: 안 본 카드끼리 바꿔도 거기까지 똑같이 한다', () => {
    let checked = 0;
    for (const s of seeds) {
      const set = pairSet(s, 'normal'); const log: string[] = []; pairsNpc(set, 'hard', picker(s), (k, i) => { log.push(`${k}:${i}`); });
      // 첫 판에서 가장 늦게 본 카드 둘(서로 다른 그림)을 바꾼다. 둘 중 하나를 볼 때까지는 똑같이 해야 한다
      const order = [...new Set(log.filter((q) => q.startsWith('0:')))]; const late = [...order].reverse().map((q) => Number(q.slice(2))); const a = late[0]; const b = late.slice(1).find((i) => !samePic(set[0].cards[i], set[0].cards[a]))!; const head = log.slice(0, Math.min(log.indexOf(`0:${a}`), log.indexOf(`0:${b}`))); if (head.length < 4) continue; checked++;
      const cards = [...set[0].cards]; [cards[a], cards[b]] = [cards[b], cards[a]]; const alt: PairBoard[] = [{ ...set[0], cards }, ...set.slice(1)]; const log2: string[] = []; pairsNpc(alt, 'hard', picker(s), (k, i) => { log2.push(`${k}:${i}`); }); expect(log2.slice(0, head.length)).toEqual(head);
    }
    expect(checked).toBeGreaterThan(20);
  });
});
