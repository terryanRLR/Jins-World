// 🪢 줄다리기: 청군과 백군이 「영차!」 박자에 맞춰 줄을 당긴다. 편 먹고 하는 첫 미니게임 (삼세판).
// 공평하게 하는 것 넷:
//   ① 편은 저절로 나눈다 (drawSides): 사람을 고르게, NPC 솜씨를 고르게, 지금까지의 총점이 비슷하게.
//   ② 한 편의 힘은 같은 편 솜씨의 「평균」이다. 셋과 둘이 붙어도 한쪽이 세지 않다. 모자란 자리는 도우미 곰이 평균만큼 당긴다 (그림으로만).
//   ③ 박자는 각자 폰에서 자기 시계로 잰다 (tapPull). 폰은 두 「영차」마다 맞힌 정도(0~9)만 보내고, 심판이 모두 모아 한꺼번에 줄을 옮긴다 (tickTug).
//      그래서 인터넷이 느린 폰도 손해가 없다. 소식이 끊기면 그 사람의 지금까지 평균으로 친다.
//   ④ 이긴 편은 모두 같은 점수(더 많은 편의 사람 수)를 받는다 (tugPts).
// 줄이 움직이는 셈(heave)은 심판과 폰이 같이 쓴다: 폰은 심판의 답이 오기 전까지 그 셈으로 미리 그린다.
// 화면 · 소리는 모른다. 곡의 시각은 한 판(leg)이 시작된 때부터 ms, 판의 시각(at)은 go 부터 ms.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { type Pick as Rnd, picker } from './pick';

export type Side = 0 | 1;
/** 청군은 왼쪽, 백군은 오른쪽 */
export const SIDE_NAME = ['청군', '백군'] as const;
export const SIDE_DOT = ['🔵', '⚪'] as const;
/** 먼저 두 판을 이기면 끝 */
export const TUG_WINS = 2;

// ═══ 곡: 언제 당기나 ═══
export interface TugNote {
  t: number;
  /** x 톡 · h 꾹 눌렀다 떼기 (end 에 뗀다) · r 마구 당기기 (end 까지) */
  k: 'x' | 'h' | 'r';
  end: number;
  /** 줄을 옮기는 무게 */
  w: number;
  /** 마구 당기기: 이만큼이면 다 찬다 */
  cap: number;
  /** 몇 번째 묶음 (몸풀기는 −1) */
  c: number;
}
export interface TugCall { t: number; word: '영' | '차'; /** 0 준비 · 1 몸풀기 · 2 진짜 · 3 마구 */ mode: 0 | 1 | 2 | 3 }
export interface TugSong { ms: number; notes: TugNote[]; /** 묶음: 두 「영차」씩. 폰은 묶음마다 한 번 보낸다. tempo 는 앞 묶음보다 빨라지면 1, 느려지면 −1 */ chunks: { from: number; to: number; at: number; end: number; tempo: number }[]; calls: TugCall[]; W: number }

const LV: Record<MiniLevel, 0 | 1 | 2> = { easy: 0, normal: 1, hard: 2 };
/** 「영」에서 「차」까지 ms */
const UNIT: Record<MiniLevel, number> = { easy: 620, normal: 520, hard: 440 };
/** 다음 판은 조금 빨라진다 */
const FASTER = [1, 0.94, 0.88];
// 묶음 하나 = 영 차 영 차 = 여덟 칸 (0 영 · 2 차 · 4 영 · 6 차). x 톡 · h===r 꾹 눌렀다 떼기
const PATS: Record<MiniLevel, string[]> = {
  easy: ['--x---x-', '--x-x-x-', 'x-x---x-'],
  normal: ['--x---x-', '--x-x-x-', 'x-x---x-', '--x--xx-', 'h===r---', 'x-x-x-x-'],
  hard: ['--x-x-x-', '--xxx-x-', 'x-x-xxx-', '--x--xx-', 'h===r-x-', 'xxx---x-', 'h=====r-'],
};
const W_TAP = 1; const W_HOLD = 2.5; const W_ROLL = 3;
/** 가락 묶음 여덟, 그다음 마구 당기기 둘 */
const PLAY = 8; const ROLLS = 2;
/** 🏮 달밤 잔치: 박자가 두 묶음마다 바뀐다 */
const SWING = [0.84, 1.14, 0.78, 1.06, 0.88];
/** 한 폰에서 한 번 만든 곡은 다시 안 만든다 */
const made = new Map<string, TugSong>();

