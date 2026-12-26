// 🥁 리듬 장단: 가락이 맞고, 늦는 폰도 공평하고, 마구 누르면 손해고, 반주가 제때 나온다.
import { describe, expect, it } from 'vitest';
import { picker } from '../../src/engine/mini/pick';
import {
  BIAS_MAX, JANGDAN, P_BOTH, P_JUST, P_OK, P_STRAY, P_WHEEL, RH_LEAD, RH_WIN, makeRhythm, playThrough, rhGain, rhNotes, rhPack, rhythmMax, songOf, startRhythm, stepRhythm, tapRhythm, wheelAt, type RhSound, type Rhythm, type Side,
} from '../../src/engine/mini/rhythm';
import { clampResult, courseDetail, courseMs, courseValue, npcCourse, rhythmOf } from '../../src/engine/miniCourse';
import { KINDS, MINI_LEVELS, SOLO_KINDS, groupOf } from '../../src/engine/miniMath';
import { conduct, cheer, rattle, rim, sing, strike } from '../../src/sound/rhythmSound';
import { measure } from './fakeAudio';

const SEEDS = Array.from({ length: 12 }, (_, i) => 1 + i * 179_424_673);
const good = { sd: 25, miss: 0.02, both: 0.7, roll: 140 };
/** 시험용: 점을 마음대로 놓은 한 바퀴 */
const mini = (pat: string, unit = 200): Rhythm => ({ ms: pat.length * unit + 2_000, wheels: [{ at: 1_000, ms: pat.length * unit, beats: 4, mode: 'play', jd: '자진모리', pat }], notes: [...pat].flatMap((k, i) => (k === '-' ? [] : [{ t: 1_000 + i * unit, k: k as 'K', w: 0, u: i / pat.length }])), rolls: [], tune: 1 });

describe('🥁 가락', () => {
  it('기본 가락은 전통 장단 그대로다', () => {
    expect(JANGDAN.자진모리.pats.normal[0]).toBe('D--K--K-TK--'); expect(JANGDAN.세마치.pats.normal[0]).toBe('D--D-TKT-'); expect(JANGDAN.굿거리.pats.normal[0]).toBe('D-GKR~K-GKR~'); expect(JANGDAN.휘모리.pats.normal[0]).toBe('D-D-KTK-D-D-KTK-');
    for (const J of Object.values(JANGDAN)) for (const lv of MINI_LEVELS) { const n = J.pats[lv][0].length; expect(n % J.per).toBe(0); expect(new Set(J.pats[lv]).size).toBe(J.pats[lv].length); for (const p of J.pats[lv]) { expect(p).toMatch(lv === 'easy' ? /^D[DK-]+$/ : /^D[DKTGR~-]+$/); expect(p.length).toBe(n); } }
  });
  it('같은 시드면 같은 판이고, 갈수록 빨라지고, 1분 남짓이다', () => {
    for (const lv of MINI_LEVELS) for (const s of SEEDS) {
      const c = makeRhythm(s, lv); expect(makeRhythm(s, lv)).toEqual(c); expect(c.ms).toBeGreaterThan(44_000); expect(c.ms).toBeLessThan(66_000); expect(c.wheels[0]).toMatchObject({ mode: 'warm', at: RH_LEAD }); expect(c.wheels.at(-1)!.mode).toBe('roll');
      for (let i = 1; i < c.wheels.length; i++) expect(c.wheels[i].at).toBeCloseTo(c.wheels[i - 1].at + c.wheels[i - 1].ms, 5);
      for (let i = 1; i < c.notes.length; i++) expect(c.notes[i].t - c.notes[i - 1].t).toBeGreaterThanOrEqual({ easy: 400, normal: 175, hard: 149 }[lv]);
      for (const n of c.notes) { const W = c.wheels[n.w]; expect(n.t).toBeCloseTo(W.at + n.u * W.ms, 5); const at = wheelAt(c, n.t + 0.01); expect(at.w).toBe(n.w); } if (lv === 'easy') expect(c.notes.every((n) => n.k === 'A')).toBe(true);
      const beat = (jd: string) => { const W = c.wheels.find((w) => w.jd === jd && w.mode === 'play')!; return W.ms / W.beats; }; expect(beat(c.wheels[0].jd)).toBeGreaterThan(beat('자진모리')); expect(beat('자진모리')).toBeGreaterThan(beat('휘모리'));
    }
    expect(new Set(SEEDS.map((s) => makeRhythm(s, 'normal').wheels.map((w) => w.pat).join())).size).toBeGreaterThan(6);
  });
});

