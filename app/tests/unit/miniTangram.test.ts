import { describe, expect, it } from 'vitest';
import { SHADES } from '../../src/data/tangramArt';
import { INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { keysAt, turned } from '../../src/engine/mini/patch';
import { picker } from '../../src/engine/mini/pick';
import { HELP_MS, LAST_MS, READY_MS, SEVEN, TG_PICS, TG_SHOW_MS, fillShade, filled, placePoint, placed, shadeBits, startTiles, tgHands, tgMs, tgNpcMs, tgNpcPut, tgSet, tileHelp, tileSnap } from '../../src/engine/mini/tangram';
import { MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';
import { isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';
import { outline } from '../../src/ui/mini/tangramArt';

const seat = (id: string, npcLevel?: NpcLevel): SeatInfo => ({ id, name: id, isNpc: !!npcLevel, role: 'player', awayMs: 0, brb: false, ...(npcLevel ? { npcLevel } : {}) } as unknown as SeatInfo);
const wash = (s: unknown) => minigames.normalize(JSON.parse(JSON.stringify(s))) as MiniState;
const start = (seats: SeatInfo[], seed = 5, o: Partial<MiniState['s']> = {}) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'tangram', rounds: 1, ...o }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const run = (st: MiniState, from: number, to: number, seats: SeatInfo[], until?: (s: MiniState) => boolean) => { let now = from; for (; now <= to && !until?.(st); now += 500) { const n = minigames.tick(st, { now, seats }); if (n) st = wash(n); } return { st, now }; };
const tan = (st: MiniState, who: string, a: { n: number; k: number; at?: number; h?: number }, now: number, seats: SeatInfo[]) => { const r = minigames.apply(st, who, { type: 'tan', ...a } as MiniAction, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
const people = [seat('a'), seat('b'), seat('c')];

describe('칠교 겨루기 · 그림', () => {
  it('그림 마흔 가지가 모두 여덟 칸이고, 일곱 조각으로 채울 수 있고, 서로 다르다', () => {
    expect(SHADES.length).toBeGreaterThanOrEqual(40); expect(new Set(SHADES.map((s) => s.id)).size).toBe(SHADES.length); expect(new Set(SHADES.map((s) => s.rows.join('/') + (s.turn ?? 0))).size).toBe(SHADES.length);
    for (const s of SHADES) for (const seed of [1, 2]) { const goal = shadeBits(s); expect(goal, s.title).toHaveLength(32); const a = fillShade(goal, picker(seed)); expect(a, s.title).not.toBeNull(); const keys = a!.flatMap((x, i) => keysAt(turned(SEVEN[i], x.rot, x.flip), x.x, x.y)); expect(new Set(keys).size).toBe(32); expect([...keys].sort((x, y) => x - y)).toEqual(keysAt(goal, 0, 0).sort((x, y) => x - y)); }
  });
  it('조각 둘레가 한 줄로 이어진다: 세모는 셋, 네모는 넷', () => { for (const c of SEVEN) for (let r = 0; r < 4; r++) for (const f of [false, true]) expect(outline(turned(c, r, f))).toHaveLength(c === 'square' || c === 'slant' ? 4 : 3); });
  it('같은 씨앗이면 같은 그림 셋. 손으로 놓을 조각 수가 난이도를 따른다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s <= 25; s++) { const set = tgSet(s, lv); expect(set).toHaveLength(TG_PICS); expect(new Set(set.map((q) => q.shade.id)).size).toBe(TG_PICS); set.forEach((q, i) => { const ts = startTiles(q); expect(7 - placed(ts)).toBe(tgHands(lv)[i]); for (const [k, t] of ts.entries()) if (!t.lock) expect(t.rot).not.toBe(q.answer[k].rot); if (lv !== 'hard') expect(ts[4].flip).toBe(q.answer[4].flip); }); }
    const a = JSON.stringify(tgSet(9, 'hard')); tgSet(10, 'hard'); expect(JSON.stringify(tgSet(9, 'hard'))).toBe(a);
  });
  it('가까이 놓으면 붙고, 그림자 밖이나 다른 조각 위에는 안 붙는다. 답대로 놓으면 다 찬다', () => {
    for (let s = 1; s <= 10; s++) { const q = tgSet(s, 'hard')[2]; let ts = startTiles(q); q.answer.forEach((a, i) => { ts = ts.map((t, k) => (k === i ? { ...t, rot: a.rot, flip: a.flip } : t)); expect(tileSnap(q, ts, i, a.x + 0.3, a.y - 0.3)).toEqual({ x: a.x, y: a.y }); expect(tileSnap(q, ts, i, 30, 30)).toBeNull(); ts = ts.map((t, k) => (k === i ? { ...t, at: { x: a.x, y: a.y } } : t)); const twin = SEVEN.findIndex((c, k) => k > i && c === SEVEN[i]); if (twin > 0) { const over = ts.map((t, k) => (k === twin ? { ...t, rot: a.rot, flip: a.flip } : t)); const at = tileSnap(q, over, twin, a.x, a.y); expect(at).not.toEqual({ x: a.x, y: a.y }); } }); expect(filled(ts)).toBe(true); }
  });
  it('도와줘: 엉뚱하게 놓았어도 몇 번 누르면 꼭 다 찬다', () => {
    for (const lv of MINI_LEVELS) for (let s = 1; s <= 25; s++) { const p = picker(s * 7); const q = tgSet(s, lv)[1]; let ts = startTiles(q); for (let k = 0; k < 30; k++) { const i = p.int(0, 6); if (ts[i].lock || ts[i].at) continue; const next = ts.map((t, j) => (j === i ? { ...t, rot: p.int(0, 3) } : t)); const at = tileSnap(q, next, i, p.int(0, 5), p.int(0, 4)); ts = next.map((t, j) => (j === i ? { ...t, at } : t)); } let n = 0; while (!filled(ts) && n < 8) { const r = tileHelp(q, ts); expect(r).not.toBeNull(); ts = r!.tiles; n += 1; } expect(filled(ts)).toBe(true); }
  });
});

describe('칠교 겨루기 · 먼저 채우기', () => {
  it('배틀 갈래에 있고 폰 하나 모드에는 없다', () => { expect(groupOf('tangram')).toBe('battle'); expect(SOLO_KINDS).not.toContain('tangram'); });
  it('먼저 채운 순서로 점수. 한 명이 끝내면 20초, 모두 끝내면 바로 넘어간다', () => {
    let { st, now } = run(start(people), INTRO_MS, 1e6, people, (s) => s.tg.step === 'play'); expect(st.tg.put).toEqual({ a: 3, b: 3, c: 3 }); const at = st.tg.at; st = tan(st, 'a', { n: 0, k: 5 }, at + 5_000, people); expect(st.tg.put.a).toBe(5); st = tan(st, 'a', { n: 0, k: 4 }, at + 6_000, people); expect(st.tg.put.a).toBe(4); st = tan(st, 'a', { n: 1, k: 7 }, at + 6_000, people); expect(st.tg.got).toEqual({});
    st = tan(st, 'b', { n: 0, k: 7, at: at + 10_000 }, at + 10_300, people); expect(st.tg.got).toEqual({ b: 10_000 }); expect(st.deadline).toBe(at + 10_300 + LAST_MS); st = tan(st, 'c', { n: 0, k: 7, at: at + 9_000, h: 1 }, at + 10_400, people); expect(st.tg.got.c).toBe(9_000 + HELP_MS); expect(st.tg.step).toBe('play');
    st = tan(st, 'a', { n: 0, k: 7, at: at + 99_000 }, at + 15_000, people); expect(st.tg.got.a).toBe(15_000); expect(st.tg.step).toBe('show'); expect(st.tg.score).toEqual({ b: placePoint(1), a: placePoint(2), c: placePoint(3) }); now = at + 15_000 + TG_SHOW_MS + 500; ({ st } = run(st, now, now, people)); expect(st.tg).toMatchObject({ n: 1, step: 'ready', got: {}, put: { a: 2, b: 2, c: 2 } }); expect(READY_MS).toBeLessThan(3_000);
  });
  it('시간이 다 되면 반 넘게 놓은 사람은 1점, 그림 셋이 끝나면 점수로 순위', () => {
    let st = start(people); let now = INTRO_MS; for (let n = 0; n < TG_PICS; n++) { ({ st, now } = run(st, now, 1e7, people, (s) => s.tg.step === 'play' && s.tg.n === n)); st = tan(st, 'a', { n, k: 7, at: st.tg.at + 20_000 }, st.tg.at + 20_000, people); st = tan(st, 'b', { n, k: 6 }, st.tg.at + 21_000, people); ({ st, now } = run(st, st.tg.at + 21_000, 1e7, people, (s) => s.tg.step === 'show')); expect(st.tg.gain).toEqual({ a: 6, b: 1, c: 0 }); }
    ({ st } = run(st, now, 1e7, people, (s) => s.phase === 'result')); expect(st.rank).toEqual({ a: 1, b: 2, c: 3 }); expect(st.tg.time.a).toBe(60_000); expect(st.tg.time.c).toBe(TG_PICS * tgMs('normal'));
  });
  it('자리를 비우면 대리가 이어 하고, 돌아오면 멈춘다. NPC 만으로도 끝난다', () => {
    let { st, now } = run(start(people), INTRO_MS, 1e6, people, (s) => s.tg.step === 'play'); const gone = people.map((x) => (x.id === 'a' ? { ...x, brb: true } : x)); ({ st, now } = run(st, now, now + 8_000, gone)); expect(st.proxy.a).toBe(true); expect(st.npcDue.a).toBeGreaterThan(0); ({ st } = run(st, now, now + 1_500, people)); expect(st.npcDue.a).toBeUndefined();
    for (const lv of MINI_LEVELS) { const seats = [seat('E', 'easy'), seat('N', 'normal'), seat('H', 'hard')]; const end = run(start(seats, 7, { level: lv }), INTRO_MS, 1e7, seats, (s) => s.phase === 'result'); expect(end.st.phase).toBe('result'); expect(end.now).toBeLessThan(INTRO_MS + TG_PICS * (tgMs(lv) + 10_000)); }
  });
  it('NPC: 쉬움 < 보통 < 어려움, 놓은 수는 다 채울 때까지 일곱이 안 된다', () => {
    const win = { E: 0, N: 0, H: 0 }; for (let s = 1; s <= 40; s++) { const seats = [seat('E', 'easy'), seat('N', 'normal'), seat('H', 'hard')]; const { st } = run(start(seats, s * 3), INTRO_MS, 1e7, seats, (x) => x.phase === 'result'); for (const x of ['E', 'N', 'H'] as const) win[x] += st.tg.score[x]; } expect(win.E).toBeLessThan(win.N); expect(win.N).toBeLessThan(win.H);
    for (const lv of MINI_LEVELS) for (let n = 0; n < TG_PICS; n++) { const need = tgNpcMs(lv, n, 'normal', picker(n + 1)); expect(tgNpcPut(lv, n, 0, need)).toBe(7 - tgHands(lv)[n]); expect(tgNpcPut(lv, n, need - 1, need)).toBeLessThan(7); expect(tgNpcPut(lv, n, need, need)).toBe(7); }
  });
});
