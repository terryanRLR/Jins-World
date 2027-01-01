// 🧱 통통 벽돌 (벽돌 깨기): 60초 동안 공을 튕겨서 벽돌을 깬다. 깨진 벽돌에서 아이템이 떨어진다.
// 판 모양 · 벽돌마다 든 아이템은 시드로 정해져서 모두 같다. 판은 늘 100×130, 8ms 씩 잘라 셈한다 (느린 폰도 똑같다).
// 공을 다 놓쳐도 끝나지 않는다: 잠깐 쉬고 새 공이 나온다 (아이 · 어르신도 끝까지).
import type { MiniLevel } from '../miniMath';
import { picker } from './pick';
import { PLAIN, type Span } from './span';

export const BR_W = 100;
export const BR_H = 130;
export const BR_MS = 60_000;
export const BR_COLS = 10;
export const BRICK_W = BR_W / BR_COLS;
export const BRICK_H = 5.4;
export const BR_TOP = 13;
export const BAR_Y = 118;
export const BAR_H = 3.4;
export const BALL_R = 1.9;
const DT = 8;

export type Item = 'long' | 'pierce' | 'multi' | 'slow' | 'big';
export const ITEMS: Item[] = ['long', 'pierce', 'multi', 'slow', 'big'];
/** 공 셋은 두 배로 자주 */
const BAG: Item[] = [...ITEMS, 'multi'];
/** 이만큼 벽돌을 못 깨면 하늘에서 아이템이 하나 떨어진다 · 이만큼만 남으면 나머지는 저절로 깨진다 */
const GIFT_MS = 4_500;
const TAIL = 2;
export const ITEM_INFO: Record<Item, { name: string; ms: number }> = {
  long: { name: '막대 길게', ms: 12_000 }, pierce: { name: '관통', ms: 7_000 }, multi: { name: '공 셋', ms: 0 }, slow: { name: '천천히', ms: 9_000 }, big: { name: '큰 공', ms: 10_000 },
};
export interface Brick {
  c: number;
  r: number;
  /** 남은 횟수. 9 = 안 깨지는 쇠벽돌 */
  hp: number;
  /** 색 번호 */
  k: number;
  item?: Item;
}
export const STEEL = 9;
const PLAN: Record<MiniLevel, { bar: number; speed: number; grow: number; items: number; tough: number; wait: number }> = {
  easy: { bar: 32, speed: 78, grow: 6, items: 0.3, tough: 0, wait: 500 },
  normal: { bar: 25, speed: 102, grow: 8, items: 0.26, tough: 0.12, wait: 900 },
  hard: { bar: 19, speed: 124, grow: 9, items: 0.22, tough: 0.26, wait: 1_300 },
};
export const bricksPlan = (lv: MiniLevel) => PLAN[lv];

