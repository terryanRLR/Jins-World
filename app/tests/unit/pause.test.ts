// 쉬는 시간 (engine/pause.ts): 멈췄다가 그대로 이어지나 · 10분을 못 넘기나 · 꾀를 못 부리나
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import { KINDS as ALL_KINDS } from '../../src/engine/miniMath';
import {
  COUNT_MS, LIMIT_MS, fixPause, gameClock, gameTimeOf, isHidden, isResting, pauseOf, seatsAfter, spotOf, type PauseField,
} from '../../src/engine/pause';
import { AWAY_SITOUT_MS, isError, needsProxy, isSittingOut, type BaseState, type SeatInfo } from '../../src/engine/types';

type Any = Record<string, any>;
const T0 = 1_800_000_000_000;
const human = (id: string, more: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...more });
const npc = (id: string): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: 'normal' });
const wash = (game: string, s: unknown): Any => GAMES[game].normalize(JSON.parse(JSON.stringify(s))) as Any;

/** 심판 하나를 흉내 낸다. 상태는 늘 Firebase 를 거친 모양으로 */
class Table {
  now = T0; st: Any; seats: SeatInfo[];
  constructor(public game: string, seats: SeatInfo[], settings: Any = {}, seed = 7) {
    this.seats = seats;
    this.st = wash(game, GAMES[game].init({ ...(GAMES[game].defaultSettings as object), ...settings }, this.ctx(), seed));
  }
  ctx(at?: number) { return { now: this.now, seats: this.seats, chips: {}, ...(at ? { at } : {}) }; }
  tick(ms = 500) { this.now += ms; const n = GAMES[this.game].tick(this.st as unknown as BaseState, this.ctx()); if (n) this.st = wash(this.game, n); return !!n; }
  run(ms: number) { for (let t = 0; t < ms; t += 500) this.tick(); }
  act(seat: string, a: Any, at?: number): string | null {
    const r = GAMES[this.game].apply(this.st as unknown as BaseState, seat, a, this.ctx(at));
    if (isError(r)) return r.error;
    this.st = wash(this.game, r); return null;
  }
  get p(): PauseField { return pauseOf(this.st); }
  get inner(): string { const { pause: _p, ...rest } = this.st; return JSON.stringify(rest); }
  seat(id: string, more: Partial<SeatInfo>) { this.seats = this.seats.map((x) => (x.id === id ? { ...x, ...more } : x)); }
  untilRest(ms = 400_000) { for (let t = 0; t < ms && this.p.now?.stage === 'ask'; t += 500) this.tick(); }
}
const four = () => [human('A'), human('B'), npc('N1'), npc('N2')];
/** 라이어 찾기와 몸으로 말해요는 사람만 한다 */
const mates = (game: string) => (game === 'liarfind' || game === 'bodytalk' ? ['A', 'B', 'C', 'D'].map((x) => human(x)) : four());
const solo = () => [human('A'), npc('N1'), npc('N2'), npc('N3')];

const CASES: [string, string, Any][] = [
  ...['chuiniu', 'blackjack', 'onecard', 'thief', 'liar', 'hula', 'sevenpoker', 'sevens', 'holdem', 'indian', 'liarfind', 'bodytalk', 'tycoon', 'yacht', 'yut', 'chosung', 'jjirit', 'bingo', 'seotda', 'relay', 'mywords', 'mafia', 'dots', 'gostop', 'kart', 'bloom', 'bunsik', 'kimjang', 'cockpit', 'kong', 'tank', 'ring', 'raid', 'practice'].map((g) => [g, g, {}] as [string, string, Any]),
  ...['big', 'guess', 'hand', 'duel', 'greed'].map((mode) => [`dice:${mode}`, 'dice', { mode }] as [string, string, Any]),
  ...ALL_KINDS.map((k) => [`mini:${k}`, 'minigames', { pick: k, rounds: 3 }] as [string, string, Any]),
];

