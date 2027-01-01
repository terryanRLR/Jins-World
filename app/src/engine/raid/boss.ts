// 거대 대장 토벌의 대장 넷: 뼈대 · 갑옷 조각 · 움직임. 자리는 모두 「때」 하나로 셈해서, 어느 폰에서나 대장이 같은 자세로 서 있다.
// 앞이 +x, 왼쪽이 +y, 위가 +z. 그림(ui/raid/models.ts)은 여기 뼈에 덩어리를 붙이고, 포탄이 맞았는지는 여기 공(ball)들로 가린다.
import type { Act } from './acts';

export type BossId = 'robo' | 'drake' | 'octo' | 'fort';
export type M = number[];
const TAU = Math.PI * 2;
/** 옮기고 · z 로 돌리고 · y 로 들고(코가 위로) · x 로 기울이고 · 키우기 (ui/tank/gl.ts 의 place 와 같은 셈) */
export function mat(x: number, y: number, z: number, yaw = 0, up = 0, roll = 0, s = 1): M {
  const a = Math.cos(yaw); const b = Math.sin(yaw); const c = Math.cos(up); const d = Math.sin(up); const e = Math.cos(roll); const f = Math.sin(roll);
  return [a * c * s, b * c * s, d * s, 0, (-b * e - a * d * f) * s, (a * e - b * d * f) * s, c * f * s, 0, (b * f - a * d * e) * s, (-a * f - b * d * e) * s, c * e * s, 0, x, y, z, 1];
}
export function mul(a: M, b: M): M { const o = new Array<number>(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
export const pointOf = (m: M, x: number, y: number, z: number): [number, number, number] => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** up 은 어느 뼈에 붙었나 (−1 은 발밑). at 은 거기서의 자리 */
export interface Bone { id: string; up: number; at: [number, number, number] }
/** 갑옷 조각: 어느 뼈의 어디에, 얼마나 큰가 */
export interface Plate { id: string; name: string; bone: number; at: [number, number, number]; r: number }
export interface Boss {
  id: BossId; name: string; emoji: string; line: string; /** 이기고 나서 하는 말 */ bye: string;
  /** 몸이 차지하는 반지름 (탱크가 못 들어간다) · 키 */ r: number; h: number;
  bones: Bone[];
  /** 갑옷 세 겹. 겹마다 여기서 n 조각을 골라 입는다 (할 때마다 다르다) */
  layers: { n: number; from: Plate[] }[];
  /** 갑옷이 아닌 몸: [뼈, x, y, z, 반지름] */
  body: [number, number, number, number, number][];
}
const P = (id: string, name: string, bone: number, x: number, y: number, z: number, r: number): Plate => ({ id, name, bone, at: [x, y, z], r });
const B = (id: string, up: number, x: number, y: number, z: number): Bone => ({ id, up, at: [x, y, z] });

export const BOSSES: Record<BossId, Boss> = {
  robo: {
    id: 'robo', name: '고철 대왕', emoji: '🤖', line: '버려진 고철이 모여 일어섰다! 주먹이 떨어질 자리를 보고 피해', bye: '고철 대왕은 깡통 밭으로 돌아갔어요', r: 2.3, h: 9.6,
    bones: [B('hip', -1, 0, 0, 3.2), B('torso', 0, 0, 0, 0.5), B('head', 1, 0.15, 0, 3.7), B('armL', 1, 0, 2.15, 2.7), B('foreL', 3, 2, 0, 0), B('armR', 1, 0, -2.15, 2.7), B('foreR', 5, 2, 0, 0), B('legL', 0, 0, 1.05, -0.1), B('legR', 0, 0, -1.05, -0.1)],
    layers: [
      { n: 3, from: [P('fistL', '왼 주먹', 4, 2.1, 0, 0, 1.25), P('fistR', '오른 주먹', 6, 2.1, 0, 0, 1.25), P('footL', '왼 다리', 7, 0.35, 0, -2.2, 1.2), P('footR', '오른 다리', 8, 0.35, 0, -2.2, 1.2), P('tank', '등 보일러', 1, -2.1, 0, 2, 1.45)] },
      { n: 2, from: [P('padL', '왼 어깨', 1, 0, 2.2, 3.1, 1.25), P('padR', '오른 어깨', 1, 0, -2.2, 3.1, 1.25), P('belly', '배 뚜껑', 1, 1.75, 0, 0.7, 1.2)] },
      { n: 1, from: [P('heart', '난로 심장', 1, 1.75, 0, 2.3, 1.3), P('crown', '왕관 머리', 2, 0.1, 0, 0.9, 1.4)] },
    ],
    body: [[1, 0, 0, 1, 1.85], [1, 0, 0, 2.6, 1.9], [2, 0, 0, 0.6, 1.2], [3, 1, 0, 0, 0.7], [5, 1, 0, 0, 0.7], [4, 0.8, 0, 0, 0.75], [6, 0.8, 0, 0, 0.75], [7, 0, 0, -1, 0.85], [8, 0, 0, -1, 0.85]],
  },
  drake: {
    id: 'drake', name: '활활 용왕', emoji: '🐉', line: '하늘에서 내려온 불꽃 용! 불을 뿜으면 벽 뒤로 숨어', bye: '활활 용왕은 구름 위로 낮잠 자러 갔어요', r: 2.7, h: 9.4,
    bones: [B('body', -1, 0, 0, 3), B('neck1', 0, 2.1, 0, 0.7), B('neck2', 1, 1.75, 0, 0), B('head', 2, 1.75, 0, 0), B('jaw', 3, 0.5, 0, -0.35), B('tail1', 0, -2.2, 0, 0.1), B('tail2', 5, -1.9, 0, 0), B('tail3', 6, -1.7, 0, 0), B('wingL', 0, 0.5, 1.1, 1.3), B('wingR', 0, 0.5, -1.1, 1.3), B('fl', 0, 1.4, 1.15, -0.5), B('fr', 0, 1.4, -1.15, -0.5), B('bl', 0, -1.4, 1.2, -0.5), B('br', 0, -1.4, -1.2, -0.5)],
    layers: [
      { n: 3, from: [P('kneeL', '왼 앞다리', 10, 0.15, 0.1, -1.2, 1.15), P('kneeR', '오른 앞다리', 11, 0.15, -0.1, -1.2, 1.15), P('hipL', '왼 뒷다리', 12, 0, 0.15, -1, 1.2), P('hipR', '오른 뒷다리', 13, 0, -0.15, -1, 1.2), P('tip', '꼬리 끝', 7, -1.1, 0, 0, 1.15)] },
      { n: 2, from: [P('chest', '가슴 비늘', 0, 2.1, 0, -0.3, 1.35), P('ridge', '등 비늘', 0, -0.6, 0, 1.6, 1.35), P('nape', '목 비늘', 2, 0.6, 0, 0.35, 1.15)] },
      { n: 1, from: [P('horn', '황금 뿔', 3, 0, 0, 0.75, 1.35), P('gem', '가슴 여의주', 0, 2.3, 0, 0.5, 1.3)] },
    ],
    body: [[0, 1, 0, 0, 1.7], [0, -1, 0, 0, 1.7], [1, 0.9, 0, 0, 0.9], [2, 0.9, 0, 0, 0.8], [3, 0.5, 0, 0, 1.05], [5, -0.9, 0, 0, 0.85], [6, -0.9, 0, 0, 0.65], [10, 0, 0, -1.4, 0.7], [11, 0, 0, -1.4, 0.7], [12, 0, 0, -1.4, 0.75], [13, 0, 0, -1.4, 0.75]],
  },
  octo: {
    id: 'octo', name: '먹물 대왕', emoji: '🐙', line: '항아리를 뒤집어쓴 문어! 다리와 다리 사이로 피해', bye: '먹물 대왕은 바다로 돌아가 도장 가게를 열었어요', r: 2.6, h: 9.2,
    bones: [B('hip', -1, 0, 0, 2.6), B('head', 0, 0, 0, 0.6), ...Array.from({ length: 6 }, (_, i): Bone[] => { const a = ((i + 0.5) / 6) * TAU; return [B(`a${i}`, 0, Math.cos(a) * 1.5, Math.sin(a) * 1.5, -0.2), B(`b${i}`, 2 + i * 3, 1.9, 0, 0), B(`c${i}`, 3 + i * 3, 1.8, 0, 0)]; }).flat()],
    layers: [
      { n: 3, from: Array.from({ length: 6 }, (_, i) => P(`jar${i}`, `${['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'][i]} 다리 항아리`, 3 + i * 3, 0.9, 0, 0, 1.15)) },
      { n: 2, from: [P('cheekL', '왼 볼 조개', 1, 1.2, 1.9, 1.3, 1.25), P('cheekR', '오른 볼 조개', 1, 1.2, -1.9, 1.3, 1.25), P('nape', '뒤통수 조개', 1, -2.1, 0, 2.2, 1.4)] },
      { n: 1, from: [P('brow', '이마 소라', 1, 1.9, 0, 3.4, 1.35), P('pot', '항아리 왕관', 1, 0, 0, 5.2, 1.5)] },
    ],
    body: [[1, 0, 0, 1.2, 2.2], [1, 0, 0, 3.4, 2.2], ...Array.from({ length: 6 }, (_, i): [number, number, number, number, number][] => [[2 + i * 3, 0.9, 0, 0, 0.8], [3 + i * 3, 0.9, 0, 0, 0.7], [4 + i * 3, 0.7, 0, 0, 0.5]]).flat()],
  },
  fort: {
    id: 'fort', name: '성벽 거북', emoji: '🐢', line: '등에 성을 지은 거북! 뱅글뱅글 돌면 길에서 비켜', bye: '성벽 거북은 성을 내려놓고 느긋하게 걸어갔어요', r: 3.3, h: 9.8,
    bones: [B('body', -1, 0, 0, 1.7), B('head', 0, 3, 0, 0.5), B('fl', 0, 2, 2.1, -0.2), B('fr', 0, 2, -2.1, -0.2), B('bl', 0, -2, 2.1, -0.2), B('br', 0, -2, -2.1, -0.2), B('keep', 0, 0, 0, 2.7), B('gunL', 0, 1.2, 1.6, 2.3), B('gunR', 0, 1.2, -1.6, 2.3), B('tail', 0, -3.2, 0, 0)],
    layers: [
      { n: 3, from: [P('gate', '앞 성문', 0, 2.55, 0, 1.5, 1.35), P('wallL', '왼 성벽', 0, 0, 2.7, 1.2, 1.4), P('wallR', '오른 성벽', 0, 0, -2.7, 1.2, 1.4), P('rear', '뒤 성벽', 0, -2.7, 0, 1.2, 1.4)] },
      { n: 2, from: [P('gunL', '왼 대포탑', 7, 0, 0, 0.9, 1.25), P('gunR', '오른 대포탑', 8, 0, 0, 0.9, 1.25), P('nose', '투구', 1, 0.8, 0, 0.5, 1.25)] },
      { n: 1, from: [P('flag', '깃발 지붕', 6, 0, 0, 3.7, 1.5), P('keep', '큰 탑', 6, 0, 0, 1.7, 1.5)] },
    ],
    body: [[0, 0, 0, 0.6, 3], [0, 0, 0, 1.8, 2.4], [1, 0.6, 0, 0, 0.95], [6, 0, 0, 0.6, 1.35], [6, 0, 0, 2, 1.25], [2, 0.2, 0.2, -0.6, 0.85], [3, 0.2, -0.2, -0.6, 0.85], [4, -0.2, 0.2, -0.6, 0.85], [5, -0.2, -0.2, -0.6, 0.85]],
  },
};
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];
export const isBoss = (v: unknown): v is BossId => typeof v === 'string' && v in BOSSES;

// ═══ 자세 ═══ 온몸 [뜨기 · 들기 · 기울기 · 돌기 · 앞으로] 다섯, 그다음 뼈마다 [돌기 · 들기 · 기울기 · 뻗기] 넷
export type Pose = number[];
const HEAD = 5;
const ease = (k: number) => { const q = k < 0 ? 0 : k > 1 ? 1 : k; return q * q * (3 - 2 * q); };
/** 갔다가 돌아오기: a 부터 b 까지 올라가서 c 부터 d 까지 내려온다 */
const hump = (u: number, a: number, b: number, c: number, d: number) => (u < c ? ease((u - a) / (b - a || 1)) : 1 - ease((u - c) / (d - c || 1)));
type Set = (bone: number, yaw?: number, up?: number, roll?: number, out?: number) => void;
interface Joint { u: number; d: number; t: number; w: number; act: Act; set: Set; all: (i: number, v: number) => void }

/** 가만히 있을 때 */
function idle(b: BossId, t: number, set: Set, all: Joint['all'], hurry = 1): void {
  const s = Math.sin((t / 900) * hurry); const c = Math.cos((t / 900) * hurry);
  if (b === 'robo') { all(0, s * 0.07); set(1, s * 0.05, 0, 0); set(2, -s * 0.12, c * 0.04); for (const [i, k] of [[3, 1], [5, -1]]) { set(i, k * 0.25, -1.15 + s * 0.05 * k, 0); set(i + 1, -k * 0.3, 0.35 + c * 0.06); } }
  else if (b === 'drake') { all(0, s * 0.08); set(1, s * 0.05, 1.05 + s * 0.03); set(2, s * 0.04, 0.12); set(3, 0, -1.1 - s * 0.03); set(4, 0, -0.1 - c * 0.06); set(5, s * 0.16, 0.18); set(6, s * 0.22, -0.05); set(7, s * 0.26, -0.12); set(8, 0.1, 0, 0.75 + s * 0.12); set(9, -0.1, 0, -0.75 - s * 0.12); }
  else if (b === 'octo') { all(0, s * 0.12); set(1, s * 0.05, c * 0.03, s * 0.03); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; const q = Math.sin(t / 700 + i * 1.7); set(2 + i * 3, a + q * 0.1, -0.35 + q * 0.06); set(3 + i * 3, q * 0.12, -0.55 - q * 0.1); set(4 + i * 3, q * 0.2, 0.75 + q * 0.14); } }
  else { all(0, s * 0.05); set(1, s * 0.1, 0.15 + c * 0.05); set(7, 0.1 * s, 0); set(8, -0.1 * s, 0); set(9, s * 0.25, -0.1); for (let i = 2; i < 6; i++) set(i, 0, 0); }
}
/** 걷는 다리 (k 는 걸음의 자리) */
function step(b: BossId, k: number, amp: number, set: Set, all: Joint['all']): void {
  const s = Math.sin(k) * amp; const l = Math.max(0, Math.cos(k)) * amp; const r = Math.max(0, -Math.cos(k)) * amp;
  if (b === 'robo') { set(7, 0, s * 0.5, 0, l * 0.1); set(8, 0, -s * 0.5, 0, r * 0.1); all(2, s * 0.06); all(0, Math.abs(Math.cos(k)) * 0.18 * amp); }
  else if (b === 'drake') { set(10, 0, s * 0.45); set(13, 0, s * 0.45); set(11, 0, -s * 0.45); set(12, 0, -s * 0.45); all(0, Math.abs(s) * 0.12); }
  else if (b === 'octo') all(0, Math.abs(s) * 0.4);
  else { set(2, s * 0.4, 0); set(5, -s * 0.4, 0); set(3, s * 0.4, 0); set(4, -s * 0.4, 0); all(2, s * 0.05); }
}

