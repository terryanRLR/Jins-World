// 딱딱한 것들의 물리 (새총 와르르): 네모 · 세모 · 둥근 것이 부딪히고 쌓이고 무너진다. 화면도 게임 규칙도 모른다.
// 정해진 박자(DT)로만 돌린다. 겹친 곳마다 밀어내는 힘을 여러 번 나눠 셈하는 흔한 방법(순차 충격량)이다. x 오른쪽 · y 위쪽.
export const DT = 1 / 120;
const ROUNDS = 12;
const SLOP = 0.06;
const PUSH = 0.16;

export interface Body {
  id: number;
  /** 모서리 (가운데 기준, 시계 반대 방향). 둥근 것은 비어 있고 r 을 쓴다 */
  pts: number[][]; r: number;
  x: number; y: number; a: number; vx: number; vy: number; w: number;
  /** 무게와 돌림 무게의 거꾸로. 0 이면 안 움직인다 */
  im: number; ii: number;
  rub: number; bounce: number;
  /** 날아가는 것: 세상이 잠들어 있어도 움직인다 */
  shot: boolean;
  /** 이번 박자에 받은 충격 (빠르기가 바뀐 만큼) */
  hit: number;
  // 셈해 둔 것
  V: number[][]; N: number[][]; box: [number, number, number, number]; cos: number; sin: number;
}
interface Spot { key: number; x: number; y: number; sep: number; pn: number; pt: number; mn: number; mt: number; bias: number }
interface Touch { a: Body; b: Body; nx: number; ny: number; rub: number; spots: Spot[] }
export interface World { list: Body[]; g: number; next: number; zz: boolean; calm: number; touch: Map<number, Touch> }

export const newWorld = (g: number): World => ({ list: [], g, next: 1, zz: true, calm: 0, touch: new Map() });
type Look = { x: number; y: number; a?: number; heavy?: number; rub?: number; bounce?: number; shot?: boolean };
function put(w: World, o: Look, pts: number[][], r: number, mass: number, spin: number): Body {
  const b: Body = { id: w.next++, pts, r, x: o.x, y: o.y, a: o.a ?? 0, vx: 0, vy: 0, w: 0, im: mass > 0 ? 1 / mass : 0, ii: spin > 0 ? 1 / spin : 0, rub: o.rub ?? 0.55, bounce: o.bounce ?? 0.05, shot: !!o.shot, hit: 0, V: [], N: [], box: [0, 0, 0, 0], cos: 1, sin: 0 };
  place(b); w.list.push(b); return b;
}
/** heavy = 넓이 25칸의 무게. 0 이면 안 움직이는 것 */
export function addPoly(w: World, pts: number[][], o: Look): Body {
  let area = 0; let spin = 0; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i]; const [bx, by] = pts[(i + 1) % pts.length]; const c = ax * by - ay * bx; area += c / 2; spin += (c / 12) * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by); }
  const d = (o.heavy ?? 1) / 25; return put(w, o, pts, 0, area * d, spin * d);
}
export const addBox = (w: World, wide: number, high: number, o: Look): Body => addPoly(w, [[-wide / 2, -high / 2], [wide / 2, -high / 2], [wide / 2, high / 2], [-wide / 2, high / 2]], o);
export function addBall(w: World, r: number, o: Look): Body { const m = ((o.heavy ?? 1) / 25) * Math.PI * r * r; return put(w, o, [], r, m, (m * r * r) / 2); }
export function drop(w: World, b: Body): void { w.list = w.list.filter((x) => x !== b); for (const [k, t] of w.touch) if (t.a === b || t.b === b) w.touch.delete(k); wake(w); }
export const wake = (w: World): void => { w.zz = false; w.calm = 0; };

