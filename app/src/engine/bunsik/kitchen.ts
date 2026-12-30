// 우당탕 분식집의 부엌: 재료 · 메뉴 · 부엌 셋의 자리. 순수 코드.
// 부엌은 가로 10 · 세로 16 칸이다. 위에 손님 창구, 양옆과 아래에 조리대, 가운데는 뛰어다니는 마루.
// 무엇이든 한 글자로 적는다 (방에 적는 양을 줄이려고): 작은 글자는 재료, 큰 글자는 다 된 음식.

import { rngNext } from '../rng';

export const W = 10; export const H = 16;

export type Food = 't' | 'g' | 'm' | 'e' | 'p' | 'r' | 'k' | 'o' | 'h' | 'i' | 'a';
export type Dish = 'T' | 'R' | 'L' | 'F' | 'K' | 'S' | 'O' | 'Q' | 'B';
export const FOOD: Record<Food, { name: string; emoji: string }> = {
  t: { name: '떡', emoji: '🍡' }, g: { name: '고추장', emoji: '🌶️' }, m: { name: '면', emoji: '🍜' }, e: { name: '달걀', emoji: '🥚' },
  p: { name: '튀김거리', emoji: '🍠' }, r: { name: '밥', emoji: '🍚' }, k: { name: '김', emoji: '🟩' },
  o: { name: '어묵', emoji: '🍢' }, h: { name: '소시지', emoji: '🌭' }, i: { name: '얼음', emoji: '🧊' }, a: { name: '팥', emoji: '🫘' },
};
export type Tool = 'p' | 'f' | 'c' | 'v';
export const TOOL_NAME: Record<Tool, string> = { p: '냄비', f: '튀김솥', c: '도마', v: '빙수기' };
/** 사람이 붙어서 손으로 하는 도구 (도마 말기 · 빙수기 돌리기) */
export const byHand = (id: string): boolean => id[0] === 'c' || id[0] === 'v';
export interface Recipe { name: string; emoji: string; /** 어디서 만드나 ('' 이면 그냥 떠 온다) */ tool: Tool | ''; /** 넣을 재료 (가나다 말고 글자 차례) */ need: string; /** 익는 시간. 도마는 한 사람이 마는 시간 */ ms: number; price: number }
export const DISH: Record<Dish, Recipe> = {
  T: { name: '떡볶이', emoji: '🥘', tool: 'p', need: 'gt', ms: 7_000, price: 3_000 },
  R: { name: '라면', emoji: '🍜', tool: 'p', need: 'em', ms: 6_000, price: 3_500 },
  L: { name: '라볶이', emoji: '🍝', tool: 'p', need: 'gmt', ms: 9_500, price: 5_000 },
  F: { name: '튀김', emoji: '🍤', tool: 'f', need: 'p', ms: 5_500, price: 2_500 },
  K: { name: '김밥', emoji: '🍙', tool: 'c', need: 'kr', ms: 3_600, price: 3_000 },
  S: { name: '식혜', emoji: '🥛', tool: '', need: '', ms: 0, price: 1_500 },
  O: { name: '어묵탕', emoji: '🍢', tool: 'p', need: 'o', ms: 8_000, price: 2_500 },
  Q: { name: '소떡소떡', emoji: '🍡', tool: 'f', need: 'ht', ms: 6_500, price: 4_000 },
  B: { name: '팥빙수', emoji: '🍧', tool: 'v', need: 'ai', ms: 3_200, price: 3_500 },
};
export const isDish = (h: string): h is Dish => h !== '' && h in DISH;
export const isFood = (h: string): h is Food => h !== '' && h in FOOD;
/** 그릇에 담는 음식인가 (식혜는 제 병에 들어 있다) */
export const inBowl = (h: string): boolean => isDish(h) && h !== 'S';
/** 다 되고 나서 이만큼 지나면 탄다 · 그 전에 연기가 나는 때 */
export const BURN: Record<Tool, number> = { p: 13_000, f: 10_000, c: Infinity, v: Infinity };
export const SMOKE_MS = 5_000;
/** 손으로 하는 일: 탄 냄비 닦기 · 그릇 하나 씻기. 둘이 붙으면 두 배로 빠르다 */
export const SCRUB_MS = 3_200; export const WASH_MS = 1_500;

