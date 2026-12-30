// 📦 택배 블록 대결: 판의 셈(상자 · 줄 보내기 · 반품), 심판이 하는 일(누구에게 · NPC · 대리 · 마지막 한 사람), 공평함(같은 순서 · 높이만 보임), 난이도.
import { describe, expect, it } from 'vitest';
import { BOX_KEEP_MS, DUEL_MS, SEND_MAX, alive, boxesOf, closedRest, isOut } from '../../src/engine/mini/battle';
import {
  LOCK_MS, PARCELS, PROWS, PTOP, PW, QUEUE_MAX, RISE_MAX, RUSH_MS, SHAPE, TIDY_MS, botPick, cellsOf, dropY, fallMs, fits, fixParcel, gapOf, heights, isExpress, parcelAt, rebuild, receive, rushAt, rushRows, shove, skipTo, skyOf, skyOk,
  slam, spin, startParcel, stepParcel, waiting, warnMs, type ParcelRun,
} from '../../src/engine/mini/parcel';
import { picker } from '../../src/engine/mini/pick';
import { KINDS, MINI_LEVELS, groupOf } from '../../src/engine/miniMath';
import { DUEL_LAST_MS, INTRO_MS, minigames, type MiniAction, type MiniState } from '../../src/engine/minigames';
import { AWAY_PROXY_MS, isError, type NpcLevel, type SeatInfo } from '../../src/engine/types';

const seat = (id: string, o: Partial<SeatInfo> = {}): SeatInfo => ({ id, isNpc: false, role: 'player', awayMs: 0, brb: false, ...o });
const npc = (id: string, npcLevel: NpcLevel) => seat(id, { isNpc: true, npcLevel });
const P = ['a', 'b', 'c']; const people = P.map((x) => seat(x));
const wash = (s: MiniState) => minigames.normalize(JSON.parse(JSON.stringify(s)));
const start = (seats = people, level: MiniState['s']['level'] = 'normal', seed = 5) => wash(minigames.tick(minigames.init({ twist: 'off', pick: 'duel', rounds: 1, level }, { now: 0, seats }, seed), { now: INTRO_MS, seats })!);
const act = (st: MiniState, who: string, a: MiniAction, now: number, seats = people) => { const r = minigames.apply(st, who, a, { now, seats }); if (isError(r)) throw new Error(r.error); return wash(r); };
/** 아래쪽 줄을 그려서 판을 만든다 */
const board = (...rows: string[]): ParcelRun => ({ ...startParcel('normal'), grid: '.'.repeat((PROWS - rows.length) * PW) + rows.join('') });
/** k 상자가 몇 번째에 나오나 */
const find = (k: string, star = false, seed = 5) => { for (let i = 0; i < 400; i++) if (parcelAt(seed, 'normal', i) === k && isExpress(i) === star) return i; throw new Error(k); };
/** k 상자를 (r, x) 에 쿵 */
const put = (run: ParcelRun, k: string, r: number, x: number, star = false) => { run.i = find(k, star); run.on = true; run.r = r; run.x = x; run.y = 0; return slam(run, 5, 'normal'); };

