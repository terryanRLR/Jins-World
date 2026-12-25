// 길마다 다른 세상: 색 · 하늘 · 길가에 놓인 것 · 날리는 것. 새 길을 만들면 여기에 한 벌을 더하고 track.ts 의 look 에 이름을 적는다.
import { hash } from '../../engine/kart/bot';
import { placeAt, type Track } from '../../engine/kart/track';
import { bench, cabin, crates, flowers, lamp, pine, pinwheel, snowman, stall, tent, tree, type Pic } from './pics';

export interface Theme {
  emoji: string;
  /** 위 · 가운데 · 지평선 */
  sky: [string, string, string]; hills: [string, string]; field: [string, string, string];
  sun: { a: number; up: number; size: number; core: string; glow: string } | null; cloud: number; stars: boolean;
  road: [string, string]; curb: [string, string]; grass: [string, string]; dash: string; fence: [string, string];
  gate: { text: string; post: string; board: string; ink: string };
  /** 날리는 것 */
  air: 'petal' | 'snow' | 'glow' | null;
  /** 밤: 카트 앞을 비추고 길 위에 등을 매단다 */
  night: boolean;
  /** 길 옆 물 (한 바퀴에서의 자리들) */
  water: [number, number][];
}
export const THEMES: Record<Track['look'], Theme> = {
  dawn: { emoji: '🥬', sky: ['#5f8fd6', '#a9cdef', '#ffe3bd'], hills: ['#9db7d6', '#7fa38f'], field: ['#a4c79a', '#79b862', '#6aa955'], sun: { a: 0.35, up: 0.2, size: 0.055, core: '#fff8e1', glow: '255,232,170' }, cloud: 0.75, stars: false, road: ['#6d6880', '#66617a'], curb: ['#fff4dc', '#ef6f53'], grass: ['#9ad17b', '#8dc76f'], dash: 'rgba(255,244,220,.5)', fence: ['#f1dcb0', '#a5713d'], gate: { text: '🥬 새벽시장 🐟', post: '#c2410c', board: '#fff4dc', ink: '#c2410c' }, air: null, night: false, water: [] },
  spring: { emoji: '🌸', sky: ['#4aa3e8', '#a6dcff', '#fff0f6'], hills: ['#b9cdf0', '#e3b3c8'], field: ['#c2dfa0', '#8fcf6c', '#77bb58'], sun: { a: 1.2, up: 0.27, size: 0.05, core: '#fffdf0', glow: '255,244,190' }, cloud: 0.95, stars: false, road: ['#8d7f86', '#857780'], curb: ['#ffffff', '#f783ac'], grass: ['#a9dc82', '#9bd274'], dash: 'rgba(255,255,255,.6)', fence: ['#ffffff', '#e8879f'], gate: { text: '🌸 벚꽃 둑길 🌸', post: '#e64980', board: '#fff0f6', ink: '#c2255c' }, air: 'petal', night: false, water: [[0.88, 1], [0, 0.17]] },
  night: { emoji: '🏮', sky: ['#120f33', '#2c2260', '#7a3f7d'], hills: ['#2a2350', '#1c1a3b'], field: ['#2d3a55', '#1f3a3c', '#17302f'], sun: { a: 0.9, up: 0.25, size: 0.06, core: '#fff6d6', glow: '255,240,190' }, cloud: 0.12, stars: true, road: ['#443f63', '#3e395c'], curb: ['#ffd43b', '#e64980'], grass: ['#2c5148', '#284a43'], dash: 'rgba(255,236,150,.75)', fence: ['#ffb84d', '#5b3a63'], gate: { text: '🏮 달밤 야시장 🍢', post: '#c92a2a', board: '#3b1d4a', ink: '#ffe066' }, air: 'glow', night: true, water: [] },
  snow: { emoji: '⛄', sky: ['#7fa9d9', '#c6def3', '#fdf3ea'], hills: ['#dbe7f6', '#b8cde6'], field: ['#e6effa', '#dce9f7', '#cbdcf0'], sun: { a: -0.5, up: 0.16, size: 0.05, core: '#ffffff', glow: '255,240,220' }, cloud: 0.85, stars: false, road: ['#8f9bb8', '#8793b1'], curb: ['#ffffff', '#339af0'], grass: ['#f4f8fe', '#e9f1fb'], dash: 'rgba(255,255,255,.75)', fence: ['#ffffff', '#8a6a52'], gate: { text: '⛄ 눈꽃 마을 🍠', post: '#1864ab', board: '#f1f8ff', ink: '#1864ab' }, air: 'snow', night: false, water: [] },
};

