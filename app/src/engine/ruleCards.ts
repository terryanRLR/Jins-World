// 룰 카드 (설계안 7-2): 게임이 끝나면 꼴찌(같으면 룰렛)에게 카드 3장이 나온다. 1장을 고르면 다음 판에 붙는다.
// 룰 카드 = 스위치 묶음 + 재미 규칙. 그래서 카드를 더하기 쉽다 (카드 목록은 data 가 아니라 여기: 스위치를 바꾸는 함수가 있어서).
// 모든 게임 규칙을 감싸서(withRuleCards) 끝난 상태에 카드를 붙이고, 고르기 행동을 받고, 다음 판 시작 때 스위치를 바꾼다.
import { rngInt, rngNext } from './rng';
import { type BaseState, type Ctx, type GameRules, type LogEntry, isError, needsProxy, pushLog } from './types';

type S = Record<string, unknown>;

export interface RuleCard {
  id: string;
  title: string;
  text: string;
  emoji: string;
  /** 붙는 게임. 'all' 이면 모든 게임 (공통 카드) */
  games: string[] | 'all';
  /** 스위치를 바꾼다. 그 게임에 맞지 않으면 null */
  apply: (s: S, game: string) => S | null;
}

const set = (patch: S) => (s: S) => ({ ...s, ...patch });

