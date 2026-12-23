// 🎴 화투 그림: 달마다 정해진 꽃과 풀을 우리 식으로 새로 그린다 (둥글고 납작한 모양, 크림색 바탕, 왼쪽 위에 큰 숫자).
// 파는 화투의 그림을 옮기지 않는다. 카드 한 장은 60 × 94 칸의 SVG 글자이고, 카드 번호는 engine/seotdaMath.ts 와 같다.
import { kindOf, monthOf, type Hwatu } from '../engine/seotdaMath';

type N = number;
const c = (x: N, y: N, r: N, f: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${more}/>`;
const e = (x: N, y: N, rx: N, ry: N, f: string, turn = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`;
const p = (d: string, f: string, more = '') => `<path d="${d}" fill="${f}" ${more}/>`;
const l = (d: string, s: string, w: N) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const g = (x: N, y: N, k: N, body: string, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})">${body}</g>`;
const ring = (n: N, f: (a: N, i: N) => string) => Array.from({ length: n }, (_, i) => f((i * 360) / n, i)).join('');
const at = (a: N, r: N): [N, N] => [Math.round(Math.cos(((a - 90) * Math.PI) / 180) * r * 10) / 10, Math.round(Math.sin(((a - 90) * Math.PI) / 180) * r * 10) / 10];

const INK = '#2b2f36'; const RED = '#d9372c'; const GOLD = '#f2b632'; const WOOD = '#7a4b2a'; const LEAF = '#3f8f4f'; const DARK = '#2c6b3c'; const BLUE = '#2f62b5'; const PAPER = '#fffaf0';

// ── 꽃과 풀 (가운데가 0, 0) ──
const five = (petal: string, heart: string) => ring(5, (a) => { const [x, y] = at(a, 5); return e(x, y, 4.2, 5, petal, a); }) + c(0, 0, 2.6, heart);
const fan = (f: string) => p('M-13 6 A13 13 0 0 1 13 6 Z', f) + ring(7, (_, i) => { const [x, y] = at(-72 + i * 24, 12); return l(`M0 6 L${x} ${y + 6}`, PAPER, 0.9); });
const cherry = ring(5, (a) => { const [x, y] = at(a, 4.6); return e(x, y, 3.6, 4.6, '#f7a8c4', a); }) + c(0, 0, 1.9, '#e0457b');
const peony = ring(8, (a) => { const [x, y] = at(a, 9); return c(x, y, 6.2, '#e5484d'); }) + ring(5, (a) => { const [x, y] = at(a, 4.6); return c(x, y, 4.4, '#ff8f8f'); }) + c(0, 0, 3, GOLD);
const mum = (f: string) => ring(12, (a) => { const [x, y] = at(a, 7); return e(x, y, 2, 5.2, f, a); }) + c(0, 0, 3.4, '#e08a1e');
const maple = (f: string) => ring(5, (a, i) => { const k = [1, 0.95, 0.75, 0.75, 0.95][i]; const [x, y] = at((a > 180 ? a - 360 : a) * 0.86, 6.5 * k); return e(x, y, 3.1, 7 * k, f, a * 0.86); }) + l('M0 4 L0 13', '#a8431f', 1.3);
const iris = p('M0 -11 C6 -5 5 1 0 4 C-5 1 -6 -5 0 -11 Z', '#7b4bc4') + p('M-1 1 C-9 -3 -13 2 -11 8 C-6 8 -2 5 -1 1 Z', '#9a6be0') + p('M1 1 C9 -3 13 2 11 8 C6 8 2 5 1 1 Z', '#9a6be0') + e(0, 3, 1.7, 3, GOLD);
const sprig = (leaf: string, stem: string) => l('M0 0 C2 12 -1 22 3 34', stem, 1.4) + [5, 12, 19, 26, 32].map((y, i) => e(-4 + (i % 2), y, 4.4, 2.6, leaf, 28) + e(5 + (i % 2), y + 2, 4.4, 2.6, leaf, -28)).join('');

