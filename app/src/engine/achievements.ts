// 업적과 칭호 (설계안 7-1)
// 순수 코드: 방의 공개 상태(state)와 내 자리만 보고 「이번에 무엇을 해냈나」를 고른다.
// 저장(폰 · 서버)은 profile/progress.ts 와 net/profiles.ts 가 한다.
import type { LogEntry } from './types';
import { COLOR_JOKER } from './onecardMath';
import { roundWinners } from './streak';

/** 메달: 1 동 (어쩌다 얻는다) · 2 은 (여러 번 해야 한다) · 3 금 (아주 어렵다) */
export type Tier = 1 | 2 | 3;
export type AchShelf = 'dice' | 'card' | 'board' | 'party' | 'mini' | 'all';

/** 저장된 기록에서 셈에 쓰는 것 (profile/progress.ts 의 Progress) */
export interface Counted { c: Record<string, number>; got: Record<string, number> }

export interface AchDef {
  id: string;
  title: string;
  emoji: string;
  /** 얻는 법 (화면에 보인다) */
  how: string;
  /** 이 횟수를 채우면 얻는다 */
  need: number;
  tier: Tier;
  shelf: AchShelf;
  /** 따로 세지 않고 다른 기록에서 셈하는 것 (해 본 게임 수 · 모은 칭호 수) */
  from?: (p: Counted) => number;
}

export const ACH_SHELVES: { id: AchShelf; title: string }[] = [
  { id: 'all', title: '🏠 다 같이' }, { id: 'dice', title: '🎲 주사위' }, { id: 'card', title: '🃏 카드' },
  { id: 'board', title: '🧩 보드' }, { id: 'party', title: '🎉 파티' }, { id: 'mini', title: '⚡ 미니게임' },
];

/** 끝까지 해 본 게임을 적는 칸: c 의 「p + 게임 id」 (보안 규칙이 받는 12글자 안) */
export const playedKey = (game: string) => `p${game}`;
/** 서로 다른 게임을 몇 가지 끝까지 해 봤나 */
export const playedKinds = (p: Counted, games: string[]) => games.filter((g) => (p.c[playedKey(g)] ?? 0) > 0).length;
/** 끝이 있는 게임들 (연습 주사위는 끝이 없어서 뺀다). registry.ts 와 맞는지는 시험이 본다 */
export const PLAY_GAMES = ['dice', 'yacht', 'chuiniu', 'blackjack', 'onecard', 'thief', 'liar', 'hula', 'sevenpoker', 'holdem', 'indian', 'tycoon', 'sevens', 'seotda', 'gostop', 'yut', 'bingo', 'dots', 'liarfind', 'chosung', 'jjirit', 'relay', 'mafia', 'mywords', 'bodytalk', 'minigames', 'kart', 'bloom', 'bunsik', 'kimjang', 'cockpit', 'kong', 'tank', 'ring', 'raid', 'trip'];