function place(b: Body): void {
  b.cos = Math.cos(b.a); b.sin = Math.sin(b.a); if (b.r) { b.box = [b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r]; return; }
  b.V = b.pts.map(([x, y]) => [b.x + x * b.cos - y * b.sin, b.y + x * b.sin + y * b.cos]); let [l, d, r, u] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of b.V) { l = Math.min(l, x); r = Math.max(r, x); d = Math.min(d, y); u = Math.max(u, y); } b.box = [l, d, r, u];
  b.N = b.V.map(([x, y], i) => { const q = b.V[(i + 1) % b.V.length]; const ex = q[0] - x; const ey = q[1] - y; const m = Math.hypot(ex, ey) || 1; return [ey / m, -ex / m]; });
}
/** a 의 면들 가운데 b 가 가장 덜 파고든 면 */
function deepest(a: Body, b: Body): [number, number] {
  let best = -Infinity; let at = 0; a.N.forEach(([nx, ny], i) => { const [px, py] = a.V[i]; let low = Infinity; for (const [x, y] of b.V) low = Math.min(low, (x - px) * nx + (y - py) * ny); if (low > best) { best = low; at = i; } }); return [best, at];
}
type Hit = { nx: number; ny: number; at: { key: number; x: number; y: number; sep: number }[] };
function polys(a: Body, b: Body): Hit | null {
  const [sa, ia] = deepest(a, b); if (sa > 0) return null; const [sb, ib] = deepest(b, a); if (sb > 0) return null;
  const turn = sb > sa + 0.02; const [R, I, i] = turn ? [b, a, ib] : [a, b, ia]; const [nx, ny] = R.N[i]; let j = 0; let low = Infinity; I.N.forEach((n, k) => { const d = n[0] * nx + n[1] * ny; if (d < low) { low = d; j = k; } });
  const P = R.V[i]; const Q = R.V[(i + 1) % R.V.length]; let one = { p: I.V[j], key: j * 2 }; let two = { p: I.V[(j + 1) % I.V.length], key: j * 2 + 1 };
  // 닿은 면을 기준 면의 양 끝에서 자른다
  for (const [cx, cy, sign] of [[P[0], P[1], -1], [Q[0], Q[1], 1]]) {
    const tx = -ny * sign; const ty = nx * sign; const d1 = (one.p[0] - cx) * tx + (one.p[1] - cy) * ty; const d2 = (two.p[0] - cx) * tx + (two.p[1] - cy) * ty; if (d1 > 0 && d2 > 0) return null;
    if (d1 > 0 || d2 > 0) { const k = d1 / (d1 - d2); const cut = { p: [one.p[0] + (two.p[0] - one.p[0]) * k, one.p[1] + (two.p[1] - one.p[1]) * k], key: 100 + sign + (d1 > 0 ? 10 : 20) }; if (d1 > 0) one = cut; else two = cut; }
  }
  const at = [one, two].flatMap(({ p, key }) => { const sep = (p[0] - P[0]) * nx + (p[1] - P[1]) * ny; return sep <= 0 ? [{ key: key + i * 1000 + (turn ? 100_000 : 0), x: p[0] - (nx * sep) / 2, y: p[1] - (ny * sep) / 2, sep }] : []; }); if (!at.length) return null;
  return turn ? { nx: -nx, ny: -ny, at } : { nx, ny, at };
}
/** 다각형 a 와 둥근 b */
function polyBall(a: Body, b: Body): Hit | null {
  let best = -Infinity; let i = 0; a.N.forEach(([nx, ny], k) => { const d = (b.x - a.V[k][0]) * nx + (b.y - a.V[k][1]) * ny; if (d > best) { best = d; i = k; } }); if (best > b.r) return null;
  const P = a.V[i]; const Q = a.V[(i + 1) % a.V.length]; let [nx, ny] = a.N[i]; let sep = best - b.r; const ex = Q[0] - P[0]; const ey = Q[1] - P[1]; const u = ((b.x - P[0]) * ex + (b.y - P[1]) * ey) / (ex * ex + ey * ey);
  if (best > 0 && (u < 0 || u > 1)) { const c = u < 0 ? P : Q; const dx = b.x - c[0]; const dy = b.y - c[1]; const d = Math.hypot(dx, dy); if (d > b.r) return null; if (d > 1e-9) { nx = dx / d; ny = dy / d; } sep = d - b.r; }
  return { nx, ny, at: [{ key: 1, x: b.x - nx * b.r, y: b.y - ny * b.r, sep }] };
}
function balls(a: Body, b: Body): Hit | null { const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy); if (d > a.r + b.r) return null; const nx = d > 1e-9 ? dx / d : 0; const ny = d > 1e-9 ? dy / d : 1; return { nx, ny, at: [{ key: 1, x: a.x + nx * a.r, y: a.y + ny * a.r, sep: d - a.r - b.r }] }; }
function meet(a: Body, b: Body): Hit | null {
  if (!a.r && !b.r) return polys(a, b); if (a.r && b.r) return balls(a, b); if (!a.r) return polyBall(a, b); const h = polyBall(b, a); return h && { ...h, nx: -h.nx, ny: -h.ny };
}