export function tugSong(seed: number, leg: number, lv: MiniLevel, bd = 0): TugSong {
  const key = `${seed}:${leg}:${lv}:${bd}`; const old = made.get(key); if (old) return old;
  const p = picker((seed + leg * 7919) >>> 0); const base = UNIT[lv] * (FASTER[leg] ?? FASTER[2]); const pats = PATS[lv];
  const notes: TugNote[] = []; const chunks: TugSong['chunks'] = []; const calls: TugCall[] = []; let t = 900;
  const beat = (mode: TugCall['mode'], u: number, tap: boolean) => { calls.push({ t, word: '영', mode }, { t: t + u, word: '차', mode }); if (tap) notes.push({ t: t + u, k: 'x', end: t + u, w: 0, cap: 0, c: -1 }); t += 2 * u; };
  // 첫 판은 셋을 같이 당기며 손을 맞추고(점수 없음), 한 번 숨을 고른다. 다음 판부터는 두 번 세고 바로
  if (leg === 0) { for (let i = 0; i < 3; i++) beat(1, base, true); beat(0, base, false); } else { beat(0, base, false); beat(0, base, false); }
  const swing = p.shuffle(SWING); let more = p.shuffle(pats.slice(1)); let was = base; let at = 0;
  for (let c = 0; c < PLAY + ROLLS; c++) {
    const roll = c >= PLAY; const u = bd === 3 && c >= 2 ? base * swing[Math.floor(c / 2) - 1] : base; const from = notes.length; const start = t;
    // 기본 가락으로 두 번 익히고, 그다음은 섞어서 (방금 한 것은 안 나온다)
    let pat = pats[0]; if (!roll && c >= 2) { if (!more.length) more = p.shuffle(pats); pat = more[at++ % more.length]; }
    calls.push(...[0, 1, 2, 3].map((i): TugCall => ({ t: t + i * u, word: i % 2 ? '차' : '영', mode: roll ? 3 : 2 })));
    if (roll) { const len = 4 * u; notes.push({ t, k: 'r', end: t + len, w: W_ROLL, cap: Math.max(4, Math.round(len / [170, 135, 120][LV[lv]])), c }); } else for (let i = 0; i < 8; i++) {
      if (pat[i] === 'x') notes.push({ t: t + (i * u) / 2, k: 'x', end: t + (i * u) / 2, w: W_TAP, cap: 0, c });
      else if (pat[i] === 'h') notes.push({ t: t + (i * u) / 2, k: 'h', end: t + (pat.indexOf('r', i) * u) / 2, w: W_HOLD, cap: 0, c });
    }
    t += 4 * u; chunks.push({ from, to: notes.length, at: start, end: t, tempo: Math.abs(u - was) < 20 ? 0 : u < was ? 1 : -1 }); was = u;
  }
  for (const n of notes) { n.t = Math.round(n.t); n.end = Math.round(n.end); }
  const song = { ms: Math.round(t), notes, chunks, calls, W: notes.reduce((a, n) => a + n.w, 0) };
  if (made.size > 12) made.clear(); made.set(key, song); return song;
}

