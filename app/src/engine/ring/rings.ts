// 으라차차 링의 링 열. 모두 하늘에 떠 있고 바닥 높이는 0 이다. 가운데가 (0, 0).
// 뒤의 다섯은 링이 스스로 무언가를 한다 (오빠 요청 2026-12-29 「화려한 것들도」). 언제 어디서 하는지는 판 번호와 때로 정해져서 모든 폰이 똑같이 안다.
// 세 가지를 지킨다: 1.5초 전에 바닥에 미리 보인다 · 판 끝으로 갈수록 많아지지 않는다 · 한 번에 하나둘뿐이다.
export type RingId = 'sand' | 'rope' | 'ice' | 'disc' | 'donut' | 'lava' | 'storm' | 'whale' | 'half' | 'temple';
export interface RingKind { id: RingId; name: string; emoji: string; text: string; /** 링이 스스로 무언가를 한다 */ wild?: boolean }
export const RINGS: RingKind[] = [
  { id: 'sand', name: '모래 씨름판', emoji: '🏖️', text: '둥글고 평평한 기본 링' },
  { id: 'rope', name: '고무줄 링', emoji: '🥅', text: '줄에 닿으면 튕겨요. 아주 세게 맞으면 넘어가요' },
  { id: 'ice', name: '꽁꽁 빙판', emoji: '🧊', text: '미끄러워서 멈추기 어려워요' },
  { id: 'disc', name: '빙글 레코드', emoji: '💿', text: '바닥이 이쪽저쪽으로 돌아요' },
  { id: 'donut', name: '왕도넛', emoji: '🍩', text: '가운데에도 구멍이 있어요' },
  { id: 'lava', name: '부글부글 화산', emoji: '🌋', text: '불덩이가 떨어져요. 빨간 동그라미를 피해요', wild: true },
  { id: 'storm', name: '번개 구름', emoji: '⛈️', text: '바람이 밀고, 가끔 번개가 떨어져요', wild: true },
  { id: 'whale', name: '하늘 고래 등', emoji: '🐋', text: '가운데서 물을 뿜으면 하늘로 솟아요', wild: true },
  { id: 'half', name: '불 반 얼음 반', emoji: '🌗', text: '왼쪽은 미끄럽고 오른쪽은 뜨거운 김이 솟아요', wild: true },
  { id: 'temple', name: '흔들흔들 신전', emoji: '🏛️', text: '바깥 바닥이 떨어졌다가 다시 돌아와요', wild: true },
];
export const ringKind = (id: string): RingKind => RINGS.find((r) => r.id === id) ?? RINGS[0];
export interface Ring { id: RingId; /** 지금 바깥 크기 (신전은 줄었다 늘었다 한다) · 가운데 구멍 */ R: number; r0: number; /** 고무줄이 없는 귀퉁이 */ gap: number; /** 다 있을 때 크기 · 판마다 다른 번호 · 몇 명 */ R1: number; seed: number; n: number }
export function ringOf(id: string, players: number, seed = 1): Ring { const g = shapeOf(id, players); return { ...g, R1: g.R, seed, n: players }; }
function shapeOf(id: string, players: number): Pick<Ring, 'id' | 'R' | 'r0' | 'gap'> {
  const n = Math.max(2, Math.min(8, players)); const k = ringKind(id).id; if (k === 'rope') return { id: k, R: 3.9 + 0.36 * n, r0: 0, gap: 1.5 }; if (k === 'donut') return { id: k, R: 4.9 + 0.42 * n, r0: 1.45 + 0.07 * n, gap: 0 };
  return { id: k, R: (k === 'ice' ? 4.6 : k === 'disc' ? 4.5 : k === 'temple' ? 5.3 : k === 'lava' || k === 'storm' ? 4.7 : k === 'sand' ? 4.3 : 4.6) + 0.42 * n, r0: 0, gap: 0 };
}
/** 가장 가까운 끝까지 얼마나 남았나 (밖이면 −) 와 그 끝이 있는 쪽 */
export function edgeOf(g: Ring, x: number, y: number): { d: number; nx: number; ny: number } {
  if (g.id === 'rope') { const dx = g.R - Math.abs(x); const dy = g.R - Math.abs(y); return dx < dy ? { d: dx, nx: Math.sign(x) || 1, ny: 0 } : { d: dy, nx: 0, ny: Math.sign(y) || 1 }; }
  const p = Math.sqrt(x * x + y * y); const ux = p > 1e-6 ? x / p : 1; const uy = p > 1e-6 ? y / p : 0; const out = g.R - p; if (g.r0 && p - g.r0 < out) return { d: p - g.r0, nx: -ux, ny: -uy }; return { d: out, nx: ux, ny: uy };
}
export const inside = (g: Ring, x: number, y: number): boolean => edgeOf(g, x, y).d > 0;
/** 바닥이 도는 빠르기 (라디안 / 초) 와 지금까지 돈 각도 (그림용) */
const TURN = 26_000; const SPIN = 0.5;
export const spinOf = (g: Ring, T: number): number => (g.id === 'disc' && T > 0 ? SPIN * Math.sin((T / TURN) * Math.PI * 2) : 0);
export const turned = (g: Ring, T: number): number => (g.id === 'disc' && T > 0 ? ((SPIN * TURN) / 1000 / (Math.PI * 2)) * (1 - Math.cos((T / TURN) * Math.PI * 2)) : 0);
/** 나오는 자리 i / n */
export function spotOf(g: Ring, i: number, n: number, turn = 0): { x: number; y: number } { const a = ((i + 0.5) / Math.max(1, n)) * Math.PI * 2 + turn; const r = g.r0 ? (g.R + g.r0) / 2 : g.R * 0.62; return { x: Math.round(Math.cos(a) * r * 100) / 100, y: Math.round(Math.sin(a) * r * 100) / 100 }; }
/** a 에서 b 로 곧장 가면 가운데 구멍에 빠지나 */
export function holeOn(g: Ring, ax: number, ay: number, bx: number, by: number): boolean { if (!g.r0) return false; const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)); const x = ax + dx * t; const y = ay + dy * t; return x * x + y * y < (g.r0 + 0.35) ** 2; }

