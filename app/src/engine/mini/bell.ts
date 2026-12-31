// 🔔 열 만들기 종의 셈: 카드가 한 장씩 뒤집히고, 보이는 카드에서 같은 과일이 딱 열 개가 되면 먼저 종을 친다.
// 인터넷이 느린 폰도 공정하게:
//   ① 카드는 뒤집힐 때(at)보다 먼저 보내서 모든 폰이 같은 순간에 뒤집는다.
//   ② 종은 심판에게 닿은 순서가 아니라 「그 카드를 내 폰에서 본 뒤 몇 ms 만에 쳤나」로 겨룬다.
//   ③ 종이 울리면 심판은 모든 폰의 대답(나도 쳤다 · 안 쳤다)을 기다렸다가 한꺼번에 판정한다.
// 앞으로 나올 카드는 심판만 안다 (BellX).
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import type { Pick } from './pick';

export const TEN = 10;
/** 한 판 길이 · 맞는 종이 이만큼 울리면 일찍 끝난다 */
export const BELL_MS = 90_000;
export const BELLS = 10;
/** 긴 판이면 종도 그만큼 더 */
export const bellMs = (ms = 0) => ms || BELL_MS;
export const bellsFor = (ms = 0) => (ms ? Math.max(5, Math.round((BELLS * ms) / BELL_MS)) : BELLS);
/** 카드를 뒤집히기 이만큼 전부터 보낸다 (심판은 0.5초마다 도니 거의 늘 0.9초 넘게 앞선다) */
export const AHEAD_MS = 1_400;
/** 종이 울린 뒤 대답을 기다리는 가장 긴 시간. 모두 대답하면 바로 판정한다 */
export const HOLD_MS = 2_500;
/** 카드가 늦게 온 폰을 봐주는 가장 긴 시간 */
export const LATE_MAX_MS = 1_500;
export const SHOW_OK_MS = 2_600;
export const SHOW_BAD_MS = 1_900;
/** 다음 카드가 나오기까지 (판정을 보여 준 뒤) */
export const RESUME_MS = 1_200;
/** 틀리게 친 사람은 카드가 이만큼 더 나올 때까지 못 친다 */
export const REST_CARDS = 3;
/** 열을 보고 손을 뻗었는데 그 사이 카드가 바뀌었으면 이만큼은 봐준다 */
export const SLIP_MS = 300;
export const POINT = { win: 3, second: 1, wrong: -1 };

/** 과일 넷: a 딸기 · b 귤 · c 포도 · d 바나나 */
export const FRUITS = ['a', 'b', 'c', 'd'] as const;
export type Fruit = typeof FRUITS[number];
export const FRUIT_NAME: Record<Fruit, string> = { a: '딸기', b: '귤', c: '포도', d: '바나나' };

/** 카드 한 장. pic 은 과일과 개수 (a4, 두 가지면 a2b3). at 은 go 시작부터 ms */
export interface Flip { n: number; k: number; pic: string; at: number }
export const flipText = (f: Flip) => `${f.n}:${f.k}:${f.pic}:${f.at}`;
export function readFlip(s: string): Flip { const [n, k, pic, at] = s.split(':'); return { n: Number(n), k: Number(k), pic: pic ?? '', at: Number(at) }; }
export const picOf = (pic: string): [Fruit, number][] => [...pic.matchAll(/([abcd])(\d)/g)].map((m) => [m[1] as Fruit, Number(m[2])]);

