// 🗺️ 판 (오빠 요청 2026-12-31 「반복성 높은 게임 다양화」): 늘 똑같던 미니게임 열 개에 판이 여러 가지
import { describe, expect, it } from 'vitest';
import { WORD_TOPICS } from '../../src/data/questions';
import { minigames, type MiniSettings, type MiniState } from '../../src/engine/minigames';
import { EMPTY_BATTLE, ICE, alive, battleOver, fixBattle, flickNpc, flickShow, flickStart, flickTurn, iceNpc, iceOk, iceShape, iceShow, iceStart, iceTurn, isleOf, left, warned } from '../../src/engine/mini/battle';
import { BOARDS, BOARD_KINDS, boardCount, boardInfo, boardOf, hasBoards, seedFor } from '../../src/engine/mini/boards';
import { makeBombQuiz, soundsOf } from '../../src/engine/mini/bombQuiz';
import { DRAG, FLICK, SR, pegOf, reachOf, rollAt, stonesOf } from '../../src/engine/mini/flick';
import { SHIP_R, isRock, makeMeteors, meteorCourse } from '../../src/engine/mini/meteor';
import { mergeSeen } from '../../src/engine/fresh';
import { picker } from '../../src/engine/mini/pick';
import { ODD_N, RUSH_MS, STACK_N, cakeSeen, cakeSway, cakeX, isLooking, looksOf, npcCourse, oddOf, oresOf, shakeScore, cakesOf, tapScore, touchFaces, touchN, layoutOf } from '../../src/engine/miniCourse';
import { FEVER_MS, KINDS, LOOK_GRACE_MS, MINI_LEVELS, quizAnswer, quizText, type MiniKind } from '../../src/engine/miniMath';
import type { Ctx, NpcLevel, SeatInfo } from '../../src/engine/types';

const seat = (id: string, npc = false): SeatInfo => ({ id, isNpc: npc, role: 'player', awayMs: 0, brb: false, ...(npc ? { npcLevel: 'normal' as const } : {}) });
const seats = [seat('a'), seat('b'), seat('n', true)];
const ctx = (now: number, seen?: Ctx['seen']): Ctx => ({ now, seats, seen });
const init = (kind: MiniKind, seed: number, s: Partial<MiniSettings> = {}, seen?: Ctx['seen']): MiniState => minigames.init({ pick: kind, ...s }, ctx(0, seen), seed);
/** 소개가 다 끝난 때 */
const LATE = 20_000;
const N = (n: number) => Array.from({ length: n }, (_, i) => i);
/** 방에 적었다가 읽은 것: 빈 배열과 빈 칸은 사라진다 */
const wire = <T,>(x: T): T => { const f = (v: unknown): unknown => { if (v === null || typeof v !== 'object') return v; const e = Object.entries(v).map(([k, y]) => [k, f(y)] as const).filter(([, y]) => y !== undefined && y !== null); if (!e.length) return undefined; return Array.isArray(v) ? e.map(([, y]) => y) : Object.fromEntries(e); }; return f(JSON.parse(JSON.stringify(x))) as T; };

