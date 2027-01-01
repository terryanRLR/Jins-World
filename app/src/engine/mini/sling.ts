// 🥔 새총 와르르 (오빠 요청 2026-12-25 「투척 게임」): 새총을 당겨 감자를 날리고, 장난꾸러기 꼬마 도깨비가 숨은 탑을 무너뜨린다.
// 번갈아 쏘면 기다리는 시간이 길어서, 모두 같은 탑을 각자 화면에서 한꺼번에 쏜다 (같은 시드 코스). 100초 점수 내기.
// 이름 · 탑 · 도깨비 · 날리는 것 셋은 모두 우리가 지었다. 부딪히고 무너지는 셈은 phys.ts.
import type { MiniLevel } from '../miniMath';
import type { NpcLevel } from '../types';
import { DT, addBall, addBox, addPoly, drop, newWorld, step, wake, type Body, type World } from './phys';
import { picker, type Pick } from './pick';
import { PLAIN, manyFor, type Span } from './span';

export const SL_MS = 100_000;
export const SL_W = 108;
/** 새총에 얹힌 자리 · 당기는 힘의 빠르기 · 아래로 당기는 힘 */
export const SX = 13;
export const SY = 13;
export const SG = 80;
export const V_MIN = 26;
export const V_MAX = 106;
/** 점수: 도깨비 · 무너진 조각 · 다 쫓아내고 남은 것 하나 */
export const IMP_POINT = 100;
export const BLOCK_POINT = 10;
export const LEFT_POINT = 50;
/** 다음 것을 얹는 때 (맞은 뒤 · 안 맞아도) · 탑이 끝나고 다음 탑까지 */
export const LOAD_MS = 650;
export const LOAD_MAX_MS = 2_400;
export const NEXT_MS = 1_500;
/** 다 쏜 뒤 무너지는 것을 기다리는 시간 */
export const LAST_MS = 4_200;

/** p 감자 · h 호박(크고 무겁다) · b 뻥튀기(닿거나 누르면 뻥!) */
export type Ammo = 'p' | 'h' | 'b';
export const AMMO: Record<Ammo, { r: number; heavy: number; name: string }> = { p: { r: 2.5, heavy: 3.6, name: '감자' }, h: { r: 3.9, heavy: 4.2, name: '호박' }, b: { r: 2.7, heavy: 1.6, name: '뻥튀기' } };
/** 뻥튀기가 미는 넓이와 세기 */
export const BANG_R = 17;
export const BANG_V = 74;
/** w 나무 · g 유리 · s 돌 · t 지붕(세모, 나무) */
export type Mat = 'w' | 'g' | 's' | 't';
const MAT: Record<Mat, { heavy: number; rub: number; /** 이보다 센 충격만 아프다 */ from: number; hp: number }> = { w: { heavy: 1, rub: 0.6, from: 26, hp: 46 }, g: { heavy: 0.8, rub: 0.35, from: 13, hp: 12 }, s: { heavy: 2.3, rub: 0.7, from: 60, hp: 400 }, t: { heavy: 0.8, rub: 0.6, from: 26, hp: 46 } };
export const IMP_R = 3.1;
const IMP_FROM = 17;