export interface BellEnd {
  /** 맞게 친 사람이 있나 */
  ok: boolean;
  /** 열이 된 과일 (없으면 '') */
  fruit: string;
  win: string[]; second: string[]; wrong: string[];
  /** 친 사람마다 걸린 시간: 열이 된 때부터 (틀린 사람은 마지막 카드부터) */
  ms: Record<string, number>;
}
export interface Bell {
  step: 'flip' | 'hold' | 'show';
  /** 카드 더미 수 */
  piles: number;
  /** 깔린 카드와 곧 뒤집힐 카드 (flipText, 번호 순서) */
  list: string[];
  /** 지금까지 보낸 카드 수 */
  n: number;
  /** 종이 울려서 멈춘 때 (go 부터 ms, 0 이면 안 멈춤). 이보다 늦은 카드는 아직 안 뒤집힌다 */
  stop: number;
  score: Record<string, number>;
  /** 맞게 친 횟수 */
  hit: Record<string, number>;
  /** 이번에 종을 친 사람 */
  rang: Record<string, boolean>;
  /** 틀려서 쉬는 사람: 이 번호의 카드가 뒤집히면 다시 친다 */
  rest: Record<string, number>;
  /** 맞게 울린 종 · 멈춘 횟수 (폰의 대답이 어느 종에 대한 것인지) */
  bells: number;
  holds: number;
  last: BellEnd | null;
  /** 몇 개를 만드나: 열 (돌발 규칙 「오늘은 아홉」이면 아홉) */
  goal: number;
}
export interface Ring { seat: string; n: number; t: number }
/** 심판만 아는 것 */
export interface BellX {
  rings: Ring[];
  /** 「나는 안 쳤다」고 대답한 폰 */
  seen: Record<string, boolean>;
  /** 카드 번호 → 열이 된 때 (열이 아니면 −1) */
  ten: Record<string, number>;
  /** 이 번호보다 앞 카드는 이미 치웠다 */
  base: number;
  nextAt: number;
  /** 열이 안 나온 카드 수 */
  quiet: number;
  /** NPC 가 칠 때 (t, go 부터 ms) 와 보고 있던 카드 번호 (n) */
  plan: Record<string, { t: number; n: number }>;
}
export const EMPTY_BELL: Bell = { step: 'flip', piles: 0, list: [], n: 0, stop: 0, score: {}, hit: {}, rang: {}, rest: {}, bells: 0, holds: 0, last: null, goal: TEN };
export const EMPTY_BELLX: BellX = { rings: [], seen: {}, ten: {}, base: 1, nextAt: 0, quiet: 0, plan: {} };
export const fixBell = (b: Partial<Bell> | null | undefined): Bell => ({
  ...EMPTY_BELL, ...(b ?? {}), list: Object.values(b?.list ?? []), score: b?.score ?? {}, hit: b?.hit ?? {}, rang: b?.rang ?? {}, rest: b?.rest ?? {},
  last: b?.last ? { ok: !!b.last.ok, fruit: b.last.fruit ?? '', win: b.last.win ?? [], second: b.last.second ?? [], wrong: b.last.wrong ?? [], ms: b.last.ms ?? {} } : null,
});
/** Firebase 는 번호로 된 칸을 배열로 돌려줄 때가 있다: 빈칸을 걸러 낸다 */
const numbers = (o: Record<string, number> | undefined): Record<string, number> => Object.fromEntries(Object.entries<number>(o ?? {}).filter((e) => typeof e[1] === 'number'));
export const fixBellX = (b: Partial<BellX> | null | undefined): BellX => ({ ...EMPTY_BELLX, ...(b ?? {}), rings: Object.values(b?.rings ?? []), seen: b?.seen ?? {}, ten: numbers(b?.ten), plan: b?.plan ?? {} });

const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
export const pilesOf = (lv: MiniLevel) => by(lv, 4, 6, 6);
const kinds = (lv: MiniLevel) => by(lv, 3, 4, 4);
/** 다음 카드까지: 갈수록 빨라진다. 판을 새로 까는 동안(fresh = 치운 뒤 몇 장째)은 빠르다 */
export function gapMs(lv: MiniLevel, n: number, fresh: number): number {
  if (fresh < pilesOf(lv) - 1) return 650;
  const [a, z] = by(lv, [2_900, 2_300], [2_400, 1_700], [2_000, 1_350]); return Math.round(a + (z - a) * Math.min(1, n / 40));
}

