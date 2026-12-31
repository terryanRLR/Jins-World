// 미니게임 마당 셈 (설계안 1-5, 6): 순위 · 점수 · 눈치게임 판정 · 폭탄 문제 · NPC
// 순수 함수만. 규칙 코드(minigames.ts) · NPC · 시험 · 화면이 같이 쓴다.
import { retime, spanOf } from './mini/span';
import { rngInt, rngNext } from './rng';
import type { NpcLevel } from './types';

export type MiniKind = 'reaction' | 'nunchi' | 'mash' | 'shake' | 'bomb' | 'vote' | 'balance' | 'stopwatch' | 'touch' | 'flags' | 'colors'
  | 'oddcolor' | 'mathrace' | 'meteor' | 'stack' | 'wordbomb' | 'bricks' | 'dishes' | 'sudoku' | 'sky' | 'patch'
  | 'firework' | 'fishing' | 'rhythm' | 'sling' | 'golf' | 'pairs' | 'sachun' | 'ice' | 'snow' | 'siege' | 'flick' | 'war' | 'duel' | 'zoo' | 'pinball' | 'bubble' | 'tangram' | 'bell' | 'draw' | 'tug';

/** 난이도 스위치: 코스를 만드는 모든 게임이 따른다. 쉬움은 아이 · 어르신도 편하게 */
export type MiniLevel = 'easy' | 'normal' | 'hard';
export const MINI_LEVELS: MiniLevel[] = ['easy', 'normal', 'hard'];

export const KINDS: MiniKind[] = [
  'reaction', 'nunchi', 'mash', 'shake', 'bomb', 'vote', 'balance', 'stopwatch', 'touch', 'flags', 'colors',
  'oddcolor', 'mathrace', 'meteor', 'stack', 'wordbomb', 'bricks', 'dishes', 'sudoku', 'sky', 'patch', 'golf', 'pairs', 'sachun', 'sling', 'rhythm', 'firework', 'fishing',
  'ice', 'snow', 'siege', 'flick', 'war', 'duel', 'zoo', 'pinball', 'bubble', 'tangram', 'bell', 'draw', 'tug',
];
/** NPC 가 끼지 않는 게임 (가족 이야기 · 낱말을 가족이 심사해서, 설계안 1-5) */
export const HUMAN_ONLY: MiniKind[] = ['vote', 'balance', 'wordbomb'];
/** 한 명씩 해도 되는 게임 (폰 하나 모드, 설계안 2-6: 반응속도 · 연타 · 흔들기 + 같은 시드 코스) */
export const SOLO_KINDS: MiniKind[] = ['reaction', 'mash', 'shake', 'stopwatch', 'touch', 'flags', 'colors', 'oddcolor', 'mathrace', 'meteor', 'stack', 'bricks', 'dishes', 'sudoku', 'sky', 'patch', 'golf', 'pairs', 'sachun', 'sling', 'rhythm', 'firework', 'fishing'];

/**
 * 갈래 (오빠 요청 2026-12-22): 경쟁 = 각자 해서 기록을 겨룬다 (가장 빠르게 · 오래 · 많이), 배틀 = 서로 맞붙어서 살아남는다, 이야기 = 가족 생각을 고른다.
 * 경쟁은 수가 많아서 대기실에서 셋으로 나눠 보인다.
 */
export type MiniGroup = 'race' | 'battle' | 'talk';
export const KIND_SHELVES: { group: MiniGroup; title: string; list: MiniKind[] }[] = [
  { group: 'race', title: '🏁 경쟁: 오락실', list: ['firework', 'fishing', 'sling', 'golf', 'sky', 'meteor', 'bricks', 'stack'] },
  { group: 'race', title: '🏁 경쟁: 머리 쓰기', list: ['sachun', 'pairs', 'patch', 'dishes', 'sudoku', 'mathrace', 'touch', 'oddcolor', 'colors'] },
  { group: 'race', title: '🏁 경쟁: 순발력', list: ['rhythm', 'reaction', 'flags', 'stopwatch', 'mash', 'shake'] },
  { group: 'battle', title: '⚔️ 배틀: 끝까지 살아남기', list: ['tug', 'zoo', 'pinball', 'bubble', 'tangram', 'flick', 'bell', 'siege', 'duel', 'ice', 'snow', 'war', 'nunchi', 'bomb', 'wordbomb'] },
  { group: 'talk', title: '💬 가족 이야기', list: ['draw', 'vote', 'balance'] },
];
export const groupOf = (k: MiniKind): MiniGroup => KIND_SHELVES.find((s) => s.list.includes(k))!.group;

