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
  /** 바람 발판: 밟으면 잠깐 빨라진다 (한 바퀴에서의 자리, 옆 자리) · 뜀틀: 길을 가로질러 놓여서 누구나 붕 뜬다 */
  pads: [number, number][];
  jumps: number[];
  /** 그림 (ui/kart/kartArt.ts 의 THEMES) · 고르는 곳에 나오는 한 줄 */
  look: 'dawn' | 'spring' | 'night' | 'snow';
  hint: string;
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
    boxes: [0.2, 0.52, 0.8], pads: [], jumps: [], look: 'dawn', hint: '짧고 쉬운 길',
  },
  {
    id: 'river', name: '벚꽃 둑길', half: 6, edge: 4.5,
    pts: [[0, 0], [45, 0], [90, 2], [122, 12], [130, 38], [112, 58], [82, 54], [50, 44], [20, 50], [-4, 74], [-32, 94], [-66, 96], [-88, 76], [-82, 48], [-62, 30], [-42, 14], [-20, 2]],
    boxes: [0.17, 0.47, 0.78], pads: [[0.07, 2.6], [0.4, -2.6], [0.56, 0], [0.87, 2.6]], jumps: [], look: 'spring', hint: '시원하게 뻗은 길, 바람 발판 넷',
  },
  {
    id: 'night', name: '달밤 야시장', half: 5.5, edge: 4,
    pts: [[0, 0], [30, 0], [59, -3], [82, -20], [108, -25], [128, -8], [126, 20], [102, 34], [81, 25], [59, 32], [54, 57], [69, 79], [55, 102], [27, 102], [12, 82], [15, 55], [3, 35], [-22, 34], [-37, 52], [-62, 55], [-79, 35], [-71, 10], [-44, 0]],
    boxes: [0.14, 0.43, 0.73], pads: [[0.345, 0], [0.93, 2.4]], jumps: [0.08, 0.6], look: 'night', hint: '꼬불꼬불한 길, 뜀틀 둘',
  },
  {
    id: 'snow', name: '눈꽃 마을', half: 5.5, edge: 4.5,
    pts: [[0, 0], [36, 0], [71, 0], [100, 12], [107, 41], [85, 60], [56, 54], [32, 41], [7, 48], [-2, 75], [19, 95], [49, 99], [71, 116], [65, 143], [34, 153], [-3, 146], [-36, 133], [-51, 105], [-48, 71], [-63, 44], [-65, 15], [-39, 0]],
    boxes: [0.11, 0.4, 0.59, 0.95], pads: [[0.04, -2.4], [0.26, 2.2], [0.45, -2]], jumps: [0.63, 0.78], look: 'snow', hint: '길고 하얀 길, 뜀틀 둘',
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

/** S0 에서 S 로 가는 사이에 한 바퀴의 at(0~1) 자리를 지났나 */
export function passed(t: Track, S0: number, S: number, at: number): boolean { const go = S - S0; if (go <= 0 || go > 5) return false; const r = onLap(t, at * t.len - S0); return r > 0 && r <= go; }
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
