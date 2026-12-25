// NPC 카트: 내 카트와 똑같은 셈(drive.ts)을 쓰고, 손만 대신한다. 시드와 시각만 보므로 심판과 모든 폰이 같은 길을 그린다.
// 그래서 심판은 0.5초마다 한 번 자리를 적기만 하고, 폰은 그 사이를 스스로 이어 굴린다 (Firebase 양이 안 는다).
import type { NpcLevel } from '../types';
import { CHILI_MS, DT, UMBRELLA_MS, boost, stepKart, strike, takeOff, yieldTo, SODA_MS, newKart, packKart, unpackKart, type Kart } from './drive';
import { clamp, onLap, placeAt, spotAt, wrapA, type Track } from './track';

/** 길에 놓인 것: 흘린 참기름, 또는 굴러가는 수박 (k = 구르는 빠르기의 배수, 경주의 빠르기와 같다). 수박은 S 에서 떠나 길을 따라 구른다 */
export interface Oil { id: number; by: string; S: number; d: number; at: number; k?: number }
/** 양파를 썰었다: to 의 사람들이 눈물이 난다 */
export interface Onion { id: number; by: string; at: number; to: string[] }
export const OIL_R = 1.5; export const OIL_MS = 25_000; export const MELON_V = 33; export const MELON_MS = 3_600;
/** 눈물이 나는 시간 · 한 번 울고 나면 이만큼은 또 안 운다 */
export const ONION_MS = 3_200; export const ONION_REST = 9_000;
export type Item = 'soda' | 'oil' | 'chili' | 'umbrella' | 'kite' | 'melon' | 'onion';
/** 차례는 NPC 가 든 것의 번호로도 쓴다 (1부터). 새 아이템은 끝에. w 는 나오는 무게: 1등일 때 · 꼴찌일 때. rude 는 남을 방해하는 것(과 그것을 막는 것) */
export const ITEMS: Record<Item, { emoji: string; title: string; text: string; w: [number, number]; rude?: true }> = {
  soda: { emoji: '🥤', title: '흔든 사이다', text: '펑! 앞으로 쭉 나가요', w: [2.2, 2.6] },
  oil: { emoji: '🫙', title: '참기름', text: '뒤에 흘려요. 밟으면 빙글!', w: [3, 0.9], rude: true },
  chili: { emoji: '🌶️', title: '청양고추', text: '세 번 나눠서 화끈하게 달려요', w: [0.6, 2.4] },
  umbrella: { emoji: '☂️', title: '장우산', text: '9초 동안 방해를 한 번 막아요', w: [2.4, 0.5], rude: true },
  kite: { emoji: '🪁', title: '방패연', text: '연을 타고 저절로 날아가요', w: [-1.6, 2] },
  melon: { emoji: '🍉', title: '굴러가는 수박', text: '앞으로 굴려요. 맞으면 빙글!', w: [0.9, 2], rude: true },
  onion: { emoji: '🧅', title: '매운 양파', text: '앞선 사람들 눈에 눈물이 핑!', w: [-0.4, 1.4], rude: true },
};
export const ITEM_IDS = Object.keys(ITEMS) as Item[];
/** 고추는 세 번 */
export const usesOf = (it: Item): number => (it === 'chili' ? 3 : 1);

// ═══ NPC 솜씨를 바꾸고 싶으면 여기만 ═══ top 빠르기 배수 · sway 줄이 흔들리는 폭 · slide 미끄럼을 쓰나 · wait 아이템을 들고 있는 시간
const SKILL: Record<NpcLevel, { top: number; sway: number; slide: number; wait: number }> = {
  easy: { top: 0.83, sway: 2.6, slide: 0, wait: 4_500 },
  normal: { top: 0.93, sway: 1.8, slide: 0.3, wait: 2_500 },
  hard: { top: 0.975, sway: 1.1, slide: 1, wait: 1_200 },
};
export const hash = (...n: number[]): number => { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ (Math.round(x) | 0), 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 2246822507); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

