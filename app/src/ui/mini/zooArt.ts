// 🐾 동물 톡톡 대결 그림 (모두 우리가 그린 것): 동물 일곱 · 폭죽을 안은 동물 · 무지개 · 밤송이.
// 색도 겉모양도 서로 달라서 색을 헷갈리는 사람도 알아본다. 한 칸은 가운데가 (0, 0) 이고 크기가 100 이라고 보고 그린다.
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#2b2a33';
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (g: G, x: number, y: number, a: number, b: number, c: string, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, TAU); g.fill(); };
const poly = (g: G, c: string, ...p: [number, number][]) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const line = (g: G, c: string, w: number, ...p: [number, number][]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const smile = (g: G, x: number, y: number, r: number, w = 4, c = INK) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); };
const eye = (g: G, x: number, y: number, r = 5.5) => { disc(g, x, y, r, INK); disc(g, x + r * 0.3, y - r * 0.35, r * 0.36, '#fff'); };
const both = (f: (k: 1 | -1) => void) => { f(-1); f(1); };

const ART: ((g: G) => void)[] = [
  // 여우: 뾰족한 귀, 하얀 볼
  (g) => {
    both((k) => { poly(g, '#d9480f', [k * 42, -44], [k * 6, -26], [k * 38, 2]); poly(g, '#5c2410', [k * 37, -35], [k * 17, -24], [k * 34, -8]); });
    g.fillStyle = '#f76707'; g.beginPath(); g.moveTo(-41, -8); g.bezierCurveTo(-36, -36, 36, -36, 41, -8); g.bezierCurveTo(40, 14, 16, 40, 0, 43); g.bezierCurveTo(-16, 40, -40, 14, -41, -8); g.fill();
    both((k) => { g.fillStyle = '#fff4e6'; g.beginPath(); g.moveTo(k * 40, -2); g.bezierCurveTo(k * 22, -4, k * 10, 10, 0, 20); g.lineTo(0, 43); g.bezierCurveTo(k * 16, 40, k * 38, 18, k * 40, -2); g.fill(); eye(g, k * 17, -4, 6); });
    oval(g, 0, 21, 8, 6, INK); smile(g, 0, 25, 7, 3.4);
  },
  // 개구리: 머리 위로 솟은 눈, 넓은 입
  (g) => {
    both((k) => { disc(g, k * 22, -24, 18, '#2f9e44'); }); oval(g, 0, 8, 44, 34, '#40c057'); oval(g, 0, 24, 32, 15, '#d3f9d8');
    both((k) => { disc(g, k * 22, -25, 12.5, '#fff'); disc(g, k * 21, -24, 7, INK); disc(g, k * 21 + 2.5, -27, 2.4, '#fff'); oval(g, k * 33, 8, 6, 4, '#ff8787'); disc(g, k * 5, -4, 2, '#2b8a3e'); });
    g.strokeStyle = '#1b5e2a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, 8); g.quadraticCurveTo(0, 28, 26, 8); g.stroke();
  },
  // 고래: 물을 뿜는 파란 몸, 꼬리
  (g) => {
    g.strokeStyle = '#a5d8ff'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-12, -24); g.quadraticCurveTo(-12, -42, -26, -40); g.moveTo(-12, -24); g.quadraticCurveTo(-12, -44, 4, -41); g.stroke();
    g.fillStyle = '#1c7ed6'; g.beginPath(); g.moveTo(28, 14); g.quadraticCurveTo(38, 2, 34, -12); g.quadraticCurveTo(24, -16, 23, -28); g.quadraticCurveTo(36, -28, 39, -18); g.quadraticCurveTo(42, -28, 50, -26); g.quadraticCurveTo(50, -14, 43, -10); g.quadraticCurveTo(50, 22, 26, 36); g.fill();
    g.beginPath(); g.moveTo(-46, 10); g.bezierCurveTo(-46, -30, 10, -30, 30, 8); g.bezierCurveTo(36, 24, 24, 40, -8, 40); g.bezierCurveTo(-34, 40, -46, 28, -46, 10); g.fill();
    g.fillStyle = '#e7f5ff'; g.beginPath(); g.moveTo(-45, 17); g.bezierCurveTo(-24, 25, 6, 25, 26, 20); g.bezierCurveTo(24, 36, 8, 40, -8, 40); g.bezierCurveTo(-32, 40, -43, 30, -45, 17); g.fill();
    for (const x of [-26, -12, 2]) line(g, '#a5d8ff', 3, [x, 27], [x + 1, 36]);
    eye(g, -22, 5, 6); oval(g, -34, 11, 5, 3.4, '#ff8787');
  },
  // 꿀벌: 노랑 까망 줄무늬, 날개
  (g) => {
    both((k) => { oval(g, k * 27, -22, 19, 13, 'rgba(208,235,255,.95)', k * -0.5); g.strokeStyle = '#74a9d8'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(k * 27, -22, 19, 13, k * -0.5, 0, TAU); g.stroke(); line(g, INK, 4, [k * 8, -32], [k * 15, -44]); disc(g, k * 16, -45, 4.4, INK); });
    poly(g, INK, [-7, 38], [7, 38], [0, 49]); g.save(); g.beginPath(); g.ellipse(0, 6, 31, 37, 0, 0, TAU); g.clip(); g.fillStyle = '#ffd43b'; g.fillRect(-40, -40, 80, 90); g.fillStyle = INK; g.fillRect(-40, 9, 80, 10); g.fillRect(-40, 28, 80, 10); g.restore();
    both((k) => { eye(g, k * 12, -9, 5.6); oval(g, k * 21, 0, 5, 3.4, '#ff922b'); }); smile(g, 0, -5, 6, 3.2);
  },
  // 문어: 둥근 머리, 다리 넷
  (g) => {
    g.fillStyle = '#7048e8'; for (const [x, k] of [[-33, -1], [-12, -0.4], [12, 0.4], [33, 1]] as const) { g.beginPath(); g.ellipse(x, 30, 10.5, 15, k * -0.45, 0, TAU); g.fill(); disc(g, x + k * 8, 40, 5.4, '#9775fa'); }
    g.fillStyle = '#845ef7'; g.beginPath(); g.moveTo(-38, 26); g.bezierCurveTo(-46, -14, -30, -46, 0, -46); g.bezierCurveTo(30, -46, 46, -14, 38, 26); g.quadraticCurveTo(0, 36, -38, 26); g.fill();
    oval(g, -17, -28, 9, 6, '#b197fc', -0.6); disc(g, 20, -32, 4, '#b197fc');
    both((k) => { disc(g, k * 14, -3, 10, '#fff'); disc(g, k * 13, -1, 5.6, INK); disc(g, k * 13 + 2, -3, 2, '#fff'); oval(g, k * 28, 10, 6, 4, '#ffa8d0'); }); disc(g, 0, 15, 5.4, '#4c2bb0'); disc(g, 0, 15, 2.4, '#d0bfff');
  },
  // 꽃게: 집게 둘, 옆으로 넓은 몸
  (g) => {
    both((k) => {
      for (const [y, d] of [[16, 0], [25, 5], [33, 12]]) line(g, '#a61e1e', 5, [k * 24, y - 2], [k * (45 - d), y + 6]);
      line(g, '#c92a2a', 8, [k * 28, 0], [k * 37, -16]); disc(g, k * 35, -28, 14, '#e03131');
      g.save(); g.translate(k * 35, -28); g.rotate(k * -0.35); poly(g, '#7a1414', [0, -2], [-6, -17], [6, -17]); g.restore();
      line(g, '#c92a2a', 4.6, [k * 11, -6], [k * 12, -20]);
    });
    oval(g, 0, 13, 36, 25, '#e03131'); oval(g, 0, 23, 24, 11, '#ff8787'); both((k) => { disc(g, k * 12, -22, 8.4, '#fff'); disc(g, k * 12, -21, 4.8, INK); disc(g, k * 25, 9, 3, '#a61e1e'); }); smile(g, 0, 8, 9, 4.2);
  },
  // 펭귄: 남색 몸, 하얀 배, 노란 부리
  (g) => {
    both((k) => { oval(g, k * 35, 12, 8, 21, '#1b2440', k * -0.42); oval(g, k * 13, 43, 11, 5.4, '#f59f00'); });
    oval(g, 0, 0, 34, 44, '#2b3a67'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -12); g.bezierCurveTo(-8, -30, -28, -20, -24, 2); g.bezierCurveTo(-30, 34, -12, 41, 0, 41); g.bezierCurveTo(12, 41, 30, 34, 24, 2); g.bezierCurveTo(28, -20, 8, -30, 0, -12); g.fill();
    both((k) => { eye(g, k * 12, -8, 5.4); oval(g, k * 18, 3, 5, 3.2, '#ffa8a8'); }); poly(g, '#f59f00', [-9, 0], [9, 0], [0, 12]);
  },
];
/** 밤송이: 가시투성이 속에 알밤 */
function burr(g: G) {
  g.strokeStyle = '#5c4a1a'; g.lineCap = 'round'; g.lineWidth = 5; for (let i = 0; i < 26; i++) { const a = (i * TAU) / 26; const r = i % 2 ? 47 : 41; g.beginPath(); g.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  disc(g, 0, 0, 34, '#8f7a2c'); g.strokeStyle = '#c0a94a'; g.lineWidth = 4; for (let i = 0; i < 14; i++) { const a = (i * TAU) / 14 + 0.2; g.beginPath(); g.moveTo(Math.cos(a) * 20, Math.sin(a) * 20); g.lineTo(Math.cos(a) * 33, Math.sin(a) * 33); g.stroke(); }
  g.fillStyle = '#5a2a12'; g.beginPath(); g.moveTo(0, -17); g.bezierCurveTo(19, -11, 21, 14, 0, 17); g.bezierCurveTo(-21, 14, -19, -11, 0, -17); g.fill(); oval(g, 0, 11, 11, 5, '#d8a56a'); oval(g, -6, -3, 3, 6, '#a4633a', 0.4);
}
/** 무지개: 같은 동물을 모두 부르는 구슬 */
function rainbow(g: G) {
  ['#e03131', '#ff922b', '#ffd43b', '#40c057', '#339af0', '#845ef7'].forEach((c, i) => disc(g, 0, 0, 43 - i * 6, c)); disc(g, 0, 0, 9, '#fff');
  g.fillStyle = '#fff'; for (const [x, y, r] of [[-22, -26, 7], [27, -14, 5], [18, 28, 6]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8 - TAU / 4; const q = i % 2 ? r * 0.36 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
}
export const drawIcon = (g: G, c: string) => { if (c === '#') burr(g); else if (c === '*') rainbow(g); else ART[c.toLowerCase().charCodeAt(0) - 97]?.(g); };

const cache = new Map<string, HTMLCanvasElement>();
function sprite(c: string, px: number): HTMLCanvasElement {
  const key = `${c}:${px}`; let v = cache.get(key);
  if (!v) {
    if (cache.size > 40) cache.clear();
    v = document.createElement('canvas'); v.width = px; v.height = px; const g = v.getContext('2d');
    if (g) { g.translate(px / 2, px / 2); g.scale(px / 100, px / 100); drawIcon(g, c); }
    cache.set(key, v);
  }
  return v;
}
/** 칸 하나: 가운데 (x, y), 칸 크기 s, 배율 z */
export function drawTile(g: G, c: string, x: number, y: number, s: number, z: number, clock: number) {
  if (c === '.' || !c) return; const px = Math.max(8, Math.round(s * 2)); const w = s * z * (c === '#' ? 0.98 : 0.9); const bang = /[A-G]/.test(c);
  if (bang || c === '*') { const glow = g.createRadialGradient(x, y, s * 0.1, x, y, s * 0.62); glow.addColorStop(0, bang ? 'rgba(255,150,60,.95)' : 'rgba(255,255,255,.95)'); glow.addColorStop(1, 'rgba(255,220,90,0)'); g.fillStyle = glow; g.globalAlpha = 0.72 + 0.28 * Math.sin(clock / 150); g.fillRect(x - s * 0.6, y - s * 0.6, s * 1.2, s * 1.2); g.globalAlpha = 1; }
  if (c === '*') { g.save(); g.translate(x, y); g.rotate(Math.sin(clock / 420) * 0.35); g.drawImage(sprite(c, px), -w / 2, -w / 2, w, w); g.restore(); return; }
  g.drawImage(sprite(bang ? c.toLowerCase() : c, px), x - w / 2, y - w / 2, w, w);
  if (bang) { // 폭죽을 안았다: 오른쪽 아래에 폭죽, 심지에 불꽃
    g.save(); g.translate(x + w * 0.26, y + w * 0.24); g.rotate(0.35); const u = w / 100; g.fillStyle = '#fff'; g.fillRect(-11 * u, -19 * u, 22 * u, 40 * u); g.fillStyle = '#e03131'; g.fillRect(-9 * u, -17 * u, 18 * u, 36 * u); g.fillStyle = '#ffd43b'; g.fillRect(-9 * u, -6 * u, 18 * u, 6 * u); g.fillRect(-9 * u, 7 * u, 18 * u, 6 * u);
    const r = (8 + 3 * Math.sin(clock / 60)) * u; disc(g, 0, -25 * u, r, '#ff922b'); disc(g, 0, -25 * u, r * 0.55, '#fff3bf'); g.restore();
  }
}
/** 터질 때 튀는 색 */
export const BITS: Record<string, string[]> = { a: ['#f76707', '#fff4e6'], b: ['#40c057', '#d3f9d8'], c: ['#1c7ed6', '#a5d8ff'], d: ['#ffd43b', '#2b2a33'], e: ['#845ef7', '#d0bfff'], f: ['#e03131', '#ffc9c9'], g: ['#2b3a67', '#ffffff'], '*': ['#ff8787', '#ffe066', '#8ce99a', '#74c0fc'], '#': ['#8f7a2c', '#5a2a12', '#c0a94a'] };
