// 쿵쾅 탱크의 땅: 네모 칸마다 「땅 높이」와 「그 위에 쌓인 블록 높이」가 하나씩 (반 칸이 1).
// 포탄이 터지면 블록이 무너지고 땅이 파인다. 두어 번 파인 곳은 물이 고여서 탱크가 빠진다.
// 처음 땅은 판 번호로 모든 폰이 스스로 만들고, 방에는 달라진 칸만 적는다 (pack). 물의 높이는 모든 전장이 같다.
import { rngNext } from '../rng';

/** 물의 높이 · 이 높이까지 파이면 물이 고인다 · 평평한 땅 · 탱크가 오를 수 있는 턱 */
export const SEA = 0.9; export const WET = 1; export const FLAT = 4; export const CLIMB = 3;
/** 칸의 됨됨이. ROCK 은 안 파이는 바위, 블록은 색만 다르다. FENCE 는 안 부서지는 울타리 */
export const SOIL = 0; export const ROCK = 1; export const WOOD = 2; export const BRICK = 3; export const TOY = 4; export const STONE = 5; export const FENCE = 9;

export interface Land { n: number; g: Uint8Array; b: Uint8Array }
export interface Spot { x: number; y: number }
export interface Base extends Land { m: Uint8Array; spots: Spot[] }
export interface Way { id: string; name: string; emoji: string; text: string; /** 떨어지는 세기 */ grav: number; wind: number }
export const WAYS: Way[] = [
  { id: 'sand', name: '모래 놀이터', emoji: '🏖️', text: '모래 언덕과 장난감 블록 성', grav: 1, wind: 1 },
  { id: 'town', name: '블록 마을', emoji: '🏘️', text: '집에 숨고, 다리를 부숴요', grav: 1, wind: 0.8 },
  { id: 'snow', name: '눈 온 장독대', emoji: '⛄', text: '눈 참호와 얼음 연못', grav: 1, wind: 1.4 },
  { id: 'moon', name: '달나라 채석장', emoji: '🌙', text: '포탄이 둥실둥실 멀리 날아가요', grav: 0.55, wind: 0 },
];
export const wayOf = (id: string): Way => WAYS.find((w) => w.id === id) ?? WAYS[0];
export const sizeOf = (players: number): number => (players <= 3 ? 28 : players <= 5 ? 32 : 36);

