// 온 가족 말판 여행의 말판 (오빠 요청 2027-01-02, 다음 작업 후보 6번): 어디를 지나고, 어떤 칸이 있고, 갈림길이 어디인가.
// 말판은 시드 하나로 만든다. 방에는 시드만 적어서 폰마다 똑같이 만든다 (boardOf 는 적어 둔 것을 돌려준다).
// 새 고장을 넣는 법: LANDS 에 한 줄 + 그림 ui/trip/land.ts 의 PAINT 한 칸 + 사건 events.ts 에 only 로 한두 개.
import { picker } from '../mini/pick';

export type TripLen = 'short' | 'normal' | 'long';
/** gate 명소(고장의 문) · play 놀이 · duel 맞대결 · boom 깜짝 · gift 선물 · ride 탈것 · snack 간식 · trap 아차 · fork 갈림길 · goal 도착 */
export type SpotKind = 'gate' | 'play' | 'duel' | 'boom' | 'gift' | 'ride' | 'snack' | 'trap' | 'fork' | 'goal';
export const SPOT: Record<SpotKind, { e: string; t: string; say: string }> = {
  gate: { e: '📸', t: '명소', say: '지나가기만 해도 사진을 찍어요. 처음 온 사람은 더 많이!' },
  play: { e: '🎮', t: '놀이', say: '다 같이 미니게임 한 판! 멈춘 사람이 게임을 골라요' },
  duel: { e: '⚔️', t: '맞대결', say: '한 사람을 골라 둘이 겨뤄요. 나머지는 누가 이길지 맞혀요' },
  boom: { e: '❓', t: '깜짝', say: '무슨 일이 생길지 아무도 몰라요' },
  gift: { e: '🎁', t: '선물', say: '여행 도구를 하나 받아요' },
  ride: { e: '🚀', t: '탈것', say: '그 고장의 탈것을 타고 멀리 날아가요' },
  snack: { e: '🍡', t: '간식', say: '맛있는 사진을 찍어요' },
  trap: { e: '🍌', t: '아차', say: '살짝 미끄러지거나 사진이 날아가요' },
  fork: { e: '🔀', t: '갈림길', say: '빠른 길과 구경 길 가운데 골라요' },
  goal: { e: '🎆', t: '도착', say: '일찍 올수록 사진을 많이 받아요' },
};

export type LandId = 'town' | 'sea' | 'dino' | 'sky' | 'snow' | 'night' | 'star' | 'candy' | 'goal';
export interface Land { id: LandId; name: string; e: string; /** 탈것: 그림 이름 · 이름 · 타는 말 */ ride: string; rideName: string; rideSay: string; /** 명소 사진에 찍히는 것 */ sight: string; snack: string[] }
export const LANDS: Record<LandId, Land> = {
  town: { id: 'town', name: '우리 동네', e: '🏡', ride: 'bus', rideName: '노란 이층 버스', rideSay: '빵빵! 이층 버스 맨 앞자리에 앉았어요', sight: '우리 집 대문', snack: ['붕어빵', '떡꼬치', '슬러시'] },
  sea: { id: 'sea', name: '고래 바다', e: '🐳', ride: 'whale', rideName: '하늘 나는 고래', rideSay: '고래 등에 올라타서 물보라를 가르며 날아요', sight: '고래 등대', snack: ['수박화채', '옥수수', '조개구이'] },
  dino: { id: 'dino', name: '공룡 골짜기', e: '🦕', ride: 'ptero', rideName: '익룡 비행', rideSay: '익룡이 덥석 태우고 화산 위로 솟구쳐요', sight: '잠자는 화산', snack: ['공룡알 빵', '통구이', '바위 쿠키'] },
  sky: { id: 'sky', name: '구름 나라', e: '☁️', ride: 'dragon', rideName: '푸른 용', rideSay: '푸른 용이 구름을 뚫고 굽이굽이 날아올라요', sight: '구름 대문', snack: ['구름 솜사탕', '무지개 주스', '번개 사탕'] },
  snow: { id: 'snow', name: '눈꽃 마을', e: '⛄', ride: 'sled', rideName: '눈사자 썰매', rideSay: '하얀 눈사자가 썰매를 끌고 얼음길을 내달려요', sight: '얼음 궁전', snack: ['군고구마', '호빵', '코코아'] },
  night: { id: 'night', name: '도깨비 야시장', e: '🏮', ride: 'goblin', rideName: '도깨비방망이', rideSay: '뚝딱! 커다란 방망이에 올라타고 등불 사이로 날아요', sight: '천 개의 등불', snack: ['메밀묵', '꼬치구이', '호떡'] },
  star: { id: 'star', name: '별나라 정거장', e: '🪐', ride: 'train', rideName: '은하 열차', rideSay: '별빛 선로 위로 은하 열차가 달려요', sight: '고리별 전망대', snack: ['별사탕', '달 치즈', '우주 국수'] },
  candy: { id: 'candy', name: '과자 숲', e: '🍭', ride: 'jelly', rideName: '젤리 대포', rideSay: '말랑한 젤리 대포에 쏙! 하나, 둘, 셋, 뿅!', sight: '초콜릿 폭포', snack: ['마카롱', '젤리', '웨하스 지붕'] },
  goal: { id: 'goal', name: '불꽃 축제 섬', e: '🎆', ride: '', rideName: '', rideSay: '', sight: '축제의 섬', snack: ['솜사탕'] },
};
/** 첫 고장과 마지막 사이에 섞여 나오는 고장 */
export const MIDDLE: LandId[] = ['sea', 'dino', 'sky', 'snow', 'night', 'star', 'candy'];

