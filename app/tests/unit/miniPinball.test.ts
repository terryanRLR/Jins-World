import { describe, expect, it } from 'vitest';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { boxesOf } from '../../src/engine/mini/battle';
import {
  BOARDS, FULL_MS, JAM_LAST_MS, JAM_MS, MULT_MAX, PB_H, PB_MS, PB_SCORE_MAX, TIRED, boardOf, botPress, bumpX, canDrop, catchJam, dropBall, flipLen, multOf, pbNpcGain, pbNpcTotal, press, startPinball, stepPinball, type PbEvent, type PbRun,
} from '../../src/engine/mini/pinball';
import { picker } from '../../src/engine/mini/pick';
import { MINI_LEVELS, SOLO_KINDS, groupOf, howOf, type MiniLevel } from '../../src/engine/miniMath';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

/** 로봇이 한 판 친다 */
function play(seed: number, lv: MiniLevel, slip: number, each?: (r: PbRun, list: PbEvent[]) => void, calm = false, board = boardOf(seed)): PbRun {
  const r = startPinball(seed, 0, 0, board); let z = seed * 991; const rand = () => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return (z >>> 8) / 16777216; }; const mem = { until: [0, 0] as [number, number], miss: [0, 0] as [number, number] };
  for (let t = 16; t < PB_MS + 32; t += 16) { botPress(r, lv, slip, mem, rand); const list = stepPinball(r, lv, t, calm); each?.(r, list); } return r;
}
const seat = (id: string, npcLevel?: NpcLevel): SeatInfo => ({ id, name: id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}) } as unknown as SeatInfo);
const wash = (s: unknown) => minigames.normalize(JSON.parse(JSON.stringify(s))) as MiniState;
const start = (seats: SeatInfo[], seed = 5, o: Partial<MiniState['s']> = {}) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'pinball', rounds: 1, ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats: SeatInfo[]) => { const r = minigames.apply(st, who, a, { now, seats }); return isError(r) ? r.error : wash(r); };