/** 시드 하나로 도는 제비 */
export function dice(seed: number): { num: () => number; int: (a: number, b: number) => number; chance: (p: number) => boolean } {
  let s = seed >>> 0; const num = () => { const r = rngNext(s); s = r.state; return r.value; }; return { num, int: (a, b) => a + Math.floor(num() * (b - a + 1)), chance: (p) => num() < p };
}
const PADS = 8;
function draw(way: string, n: number, seed: number): Base {
  const d = dice(seed); const N = n * n; const g = new Uint8Array(N).fill(FLAT); const b = new Uint8Array(N); const m = new Uint8Array(N); const half = n / 2;
  // 어느 쪽에서 시작해도 같게: 반 바퀴 돌린 자리에도 똑같이 놓는다
  const put = (x: number, y: number, f: (i: number) => void) => { if (x < 1 || y < 1 || x > n - 2 || y > n - 2) return; const i = y * n + x; f(i); if (i !== N - 1 - i) f(N - 1 - i); };
  const block = (x: number, y: number, h: number, k: number) => put(x, y, (i) => { b[i] = h; m[i] = k; }); const level = (x: number, y: number, h: number) => put(x, y, (i) => { g[i] = h; });
  const mound = (cx: number, cy: number, r: number, h: number) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const q = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r; if (q < 1) put(x, y, (i) => { const v = FLAT + Math.round(h * (1 - q * q)); g[i] = h > 0 ? Math.max(g[i], v) : Math.min(g[i], v); }); } };
  const wall = (x: number, y: number, len: number, dx: number, dy: number, h: number, k: number) => { for (let i = 0; i < len; i++) block(x + dx * i, y + dy * i, h, k); };
  const rnd = (e = 4) => [d.int(e, n - 1 - e), d.int(e, Math.floor(half))];
  if (way === 'sand') {
    for (let i = 0; i < n / 7; i++) { const [x, y] = rnd(5); mound(x, y, d.int(3, 5), d.int(2, 3)); }
    // 가운데 모래성: 네 귀퉁이 탑과 뚫린 벽
    const c = Math.floor(half) - 3; for (let i = 0; i <= 6; i++) { if (i !== 3) block(c + i, c, 4, TOY); if (i !== 3) block(c, c + i, 4, TOY); } block(c, c, 6, BRICK); block(c + 6, c, 6, BRICK);
    for (let i = 0; i < n / 3; i++) { const [x, y] = rnd(); const k = d.chance(0.5) ? TOY : WOOD; const h = d.chance(0.35) ? 2 : 4; const along = d.chance(0.5); wall(x, y, d.int(2, 4), along ? 1 : 0, along ? 0 : 1, h, k); if (d.chance(0.45)) block(x + (along ? 0 : 1), y + (along ? 1 : 0), h, k); }
  } else if (way === 'town') {
    // 가운데를 가르는 개울과 다리 셋
    const mid = Math.floor(half); const wob = d.int(1, 2); const at = (x: number) => mid + Math.round(Math.sin((x / n) * Math.PI * 2) * wob * 1.4);
    for (let x = 1; x < n - 1; x++) { const y = at(x); const bridge = Math.abs(x - half + 0.5) < 2 || Math.abs(x - n * 0.2) < 2; for (let k = -1; k <= 1; k++) if (!bridge) level(x, y + k, 0); }
    const houses = Math.round(n / 5); for (let i = 0, t = 0; i < houses && t < 80; t++) { const w = d.int(4, 6); const h = d.int(4, 5); const x0 = d.int(3, n - 4 - w); const y0 = d.int(2, Math.max(2, mid - 3 - h)); let ok = true; for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (b[(y0 + y) * n + x0 + x]) ok = false; if (!ok) continue; i++;
      const k = d.chance(0.5) ? BRICK : TOY; const door = d.int(1, w - 3); const back = d.int(1, h - 2); for (let x = 0; x < w; x++) { if (x !== door && x !== door + 1) block(x0 + x, y0 + h - 1, 5, k); block(x0 + x, y0, x % 2 ? 2 : 5, k); } for (let y = 1; y < h - 1; y++) { block(x0, y0 + y, 5, k); if (y !== back && y !== back + 1) block(x0 + w - 1, y0 + y, 5, k); } }
    for (let i = 0; i < n / 4; i++) { const [x, y] = rnd(); if (g[y * n + x] === FLAT) block(x, y, d.chance(0.5) ? 2 : 3, WOOD); }
  } else if (way === 'snow') {
    // 구불구불한 참호와 그 둑, 가운데 얼음 연못과 징검 바위
    for (let j = 0; j < 3; j++) { let x = 3; let y = Math.round(n * (0.2 + j * 0.13)) + d.int(-1, 1); while (x < n - 4) { level(x, y, 3); level(x, y + 1, 3); if (g[(y - 1) * n + x] === FLAT && x % 7 > 1) level(x, y - 1, 6); x++; if (d.chance(0.3)) y += d.chance(0.5) ? 1 : -1; y = Math.max(3, Math.min(Math.floor(half) - 1, y)); } }
    mound(half - 0.5, half - 0.5, n * 0.13, -5); put(Math.floor(half), Math.floor(half), (i) => { g[i] = FLAT; m[i] = ROCK; }); put(Math.floor(half) - 1, Math.floor(half), (i) => { g[i] = FLAT; m[i] = ROCK; });
    for (let i = 0; i < n / 2.6; i++) { const [x, y] = rnd(); const k = d.chance(0.4) ? STONE : TOY; block(x, y, k === STONE ? 3 : 4, k); if (d.chance(0.6)) block(x + 1, y, 3, k); if (d.chance(0.4)) block(x, y + 1, 4, k); }
  } else {
    // 큰 웅덩이(달 구덩이)와 바위 기둥
    for (let i = 0; i < n / 6; i++) { const [x, y] = rnd(5); const r = d.int(3, 4); mound(x, y, r + 1.4, 1); mound(x, y, r, -2); for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) if (p * p + q * q < r * r) put(x + p, y + q, (c) => { if (g[c] > FLAT - 2 && p * p + q * q < (r - 1) ** 2) g[c] = FLAT - 2; }); }
    for (let i = 0; i < n / 2; i++) { const [x, y] = rnd(); const h = d.int(4, 6); block(x, y, h, STONE); if (d.chance(0.65)) block(x + 1, y, d.int(2, 4), STONE); if (d.chance(0.35)) block(x, y + 1, h, STONE); }
  }
  // 울타리와 출발 자리 (출발 자리는 안 파이는 바위라서 늘 설 곳이 있다)
  for (let i = 0; i < n; i++) for (const c of [i, (n - 1) * n + i, i * n, i * n + n - 1]) { g[c] = FLAT; b[c] = 1; m[c] = FENCE; }
  const spots: Spot[] = []; const turn = d.num() * 0.5; const R = n * 0.36;
  for (let i = 0; i < PADS / 2; i++) { const a = ((i + turn) / PADS) * Math.PI * 2; const sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); const x = Math.round(half - 0.5 + Math.cos(a) * R * Math.min(1.16, sq)); const y = Math.round(half - 0.5 + Math.sin(a) * R * Math.min(1.16, sq)); spots.push({ x: x + 0.5, y: y + 0.5 }, { x: n - x - 0.5, y: n - y - 0.5 }); }
  for (const s of spots) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const cx = Math.floor(s.x) + x; const cy = Math.floor(s.y) + y; if (cx < 1 || cy < 1 || cx > n - 2 || cy > n - 2) continue; const i = cy * n + cx; const r = x * x + y * y; if (r <= 5) { b[i] = 0; if (m[i] !== FENCE) m[i] = SOIL; g[i] = r <= 2 ? FLAT : Math.max(3, Math.min(5, g[i])); if (r <= 2) m[i] = ROCK; } }
  return { n, g, b, m, spots };
}
/** 탱크가 다닐 수 있는 옆 칸인가 */
export const passable = (w: Land, from: number, to: number): boolean => w.b[to] === 0 && w.g[to] > WET && w.g[to] - w.g[from] <= CLIMB;
/** 자리 c 에서 몇 걸음인가 (못 가면 −1). 거꾸로 재므로 「그 칸에서 c 로 갈 수 있나」다 */
export function flowTo(w: Land, c: number): Int16Array {
  const n = w.n; const d = new Int16Array(n * n).fill(-1); d[c] = 0; const q = [c];
  for (let h = 0; h < q.length; h++) { const i = q[h]; const x = i % n; const y = (i - x) / n; for (const [p, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + p; const Y = y + r; if (X < 1 || Y < 1 || X > n - 2 || Y > n - 2) continue; const j = Y * n + X; if (d[j] < 0 && w.b[j] === 0 && w.g[j] > WET && w.g[i] - w.g[j] <= CLIMB) { d[j] = d[i] + 1; q.push(j); } } }
  return d;
}
/** 대장과 싸우는 마당 (raid.ts): 같은 전장의 가운데를 둥글게 비우고, 그 둘레에 숨을 벽을 놓는다. 가운데는 안 파인다 */
export const YARD_R = 8;
function yard(v: Base, seed: number): Base {
  const n = v.n; const c = n / 2; const d = dice(seed ^ 0x5a17); const w: Base = { n, g: v.g.slice(), b: v.b.slice(), m: v.m.slice(), spots: v.spots }; const near = (x: number, y: number, r: number) => v.spots.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < r * r);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const q = Math.sqrt((x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2); const i = y * n + x; if (q < YARD_R) { w.g[i] = FLAT; w.b[i] = 0; w.m[i] = ROCK; } else if (q < YARD_R + 1.5 && w.g[i] <= WET) { w.g[i] = FLAT; w.m[i] = SOIL; } }
  // 숨을 벽: 둘레에 일곱 도막. 저마다 세 칸, 어른 탱크보다 높다
  const k = 7; const turn = d.num() * Math.PI * 2; for (let i = 0; i < k; i++) { const a = turn + ((i + (d.num() - 0.5) * 0.4) / k) * Math.PI * 2; const r = YARD_R + 1.6 + d.num() * 1.8; for (const o of [-1, 0, 1]) { const x = Math.floor(c + Math.cos(a) * r - Math.sin(a) * o); const y = Math.floor(c + Math.sin(a) * r + Math.cos(a) * o); if (x < 2 || y < 2 || x > n - 3 || y > n - 3 || near(x + 0.5, y + 0.5, 2.2)) continue; const j = y * n + x; w.g[j] = FLAT; w.b[j] = 5; w.m[j] = i % 2 ? BRICK : STONE; } } return w;
}
const made = new Map<string, Base>();
/** 이 판의 처음 땅. 모든 출발 자리가 서로 이어질 때까지 다시 그린다 */
export function baseOf(way: string, n: number, seed: number, open = false): Base {
  const key = `${way}:${n}:${seed}:${open ? 1 : 0}`; let v = made.get(key); if (v) return v; const w = wayOf(way).id;
  for (let k = 0; k < 40; k++) { v = draw(w, n, (seed + k * 7919) >>> 0); if (open) v = yard(v, seed + k); const f = flowTo(v, cellOf(v, v.spots[0].x, v.spots[0].y)); const all = v.spots.every((s) => f[cellOf(v!, s.x, s.y)] >= 0); if (all) break; }
  if (made.size > 6) made.clear(); made.set(key, v!); return v!;
}