type How = string | Record<MiniLevel, string>;
export const KIND_INFO: Record<MiniKind, { title: string; emoji: string; how: How }> = {
  reaction: { title: '신호등 반응속도', emoji: '🚦', how: {
    easy: '세 번 해요! 빨강이 초록으로 바뀌는 순간 눌러요. 초록 전에 누르면 1초로 쳐요.',
    normal: '세 번 해요! 초록일 때만 눌러요. 가끔 노랑이 속여요. 초록 전에 누르면 1초로 쳐요.',
    hard: '세 번 해요! 초록일 때만 눌러요. 노랑도 파랑도 다 속임수! 초록 전에 누르면 1초로 쳐요.' } },
  nunchi: { title: '눈치게임', emoji: '👀', how: '1부터 차례로 숫자를 눌러요. 0.3초 안에 둘이 같이 누르면 둘 다 탈락, 끝까지 못 누른 사람도 탈락!' },
  mash: { title: '연타왕', emoji: '🚀', how: {
    easy: '10초 동안 최대한 많이 눌러요!',
    normal: '10초 동안 마구 눌러요! 마지막 3초는 피버, 한 번이 두 번!',
    hard: '10초 동안 마구 눌러요! 단추가 둘이면 번갈아 눌러야 해요. 마지막 3초는 피버, 한 번이 두 번!' } },
  shake: { title: '흔들기왕', emoji: '🍾', how: {
    easy: '10초 동안 폰을 힘껏 흔들어요! (폰을 꼭 쥐고)',
    normal: '10초 동안 힘껏 흔들어요! 마지막 3초는 피버, 한 번이 두 번! (폰을 꼭 쥐고)',
    hard: '10초 동안 힘껏 흔들어요! 마지막 3초는 피버, 한 번이 두 번! (폰을 꼭 쥐고)' } },
  bomb: { title: '폭탄 돌리기', emoji: '💣', how: '폭탄을 받으면 문제를 맞혀서 다음 사람에게 넘겨요. 언제 터질지 몰라요!' },
  vote: { title: '우리 가족 투표', emoji: '🗳️', how: '질문에 맞는 사람을 몰래 골라요. 가장 많이 뽑힌 사람을 고른 사람이 이겨요.' },
  balance: { title: '밸런스 게임', emoji: '⚖️', how: '둘 중 하나를 골라요. 적게 고른 쪽이 져요!' },
  stopwatch: { title: '스톱워치 멈추기', emoji: '⏱', how: {
    easy: '목표 시간에 딱 맞춰 멈춰요! 3초 뒤에는 숫자가 가려져요. 마음속으로 세어요.',
    normal: '목표 시간에 딱 맞춰 멈춰요! 2.5초 뒤에는 숫자가 가려져요. 마음속으로 세어요.',
    hard: '0.1초까지 정해진 목표에 멈춰요! 1.5초 뒤에는 숫자가 가려져요.' } },
  touch: { title: '숫자 터치', emoji: '🔢', how: { easy: '열여섯 칸을 차례에 맞게 빨리 눌러요!', normal: '스물다섯 칸을 차례에 맞게 빨리 눌러요. 30초 안에!', hard: '서른여섯 칸을 차례에 맞게 빨리 눌러요. 45초 안에!' } },
  flags: { title: '청기 백기', emoji: '🚩', how: {
    easy: '말하는 대로 깃발을 올리거나 내려요. 한 번 하면 둘 다 제자리로 돌아와요. 「마!」면 가만히!',
    normal: '말하는 대로 올리고 내려요. 한 번 하면 둘 다 제자리로! 「~하지 마」, 「~말고」를 조심해요.',
    hard: '아주 빨라요! 한 번 하면 둘 다 제자리로. 「올리지 말고 내려」 같은 함정이 가득해요.' } },
  colors: { title: '색깔 함정', emoji: '🎨', how: {
    easy: '글자가 아니라 글자 「색」을 눌러요! 20초 동안 맞히면 +1, 틀리면 −1.',
    normal: '글자가 아니라 글자 「색」을 눌러요! 20초 동안 맞히면 +1, 틀리면 −1.',
    hard: '위에 「색」이라고 나오면 색을, 「글자」라고 나오면 글자를 눌러요! 맞히면 +1, 틀리면 −1.' } },
  oddcolor: { title: '다른 하나 찾기', emoji: '🔍', how: '한 칸만 달라요. 찾아서 눌러요! 갈수록 칸이 많아지고 더 닮아 가요. 20초 동안 몇 개?' },
  mathrace: { title: '암산 레이스', emoji: '🧮', how: {
    easy: '쉬운 더하기와 빼기를 25초 동안 최대한 많이! 맞히면 +1, 틀리면 −1.',
    normal: '25초 동안 최대한 많이! 갈수록 어려워지고 빈칸 □ 문제도 나와요. 맞히면 +1, 틀리면 −1.',
    hard: '두 자리, 나누기, 세 수 셈까지! 25초 동안 최대한 많이. 맞히면 +1, 틀리면 −1.' } },
  meteor: { title: '운석 피하기', emoji: '☄️', how: '화면을 누르고 움직이면 우주선이 따라와요. 운석을 피하고 별을 먹어요! 아슬아슬하게 스치면 점수를 더 줘요.' },
  stack: { title: '시루떡 쌓기', emoji: '🍰', how: '움직이는 떡을 눌러서 떨어뜨려요. 삐져나온 만큼 잘려요. 세 번 이어서 딱 맞추면 떡이 다시 커져요!' },
  bricks: { title: '벽돌 깨기', emoji: '🧱', how: {
    easy: '막대를 움직여 공을 튕기고 벽돌을 깨요! 떨어지는 아이템을 받으면 막대가 길어지거나 공이 늘어나요. 60초 점수 내기!',
    normal: '막대를 움직여 공을 튕기고 벽돌을 깨요! 떨어지는 아이템을 받아요: 긴 막대, 관통, 공 셋. 막대에 닿기 전에 이어서 깨면 점수가 커져요.',
    hard: '짧은 막대, 빠른 공, 안 깨지는 쇠벽돌! 아이템을 받고 60초 동안 최대한 많이 깨요. 공을 놓치면 잠깐 쉬어요.' } },
  dishes: { title: '반찬 맞추기', emoji: '🍱', how: {
    easy: '이웃한 반찬 둘을 바꿔서 같은 반찬 셋을 나란히! 60초 동안 많이 먹어요. 넷이면 젓가락, 다섯이면 도시락이 나와요.',
    normal: '이웃한 반찬 둘을 바꿔서 같은 반찬 셋을 나란히! 넷이면 한 줄을 먹는 젓가락, 다섯이면 같은 반찬을 다 먹는 도시락이 나와요.',
    hard: '반찬이 일곱 가지! 둘을 바꿔서 셋을 나란히 놓아요. 이어서 터지면 점수가 최대 다섯 배예요.' } },
  sudoku: { title: '꼬마 스도쿠', emoji: '🔲', how: {
    easy: '가로, 세로, 굵은 네모 안에 1부터 4까지 한 번씩! 60초 동안 빈칸을 채워요. 틀리면 −5점.',
    normal: '가로, 세로, 굵은 네모 안에 숫자가 한 번씩만! 4칸으로 몸을 풀고 6칸으로 가요. 80초, 틀리면 −5점.',
    hard: '처음부터 6칸! 가로, 세로, 굵은 네모 안에 1부터 6까지 한 번씩. 100초, 틀리면 −5점.' } },
  sky: { title: '종이비행기 대작전', emoji: '🛩️', how: {
    easy: '손가락으로 비행기를 움직여요. 총알은 저절로! 종이접기 친구들을 날리고, 위험하면 폭죽이 저절로 지켜 줘요. 60초 점수 내기!',
    normal: '손가락으로 비행기를 움직여요. 총알은 저절로! 이어서 맞히면 점수가 5배까지. 위험하면 🎆 폭죽! 마지막엔 종이용, 종이문어, 종이호랑이 가운데 대장 하나가 나와요!',
    hard: '먹물이 비처럼 쏟아져요! 틈으로 빠져나가고, 스치면 점수를 더 줘요. 이어서 맞히면 5배까지, 위험하면 🎆 폭죽! 대장 셋 가운데 하나가 나와요. 이겨 봐요!' } },
  patch: { title: '조각보 맞추기', emoji: '🧵', how: {
    easy: '천 조각을 끌어다 빈 모양을 빈틈없이 덮어요! 가까이 가면 착 붙어요. 90초 동안 많이 만들어요. 막히면 💡 도와줘!',
    normal: '천 조각을 끌어다 빈 모양을 빈틈없이 덮어요! 톡 누르면 조각이 돌아가요. 90초 동안 많이 만들어요. 막히면 💡 도와줘!',
    hard: '조각을 돌리고 뒤집어서 빈 모양을 덮어요! 조각은 다섯에서 여덟 개. 90초 동안 많이 만들어요. 점수가 같으면 먼저 끝낸 사람이 위!' } },
  sling: { title: '새총 와르르', emoji: '🥔', how: {
    easy: '아무 데나 누르고 뒤로 당겼다 놓으면 감자가 날아가요! 탑을 와르르 무너뜨려 꼬마 도깨비를 쫓아내요. 모두 같은 탑으로 100초 점수 내기!',
    normal: '뒤로 당겼다 놓아서 쏴요! 도깨비는 100점, 무너진 조각은 10점. 감자를 아끼면 하나에 50점 더. 모두 같은 탑으로 100초 점수 내기!',
    hard: '감자는 적고 미리 보이는 길은 짧아요! 무거운 호박, 누르면 터지는 뻥튀기를 잘 써서 도깨비를 쫓아내요. 모두 같은 탑으로 100초 점수 내기!' } },
  rhythm: { title: '리듬 장단', emoji: '🥁', how: {
    easy: '상모 꼬리가 빙글빙글 돌아요. 꼬리 끝이 동그라미에 닿는 순간 아무 데나 톡! 처음 네 박은 듣고, 그다음 네 박은 몸풀기예요. 1분쯤 점수 내기!',
    normal: '상모 꼬리 끝이 닿는 순간 북을 쳐요! 빨강 「쿵」은 왼쪽, 파랑 「덕」은 오른쪽, 노랑 「덩」은 둘 다. 노란 띠에서는 마구 두드려요. 이어서 칠수록 점수가 커지고, 헛손질하면 깎여요.',
    hard: '빠르고 촘촘한 가락이에요! 빨강 「쿵」은 왼쪽, 파랑 「덕」은 오른쪽, 노랑 「덩」은 둘 다. 노란 띠에서는 마구 두드려요. 마지막 휘모리는 정신없이 몰아쳐요.' } },
  firework: { title: '새해 불꽃놀이', emoji: '🎆', how: {
    easy: '아래 대포를 꾹 눌렀다 떼면 불꽃이 슝! 고리가 불꽃에 딱 모이는 순간 하늘을 톡 눌러 터뜨려요. 같은 색을 이어 터뜨리면 점점 커져요. 50초 점수 내기!',
    normal: '대포를 꾹 눌렀다 떼면 슝! 제일 높은 순간에 하늘을 톡! 같은 색을 이어 터뜨리면 점점 커지고, 큰 불꽃이 소원 등불을 밝히면 점수를 더 줘요. 마지막 10초는 마구 쏘는 마무리 불꽃!',
    hard: '힘이 다 차면 다시 줄어들어요! 빠르게 올라가는 불꽃을 꼭대기에서 톡. 다섯 가지 색 가운데 같은 색을 이어서 크게, 소원 등불까지 노려요. 마지막 10초는 마무리 불꽃!' } },
  fishing: { title: '얼음낚시', emoji: '🎣', how: {
    easy: '찌가 물속으로 쑥! 들어가면 화면을 톡 눌러요. 그다음 꾹 누르면 줄이 감기고, 떼면 풀려요. 물고기가 힘쓸 때는 손을 떼요. 90초 점수 내기!',
    normal: '찌가 쑥! 들어가는 순간 톡 눌러 채요. 살짝 까딱이는 건 가짜예요! 꾹 누르면 감고, 물고기가 힘쓰면 손을 떼요. 줄이 끊어지면 놓쳐요. 가끔 엄청 큰 놈이 와요!',
    hard: '가짜 입질이 많고 줄이 금방 끊어져요! 쑥 들어갈 때만 톡, 쉴 때 꾹 감고 힘쓸 때 떼요. 줄이 팽팽할수록 빨리 감겨요. 이어서 낚으면 점수가 커져요.' } },
  golf: { title: '미니 골프', emoji: '⛳', how: {
    easy: '아무 데나 누르고 뒤로 당겼다 놓으면 공이 굴러가요. 벽에 튕겨서 구멍에 넣어요! 네 홀을 적게 치고 넣은 사람이 이겨요.',
    normal: '뒤로 당겼다 놓아서 공을 굴려요. 벽에 튕기고, 풍차를 피하고, 연못을 조심해요! 다섯 홀을 적게 치고 넣은 사람이 이겨요.',
    hard: '움직이는 문, 비탈, 방울 숲! 너무 세면 구멍을 지나쳐요. 다섯 홀을 적게 치고 넣은 사람이 이겨요. 같으면 빨리 끝낸 사람이 위!' } },
  pairs: { title: '같은 그림 찾기', emoji: '🃏', how: {
    easy: '처음에 잠깐 다 보여 줘요. 잘 외워 두었다가 카드 둘을 뒤집어 같은 그림을 찾아요! 틀려도 점수는 안 깎여요.',
    normal: '처음에 잠깐만 보여 줘요. 카드 둘을 뒤집어 같은 그림을 찾아요! 이어서 맞히면 점수가 더 커져요.',
    hard: '같은 그림이라도 색이 다르면 짝이 아니에요! 하나를 찾을 때마다 다른 카드 두 장이 슬쩍 자리를 바꿔요. 눈으로 따라가요.' } },
  sachun: { title: '화투 사천성', emoji: '🎴', how: {
    easy: '같은 달 화투 두 장을 차례로 눌러요. 길이 이어지면 사라져요! 길은 빈칸으로만 가고 두 번까지 꺾여요. 막히면 💡 도와줘!',
    normal: '왼쪽 위 숫자가 같은 화투 두 장을 이어서 없애요! 길은 빈칸으로만 가고 두 번까지 꺾여요. 판 바깥으로 돌아가도 돼요. 빨리 이으면 점수가 커져요.',
    hard: '없앨 때마다 위에 있던 패가 내려와요! 같은 달 두 장을 이어서 없애요. 길은 두 번까지 꺾여요. 빨리 이으면 점수가 커져요.' } },
  ice: { title: '살얼음판', emoji: '🧊', how: {
    easy: '어느 얼음에 설지 몰래 골라요! 금 간 얼음은 잘 깨지고, 둘이 같은 칸에 서면 꼭 깨져요. 하트 셋, 마지막까지 버텨요.',
    normal: '어느 얼음에 설지 몰래 골라요! 금 간 얼음은 잘 깨지고, 둘이 같은 칸에 서면 꼭 깨져요. 물고기를 먹으면 하트 하나 더!',
    hard: '몰래 골라서 서요! 멀쩡한 얼음도 갑자기 깨져요. 둘이 같은 칸이면 꼭 깨져요. 물고기를 먹으면 하트 하나 더!' } },
  snow: { title: '눈싸움', emoji: '⛄', how: {
    easy: '뭉치기, 막기, 던지기 중 하나를 몰래 골라요! 한꺼번에 펼쳐요. 이어서 두 번은 못 막아요. 하트를 지켜요.',
    normal: '뭉치기, 막기, 던지기 중 하나를 몰래 골라요! 한꺼번에 펼쳐요. 막으면 눈뭉치가 하나 생기지만, 이어서 두 번은 못 막아요.',
    hard: '하트는 둘뿐! 뭉치기, 막기, 던지기 중 하나를 몰래 골라요. 이어서 두 번은 못 막으니 방금 막은 사람을 노려요.' } },
  siege: { title: '물풍선 포격 대결', emoji: '🎈', how: {
    easy: '언덕 위에서 몰래 조준해요! 당겼다 놓고 「준비 완료」를 누르면, 모두의 물풍선이 한꺼번에 날아가요. 하트 다섯. 연못이 차오르면 높은 곳으로!',
    normal: '몰래 조준하고 한꺼번에 쏴요! 한 걸음 옮겨서 피할 수도 있어요. 땅은 파이고, 5번째부터 연못이 차올라요. 바람을 꼭 봐요.',
    hard: '하트는 셋, 바람은 세고 미리 보이는 길은 짧아요! 몰래 조준하고 한꺼번에 쏴요. 4번째부터 연못이 차올라요. 높은 곳을 지켜요.' } },
  flick: { title: '알까기', emoji: '⚫', how: {
    easy: '내 알을 골라 뒤로 당겨 겨누고 「준비 완료」! 모두의 알이 한꺼번에 튕겨요. 남의 알을 판 밖으로 밀어내고 내 알을 지켜요.',
    normal: '몰래 겨누고 한꺼번에 튕겨요! 남의 알을 밀어내요. 4번째부터 판이 깎이니 가장자리를 조심해요. 무거운 무쇠알은 한 번만!',
    hard: '알은 적고 미리 보이는 길은 짧아요! 몰래 겨누고 한꺼번에 튕겨요. 3번째부터 판이 깎여요. 무거운 무쇠알은 한 번만!' } },
  war: { title: '운석 전쟁', emoji: '🌠', how: '운석을 피해 끝까지 살아남아요! 별 셋을 먹으면 다른 사람에게 거대 운석이 날아가요. 떨어져도 끝이 아니에요. 유령이 되어 혜성을 던져요!' },
  duel: { title: '택배 블록 대결', emoji: '📦', how: {
    easy: '내려오는 상자를 돌리고 옮겨서 가로 한 줄을 꽉 채워요! 채운 줄은 발송되고, 상대 창고에 「반품」 줄이 올라가요. 하트는 둘, 창고가 넘치지 않게 버텨요.',
    normal: '상자로 가로 한 줄을 꽉 채우면 발송! 상대 창고에 「반품」 줄이 올라가요. 나에게 오는 반품은 줄을 채워서 막아요. 창고가 넘치면 하트를 잃어요.',
    hard: '상자가 빨리 내려와요! 줄을 채워 반품을 보내고, 오는 반품은 채워서 막아요. 한꺼번에 여러 줄, 이어서 보내기, ⭐ 특급이면 더 많이 보내요.' } },
  zoo: { title: '동물 톡톡 대결', emoji: '🐾', how: {
    easy: '이웃한 동물 둘을 바꿔서 같은 동물 셋을 나란히! 이어서 터뜨리면 다른 사람 숲에 밤송이가 떨어져요. 밤송이는 옆에서 터뜨리면 깨져요. 하트는 셋!',
    normal: '같은 동물 셋을 맞춰 톡! 이어서 터뜨리면 남의 숲에 밤송이가 떨어져요. 나에게 오는 밤송이는 크게 터뜨려서 막아요. 밤송이가 가득 차면 하트를 잃어요.',
    hard: '동물이 일곱 가지! 넷이면 폭죽, 다섯이면 무지개가 나와요. 이어서 크게 터뜨려 밤송이를 보내고, 오는 밤송이는 터뜨려서 막아요. 하트는 둘뿐!' } },
  pinball: { title: '달나라 핀볼', emoji: '🌕', how: {
    easy: '화면 왼쪽과 오른쪽을 눌러 방망이로 공을 쳐요! 90초 동안 점수를 많이 모아요. 별 다섯이나 위쪽 글자 셋을 다 채우면 다른 사람 판에 구름이나 회오리가 날아가요.',
    normal: '왼쪽, 오른쪽을 눌러 방망이로 공을 쳐요! 90초 점수 내기예요. 별 다섯이나 위쪽 글자 셋을 채우면 남의 판에 방해가 날아가요. 방해를 받는 동안은 점수가 1.5배! 마구 치면 방망이가 지쳐요.',
    hard: '공이 빠르고 방망이가 짧아요! 90초 동안 점수를 모아요. 별 다섯이나 위쪽 글자 셋을 채우면 남의 판에 방해가 날아가요. 마지막 15초 보름달에는 두 배!' } },
  bubble: { title: '방울방울 개구리', emoji: '🐸', how: {
    easy: '손가락으로 겨누고 떼면 방울을 쏴요! 같은 색 셋이 붙으면 톡 터지고, 매달린 방울은 우수수 떨어져요. 90초 동안 점수를 많이 모아요. 많이 떨어뜨리면 다른 사람에게 방해가 가요.',
    normal: '방울을 쏘아 같은 색 셋을 붙이면 톡! 90초 점수 내기예요. 여섯 개 넘게 떨어뜨리거나 네 번 이어서 터뜨리면 남의 판에 방해가 가요. 방해를 받는 동안은 점수가 1.5배!',
    hard: '색이 여섯 가지, 겨냥 줄은 짧아요! 벽에 튕겨서 깊이 넣고, 이어서 터뜨리면 무지개 방울이 나와요. 크게 떨어뜨리면 남의 판에 방해가 가요. 마지막 15초는 두 배!' } },
  tangram: { title: '칠교 겨루기', emoji: '🧩', how: {
    easy: '모두 같은 그림자를 받아요! 조각을 끌어서 그림자를 남보다 먼저 채워요. 톡 누르면 조각이 돌아가요. 몇 조각은 미리 놓여 있어요. 그림은 셋!',
    normal: '모두 같은 그림자를 받아요! 칠교 조각을 끌어서 남보다 먼저 채워요. 톡 누르면 돌아가고, 기운 네모는 뒤집을 수도 있어요. 한 명이 끝내면 남은 시간은 20초!',
    hard: '칠교 일곱 조각으로 그림자를 처음부터 채워요! 남보다 먼저 채울수록 점수가 커요. 한 명이 끝내면 남은 시간은 20초!' } },
  bell: { title: '열 만들기 종', emoji: '🔔', how: {
    easy: '카드가 한 장씩 뒤집혀요. 보이는 카드에서 같은 과일이 딱 열 개면 먼저 종을 쳐요! 아홉이나 열하나면 안 돼요. 과일은 세 가지예요.',
    normal: '카드가 한 장씩 뒤집혀요. 보이는 카드에서 같은 과일이 딱 열 개면 먼저 종을 쳐요! 1등 3점, 2등 1점. 틀리면 −1점이고 카드 세 장 동안 쉬어요.',
    hard: '과일이 두 가지 든 카드도 나오고 아주 빨라요! 같은 과일이 딱 열 개면 먼저 종을 쳐요. 틀리면 −1점이고 카드 세 장 동안 쉬어요.' } },
  draw: { title: '그림 맞히기', emoji: '🖍️', how: {
    easy: '돌아가며 한 명이 그리고 나머지가 맞혀요! 글자 수와 첫소리 힌트가 나와요. 빨리 맞힐수록 점수가 높고, 잘 그리면 그린 사람도 점수를 받아요.',
    normal: '돌아가며 한 명이 그리고 나머지가 맞혀요! 빨리 맞힐수록 점수가 높고, 많이 맞힐수록 그린 사람도 점수를 받아요. 글자는 쓰지 않기!',
    hard: '낮잠, 태풍, 숨바꼭질처럼 그리기 어려운 말이 나와요! 힌트는 글자 수뿐. 빨리 맞힐수록 점수가 높아요. 글자는 쓰지 않기!' } },
  tug: { title: '줄다리기', emoji: '🪢', how: {
    easy: '청군과 백군으로 나눠서 줄을 당겨요! 매듭이 손에 닿는 순간 「차!」 하고 아무 데나 톡. 편은 저절로 나눠요. 두 판을 먼저 이기면 승리!',
    normal: '두 편으로 나눠서 「영차!」 박자에 맞춰 당겨요! 긴 매듭은 꾹 눌렀다가 끝에서 떼고, 「영차영차」에서는 마구 눌러요. 다 같이 잘 맞추면 황소가 나와요. 두 판 먼저!',
    hard: '박자가 빠르고 촘촘해요! 헛손질하면 손이 미끄러져요. 긴 매듭은 꾹 눌렀다가 끝에서 떼고, 「영차영차」에서는 마구 눌러요. 기합을 모아 황소를 불러요. 두 판 먼저!' } },
  wordbomb: { title: '폭탄 낱말 돌리기', emoji: '🧨', how: '폭탄을 받으면 주제에 맞는 낱말을 써서 넘겨요. 가족이 👍 👎 로 심사해요. 언제 터질지 몰라요!' },
};
/** 동물 톡톡 대결의 「점수 내기」(기본). KIND_INFO 의 글은 「끝까지 버티기」 */
const ZOO_SCORE_HOW: Record<MiniLevel, string> = {
  easy: '이웃한 동물 둘을 바꿔서 같은 동물 셋을 나란히! 90초 동안 점수를 많이 모아요. 이어서 터뜨리면 점수도 커지고, 다른 사람 숲에 밤송이가 떨어져요.',
  normal: '같은 동물 셋을 맞춰 톡! 90초 점수 내기예요. 이어서 터뜨리면 점수가 다섯 배까지, 남의 숲에는 밤송이가 떨어져요. 오는 밤송이는 크게 터뜨려서 막아요.',
  hard: '동물이 일곱 가지! 넷이면 폭죽, 다섯이면 무지개. 90초 동안 이어서 크게 터뜨려 점수를 모으고, 밤송이를 보내고 막아요.',
};
/** 「상대 방해」를 껐을 때 */
const CALM_HOW: Partial<Record<MiniKind, How>> = {
  zoo: '같은 동물 셋을 맞춰 톡! 28초부터 가시바람이 모두에게 똑같이 밤송이를 떨어뜨려요. 옆에서 터뜨려 깨고, 크게 터뜨려 막으면서 끝까지 버텨요.',
  duel: '상자를 돌리고 옮겨서 가로 한 줄을 꽉 채우면 발송! 45초부터 명절 대목이라 모두에게 똑같이 반품이 와요. 줄을 채워서 막고, 창고가 넘치지 않게 버텨요.',
  pinball: '왼쪽, 오른쪽을 눌러 방망이로 공을 쳐요! 90초 동안 점수를 많이 모아요. 별 다섯과 위쪽 글자 셋을 채우면 점수가 커져요. 마구 치면 방망이가 지쳐요. 마지막 15초는 두 배!',
  bubble: '손가락으로 겨누고 떼면 방울을 쏴요! 같은 색 셋이 붙으면 톡 터지고, 매달린 방울은 우수수 떨어져요. 90초 동안 점수를 많이 모아요. 이어서 터뜨리면 점수가 커져요.',
  war: '운석을 피해 끝까지 살아남아요! 별 셋을 먹으면 보호막이 생겨요. 서로 운석을 던지지는 않아요.',
};
const ZOO_CALM_SCORE = '이웃한 동물 둘을 바꿔서 같은 동물 셋을 나란히! 90초 동안 점수를 많이 모아요. 이어서 터뜨릴수록 커져요. 밤송이는 안 와요.';
/** 하는 법 한 줄. o 는 대기실 스위치 (이기는 법 · 한 판 시간 · 상대 방해) */
export function howOf(k: MiniKind, lv: MiniLevel, o: { life?: unknown; time?: unknown; hinder?: string } = {}): string {
  const calm = o.hinder === 'off'; const sp = spanOf(k, o); const sc = k === 'zoo' && !sp.life;
  const h = sc ? (calm ? ZOO_CALM_SCORE : ZOO_SCORE_HOW) : (calm && CALM_HOW[k]) || KIND_INFO[k].how;
  return `${retime(typeof h === 'string' ? h : h[lv], sp)}${calm && ['ice', 'snow', 'siege', 'flick'].includes(k) ? ' 먼저 떨어진 사람은 구경만 해요.' : ''}`;
}

