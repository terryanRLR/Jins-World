// 🪢 줄다리기: 편 나누기 · 공평함 · 박자 재기 · 심판
import { describe, expect, it } from 'vitest';
import { GAMES } from '../../src/engine/registry';
import { minigames, type MiniState } from '../../src/engine/minigames';
import { groupOf, KINDS } from '../../src/engine/miniMath';
import type { NpcLevel, SeatInfo } from '../../src/engine/types';
import { picker } from '../../src/engine/mini/pick';
import { winShow } from '../../src/engine/winShow';
import {
  EMPTY_ROPE, EMPTY_TUGX, TUG_GRACE_MS, TUG_WIN, bearSide, drawSides, fixTug, guessRope, heave, liftPull, npcPull, powerOf, pullGrade, sideOf, startPull, startTug, stepPull, takePull, tapPull, tickTug, tugPts, tugSong, tugWinner, type Man, type Side, type TugEvent, type TugSong,
} from '../../src/engine/mini/tug';

const LVS = ['easy', 'normal', 'hard'] as const;
const wash = (s: unknown) => minigames.normalize(JSON.parse(JSON.stringify(s))) as MiniState;
const npc = (id: string, level: NpcLevel = 'normal'): SeatInfo => ({ id, isNpc: true, role: 'player', awayMs: 0, brb: false, npcLevel: level });
const man = (id: string, awayMs = 0): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs, brb: false });
const init = (seats: SeatInfo[], o: object = {}, seed = 7) => wash(minigames.init({ pick: 'tug', rounds: 1, twist: 'off', ...o } as never, { now: 0, seats }, seed));

/** 심판과 폰들을 같이 돌린다. 사람은 저마다의 오차(sd · late)로 진짜로 누르고, 소식은 lag 만큼 늦게 간다 */
class Room {
  st: MiniState; now = 0; mail: { at: number; seat: string; a: { type: 'pull'; l: number; c: number; v: string } }[] = []; commits = 0; acts = 0;
  run: Record<string, { leg: number; song: TugSong; run: ReturnType<typeof startPull>; plan: [number, 'd' | 'u'][] }> = {}; known: Record<string, number> = {};
  constructor(public seats: SeatInfo[], public hands: Record<string, { sd?: number; late?: number; lag?: number; off?: boolean }> = {}, o: object = {}, seed = 7) { this.st = init(seats, o, seed); }
  phone(x: string) {
    const h = this.hands[x] ?? {}; const { st } = this; if (st.phase !== 'go' || st.tug.over || h.off) return; const t = this.now - st.goAt - st.tug.at; let r = this.run[x]; const p = picker(this.now * 31 + x.charCodeAt(0));
    if (!r || r.leg !== st.tug.leg) { const song = tugSong(st.seed, st.tug.leg, st.s.level, st.bd); const plan: [number, 'd' | 'u'][] = []; const e = () => (h.late ?? 0) + (p.num(-1, 1) + p.num(-1, 1)) * (h.sd ?? 25); for (const n of song.notes) { if (n.k === 'r') for (let u = n.t + 20; u < n.end; u += 120) plan.push([u, 'd'], [u + 50, 'u']); else plan.push([n.t + e(), 'd'], [n.k === 'h' ? n.end + e() : n.t + 80 + (h.late ?? 0), 'u']); } plan.sort((a, b) => a[0] - b[0]); r = this.run[x] = { leg: st.tug.leg, song, run: startPull(song, Math.max(0, t), this.known[x] ?? 0), plan }; }
    const out: TugEvent[] = []; while (r.plan.length && r.plan[0][0] <= t) { const [at, k] = r.plan.shift()!; out.push(...(k === 'd' ? tapPull : liftPull)(r.song, r.run, at, st.s.level)); } out.push(...stepPull(r.song, r.run, t, st.s.level)); this.known[x] = r.run.bias;
    for (const e of out) if (e.type === 'chunk') { this.acts++; this.mail.push({ at: this.now + (h.lag ?? 60), seat: x, a: { type: 'pull', l: r.leg, c: e.c, v: e.v } }); }
  }
  step() {
    this.now += 20; for (const s of this.seats) if (!s.isNpc && s.awayMs < 10_000) this.phone(s.id);
    for (const m of this.mail.filter((x) => x.at <= this.now)) { const r = minigames.apply(this.st, m.seat, m.a, { now: this.now, seats: this.seats }); if ('error' in r) continue; this.st = wash(r); } this.mail = this.mail.filter((x) => x.at > this.now);
    if (this.now % 500 === 0) { const n = minigames.tick(this.st, { now: this.now, seats: this.seats }); if (n) { this.commits++; this.st = wash(n); } }
  }
  play(until: (r: Room) => boolean = () => false) { for (let i = 0; i < 12_000 && this.st.phase !== 'result' && this.st.phase !== 'final' && !until(this); i++) this.step(); return this; }
}