// ── 링이 스스로 하는 일 ──
/** 때와 번호를 섞은 0 ~ 1. 폰마다 셈이 조금 다른 sin 같은 것은 안 쓴다 */
export function chanceOf(seed: number, i: number): number { let h = Math.imul((seed ^ (i * 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }
/** 미리 보이는 때 */
export const WARN = 1_500;
export interface Danger { /** 터지는 때 */ t: number; x: number; y: number; r: number; k: 'lava' | 'bolt' | 'spout' | 'steam'; i: number }
const PLAN: Partial<Record<RingId, { k: Danger['k']; first: number; every: number; r: number }>> = { lava: { k: 'lava', first: 9_000, every: 8_000, r: 1.35 }, storm: { k: 'bolt', first: 10_000, every: 8_500, r: 1.25 }, whale: { k: 'spout', first: 8_000, every: 11_000, r: 1.65 }, half: { k: 'steam', first: 6_500, every: 5_000, r: 1.1 } };
/** 김이 솟는 구멍 셋 (불 반 얼음 반의 오른쪽) */
export const ventOf = (g: Ring, i: number): { x: number; y: number } => { const a = (i - 1) * 0.95; return { x: Math.cos(a) * g.R1 * 0.56, y: Math.sin(a) * g.R1 * 0.56 }; };
/** [from, to) 사이에 터지는 것들 */
export function dangers(g: Ring, from: number, to: number): Danger[] {
  const p = PLAN[g.id]; if (!p || to <= p.first) return []; const out: Danger[] = [];
  for (let k = Math.max(0, Math.ceil((from - p.first) / p.every - 0.2)); p.first + k * p.every < to; k++) { const t0 = p.first + k * p.every; const many = p.k === 'lava' ? (g.n > 4 ? 3 : 2) : p.k === 'bolt' && g.n > 4 ? 2 : 1;
    for (let i = 0; i < many; i++) { const t = t0 + i * 350; if (t < from || t >= to) continue; const q = k * 7 + i; if (p.k === 'spout') { out.push({ t, x: 0, y: 0, r: p.r, k: p.k, i: q }); continue; } if (p.k === 'steam') { out.push({ t, ...ventOf(g, Math.floor(chanceOf(g.seed, k) * 3)), r: p.r, k: p.k, i: q }); continue; } const a = (chanceOf(g.seed, q * 2) + i / many) * Math.PI * 2; const r = Math.sqrt(chanceOf(g.seed, q * 2 + 1)) * (g.R1 - 1.5); out.push({ t, x: Math.cos(a) * r, y: Math.sin(a) * r, r: p.r, k: p.k, i: q }); } }
  return out;
}
/** 바람 (번개 구름): 9초마다 쪽이 바뀌고, 바뀔 때는 잠깐 잔잔하다. 1초에 몇 칸 */
const GUST = 9_000;
export function windOf(g: Ring, T: number): { x: number; y: number } { if (g.id !== 'storm' || T < 4_000) return { x: 0, y: 0 }; const k = Math.floor(T / GUST); const q = (T % GUST) / GUST; const v = 1.15 * Math.min(1, Math.max(0, Math.min(q, 1 - q) * 5 - 0.3)); const a = chanceOf(g.seed, 900 + k) * Math.PI * 2; return { x: Math.cos(a) * v, y: Math.sin(a) * v }; }
/** 신전의 바깥 바닥: 26초마다 3초 흔들리다가 떨어지고, 10초 뒤에 돌아온다 */
const TIDE = 26_000; const SHAKE = 3_000; const BACK = 13_000; const FIRST = 11_000; const INNER = 0.72;
export function sizeAt(g: Ring, T: number): number { if (g.id !== 'temple' || T < FIRST) return g.R1; const q = (T - FIRST) % TIDE; return q >= SHAKE && q < BACK ? g.R1 * INNER : g.R1; }
export const innerOf = (g: Ring): number => (g.id === 'temple' ? g.R1 * INNER : g.R1);
/** 그림용: 흔들리는 만큼 0 ~ 1 · 떨어진 지 (ms, 아니면 −1) · 곧 돌아옴 0 ~ 1 */
export function tideOf(g: Ring, T: number): { shake: number; gone: number; back: number } { if (g.id !== 'temple' || T < FIRST) return { shake: 0, gone: -1, back: 0 }; const q = (T - FIRST) % TIDE; return { shake: q < SHAKE ? 0.25 + (0.75 * q) / SHAKE : 0, gone: q >= SHAKE && q < BACK ? q - SHAKE : -1, back: q >= BACK - 1_200 && q < BACK ? (q - BACK + 1_200) / 1_200 : 0 }; }
/** 그 자리가 미끄러운가 */
export const slick = (g: Ring, x: number): boolean => g.id === 'ice' || (g.id === 'half' && x < 0);