describe('🥁 치기', () => {
  const tap = (c: Rhythm, r: ReturnType<typeof startRhythm>, t: number, s: Side) => tapRhythm(c, r, t, s, 'normal').at(-1)!;
  it('딱 · 좋아 · 놓침, 손이 다르면 헛손질', () => {
    const c = mini('K--T--K--K--'); const r = startRhythm(c); expect(tap(c, r, 1_010, 'L')).toMatchObject({ type: 'hit', just: true, gain: P_JUST }); expect(tap(c, r, 1_600 + RH_WIN.normal.ok - 5, 'R')).toMatchObject({ type: 'hit', just: false, gain: P_OK });
    expect(tap(c, r, 2_200, 'R')).toEqual({ type: 'stray', lost: P_STRAY }); expect(r.combo).toBe(0); expect(tap(c, r, 2_210, 'L')).toMatchObject({ type: 'hit', combo: 1 }); expect(stepRhythm(c, r, 3_200, 'normal')).toContainEqual({ type: 'miss', i: 3 }); expect(r.combo).toBe(0); expect(r.got).toEqual([2, 1, 2, -1]);
  });
  it('덩은 한 손만 쳐도 되고 두 손이면 더 준다', () => { const c = mini('D--D--D--D--'); const r = startRhythm(c); expect(tap(c, r, 1_000, 'R')).toMatchObject({ type: 'hit' }); expect(tap(c, r, 1_015, 'L')).toEqual({ type: 'both', i: 0, gain: P_BOTH }); expect(tap(c, r, 1_020, 'L').type).toBe('stray'); expect(tap(c, r, 1_600, 'L')).toMatchObject({ type: 'hit', i: 1 }); });
  it('한 바퀴를 다 맞히면 상, 이을수록 커지지만 끝이 있다', () => { const c = mini('K--K--K--K--'); const r = startRhythm(c); for (let i = 0; i < 4; i++) tap(c, r, 1_000 + i * 600, 'L'); expect(stepRhythm(c, r, 9_000, 'normal')).toContainEqual({ type: 'wheel', w: 0, gain: P_WHEEL }); expect(r.score).toBe(4 * P_JUST + P_WHEEL); expect(rhGain(true, 9)).toBe(10); expect(rhGain(true, 10)).toBe(11); expect(rhGain(true, 999)).toBe(15); });
  it('몸풀기와 쉬는 바퀴에서는 마음껏 쳐도 안 깎인다', () => { const c = makeRhythm(5, 'normal'); const r = startRhythm(c); r.score = 100; for (let t = 800; t < 2_700; t += 90) tapRhythm(c, r, t, 'L', 'normal'); expect(r.score).toBe(100); });
});

describe('🥁 공평하게', () => {
  it('폰이 늦는 만큼을 배운다: 0.2초 늦어도, 조금 이르게 쳐도 점수가 같다', () => {
    for (const lv of MINI_LEVELS) for (const late of [-60, 80, 140, 200]) { let a = 0; let b = 0; for (const s of SEEDS) { const c = makeRhythm(s, lv); const base = playThrough(c, lv, good, picker(s)); const r = playThrough(c, lv, { ...good, late }, picker(s)); a += base.score; b += r.score; expect(Math.abs(r.score - base.score), `${lv} ${s} ${late}`).toBeLessThan(base.score * 0.06); expect(Math.abs(r.bias - late)).toBeLessThan(30); } expect(Math.abs(a - b), `${lv} ${late}`).toBeLessThan(a * 0.015); }
    expect(BIAS_MAX).toBeGreaterThan(200);
  });
  it('들쭉날쭉한 것은 안 봐준다', () => { for (const lv of MINI_LEVELS) { const avg = (sd: number) => SEEDS.reduce((a, s) => a + playThrough(makeRhythm(s, lv), lv, { ...good, sd }, picker(s)).score, 0) / SEEDS.length; expect(avg(15)).toBeGreaterThan(avg(45) * (lv === 'easy' ? 1.01 : 1.1)); expect(avg(45)).toBeGreaterThan(avg(100) * 1.15); } });
  it('마구 누르기는 손해다', () => {
    for (const lv of MINI_LEVELS) for (const gap of [75, 110, 160]) { let mash = 0; let fair = 0; for (const s of SEEDS) { const c = makeRhythm(s, lv); const r = startRhythm(c); for (let t = 0; t < c.ms; t += gap) { tapRhythm(c, r, t, 'L', lv); if (lv !== 'easy') tapRhythm(c, r, t + 3, 'R', lv); } mash += r.score; fair += playThrough(c, lv, { sd: 50, miss: 0.08, both: 0.3, roll: 200 }, picker(s)).score; } expect(mash, `${lv} ${gap}`).toBeLessThan(fair * 0.5); }
  });
  it('하나도 안 틀린 점수가 가장 크고, 그보다 큰 결과는 자른다', () => {
    for (const lv of MINI_LEVELS) { const c = rhythmOf(9, lv); const top = rhythmMax(c, lv); const all = rhNotes(c); for (let k = 1; k < 20; k++) expect(playThrough(c, lv, { sd: 12, miss: 0, both: 1, roll: 80 }, picker(k)).score).toBeLessThanOrEqual(top); expect(clampResult('rhythm', 9e12, 9, lv)).toBe(top * 1000 + all); expect(clampResult('rhythm', -3, 9, lv)).toBe(0); }
    expect(courseValue('rhythm', rhPack(500, 40))).toBeGreaterThan(courseValue('rhythm', rhPack(500, 39))); expect(courseValue('rhythm', rhPack(501, 0))).toBeGreaterThan(courseValue('rhythm', rhPack(500, 99))); const n = rhNotes(rhythmOf(9, 'normal')); expect(courseDetail('rhythm', rhPack(1_234, 56), 9, 'normal')).toBe(`1,234점 · 딱 56/${n}`);
  });
  it('경쟁 갈래에 있고 폰 하나 모드에서도 된다. NPC 는 난이도 순서대로', () => {
    expect(KINDS).toContain('rhythm'); expect(groupOf('rhythm')).toBe('race'); expect(SOLO_KINDS).toContain('rhythm'); expect(courseMs('rhythm', 7, 'easy')).toBe(makeRhythm(7, 'easy').ms);
    for (const lv of MINI_LEVELS) { const mean = (['easy', 'normal', 'hard'] as const).map((n) => SEEDS.reduce((a, s) => a + npcCourse('rhythm', n, s * 3, s, lv).v / 1000, 0) / SEEDS.length); expect(mean[0] * 1.15).toBeLessThan(mean[1]); expect(mean[1] * 1.1).toBeLessThan(mean[2]); expect(mean[2]).toBeLessThan(rhythmMax(makeRhythm(1, lv), lv)); }
  });
});