const PLANT: Record<number, string> = {
  1: g(17, 73, 0.95, fan(DARK)) + g(42, 81, 1.1, fan(LEAF)) + g(33, 63, 0.8, fan(LEAF)),
  2: l('M4 88 C16 76 20 62 38 54 S52 40 55 34 M22 70 C16 62 14 56 14 50 M38 54 C44 58 50 60 54 62', WOOD, 2.8) + [[14, 49], [30, 58], [46, 46], [50, 66], [18, 74]].map(([x, y]) => g(x, y, 0.82, five('#ef5a6f', GOLD))).join(''),
  3: [[12, 60], [25, 54], [38, 60], [50, 53], [18, 71], [32, 70], [46, 70], [11, 81], [26, 83], [40, 82], [51, 80]].map(([x, y], i) => g(x, y, 0.92, cherry, i * 23)).join(''),
  4: [[13, 34], [27, 42], [41, 36], [51, 46]].map(([x, y], i) => g(x, y, 1.05, sprig(i % 2 ? '#3a4048' : '#555d68', INK))).join(''),
  5: ['M30 90 C24 66 14 54 8 46', 'M30 90 C30 66 26 50 22 42', 'M32 90 C38 68 44 58 54 50', 'M32 90 C34 70 38 58 40 50'].map((d, i) => l(d, i % 2 ? LEAF : DARK, 3.2)).join('') + g(20, 52, 0.95, iris) + g(42, 58, 0.95, iris),
  6: e(12, 80, 9, 4.6, LEAF, -24) + e(49, 82, 10, 4.8, DARK, 22) + e(46, 56, 8, 4, LEAF, -30) + g(30, 70, 1.12, peony),
  7: [[12, 50], [25, 44], [39, 48], [50, 42]].map(([x, y], i) => g(x, y, 1.08, sprig(i % 2 ? '#c8402f' : '#e2694d', '#8c2f22'))).join(''),
  8: p('M0 94 V72 C12 58 26 54 40 62 C48 66 55 70 60 70 V94 Z', '#39424e') + [8, 15, 23, 31, 39, 47, 54].map((x, i) => l(`M${x} 90 C${x} 80 ${x + 2} 74 ${x + 5} ${68 + (i % 3) * 3}`, '#c9d1da', 1.5)).join(''),
  9: l('M18 92 C20 78 18 70 17 62 M40 92 C40 82 42 74 43 68', DARK, 2.4) + e(26, 84, 7, 3.4, LEAF, 24) + e(50, 86, 7, 3.4, LEAF, -24) + g(18, 58, 1.12, mum('#f6c945')) + g(43, 66, 1.18, mum('#ffdf6b')) + g(29, 78, 0.8, mum('#f6a53b')),
  10: [[14, 56, -18], [33, 52, 12], [49, 60, 30], [22, 74, 8], [43, 77, -14], [11, 84, 20]].map(([x, y, t], i) => g(x, y, 0.94, maple(['#e2502e', '#f08a2c', '#c93a26'][i % 3]), t)).join(''),
};
/** 띠: 물결치는 리본에 별 하나 */
const ribbon = (f: string, edge: string) => p('M32 26 C40 34 26 44 34 54 S30 74 36 86 L48 83 C42 72 52 62 46 51 S52 33 44 22 Z', f, `stroke="${edge}" stroke-width="1.2"`) + p('M40 45 l1.6 3.4 3.7.4 -2.7 2.6 .7 3.7 -3.3-1.8 -3.3 1.8 .7-3.7 -2.7-2.6 3.7-.4 Z', '#fff3c4');
const bird = (body: string, wing: string) => e(0, 0, 8, 5.6, body, -14) + c(7, -4.6, 4, body) + p('M10.6 -5 l4.6 1 -4.4 1.8 Z', GOLD) + c(8, -5.4, 0.9, INK) + p('M-3 -1 C-10 -10 -14 -9 -17 -5 C-12 -2 -7 2 0 2 Z', wing) + p('M-7 2 L-15 6 L-9 5 Z', wing);