export interface Bot { k: Kart; /** 든 아이템 (0 없음 · ITEM_IDS 의 번호 + 1, 고추는 남은 번에 10을 곱해 더한다) · 든 때 · 지금까지 지나간 바구니 줄 */ it: number; got: number; row: number; /** 앞뒤 사람과 맞추는 배수 */ pace: number }
export const newBot = (t: Track, S: number, d: number): Bot => ({ k: newKart(t, S, d), it: 0, got: 0, row: 0, pace: 1 });
export const packBot = (b: Bot): string => `${packKart(b.k)}_${[b.it, b.got, b.row, Math.round(b.pace * 1000)].map((n) => Math.round(n).toString(36)).join('.')}`;
export function unpackBot(s: string | undefined): Bot | null {
  const [a, b] = (s ?? '').split('_'); const k = unpackKart(a); const v = (b ?? '').split('.').map((x) => parseInt(x, 36));
  return k && v.length === 4 && v.every(Number.isFinite) ? { k, it: v[0], got: v[1], row: v[2], pace: v[3] / 1000 } : null;
}

/** 지금까지 지나간 바구니 줄의 수 (한 바퀴에 boxes 만큼) */
export const rowsPast = (t: Track, S: number): number => (S <= 0 ? 0 : Math.floor(S / t.len) * t.boxes.length + t.boxes.filter((b) => b * t.len <= onLap(t, S)).length);
/** 바구니 줄마다 옆으로 놓인 자리 */
export const BOX_AT = [-3.6, -1.2, 1.2, 3.6]; export const BOX_R = 1.25;
export const onBox = (d: number): boolean => BOX_AT.some((b) => Math.abs(b - d) < BOX_R);
/** 바구니에서 나온 것. 앞선 사람은 막고 흘리는 것이, 뒤처진 사람은 따라잡는 것이 잘 나온다. 방해를 끄면 나만 빨라지는 것만 */
export function drawItem(seed: number, seat: number, row: number, place: number, of: number, hinder: boolean): Item {
  const q = of > 1 ? (place - 1) / (of - 1) : 0.5; const w = ITEM_IDS.map((x) => (ITEMS[x].rude && !hinder ? 0 : Math.max(0, ITEMS[x].w[0] + (ITEMS[x].w[1] - ITEMS[x].w[0]) * q))); let r = hash(seed, seat, row, 77) * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return ITEM_IDS[i]; } return 'soda';
}
/** 지금 있는 자리 (수박은 구른다) · 남아 있는 시간 */
export const oilS = (o: Oil, T: number): number => (o.k ? o.S + (MELON_V * o.k * Math.max(0, T - o.at)) / 1000 : o.S);
export const oilLife = (o: Oil): number => (o.k ? MELON_MS : OIL_MS);
export const cries = (list: Onion[], id: string, T: number): boolean => list.some((o) => T >= o.at && T - o.at < ONION_MS && o.to.includes(id));

export interface BotEnv { t: Track; seed: number; items: boolean; hinder: boolean; goal: number; onions: Onion[]; /** 경주의 빠르기 */ rate: number }
export interface BotSeat { id: string; n: number; level: NpcLevel; b: Bot }
export interface BotNews { oils: Omit<Oil, 'id'>[]; onions: { by: string; at: number }[]; hits: { id: number; to: string; ok: boolean }[]; goals: Record<string, number> }