export type Kitchen = 'alley' | 'school' | 'market' | 'beach' | 'train' | 'moon';
/** 가게마다 있을 수 있는 일: cat 도둑(고양이 · 갈매기) · dark 정전(열차는 터널) · rush 단체 손님 · slide 모두 미끄러진다(파도 · 덜컹) · star 별똥별. 숫자는 하루에 몇 번 (적어도, 많아야) */
export type Happen = 'cat' | 'dark' | 'rush' | 'slide' | 'star';
export interface KitchenDef {
  title: string; line: string; /** 오늘의 메뉴 후보들. 날마다 이 가운데 하나 */ menus: string[]; /** 그릇을 씻어 써야 하나 */ wash: boolean; /** 가운데 선반으로 갈라졌나 */ split: boolean;
  /** wall 벽을 두른 부엌 · split 갈라진 부엌 · island 재료가 가운데 · hearth 불이 가운데 */ shape: 'wall' | 'split' | 'island' | 'hearth'; happen: Partial<Record<Happen, [number, number]>>;
}
export const KITCHENS: Record<Kitchen, KitchenDef> = {
  alley: { title: '골목 분식집', line: '문 여는 날! 냄비 앞에서 손발을 맞춰요', menus: ['TRS', 'TOS', 'ROS', 'TRO'], wash: false, split: false, shape: 'wall', happen: { rush: [1, 1], cat: [0, 1] } },
  school: { title: '학교 앞 분식집', line: '그릇이 모자라요. 설거지는 누가 하지?', menus: ['TFKS', 'TQKS', 'OFKS', 'RFKS'], wash: true, split: false, shape: 'wall', happen: { rush: [1, 1], cat: [1, 2] } },
  market: { title: '장날 분식집', line: '부엌이 둘로 갈라졌어요. 가운데 선반으로 건네요!', menus: ['TLFKS', 'TLQKS', 'TOFKS', 'TOQKS'], wash: true, split: true, shape: 'split', happen: { rush: [1, 1], cat: [1, 2], dark: [1, 1] } },
  beach: { title: '바닷가 분식집', line: '파도가 밀려오면 모두 떠밀려요! 대신 설거지는 파도가 해 줘요', menus: ['BFS', 'BQS', 'BFRS', 'BOQ'], wash: true, split: false, shape: 'wall', happen: { slide: [2, 3], rush: [1, 1], cat: [0, 1] } },
  train: { title: '칙칙폭폭 열차 분식집', line: '재료가 한가운데 있어요. 열차가 덜컹하면 조리대를 꼭 붙잡아요!', menus: ['KOS', 'KRS', 'KFTS', 'KOF'], wash: true, split: false, shape: 'island', happen: { slide: [2, 4], dark: [1, 1], rush: [1, 1] } },
  moon: { title: '달나라 분식집', line: '몸이 둥실! 별똥별이 떨어지면 얼른 주워서 소원을 빌어요', menus: ['TLBS', 'TQBS', 'RFBS', 'OKBS'], wash: true, split: false, shape: 'hearth', happen: { star: [2, 3], rush: [1, 1], cat: [0, 1] } },
};
export const SHOPS: Kitchen[] = ['alley', 'school', 'market', 'beach', 'train', 'moon'];
/** 세 곳을 차례로 할 때 하루마다 고를 수 있는 가게. 뒤로 갈수록 바쁘다 */
export const TIERS: Kitchen[][] = [['alley', 'beach'], ['school', 'train'], ['market', 'moon']];
export const TOUR: Kitchen[] = ['alley', 'school', 'market'];