/** 하는 짓 하나의 자세. u 는 시작하고 지난 ms */
function moves(b: BossId, j: Joint): void {
  const { u, d, t, w, act, set, all } = j; const k = act.k; const wind = ease(u / w); const hit = u >= w; const after = Math.max(0, u - w); const shake = !hit && u > w * 0.55 ? Math.sin(t / 22) * 0.05 : 0;
  if (k === 'daze' || k === 'kneel') {
    // 털썩 주저앉아 머리를 빙글빙글
    const q = ease(u / 420) * (k === 'daze' ? 1 - ease((u - d + 700) / 650) : 1); const s = Math.sin(t / 260); const c = Math.cos(t / 260);
    if (b === 'robo') { all(0, -1.25 * q); all(1, -0.14 * q); set(2, s * 0.35 * q, c * 0.25 * q - 0.2 * q, 0.2 * s * q); for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 0.5, -1.35 - 0.1 * q); set(i + 1, 0, 0.1); } set(7, 0, 0.95 * q); set(8, 0, 0.95 * q); }
    else if (b === 'drake') { all(0, -1.35 * q); set(1, s * 0.25 * q, 1.05 - 0.8 * q); set(2, s * 0.2 * q, 0.12 - 0.3 * q); set(3, c * 0.3 * q, -1.1 + 0.7 * q, s * 0.25 * q); set(4, 0, -0.35 * q); set(8, 0.1, 0, 0.75 - 1 * q); set(9, -0.1, 0, -0.75 + 1 * q); for (const i of [10, 11]) set(i, 0, 0.9 * q); for (const i of [12, 13]) set(i, 0, -0.9 * q); }
    else if (b === 'octo') { all(0, -1.1 * q); set(1, s * 0.25 * q, c * 0.16 * q, s * 0.16 * q); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; set(2 + i * 3, a, -0.35 + 0.25 * q); set(3 + i * 3, 0.3 * s * q, -0.55 + 0.45 * q); set(4 + i * 3, 0.4 * c * q, 0.75 - 0.75 * q); } }
    else { all(0, -0.75 * q); all(2, 0.09 * q * s); set(1, s * 0.4 * q, -0.35 * q + c * 0.12 * q); for (const [i, m] of [[2, 1], [3, -1], [4, 1], [5, -1]]) set(i, m * 0.5 * q, 0, m * 0.5 * q); }
    return;
  }
  if (k === 'froze') { all(4, 0); return; }
  if (k === 'enter') { const f = 1 - ease(u / 900); all(0, f * 26); const r = hump(u, 1_250, 1_600, 2_300, 2_700); roar(b, r, t, set, all); return; }
  if (k === 'roar') { roar(b, hump(u, 0, 350, d - 500, d), t, set, all); return; }
  if (k === 'walk') { step(b, u / 170, Math.min(1, u / 200, (d - u) / 200), set, all); return; }
  if (k === 'rush') {
    const run = ease((u - w * 0.75) / (w * 0.25)) * (1 - ease((u - (d - 800)) / 500));
    if (b === 'fort') { const q = Math.min(1, ease(u / 500), 1 - ease((u - (d - 700)) / 500)); all(3, ease((u - 200) / (d - 500)) * TAU * Math.max(2, Math.round(d / 480))); for (let i = 1; i < 6; i++) set(i, 0, 0, 0, i === 1 ? -1.9 * q : 0); all(0, -0.45 * q); return; }
    if (b === 'drake') { all(0, 0.9 * run); all(1, -0.12 * run); set(1, 0, 1.05 - 0.85 * run); set(3, 0, -1.1 + 0.85 * run); const f = Math.sin(t / 90) * 0.5; set(8, 0.1, 0, 0.75 + (f - 0.4) * run); set(9, -0.1, 0, -0.75 - (f - 0.4) * run); if (!hit) all(4, -0.7 * wind); return; }
    all(1, -0.2 * run + (hit ? 0 : 0.1 * wind)); if (!hit) all(4, -0.6 * wind); step(b, u / 75, run, set, all); if (b === 'robo') for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 0.35, -1.15 + 1.1 * run); set(i + 1, -m * 0.5 * run, 0.35); } if (b === 'octo') for (let i = 0; i < 6; i++) set(4 + i * 3, 0, 0.75 - 1.2 * run); return;
  }
  if (k === 'slam') {
    // 번쩍 들었다 쾅
    const up = wind * (hit ? 1 - ease(after / 110) : 1); const down = hit ? hump(after, 0, 110, d - w - 700, d - w) : 0;
    if (b === 'robo') { const i = act.s % 2 ? 3 : 5; const m = i === 3 ? 1 : -1; all(1, 0.12 * up - 0.24 * down); set(1, -m * 0.35 * up + m * 0.3 * down, 0); set(i, m * 0.12, -1.15 + 2.35 * up + 0.35 * down); set(i + 1, -m * 0.2, 0.35 + 0.5 * up - 0.45 * down, 0, Math.max(1.4, Math.hypot(act.p[0] - act.X, act.p[1] - act.Y) - 4.4) * down); /* 멀면 주먹이 로켓처럼 날아간다 */ }
    else if (b === 'drake') { all(1, 0.42 * up - 0.12 * down); all(0, 0.5 * up); for (const i of [10, 11]) set(i, 0, 0.9 * up); set(8, 0.1, 0, 0.75 + 0.7 * up); set(9, -0.1, 0, -0.75 - 0.7 * up); }
    else if (b === 'octo') { for (const i of [0, 5]) { const a = ((i + 0.5) / 6) * TAU; const c = i ? -0.18 : 0.18; set(2 + i * 3, a + (c - (i ? a - TAU : a)) * Math.max(up, down), -0.35 + 1.5 * up + 0.2 * down); set(3 + i * 3, 0, -0.55 + 0.7 * up + 0.45 * down); set(4 + i * 3, 0, 0.75 - 0.5 * up - 0.75 * down); } }
    else { all(1, 0.4 * up - 0.1 * down); all(0, 0.7 * up); set(1, 0, 0.15 + 0.4 * up - 0.5 * down); }
    if (shake) all(2, shake * 0.4); return;
  }
  if (k === 'stomp') {
    const one = 800; const n = act.l; const c = hit ? after % one : 0; const last = after >= one * n; const jump = !hit ? 0 : last ? 0 : after < one * (n - 1) ? ease((c - 280) / 280) * (1 - ease((c - 670) / 130)) : 0; const pre = !hit ? hump(u, w * 0.45, w * 0.8, w * 0.9, w) : 0;
    all(0, (jump + pre) * 1.7 - (hit ? 0.45 * (1 - ease(c / 260)) : 0) * (last ? 0 : 1)); const q = Math.max(jump, pre);
    if (b === 'robo') { for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 0.9, -1.15 + 1.5 * q); } set(7, 0, 0.35 * q); set(8, 0, 0.35 * q); } else if (b === 'drake') { set(8, 0.1, 0, 0.75 + 0.9 * q); set(9, -0.1, 0, -0.75 - 0.9 * q); } else if (b === 'octo') { for (let i = 0; i < 6; i++) { set(3 + i * 3, 0, -0.55 + 0.4 * q); set(4 + i * 3, 0, 0.75 - 0.9 * q); } } else for (const [i, m] of [[2, 1], [3, -1], [4, 1], [5, -1]]) set(i, m * 0.35 * q, 0, m * 0.3 * q); return;
  }
  if (k === 'beam' || k === 'breath') {
    const on = hump(u, 0, w * 0.6, d - 700, d - 100); const o = ease((u - w + 90) / 180) * (1 - ease((u - d + 700) / 220));
    if (b === 'robo') { all(1, -0.12 * on); set(2, 0, -0.22 * on + shake, 0); for (const [i, m] of [[3, 1], [5, -1]]) set(i, m * 0.55 * on + m * 0.25, -1.15); }
    else if (b === 'drake') { const back = wind * (1 - o); set(1, 0, 1.05 + 0.25 * back * on - 0.55 * o * on); set(2, 0, 0.12 - 0.1 * o); set(3, 0, -1.1 + 0.25 * back - 0.05 * o + shake); set(4, 0, -0.1 - 0.55 * on * (0.3 + o)); set(8, 0.1, 0, 0.75 + 0.5 * on); set(9, -0.1, 0, -0.75 - 0.5 * on); }
    else if (b === 'octo') { set(1, 0, -0.18 * on + shake); }
    else { set(1, 0, 0.15 - 0.35 * on + shake, 0, 0.5 * on); }
    return;
  }
  if (k === 'bombs') {
    const q = hump(u, 0, w * 0.7, d - 900, d - 200); const kick = hit && u < d - 1_100 ? Math.abs(Math.sin(after / 90)) : 0;
    if (b === 'robo') { all(1, 0.16 * q - 0.05 * kick); for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 1.1 * q + m * 0.25, -1.15 + 0.6 * q); } } else if (b === 'drake') { set(1, 0, 1.05 + 0.3 * q); set(3, 0, -1.1 + 1.1 * q - 0.2 * kick); set(4, 0, -0.1 - 0.5 * q); } else if (b === 'octo') { set(1, 0, 0.35 * q - 0.12 * kick); all(0, -0.35 * kick); } else { set(7, 0.2, 0.55 * q, 0, -0.3 * kick); set(8, -0.2, 0.55 * q, 0, -0.3 * (1 - kick)); set(1, 0, 0.15, 0, -0.8 * q); } return;
  }
  if (k === 'spin') { const s = hit ? ease(after / 900) : 0; const s2 = act.l > 1 && after > 900 ? ease((after - 900) / 900) : 0; all(3, -0.5 * wind * (1 - s) + (s - s2) * TAU); all(0, 0.3 * hump(u, w, w + 200, w + 700, w + 900)); if (b === 'drake') { for (const i of [5, 6, 7]) set(i, -0.35 * wind + 0.7 * (s - s2), 0.05); } if (b === 'robo') for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 1.5 * wind, -1.15 + 1.1 * wind); set(i + 1, 0, 0.05); } return; }
  if (k === 'rain') { const q = hump(u, w * 0.3, w, d - 900, d - 150); all(0, 6.2 * q); const f = Math.sin(t / 105) * 0.65; if (b === 'drake') { set(8, 0.1, 0, 0.75 + f * q); set(9, -0.1, 0, -0.75 - f * q); set(1, 0, 1.05 - 0.5 * q); set(3, 0, -1.1 + 0.2 * q); for (const i of [10, 11, 12, 13]) set(i, 0, -0.6 * q); } return; }
  if (k === 'legs') { const c = hit ? after % 1_000 : 0; const live = after < 1_000 * act.l; const up = !hit ? wind : live && after < 1_000 * (act.l - 1) ? ease((c - 350) / 550) : 0; const flat = hit ? 1 - ease((c - 150) / 350) : 0; all(0, 0.4 * up - 0.4 * flat); if (b === 'octo') for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; set(2 + i * 3, a, -0.35 + 1.15 * up + 0.15 * flat); set(3 + i * 3, 0, -0.55 + 0.6 * up + 0.42 * flat); set(4 + i * 3, 0, 0.75 - 0.4 * up - 0.7 * flat, 0); } return; }
  if (k === 'whirl') { const q = hump(u, 0, w, d - 900, d - 300); all(3, ease(u / (d - 200)) * TAU * 3); all(0, -0.5 * q); if (b === 'octo') for (let i = 0; i < 6; i++) { set(3 + i * 3, 0.6 * q, -0.55 + 0.5 * q); set(4 + i * 3, 0.8 * q, 0.75 - 0.7 * q); } return; }
  if (k === 'quake') { const c = hit ? after % 1_100 : 0; const up = !hit ? wind : after < 1_100 * (act.l > 1 ? 2 : 1) ? ease((c - 500) / 550) : 0; all(1, 0.3 * up); all(0, 0.6 * up - (hit ? 0.4 * (1 - ease(c / 260)) : 0)); if (b === 'robo') for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * 0.2, -1.15 + 2.3 * up); set(i + 1, -m * 0.35, 0.35); } if (b === 'fort') for (const i of [2, 3]) set(i, 0, 0.5 * up); }
}
function roar(b: BossId, q: number, t: number, set: Set, all: Joint['all']): void {
  const s = Math.sin(t / 40) * 0.05 * q; if (q <= 0) return;
  if (b === 'robo') { all(1, 0.12 * q); set(2, s, 0.35 * q); for (const [i, m] of [[3, 1], [5, -1]]) { set(i, m * (0.25 + 0.9 * q), -1.15 + 1.9 * q); set(i + 1, 0, 0.35 + 0.8 * q); } }
  else if (b === 'drake') { set(1, 0, 1.05 + 0.2 * q); set(3, s, -1.1 + 0.75 * q); set(4, 0, -0.1 - 0.6 * q); set(8, 0.1, 0, 0.75 + 0.55 * q); set(9, -0.1, 0, -0.75 - 0.55 * q); }
  else if (b === 'octo') { set(1, s, 0.2 * q); all(0, 0.6 * q); for (let i = 0; i < 6; i++) { set(3 + i * 3, 0, -0.55 + 0.9 * q); set(4 + i * 3, 0, 0.75 - 0.3 * q + s * 3); } }
  else { all(1, 0.18 * q); set(1, s, 0.15 + 0.5 * q, 0, 0.4 * q); }
}