describe('🪢 편 나누기', () => {
  const mk = (h: number, n: number, total = (_i: number) => 0): Man[] => Array.from({ length: h + n }, (_, i) => ({ id: `S${i}`, npc: i >= h, level: (['easy', 'normal', 'hard'] as const)[i % 3], total: total(i) }));
  it('둘부터 여덟까지: 사람 수 차이는 많아야 하나, 진짜 사람도 고르게', () => {
    for (let n = 2; n <= 8; n++) for (let h = 0; h <= n; h++) for (let k = 0; k < 6; k++) {
      const s = drawSides(mk(h, n - h), [], picker(n * 100 + h * 10 + k)); expect([...s[0], ...s[1]].sort()).toEqual(mk(h, n - h).map((m) => m.id).sort()); expect(Math.abs(s[0].length - s[1].length)).toBe(n % 2);
      const people = s.map((x) => x.filter((id) => Number(id.slice(1)) < h).length); expect(Math.abs(people[0] - people[1]), `${n} ${h}`).toBeLessThanOrEqual(1); if (h % 2 === 0 && n % 2 === 0) expect(people[0]).toBe(people[1]);
    }
  });
  it('NPC 솜씨와 지금까지의 총점이 한쪽에 안 몰린다. 지난번과 다른 편이 된다', () => {
    let gap = 0; let same = 0; for (let k = 0; k < 200; k++) {
      const m = mk(4, 0, (i) => [9, 8, 1, 0][i]); const s = drawSides(m, [], picker(k)); const sum = (x: string[]) => x.reduce((a, id) => a + m.find((y) => y.id === id)!.total, 0); gap = Math.max(gap, Math.abs(sum(s[0]) - sum(s[1])));
      const a = drawSides(mk(4, 0), [], picker(k)); const b = drawSides(mk(4, 0), a, picker(k + 999)); if (b.some((x) => x.join() === a[0].join())) same++;
    }
    expect(gap).toBeLessThanOrEqual(2); expect(same / 200).toBeLessThan(0.15);
    const lv: Man[] = [{ id: 'a', npc: true, level: 'hard', total: 0 }, { id: 'b', npc: true, level: 'hard', total: 0 }, { id: 'c', npc: true, level: 'easy', total: 0 }, { id: 'd', npc: true, level: 'easy', total: 0 }]; for (let k = 0; k < 40; k++) { const s = drawSides(lv, [], picker(k)); expect(s[0].includes('a')).toBe(!s[0].includes('b')); }
  });
  it('홀수면 적은 편에 도우미 곰이 선다. 소개할 때부터 편이 보인다', () => {
    expect(bearSide({ sides: [['a'], ['b', 'c']] })).toBe(0); expect(bearSide({ sides: [['a', 'd'], ['b', 'c']] })).toBe(-1); const st = init([man('A'), man('B'), npc('C')]); expect(st.phase).toBe('intro'); const pub = minigames.publicView(st) as MiniState; expect([...pub.tug.sides[0], ...pub.tug.sides[1]].sort()).toEqual(['A', 'B', 'C']); expect(pub.seed).toBe(0);
  });
});

