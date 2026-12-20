import { describe, expect, it } from 'vitest';
import {
  LOCAL_GAMES, act, advance, pendingHumans, pendingSeats, startLocal, viewOf, type LocalSeat, type LocalSession,
} from '../../src/local/session';
import { npcDecide as ocDecide } from '../../src/engine/onecardMath';
import { npcView } from '../../src/engine/onecard';
import { npcDecide as cnDecide } from '../../src/engine/chuiniuMath';
import { npcInput } from '../../src/engine/chuiniu';
import { swSource } from '../../src/pwa/swPlugin';
import type { OnecardState } from '../../src/engine/onecard';
import type { ChuiniuState } from '../../src/engine/chuiniu';
import type { CardFields } from '../../src/engine/ruleCards';

const human = (id: string, name: string): LocalSeat => ({ id, name, face: '🐻', bg: '#fff', color: '#fff', isNpc: false });
const npc = (id: string): LocalSeat => ({ id, name: 'NPC', face: '🦉', bg: '#eee', color: '#ccc', isNpc: true, npcLevel: 'normal' });
const seats = [human('L0', '아빠'), human('L1', '엄마'), npc('L2')];

/** 시험용 사람: 폰을 받으면 그럴듯하게 한다 */
function humanMove(s: LocalSession, seat: string): Record<string, unknown> {
  const st = s.full as unknown as Record<string, unknown>;
  if (st.phase === 'final') return { type: 'card', id: (s.full as unknown as CardFields).cardOffer!.offers[0] };
  switch (s.game) {
    case 'onecard': {
      const c = ocDecide(npcView(s.full as unknown as OnecardState, seat), 'normal', 1).choice;
      return c.type === 'play' ? { type: 'play', cards: c.cards, ...(c.suit === undefined ? {} : { suit: c.suit }) } : { type: 'draw' };
    }
    case 'chuiniu': {
      const c = cnDecide(npcInput(s.full as unknown as ChuiniuState, seat), 'normal', 1).choice;
      return c.type === 'bid' ? { type: 'bid', count: c.count, face: c.face, zhai: c.zhai } : { type: 'kai' };
    }
    case 'blackjack':
      return st.phase === 'bet' ? { type: 'bet', amount: 10 } : st.phase === 'insurance' ? { type: 'insure', yes: false } : { type: 'stand' };
    default:
      return { type: 'roll' };
  }
}

function tryMove(s: LocalSession, seat: string): LocalSession {
  const tries = [humanMove(s, seat), { type: 'stand' }, { type: 'roll' }, { type: 'draw' }, { type: 'pick', choice: 'odd' }, { type: 'kai' }];
  for (const a of tries) {
    const r = act(s, seat, a);
    if (!('error' in r)) return r;
  }
  throw new Error(`${s.game}: ${seat} 이(가) 할 수 있는 게 없어요 (${JSON.stringify(s.full).slice(0, 200)})`);
}

describe('폰 하나 모드 (설계안 2-6)', () => {
  it('인터넷 없이 네 게임 모두 끝까지 된다 (사람 둘 + NPC 하나)', () => {
    for (const game of LOCAL_GAMES) {
      let s = startLocal(game, seats, {}, 11);
      let humanTurns = 0;
      for (let i = 0; i < 20_000 && (s.full as unknown as { phase: string }).phase !== 'final'; i++) {
        const p = pendingHumans(s);
        if (p.length > 0) { s = tryMove(s, p[0]); humanTurns++; } else s = advance(s, 250);
      }
      expect((s.full as unknown as { phase: string }).phase, game).toBe('final');
      expect(humanTurns, game).toBeGreaterThan(0);
    }
  });
  it('사람 손을 기다리는 동안은 시계가 멈춘다 (폰을 넘기는 동안 제한시간이 안 흐른다)', () => {
    let s = startLocal('onecard', seats, {}, 3);
    while (pendingHumans(s).length === 0) s = advance(s, 250);
    const t = s.clock;
    for (let i = 0; i < 400; i++) s = advance(s, 250); // 100초
    expect(s.clock).toBe(t);
    expect(pendingHumans(s)).toHaveLength(1);
  });
  it('원카드 외치기는 폰 하나로는 끈다. 보는 사람 손패만 보이고, 아무도 아니면 아무 손패도 안 보인다', () => {
    const s = startLocal('onecard', seats, { call: 'on' }, 3);
    expect((s.full as unknown as OnecardState).s.call).toBe('off');
    const who = (s.full as unknown as OnecardState).turn;
    expect(viewOf(s, who).priv).toEqual({ round: 1, hand: (s.full as unknown as OnecardState).hands[who] });
    expect(viewOf(s, '').priv).toBeNull();
    expect(JSON.stringify(viewOf(s, '').state)).not.toContain('"deck":[1');
  });
  it('동시에 하는 게임은 아직 안 한 사람이 차례로 기다린다 (블랙잭 걸기)', () => {
    const s = startLocal('blackjack', [human('A', '가'), human('B', '나')], {}, 5);
    expect(pendingSeats(s.full)).toEqual(['A', 'B']);
    const s2 = act(s, 'A', { type: 'bet', amount: 10 }) as LocalSession;
    expect(pendingHumans(s2)).toEqual(['B']);
  });
  it('「한 판 더」에 배틀칩과 꼴찌가 고른 룰 카드가 이어진다', () => {
    let s = startLocal('onecard', seats, {}, 21);
    for (let i = 0; i < 20_000 && (s.full as unknown as { phase: string }).phase !== 'final'; i++) {
      const p = pendingHumans(s);
      s = p.length > 0 ? tryMove(s, p[0]) : advance(s, 250);
    }
    // 끝: 꼴찌가 카드를 고를 때까지
    for (let i = 0; i < 100 && !(s.full as unknown as CardFields).cardOffer?.pick; i++) {
      const p = pendingHumans(s);
      s = p.length > 0 ? tryMove(s, p[0]) : advance(s, 250);
    }
    const pick = (s.full as unknown as CardFields).cardOffer!.pick;
    expect(pick).not.toBe('');
    const chips = s.chips;
    const next = startLocal('onecard', seats, {}, 22, s);
    expect((next.full as unknown as CardFields).ruleCard).toBe(pick);
    expect(next.chips).toEqual(chips);
    expect((next.full as unknown as OnecardState).bank.L0.n).toBe(chips.L0.n);
  });
});

describe('PWA 서비스 워커', () => {
  it('버전과 파일 목록으로 캐시를 만들고, 바깥 주소(Firebase)는 건드리지 않는다', () => {
    const src = swSource('0.7.0', ['assets/a.js', 'icon-192.png']);
    expect(src).toContain("const CACHE = 'jw-0.7.0'");
    expect(src).toContain('["./","./assets/a.js","./icon-192.png"]');
    expect(src).toContain('url.origin !== self.location.origin');
  });
});