/** 앞장에만 있는 것 */
const STAR: Record<number, string> = {
  // 해와 학
  1: c(42, 25, 11, RED) + g(24, 46, 1, e(0, 0, 11, 6, '#fff', -8) + p('M-4 -2 C-14 -12 -18 -9 -19 -4 C-14 0 -8 3 -2 3 Z', '#fff') + p('M-9 1 L-19 5 L-11 5 Z', INK) + l('M9 -2 C14 -6 12 -12 15 -16', '#fff', 3) + c(15.5, -17, 2.7, '#fff') + c(15.4, -19, 1.7, RED) + p('M18 -17 l6 -1 -6 2.4 Z', INK) + c(16.2, -17.2, 0.6, INK) + l('M-1 5 L-2 13 M3 5 L4 13', INK, 0.9)),
  2: g(33, 30, 1, bird('#9bbf3b', '#6f9427')),
  // 잔치 천막
  3: p('M4 30 H56 V44 C50 50 46 42 40 47 S30 51 25 46 S12 51 4 44 Z', '#fff') + [4, 17.5, 31, 44.5].map((x, i) => p(`M${x} 30 h6.8 v${[17, 18, 18.5, 14.5][i]} q-3.4 -2 -6.8 .6 Z`, i % 2 ? BLUE : RED)).join('') + l('M4 30 H56', '#8a2a22', 2.6),
  4: g(38, 25, 0.95, bird('#8a94a3', '#5b6573')),
  // 널다리
  5: [[4, 73], [23, 79], [42, 73]].map(([x, y]) => p(`M${x} ${y} h15 v5 h-15 Z`, '#e2a64a', 'stroke="#9a6420" stroke-width=".9"')).join('') + l('M8 78 V88 M27 84 V92 M46 78 V88', '#9a6420', 1.6),
  // 나비 둘
  6: [[37, 28, 1, 14], [20, 41, 0.72, -16]].map(([x, y, k, t], i) => g(x, y, k, e(-6, -3, 6, 7, i ? '#7db8f0' : GOLD, -24) + e(6, -3, 6, 7, i ? '#7db8f0' : GOLD, 24) + e(-4.6, 5, 4, 4.6, i ? '#4a8fd6' : '#e98f2a', 24) + e(4.6, 5, 4, 4.6, i ? '#4a8fd6' : '#e98f2a', -24) + e(0, 0, 1.3, 7, INK) + l('M0 -6 C-1 -10 -4 -11 -5 -12 M0 -6 C1 -10 4 -11 5 -12', INK, 0.8), t)).join(''),
  // 멧돼지
  7: g(25, 77, 0.96, e(0, 0, 17, 9.5, '#6b4a3a') + c(14, -1, 7.4, '#7d5846') + e(20.4, 1, 3, 3.6, '#d79a86') + c(20, 0, 0.7, INK) + c(20, 2.2, 0.7, INK) + c(14.6, -3, 1.1, INK) + p('M9 -7 l1 -6 4 4.6 Z', '#6b4a3a') + p('M17 3.6 l1.4 -4 1 3.4 Z', '#fff') + [-10, -4, 5, 10].map((x) => p(`M${x} 7 h3.6 v6 h-3.6 Z`, '#523628')).join('') + l('M-16 -3 C-20 -5 -20 -9 -17 -9', '#523628', 1.6) + l('M-10 -8 L-7 -10 M-4 -9.4 L-1 -11.4 M3 -9.4 L6 -11.2', '#3e281d', 1.4)),
  // 보름달
  8: c(33, 38, 19, '#ffe9a3') + c(33, 38, 19, 'none', 'stroke="#f2b632" stroke-width="1.6"') + c(27, 33, 3, '#f6d77a') + c(38, 43, 4.2, '#f6d77a') + c(40, 31, 2, '#f6d77a'),
  // 술잔
  9: p('M20 22 H50 C49 34 43 39 35 39 S21 34 20 22 Z', RED) + e(35, 22, 15, 3.6, '#8e1f17') + e(35, 22.6, 12.4, 2.4, '#ffd98a') + p('M31 38 h8 l2 6 h-12 Z', '#b52b21') + p('M35 27 l1.5 3 3.3.4 -2.4 2.3 .6 3.3 -3-1.6 -3 1.6 .6-3.3 -2.4-2.3 3.3-.4 Z', GOLD),
  // 사슴
  10: g(29, 34, 1.02, e(0, 4, 13, 7.4, '#c98a4b') + l('M10 1 L15 -9', '#c98a4b', 6) + e(17.4, -11, 6, 4.3, '#d89b5b', 18) + c(18, -12, 0.95, INK) + c(23, -9, 1.1, INK) + l('M14 -14 C11 -18 12 -22 9 -24 M12.6 -18.6 L7.6 -19 M16.4 -14.6 C17 -19 20 -20 20 -25 M17.4 -19 L22 -20', '#8a5a2c', 1.7) + [-9, -4, 5, 9].map((x) => l(`M${x} 9 L${x - 0.6} 17`, '#a86f38', 2.4)).join('') + [[-6, 2], [-1, 5], [4, 1.4], [-9, 6]].map(([x, y]) => c(x, y, 1.2, '#fff3dc')).join('') + e(-13, 1, 2.6, 2, '#fff3dc')),
};
/** 8월 뒷장: 기러기 셋 */
const GEESE = [[40, 24, 1], [26, 34, 0.86], [43, 43, 0.78]].map(([x, y, k]) => g(x, y, k, e(0, 0, 7, 3.2, '#5b6573', -12) + p('M-1 -1 C-3 -9 -9 -11 -13 -10 C-10 -5 -6 0 -1 2 Z', '#39424e') + p('M1 -1 C3 -8 9 -10 13 -8 C9 -4 5 0 1 2 Z', '#39424e') + l('M6 -2 L11 -4', '#5b6573', 2.2) + p('M11.6 -5 l3.4 .3 -3 1.7 Z', GOLD))).join('');