export const RULE_CARDS: RuleCard[] = [
  // ── 공통 ──
  { id: 'emoji', emoji: '😶', title: '이모지로만 말하기', text: '이번 판은 채팅에 이모지만 쓸 수 있어요', games: 'all', apply: (s) => s },
  {
    id: 'halftime', emoji: '⏩', title: '제한시간 절반', text: '생각할 시간이 반으로 줄어요', games: ['chuiniu', 'onecard', 'thief', 'liar', 'yacht', 'hula', 'sevenpoker', 'sevens', 'holdem', 'indian', 'tycoon', 'yut', 'chosung', 'jjirit', 'bingo', 'seotda', 'relay', 'mywords', 'dots', 'gostop'],
    apply: (s) => (typeof s.time === 'number' ? { ...s, time: Math.max(5, Math.round(s.time / 2)) } : null),
  },
  // ── 블랙잭 ──
  { id: 'bj-soft17', emoji: '🂡', title: '딜러가 소프트 17에서도 받기', text: 'A 가 들어간 17이면 딜러가 한 장 더', games: ['blackjack'], apply: set({ soft17: 'hit' }) },
  { id: 'bj-surrender', emoji: '🏳️', title: '항복 켜기', text: '처음 두 장을 보고 반을 돌려받고 포기할 수 있어요', games: ['blackjack'], apply: set({ surrender: 'on' }) },
  { id: 'bj-insurance', emoji: '🛡', title: '보험 켜기', text: '딜러가 A 를 보이면 보험을 걸 수 있어요', games: ['blackjack'], apply: set({ insurance: 'on' }) },
  // ── 추이니우 ──
  { id: 'cn-zhai', emoji: '🚫', title: '짜이 켜기', text: '「짜이!」를 붙이면 1이 만능이 아니에요', games: ['chuiniu'], apply: set({ zhai: 'on' }) },
  { id: 'cn-shunzi', emoji: '🔢', title: '순쯔 인정', text: '1-2-3-4-5 는 0개로 쳐요', games: ['chuiniu'], apply: set({ shunzi: 'on' }) },
  { id: 'cn-pi', emoji: '🔥', title: '피 켜기', text: '카이하면서 벌칙 2배를 걸 수 있어요', games: ['chuiniu'], apply: set({ pi: 'on' }) },
  // ── 원카드 ──
  { id: 'oc-no7', emoji: '7️⃣', title: '7 모양 바꾸기 없음', text: '7 은 그냥 카드예요', games: ['onecard'], apply: set({ seven: 'off' }) },
  { id: 'oc-double', emoji: '⚔️', title: '공격 카드 장수 2배', text: 'A 6장 · 2 4장 · 조커 10 · 14장', games: ['onecard'], apply: (s) => (s.hinder === 'off' ? null : { ...s, atk: 'double' }) },
  { id: 'oc-bust15', emoji: '💥', title: '15장 넘으면 파산', text: '파산 기준이 15장으로 내려가요', games: ['onecard'], apply: set({ bust: 15 }) },
  // ── 도둑잡기 ──
  { id: 'th-two', emoji: '🦹', title: '도둑 둘', text: '도둑 카드가 두 장이에요. 도둑이 둘일 수도!', games: ['thief'], apply: set({ thieves: 2 }) },
  { id: 'th-color', emoji: '🎨', title: '같은 색만 짝', text: '같은 숫자라도 색이 같아야 짝이에요', games: ['thief'], apply: set({ pair: 'color' }) },
  // ── 거짓말 카드 ──
  { id: 'lc-next', emoji: '👉', title: '거짓말! 은 다음 사람만', text: '카드를 낸 사람 다음 사람만 거짓말! 을 외칠 수 있어요', games: ['liar'], apply: set({ callers: 'next' }) },
  { id: 'lc-joker', emoji: '🃏', title: '만능 조커', text: '조커 두 장을 넣어요. 조커는 어떤 숫자로 내도 진짜예요', games: ['liar'], apply: set({ jokers: 'on' }) },
  // ── 요트 주사위 ──
  { id: 'yc-100', emoji: '⛵', title: '요트 100점', text: '다섯 개가 모두 같으면 100점이에요', games: ['yacht'], apply: set({ yachtPts: 100 }) },
  { id: 'hl-nothanks', emoji: '🙅', title: '땡큐 금지', text: '남 차례에 버린 카드를 가져갈 수 없어요', games: ['hula'], apply: set({ thanks: 'off' }) },
  { id: 'hl-joker', emoji: '🃏', title: '조커 훌라', text: '조커 두 장을 넣어요. 아무 카드 대신 쓸 수 있어요', games: ['hula'], apply: set({ jokers: 'on' }) },
  { id: 'sp-nohalf', emoji: '🐢', title: '하프 금지', text: '이번 판은 따당까지만 올릴 수 있어요', games: ['sevenpoker'], apply: set({ half: 'off' }) },
  { id: 'sp-double', emoji: '💰', title: '판돈 두 배', text: '기본 판돈이 두 배예요', games: ['sevenpoker'], apply: (s) => (typeof s.ante === 'number' ? { ...s, ante: s.ante * 2 } : null) },
  { id: 'hd-double', emoji: '💰', title: '블라인드 두 배', text: '스몰 · 빅 블라인드가 두 배예요', games: ['holdem'], apply: (s) => (typeof s.blind === 'number' ? { ...s, blind: s.blind * 2 } : null) },
  { id: 'hd-onepot', emoji: '🐢', title: '레이즈 한 번', text: '이번 판은 한 바퀴에 한 사람이 한 번만 올려요', games: ['holdem'], apply: set({ raises: 1 }) },
  { id: 'in-fine', emoji: '💸', title: '가장 높은 카드 폴드 벌금', text: '가장 높은 카드를 들고 폴드하면 벌금을 내요', games: ['indian'], apply: set({ penalty: 'on' }) },
  { id: 'in-ten', emoji: '🔟', title: 'A~10 카드만', text: '이번 판은 A(1)부터 10까지만 써요', games: ['indian'], apply: set({ deck: 'ten' }) },
  { id: 'lf-fool', emoji: '🤪', title: '바보 라이어', text: '라이어도 다른 낱말을 받아서 자기가 라이어인 줄 몰라요', games: ['liarfind'], apply: set({ mode: 'fool' }) },
  { id: 'lf-twice', emoji: '🔁', title: '두 바퀴 설명', text: '모두 두 번씩 설명해요', games: ['liarfind'], apply: set({ laps: 2 }) },
  { id: 'bt-twist', emoji: '🎭', title: '몸짓 약속', text: '차례마다 「앉아서만」 「한 손만 써서」 같은 약속이 하나씩 붙어요', games: ['bodytalk'], apply: set({ twist: 'on' }) },
  { id: 'bt-nopass', emoji: '🚫', title: '통과 없음', text: '이번 판은 모르는 낱말도 못 넘겨요', games: ['bodytalk'], apply: set({ pass: 0 }) },
  { id: 'bt-fast', emoji: '⏩', title: '번개 몸짓', text: '이번 판은 한 차례가 30초예요', games: ['bodytalk'], apply: set({ time: 30 }) },
  { id: 'df-eight', emoji: '✂️', title: '8 자르기', text: '8 을 내면 판이 끊기고 낸 사람이 새로 내요', games: ['tycoon'], apply: set({ eight: 'on' }) },
  { id: 'df-norev', emoji: '🚫', title: '혁명 금지', text: '이번 판은 4장을 내도 혁명이 안 돼요', games: ['tycoon'], apply: set({ revolution: 'off' }) },
  { id: 'sv-pass1', emoji: '🚧', title: '패스 한 번', text: '이번 판은 패스를 한 번만 할 수 있어요', games: ['sevens'], apply: set({ passes: 1 }) },
  { id: 'yu-two', emoji: '🐴', title: '말 두 개', text: '이번 판은 말을 두 개만 내보내면 이겨요', games: ['yut'], apply: set({ pieces: 2 }) },
  { id: 'yu-nak', emoji: '🌀', title: '낙 켜기', text: '가끔 윷가락이 멍석 밖으로 나가서 꽝이 돼요', games: ['yut'], apply: set({ nak: 'on' }) },
  { id: 'cq-first', emoji: '🥇', title: '한 명만 점수', text: '이번 판은 가장 먼저 맞힌 사람만 점수를 받아요', games: ['chosung'], apply: set({ win: 'first' }) },
  { id: 'cq-nohint', emoji: '🙊', title: '힌트 없음', text: '이번 판은 글자가 안 열려요', games: ['chosung'], apply: set({ hint: 'off' }) },
  { id: 'cq-hard', emoji: '🔥', title: '어려운 낱말', text: '이번 판은 길고 어려운 낱말이 나와요', games: ['chosung'], apply: set({ level: 'hard' }) },
  { id: 'jj-once', emoji: '☝️', title: '딱 한 번', text: '이번 게임은 안 통해도 한 번 더가 없어요', games: ['jjirit'], apply: set({ again: 'off' }) },
  { id: 'jj-face', emoji: '😊', title: '가족 얼굴만', text: '이번 게임은 「누구일까?」 하고 가족 얼굴을 골라요', games: ['jjirit'], apply: set({ topic: 'face' }) },
  { id: 'bg-one', emoji: '☝️', title: '한 줄 빙고', text: '이번 판은 한 줄만 먼저 만들면 이겨요', games: ['bingo'], apply: set({ lines: 1 }) },
  { id: 'bg-nodiag', emoji: '📐', title: '대각선 없음', text: '이번 판은 가로와 세로 줄만 세요', games: ['bingo'], apply: set({ diag: 'off' }) },
  { id: 'sd-one', emoji: '🎴', title: '한 장씩 쪼기', text: '이번 게임은 한 장 받고 걸고, 또 한 장 받고 걸어요', games: ['seotda'], apply: set({ deal: 'one' }) },
  { id: 'sd-plain', emoji: '🚫', title: '특수패 없음', text: '땡잡이도 암행어사도 구사도 없어요', games: ['seotda'], apply: set({ special: 'off' }) },
  { id: 'gs-double', emoji: '💰', title: '1점에 두 배', text: '이번 게임은 1점에 받는 배틀칩이 두 배예요', games: ['gostop'], apply: (s) => ({ ...s, per: Number(s.per ?? 10) >= 50 ? 50 : Number(s.per ?? 10) >= 20 ? 50 : Number(s.per ?? 10) * 2 }) },
  { id: 'gs-plain', emoji: '🙅', title: '박 없음', text: '피박도 광박도 고박도 없어요', games: ['gostop'], apply: set({ bak: 'off' }) },
  { id: 'rl-hard', emoji: '🔥', title: '어려운 낱말', text: '이번 게임은 그리기 어려운 낱말이 나와요', games: ['relay'], apply: set({ level: 'hard' }) },
  { id: 'mw-hard', emoji: '🙊', title: '힌트 적게', text: '이번 게임은 첫소리 힌트 없이 글자 수만 보여요', games: ['mywords'], apply: set({ level: 'hard' }) },
  { id: 'mf-dark', emoji: '🌑', title: '비밀 마을', text: '떠난 사람이 누구였는지 안 알려 줘요', games: ['mafia'], apply: set({ reveal: 'off' }) },
  { id: 'mf-first', emoji: '😱', title: '첫날 밤부터', text: '첫날 밤에도 한 사람이 떠나요', games: ['mafia'], apply: set({ first: 'on' }) },
  { id: 'kt-two', emoji: '⏩', title: '두 바퀴만', text: '이번 경주는 두 바퀴예요', games: ['kart'], apply: (s) => (s.laps === 2 ? null : { ...s, laps: 2 }) },
  { id: 'kt-soda', emoji: '🕊️', title: '평화로운 장보기', text: '남을 방해하는 아이템이 안 나와요', games: ['kart'], apply: (s) => (s.items === 'off' || s.hinder === 'off' ? null : { ...s, hinder: 'off' }) },
  { id: 'bl-one', emoji: '💔', title: '하트 하나', text: '이번 게임은 한 번만 맞아도 나가요', games: ['bloom'], apply: (s) => (s.mode === 'field' || s.hearts === 1 ? null : { ...s, hearts: 1 }) },
  { id: 'rg-ice', emoji: '🧊', title: '꽁꽁 언 날', text: '이번 게임의 링은 미끄러운 빙판이에요', games: ['ring'], apply: (s) => (s.ring === 'ice' ? null : { ...s, ring: 'ice' }) },
  { id: 'rg-donut', emoji: '🍩', title: '도넛이 먹고 싶은 날', text: '이번 게임의 링은 가운데가 뚫린 왕도넛이에요', games: ['ring'], apply: (s) => (s.ring === 'donut' ? null : { ...s, ring: 'donut' }) },
  { id: 'rg-wild', emoji: '🎆', title: '화려한 날', text: '화산 · 번개 구름 · 고래 등처럼 화려한 링만 나와요', games: ['ring'], apply: (s) => (s.ring === 'wild' ? null : { ...s, ring: 'wild' }) },
  { id: 'rg-home', emoji: '🏠', title: '집안 싸움', text: '이번 게임은 집안 물건만 들 수 있어요', games: ['ring'], apply: (s) => (s.arms === 'home' ? null : { ...s, arms: 'home' }) },
  { id: 'tk-calm', emoji: '🍃', title: '바람 한 점 없는 날', text: '이번 게임은 포탄이 바람에 안 밀려요', games: ['tank'], apply: (s) => (s.wind === 'off' ? null : { ...s, wind: 'off' }) },
  { id: 'tk-last', emoji: '❤️', title: '목숨 셋', text: '이번 게임은 끝까지 남은 쪽이 이겨요', games: ['tank'], apply: (s) => (s.mode === 'last' ? null : { ...s, mode: 'last' }) },
  { id: 'bl-hurry', emoji: '🏺', title: '성급한 장독', text: '꽃밭이 1분 만에 좁아지기 시작해요', games: ['bloom'], apply: (s) => (s.mode === 'field' || s.time === 60 ? null : { ...s, time: 60 }) },
  { id: 'dt-star', emoji: '⭐', title: '별 땅', text: '별이 있는 땅은 2점이에요', games: ['dots'], apply: set({ star: 'on' }) },
  { id: 'yc-nobonus', emoji: '🚫', title: '위쪽 보너스 없음', text: '1~6 칸 합이 63 넘어도 보너스가 없어요', games: ['yacht'], apply: set({ bonus: 'off' }) },
  // ── 주사위 마당 ──
  { id: 'dc-prod', emoji: '✖️', title: '곱하기만', text: '큰 수 대결 룰렛이 곱하기만 나와요', games: ['dice'], apply: set({ ops: 'prod' }) },
  { id: 'dc-three', emoji: '🎲', title: '주사위 3개 고정', text: '주사위를 3개씩 굴려요', games: ['dice'], apply: set({ dice: 3 }) },
  { id: 'dc-low', emoji: '⬇️', title: '작은 수가 이김', text: '한 방 대결에서 이번 판 내내 작은 수가 이겨요', games: ['dice'], apply: set({ dir: 'low' }) },
  { id: 'dc-six', emoji: '⚅', title: '6이 꽝', text: '욕심 주사위에서 1 대신 6이 나오면 꽝이에요', games: ['dice'], apply: set({ bad: 6 }) },
  { id: 'dc-noreroll', emoji: '🙅', title: '다시 굴리기 금지', text: '한 번 굴리면 끝이에요', games: ['dice'], apply: set({ rerolls: 0 }) },
  // ── 미니게임 마당 ──
  { id: 'mg-bonus', emoji: '💰', title: '은행 보너스 2배', text: '1 · 2 · 3등이 100 · 60 · 20 을 받아요', games: ['minigames'], apply: set({ bonus: 'double' }) },
  { id: 'mg-short', emoji: '⏱', title: '짧게 3판', text: '5판 · 7판이면 3판만 해요', games: ['minigames'], apply: (s) => (Number(s.rounds) > 3 ? { ...s, rounds: 3 } : null) },
  { id: 'mg-easy', emoji: '🌱', title: '모두 쉽게', text: '이번 판은 난이도가 쉬움이에요', games: ['minigames'], apply: set({ level: 'easy' }) },
  { id: 'mg-hard', emoji: '🔥', title: '불꽃 난이도', text: '이번 판은 난이도가 어려움이에요', games: ['minigames'], apply: set({ level: 'hard' }) },
  { id: 'mg-noshake', emoji: '📵', title: '흔들기 빼기', text: '섞어 할 때 흔들기왕이 안 나와요', games: ['minigames'], apply: set({ shake: 'off' }) },
];