/** 하루의 꾸밈: 씨앗에서 나온다. 같은 가게라도 날마다 메뉴 · 자리 · 일이 다르다 */
export interface Day {
  menu: Dish[]; /** 메뉴 후보의 번호 */ no: number; /** 왼쪽과 오른쪽을 바꿨나 */ flip: boolean; /** 자리를 섞는 번호 */ mix: number; /** 오늘의 인기 메뉴 (반 배 더 비싸다) */ hot: Dish | '';
  /** 하루의 어디쯤 일어나나 (0 ~ 1, 이른 것부터) */ at: Record<Happen, number[]>; /** 몇 번째 손님마다 별난 손님인가의 어긋남 */ vip: number;
}
const MIXES = 6; const VIP_EVERY = 9;
const days = new Map<string, Day>();
export function dayFor(k: Kitchen, seed: number): Day {
  const key = `${k}${seed}`; let d = days.get(key); if (d) return d; let q = (seed ^ 0x5bd1e995) >>> 0; const r = () => { const x = rngNext(q); q = x.state; return x.value; }; const def = KITCHENS[k];
  const no = Math.floor(r() * def.menus.length); const menu = [...def.menus[no]] as Dish[]; const main = menu.filter((x) => x !== 'S'); const at: Day['at'] = { cat: [], dark: [], rush: [], slide: [], star: [] };
  // 일이 한꺼번에 안 겹치게, 하루를 칸으로 나누고 칸마다 하나씩 놓는다
  const all = (Object.keys(def.happen) as Happen[]).flatMap((h) => { const [a, b] = def.happen[h]!; return Array<Happen>(a + Math.floor(r() * (b - a + 1))).fill(h); });
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } const wide = 0.72 / Math.max(1, all.length); all.forEach((h, i) => at[h].push(Math.round((0.16 + wide * (i + 0.15 + 0.6 * r())) * 1_000) / 1_000));
  d = { menu, no, flip: r() < 0.5, mix: Math.floor(r() * MIXES), hot: main[Math.floor(r() * main.length)], at, vip: Math.floor(r() * VIP_EVERY) }; if (days.size > 200) days.clear(); days.set(key, d); return d;
}
/** 별난 손님(먹방 스타)인가. 처음 셋은 보통 손님 */
export const isVip = (d: Day, i: number): boolean => i > 2 && (i + d.vip) % VIP_EVERY === VIP_EVERY - 1;
export const foodsOf = (menu: Dish[]): Food[] => [...new Set(menu.flatMap((d) => [...DISH[d].need]))] as Food[];

/** 자리 하나. id 첫 글자가 종류: b 재료 통 · j 식혜 · p 냄비 · f 튀김솥 · c 도마 · v 빙수기 · s 선반 · k 개수대 · x 음식물 통 · z 두꺼비집 · w 손님 창구 */
export interface Station { id: string; x: number; y: number; /** 서는 자리 (가운데 선반은 위쪽) */ sx: number; sy: number; /** 나란히 설 때 벌어지는 쪽 */ along: 'x' | 'y'; /** 갈라진 부엌: 0 위(불 쪽) · 1 아래(재료 쪽) · 2 양쪽 */ side: 0 | 1 | 2; item?: Food }
export interface Plan { list: Station[]; at: Record<string, Station>; windows: number; tools: string[]; shelves: string[]; bowls: number; split: boolean; /** 가운데에 조리대가 있나 */ middle: boolean }
/** 가운데 선반의 높이 */
export const MID = 9.55;
const FLOOR = { x0: 2.15, x1: W - 2.15, y0: 4.85, y1: H - 2.35 };
export const windowsFor = (n: number): number => (n <= 2 ? 3 : n <= 5 ? 4 : 5);