/** 판 모양들 (우리가 그린 것). 1 = 벽돌, 2 = 단단한 벽돌, 3 = 쇠벽돌(어려움에서만). 열 칸씩, 아홉 줄까지. 더하려면 한 줄 (깰 수 있는지는 시험이 찾아본다) */
export const SHAPES: string[][] = [
  ['..11..11..', '.11111111.', '1111111111', '1111111111', '.11111111.', '..111111..', '...1111...', '....11....'], // 하트
  ['1.1.1.1.1.', '.1.1.1.1.1', '1.1.1.1.1.', '.1.1.1.1.1', '1.1.1.1.1.', '.1.1.1.1.1'], // 바둑판
  ['1.........', '111.......', '11111.....', '1111111...', '111111111.', '3333..3333'], // 계단
  ['..111111..', '.1......1.', '1..2..2..1', '1........1', '1.1....1.1', '1..1111..1', '.1......1.', '..111111..'], // 웃는 얼굴
  ['1111111111', '..........', '2222222222', '..........', '1111111111', '3..3..3..3'], // 줄무늬
  ['....11....', '...1221...', '..122221..', '.12222221.', '..122221..', '...1221...', '....11....'], // 다이아몬드
  ['11..11..11', '11..11..11', '..11..11..', '..11..11..', '11..11..11', '11..11..11'], // 큰 바둑판
  ['.1......1.', '111....111', '.1..11..1.', '...1111...', '..111111..', '..1.11.1..', '1...11...1'], // 로켓과 별
  ['11......11', '111.22.111', '1111221111', '.11122111.', '..112211..', '.11122111.', '111....111'], // 나비
  ['..1111...1', '.111111.11', '1121111111', '1111111111', '.111111.11', '..1111...1'], // 물고기
  ['...1111...', '.11111111.', '1111111111', '1.11..11.1', '....22....', '....22....', '.2..22....', '.2222.....'], // 우산
  ['....11....', '..111111..', '.11111111.', '2222222222', '.1.1111.1.', '.1.1111.1.', '.11111111.', '.111..111.'], // 집
  ['....11....', '...1111...', '..111111..', '...1111...', '..111111..', '.11111111.', '1111111111', '....22....', '....22....'], // 겨울나무
  ['1...11...1', '11..11..11', '1111111111', '1211221121', '1111111111', '.3.3..3.3.'], // 왕관
  ['11......11', '111....111', '1111111111', '1121111211', '1111221111', '.11111111.', '..111111..'], // 고양이
  ['....1.....', '....11....', '....111...', '..1.1111..', '.11.11111.', '....1.....', '2222222222', '.22222222.', '3..3..3..3'], // 돛단배
  ['..11..11..', '.111..111.', '.11122111.', '...2222...', '.11122111.', '.111..111.', '..11..11..'], // 꽃
  ['...1111..1', '.1111...11', '1111.....1', '111.......', '111.......', '1111......', '.11111..1.', '...11111..'], // 초승달과 별
  ['11..11..11', '.11..11..1', '..11..11..', '1..11..11.', '11..11..11', '.11..11..1'], // 물결
  ['1111111111', '.11.11.11.', '.11.11.11.', '.11.11.11.', '.22.22.22.', '1111111111', '3...33...3'], // 기둥
  ['2222222222', '.11111111.', '..111111..', '...1111...', '....11....', '...1..1...', '..1.11.1..', '.1.1111.1.', '2222222222'], // 모래시계
  ['..111111..', '.11211211.', '1111111111', '1211111121', '...1111...', '...1111...', '..111111..'], // 버섯
  ['..11..11..', '...1221...', '1111221111', '1111221111', '.11122111.', '.11122111.', '.11122111.'], // 선물 상자
  ['..111111..', '.111..111.', '111....111', '11..22..11', '11..22..11', '111....111', '.111..111.', '..111111..'], // 고리
];

const orderOf = (seed: number) => picker(seed).shuffle(SHAPES.map((_, i) => i));
/** 그 시드에서 먼저 나오는 판 모양의 번호. 60초에 이만큼은 만난다. 요즘 나온 모양을 피할 때 본다 */
export const bricksPicks = (seed: number): number[] => orderOf(seed).slice(0, 3);
export function bricksStage(seed: number, lv: MiniLevel, n: number): Brick[] {
  const p = picker(seed + n * 7919);
  const order = orderOf(seed);
  const rows = SHAPES[order[n % SHAPES.length]]; const flip = p.chance(0.5); const { items, tough } = PLAN[lv];
  const out: Brick[] = [];
  rows.forEach((line, r) => [...line].forEach((ch, c0) => {
    if (ch === '.') return;
    const c = flip ? BR_COLS - 1 - c0 : c0;
    if (ch === '3') { if (lv === 'hard') out.push({ c, r, hp: STEEL, k: 0 }); return; }
    const hp = (ch === '2' && lv !== 'easy') || p.chance(tough) ? 2 : 1;
    out.push({ c, r, hp, k: r % 6, ...(p.chance(items) ? { item: p.of(BAG) } : {}) });
  }));
  return out;
}

export interface Ball { x: number; y: number; vx: number; vy: number }
export interface Drop { x: number; y: number; item: Item }
export interface BricksRun {
  t: number;
  stage: number;
  bricks: Brick[];
  balls: Ball[];
  drops: Drop[];
  /** 막대 가운데 */
  bar: number;
  /** 아이템이 끝나는 때 */
  until: Partial<Record<Item, number>>;
  score: number;
  /** 막대에 닿기 전까지 이어서 깬 수 */
  combo: number;
  lost: number;
  /** 새 공이 나오는 때 (공이 있으면 0) */
  serve: number;
  hits: number;
  /** 마지막으로 벽돌을 깬 때 · 하늘에서 떨어뜨린 아이템 수 */
  last: number;
  gifts: number;
  /** 돌발 규칙 「공이 우르르」: 새 공이 셋씩 나온다 */
  many: boolean;
  /** 끝나는 때 · 목숨제인가 (갈수록 막대가 짧아지고 공이 더 빨라진다) */
  end: number;
  life: boolean;
}
export type BricksEvent = { type: 'brick' | 'chip' | 'steel' | 'bar' | 'wall' | 'lost' | 'item' | 'clear' | 'serve'; x: number; y: number; k?: number; item?: Item; n?: number };

