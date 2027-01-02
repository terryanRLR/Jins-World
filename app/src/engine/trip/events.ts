// 온 가족 말판 여행의 깜짝 사건 · 아차 칸 · 여행 도구 · 그날의 하늘. 표에 한 줄 더하면 새 사건이 생긴다.
// 글의 {me} {to} 는 이름, {me이} {me은} {me을} {me와} 처럼 적으면 받침에 맞는 조사가 붙는다 (fillText). {n} 은 숫자.
// 남을 방해하는 사건은 hinder: true. 「상대 방해」를 끄면 안 나온다.
import { batchim } from '../josa';
import type { Pick } from '../mini/pick';
import type { Board, LandId } from './map';
import type { Op } from './types';

/** 사건이 볼 수 있는 것 (engine/trip.ts 가 만든다) */
export interface Look {
  b: Board; me: string; rnd: Pick;
  pos: Record<string, number>; ph: Record<string, number>;
  /** 아직 길 위에 있는 사람 (나도) · 나 말고 모두 */
  road: string[]; others: string[];
  /** 사진이 가장 많은 사람 · 가장 적은 사람 · 나보다 앞 · 나보다 뒤 (가까운 사람부터) */
  top: string; low: string; ahead: string[]; behind: string[];
  /** 오늘 놀이를 더 할 수 있나 · 협동 놀이를 할 수 있나 */
  canPlay: boolean; canCoop: boolean; hinder: boolean;
  /** 상자에 모아 둔 것 */
  pot: number;
}
export interface Out {
  /** 몇 번째 결과 글 */
  r?: number; d?: Record<string, number>; to?: string; n?: number; ops?: Op[]; item?: string; dice?: number[];
  /** 나에게 나쁜 일: 우산이 막는다 · 손해를 보는 남 */
  bad?: boolean; hit?: string;
  /** 더 고른다 (보물 상자) */
  pot?: number;
}
export interface Ev {
  id: string; e: string; t: string; say: string; res: string[]; opts?: [string, string];
  tone: 'good' | 'bad' | 'wild'; only?: LandId; hinder?: true;
  /** 크게 보여 줄 그림 (ui/trip/shows.ts) */
  show?: string;
  can?: (w: Look) => boolean; do: (w: Look, pick: number) => Out;
}
const all = (w: Look, n: number, mine = n): Record<string, number> => Object.fromEntries([...w.others.map((s) => [s, n]), [w.me, mine]]);
const go = (w: Look, n: number): Op[] => [{ o: 'go', s: w.me, n, land: 1 }];
const back = (w: Look, n: number): Op[] => [{ o: 'back', s: w.me, n }];
const each = (list: string[], f: (s: string) => number): Record<string, number> => Object.fromEntries(list.map((s) => [s, f(s)]));
const here = (w: Look) => w.road.filter((s) => w.b.spots[w.pos[s]].r === w.b.spots[w.pos[w.me]].r);