/** [재료, 가운데 x, 바닥 y, 너비, 높이] */
type Piece = [Mat, number, number, number, number];
export interface Tower { name: string; /** 1 쉬움 · 2 · 3 */ tier: 1 | 2 | 3; ammo: string; blocks: Piece[]; imps: [number, number][] }
const P = 3; // 기둥과 들보의 두께
/** 기둥 둘에 들보 하나: 너비 w, 기둥 높이 h */
const hut = (x: number, y: number, w: number, h: number, post: Mat = 'w', top: Mat = post): Piece[] => [[post, x - w / 2 + P / 2, y, P, h], [post, x + w / 2 - P / 2, y, P, h], [top, x, y + h, w + 1, P]];
const pile = (x: number, y: number, n: number, s: number, m: Mat = 'w'): Piece[] => Array.from({ length: n }, (_, i) => [m, x, y + i * s, s, s]);
const T: Tower[] = [
  { name: '첫 오두막', tier: 1, ammo: 'ppp', blocks: hut(74, 0, 15, 11), imps: [[74, 0], [74, 14]] },
  { name: '상자 셋', tier: 1, ammo: 'pppp', blocks: [...pile(60, 0, 1, 7), ...pile(73, 0, 2, 7), ...pile(87, 0, 3, 7)], imps: [[60, 7], [73, 14], [87, 21]] },
  { name: '유리 온실', tier: 1, ammo: 'ppp', blocks: [...hut(70, 0, 15, 11, 'g'), ...hut(86, 0, 15, 11, 'g')], imps: [[70, 0], [86, 0], [78, 14]] },
  { name: '빨래 널기', tier: 1, ammo: 'phb', blocks: [...pile(62, 0, 2, 6), ...pile(88, 0, 2, 6), ['w', 75, 12, 32, P]], imps: [[75, 0], [69, 15], [81, 15]] },
  { name: '이층집', tier: 2, ammo: 'phb', blocks: [...hut(74, 0, 20, 11), ...hut(74, 14, 15, 10), ['t', 74, 27, 16, 7]], imps: [[74, 0], [74, 14]] },
  { name: '유리 탑', tier: 2, ammo: 'pph', blocks: [...hut(76, 0, 14, 10, 'w', 'g'), ...hut(76, 13, 14, 10, 'g', 'w'), ...hut(76, 26, 14, 10, 'g')], imps: [[76, 0], [76, 13], [76, 26]] },
  { name: '돌담 너머', tier: 2, ammo: 'pbpp', blocks: [['s', 58, 0, 5, 22], ...hut(76, 0, 14, 10), ...pile(92, 0, 2, 7)], imps: [[65, 0], [76, 0], [92, 14]] },
  { name: '흔들다리', tier: 2, ammo: 'phbp', blocks: [...pile(60, 0, 3, 6.5), ...pile(94, 0, 3, 6.5), ['w', 67.2, 19.5, 19.4, P], ['w', 86.8, 19.5, 19.4, P], ['w', 77, 0, 3.4, 19.5]], imps: [[69, 22.5], [85, 22.5], [69, 0], [86, 0]] },
  { name: '장독대', tier: 2, ammo: 'php', blocks: [...[64, 72, 80, 88].map((x): Piece => ['w', x, 0, 7, 7]), ...[68, 76, 84].map((x): Piece => ['g', x, 7, 7, 7]), ...[72, 80].map((x): Piece => ['w', x, 14, 7, 7])], imps: [[72, 21], [80, 21], [61.2, 7], [90.8, 7]] },
  { name: '지붕 마을', tier: 2, ammo: 'pphb', blocks: [60, 77, 94].flatMap((x, i): Piece[] => [...hut(x, 0, 13, 9 + i * 2, i === 1 ? 'g' : 'w', 'w'), ['t', x, 12 + i * 2, 14, 7]]), imps: [[60, 0], [77, 0], [94, 0]] },
  { name: '삼층 다락', tier: 3, ammo: 'phbp', blocks: [...hut(76, 0, 24, 10), ['w', 76, 0, P, 10], ...hut(76, 13, 18, 10, 'g', 'w'), ...hut(76, 26, 12, 9), ['t', 76, 38, 13, 7]], imps: [[70, 0], [82, 0], [76, 13], [76, 26]] },
  { name: '돌문', tier: 3, ammo: 'hbph', blocks: [['s', 62, 0, 6, 16], ['s', 84, 0, 6, 16], ['s', 73, 16, 30, 4], ...hut(73, 20, 14, 9), ...pile(97, 0, 2, 7)], imps: [[73, 0], [73, 20], [97, 14], [73, 32]] },
  { name: '쌍둥이 탑', tier: 3, ammo: 'hpbph', blocks: [...hut(62, 0, 12, 12), ...hut(62, 15, 12, 11, 'g'), ...hut(90, 0, 12, 12), ...hut(90, 15, 12, 11, 'g'), ['w', 76, 29, 40, P]], imps: [[62, 0], [62, 15], [90, 0], [90, 15], [76, 32]] },
  { name: '도깨비 창고', tier: 3, ammo: 'bhphb', blocks: [['s', 57, 0, 4, 14], ...hut(72, 0, 16, 11, 's', 'w'), ...hut(90, 0, 16, 11, 's', 'w'), ['g', 72, 14, 7, 7], ['g', 90, 14, 7, 7], ['w', 81, 21, 28, P]], imps: [[72, 0], [90, 0], [81, 14], [76, 24], [86, 24]] },
  { name: '기우뚱 시소', tier: 3, ammo: 'phpb', blocks: [['s', 72, 0, 8, 8], ['w', 72, 8, 34, P], ...pile(60, 11, 2, 6), ...pile(84, 11, 2, 6, 'g'), ...pile(98, 0, 3, 6)], imps: [[72, 11], [60, 23], [84, 23], [98, 18]] },
  // ── 새로 쌓은 열다섯 (0.77.0) ──
  { name: '징검돌', tier: 1, ammo: 'ppp', blocks: [['s', 60, 0, 8, 5], ['s', 75, 0, 8, 10], ['s', 90, 0, 8, 15]], imps: [[60, 5], [75, 10], [90, 15]] },
  { name: '사과 궤짝', tier: 1, ammo: 'pppp', blocks: [...[68, 75.2, 82.4].map((x): Piece => ['w', x, 0, 7, 7]), ...[71.6, 78.8].map((x): Piece => ['w', x, 7, 7, 7])], imps: [[75.2, 14], [60, 0], [92, 0]] },
  { name: '원두막', tier: 1, ammo: 'pph', blocks: [...hut(76, 0, 22, 12), ['w', 76, 0, P, 12]], imps: [[71.2, 0], [80.8, 0], [70, 15], [82, 15]] },
  { name: '화분 가게', tier: 1, ammo: 'pppp', blocks: [62, 77, 92].map((x): Piece => ['g', x, 0, 7, 7]), imps: [[62, 7], [77, 7], [92, 7], [69.5, 0], [84.5, 0]] },
  { name: '우물가', tier: 2, ammo: 'phb', blocks: [['s', 66, 0, 6, 9], ['s', 84, 0, 6, 9], ['w', 66, 9, P, 12], ['w', 84, 9, P, 12], ['w', 75, 21, 24, P], ['t', 75, 24, 22, 8]], imps: [[75, 0], [57, 0], [94, 0]] },
  { name: '세모 피라미드', tier: 2, ammo: 'phpp', blocks: [...[65, 72.2, 79.4, 86.6].map((x): Piece => ['w', x, 0, 7, 7]), ...[72.2, 79.4].map((x): Piece => ['w', x, 7, 7, 7]), ['g', 75.8, 14, 7, 7]], imps: [[65, 7], [86.6, 7], [75.8, 21], [96, 0]] },
  { name: '꼬마 기차', tier: 2, ammo: 'pphb', blocks: [60, 77, 94].flatMap((x, i): Piece[] => [['s', x - 4.4, 0, 3.4, 3.4], ['s', x + 4.4, 0, 3.4, 3.4], ['w', x, 3.4, 14, P], ...(i === 0 ? [['w', x - 2.6, 6.4, 7, 7]] as Piece[] : i === 1 ? [['g', x, 6.4, 7, 7]] as Piece[] : [])]), imps: [[57.4, 13.4], [77, 13.4], [94, 6.4]] },
  { name: '유리 새장', tier: 2, ammo: 'ppb', blocks: [...[62, 74, 86, 98].map((x): Piece => ['g', x, 0, 2.4, 12]), ['w', 80, 12, 40, P]], imps: [[68, 0], [80, 0], [92, 0], [80, 15]] },
  { name: '망루', tier: 2, ammo: 'pph', blocks: [...hut(82, 0, 14, 14), ...hut(82, 17, 13, 12), ['w', 82, 32, 17, P], ...pile(62, 0, 2, 7)], imps: [[82, 0], [82, 17], [82, 35], [62, 14]] },
  { name: '부엌 찬장', tier: 2, ammo: 'pbph', blocks: [...hut(76, 0, 26, 9), ['w', 76, 0, P, 9], ...hut(76, 12, 24, 9), ['g', 68, 24, 6, 6], ['g', 84, 24, 6, 6]], imps: [[70, 0], [82, 0], [76, 12], [76, 24]] },
  { name: '성문', tier: 3, ammo: 'hbph', blocks: [['s', 58, 0, 7, 21], ['s', 94, 0, 7, 21], ['w', 76, 21, 42, P], ...hut(76, 0, 18, 10)], imps: [[76, 0], [76, 13], [64, 24], [88, 24]] },
  { name: '돌지붕 삼층집', tier: 3, ammo: 'hphb', blocks: [...hut(76, 0, 24, 9, 'w', 's'), ...hut(76, 12, 19, 9, 'w', 's'), ...hut(76, 24, 14, 8, 'g', 'w')], imps: [[72, 0], [80, 0], [76, 12], [76, 24], [76, 35]] },
  { name: '유리 궁전', tier: 3, ammo: 'pbph', blocks: [...[60, 77, 94].flatMap((x) => hut(x, 0, 15, 11, 'g')), ...hut(68.5, 14, 14, 10, 'g', 'w'), ...hut(85.5, 14, 14, 10, 'g', 'w')], imps: [[60, 0], [77, 0], [94, 0], [68.5, 14], [85.5, 14]] },
  { name: '돌감옥', tier: 3, ammo: 'hbpb', blocks: [['s', 62, 0, 5, 15], ['s', 78, 0, 5, 15], ['s', 94, 0, 5, 15], ['w', 70, 15, 18, P], ['w', 88.5, 15, 17, P], ...pile(78, 18, 1, 7, 'g')], imps: [[70, 0], [86, 0], [66, 18], [91, 18], [78, 25]] },
  { name: '언덕 위 등대', tier: 3, ammo: 'hpbpp', blocks: [['s', 58, 0, 4, 13], ['w', 80, 0, 15, 9], ['g', 80, 9, 12, 8], ['w', 80, 17, 10, 8], ['g', 80, 25, 9, 7], ...pile(98, 0, 2, 6)], imps: [[80, 32], [66, 0], [91.2, 0], [98, 12]] },
];
export const TOWERS = T;
export interface SlPlan { n: number; tiers: [number, number, number]; more: string; peek: number; tough: number }
/** n 탑의 수(다 못 할 만큼) · more 탑마다 더 주는 것 · peek 미리 보이는 길(날아가는 시간의 몇 배) · tough 단단함 */
const PLAN: Record<MiniLevel, SlPlan> = { easy: { n: 11, tiers: [4, 5, 2], more: 'pp', peek: 0.75, tough: 0.8 }, normal: { n: 12, tiers: [3, 5, 4], more: 'p', peek: 0.42, tough: 1 }, hard: { n: 12, tiers: [2, 5, 5], more: '', peek: 0.22, tough: 1.15 } };
export const slingPlan = (lv: MiniLevel) => PLAN[lv];
/** 이번 판의 탑들: 쉬운 것부터 */
export function slingSet(seed: number, lv: MiniLevel, sp: Span = PLAIN): Tower[] {
  // 긴 판이면 탑이 더 많다. 서른 가지를 다 넘긴 아주 빠른 손에게는 어려운 탑이 덤 없이 한 바퀴 더
  const p = picker(seed); const { tiers, more } = PLAN[lv]; const first = tiers.flatMap((n, i) => p.shuffle(T.filter((t) => t.tier === i + 1)).slice(0, manyFor(n, SL_MS, sp)).map((t) => ({ ...t, ammo: t.ammo + more })));
  if (sp.ms <= SL_MS) return first; const again = p.shuffle(T.filter((t) => t.tier > 1)); while (again.length > 1 && again[0].name === first[first.length - 1].name) again.push(again.shift()!); return [...first, ...again];
}