// ── 순위와 점수 ──
/**
 * 값으로 순위를 매긴다 (값이 클수록 위). 같은 값은 같은 순위 (1, 1, 3 …).
 * 점수 = 나보다 아래 순위인 사람 수.
 */
export function rankBy(values: Record<string, number>): { rank: Record<string, number>; pts: Record<string, number> } {
  const seats = Object.keys(values);
  const rank: Record<string, number> = {};
  const pts: Record<string, number> = {};
  for (const s of seats) {
    rank[s] = 1 + seats.filter((x) => values[x] > values[s]).length;
    pts[s] = seats.filter((x) => values[x] < values[s]).length;
  }
  return { rank, pts };
}

/** 반응속도: 빠를수록 위. 부정출발 · 안 누름은 꼴찌 (설계안 13장) */
export const REACTION_FALSE = -1;
export const REACTION_NONE = -2;
/** 이보다 빠르면 예측한 것으로 보고 부정출발 (육상 규칙과 같다) */
export const REACTION_MIN_MS = 100;
export const REACTION_MAX_MS = 3000;
export function reactionValue(ms: number | undefined): number {
  if (ms === undefined || ms === REACTION_NONE) return -1_000_000;
  if (ms === REACTION_FALSE) return -1_000_000;
  return -ms;
}