export const cardById = (id: string | undefined) => RULE_CARDS.find((c) => c.id === id);

/** 이 게임에 붙을 수 있는 카드 */
export function cardsFor(game: string, defaults: S): RuleCard[] {
  return RULE_CARDS.filter((c) => (c.games === 'all' || c.games.includes(game)) && c.apply({ ...defaults }, game) !== null);
}

/** 카드를 붙인 스위치 */
export function applyCard(id: string | undefined, game: string, settings: S): S {
  const c = cardById(id);
  if (!c || (c.games !== 'all' && !c.games.includes(game))) return settings;
  return c.apply({ ...settings }, game) ?? settings;
}

export interface CardOffer {
  /** 고르는 사람 (꼴찌) */
  picker: string;
  offers: string[];
  /** 고른 카드 ('' 이면 아직) */
  pick: string;
  at: number;
  /** 꼴찌가 여럿이라 룰렛으로 뽑았다 */
  roulette: boolean;
}

export interface CardFields {
  /** 이번 판에 붙은 카드 */
  ruleCard: string;
  /** 끝난 뒤 나온 카드 */
  cardOffer: CardOffer | null;
}

export const NPC_PICK_MS = 2_500;

type Any = BaseState & Record<string, unknown>;

/**
 * 끝난 게임에서 자리별 점수 (클수록 좋음). 꼴찌를 찾는 데 쓴다.
 * 배틀칩 게임은 이번 게임에서 늘어난 배틀칩, 미니게임은 총점, 추이니우 주사위 빼기는 남은 주사위.
 */