/** 카드 한 장의 앞면. small 은 상대 칸에 놓는 작은 카드 */
export function hwatuFace(card: Hwatu, small = false): string {
  const m = monthOf(card); const kind = kindOf(card); const front = card % 2 === 0; const night = m === 8;
  const extra = front ? STAR[m] : m === 8 ? GEESE : ribbon(m === 6 || m === 9 || m === 10 ? BLUE : RED, m === 6 || m === 9 || m === 10 ? '#1d4282' : '#96231b');
  // 멧돼지 · 널다리는 풀 앞에, 나머지는 풀 뒤에
  const over = !front || m === 5 || m === 7 || m === 9; const body = over ? PLANT[m] + extra : extra + PLANT[m];
  const badge = kind === 'gwang' ? c(48, 82, 9.4, GOLD, 'stroke="#fff" stroke-width="1.6"') + '<text x="48" y="86.4" font-size="12" font-weight="900" text-anchor="middle" fill="#7a2a12">광</text>' : kind === 'yeol' ? c(50, 84, 6.6, '#fff', `stroke="${INK}" stroke-width="1.2"`) + `<text x="50" y="87.3" font-size="9" font-weight="900" text-anchor="middle" fill="${INK}">열</text>` : '';
  // 작은 카드는 숫자를 더 크게 (상대 칸에서는 손톱만 하다)
  const w = small ? (m === 10 ? 40 : 28) : m === 10 ? 27 : 21; const h = small ? 31 : 21; const size = small ? 27 : 16;
  return `<rect x="1.5" y="1.5" width="57" height="91" rx="7" fill="${night ? '#f3e3d0' : m === 1 && front ? '#cfe2ef' : PAPER}"/><svg x="3" y="3" width="54" height="88" viewBox="3 3 54 88">${night && front ? '<rect x="3" y="3" width="54" height="88" fill="#b8402f"/>' : ''}${body}</svg>`
    + `<rect x="2.4" y="2.4" width="55.2" height="89.2" rx="6.4" fill="none" stroke="#a5281e" stroke-width="3.4"/><path d="M3 3 H${w} V${h - 7} Q${w} ${h} ${w - 7} ${h} H3 Z" fill="#a5281e"/><text x="${w / 2 + 1.2}" y="${small ? 25 : 17}" font-size="${size}" font-weight="900" text-anchor="middle" fill="#fff">${m}</text>${badge}`;
}
/** 뒷면 */
export const HWATU_BACK = `<rect x="1.5" y="1.5" width="57" height="91" rx="7" fill="#b5281e"/><rect x="5.5" y="5.5" width="49" height="83" rx="4.6" fill="none" stroke="#f0a59d" stroke-width="1.2"/>`
  + g(30, 47, 1.35, ring(5, (a) => { const [x, y] = at(a, 7); return e(x, y, 5, 6.6, '#d9584d', a); }) + c(0, 0, 3.4, '#f7c9a0')) + [[14, 16], [46, 16], [14, 78], [46, 78]].map(([x, y]) => g(x, y, 0.5, ring(5, (a) => { const [u, v] = at(a, 7); return e(u, v, 5, 6.6, '#d9584d', a); }) + c(0, 0, 3.4, '#f7c9a0'))).join('');