/** 화면에서 재는 반응 시간: 초록이 실제로 그려진 때부터 누른 때까지. 초록 전에 누르면 부정출발 */
export function reactionResult(greenPaintAt: number | null, tapAt: number): number {
  if (greenPaintAt === null || tapAt < greenPaintAt) return REACTION_FALSE;
  const ms = Math.round(tapAt - greenPaintAt);
  return ms < REACTION_MIN_MS ? REACTION_FALSE : Math.min(ms, REACTION_MAX_MS);
}

/** 신호등은 세 번의 평균. 초록 전에 누르거나 못 누르면 그 번은 1초로 친다 */
export const REACTION_TRIES = 3;
export const REACTION_MISS_MS = 1_000;
export const reactionAvg = (tries: number[]) => Math.round(Array.from({ length: REACTION_TRIES }, (_, i) => {
  const v = tries[i];
  return v === undefined || v < 0 ? REACTION_MISS_MS : Math.min(REACTION_MISS_MS, v);
}).reduce((a, b) => a + b, 0) / REACTION_TRIES);

/** 연타: 1초에 25번이 넘으면 무시 → 앞 탭과 40ms 넘게 떨어진 것만 센다 */
export const MASH_GAP_MS = 40;
/** 무궁화 꽃: 술래가 돌아본 뒤 이만큼은 봐준다 · 그 뒤에 누르거나 흔들면 이만큼 깎인다 */
export const LOOK_GRACE_MS = 320;
export const CAUGHT = { mash: 5, shake: 3 } as const;
/** 가장 큰 수 (10초 250번 + 피버 3초 75번 더) */
export const MASH_MAX = 325;
/** 마지막 3초는 피버: 한 번이 두 번 (쉬움은 없다) */
export const FEVER_MS = 3_000;
export const hasFever = (lv: MiniLevel) => lv !== 'easy';
/** 센 횟수에 피버를 더한다. n = 모두, late = 피버 동안 센 것 */
export const withFever = (n: number, late: number, lv: MiniLevel) => n + (hasFever(lv) ? late : 0);
/** 번갈아 누르기 (어려움): 앞과 다른 쪽을 누른 것만 남긴다 */
export function alternate(taps: { t: number; side: 0 | 1 }[]): number[] {
  const out: number[] = [];
  let last = -1;
  for (const x of taps) if (x.side !== last) { out.push(x.t); last = x.side; }
  return out;
}
export function countTaps(times: number[]): number {
  let n = 0;
  let last = -Infinity;
  for (const t of [...times].sort((a, b) => a - b)) {
    if (t - last >= MASH_GAP_MS) {
      n++;
      last = t;
    }
  }
  return Math.min(n, 250);
}