// ═══ 줄 ═══
export interface Rope {
  /** −1 이면 청군이, 1 이면 백군이 끌어갔다 */
  pos: number;
  vel: number;
  /** 편마다 기합 (1 이면 황소가 나온다) · 황소가 도와주는 남은 번 */
  gi: [number, number];
  bull: [number, number];
  /** 편마다 요즘 힘: 몇 번을 섞은 값이라 한 번 놓쳤다고 확 밀리지 않고, 혼자인 편과 여럿인 편이 똑같이 겨룬다 */
  pw: [number, number];
}
const PW0 = 0.6; const PW_NEW = 0.3;
export const EMPTY_ROPE: Rope = { pos: 0, vel: 0, gi: [0, 0], bull: [0, 0], pw: [PW0, PW0] };
/** 땅마다: 미끄러지는 정도 · 한 번 당길 때마다 가운데로 돌아가는 정도 · 당기는 힘 · 기합이 차는 빠르기 */
const GROUND = [
  { slip: 0.25, back: 1, pull: 1, gi: 1 },
  { slip: 0.1, back: 0.955, pull: 1.3, gi: 1 }, // 🦀 갯벌: 발이 푹푹 빠져서 줄이 자꾸 가운데로 돌아온다
  { slip: 0.6, back: 1, pull: 1.05, gi: 1 }, // ⛸️ 얼음 호수: 한번 밀리면 쭉 미끄러진다
  { slip: 0.25, back: 1, pull: 1, gi: 1.25 }, // 🏮 달밤 잔치: 박자가 빨라졌다 느려졌다
];
const PULL = 2.35; const SOFT = 0.35; const DIG = 0.3;
/** 황소: 이만큼 세게, 몇 번 */
export const BULL_X = 1.6; export const BULL_N = 5;
/** 기합은 솜씨에 곧게 비례해서 찬다 (휘어 있으면 들쭉날쭉한 작은 편이 이득을 본다) */
const GI = 0.078;

/** 한 번 당긴다. s = 편마다 솜씨의 평균 (0~1), w = 이번 것의 무게, W = 이 판의 무게를 모두 더한 것 */
export function heave(r: Rope, s: readonly [number, number], w: number, W: number, bd = 0, tw = ''): Rope {
  const G = GROUND[bd] ?? GROUND[0]; const pw = [0, 1].map((i) => r.pw[i] + (s[i] - r.pw[i]) * PW_NEW) as [number, number]; const f = [0, 1].map((i) => pw[i] * (r.bull[i] > 0 ? BULL_X : 1));
  // 힘의 차이가 커도 한없이 빨라지지는 않는다 · 끝에 몰린 편은 발을 박고 버틴다
  let go = PULL * G.pull * (w / W) * Math.tanh((f[1] - f[0]) / SOFT) * (1 - G.slip); if (go * r.pos > 0) go *= 1 - DIG * Math.min(1, Math.abs(r.pos));
  const vel = r.vel * G.slip + go; const pos = r.pos * G.back ** w + vel; const gi = [...r.gi] as [number, number]; const bull = [...r.bull] as [number, number];
  for (const i of [0, 1] as const) {
    if (bull[i] > 0) { bull[i]--; continue; }
    gi[i] = Math.min(1, gi[i] + GI * G.gi * (tw === 'bull' ? 2.2 : 1) * w * s[i]); if (gi[i] >= 1) { gi[i] = 0; bull[i] = BULL_N; }
  }
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4; return { pos: r4(pos), vel: r4(vel), gi: [r4(gi[0]), r4(gi[1])], bull, pw: [r4(pw[0]), r4(pw[1])] };
}

// ═══ 심판이 가진 것 ═══
export interface Tug extends Rope {
  /** [청군, 백군] */
  sides: string[][];
  /** 몇째 판 (0부터) · 그 판이 시작하는 때 (go 부터 ms). 이보다 앞이면 지난 판의 결과를 보여 주는 중 */
  leg: number;
  at: number;
  /** 줄에 옮긴 묶음 수 */
  c: number;
  /** 판마다 이긴 편 */
  wins: Side[];
  over: boolean;
  /** 막 끝난 판에서 줄이 어디에 있었나 (넘어지는 그림) */
  endPos: number;
  /** 막 옮긴 묶음에서 저마다 맞힌 정도 (0~9) · 지금까지 모두 더한 힘과 그 무게 */
  got: Record<string, number>;
  sum: Record<string, number>;
  n: number;
}
/** 숨은 정보: 아직 줄에 안 옮긴 소식 (묶음 k → 사람 → 맞힌 정도를 한 글자씩) */
export interface TugX { hits: Record<string, Record<string, string>> }
export const EMPTY_TUG: Tug = { ...EMPTY_ROPE, sides: [[], []], leg: 0, at: 0, c: 0, wins: [], over: false, endPos: 0, got: {}, sum: {}, n: 0 };
export const EMPTY_TUGX: TugX = { hits: {} };
export const startTug = (sides: string[][]): Tug => ({ ...EMPTY_TUG, sides });

