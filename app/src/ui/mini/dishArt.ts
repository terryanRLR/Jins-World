// 🍱 반찬 그림 일곱 가지 (모두 우리가 그린 것). 색도 모양도 서로 달라서 색을 헷갈리는 사람도 알아본다.
// 한 칸은 가운데가 (0, 0) 이고 크기가 100 이라고 보고 그린다. 크기마다 한 번만 그려 두고 돌려쓴다.
import type { Dish } from '../../engine/mini/sidedish';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const disc = (g: G, x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (g: G, x: number, y: number, a: number, b: number, c: string, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, turn, 0, TAU); g.fill(); };
function rect(g: G, x: number, y: number, w: number, h: number, r: number, c: string) { g.fillStyle = c; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill(); }

const ART: ((g: G) => void)[] = [
  // 계란말이: 네모난 노란 말이
  (g) => {
    rect(g, -40, -30, 80, 62, 18, '#d9930d'); rect(g, -40, -34, 80, 60, 18, '#ffd43b');
    g.strokeStyle = '#f59f00'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, -16); g.lineTo(16, -16); g.arc(16, -2, 14, -Math.PI / 2, Math.PI / 2); g.lineTo(-12, 12); g.arc(-12, 2, 9, Math.PI / 2, Math.PI * 1.45); g.lineTo(4, -5); g.stroke();
    oval(g, -22, 18, 4, 2.5, '#40c057'); oval(g, 24, -24, 4, 2.5, '#40c057');
  },
  // 김치: 빨간 배춧잎
  (g) => {
    g.fillStyle = '#c92a2a'; g.beginPath(); g.moveTo(0, 42); g.bezierCurveTo(-20, 34, -46, 14, -40, -8); g.bezierCurveTo(-42, -28, -22, -38, -12, -30); g.bezierCurveTo(-6, -46, 12, -46, 15, -30); g.bezierCurveTo(30, -38, 46, -20, 39, -4); g.bezierCurveTo(44, 16, 20, 34, 0, 42); g.fill();
    g.fillStyle = '#fa5252'; g.beginPath(); g.moveTo(0, 34); g.bezierCurveTo(-14, 26, -36, 8, -31, -8); g.bezierCurveTo(-30, -24, -16, -27, -9, -20); g.bezierCurveTo(-4, -34, 8, -34, 11, -20); g.bezierCurveTo(22, -28, 36, -16, 30, -3); g.bezierCurveTo(33, 12, 14, 27, 0, 34); g.fill();
    g.strokeStyle = '#ffe3e3'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 32); g.quadraticCurveTo(-1, 8, 1, -14); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 14); g.lineTo(-17, -4); g.moveTo(0, 10); g.lineTo(18, -6); g.stroke();
  },
  // 완두콩: 꼬투리에 콩 세 알
  (g) => {
    g.save(); g.rotate(-0.62); oval(g, 0, 5, 46, 22, '#2b8a3e'); oval(g, 0, 0, 45, 20, '#69db7c'); oval(g, 0, 1, 37, 13, '#2f9e44');
    for (const x of [-22, 0, 22]) { disc(g, x, 0, 12.5, '#b2f2bb'); disc(g, x - 4, -4, 3.6, '#ffffff'); }
    g.strokeStyle = '#2b8a3e'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(43, -1); g.quadraticCurveTo(51, -5, 50, -13); g.stroke(); g.restore();
  },
  // 두부: 하얀 네모
  (g) => {
    g.fillStyle = '#ced4da'; g.beginPath(); g.moveTo(-34, -12); g.lineTo(4, 4); g.lineTo(4, 42); g.lineTo(-34, 24); g.fill(); g.fillStyle = '#e9ecef'; g.beginPath(); g.moveTo(4, 4); g.lineTo(38, -12); g.lineTo(38, 24); g.lineTo(4, 42); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-34, -12); g.lineTo(2, -30); g.lineTo(38, -12); g.lineTo(4, 4); g.fill();
    oval(g, 2, -14, 13, 6, '#7a3e10'); oval(g, -3, -16, 4, 2, '#40c057', 0.5); oval(g, 6, -13, 4, 2, '#40c057', -0.4);
  },
  // 가지: 보라색 길쭉한 가지
  (g) => {
    g.save(); g.rotate(0.62); oval(g, 0, 12, 24, 34, '#5f3dc4'); oval(g, -2, 9, 21, 32, '#845ef7'); oval(g, -10, 4, 4.5, 17, '#d0bfff', 0.1);
    g.fillStyle = '#2b8a3e'; g.beginPath(); g.moveTo(-20, -18); g.quadraticCurveTo(0, -36, 20, -18); g.lineTo(11, -11); g.lineTo(5, -17); g.lineTo(-1, -8); g.lineTo(-7, -17); g.lineTo(-13, -11); g.fill(); rect(g, -4, -42, 8, 17, 4, '#37b24d'); g.restore();
  },
  // 당근: 꽃 모양으로 썬 것
  (g) => {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; disc(g, Math.cos(a) * 23, Math.sin(a) * 23 + 4, 19, '#d9480f'); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; disc(g, Math.cos(a) * 23, Math.sin(a) * 23, 18.5, '#ff922b'); }
    disc(g, 0, 0, 20, '#ff922b'); disc(g, 0, 0, 11, '#ffc078'); g.strokeStyle = '#ffd8a8'; g.lineWidth = 3.4; g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); g.stroke(); }
  },
  // 김밥: 까만 테두리 안에 밥과 속
  (g) => {
    disc(g, 0, 3, 41, '#101418'); disc(g, 0, 0, 41, '#343a40'); disc(g, 0, 0, 34, '#f8f9fa'); g.fillStyle = '#dee2e6'; for (let i = 0; i < 14; i++) { const a = i * 2.4; g.beginPath(); g.ellipse(Math.cos(a) * 27, Math.sin(a) * 27, 3.6, 2, a, 0, TAU); g.fill(); }
    rect(g, -17, -16, 16, 15, 4, '#ffd43b'); rect(g, 1, -16, 15, 15, 4, '#e64980'); rect(g, -17, 1, 16, 15, 4, '#2f9e44'); rect(g, 1, 1, 15, 15, 4, '#e8590c');
  },
];