export function standings(st: Any): Record<string, number> {
  const out: Record<string, number> = {};
  if (st.game === 'minigames') {
    for (const [x, v] of Object.entries((st.total ?? {}) as Record<string, number>)) out[x] = v;
    return out;
  }
  if (st.game === 'liarfind' || st.game === 'chosung' || st.game === 'jjirit' || st.game === 'relay' || st.game === 'mywords' || st.game === 'mafia' || st.game === 'bodytalk' || st.game === 'kart' || st.game === 'bloom' || st.game === 'tank' || st.game === 'ring' || st.game === 'trip') {
    for (const [x, v] of Object.entries((st.points ?? {}) as Record<string, number>)) out[x] = v;
    return out;
  }
  const s = (st.s ?? {}) as S;
  if (st.game === 'chuiniu' && s.lose === 'dice') {
    const alive = (st.alive ?? {}) as Record<string, number>;
    const gone = (st.out ?? []) as string[];
    for (const [x, n] of Object.entries(alive)) out[x] = n > 0 ? 100 + n : gone.indexOf(x); // 먼저 탈락할수록 낮다
    return out;
  }
  const bank = (st.bank ?? {}) as Record<string, { n: number; debt: number }>;
  const start = (st.startNet ?? {}) as Record<string, number>;
  for (const [x, b] of Object.entries(bank)) out[x] = b.n - b.debt - (start[x] ?? b.n - b.debt);
  return out;
}

