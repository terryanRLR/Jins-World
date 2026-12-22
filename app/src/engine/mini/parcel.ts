// 📦 택배 블록 대결 (오빠 요청 2026-12-23 「블록 내리기 대결」): 상자를 빈틈없이 쌓아 한 줄을 채우면 트럭에 실려 나가고, 상대 창고로 「반품」 줄이 올라간다.
// 판 하나의 셈만 있다. 사람은 각자 폰에서(stepParcel), NPC 는 심판이 같은 규칙으로(botPlace) 돌린다. 누가 누구에게 보냈나는 battle.ts · minigames.ts.
// 공평함: 상자는 (시드 · 몇 번째)로 정해져서 모두에게 같은 순서다. 반품 줄의 빈칸도 (시드 · 반품 번호)로 정해진다.
// 상자 모양 묶음(두 칸 ~ 여섯 칸) · 창고 크기(8×14) · 반품 · 특급 · 대목은 모두 우리가 정한 것이다.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { picker, type Pick } from './pick';

export const PW = 8;
/** 보이는 줄 */
export const PH = 14;
/** 위에 숨은 줄: 여기까지는 넘쳐도 된다 */
export const PTOP = 2;
export const PROWS = PH + PTOP;
export const DUEL_MS = 120_000;
/** 바닥에 닿은 뒤 굳기까지 */
export const LOCK_MS = 460;
/** 줄이 나가는 동안 새 상자가 안 나온다 */
export const SHIP_MS = 300;
/** 하트를 잃고 다시 시작할 때까지 */
export const TIDY_MS = 1_100;
/** 한 번에 올라오는 반품은 많아야 이만큼 */
export const RISE_MAX = 4;
/** 줄 서 있는 반품은 많아야 이만큼 */
export const QUEUE_MAX = 12;
/** 대목이 시작하는 때 */
export const RUSH_MS = 45_000;

/** 상자 종류. 모양은 rot 0 의 그림, 색과 그림은 화면(ui/mini/Parcel.tsx) */
const ART: Record<string, string[]> = {
  a: ['##', '##'], // 귤
  b: ['...', '###', '...'], // 오이
  c: ['##', '..'], // 선물
  d: ['#.', '##'], // 라면
  e: ['#..', '###', '...'], // 수박
  f: ['..#', '###', '...'], // 배추
  g: ['.#.', '###', '...'], // 인형
  h: ['.##', '##.', '...'], // 양말
  i: ['##.', '.##', '...'], // 책
  j: ['###', '###', '...'], // 이불
  k: ['....', '####', '....', '....'], // 우산
};
export const PARCELS = Object.keys(ART);
export type Cell = [number, number];
interface Shape { n: number; rot: Cell[][] }
export const SHAPE: Record<string, Shape> = Object.fromEntries(PARCELS.map((k) => {
  const n = ART[k].length; const rot: Cell[][] = [];
  let c: Cell[] = ART[k].flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '#' ? [[x, y] as Cell] : [])));
  for (let r = 0; r < 4; r++) { rot.push(c); c = c.map(([x, y]) => [n - 1 - y, x] as Cell); }
  return [k, { n, rot }];
}));
/** 한 묶음: 다 나오면 다시 섞는다. 쉬움에는 까다로운 모양(양말 · 책)이 없다 */
const BAG: Record<MiniLevel, string> = { easy: 'aabbccddefgjk', normal: 'abbcddefghijk', hard: 'abcdefgghhiijk' };
const by = <T>(lv: MiniLevel, a: T, b: T, c: T) => (lv === 'easy' ? a : lv === 'hard' ? c : b);
const memo = new Map<string, string[]>();
/** i 번째 상자. 모두에게 같다 */
export function parcelAt(seed: number, lv: MiniLevel, i: number): string {
  const len = BAG[lv].length; const k = Math.floor(i / len); const key = `${seed}:${lv}:${k}`;
  let bag = memo.get(key);
  if (!bag) { if (memo.size > 400) memo.clear(); bag = picker((seed + Math.imul(k + 1, 0x9e3779b1)) >>> 0).shuffle([...BAG[lv]]); memo.set(key, bag); }
  return bag[i % len];
}
/** ⭐ 특급: 이 상자가 실린 줄을 보내면 반품이 둘 더 */
export const isExpress = (i: number) => i % 8 === 5;
/** 반품 줄에서 비어 있는 칸 */
export const gapOf = (seed: number, id: number) => picker((seed ^ Math.imul(id + 1, 0x85ebca6b)) >>> 0).int(0, PW - 1);