describe('멈췄다 이어도 똑같다 (모든 게임)', () => {
  it.each(CASES)('%s: 아무 때나 혼자 멈춰도 안 멈춘 판과 글자 하나 안 다르다', (_n, game, settings) => {
    const humanOnly = game === 'bodytalk' || ['vote', 'balance', 'wordbomb'].includes(settings.pick);
    if (humanOnly) return; // 사람이 둘 이상이어야 하는 게임은 혼자 못 한다
    const a = new Table(game, solo(), settings); const b = new Table(game, solo(), settings);
    let pauses = 0;
    for (let i = 0; i < 500 && a.st.phase !== 'final'; i++) {
      a.tick(); b.tick();
      expect(b.inner).toBe(a.inner);
      if (i % 37 === 11 && a.st.phase !== 'final') {
        expect(b.act('A', { type: 'rest', why: 'water' })).toBeNull();
        expect(b.p.now?.stage).toBe('rest');
        const frozen = b.inner; b.run(90_000);
        expect(b.inner).toBe(frozen); // 1분 반 동안 아무 일도 안 일어난다
        expect(b.act('A', { type: 'back' })).toBeNull();
        while (b.p.now) b.tick(500);
        b.now -= 0; pauses++;
        // 다시 시작한 순간의 게임 시계는 멈춘 때 그대로
        expect(gameClock(b.p, b.now)).toBe(a.now);
      }
    }
    expect(pauses).toBeGreaterThan(2);
  });

  it.each(CASES)('%s: 다른 사람이 있으면 깨끗한 자리에서 멈추고, 그 뒤가 똑같다', (_n, game, settings) => {
    const a = new Table(game, mates(game), settings); const b = new Table(game, mates(game), settings);
    let started = false; let rests = 0;
    for (let i = 0; i < 900 && a.st.phase !== 'final'; i++) {
      a.tick(); b.tick();
      if (i === 5) expect(b.act('B', { type: 'rest', why: 'smoke' })).toBeNull();
      if (b.p.now && b.p.now.stage !== 'ask' && !started) {
        started = true; rests++;
        // 멈춘 순간의 판은 안 멈춘 판과 같고, 막 열린 차례다
        expect(b.inner).toBe(a.inner);
        const s = spotOf(b.st); expect(s.open).toBe(true);
        expect(b.p.now.hide).toBe(true);
        b.run(200_000); expect(b.inner).toBe(a.inner);
        b.act('A', { type: 'back' }); expect(b.p.now?.stage).toBe('rest');
        for (const x of b.seats) if (!x.isNpc) b.act(x.id, { type: 'back' });
        expect(b.p.now?.stage).toBe('go');
        while (b.p.now) b.tick();
        expect(gameClock(b.p, b.now)).toBe(a.now);
      }
      expect(b.inner).toBe(a.inner);
    }
    if (a.st.phase !== 'final' || rests) expect(rests).toBe(1);
  });
});

describe('혼자 (나머지는 NPC)', () => {
  it('바로 멈추고 몇 시간이 지나도 그대로, 몇 번이고 다시 멈춘다', () => {
    const t = new Table('onecard', solo());
    for (let i = 0; i < 4; i++) {
      t.run(3_000); expect(t.act('A', { type: 'rest', why: 'toilet' })).toBeNull();
      expect(t.p.now).toMatchObject({ stage: 'rest', until: 0, hide: false });
      t.now += 5 * 3_600_000; expect(t.tick()).toBe(false); expect(isResting(t.p)).toBe(true);
      t.act('A', { type: 'back' }); t.run(COUNT_MS + 500); expect(t.p.now).toBeNull();
    }
    expect(t.p.used).toEqual({});
  });
  it('구경하는 사람은 안 센다', () => {
    const t = new Table('onecard', [...solo(), human('W', { role: 'spectator' })]);
    t.act('A', { type: 'rest', why: 'rest' }); expect(t.p.now?.until).toBe(0);
    expect(t.act('W', { type: 'rest', why: 'rest' })).toMatch(/앉은 사람/);
    expect(t.act('W', { type: 'back' })).toMatch(/앉은 사람/);
  });
  it('쉬는 사이 다른 사람이 앉으면 그때부터 10분이고 판을 가린다', () => {
    const t = new Table('onecard', solo()); t.act('A', { type: 'rest', why: 'rest' }); t.now += 3_600_000; t.tick();
    t.seats = [...t.seats, human('B')]; t.tick(); const at = t.now;
    expect(t.p.now).toMatchObject({ until: at + LIMIT_MS, hide: true }); expect(t.p.used).toEqual({ A: 1 });
    t.run(LIMIT_MS + 1_000); expect(t.p.now).toBeNull();
  });
  it('멈춘 사람이 방을 나가고 사람이 아무도 없으면 이어서 한다', () => {
    const t = new Table('onecard', solo()); t.act('A', { type: 'rest', why: 'rest' });
    t.seats = t.seats.filter((x) => x.id !== 'A'); t.tick(); expect(t.p.now).toBeNull();
  });
});