export const cellOf = (w: Land, x: number, y: number): number => Math.max(0, Math.min(w.n - 1, Math.floor(y))) * w.n + Math.max(0, Math.min(w.n - 1, Math.floor(x)));
/** 이 칸 땅의 높이 · 블록까지 친 높이 (판 밖은 물) */
export const groundAt = (w: Land, x: number, y: number): number => (x < 0 || y < 0 || x >= w.n || y >= w.n ? 0 : w.g[cellOf(w, x, y)] / 2);
export function topAt(w: Land, x: number, y: number): number { if (x < 0 || y < 0 || x >= w.n || y >= w.n) return 0; const i = cellOf(w, x, y); return (w.g[i] + w.b[i]) / 2; }
export const copyLand = (w: Land): Land => ({ n: w.n, g: w.g.slice(), b: w.b.slice() });

/** 터진 자리를 판다. r 넓이 · deep 땅을 파는 깊이 · hard 블록을 허무는 높이. 달라진 칸 수를 돌려준다 */
export function dig(w: Land, m: Uint8Array, x: number, y: number, z: number, r: number, deep: number, hard: number): number {
  let n = 0; for (let cy = Math.max(1, Math.floor(y - r)); cy <= Math.min(w.n - 2, Math.floor(y + r)); cy++) for (let cx = Math.max(1, Math.floor(x - r)); cx <= Math.min(w.n - 2, Math.floor(x + r)); cx++) {
    const dx = cx + 0.5 - x; const dy = cy + 0.5 - y; const q = 1 - (dx * dx + dy * dy) / (r * r); if (q <= 0) continue; const i = cy * w.n + cx; const k = Math.sqrt(q); if (m[i] === FENCE) continue;
    const top = (w.g[i] + w.b[i]) / 2; if (z - r > top || z + r < w.g[i] / 2 - 1) continue;
    if (w.b[i] > 0) { const c = Math.min(w.b[i], Math.round(hard * k * 2)); if (c > 0) { w.b[i] -= c; n++; } continue; }
    if (m[i] === ROCK || z > w.g[i] / 2 + r * 0.8) continue; const c = Math.min(w.g[i], Math.round(deep * k * 2)); if (c > 0) { w.g[i] -= c; n++; }
  } return n;
}
/** 뚝딱 벽: 바라보는 쪽 앞에 세 칸. 세울 칸들 */
export function wallCells(w: Land, x: number, y: number, yaw: number): number[] {
  const c = Math.cos(yaw); const s = Math.sin(yaw); const out: number[] = []; for (const k of [-1.2, -0.6, 0, 0.6, 1.2]) { const i = cellOf(w, x + c * 2.1 - s * k, y + s * 2.1 + c * k); if (!out.includes(i)) out.push(i); }
  const X = Math.floor(x); const Y = Math.floor(y); return out.filter((i) => { const cx = i % w.n; const cy = (i - cx) / w.n; return cx > 0 && cy > 0 && cx < w.n - 1 && cy < w.n - 1 && w.b[i] === 0 && w.g[i] > WET && (Math.abs(cx - X) > 1 || Math.abs(cy - Y) > 1 || (Math.abs(cx + 0.5 - x) > 1.15 || Math.abs(cy + 0.5 - y) > 1.15)); });
}