export const duelHearts = (_lv: MiniLevel) => 2;
/** 반품이 날아온 뒤 이만큼은 막을 틈이 있다 */
export const warnMs = (lv: MiniLevel) => by(lv, 5_000, 3_500, 2_500);
/** 한 칸 내려오는 시간: 갈수록 빨라진다 */
export function fallMs(lv: MiniLevel, t: number): number {
  const [a, b] = by(lv, [1_000, 560], [780, 300], [560, 190]); const k = Math.min(1, Math.max(0, t / 100_000));
  return Math.round(a + (b - a) * k);
}
/** 대목: n 번째 저절로 오는 반품의 때 (모두에게 똑같이). 점점 잦아진다 */
export function rushAt(n: number): number { let t = RUSH_MS; for (let i = 0; i < n; i++) t += Math.max(1_600, 5_000 - i * 400); return t; }
/** 막판 대목은 한 번에 두 줄, 더 버티면 세 줄씩 */
export const rushRows = (n: number) => (n >= 18 ? 3 : n >= 12 ? 2 : 1);
/** 보낸 줄 수 → 반품 */
const POWER = [0, 1, 2, 4, 6];
/** 이어서 보내면 더: 셋째부터 +1, 다섯째부터 +2 */
export const comboPlus = (c: number) => (c >= 5 ? 2 : c >= 3 ? 1 : 0);

export interface Pend { n: number; at: number; id: number }
/** 판 하나. 모두 글자와 숫자라서 그대로 저장할 수 있다 */
export interface ParcelRun {
  t: number;
  /** PW×PROWS 글자: . 빈칸 · a~k 상자(대문자는 특급 별) · # 반품 */
  grid: string;
  /** 칸마다 옆 칸과 한 상자로 붙어 있나 (1 위 2 오른쪽 4 아래 8 왼쪽, 16진수 한 글자) */
  link: string;
  /** 지금 내려오는 상자: 몇 번째 · 돌린 수 · 자리. on 이 false 면 아직 안 나왔다 */
  i: number;
  on: boolean;
  r: number;
  x: number;
  y: number;
  /** 다음에 한 칸 내려오는 때 · 굳는 때(0 떠 있음) · 바닥에서 움직인 수 · 새 상자가 나오는 때 */
  fall: number;
  lock: number;
  nudge: number;
  wait: number;
  q: Pend[];
  /** 응원으로 받은 막이 */
  guard: number;
  combo: number;
  hp: number;
  /** 보낸 줄 · 보낸 반품 */
  rows: number;
  sent: number;
  /** 문을 닫은 때 */
  out: number | null;
  /** 다음에 볼 반품 번호 · 다음 대목 */
  got: number;
  rush: number;
}
export type ParcelEvent =
  | { type: 'land'; cells: Cell[]; k: string }
  | { type: 'ship'; ys: number[]; before: string; link: string; send: number; block: number; combo: number; star: boolean; empty: boolean }
  | { type: 'rise'; n: number }
  | { type: 'rush' }
  | { type: 'tidy'; before: string; link: string }
  | { type: 'out' };