/** 흔들기: 흔든 세기(중력을 뺀 가속도, m/s²)가 문턱을 넘을 때 1번. 한 번 넘으면 0.12초 쉰다 */
export const SHAKE_THRESHOLD = 13;
export const SHAKE_REST_MS = 120;
export const SHAKE_MAX = 130;
export function countShakes(samples: { t: number; a: number }[]): number {
  let n = 0;
  let last = -Infinity;
  let armed = true;
  for (const s of samples) {
    if (s.a < SHAKE_THRESHOLD * 0.5) armed = true;
    if (armed && s.a >= SHAKE_THRESHOLD && s.t - last >= SHAKE_REST_MS) {
      n++;
      last = s.t;
      armed = false;
    }
  }
  return Math.min(n, 100);
}

// ── 눈치게임 판정 (설계안 1-5 · 13장: 동시 판정 0.3초) ──
export const NUNCHI_SAME_MS = 300;

export interface Press {
  seat: string;
  /** 서버 시각 */
  at: number;
}

export interface NunchiGroup {
  /** 이 무리가 누른 숫자 */
  n: number;
  seats: string[];
  at: number;
  /** 둘 이상이 0.3초 안에 같이 눌렀다 */
  clash: boolean;
}

/**
 * 누른 시각 순서로 줄 세워 판정한다. 받은 순서와 상관없이 같은 결과가 나온다.
 * 앞 사람과 0.3초 안에 누르면 같은 무리 → 둘 다(모두) 탈락, 그 숫자는 다음 사람이 다시 누른다.
 */
