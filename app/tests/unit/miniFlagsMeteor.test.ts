// 가족 피드백 (2026-12-22): 🚩 한 번 하면 둘 다 제자리로 · ☄️ 크기 · 속도 · 양이 다르고 더 어렵게
import { describe, expect, it } from 'vitest';
import { FLAG_REST_MS, flagPoints, flagStep, flagsMs, makeFlags, type FlagPos } from '../../src/engine/mini/flags';
import {
  FIELD_H, FIELD_W, NEAR, POINT, SAFE_MS, SHIP_BOTTOM, SHIP_R, SHIP_START, SHIP_TOP, SHIP_V, WARN_MS, isRock, makeMeteors, meteorMax, meteorScore, rockAlive, rockX, rockY,
  startMeteor, stepMeteor, type MeteorCourse, type Rock,
} from '../../src/engine/mini/meteor';
import { clampResult, meteorPack } from '../../src/engine/miniCourse';
import { MINI_LEVELS } from '../../src/engine/miniMath';

const seeds = Array.from({ length: 150 }, (_, i) => i * 613 + 3);

describe('🚩 청기 백기', () => {
  /** 글자만 보고 답을 다시 셈해 본다: 늘 제자리에서 시작한다 */
  const read = (text: string): [FlagPos, FlagPos] => {
    const up: [FlagPos, FlagPos] = [0, 0]; const dir = (s: string): FlagPos => (/올/.test(s) ? 1 : -1);
    if (/마!$/.test(text)) return up;
    if (text.startsWith('둘 다')) return [dir(text), dir(text)];
    let m = text.match(/^(청기|백기) 말고 (청기|백기) (.+)!$/); if (m) { up[m[2] === '청기' ? 0 : 1] = dir(m[3]); return up; }
    m = text.match(/^(청기|백기) (.+) 말고 (.+)!$/); if (m) { up[m[1] === '청기' ? 0 : 1] = dir(m[3]); return up; }
    m = text.match(/^(청기|백기) (올리고|내리고) (청기|백기) (.+)!$/); if (m) { up[m[1] === '청기' ? 0 : 1] = dir(m[2]); up[m[3] === '청기' ? 0 : 1] = dir(m[4]); return up; }
    m = text.match(/^(청기|백기) (.+)!$/)!; up[m[1] === '청기' ? 0 : 1] = dir(m[2]); return up;
  };
  it('모든 명령은 앞 명령과 상관없이 제자리에서 시작한다: 글자만 읽어도 답이 나온다', () => {
    const texts = new Set<string>();
    for (const s of seeds) for (const lv of MINI_LEVELS) for (const c of makeFlags(s, lv)) { expect(c.want, c.text).toEqual(read(c.text)); texts.add(c.text); }
    expect(texts.size).toBeGreaterThan(20);
  });
  it('함정은 난이도만큼, 쉬움은 여덟 번 천천히. 같은 말이 이어 나오지 않고 첫 명령은 함정이 아니다', () => {
    const trap = MINI_LEVELS.map((lv) => { let t = 0, n = 0; for (const s of seeds) for (const c of makeFlags(s, lv)) { n++; if (c.trap) t++; } return t / n; });
    expect(trap[0]).toBeLessThan(0.2); expect(trap[1]).toBeGreaterThan(0.25); expect(trap[2]).toBeGreaterThan(trap[1]);
    for (const s of seeds) for (const lv of MINI_LEVELS) {
      const f = makeFlags(s, lv); expect(f).toHaveLength({ easy: 8, normal: 12, hard: 16 }[lv]); expect(f[0].trap).toBe(false);
      for (let i = 1; i < f.length; i++) { expect(f[i].text).not.toBe(f[i - 1].text); expect(f[i].from - f[i - 1].to).toBe(FLAG_REST_MS); } // 사이에 제자리로 돌아오는 시간
      if (lv === 'easy') for (const c of f) expect(c.to - c.from).toBeGreaterThanOrEqual(2_500);
      expect(flagsMs(f)).toBeLessThan(45_000);
    }
  });
  it('지금 몇 번째 명령인지 · 채점하는 때인지 안다', () => {
    const f = makeFlags(4, 'normal');
    expect(flagStep(f, 0).phase).toBe('ready'); expect(flagStep(f, f[0].from)).toEqual({ i: 0, phase: 'ask' }); expect(flagStep(f, f[0].to)).toEqual({ i: 0, phase: 'rest' }); expect(flagStep(f, f[3].from + 10)).toEqual({ i: 3, phase: 'ask' });
  });
  it('맞으면 10점에 빠르기 점수, 가만히 있어야 할 때 가만히 있으면 13점, 틀리면 0점', () => {
    const c = { text: '', want: [1, 0] as [FlagPos, FlagPos], from: 1000, to: 3000, trap: false };
    expect(flagPoints(c, [1, 0], 1200)).toBe(15); expect(flagPoints(c, [1, 0], 2900)).toBe(11); expect(flagPoints(c, [1, 1], 1200)).toBe(0); expect(flagPoints(c, [0, 0], null)).toBe(0);
    expect(flagPoints({ ...c, want: [0, 0] }, [0, 0], null)).toBe(13); expect(flagPoints({ ...c, want: [0, 0] }, [1, 0], 1200)).toBe(0);
  });
});