describe('🗺️ 판 뽑기', () => {
  it('판이 있는 게임은 모두 진짜 게임이고, 이름은 겹치지 않고 짧다', () => {
    for (const k of BOARD_KINDS) {
      expect(KINDS).toContain(k); expect(boardCount(k)).toBeGreaterThan(1); expect(new Set(BOARDS[k].map((b) => b.title)).size).toBe(boardCount(k));
      for (const b of BOARDS[k]) { expect(b.title.length).toBeLessThanOrEqual(12); expect(b.text.length).toBeLessThanOrEqual(46); expect(b.text).toMatch(/[요다!.…?]$/); }
    }
    expect(hasBoards('')).toBe(false); expect(hasBoards('vote')).toBe(false); expect(boardCount('vote')).toBe(1); expect(boardInfo('vote', 0)).toBeNull();
  });
  it('시드에 판 번호가 들어 있다', () => { for (const k of BOARD_KINDS) for (const s of [1, 77, 2 ** 31 - 41]) for (const n of N(boardCount(k))) { const q = seedFor(k, s, n); expect(boardOf(k, q)).toBe(n); expect(q).toBeGreaterThanOrEqual(0); expect(Math.abs(q - s)).toBeLessThan(boardCount(k)); } });
  it('소개할 때 판 이름은 모두에게 보이고 시드는 숨긴다. 시작하면 같은 시드로 한다', () => {
    for (const k of BOARD_KINDS) for (const s of N(12)) {
      const st = init(k, s * 97 + 1); const pub = minigames.publicView(st) as Record<string, unknown>;
      expect(st.phase).toBe('intro'); expect(st.bd).toBe(boardOf(k, st.seed)); expect(pub.bd).toBe(st.bd); expect(pub.seed).toBe(0); expect(pub.used).toBeUndefined();
      const g = minigames.tick(st, ctx(LATE))!; expect(g.phase).not.toBe('intro'); expect(g.bd).toBe(st.bd); expect(g.seed).toBe(st.seed);
      if (k === 'ice' || k === 'flick') expect(g.bt.map).toBe(st.bd); else if (k !== 'bomb') expect((minigames.publicView(g) as Record<string, unknown>).seed).toBe(st.seed);
    }
  });
  it('요즘 나온 판은 쉰다: 이어서 하면 바로 앞 판이 안 나오고, 몇 번 하면 모두 나온다', () => {
    for (const k of BOARD_KINDS) {
      let seen: Record<string, number[]> = {}; const out: number[] = [];
      for (const i of N(boardCount(k) * 3)) { const st = init(k, i * 31 + 5, {}, seen); out.push(st.bd); seen = mergeSeen(seen, minigames.seen!(st)); }
      for (let i = 1; i < out.length; i++) expect(out[i], k).not.toBe(out[i - 1]);
      expect(new Set(out).size, k).toBe(boardCount(k));
    }
  });
  it('방에 적었다 읽어도 그대로다', () => {
    for (const k of BOARD_KINDS) for (const s of N(10)) { const st = minigames.tick(init(k, s * 7 + 2), ctx(LATE))!; const back = minigames.normalize(wire(st)); expect(back.bd).toBe(st.bd); expect(back.seed).toBe(st.seed); expect(back.bt).toEqual(st.bt); expect(quizAnswer(back.quiz)).toBe(quizAnswer(st.quiz)); expect(quizText(back.quiz)).toBe(quizText(st.quiz)); expect(back.quiz.names).toEqual(st.quiz.names); }
    expect(minigames.normalize({ game: 'minigames' } as never).bd).toBe(0);
  });
  it('어느 판에서도 NPC 는 쉬움 < 보통 < 어려움 순서로 잘한다', () => {
    for (const k of ['meteor', 'touch', 'oddcolor', 'stack', 'mash', 'shake'] as const) for (const n of N(boardCount(k))) {
      const s = seedFor(k, 4_242, n); const avg = (['easy', 'normal', 'hard'] as NpcLevel[]).map((l) => { let rng = 9; let sum = 0; for (let i = 0; i < 400; i++) { const r = npcCourse(k, l, rng, s, 'normal'); rng = r.rng; sum += r.v; } return k === 'touch' ? -sum : sum; });
      expect(avg[0], `${k} ${n}`).toBeLessThan(avg[1]); expect(avg[1], `${k} ${n}`).toBeLessThan(avg[2]);
    }
  });
});

describe('☄️ 운석의 여섯 하늘', () => {
  it('같은 시드면 같은 코스, 판마다 다른 것이 나온다', () => {
    const has = (n: number, k: string) => N(10).every((i) => meteorCourse(seedFor('meteor', i * 60 + 6, n), 'normal').rocks.some((r) => r.k === k));
    expect(has(1, 'head')).toBe(true); expect(has(1, 'body')).toBe(true); expect(has(3, 'shell')).toBe(true); expect(has(4, 'wall')).toBe(true);
    for (const n of N(6)) for (const lv of MINI_LEVELS) { const s = seedFor('meteor', 600, n); expect(makeMeteors(s, lv)).toEqual(makeMeteors(s, lv)); expect(makeMeteors(s, lv).rocks.filter(isRock).length).toBeGreaterThan(20); }
    expect((meteorCourse(seedFor('meteor', 600, 2), 'normal').holes ?? []).length).toBeGreaterThan(0);
  });
  it('별똥별 잔치는 별이 훨씬 많다', () => { const stars = (n: number) => N(12).reduce((a, i) => a + makeMeteors(seedFor('meteor', i * 66 + 6, n), 'normal').rocks.filter((r) => r.k === 'star').length, 0); expect(stars(5)).toBeGreaterThan(stars(0) * 2); });
  it('배가 들어갈 자리보다 작은 운석은 없다', () => { for (const n of N(6)) for (const r of makeMeteors(seedFor('meteor', 900, n), 'hard').rocks) { expect(r.r).toBeGreaterThan(0.8); expect(r.r).toBeLessThan(50 - SHIP_R); } });
});