// ── 방에 적는 글자: 처음과 달라진 칸만 ──
const ABC = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const NUM = Object.fromEntries([...ABC].map((c, i) => [c, i])) as Record<string, number>;
/** 이어진 칸은 자리를 한 번만 적는다: 「.」 자리 두 글자 · 값 · 값 … 많이 바뀌면 통째로 (「=」 값마다 한 글자) */
export function packLand(w: Land, base: Base): string {
  let s = ''; let was = -9; const N = w.g.length; for (let i = 0; i < N; i++) if (w.g[i] !== base.g[i] || w.b[i] !== base.b[i]) { if (i !== was + 1) s += '.' + ABC[i >> 6] + ABC[i & 63]; s += ABC[w.g[i] * 8 + w.b[i]]; was = i; }
  if (s.length <= N) return s; s = '='; for (let i = 0; i < N; i++) s += ABC[w.g[i] * 8 + w.b[i]]; return s;
}
export function unpackLand(s: string, base: Base): Land {
  const w = copyLand(base); const set = (i: number, c: string) => { const v = NUM[c]; if (i < w.g.length && v >= 0) { w.g[i] = v >> 3; w.b[i] = v & 7; } };
  if (s[0] === '=') { for (let i = 1; i < s.length; i++) set(i - 1, s[i]); return w; } let at = 0; for (let k = 0; k < s.length; k++) { if (s[k] === '.') { at = NUM[s[k + 1]] * 64 + NUM[s[k + 2]]; k += 2; } else set(at++, s[k]); } return w;
}
/** 두 점 사이가 땅과 블록에 막히지 않나 */
export function clear(w: Land, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax; const dy = by - ay; const L = Math.sqrt(dx * dx + dy * dy); const n = Math.ceil(L / 0.25); for (let i = 1; i < n; i++) { const k = i / n; if (topAt(w, ax + dx * k, ay + dy * k) > az + (bz - az) * k) return false; } return true;
}
