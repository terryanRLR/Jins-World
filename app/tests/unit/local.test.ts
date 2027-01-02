import { describe, expect, it } from 'vitest';
import { canPlay } from '../../src/engine/sevensMath';
import { optionsOf } from '../../src/engine/yut';
import {
  LOCAL_GAMES, act, advance, pendingHumans, pendingSeats, soloClock, startLocal, viewOf, type LocalSeat, type LocalSession,
} from '../../src/local/session';
import { npcDecide as ocDecide } from '../../src/engine/onecardMath';
import { npcView } from '../../src/engine/onecard';
import { npcDecide as cnDecide } from '../../src/engine/chuiniuMath';
import { npcInput } from '../../src/engine/chuiniu';
import { swSource } from '../../src/pwa/swPlugin';
import type { OnecardState } from '../../src/engine/onecard';
import type { ChuiniuState } from '../../src/engine/chuiniu';
import type { CardFields } from '../../src/engine/ruleCards';
import type { MiniState } from '../../src/engine/minigames';
import { SOLO_KINDS } from '../../src/engine/miniMath';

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
    case 'thief':
      return { type: 'draw', i: 0 };
    case 'yacht': {
      // 한 번 굴리고 첫 빈칸에 적는다
      const p = (st.players as Record<string, { rolls: number; sheet: Record<string, number> }>)[seat];
      if (!p || p.rolls === 0) return { type: 'roll' };
      const open = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'choice', 'four', 'full', 'small', 'large', 'yacht'].find((c) => p.sheet[c] === undefined);
      return { type: 'score', cat: open };
    }
    case 'liar': {
      // 차례면 첫 카드를 내고, 거짓말! 차례면 가끔 외친다
      if (st.phase === 'call') return { type: (st.plays as number) % 4 === 0 ? 'call' : 'pass' };
      const hand = (st.hands as Record<string, number[]>)[seat] ?? [];
      return { type: 'play', cards: hand.slice(0, 1) };
    }
    case 'bingo':
      return st.phase === 'set' ? { type: 'ready' } : { type: 'call', item: (st.items as number[]).find((v) => !(st.called as number[]).includes(v)) };
    case 'seotda':
      return { type: 'bet', kind: (st.curBet as number) > ((st.bets as Record<string, number>)[seat] ?? 0) ? 'call' : 'check' };
    case 'dots':
      return { type: 'line', e: Array.from({ length: 60 }, (_, i) => i).find((e) => !(st.lines as number[]).includes(e)) };
    case 'gostop': {
      const h = (st.hands as Record<string, number[]>)[seat] ?? []; const on = (st.floor as number[]).filter((f) => h.length > 0 && Math.floor(f / 4) === Math.floor(h[0] / 4));
      return st.phase === 'go' ? { type: 'stop' } : st.phase === 'pick' ? { type: 'take', card: (st.choice as number[])[0] } : h.length ? { type: 'play', card: h[0], ...(on.length === 2 ? { pick: on[0] } : {}) } : { type: 'flip' };
    }
    case 'relay':
      return (st.step as number) % 2 === 0 ? { type: 'draw', step: st.step, ink: ['0050509090'] } : { type: 'guess', step: st.step, text: '사과' };
    case 'yut': {
      const o = optionsOf(s.full as never)[0];
      return st.phase === 'throw' ? { type: 'throw' } : { type: 'move', i: o.i, m: o.men[0] };
    }
    case 'sevens': {
      // 낼 수 있는 카드가 있으면 첫 카드, 없으면 패스
      const hand = (st.hands as Record<string, number[]>)[seat] ?? [];
      const card = hand.find((c) => canPlay(c, st.board as number[]));
      return card === undefined ? { type: 'pass' } : { type: 'play', card };
    }
    case 'tycoon': {
      const hand = (st.hands as Record<string, number[]>)[seat] ?? [];
      if (st.phase === 'trade') return { type: 'give', cards: hand.slice(0, (st.owe as Record<string, number>)[seat]) };
      if (st.table) return { type: 'pass' };
      return { type: 'play', cards: hand.slice(0, 1) };
    }
    case 'mafia': {
      if (st.phase === 'role') return { type: 'seen' };
      const others = (st.participants as string[]).filter((x) => x !== seat && !(st.gone as Record<string, unknown>)[x]);
      if (st.phase === 'vote') return { type: 'vote', seat: '-' };
      return (st.picks as Record<string, string>)[seat] ? { type: 'close' } : { type: 'pick', seat: others.find((x) => x !== st.kept) };
    }
    case 'liarfind': {
      if (st.phase === 'word') return { type: 'seen' };
      if (st.phase === 'vote') return { type: 'vote', seat: (st.participants as string[]).find((x) => x !== seat) };
      return { type: 'guess', word: (st.choices as string[])[0] };
    }
    case 'holdem': {
      const toCall = (st.curBet as number) - ((st.bets as Record<string, number>)[seat] ?? 0);
      return { type: 'bet', kind: toCall > 0 ? 'call' : 'check' };
    }
    case 'sevenpoker': {
      // 첫 카드 버리고 둘째 카드 보이기, 베팅은 체크 아니면 콜
      const hand = (st.hands as Record<string, number[]>)[seat] ?? [];
      if (st.phase === 'pick') return { type: 'pick', discard: hand[0], open: hand[1] };
      const toCall = (st.curBet as number) - ((st.bets as Record<string, number>)[seat] ?? 0);
      return { type: 'bet', kind: toCall > 0 ? 'call' : 'check' };
    }
    case 'hula': {
      // 덱에서 가져오고 첫 카드를 버린다
      if (st.phase === 'draw') return { type: 'draw' };
      const hand = (st.hands as Record<string, number[]>)[seat] ?? [];
      return { type: 'discard', card: hand[0] };
    }
    case 'minigames':
      return { type: 'result', v: st.kind === 'reaction' ? 260 : 4545 };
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
  it('인터넷 없이 모든 게임이 끝까지 된다 (사람 둘 + NPC 하나)', () => {
    // 라이어 찾기는 사람이 셋 있어야 해서, 초성 퀴즈 · 찌릿! 통했다 · 몸으로 말해요는 입으로 외치는 게임이라, 장보기 카트 · 펑펑 꽃밭 · 우당탕 분식집 · 김장독을 지켜라 · 시끌벅적 조종실 · 콩알총 대소동 · 쿵쾅 탱크 · 으라차차 링 · 거대 대장 토벌은 차례 없이 하는 게임이라(kart · bloom · bunsik · kimjang · cockpit · kong · tank · ring · raid.test.ts) 저마다의 시험에서 따로 본다
    for (const game of LOCAL_GAMES.filter((g) => g !== 'liarfind' && g !== 'chosung' && g !== 'bodytalk' && g !== 'jjirit' && g !== 'kart' && g !== 'bloom' && g !== 'bunsik' && g !== 'kimjang' && g !== 'cockpit' && g !== 'kong' && g !== 'tank' && g !== 'ring' && g !== 'raid')) {
      // 달밤 마피아는 넷부터
      const who = game === 'mafia' ? [...seats, { ...seats[2], id: 'z1' }, { ...seats[2], id: 'z2' }] : seats;
      let s = startLocal(game, who, {}, 11);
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
    // 공개 화면에만 있는 손패 장수 · 덱 장수는 normalize 뒤에도 남는다 (예전엔 0장으로 보였다)
    const pub = viewOf(s, '').state as { counts?: Record<string, number>; deckLeft?: number };
    expect(Object.values(pub.counts ?? {}).every((n) => n > 0)).toBe(true);
    expect(pub.deckLeft).toBeGreaterThan(0);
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

describe('폰 하나 모드 미니게임 (한 명씩)', () => {
  it('반응속도 · 연타 · 흔들기만 나오고, 다른 게임을 골라도 연속 모드로 바꾼다', () => {
    let s = startLocal('minigames', seats, { pick: 'nunchi', rounds: 7 }, 9);
    const st = () => s.full as unknown as MiniState;
    expect(st().s.solo).toBe('on');
    expect(st().s.pick).toBe('series');
    for (let i = 0; i < 20_000 && st().phase !== 'final'; i++) {
      const p = pendingHumans(s);
      s = p.length > 0 ? tryMove(s, p[0]) : advance(s, 250);
    }
    expect(st().phase).toBe('final');
    expect(st().kinds.length).toBe(7);
    for (const k of st().kinds) expect(SOLO_KINDS).toContain(k);
    expect(startLocal('minigames', seats, { pick: 'mash' }, 1).full).toMatchObject({ s: { pick: 'mash' } });
  });

  it('차례인 사람이 「시작」을 누를 때까지 시계가 멈추고, 낸 결과는 순위에 들어간다', () => {
    let s = startLocal('minigames', seats, { pick: 'reaction', rounds: 3 }, 4);
    while (pendingHumans(s).length === 0) s = advance(s, 250);
    expect(pendingHumans(s)).toEqual(['L0', 'L1']);
    const t = s.clock;
    for (let i = 0; i < 100; i++) s = advance(s, 250);
    expect(s.clock).toBe(t);
    // 아빠는 폰 안 시계로 평균 180ms, 엄마는 세 번 다 부정출발 (1초)
    s = act(s, 'L0', { type: 'result', v: 180 }) as LocalSession;
    expect(s.clock).toBeGreaterThanOrEqual((s.full as unknown as MiniState).endAt);
    expect(pendingHumans(s)).toEqual(['L1']);
    s = act(s, 'L1', { type: 'result', v: 1000 }) as LocalSession;
    expect(pendingHumans(s)).toEqual([]);
    for (let i = 0; i < 200 && (s.full as unknown as MiniState).phase === 'go'; i++) s = advance(s, 250);
    const m = s.full as unknown as MiniState;
    expect(m.phase).toBe('result');
    expect(m.res.L0).toBe(180);
    expect(m.rank.L1).toBe(3);
  });

  it('연타 결과는 끝난 뒤로 시계를 옮겨서 받는다', () => {
    let s = startLocal('minigames', [human('A', '가'), human('B', '나')], { pick: 'mash', rounds: 3 }, 2);
    while (pendingHumans(s).length === 0) s = advance(s, 250);
    const m = s.full as unknown as MiniState;
    expect(soloClock(s)).toBe(m.endAt);
    const r = act(s, 'A', { type: 'result', v: 77 });
    expect('error' in r).toBe(false);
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
