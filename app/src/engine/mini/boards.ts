// 🗺️ 판 (오빠 요청 2026-12-31 「반복성 높은 게임 다양화」): 늘 똑같던 미니게임에 판을 여러 가지 둔다.
// 심판이 판이 시작될 때(소개 전에) 하나를 뽑고 모두 같은 판을 한다. 고르는 스위치는 없다: 저절로 바뀌고, 요즘 나온 판은 쉰다 (engine/fresh.ts).
// 어느 판인지는 시드에 들어 있다: 시드를 판의 수로 나눈 나머지(boardOf). 그래서 코스 만들기 · NPC · 화면이 시드만 보고 똑같이 안다.
// 판을 더하려면: 여기 맨 뒤에 한 줄 + 그 게임의 셈에 한 칸. 0 번은 늘 처음부터 있던 판이다.
import type { MiniKind } from '../miniMath';

export interface Board {
  emoji: string;
  title: string;
  /** 소개 화면의 한 줄: 이 판에서만 다른 것 */
  text: string;
}
export const BOARDS = {
  meteor: [
    { emoji: '☄️', title: '운석 폭풍', text: '소나기, 거대 운석, 혜성이 순서를 바꿔 가며 쏟아져요!' },
    { emoji: '🐉', title: '용의 행렬', text: '운석이 줄지어 용처럼 꿈틀거리며 내려와요! 꼬리 사이를 노려요.' },
    { emoji: '🌀', title: '소용돌이 은하', text: '검은 구멍이 돌면서 운석을 뿜어요! 도는 쪽을 보고 같이 움직여요.' },
    { emoji: '🎆', title: '우주 불꽃놀이', text: '불꽃탄이 내려오다 펑! 동그랗게 퍼지는 불씨 사이로 빠져나가요.' },
    { emoji: '🚇', title: '운석 동굴', text: '양쪽이 운석으로 꽉 막힌 굴이에요! 구불구불한 길을 따라가요.' },
    { emoji: '🌠', title: '별똥별 잔치', text: '별이 줄줄이 떨어져요! 혜성을 피하면서 별을 많이 먹어요.' },
  ],
  ice: [
    { emoji: '🧊', title: '네모 얼음판', text: '반듯한 얼음판이에요. 금 간 얼음을 조심해요!' },
    { emoji: '💗', title: '하트 얼음', text: '하트 모양 얼음이에요. 물고기가 차례마다 올라와요!' },
    { emoji: '🌊', title: '파도치는 바다', text: '파도가 칠 한 줄이 미리 보여요. 그 줄에 서면 풍덩!' },
    { emoji: '🐋', title: '고래가 사는 바다', text: '고래 그림자가 보이면 피해요! 그 자리 얼음을 뚫고 올라와요.' },
    { emoji: '❄️', title: '다시 어는 호수', text: '깨진 얼음이 차례마다 다시 얼어요. 오래오래 버텨요!' },
    { emoji: '🏝️', title: '기우뚱 두 섬', text: '사람이 더 몰린 섬은 기우뚱! 그 섬의 금 간 얼음은 모두 깨져요.' },
  ],
  flick: [
    { emoji: '🪵', title: '둥근 나무판', text: '아무것도 없는 반듯한 판이에요.' },
    { emoji: '🕳️', title: '구멍 뚫린 판', text: '가운데에 구멍이 있어요! 바깥으로도, 안으로도 떨어뜨려요.' },
    { emoji: '🍄', title: '통통 버섯판', text: '가운데 버섯에 부딪히면 더 세게 튕겨 나와요!' },
    { emoji: '⛸️', title: '미끌미끌 얼음판', text: '알이 아주 멀리 미끄러져요! 살살 튕겨요.' },
    { emoji: '📍', title: '말뚝판', text: '말뚝이 둥글게 박혀 있어요. 튕겨서 노리거나 뒤에 숨어요.' },
    { emoji: '🚧', title: '울타리판', text: '가장자리에 울타리가 있어요. 틈으로 밀어내요! 갈수록 짧아져요.' },
  ],
  touch: [
    { emoji: '🔢', title: '차례로', text: '1부터 차례로 눌러요!' },
    { emoji: '⏪', title: '거꾸로', text: '가장 큰 수부터 거꾸로 1까지 눌러요!' },
    { emoji: '🔤', title: '가나다', text: '숫자 대신 가, 나, 다 차례로 눌러요!' },
    { emoji: '🚥', title: '빨강 파랑', text: '빨강 1, 파랑 1, 빨강 2, 파랑 2… 번갈아 눌러요!' },
    { emoji: '🦘', title: '건너뛰는 수', text: '수가 띄엄띄엄 있어요. 가장 작은 수부터 차례로 눌러요!' },
    { emoji: '🙃', title: '제멋대로 글씨', text: '크기도 기울기도 제멋대로예요! 1부터 차례로 눌러요.' },
  ],
  oddcolor: [
    { emoji: '🎨', title: '색', text: '한 칸만 색이 살짝 달라요!' },
    { emoji: '🐻', title: '그림', text: '한 칸만 다른 그림이에요!' },
    { emoji: '🔤', title: '글자', text: '한 칸만 다른 글자예요! 닮은 글자에 속지 마요.' },
    { emoji: '↗️', title: '기울기', text: '화살표 하나만 다른 쪽을 봐요!' },
    { emoji: '⭕', title: '크기', text: '동그라미 하나만 크기가 달라요!' },
    { emoji: '🎪', title: '뒤죽박죽', text: '색, 그림, 글자, 기울기, 크기가 섞여서 나와요!' },
  ],
  stack: [
    { emoji: '🍰', title: '시루떡', text: '왔다 갔다 하는 떡을 딱 맞춰 쌓아요!' },
    { emoji: '🌈', title: '무지개떡', text: '층마다 떡의 빠르기가 달라요! 느리다가 갑자기 빨라져요.' },
    { emoji: '🛝', title: '그네 인절미', text: '떡이 그네처럼 움직여요. 가운데에서 휙! 끝에서 느릿느릿.' },
    { emoji: '🎂', title: '흔들흔들 케이크', text: '쌓은 케이크가 접시째 흔들려요! 케이크를 보고 떨어뜨려요.' },
    { emoji: '👻', title: '도깨비떡', text: '떡이 사라졌다 나타났다 해요! 마음속으로 따라가요.' },
    { emoji: '🐢', title: '멈칫 찹쌀떡', text: '떡이 멈칫멈칫 가요! 멈춘 자리에서 노려요.' },
  ],
  firework: [
    { emoji: '🏮', title: '강마을 밤하늘', text: '소원 등불이 두둥실 떠다녀요. 불꽃으로 밝히면 점수를 더 줘요!' },
    { emoji: '🌬️', title: '바람 부는 바닷가', text: '불꽃이 바람에 밀려요! 깃발이 날리는 쪽을 보고 쏴요.' },
    { emoji: '⛄', title: '눈 덮인 산골', text: '등불 넷이 줄지어 떠올라요! 크게 키워서 한꺼번에 밝혀요.' },
    { emoji: '🎡', title: '밤의 놀이공원', text: '같은 색 불꽃이 줄줄이 나와요! 길게 길게 이어요.' },
  ],
  mash: [
    { emoji: '🚀', title: '로켓', text: '마구 눌러서 로켓을 띄워요!' },
    { emoji: '🌺', title: '무궁화 꽃이 피었습니다', text: '술래가 돌아보면 멈춰요! 그때 누르면 깎여요.' },
    { emoji: '💎', title: '보석 광산', text: '바위를 톡톡 깨요! 깨지면 다른 자리에 새 바위가 나와요.' },
  ],
  shake: [
    { emoji: '🍾', title: '탄산병', text: '힘껏 흔들어서 탄산병을 터뜨려요!' },
    { emoji: '🌺', title: '무궁화 꽃이 피었습니다', text: '술래가 돌아보면 얼음! 그때 흔들면 깎여요.' },
  ],
  bomb: [
    { emoji: '🧮', title: '셈 폭탄', text: '셈 문제를 맞혀서 넘겨요!' },
    { emoji: '👀', title: '눈썰미 폭탄', text: '몇 개인지 세고, 다리 수와 이어질 수를 맞혀서 넘겨요!' },
    { emoji: '💬', title: '낱말 폭탄', text: '반대말, 첫소리, 글자 수를 맞혀서 넘겨요!' },
    { emoji: '🎪', title: '뒤죽박죽 폭탄', text: '셈, 눈썰미, 낱말 문제가 섞여서 나와요!' },
  ],
  tug: [
    { emoji: '🏫', title: '가을 운동회', text: '만국기 펄럭이는 운동장이에요. 힘껏 당겨요!' },
    { emoji: '🦀', title: '푹푹 갯벌', text: '발이 푹푹 빠져서 줄이 자꾸 가운데로 돌아와요. 끝까지 몰라요!' },
    { emoji: '⛸️', title: '얼음 호수', text: '한번 밀리면 쭉 미끄러져요! 처음부터 바짝 당겨요.' },
    { emoji: '🏮', title: '달밤 잔치', text: '박자가 빨라졌다 느려졌다 해요! 북소리를 잘 들어요.' },
  ],
  fishing: [
    { emoji: '🏔️', title: '산골 호수', text: '빙어부터 모캐까지 골고루 물어요!' },
    { emoji: '🌌', title: '오로라 밤', text: '황금 빙어가 자주 와요! 빨리 물고 빨리 놓으니 얼른 채요.' },
    { emoji: '🌨️', title: '눈보라 치는 날', text: '찌가 자꾸 까딱거려요! 진짜로 쑥 들어갈 때만 채요.' },
    { emoji: '🧰', title: '보물이 잠긴 호수', text: '보물 상자와 낡은 장화가 섞여 있어요! 그림자를 잘 봐요.' },
  ],
} satisfies Partial<Record<MiniKind, Board[]>>;
export type BoardKind = keyof typeof BOARDS;
export const BOARD_KINDS = Object.keys(BOARDS) as BoardKind[];
export const hasBoards = (k: MiniKind | ''): k is BoardKind => !!k && k in BOARDS;
export const boardCount = (k: MiniKind | ''): number => (hasBoards(k) ? BOARDS[k].length : 1);
/** 이 시드의 판 번호 */
export const boardOf = (k: BoardKind, seed: number): number => Math.abs(seed) % BOARDS[k].length;
/** 시드를 조금 밀어서 n 번 판이 되게 */
export const seedFor = (k: BoardKind, seed: number, n: number): number => { const m = BOARDS[k].length; return seed - (seed % m) + (n % m); };
/** 소개와 위쪽 줄에 쓸 이름. 판이 하나뿐인 게임이면 null */
export const boardInfo = (k: MiniKind | '', n: number): Board | null => (hasBoards(k) ? (BOARDS[k] as Board[])[n] ?? null : null);