// ═══ 판 읽기 ═══
/** t 까지 뒤집힌 카드로 더미마다 맨 위 카드 */
export function topsAt(b: { piles: number; list: string[]; stop: number }, t: number): (Flip | null)[] {
  const top: (Flip | null)[] = Array.from({ length: b.piles }, () => null); const lim = b.stop > 0 ? Math.min(t, b.stop) : t;
  for (const s of b.list) { const f = readFlip(s); if (f.at <= lim) top[f.k] = f; }
  return top;
}
export function sums(top: (Flip | null)[]): Record<Fruit, number> {
  const s: Record<Fruit, number> = { a: 0, b: 0, c: 0, d: 0 }; for (const f of top) if (f) for (const [x, c] of picOf(f.pic)) s[x] += c; return s;
}
export const tenOf = (s: Record<Fruit, number>, goal = TEN): Fruit | '' => FRUITS.find((f) => s[f] === goal) ?? '';

// ═══ 카드 만들기 ═══
export function bellStart(P: string[], lv: MiniLevel, goal = TEN): { bell: Bell; x: BellX } {
  return { bell: { ...EMPTY_BELL, goal, piles: pilesOf(lv), score: Object.fromEntries(P.map((s) => [s, 0])), hit: {} }, x: { ...EMPTY_BELLX, nextAt: RESUME_MS } };
}
/** 다음 카드: 가끔은 열이 되게, 가끔은 아홉 · 열하나로 속인다 */
export function nextCard(b: Bell, quiet: number, lv: MiniLevel, p: Pick): { k: number; pic: string } {
  const { goal } = b; const top = topsAt({ ...b, stop: 0 }, Infinity); const F = FRUITS.slice(0, kinds(lv));
  const empty = top.flatMap((f, i) => (f ? [] : [i])); const old = [...top].filter((f): f is Flip => !!f).sort((x, y) => x.n - y.n);
  const k = empty.length ? p.of(empty) : old[old.length > 1 && p.chance(0.3) ? 1 : 0].k;
  const rest = sums(top.map((f, i) => (i === k ? null : f)));
  const make = (): string => {
    // 많이 모인 과일이 더 잘 나온다 (그래야 열 가까이 간다)
    const w = F.map((f) => 1 + (rest[f] >= 3 && rest[f] < goal ? rest[f] * 0.45 : 0)); let r = p.num(0, w.reduce((x, y) => x + y, 0)); let i = 0; while (i < F.length - 1 && r >= w[i]) { r -= w[i]; i++; }
    const f = F[i]; if (lv !== 'hard' || p.chance(0.55)) return `${f}${p.int(1, 5)}`;
    const g = p.of(F.filter((x) => x !== f)); return `${f}${p.int(1, 3)}${g}${p.int(1, 3)}`;
  };
  const after = (pic: string) => { const s = { ...rest }; for (const [x, c] of picOf(pic)) s[x] += c; return s; };
  const list = Array.from({ length: 40 }, make); const want = empty.length <= 1 && quiet >= 1 && p.chance(0.32 + 0.2 * (quiet - 1));
  if (want) { const hit = list.find((c) => tenOf(after(c), goal)) ?? F.flatMap((f) => (goal - rest[f] >= 1 && goal - rest[f] <= 5 ? [`${f}${goal - rest[f]}`] : []))[0]; if (hit) return { k, pic: hit }; }
  const safe = list.filter((c) => !tenOf(after(c), goal)); const near = safe.filter((c) => { const s = after(c); return F.some((f) => Math.abs(s[f] - goal) === 1); });
  return { k, pic: (p.chance(0.35) && near[0]) || safe[0] || list[0] };
}

// ═══ NPC ═══ 카드가 뒤집힌 뒤에 보고 친다. 못 볼 때도, 아홉을 열로 잘못 셀 때도 있다
const NPC: Record<NpcLevel, { ms: number; sd: number; miss: number; slip: number }> = { easy: { ms: 2_100, sd: 460, miss: 0.35, slip: 0.05 }, normal: { ms: 1_600, sd: 360, miss: 0.17, slip: 0.025 }, hard: { ms: 1_200, sd: 280, miss: 0.06, slip: 0.008 } };
export function npcBell(n: NpcLevel, lv: MiniLevel, top: (Flip | null)[], fresh: boolean, p: Pick, goal = TEN): number | null {
  const c = NPC[n]; const s = sums(top); const ten = tenOf(s, goal); const near = FRUITS.some((f) => Math.abs(s[f] - goal) === 1);
  if (ten ? !fresh || p.chance(c.miss) : !p.chance(near ? c.slip : c.slip / 5)) return null;
  return Math.round(Math.max(480, c.ms * by(lv, 1.12, 1, 0.92) + (p.num(-1, 1) + p.num(-1, 1)) * c.sd));
}