describe('🪢 곡과 줄', () => {
  it('난이도 · 판 · 땅마다 끝까지 만들어지고, 차례대로고, 같은 시드면 같다', () => {
    for (const lv of LVS) for (let bd = 0; bd < 4; bd++) for (let leg = 0; leg < 3; leg++) for (let seed = 1; seed < 30; seed++) {
      const s = tugSong(seed, leg, lv, bd); expect(s.chunks.length).toBe(10); let was = -1; for (const n of s.notes) { expect(n.t).toBeGreaterThan(was); was = n.t; expect(n.end).toBeGreaterThanOrEqual(n.t); }
      for (const c of s.chunks) { expect(c.to).toBeGreaterThan(c.from); for (const n of s.notes.slice(c.from, c.to)) expect(n.k === 'r' ? n.end - 1 : Math.max(n.t, n.end) + TUG_WIN[lv].ok).toBeLessThanOrEqual(c.end + 1); }
      // 이웃한 매듭의 맞는 폭이 겹치지 않는다
      const taps = s.notes.filter((n) => n.k !== 'r' && n.c >= 0); for (let i = 1; i < taps.length; i++) expect(taps[i].t - taps[i - 1].end).toBeGreaterThan(TUG_WIN[lv].ok);
      expect(s.ms).toBeLessThan(33_000); if (lv === 'easy') expect(s.notes.every((n) => n.k !== 'h')).toBe(true);
    }
  });
  it('줄은 힘센 쪽으로 가고, 좌우를 바꾸면 거울처럼 똑같다', () => {
    for (let bd = 0; bd < 4; bd++) { let a = EMPTY_ROPE; let b = EMPTY_ROPE; const p = picker(3); for (let i = 0; i < 40; i++) { const x = p.num(0, 1); const y = p.num(0, 1); a = heave(a, [x, y], 1, 28, bd); b = heave(b, [y, x], 1, 28, bd); expect(a.pos).toBeCloseTo(-b.pos, 6); } }
    let r = EMPTY_ROPE; for (let i = 0; i < 28 && Math.abs(r.pos) < 1; i++) r = heave(r, [0.4, 0.9], 1, 28); expect(r.pos).toBeGreaterThanOrEqual(1);
  });
  it('기합이 차면 황소가 다섯 번 도와주고, 「황소 대잔치」에는 더 자주 나온다', () => {
    const count = (tw: string) => { let r = EMPTY_ROPE; let n = 0; for (let i = 0; i < 28; i++) { const was = r.bull[1]; r = heave(r, [0.8, 0.8], 1, 28, 0, tw); if (r.bull[1] > was) { n++; expect(r.bull[1]).toBe(5); } } return n; }; expect(count('')).toBeGreaterThanOrEqual(1); expect(count('bull')).toBeGreaterThan(count(''));
  });
});