const EMPTY_ROW = '.'.repeat(PW);
const ZERO_ROW = '0'.repeat(PW);
export const startParcel = (lv: MiniLevel): ParcelRun => ({
  t: 0, grid: EMPTY_ROW.repeat(PROWS), link: ZERO_ROW.repeat(PROWS), i: 0, on: false, r: 0, x: 0, y: 0, fall: 0, lock: 0, nudge: 0, wait: 0, q: [], guard: 0, combo: 0, hp: duelHearts(lv), rows: 0, sent: 0, out: null, got: 0, rush: 0,
});
/** Firebase 는 빈 목록 · null 을 지운다 */
export const fixParcel = (r: Partial<ParcelRun>): ParcelRun => ({ ...startParcel('normal'), ...r, q: Object.values(r.q ?? {}), out: r.out ?? null });

const rowOf = (s: string, y: number) => s.slice(y * PW, (y + 1) * PW);
const rowsOf = (s: string) => Array.from({ length: PROWS }, (_, y) => rowOf(s, y));
export const cellsOf = (k: string, r: number, x: number, y: number): Cell[] => SHAPE[k].rot[r & 3].map(([a, b]) => [a + x, b + y]);
export function fits(grid: string, k: string, r: number, x: number, y: number): boolean {
  for (const [a, b] of SHAPE[k].rot[r & 3]) { const cx = a + x; const cy = b + y; if (cx < 0 || cx >= PW || cy >= PROWS || cy < 0 || grid[cy * PW + cx] !== '.') return false; }
  return true;
}
/** 똑바로 떨어뜨리면 멈추는 줄 */
export function dropY(grid: string, k: string, r: number, x: number, y: number): number { let v = y; while (fits(grid, k, r, x, v + 1)) v++; return v; }
/** 세로줄 여덟의 높이. 남에게는 이것만 보인다 */
export function heights(grid: string): number[] {
  return Array.from({ length: PW }, (_, x) => { for (let y = 0; y < PROWS; y++) if (grid[y * PW + x] !== '.') return PROWS - y; return 0; });
}
export const skyOf = (grid: string) => heights(grid).map((h) => h.toString(36)).join('');
export const skyHeights = (sky: string | undefined) => Array.from({ length: PW }, (_, x) => { const v = parseInt(sky?.[x] ?? '0', 36); return Number.isFinite(v) ? Math.min(PROWS, v) : 0; });
export const skyOk = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-g]{8}$/.test(v);
export const skyTop = (sky: string | undefined) => Math.max(0, ...skyHeights(sky));
/** 높이만 가지고 판을 다시 만든다 (다른 폰으로 들어왔거나, 대리가 하던 판을 이어받을 때). 꽉 찬 줄에는 빈칸을 하나씩 */
export function rebuild(run: ParcelRun, sky: string | undefined, seed: number): ParcelRun {
  const h = skyHeights(sky).map((v) => Math.min(PH - 2, v)); let grid = '';
  for (let y = 0; y < PROWS; y++) { let row = h.map((v) => (PROWS - y <= v ? '#' : '.')).join(''); if (!row.includes('.')) { const g = gapOf(seed, 900 + y); row = `${row.slice(0, g)}.${row.slice(g + 1)}`; } grid += row; }
  return { ...run, grid, link: ZERO_ROW.repeat(PROWS), on: false, lock: 0, q: [], combo: 0 };
}