describe('🧊 얼음의 여섯 바다', () => {
  const P = ['a', 'b', 'c', 'd'];
  it('모양마다 설 자리가 사람보다 넉넉하고, 없는 칸에는 못 선다', () => {
    for (const map of N(6)) for (let n = 2; n <= 8; n++) { const { w, tiles } = iceShape(map, n); expect(tiles.length % w).toBe(0); expect([...tiles].filter((c) => c !== '_').length, `${map} ${n}`).toBeGreaterThanOrEqual(n + 3); }
    const b = iceStart(P, 'normal', picker(3), ICE.heart); [...b.tiles].forEach((c, i) => expect(iceOk(b, String(i))).toBe(c !== '_' && left(b).includes(i)));
  });
  it('파도: 미리 보인 줄에 서면 빠지고, 고래: 그림자 자리는 뚫린다. 다른 칸은 그 때문에 안 깨진다', () => {
    for (const map of [ICE.wave, ICE.whale]) for (const s of N(30)) {
      const p = picker(s + 1); let b = iceStart(P, 'easy', p, map); for (let t = 0; t < 3 && !battleOver('ice', b, P); t++) {
        const w = [...warned(b)]; if (w.length) { const at = w.find((i) => left(b).includes(i)); const safe = left(b).filter((i) => !w.includes(i)); if (at !== undefined && safe.length > 3) { const hp = b.hp.a; const x = iceShow(b, P, { a: String(at), b: String(safe[0]), c: String(safe[1]), d: String(safe[2]) }, 'easy', p); expect(x.hp.a ?? 0, `${map} ${s}`).toBeLessThan(hp); b = iceTurn(x, 'easy', p); continue; } }
        const v = Object.fromEntries(alive(b, P).map((x) => [x, iceNpc(b, x, 'normal', 'easy', p)])); b = iceTurn(iceShow(b, P, v, 'easy', p), 'easy', p);
      }
    }
  });
  it('두 섬: 왼쪽 섬과 오른쪽 섬이 다 있다', () => { const b = iceStart(P, 'normal', picker(5), ICE.isles); expect(new Set(left(b).map((i) => isleOf(b, i)))).toEqual(new Set([0, 1])); });
  it('어느 바다에서도 NPC 끼리 끝까지 간다 (방에 적었다 읽어 가며)', () => {
    for (const map of N(6)) for (const lv of MINI_LEVELS) for (const s of N(12)) {
      const p = picker(s * 13 + map); let b = iceStart(P, lv, p, map); let k = 0;
      while (!battleOver('ice', b, P) && k++ < 30) { b = { ...EMPTY_BATTLE, ...fixBattle(wire(b)) }; const v = Object.fromEntries(alive(b, P).map((x) => [x, iceNpc(b, x, 'normal', lv, p)])); for (const x of Object.values(v)) expect(iceOk(b, x)).toBe(true); b = iceShow(b, P, v, lv, p); if (!battleOver('ice', b, P)) b = iceTurn(b, lv, p); }
      expect(battleOver('ice', b, P)).toBe(true);
    }
  });
});

describe('⚫ 알까기의 여섯 판', () => {
  const P = ['a', 'b', 'c'];
  it('판에 박힌 것은 처음 놓인 알과 안 겹친다', () => {
    for (const map of N(6)) for (let n = 2; n <= 8; n++) for (const s of N(6)) {
      const Q = N(n).map((i) => `p${i}`); const b = flickStart(Q, 'normal', picker(s + 1), map); expect(b.map).toBe(map); expect(b.pegs.length > 0).toBe(map !== FLICK.wood && map !== FLICK.ice);
      for (const t of b.pegs) { const q = pegOf(t); if (q.k === 'f') continue; for (const x of stonesOf(Q, b.stones)) expect(Math.hypot(x.x - q.x, x.y - q.y), `${map} ${n}`).toBeGreaterThan(q.r + SR); }
    }
  });
  it('얼음판에서는 더 멀리 가고, 다 선 알의 빠르기는 0 이다', () => {
    const b = flickStart(P, 'normal', picker(1), FLICK.ice); expect(b.drag).toBeGreaterThan(0); expect(reachOf(60, b.drag)).toBeGreaterThan(reachOf(60) * 1.5);
    const r = { x: 0, y: 0, vx: 30, vy: 0.001, t0: 0 }; expect(rollAt(r, 60_000).v).toBe(0); expect(rollAt(r, 60_000).x).toBeCloseTo(900 / (2 * DRAG), 1);
  });
  it('NPC 끼리: 구르기가 짧게 끝나고, 끝까지 간다', () => {
    for (const map of N(6)) for (const s of N(5)) {
      const p = picker(s * 17 + map + 1); let b = flickStart(P, 'normal', p, map); let k = 0;
      while (!battleOver('flick', b, P) && k++ < 30) { b = { ...EMPTY_BATTLE, ...fixBattle(wire(b)) }; b = flickShow(b, P, Object.fromEntries(alive(b, P).map((x) => [x, flickNpc(b, P, x, 'normal', p)])), p); expect(b.len, `${map}`).toBeLessThan(9_000); if (!battleOver('flick', b, P)) b = flickTurn(b, 'normal'); }
      expect(battleOver('flick', b, P)).toBe(true);
    }
  });
});