export const barWidth = (run: BricksRun, lv: MiniLevel) => PLAN[lv].bar * (run.life ? Math.max(0.55, 1 - Math.max(run.stage * 0.05, run.t / 400_000)) : 1) * ((run.until.long ?? 0) > run.t ? 1.55 : 1);
export const ballR = (run: BricksRun) => BALL_R * ((run.until.big ?? 0) > run.t ? 1.75 : 1);
export const isOn = (run: BricksRun, i: Item) => (run.until[i] ?? 0) > run.t;
/** 긴 판에서는 끝없이 빨라지지 않게: 다섯 판 뒤부터는 빨라졌다가 한숨 돌리기를 되풀이한다. 목숨제는 끝까지 빨라진다 */
const heat = (run: BricksRun) => (run.life || run.end <= BR_MS || run.stage < 5 ? run.stage : 2 + ((run.stage - 5) % 5) + Math.floor((run.stage - 5) / 5) * 0.5);
const speedOf = (run: BricksRun, lv: MiniLevel) => Math.min(run.life ? 205 : 175, PLAN[lv].speed + heat(run) * PLAN[lv].grow + Math.min(16, run.hits * 0.25)) * (isOn(run, 'slow') ? 0.7 : 1);

export const startBricks = (seed: number, lv: MiniLevel, many = false, sp: Span = PLAIN): BricksRun => ({
  t: 0, stage: 0, bricks: bricksStage(seed, lv, 0), balls: [], drops: [], bar: BR_W / 2, until: {}, score: 0, combo: 0, lost: 0, serve: 700, hits: 0, last: 700, gifts: 0, many, end: sp.ms || BR_MS, life: sp.life,
});