describe('달나라 핀볼 · 판', () => {
  it('판이 셋이고, 아래쪽(방망이 둘레)은 셋이 똑같다. 벽은 바람개비 옆만 빼고 좌우가 같다', () => {
    expect(BOARDS.map((b) => b.id)).toEqual([0, 1, 2]); expect([3, 4, 5].map(boardOf)).toEqual([0, 1, 2]); expect(new Set(BOARDS.map((b) => b.word)).size).toBe(3); const key = (s: number[]) => s.slice(0, 4).map((v) => v.toFixed(3)).join(); const low = (b: (typeof BOARDS)[number]) => b.segs.filter((s) => s[1] >= 100 || s[3] >= 100).map(key).sort();
    for (const b of BOARDS) {
      const L = b.segs.filter((s) => ![15, 85].includes(s[0]) && s[1] !== 6 && s[0] !== s[2] || s[1] >= 100); const all = new Set(L.map(key)); for (const [p, q, r, t] of L) expect(all.has(key([100 - p, q, 100 - r, t])), b.name).toBe(true);
      expect(low(b)).toEqual(low(BOARDS[0])); expect(b.stars, b.name).toHaveLength(5); expect(b.bumps).toHaveLength(3); expect(b.lanes).toHaveLength(3); expect(b.word).toHaveLength(3); expect(b.holes.length).toBeGreaterThan(0);
    }
  });
  it('떠다니는 떡은 벽에도 다른 떡에도 안 닿는다', () => { for (const b of BOARDS) for (let t = 0; t < PB_MS; t += 50) { const at = b.bumps.map((o) => ({ x: bumpX(o, t), y: o.y, r: o.r })); for (const o of at) { expect(o.x - o.r).toBeGreaterThan(8); expect(o.x + o.r).toBeLessThan(92); } for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y), b.name).toBeGreaterThan(at[i].r + at[j].r + 2); } });
  it('은하수의 물살은 공을 옆으로 밀고, 동굴의 굴에 빠지면 건너편으로 나온다', () => {
    const push = (board: 0 | 1) => { const r = startPinball(1, 0, 500, board); r.hold = -1; r.balls = [{ x: 14, y: 57, vx: 0, vy: 0, hole: -1, slow: 0 }]; stepPinball(r, 'normal', 1_000); return r.balls[0].x; }; expect(push(0)).toBeCloseTo(14, 0); expect(push(1)).toBeGreaterThan(18);
    const r = startPinball(1, 0, 0, 2); r.hold = -1; const [right, left] = BOARDS[2].holes; r.balls = [{ x: right.x, y: right.y - 1, vx: 0, vy: 0, hole: -1, slow: 0 }]; const list = stepPinball(r, 'normal', 960).map((e) => e.type); expect(list).toContain('hole'); expect(list).toContain('out'); expect(Math.abs(r.balls[0].x - left.x)).toBeLessThan(12); expect(r.balls[0].vx).toBeGreaterThan(20);
  });
  it('어느 판에서나 별 · 글자 길 · 굴 · 떡이 다 쓰이고, 공이 갇히지 않는다', () => {
    for (const b of BOARDS) { const n: Record<string, number> = {}; const seen = new Set<string>(); let stuck = 0; for (let s = 1; s <= 8; s++) play(s * 31, 'normal', 0.3, (r, l) => { for (const e of l) { n[e.type] = (n[e.type] ?? 0) + 1; if ('i' in e) seen.add(`${e.type}${e.i}`); } for (const x of r.balls) if (x.slow > 3_000) stuck++; }, false, b.id); for (const k of ['star', 'lane', 'bump', 'hole', 'dal', 'stars', 'kick']) expect(n[k] ?? 0, `${b.name} ${k}`).toBeGreaterThan(0); for (let i = 0; i < 5; i++) expect(seen.has(`star${i}`), `${b.name} ${i}`).toBe(true); for (let i = 0; i < 3; i++) { expect(seen.has(`lane${i}`)).toBe(true); expect(seen.has(`bump${i}`)).toBe(true); } expect(stuck).toBe(0); }
  }, 30_000);
  it('공은 판을 뚫고 나가지 않고, 점수는 오르기만 하고, 끝까지 간다', () => {
    for (const lv of MINI_LEVELS) for (const seed of [3, 7, 11]) { /* 씨앗마다 다른 판 */ let was = 0; const r = play(seed, lv, 0.4, (q) => { expect(q.score).toBeGreaterThanOrEqual(was); was = q.score; expect(q.mult).toBeLessThanOrEqual(MULT_MAX); expect(q.balls.length).toBeLessThanOrEqual(2); for (const b of q.balls) { expect(b.x).toBeGreaterThan(2); expect(b.x).toBeLessThan(98); expect(b.y).toBeGreaterThan(5); expect(b.y).toBeLessThan(PB_H + 6); } }); expect(r.t).toBeGreaterThan(PB_MS - 5); expect(r.score).toBeGreaterThan(1_000); expect(r.score % 10).toBe(0); }
  }, 20_000);
  it('같은 씨앗에 같은 손이면 똑같이 구른다. 박자를 잘게 나눠도 같다', () => { expect(play(9, 'normal', 0.3).score).toBe(play(9, 'normal', 0.3).score); const a = startPinball(4); const b = startPinball(4); stepPinball(a, 'normal', 12_000); for (let t = 7; t <= 12_000; t += 7) stepPinball(b, 'normal', t); stepPinball(b, 'normal', 12_000); expect(b).toEqual(a); });
  it('가만히 있으면 달이 저절로 떨어뜨리고, 바로 놓친 공은 다시 준다', () => { const r = startPinball(2); expect(canDrop(r)).toBe(true); const list: PbEvent[] = []; for (let t = 100; t < 40_000 && !list.some((e) => e.type === 'drain'); t += 100) list.push(...stepPinball(r, 'normal', t)); const n = list.map((e) => e.type); expect(n).toContain('drop'); expect(n.indexOf('drop')).toBeLessThan(n.indexOf('drain') < 0 ? 1e9 : n.indexOf('drain')); expect(r.lost + n.filter((x) => x === 'save').length).toBeGreaterThan(0); });
  it('방망이로 친 공은 높이 올라간다', () => { const r = startPinball(1); r.hold = -1; r.balls = [{ x: 41, y: 130, vx: 0, vy: 30, hole: -1, slow: 0 }]; stepPinball(r, 'normal', 20); press(r, 0, true); let top = 200; for (let t = 30; t < 1_500; t += 10) { stepPinball(r, 'normal', t); if (r.balls[0]) top = Math.min(top, r.balls[0].y); } expect(top).toBeLessThan(75); });
  it('마구 두드리면 방망이가 지치고, 쉬면 돌아온다', () => { const r = startPinball(1); for (let i = 0; i < 12; i++) { press(r, 0, i % 2 === 0); stepPinball(r, 'normal', r.t + 90); } expect(r.heat[0]).toBeGreaterThan(TIRED); expect(r.heat[1]).toBe(0); stepPinball(r, 'normal', r.t + 3_500); expect(r.heat[0]).toBeLessThan(1); });
  it('마구 두드리는 것보다 보고 치는 것이 낫다', () => {
    const mash = (seed: number) => { const r = startPinball(seed); for (let t = 16; t < PB_MS + 16; t += 16) { if (canDrop(r) && t % 480 === 0) dropBall(r); const on = Math.floor(t / 180) % 2 === 0; press(r, 0, on); press(r, 1, on); stepPinball(r, 'normal', t); } return r.score; }; let a = 0; let b = 0; for (let s = 1; s <= 30; s++) { a += Math.min(60_000, mash(s * 31)); b += Math.min(60_000, play(s * 31, 'normal', 0.2).score); } expect(b).toBeGreaterThan(a);
  }, 40_000);
  it('방해: 하나씩만 걸리고, 걸린 동안 1.5배, 끝나기 전에는 안 걸린다', () => {
    const r = startPinball(3); expect(catchJam(r, 2)).toBe(true); expect(catchJam(r, 1)).toBe(false); stepPinball(r, 'normal', 50); expect(r.jam?.k).toBe(2); expect(multOf(r)).toBe(1.5); expect(flipLen(r, 'normal')).toBeLessThan(13); expect(catchJam(r, 3)).toBe(true); stepPinball(r, 'normal', JAM_MS + 200); expect(r.jam).toBeNull(); expect(multOf(r)).toBe(1); stepPinball(r, 'normal', JAM_MS + 5_500); expect(r.jam?.k).toBe(3);
    const late = startPinball(3, 0, PB_MS - JAM_LAST_MS + 10); expect(catchJam(late, 1)).toBe(false); const full = startPinball(3, 0, PB_MS - FULL_MS + 10); expect(multOf(full)).toBe(2);
  });
  it('방해를 보내는 일이 한 판에 두세 번쯤, 끄면 한 번도 없다', () => { let n = 0; let no = 0; for (let s = 1; s <= 12; s++) { play(s * 13, 'normal', 0.4, (_r, l) => { n += l.filter((e) => e.type === 'send').length; }); play(s * 13, 'normal', 0.4, (_r, l) => { no += l.filter((e) => e.type === 'send').length; }, true); } expect(n / 12).toBeGreaterThan(1); expect(n / 12).toBeLessThan(6); expect(no).toBe(0); }, 20_000);
});