export type Tag = { k: 'ground' } | { k: 'imp'; hp: number } | { k: 'block'; mat: Mat; w: number; h: number; hp: number; x0: number; y0: number; a0: number; down: boolean } | { k: 'shot'; kind: Ammo; at: number; hitAt: number };
export type SlEvent =
  | { type: 'knock'; mat: Mat | 'imp' | 'ground'; v: number; x: number; y: number } | { type: 'break'; mat: Mat; x: number; y: number; w: number; h: number; a: number } | { type: 'down'; x: number; y: number }
  | { type: 'imp'; x: number; y: number; n: number } | { type: 'bang'; x: number; y: number } | { type: 'gone'; x: number; y: number; kind: Ammo } | { type: 'load' } | { type: 'clear'; left: number } | { type: 'miss' } | { type: 'tower' } | { type: 'end' };
/** 한 사람의 놀이 전부. t 는 놀이를 셈한 ms */
export interface SlRun { k: number; w: World; tag: Map<number, Tag>; ammo: Ammo[]; score: number; cleared: number; t: number; shotAt: number; /** 얹혀 있나 */ ready: boolean; mode: 'play' | 'next' | 'end'; at: number; last: number; /** 당기는 힘 (돌발 규칙 「달나라에서」면 약하다) */ g: number }