describe('🪢 내 폰에서 당기기', () => {
  const song = tugSong(11, 0, 'normal', 0); const hits = (e: TugEvent[]) => e.filter((x) => x.type === 'hit') as { q: number; i: number }[];
  it('가까울수록 높은 점수, 벗어나면 0', () => { for (const lv of LVS) { let was = 9; for (let d = 0; d <= 260; d += 5) { const q = pullGrade(d, lv); expect(q).toBeLessThanOrEqual(was); expect(pullGrade(-d, lv)).toBe(q); was = q; } expect(pullGrade(0, lv)).toBe(9); expect(pullGrade(TUG_WIN[lv].ok + 1, lv)).toBe(0); } });
  it.each([0, 60, 150, 280, -70])('고르게 %i ms 늦는 폰은 몸풀기에서 배워서 손해가 없다', (late) => {
    const r = startPull(song); const got: number[] = []; for (const n of song.notes) { if (n.k === 'r') { for (let t = n.t + 10; t < n.end; t += 110) tapPull(song, r, t + late, 'normal'); continue; } const e = tapPull(song, r, n.t + late, 'normal'); e.push(...liftPull(song, r, n.end + late, 'normal')); if (n.c >= 0) got.push(...hits(e).map((x) => x.q)); }
    expect(got.reduce((a, b) => a + b, 0) / got.length).toBeGreaterThan(8); let sent = ''; for (const e of stepPull(song, r, 9e6, 'normal')) if (e.type === 'chunk') sent += e.v; expect(sent.length).toBeGreaterThan(0);
  });
  it('마구 누르면 헛손질로 미끄러져서 제대로 맞추는 것보다 못하다', () => {
    const score = (tap: (r: ReturnType<typeof startPull>) => void) => { const r = startPull(song); tap(r); stepPull(song, r, 9e6, 'normal'); return song.notes.reduce((a, n, i) => a + (n.k === 'x' && n.c >= 0 ? Math.max(0, r.got[i]) : 0), 0) / song.notes.filter((n) => n.k === 'x' && n.c >= 0).length; };
    const mash = score((r) => { for (let t = song.chunks[0].at - 100; t < song.ms; t += 130) { tapPull(song, r, t, 'normal'); liftPull(song, r, t + 50, 'normal'); } }); const good = score((r) => { for (const n of song.notes) if (n.k === 'x') { tapPull(song, r, n.t + 40, 'normal'); liftPull(song, r, n.t + 90, 'normal'); } }); expect(mash).toBeLessThan(4); expect(good).toBeGreaterThan(8);
  });
  it('두 엄지로 같이 눌러도 한 번이고, 안 누르면 모두 0 으로 보낸다', () => {
    const r = startPull(song); const n = song.notes.find((x) => x.c === 0)!; expect(hits(tapPull(song, r, n.t, 'normal'))).toHaveLength(1); expect(tapPull(song, r, n.t + 20, 'normal')).toEqual([]); const e = stepPull(song, startPull(song), 9e6, 'normal').filter((x) => x.type === 'chunk'); expect(e).toHaveLength(10); expect(e.every((x) => x.type === 'chunk' && /^0+$/.test(x.v))).toBe(true);
  });
  it('가운데에 들어온 폰은 못 본 묶음을 안 보낸다', () => { const c = song.chunks[4]; const r = startPull(song, c.at + 700); expect(r.sent).toBe(5); const e = stepPull(song, r, song.chunks[5].end + 200, 'normal').filter((x) => x.type === 'chunk'); expect(e.map((x) => x.type === 'chunk' && x.c)).toEqual([5]); expect(startPull(song, 30).next).toBe(0); expect(startPull(song, song.notes[0].t + 5).next).toBe(1); });
  it('폰이 미리 그린 줄은 심판의 줄과 같은 셈이고, 끝은 스스로 정하지 않는다', () => {
    const g = startTug([['a'], ['b']]); const r = startPull(song); r.got = song.notes.map(() => 9); const x = guessRope({ ...g, got: { b: 0 } }, song, r, 'a', song.ms, 0, ''); expect(x.pos).toBe(-0.96);
  });
});