describe('🔢 숫자 터치 · 🔍 다른 하나 · 🍰 시루떡 · 🚀 연타 · 🍾 흔들기', () => {
  it('칸에 적힌 것은 겹치지 않고, 차례대로다', () => {
    for (const lv of MINI_LEVELS) for (const n of N(6)) for (const i of N(8)) {
      const s = seedFor('touch', i * 36 + 6, n); const f = touchFaces(s, lv); expect(f).toHaveLength(touchN(lv)); expect(layoutOf(s, lv)).toHaveLength(touchN(lv)); expect(new Set(f.map((x) => `${x.text}/${x.c ?? ''}`)).size).toBe(f.length);
      const v = f.map((x) => Number(x.text)); if (n === 1) expect(v).toEqual([...v].sort((a, b) => b - a)); if (n === 4) { expect(v).toEqual([...v].sort((a, b) => a - b)); expect(Math.max(...v)).toBeLessThan(150); } if (n === 3) expect(f.slice(0, 4).map((x) => [x.text, x.c])).toEqual([['1', 0], ['1', 1], ['2', 0], ['2', 1]]); if (n === 2) expect(f.slice(0, 4).map((x) => x.text).join('')).toBe('가나다라');
    }
  });
  it('다른 하나: 판마다 다른 것이 다르고, 짝은 서로 다른 그림이다', () => {
    const want = ['color', 'pic', 'glyph', 'tilt', 'size'];
    for (const lv of MINI_LEVELS) for (const n of N(6)) { const o = oddOf(seedFor('oddcolor', 1_200, n), lv); expect(o).toHaveLength(ODD_N); if (n < 5) expect(new Set(o.map((x) => x.k))).toEqual(new Set([want[n]])); else expect(new Set(o.map((x) => x.k)).size).toBe(5);
      for (const x of o) { expect(x.at).toBeLessThan(x.n ** 2); if (x.mark) { expect(x.mark[0]).not.toBe(x.mark[1]); expect(x.mark[0].length).toBeGreaterThan(0); expect(x.mark[1].length).toBeGreaterThan(0); } else expect(Math.abs(x.d)).toBeGreaterThanOrEqual(3); if (x.k === 'tilt') expect(Math.abs(x.d) % 360).toBeGreaterThan(15); } }
  });
  it('시루떡: 어느 판이나 떡은 양끝 사이를 오가고, 가운데를 꼭 지난다', () => {
    for (const bd of N(6)) for (const i of [0, 1, 5]) { const x = N(2_001).map((k) => cakeX(bd, 20, 40, 2_000, k, i)); expect(Math.min(...x)).toBeGreaterThanOrEqual(-20.01); expect(Math.max(...x)).toBeLessThanOrEqual(60.01); expect(Math.min(...x.map((v) => Math.abs(v - 20)))).toBeLessThan(0.6); expect(x[0]).toBeCloseTo(x[2_000], 5); }
    for (const bd of N(6)) { const t = N(400).map((k) => k * 25); expect(t.some((k) => cakeSway(bd, k, 9) !== 0)).toBe(bd === 3); expect(t.some((k) => cakeSeen(bd, k) < 0.1)).toBe(bd === 4); expect(t.every((k) => cakeSeen(bd, k) >= 0 && cakeSeen(bd, k) <= 1)).toBe(true); const v = cakesOf(seedFor('stack', 700, bd), 'normal'); expect(v).toHaveLength(STACK_N); expect(Math.min(...v)).toBeGreaterThan(400); }
  });
  it('무궁화 꽃: 마지막 3초는 안 돌아보고, 볼 때 누르면 깎이고, 막 돌아본 순간은 봐준다', () => {
    for (const lv of MINI_LEVELS) for (const s of N(60)) { const l = looksOf(s * 3 + 1, lv); expect(l.length).toBeGreaterThan(0); for (const [a, b] of l) { expect(b - a).toBeGreaterThan(LOOK_GRACE_MS * 2); expect(b).toBeLessThan(RUSH_MS - FEVER_MS + 400); expect(a).toBeGreaterThan(1_000); } for (let i = 1; i < l.length; i++) expect(l[i][0]).toBeGreaterThan(l[i - 1][1] + 500); }
    const look: [number, number][] = [[2_000, 3_000]]; const taps = [100, 200, 300, 2_100, 2_500, 3_100]; expect(isLooking(look, 2_100, LOOK_GRACE_MS)).toBe(false);
    expect(tapScore(taps, 'easy', look)).toEqual({ v: 0, caught: 1 }); expect(tapScore(taps.filter((t) => t !== 2_500), 'easy', look)).toEqual({ v: 4, caught: 0 }); expect(tapScore(taps, 'easy')).toEqual({ v: 6, caught: 0 });
    const sh = [100, 400, 700, 2_600].flatMap((t) => [{ t, a: 30 }, { t: t + 80, a: 1 }]); expect(shakeScore(sh, 'easy')).toEqual({ v: 4, caught: 0 }); expect(shakeScore(sh, 'easy', look)).toEqual({ v: 0, caught: 1 });
  });
  it('보석 광산: 바위는 늘 다른 자리에 나온다', () => { for (const lv of MINI_LEVELS) for (const s of N(20)) { const o = oresOf(s * 3 + 2, lv); expect(o[0].at).toBe(4); o.forEach((x, i) => { expect(x.at).toBeGreaterThanOrEqual(0); expect(x.at).toBeLessThan(9); expect(x.hp).toBeGreaterThan(3); if (i) expect(x.at).not.toBe(o[i - 1].at); }); } });
});

