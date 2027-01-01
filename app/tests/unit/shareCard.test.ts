// 사진으로 저장 (설계안 7-3): 그림에 들어갈 줄
import { describe, expect, it } from 'vitest';
import { dayCard, fileName, resultCard, shortName } from '../../src/engine/shareCard';
import { addGame, emptyRecord, tallyThrow } from '../../src/engine/record';
import { gameTitleOf } from '../../src/engine/registry';

const NAMES = { a: '아빠', b: '엄마', c: '진' };
const text = (lines: { text: string }[]) => lines.map((l) => l.text).join('\n');

describe('결과 카드', () => {
  it('1등 · 순위 · 배틀칩을 많이 번 순서로', () => {
    const c = resultCard(gameTitleOf('blackjack'), { game: 'blackjack', at: 0, net: { a: -50, b: 120, c: 0 }, win: ['b'] }, NAMES, { at: Date.UTC(2026, 11, 20, 3), ruleCard: '이모지로만 말하기' });
    expect(c.title).toBe('🂡 블랙잭');
    const t = text(c.lines);
    expect(t).toContain('🏆 엄마');
    expect(t.indexOf('🥇 엄마')).toBeLessThan(t.indexOf('🥈 진'));
    expect(t.indexOf('🥈 진')).toBeLessThan(t.indexOf('🥉 아빠'));
    expect(t).toContain('+120 🪙');
    expect(t).toContain('-50 🪙');
    expect(t).toContain('다음 판 룰 카드: 이모지로만 말하기');
  });
  it('아무도 못 벌면 그렇게 말한다', () => {
    const c = resultCard('🎲 주사위 마당', { game: 'dice', at: 0, net: { a: 0, b: 0 }, win: [] }, NAMES);
    expect(text(c.lines)).toContain('아무도 못 벌었어요');
  });
});

describe('배틀칩이 없는 게임의 카드', () => {
  it('승점 순위: 이긴 편은 모두 금메달', () => {
    const t = text(resultCard(gameTitleOf('tank'), { game: 'tank', at: 0, net: {}, win: ['a', 'c'], pts: { a: 10, b: 3, c: 10 } }, NAMES).lines);
    expect(t).toContain('🏆 아빠 · 진'); expect(t).toContain('🥇 아빠   승점 10'); expect(t).toContain('🥇 진   승점 10'); expect(t).toContain('🥉 엄마   승점 3'); expect(t).not.toContain('🪙');
  });
  it('온 가족이 한편: 별과 같이 한 사람만', () => {
    const t = text(resultCard(gameTitleOf('kong'), { game: 'kong', at: 0, net: {}, win: [], team: { seats: ['a', 'b'], stars: 2, most: 3 } }, NAMES).lines);
    expect(t).toContain('🤝 ★ 2/3'); expect(t).toContain('함께 한 가족\n아빠\n엄마'); expect(t).not.toContain('순위'); expect(t).not.toContain('🥇');
  });
  it('오늘의 기록: 배틀칩을 안 건 사람은 1등 수만, 나란히 1등이면 이름을 같이', () => {
    const rec = emptyRecord(0);
    addGame(rec, 's1', { game: 'ring', at: 1, net: {}, win: ['a', 'c'], pts: { a: 10, b: 3, c: 10 } });
    const t = text(dayCard(rec, NAMES, gameTitleOf, 0).lines);
    expect(t).toContain('아빠 · 진'); expect(t).toContain('나란히 1번 1등'); expect(t).toContain('🥇 진   1번 1등'); expect(t).toContain('🥉 엄마   0번 1등'); expect(t).not.toContain('🪙');
  });
});

describe('오늘의 기록 카드', () => {
  it('MVP · 웃긴 통계 · 배틀칩 · 게임 수를 담는다', () => {
    const rec = emptyRecord(0);
    addGame(rec, 's1', { game: 'dice', at: 1, net: { a: 100, b: -100 }, win: ['a'] });
    addGame(rec, 's2', { game: 'dice', at: 2, net: { a: 30, b: -30 }, win: ['a'] });
    addGame(rec, 's3', { game: 'onecard', at: 3, net: { a: -10, b: 10 }, win: ['b'] });
    tallyThrow(rec, 'b', 'a', true);
    rec.hl.push({ at: 5, t: '🂡 아빠 블랙잭!', s: 3 });
    const t = text(dayCard(rec, NAMES, gameTitleOf, 0).lines);
    expect(t).toContain('👑 오늘의 MVP');
    expect(t).toContain('아빠');
    expect(t).toContain('2번 1등 · 배틀칩 +120 🪙');
    expect(t).toContain('🍅 토마토를 가장 많이 맞은 사람: 아빠 (1)');
    expect(t).toContain('🂡 아빠 블랙잭!');
    expect(t).toContain('🎲 오늘 3판: 🎲 주사위 마당 2 · 🃏 원카드 1');
  });
  it('빈 기록도 카드가 된다', () => {
    expect(text(dayCard(emptyRecord(0), NAMES, gameTitleOf, 0).lines)).toContain('아직 기록이 없어요');
  });
  it('긴 이름은 줄이고, 파일 이름은 날짜로', () => {
    expect(shortName('아주아주아주긴이름입니다요')).toBe('아주아주아주긴이름…');
    expect(shortName('진')).toBe('진');
    expect(fileName('day', new Date(2026, 11, 20, 9, 5).getTime())).toBe('jins-world-오늘의기록-20261220-0905.png');
  });
});