export function judgeNunchi(presses: Press[], same = NUNCHI_SAME_MS): NunchiGroup[] {
  const sorted = [...presses].sort((a, b) => a.at - b.at || (a.seat < b.seat ? -1 : 1));
  const groups: NunchiGroup[] = [];
  let lastAt = -Infinity;
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && p.at - lastAt < same) {
      g.seats.push(p.seat);
      g.clash = true;
    } else {
      const n = groups.filter((x) => !x.clash).length + 1;
      groups.push({ n, seats: [p.seat], at: p.at, clash: false });
    }
    lastAt = p.at;
  }
  // 무리가 부딪혀서 숫자가 비면 뒤 무리의 숫자를 당긴다
  let n = 1;
  for (const g of groups) {
    g.n = n;
    if (!g.clash) n++;
  }
  return groups;
}

// ── 폭탄 문제 ──
export type QuizOp = '+' | '-' | '×' | '÷';
export interface Quiz {
  a: number;
  op: QuizOp;
  b: number;
  /** 세 수 셈: a op b 다음에 op2 c */
  op2?: '+' | '-';
  c?: number;
  /** 빈칸 문제: 이 자리가 □ 로 나오고 그 수를 맞힌다 */
  hole?: 'a' | 'b';
  choices: number[];
  /** 셈이 아닌 문제 (mini/bombQuiz.ts): 글 · 답 · 보기가 글이면 그 이름들 (choices 는 번호) */
  ask?: string;
  ans?: number;
  names?: string[];
}
type Sum = Omit<Quiz, 'choices'>;