describe('💣 폭탄 문제 · 🧨 낱말 주제', () => {
  it('보기 넷은 모두 다르고, 답이 딱 하나 있다. 물음이 비지 않는다', () => {
    for (const bd of N(4)) for (const lv of MINI_LEVELS) { let rng = 5; const asks = new Set<string>(); for (let i = 0; i < 1_500; i++) { const r = makeBombQuiz(rng, lv, bd); rng = r.rng; const q = r.quiz; const a = quizAnswer(q); const m = `${bd} ${lv} ${quizText(q)}`; asks.add(quizText(q));
      expect(q.choices, m).toHaveLength(4); expect(new Set(q.choices).size, m).toBe(4); expect(q.choices.filter((c) => c === a), m).toHaveLength(1); expect(a, m).toBeGreaterThanOrEqual(0); expect(Number.isInteger(a), m).toBe(true); if (q.names) { expect(new Set(q.names).size, m).toBe(4); expect(q.names.every(Boolean), m).toBe(true); } if (bd === 1 || bd === 2) expect(q.ask, m).toBeTruthy(); }
      expect(asks.size, `${bd} ${lv}`).toBeGreaterThan(lv === 'easy' ? 90 : 180); }
  });
  it('첫소리 문제는 답만 첫소리가 맞다', () => { expect(soundsOf('사과')).toBe('ㅅㄱ'); let rng = 3; let n = 0; for (let i = 0; i < 3_000; i++) { const r = makeBombQuiz(rng, 'normal', 2); rng = r.rng; const s = /첫소리가 「(.+?)」/.exec(quizText(r.quiz))?.[1]; if (!s) continue; n++; expect(r.quiz.names!.filter((w) => soundsOf(w) === s)).toEqual([r.quiz.names![quizAnswer(r.quiz)]]); } expect(n).toBeGreaterThan(200); });
  it('낱말 주제는 넉넉하고 안 겹친다. 이어서 하면 바로 앞 주제가 안 나온다', () => {
    expect(WORD_TOPICS.length).toBeGreaterThanOrEqual(75); expect(new Set(WORD_TOPICS).size).toBe(WORD_TOPICS.length); for (const t of WORD_TOPICS) expect(t.length).toBeLessThanOrEqual(24);
    let seen: Record<string, number[]> = {}; const out: string[] = []; for (const i of N(40)) { const st = minigames.tick(init('wordbomb', i + 1, {}, seen), ctx(LATE, seen))!; out.push(st.topic); seen = mergeSeen(seen, minigames.seen!(st)); } expect(new Set(out).size).toBe(40);
  });
});