export function build(t: Tower, lv: MiniLevel, g0 = SG): Pick2 {
  const w = newWorld(g0); const tag = new Map<number, Tag>(); const g = addBox(w, 400, 40, { x: 60, y: -20, heavy: 0, rub: 0.8 }); tag.set(g.id, { k: 'ground' });
  for (const [mat, x, y, wide, high] of t.blocks) {
    const m = MAT[mat]; const look = { x, y: y + (mat === 't' ? high / 3 : high / 2), heavy: m.heavy, rub: m.rub };
    const b = mat === 't' ? addPoly(w, [[-wide / 2, -high / 3], [wide / 2, -high / 3], [0, (high * 2) / 3]], look) : addBox(w, wide, high, look);
    tag.set(b.id, { k: 'block', mat, w: wide, h: high, hp: m.hp * PLAN[lv].tough, x0: b.x, y0: b.y, a0: 0, down: false });
  }
  // 도깨비는 여덟모라서 데굴데굴 굴러가지 않는다
  for (const [x, y] of t.imps) { const s = IMP_R / Math.cos(Math.PI / 8); const b = addPoly(w, Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + (i * Math.PI) / 4; return [Math.cos(a) * s, Math.sin(a) * s]; }), { x, y: y + IMP_R, heavy: 0.9, rub: 0.7 }); tag.set(b.id, { k: 'imp', hp: 14 * PLAN[lv].tough }); }
  return { w, tag };
}
type Pick2 = { w: World; tag: Map<number, Tag> };
/** 🌙 달나라의 당기는 힘 */
export const MOON_G = 40;
export function startSling(set: Tower[], lv: MiniLevel, g = SG): SlRun { return { k: 0, g, ...build(set[0], lv, g), ammo: [...set[0].ammo] as Ammo[], score: 0, cleared: 0, t: 0, shotAt: -9e9, ready: true, mode: 'play', at: 0, last: 0 }; }
export const speedOf = (pow: number) => V_MIN + (V_MAX - V_MIN) * Math.max(0, Math.min(1, pow));
export const impsLeft = (r: SlRun) => r.w.list.filter((b) => r.tag.get(b.id)?.k === 'imp').length;

