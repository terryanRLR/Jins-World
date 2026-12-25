// 장보기 카트의 길: 점 몇 개를 부드럽게 이은 고리. 자리는 늘 「길을 따라 간 거리 s」와 「가운데에서 벗어난 거리 d」로 센다.
// 단위는 미터와 라디안. x 는 동쪽, y 는 북쪽, 각은 동쪽이 0 이고 왼쪽(시계 반대)으로 커진다. d 는 왼쪽이 +.

export interface TrackDef {
  id: string;
  name: string;
  /** 길의 반폭 · 길 밖 풀밭의 폭 (그 바깥은 울타리) */
  half: number;
  edge: number;
  /** 고리의 점. 첫 점이 출발선 */
  pts: [number, number][];
  /** 장바구니(아이템)가 놓인 곳: 한 바퀴에서의 자리 (0~1) */
  boxes: number[];
}
export interface Spot { x: number; y: number; a: number; /** 휜 정도 (1/반지름, 왼쪽으로 휘면 +) */ k: number }
export interface Track extends TrackDef { len: number; step: number; n: number; xs: number[]; ys: number[]; as: number[]; ks: number[] }

export const TAU = Math.PI * 2;
/** 각을 −π ~ π 로 */
export const wrapA = (a: number): number => a - TAU * Math.round(a / TAU);
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** 바꾸고 싶으면 여기만: 트랙 */
export const TRACKS: TrackDef[] = [
  {
    id: 'market', name: '새벽시장 한 바퀴', half: 5.5, edge: 4.5,
    pts: [[0, 0], [40, 0], [74, 2], [106, 18], [114, 50], [92, 74], [60, 68], [38, 78], [30, 108], [4, 124], [-28, 114], [-38, 84], [-24, 58], [-40, 38], [-68, 30], [-68, 2], [-34, -2]],
    boxes: [0.2, 0.52, 0.8],
  },
];

const STEP = 1.5;
/** 점들을 지나는 부드러운 곡선 (캣멀롬) 위의 점 */
function spline(p: [number, number][], i: number, t: number): [number, number] {
  const n = p.length; const g = (k: number) => p[(i + k + n) % n]; const [a, b, c, d] = [g(-1), g(0), g(1), g(2)];
  const f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
  return [f(0), f(1)];
}
export function buildTrack(def: TrackDef): Track {
  const fine: [number, number][] = [];
  for (let i = 0; i < def.pts.length; i++) for (let j = 0; j < 60; j++) fine.push(spline(def.pts, i, j / 60));
  // 모서리를 둥글린다: 울타리가 접히지 않게 가장 급한 굽이도 반지름 13미터쯤 (kart.test.ts 가 본다)
  for (let pass = 0; pass < 60; pass++) { const o = fine.map((q) => [...q] as [number, number]); const m = o.length; for (let i = 0; i < m; i++) for (const q of [0, 1] as const) fine[i][q] = (o[(i + m - 8) % m][q] + 2 * o[i][q] + o[(i + 8) % m][q]) / 4; }
  const sum = [0]; for (let i = 1; i <= fine.length; i++) { const p = fine[i - 1]; const q = fine[i % fine.length]; sum.push(sum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const len = sum[fine.length]; const n = Math.round(len / STEP); const step = len / n; const xs: number[] = []; const ys: number[] = [];
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * step; while (sum[j + 1] < s) j++; const t = (s - sum[j]) / (sum[j + 1] - sum[j]); const p = fine[j]; const q = fine[(j + 1) % fine.length];
    xs.push(p[0] + (q[0] - p[0]) * t); ys.push(p[1] + (q[1] - p[1]) * t);
  }
  const at = (i: number) => (i + n) % n;
  const as = xs.map((_, i) => Math.atan2(ys[at(i + 1)] - ys[at(i - 1)], xs[at(i + 1)] - xs[at(i - 1)]));
  const ks = as.map((_, i) => wrapA(as[at(i + 2)] - as[at(i - 2)]) / (4 * step));
  return { ...def, len, step, n, xs, ys, as, ks };
}
const made = new Map<string, Track>();
export function trackOf(id: string): Track {
  const def = TRACKS.find((t) => t.id === id) ?? TRACKS[0]; let t = made.get(def.id);
  if (!t) { t = buildTrack(def); made.set(def.id, t); }
  return t;
}

/** 거리 s 를 한 바퀴 안으로 */
export const onLap = (t: Track, s: number): number => ((s % t.len) + t.len) % t.len;
/** 길 가운데의 점 */
export function spotAt(t: Track, s: number): Spot {
  const q = onLap(t, s) / t.step; const i = Math.floor(q) % t.n; const f = q - Math.floor(q); const j = (i + 1) % t.n;
  return { x: t.xs[i] + (t.xs[j] - t.xs[i]) * f, y: t.ys[i] + (t.ys[j] - t.ys[i]) * f, a: t.as[i] + wrapA(t.as[j] - t.as[i]) * f, k: t.ks[i] + (t.ks[j] - t.ks[i]) * f };
}
/** 길을 따라 s, 가운데에서 d 만큼 벗어난 점 */
export function placeAt(t: Track, s: number, d: number): Spot { const p = spotAt(t, s); return { ...p, x: p.x - Math.sin(p.a) * d, y: p.y + Math.cos(p.a) * d }; }
/** 점 (x, y) 가 길의 어디인가. hint 는 조금 전의 s (가까운 곳만 찾아서 빠르고, 옆 길로 안 건너뛴다) */
export function findOn(t: Track, x: number, y: number, hint: number, span = 10): { s: number; d: number } {
  const from = Math.round(onLap(t, hint) / t.step); let best = 0; let far = Infinity;
  for (let j = -span; j <= span; j++) { const i = (from + j + t.n * 4) % t.n; const e = (x - t.xs[i]) ** 2 + (y - t.ys[i]) ** 2; if (e < far) { far = e; best = i; } }
  const a = t.as[best]; const dx = x - t.xs[best]; const dy = y - t.ys[best]; const along = dx * Math.cos(a) + dy * Math.sin(a);
  // 가까운 점의 접선으로 한 번 더 다듬는다
  const s = best * t.step + clamp(along, -t.step, t.step); const p = spotAt(t, s);
  return { s: onLap(t, s), d: (y - p.y) * Math.cos(p.a) - (x - p.x) * Math.sin(p.a) };
}