// ── 움직이기 (모두 run 을 바로 고친다) ──
const live = (run: ParcelRun) => run.on && run.out === null;
/** 바닥에서 움직이면 굳는 시간을 조금 더 준다 (열 번까지) */
const touch = (run: ParcelRun) => { if (run.lock && run.nudge < 10) { run.nudge++; run.lock = run.t + LOCK_MS; } };
export function shove(run: ParcelRun, k: string, dx: number): boolean {
  if (!live(run) || !fits(run.grid, k, run.r, run.x + dx, run.y)) return false;
  run.x += dx; touch(run); return true;
}
const KICK: Cell[] = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1], [0, -2]];
export function spin(run: ParcelRun, k: string, dir = 1): boolean {
  if (!live(run)) return false; const r = (run.r + dir + 4) & 3;
  for (const [a, b] of KICK) if (fits(run.grid, k, r, run.x + a, run.y + b)) { run.r = r; run.x += a; run.y += b; touch(run); return true; }
  return false;
}
/** 쿵! 바로 떨어뜨려서 굳힌다 */
export function slam(run: ParcelRun, seed: number, lv: MiniLevel): ParcelEvent[] {
  const k = parcelAt(seed, lv, run.i); if (!live(run)) return [];
  run.y = dropY(run.grid, k, run.r, run.x, run.y); return settle(run, seed, lv);
}

// ── 반품 받기 ──
/** 반품(또는 응원 n<0)이 나에게 왔다 */
export function receive(run: ParcelRun, s: Pend): void {
  if (run.out !== null) return;
  if (s.n < 0) { if (run.q.length) cancel(run, 1); else run.guard = Math.min(2, run.guard + 1); return; }
  let n = s.n; const g = Math.min(run.guard, n); run.guard -= g; n -= g;
  n = Math.min(n, QUEUE_MAX - waiting(run)); if (n > 0) run.q.push({ ...s, n });
}
export const waiting = (run: ParcelRun) => run.q.reduce((s, v) => s + v.n, 0);
/** 줄 서 있는 반품을 앞에서부터 n 개 돌려보낸다. 지운 만큼 돌려준다 */
function cancel(run: ParcelRun, n: number): number {
  let left = n;
  while (left > 0 && run.q.length) { const f = run.q[0]; const k = Math.min(f.n, left); left -= k; if (k === f.n) run.q.shift(); else run.q[0] = { ...f, n: f.n - k }; }
  return n - left;
}
/** 때가 된 반품이 바닥에서 올라온다 */
function rise(run: ParcelRun, seed: number, lv: MiniLevel, out: ParcelEvent[]): void {
  let room = RISE_MAX; let up = 0; let grid = run.grid; let link = run.link; let spill = false;
  while (room > 0 && run.q.length && run.t >= run.q[0].at + (run.q[0].id >= RUSH_ID ? 0 : warnMs(lv))) {
    const f = run.q[0]; const g = gapOf(seed, f.id); cancel(run, 1); room--; up++;
    if (rowOf(grid, 0) !== EMPTY_ROW) spill = true;
    grid = grid.slice(PW) + '#'.repeat(g) + '.' + '#'.repeat(PW - 1 - g); link = link.slice(PW) + ZERO_ROW;
  }
  if (!up) return;
  run.grid = grid; run.link = link; out.push({ type: 'rise', n: up });
  if (spill) overflow(run, out);
}
export const RUSH_ID = 100_000;