/** 새총을 놓는다. (dx, dy) 는 날아가는 쪽, pow 는 0 ~ 1 */
export function shoot(r: SlRun, dx: number, dy: number, pow: number): boolean {
  if (r.mode !== 'play' || !r.ready || !r.ammo.length) return false; const kind = r.ammo.shift()!; const l = Math.hypot(dx, dy) || 1; const v = speedOf(pow); const { r: size, heavy } = AMMO[kind];
  const b = addBall(r.w, size, { x: SX, y: SY, heavy, rub: 0.6, bounce: 0.22, shot: true }); b.vx = (dx / l) * v; b.vy = (dy / l) * v; b.w = -v / 14; r.tag.set(b.id, { k: 'shot', kind, at: r.t, hitAt: -1 }); r.ready = false; r.shotAt = r.t; r.last = r.t; return true;
}
/** 날아가는 뻥튀기가 있나 (누르면 터진다) */
export const poppable = (r: SlRun) => r.w.list.find((b) => { const t = r.tag.get(b.id); return t?.k === 'shot' && t.kind === 'b'; });
export function pop(r: SlRun): SlEvent[] { const b = poppable(r); return b ? bang(r, b) : []; }
function bang(r: SlRun, b: Body): SlEvent[] {
  const out: SlEvent[] = [{ type: 'bang', x: b.x, y: b.y }]; r.tag.delete(b.id); drop(r.w, b); wake(r.w);
  for (const o of [...r.w.list]) {
    if (!o.im) continue; const dx = o.x - b.x; const dy = o.y - b.y; const d = Math.max(1.5, Math.hypot(dx, dy)); if (d > BANG_R) continue; const v = BANG_V * (1 - d / BANG_R) * Math.min(1.25, 0.55 + o.im * 0.9); o.vx += (dx / d) * v; o.vy += (dy / d) * v + v * 0.25; o.w += (dx > 0 ? -1 : 1) * v * 0.04;
    hurt(r, o, v * 1.15, out);
  }
  return out;
}
function hurt(r: SlRun, b: Body, v: number, out: SlEvent[]): void {
  const t = r.tag.get(b.id); if (!t) return;
  if (t.k === 'imp') { if (v > IMP_FROM) t.hp -= v - IMP_FROM; if (t.hp <= 0) { kick(r, b); r.score += IMP_POINT; out.push({ type: 'imp', x: b.x, y: b.y, n: IMP_POINT }); } } else if (t.k === 'block') { const m = MAT[t.mat]; if (v > m.from) t.hp -= v - m.from; if (t.hp <= 0) { fell(r, t, b, out); out.push({ type: 'break', mat: t.mat, x: b.x, y: b.y, w: t.w, h: t.h, a: b.a }); kick(r, b); } }
}
const kick = (r: SlRun, b: Body) => { r.tag.delete(b.id); drop(r.w, b); };
function fell(r: SlRun, t: Extract<Tag, { k: 'block' }>, b: Body, out: SlEvent[]) { if (t.down) return; t.down = true; r.score += BLOCK_POINT; out.push({ type: 'down', x: b.x, y: b.y }); }