// id 는 서버에 저장된다: 한 번 내보낸 id 는 바꾸거나 다른 뜻으로 쓰지 않는다
export const ACHIEVEMENTS: AchDef[] = [
  // 다 같이
  { id: 'loan', title: '가족 은행 단골', emoji: '🏦', how: '가족 대출 3번', need: 3, tier: 1, shelf: 'all' },
  { id: 'tomato', title: '토마토 투수', emoji: '🍅', how: '토마토 50개 던지기', need: 50, tier: 2, shelf: 'all' },
  { id: 'tourist', title: '게임 여행가', emoji: '🧭', how: '서로 다른 게임 10가지를 끝까지 하기', need: 10, tier: 2, shelf: 'all', from: (p) => playedKinds(p, PLAY_GAMES) },
  { id: 'champ', title: '우리 집 챔피언', emoji: '🏆', how: '어떤 게임이든 100판 이기기', need: 100, tier: 3, shelf: 'all' },
  { id: 'doctor', title: '게임 박사', emoji: '🎓', how: `게임 ${PLAY_GAMES.length}가지를 모두 끝까지 하기`, need: PLAY_GAMES.length, tier: 3, shelf: 'all', from: (p) => playedKinds(p, PLAY_GAMES) },
  { id: 'rich', title: '칭호 부자', emoji: '💰', how: '다른 칭호 20개 모으기', need: 20, tier: 3, shelf: 'all', from: (p) => ACHIEVEMENTS.filter((a) => a.id !== 'rich' && p.got[a.id] !== undefined).length },
  // 주사위
  { id: 'bluff', title: '허풍선이', emoji: '🎈', how: '추이니우에서 내 컵에 없는 눈을 불러서 이기기', need: 1, tier: 1, shelf: 'dice' },
  { id: 'liedet', title: '거짓말 탐지기', emoji: '🕵️', how: '추이니우에서 카이 성공 5번', need: 5, tier: 2, shelf: 'dice' },
  { id: 'math', title: '수학 천재', emoji: '🧮', how: '주사위 마당에서 목표 숫자를 딱 맞추기 3번', need: 3, tier: 2, shelf: 'dice' },
  { id: 'piggy', title: '돼지 저금통', emoji: '🐷', how: '다 같이 욕심 주사위에서 1등 3번', need: 3, tier: 2, shelf: 'dice' },
  { id: 'captain', title: '요트 선장', emoji: '⛵', how: '요트 주사위에서 요트(같은 눈 다섯) 3번', need: 3, tier: 3, shelf: 'dice' },
  // 카드
  { id: 'greedy', title: '욕심쟁이', emoji: '🤑', how: '블랙잭에서 3판 연속 버스트', need: 1, tier: 1, shelf: 'card' },
  { id: 'joker', title: '조커 피해자', emoji: '🃏', how: '원카드에서 컬러 조커 공격 받기', need: 1, tier: 1, shelf: 'card' },
  { id: 'thiefreg', title: '단골 도둑', emoji: '🦹', how: '도둑잡기에서 도둑 되기 3번', need: 3, tier: 1, shelf: 'card' },
  { id: 'wolfboy', title: '양치기 소년', emoji: '🐑', how: '거짓말 카드에서 거짓말 들키기 5번', need: 5, tier: 1, shelf: 'card' },
  { id: 'bjgod', title: '블랙잭 귀신', emoji: '👻', how: '블랙잭으로 5번 이기기', need: 5, tier: 2, shelf: 'card' },
  { id: 'catcher', title: '원카드 파수꾼', emoji: '🫵', how: '원카드를 안 외친 사람 잡기 3번', need: 3, tier: 2, shelf: 'card' },
  { id: 'pokerface', title: '포커페이스', emoji: '😎', how: '세븐 포커 · 홀덤에서 풀하우스 이상 3번', need: 3, tier: 2, shelf: 'card' },
  { id: 'dosa', title: '돗자리 도사', emoji: '🔮', how: '인디언 포커에서 판돈 따기 20번', need: 20, tier: 2, shelf: 'card' },
  { id: 'lucky7', title: '럭키 세븐', emoji: '🍀', how: '세븐에서 1등 7번', need: 7, tier: 3, shelf: 'card' },
  { id: 'jaebeol', title: '우리 집 재벌', emoji: '💎', how: '대부호에서 1등 5번', need: 5, tier: 2, shelf: 'card' },
  { id: 'broom', title: '싹쓸이 빗자루', emoji: '🧹', how: '고스톱에서 싹쓸이 5번', need: 5, tier: 2, shelf: 'card' },
  { id: 'hulastar', title: '훌라 춤꾼', emoji: '🌺', how: '훌라에서 훌라로 이기기', need: 1, tier: 3, shelf: 'card' },
  { id: 'rebel', title: '혁명가', emoji: '✊', how: '대부호에서 혁명 일으키기', need: 1, tier: 3, shelf: 'card' },
  { id: 'ddaeng', title: '땡잡은 사람', emoji: '🎴', how: '섯다에서 장땡이나 광땡 잡기', need: 1, tier: 2, shelf: 'card' },
  { id: 'gogogo', title: '못 말리는 고집', emoji: '🔥', how: '고스톱에서 3고 부르기', need: 1, tier: 3, shelf: 'card' },
  // 보드
  { id: 'hunter', title: '말 사냥꾼', emoji: '🏹', how: '윷놀이에서 남의 말 잡기 30번', need: 30, tier: 1, shelf: 'board' },
  { id: 'mo', title: '모 아니면 도', emoji: '🐴', how: '윷놀이에서 모 던지기 10번', need: 10, tier: 2, shelf: 'board' },
  { id: 'bingo', title: '빙고 요정', emoji: '🎱', how: '빙고에서 이기기 3번', need: 3, tier: 2, shelf: 'board' },
  { id: 'tripper', title: '우리 집 여행 대장', emoji: '🗺️', how: '온 가족 말판 여행에서 우승 3번', need: 3, tier: 2, shelf: 'board' },
  { id: 'landlord', title: '건물주', emoji: '🏢', how: '땅따먹기에서 이기기 3번', need: 3, tier: 2, shelf: 'board' },
  // 파티
  { id: 'insider', title: '척하면 척', emoji: '🤫', how: '내 낱말을 그려 줘에서 가장 먼저 맞히기 5번', need: 5, tier: 1, shelf: 'party' },
  { id: 'telepath', title: '이심전심', emoji: '💞', how: '이어 그리기에서 그림이 통하기 10번', need: 10, tier: 1, shelf: 'party' },
  { id: 'soulmate', title: '찰떡궁합', emoji: '💘', how: '찌릿! 통했다에서 짝이랑 첫 번에 통하기 15번', need: 15, tier: 2, shelf: 'party' },
  { id: 'guard', title: '마을 지킴이', emoji: '🏮', how: '달밤 마피아에서 시민 편으로 이기기 5번', need: 5, tier: 2, shelf: 'party' },
  { id: 'sejong', title: '세종대왕 수제자', emoji: '📜', how: '초성 퀴즈에서 가장 먼저 맞히기 20번', need: 20, tier: 2, shelf: 'party' },
  { id: 'actor', title: '연기 대상', emoji: '🎭', how: '라이어 찾기에서 라이어로 이기기 3번', need: 3, tier: 2, shelf: 'party' },
  { id: 'shadow', title: '달밤의 그림자', emoji: '🌙', how: '달밤 마피아에서 마피아로 이기기 2번', need: 2, tier: 3, shelf: 'party' },
  { id: 'boss', title: '분식집 사장님', emoji: '🍢', how: '우당탕 분식집에서 하루에 별 셋 받기 3번', need: 3, tier: 2, shelf: 'party' },
  { id: 'jangdok', title: '장독대 지킴이', emoji: '🏺', how: '김장독을 지켜라에서 한 마당 별 셋 받기 3번', need: 3, tier: 2, shelf: 'party' },
  { id: 'skipper', title: '솥단지 선장', emoji: '🚢', how: '시끌벅적 조종실에서 한 항해 별 셋 받기 3번', need: 3, tier: 2, shelf: 'party' },
  { id: 'mime', title: '몸짓 장인', emoji: '🤸', how: '몸으로 말해요에서 한 차례에 다섯 개 이상 통하기 2번', need: 2, tier: 2, shelf: 'party' },
  // 미니게임
  { id: 'boomer', title: '폭탄 수집가', emoji: '💣', how: '폭탄 돌리기 · 폭탄 낱말에서 펑! 5번', need: 5, tier: 1, shelf: 'mini' },
  { id: 'flash', title: '번개손', emoji: '⚡', how: '반응속도 평균 230ms 미만', need: 1, tier: 2, shelf: 'mini' },
  { id: 'racer', title: '골목 레이서', emoji: '🏁', how: '장보기 카트에서 1등 3번', need: 3, tier: 2, shelf: 'mini' },
  { id: 'kongking', title: '콩밭 대장군', emoji: '🌱', how: '콩알총 대소동에서 마지막 물결까지 다 막기 2번', need: 2, tier: 2, shelf: 'mini' },
  { id: 'slayer', title: '대장 잡는 식구', emoji: '🏰', how: '거대 대장 토벌에서 대장 물리치기 3번', need: 3, tier: 2, shelf: 'mini' },
  { id: 'ringking', title: '천하장사', emoji: '🥊', how: '으라차차 링에서 1등 3번', need: 3, tier: 2, shelf: 'mini' },
  { id: 'tanker', title: '탱크 대장', emoji: '💥', how: '쿵쾅 탱크에서 1등 3번', need: 3, tier: 2, shelf: 'mini' },
  { id: 'gardener', title: '꽃밭 대장', emoji: '🌷', how: '펑펑 꽃밭에서 1등 3번', need: 3, tier: 2, shelf: 'mini' },
  { id: 'minichamp', title: '미니게임 대장', emoji: '🎮', how: '미니게임에서 1등 30판', need: 30, tier: 3, shelf: 'mini' },
];