export interface Spot {
  i: number; k: SpotKind;
  /** 몇 번째 고장 */
  r: number;
  next: number[]; prev: number;
  /** 0 큰길 · 1 빠른 길 · 2 구경 길 */
  b: 0 | 1 | 2;
  /** 고장 안에서의 자리 0 ~ 1 (그림이 쓴다) */
  u: number;
  /** 탈것이 내려 주는 칸 */
  to?: number;
  /** 도착까지 몇 칸 (가장 짧은 길로) */
  left: number;
}
export interface Board { lands: LandId[]; spots: Spot[]; goal: number; /** 고장마다의 첫 칸(명소) */ gates: number[] }

/** 길이마다: 고장 수(도착 섬 빼고) · 많아야 며칠 · 한 고장의 큰길 칸 수. 사람이 적으면 하루가 짧아서 칸을 늘린다 */
export const LEN: Record<TripLen, { lands: number; days: number; per: number; title: string; min: string }> = {
  short: { lands: 2, days: 7, per: 9, title: '짧게', min: '15분쯤' },
  normal: { lands: 4, days: 11, per: 9, title: '보통', min: '25분쯤' },
  long: { lands: 5, days: 15, per: 11, title: '길게', min: '35분쯤' },
};
/** 빠른 길 · 구경 길의 칸 */
const FAST: SpotKind[] = ['trap', 'boom', 'boom'];
const SLOW: SpotKind[] = ['gift', 'snack', 'play', 'snack', 'boom'];
/** 갈림길이 큰길에서 차지하는 칸 수 */
const SPAN = FAST.length;