/** 다음 카드를 판에 더한다. 뒤집히는 때는 x.nextAt. 덮인 카드는 지운다 */
export function deal(b0: Bell, x0: BellX, lv: MiniLevel, npcs: [string, NpcLevel][], now: number, p: Pick): { bell: Bell; x: BellX } {
  const c = nextCard(b0, x0.quiet, lv, p); const f: Flip = { n: b0.n + 1, k: c.k, pic: c.pic, at: x0.nextAt };
  const all = [...b0.list.map(readFlip), f];
  // 이미 뒤집힌 다른 카드에 덮인 것은 지운다 (조금 늦은 폰도 보고 있을 수 있어서 넉넉히)
  const keep = all.filter((a) => !all.some((z) => z.k === a.k && z.n > a.n && z.at < now - 4_000));
  const bell = { ...b0, n: f.n, list: keep.map(flipText) }; const top = topsAt({ ...bell, stop: 0 }, Infinity); const ten = tenOf(sums(top), b0.goal); const was = x0.ten[f.n - 1] ?? -1;
  const at = ten ? (was >= 0 ? was : f.at) : -1; const fresh = at === f.at; const plan = { ...x0.plan };
  for (const [seat, n] of npcs) { if (plan[seat] && plan[seat].t < f.at) continue; // 앞 카드를 보고 치려던 참이면 그대로
    const ms = npcBell(n, lv, top, fresh, p, b0.goal); if (ms !== null) plan[seat] = { t: f.at + ms, n: f.n }; }
  const tens = Object.fromEntries(Object.entries<number>({ ...x0.ten, [f.n]: at }).filter(([n]) => Number(n) > f.n - 8));
  return { bell, x: { ...x0, ten: tens, nextAt: f.at + gapMs(lv, f.n, f.n - x0.base + 1), quiet: ten ? 0 : x0.quiet + 1, plan } };
}