const two = (v: unknown): [number, number] => { const o = (v ?? {}) as Record<number, number>; return [Number(o[0]) || 0, Number(o[1]) || 0]; };
export function fixTug(raw: unknown): Tug {
  const r = (raw ?? {}) as Partial<Tug>; const s = (r.sides ?? {}) as Record<number, string[]>;
  return { pos: r.pos ?? 0, vel: r.vel ?? 0, gi: two(r.gi), bull: two(r.bull), pw: r.pw ? two(r.pw) : [PW0, PW0], sides: [Object.values(s[0] ?? {}), Object.values(s[1] ?? {})], leg: r.leg ?? 0, at: r.at ?? 0, c: r.c ?? 0, wins: Object.values(r.wins ?? {}) as Side[], over: !!r.over, endPos: r.endPos ?? 0, got: r.got ?? {}, sum: r.sum ?? {}, n: r.n ?? 0 };
}
export const fixTugX = (raw: unknown): TugX => ({ hits: { ...((raw as Partial<TugX> | undefined)?.hits ?? {}) } });

type HasSides = { sides: string[][] };
export const sideOf = (g: HasSides, seat: string): Side | -1 => (g.sides[0].includes(seat) ? 0 : g.sides[1].includes(seat) ? 1 : -1);

/** 도우미 곰이 서는 편 (사람 수가 다를 때만) */
export const bearSide = (g: HasSides): Side | -1 => (g.sides[0].length === g.sides[1].length ? -1 : g.sides[0].length < g.sides[1].length ? 0 : 1);
export const winsOf = (g: Pick<Tug, 'wins'>, s: Side) => g.wins.filter((x) => x === s).length;
/** 이긴 편 (아직이면 −1) */
export const tugWinner = (g: Pick<Tug, 'wins'>): Side | -1 => { const a = winsOf(g, 0); const b = winsOf(g, 1); return a === b ? -1 : a > b ? 0 : 1; };
/** 이긴 편이 저마다 받는 점수: 두 편 가운데 많은 쪽의 사람 수. 편이 작든 크든 같다 */
export const tugPts = (g: HasSides) => Math.max(g.sides[0].length, g.sides[1].length);
/** 승자 연출의 한 줄 */
export const tugWhy = (g: Tug): string => { const w = tugWinner(g); if (w < 0) return '비겼어요'; return `${SIDE_DOT[w as Side]} ${SIDE_NAME[w as Side]} 승리! ${winsOf(g, w as Side)} : ${winsOf(g, (1 - w) as Side)}`; };
/** 저마다의 힘 (0~100) · 그 편의 으뜸 장사 */
export const powerOf = (g: Pick<Tug, 'sum' | 'n'>, seat: string) => (g.n > 0 ? Math.round(((g.sum[seat] ?? 0) / (9 * g.n)) * 100) : 0);
export const bestOf = (g: Tug, s: Side): string => [...g.sides[s]].sort((a, b) => (g.sum[b] ?? 0) - (g.sum[a] ?? 0))[0] ?? '';