/** 지금까지 몇 번 했나 (저장된 횟수 또는 다른 기록에서 셈한 것) */
export const countOf = (a: AchDef, p: Counted): number => (a.from ? a.from(p) : p.c[a.id] ?? 0);

export const achById = (id: string): AchDef | undefined => ACHIEVEMENTS.find((a) => a.id === id);

/** 이름 아래에 붙는 칭호 글 (모르는 id 면 빈 글) */
export function titleText(id: string | undefined): string {
  const a = id ? achById(id) : undefined;
  return a ? `${a.emoji} ${a.title}` : '';
}

export const FLASH_MS = 230;
const BJ_BUST_STREAK = 3;

/** 방 하나를 보는 동안 기억하는 것 (어떤 기록을 이미 봤나 · 연속 버스트) */
export interface Tracker {
  started: boolean;
  seen: Set<string>;
  streak: number;
  /** 이 게임에서 한 판이라도 꼈나 (고스톱처럼 돌아가며 쉬는 게임은 마지막 판에 없을 수 있다) */
  joined: boolean;
}

export const newTracker = (): Tracker => ({ started: false, seen: new Set(), streak: 0, joined: false });

// 화면에 오는 상태는 게임마다 모양이 달라서, 필요한 칸만 느슨하게 읽는다
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyState = { game?: string; log?: LogEntry[]; [k: string]: any };

