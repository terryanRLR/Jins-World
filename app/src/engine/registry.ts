import { practice } from './practice';
import { setSubs, trip } from './trip';
import { dice } from './dice';
import { chuiniu } from './chuiniu';
import { blackjack } from './blackjack';
import { onecard } from './onecard';
import { minigames } from './minigames';
import { thief } from './thief';
import { liar } from './liar';
import { yacht } from './yacht';
import { hula } from './hula';
import { sevenpoker } from './sevenpoker';
import { sevens } from './sevens';
import { holdem } from './holdem';
import { indian } from './indian';
import { liarfind } from './liarfind';
import { tycoon } from './tycoon';
import { yut } from './yut';
import { chosung } from './chosung';
import { jjirit } from './jjirit';
import { bingo } from './bingo';
import { seotda } from './seotda';
import { gostop } from './gostop';
import { relay } from './relay';
import { mywords } from './mywords';
import { mafia } from './mafia';
import { bodytalk } from './bodytalk';
import { dots } from './dots';
import { kart } from './kart';
import { bloom } from './bloom';
import { bunsik } from './bunsik';
import { kimjang } from './kimjang';
import { kong } from './kong';
import { raid } from './raid';
import { cockpit } from './cockpit';
import { ring } from './ring';
import { tank } from './tank';
import { GAME_ABOUT, type About } from '../data/gameAbout';
import type { BaseState, GameRules } from './types';
import { withRuleCards } from './ruleCards';
import { withPause } from './pause';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRules = GameRules<BaseState, any, any>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wrap = (g: GameRules<any, any, any>) => withPause(withRuleCards(g)) as unknown as AnyRules;
// 진짜 게임은 룰 카드(설계안 7-2)와 쉬는 시간(pause.ts)으로 감싼다. 연습 주사위는 확인용이라 룰 카드가 없다
export const GAMES: Record<string, AnyRules> = {
  dice: wrap(dice),
  chuiniu: wrap(chuiniu),
  blackjack: wrap(blackjack),
  onecard: wrap(onecard),
  minigames: wrap(minigames),
  thief: wrap(thief),
  liar: wrap(liar),
  yacht: wrap(yacht),
  hula: wrap(hula),
  sevenpoker: wrap(sevenpoker),
  sevens: wrap(sevens),
  holdem: wrap(holdem),
  indian: wrap(indian),
  liarfind: wrap(liarfind),
  tycoon: wrap(tycoon),
  yut: wrap(yut),
  chosung: wrap(chosung),
  jjirit: wrap(jjirit),
  bingo: wrap(bingo),
  seotda: wrap(seotda),
  gostop: wrap(gostop),
  relay: wrap(relay),
  mywords: wrap(mywords),
  mafia: wrap(mafia),
  bodytalk: wrap(bodytalk),
  dots: wrap(dots),
  kart: wrap(kart),
  bloom: wrap(bloom),
  bunsik: wrap(bunsik),
  kimjang: wrap(kimjang),
  kong: wrap(kong),
  cockpit: wrap(cockpit),
  tank: wrap(tank),
  ring: wrap(ring),
  raid: wrap(raid),
  // 말판 여행은 안에서 다른 게임을 연다. 룰 카드는 안 붙인다 (꼴찌가 고른 카드가 다음 여행의 미니게임까지 바꾸지 않게)
  trip: withPause(trip) as unknown as AnyRules,
  practice: withPause(practice) as unknown as AnyRules,
};
// 말판 여행에서 나올 수 있는 놀이: 감싸지 않은 규칙 그대로 (쉬는 시간은 말판 여행이 한 번에 맡는다)
setSubs({ dice, onecard, thief, sevens, yut, chosung, bingo, dots, kart, bloom, bunsik, minigames } as unknown as Record<string, AnyRules>);

/** 룰 카드 · 쉬는 시간(2) · 온 가족 운동회(3)처럼 모든 게임에 걸친 규칙이 바뀌면 올린다 */
const SHARED_RULES_VERSION = 3;

/** 대기실 게임 묶음 (확장안 3-1 · 5-1): 게임이 늘어도 어르신이 찾기 쉽게 탭으로 나눈다. 게임이 없는 묶음은 안 보인다 */
export type GameCat = 'dice' | 'card' | 'mini' | 'party' | 'board';
export const GAME_CATS: { id: GameCat; title: string; emoji: string }[] = [
  { id: 'dice', title: '주사위', emoji: '🎲' },
  { id: 'card', title: '카드', emoji: '🃏' },
  { id: 'mini', title: '미니게임', emoji: '⚡' },
  { id: 'party', title: '파티', emoji: '🎉' },
  { id: 'board', title: '보드', emoji: '🧩' },
];