export const EVS: Ev[] = [
  // ── 어디서나 ──
  { id: 'shoot', e: '🌠', t: '별똥별', say: '별똥별이 떨어져요. 얼른 소원을 빌어요!', res: ['{me이} 사진 3장, 모두 1장씩 받았어요'], tone: 'good', show: 'shoot', do: (w) => ({ d: all(w, 1, 3) }) },
  { id: 'rainbow', e: '🌈', t: '무지개 다리', say: '발밑에 무지개가 쑥 놓였어요.', res: ['주르륵! 앞으로 다섯 칸 미끄러져요'], tone: 'good', show: 'rainbow', do: (w) => ({ ops: go(w, 5) }) },
  { id: 'gust', e: '🌬️', t: '등 떠미는 바람', say: '커다란 바람이 모두의 등을 밀어요.', res: ['길 위의 모두가 두 칸씩 앞으로 가요'], tone: 'good', show: 'gust', do: (w) => ({ ops: [{ o: 'many', m: each(w.road, () => 2) }] }) },
  { id: 'dog', e: '🐶', t: '길 잃은 강아지', say: '강아지가 졸졸 따라와요. 집은 조금 뒤쪽이래요.', opts: ['데려다주기', '쓰다듬고 가기'], res: ['두 칸 돌아갔지만 사진 5장! 강아지가 꼬리를 흔들어요', '보송보송. 사진 1장 찍었어요'], tone: 'wild', do: (w, p) => (p === 0 ? { r: 0, d: { [w.me]: 5 }, ops: back(w, 2) } : { r: 1, d: { [w.me]: 1 } }) },
  { id: 'wallet', e: '👛', t: '떨어진 지갑', say: '길에서 지갑을 주웠어요. 누구 것일까요?', res: ['{to} 지갑이었어요! 고마워서 둘이 같이 2장'], tone: 'good', can: (w) => w.others.length > 0, do: (w) => { const to = w.rnd.of(w.others); return { to, d: { [w.me]: 2, [to]: 2 } }; } },
  { id: 'chest', e: '🗝️', t: '보물 상자 다섯 개', say: '하나 열 때마다 사진 2장. 꽝이 나오면 모은 것이 다 날아가요!', opts: ['하나 열기', '그만하고 챙기기'], res: ['반짝! 지금까지 {n}장 모았어요', '꽝! 상자에서 개구리가 튀어나왔어요', '{n}장을 챙겨서 나왔어요', '다섯 상자를 모두 열었어요! {n}장!'], tone: 'wild', show: 'chest',
    do: (w, p) => { if (p === 1) return { r: 2, n: w.pot, d: { [w.me]: w.pot } }; if (w.pot > 0 && w.rnd.chance(0.27)) return { r: 1 }; const pot = w.pot + 2; return pot >= 10 ? { r: 3, n: pot, d: { [w.me]: pot } } : { r: 0, n: pot, pot }; } },
  { id: 'cave', e: '🕳️', t: '두 개의 동굴', say: '하나는 반짝반짝, 하나는 으스스. 겉으로는 똑같아요.', opts: ['왼쪽 동굴', '오른쪽 동굴'], res: ['수정 동굴이에요! 사진 6장', '박쥐 떼다! 세 칸 뒤로 도망쳤어요'], tone: 'wild', do: (w) => (w.rnd.chance(0.55) ? { r: 0, d: { [w.me]: 6 } } : { r: 1, ops: back(w, 3), bad: true }) },
  { id: 'family', e: '📷', t: '가족사진', say: '하나, 둘, 셋, 김치!', res: ['모두 나란히 서서 2장씩 찍었어요'], tone: 'good', show: 'flash', do: (w) => ({ d: all(w, 2) }) },
  { id: 'granny', e: '💌', t: '할머니의 편지', say: '「우리 강아지들, 꼴찌도 잘 챙겨서 다녀라」', res: ['사진이 가장 적은 {to이} 4장과 선물을 받았어요'], tone: 'good', do: (w) => ({ to: w.low, d: { [w.low]: 4 }, ops: [{ o: 'item', s: w.low }] }) },
  { id: 'whirl', e: '🌀', t: '장난꾸러기 회오리', say: '회오리가 두 사람을 휙 감아올려요.', res: ['{me와} {to} 자리가 바뀌었어요!'], tone: 'wild', hinder: true, show: 'whirl', can: (w) => w.road.length > 1 && w.road.some((s) => w.pos[s] !== w.pos[w.me]), do: (w) => { const to = w.rnd.of(w.road.filter((s) => s !== w.me && w.pos[s] !== w.pos[w.me])); return { to, hit: w.pos[to] > w.pos[w.me] ? to : undefined, ops: [{ o: 'swap', a: w.me, b: to }] }; } },
  { id: 'crow', e: '🐦', t: '반짝이를 좋아하는 새', say: '저 새는 반짝이는 것만 보면 물어 가요.', res: ['{to} 사진 3장을 물어다 꼴찌에게 줬어요'], tone: 'wild', hinder: true, can: (w) => w.top !== w.low && w.ph[w.top] >= 3, do: (w) => ({ to: w.top, hit: w.top, d: { [w.top]: -3, [w.low]: 3 } }) },
  { id: 'bubble', e: '🎈', t: '커다란 비눗방울', say: '비눗방울이 몸을 쏙 감싸고 둥실 떠올라요.', res: ['바로 앞에 가던 {to} 옆에 톡 내려앉았어요'], tone: 'good', show: 'bubble', can: (w) => w.ahead.length > 0 && w.b.spots[w.pos[w.me]].left - w.b.spots[w.pos[w.ahead[0]]].left <= 12, do: (w) => ({ to: w.ahead[0], ops: [{ o: 'to', s: w.me, i: w.pos[w.ahead[0]] }] }) },
  { id: 'rain', e: '🌧️', t: '갑자기 소나기', say: '후드득! 우산이 어디 있더라?', res: ['사진 2장이 젖어서 못 쓰게 됐어요'], tone: 'bad', show: 'rain', can: (w) => w.ph[w.me] >= 2, do: (w) => ({ d: { [w.me]: -2 }, bad: true }) },
  { id: 'nap', e: '😪', t: '꾸벅꾸벅', say: '벤치에 앉았더니 눈이 스르르…', res: ['자다 보니 세 칸 뒤였어요. 쿨쿨'], tone: 'bad', do: (w) => ({ ops: back(w, 3), bad: true }) },
  { id: 'fairy', e: '🎲', t: '주사위 요정', say: '「네 주사위, 내가 한 번 더 던져 줄게!」', res: ['한 번 더 굴려요!'], tone: 'good', do: () => ({ ops: [{ o: 'again' }] }) },
  { id: 'whistle', e: '📣', t: '놀이 대장의 호루라기', say: '삐익! 모두 모여라!', res: ['지금 바로 다 같이 놀이 한 판!'], tone: 'good', can: (w) => w.canPlay, do: (w) => ({ ops: [{ o: 'play', how: 'all', by: w.me }] }) },
  { id: 'clock', e: '⏰', t: '시간 여행 시계', say: '바늘을 어느 쪽으로 돌릴까요?', opts: ['옛날로 (이 고장 처음)', '앞날로 (네 칸 앞)'], res: ['옛날 사진을 찾았어요! 처음으로 돌아가고 사진 6장', '미래에 먼저 와 봤어요. 네 칸 앞으로!'], tone: 'wild', can: (w) => w.b.spots[w.pos[w.me]].u > 0.25, do: (w, p) => (p === 0 ? { r: 0, d: { [w.me]: 6 }, ops: [{ o: 'to', s: w.me, i: w.b.gates[w.b.spots[w.pos[w.me]].r] }] } : { r: 1, ops: go(w, 4) }) },
  { id: 'wait', e: '🙌', t: '같이 가자!', say: '뒤에서 부르는 소리가 들려요.', res: ['뒤에 있던 {to이} 여기까지 달려왔어요. 둘 다 2장'], tone: 'good', can: (w) => w.behind.length > 0, do: (w) => { const to = w.behind[w.behind.length - 1]; return { to, d: { [w.me]: 2, [to]: 2 }, ops: [{ o: 'to', s: to, i: w.pos[w.me] }] }; } },
  { id: 'lotto', e: '🎟️', t: '뽑기 가게', say: '주사위를 던져서 나온 만큼 사진을 준대요.', res: ['{n}이 나왔어요! 사진 {n}장'], tone: 'good', do: (w) => { const n = w.rnd.int(1, 6); return { n, dice: [n], d: { [w.me]: n } }; } },
  { id: 'even', e: '🎩', t: '모자 쓴 마술사', say: '모자 속 주사위는 짝수일까요, 홀수일까요?', opts: ['짝수!', '홀수!'], res: ['{n}! 딱 맞혔어요. 사진 5장', '{n}이네요. 그래도 1장은 줄게요'], tone: 'good', do: (w, p) => { const n = w.rnd.int(1, 6); const ok = (n % 2 === 0) === (p === 0); return { r: ok ? 0 : 1, n, dice: [n], d: { [w.me]: ok ? 5 : 1 } }; } },
  { id: 'lunch', e: '🍱', t: '꿀맛 도시락', say: '도시락이 딱 하나 있어요. 어떻게 할까요?', opts: ['다 같이 나눠 먹기', '몰래 혼자 먹기'], res: ['모두 배부르게 2장씩!', '냠냠. 혼자 4장! 입가에 밥풀이 붙었어요'], tone: 'good', do: (w, p) => (p === 0 ? { r: 0, d: all(w, 2) } : { r: 1, d: { [w.me]: 4 } }) },
  { id: 'fox', e: '🦊', t: '사진 좋아하는 여우', say: '여우가 사진첩을 뒤적뒤적해요.', res: ['{to} 사진 2장을 {me}에게 물어다 줬어요'], tone: 'wild', hinder: true, can: (w) => w.top !== w.me && w.ph[w.top] >= 2, do: (w) => ({ to: w.top, hit: w.top, d: { [w.top]: -2, [w.me]: 2 } }) },
  { id: 'sign', e: '🔄', t: '거꾸로 선 표지판', say: '어? 이 길이 아닌가 봐요.', res: ['두 칸 되돌아갔지만 멋진 풍경을 찾았어요. 사진 3장'], tone: 'wild', do: (w) => ({ d: { [w.me]: 3 }, ops: back(w, 2) }) },
  { id: 'twins', e: '✌️', t: '쌍둥이 주사위', say: '주사위가 둘로 쪼개졌어요!', res: ['다음 차례에는 주사위 두 개를 굴려요'], tone: 'good', do: (w) => ({ ops: [{ o: 'buff', s: w.me }] }) },
  { id: 'rock', e: '⛰️', t: '길을 막은 바위', say: '혼자서는 꿈쩍도 안 해요. 온 가족이 힘을 합쳐요!', res: ['다 같이 한편! 별을 모은 만큼 모두 사진을 받아요'], tone: 'good', can: (w) => w.canCoop, do: (w) => ({ ops: [{ o: 'play', how: 'coop', by: w.me }] }) },
  // ── 우리 동네 ──
  { id: 'aunt', e: '👵', t: '옆집 할머니', say: '「어머, 여행 가니? 이것 좀 가져가렴」', res: ['주머니가 두둑해졌어요. 선물 하나와 사진 1장'], tone: 'good', only: 'town', do: (w) => ({ d: { [w.me]: 1 }, ops: [{ o: 'item', s: w.me }] }) },
  { id: 'lace', e: '👟', t: '풀린 신발끈', say: '앗, 신발끈이 풀렸어요.', res: ['묶느라 한 칸 뒤로. 그러다 네잎클로버를 찾았어요! 사진 3장'], tone: 'good', only: 'town', do: (w) => ({ d: { [w.me]: 3 }, ops: back(w, 1) }) },
  // ── 고래 바다 ──
  { id: 'spout', e: '🐋', t: '고래의 물줄기', say: '발밑의 섬이… 섬이 아니라 고래였어요!', res: ['푸우우! 물줄기를 타고 여섯 칸 날아가요'], tone: 'good', only: 'sea', show: 'spout', do: (w) => ({ ops: go(w, 6) }) },
  { id: 'map', e: '🗺️', t: '보물 지도', say: 'X 표시가 바로 여기예요. 파 볼까요?', opts: ['파 본다!', '그냥 지나간다'], res: ['번쩍! 보물 상자다! 사진 7장', '문어가 먹물을 뿜었어요. 사진 2장이 까매졌어요', '조개껍데기랑 1장 찍었어요'], tone: 'wild', only: 'sea', do: (w, p) => (p === 1 ? { r: 2, d: { [w.me]: 1 } } : w.rnd.chance(0.6) ? { r: 0, d: { [w.me]: 7 } } : { r: 1, d: { [w.me]: -2 }, bad: true }) },
  { id: 'dolphin', e: '🐬', t: '돌고래 쇼', say: '돌고래가 줄지어 뛰어올라요.', res: ['모두 박수! 2장씩 찍었어요'], tone: 'good', only: 'sea', show: 'dolphin', do: (w) => ({ d: all(w, 2) }) },
  // ── 공룡 골짜기 ──
  { id: 'trex', e: '🦖', t: '티라노가 쫓아와요', say: '쿵! 쿵! 쿵! 땅이 흔들려요. 다 같이 뛰어요!', res: ['골짜기에 있던 모두가 앞으로 우르르 달렸어요'], tone: 'good', only: 'dino', show: 'trex', do: (w) => ({ ops: [{ o: 'many', m: each(here(w), (s) => (s === w.me ? 4 : 3)) }] }) },
  { id: 'egg', e: '🥚', t: '흔들리는 공룡알', say: '알에 금이 가기 시작했어요.', res: ['아기 공룡이 태어났어요! 선물을 물고 왔네요. 사진 3장'], tone: 'good', only: 'dino', do: (w) => ({ d: { [w.me]: 3 }, ops: [{ o: 'item', s: w.me }] }) },
  { id: 'volcano', e: '🌋', t: '화산이 펑!', say: '바닥이 부글부글… 피해요!', res: ['길 위의 모두가 슝 날아가서 여기저기 떨어졌어요'], tone: 'wild', only: 'dino', show: 'volcano', do: (w) => ({ ops: [{ o: 'many', m: each(w.road, () => w.rnd.int(w.hinder ? -2 : 1, 5)) }] }) },
  // ── 구름 나라 ──
  { id: 'bolt', e: '⚡', t: '찌릿 번개', say: '번개가 주사위를 때렸어요!', res: ['주사위가 둘이 됐어요. 바로 한 번 더 굴려요!'], tone: 'good', only: 'sky', show: 'bolt', do: (w) => ({ ops: [{ o: 'buff', s: w.me }, { o: 'again' }] }) },
  { id: 'pillow', e: '🛏️', t: '구름 침대', say: '폭신폭신… 딱 5분만.', res: ['늘어지게 쉬었어요. 사진 4장'], tone: 'good', only: 'sky', do: (w) => ({ d: { [w.me]: 4 } }) },
  { id: 'stork', e: '🕊️', t: '하얀 새 택배', say: '커다란 새가 소포를 물고 내려와요.', res: ['선물을 받고, 새 등에 타서 세 칸 앞으로!'], tone: 'good', only: 'sky', do: (w) => ({ ops: [{ o: 'item', s: w.me }, ...go(w, 3)] }) },
  // ── 눈꽃 마을 ──
  { id: 'aurora', e: '🌌', t: '오로라', say: '하늘에 초록 커튼이 펼쳐졌어요.', res: ['{me은} 4장, 모두 2장씩 찍었어요'], tone: 'good', only: 'snow', show: 'aurora', do: (w) => ({ d: all(w, 2, 4) }) },
  { id: 'slide', e: '🛷', t: '눈사태다!', say: '우르르르… 눈 위에 올라타요!', res: ['쌔앵! 여섯 칸을 미끄러져 내려가요'], tone: 'good', only: 'snow', show: 'slide', do: (w) => ({ ops: go(w, 6) }) },
  { id: 'snowball', e: '⛄', t: '눈싸움 한 판', say: '{to이} 눈뭉치를 굴려 왔어요. 주사위가 큰 사람이 이겨요!', res: ['{me이} 이겼어요! 사진 5장', '{to이} 이겼어요! 사진 5장', '비겼어요! 둘 다 3장'], tone: 'wild', only: 'snow', can: (w) => w.others.length > 0, do: (w) => { const to = w.rnd.of(w.others); const a = w.rnd.int(1, 6); const b = w.rnd.int(1, 6); return { to, dice: [a, b], r: a > b ? 0 : a < b ? 1 : 2, d: a > b ? { [w.me]: 5 } : a < b ? { [to]: 5 } : { [w.me]: 3, [to]: 3 } }; } },
  // ── 도깨비 야시장 ──
  { id: 'wrestle', e: '🤼', t: '도깨비 씨름', say: '도깨비가 샅바를 잡았어요. 어느 쪽 다리를 걸까요?', opts: ['왼쪽 다리', '오른쪽 다리'], res: ['넘어갔다! 도깨비가 사진 7장을 내놓았어요', '도깨비가 더 셌어요. 메밀묵을 나눠 먹고 2장'], tone: 'good', only: 'night', show: 'wrestle', do: (w) => (w.rnd.chance(0.5) ? { r: 0, d: { [w.me]: 7 } } : { r: 1, d: { [w.me]: 2 } }) },
  { id: 'club', e: '🔨', t: '뚝딱 방망이', say: '「사진 나와라, 뚝딱!」', res: ['우수수! 사진 6장이 쏟아졌어요'], tone: 'good', only: 'night', show: 'club', do: (w) => ({ d: { [w.me]: 6 } }) },
  { id: 'dance', e: '🎭', t: '탈춤 한마당', say: '얼쑤! 모두 어깨가 들썩들썩.', res: ['신나게 추다 보니 모두 2장씩!'], tone: 'good', only: 'night', do: (w) => ({ d: all(w, 2) }) },
  // ── 별나라 ──
  { id: 'ufo', e: '🛸', t: '반짝 비행접시', say: '비행접시가 빛줄기를 쏘아요.', res: ['{me와} {to이} 쏙 빨려 들어가서 자리가 바뀌었어요'], tone: 'wild', only: 'star', hinder: true, show: 'ufo', can: (w) => w.road.some((s) => w.pos[s] !== w.pos[w.me]), do: (w) => { const to = w.rnd.of(w.road.filter((s) => w.pos[s] !== w.pos[w.me])); return { to, hit: w.pos[to] > w.pos[w.me] ? to : undefined, ops: [{ o: 'swap', a: w.me, b: to }] }; } },
  { id: 'hole', e: '🕳️', t: '블랙홀', say: '으아아아, 빨려 들어가요!', res: ['튀어나와 보니 {n}칸 앞이에요!', '튀어나와 보니 {n}칸 뒤예요. 그래도 사진 4장'], tone: 'wild', only: 'star', show: 'hole', do: (w) => { const n = w.rnd.int(3, 7); return w.rnd.chance(0.65) ? { r: 0, n, ops: go(w, n) } : { r: 1, n: 3, d: { [w.me]: 4 }, ops: back(w, 3) }; } },
  { id: 'zodiac', e: '✨', t: '별자리 잇기', say: '별과 별을 선으로 이어 봐요.', res: ['우리 가족 별자리가 됐어요! {me은} 5장, 모두 1장'], tone: 'good', only: 'star', show: 'zodiac', do: (w) => ({ d: all(w, 1, 5) }) },
  // ── 과자 숲 ──
  { id: 'candy', e: '🍬', t: '사탕 비', say: '하늘에서 사탕이 우수수 떨어져요.', res: ['모두 입을 벌리고 받았어요. 1장에서 4장까지!'], tone: 'good', only: 'candy', show: 'candy', do: (w) => ({ d: each([w.me, ...w.others], () => w.rnd.int(1, 4)) }) },
  { id: 'gum', e: '👣', t: '껌을 밟았어요', say: '쩌억… 발이 안 떨어져요.', res: ['고무줄처럼 늘어났다가 세 칸 앞으로 피융!'], tone: 'good', only: 'candy', do: (w) => ({ ops: go(w, 3) }) },
  { id: 'cake', e: '🎂', t: '개구리 요리사', say: '「케이크 맛 좀 봐 주겠나?」', opts: ['한 입 크게!', '조금만'], res: ['너무 맛있어요! 사진 6장', '고추냉이 맛이에요! 사진 1장', '딸기 맛이에요. 사진 3장'], tone: 'good', only: 'candy', do: (w, p) => (p === 1 ? { r: 2, d: { [w.me]: 3 } } : w.rnd.chance(0.55) ? { r: 0, d: { [w.me]: 6 } } : { r: 1, d: { [w.me]: 1 } }) },
  // ── 축제 섬 ──
  { id: 'rehearsal', e: '🎇', t: '불꽃 연습', say: '축제 준비가 한창이에요. 펑!', res: ['{me은} 4장, 모두 1장씩 찍었어요'], tone: 'good', only: 'goal', show: 'burst', do: (w) => ({ d: all(w, 1, 4) }) },
];
export const evOf = (id: string | undefined): Ev | undefined => EVS.find((x) => x.id === id);