describe('다른 사람이 있을 때', () => {
  const resting = (game = 'onecard', seats = four(), settings: Any = {}) => { const t = new Table(game, seats, settings); t.run(2_000); expect(t.act('A', { type: 'rest', why: 'toilet' })).toBeNull(); t.untilRest(); expect(t.p.now?.stage).toBe('rest'); return t; };

  it('10분이 지나면 저절로 시작하고, 1초도 더 못 쉰다', () => {
    const t = resting(); const from = t.p.now!.from;
    while (t.p.now) t.tick(); expect(t.now - from).toBeLessThanOrEqual(LIMIT_MS + 500); expect(t.now - from).toBeGreaterThanOrEqual(LIMIT_MS);
  });
  it('모두 준비하면 일찍 시작한다. 한 사람만 눌러서는 안 된다', () => {
    const t = resting(); t.act('A', { type: 'back' }); t.run(20_000); expect(t.p.now?.stage).toBe('rest');
    t.act('B', { type: 'back' }); expect(t.p.now?.stage).toBe('go'); t.run(COUNT_MS + 500); expect(t.p.now).toBeNull(); expect(t.p.late).toEqual({});
  });
  it('한 사람이 한 게임에 한 번. 다른 사람은 따로 쓸 수 있다', () => {
    const t = resting(); t.act('A', { type: 'back' }); t.act('B', { type: 'back' }); t.run(4_000);
    expect(t.act('A', { type: 'rest', why: 'water' })).toMatch(/1번만/);
    expect(t.act('B', { type: 'rest', why: 'water' })).toBeNull();
    expect(t.act('A', { type: 'rest', why: 'water' })).toMatch(/벌써/);
  });
  it('취소하면 안 센다. 남의 예약은 못 없앤다', () => {
    const t = new Table('onecard', four()); t.act('A', { type: 'rest', why: 'water' });
    expect(t.act('B', { type: 'restOff' })).toMatch(/멈추자고 한 사람/); expect(t.act('A', { type: 'restOff' })).toBeNull();
    expect(t.p.now).toBeNull(); expect(t.act('A', { type: 'rest', why: 'water' })).toBeNull();
  });
  it('차례대로 하는 게임은 멈추자고 한 사람 차례 앞에서 안 멈춘다 (새 판이 막 열린 때는 괜찮다)', () => {
    for (const game of ['onecard', 'thief', 'liar', 'hula', 'sevens', 'holdem', 'indian', 'sevenpoker', 'tycoon', 'chuiniu', 'yut', 'bingo', 'seotda', 'dots', 'gostop']) for (let seed = 1; seed <= 6; seed++) {
      const t = new Table(game, four(), {}, seed); t.run(1_000 + seed * 700); if (t.act('A', { type: 'rest', why: 'rest' })) continue;
      const round = t.st.round; t.untilRest(); if (!t.p.now) continue; // 예약한 채 게임이 끝났다
      if (t.st.round === round) expect(t.st.turn, `${game} ${seed}`).not.toBe('A');
    }
  });
  it('쉬는 동안 공개 화면과 내 화면에 판이 없다', () => {
    for (const [, game, s] of CASES) {
      const t = new Table(game, mates(game), s); t.run(1_000); t.act('A', { type: 'rest', why: 'rest' }); t.untilRest(); if (!t.p.now) continue;
      expect(isHidden(t.p)).toBe(true);
      const pub = GAMES[game].publicView(t.st as unknown as BaseState) as Any;
      expect(Object.keys(pub).sort()).toEqual(['game', 'pause']);
      for (const x of ['A', 'B']) expect(GAMES[game].privateView(t.st as unknown as BaseState, x)).toBeNull();
      expect(t.act('B', { type: 'play', cards: [1] })).toMatch(/쉬는 시간/);
    }
  });
  it('게임이 끝나면 예약은 사라지고, 끝난 뒤에는 못 멈춘다', () => {
    const t = new Table('minigames', four(), { pick: 'nunchi', rounds: 1, twist: 'off' }); t.run(5_000); t.act('A', { type: 'rest', why: 'rest' });
    t.run(60_000); expect(t.st.phase).toBe('final'); expect(t.p.now).toBeNull(); expect(t.act('A', { type: 'rest', why: 'rest' })).toMatch(/끝났어요/);
  });
  it('안 온 사람 자리는 NPC 가 맡고, 왔다고 하면 돌려준다. 다음 판에서 빠지지 않는다', () => {
    const t = resting(); t.act('A', { type: 'back' }); t.seat('B', { awayMs: LIMIT_MS });
    while (t.p.now) { t.tick(); t.seat('B', { awayMs: t.seats[1].awayMs + 500 }); }
    expect(t.p.late).toEqual({ B: true });
    const seen = () => seatsAfter(t.p, t.seats, t.now).find((x) => x.id === 'B')!;
    expect(needsProxy(seen())).toBe(true); expect(isSittingOut(seen())).toBe(false);
    // 화면을 켜 두기만 해도(자리 비움 0) 「왔어요」 전에는 NPC 가 맡는다
    t.seat('B', { awayMs: 0 }); expect(needsProxy(seen())).toBe(true);
    expect(t.act('B', { type: 'back' })).toBeNull(); expect(needsProxy(seen())).toBe(false);
  });
  it('준비를 누르고 폰을 꺼 둔 사람도 다시 시작한 뒤부터만 자리 비움을 센다', () => {
    const t = resting(); t.act('A', { type: 'back' }); t.act('B', { type: 'back' }); t.run(4_000); t.seat('B', { awayMs: AWAY_SITOUT_MS + 60_000 });
    const b = seatsAfter(t.p, t.seats, t.now)[1]; expect(needsProxy(b)).toBe(true); expect(isSittingOut(b)).toBe(false);
    t.now += AWAY_SITOUT_MS; expect(isSittingOut(seatsAfter(t.p, t.seats, t.now)[1])).toBe(true);
  });
  it('쉬는 사이 나간 사람은 안 기다린다. 혼자 남으면 끝이 없다', () => {
    const t = resting('onecard', [human('A'), human('B'), human('C'), npc('N')]); t.act('A', { type: 'back' }); t.act('B', { type: 'back' }); expect(t.p.now?.stage).toBe('rest');
    t.seats = t.seats.filter((x) => x.id !== 'C'); t.tick(); expect(t.p.now?.stage).toBe('go');
    const u = resting(); u.seats = u.seats.filter((x) => x.id !== 'B'); u.now += 3_600_000; u.tick(); expect(u.p.now).toMatchObject({ until: 0, stage: 'rest' });
    u.act('A', { type: 'back' }); u.run(4_000); expect(u.p.now).toBeNull();
  });
  it('멈춘 사람이 안 돌아와도 남은 사람끼리 규칙은 같다', () => {
    const t = resting(); t.seats = t.seats.filter((x) => x.id !== 'A'); t.tick(); expect(t.p.now?.wait).toEqual(['B']); t.act('B', { type: 'back' }); t.run(4_000); expect(t.p.now).toBeNull();
  });
  it('「나만 다녀올게」를 누른 사람은 안 기다린다', () => {
    const t = resting(); t.act('A', { type: 'back' }); t.seat('B', { brb: true }); t.tick(); expect(t.p.now?.stage).toBe('go');
  });
});