export function poseIn(b: BossId, act: Act | undefined, t: number): Pose {
  const n = BOSSES[b].bones.length; const p: Pose = new Array(HEAD + n * 4).fill(0); const set: Set = (i, yaw = 0, up = 0, roll = 0, out = 0) => { const k = HEAD + i * 4; p[k] = yaw; p[k + 1] = up; p[k + 2] = roll; p[k + 3] = out; }; const all = (i: number, v: number) => { p[i] = v; };
  if (act?.k === 'froze') { idle(b, act.t, set, all); return p; } idle(b, t, set, all); if (act && t >= act.t && t < act.t + act.d) moves(b, { u: t - act.t, d: act.d0 ?? act.d, t, w: act.w, act, set, all }); return p;
}
const MIX = 280;
/** 때 t 의 자세. 앞의 짓에서 부드럽게 이어진다 */
export function poseAt(b: BossId, acts: Act[], t: number): Pose {
  let i = -1; for (let k = 0; k < acts.length; k++) if (acts[k].t <= t) i = k; const a = acts[i]; const p = poseIn(b, a, t); if (!a || a.k === 'enter') return p; const u = t - a.t; const end = a.t + a.d;
  // 짓이 끝난 뒤에는 가만히 있는 자세로 스르르
  if (t >= end) { const q = (t - end) / MIX; return q < 1 ? blend(poseIn(b, a, end - 1), p, ease(q)) : p; } const was = acts[i - 1]; if (u < MIX && was) { const e = was.t + was.d; return blend(e >= a.t - 1 ? poseIn(b, was, Math.min(a.t, e) - 1) : poseIn(b, undefined, t), p, ease(u / MIX)); } return p;
}
const blend = (a: Pose, b: Pose, k: number): Pose => b.map((v, i) => (i === 3 ? (((a[i] - v + Math.PI) % TAU) + TAU) % TAU - Math.PI : a[i] - v) * (1 - k) + v);