// ═══ 편 나누기 ═══
export interface Man { id: string; npc: boolean; level: NpcLevel; total: number }
const LEVEL_PT: Record<NpcLevel, number> = { easy: 0, normal: 1, hard: 2 };
/** 저절로 두 편으로: 여러 번 섞어 보고 가장 고른 것. was = 지난 줄다리기의 편 (되도록 다르게) */
export function drawSides(men: Man[], was: string[][], p: Rnd): string[][] {
  let best: string[][] = [[], []]; let low = Infinity; const half = Math.ceil(men.length / 2);
  const mean = (l: Man[], f: (m: Man) => number) => (l.length ? l.reduce((a, m) => a + f(m), 0) / l.length : 0);
  for (let i = 0; i < 40; i++) {
    const list = p.shuffle(men); const S = [list.slice(0, half), list.slice(half)]; if (p.chance(0.5)) S.reverse();
    const people = Math.abs(S[0].filter((m) => !m.npc).length - S[1].filter((m) => !m.npc).length); const level = Math.abs(mean(S[0], (m) => (m.npc ? LEVEL_PT[m.level] : 1.2)) - mean(S[1], (m) => (m.npc ? LEVEL_PT[m.level] : 1.2)));
    const total = Math.abs(mean(S[0], (m) => m.total) - mean(S[1], (m) => m.total)); let again = 0; for (const s of S) for (const a of s) for (const b of s) if (a.id < b.id && was.some((o) => o.includes(a.id) && o.includes(b.id))) again++;
    const cost = Math.max(0, people - 1) * 100 + (people > 0 && men.filter((m) => !m.npc).length % 2 === 0 ? 50 : 0) + level * 4 + total * 1.2 + again * 0.7 + p.num(0, 1.5);
    if (cost < low) { low = cost; best = S.map((s) => s.map((m) => m.id)); }
  }
  // 앉은 순서대로 줄을 선다
  const order = men.map((m) => m.id); return best.map((s) => s.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
}

// ═══ 심판 ═══
/** 묶음이 끝나고 폰의 소식을 기다리는 시간. 넘으면 그 사람의 평균으로 친다 */
export const TUG_GRACE_MS = 1_800;
/** 판과 판 사이 · 마지막 만세 */
export const TUG_SHOW_MS = 3_600; export const TUG_LAST_MS = 4_800;
/** 아무리 길어도 (심판이 멈췄을 때의 안전줄) */
export const tugMaxMs = (lv: MiniLevel) => 3 * (UNIT[lv] * 52 + TUG_GRACE_MS * 2) + 2 * TUG_SHOW_MS + TUG_LAST_MS + 6_000;
const NPC: Record<NpcLevel, { miss: number; mu: number }> = { easy: { miss: 0.2, mu: 0.6 }, normal: { miss: 0.1, mu: 0.75 }, hard: { miss: 0.04, mu: 0.88 } };
/** NPC 도 판마다 손이 잘 맞는 때와 아닌 때가 있다 (솜씨에 더한다). 같은 판이면 늘 같다 */
export const npcMood = (seed: number, leg: number, k: number): number => { const p = picker((seed + leg * 104_729 + k * 15_485_863) >>> 0); return (p.num(-1, 1) + p.num(-1, 1)) * 0.14; };
/** NPC 가 한 번 당긴 정도 (0~9) */
export function npcPull(n: NpcLevel, skill: number, p: Rnd, mood = 0): number {
  const { miss, mu } = NPC[n]; if (p.chance(Math.min(0.7, miss / skill))) return 0;
  return Math.max(2, Math.min(9, Math.round(9 * ((mu + mood) * skill + (p.num(-1, 1) + p.num(-1, 1)) * 0.15))));
}
export interface TugEnv {
  /** go 부터 ms */
  t: number;
  P: string[];
  seed: number; lv: MiniLevel; bd: number; tw: string;
  /** NPC 와 자리를 비운 사람만: 대신 당기는 솜씨 */
  auto: Record<string, NpcLevel>;
  /** 돌발 규칙이 NPC 에게 얼마나 힘든가 */
  skill: number;
}
const clean = (v: string, n: number) => v.slice(0, n).padEnd(n, '0');
/** 폰이 보낸 소식: 이 판의 아직 안 옮긴 묶음만 받는다. 아니면 null (조용히 버린다) */
export function takePull(g: Tug, x: TugX, e: Where, seat: string, a: { l: number; c: number; v: string }): TugX | null {
  const song = tugSong(e.seed, g.leg, e.lv, e.bd); const c = Math.round(Number(a.c)); const v = String(a.v ?? '');
  if (g.over || Number(a.l) !== g.leg || !(c >= g.c && c < song.chunks.length) || !/^\d{1,12}$/.test(v) || sideOf(g, seat) < 0) return null;
  if (e.t - g.at < song.chunks[c].end - 600) return null; // 아직 안 친 것을 미리 보낼 수는 없다
  const k = `k${c}`; if (x.hits[k]?.[seat] !== undefined) return null; return { hits: { ...x.hits, [k]: { ...x.hits[k], [seat]: v } } };
}
type Where = Pick<TugEnv, 't' | 'seed' | 'lv' | 'bd'>;

/** 심판의 한 걸음: 묶음 하나를 줄에 옮긴다. 할 일이 없으면 null, 다 끝났으면 done */
export function tickTug(g: Tug, x: TugX, e: TugEnv, p: Rnd): { g: Tug; x: TugX; done: boolean } | null {
  const t = e.t - g.at; if (t < 0) return null; if (g.over) return { g, x, done: true };
  const song = tugSong(e.seed, g.leg, e.lv, e.bd); const ch = song.chunks[g.c]; if (!ch || t < ch.end + 120) return null;
  const here = x.hits[`k${g.c}`] ?? {}; if (t < ch.end + TUG_GRACE_MS && e.P.some((y) => !e.auto[y] && here[y] === undefined)) return null;
  const N = ch.to - ch.from; const notes = song.notes.slice(ch.from, ch.to); const hit: Record<string, number[]> = {};
  for (const [k, y] of e.P.entries()) {
    const mood = npcMood(e.seed, g.leg, k); const auto = e.auto[y]; const avg = g.n > 0 ? Math.round((g.sum[y] ?? 0) / g.n) : 5;
    hit[y] = here[y] !== undefined ? [...clean(here[y], N)].map(Number) : auto ? notes.map(() => npcPull(auto, e.skill, p, mood)) : notes.map(() => avg);
  }
  let r: Rope = g; let end: Side | -1 = -1; const sum = { ...g.sum }; let n = g.n; const got: Record<string, number> = {};
  for (let i = 0; i < N && end < 0; i++) {
    r = heave(r, sidePower(g.sides, (y) => hit[y]?.[i] ?? 0), notes[i].w, song.W, e.bd, e.tw); n += notes[i].w; for (const y of e.P) sum[y] = (sum[y] ?? 0) + hit[y][i] * notes[i].w;
    if (Math.abs(r.pos) >= 1) end = r.pos > 0 ? 1 : 0;
  }
  for (const y of e.P) got[y] = Math.round(hit[y].reduce((a, v) => a + v, 0) / N);
  const c = g.c + 1; if (end < 0 && c >= song.chunks.length) end = r.pos === 0 ? (p.chance(0.5) ? 1 : 0) : r.pos > 0 ? 1 : 0;
  const { [`k${g.c}`]: _done, ...hits } = x.hits; const next: Tug = { ...g, pos: r.pos, vel: r.vel, gi: r.gi, bull: r.bull, pw: r.pw, c, got, sum, n };
  if (end < 0) return { g: next, x: { hits }, done: false };
  const wins: Side[] = [...g.wins, end as Side]; const over = wins.filter((w) => w === end).length >= TUG_WINS;
  // 다음 판이 시작할 때를 같이 알려서 폰마다 미리 준비한다. 줄과 기합은 처음부터
  return { g: { ...next, wins, over, endPos: r.pos, ...(over ? {} : { ...EMPTY_ROPE, leg: g.leg + 1, c: 0 }), at: e.t + (over ? TUG_LAST_MS : TUG_SHOW_MS) }, x: { hits: {} }, done: false };
}
/** 편마다 힘: 같은 편의 평균 (0~1) */
export const sidePower = (sides: string[][], hit: (seat: string) => number): [number, number] => sides.map((s) => (s.length ? s.reduce((a, y) => a + hit(y), 0) / (9 * s.length) : 0)) as [number, number];

// ═══ 내 폰에서 당기기 ═══ 시각은 곡의 시각. 이 폰(과 이 손)이 고르게 늦는 만큼은 배워서 뺀다 (리듬 장단과 같은 방법)
/** 만점 폭 · 맞는 폭 (±ms) */
export const TUG_WIN: Record<MiniLevel, { full: number; ok: number }> = { easy: { full: 60, ok: 190 }, normal: { full: 32, ok: 128 }, hard: { full: 25, ok: 98 } };
const WARM_OK = 340; const BIAS_MAX = 300;
/** 헛손질하면 다음 것이 이만큼 미끄러진다. 마구 누르면 쌓인다 (많아야 most). 쉬움은 아이들이 마구 눌러도 조금만 */
export const SLIP: Record<MiniLevel, { one: number; most: number }> = { easy: { one: 2, most: 3 }, normal: { one: 3, most: 7 }, hard: { one: 3, most: 8 } };
const ROLL_GAP = 60;
export interface TugRun {
  /** 음표마다 −1 아직 · 0~9 맞힌 정도 */
  got: number[];
  rolls: number;
  rollAt: number;
  hold: { i: number; q: number } | null;
  slip: number;
  next: number;
  combo: number;
  best: number;
  lastTap: number;
  /** 다 끝나서 보낸 묶음 · 이보다 앞은 못 했다 (늦게 들어왔다) */
  sent: number;
  bias: number;
  raws: number[];
}
export type TugEvent = { type: 'hit'; i: number; q: number; off: number; combo: number } | { type: 'grab'; i: number; q: number } | { type: 'miss'; i: number } | { type: 'roll'; i: number; n: number } | { type: 'slip' } | { type: 'chunk'; c: number; v: string };

/** from 보다 앞의 것은 지나간 것으로 치고, 가운데부터 본 묶음은 안 보낸다 */
export function startPull(s: TugSong, from = 0, bias = 0): TugRun {
  const c = s.chunks.findIndex((x) => x.at >= from - 200); const sent = from <= s.chunks[0].at ? 0 : c < 0 ? s.chunks.length : c; const next = s.notes.findIndex((n) => (sent === 0 ? n.t > from : n.c >= sent));
  return { got: s.notes.map(() => -1), rolls: 0, rollAt: -9e9, hold: null, slip: 0, next: next < 0 ? s.notes.length : next, combo: 0, best: 0, lastTap: -9e9, sent, bias, raws: [] };
}
const okOf = (n: TugNote, lv: MiniLevel) => (n.c < 0 ? WARM_OK : TUG_WIN[lv].ok);
/** 어긋난 ms → 0~9 */
export function pullGrade(d: number, lv: MiniLevel): number { const { full, ok } = TUG_WIN[lv]; const a = Math.abs(d); return a <= full ? 9 : a > ok ? 0 : Math.max(3, Math.round(9 - (6 * (a - full)) / (ok - full))); }
const median = (l: number[]) => { const a = [...l].sort((q, w) => q - w); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
function learn(r: TugRun, raw: number, at: number): void {
  const d = raw - at; if (Math.abs(d - r.bias) > WARM_OK) return; r.raws.push(d); if (r.raws.length > 9) r.raws.shift(); if (r.raws.length < 2) return;
  r.bias += (Math.max(-BIAS_MAX, Math.min(BIAS_MAX, median(r.raws))) - r.bias) * (r.raws.length < 5 ? 0.6 : 0.3);
}
/** 눌렀다. raw = 손가락이 닿은 시각 */
export function tapPull(s: TugSong, r: TugRun, raw: number, lv: MiniLevel): TugEvent[] {
  const out = stepPull(s, r, raw, lv); const t = raw - r.bias; if (r.hold) return out; const quick = raw - r.lastTap < 45; r.lastTap = raw; if (quick) return out; // 두 엄지로 같이 누른 것은 하나로
  const k = s.notes.findIndex((n, i) => i >= r.next && n.k === 'r' && t >= n.t - 90 && t <= n.end);
  if (k >= 0) { if (raw - r.rollAt >= ROLL_GAP && r.rolls < s.notes[k].cap) { r.rollAt = raw; r.rolls++; out.push({ type: 'roll', i: k, n: r.rolls }); } return out; }
  let at = -1; let far = Infinity;
  for (let i = r.next; i < s.notes.length; i++) { const n = s.notes[i]; const ok = okOf(n, lv); if (n.t - t > ok) break; const d = Math.abs(t - n.t); if (r.got[i] < 0 && n.k !== 'r' && d <= ok && d < far) { far = d; at = i; } }
  if (at < 0) {
    // 몸풀기 때, 마구 당기기 앞뒤, 막 맞힌 뒤에는 봐준다
    const roll = s.notes.some((n) => n.k === 'r' && t > n.t - 350 && t < n.end + 500); if (t < s.chunks[0].at - 200 || roll) return out;
    r.slip = Math.min(SLIP[lv].most, r.slip + SLIP[lv].one); r.combo = 0; out.push({ type: 'slip' }); return out;
  }
  const n = s.notes[at]; learn(r, raw, n.t); const off = Math.round(t - n.t); let q = n.c < 0 ? pullGrade(off * 0.6, lv) || 3 : pullGrade(off, lv);
  if (n.c >= 0 && r.slip) { q = Math.max(1, q - r.slip); r.slip = 0; }
  if (n.k === 'h') { r.hold = { i: at, q }; out.push({ type: 'grab', i: at, q }); return out; }
  hitOne(s, r, at, q, off, out); return out;
}
function hitOne(s: TugSong, r: TugRun, i: number, q: number, off: number, out: TugEvent[]) {
  r.got[i] = q; if (s.notes[i].c >= 0) { r.combo = q >= 5 ? r.combo + 1 : 0; r.best = Math.max(r.best, r.combo); } out.push({ type: 'hit', i, q, off, combo: r.combo });
}
/** 손을 뗐다: 꾹 누르던 것이면 뗀 때도 본다 */
export function liftPull(s: TugSong, r: TugRun, raw: number, lv: MiniLevel): TugEvent[] {
  const out = stepPull(s, r, raw, lv); const h = r.hold; if (!h) return out; const off = Math.round(raw - r.bias - s.notes[h.i].end); r.hold = null;
  hitOne(s, r, h.i, Math.round((h.q + pullGrade(off, lv)) / 2), off, out); return out;
}
/** 시간이 흘렀다: 놓친 것과 끝난 묶음 */
export function stepPull(s: TugSong, r: TugRun, raw: number, lv: MiniLevel): TugEvent[] {
  const out: TugEvent[] = []; const t = raw - r.bias;
  if (r.hold && t > s.notes[r.hold.i].end + TUG_WIN[lv].ok) { const h = r.hold; r.hold = null; hitOne(s, r, h.i, Math.round(h.q / 2), 999, out); }
  while (r.next < s.notes.length) {
    const n = s.notes[r.next];
    if (n.k === 'r') { if (t <= n.end) break; r.got[r.next] = Math.min(9, Math.round((9 * r.rolls) / n.cap)); r.rolls = 0; } else if (r.got[r.next] < 0) {
      if (r.hold?.i === r.next || t <= n.t + okOf(n, lv)) break; r.got[r.next] = 0; if (n.c >= 0) r.combo = 0; out.push({ type: 'miss', i: r.next });
    }
    r.next++;
  }
  while (r.sent < s.chunks.length && r.next >= s.chunks[r.sent].to && t >= s.chunks[r.sent].end - 60) { const c = r.sent++; out.push({ type: 'chunk', c, v: s.notes.slice(s.chunks[c].from, s.chunks[c].to).map((_, i) => Math.max(0, r.got[s.chunks[c].from + i])).join('') }); }
  return out;
}

// ═══ 폰이 미리 그리는 줄 ═══
/** 심판이 옮긴 데(g)부터 지금(t)까지를 짐작한다: 나는 내가 맞힌 대로, 남은 막 옮긴 묶음에서 맞힌 만큼. 끝나는 것은 심판이 정한다 */
export function guessRope(g: Tug, s: TugSong, r: TugRun | null, me: string, t: number, bd: number, tw: string): Rope {
  let x: Rope = g; const from = s.chunks[g.c]?.from ?? s.notes.length;
  for (let i = from; i < s.notes.length; i++) {
    const n = s.notes[i]; const at = n.k === 'x' ? n.t : n.end; if (at > t - 60) break;
    x = heave(x, sidePower(g.sides, (y) => (y === me && r && r.got[i] >= 0 ? r.got[i] : g.got[y] ?? 6)), n.w, s.W, bd, tw);
  }
  const m = Math.max(-0.96, Math.min(0.96, x.pos)); return m === x.pos ? x : { ...x, pos: m };
}
