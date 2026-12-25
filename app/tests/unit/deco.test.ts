// 말풍선 꾸미기 (설계안 5-2)
import { describe, expect, it } from 'vitest';
import {
  BUBBLES, DEFAULT_DECO, ENTRANCES, TEXT_COLORS, isOpen, normalizeDeco, textColorOf, unlockText,
} from '../../src/profile/deco';
import { ACCS, FACES } from '../../src/data/names';
import { NPCS } from '../../src/data/npcs';
import { ACC_ART, FACE_ART, FACE_FIT, PROP_ART } from '../../src/ui/faceArt';
import { accShift, faceUri } from '../../src/ui/faces';
import { achById } from '../../src/engine/achievements';

describe('말풍선 꾸미기', () => {
  it('설계안대로 모양 8 · 글자색 6 · 등장 효과 8', () => {
    expect(BUBBLES.map((b) => b.name)).toEqual(['기본', '구름', '하트', '번개', '별', '한지', '네온', '손글씨']);
    expect(TEXT_COLORS).toHaveLength(6);
    expect(TEXT_COLORS[0].name).toBe('내 색');
    expect(ENTRANCES.map((e) => e.name)).toEqual(['짠!', '폭죽', '문 열고 등장', '낙하산', '로켓', '카트 타고', '왕의 행차', '없음']);
  });

  it('대부분은 처음부터 열려 있고, 몇 개는 업적으로 연다', () => {
    const none = {};
    expect(BUBBLES.filter((b) => isOpen(b, none)).length).toBe(5);
    expect(ENTRANCES.filter((e) => isOpen(e, none)).map((e) => e.id)).toEqual(['zzan', 'door', 'parachute', 'rocket', 'none']);
    const bolt = BUBBLES.find((b) => b.id === 'bolt')!;
    expect(isOpen(bolt, { flash: 1 })).toBe(true);
    expect(unlockText(bolt)).toBe('⚡ 번개손 칭호를 얻으면 열려요');
    const neon = BUBBLES.find((b) => b.id === 'neon')!;
    expect(isOpen(neon, { a: 1, b: 2 })).toBe(false);
    expect(isOpen(neon, { a: 1, b: 2, c: 3 })).toBe(true);
    for (const it of [...BUBBLES, ...ENTRANCES]) {
      if (it.unlock && 'ach' in it.unlock) expect(achById(it.unlock.ach)).toBeDefined();
    }
  });

  it('모르는 값은 기본으로, 저장할 때 잠긴 것도 기본으로', () => {
    expect(normalizeDeco(undefined)).toEqual(DEFAULT_DECO);
    expect(normalizeDeco({ bubble: 'xx', text: 'pink', entrance: 7 })).toEqual(DEFAULT_DECO);
    expect(normalizeDeco({ bubble: 'star', text: 'red', entrance: 'parachute' })).toEqual({ bubble: 'star', text: 'red', entrance: 'parachute' });
    expect(normalizeDeco({ bubble: 'star', entrance: 'fireworks' }, {}).bubble).toBe('basic');
    expect(normalizeDeco({ bubble: 'star', entrance: 'fireworks' }, {}).entrance).toBe('zzan');
    expect(normalizeDeco({ bubble: 'star', entrance: 'fireworks' }, { bjgod: 1 })).toEqual({ bubble: 'star', text: 'mine', entrance: 'fireworks' });
  });

  it('글자색: 고른 색, 아니면 내 색을 어둡게 (흰 말풍선에서 잘 보이게)', () => {
    expect(textColorOf({ ...DEFAULT_DECO, text: 'blue' }, '#ffd43b')).toEqual({ dark: '#1864ab', light: '#74c0fc' });
    const mine = textColorOf(DEFAULT_DECO, '#ffd43b');
    expect(mine.light).toBe('#ffd43b');
    expect(mine.dark).not.toBe('#ffd43b');
  });
});

describe('캐릭터 그림', () => {
  it('고를 수 있는 얼굴과 소품, NPC 에 모두 그림이 있다. 캔버스에 그리려면 크기도 적혀 있어야 한다', () => {
    for (const f of [...FACES.map((x) => x.emoji), ...NPCS.map((n) => n.face)]) expect(FACE_ART[f], f).toMatch(/^<svg width="192" height="192" /);
    for (const a of ACCS.filter(Boolean)) expect(ACC_ART[a], a).toMatch(/^<svg width="192" height="240" /);
    for (const id of ['die', 'phone', 'star', 'spark', 'puff', 'burst', 'frame', 'leaf', 'chute', 'rocket', 'flame', 'cart']) expect(PROP_ART[id], id).toMatch(/^<svg /);
  });
  it('모르는 얼굴이면 그림 주소가 비어서 이모지로 보인다', () => { expect(faceUri('🙂')).toBe(''); });
  it('머리 모양이 다르면 모자와 안경만 자리를 옮긴다', () => {
    expect(accShift('🐸', '🕶️')).toBeCloseTo((FACE_FIT['🐸'][1] / 96) * 100); expect(accShift('🐸', '👑')).toBeCloseTo((FACE_FIT['🐸'][0] / 96) * 100);
    expect(accShift('🐸', '🎈')).toBe(0); expect(accShift('🐻', '👑')).toBe(0);
  });
});