export interface GameTile { id: string; title: string; emoji: string; ready: boolean; cat: GameCat; blurb: string; /** 시험 중: 주소 끝에 ?try 를 붙여 연 폰에만 보인다 (profile/store.ts 의 trialOn) */ trial?: boolean }
/** 대기실 게임 목록. ready 가 false 면 「곧 나와요」로 보인다. blurb 는 칸 밑 한 줄, 자세한 설명은 data/gameAbout.ts */
export const GAME_LIST: GameTile[] = [
  { id: 'dice', title: '주사위 마당', emoji: '🎲', ready: true, cat: 'dice', blurb: '주사위 놀이 여섯 가지 모음' },
  { id: 'yacht', title: '요트 주사위', emoji: '⛵', ready: true, cat: 'dice', blurb: '세 번 굴려 점수표 12칸 채우기' },
  { id: 'chuiniu', title: '추이니우', emoji: '🥤', ready: true, cat: 'dice', blurb: '컵 속 주사위로 거짓말 겨루기' },
  { id: 'practice', title: '연습 주사위', emoji: '🎯', ready: true, cat: 'dice', blurb: '처음이면 여기서 굴려 봐요' },
  { id: 'blackjack', title: '블랙잭', emoji: '🂡', ready: true, cat: 'card', blurb: '21에 가깝게, 딜러와 대결' },
  { id: 'onecard', title: '원카드', emoji: '🃏', ready: true, cat: 'card', blurb: '같은 모양 · 같은 숫자 내고 먼저 털기' },
  { id: 'thief', title: '도둑잡기', emoji: '🦹', ready: true, cat: 'card', blurb: '짝 버리고 조커 피하기' },
  { id: 'liar', title: '거짓말 카드', emoji: '🤥', ready: true, cat: 'card', blurb: '카드를 엎어 내고 우기기, 거짓말!' },
  { id: 'hula', title: '훌라', emoji: '🀄', ready: true, cat: 'card', blurb: '셋씩 모아 내려놓고 먼저 털기' },
  { id: 'sevenpoker', title: '세븐 포커', emoji: '♠️', ready: true, cat: 'card', blurb: '일곱 장으로 족보 겨루기, 배틀칩 걸기' },
  { id: 'holdem', title: '텍사스 홀덤', emoji: '♦️', ready: true, cat: 'card', blurb: '내 두 장 + 가운데 다섯 장으로 족보 겨루기' },
  { id: 'indian', title: '인디언 포커', emoji: '🙈', ready: true, cat: 'card', blurb: '내 카드만 안 보여요! 남의 카드 보고 걸기 (온라인만)' },
  { id: 'tycoon', title: '대부호', emoji: '👑', ready: true, cat: 'card', blurb: '더 센 카드를 내며 먼저 털기 (3명부터)' },
  { id: 'liarfind', title: '라이어 찾기', emoji: '🕵️', ready: true, cat: 'party', blurb: '한 명만 낱말을 몰라요. 설명 듣고 투표로 찾기 (3명부터)' },
  { id: 'sevens', title: '세븐', emoji: '7️⃣', ready: true, cat: 'card', blurb: '7부터 이어 내기, 패스는 세 번까지' },
  { id: 'yut', title: '윷놀이', emoji: '🐴', ready: true, cat: 'board', blurb: '업고 잡고 지름길로! 편을 나눠도 돼요' },
  { id: 'jjirit', title: '찌릿! 통했다', emoji: '💘', ready: true, cat: 'party', blurb: '짝이랑 같은 낱말을 쓰면 둘 사이의 실이 찌릿!' },
  { id: 'chosung', title: '초성 퀴즈', emoji: '💡', ready: true, cat: 'party', blurb: 'ㄱㅂ이 뭘까? 빨리 맞힐수록 점수가 커요' },
  { id: 'bingo', title: '빙고', emoji: '🎱', ready: true, cat: 'board', blurb: '돌아가며 부르고 지워서 세 줄 먼저!' },
  { id: 'seotda', title: '섯다', emoji: '🎴', ready: true, cat: 'card', blurb: '화투 두 장으로 족보 겨루기, 한 판이 짧아요' },
  { id: 'gostop', title: '고스톱', emoji: '🎴', ready: true, cat: 'card', blurb: '같은 달 화투를 먹어 점수 내기, 고? 스톱? (둘이면 맞고)' },
  { id: 'relay', title: '이어 그리기', emoji: '🖍️', ready: true, cat: 'party', blurb: '낱말을 그림으로, 그림을 낱말로! 어디서 엉뚱해질까 (3명부터)' },
  { id: 'mafia', title: '달밤 마피아', emoji: '🌙', ready: true, cat: 'party', blurb: '숨은 마피아를 이야기와 투표로 찾기 (NPC까지 4명부터)' },
  { id: 'mywords', title: '내 낱말을 그려 줘', emoji: '🤫', ready: true, cat: 'party', blurb: '저마다 몰래 낸 낱말을 섞어 그리고, 빨리 맞히기! (3명부터, 온라인만)' },
  { id: 'bunsik', title: '우당탕 분식집', emoji: '🍢', ready: true, cat: 'party', blurb: '온 가족이 한편! 바닷가부터 달나라까지, 밀려드는 주문을 쳐내요' },
  { id: 'kimjang', title: '김장독을 지켜라', emoji: '🏺', ready: true, cat: 'party', blurb: '온 가족이 한편! 여섯 마당에 무기를 세워서 김치 도둑 떼를 막아요' },
  { id: 'cockpit', title: '시끌벅적 조종실', emoji: '🚢', ready: true, cat: 'party', blurb: '온 가족이 한편! 내가 받은 명령의 단추는 남의 폰에. 소리쳐서 알려 주며 배를 몰아요' },
  { id: 'bodytalk', title: '몸으로 말해요', emoji: '🤸', ready: true, cat: 'party', blurb: '한 명만 낱말을 보고 몸짓으로! 우리 편이 외쳐서 맞혀요. 폰 하나로도 돼요 (사람 2명부터)' },
  { id: 'trip', title: '온 가족 말판 여행', emoji: '🗺️', ready: true, cat: 'board', blurb: '주사위를 굴려 여행해요! 멈춘 칸마다 미니게임이나 깜짝 사건이 펑' },
  { id: 'dots', title: '땅따먹기', emoji: '🏡', ready: true, cat: 'board', blurb: '선을 하나씩 그어서 네모를 닫으면 내 땅' },
  { id: 'minigames', title: '미니게임 마당', emoji: '⚡', ready: true, cat: 'mini', blurb: '짧은 게임 모음. 섞어서 하거나 하나만 골라요' },
  { id: 'kart', title: '장보기 카트', emoji: '🛒', ready: true, cat: 'mini', blurb: '장바구니 수레로 네 가지 길을 달리기! 사이다 터뜨리고 수박 굴리기' },
  { id: 'bloom', title: '펑펑 꽃밭', emoji: '💐', ready: true, cat: 'mini', blurb: '꽃망울을 심고 숨기! 꽃잎이 펑 터지는 장독대 대결 (NPC까지 2명부터)' },
  { id: 'kong', title: '콩알총 대소동', emoji: '🌱', ready: true, cat: 'mini', blurb: '온 가족이 한편! 걷기만 하면 총은 저절로, 할 때마다 다른 먹깨비 떼와 대장' },
  { id: 'raid', title: '거대 대장 토벌', emoji: '🏰', ready: true, cat: 'mini', blurb: '온 가족이 한편! 탱크를 몰고 집채만 한 대장의 갑옷을 벗긴 뒤, 다 같이 마지막 한 방 (3D)' },
  { id: 'ring', title: '으라차차 링', emoji: '🥊', ready: true, cat: 'mini', blurb: '뿅망치부터 불타는 검, 용 소환까지! 무기를 골라 링 밖으로 날려 버리는 3D 대결 (NPC까지 2명부터)' },
  { id: 'tank', title: '쿵쾅 탱크', emoji: '💥', ready: true, cat: 'mini', blurb: '숨고, 부수고, 땅을 파고! 조준경으로 겨누는 3D 장난감 탱크 대결 (NPC까지 2명부터)' },
];

/** 고르기 전에 보는 설명 (무엇을 하나 · 어떻게 이기나) */
export const aboutOf = (id: string): About | undefined => GAME_ABOUT[id];

/** 게임이 들어 있는 묶음 */
export const catOf = (id: string): GameCat => GAME_LIST.find((g) => g.id === id)?.cat ?? 'dice';

/** 보일 묶음 (게임이 하나라도 있는 것만). only 를 주면 그 게임들만 센다 */
export function catsWithGames(only?: string[], trial = false): typeof GAME_CATS {
  return GAME_CATS.filter((c) => GAME_LIST.some((g) => g.cat === c.id && (trial || !g.trial) && (!only || only.includes(g.id))));
}

/** 「🎲 주사위 마당」 같은 게임 이름 (모르는 id 면 그대로) */
export function gameTitleOf(id: string): string {
  const g = GAME_LIST.find((x) => x.id === id);
  return g ? `${g.emoji} ${g.title}` : id;
}

/** 방 안 폰들이 같은 규칙으로 도는지 확인하는 값 */
export const RULES_VERSION = Object.values(GAMES).reduce((sum, g) => sum + g.rulesVersion, SHARED_RULES_VERSION);
