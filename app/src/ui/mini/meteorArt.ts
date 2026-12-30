// ☄️ 운석 피하기 그림: 우주 · 운석 · 혜성 · 우주선. 모두 코드로 직접 그린다 (남의 그림 없음).
// 운석은 미리 그려 둔 그림을 돌려 가며 쓴다 (한 화면에 서른 개여도 가볍게).
import { FIELD_H, FIELD_W, SHIP_R, WARN_MS, isRock, rockAlive, rockX, rockY, type Hole, type MeteorCourse, type MeteorRun, type Rock } from '../../engine/mini/meteor';
import type { Particles } from './particles';

type G = CanvasRenderingContext2D;
export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;
const TAU = Math.PI * 2;
/** 그림에만 쓰는 정해진 무작위 (같은 번호면 같은 그림) */
const noise = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const store = new Map<string, HTMLCanvasElement>();
const cached = (key: string, make: () => HTMLCanvasElement) => { let c = store.get(key); if (!c) { c = make(); store.set(key, c); } return c; };

const SKIN = {
  pebble: ['#d8c3a5', '#8d7763', '#4e4038'], rock: ['#c0a9c9', '#7d6689', '#3f3150'],
  giant: ['#ffb27a', '#b1452c', '#4a1420'], shard: ['#ffd08a', '#e0672f', '#7a1f1d'], wall: ['#a596d1', '#5f5190', '#2a2150'],
} as const;
/** 불씨 색: 불꽃놀이 넷과 검은 구멍이 뿜는 보라 */
export const SPARK = ['#ff8787', '#ffd43b', '#69db7c', '#74c0fc', '#da77f2'];
/** 판마다 우주의 색 [위, 가운데, 아래] (boards.ts 의 순서) */
const SPACE = [['#070b26', '#1b1f5a', '#33296b'], ['#04201c', '#0f4a43', '#1e6b52'], ['#12061f', '#341055', '#5b1d72'], ['#0a0a1c', '#1c1c46', '#3b2256'], ['#140d14', '#2f2032', '#4b2f3a'], ['#061430', '#12386e', '#2d6796']];
/** 빛나는 불씨 (미리 그려 두어서 꼬리를 따로 안 칠한다) */
function sparkSprite(mk: MakeCanvas, c: number): HTMLCanvasElement {
  return cached(`spark${c}`, () => {
    const S = 64; const cv = mk(S, S); const g = cv.getContext('2d') as G; const q = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    q.addColorStop(0, '#ffffff'); q.addColorStop(0.3, '#ffffff'); q.addColorStop(0.5, SPARK[c]); q.addColorStop(0.62, SPARK[c]); q.addColorStop(0.7, `${SPARK[c]}66`); q.addColorStop(1, `${SPARK[c]}00`); g.fillStyle = q; g.fillRect(0, 0, S, S); return cv;
  });
}
/** 용의 몸 한 마디: 비늘 */
function bodySprite(mk: MakeCanvas): HTMLCanvasElement {
  return cached('dragon', () => {
    const S = 96; const cv = mk(S, S); const g = cv.getContext('2d') as G; const R = S * 0.43; g.translate(S / 2, S / 2);
    const q = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R * 1.1); q.addColorStop(0, '#d8f5a2'); q.addColorStop(0.5, '#37b24d'); q.addColorStop(1, '#0b5a34'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(8,70,40,.6)'; g.lineWidth = 3; for (const [x, y] of [[0, -0.42], [-0.36, -0.05], [0.36, -0.05], [0, 0.32]]) { g.beginPath(); g.arc(x * R, y * R, R * 0.36, 0.15, Math.PI - 0.15); g.stroke(); }
    g.fillStyle = '#ffd43b'; g.beginPath(); g.moveTo(-R * 0.22, -R * 0.75); g.lineTo(0, -R * 1.12); g.lineTo(R * 0.22, -R * 0.75); g.fill(); return cv;
  });
}
/** 용의 머리: 아래를 본다 */
function headSprite(mk: MakeCanvas): HTMLCanvasElement {
  return cached('dragonhead', () => {
    const S = 160; const cv = mk(S, S); const g = cv.getContext('2d') as G; const R = S * 0.3; g.translate(S / 2, S * 0.48); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#ffe8a3'; g.lineWidth = 8; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * R * 0.5, -R * 0.7); g.quadraticCurveTo(d * R * 0.75, -R * 1.25, d * R * 1.15, -R * 1.3); g.stroke(); g.beginPath(); g.moveTo(d * R * 0.68, -R * 1.1); g.lineTo(d * R * 0.62, -R * 1.45); g.stroke(); } // 뿔
    g.strokeStyle = '#ff922b'; g.lineWidth = 5; for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(d * R * 0.8, -R * 0.35 + i * R * 0.28); g.lineTo(d * R * (1.28 - i * 0.08), -R * 0.62 + i * R * 0.34); g.stroke(); } // 갈기
    const q = g.createRadialGradient(-R * 0.3, -R * 0.5, R * 0.1, 0, 0, R * 1.3); q.addColorStop(0, '#d8f5a2'); q.addColorStop(0.5, '#37b24d'); q.addColorStop(1, '#0b5a34'); g.fillStyle = q;
    g.beginPath(); g.moveTo(-R * 0.85, -R * 0.45); g.quadraticCurveTo(0, -R * 1.25, R * 0.85, -R * 0.45); g.quadraticCurveTo(R * 0.95, R * 0.3, R * 0.62, R * 0.95); g.quadraticCurveTo(0, R * 1.35, -R * 0.62, R * 0.95); g.quadraticCurveTo(-R * 0.95, R * 0.3, -R * 0.85, -R * 0.45); g.fill();
    g.fillStyle = '#ffffff'; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * R * 0.42, -R * 0.12, R * 0.27, R * 0.3, 0, 0, TAU); g.fill(); } g.fillStyle = '#212529'; for (const d of [-1, 1]) { g.beginPath(); g.arc(d * R * 0.4, -R * 0.02, R * 0.14, 0, TAU); g.fill(); }
    g.strokeStyle = '#0b5a34'; g.lineWidth = 7; g.beginPath(); g.moveTo(-R * 0.72, -R * 0.52); g.lineTo(-R * 0.2, -R * 0.34); g.moveTo(R * 0.72, -R * 0.52); g.lineTo(R * 0.2, -R * 0.34); g.stroke(); // 눈썹
    g.fillStyle = '#0b5a34'; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * R * 0.24, R * 0.62, R * 0.09, R * 0.07, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#ffffff'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * R * 0.42, R * 1.02); g.lineTo(d * R * 0.32, R * 1.36); g.lineTo(d * R * 0.2, R * 1.1); g.fill(); }
    g.strokeStyle = '#ffe066'; g.lineWidth = 4; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * R * 0.55, R * 0.72); g.quadraticCurveTo(d * R * 1.3, R * 0.8, d * R * 1.3, R * 0.2); g.stroke(); } // 수염
    return cv;
  });
}
/** 검은 구멍: 돌아가는 소용돌이 */
function drawHole(g: G, h: Hole, t: number) {
  const m = Math.min(1, (t - h.t) / 450) * Math.min(1, Math.max(0, h.end - t) / 350); if (m <= 0) return; const R = 10.5 * m;
  g.save(); g.translate(h.x, h.y); const q = g.createRadialGradient(0, 0, R * 0.25, 0, 0, R * 1.5); q.addColorStop(0, '#000'); q.addColorStop(0.42, '#1a0533'); q.addColorStop(0.6, 'rgba(204,93,232,.75)'); q.addColorStop(1, 'rgba(120,60,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R * 1.5, 0, TAU); g.fill();
  g.rotate((t / 1000) * 3.4 * h.dir); g.strokeStyle = '#f3d9fa'; g.lineWidth = 0.7; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { g.rotate(TAU / 3); g.beginPath(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * 2.2 * h.dir; const r = R * (0.45 + 0.75 * (i / 8)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  g.restore();
}

/** 울퉁불퉁한 바위. 왼쪽 위에서 빛이 온다 */
function rockSprite(mk: MakeCanvas, k: keyof typeof SKIN, v: number): HTMLCanvasElement {
  return cached(`${k}${v}`, () => {
    const S = k === 'giant' ? 220 : 96; const c = mk(S, S); const g = c.getContext('2d') as G; const R = S * 0.43; const id = v * 31 + k.length * 7;
    const path = () => { g.beginPath(); const n = k === 'giant' ? 15 : 10; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; const r = R * (0.84 + 0.16 * noise(id + (i % n))); const x = Math.cos(a) * r; const y = Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
    g.translate(S / 2, S / 2);
    const [light, base, dark] = SKIN[k];
    if (k === 'giant' || k === 'shard') { g.shadowColor = '#ff6b35'; g.shadowBlur = S * 0.07; }
    const grad = g.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.1, 0, 0, R * 1.15);
    grad.addColorStop(0, light); grad.addColorStop(0.55, base); grad.addColorStop(1, dark);
    path(); g.fillStyle = grad; g.fill(); g.shadowBlur = 0;
    g.save(); path(); g.clip();
    for (let i = 0; i < (k === 'giant' ? 8 : 4); i++) { // 구덩이
      const a = noise(id + 40 + i) * TAU; const d = noise(id + 60 + i) * R * 0.75; const r = R * (0.1 + 0.15 * noise(id + 80 + i)); const x = Math.cos(a) * d; const y = Math.sin(a) * d;
      g.fillStyle = dark; g.globalAlpha = 0.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = light; g.globalAlpha = 0.5; g.lineWidth = r * 0.22; g.beginPath(); g.arc(x, y, r, 0.2, 2.6); g.stroke();
    }
    if (k === 'giant') { // 달아오른 금
      g.globalAlpha = 0.95; g.strokeStyle = '#ffd43b'; g.lineWidth = 3.5; g.shadowColor = '#ff922b'; g.shadowBlur = 14; g.lineJoin = 'round';
      for (let i = 0; i < 4; i++) { let a = noise(id + 120 + i) * TAU; let x = 0; let y = 0; g.beginPath(); g.moveTo(0, 0); for (let q = 0; q < 5; q++) { a += (noise(id + 140 + i * 9 + q) - 0.5) * 1.3; x += Math.cos(a) * R * 0.24; y += Math.sin(a) * R * 0.24; g.lineTo(x, y); } g.stroke(); }
    }
    g.restore();
    return c;
  });
}

/** 별밭 한 겹 */
function starTile(mk: MakeCanvas, layer: number): HTMLCanvasElement {
  return cached(`s${layer}`, () => {
    const c = mk(256, 256); const g = c.getContext('2d') as G; const n = [70, 34, 14][layer];
    for (let i = 0; i < n; i++) {
      const x = noise(i * 3.1 + layer * 50) * 256; const y = noise(i * 5.7 + layer * 90) * 256; const r = [0.7, 1.1, 1.7][layer] * (0.7 + 0.6 * noise(i + 9));
      g.globalAlpha = 0.45 + 0.55 * noise(i * 1.7); g.fillStyle = ['#ffffff', '#bcd4ff', '#ffe3c2'][i % 3]; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      if (layer === 2) { g.globalAlpha *= 0.4; g.fillRect(x - 5, y - 0.4, 10, 0.8); g.fillRect(x - 0.4, y - 5, 0.8, 10); }
    }
    return c;
  });
}

export function drawSpace(g: G, w: number, h: number, t: number, hot: number, mk: MakeCanvas, full: boolean, board = 0) {
  const sky = SPACE[board] ?? SPACE[0]; const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, sky[0]); bg.addColorStop(0.55, sky[1]); bg.addColorStop(1, hot > 0.7 ? '#5c1f4a' : sky[2]);
  g.fillStyle = bg; g.fillRect(-20, -20, w + 40, h + 40);
  for (const [fx, fy, r, c] of [[0.2, 0.3, 0.55, 'rgba(120,80,255,.26)'], [0.85, 0.6, 0.6, hot > 0.5 ? 'rgba(255,90,90,.24)' : 'rgba(60,190,255,.2)']] as const) {
    const R = Math.max(w, h) * r; const n = g.createRadialGradient(w * fx, h * fy, 0, w * fx, h * fy, R); n.addColorStop(0, c); n.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = n; g.fillRect(-20, -20, w + 40, h + 40);
  }
  // 고리 달린 행성이 천천히 지나간다
  const py = h * 0.18 + (t / 1000) * 3.2; const pr = Math.min(w, h) * 0.12;
  g.save(); g.translate(w * 0.82, py); g.rotate(-0.35); g.globalAlpha = 0.42;
  g.strokeStyle = '#e8c9ff'; g.lineWidth = pr * 0.14; g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, Math.PI, TAU); g.stroke();
  const pg = g.createRadialGradient(-pr * 0.4, -pr * 0.4, pr * 0.1, 0, 0, pr); pg.addColorStop(0, '#ffd8a8'); pg.addColorStop(0.6, '#e8748c'); pg.addColorStop(1, '#5f2a68'); g.fillStyle = pg; g.beginPath(); g.arc(0, 0, pr, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, 0, Math.PI); g.stroke(); g.restore(); g.globalAlpha = 1;
  const speed = 1 + hot * 2.2;
  for (let l = 0; l < (full ? 3 : 2); l++) { const tile = starTile(mk, l); const oy = ((t / 1000) * [9, 22, 48][l] * speed) % 256; for (let y = -256 + oy; y < h; y += 256) for (let x = 0; x < w; x += 256) g.drawImage(tile, x, y); }
}

function star(g: G, x: number, y: number, r: number, spin: number) {
  g.save(); g.translate(x, y); g.rotate(spin); g.shadowColor = '#ffe066'; g.shadowBlur = r * 3; g.fillStyle = '#ffe066'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const q = i % 2 ? r * 0.5 : r * 1.15; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath(); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#fff7d1'; g.lineWidth = r * 0.16; g.stroke(); g.restore();
}

function comet(g: G, m: Rock, x: number, y: number) {
  const v = Math.hypot(m.vx, m.vy); const ux = m.vx / v; const uy = m.vy / v; const len = 34;
  const tail = g.createLinearGradient(x, y, x - ux * len, y - uy * len); tail.addColorStop(0, 'rgba(150,230,255,.95)'); tail.addColorStop(0.4, 'rgba(90,150,255,.45)'); tail.addColorStop(1, 'rgba(90,120,255,0)');
  g.fillStyle = tail; g.beginPath(); g.moveTo(x - uy * m.r, y + ux * m.r); g.lineTo(x - ux * len, y - uy * len); g.lineTo(x + uy * m.r, y - ux * m.r); g.fill();
  const c = g.createRadialGradient(x, y, 0, x, y, m.r * 1.3); c.addColorStop(0, '#ffffff'); c.addColorStop(0.5, '#a5e9ff'); c.addColorStop(1, 'rgba(80,160,255,.1)'); g.fillStyle = c; g.beginPath(); g.arc(x, y, m.r * 1.3, 0, TAU); g.fill();
}

/** 우주선: 둥근 몸통 · 날개 · 창. tilt 는 옆으로 기운 만큼 */
export function drawShip(g: G, x: number, y: number, tilt: number, t: number, o: { ghost?: boolean; shield?: boolean; color?: string } = {}) {
  const s = SHIP_R * 2.1;
  g.save(); g.translate(x, y); g.rotate(tilt * 0.35); if (o.ghost) g.globalAlpha = 0.35 + 0.35 * Math.sin(t / 45);
  const f = s * (0.9 + 0.35 * Math.sin(t / 28) + 0.2 * Math.sin(t / 11));
  const fg = g.createLinearGradient(0, s * 0.8, 0, s * 0.8 + f * 1.5); fg.addColorStop(0, '#fff3bf'); fg.addColorStop(0.35, '#ff922b'); fg.addColorStop(1, 'rgba(255,60,60,0)');
  for (const q of [-0.36, 0.36]) { g.fillStyle = fg; g.beginPath(); g.moveTo(s * (q - 0.2), s * 0.75); g.quadraticCurveTo(s * q, s * 0.8 + f * 1.9, s * (q + 0.2), s * 0.75); g.fill(); }
  g.fillStyle = o.color ?? '#ff6b6b'; g.beginPath(); g.moveTo(-s * 0.35, -s * 0.1); g.lineTo(-s * 1.12, s * 0.75); g.lineTo(-s * 0.3, s * 0.7); g.moveTo(s * 0.35, -s * 0.1); g.lineTo(s * 1.12, s * 0.75); g.lineTo(s * 0.3, s * 0.7); g.fill();
  const b = g.createLinearGradient(-s * 0.55, 0, s * 0.55, 0); b.addColorStop(0, '#ffffff'); b.addColorStop(0.55, '#dbe4ff'); b.addColorStop(1, '#91a7ff'); g.fillStyle = b;
  g.beginPath(); g.moveTo(0, -s * 1.3); g.quadraticCurveTo(s * 0.62, -s * 0.45, s * 0.46, s * 0.8); g.lineTo(-s * 0.46, s * 0.8); g.quadraticCurveTo(-s * 0.62, -s * 0.45, 0, -s * 1.3); g.fill();
  const win = g.createRadialGradient(-s * 0.1, -s * 0.38, 0, 0, -s * 0.3, s * 0.32); win.addColorStop(0, '#e7f5ff'); win.addColorStop(1, '#1c7ed6'); g.fillStyle = win; g.beginPath(); g.arc(0, -s * 0.3, s * 0.27, 0, TAU); g.fill();
  g.restore();
  if (o.shield) { g.save(); g.globalAlpha = 0.55 + 0.2 * Math.sin(t / 120); const sg = g.createRadialGradient(x, y, s * 0.8, x, y, s * 1.9); sg.addColorStop(0, 'rgba(99,230,190,.05)'); sg.addColorStop(0.85, 'rgba(99,230,190,.5)'); sg.addColorStop(1, 'rgba(99,230,190,0)'); g.fillStyle = sg; g.beginPath(); g.arc(x, y, s * 1.9, 0, TAU); g.fill(); g.restore(); }
}

export interface MeteorFx { ps: Particles; tilt: number; flash: number; banner: { text: string; at: number } | null; color?: string }

/** 한 장면. 판(100×130)을 화면 가운데에 맞춰 넣는다 */
export function drawMeteor(g: G, w: number, h: number, c: MeteorCourse, run: MeteorRun, t: number, fx: MeteorFx, mk: MakeCanvas) {
  const k = Math.min(w / FIELD_W, h / FIELD_H); const ox = (w - FIELD_W * k) / 2; const oy = (h - FIELD_H * k) / 2;
  const hot = Math.min(1, t / c.ms);
  g.save(); if (fx.ps.shake > 0) fx.ps.jolt(g);
  drawSpace(g, w, h, t, hot, mk, fx.ps.full, c.board);
  g.translate(ox, oy); g.scale(k, k);
  if (ox > 6 || oy > 6) { g.strokeStyle = 'rgba(160,190,255,.35)'; g.lineWidth = 0.5; g.strokeRect(0, 0, FIELD_W, FIELD_H); }
  g.save(); g.beginPath(); g.rect(0, 0, FIELD_W, FIELD_H); g.clip();
  for (const o of c.holes ?? []) if (t > o.t && t < o.end) drawHole(g, o, t);
  // 혜성 경고 줄
  for (let i = run.first; i < c.rocks.length; i++) {
    const m = c.rocks[i]; if (m.t > t + WARN_MS) break;
    if (m.k !== 'comet' || t >= m.t) continue;
    const p = 1 - (m.t - t) / WARN_MS; const x2 = m.x + (m.vx * (FIELD_H + 6)) / m.vy;
    g.globalAlpha = (0.25 + 0.35 * Math.abs(Math.sin(p * 14))) * Math.min(1, p * 5); g.strokeStyle = '#ff4d4d'; g.lineWidth = 5.5; g.beginPath(); g.moveTo(m.x, -6); g.lineTo(x2, FIELD_H); g.stroke();
    g.globalAlpha = 0.95; g.fillStyle = '#ff6b6b'; g.font = '900 8px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', m.x + (m.vx * 12) / m.vy, 7);
  }
  g.globalAlpha = 1;
  for (let i = run.first; i < c.rocks.length; i++) {
    const m = c.rocks[i]; if (m.t > t) break;
    if (!rockAlive(m, t) || (run.seen[m.id] === 2 && !isRock(m))) continue;
    const x = rockX(m, t); const y = rockY(m, t);
    if (m.k === 'star') star(g, x, y + Math.sin(t / 200 + m.id) * 0.8, m.r * 0.8, Math.sin(t / 300 + m.id) * 0.4);
    else if (m.k === 'shield') { g.save(); g.shadowColor = '#63e6be'; g.shadowBlur = 14; g.fillStyle = 'rgba(99,230,190,.35)'; g.strokeStyle = '#c3fae8'; g.lineWidth = 0.7; g.beginPath(); g.arc(x, y, m.r, 0, TAU); g.fill(); g.stroke(); g.restore(); g.font = '5.6px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('🛡', x, y + 0.4); }
    else if (m.k === 'comet') comet(g, m, x, y);
    else if (m.k === 'shard' && m.c !== undefined) { const s = m.r * 4.2; g.drawImage(sparkSprite(mk, m.c), x - s / 2, y - s / 2, s, s); }
    else if (m.k === 'shell') { // 불꽃탄: 심지가 타는 동그란 탄
      const left = m.end ? Math.max(0, (m.end - t) / 900) : 1; const s = m.r * 4.2 * (1 + 0.18 * Math.sin(t / 45) * (1 - Math.min(1, left))); g.drawImage(sparkSprite(mk, m.c ?? 1), x - s / 2, y - s / 2, s, s); g.strokeStyle = SPARK[m.c ?? 1]; g.globalAlpha = 0.55; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y - m.r); g.lineTo(x + Math.sin(t / 60) * 1.2, y - m.r * 3.6); g.stroke(); g.globalAlpha = 1;
    } else if (m.k === 'head' || m.k === 'body') { // 가는 쪽을 본다
      const turn = -Math.atan2((m.a ?? 0) * (m.w ?? 0) * Math.cos(((m.w ?? 0) * (t - m.t)) / 1000), m.vy); const s = m.r * (m.k === 'head' ? 3.5 : 2.4); g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(m.k === 'head' ? headSprite(mk) : bodySprite(mk), -s / 2, -s / 2, s, s); g.restore();
    }
    else {
      const big = m.k === 'giant'; const near = big && m.end ? Math.max(0, 1 - (m.end - t) / 700) : 0;
      if (m.k === 'pebble' || m.k === 'shard') { // 뒤로 흩어지는 꼬리
        const v = Math.hypot(m.vx, m.vy); const ux = m.vx / v; const uy = m.vy / v; const len = 5 + v * 0.09;
        const tail = g.createLinearGradient(x, y, x - ux * len, y - uy * len); tail.addColorStop(0, m.k === 'shard' ? 'rgba(255,150,60,.6)' : 'rgba(255,216,168,.42)'); tail.addColorStop(1, 'rgba(255,190,120,0)');
        g.fillStyle = tail; g.beginPath(); g.moveTo(x - uy * m.r * 0.8, y + ux * m.r * 0.8); g.lineTo(x - ux * len, y - uy * len); g.lineTo(x + uy * m.r * 0.8, y - ux * m.r * 0.8); g.fill();
      }
      g.save(); g.translate(x + (near ? Math.sin(t * 0.9) * near * 0.8 : 0), y); g.rotate(m.k === 'wall' ? m.id : (t / 1000) * (big ? 0.25 : 1 + (m.id % 5) * 0.35) * (m.id % 2 ? 1 : -1) + m.id); const s = (m.r / 0.43) * (1 + near * 0.06);
      g.drawImage(rockSprite(mk, m.k as keyof typeof SKIN, m.id % 6), -s / 2, -s / 2, s, s);
      if (near > 0) { g.globalAlpha = near * 0.5 * Math.abs(Math.sin(t / 40)); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, m.r * 0.9, 0, TAU); g.fill(); }
      g.restore();
    }
  }
  if (run.hp > 0) drawShip(g, run.x, run.y, fx.tilt, t, { ghost: t < run.safe && run.over === null, shield: run.shield, color: fx.color });
  fx.ps.draw(g);
  g.restore();
  // 가슴이 하나 남으면 가장자리가 붉게
  const red = Math.max(fx.flash, run.hp === 1 && run.over === null ? 0.22 + 0.14 * Math.sin(t / 180) : 0);
  if (red > 0) { const v = g.createRadialGradient(50, 65, 45, 50, 65, 92); v.addColorStop(0, 'rgba(255,40,40,0)'); v.addColorStop(1, `rgba(255,40,40,${red})`); g.fillStyle = v; g.fillRect(0, 0, FIELD_W, FIELD_H); }
  if (fx.banner) {
    const p = (t - fx.banner.at) / 1700;
    if (p >= 0 && p < 1) { const q = p < 0.15 ? p / 0.15 : p > 0.8 ? (1 - p) / 0.2 : 1; g.globalAlpha = q * 0.88; g.fillStyle = '#c92a2a'; g.fillRect(0, 26 - 6.5 * q, FIELD_W, 13 * q); g.globalAlpha = q; g.fillStyle = '#fff'; g.font = '900 6.2px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fx.banner.text, 50 + (1 - Math.min(1, p / 0.15)) * 30, 26.3); }
  }
  g.restore();
}