/** 한 박자 (1/120초) */
export function stepSling(set: Tower[], r: SlRun, lv: MiniLevel): SlEvent[] {
  const out: SlEvent[] = []; if (r.mode === 'end') return out; r.t += DT * 1000;
  if (r.mode === 'next' && r.t - r.at >= NEXT_MS) {
    if (r.k + 1 >= set.length) { r.mode = 'end'; out.push({ type: 'end' }); return out; }
    r.k++; Object.assign(r, build(set[r.k], lv, r.g)); r.ammo = [...set[r.k].ammo] as Ammo[]; r.mode = 'play'; r.ready = true; r.shotAt = -9e9; r.last = r.t; out.push({ type: 'tower' }); return out;
  }
  for (const h of step(r.w)) {
    const A = r.tag.get(h.a.id); const B = r.tag.get(h.b.id); const s = A?.k === 'shot' ? A : B?.k === 'shot' ? B : null; const o = s === A ? B : A; if (s && s.hitAt < 0) s.hitAt = r.t;
    if (h.v > 9 && o) out.push({ type: 'knock', mat: o.k === 'block' ? o.mat : o.k === 'imp' ? 'imp' : 'ground', v: h.v, x: h.x, y: h.y });
  }
  for (const b of [...r.w.list]) {
    const t = r.tag.get(b.id); if (!t || t.k === 'ground') continue;
    if (t.k === 'shot') {
      if (t.kind === 'b' && t.hitAt >= 0) { out.push(...bang(r, b)); continue; }
      const slow = b.vx * b.vx + b.vy * b.vy < 9; if (b.x > SL_W + 30 || b.x < -30 || b.y < -30 || r.t - t.at > 7_000 || (t.hitAt >= 0 && r.t - t.hitAt > (slow ? 1_100 : 3_600))) { if (b.x < SL_W + 5 && b.x > -5) out.push({ type: 'gone', x: b.x, y: b.y, kind: t.kind }); kick(r, b); } continue;
    }
    if (r.w.zz) continue; hurt(r, b, b.hit, out); if (!r.tag.has(b.id)) continue;
    if (b.x > SL_W + 12 || b.x < -12) { if (t.k === 'imp') { r.score += IMP_POINT; out.push({ type: 'imp', x: Math.min(SL_W - 4, Math.max(4, b.x)), y: b.y, n: IMP_POINT }); } else fell(r, t, b, out); kick(r, b); continue; }
    if (t.k === 'block' && !t.down && (Math.abs(b.a) > 0.7 || Math.hypot(b.x - t.x0, b.y - t.y0) > 5)) fell(r, t, b, out);
  }
  if (r.mode !== 'play') return out;
  if (!impsLeft(r)) { const n = r.ammo.length; r.score += n * LEFT_POINT; r.cleared++; r.mode = 'next'; r.at = r.t; out.push({ type: 'clear', left: n }); return out; }
  const live = [...r.tag.values()].filter((t) => t.k === 'shot'); const hit = live.length ? Math.max(...live.map((t) => (t.k === 'shot' ? t.hitAt : -1))) : r.t;
  if (!r.ready && r.ammo.length && (r.t - r.shotAt > LOAD_MAX_MS || (r.t - r.shotAt > LOAD_MS && (!live.length || (hit >= 0 && r.t - hit > LOAD_MS))))) { r.ready = true; out.push({ type: 'load' }); }
  if (!r.ammo.length && (r.t - r.shotAt > LAST_MS || (r.t - r.shotAt > 1_500 && !live.length && r.w.zz))) { r.mode = 'next'; r.at = r.t; out.push({ type: 'miss' }); }
  return out;
}
/** 미리 보이는 길 (점마다 판의 자리) */
export function slingPeek(lv: MiniLevel, dx: number, dy: number, pow: number, g = SG): [number, number][] {
  const l = Math.hypot(dx, dy) || 1; const v = speedOf(pow); const vx = (dx / l) * v; const vy = (dy / l) * v; const end = (vy + Math.sqrt(vy * vy + 2 * g * SY)) / g; const out: [number, number][] = [];
  for (let s = 0.04; s < end * PLAN[lv].peek; s += 0.045) out.push([SX + vx * s, SY + vy * s - (g * s * s) / 2]); return out;
}