// ═══ 종 ═══
/** t 에 보이던 마지막 카드 번호 (없으면 0) */
export const seenAt = (b: Bell, t: number) => Math.max(0, ...topsAt(b, t).map((f) => f?.n ?? 0));
/** 폰이 알려 준 시각을 믿을 수 있는 데까지만: 심판에게 닿은 때(got)보다 늦을 수 없고, 너무 옛날일 수도 없다 */
export const fairTime = (t: number, got: number) => Math.round(Math.max(got - HOLD_MS - LATE_MAX_MS, Math.min(got + 300, t)));
/** 종을 친다. 이미 치운 판이거나 쉬는 사람이면 null. 심판보다 시계가 빠른 폰이 새 카드를 먼저 봤으면 거기까지 뒤집힌 것으로 친다 */
export function addRing(b: Bell, x: BellX, r0: Ring, now: number): { bell: Bell; x: BellX } | null {
  let r = r0; const f = b.list.map(readFlip).find((v) => v.n === r.n); if (f && (x.ten[r.n] ?? -1) < 0 && (x.ten[r.n - 1] ?? -1) >= 0 && r.n - 1 >= x.base && r.t - f.at <= SLIP_MS) r = { ...r, n: r.n - 1 };
  if (b.step === 'show' || b.rang[r.seat] || r.n < x.base || r.n > b.n || (b.rest[r.seat] ?? 0) > r.n) return null;
  const fresh = b.step === 'flip';
  return { bell: { ...b, step: 'hold', stop: Math.max(fresh ? now : b.stop, r.t), holds: b.holds + (fresh ? 1 : 0), rang: { ...b.rang, [r.seat]: true }, last: null }, x: { ...x, rings: [...(fresh ? [] : x.rings), r], seen: fresh ? {} : x.seen } };
}
/** 판정: 열이 된 카드를 보고 친 사람 가운데 가장 빠른 사람. 그보다 먼저 틀리게 친 사람만 벌점 (나중에 친 것은 없던 일) */
export function judge(b: Bell, x: BellX): { bell: Bell; x: BellX } {
  const since = (r: Ring) => x.ten[r.n] ?? -1; const right = x.rings.filter((r) => since(r) >= 0).sort((p, q) => p.t - q.t); const best = right[0]?.t ?? Infinity; const next = right.find((r) => r.t > best)?.t;
  const win = right.filter((r) => r.t === best).map((r) => r.seat); const second = next === undefined ? [] : right.filter((r) => r.t === next).map((r) => r.seat);
  const wrong = x.rings.filter((r) => since(r) < 0 && r.t <= best).map((r) => r.seat); const ok = win.length > 0; const n = Math.max(0, ...x.rings.map((r) => r.n));
  const at = Object.fromEntries(b.list.map(readFlip).map((f) => [f.n, f.at])); const ms = Object.fromEntries(x.rings.filter((r) => since(r) >= 0 || wrong.includes(r.seat)).map((r) => [r.seat, Math.max(0, r.t - (since(r) >= 0 ? since(r) : at[r.n] ?? r.t))]));
  const score = { ...b.score }; const hit = { ...b.hit }; const rest = { ...b.rest }; const add = (s: string, v: number) => { score[s] = Math.max(0, (score[s] ?? 0) + v); };
  for (const s of win) { add(s, POINT.win); hit[s] = (hit[s] ?? 0) + 1; } for (const s of second) add(s, POINT.second); for (const s of wrong) { add(s, POINT.wrong); rest[s] = n + 1 + REST_CARDS; }
  const upTo = ok ? right[0].n : n; const fruit = ok ? tenOf(sums(topsAt({ ...b, stop: 0, list: b.list.filter((f) => readFlip(f).n <= upTo) }, Infinity)), b.goal) : '';
  return { bell: { ...b, step: 'show', score, hit, rest, bells: b.bells + (ok ? 1 : 0), last: { ok, fruit, win, second, wrong, ms } }, x: { ...x, rings: [], seen: {} } };
}
/** 판정을 다 보여 준 뒤: 맞았으면 판을 치우고 새로, 아니면 멈췄던 곳부터. now 는 go 부터 ms */
export function resume(b: Bell, x: BellX, now: number): { bell: Bell; x: BellX } {
  const clean = { step: 'flip' as const, stop: 0, rang: {}, last: null };
  if (b.last?.ok) {
    // 쉬는 사람의 번호는 그대로 두면 된다: 카드 번호는 이어서 센다
    return { bell: { ...b, ...clean, list: [] }, x: { ...x, ten: {}, base: b.n + 1, nextAt: now + RESUME_MS, quiet: 0, plan: {} } };
  }
  const d = now + RESUME_MS - Math.min(x.nextAt, ...b.list.map(readFlip).filter((f) => f.at > b.stop).map((f) => f.at)); const move = (t: number) => (t > b.stop ? t + d : t);
  const list = b.list.map(readFlip).map((f) => flipText({ ...f, at: move(f.at) }));
  return { bell: { ...b, ...clean, list }, x: { ...x, nextAt: x.nextAt + d, ten: Object.fromEntries(Object.entries(x.ten).map(([n, t]) => [n, move(t)])), plan: Object.fromEntries(Object.entries(x.plan).filter(([, v]) => v.t > b.stop).map(([s, v]) => [s, { ...v, t: move(v.t) }])) } };
}
/** NPC 가 t 에 정말 칠까: 그 사이 카드가 바뀌어서 열이 사라졌으면 손을 거둔다 */
export function npcHand(b: Bell, x: BellX, v: { t: number; n: number }): number | null {
  const n = seenAt(b, v.t); if (n === v.n) return n; return (x.ten[v.n] ?? -1) >= 0 && (x.ten[n] ?? -1) >= 0 ? n : null;
}
/** 순위 값 */
export const bellValue = (b: Bell, seat: string) => b.score[seat] ?? 0;