export function makeBoard(seed: number, len: TripLen, crowd: number): Board {
  const p = picker(seed); const L = LEN[len]; const per = L.per + (crowd <= 3 ? 1 : 0);
  const lands: LandId[] = ['town', ...p.shuffle(MIDDLE).slice(0, L.lands - 1), 'goal']; const spots: Spot[] = []; const gates: number[] = [];
  const add = (k: SpotKind, r: number, b: Spot['b'], u: number, prev: number): number => { const i = spots.length; spots.push({ i, k, r, next: [], prev, b, u, left: 0 }); return i; };
  let tails: number[] = [];
  const join = (i: number) => { for (const t of tails) spots[t].next.push(i); tails = [i]; };
  lands.forEach((land, r) => {
    if (land === 'goal') { // 도착 섬: 짧은 다리를 건너면 축제장
      const ks: SpotKind[] = ['gate', p.of(['boom', 'snack'] as const), 'play', 'boom', 'goal'];
      ks.forEach((k, j) => { const i = add(k, r, 0, j / (ks.length - 1), tails[0] ?? 0); if (k === 'gate') gates.push(i); join(i); }); return;
    }
    // 첫 고장에는 갈림길과 맞대결이 없다: 처음 하는 사람이 하나씩 배우게
    const forked = r > 0; const bag: SpotKind[] = ['play', 'boom', 'boom', 'gift', 'snack', ...(r ? (['duel', 'trap'] as SpotKind[]) : (['play'] as SpotKind[]))];
    const plain = per - 1 - 1 - (forked ? 1 + SPAN : 0); // 명소와 탈것, 갈림길을 뺀 칸
    while (bag.length < plain) bag.push(p.of(['boom', 'snack', 'play'] as const));
    const need = r ? ['play', 'duel', 'boom'] as SpotKind[] : ['play', 'boom', 'gift'] as SpotKind[]; const rest = p.shuffle(bag.filter((k, i) => !(need.includes(k) && bag.indexOf(k) === i)));
    let row = p.shuffle([...need, ...rest].slice(0, plain));
    for (let t = 0; t < 30 && row.some((k, i) => i && k === row[i - 1]); t++) row = p.shuffle(row);
    const rideAt = p.int(1, 3); row.splice(rideAt, 0, 'ride'); const forkAt = forked ? p.int(rideAt > 2 ? 1 : 3, Math.max(3, row.length - 1)) : -1;
    const total = row.length + (forked ? 1 + SPAN : 0); let j = 0;
    const g = add('gate', r, 0, 0, tails[0] ?? 0); gates.push(g); join(g);
    const at = (x: number) => (x + 1) / (total + 1);
    row.forEach((k, x) => {
      if (x === forkAt) {
        const f = add('fork', r, 0, at(j), tails[0]); join(f);
        const lane = (ks: SpotKind[], b: 1 | 2) => { let last = f; ks.forEach((kk, y) => { const i = add(kk, r, b, at(j + ((SPAN + 1) * (y + 1)) / (ks.length + 1)), last); spots[last].next.push(i); last = i; }); return last; };
        const a = lane(FAST, 1); const z = lane(SLOW, 2); tails = [a, z]; j += 1 + SPAN;
      }
      const i = add(k, r, 0, at(j), tails[0]); join(i); j++;
    });
    if (forkAt >= row.length) { /* 안 생긴다: forkAt 은 늘 row 안 */ }
  });
  const goal = spots.length - 1;
  for (let i = goal - 1; i >= 0; i--) spots[i].left = 1 + Math.min(...spots[i].next.map((n) => spots[n].left));
  for (const s of spots) if (s.k === 'ride') { let t = s.i; for (let n = 0; n < 6 && spots[t].next.length; n++) t = spots[t].next[0]; while (['ride', 'trap', 'fork', 'goal'].includes(spots[t].k) || spots[t].b) t = spots[t].k === 'goal' ? spots[t].prev : spots[t].next[0]; s.to = t; }
  return { lands, spots, goal, gates };
}
const made = new Map<string, Board>();
export function boardOf(seed: number, len: TripLen, crowd: number): Board {
  const key = `${seed}:${len}:${crowd <= 3 ? 3 : 8}`; let b = made.get(key); if (!b) { if (made.size > 20) made.clear(); b = makeBoard(seed, len, crowd); made.set(key, b); } return b;
}

/** 앞으로 n 칸. 갈림길에서 어디로 갈지 모르면 거기서 멈추고 남은 칸을 돌려준다. pick = 이번에 고른 길 */
export function walk(b: Board, from: number, n: number, pick?: 0 | 1): { path: number[]; rest: number } {
  const path: number[] = []; let at = from; let way = pick;
  for (let i = 0; i < n; i++) {
    const nx = b.spots[at].next; if (!nx.length) return { path, rest: 0 };
    if (nx.length > 1 && way === undefined) return { path, rest: n - i };
    at = nx.length > 1 ? nx[way!] : nx[0]; way = undefined; path.push(at);
  }
  return { path, rest: 0 };
}
export function back(b: Board, from: number, n: number): number[] { const path: number[] = []; let at = from; for (let i = 0; i < n && at > 0; i++) { at = b.spots[at].prev; path.push(at); } return path; }