/** 메뉴에 드는 도구들. 도구 하나씩은 꼭 있고, 사람이 많으면 많이 쓰는 것부터 하나씩 더 */
function toolsFor(menu: Dish[], n: number): string[] {
  const many = (t: string) => menu.filter((d) => DISH[d].tool === t).length; const kinds = (['p', 'f', 'c', 'v'] as Tool[]).filter(many); const out = kinds.map((t) => `${t}0`); const more = [...kinds].sort((a, b) => many(b) - many(a));
  const extra = (kinds.length === 1 ? 1 : 0) + (n >= 3 ? 1 : 0) + (n >= 6 ? Math.max(1, kinds.length - 1) : 0); for (let i = 0; i < extra; i++) { const t = more[i % more.length]; out.push(`${t}${out.filter((x) => x[0] === t).length}`); } return out;
}
/** 자리 차례를 섞는다 (번호가 같으면 늘 같게) */
const jumble = <T,>(l: T[], no: number): T[] => { if (!no || l.length < 2) return l; const out = [...l]; const k = no % out.length; const turn = [...out.slice(k), ...out.slice(0, k)]; return no >= 3 ? turn.reverse() : turn; };
const memo = new Map<string, Plan>();
/** 부엌 하나의 자리들. 사람이 많으면 창구와 조리대가 늘어난다 */
export function planOf(k: Kitchen, n: number, day: Pick<Day, 'menu' | 'flip' | 'mix'>): Plan {
  const key = `${k}${n}${day.menu.join('')}${day.flip ? 1 : 0}${day.mix}`; const got = memo.get(key); if (got) return got; const def = KITCHENS[k];
  const big = n >= 3; const win = windowsFor(n); const list: Station[] = []; const tools = toolsFor(day.menu, n); const boxes = jumble(foodsOf(day.menu).map((f) => `b${f}`), day.mix); const jug = day.menu.includes('S') ? ['js'] : []; const sink = def.wash ? ['k0'] : [];
  const wall = (right: boolean) => (ids: string[], ys: number[], side: 0 | 1 | 2 = 2) => ids.forEach((id, i) => list.push({ id, x: right ? W - 0.95 : 0.95, y: ys[i], sx: right ? FLOOR.x1 : FLOOR.x0, sy: ys[i], along: 'y', side })); const left = wall(false); const right = wall(true);
  const foot = (ids: string[], side: 0 | 1 | 2 = 2) => ids.forEach((id, i) => { const x = (W / ids.length) * (i + 0.5); list.push({ id, x, y: H - 0.95, sx: Math.min(FLOOR.x1 + 0.6, Math.max(FLOOR.x0 - 0.6, x)), sy: FLOOR.y1, along: 'x', side }); });
  const middle = (ids: string[], x0: number, gap: number) => ids.forEach((id, i) => list.push({ id, x: x0 + i * gap, y: MID, sx: Math.min(FLOOR.x1 + 0.8, Math.max(FLOOR.x0 - 0.8, x0 + i * gap)), sy: MID - 1.25, along: 'x', side: 2 }));
  const row = (y0: number, gap: number, m: number) => Array.from({ length: m }, (_, i) => y0 + i * gap);
  if (def.shape === 'split') {
    const fire = tools.filter((t) => !byHand(t)); const hand = tools.filter(byHand); const pots = fire.filter((t) => t[0] === 'p'); if (pots.length < 2) pots.push('p1'); const rest = fire.filter((t) => t[0] !== 'p');
    left(jumble(pots.slice(0, 2), day.mix), row(5.6, 1.95, 2), 0); right([...rest, ...pots.slice(2), ...(big ? ['p2'] : ['x0'])].filter((x, i, l) => l.indexOf(x) === i).slice(0, 2), row(5.6, 1.95, 2), 0);
    middle(['s0', 's1', 's2', 's3', 'z0'], 1, 2); left([...hand, ...(big && hand.length < 2 ? ['c1'] : [])].slice(0, 2), row(11.5, 1.75, 2), 1); right(jumble(['k0', 'js'], day.mix), row(11.5, 1.75, 2), 1); foot(boxes, 1);
  } else if (def.shape === 'island') {
    // 재료가 가운데 섬에. 도구는 벽을 두르고, 아래에는 개수대와 선반
    const x0 = W / 2 - ((boxes.length - 1) * 1.7) / 2; middle(boxes, x0, 1.7); const ys = [5.6, 7.35, 11.75, 13.42]; const t = jumble(tools, day.mix); const a = Math.ceil(t.length / 2); left(t.slice(0, a), ys); right([...t.slice(a), 's0'], ys); foot([...jug, ...sink, 'x0', 's1', ...(big ? ['s2'] : [])]);
  } else if (def.shape === 'hearth') {
    // 불이 가운데에. 재료가 양쪽 벽에
    const m = tools.slice(0, 5); middle(jumble(m, day.mix), W / 2 - ((m.length - 1) * 1.7) / 2, 1.7); const ys = [5.6, 7.35, 11.75, 13.42]; const a = Math.ceil(boxes.length / 2); left(boxes.slice(0, a), ys); right([...boxes.slice(a), ...tools.slice(5)], ys); foot([...jug, ...sink, 's0', 'x0', ...(big ? ['s1'] : [])]);
  } else {
    const l = tools.slice(0, 5); const r = [...jug, ...sink, 's0', ...(big || !sink.length ? ['s1'] : []), ...(big && !sink.length ? ['s2'] : []), ...tools.slice(5)].slice(0, 5); const gap = Math.max(l.length, r.length) > 4 ? 1.75 : 1.95; left(jumble(l, day.mix), row(5.6, gap, l.length)); right(jumble(r, day.mix), row(5.6, gap, r.length)); foot([...boxes, 'x0']);
  }
  if (day.flip) for (const s of list) { s.x = W - s.x; s.sx = Math.round((W - s.sx) * 100) / 100; }
  for (const s of list) { s.x = Math.round(s.x * 100) / 100; if (s.id[0] === 'b') s.item = s.id[1] as Food; }
  for (let i = 0; i < win; i++) { const x = (W / win) * (i + 0.5); list.push({ id: `w${i}`, x, y: 2, sx: Math.min(W - 1.2, Math.max(1.2, x)), sy: FLOOR.y0, along: 'x', side: def.split ? 0 : 2 }); }
  const p: Plan = { list, at: Object.fromEntries(list.map((s) => [s.id, s])), windows: win, tools: list.filter((s) => 'pfcv'.includes(s.id[0])).map((s) => s.id), shelves: list.filter((s) => s.id[0] === 's').map((s) => s.id), bowls: 3 + Math.ceil(n / 2), split: def.split && n >= 2, middle: def.shape !== 'wall' };
  if (memo.size > 400) memo.clear(); memo.set(key, p); return p;
}
/** 갈라진 부엌에서 i 번째 사람은 어느 쪽인가 (안 갈라졌으면 2 = 어디든). 홀수로 모이면 할 일이 많은 재료 쪽이 한 명 더 */
export const sideOf = (p: Plan, i: number): 0 | 1 | 2 => (p.split ? (((i + 1) % 2) as 0 | 1) : 2);
export const canReach = (p: Plan, i: number, id: string): boolean => { const s = p.at[id]; if (!s) return false; const mine = sideOf(p, i); return mine === 2 || s.side === 2 || s.side === mine; };
/** i 번째 사람이 그 자리에서 설 곳. 여럿이 같은 데로 가도 겹치지 않게 조금씩 벌린다 */
export function standAt(p: Plan, i: number, id: string, fromY: number): [number, number] {
  if (id[0] === '@') { const [x, y] = id.slice(1).split('_').map((v) => Number(v) / 10); return keepIn(p, i, x || 0, y || 0); }
  const s = p.at[id]; const off = ((i % 4) - 1.5) * 0.36; let y = s.sy;
  if (s.y === MID) { const mine = sideOf(p, i); if (mine === 1 || (mine === 2 && fromY > MID)) y = MID + 1.3; }
  // 소수 둘째 자리까지만: 방에 적었다가 읽어도 똑같은 자리가 되게
  const [u, v] = s.along === 'x' ? [Math.min(W - 0.6, Math.max(0.6, s.sx + off)), y] : [s.sx + (i > 3 ? 0.3 : 0) * (s.x < W / 2 ? 1 : -1), y + off * 0.8]; return [Math.round(u * 100) / 100, Math.round(v * 100) / 100];
}
export function keepIn(p: Plan, i: number, x: number, y: number): [number, number] {
  const side = sideOf(p, i); const [y0, y1] = side === 0 ? [FLOOR.y0, MID - 1.2] : side === 1 ? [MID + 1.25, FLOOR.y1] : [FLOOR.y0, FLOOR.y1];
  return [Math.round(Math.min(FLOOR.x1, Math.max(FLOOR.x0, x)) * 10) / 10, Math.round(Math.min(y1, Math.max(y0, y)) * 10) / 10];
}
/** 시작할 때 서 있는 곳 */
export function startAt(p: Plan, i: number, n: number): [number, number] {
  const side = sideOf(p, i); const row = side === 2 ? i : Math.floor(i / 2); const of = side === 2 ? n : side === 1 ? Math.ceil(n / 2) : Math.floor(n / 2); const cols = Math.min(4, of);
  return keepIn(p, i, W / 2 + ((row % 4) - (cols - 1) / 2) * 1.35, (side === 0 ? 6.4 : side === 1 ? 12.1 : p.middle ? 6.1 : 8.4) + Math.floor(row / 4) * 1.5);
}

/** 넣을 수 있나: 들어 있는 것 + 새 것이 오늘 메뉴 가운데 하나의 부분이어야 한다 */
const sorted = (s: string) => [...s].sort().join('');
const within = (part: string, whole: string) => { const l = [...whole]; for (const c of part) { const i = l.indexOf(c); if (i < 0) return false; l.splice(i, 1); } return true; };
export const recipesFor = (menu: Dish[], tool: string): Dish[] => menu.filter((d) => DISH[d].tool === tool);
export function mix(menu: Dish[], tool: string, inside: string, add: string): string | null { const next = sorted(inside + add); return recipesFor(menu, tool).some((d) => within(next, DISH[d].need)) ? next : null; }
export const cooked = (menu: Dish[], tool: string, inside: string): Dish | '' => recipesFor(menu, tool).find((d) => DISH[d].need === inside) ?? '';
/** 그 음식을 하려면 더 넣어야 하는 것. 안 맞으면 null */
export function missing(dish: Dish, inside: string): string | null { const need = DISH[dish].need; if (!within(inside, need)) return null; const l = [...need]; for (const c of inside) l.splice(l.indexOf(c), 1); return l.join(''); }