/** 이 줄이 남으면 게임 하나가 다 끝난 것 */
const DONE = new Set(['final', 'cqwin', 'jjwin', 'rlwin', 'mwwin', 'mfinal', 'btwin']);
/** 포커 족보: 풀하우스부터 (pokerMath.ts 의 cat) */
const FULL_HOUSE = 6;

/**
 * 기록 줄 하나만 보면 아는 것들. 늦게 받은 줄이어도 맞게 센다.
 * 줄에 적힌 자리가 여럿이면 뜻이 저마다 다르다: 잡은 사람 · 잡힌 사람 순서를 조심한다.
 */
function byLine(e: LogEntry, me: string): string | null {
  const s = e.seats ?? []; const mine = s.includes(me); const first = s[0] === me;
  switch (e.kind) {
    case 'yyacht': return first ? 'captain' : null;
    case 'tthief': return mine ? 'thiefreg' : null;
    case 'lcall': return e.n && s[1] === me ? 'wolfboy' : null; // [외친 사람, 들킨 사람]
    case 'ocatch': return first ? 'catcher' : null; // [잡은 사람, 잡힌 사람]
    case 'pbig': return first && (e.n ?? 0) >= FULL_HOUSE ? 'pokerface' : null;
    case 'iwin': return mine ? 'dosa' : null;
    case 'swin': return first ? 'lucky7' : null;
    case 'dfwin': return first ? 'jaebeol' : null;
    case 'dfrev': return first && e.n ? 'rebel' : null; // n = 0 은 혁명 되돌리기
    case 'hhula': return first ? 'hulastar' : null;
    case 'gbig': return first ? 'ddaeng' : null;
    case 'gsgo': return first && e.n === 3 ? 'gogogo' : null;
    case 'gs:싹쓸이': return first ? 'broom' : null;
    case 'ucatch': return first ? 'hunter' : null; // [잡은 사람, 잡힌 사람들]
    case 'ubig': return first && e.n === 5 ? 'mo' : null; // 윷은 4, 모는 5
    case 'bgwin': return mine ? 'bingo' : null;
    case 'dtwin': return mine ? 'landlord' : null;
    case 'mw': return first ? 'insider' : null;
    case 'bttold': return first && (e.n ?? 0) >= 5 ? 'mime' : null;
    case 'rlhit': return mine ? 'telepath' : null;
    case 'cq': return first ? 'sejong' : null;
    case 'jjhit': return mine && e.n === 1 ? 'soulmate' : null;
    case 'mfgood': return mine ? 'guard' : null;
    case 'mfbad': return mine ? 'shadow' : null;
    case 'fwin': return e.n && first ? 'actor' : null; // n = 1 이면 라이어가 이긴 것
    case 'mboom': return first ? 'boomer' : null;
    case 'mres': return mine ? 'minichamp' : null;
    case 'bsday': return mine && e.n === 3 ? 'boss' : null;
    case 'kjday': return mine && e.n === 3 ? 'jangdok' : null;
    case 'ckleg': return mine && e.n === 3 ? 'skipper' : null;
    case 'kgend': return mine && e.n === 3 ? 'kongking' : null;
    case 'kghold': return mine ? 'kongking' : null; // 대왕은 놓쳤지만 끝까지 막았다
    case 'rdend': return mine && (e.n ?? 0) >= 2 ? 'slayer' : null;
    case 'kartwin': return first ? 'racer' : null;
    case 'tkwin': return mine ? 'tanker' : null;
    case 'rgwin': return mine ? 'ringking' : null;
    case 'blwin': return mine ? 'gardener' : null;
    case 'tripwin': return mine ? 'tripper' : null;
    default: return null;
  }
}