const calc = (a: number, op: QuizOp, b: number) => (op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : a / b);
/** 식을 다 셈한 값 */
export const quizTotal = (q: Sum) => { const v = calc(q.a, q.op, q.b); return q.op2 ? calc(v, q.op2, q.c ?? 0) : v; };
export const quizAnswer = (q: Sum) => (q.ans !== undefined ? q.ans : q.hole === 'a' ? q.a : q.hole === 'b' ? q.b : quizTotal(q));
export const quizText = (q: Sum) => q.ask ?? `${q.hole === 'a' ? '□' : q.a} ${q.op} ${q.hole === 'b' ? '□' : q.b}${q.op2 ? ` ${q.op2} ${q.c}` : ''} = ${q.hole ? quizTotal(q) : '?'}`;

/**
 * 셈 문제 하나. 보기 넷.
 * 쉬움: 10 안쪽 더하기 · 빼기, 2 · 3 · 5단. 보통: 20 안쪽, 구구단, 나누기, 빈칸. 어려움: 두 자리, 세 수, 큰 구구단, 빈칸.
 */
export function makeQuiz(rng0: number, lv: MiniLevel = 'normal'): { quiz: Quiz; rng: number } {
  let rng = rng0;
  const pick = (lo: number, hi: number) => {
    const r = rngInt(rng, lo, hi);
    rng = r.state;
    return r.value;
  };
  let q: Sum;
  if (lv === 'easy') {
    const k = pick(0, 4);
    if (k <= 1) { const a = pick(1, 8); q = { a, op: '+', b: pick(1, 10 - a) }; }
    else if (k <= 3) { const a = pick(3, 10); q = { a, op: '-', b: pick(1, a - 1) }; }
    else q = { a: [2, 3, 5][pick(0, 2)], op: '×', b: pick(1, 9) };
  } else if (lv === 'normal') {
    const k = pick(0, 9);
    if (k <= 2) { const a = pick(2, 15); q = { a, op: '+', b: pick(2, Math.max(3, 20 - a)) }; }
    else if (k <= 4) { const a = pick(6, 20); q = { a, op: '-', b: pick(1, a - 1) }; }
    else if (k <= 6) q = { a: pick(2, 9), op: '×', b: pick(2, 9) };
    else if (k === 7) { const b = pick(2, 9); q = { a: b * pick(2, 9), op: '÷', b }; }
    else if (k === 8) { const a = pick(2, 9); q = { a, op: '+', b: pick(2, 9), hole: 'b' }; }
    else q = { a: pick(2, 9), op: '×', b: pick(2, 9), hole: 'b' };
  } else {
    const k = pick(0, 9);
    if (k <= 1) q = { a: pick(16, 68), op: '+', b: pick(14, 31) };
    else if (k <= 3) { const a = pick(41, 98); q = { a, op: '-', b: pick(13, a - 12) }; }
    else if (k === 4) q = { a: pick(6, 9), op: '×', b: pick(6, 12) };
    else if (k <= 6) { const a = pick(2, 9); const b = pick(2, 9); q = pick(0, 1) === 0 ? { a, op: '×', b, op2: '+', c: pick(2, 19) } : { a, op: '×', b, op2: '-', c: pick(1, a * b - 1) }; }
    else if (k === 7) { const b = pick(6, 9); q = { a: b * pick(4, 12), op: '÷', b }; }
    else if (k === 8) { const a = pick(21, 60); q = { a, op: '+', b: pick(12, 39), hole: 'b' }; }
    else { const b = pick(3, 9); q = { a: pick(11, 40), op: '-', b, hole: 'a' }; }
  }
  const ans = quizAnswer(q);
  const set = new Set<number>([ans]);
  const wide = q.op === '×' && !q.hole ? 9 : 4;
  // 두 자리 답이면 끝자리가 같은 보기도 섞는다 (끝자리만 보고 고르지 못하게)
  if (ans >= 20 && lv === 'hard') set.add(ans + (pick(0, 1) === 0 ? 10 : -10));
  for (let guard = 0; set.size < 4 && guard < 50; guard++) {
    const d = pick(1, wide) * (pick(0, 1) === 0 ? -1 : 1);
    if (ans + d >= 0) set.add(ans + d);
  }
  for (let x = ans + 5; set.size < 4; x++) set.add(x);
  // 보기 순서 섞기
  const choices = [...set];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = pick(0, i);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { quiz: { ...q, choices }, rng };
}