describe('달나라 핀볼 · 겨루기', () => {
  const people = [seat('a'), seat('b'), seat('c')];
  it('배틀 갈래에 있고, 폰 하나 모드에는 없다. 하는 법에 방해가 있고 끄면 없다', () => { expect(groupOf('pinball')).toBe('battle'); expect(SOLO_KINDS).not.toContain('pinball'); expect(howOf('pinball', 'normal')).toMatch('방해'); expect(howOf('pinball', 'normal', { hinder: 'off' })).not.toMatch('방해'); });
  it('점수는 오르기만 하고, 보낸 방해는 남에게만 간다. 너무 자주는 못 보낸다', () => {
    let st = start(people); expect(st.bt.score).toEqual({ a: 0, b: 0, c: 0 }); const at = st.goAt + 8_000; st = act(st, 'a', { type: 'beat', load: 0, score: 900 } as MiniAction, at, people) as MiniState; st = act(st, 'a', { type: 'beat', load: 0, score: 300 } as MiniAction, at + 10, people) as MiniState; expect(st.bt.score.a).toBe(900); st = act(st, 'a', { type: 'beat', load: 0, score: 9e9 } as MiniAction, at + 10, people) as MiniState; expect(st.bt.score.a).toBe(PB_SCORE_MAX);
    st = act(st, 'b', { type: 'send', n: 2, load: 0, score: 500 } as MiniAction, at, people) as MiniState; const [x] = boxesOf(st.participants, st.bt.box); expect(x).toMatchObject({ by: 'b', n: 2 }); expect(x.to).not.toBe('b'); st = act(st, 'b', { type: 'send', n: 1, load: 0, score: 600 } as MiniAction, at + 500, people) as MiniState; expect(st.bt.box).toHaveLength(1); expect(st.bt.score.b).toBe(600); st = act(st, 'b', { type: 'send', n: 9, load: 0, score: 600 } as MiniAction, at + 9_000, people) as MiniState; expect(st.bt.box).toHaveLength(1);
    expect((act(st, 'c', { type: 'send', n: 1, load: 0, score: 0 } as MiniAction, st.goAt + PB_MS - 3_000, people) as MiniState).bt.box).toHaveLength(1);
    let off = start(people, 5, { hinder: 'off' }); off = act(off, 'b', { type: 'send', n: 2, load: 0, score: 500 } as MiniAction, off.goAt + 8_000, people) as MiniState; expect(off.bt.box).toEqual([]); expect(off.bt.score.b).toBe(500); expect(typeof act(off, 'a', { type: 'out', v: 5_000 } as MiniAction, off.goAt + 9_000, people)).toBe('string');
  });
  it('90초 뒤 마지막 점수까지 받아서 순위를 매긴다', () => {
    let st = start(people); st = act(st, 'a', { type: 'beat', load: 0, score: 9_000 } as MiniAction, st.goAt + 80_000, people) as MiniState; st = act(st, 'b', { type: 'beat', load: 0, score: 8_000 } as MiniAction, st.goAt + 80_000, people) as MiniState; let now = st.goAt + PB_MS + 100; st = wash(minigames.tick(st, { now, seats: people })!); expect(st.bt.step).toBe('show'); st = act(st, 'b', { type: 'beat', load: 0, score: 9_500 } as MiniAction, now + 400, people) as MiniState;
    for (; st.phase === 'go'; now += 500) { const n = minigames.tick(st, { now, seats: people }); if (n) st = wash(n); } expect(st.phase).toBe('result'); expect(st.rank).toEqual({ b: 1, a: 2, c: 3 });
  });
  it('자리를 비우면 대리가 그 점수에서 이어 하고, 돌아오면 사람 점수를 다시 받는다', () => {
    let st = start(people); st = act(st, 'a', { type: 'beat', load: 0, score: 5_000 } as MiniAction, st.goAt + 20_000, people) as MiniState; const gone = people.map((x) => (x.id === 'a' ? { ...x, brb: true } : x)); for (let now = st.goAt + 21_000; now < st.goAt + 41_000; now += 500) { const n = minigames.tick(st, { now, seats: gone }); if (n) st = wash(n); } expect(st.proxy.a).toBe(true); const mid = st.bt.score.a; expect(mid).toBeGreaterThan(6_000); expect(mid).toBeLessThan(14_000);
    const back = minigames.tick(st, { now: st.goAt + 42_000, seats: people }); if (back) st = wash(back); st = act(st, 'a', { type: 'beat', load: 0, score: mid + 300 } as MiniAction, st.goAt + 43_000, people) as MiniState; expect(st.bt.score.a).toBe(mid + 300);
  });
  it('NPC 의 점수는 판마다 로봇이 얻는 만큼 다르다', () => { const bot = (b: 0 | 1 | 2) => { let v = 0; for (let k = 1; k <= 24; k++) v += Math.min(60_000, play(k * 31, 'normal', 0.4, undefined, false, b).score); return v; }; const base = bot(0); for (const b of BOARDS) expect(Math.abs(bot(b.id) / base - b.npc), b.name).toBeLessThan(0.16); }, 40_000);
  it('이어서 하면 세 판이 돌아가며 나온다', () => { const seats = [seat('a'), seat('b')]; let st = minigames.init({ twist: 'off', pick: 'pinball', rounds: 3 }, { now: 0, seats }, 4) as MiniState; const got: number[] = []; let was = 0; for (let now = 0; st.phase !== 'final' && now < 900_000; now += 1_000) { const n = minigames.tick(st, { now, seats }); if (n) st = wash(n); if (st.phase === 'go' && st.round !== was) { was = st.round; got.push(boardOf(st.seed)); } if (st.phase === 'result') { for (const x of seats) { const r = minigames.apply(st, x.id, { type: 'ready' } as MiniAction, { now, seats }); if (!isError(r)) st = wash(r); } } } expect(got).toHaveLength(3); expect(new Set(got).size).toBe(3); });
  it('NPC 는 쉬움 < 보통 < 어려움, 로봇으로 잰 사람 점수와 비슷하다', () => {
    for (const lv of MINI_LEVELS) { const avg = (n: NpcLevel) => { let s = 0; for (let k = 1; k <= 60; k++) { const p = picker(k * 17); for (let t = 2_500; t < PB_MS; t += 1_700) s += pbNpcGain(lv, n, t, 0, p); } return s / 60; }; const [e, m, h] = (['easy', 'normal', 'hard'] as const).map(avg); expect(e).toBeLessThan(m); expect(m).toBeLessThan(h); expect(Math.abs(m / pbNpcTotal(lv, 'normal') - 1)).toBeLessThan(0.12); }
    const wins = { E: 0, H: 0 }; for (let s = 1; s <= 30; s++) { const seats = [seat('E', 'easy'), seat('H', 'hard')]; let st = start(seats, s * 7); for (let now = st.goAt; st.phase === 'go'; now += 500) { const n = minigames.tick(st, { now, seats }); if (n) st = wash(n); } if (st.rank.E < st.rank.H) wins.E += 1; else wins.H += 1; } expect(wins.H).toBeGreaterThan(wins.E * 2);
  });
});