const cache = new Map<string, HTMLCanvasElement>();
function sprite(k: number, px: number): HTMLCanvasElement {
  const key = `${k}:${px}`; let c = cache.get(key);
  if (!c) {
    if (cache.size > 40) cache.clear();
    c = document.createElement('canvas'); c.width = px; c.height = px; const g = c.getContext('2d');
    if (g) { g.translate(px / 2, px / 2); g.scale(px / 100, px / 100); ART[k](g); }
    cache.set(key, c);
  }
  return c;
}

/** 반찬 하나: 가운데 (x, y), 칸 크기 s, 배율 z */
export function drawDish(g: G, d: Dish, x: number, y: number, s: number, z: number, clock: number) {
  const px = Math.max(8, Math.round(s * 2)); const w = s * z * 0.94;
  if (d.pow) { // 특별한 반찬: 뒤에서 빛이 난다
    const glow = g.createRadialGradient(x, y, s * 0.1, x, y, s * 0.62); glow.addColorStop(0, 'rgba(255,240,150,.95)'); glow.addColorStop(1, 'rgba(255,200,40,0)'); g.fillStyle = glow; g.globalAlpha = 0.75 + 0.25 * Math.sin(clock / 160); g.fillRect(x - s * 0.62, y - s * 0.62, s * 1.24, s * 1.24); g.globalAlpha = 1;
  }
  if (d.pow === 'all') { g.fillStyle = '#862e2e'; box(g, x - w * 0.47, y - w * 0.44, w * 0.94, w * 0.88, w * 0.14); g.fill(); g.fillStyle = '#ffec99'; box(g, x - w * 0.41, y - w * 0.38, w * 0.82, w * 0.76, w * 0.1); g.fill(); g.drawImage(sprite(d.k, px), x - w * 0.36, y - w * 0.36, w * 0.72, w * 0.72); return; }
  g.drawImage(sprite(d.k, px), x - w / 2, y - w / 2, w, w);
  if (d.pow) { // 젓가락: 먹는 쪽으로 놓인다
    g.save(); g.translate(x, y); if (d.pow === 'v') g.rotate(Math.PI / 2); g.lineCap = 'round';
    for (const q of [-0.07, 0.07]) { g.strokeStyle = '#5c2e0b'; g.lineWidth = w * 0.1; g.beginPath(); g.moveTo(-w * 0.46, q * w * 1.6); g.lineTo(w * 0.46, q * w); g.stroke(); g.strokeStyle = '#ffd8a8'; g.lineWidth = w * 0.055; g.beginPath(); g.moveTo(-w * 0.46, q * w * 1.6); g.lineTo(w * 0.46, q * w); g.stroke(); }
    g.restore();
  }
}
export function box(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
