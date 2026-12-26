// 우당탕 분식집의 부엌: 재료 · 메뉴 · 부엌 셋의 자리. 순수 코드.
// 부엌은 가로 10 · 세로 16 칸이다. 위에 손님 창구, 양옆과 아래에 조리대, 가운데는 뛰어다니는 마루.
// 무엇이든 한 글자로 적는다 (방에 적는 양을 줄이려고): 작은 글자는 재료, 큰 글자는 다 된 음식.

export const W = 10; export const H = 16;

export type Food = 't' | 'g' | 'm' | 'e' | 'p' | 'r' | 'k';
export type Dish = 'T' | 'R' | 'L' | 'F' | 'K' | 'S';
export const FOOD: Record<Food, { name: string; emoji: string }> = {
  t: { name: '떡', emoji: '🍡' }, g: { name: '고추장', emoji: '🌶️' }, m: { name: '면', emoji: '🍜' }, e: { name: '달걀', emoji: '🥚' },
  p: { name: '튀김거리', emoji: '🍠' }, r: { name: '밥', emoji: '🍚' }, k: { name: '김', emoji: '🟩' },
};
export type Tool = 'p' | 'f' | 'c';
export const TOOL_NAME: Record<Tool, string> = { p: '냄비', f: '튀김솥', c: '도마' };
export interface Recipe { name: string; emoji: string; /** 어디서 만드나 ('' 이면 그냥 떠 온다) */ tool: Tool | ''; /** 넣을 재료 (가나다 말고 글자 차례) */ need: string; /** 익는 시간. 도마는 한 사람이 마는 시간 */ ms: number; price: number }
export const DISH: Record<Dish, Recipe> = {
  T: { name: '떡볶이', emoji: '🥘', tool: 'p', need: 'gt', ms: 7_000, price: 3_000 },
  R: { name: '라면', emoji: '🍜', tool: 'p', need: 'em', ms: 6_000, price: 3_500 },
  L: { name: '라볶이', emoji: '🍝', tool: 'p', need: 'gmt', ms: 9_500, price: 5_000 },
  F: { name: '튀김', emoji: '🍤', tool: 'f', need: 'p', ms: 5_500, price: 2_500 },
  K: { name: '김밥', emoji: '🍙', tool: 'c', need: 'kr', ms: 3_600, price: 3_000 },
  S: { name: '식혜', emoji: '🥛', tool: '', need: '', ms: 0, price: 1_500 },
};
export const isDish = (h: string): h is Dish => h !== '' && h in DISH;
export const isFood = (h: string): h is Food => h !== '' && h in FOOD;
/** 그릇에 담는 음식인가 (식혜는 제 병에 들어 있다) */
export const inBowl = (h: string): boolean => isDish(h) && h !== 'S';
/** 다 되고 나서 이만큼 지나면 탄다 · 그 전에 연기가 나는 때 */
export const BURN: Record<Tool, number> = { p: 13_000, f: 10_000, c: Infinity };
export const SMOKE_MS = 5_000;
/** 손으로 하는 일: 탄 냄비 닦기 · 그릇 하나 씻기. 둘이 붙으면 두 배로 빠르다 */
export const SCRUB_MS = 3_200; export const WASH_MS = 1_500;

export type Kitchen = 'alley' | 'school' | 'market';
export interface KitchenDef { title: string; line: string; menu: Dish[]; /** 그릇을 씻어 써야 하나 */ wash: boolean; /** 가운데 선반으로 갈라졌나 */ split: boolean; cat: number[]; dark: number[]; rush: number[] }
/** cat · dark · rush 는 하루의 어디쯤 일어나나 (0 ~ 1) */
export const KITCHENS: Record<Kitchen, KitchenDef> = {
  alley: { title: '골목 분식집', line: '문 여는 날! 냄비 앞에서 손발을 맞춰요', menu: ['T', 'R', 'S'], wash: false, split: false, cat: [], dark: [], rush: [0.72] },
  school: { title: '학교 앞 분식집', line: '그릇이 모자라요. 설거지는 누가 하지?', menu: ['T', 'F', 'K', 'S'], wash: true, split: false, cat: [0.3, 0.7], dark: [], rush: [0.52] },
  market: { title: '장날 분식집', line: '부엌이 둘로 갈라졌어요. 가운데 선반으로 건네요!', menu: ['T', 'L', 'F', 'K', 'S'], wash: true, split: true, cat: [0.2, 0.82], dark: [0.5], rush: [0.66] },
};
export const TOUR: Kitchen[] = ['alley', 'school', 'market'];

/** 자리 하나. id 첫 글자가 종류: b 재료 통 · j 식혜 · p 냄비 · f 튀김솥 · c 도마 · s 선반 · k 개수대 · x 음식물 통 · z 두꺼비집 · w 손님 창구 */
export interface Station { id: string; x: number; y: number; /** 서는 자리 (가운데 선반은 위쪽) */ sx: number; sy: number; /** 나란히 설 때 벌어지는 쪽 */ along: 'x' | 'y'; /** 갈라진 부엌: 0 위(불 쪽) · 1 아래(재료 쪽) · 2 양쪽 */ side: 0 | 1 | 2; item?: Food }
export interface Plan { list: Station[]; at: Record<string, Station>; windows: number; tools: string[]; shelves: string[]; bowls: number; split: boolean }
/** 가운데 선반의 높이 */
export const MID = 9.55;
const FLOOR = { x0: 2.15, x1: W - 2.15, y0: 4.85, y1: H - 2.35 };
export const windowsFor = (n: number): number => (n <= 2 ? 3 : n <= 5 ? 4 : 5);