describe('🥁 소리', () => {
  it('점마다 북소리가 같은 때에 있고, 차례대로다', () => {
    for (const lv of MINI_LEVELS) { const c = makeRhythm(77, lv); const song = songOf(c); for (let i = 1; i < song.length; i++) expect(song[i].t).toBeGreaterThanOrEqual(song[i - 1].t); const drums = new Set(song.filter((s) => ['deong', 'kung', 'deok', 'gideok'].includes(s.k)).map((s) => Math.round(s.t))); for (const n of c.notes) expect(drums.has(Math.round(n.t))).toBe(true); expect(song.at(-1)!.t).toBeLessThan(c.ms); expect(songOf(c)).toEqual(song); }
  });
  /** 화면이 버벅이고 소리 시계가 뭉텅이로 가는 폰을 흉내 낸다. 소리가 귀에 닿은 때(ms, 화면 시계)를 모은다 */
  const listen = (song: RhSound[], o: { lag?: number; chunk?: number; stall?: number; told?: number }) => {
    const heard: { s: RhSound; at: number }[] = []; let real = 0; const rnd = picker(5); const audio = () => 3.2 + Math.floor(real / (o.chunk ?? 3)) * (o.chunk ?? 3) / 1000;
    const con = conduct(song, () => ({ now: audio(), lag: o.told ?? (o.lag ?? 0) / 1000 }), (s, delay) => heard.push({ s, at: (audio() + delay - 3.2) * 1000 + (o.lag ?? 0) }));
    while (real < 12_000) { con.pump(real); real += o.stall && rnd.chance(0.03) ? o.stall : rnd.num(14, 19); } return heard;
  };
  const song = songOf(makeRhythm(77, 'normal')); const want = song.filter((s) => s.t < 11_000);
  it('폰이 늦음을 알려 주면 그만큼 먼저 내고, 버벅여도 박자가 고르다', () => {
    for (const o of [{}, { lag: 40 }, { lag: 180 }, { lag: 30, chunk: 23 }, { lag: 60, stall: 120, chunk: 12 }]) { const h = listen(song, o); expect(h.length, JSON.stringify(o)).toBeGreaterThanOrEqual(want.length); for (const x of h.slice(0, want.length)) expect(Math.abs(x.at + (x.s.k === 'gideok' ? 50 : 0) - x.s.t), JSON.stringify(o)).toBeLessThan((o as { chunk?: number }).chunk ?? 4); }
  });
  it('소리를 꺼 둔 동안의 것은 나중에 몰아서 나오지 않는다', () => { const out: RhSound[] = []; let on = false; let now = 0; const con = conduct(song, () => (on ? { now: now / 1000, lag: 0 } : null), (s) => out.push(s)); for (; now < 8_000; now += 16) { on = now > 5_000; con.pump(now); } expect(out.length).toBeGreaterThan(3); expect(out[0].t).toBeGreaterThan(4_950); });
  it('들리지만 찢어지지 않는다', () => {
    for (const f of [() => strike('L', true, 3), () => strike('R', false, 0), () => strike('both', true, 9), rattle, rim, cheer]) { const m = measure(f); expect(m.peak).toBeGreaterThan(0.03); expect(m.came).toBeLessThan(0.95); }
    for (const from of [6_000, 40_000]) { const m = measure(() => { for (const s of song) if (s.t >= from && s.t < from + 1_600) sing(s, (s.t - from) / 1000); strike('both', true, 5); }, 2); expect(m.peak).toBeGreaterThan(0.1); expect(m.came).toBeLessThan(0.98); }
  });
});