/** NPC 여럿을 T(출발부터 지난 ms) 에서 한 걸음 */
export function stepBots(env: BotEnv, list: BotSeat[], T: number, oils: Oil[], news?: BotNews): void {
  const { t, seed } = env;
  for (const { id, n, level, b } of list) {
    const k = b.k; const q = SKILL[level]; const was = k.S; const lane = Math.floor(k.S / 45);
    // 줄: 굽이 안쪽으로 붙고, 45미터마다 조금씩 다른 곳을 노린다. 참기름이 보이면 비킨다
    const see = 7 + k.v * 0.5; const spot = spotAt(t, k.S + see); const mix = (onLap(t, k.S) % 45) / 45; const sway = (hash(seed, n, lane) * (1 - mix) + hash(seed, n, lane + 1) * mix - 0.5) * 2 * q.sway;
    let d = clamp(spot.k * 55, -2.6, 2.6) + sway + ((n % 4) - 1.5) * 0.5; for (const o of oils) if (!o.k) { const ds = o.S - onLap(t, k.S); const f = ds < -t.len / 2 ? ds + t.len : ds; if (f > 0 && f < 16 && Math.abs(o.d - k.d) < 2 && hash(seed, o.id, n) < (level === 'hard' ? 0.8 : level === 'normal' ? 0.55 : 0.25)) d = k.d + (k.d >= o.d ? 2.6 : -2.6); }
    d = clamp(d, -t.half + 0.8, t.half - 0.8); const p = placeAt(t, k.S + see, d); const e = wrapA(Math.atan2(p.y - k.y, p.x - k.x) - k.a); const bend = Math.abs(spotAt(t, k.S + 9).k) > 1 / 38;
    const slide = q.slide > 0 && bend && (k.dr !== 0 || hash(seed, n, lane, 5) < q.slide);
    stepKart(t, k, { steer: clamp(e * 3.2, -1, 1), slide }, q.top * (0.97 + 0.06 * hash(seed, n, 3)) * b.pace * (cries(env.onions, id, T) ? 0.9 : 1), true, undefined, env.rate);
    if (env.items) {
      const row = rowsPast(t, k.S); if (row > b.row) { b.row = row; if (!b.it && onBox(k.d) && k.fly <= 0) { const it = drawItem(seed, n, row, 1, 1, env.hinder); b.it = ITEM_IDS.indexOf(it) + 1 + (it === 'chili' ? 30 : 0); b.got = T; } }
      if (b.it && T - b.got > q.wait * (0.7 + 0.9 * hash(seed, n, b.row, 9)) && k.sp <= 0 && k.fly <= 0) switch (ITEM_IDS[(b.it % 10) - 1]) {
        case 'soda': if (!bend) { boost(k, SODA_MS); b.it = 0; } break;
        case 'chili': if (!bend) { boost(k, CHILI_MS, 1); b.it = b.it >= 20 ? b.it - 10 : 0; b.got = T - q.wait * 0.4; } break;
        case 'umbrella': k.sh = UMBRELLA_MS; b.it = 0; break;
        case 'kite': takeOff(k); b.it = 0; break;
        case 'oil': news?.oils.push({ by: id, S: onLap(t, k.S - 2.6), d: k.d, at: T }); b.it = 0; break;
        case 'melon': if (!bend) { news?.oils.push({ by: id, S: onLap(t, k.S + 2.6), d: rollD(t, k.d), at: T, k: env.rate }); b.it = 0; } break;
        case 'onion': news?.onions.push({ by: id, at: T }); b.it = 0; break;
        default: b.it = 0;
      }
      for (const o of oils) if (o.by !== id && hitOil(t, k, o, T)) { const r = strike(k); if (r) news?.hits.push({ id: o.id, to: id, ok: r === 'slip' }); }
    }
    if (news && was < env.goal && k.S >= env.goal) news.goals[id] = Math.round(T + DT * ((env.goal - was) / Math.max(1e-6, k.S - was)));
  }
  for (const a of list) for (const c of list) if (a !== c) yieldTo(t, a.b.k, c.b.k.S, c.b.k.d);
}
/** 수박은 길 안에서만 구른다 */
export const rollD = (t: Track, d: number): number => clamp(d, -t.half + 0.9, t.half - 0.9);
export const hitOil = (t: Track, k: Kart, o: Oil, T = o.at): boolean => { if (o.k && (T < o.at || T - o.at > MELON_MS)) return false; let ds = Math.abs(onLap(t, k.S) - onLap(t, oilS(o, T))); if (ds > t.len / 2) ds = t.len - ds; return ds < OIL_R && Math.abs(k.d - o.d) < OIL_R; };