/** 막대를 goal 로 옮기며 시각 to 까지 진행한다 */
export function stepBricks(run: BricksRun, seed: number, lv: MiniLevel, goal: number, to: number): BricksEvent[] {
  const out: BricksEvent[] = [];
  const end = Math.min(to, run.end);
  while (run.t + DT <= end) {
    run.t += DT;
    const w = barWidth(run, lv); const r = ballR(run); const s = DT / 1000;
    const move = 420 * s; run.bar += Math.max(-move, Math.min(move, goal - run.bar)); run.bar = Math.max(w / 2, Math.min(BR_W - w / 2, run.bar));
    if (run.serve && run.t >= run.serve) {
      run.serve = 0; const a = ((run.stage * 2 + run.lost) % 2 ? 1 : -1) * 0.38; const v = speedOf(run, lv);
      for (const b of run.many ? [a, a * 0.15, -a] : [a]) run.balls.push({ x: run.bar, y: BAR_Y - r - 0.5, vx: Math.sin(b) * v, vy: -Math.cos(b) * v }); out.push({ type: 'serve', x: run.bar, y: BAR_Y });
    }
    const v = speedOf(run, lv); const pierce = isOn(run, 'pierce');
    for (const b of run.balls) {
      const now = Math.hypot(b.vx, b.vy) || 1; b.vx *= v / now; b.vy *= v / now;
      b.x += b.vx * s; b.y += b.vy * s;
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); out.push({ type: 'wall', x: b.x, y: b.y }); } else if (b.x > BR_W - r) { b.x = BR_W - r; b.vx = -Math.abs(b.vx); out.push({ type: 'wall', x: b.x, y: b.y }); }
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); out.push({ type: 'wall', x: b.x, y: b.y }); }
      if (b.vy > 0 && b.y + r >= BAR_Y && b.y - r <= BAR_Y + BAR_H && Math.abs(b.x - run.bar) <= w / 2 + r * 0.8) {
        // 막대 끝에 맞을수록 옆으로 튄다. 너무 눕지는 않게
        const a = Math.max(-1, Math.min(1, (b.x - run.bar) / (w / 2))) * 1.08; b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v; b.y = BAR_Y - r; run.combo = 0; run.hits++;
        out.push({ type: 'bar', x: b.x, y: BAR_Y });
      }
      // 벽돌: 공이 닿은 것 중 가장 가까운 하나
      let hit: Brick | null = null; let best = Infinity; let hx = 0; let hy = 0;
      if (b.y - r < BR_TOP + 9 * BRICK_H) for (const q of run.bricks) {
        const x0 = q.c * BRICK_W + 0.3; const y0 = BR_TOP + q.r * BRICK_H + 0.3; const nx = Math.max(x0, Math.min(x0 + BRICK_W - 0.6, b.x)); const ny = Math.max(y0, Math.min(y0 + BRICK_H - 0.6, b.y));
        const d = (nx - b.x) ** 2 + (ny - b.y) ** 2; if (d < r * r && d < best) { best = d; hit = q; hx = nx; hy = ny; }
      }
      if (!hit) continue;
      const steel = hit.hp === STEEL;
      if (!pierce || steel) {
        const dx = b.x - hx; const dy = b.y - hy;
        if (dx === 0 && dy === 0) { b.vy = -b.vy; b.y += b.vy * s * 2; } // 안에 들어갔으면 온 쪽으로
        else if (Math.abs(dx) > Math.abs(dy)) { b.vx = Math.sign(dx) * Math.abs(b.vx); b.x = hx + Math.sign(dx) * r; } else { b.vy = Math.sign(dy) * Math.abs(b.vy); b.y = hy + Math.sign(dy) * r; }
        if (Math.abs(b.vy) < v * 0.2) b.vy = v * 0.24 * (b.vy < 0 ? -1 : 1); // 옆으로만 왔다 갔다 하지 않게
      }
      const cx = (hit.c + 0.5) * BRICK_W; const cy = BR_TOP + (hit.r + 0.5) * BRICK_H;
      if (steel) { out.push({ type: 'steel', x: hx, y: hy }); continue; }
      hit.hp = pierce ? 0 : hit.hp - 1;
      if (hit.hp > 0) { run.score += 5; out.push({ type: 'chip', x: cx, y: cy, k: hit.k }); continue; }
      run.last = run.t; run.combo++; const gain = 10 + 2 * Math.min(10, run.combo - 1); run.score += gain;
      run.bricks = run.bricks.filter((q) => q !== hit);
      out.push({ type: 'brick', x: cx, y: cy, k: hit.k, n: run.combo });
      if (hit.item) run.drops.push({ x: cx, y: cy, item: hit.item });
    }
    run.balls = run.balls.filter((b) => b.y < BR_H + 6);
    for (const d of run.drops) d.y += 34 * s;
    run.drops = run.drops.filter((d) => {
      if (d.y >= BAR_Y - 2 && d.y <= BAR_Y + BAR_H + 2 && Math.abs(d.x - run.bar) <= w / 2 + 4) {
        run.score += 15; out.push({ type: 'item', x: d.x, y: BAR_Y - 4, item: d.item });
        if (d.item === 'multi') { const from = run.balls.slice(0, 4); for (const b of from) for (const a of [-0.45, 0.45]) if (run.balls.length < 9) run.balls.push({ x: b.x, y: b.y, vx: b.vx * Math.cos(a) - b.vy * Math.sin(a), vy: b.vx * Math.sin(a) + b.vy * Math.cos(a) }); }
        else run.until[d.item] = Math.max(run.t, run.until[d.item] ?? 0) + ITEM_INFO[d.item].ms;
        return false;
      }
      return d.y < BR_H + 5;
    });
    if (run.t - run.last > GIFT_MS && run.balls.length > 0 && run.drops.length === 0) {
      const p = picker(seed + 555 + run.gifts * 13); run.gifts++; run.last = run.t; run.drops.push({ x: p.int(15, 85), y: BR_TOP, item: run.gifts % 2 ? 'multi' : p.of(['pierce', 'big'] as Item[]) });
    }
    const rest = run.bricks.filter((q) => q.hp !== STEEL);
    if (rest.length <= TAIL) {
      for (const q of rest) { run.score += 10; out.push({ type: 'brick', x: (q.c + 0.5) * BRICK_W, y: BR_TOP + (q.r + 0.5) * BRICK_H, k: q.k }); }
      run.stage++; run.score += 150; run.bricks = bricksStage(seed, lv, run.stage); run.drops = []; run.balls = []; run.serve = run.t + 900; run.last = run.serve; run.combo = 0;
      out.push({ type: 'clear', x: BR_W / 2, y: 50, n: run.stage });
    } else if (run.balls.length === 0 && !run.serve) { run.serve = run.t + PLAN[lv].wait; run.lost++; run.combo = 0; out.push({ type: 'lost', x: run.bar, y: BAR_Y }); }
  }
  return out;
}

/** 지난 시간 안에 나올 수 있는 점수 (넉넉히) */
export const bricksMax = (ms: number) => Math.round((ms / 1000) * 330);