describe('시계와 심판 폰', () => {
  it('폰이 모두 꺼져 있다가 늦게 켜져도 바로 끝나고, 게임 시간은 안 흐른다', () => {
    const t = new Table('holdem', four()); t.run(2_000); t.act('A', { type: 'rest', why: 'rest' }); t.untilRest(); const left = t.st.deadline - gameClock(t.p, t.now);
    t.now += 40 * 60_000; t.tick(); expect(t.p.now).toBeNull(); expect(t.st.deadline - gameClock(t.p, t.now)).toBe(left);
  });
  it('시계가 7분 느려진 심판 폰도 서버 시각이 찍힌 똑딱을 받으면 10분에 끝낸다', () => {
    const t = new Table('onecard', four()); t.act('A', { type: 'rest', why: 'rest' }); t.untilRest(); const from = t.p.now!.from;
    t.now -= 7 * 60_000; const left = t.st.deadline - gameClock(t.p, t.now);
    expect(t.act('B', { type: 'restTick' }, from + LIMIT_MS - 60_000)).toBeNull(); expect(isResting(t.p)).toBe(true);
    expect(t.act('B', { type: 'restTick' }, from + LIMIT_MS)).toBeNull(); expect(t.p.now).toBeNull();
    expect(t.st.deadline - gameClock(t.p, t.now)).toBe(left);
  });
  it('저장했다 다시 읽어도 같다', () => {
    const t = new Table('onecard', four()); t.act('A', { type: 'rest', why: 'smoke' }); t.untilRest();
    expect(fixPause(JSON.parse(JSON.stringify(t.p)))).toEqual(t.p); expect(fixPause(undefined).now).toBeNull();
  });
  it('지나간 시각을 게임 시계로 바꾼다', () => {
    const p: PauseField = { ...fixPause(null), shift: 1_000, lastFrom: 5_000, backAt: 5_600 };
    expect(gameTimeOf(p, 6_000)).toBe(5_000); expect(gameTimeOf(p, 5_300)).toBe(4_600); expect(gameTimeOf(p, 4_000)).toBe(3_600);
  });
  it('눈치게임: 쉰 뒤에도 누른 시각이 맞다', () => {
    const t = new Table('minigames', solo(), { pick: 'nunchi', rounds: 1, twist: 'off' }); t.run(4_500); t.act('A', { type: 'rest', why: 'rest' }); t.now += 60_000; t.act('A', { type: 'back' }); t.run(3_500);
    t.now += 100; const at = t.now - 40; expect(t.act('A', { type: 'press', at }, at)).toBeNull();
    expect(t.st.presses.find((x: Any) => x.seat === 'A').at).toBe(at - t.p.shift);
  });
});