describe('📦 상자와 판', () => {
  it('상자는 두 칸에서 여섯 칸, 네 번 돌리면 제자리. 순서는 시드로 정해지고 한 묶음에 고루 나온다', () => {
    for (const k of PARCELS) { const { n, rot } = SHAPE[k]; expect(rot[0].length).toBeGreaterThanOrEqual(2); expect(rot[0].length).toBeLessThanOrEqual(6); for (const r of rot) for (const [x, y] of r) { expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeLessThan(n); } expect(new Set(rot[3].map(([x, y]) => String([n - 1 - y, x])))).toEqual(new Set(rot[0].map(String))); }
    for (const lv of MINI_LEVELS) { const a = Array.from({ length: 60 }, (_, i) => parcelAt(9, lv, i)); expect(Array.from({ length: 60 }, (_, i) => parcelAt(9, lv, i))).toEqual(a); expect(Array.from({ length: 60 }, (_, i) => parcelAt(10, lv, i))).not.toEqual(a); expect(new Set(a).size).toBeGreaterThan(8); if (lv === 'easy') expect(a.join('')).not.toMatch(/[hi]/); }
  });
  it('벽과 상자를 못 뚫고, 벽에 붙어서도 돌아간다', () => {
    const run = startParcel('normal'); run.i = find('k'); run.on = true; run.r = 1; run.y = 3; run.x = 0; while (shove(run, 'k', -1)); expect(Math.min(...cellsOf('k', 1, run.x, run.y).map((c) => c[0]))).toBe(0);
    expect(spin(run, 'k')).toBe(true); expect(fits(run.grid, 'k', run.r, run.x, run.y)).toBe(true);
    for (let i = 0; i < 30; i++) { shove(run, 'k', 1); } expect(shove(run, 'k', 1)).toBe(false); expect(Math.max(...cellsOf('k', run.r, run.x, run.y).map((c) => c[0]))).toBe(PW - 1);
  });
  it('가만히 두면 내려와서 굳고, 바닥에서는 잠깐 더 움직일 수 있다. 갈수록 빨라진다', () => {
    const run = startParcel('normal'); stepParcel(run, 5, 'normal', 400); expect(run.on).toBe(true); const y = run.y; stepParcel(run, 5, 'normal', 400 + fallMs('normal', 0) + 40); expect(run.y).toBe(y + 1);
    run.y = dropY(run.grid, parcelAt(5, 'normal', 0), run.r, run.x, run.y); stepParcel(run, 5, 'normal', run.t + 100); expect(run.i).toBe(0); expect(run.lock).toBeGreaterThan(0); stepParcel(run, 5, 'normal', run.t + LOCK_MS + 40); expect(run.i).toBe(1);
    for (const lv of MINI_LEVELS) { expect(fallMs(lv, 90_000)).toBeLessThan(fallMs(lv, 0)); } expect(fallMs('easy', 50_000)).toBeGreaterThan(fallMs('normal', 50_000)); expect(fallMs('normal', 50_000)).toBeGreaterThan(fallMs('hard', 50_000));
  });
  it('느린 폰이든 빠른 폰이든 같은 시각이면 같은 판이다', () => {
    const go = (dt: number) => { const run = startParcel('hard'); for (let t = 0; t < 30_000 && run.out === null; t += dt) stepParcel(run, 8, 'hard', Math.min(30_000, t + dt)); return run; };
    const a = go(16); const b = go(96); expect(b.grid).toBe(a.grid); expect(b.i).toBe(a.i); expect(b.hp).toBe(a.hp);
  });
  it('한 줄을 채우면 나가고 위가 내려온다. 많이 보낼수록 반품이 세다', () => {
    const one = board('a.......', 'bbbbbb..'); const e = put(one, 'c', 0, 6); const s = e.find((v) => v.type === 'ship')!; expect(s).toMatchObject({ ys: [PROWS - 1], send: 1, combo: 1, star: false }); expect(one.grid.slice(-PW)).toBe('a.......'); expect(one.rows).toBe(1);
    const four = board('d.......', ...Array(4).fill('bbbbbbb.')); const f = put(four, 'k', 1, 5).find((v) => v.type === 'ship')!; expect(f).toMatchObject({ send: 6 }); expect(four.grid.slice(-PW)).toBe('d.......');
    const star = board('d.......', 'bbbbbb..'); expect(put(star, 'c', 0, 6, true).find((v) => v.type === 'ship')).toMatchObject({ star: true, send: 3 });
    const clean = board('bbbbbb..'); expect(put(clean, 'c', 0, 6).find((v) => v.type === 'ship')).toMatchObject({ empty: true, send: 4 });
    const two = board('d.......', 'bbbbbb..'); two.combo = 2; expect(put(two, 'c', 0, 6).find((v) => v.type === 'ship')).toMatchObject({ combo: 3, send: 2 });
    expect(6 + 2 + 2 + 3).toBe(SEND_MAX);
  });
});