/** 꼴찌 (같으면 룰렛) */
export function pickLast(st: Any, seats: string[], rng: number): { seat: string; roulette: boolean; rng: number } | null {
  const sc = standings(st);
  const cand = seats.filter((x) => sc[x] !== undefined);
  if (cand.length < 2) return null;
  const low = Math.min(...cand.map((x) => sc[x]));
  const last = cand.filter((x) => sc[x] === low);
  const r = rngInt(rng, 0, last.length - 1);
  return { seat: last[r.value], roulette: last.length > 1, rng: r.state };
}

function drawOffers(game: string, defaults: S, rng0: number): { offers: string[]; rng: number } {
  const pool = cardsFor(game, defaults).map((c) => c.id);
  let rng = rng0;
  const offers: string[] = [];
  while (offers.length < 3 && pool.length > 0) {
    const r = rngInt(rng, 0, pool.length - 1);
    rng = r.state;
    offers.push(pool.splice(r.value, 1)[0]);
  }
  return { offers, rng };
}

const strip = <T extends Any>(st: T & Partial<CardFields>): T => {
  const { ruleCard: _r, cardOffer: _c, ...rest } = st;
  return rest as unknown as T;
};

/** 게임 규칙을 감싸서 룰 카드를 붙인다. settings._card 로 다음 판 카드를 받는다 */
export function withRuleCards<St extends BaseState, A, Se>(rules: GameRules<St, A, Se>): GameRules<St & CardFields, A | { type: 'card'; id: string }, Se & { _card?: string }> {
  const keep = (inner: St, from: CardFields): St & CardFields => ({ ...inner, ruleCard: from.ruleCard, cardOffer: from.cardOffer });
  const defaults = rules.defaultSettings as unknown as S;
  const pick = (st: St & CardFields, id: string, now: number): St & CardFields => {
    const offer = st.cardOffer!;
    // 바꿔 고르면 앞에 적은 줄은 지운다 (「놓친 일」에 옛 카드가 안 나오게)
    const old = offer.pick ? st.log.filter((e) => e.kind !== 'card') : st.log;
    const log = pushLog(old, { at: now, kind: 'card', seats: [offer.picker], n: RULE_CARDS.findIndex((c) => c.id === id) } as LogEntry);
    return { ...st, log, cardOffer: { ...offer, pick: id } };
  };
  return {
    ...rules,
    defaultSettings: rules.defaultSettings as Se & { _card?: string },
    init(settings, ctx, seed) {
      const { _card, ...rest } = (settings ?? {}) as S;
      const card = typeof _card === 'string' ? cardById(_card) : undefined;
      const s = card ? applyCard(card.id, rules.id, { ...defaults, ...rest }) : rest;
      const st = rules.init(s as unknown as Se, ctx, seed);
      return { ...st, ruleCard: card && (card.games === 'all' || card.games.includes(rules.id)) ? card.id : '', cardOffer: null };
    },
    apply(st, seat, a, ctx) {
      const act = a as { type?: string; id?: string };
      if (act?.type === 'card') {
        const offer = st.cardOffer;
        if (!offer || (st as unknown as { phase?: string }).phase !== 'final') return { error: '지금은 룰 카드를 고를 수 없어요' };
        if (seat !== offer.picker) return { error: '꼴찌만 룰 카드를 골라요' };
        if (!offer.offers.includes(String(act.id))) return { error: '없는 카드예요' };
        // 다음 판이 시작되기 전까지는 몇 번이든 바꿔 고를 수 있다
        return offer.pick === String(act.id) ? st : pick(st, String(act.id), ctx.now);
      }
      const r = rules.apply(strip(st as St & CardFields & Any) as St, seat, a as A, ctx);
      return isError(r) ? r : keep(r, st);
    },
    tick(st, ctx) {
      const inner = strip(st as St & CardFields & Any) as St;
      const next = rules.tick(inner, ctx);
      let out: St & CardFields = next ? keep(next, st) : st;
      const phase = (out as unknown as { phase?: string }).phase;
      if (phase !== 'final') return next ? out : null;
      // 끝났으면 꼴찌에게 카드 3장
      if (!out.cardOffer) {
        const seats = ctx.seats.filter((x) => x.role === 'player').map((x) => x.id);
        const base = typeof (out as unknown as { rng?: number }).rng === 'number' ? (out as unknown as { rng: number }).rng : ctx.now >>> 0;
        const last = pickLast(out as unknown as Any, seats, rngNext(base).state);
        if (!last) return next ? out : null;
        const d = drawOffers(rules.id, { ...defaults, hinder: (out as unknown as { s?: S }).s?.hinder }, last.rng);
        if (d.offers.length === 0) return next ? out : null;
        return { ...out, cardOffer: { picker: last.seat, offers: d.offers, pick: '', at: ctx.now, roulette: last.roulette } };
      }
      // NPC 나 자리를 비운 사람이 꼴찌면 대신 고른다 (보통 NPC 처럼: 첫 장)
      const o = out.cardOffer;
      if (!o.pick) {
        const info = ctx.seats.find((x) => x.id === o.picker);
        const auto = !info || info.isNpc || needsProxy(info);
        if (auto && ctx.now >= o.at + NPC_PICK_MS) {
          const r = rngInt(o.at >>> 0, 0, o.offers.length - 1);
          out = pick(out, o.offers[r.value], ctx.now);
          return out;
        }
      }
      return next ? out : null;
    },
    publicView(st) {
      const pv = rules.publicView(strip(st as St & CardFields & Any) as St) as object;
      return { ...pv, ruleCard: st.ruleCard, cardOffer: st.cardOffer };
    },
    privateView(st, seat) {
      return rules.privateView(strip(st as St & CardFields & Any) as St, seat);
    },
    chips: rules.chips ? (st) => rules.chips!(strip(st as St & CardFields & Any) as St) : undefined,
    seen: rules.seen ? (st) => rules.seen!(strip(st as St & CardFields & Any) as St) : undefined,
    normalize(raw) {
      const r = (raw ?? {}) as Partial<CardFields>;
      const o = r.cardOffer as CardOffer | null | undefined;
      return {
        ...rules.normalize(raw),
        ruleCard: r.ruleCard ?? '',
        cardOffer: o ? { picker: o.picker ?? '', offers: o.offers ?? [], pick: o.pick ?? '', at: o.at ?? 0, roulette: !!o.roulette } : null,
      };
    },
  };
}

/** 끝난 게임에서 고른 카드 (다음 판에 넘긴다) */
export function pickedCard(st: unknown): string {
  const o = (st as Partial<CardFields> | null)?.cardOffer;
  return o?.pick ?? '';
}

/** 그 카드를 이 게임에 붙일 수 있나 (게임을 바꾸면 공통 카드만 이어진다) */
export function cardFits(id: string, game: string): boolean {
  const c = cardById(id);
  return !!c && (c.games === 'all' || c.games.includes(game));
}

/** 이모지만 있는 말인가 (「이모지로만 말하기」 카드). 글자 · 숫자가 하나라도 있으면 아니다 */
export function emojiOnly(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && !/[\p{L}\p{N}]/u.test(t);
}

export type { Ctx };