// ── 결과 ──
/** 결과 숫자 = 점수. 다 무너뜨리고 시간이 남으면 1초에 5점 */
export const slingEnd = (score: number, leftMs: number) => score + Math.floor(Math.max(0, leftMs) / 1000) * 5;
/** 지난 시간 동안 낼 수 있는 가장 큰 점수 (넉넉히): 탑 하나를 적어도 2초에 */
export function slingMax(set: Tower[], passed: number): number { const n = Math.min(set.length, 1 + Math.floor(passed / 2_000)); return set.slice(0, n).reduce((s, t) => s + t.imps.length * IMP_POINT + t.blocks.length * BLOCK_POINT + t.ammo.length * LEFT_POINT, 0) + (n === set.length ? 500 : 0); }

/** 시험과 NPC 점수를 맞출 때 쓰는 쏘기: 도깨비 하나를 겨눠 바로(또는 높이) 맞는 길을 찾고 손을 떤다 */
export function botAim(r: SlRun, p: Pick, shake: number): { dx: number; dy: number; pow: number } | null {
  const imps = r.w.list.filter((b) => r.tag.get(b.id)?.k === 'imp'); if (!imps.length) return null; const b = p.of(imps); const pow = p.num(0.75, 1); const v = speedOf(pow); const x = b.x - SX; const y = b.y - SY; const q = v ** 4 - r.g * (r.g * x * x + 2 * y * v * v); if (q < 0) return { dx: 1, dy: 0.9, pow: 1 };
  const tan = (v * v + (p.chance(0.25) ? 1 : -1) * Math.sqrt(q)) / (r.g * x); const a = Math.atan(tan) + p.num(-1, 1) * shake; return { dx: Math.cos(a), dy: Math.sin(a), pow: Math.max(0.05, Math.min(1, pow * (1 + p.num(-1, 1) * shake))) };
}
const NPC: Record<MiniLevel, [number, number, number]> = { easy: [2_700, 3_500, 4_400], normal: [2_000, 2_900, 3_900], hard: [1_900, 2_700, 3_700] };
export function slingNpc(n: NpcLevel, lv: MiniLevel, p: Pick, set: Tower[]): number { const mean = NPC[lv][n === 'easy' ? 0 : n === 'normal' ? 1 : 2]; return Math.min(slingMax(set, SL_MS), Math.max(200, Math.round((mean + (p.num(-1, 1) + p.num(-1, 1)) * 480) / 10) * 10)); }