export interface Base3 { x: number; y: number; a: number }
/** 뼈마다의 자리 */
export function rigOf(b: BossId, pose: Pose, at: Base3, floor: number, size: number): M[] {
  const B0 = mul(mat(at.x, at.y, floor, at.a + pose[3], 0, 0, size), mat(pose[4], 0, pose[0], 0, pose[1], pose[2])); const out: M[] = [];
  BOSSES[b].bones.forEach((q, i) => { const k = HEAD + i * 4; const m = mul(q.up < 0 ? B0 : out[q.up], mat(q.at[0], q.at[1], q.at[2], pose[k], pose[k + 1], pose[k + 2])); if (pose[k + 3]) { m[12] += m[0] * pose[k + 3]; m[13] += m[1] * pose[k + 3]; m[14] += m[2] * pose[k + 3]; } out.push(m); }); return out;
}
/** 포탄이 맞는 공 하나. plate 는 겹 × 10 + 몇째 조각, 몸이면 −1 */
export interface Ball { x: number; y: number; z: number; r: number; plate: number }
export function ballsOf(b: BossId, rig: M[], picks: number[][], size: number): Ball[] {
  const d = BOSSES[b]; const out: Ball[] = []; picks.forEach((l, k) => l.forEach((i, n) => { const p = d.layers[k].from[i]; const [x, y, z] = pointOf(rig[p.bone], ...p.at); out.push({ x, y, z, r: p.r * size, plate: k * 10 + n }); }));
  for (const [k, px, py, pz, r] of d.body) { const [x, y, z] = pointOf(rig[k], px, py, pz); out.push({ x, y, z, r: r * size, plate: -1 }); } return out;
}