/** 아차 칸: 고장마다 둘. back 이면 뒤로, 아니면 사진이 준다 */
export interface Trap { t: string; e: string; back?: number; lose?: number }
export const TRAPS: Record<LandId, [Trap, Trap]> = {
  town: [{ e: '🍌', t: '바나나 껍질에 쭈르륵! 두 칸 뒤로', back: 2 }, { e: '🐈', t: '고양이가 사진 1장을 물고 달아났어요', lose: 1 }],
  sea: [{ e: '🌊', t: '파도에 밀려서 세 칸 뒤로', back: 3 }, { e: '🦀', t: '꽃게가 사진 2장을 싹둑!', lose: 2 }],
  dino: [{ e: '🦴', t: '공룡 발자국에 빠져서 두 칸 뒤로', back: 2 }, { e: '💨', t: '공룡 재채기에 사진 2장이 날아갔어요', lose: 2 }],
  sky: [{ e: '☁️', t: '구름이 푹 꺼졌어요. 세 칸 뒤로', back: 3 }, { e: '🌪️', t: '돌풍에 사진 2장이 훨훨', lose: 2 }],
  snow: [{ e: '🧊', t: '얼음판에 꽈당! 세 칸 뒤로', back: 3 }, { e: '🥶', t: '손이 꽁꽁. 사진 1장을 떨어뜨렸어요', lose: 1 }],
  night: [{ e: '👻', t: '깜짝이야! 놀라서 두 칸 뒤로', back: 2 }, { e: '🙈', t: '도깨비가 장난으로 사진 2장을 숨겼어요', lose: 2 }],
  star: [{ e: '🌑', t: '달 구덩이에 폭! 두 칸 뒤로', back: 2 }, { e: '🤖', t: '로봇 청소기가 사진 2장을 빨아들였어요', lose: 2 }],
  candy: [{ e: '🍯', t: '꿀에 발이 붙었어요. 두 칸 뒤로', back: 2 }, { e: '🐜', t: '개미들이 사진 2장을 영차영차', lose: 2 }],
  goal: [{ e: '🎏', t: '인파에 밀려 한 칸 뒤로', back: 1 }, { e: '🎐', t: '사진 1장을 흘렸어요', lose: 1 }],
};