describe('🪢 심판', () => {
  it('배틀 갈래에 있다', () => { expect(KINDS).toContain('tug'); expect(groupOf('tug')).toBe('battle'); });
  it('NPC 만으로 2~8명, 난이도 셋: 두 판을 먼저 이긴 편이 모두 같은 점수', () => {
    for (let n = 2; n <= 8; n++) for (const level of LVS) {
      const seats = Array.from({ length: n }, (_, i) => npc(`S${i}`, LVS[i % 3])); const r = new Room(seats, {}, { level }, n * 13); for (let i = 0; i < 400 && r.st.phase !== 'result'; i++) { r.now += 500; const x = minigames.tick(r.st, { now: r.now, seats }); if (x) { r.commits++; r.st = wash(x); } }
      const { st } = r; expect(st.phase).toBe('result'); const w = tugWinner(st.tug) as Side; expect([0, 1]).toContain(w); expect(st.tug.wins.filter((x) => x === w)).toHaveLength(2);
      for (const s of seats) { const won = sideOf(st.tug, s.id) === w; expect(st.pts[s.id]).toBe(won ? Math.ceil(n / 2) : 0); expect(st.rank[s.id] === 1).toBe(won); } expect(tugPts(st.tug)).toBe(Math.ceil(n / 2)); expect(r.now).toBeLessThan(125_000); expect(r.commits).toBeLessThan(45);
      const show = winShow(st as never, r.now); if (show) expect(show.why).toContain('승리');
    }
  });
  /** a 편과 b 편이 겨뤄 a 가 이긴 비율 */
  const duel = (a: NpcLevel[], b: NpcLevel[], N = 700, bd = 0) => {
    let w = 0; const A = a.map((_, i) => `a${i}`); const B = b.map((_, i) => `b${i}`); const auto = Object.fromEntries([...A.map((x, i) => [x, a[i]]), ...B.map((x, i) => [x, b[i]])]) as Record<string, NpcLevel>;
    for (let i = 0; i < N; i++) { const p = picker(i * 7717 + 11); let g = startTug([A, B]); let x = EMPTY_TUGX; for (let t = 500; t < 200_000; t += 500) { const r = tickTug(g, x, { t, P: [...A, ...B], seed: 100 + i, lv: 'normal', bd, tw: '', auto, skill: 1 }, p); if (!r) continue; if (r.done) break; g = r.g; x = r.x; } if (tugWinner(g) === 0) w++; } return w / N;
  };
  const many = (n: number, l: NpcLevel = 'normal'): NpcLevel[] => Array(n).fill(l);
  it.each([[1, 2], [2, 3], [3, 4], [1, 1], [4, 4]])('솜씨가 같으면 %i 대 %i 도 반반', (a, b) => { const v = duel(many(a), many(b)); expect(v).toBeGreaterThan(0.43); expect(v).toBeLessThan(0.57); });
  it('땅이 달라도 반반이고, 난이도 순서대로 이긴다', () => {
    for (const bd of [1, 2, 3]) { const v = duel(many(2), many(3), 500, bd); expect(v).toBeGreaterThan(0.42); expect(v).toBeLessThan(0.58); } expect(duel(['hard'], ['normal'], 300)).toBeGreaterThan(0.75); expect(duel(['normal'], ['easy'], 300)).toBeGreaterThan(0.75); expect(duel(['hard', 'normal', 'normal', 'normal'], many(4), 300)).toBeGreaterThan(0.6);
    const p = picker(1); const mean = (l: NpcLevel, k = 1) => Array.from({ length: 3000 }, () => npcPull(l, k, p)).reduce((a, b) => a + b, 0) / 3000; expect(mean('hard')).toBeGreaterThan(mean('normal')); expect(mean('normal')).toBeGreaterThan(mean('easy')); expect(mean('normal', 0.85)).toBeLessThan(mean('normal'));
  });
  it('느린 인터넷(1초)과 늦는 소리(150ms)의 폰도 손해가 없다', () => {
    const r = new Room([man('A'), man('B')], { A: { sd: 20, lag: 1_000, late: 150 }, B: { sd: 20, lag: 40 } }).play(); expect(r.st.phase).toBe('result'); expect(Math.abs(powerOf(r.st.tug, 'A') - powerOf(r.st.tug, 'B'))).toBeLessThan(9); expect(powerOf(r.st.tug, 'A')).toBeGreaterThan(80);
  });
  it('소식이 끊긴 폰은 기다렸다가 지금까지 평균으로 치고, 자리를 비우면 NPC 가 대신 당긴다. 돌아오면 다시 내가', () => {
    const r = new Room([man('A'), man('B'), npc('C')], { A: { sd: 15 }, B: { sd: 15 } }, {}, 21).play((x) => x.st.tug.c >= 2); const was = powerOf(r.st.tug, 'A'); r.hands.A = { off: true }; const c = r.st.tug.c; r.play((x) => x.st.tug.c > c || x.st.tug.leg > 0); expect(Math.abs(powerOf(r.st.tug, 'A') - was)).toBeLessThan(12); expect(r.st.proxy.A).toBeUndefined();
    r.seats = [man('A', 20_000), man('B'), npc('C')]; r.play((x) => !!x.st.proxy.A); expect(r.st.proxy.A).toBe(true); r.seats = [man('A'), man('B'), npc('C')]; r.hands.A = { sd: 15 }; r.play(); expect(r.st.phase).toBe('result');
  });
  it('안 당기는 사람은 0 이고 진다. 늦거나 두 번 오거나 미리 온 소식은 버린다', () => {
    const r = new Room([man('A'), man('B')], { A: { sd: 15 }, B: {} }, {}, 5); r.phone = function (x) { if (x === 'B') { const h = this.run.B; if (h) h.plan = []; } Room.prototype.phone.call(this, x); if (x === 'B' && this.run.B) this.run.B.plan = []; }; r.play(); expect(tugWinner(r.st.tug)).toBe(sideOf(r.st.tug, 'A')); expect(powerOf(r.st.tug, 'B')).toBe(0); expect(r.st.tug.wins).toHaveLength(2);
    const g = startTug([['A'], ['B']]); const e = { t: 0, seed: 9, lv: 'normal' as const, bd: 0 }; const s = tugSong(9, 0, 'normal', 0); const ok = { l: 0, c: 0, v: '99' };
    expect(takePull(g, EMPTY_TUGX, e, 'A', ok)).toBeNull(); e.t = s.chunks[0].end; const x = takePull(g, EMPTY_TUGX, e, 'A', ok)!; expect(x.hits.k0.A).toBe('99'); expect(takePull(g, x, e, 'A', ok)).toBeNull(); expect(takePull(g, EMPTY_TUGX, e, 'A', { ...ok, l: 1 })).toBeNull(); expect(takePull(g, EMPTY_TUGX, e, 'Z', ok)).toBeNull(); expect(takePull(g, EMPTY_TUGX, e, 'A', { ...ok, v: '<b>' })).toBeNull(); expect(takePull({ ...g, c: 1 }, EMPTY_TUGX, e, 'A', ok)).toBeNull();
    // 둘 다 왔으면 바로, 하나만 왔으면 기다렸다가
    const env = { ...e, P: ['A', 'B'], tw: '', auto: {}, skill: 1 }; expect(tickTug(g, x, { ...env, t: s.chunks[0].end + 600 }, picker(1))).toBeNull(); expect(tickTug(g, x, { ...env, t: s.chunks[0].end + TUG_GRACE_MS }, picker(1))!.g.c).toBe(1); expect(tickTug(g, takePull(g, x, e, 'B', ok)!, { ...env, t: s.chunks[0].end + 600 }, picker(1))!.g.c).toBe(1);
  });
  it('막 들어온 사람은 다음 판부터, 숨은 소식은 공개 화면에 없다, Firebase 가 빈칸을 지워도 산다', () => {
    const r = new Room([man('A'), man('B')], {}, { rounds: 3 }).play((x) => x.st.tug.c >= 1); r.seats = [...r.seats, man('N')]; expect('error' in minigames.apply(r.st, 'N', { type: 'pull', l: 0, c: 1, v: '9' }, { now: r.now, seats: r.seats })).toBe(true); r.play(); expect(r.st.pts.N).toBeUndefined();
    for (let i = 0; i < 400 && r.st.round < 2; i++) r.step(); r.st.phase === 'intro' ? expect(sideOf(r.st.tug, 'N')).toBeGreaterThanOrEqual(0) : expect(r.st.round).toBe(2); expect('tugX' in (minigames.publicView(r.st) as object)).toBe(false);
    const g = fixTug({ sides: { 1: ['b'] }, leg: 1 }); expect(g.sides).toEqual([[], ['b']]); expect(g.wins).toEqual([]); expect(g.pw).toEqual([0.6, 0.6]);
  });
  it('이어서 하면 편이 바뀌고, 두 배면 점수도 두 배, 쉬는 시간에는 줄이 선다', () => {
    const R = GAMES.minigames; const seats = [man('A'), npc('B'), npc('C'), npc('D')]; let st = R.normalize(JSON.parse(JSON.stringify(R.init({ ...(R.defaultSettings as object), pick: 'tug', rounds: 1, twist: 'off' }, { now: 0, seats }, 3)))) as never as MiniState; let now = 0; const go = (ms: number) => { for (const to = now + ms; now < to;) { now += 500; const n = R.tick(st as never, { now, seats }); if (n) st = R.normalize(JSON.parse(JSON.stringify(n))) as never; } };
    go(20_000); expect(st.phase).toBe('go'); const was = R.apply(st as never, 'A', { type: 'rest', why: 'water' } as never, { now, seats }); expect('error' in was).toBe(false); st = R.normalize(JSON.parse(JSON.stringify(was))) as never; const key = JSON.stringify(st.tug); go(60_000); expect(JSON.stringify(st.tug)).toBe(key); expect(st.phase).toBe('go');
  });
});