/** 넘쳤다: 하트가 남았으면 위쪽을 치우고 이어 한다 */
function overflow(run: ParcelRun, out: ParcelEvent[]): void {
  run.on = false; run.lock = 0; run.combo = 0; run.hp--;
  if (run.hp <= 0) { run.hp = 0; run.out = Math.max(1, Math.round(run.t)); out.push({ type: 'out' }); return; }
  out.push({ type: 'tidy', before: run.grid, link: run.link });
  const keep = 3; const gone = (PROWS - keep) * PW;
  run.grid = '.'.repeat(gone) + run.grid.slice(gone);
  // 잘린 상자는 위쪽 이음을 끊는다
  const L = [...run.link]; for (let i = 0; i < gone; i++) L[i] = '0'; for (let x = 0; x < PW; x++) L[gone + x] = (parseInt(L[gone + x], 16) & ~1).toString(16); run.link = L.join('');
  run.q = []; run.wait = run.t + TIDY_MS;
}
/** 지금 자리에 굳힌다 → 줄 보내기 → 반품 올라오기 */
function settle(run: ParcelRun, seed: number, lv: MiniLevel): ParcelEvent[] {
  const out: ParcelEvent[] = []; const k = parcelAt(seed, lv, run.i); const cells = cellsOf(k, run.r, run.x, run.y);
  const G = [...run.grid]; const L = [...run.link]; const has = new Set(cells.map(([x, y]) => y * PW + x));
  cells.forEach(([x, y], n) => { const at = y * PW + x; G[at] = n === 0 && isExpress(run.i) ? k.toUpperCase() : k; L[at] = ((has.has(at - PW) ? 1 : 0) | (x < PW - 1 && has.has(at + 1) ? 2 : 0) | (has.has(at + PW) ? 4 : 0) | (x > 0 && has.has(at - 1) ? 8 : 0)).toString(16); });
  run.grid = G.join(''); run.link = L.join(''); run.on = false; run.lock = 0; run.i++; run.wait = run.t + 60;
  out.push({ type: 'land', cells, k });
  const rows = rowsOf(run.grid); const ys = rows.flatMap((r, y) => (r.includes('.') ? [] : [y]));
  if (ys.length) {
    const star = ys.some((y) => /[A-K]/.test(rows[y])); const before = run.grid; const wasLink = run.link;
    const links = rowsOf(run.link).map((r, y) => [...r].map((c) => { let v = parseInt(c, 16); if (ys.includes(y - 1)) v &= ~1; if (ys.includes(y + 1)) v &= ~4; return v.toString(16); }).join(''));
    run.grid = EMPTY_ROW.repeat(ys.length) + rows.filter((_, y) => !ys.includes(y)).join(''); run.link = ZERO_ROW.repeat(ys.length) + links.filter((_, y) => !ys.includes(y)).join('');
    run.combo++; run.rows += ys.length; const empty = !/[^.]/.test(run.grid);
    const power = POWER[Math.min(4, ys.length)] + comboPlus(run.combo) + (star ? 2 : 0) + (empty ? 3 : 0);
    const block = cancel(run, power); const send = power - block; run.sent += send; run.wait = run.t + SHIP_MS;
    out.push({ type: 'ship', ys, before, link: wasLink, send, block, combo: run.combo, star, empty });
  } else { run.combo = 0; rise(run, seed, lv, out); }
  return out;
}
/** 새 상자를 꺼낸다. 놓을 데가 없으면 넘친 것 */
function spawn(run: ParcelRun, seed: number, lv: MiniLevel, out: ParcelEvent[]): void {
  const k = parcelAt(seed, lv, run.i); const s = SHAPE[k]; const low = Math.max(...s.rot[0].map(([, y]) => y)); const x = Math.floor((PW - s.n) / 2); const hi = Math.min(...s.rot[0].map(([, y]) => y));
  for (let y = PTOP - low; y >= -hi; y--) if (fits(run.grid, k, 0, x, y)) { run.on = true; run.r = 0; run.x = x; run.y = y; run.nudge = 0; run.lock = 0; run.fall = run.t + fallMs(lv, run.t); return; }
  overflow(run, out);
}
const rushes = (run: ParcelRun, out: ParcelEvent[]) => { while (run.t >= rushAt(run.rush)) { receive(run, { n: rushRows(run.rush), at: run.t, id: RUSH_ID + run.rush }); run.rush++; out.push({ type: 'rush' }); } };

