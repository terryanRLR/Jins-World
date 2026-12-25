// NPC 카트: 내 카트와 똑같은 셈(drive.ts)을 쓰고, 손만 대신한다. 시드와 시각만 보므로 심판과 모든 폰이 같은 길을 그린다.
// 그래서 심판은 0.5초마다 한 번 자리를 적기만 하고, 폰은 그 사이를 스스로 이어 굴린다 (Firebase 양이 안 는다).
import type { NpcLevel } from '../types';
import { DT, boost, slip, stepKart, yieldTo, SODA_MS, newKart, packKart, unpackKart, type Kart } from './drive';
import { clamp, onLap, placeAt, spotAt, wrapA, type Track } from './track';

/** 바닥에 흘린 참기름 */
export interface Oil { id: number; by: string; S: number; d: number; at: number }
export const OIL_R = 1.5; export const OIL_MS = 25_000;
export type Item = 'soda' | 'oil';
export const ITEMS: Record<Item, { emoji: string; title: string; text: string }> = {
  soda: { emoji: '🥤', title: '흔든 사이다', text: '펑! 앞으로 쭉 나가요' },
  oil: { emoji: '🫙', title: '참기름', text: '뒤에 흘려요. 밟으면 빙글!' },
};

// ═══ NPC 솜씨를 바꾸고 싶으면 여기만 ═══ top 빠르기 배수 · sway 줄이 흔들리는 폭 · slide 미끄럼을 쓰나 · wait 아이템을 들고 있는 시간
const SKILL: Record<NpcLevel, { top: number; sway: number; slide: number; wait: number }> = {
  easy: { top: 0.83, sway: 2.6, slide: 0, wait: 4_500 },
  normal: { top: 0.93, sway: 1.8, slide: 0.3, wait: 2_500 },
  hard: { top: 0.975, sway: 1.1, slide: 1, wait: 1_200 },
};
export const hash = (...n: number[]): number => { let h = 2166136261; for (const x of n) { h = Math.imul(h ^ (Math.round(x) | 0), 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 16), 2246822507); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

export interface Bot { k: Kart; /** 든 아이템 (0 없음 · 1 사이다 · 2 참기름) · 든 때 · 지금까지 지나간 바구니 줄 */ it: number; got: number; row: number; /** 앞뒤 사람과 맞추는 배수 */ pace: number }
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
/** 바구니에서 나온 것. 앞선 사람은 참기름이, 뒤처진 사람은 사이다가 잘 나온다 */
export const drawItem = (seed: number, seat: number, row: number, place: number, of: number, hinder: boolean): Item => (hinder && hash(seed, seat, row, 77) < 0.62 - 0.44 * (of > 1 ? (place - 1) / (of - 1) : 0.5) ? 'oil' : 'soda');

export interface BotEnv { t: Track; seed: number; items: boolean; hinder: boolean; goal: number }
export interface BotSeat { id: string; n: number; level: NpcLevel; b: Bot }
export interface BotNews { oils: { by: string; S: number; d: number; at: number }[]; hits: number[]; goals: Record<string, number> }

/** NPC 여럿을 T(출발부터 지난 ms) 에서 한 걸음 */
export function stepBots(env: BotEnv, list: BotSeat[], T: number, oils: Oil[], news?: BotNews): void {
  const { t, seed } = env;
  for (const { id, n, level, b } of list) {
    const k = b.k; const q = SKILL[level]; const was = k.S; const lane = Math.floor(k.S / 45);
    // 줄: 굽이 안쪽으로 붙고, 45미터마다 조금씩 다른 곳을 노린다. 참기름이 보이면 비킨다
    const see = 7 + k.v * 0.5; const spot = spotAt(t, k.S + see); const mix = (onLap(t, k.S) % 45) / 45; const sway = (hash(seed, n, lane) * (1 - mix) + hash(seed, n, lane + 1) * mix - 0.5) * 2 * q.sway;
    let d = clamp(spot.k * 55, -2.6, 2.6) + sway + ((n % 4) - 1.5) * 0.5; for (const o of oils) { const ds = o.S - onLap(t, k.S); const f = ds < -t.len / 2 ? ds + t.len : ds; if (f > 0 && f < 16 && Math.abs(o.d - k.d) < 2 && hash(seed, o.id, n) < (level === 'hard' ? 0.8 : level === 'normal' ? 0.55 : 0.25)) d = k.d + (k.d >= o.d ? 2.6 : -2.6); }
    d = clamp(d, -t.half + 0.8, t.half - 0.8); const p = placeAt(t, k.S + see, d); const e = wrapA(Math.atan2(p.y - k.y, p.x - k.x) - k.a); const bend = Math.abs(spotAt(t, k.S + 9).k) > 1 / 38;
    const slide = q.slide > 0 && bend && (k.dr !== 0 || hash(seed, n, lane, 5) < q.slide);
    stepKart(t, k, { steer: clamp(e * 3.2, -1, 1), slide }, q.top * (0.97 + 0.06 * hash(seed, n, 3)) * b.pace);
    if (env.items) {
      const row = rowsPast(t, k.S); if (row > b.row) { b.row = row; if (!b.it && onBox(k.d)) { b.it = drawItem(seed, n, row, 1, 1, env.hinder) === 'oil' ? 2 : 1; b.got = T; } }
      if (b.it && T - b.got > q.wait * (0.7 + 0.9 * hash(seed, n, b.row, 9)) && k.sp <= 0) {
        if (b.it === 1 && !bend) { boost(k, SODA_MS); b.it = 0; } else if (b.it === 2) { news?.oils.push({ by: id, S: onLap(t, k.S - 2.6), d: k.d, at: T }); b.it = 0; }
      }
      for (const o of oils) if (o.by !== id && hitOil(t, k, o) && slip(k)) news?.hits.push(o.id);
    }
    if (news && was < env.goal && k.S >= env.goal) news.goals[id] = Math.round(T + DT * ((env.goal - was) / Math.max(1e-6, k.S - was)));
  }
  for (const a of list) for (const c of list) if (a !== c) yieldTo(t, a.b.k, c.b.k.S, c.b.k.d);
}
export const hitOil = (t: Track, k: Kart, o: Oil): boolean => { let ds = Math.abs(onLap(t, k.S) - o.S); if (ds > t.len / 2) ds = t.len - ds; return ds < OIL_R && Math.abs(k.d - o.d) < OIL_R; };