// ── 여행 도구 ──
export interface Item { e: string; t: string; say: string; hinder?: true; /** 쓰기 전에 사람을 고른다 · 숫자를 고른다 · 저절로 쓰인다 */ ask?: 'who' | 'num'; auto?: true }
export const ITEMS: Record<string, Item> = {
  twin: { e: '✌️', t: '쌍둥이 주사위', say: '주사위 두 개를 굴려요' },
  pick: { e: '🎯', t: '콕 주사위', say: '1부터 6까지 내가 정해요', ask: 'num' },
  wing: { e: '👟', t: '날개 신발', say: '굴린 수에 세 칸 더 가요' },
  lens: { e: '🔭', t: '큰 렌즈', say: '이번 차례에 받는 사진이 두 배' },
  hand: { e: '🤝', t: '손잡고 가기', say: '고른 사람과 같은 수만큼 같이 가요', ask: 'who' },
  umb: { e: '☂️', t: '튼튼 우산', say: '나쁜 일을 한 번 저절로 막아요', auto: true },
  swap: { e: '🌀', t: '자리 바꾸기', say: '고른 사람과 자리를 바꾸고 굴려요', ask: 'who', hinder: true },
};
export const BAG = 2;

// ── 그날의 하늘 ──
export interface Sky { e: string; t: string; say: string; w: number }
export const SKIES: Record<string, Sky> = {
  sun: { e: '☀️', t: '맑음', say: '여행하기 딱 좋은 날이에요', w: 5 },
  wind: { e: '🍃', t: '순풍', say: '모두 한 칸씩 더 가요', w: 4 },
  photo: { e: '🌇', t: '노을', say: '사진이 잘 나와서 한 장씩 더 받아요', w: 4 },
  slow: { e: '🌫️', t: '안개', say: '천천히! 주사위는 1에서 3까지, 대신 굴릴 때마다 사진 2장', w: 2 },
  party: { e: '🎪', t: '축제날', say: '오늘 놀이에서 받는 사진은 두 배', w: 3 },
  gift: { e: '🎁', t: '선물날', say: '모두 여행 도구를 하나씩 받아요', w: 3 },
  luck: { e: '🍀', t: '행운의 날', say: '오늘 깜짝 칸에서는 좋은 일만 생겨요', w: 3 },
  play: { e: '🎮', t: '놀이의 날', say: '아침부터 다 같이 놀이 한 판!', w: 3 },
  last: { e: '🚌', t: '막차가 떠나는 날', say: '오늘이 마지막! 모두 주사위 두 개로 달려요', w: 0 },
};

// ── 글 ──
const JOSA: Record<string, [string, string]> = { 이: ['이', '가'], 은: ['은', '는'], 을: ['을', '를'], 와: ['과', '와'] };
export function fillText(text: string, o: { me?: string; to?: string; n?: number }): string {
  return text.replace(/\{(me|to|n)([이은을와])?\}/g, (_m, k: 'me' | 'to' | 'n', j?: string) => {
    const v = String(o[k] ?? '?'); if (!j) return v; const b = batchim(v); const [yes, no] = JOSA[j]; return v + (b === null ? `${yes}(${no})` : b ? yes : no);
  });
}