/** 시각 to 까지 진행한다 (16ms 씩). soft = 빨리 내리는 중 */
export function stepParcel(run: ParcelRun, seed: number, lv: MiniLevel, to: number, soft = false): ParcelEvent[] {
  const out: ParcelEvent[] = [];
  while (run.out === null && run.t < to) {
    run.t = Math.min(to, run.t + 16); rushes(run, out);
    if (!run.on) { if (run.t >= run.wait) spawn(run, seed, lv, out); continue; }
    const k = parcelAt(seed, lv, run.i);
    if (fits(run.grid, k, run.r, run.x, run.y + 1)) {
      run.lock = 0; if (soft) run.fall = Math.min(run.fall, run.t + 42);
      if (run.t >= run.fall) { run.y++; run.fall = run.t + (soft ? 42 : fallMs(lv, run.t)); }
    } else if (!run.lock) run.lock = run.t + LOCK_MS;
    else if (run.t >= run.lock) out.push(...settle(run, seed, lv));
  }
  return out;
}
/** 화면이 잠깐 멈췄던 폰: 지난 시간만큼 시계만 옮긴다 (대목과 반품은 빠지지 않는다) */
export function skipTo(run: ParcelRun, to: number): void {
  const d = to - run.t; if (d <= 0) return;
  run.t = to; run.fall += d; run.wait += d; if (run.lock) run.lock += d;
}

// ═══ NPC ═══ 심판이 상자를 하나씩 놓는다. 자기 판과 지금 상자만 본다 (사람도 보는 것)
/** 상자 하나에 걸리는 시간 (사람이 끌고 돌리는 빠르기에 맞췄다) */
export const botMs = (n: NpcLevel, p: Pick) => Math.round({ easy: 2_900, normal: 2_250, hard: 1_750 }[n] * p.num(0.75, 1.25));
/** 놓을 자리 고르기: 구멍 · 높이 · 울퉁불퉁함. 서툴수록 점수가 흔들린다 */
export function botPick(run: ParcelRun, k: string, n: NpcLevel, p: Pick): { r: number; x: number } | null {
  const noise = { easy: 8, normal: 4.5, hard: 2 }[n]; let best: { r: number; x: number } | null = null; let top = -Infinity;
  const seen = new Set<string>();
  for (let r = 0; r < 4; r++) {
    const at = cellsOf(k, r, 0, 0).map(String).sort().join(' '); if (seen.has(at)) continue; seen.add(at);
    // 처음 자리에서 옆으로 갈 수 있는 데까지만
    for (const dir of [-1, 1]) for (let x = run.x + (dir > 0 ? 0 : -1); x > -4 && x < PW; x += dir) {
      if (!fits(run.grid, k, r, x, run.y)) break;
      const y = dropY(run.grid, k, r, x, run.y); const G = [...run.grid]; for (const [a, b] of cellsOf(k, r, x, y)) G[b * PW + a] = k;
      const rows = rowsOf(G.join('')); const keep = rows.filter((q) => q.includes('.')); const done = PROWS - keep.length; const g = EMPTY_ROW.repeat(done) + keep.join('');
      const h = heights(g); let holes = 0; for (let c = 0; c < PW; c++) for (let v = PROWS - h[c]; v < PROWS; v++) if (g[v * PW + c] === '.') holes++;
      let bump = 0; for (let c = 1; c < PW; c++) bump += Math.abs(h[c] - h[c - 1]);
      const s = done * done * 1.6 + done * 2 - holes * 5.5 - bump * 0.75 - h.reduce((a, b) => a + b, 0) * 0.55 - Math.max(0, Math.max(...h) - 9) * 3 + p.num(-noise, noise);
      if (s > top) { top = s; best = { r, x }; }
    }
  }
  return best;
}
/** NPC 가 시각 t 에 상자 하나를 놓는다 */
export function botPlace(run: ParcelRun, seed: number, lv: MiniLevel, n: NpcLevel, t: number, p: Pick): ParcelEvent[] {
  const out: ParcelEvent[] = []; if (run.out !== null) return out;
  run.t = Math.max(run.t, t); rushes(run, out); spawn(run, seed, lv, out); if (!run.on) return out;
  const k = parcelAt(seed, lv, run.i); const to = botPick(run, k, n, p);
  if (to) { run.r = to.r; run.x = to.x; }
  run.y = dropY(run.grid, k, run.r, run.x, run.y); out.push(...settle(run, seed, lv));
  return out;
}