/** 한 박자. 처음 닿은 짝 가운데 세게 부딪힌 것을 돌려준다 (소리 · 불똥) */
export function step(w: World): { a: Body; b: Body; x: number; y: number; v: number }[] {
  const { list } = w; const old = w.touch; const now = new Map<number, Touch>(); const out: { a: Body; b: Body; x: number; y: number; v: number }[] = [];
  const pairs: [Body, Body, Hit][] = []; for (const b of list) b.hit = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]; const b = list[j]; if ((!a.im && !b.im) || (w.zz && !a.shot && !b.shot)) continue; const p = a.box; const q = b.box; if (p[0] > q[2] || q[0] > p[2] || p[1] > q[3] || q[1] > p[3]) continue;
    const h = meet(a, b); if (h) pairs.push([a, b, h]);
  }
  // 날아온 것이 닿으면 모두 깨어난다 (다음 박자부터 서로 받친다)
  if (w.zz && pairs.some(([a, b]) => a.im && b.im)) { wake(w); return step(w); }
  const im = (b: Body) => (w.zz && !b.shot ? 0 : b.im); const ii = (b: Body) => (w.zz && !b.shot ? 0 : b.ii);
  for (const b of list) if (im(b)) { b.vy -= w.g * DT; b.w *= 0.9985; }
  for (const [a, b, h] of pairs) {
    const key = a.id * 100_000 + b.id; const was = old.get(key); const t: Touch = { a, b, nx: h.nx, ny: h.ny, rub: Math.sqrt(a.rub * b.rub), spots: [] }; now.set(key, t); const { nx, ny } = h; let fast = 0;
    for (const s of h.at) {
      const p = was?.spots.find((o) => o.key === s.key); const rax = s.x - a.x; const ray = s.y - a.y; const rbx = s.x - b.x; const rby = s.y - b.y; const ran = rax * ny - ray * nx; const rbn = rbx * ny - rby * nx; const rat = rax * nx + ray * ny; const rbt = rbx * nx + rby * ny;
      const vn = (b.vx - b.w * rby - a.vx + a.w * ray) * nx + (b.vy + b.w * rbx - a.vy - a.w * rax) * ny; fast = Math.max(fast, -vn);
      const e = was ? 0 : Math.max(a.bounce, b.bounce);
      t.spots.push({ ...s, pn: p?.pn ?? 0, pt: p?.pt ?? 0, mn: 1 / (im(a) + im(b) + ii(a) * ran * ran + ii(b) * rbn * rbn), mt: 1 / (im(a) + im(b) + ii(a) * rat * rat + ii(b) * rbt * rbt), bias: Math.max((PUSH / DT) * Math.max(0, -s.sep - SLOP), vn < -6 ? -vn * e : 0) });
    }
    if (!was && fast > 4) out.push({ a, b, x: h.at[0].x, y: h.at[0].y, v: fast });
  }
  const kick = (t: Touch, s: Spot, px: number, py: number) => { const { a, b } = t; const A = im(a); const B = im(b); a.vx -= px * A; a.vy -= py * A; a.w -= ii(a) * ((s.x - a.x) * py - (s.y - a.y) * px); b.vx += px * B; b.vy += py * B; b.w += ii(b) * ((s.x - b.x) * py - (s.y - b.y) * px); };
  for (const t of now.values()) for (const s of t.spots) kick(t, s, t.nx * s.pn - t.ny * s.pt, t.ny * s.pn + t.nx * s.pt);
  for (let k = 0; k < ROUNDS; k++) for (const t of now.values()) for (const s of t.spots) {
    const { a, b, nx, ny } = t; let dx = b.vx - b.w * (s.y - b.y) - a.vx + a.w * (s.y - a.y); let dy = b.vy + b.w * (s.x - b.x) - a.vy - a.w * (s.x - a.x);
    const p = Math.max(0, s.pn + s.mn * (s.bias - (dx * nx + dy * ny))); const d = p - s.pn; s.pn = p; kick(t, s, nx * d, ny * d);
    dx = b.vx - b.w * (s.y - b.y) - a.vx + a.w * (s.y - a.y); dy = b.vy + b.w * (s.x - b.x) - a.vy - a.w * (s.x - a.x); const lim = t.rub * s.pn; const q = Math.max(-lim, Math.min(lim, s.pt - s.mt * (dy * nx - dx * ny))); const f = q - s.pt; s.pt = q; kick(t, s, -ny * f, nx * f);
  }
  for (const t of now.values()) { const p = t.spots.reduce((s, o) => s + o.pn, 0); t.a.hit = Math.max(t.a.hit, p * im(t.a)); t.b.hit = Math.max(t.b.hit, p * im(t.b)); }
  let quiet = true;
  for (const b of list) { if (!im(b)) continue; b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.w * DT; place(b); if (!b.shot && (b.vx * b.vx + b.vy * b.vy > 0.6 || b.w * b.w > 0.02)) quiet = false; }
  w.touch = now; if (!w.zz) { w.calm = quiet ? w.calm + DT : 0; if (w.calm > 0.5) { w.zz = true; for (const b of list) if (!b.shot) { b.vx = 0; b.vy = 0; b.w = 0; } } }
  return out;
}