export interface Prop { x: number; y: number; w: number; h: number; pic: (clock: number) => Pic }
const props = new Map<string, Prop[]>();
/** 길가에 놓인 것들. 자리는 길마다 늘 같다 */
export function propsOf(t: Track): Prop[] {
  let l = props.get(t.id); if (l) return l; l = []; const out = t.half + t.edge; const wet = (z: number) => THEMES[t.look].water.some(([a, b]) => z >= a - 0.01 && z <= b + 0.01);
  const put = (s: number, d: number, w: number, h: number, p: Prop['pic']) => { const q = placeAt(t, s, d); // 굽이 안쪽에서 다른 길 위에 서지 않게
    for (let i = 0; i < t.n; i += 2) if (Math.hypot(q.x - t.xs[i], q.y - t.ys[i]) < out + 0.8 + w * 0.3) return; l!.push({ x: q.x, y: q.y, w, h, pic: p }); };
  const gap = t.look === 'dawn' ? 7.5 : 7; for (let s = 0, i = 0; s < t.len; s += gap, i++) for (const e of [-1, 1]) {
    const r = hash(i, e + 3, 11); const z = s / t.len; const k = hash(i, e, 5); const m = hash(i, e, 6);
    if (t.look === 'dawn') {
      const shop = z < 0.17 || z > 0.86 || (z > 0.42 && z < 0.6); if (i % 4 === 0) put(s + 3, e * (out + 1.2), 2.8, 5.6, () => lamp()); if (shop && r < 0.72) { const n = Math.floor(k * 4); put(s, e * (out + 3.2), 6.4, 5.1, () => stall(n)); } else if (r < 0.8) { const n = m < 0.2 ? 2 : hash(i, e, 7) < 0.5 ? 0 : 1; put(s, e * (out + 2.6 + r * 5), 5 + r * 2.4, 6.4 + r * 3, () => tree(n)); } else if (r < 0.92) put(s, e * (out + 1.6), 2.6, 1.95, crates);
    } else if (t.look === 'spring') {
      if (e < 0 && wet(z)) { if (i % 2) put(s, -(out + 1.7), 3.6, 1.5, () => flowers(i % 3)); continue; }
      if (i % 5 === 2) put(s + 3, e * (out + 1.1), 1.9, 3.8, (c) => pinwheel(Math.floor(c / 60) % 4)); if (r < 0.66) { const n = m < 0.85 ? 2 + Math.floor(k * 2) : 1; put(s, e * (out + 2.8 + k * 3.4), 7 + m * 2.4, 8.4 + m * 3, () => tree(n)); if (k > 0.6) put(s + 2, e * (out + 11), 8, 10, () => tree(3)); } else if (r < 0.88) put(s, e * (out + 1.7), 3.6, 1.5, () => flowers(Math.floor(k * 3))); else put(s, e * (out + 1.5), 2.8, 1.65, bench);
    } else if (t.look === 'night') {
      if (i % 3 === 0) put(s + 3, e * (out + 1.1), 2.9, 5.8, () => lamp(true)); if (r < 0.7) { const n = Math.floor(k * 5); put(s, e * (out + 3.5), 6.8, 5.6, () => tent(n)); } else if (r < 0.9) put(s, e * (out + 3 + k * 4), 6 + m * 2, 7.5 + m * 3, () => tree(4)); else put(s, e * (out + 1.6), 2.6, 1.95, crates);
    } else {
      if (i % 5 === 0) put(s + 3, e * (out + 1.1), 2.9, 5.8, () => lamp()); if (r < 0.6) { put(s, e * (out + 2.4 + k * 4), 5 + m * 2.4, 7 + m * 3.6, () => pine(i % 2)); if (m > 0.5) put(s + 3, e * (out + 10), 7, 10, () => pine((i + 1) % 2)); } else if (r < 0.78) { const n = Math.floor(k * 3); put(s, e * (out + 5), 8.4, 6.9, () => cabin(n)); } else if (r < 0.92) put(s, e * (out + 1.8), 1.9, 2.75, snowman); else put(s, e * (out + 1.6), 2.6, 1.95, crates);
    }
  }
  props.set(t.id, l); return l;
}