describe('📦 반품', () => {
  it('막을 틈을 준 뒤, 줄을 못 채운 상자가 놓일 때 올라온다. 빈칸은 하나이고 모두에게 같은 자리', () => {
    const run = board('bbb.....'); run.t = 10_000; receive(run, { n: 2, at: 10_000, id: 3 }); expect(put(run, 'c', 0, 6).some((e) => e.type === 'rise')).toBe(false); // 아직 이르다
    run.t += warnMs('normal'); const e = put(run, 'c', 0, 6); expect(e.find((v) => v.type === 'rise')).toEqual({ type: 'rise', n: 2 }); const g = gapOf(5, 3); for (const y of [PROWS - 1, PROWS - 2]) { const row = run.grid.slice(y * PW, (y + 1) * PW); expect(row[g]).toBe('.'); expect(row.replace(/#/g, '')).toBe('.'); } expect(run.q).toEqual([]);
  });
  it('줄을 채우면 오는 반품부터 막고, 남은 것만 보낸다', () => {
    const run = board('d.......', ...Array(4).fill('bbbbbbb.')); receive(run, { n: 2, at: 0, id: 0 }); receive(run, { n: 2, at: 0, id: 1 }); run.t = 60; expect(put(run, 'k', 1, 5).find((v) => v.type === 'ship')).toMatchObject({ block: 4, send: 2 }); expect(run.q).toEqual([]);
  });
  it('한 번에 올라오는 줄과 줄 선 반품에는 끝이 있다. 응원은 하나를 막는다', () => {
    const run = board('bbb.....'); for (let i = 0; i < 9; i++) receive(run, { n: 3, at: 0, id: i }); expect(waiting(run)).toBe(QUEUE_MAX); run.t = 20_000; expect(put(run, 'c', 0, 6).find((v) => v.type === 'rise')).toEqual({ type: 'rise', n: RISE_MAX }); receive(run, { n: -1, at: 0, id: 20 }); expect(waiting(run)).toBe(QUEUE_MAX - RISE_MAX - 1);
    const calm = startParcel('normal'); receive(calm, { n: -1, at: 0, id: 1 }); expect(calm.guard).toBe(1); receive(calm, { n: 2, at: 0, id: 2 }); expect(waiting(calm)).toBe(1); expect(calm.guard).toBe(0);
  });
  it('대목은 모두에게 똑같은 때에 오고 점점 잦아진다', () => {
    expect(rushAt(0)).toBe(RUSH_MS); for (let i = 1; i < 30; i++) expect(rushAt(i + 1) - rushAt(i)).toBeLessThanOrEqual(rushAt(i) - rushAt(i - 1)); expect(rushRows(20)).toBeGreaterThan(rushRows(0));
    const run = startParcel('normal'); run.t = RUSH_MS - 20; run.wait = 1e9; const e = stepParcel(run, 5, 'normal', RUSH_MS + 20); expect(e).toContainEqual({ type: 'rush' }); expect(waiting(run)).toBe(1);
  });
  it('넘치면 하트를 잃고 위가 치워진다. 마지막 하트면 문을 닫는다', () => {
    const run = board(...Array(PROWS).fill('bbbbbbb.')); run.t = 5_000; const e = stepParcel(run, 5, 'normal', 5_100); expect(e.some((v) => v.type === 'tidy')).toBe(true); expect(run.hp).toBe(1); expect(Math.max(...heights(run.grid))).toBe(3); expect(run.out).toBeNull(); stepParcel(run, 5, 'normal', 5_100 + TIDY_MS + 60); expect(run.on).toBe(true);
    const last = { ...board(...Array(PROWS).fill('bbbbbbb.')), hp: 1, t: 9_000 }; expect(stepParcel(last, 5, 'normal', 9_100).at(-1)).toEqual({ type: 'out' }); expect(last.out).toBeGreaterThan(9_000); expect(stepParcel(last, 5, 'normal', 20_000)).toEqual([]);
  });
  it('멈췄던 폰은 시계만 옮기고, 높이만으로 판을 다시 만들어도 꽉 찬 줄이 없다', () => {
    const run = startParcel('normal'); stepParcel(run, 5, 'normal', 1_000); const y = run.y; skipTo(run, 8_000); stepParcel(run, 5, 'normal', 8_030); expect(run.y).toBe(y);
    for (const sky of ['55555555', '0123456g', '00000000', 'gggggggg']) { const r = rebuild(startParcel('normal'), sky, 5); expect(skyOk(skyOf(r.grid))).toBe(true); for (let v = 0; v < PROWS; v++) expect(r.grid.slice(v * PW, (v + 1) * PW)).toContain('.'); expect(r.grid.slice(0, PW * PTOP)).toBe('.'.repeat(PW * PTOP)); }
    expect(rebuild(startParcel('normal'), '01234500', 5).grid.length).toBe(PW * PROWS); expect(skyOf(rebuild(startParcel('normal'), '01234500', 5).grid)).toBe('01234500');
    expect(fixParcel(JSON.parse(JSON.stringify(run)))).toEqual(run);
  });
});

describe('📦 심판', () => {
  it('배틀 갈래에 있고, 모두 빈 창고와 하트로 시작한다', () => { expect(KINDS).toContain('duel'); expect(groupOf('duel')).toBe('battle'); const st = start(); expect(st.bt.sky).toEqual({ a: '00000000', b: '00000000', c: '00000000' }); expect(st.endAt - st.goAt).toBe(DUEL_MS); expect(st.bt.hp.a).toBe(2); });
  it('보낸 반품은 살아 있는 남에게만 가고, 말이 안 되는 숫자는 자른다', () => {
    let st = start(); const t0 = st.goAt; const to = new Set<string>();
    for (let i = 0; i < 40; i++) { st = act(st, 'a', { type: 'send', n: 2, sky: '11111111' }, t0 + 1_000 + i * 200); to.add(boxesOf(P, st.bt.box).at(-1)!.to); } expect([...to].sort()).toEqual(['b', 'c']); expect(st.bt.sky.a).toBe('11111111'); expect(st.bt.nbox).toBe(40);
    st = act(st, 'a', { type: 'send', n: 999, sky: '11111111' }, t0 + 9_000); expect(boxesOf(P, st.bt.box).at(-1)!.n).toBe(SEND_MAX);
    const same = act(st, 'a', { type: 'send', n: 3, sky: '<script>' }, t0 + 9_100); expect(same).toEqual(st); // 이상한 높이는 받지 않는다
    st = act(st, 'b', { type: 'out', v: 9_300 }, t0 + 9_400); for (let i = 0; i < 20; i++) { st = act(st, 'a', { type: 'send', n: 1, sky: '11111111' }, t0 + 9_500 + i); expect(boxesOf(P, st.bt.box).at(-1)!.to).toBe('c'); }
    st = act(st, 'a', { type: 'send', n: 1, sky: '11111111' }, t0 + 9_600 + BOX_KEEP_MS); expect(st.bt.box.length).toBe(1); expect(st.bt.nbox).toBe(62); // 오래된 것은 상태에서 지우고 번호는 이어진다
  });
  it('자주 오는 행동만 모아서 쓴다', () => { expect(minigames.lazy!({ type: 'send', n: 1, sky: '' })).toBe(true); expect(minigames.lazy!({ type: 'beat', sky: '' })).toBe(true); for (const type of ['out', 'hurt', 'throw', 'move', 'vote'] as const) expect(minigames.lazy!({ type } as MiniAction)).toBe(false); });
  it('문을 닫은 사람은 쉬었다가 하나씩: 반품이나 응원. 산 사람은 골라서 못 보낸다', () => {
    let st = start(); const t0 = st.goAt; expect(minigames.apply(st, 'a', { type: 'throw', to: 'b' }, { now: t0 + 500, seats: people })).toHaveProperty('error');
    st = act(st, 'c', { type: 'out', v: 5_000 }, t0 + 5_100); st = act(st, 'c', { type: 'throw', to: 'b', help: true }, t0 + 6_000); expect(boxesOf(P, st.bt.box).at(-1)).toMatchObject({ by: 'c', to: 'b', n: -1 });
    expect(minigames.apply(st, 'c', { type: 'throw', to: 'a' }, { now: t0 + 7_000, seats: people })).toHaveProperty('error'); expect(minigames.apply(st, 'c', { type: 'throw', to: 'c' }, { now: t0 + 20_000, seats: people })).toHaveProperty('error');
    st = act(st, 'c', { type: 'throw', to: 'a' }, t0 + 6_000 + closedRest(st.bt, P)); expect(boxesOf(P, st.bt.box).at(-1)).toMatchObject({ to: 'a', n: 1 });
  });
  it('거의 같이 닫으면 소식이 늦게 온 쪽이 아니라 일찍 닫은 쪽이 진다', () => {
    let st = start([seat('a'), seat('b')]); const S = [seat('a'), seat('b')]; const t0 = st.goAt;
    st = act(st, 'a', { type: 'out', v: 40_000 }, t0 + 40_100, S); st = wash(minigames.tick(st, { now: t0 + 40_500, seats: S })!); expect(st.phase).toBe('go'); expect(st.bt.step).toBe('show');
    st = act(st, 'b', { type: 'out', v: 39_800 }, t0 + 41_000, S); expect(minigames.tick(st, { now: t0 + 41_500, seats: S })).toBeNull(); st = wash(minigames.tick(st, { now: t0 + 40_500 + DUEL_LAST_MS, seats: S })!); expect(st.phase).toBe('result'); expect(st.rank).toEqual({ a: 1, b: 2 });
  });
  it('시간이 다 되면 하트가 많은 쪽, 같으면 창고가 낮은 쪽이 이긴다', () => {
    let st = start(); const t0 = st.goAt; st = act(st, 'a', { type: 'hurt', v: 1 }, t0 + 9_000); st = act(st, 'b', { type: 'beat', sky: '99999999' }, t0 + 9_000); st = act(st, 'c', { type: 'beat', sky: '22222222' }, t0 + 9_000);
    st = wash(minigames.tick(st, { now: t0 + DUEL_MS, seats: people })!); st = wash(minigames.tick(st, { now: t0 + DUEL_MS + DUEL_LAST_MS, seats: people })!); expect(st.rank).toEqual({ c: 1, b: 2, a: 3 });
  });
  it('공개 화면에는 높이만 있다: NPC 의 판도, 누가 언제 놓을지도 안 보인다', () => {
    const seats = [seat('a'), npc('n', 'hard')]; let st = start(seats); let now = st.goAt; for (let i = 0; i < 30; i++) { now += 500; const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); }
    expect(st.bots.n.i).toBeGreaterThan(3); const v = minigames.publicView(st) as Record<string, unknown>; expect(v.bots).toBeUndefined(); expect(v.npcDue).toBeUndefined(); expect(JSON.stringify(v)).not.toContain(st.bots.n.grid); expect(st.bt.sky.n).toBe(skyOf(st.bots.n.grid)); expect(JSON.stringify(minigames.privateView(st, 'a'))).not.toContain('grid');
  });
  it('NPC 는 자기 판과 지금 상자만 본다: 남의 높이를 바꿔도 하는 일이 같다', () => {
    const seats = [seat('a'), npc('n', 'hard')]; const st = start(seats); const other = wash({ ...st, bt: { ...st.bt, sky: { ...st.bt.sky, a: 'cccccccc' }, hp: { ...st.bt.hp, a: 1 } } }); const now = st.goAt + 4_000;
    expect(minigames.tick(other, { now, seats })!.bots).toEqual(minigames.tick(st, { now, seats })!.bots);
    const run = startParcel('normal'); run.x = 3; run.y = 1; for (const n of ['easy', 'normal', 'hard'] as const) for (let s = 0; s < 40; s++) { const k = PARCELS[s % PARCELS.length]; const to = botPick(run, k, n, picker(s))!; expect(fits(run.grid, k, to.r, to.x, run.y)).toBe(true); }
  });
  it('자리를 비우면 보이던 높이 그대로 대리가 쌓고, 돌아오면 다시 내 폰이 맡는다', () => {
    let st = start(); let now = st.goAt + 8_000; st = act(st, 'b', { type: 'beat', sky: '44444440' }, now); const away = [seat('a'), seat('b', { awayMs: AWAY_PROXY_MS }), seat('c')];
    st = wash(minigames.tick(st, { now: (now += 500), seats: away })!); expect(st.proxy.b).toBe(true); expect(skyOf(st.bots.b.grid)).toBe('44444440'); for (let i = 0; i < 16; i++) { const r = minigames.tick(st, { now: (now += 500), seats: away }); if (r) st = wash(r); } expect(st.bt.sky.b).not.toBe('44444440');
    expect(act(st, 'b', { type: 'out', v: 1 }, now, away)).toEqual(st); // 대리가 쌓는 동안 옛 폰이 보낸 것은 안 센다
    st = wash(minigames.tick(st, { now: (now += 1_000), seats: people })!); expect(st.bots.b).toBeUndefined(); st = act(st, 'b', { type: 'beat', sky: '11111111' }, now); expect(st.bt.sky.b).toBe('11111111');
  });
  it('방을 나간 사람의 자리도 대리가 맡아서 판이 끝난다', () => {
    let st = start(); const gone = [seat('a')]; let now = st.goAt; for (; st.phase === 'go' && now < st.goAt + DUEL_MS + 9_000;) { now += 500; const r = minigames.tick(st, { now, seats: gone }); if (r) st = wash(r); } expect(st.phase).toBe('result'); expect(st.rank.a).toBe(1);
  });
});

describe('📦 NPC 끼리', () => {
  const play = (lvs: NpcLevel[], level: MiniState['s']['level'], seed: number) => { const seats = lvs.map((n, i) => npc(`s${i}`, n)); let st = start(seats, level, seed); let now = st.goAt; let size = 0; for (; st.phase === 'go';) { now += 500; const r = minigames.tick(st, { now, seats }); if (r) { st = wash(r); size = Math.max(size, JSON.stringify(minigames.publicView(st)).length); } if (now > st.goAt + DUEL_MS + 9_000) throw new Error('안 끝남'); } return { st, size, sec: (now - st.goAt) / 1000, rank: seats.map((s) => st.rank[s.id]) }; };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  it.each(MINI_LEVELS)('%s: 둘부터 여덟까지 2분 안에 끝나고, 쉬움 < 보통 < 어려움 순서로 잘한다', (level) => {
    const by: Record<string, number[]> = { easy: [], normal: [], hard: [] };
    for (let s = 0; s < 24; s++) { const { rank, sec } = play(['easy', 'normal', 'hard'], level, s * 31 + 1); (['easy', 'normal', 'hard'] as const).forEach((n, i) => by[n].push(rank[i])); expect(sec).toBeGreaterThan(40); expect(sec).toBeLessThanOrEqual(DUEL_MS / 1000 + 4); }
    expect(mean(by.easy)).toBeGreaterThan(mean(by.normal)); expect(mean(by.normal)).toBeGreaterThan(mean(by.hard));
    for (const n of [2, 5, 8]) { const g = play(Array.from({ length: n }, (_, i) => (['normal', 'hard', 'easy'] as const)[i % 3]), level, n); expect(g.rank.filter((r) => r === 1).length).toBe(1); expect(g.size).toBeLessThan(3_500); expect(alive(g.st.bt, g.st.participants).length).toBeLessThan(n); }
  }, 60_000);
  it('같은 실력이면 앉은 자리는 상관없다', () => { const win = [0, 0, 0, 0]; for (let s = 0; s < 48; s++) play(['normal', 'normal', 'normal', 'normal'], 'normal', s * 17 + 5).rank.forEach((r, i) => { if (r === 1) win[i]++; }); for (const w of win) { expect(w).toBeGreaterThan(3); expect(w).toBeLessThan(24); } }, 60_000);
  it('문을 닫은 NPC 도 남은 창고에 보낸다', () => { const seats = [npc('x', 'easy'), npc('y', 'hard'), npc('z', 'hard')]; let st = start(seats, 'normal', 3); let now = st.goAt; let seen = false; while (st.phase === 'go') { now += 500; const r = minigames.tick(st, { now, seats }); if (r) st = wash(r); if (boxesOf(st.participants, st.bt.box).some((b) => isOut(st.bt, b.by) && Math.abs(b.n) === 1)) seen = true; } expect(seen).toBe(true); });
});