describe('☄️ 운석 피하기', () => {
  it('크기 · 속도 · 방향이 확 다르다: 가장 큰 것은 가장 작은 것의 다섯 배, 가장 빠른 것은 네 배 넘게', () => {
    for (const s of seeds.slice(0, 40).map((x) => x * 6)) for (const lv of MINI_LEVELS) { // 첫 판: 운석 폭풍
      const list = makeMeteors(s, lv).rocks.filter(isRock); const v = list.map((m) => Math.hypot(m.vx, m.vy)); const r = list.map((m) => m.r);
      expect(Math.max(...r) / Math.min(...r)).toBeGreaterThan(5); expect(Math.max(...v) / Math.min(...v)).toBeGreaterThan(4);
      expect(new Set(list.map((m) => m.k))).toEqual(new Set(['pebble', 'rock', 'giant', 'shard', 'comet']));
      expect(list.filter((m) => Math.abs(m.vx) > 8).length).toBeGreaterThan(10); // 비스듬한 것
    }
  });
  it('난이도가 오르면 많아지고 빨라지고 목숨이 준다. 시간 순서로 나오고 모두 판 근처에서 시작한다', () => {
    const c = MINI_LEVELS.map((lv) => seeds.slice(0, 40).map((s) => makeMeteors(s, lv)));
    const per = c.map((x) => x.reduce((n, y) => n + y.rocks.filter(isRock).length / y.ms, 0) / x.length);
    expect(per[1]).toBeGreaterThan(per[0] * 1.5); expect(per[2]).toBeGreaterThan(per[1] * 1.25);
    expect(c.map((x) => x[0].hearts)).toEqual([4, 3, 2]);
    for (const y of c.flat()) y.rocks.forEach((m, i) => { expect(m.id).toBe(i); if (i) expect(m.t).toBeGreaterThanOrEqual(y.rocks[i - 1].t); expect(m.t).toBeLessThan(y.ms + WARN_MS); if (m.k !== 'shard') expect(m.y).toBeLessThan(0); });
  });
  it('거대 운석은 쪼개지고, 조각은 그 자리에서 튄다', () => {
    const { rocks } = makeMeteors(12, 'normal'); const g = rocks.find((m) => m.k === 'giant')!;
    expect(rockAlive(g, g.end! - 1)).toBe(true); expect(rockAlive(g, g.end!)).toBe(false);
    const parts = rocks.filter((m) => m.k === 'shard' && m.t === g.end); expect(parts).toHaveLength(4);
    for (const q of parts) expect(Math.hypot(q.x - rockX(g, g.end!), q.y - rockY(g, g.end!))).toBeLessThan(g.r);
  });
  const one = (m: Partial<Rock>): MeteorCourse => ({ rocks: [{ id: 0, k: 'rock', t: 0, x: 50, y: 0, vx: 0, vy: 100, r: 6, ...m }], waves: [], ms: 5_000, hearts: 2 });
  it('맞으면 목숨이 하나 줄고 잠깐 안 맞는다. 다 맞으면 끝', () => {
    const c = one({}); c.rocks.push({ ...c.rocks[0], id: 1, t: 400 }, { ...c.rocks[0], id: 2, t: SAFE_MS + 900 });
    const run = startMeteor(c); const ev = stepMeteor(run, c, SHIP_START, 5_000);
    expect(ev.filter((e) => e.type === 'hit')).toHaveLength(2); // 둘째 것은 깜빡이는 동안 지나갔다
    expect(run.hp).toBe(0); expect(run.over).toBeLessThan(5_000); expect(ev[ev.length - 1].type).toBe('over');
  });
  it('아슬아슬하게 스치면 점수, 별을 먹으면 점수, 보호막은 한 번 막아 준다', () => {
    const near = one({ x: 50 + 6 + SHIP_R + NEAR / 2 }); let run = startMeteor(near); stepMeteor(run, near, SHIP_START, 5_000);
    expect(run.near).toBe(1); expect(run.hits).toBe(0); expect(meteorScore(run)).toBe(50 + POINT.near);
    const star = one({ k: 'star', r: 4 }); run = startMeteor(star); stepMeteor(run, star, SHIP_START, 5_000); expect(run.stars).toBe(1);
    const sh = one({ k: 'shield', r: 5 }); sh.rocks.push({ ...one({}).rocks[0], id: 1, t: 600 }); run = startMeteor(sh); const ev = stepMeteor(run, sh, SHIP_START, 5_000);
    expect(ev.map((e) => e.type)).toEqual(['shield', 'block', 'over']); expect(run.hp).toBe(2);
  });
  it('폰이 느려서 한꺼번에 셈해도 잘게 셈한 것과 같고, 빠른 운석이 뚫고 지나가지 않는다', () => {
    const c = makeMeteors(21, 'normal'); const a = startMeteor(c); const b = startMeteor(c); const goal = { x: 30, y: 100 };
    stepMeteor(a, c, goal, 9_600); for (let t = 160; t <= 9_600; t += 160) stepMeteor(b, c, goal, t);
    expect(meteorScore(a)).toBe(meteorScore(b)); expect(a.hp).toBe(b.hp);
    const fast = one({ k: 'comet', vy: 260, r: 3 }); const run = startMeteor(fast); stepMeteor(run, fast, SHIP_START, 5_000); expect(run.hits).toBe(1);
  });
  it('공정하다: 어느 코스든 한 번도 안 맞고 끝까지 갈 길이 있다 (갈 수 있는 자리를 40ms 마다 따라가 본다)', () => {
    const S = 2.5; const nx = Math.floor((FIELD_W - 2 * SHIP_R) / S) + 1; const ny = Math.floor((SHIP_BOTTOM - SHIP_TOP) / S) + 1; const dt = 40; const reach = Math.floor((SHIP_V * dt) / 1000 / S);
    for (const lv of MINI_LEVELS) for (let seed = 1; seed <= 7; seed++) {
      const c = makeMeteors(seed, lv); let on = new Uint8Array(nx * ny);
      on[Math.round((SHIP_START.y - SHIP_TOP) / S) * nx + Math.round((SHIP_START.x - SHIP_R) / S)] = 1;
      for (let t = 0; t < c.ms; t += dt) {
        const near = c.rocks.filter((m) => isRock(m) && m.t <= t && rockAlive(m, t)).map((m) => [rockX(m, t), rockY(m, t), (m.r * 0.86 + SHIP_R) ** 2]);
        const next = new Uint8Array(nx * ny); let any = false;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          let ok = 0; for (let b = -reach; b <= reach && !ok; b++) for (let a = -reach; a <= reach && !ok; a++) if (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < ny) ok = on[(j + b) * nx + i + a];
          if (!ok) continue;
          const x = SHIP_R + i * S; const y = SHIP_TOP + j * S;
          if (near.some(([mx, my, d]) => (mx - x) ** 2 + (my - y) ** 2 < d)) continue;
          next[j * nx + i] = 1; any = true;
        }
        expect(any, `${lv} ${seed} ${t}`).toBe(true); on = next;
      }
    }
  });
  it('지난 시간보다 오래 버텼다거나, 나온 별보다 많이 먹었다고 할 수는 없다', () => {
    const c = makeMeteors(5, 'normal'); const top = meteorMax(c, 6_500);
    expect(clampResult('meteor', meteorPack(99_999, 40_000), 5, 'normal', 5_000)).toBe(meteorPack(top, 6_500));
    expect(meteorPack(812, 38_400)).toBe(812_038); expect(FIELD_H).toBeGreaterThan(FIELD_W);
  });
});