const memo = new Map<string, Plan>();
/** 부엌 하나의 자리들. 사람이 많으면 창구와 조리대가 늘어난다 */
export function planOf(k: Kitchen, n: number): Plan {
  const key = `${k}${n}`; const got = memo.get(key); if (got) return got;
  const big = n >= 3; const huge = n >= 6; const win = windowsFor(n); const list: Station[] = [];
  const left = (ids: string[], y0: number, gap: number, side: 0 | 1 | 2 = 2) => ids.forEach((id, i) => list.push({ id, x: 0.95, y: y0 + i * gap, sx: FLOOR.x0, sy: y0 + i * gap, along: 'y', side }));
  const right = (ids: string[], y0: number, gap: number, side: 0 | 1 | 2 = 2) => ids.forEach((id, i) => list.push({ id, x: W - 0.95, y: y0 + i * gap, sx: FLOOR.x1, sy: y0 + i * gap, along: 'y', side }));
  const foot = (ids: string[], side: 0 | 1 | 2 = 2) => ids.forEach((id, i) => { const x = (W / ids.length) * (i + 0.5); list.push({ id, x, y: H - 0.95, sx: Math.min(FLOOR.x1 + 0.6, Math.max(FLOOR.x0 - 0.6, x)), sy: FLOOR.y1, along: 'x', side }); });
  if (k === 'alley') {
    left(['p0', 'p1', ...(big ? ['p2'] : []), ...(huge ? ['p3'] : [])], 5.7, 1.95); right(['js', 's0', 's1', ...(big ? ['s2'] : [])], 5.7, 1.95); foot(['bt', 'bg', 'bm', 'be', 'x0']);
  } else if (k === 'school') {
    left(['p0', 'f0', 'c0', ...(big ? ['p1'] : []), ...(huge ? ['c1'] : [])], 5.6, huge ? 1.75 : 1.95); right(['js', 'k0', 's0', ...(big ? ['s1'] : []), ...(huge ? ['f1'] : [])], 5.6, huge ? 1.75 : 1.95); foot(['bt', 'bg', 'bp', 'br', 'bk', 'x0']);
  } else {
    left(['p0', 'p1'], 5.6, 1.95, 0); right(['f0', ...(big ? ['p2'] : ['x0'])], 5.6, 1.95, 0);
    [1, 3, 5, 7].forEach((x, i) => list.push({ id: `s${i}`, x, y: MID, sx: x, sy: MID - 1.25, along: 'x', side: 2 })); list.push({ id: 'z0', x: 9, y: MID, sx: 8.4, sy: MID - 1.25, along: 'x', side: 2 });
    left(['c0', ...(big ? ['c1'] : [])], 11.5, 1.75, 1); right(['k0', 'js'], 11.5, 1.75, 1); foot(['bt', 'bg', 'bm', 'bp', 'br', 'bk'], 1);
  }
  for (const s of list) if (s.id[0] === 'b') s.item = s.id[1] as Food;
  for (let i = 0; i < win; i++) { const x = (W / win) * (i + 0.5); list.push({ id: `w${i}`, x, y: 2, sx: Math.min(W - 1.2, Math.max(1.2, x)), sy: FLOOR.y0, along: 'x', side: k === 'market' ? 0 : 2 }); }
  const p: Plan = { list, at: Object.fromEntries(list.map((s) => [s.id, s])), windows: win, tools: list.filter((s) => 'pfc'.includes(s.id[0])).map((s) => s.id), shelves: list.filter((s) => s.id[0] === 's').map((s) => s.id), bowls: 3 + Math.ceil(n / 2), split: k === 'market' && n >= 2 };
  memo.set(key, p); return p;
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
  return keepIn(p, i, W / 2 + ((row % 4) - (cols - 1) / 2) * 1.35, (side === 0 ? 6.4 : side === 1 ? 12.1 : 8.4) + Math.floor(row / 4) * 1.5);
}

/** 넣을 수 있나: 들어 있는 것 + 새 것이 오늘 메뉴 가운데 하나의 부분이어야 한다 */
const sorted = (s: string) => [...s].sort().join('');
const within = (part: string, whole: string) => { const l = [...whole]; for (const c of part) { const i = l.indexOf(c); if (i < 0) return false; l.splice(i, 1); } return true; };
export const recipesFor = (menu: Dish[], tool: string): Dish[] => menu.filter((d) => DISH[d].tool === tool);
export function mix(menu: Dish[], tool: string, inside: string, add: string): string | null { const next = sorted(inside + add); return recipesFor(menu, tool).some((d) => within(next, DISH[d].need)) ? next : null; }
export const cooked = (menu: Dish[], tool: string, inside: string): Dish | '' => recipesFor(menu, tool).find((d) => DISH[d].need === inside) ?? '';
/** 그 음식을 하려면 더 넣어야 하는 것. 안 맞으면 null */
export function missing(dish: Dish, inside: string): string | null { const need = DISH[dish].need; if (!within(inside, need)) return null; const l = [...need]; for (const c of inside) l.splice(l.indexOf(c), 1); return l.join(''); }