/** 기록 줄마다 고유한 이름. 같은 순간에 같은 줄이 두 번 있으면 (대출 두 번) 번호를 붙인다 */
function signatures(log: LogEntry[]): string[] {
  const count = new Map<string, number>();
  return log.map((e) => {
    const base = `${e.at}:${e.kind}:${(e.seats ?? []).join(',')}:${e.n ?? ''}`;
    const k = count.get(base) ?? 0;
    count.set(base, k + 1);
    return `${base}#${k}`;
  });
}

function wasProxy(st: AnyState, me: string): boolean {
  if (st.proxy && typeof st.proxy === 'object' && st.proxy[me] === true) return true;
  return st.players?.[me]?.proxy === true;
}

/**
 * 새로 생긴 기록 줄을 보고 내가 해낸 일의 id 목록을 돌려준다 (같은 id 가 여러 번 나올 수 있다).
 * 처음 부를 때는 이미 있던 기록을 「본 것」으로만 표시한다 (들어오기 전 일은 세지 않는다).
 * 상태를 봐야 하는 일은 그 줄이 가장 최근 순간일 때만 센다 (늦게 받은 옛 줄을 지금 상태로 잘못 세지 않게).
 */
export function scan(t: Tracker, st: AnyState, me: string): string[] {
  if (st.participants?.includes(me)) t.joined = true;
  const log = st.log ?? [];
  const sigs = signatures(log);
  if (!t.started) {
    t.started = true;
    for (const s of sigs) t.seen.add(s);
    return [];
  }
  const latest = log.reduce((m, e) => Math.max(m, e.at), 0);
  const out: string[] = [];
  log.forEach((e, i) => {
    if (t.seen.has(sigs[i])) return;
    t.seen.add(sigs[i]);
    const fresh = e.at >= latest;
    const mine = (e.seats ?? []).includes(me);
    // 자리를 비워 NPC 가 대신 한 판은 안 센다
    if (!wasProxy(st, me)) {
      const id = byLine(e, me);
      if (id) out.push(id);
      if (roundWinners(e)?.includes(me)) out.push('champ');
      if (DONE.has(e.kind) && st.game && t.joined) out.push(playedKey(st.game));
    }
    switch (e.kind) {
      case 'loan':
        if (mine) out.push('loan');
        break;
      case 'bjres': {
        if (!fresh || st.game !== 'blackjack' || wasProxy(st, me)) break;
        const hands: { outcome?: string }[] = st.players?.[me]?.hands ?? [];
        if (!st.participants?.includes(me) || hands.length === 0) break;
        if (hands.some((h) => h.outcome === 'bj')) out.push('bjgod');
        if (hands.some((h) => h.outcome === 'bust')) {
          t.streak += 1;
          if (t.streak >= BJ_BUST_STREAK) { out.push('greedy'); t.streak = 0; }
        } else t.streak = 0;
        break;
      }
      case 'cres': {
        if (!fresh || st.game !== 'chuiniu' || wasProxy(st, me)) break;
        const winner = e.seats?.[0];
        if (winner !== me) break;
        if (st.caller === me) out.push('liedet');
        if (st.bidder === me && st.counts?.[me] === 0) out.push('bluff');
        break;
      }
      case 'otake': {
        if (!fresh || st.game !== 'onecard' || e.seats?.[0] !== me || wasProxy(st, me)) break;
        const pile: number[] = st.pile ?? [];
        if (pile[pile.length - 1] === COLOR_JOKER) out.push('joker');
        break;
      }
      case 'mres': {
        if (!fresh || st.game !== 'minigames' || st.kind !== 'reaction' || wasProxy(st, me)) break;
        const ms = st.res?.[me];
        if (typeof ms === 'number' && ms >= 0 && ms < FLASH_MS) out.push('flash');
        break;
      }
      case 'dwin':
      case 'carry': {
        // 모두 똑같이 모아서 다 같이 1등인 판은 뺀다
        if (e.kind === 'dwin' && mine && st.game === 'dice' && st.s?.mode === 'greed' && !wasProxy(st, me) && (e.seats ?? []).length < (st.participants?.length ?? 0)) out.push('piggy');
        if (!fresh || st.game !== 'dice' || st.s?.mode !== 'target' || wasProxy(st, me)) break;
        const p = st.players?.[me];
        if (st.participants?.includes(me) && typeof p?.value === 'number' && p.value === st.target) out.push('math');
        break;
      }
      default:
        break;
    }
  });
  return out;
}