// ── NPC (설계안 1-5: 반응속도는 쉬움 450±120ms, 보통 330±80ms, 어려움 250±50ms) ──
/** 정규분포 (Box–Muller) */
export function normal(rng0: number, mean: number, sd: number): { value: number; rng: number } {
  const u1 = rngNext(rng0);
  const u2 = rngNext(u1.state);
  const z = Math.sqrt(-2 * Math.log(Math.max(u1.value, 1e-9))) * Math.cos(2 * Math.PI * u2.value);
  return { value: mean + sd * z, rng: u2.state };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function npcReaction(level: NpcLevel, rng: number): { ms: number; rng: number } {
  const [m, sd] = level === 'easy' ? [450, 120] : level === 'normal' ? [330, 80] : [250, 50];
  const r = normal(rng, m, sd);
  return { ms: Math.round(clamp(r.value, 160, REACTION_MAX_MS)), rng: r.rng };
}

/** 10초 연타 횟수 (사람은 보통 1초에 6~8번) */
export function npcMash(level: NpcLevel, rng: number): { n: number; rng: number } {
  const m = level === 'easy' ? 55 : level === 'normal' ? 68 : 80;
  const r = normal(rng, m, 12);
  return { n: Math.round(clamp(r.value, 10, 250)), rng: r.rng };
}

/** 10초 흔들기 횟수 */
export function npcShake(level: NpcLevel, rng: number): { n: number; rng: number } {
  const m = level === 'easy' ? 20 : level === 'normal' ? 27 : 33;
  const r = normal(rng, m, 6);
  return { n: Math.round(clamp(r.value, 3, 100)), rng: r.rng };
}

/** 폭탄 문제를 푸는 시간과 맞힐 확률. 문제가 어려우면 오래 걸린다 */
export function npcQuiz(level: NpcLevel, rng0: number, lv: MiniLevel = 'normal'): { ms: number; right: boolean; rng: number } {
  const [lo, hi, miss] = level === 'easy' ? [3000, 6000, 20] : level === 'normal' ? [1800, 4000, 10] : [1000, 2500, 3];
  const t = rngInt(rng0, lo, hi);
  const m = rngInt(t.state, 1, 100);
  return { ms: Math.round(t.value * (lv === 'easy' ? 0.8 : lv === 'hard' ? 1.5 : 1)), right: m.value > miss, rng: m.state };
}

/**
 * 눈치게임 NPC 가 누를 시각 (시작부터 ms).
 * 쉬움은 아무 때나, 보통 · 어려움은 남이 막 누른 순간을 피한다 (규칙 코드가 tick 에서 미룬다).
 */
export function npcNunchiDelay(level: NpcLevel, rng: number): { ms: number; rng: number } {
  const [lo, hi] = level === 'easy' ? [600, 9000] : level === 'normal' ? [800, 8000] : [700, 7000];
  const r = rngInt(rng, lo, hi);
  return { ms: r.value, rng: r.state };
}
