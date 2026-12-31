// 미니게임 마당 (설계안 1-5): 짧은 게임 모음. 「연속 모드」는 무작위로 이어 하고 총점으로 순위를 매긴다 (1판만도 된다).
// 판정: 한 명씩 하는 게임(miniCourse.ts 의 COURSE)은 시드 하나로 모두 같은 문제를 각자 폰에서 하고 결과 숫자만 보낸다 (인터넷이 느려도 공정).
//       눈치게임은 서버가 찍은 시각으로, 폭탄은 심판이 숨긴 타이머로 판정한다.
// 점수: 한 판에서 나보다 아래 순위인 사람 수. 끝나면 은행이 총점 순서대로 1등 50 · 2등 30 · 3등 10 을 준다 (설계안 7-6).
// 투표 · 밸런스 게임에는 NPC 가 끼지 않는다.
import { rngInt } from './rng';
import {
  type MiniKind, type MiniLevel, type Press, type Quiz, HUMAN_ONLY, KINDS, KIND_INFO, KIND_SHELVES, MINI_LEVELS, SOLO_KINDS, groupOf, judgeNunchi,
  npcNunchiDelay, npcQuiz, quizAnswer, rankBy,
} from './miniMath';
import { type Hinder, fixHinder, hinderSwitch } from './hinder';
import { type RunLife, type RunTime, type Span, LAST_ONE_MS, LIFE_KINDS, PLAIN, RUN_TIMES, TIME_KINDS, fixLife, fixSpan, fixTime, heartsOf, spanAbout, spanOf } from './mini/span';
import { type TwistId, TWIST_IDS, TWIST_REST, drawTwist, goalOf, isTwist, sameMs, skillOf, timesOf } from './mini/twist';
import { MINI_ABOUT } from '../data/gameAbout';
import { BALANCE_QUESTIONS, VOTE_QUESTIONS, WORD_TOPICS } from '../data/questions';
import { addSeen, fixSeen, freshSeed, pickFresh, type Seen } from './fresh';
import { bricksPicks } from './mini/bricks';
import { golfPicks } from './mini/golf';
import { boardCount, hasBoards, seedFor } from './mini/boards';
import { makeBombQuiz } from './mini/bombQuiz';
import {
  type Battle, type BattleKind, type TurnKind, DUEL_MS, EMPTY_BATTLE, SEND_MAX, WAR_MS, addBox, pinStart, alive, battleOver, battleValue, boxesOf, closedRest, duelStart, fixBattle, flickNpc, flickOk, flickShow, flickStart, flickTurn, iceNpc, iceOk, iceShow, iceStart, iceTurn, isBattle, isOut, isTurn, pickMs, showMs, siegeNpc, siegeOk, siegeShow, siegeStart, siegeTurn,
  snowNpc, snowOk, snowShow, snowStart, snowTurn, warNpcHurt, warNpcOut, warNpcThrow, warStart, warThrow, zooStart,
} from './mini/battle';
import { type ParcelRun, botMs, botPlace, fixParcel, rebuild, receive, rushAt, skyOf, skyOk, startParcel, TIDY_MS } from './mini/parcel';
import { type ZooRun, BURR_DROP, ZOO_SCORE_MAX, burrsIn, catchBurrs, fixZoo, playZoo, rebuildZoo, startZoo, stepZoo, zooMs, zooPick, zooPlan, zooThink } from './mini/zoo';
import { type Tg, EMPTY_TG, HELP_MS, LAST_MS, READY_MS as TG_READY_MS, SEVEN, TG_MAX_MS, TG_PICS, TG_SHOW_MS, fixTg, tgClose, tgMs, tgNpcMs, tgNpcPut, tgOpen, tgValue } from './mini/tangram';
import { JAM_LAST_MS, JAM_MS, PB_MS, PB_NPC_MS, PB_SCORE_MAX, pbNpcGain, pbNpcSend } from './mini/pinball';
import { BU_MS, BU_NPC_MS, buNpcGain, buNpcSend } from './mini/bubble';
import { type Pick, picker } from './mini/pick';
import { type Bell, type BellX, AHEAD_MS, EMPTY_BELL, bellMs, bellsFor, EMPTY_BELLX, HOLD_MS, RESUME_MS, SHOW_BAD_MS, SHOW_OK_MS, addRing, bellStart, bellValue, deal, fairTime, fixBell, fixBellX, judge, npcHand, resume } from './mini/bell';
import { type Pic, type PicX, CHOOSE_MS, EMPTY_PIC, EMPTY_PICX, GUESS_MAX, REVEAL_MS, WRAP_MS, addSaid, canDoodle, drawMs, fixPic, fixPicX, gains, hintOf, isNear, isRight, masked, npcGuess, npcPlan, npcSayMs, orderOf, planAt, wordsFor } from './mini/draw';
import { addInk, cutInk } from './mini/ink';
import { readWord } from '../data/drawWords';
import { type Tug, type TugX, EMPTY_TUG, EMPTY_TUGX, drawSides, fixTug, fixTugX, sideOf as tugSide, startTug, takePull, tickTug, tugMaxMs, tugPts, tugWinner } from './mini/tug';
import { type CourseKind, COURSE, clampResult, courseMs, courseValue, easeResult, isCourse, npcCourse, npcLasts } from './miniCourse';
import {
  type BaseState, type Chips, type Ctx, type GameRules, type LogEntry, type NpcLevel, type SeatInfo, type SettingDef,
  START_CHIPS, isSittingOut, needsProxy, pushLog,
} from './types';

type OnOff = 'off' | 'on';

export type MiniPick = 'series' | 'race' | 'battle' | MiniKind;
/** 무작위로 이어 하는 모드들 */
export const isSeries = (p: MiniPick) => p === 'series' || p === 'race' || p === 'battle';

export interface MiniSettings {
  /** series = 연속 모드 (무작위), race · battle = 그 갈래에서만 무작위, 아니면 한 가지만 */
  pick: MiniPick;
  rounds: 1 | 3 | 5 | 7;
  /** 난이도: 코스 게임과 셈 문제가 따른다 */
  level: MiniLevel;
  /** 연속 모드에 흔들기왕을 넣나 (센서가 없는 폰이 있으면 끈다) */
  shake: OnOff;
  /** 은행 보너스: basic 50 · 30 · 10, double 100 · 60 · 20, off 없음 */
  bonus: 'basic' | 'double' | 'off';
  /** 이기는 법: time 시간제 · life 목숨제 (하트가 다하면 끝). 되는 게임에만 듣는다 (engine/mini/span.ts) */
  life: RunLife;
  /** 한 판 시간(분). 0 은 게임마다 정해진 대로 */
  time: RunTime;
  /** 배틀: 남에게 보내는 방해(밤송이 · 반품 · 운석)와 탈락한 사람이 끼어들기 */
  hinder: Hinder;
  /** 돌발 규칙: 판 시작 때 가끔 한 판짜리 규칙이 튀어나온다 (engine/mini/twist.ts) */
  twist: OnOff;
  /** 폰 하나 모드: 한 명씩 해도 되는 게임만 */
  solo?: OnOff;
}

export const MINI_DEFAULTS: MiniSettings = { pick: 'series', rounds: 5, level: 'normal', shake: 'on', bonus: 'basic', life: 'time', time: 0, hinder: 'on', twist: 'on' };
/** 상대 방해 스위치가 듣는 게임 */
export const HINDER_KINDS: MiniKind[] = ['zoo', 'pinball', 'bubble', 'duel', 'war', 'flick', 'siege', 'ice', 'snow'];
const calm = (st: MiniState) => st.s.hinder === 'off';
const zooSc = (st: MiniState) => !st.span.life;

export const BONUS: Record<MiniSettings['bonus'], number[]> = { basic: [50, 30, 10], double: [100, 60, 20], off: [0, 0, 0] };

export const INTRO_MS = 4_000;
/** 돌발 규칙이 나온 판은 소개 앞에 이만큼 크게 알려 준다 */
export const TWIST_MS = 4_000;
export const introMs = (st: Pick2) => INTRO_MS + (st.tw ? TWIST_MS : 0);
type Pick2 = { tw?: string };
export const GRACE_MS = 3_000; // 결과 숫자가 늦게 와도 받아 주는 시간
export const NUNCHI_MS = 12_000;
export const ASK_MS = 12_000;
export const VOTE_MS = 20_000;
export const PICK_MS = 15_000;
export const RESULT_MS = 6_000;
/** 🎆 새해 불꽃놀이가 끝나면 결과 앞에 이만큼, 모두의 불꽃이 한 하늘에 터진다. 그동안은 누가 이겼는지 아껴 둔다 */
export const SHOW_MS = 9_500;
export const showOf = (st: { phase?: string; kind?: string }) => (st.phase === 'result' && st.kind === 'firework' ? SHOW_MS : 0);
export const BOMB_MIN_MS = 20_000;
export const BOMB_MAX_MS = 40_000;
export const QUESTION_MAX = 40;
/** 폭탄 낱말 돌리기: 터지는 때 (판마다 무작위), 심사 시간, 낱말 길이 */
export const WORD_MIN_MS = 30_000;
export const WORD_MAX_MS = 50_000;
export const JUDGE_MS = 3_000;
export const WORD_MAX = 12;

/** 택배 대결: 심판이 NPC 의 상자를 놓는 박자, 마지막 한 사람이 남은 뒤 늦게 온 소식을 기다리는 시간 */
export const DUEL_BEAT_MS = 900;
export const DUEL_LAST_MS = 1_800;
/** 점수 내기: 끝난 뒤 모두의 마지막 점수를 기다리는 시간 */
export const SCORE_LAST_MS = 2_500;

/** 공개 화면에만: 하는 동안은 기록 · 심사 대신 「냈다」는 표시만 */
export interface MiniMarks { sent?: Record<string, boolean>; judged?: Record<string, boolean> }

export interface MiniState extends BaseState {
  game: 'minigames';
  s: MiniSettings;
  round: number;
  /** 지금까지 한 게임 (공개) */
  kinds: MiniKind[];
  kind: MiniKind | '';
  /** 이번 판의 돌발 규칙 ('' 이면 그냥 판) · 지난 판들 (없던 판은 '-') */
  tw: TwistId | '';
  tws: string[];
  phase: 'wait' | 'intro' | 'ask' | 'go' | 'result' | 'final';
  phaseAt: number;
  /** go 가 끝나는 때 (서버 시각) */
  deadline: number;
  /** 이번 판에 하는 사람 */
  participants: string[];
  /** 각자 결과 숫자 (뜻은 게임마다: miniCourse.ts 의 COURSE) */
  res: Record<string, number>;
  proxy: Record<string, boolean>;
  /** 한 명씩 하는 게임: 시작과 끝 (서버 시각), 모두 같은 코스를 만드는 시드 */
  goAt: number;
  endAt: number;
  seed: number;
  /** 어느 판인가 (mini/boards.ts). 판이 하나뿐인 게임은 0. 소개할 때부터 보인다 */
  bd: number;
  /** 이번 판의 길이와 목숨제인가 (모두의 폰이 이것으로 같은 코스를 만든다) */
  span: Span;
  /** 목숨제: 남은 하트 · 언제 끝났나 (go 부터 ms). 배틀 게임은 bt.hp · bt.out 에 적는다 */
  hp: Record<string, number>;
  lasted: Record<string, number>;
  /** 판이나 대장이 셋인 게임: 지난번에 나온 것 (이어서 하면 돌아가며 나온다) */
  trio: Record<string, number>;
  /** 이번 게임에서 나온 질문 · 홀 · 벽돌 판 (숨은 정보, engine/fresh.ts) */
  used: Seen;
  /** 눈치게임: 누른 것 (서버 시각) */
  presses: Press[];
  /** 폭탄 */
  holder: string;
  quiz: Quiz;
  passes: number;
  /** 폭탄이 터지는 시각 (숨은 정보) */
  explodeAt: number;
  loser: string;
  /** 폭탄 낱말 돌리기: 주제, 심사 중인 낱말, 넘어간 낱말, 가족 심사 (true 👍 · false 👎), 심사 마감 */
  topic: string;
  word: string;
  words: string[];
  judge: Record<string, boolean>;
  judgeEnd: number;
  /** 투표 · 밸런스 */
  question: string;
  optA: string;
  optB: string;
  custom: boolean;
  /** 배틀 게임의 판 (공개) */
  bt: Battle;
  /** 택배 대결: NPC 와 대리가 쌓는 판 (숨은 정보. 남에게는 높이만 보인다) */
  bots: Record<string, ParcelRun>;
  /** 동물 톡톡 대결: NPC 와 대리의 판 (숨은 정보. 남에게는 밤송이 수만 보인다) */
  zoos: Record<string, ZooRun>;
  /** 열 만들기 종: 판 (공개) · 다음 카드와 누가 언제 쳤나 (숨은 정보) */
  /** 칠교 겨루기: 몇째 그림 · 누가 몇 조각 놓았나 · 점수 */
  tg: Tg;
  bell: Bell;
  bellX: BellX;
  /** 줄다리기: 두 편과 줄 (공개) · 아직 줄에 안 옮긴 소식 (숨은 정보) */
  tug: Tug;
  tugX: TugX;
  /** 그림 맞히기: 그림과 힌트 (공개) · 낱말 (숨은 정보: 그리는 사람과 맞힌 사람에게만) */
  pic: Pic;
  picX: PicX;
  /** 누가 무엇을 골랐나 (숨은 정보: 익명 · 배틀에서는 펼치기 전까지) */
  votes: Record<string, string>;
  /** 골랐는지만 (공개) */
  voted: Record<string, boolean>;
  /** 공개: 결과 때만 채운다 */
  tally: Record<string, number>;
  /** NPC · 대리가 할 시각 (숨은 정보) */
  npcDue: Record<string, number>;
  /** 이번 판 순위 · 점수, 모두의 총점 */
  rank: Record<string, number>;
  pts: Record<string, number>;
  total: Record<string, number>;
  /** 끝날 때 받은 보너스 */
  bonus: Record<string, number>;
  bank: Record<string, Chips>;
  startNet: Record<string, number>;
  rng: number;
  log: LogEntry[];
}

export type MiniAction =
  | { type: 'result'; v: number }
  | { type: 'press'; at?: number }
  | { type: 'answer'; v: number }
  | { type: 'ask'; text: string }
  | { type: 'ready' }
  | { type: 'vote'; to: string }
  | { type: 'pick'; v: 'a' | 'b' }
  /** 배틀: 몰래 고른 것 (얼음 칸 번호 · 눈싸움 행동 · 물풍선 조준 · 알 튕기기) */
  | { type: 'move'; v: string }
  /** 운석 전쟁: 던짐 · 다침(남은 하트) · 떨어짐(버틴 ms) */
  | { type: 'throw'; to?: string; help?: boolean }
  /** 택배 대결: 줄을 보냄(남에게 갈 반품 n · 내 창고 높이) · 높이만 알림. 동물 톡톡 대결은 높이 대신 밤송이 수(load)와 점수(score) */
  | { type: 'send'; n: number; sky?: string; load?: number; score?: number }
  | { type: 'beat'; sky?: string; load?: number; score?: number }
  | { type: 'hurt'; v: number }
  | { type: 'out'; v: number }
  | { type: 'word'; text: string }
  /** 열 만들기 종: 쳤다 (보던 카드 n · 그 폰에서 잰 때 t) · 안 쳤다 (h 번째로 멈춘 종) */
  | { type: 'ring'; n: number; t: number; at?: number }
  | { type: 'seen'; h: number }
  /** 칠교 겨루기: n 번째 그림에 k 조각 놓았다 (일곱이면 다 채운 것, at 그 폰의 서버 시각 · h 도움 받은 수) */
  | { type: 'tan'; n: number; k: number; at?: number; h?: number }
  /** 줄다리기: l 째 판 c 째 묶음에서 저마다 맞힌 정도 (한 글자씩 0~9) */
  | { type: 'pull'; l: number; c: number; v: string }
  /** 그림 맞히기: 낱말 고르기 · 새로 그은 만큼 · i 번째 선부터 지우기 · 답 */
  | { type: 'choose'; i: number }
  | { type: 'ink'; i: number; from: number; h: string; p: string }
  | { type: 'cut'; i: number }
  | { type: 'guess'; text: string; at?: number }
  | { type: 'judge'; ok: boolean };

const EMPTY_QUIZ: Quiz = { a: 0, op: '+', b: 0, choices: [] };

// ── 작은 도우미 ──
function levelOf(ctx: Ctx, seat: string): NpcLevel {
  return ctx.seats.find((x) => x.id === seat)?.npcLevel ?? 'normal';
}
/** NPC 이거나 자리를 비워서 NPC 가 대신 하는 자리 */
function autoOf(ctx: Ctx, seat: string): { auto: boolean; npc: boolean; level: NpcLevel } {
  const info = ctx.seats.find((x) => x.id === seat);
  const npc = !!info?.isNpc;
  return { auto: npc || !info || needsProxy(info), npc, level: npc ? levelOf(ctx, seat) : 'normal' };
}

function ensureBank(st: MiniState, ctx: Ctx, seat: string): MiniState {
  if (st.bank[seat]) return st;
  const c = ctx.chips?.[seat] ?? { n: START_CHIPS, debt: 0 };
  return {
    ...st,
    bank: { ...st.bank, [seat]: { n: c.n, debt: c.debt ?? 0 } },
    startNet: { ...st.startNet, [seat]: st.startNet[seat] ?? c.n - (c.debt ?? 0) },
  };
}

const players = (ctx: Ctx) => ctx.seats.filter((x) => x.role === 'player' && !isSittingOut(x));
const humansOf = (seats: SeatInfo[]) => seats.filter((x) => !x.isNpc).map((x) => x.id);

/** 이번에 할 수 있는 게임 */
export function allowedKinds(s: MiniSettings, humans: number): MiniKind[] {
  const base: MiniKind[] = isSeries(s.pick) ? KINDS.filter((k) => (k !== 'shake' || s.shake === 'on') && (s.pick === 'series' || groupOf(k) === s.pick)) : [s.pick as MiniKind];
  return base
    .filter((k) => !HUMAN_ONLY.includes(k) || humans >= 2)
    .filter((k) => s.solo !== 'on' || SOLO_KINDS.includes(k));
}

function markProxy(st: MiniState, seat: string, now: number): MiniState {
  if (st.proxy[seat]) return st;
  return { ...st, proxy: { ...st.proxy, [seat]: true }, log: pushLog(st.log, { at: now, kind: 'proxy', seats: [seat] }) };
}

// ── 판 시작 ──
function startRound(st0: MiniState, ctx: Ctx): MiniState {
  let st = st0;
  if (st.round >= st.s.rounds) return finish(st, ctx.now);
  const seats = players(ctx);
  const humans = humansOf(seats);
  const allowed = allowedKinds(st.s, humans.length);
  if (seats.length < 2 || allowed.length === 0) return { ...st, phase: 'wait', phaseAt: ctx.now, participants: seats.map((x) => x.id) };
  // 섞기: 바로 앞 게임은 피해서 무작위로
  const prev = st.kinds[st.kinds.length - 1];
  const pool = allowed.length > 1 ? allowed.filter((k) => k !== prev) : allowed;
  const r = rngInt(st.rng, 0, pool.length - 1);
  const kind = pool[r.value];
  const participants = HUMAN_ONLY.includes(kind) ? humans : seats.map((x) => x.id);
  for (const seat of seats.map((x) => x.id)) st = ensureBank(st, ctx, seat);
  const total = { ...st.total };
  for (const seat of seats.map((x) => x.id)) total[seat] = total[seat] ?? 0;
  const round = st.round + 1;
  // 판이 여러 가지인 게임은 소개 전에 판을 정한다: 요즘 나온 판은 쉰다. 시드에 판 번호가 들어 있다 (소개하는 동안 시드는 안 보인다)
  let rng = r.state; let bd = 0; let seed = 0;
  if (hasBoards(kind)) { const b = pickFresh(boardCount(kind), seenOf(st, ctx, `b:${kind}`), rng); const q = rngInt(b.state, 10, 2 ** 31 - 40); bd = b.value; seed = seedFor(kind, q.value, bd); rng = q.state; st = noteUsed(st, `b:${kind}`, [bd]); }
  // 돌발 규칙: 심판이 하나를 뽑아 모두에게 똑같이. 요즘 나온 것은 쉰다
  const p = picker(rng); const tired = seenOf(st, ctx, 'twist').slice(-TWIST_REST).map((i) => TWIST_IDS[i] ?? '');
  const tw = st.s.twist === 'off' ? '' : drawTwist(kind, st.s.level, participants.length, round, st.s.rounds, st.tws, tired, p, bd);
  if (tw) st = noteUsed(st, 'twist', [TWIST_IDS.indexOf(tw)]);
  rng = st.s.twist === 'off' ? rng : p.state();
  // 줄다리기는 편을 소개 전에 나눠서 보여 준다. 다른 게임 동안은 지난 편만 기억한다 (다음에는 다르게 나누게)
  let tug = startTug(st.tug.sides); if (kind === 'tug') { const q = picker(rng); tug = startTug(drawSides(seats.map((x) => ({ id: x.id, npc: x.isNpc, level: x.npcLevel ?? 'normal', total: total[x.id] })), st.tug.sides, q)); rng = q.state(); }
  const span = spanOf(kind, st.s); const hp = span.life && isCourse(kind) ? Object.fromEntries(participants.map((x) => [x, heartsOf(st.s.level)])) : {};
  return {
    ...st, rng, bd, round, kind, tw, span, hp, lasted: {}, tws: [...st.tws, tw || '-'], kinds: [...st.kinds, kind], phase: 'intro', phaseAt: ctx.now, deadline: 0,
    participants, res: {}, proxy: {}, goAt: 0, endAt: 0, seed, presses: [], holder: '', quiz: EMPTY_QUIZ, passes: 0,
    explodeAt: 0, loser: '', topic: '', word: '', words: [], judge: {}, judgeEnd: 0, question: '', optA: '', optB: '', custom: false, votes: {}, voted: {}, tally: {}, npcDue: {}, bt: EMPTY_BATTLE, bots: {}, zoos: {}, tg: EMPTY_TG, bell: EMPTY_BELL, bellX: EMPTY_BELLX, pic: EMPTY_PIC, picX: EMPTY_PICX, tug, tugX: EMPTY_TUGX,
    rank: {}, pts: {}, total,
    log: pushLog(st.log, { at: ctx.now, kind: 'mround', n: round }),
  };
}

/** 핀볼의 판 · 종이비행기의 대장은 씨앗을 셋으로 나눈 나머지다. 한 게임에서 또 나오면 지난번 다음 것이 되게 씨앗을 조금 민다 */
export function nextSeed(st: MiniState, seed: number): { seed: number; trio: Record<string, number> } {
  if (st.kind !== 'sky' && st.kind !== 'pinball') return { seed, trio: st.trio };
  const was = st.trio[st.kind]; const now = was === undefined ? seed : seed + ((was + 1 - (seed % 3) + 3) % 3); return { seed: now, trio: { ...st.trio, [st.kind]: now % 3 } };
}

/** 방에서 요즘 나온 것 + 이번 게임에서 나온 것 (fresh.ts) */
const seenOf = (st: MiniState, ctx: Ctx, key: string) => addSeen(ctx.seen?.[key], st.used[key] ?? []);
const noteUsed = (st: MiniState, key: string, more: number[]): MiniState => ({ ...st, used: { ...st.used, [key]: addSeen(st.used[key], more) } });

/** 소개가 끝나면 게임마다 시작 */
function startGo(st0: MiniState, ctx: Ctx): MiniState {
  const now = ctx.now;
  let st: MiniState = { ...st0, phase: 'go', phaseAt: now, goAt: now };
  let rng = st.rng;
  const npcDue: Record<string, number> = {};
  const res: Record<string, number> = {};
  const autoSeats = st.participants.filter((x) => autoOf(ctx, x).auto);
  for (const x of autoSeats) if (!autoOf(ctx, x).npc) st = markProxy(st, x, now);
  if (isCourse(st.kind)) {
    // 같은 시드 코스: 모두 같은 문제를 각자 폰에서 하고 결과 숫자만 낸다
    const kind = st.kind;
    const lv = st.s.level;
    // 홀이나 벽돌 판이 여럿인 게임은 요즘 나온 것이 가장 덜 든 시드를 고른다
    const takes = kind === 'golf' ? (x: number) => golfPicks(x, lv) : kind === 'bricks' ? bricksPicks : null;
    const key = kind === 'golf' ? `golf:${lv}` : kind;
    const draw = () => { const r = rngInt(rng, 1, 2 ** 31 - 4); rng = r.state; return r.value; };
    const { seed, trio } = hasBoards(kind) ? st : nextSeed(st, takes ? freshSeed(seenOf(st, ctx, key), draw, takes) : draw());
    if (takes) st = noteUsed(st, key, takes(seed));
    for (const x of autoSeats) {
      const r = npcCourse(kind, autoOf(ctx, x).level, rng, seed, lv, st.tw, st.span);
      rng = r.rng;
      npcDue[x] = now + r.at;
      res[`~${x}`] = r.v; // 숨겨 둔 NPC 결과 (publicView 에서 뺀다)
    }
    const endAt = now + courseMs(kind, seed, lv, st.tw, st.span);
    return { ...st, rng, seed, trio, endAt, deadline: endAt + GRACE_MS, npcDue, res };
  }
  if (isBattle(st.kind)) return startBattle({ ...st, rng }, st.kind, ctx);
  if (st.kind === 'tangram') return openTan({ ...st, rng, seed: picker(rng).int(1, 2 ** 31 - 2), tg: EMPTY_TG, endAt: now + TG_MAX_MS(st.s.level) }, ctx, 0);
  if (st.kind === 'tug') return { ...st, rng, endAt: now + tugMaxMs(st.s.level) };
  if (st.kind === 'bell') return dealCards({ ...st, rng, ...asBell(bellStart(st.participants, st.s.level, goalOf(st.tw))), endAt: now + bellMs(st.span.ms), deadline: now + bellMs(st.span.ms) }, ctx);
  if (st.kind === 'draw') {
    const p = picker(rng); const real = st.participants.filter((x) => !autoOf(ctx, x).auto); const order = orderOf(real, st.participants.filter((x) => !real.includes(x)), p);
    return openPic({ ...st, rng: p.state(), pic: { ...EMPTY_PIC, order, score: Object.fromEntries(st.participants.map((x) => [x, 0])) }, picX: EMPTY_PICX }, ctx);
  }
  switch (st.kind) {
    case 'nunchi': {
      for (const x of autoSeats) {
        const r = npcNunchiDelay(autoOf(ctx, x).level, rng);
        rng = r.rng;
        npcDue[x] = now + r.ms * (st.tw === 'wide' ? 1.5 : 1);
      }
      return { ...st, rng, deadline: now + NUNCHI_MS, npcDue };
    }
    case 'bomb': {
      const h = rngInt(rng, 0, st.participants.length - 1);
      const t = rngInt(h.state, BOMB_MIN_MS, BOMB_MAX_MS);
      const q = makeBombQuiz(t.state, st.s.level, st.bd);
      return scheduleBomb({ ...st, rng: q.rng, holder: st.participants[h.value], quiz: q.quiz, explodeAt: now + t.value, deadline: 0 }, ctx);
    }
    case 'wordbomb': {
      // 사람만: 주제에 맞는 낱말을 쓰면 나머지 가족이 3초 안에 👍 👎 로 심사한다
      const h = rngInt(rng, 0, st.participants.length - 1);
      const t = rngInt(h.state, WORD_MIN_MS, WORD_MAX_MS);
      const k = pickFresh(WORD_TOPICS.length, seenOf(st, ctx, 'topic'), t.state); st = noteUsed(st, 'topic', [k.value]);
      return { ...st, rng: k.state, holder: st.participants[h.value], topic: WORD_TOPICS[k.value], explodeAt: now + t.value, deadline: 0, npcDue: {} };
    }
    case 'vote': {
      const q = pickFresh(VOTE_QUESTIONS.length, seenOf(st, ctx, 'vote'), rng); st = noteUsed(st, 'vote', [q.value]);
      return { ...st, rng: q.state, phase: 'ask', question: VOTE_QUESTIONS[q.value], deadline: now + ASK_MS };
    }
    case 'balance': {
      const q = pickFresh(BALANCE_QUESTIONS.length, seenOf(st, ctx, 'balance'), rng); st = noteUsed(st, 'balance', [q.value]);
      const [a, b] = BALANCE_QUESTIONS[q.value];
      return { ...st, rng: q.state, question: '둘 중 하나만 고른다면?', optA: a, optB: b, deadline: now + PICK_MS };
    }
    default:
      return st;
  }
}

// ── 배틀 (engine/mini/battle.ts) ──
/** 💔 돌발 규칙 「하트는 딱 하나」 */
const oneHeart = (bt: Battle, tw: string): Battle => (tw === 'heart' ? { ...bt, hp: Object.fromEntries(Object.keys(bt.hp).map((x) => [x, 1])) } : bt);
function startBattle(st: MiniState, kind: BattleKind, ctx: Ctx): MiniState {
  const p = picker(st.rng); const P = st.participants; const lv = st.s.level;
  if (kind === 'war') {
    const seed = p.int(1, 2 ** 31 - 2); const npcDue: Record<string, number> = {};
    for (const x of P) if (autoOf(ctx, x).auto) { const n = autoOf(ctx, x).level; npcDue[x] = ctx.now + Math.round(warNpcOut(n, lv, p) * (st.tw === 'heart' ? 0.5 : skillOf(st.tw, 'war'))); npcDue[`t:${x}`] = ctx.now + 4_000 + warNpcThrow(n, false, p); }
    return { ...st, seed, bt: oneHeart(warStart(P, lv), st.tw), npcDue, endAt: ctx.now + WAR_MS, deadline: ctx.now + WAR_MS + GRACE_MS, rng: p.state() };
  }
  if (kind === 'duel') {
    const seed = p.int(1, 2 ** 31 - 2); const npcDue: Record<string, number> = {}; const bots: Record<string, ParcelRun> = {};
    for (const x of P) if (autoOf(ctx, x).auto) { bots[x] = startParcel(lv); npcDue[x] = ctx.now + botMs(autoOf(ctx, x).level, p); }
    return { ...st, seed, bt: duelStart(P, lv), bots, npcDue, endAt: ctx.now + DUEL_MS, deadline: ctx.now + DUEL_MS + GRACE_MS, rng: p.state() };
  }
  if (kind === 'zoo') {
    const seed = p.int(1, 2 ** 31 - 2); const npcDue: Record<string, number> = {}; const zoos: Record<string, ZooRun> = {};
    for (const x of P) if (autoOf(ctx, x).auto) { zoos[x] = startZoo(seed, lv, zooSc(st)); npcDue[x] = ctx.now + zooThink(autoOf(ctx, x).level, p); }
    return { ...st, seed, bt: zooStart(P, lv, zooSc(st)), zoos, npcDue, endAt: ctx.now + zooMs(zooSc(st), st.span.ms), deadline: ctx.now + zooMs(zooSc(st), st.span.ms) + GRACE_MS, rng: p.state() };
  }
  if (isScored(kind)) {
    const { seed, trio } = nextSeed(st, p.int(1, 2 ** 31 - 4)); const npcDue: Record<string, number> = {}; for (const x of P) if (autoOf(ctx, x).auto) { npcDue[x] = ctx.now + p.int(1_500, 3_500); npcDue[`s:${x}`] = ctx.now + SCORED[kind].send(autoOf(ctx, x).level, p); if (st.span.life) npcDue[`o:${x}`] = ctx.now + npcLasts(SCORED[kind].lasts, autoOf(ctx, x).level, st.s.level, st.span.ms, p); }
    return { ...st, seed, trio, bt: pinStart(P, st.span.life ? heartsOf(st.s.level) : 1), npcDue, endAt: ctx.now + scoredMs(st), deadline: ctx.now + scoredMs(st) + GRACE_MS, rng: p.state() };
  }
  const bt = kind === 'ice' ? iceStart(P, lv, p, st.bd, st.tw) : kind === 'siege' ? siegeStart(P, lv, p, st.tw) : kind === 'flick' ? flickStart(P, lv, p, st.bd) : snowStart(P, lv, st.tw);
  return openTurn({ ...st, bt: oneHeart(bt, st.tw), rng: p.state() }, ctx);
}
/** 몰래 고르는 시간을 연다. NPC 와 자리 비운 사람은 조금 있다가 고른다 */
function openTurn(st0: MiniState, ctx: Ctx): MiniState {
  const p = picker(st0.rng); const npcDue: Record<string, number> = {}; let st = st0; const slow = st.kind === 'siege' || st.kind === 'flick';
  for (const x of st.participants) { const a = autoOf(ctx, x); if (!a.auto || (calm(st) && isOut(st.bt, x))) continue; npcDue[x] = ctx.now + (slow ? p.int(2_200, 5_600) : p.int(1_200, 3_600)); if (!a.npc) st = markProxy(st, x, ctx.now); }
  return { ...st, rng: p.state(), votes: {}, voted: {}, npcDue, phaseAt: ctx.now, deadline: ctx.now + pickMs(st.s.level, st.kind as TurnKind) };
}
function tickTurn(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const P = st0.participants; let st = st0; const kind = st.kind as TurnKind; const lv = st.s.level;
  if (st.bt.step === 'show') {
    if (now < st.deadline) return null;
    if (battleOver(kind, st.bt, P)) return endRound(st, now);
    const p = picker(st.rng); const bt = kind === 'ice' ? iceTurn(st.bt, lv, p, st.tw) : kind === 'siege' ? siegeTurn(st.bt, P, lv, p, st.tw) : kind === 'flick' ? flickTurn(st.bt, lv, st.tw) : snowTurn(st.bt, P, st.tw);
    return openTurn({ ...st, bt, rng: p.state() }, ctx);
  }
  for (const [x, t] of Object.entries(st.npcDue)) {
    if (t > now || st.votes[x] !== undefined) continue;
    const p = picker(st.rng); const n = autoOf(ctx, x).level; const v = kind === 'ice' ? iceNpc(st.bt, x, n, lv, p) : kind === 'siege' ? siegeNpc(st.bt, P, x, n, p) : kind === 'flick' ? flickNpc(st.bt, P, x, n, p) : snowNpc(st.bt, P, x, n, p);
    st = { ...st, rng: p.state(), votes: { ...st.votes, [x]: v }, voted: { ...st.voted, [x]: true } };
  }
  // 막 자리를 비운 사람도 대신 골라 준다
  for (const x of P) if (st.npcDue[x] === undefined && st.votes[x] === undefined && autoOf(ctx, x).auto && !(calm(st) && isOut(st.bt, x))) st = markProxy({ ...st, npcDue: { ...st.npcDue, [x]: now + 800 } }, x, now);
  // 산 사람이 모두 고르면 바로 펼친다 (탈락한 사람은 기다리지 않는다)
  if (alive(st.bt, P).every((x) => st.voted[x]) || now >= st.deadline) {
    const p = picker(st.rng); const bt = kind === 'ice' ? iceShow(st.bt, P, st.votes, lv, p) : kind === 'siege' ? siegeShow(st.bt, P, st.votes, lv, p) : kind === 'flick' ? flickShow(st.bt, P, st.votes, p) : snowShow(st.bt, P, st.votes);
    return { ...st, bt, rng: p.state(), votes: {}, voted: {}, npcDue: {}, phaseAt: now, deadline: now + showMs(kind, bt) };
  }
  return st === st0 ? null : st;
}
function tickWar(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const P = st0.participants; let st = st0;
  for (const x of P) {
    const a = autoOf(ctx, x); if (!a.auto) continue;
    const p = picker(st.rng); const due = { ...st.npcDue };
    if (due[x] === undefined) { // 막 자리를 비운 사람: 조금 버티다 떨어진다
      due[x] = now + p.int(6_000, 12_000); due[`t:${x}`] = now + 60_000; st = markProxy({ ...st, npcDue: due, rng: p.state() }, x, now); continue;
    }
    if (!isOut(st.bt, x)) {
      const full = st.bt.hp[x] ?? 0; const span = Math.max(1, due[x] - st.goAt); const hp0 = Math.max(full, 1);
      if (due[x] <= now) { st = { ...st, bt: { ...st.bt, hp: { ...st.bt.hp, [x]: 0 }, out: { ...st.bt.out, [x]: Math.max(1, Math.round(due[x] - st.goAt)) } }, npcDue: { ...due, [`t:${x}`]: now + warNpcThrow(a.level, true, p) }, rng: p.state() }; continue; }
      // 떨어질 때가 가까울수록 하트가 준다
      const want = Math.max(1, Math.ceil((1 - (now - st.goAt) / span) * 3)); if (want < hp0) st = { ...st, bt: { ...st.bt, hp: { ...st.bt.hp, [x]: want } } };
    }
    if (!calm(st) && (st.npcDue[`t:${x}`] ?? Infinity) <= now) {
      const ghost = isOut(st.bt, x); const foes = alive(st.bt, P).filter((y) => y !== x);
      const next = foes.length ? throwRock(st, x, p.of(foes), now, p.state()) : st;
      const q = picker(p.state() + 1); st = { ...(typeof next === 'string' ? st : next), npcDue: { ...(typeof next === 'string' ? st : next).npcDue, [`t:${x}`]: now + warNpcThrow(a.level, ghost, q) }, rng: q.state() };
    }
  }
  if (battleOver('war', st.bt, P) || now >= st.deadline) return endRound(st, now);
  return st === st0 ? null : st;
}
const CALM_ERR = '상대 방해를 꺼 둔 판이에요';
/** 운석을 하나 던진다. 받는 쪽이 NPC 면 버티는 시간이 준다 */
function throwRock(st: MiniState, seat: string, to: string, now: number, rng: number): MiniState | string {
  if (calm(st)) return CALM_ERR;
  const p = picker(rng); const bt = warThrow(st.bt, st.participants, seat, to, now, p);
  if (typeof bt === 'string') return bt;
  const s = bt.shots[bt.shots.length - 1]; const due = st.npcDue[s.to];
  return { ...st, bt, rng: p.state(), npcDue: due === undefined ? st.npcDue : { ...st.npcDue, [s.to]: Math.max(now + 700, due - warNpcHurt(s)) } };
}

// ── 📦 택배 블록 대결 ── 사람은 각자 폰에서 쌓고, 심판은 누가 누구에게 보냈는지와 NPC 의 판만 맡는다
/** 산 사람이 보낸 반품은 아무에게나 간다 (한 사람만 괴롭히지 않게) */
function shipTo(bt: Battle, P: string[], seat: string, n: number, at: number, p: Pick): Battle {
  const foes = alive(bt, P).filter((x) => x !== seat); return n > 0 && foes.length ? addBox(bt, P, { by: seat, to: p.of(foes), at, n }) : bt;
}
/** 문을 닫은 사람이 고른 사람에게: 반품 한 줄 또는 응원(반품 한 줄 막아 주기). 동물 톡톡 대결은 밤송이 둘 */
function closedThrow(st: MiniState, seat: string, to: string, help: boolean, now: number): MiniState | string {
  const { bt } = st; const P = st.participants; const at = now - st.goAt; if (calm(st)) return CALM_ERR;
  if (!isOut(bt, seat)) return st.kind === 'zoo' ? '숲을 떠난 사람만 골라서 보내요' : '문을 닫은 사람만 골라서 보내요';
  if (!alive(bt, P).includes(to)) return '아직 남은 사람에게 보내요';
  if (at < (st.npcDue[`g:${seat}`] ?? 0) - st.goAt) return '조금 쉬었다가 보내요';
  return { ...st, bt: addBox(bt, P, { by: seat, to, at, n: help ? -1 : st.kind === 'zoo' ? 2 : 1 }), npcDue: { ...st.npcDue, [`g:${seat}`]: now + closedRest(bt, P) - 600 } };
}
function tickDuel(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const P = st0.participants; const lv = st0.s.level; let st = st0;
  if (st.bt.step === 'show') return now >= st.deadline ? endRound({ ...st, bots: {} }, now) : null;
  const over = () => alive(st.bt, P).length <= 1 || now >= st.endAt;
  // 한 사람만 남아도 바로 끝내지 않는다: 거의 같이 닫은 사람의 소식이 오는 중일 수 있다 (순위는 버틴 시간으로)
  const close = (): MiniState => ({ ...st, bt: { ...st.bt, step: 'show' }, deadline: now + DUEL_LAST_MS, npcDue: {} });
  if (over()) return close();
  if (now < (st.npcDue['~'] ?? 0)) return null;
  const p = picker(st.rng); const at = now - st.goAt; const bots = { ...st.bots }; const due: Record<string, number> = { ...st.npcDue }; let bt = st.bt; let changed = false;
  for (const x of P) {
    const a = autoOf(ctx, x);
    if (!a.auto) { if (bots[x]) { delete bots[x]; delete due[x]; changed = true; } continue; }
    changed = true;
    if (isOut(bt, x)) { // 문을 닫은 NPC: 가끔 하나씩 보낸다. 넷에 하나는 응원
      delete bots[x]; const next = due[`g:${x}`] ?? now + closedRest(bt, P); due[`g:${x}`] = next;
      if (next <= now && !calm(st)) { const foes = alive(bt, P); if (foes.length > 1) bt = addBox(bt, P, { by: x, to: p.of(foes), at, n: p.chance(0.25) ? -1 : 1 }); due[`g:${x}`] = now + Math.round(closedRest(bt, P) * p.num(1.1, 1.9)); }
      continue;
    }
    let run = bots[x];
    if (!run) { // 막 자리를 비운 사람: 보이던 높이 그대로 대리가 이어서 쌓는다
      run = { ...rebuild(startParcel(lv), bt.sky[x], st.seed), t: at, hp: bt.hp[x] ?? 1, got: bt.nbox, rush: 0 };
      while (at >= rushAt(run.rush)) run.rush++;
      // 사람이 놓은 상자 수는 모르니 지난 시간만큼 놓았다고 친다
      run.i = Math.round(at / 2_250); due[x] = now + 1_500; st = markProxy(st, x, now);
    } else run = { ...run, q: [...run.q] };
    for (const b of boxesOf(P, bt.box)) if (b.id >= run.got && b.to === x) receive(run, { n: b.n, at: b.at, id: b.id });
    run.got = bt.nbox;
    let when = due[x] ?? now;
    // 심판 폰이 잠깐 멈췄다 와도 몰아서 놓지 않는다
    if (now - when > 5_000) when = now;
    while (when <= now && run.out === null) {
      for (const e of botPlace(run, st.seed, lv, a.level, when - st.goAt, p)) {
        if (e.type === 'ship' && !calm(st)) bt = shipTo(bt, P, x, e.send, at, p);
        else if (e.type === 'tidy') when += TIDY_MS;
      }
      when += Math.round(botMs(a.level, p) / skillOf(st0.tw, 'duel'));
    }
    due[x] = when; bots[x] = run;
    bt = { ...bt, sky: { ...bt.sky, [x]: skyOf(run.grid) }, hp: { ...bt.hp, [x]: run.hp }, ...(run.out !== null ? { out: { ...bt.out, [x]: run.out } } : {}) };
  }
  if (!changed) return null;
  st = { ...st, bt, bots, npcDue: { ...due, '~': now + DUEL_BEAT_MS }, rng: p.state() };
  return over() ? close() : st;
}

// ── 🌕 달나라 핀볼 · 🐸 방울방울 개구리 ── 사람은 각자 폰에서 하고 점수만 보낸다. 심판은 누구에게 방해가 가나와 NPC 의 점수만 맡는다
type Scored = 'pinball' | 'bubble';
const SCORED: Record<Scored, { ms: number; step: number; gain: typeof pbNpcGain; send: typeof pbNpcSend; /** 목숨제: 보통 NPC 가 하트를 다 쓰는 때 (초) */ lasts: number }> = {
  pinball: { lasts: 72, ms: PB_MS, step: PB_NPC_MS, gain: pbNpcGain, send: pbNpcSend },
  bubble: { lasts: 120, ms: BU_MS, step: BU_NPC_MS, gain: buNpcGain, send: buNpcSend },
};
const isScored = (k: MiniKind | ''): k is Scored => k === 'pinball' || k === 'bubble';
/** 이번 판의 길이 */
const scoredMs = (st: MiniState) => st.span.ms || SCORED[st.kind as Scored].ms;
/** 심판이 NPC 를 움직이는 박자: 긴 판은 천천히 (저장소에 덜 쓴다) */
const beatMs = (st: MiniState) => (st.span.ms > 90_000 ? DUEL_BEAT_MS * 1.6 : DUEL_BEAT_MS);

// ── ❤️ 목숨제: 언제 끝나나 ──
/**
 * 사람이 모두 끝났으면 'end' (NPC 만 남기고 기다리지 않는다). 사람이 하나만 남았으면 60초 뒤에 끝나게 당긴다.
 * 자리를 비운 사람은 기다리지 않는다. 폰 하나 모드는 한 명씩 하니 상관없다.
 */
function lifeCall(st: MiniState, ctx: Ctx, done: (x: string) => boolean): MiniState | 'end' {
  if (!st.span.life || st.s.solo === 'on') return st;
  const real = st.participants.filter((x) => !autoOf(ctx, x).auto); const left = real.filter((x) => !done(x)); if (!left.length) return 'end';
  const end = ctx.now + LAST_ONE_MS; return left.length === 1 && real.length > 1 && st.endAt > end ? { ...st, endAt: end, deadline: end + GRACE_MS } : st;
}
function tickPin(st0: MiniState, ctx: Ctx): MiniState | null {
  const G = SCORED[st0.kind as Scored];
  const now = ctx.now; const P = st0.participants; let st = st0;
  if (st.bt.step === 'show') return now >= st.deadline ? endRound(st, now) : null;
  const call = lifeCall(st, ctx, (x) => isOut(st.bt, x));
  if (now >= st.endAt || call === 'end') return { ...st, bt: { ...st.bt, step: 'show' }, deadline: now + SCORE_LAST_MS, npcDue: {} };
  const hurry = call !== st; st = call;
  if (now < (st.npcDue['~'] ?? 0)) return hurry ? st : null;
  const p = picker(st.rng); const at = now - st.goAt; const full = heartsOf(st.s.level); const ms = scoredMs(st); const due: Record<string, number> = { ...st.npcDue }; let bt = st.bt; let changed = false;
  for (const x of P) {
    const a = autoOf(ctx, x); if (!a.auto) { if (due[x] !== undefined) { delete due[x]; delete due[`s:${x}`]; delete due[`o:${x}`]; changed = true; } continue; }
    if (isOut(bt, x)) continue; changed = true; if (due[x] === undefined) { due[x] = now + 1_500; due[`s:${x}`] = now + G.send(a.level, p); if (st.span.life) due[`o:${x}`] = now + p.int(15_000, 35_000) * Math.max(1, bt.hp[x] ?? 1); st = markProxy(st, x, now); }
    let score = bt.score[x] ?? 0; let when = now - due[x] > 5_000 ? now : due[x]; const jam = boxesOf(P, bt.box).some((b) => b.to === x && at - b.at < JAM_MS);
    while (when <= now) { score += Math.round((G.gain(st.s.level, a.level, when - st.goAt, jam ? 1 : 0, p, st.seed, ms) * skillOf(st.tw, st.kind)) / 10) * 10; when += Math.round(G.step * p.num(0.7, 1.3)); } due[x] = when; bt = { ...bt, score: { ...bt.score, [x]: Math.min(PB_SCORE_MAX, score) } };
    const o = due[`o:${x}`]; if (st.span.life && o !== undefined) { // 끝날 때가 가까울수록 하트가 준다
      if (now >= o) { bt = { ...bt, hp: { ...bt.hp, [x]: 0 }, out: { ...bt.out, [x]: Math.max(1, Math.round(o - st.goAt)) } }; delete due[x]; delete due[`s:${x}`]; delete due[`o:${x}`]; continue; }
      const want = Math.max(1, Math.min(bt.hp[x] ?? 1, Math.ceil((1 - at / Math.max(1, o - st.goAt)) * full))); if (want !== bt.hp[x]) bt = { ...bt, hp: { ...bt.hp, [x]: want } };
    }
    if (now >= due[`s:${x}`]) { due[`s:${x}`] = now + G.send(a.level, p); if (!calm(st) && at < ms - JAM_LAST_MS) bt = shipTo(bt, P, x, p.int(1, 3), at, p); }
  }
  return changed ? { ...st, bt, npcDue: { ...due, '~': now + beatMs(st) }, rng: p.state() } : hurry ? st : null;
}

// ── 🐾 동물 톡톡 대결 ── 택배와 같은 길: 사람은 각자 폰에서 하고, 심판은 누가 누구에게 보냈는지와 NPC 의 판만 맡는다
function tickZoo(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const P = st0.participants; const lv = st0.s.level; let st = st0;
  if (st.bt.step === 'show') return now >= st.deadline ? endRound({ ...st, zoos: {} }, now) : null;
  const sc = zooSc(st0); const over = () => (!sc && alive(st.bt, P).length <= 1) || now >= st.endAt;
  const close = (): MiniState => ({ ...st, bt: { ...st.bt, step: 'show' }, deadline: now + (sc ? SCORE_LAST_MS : DUEL_LAST_MS), npcDue: {} });
  if (over()) return close();
  if (now < (st.npcDue['~'] ?? 0)) return null;
  const p = picker(st.rng); const at = now - st.goAt; const zoos = { ...st.zoos }; const due: Record<string, number> = { ...st.npcDue }; let bt = st.bt; let changed = false;
  for (const x of P) {
    const a = autoOf(ctx, x);
    if (!a.auto) { if (zoos[x]) { delete zoos[x]; delete due[x]; changed = true; } continue; }
    changed = true;
    if (isOut(bt, x)) { // 숲을 떠난 NPC: 가끔 밤송이를 던진다. 넷에 하나는 응원
      delete zoos[x]; const next = due[`g:${x}`] ?? now + closedRest(bt, P); due[`g:${x}`] = next;
      if (next <= now && !calm(st)) { const foes = alive(bt, P); if (foes.length > 1) bt = addBox(bt, P, { by: x, to: p.of(foes), at, n: p.chance(0.25) ? -1 : 2 }); due[`g:${x}`] = now + Math.round(closedRest(bt, P) * p.num(1.1, 1.9)); }
      continue;
    }
    let run = zoos[x];
    if (!run) { // 막 자리를 비운 사람: 보이던 밤송이 수 그대로 대리가 이어 한다
      run = { ...rebuildZoo(startZoo(st.seed, lv, sc), bt.load[x], st.seed, lv, at), hp: bt.hp[x] ?? 1, got: bt.nbox, score: bt.score[x] ?? 0 }; due[x] = now + 1_500; st = markProxy(st, x, now);
    } else run = { ...run, used: [...run.used], q: [...run.q] };
    for (const b of boxesOf(P, bt.box)) if (b.id >= run.got && b.to === x) catchBurrs(run, { n: b.n, at: b.at, id: b.id });
    run.got = bt.nbox;
    let when = due[x] ?? now;
    if (now - when > 5_000) when = now; // 심판 폰이 잠깐 멈췄다 와도 몰아서 하지 않는다
    while (when <= now && run.out === null) {
      const t = when - st.goAt; stepZoo(run, st.seed, lv, t); if (run.out !== null) break;
      const to = t >= run.free ? zooPick(run, lv, a.level, p) : null; const m = to && playZoo(run, st.seed, lv, to[0], to[1], t);
      if (m && !calm(st)) bt = shipTo(bt, P, x, m.send, at, p);
      when = Math.max(when, st.goAt + run.free) + Math.round(zooThink(a.level, p) / skillOf(st0.tw, 'zoo'));
    }
    stepZoo(run, st.seed, lv, at);
    due[x] = when; zoos[x] = run;
    bt = { ...bt, load: { ...bt.load, [x]: burrsIn(run.cells) }, ...(sc ? { score: { ...bt.score, [x]: run.score } } : {}), hp: { ...bt.hp, [x]: run.hp }, ...(run.out !== null ? { out: { ...bt.out, [x]: run.out } } : {}) };
  }
  if (!changed) return null;
  st = { ...st, bt, zoos, npcDue: { ...due, '~': now + beatMs(st) }, rng: p.state() };
  return over() ? close() : st;
}

// ── 🧩 칠교 겨루기 (engine/mini/tangram.ts) ── 그림은 각자 폰에서 채우고, 「몇 조각 놓았다 · 다 채웠다」만 온다
function openTan(st: MiniState, ctx: Ctx, n: number): MiniState { const at = ctx.now + TG_READY_MS; return { ...st, tg: tgOpen(st.tg, n, st.participants, st.s.level, at), npcDue: {}, deadline: at }; }
/** 한 명이 끝내면 남은 사람에게 20초. 사람이 다 끝냈으면 NPC 는 오래 안 기다린다 */
function hurryTan(st: MiniState, ctx: Ctx): MiniState {
  const { tg } = st; const P = st.participants; const wait = P.filter((x) => tg.got[x] === undefined); if (!wait.length) return { ...st, tg: tgClose(tg, P, st.s.level), deadline: ctx.now + TG_SHOW_MS, npcDue: {} }; if (wait.length === P.length) return st;
  const people = P.some((x) => !autoOf(ctx, x).auto) && !wait.some((x) => !autoOf(ctx, x).auto); const end = Math.min(st.deadline, ctx.now + (people ? 5_000 : LAST_MS)); return end === st.deadline ? st : { ...st, deadline: end };
}
function tickTan(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const P = st0.participants; const lv = st0.s.level; let st = st0; const { tg } = st;
  if (tg.step === 'ready') { if (now < st.deadline) return null; const p = picker(st.rng); const npcDue: Record<string, number> = {}; for (const x of P) if (autoOf(ctx, x).auto) npcDue[x] = tg.at + Math.round(tgNpcMs(lv, tg.n, autoOf(ctx, x).level, p) / skillOf(st.tw, 'tangram')); return { ...st, tg: { ...tg, step: 'play' }, deadline: tg.at + tgMs(lv), npcDue, rng: p.state() }; }
  if (tg.step === 'show') return now < st.deadline ? null : tg.n + 1 >= TG_PICS ? endRound(st, now) : openTan(st, ctx, tg.n + 1);
  if (now >= st.deadline) return { ...st, tg: tgClose(tg, P, lv), deadline: now + TG_SHOW_MS, npcDue: {} };
  if (now < (st.npcDue['~'] ?? 0)) return null;
  const due = { ...st.npcDue }; const put = { ...tg.put }; const got = { ...tg.got }; const p = picker(st.rng); let news = false;
  for (const x of P) {
    const a = autoOf(ctx, x); if (!a.auto) { if (due[x] !== undefined) { delete due[x]; news = true; } continue; } if (got[x] !== undefined) continue;
    if (due[x] === undefined) { due[x] = now + Math.round(tgNpcMs(lv, tg.n, a.level, p) * Math.max(0.3, (SEVEN.length - (put[x] ?? 0)) / SEVEN.length)); st = markProxy(st, x, now); news = true; }
    if (now >= due[x]) { got[x] = due[x] - tg.at; put[x] = SEVEN.length; news = true; } else { const k = Math.max(put[x] ?? 0, tgNpcPut(lv, tg.n, now - tg.at, due[x] - tg.at)); if (k !== put[x]) { put[x] = k; news = true; } }
  }
  if (!news) return null; return hurryTan({ ...st, tg: { ...tg, put, got }, npcDue: { ...due, '~': now + DUEL_BEAT_MS }, rng: p.state() }, ctx);
}

// ── 🔔 열 만들기 종 (engine/mini/bell.ts) ──
const asBell = (r: { bell: Bell; x: BellX }) => ({ bell: r.bell, bellX: r.x });
/** 종이 울린 뒤: 모두 대답했거나 시간이 다 됐으면 판정한다. 아직이면 null */
function closeBell(st: MiniState, ctx: Ctx): MiniState | null {
  if (st.bell.step !== 'hold') return null; const wait = st.participants.filter((x) => !autoOf(ctx, x).auto && !st.bell.rang[x] && !st.bellX.seen[x]);
  if (wait.length && ctx.now < st.deadline) return null;
  // 종이 울리기 전에 치려던 NPC 도 같이 겨룬다 (심판은 0.5초마다 돌아서 조금 늦게 안다)
  let r = { bell: st.bell, x: st.bellX }; for (const [seat, v] of Object.entries(r.x.plan)) if (v.t <= r.bell.stop) { const n = npcHand(r.bell, r.x, v); if (n !== null) r = addRing(r.bell, r.x, { seat, n, t: v.t }, r.bell.stop) ?? r; }
  const j = judge(r.bell, r.x); return { ...st, ...asBell(j), deadline: ctx.now + (j.bell.last?.ok ? SHOW_OK_MS : SHOW_BAD_MS) };
}
/** 곧 뒤집힐 카드를 미리 보낸다 */
function dealCards(st0: MiniState, ctx: Ctx): MiniState {
  let st = st0; const t = ctx.now - st.goAt; if (st.bellX.nextAt - t > AHEAD_MS) return st;
  // 심판 폰이 잠깐 멈췄다 왔으면 밀린 카드를 몰아서 뒤집지 않는다
  if (st.bellX.nextAt < t + 300) st = { ...st, bellX: { ...st.bellX, nextAt: t + RESUME_MS } };
  const npcs = st.participants.flatMap((y): [string, NpcLevel][] => { const a = autoOf(ctx, y); return a.auto ? [[y, a.level]] : []; }); const p = picker(st.rng);
  while (st.bellX.nextAt - t <= AHEAD_MS) st = { ...st, ...asBell(deal(st.bell, st.bellX, st.s.level, npcs, t, p)) };
  return { ...st, rng: p.state() };
}
function tickBell(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; const t = now - st0.goAt; let st = st0;
  for (const x of st.participants) { const a = autoOf(ctx, x); if (a.auto && !a.npc) st = markProxy(st, x, now); }
  const same = () => (st === st0 ? null : st);
  if (st.bell.step === 'hold') return closeBell(st, ctx) ?? same();
  if (st.bell.step === 'show') { if (now < st.deadline) return same(); return st.bell.bells >= bellsFor(st.span.ms) || now >= st.endAt ? endRound(st, now) : dealCards({ ...st, ...asBell(resume(st.bell, st.bellX, t)), deadline: st.endAt }, ctx); }
  // NPC 의 손: 가장 먼저 치는 하나만. 나머지는 판정할 때 같이 본다
  for (const [seat, v] of Object.entries(st.bellX.plan).filter(([, v]) => v.t <= t).sort((a, b) => a[1].t - b[1].t)) {
    const n = npcHand(st.bell, st.bellX, v); const r = n === null ? null : addRing(st.bell, st.bellX, { seat, n, t: v.t }, t);
    const { [seat]: _v, ...plan } = st.bellX.plan; st = { ...st, bellX: { ...st.bellX, plan } }; if (!r) continue;
    st = { ...st, bell: r.bell, bellX: { ...r.x, plan }, deadline: now + HOLD_MS }; return closeBell(st, ctx) ?? st;
  }
  if (now >= st.endAt) return endRound(st, now);
  st = dealCards(st, ctx); return same();
}

// ── 🪢 줄다리기 (engine/mini/tug.ts) ──
function pullRope(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; let st = st0; const auto: Record<string, NpcLevel> = {}; if (now >= st.endAt) return endRound(st, now);
  for (const x of st.participants) { const a = autoOf(ctx, x); if (a.auto) auto[x] = a.level; if (a.auto && !a.npc) st = markProxy(st, x, now); }
  const p = picker(st.rng); const r = tickTug(st.tug, st.tugX, { t: now - st.goAt, P: st.participants, seed: st.seed, lv: st.s.level, bd: st.bd, tw: st.tw, auto, skill: skillOf(st.tw, 'tug') }, p);
  if (r?.done) return endRound(st, now); return r ? { ...st, tug: r.g, tugX: r.x, rng: p.state() } : st === st0 ? null : st;
}

// ── 🖍️ 그림 맞히기 (engine/mini/draw.ts) ──
/** 다음 사람이 낱말을 고른다. 다 그렸으면 판을 끝낸다 */
function openPic(st: MiniState, ctx: Ctx): MiniState {
  const turn = st.pic.turn + 1; if (turn > st.pic.order.length) return endRound({ ...st, holder: '' }, ctx.now);
  const who = st.pic.order[turn - 1]; const p = picker(st.rng); const auto = autoOf(ctx, who).auto; const people = st.participants.some((x) => x !== who && !autoOf(ctx, x).auto);
  const words = wordsFor(st.s.level, auto || !people, st.picX.used, p);
  return { ...st, rng: p.state(), holder: who, phaseAt: ctx.now, deadline: ctx.now + (auto ? 1_400 : CHOOSE_MS), pic: { ...st.pic, step: 'pick', turn, ink: [], auto: false, hint: '', got: {}, said: [], nsaid: 0, word: '', gain: {} }, picX: { ...EMPTY_PICX, used: st.picX.used, words } };
}
function startPic(st0: MiniState, i: number, ctx: Ctx): MiniState {
  let st = st0; const now = ctx.now; const p = picker(st.rng); const a = autoOf(ctx, st.holder); if (a.auto && !a.npc) st = markProxy(st, st.holder, now);
  // 고르다가 자리를 비웠으면 대신 그릴 수 있는 낱말로
  const words = a.auto && !st.picX.words.every(canDoodle) ? wordsFor(st.s.level, true, st.picX.used, p) : st.picX.words; const word = words[i] ?? words[0] ?? '사과'; const ms = drawMs(st.s.level, st.pic.order.length); const say: Record<string, number> = {};
  for (const x of st.participants) { const b = autoOf(ctx, x); if (x !== st.holder && b.auto) { say[x] = now + npcSayMs(b.level, true, p); if (!b.npc) st = markProxy(st, x, now); } }
  return { ...st, phaseAt: now, deadline: now + ms, pic: { ...st.pic, step: 'draw', auto: a.auto, hint: hintOf(word, st.s.level, 0) }, picX: { ...st.picX, words: [], word, used: [...st.picX.used, readWord(word).name], plan: a.auto ? npcPlan(word, p) : [], from: now, inkAt: now, say }, rng: p.state() };
}
function showPic(st: MiniState, now: number): MiniState {
  const G = st.participants.filter((x) => x !== st.holder); const gain = gains(st.pic.got, G, st.holder, drawMs(st.s.level, st.pic.order.length)); const score = { ...st.pic.score }; for (const [x, v] of Object.entries(gain)) score[x] = (score[x] ?? 0) + v;
  return { ...st, phaseAt: now, deadline: now + REVEAL_MS, pic: { ...st.pic, step: 'show', word: readWord(st.picX.word).name, gain, score }, picX: { ...st.picX, plan: [], say: {}, near: {}, wrap: 0 } };
}
/** 끝낼 때가 됐나: 모두 맞혔거나, 시간이 다 됐거나, 사람은 다 맞히고 NPC 만 남아 조금 기다렸거나 */
function settlePic(st: MiniState, ctx: Ctx): MiniState {
  const G = st.participants.filter((x) => x !== st.holder); const people = G.filter((x) => !autoOf(ctx, x).auto); const got = (x: string) => st.pic.got[x] !== undefined;
  if (G.every(got) || ctx.now >= st.deadline || (st.picX.wrap > 0 && ctx.now >= st.picX.wrap)) return showPic(st, ctx.now);
  return people.length && people.every(got) && !st.picX.wrap ? { ...st, picX: { ...st.picX, wrap: ctx.now + WRAP_MS } } : st;
}
function tickPic(st0: MiniState, ctx: Ctx): MiniState | null {
  const now = ctx.now; let st = st0; const { step } = st.pic;
  if (step !== 'draw') return now < st.deadline ? null : step === 'pick' ? startPic(st, 0, ctx) : openPic(st, ctx);
  const ms = drawMs(st.s.level, st.pic.order.length); const start = st.deadline - ms; const word = st.picX.word; const p = picker(st.rng); const a = autoOf(ctx, st.holder);
  if (a.auto && !st.picX.plan.length && !st.pic.auto) {
    // 그리다가 자리를 비웠다: 아는 그림이면 처음부터 대신 그리고, 모르는 낱말이면 곧 넘어간다
    st = markProxy(st, st.holder, now); const plan = npcPlan(word, p);
    st = plan.length ? { ...st, pic: { ...st.pic, auto: true, ink: [] }, picX: { ...st.picX, plan, from: now, inkAt: now } } : { ...st, pic: { ...st.pic, auto: true }, picX: { ...st.picX, wrap: st.picX.wrap || now + WRAP_MS } };
  } else if (!a.auto && st.pic.auto) st = { ...st, pic: { ...st.pic, auto: false }, picX: { ...st.picX, plan: [] } }; // 돌아왔다: 이어서 그린다
  if (st.picX.plan.length && now - st.picX.inkAt >= 900) { const ink = planAt(st.picX.plan, (now - st.picX.from) / ms); st = { ...st, pic: ink.join() === st.pic.ink.join() ? st.pic : { ...st.pic, ink }, picX: { ...st.picX, inkAt: now } }; }
  const hint = hintOf(word, st.s.level, (now - start) / ms); if (hint !== st.pic.hint) st = { ...st, pic: { ...st.pic, hint } };
  for (const x of st.participants) {
    const b = autoOf(ctx, x); if (x === st.holder || !b.auto || st.pic.got[x] !== undefined) continue; const at = st.picX.say[x];
    if (at !== undefined && at > now) continue; const say = { ...st.picX.say, [x]: now + npcSayMs(b.level, at === undefined, p) };
    if (at === undefined && !b.npc) st = markProxy(st, x, now);
    const g = at === undefined ? null : npcGuess(st.pic, b.level, p); st = { ...st, picX: { ...st.picX, say } };
    if (g) st = { ...st, pic: isRight(word, g) ? { ...st.pic, got: { ...st.pic.got, [x]: now - start } } : addSaid(st.pic, x, g) };
  }
  if (st !== st0) st = { ...st, rng: p.state() };
  st = settlePic(st, ctx); return st === st0 ? null : st;
}

/** 폭탄을 든 사람이 NPC 거나 자리를 비웠으면 답할 시각을 정한다 */
function scheduleBomb(st: MiniState, ctx: Ctx): MiniState {
  const a = autoOf(ctx, st.holder);
  if (!a.auto) return { ...st, npcDue: {} };
  const q = npcQuiz(a.level, st.rng, st.s.level);
  const right = q.right ? quizAnswer(st.quiz) : st.quiz.choices.find((c) => c !== quizAnswer(st.quiz)) ?? -1;
  let next: MiniState = { ...st, rng: q.rng, npcDue: { [st.holder]: ctx.now + Math.round(q.ms / skillOf(st.tw, 'bomb')) }, res: { ...st.res, [`~${st.holder}`]: right } };
  if (!a.npc) next = markProxy(next, st.holder, ctx.now);
  return next;
}

function nextSeat(st: MiniState, seat: string): string {
  const i = st.participants.indexOf(seat); const n = st.participants.length;
  // 🐇 돌발 규칙 「아무에게나 폴짝」: 나를 뺀 아무에게나. 넘긴 횟수로 섞으니 숨은 시드가 아니라도 짐작할 수 없게 rng 를 쓴다
  const step = st.tw === 'hop' && n > 2 ? rngInt(st.rng + st.passes * 7919, 1, n - 1).value : 1;
  return st.participants[(i + step) % n];
}

// ── 판 끝 ──
function endRound(st: MiniState, now: number): MiniState {
  const values: Record<string, number> = {};
  const P = st.participants; const few = st.tw === 'minor'; // 🐜 적은 쪽이 이긴다
  let tally: Record<string, number> = {};
  let loser = st.loser;
  if (isCourse(st.kind)) for (const x of P) values[x] = courseValue(st.kind, st.res[x]);
  else if (isBattle(st.kind)) for (const x of P) values[x] = battleValue(st.bt, x);
  else switch (st.kind) {
    case 'nunchi': {
      const groups = judgeNunchi(st.presses, sameMs(st.tw));
      const safe = new Set(groups.filter((g) => !g.clash).flatMap((g) => g.seats));
      for (const x of P) values[x] = safe.has(x) ? 1 : 0;
      break;
    }
    case 'bomb':
    case 'wordbomb':
      loser = st.holder;
      for (const x of P) values[x] = x === loser ? 0 : 1;
      break;
    case 'vote': {
      for (const to of Object.values(st.votes)) tally[to] = (tally[to] ?? 0) + 1;
      const top = few ? Math.min(...Object.values(tally), Infinity) : Math.max(0, ...Object.values(tally));
      for (const x of P) values[x] = top > 0 && st.votes[x] && tally[st.votes[x]] === top ? 1 : 0;
      break;
    }
    case 'balance': {
      tally = { a: 0, b: 0 };
      for (const v of Object.values(st.votes)) tally[v] = (tally[v] ?? 0) + 1;
      const win = tally.a === tally.b ? '' : tally.a > tally.b !== few ? 'a' : 'b';
      for (const x of P) {
        const v = st.votes[x];
        values[x] = !v ? 0 : win === '' || v === win ? 1 : 0;
      }
      break;
    }
    case 'bell': for (const x of P) values[x] = bellValue(st.bell, x); break;
    case 'tangram': for (const x of P) values[x] = tgValue(st.tg, x, st.s.level); break;
    case 'draw': for (const x of P) values[x] = st.pic.score[x] ?? 0; break;
    case 'tug': { const w = tugWinner(st.tug); for (const x of P) values[x] = w >= 0 && tugSide(st.tug, x) === w ? 1 : 0; break; }
    default:
      break;
  }
  const { rank, pts } = rankBy(values);
  // 편 먹고 하는 게임: 이긴 편은 편이 크든 작든 모두 같은 점수
  if (st.kind === 'tug') for (const x of P) if (pts[x] > 0) pts[x] = tugPts(st.tug);
  for (const x of P) pts[x] *= timesOf(st.tw);
  const total = { ...st.total };
  for (const x of P) total[x] = (total[x] ?? 0) + pts[x];
  const best = P.filter((x) => rank[x] === 1 && P.some((y) => rank[y] > 1));
  return {
    ...st, phase: 'result', phaseAt: now, deadline: 0, rank, pts, total, tally, loser, npcDue: {},
    log: pushLog(st.log, { at: now, kind: 'mres', seats: best, n: st.round }),
  };
}

function finish(st0: MiniState, now: number): MiniState {
  let st = st0;
  const totals: Record<string, number> = {};
  for (const x of Object.keys(st.total)) if (st.bank[x]) totals[x] = st.total[x];
  const { rank } = rankBy(totals);
  const b = BONUS[st.s.bonus] ?? BONUS.basic;
  const bonus: Record<string, number> = {};
  const bank = { ...st.bank };
  for (const [x, r] of Object.entries(rank)) {
    const amount = r <= 3 ? b[r - 1] : 0;
    if (amount > 0) {
      bonus[x] = amount;
      bank[x] = { ...bank[x], n: bank[x].n + amount };
    }
  }
  const top = Object.keys(rank).filter((x) => rank[x] === 1);
  return {
    ...st, phase: 'final', phaseAt: now, deadline: 0, bonus, bank, rank,
    log: pushLog(st.log, { at: now, kind: 'mfinal', seats: top }),
  };
}

// ── 행동 ──
function doPress(st: MiniState, seat: string, at: number, now: number): MiniState {
  // 서버가 찍은 시각을 쓴다. 이상하면(미래 · 너무 옛날) 받은 시각으로
  const t = Number.isFinite(at) && at <= now && at >= now - 5_000 && at >= st.goAt ? at : now;
  return { ...st, presses: [...st.presses, { seat, at: t }] };
}

function doAnswer(st: MiniState, v: number, ctx: Ctx): MiniState {
  const now = ctx.now;
  const right = v === quizAnswer(st.quiz);
  const q = makeBombQuiz(st.rng, st.s.level, st.bd);
  const holder = right ? nextSeat(st, st.holder) : st.holder;
  const log = right ? st.log : pushLog(st.log, { at: now, kind: 'mmiss', seats: [st.holder] });
  return scheduleBomb({ ...st, rng: q.rng, quiz: q.quiz, holder, passes: st.passes + (right ? 1 : 0), log }, ctx);
}

/** 낱말 심사: 👎 가 👍 보다 많으면 다시 써야 한다. 아무도 안 누르거나 같으면 통과 */
export function judgeWord(st: MiniState, now: number): MiniState {
  const votes = Object.values(st.judge);
  const ups = votes.filter((v) => v).length;
  const downs = votes.length - ups;
  if (downs > ups) {
    return { ...st, word: '', judge: {}, judgeEnd: 0, log: pushLog(st.log, { at: now, kind: 'mnope', seats: [st.holder] }) };
  }
  return {
    ...st, words: [...st.words, st.word], word: '', judge: {}, judgeEnd: 0, holder: nextSeat(st, st.holder), passes: st.passes + 1,
  };
}

/** 모르는 값(옛 방에 저장된 것)은 바닐라로 */
function fixSettings(raw0: Partial<MiniSettings> | undefined): MiniSettings {
  // 0.98 전에는 동물 톡톡 대결만 따로 「끝까지 버티기」 스위치(zoo)가 있었다: 지금은 모든 게임이 같이 쓰는 목숨제
  const { zoo, ...raw } = (raw0 ?? {}) as Partial<MiniSettings> & { zoo?: string };
  const s: MiniSettings = { ...MINI_DEFAULTS, ...raw }; if (zoo === 'last' && raw.life === undefined && s.pick === 'zoo') s.life = 'life';
  s.rounds = (Number(s.rounds) || MINI_DEFAULTS.rounds) as MiniSettings['rounds'];
  if (!isSeries(s.pick) && !KINDS.includes(s.pick as MiniKind)) s.pick = 'series';
  if (!MINI_LEVELS.includes(s.level)) s.level = MINI_DEFAULTS.level;
  s.life = fixLife(s.life); s.time = fixTime(s.time); s.hinder = fixHinder(s.hinder); s.twist = s.twist === 'off' ? 'off' : 'on';
  return s;
}

const setOpts = (opts: SettingDef['options']) => opts;
/** 스위치를 보일까: 이 게임이 되거나, 섞어서 하거나 */
const fits = (pick: unknown, list: MiniKind[]) => pick === undefined || isSeries(pick as MiniPick) || list.includes(pick as MiniKind);

export const minigames: GameRules<MiniState, MiniAction, Partial<MiniSettings>> = {
  id: 'minigames',
  title: '미니게임 마당',
  rulesVersion: 25,
  defaultSettings: MINI_DEFAULTS,
  settingsSchema: [
    { key: 'pick', label: '게임', help: '경쟁은 기록 내기, 배틀은 맞붙기예요. 섞기는 무작위로 이어 해요', options: setOpts([
      { value: 'series', label: '🎲 모두 섞기', shelf: '이어 하기', about: MINI_ABOUT.series }, { value: 'race', label: '🏁 경쟁만 섞기', shelf: '이어 하기', about: MINI_ABOUT.race }, { value: 'battle', label: '⚔️ 배틀만 섞기', shelf: '이어 하기', about: MINI_ABOUT.battle },
      ...KIND_SHELVES.flatMap((h) => h.list.map((k) => ({ value: k, label: `${KIND_INFO[k].emoji} ${KIND_INFO[k].title}`, shelf: h.title, about: { ...MINI_ABOUT[k], win: `${MINI_ABOUT[k].win}${k === 'zoo' ? '' : spanAbout(k)}` } }))),
    ]) },
    { key: 'life', label: '이기는 법', help: '목숨제는 하트가 다할 때까지 해요. 점수가 높은 사람이 이겨요. 목숨제가 없는 게임은 시간제로 해요', options: [{ value: 'time', label: '⏱ 시간제' }, { value: 'life', label: '❤️ 목숨제' }], showIf: (s) => fits(s.pick, LIFE_KINDS) },
    { key: 'time', label: '한 판 시간', help: '길게 하면 뒤로 갈수록 새 판과 새 규칙이 나와요. 목숨제에서는 하트가 남아도 여기까지예요 (안 고르면 3분)', options: RUN_TIMES.map((v) => ({ value: v, label: v ? `${v}분` : '게임마다' })), showIf: (s) => fits(s.pick, TIME_KINDS) },
    { key: 'rounds', label: '판 수', options: [1, 3, 5, 7].map((v) => ({ value: v, label: `${v}판` })) },
    { key: 'level', label: '난이도', help: '쉬움은 아이 · 어르신도 편해요', options: [{ value: 'easy', label: '🌱 쉬움' }, { value: 'normal', label: '🙂 보통' }, { value: 'hard', label: '🔥 어려움' }] },
    hinderSwitch('끄면 밤송이, 핀볼 구름, 반품, 운석을 안 보내고, 먼저 떨어진 사람은 구경만 해요', (s) => s.solo !== 'on' && ['battle', 'series', undefined, ...HINDER_KINDS].includes(s.pick as MiniKind)),
    { key: 'twist', label: '돌발 규칙', help: '판이 시작될 때 가끔 「좌우 반대」, 「점수 두 배」 같은 규칙이 튀어나와요. 모두에게 똑같아요', options: [{ value: 'on', label: '🎪 켬' }, { value: 'off', label: '끔' }] },
    { key: 'shake', label: '흔들기왕 넣기', help: '섞어 할 때. 흔들기 센서가 없는 폰이 있으면 꺼요', options: [{ value: 'on', label: '켬' }, { value: 'off', label: '끔' }], showIf: (s) => s.pick === undefined || s.pick === 'series' || s.pick === 'race' },
    { key: 'bonus', label: '은행 보너스', help: '총점 1 · 2 · 3등에게', options: [
      { value: 'basic', label: '50 · 30 · 10' }, { value: 'double', label: '100 · 60 · 20' }, { value: 'off', label: '없음' },
    ] },
  ] as SettingDef[],

  init(settings, ctx, seed) {
    const s = fixSettings(settings);
    const bank: Record<string, Chips> = {};
    const startNet: Record<string, number> = {};
    for (const [seat, c] of Object.entries(ctx.chips ?? {})) {
      bank[seat] = { n: c.n, debt: c.debt ?? 0 };
      startNet[seat] = c.n - (c.debt ?? 0);
    }
    const st: MiniState = {
      game: 'minigames', s, round: 0, kinds: [], kind: '', tw: '', tws: [], span: PLAIN, hp: {}, lasted: {}, phase: 'wait', phaseAt: ctx.now, deadline: 0,
      participants: [], res: {}, proxy: {}, goAt: 0, endAt: 0, seed: 0, bd: 0, presses: [], holder: '', quiz: EMPTY_QUIZ, passes: 0,
      explodeAt: 0, loser: '', topic: '', word: '', words: [], judge: {}, judgeEnd: 0, question: '', optA: '', optB: '', custom: false, votes: {}, voted: {}, tally: {}, npcDue: {}, bt: EMPTY_BATTLE, bots: {}, zoos: {}, tg: EMPTY_TG, bell: EMPTY_BELL, bellX: EMPTY_BELLX, pic: EMPTY_PIC, picX: EMPTY_PICX, tug: EMPTY_TUG, tugX: EMPTY_TUGX,
      trio: {}, used: {}, rank: {}, pts: {}, total: {}, bonus: {}, bank, startNet, rng: seed >>> 0, log: [],
    };
    return startRound(st, ctx);
  },

  apply(st, seat, a, ctx) {
    const now = ctx.now;
    if (!st.participants.includes(seat)) {
      return { error: HUMAN_ONLY.includes(st.kind as MiniKind) ? '이번 게임은 사람만 해요' : '이번 판은 다음부터 참가해요' };
    }
    const late = () => ({ error: '시간이 지났어요' });
    switch (a?.type) {
      case 'result': {
        const kind = st.kind;
        if (st.phase !== 'go' || !isCourse(kind)) return { error: '지금은 할 수 없어요' };
        if (st.res[seat] !== undefined) return { error: '이미 냈어요' };
        if (now > st.deadline) return late();
        const v = Math.round(Number(a.v));
        if (!Number.isFinite(v)) return { error: '모르는 결과예요' };
        // 끝난 뒤에 한 번에 내는 게임은 그 전에 온 결과를 안 받는다. 나머지는 시작한 뒤 언제든
        if (now < st.goAt || (COURSE[kind].end && !st.span.life && now < st.endAt - 500)) return { error: '아직 끝나지 않았어요' };
        const res = { ...st.res, [seat]: clampResult(kind, v, st.seed, st.s.level, now - st.goAt, st.tw, st.span) };
        // 목숨제: 시간이 남았는데 냈으면 하트를 다 쓴 것
        return st.span.life ? { ...st, res, lasted: { ...st.lasted, [seat]: now - st.goAt }, hp: now < st.endAt - 500 ? { ...st.hp, [seat]: 0 } : st.hp } : { ...st, res };
      }
      case 'press': {
        if (st.phase !== 'go' || st.kind !== 'nunchi') return { error: '지금은 할 수 없어요' };
        if (st.presses.some((p) => p.seat === seat)) return { error: '이미 눌렀어요' };
        if (now > st.deadline) return late();
        return doPress(st, seat, Number(a.at), now);
      }
      case 'answer': {
        if (st.phase !== 'go' || st.kind !== 'bomb') return { error: '지금은 할 수 없어요' };
        if (seat !== st.holder) return { error: '폭탄을 든 사람만 답해요' };
        return doAnswer(st, Number(a.v), ctx);
      }
      case 'move': {
        if (st.phase !== 'go' || !isTurn(st.kind) || st.bt.step !== 'pick') return { error: '지금은 고를 수 없어요' };
        if (now > st.deadline) return late();
        if (calm(st) && isOut(st.bt, seat)) return { error: '지금은 구경만 해요' };
        const v = String(a.v);
        const bad = st.kind === 'ice' ? (iceOk(st.bt, v) ? null : '깨진 얼음이에요') : st.kind === 'siege' ? siegeOk(st.bt, seat, v) : st.kind === 'flick' ? flickOk(st.bt, st.participants, seat, v) : snowOk(st.bt, st.participants, seat, v);
        if (bad) return { error: bad };
        // 펼치기 전에는 바꿀 수 있다
        return { ...st, votes: { ...st.votes, [seat]: v }, voted: { ...st.voted, [seat]: true } };
      }
      case 'tan': {
        // 앞 그림의 늦은 소식은 조용히 버린다
        if (st.phase !== 'go' || st.kind !== 'tangram') return { error: '지금은 할 수 없어요' }; const { tg } = st; if (tg.step !== 'play' || Number(a.n) !== tg.n || tg.got[seat] !== undefined) return st; const k = Math.round(Number(a.k)); if (!(k >= 0 && k <= SEVEN.length)) return st;
        if (k < SEVEN.length) return { ...st, tg: { ...tg, put: { ...tg.put, [seat]: k } } }; const t = Math.max(1, Math.min(now, Number(a.at) || now) - tg.at) + Math.max(0, Math.min(7, Math.round(Number(a.h) || 0))) * HELP_MS;
        return hurryTan({ ...st, tg: { ...tg, put: { ...tg.put, [seat]: k }, got: { ...tg.got, [seat]: t } } }, ctx);
      }
      case 'throw': {
        if (st.phase === 'go' && (st.kind === 'duel' || st.kind === 'zoo')) { const d = closedThrow(st, seat, String(a.to ?? ''), !!a.help, now); return typeof d === 'string' ? { error: d } : d; }
        if (st.phase !== 'go' || st.kind !== 'war') return { error: '지금은 할 수 없어요' };
        const r = throwRock(st, seat, String(a.to ?? ''), now, st.rng);
        return typeof r === 'string' ? { error: r } : r;
      }
      case 'send':
      case 'beat': {
        if (st.phase !== 'go' || (st.kind !== 'duel' && st.kind !== 'zoo' && !isScored(st.kind))) return { error: '지금은 할 수 없어요' };
        // 끝나는 순간에 엇갈려 온 것은 조용히 넘긴다. 대리가 하는 중이면 그 판이 맞다
        if (isOut(st.bt, seat) || st.bots[seat] || st.zoos[seat]) return st;
        if (isScored(st.kind)) { // 점수는 오르기만 한다. 방해는 세 가지 가운데 하나
          const got = Math.round(Number(a.score)); const k = a.type === 'send' ? Math.round(Number(a.n)) : 0; if (!Number.isFinite(got)) return st; const bt = { ...st.bt, score: { ...st.bt.score, [seat]: Math.max(st.bt.score[seat] ?? 0, Math.min(PB_SCORE_MAX, got)) } };
          if (!(k >= 1 && k <= 3) || st.bt.step === 'show' || calm(st) || now - st.goAt > scoredMs(st) - JAM_LAST_MS || now < (st.npcDue[`g:${seat}`] ?? 0)) return { ...st, bt }; const p = picker(st.rng); return { ...st, bt: shipTo(bt, st.participants, seat, k, now - st.goAt, p), npcDue: { ...st.npcDue, [`g:${seat}`]: now + 4_000 }, rng: p.state() };
        }
        const load = Number(a.load);
        if (st.kind === 'zoo' ? !Number.isInteger(load) || load < 0 || load > zooPlan(st.s.level).cap + BURR_DROP : !skyOk(a.sky)) return st;
        // 점수는 오르기만 한다. 끝난 뒤에 닿은 마지막 점수까지 받는다
        const score = Math.round(Number(a.score)); const up = st.kind === 'zoo' && zooSc(st) && Number.isFinite(score) ? { score: { ...st.bt.score, [seat]: Math.max(st.bt.score[seat] ?? 0, Math.min(ZOO_SCORE_MAX, score)) } } : {};
        const bt = st.kind === 'zoo' ? { ...st.bt, load: { ...st.bt.load, [seat]: load }, ...up } : { ...st.bt, sky: { ...st.bt.sky, [seat]: a.sky! } };
        const n = a.type === 'send' ? Math.round(Number(a.n)) : 0;
        if (!(n > 0) || st.bt.step === 'show' || calm(st)) return { ...st, bt };
        const p = picker(st.rng);
        return { ...st, bt: shipTo(bt, st.participants, seat, Math.min(SEND_MAX, n), now - st.goAt, p), rng: p.state() };
      }
      case 'hurt':
      case 'out': {
        if (st.phase === 'go' && st.span.life && isCourse(st.kind)) { // 한 명씩 하는 게임의 목숨제: 남은 하트만 알린다 (끝난 것은 결과를 내면 안다)
          const v = Math.round(Number(a.v)); if (a.type !== 'hurt' || !Number.isFinite(v) || st.res[seat] !== undefined) return st;
          return { ...st, hp: { ...st.hp, [seat]: Math.max(1, Math.min(st.hp[seat] ?? 1, v)) } };
        }
        if (st.phase === 'go' && st.span.life && isScored(st.kind) && (isOut(st.bt, seat) || st.bt.step === 'show' || autoOf(ctx, seat).auto)) return st;
        if (st.phase !== 'go' || (st.kind !== 'war' && st.kind !== 'duel' && st.kind !== 'zoo' && !(st.span.life && isScored(st.kind)))) return { error: '지금은 할 수 없어요' };
        if (isOut(st.bt, seat)) return { error: st.kind === 'duel' ? '벌써 문을 닫았어요' : st.kind === 'zoo' ? '벌써 숲을 떠났어요' : '벌써 떨어졌어요' };
        if (st.bots[seat] || st.zoos[seat] || (st.kind === 'zoo' && zooSc(st))) return st; // 점수 내기에는 떨어지는 사람이 없다
        const v = Math.round(Number(a.v)); if (!Number.isFinite(v)) return { error: '모르는 결과예요' };
        // 하트는 줄기만 한다. 떨어진 때는 지난 시간을 넘을 수 없다
        if (a.type === 'hurt') return { ...st, bt: { ...st.bt, hp: { ...st.bt.hp, [seat]: Math.max(1, Math.min(st.bt.hp[seat] ?? 1, v)) } } };
        return { ...st, bt: { ...st.bt, hp: { ...st.bt.hp, [seat]: 0 }, out: { ...st.bt.out, [seat]: Math.max(1, Math.min(now - st.goAt, v)) } } };
      }
      case 'word': {
        if (st.phase !== 'go' || st.kind !== 'wordbomb') return { error: '지금은 할 수 없어요' };
        if (seat !== st.holder) return { error: '폭탄을 든 사람만 써요' };
        if (st.word) return { error: '심사하고 있어요' };
        if (now >= st.explodeAt) return late();
        const text = String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, WORD_MAX);
        if (text.length < 1) return { error: '낱말을 써 주세요' };
        const key = (w: string) => w.replace(/\s/g, '');
        if (st.words.some((w) => key(w) === key(text))) return { error: '벌써 나온 낱말이에요' };
        // 심사하는 동안은 폭탄 시계가 멈춘다
        return { ...st, word: text, judge: {}, judgeEnd: now + JUDGE_MS, explodeAt: st.explodeAt + JUDGE_MS };
      }
      case 'ring': {
        if (st.phase !== 'go' || st.kind !== 'bell') return { error: '지금은 할 수 없어요' };
        const n = Math.round(Number(a.n)); const t = Number(a.t); if (!Number.isFinite(n) || !Number.isFinite(t)) return { error: '모르는 행동이에요' };
        const was = st.bell.step; const r = addRing(st.bell, st.bellX, { seat, n, t: fairTime(t, (Number(a.at) || now) - st.goAt) }, now - st.goAt);
        if (!r) return st; // 판정이 끝난 뒤에 닿았거나 쉬는 중: 조용히 넘긴다
        const next = { ...st, ...asBell(r), deadline: was === 'flip' ? now + HOLD_MS : st.deadline }; return closeBell(next, ctx) ?? next;
      }
      case 'seen': {
        if (st.phase !== 'go' || st.kind !== 'bell') return { error: '지금은 할 수 없어요' };
        if (st.bell.step !== 'hold' || Number(a.h) !== st.bell.holds || st.bell.rang[seat]) return st;
        const next = { ...st, bellX: { ...st.bellX, seen: { ...st.bellX.seen, [seat]: true } } }; return closeBell(next, ctx) ?? next;
      }
      case 'pull': {
        // 늦거나 두 번 온 소식은 조용히 버린다
        if (st.phase !== 'go' || st.kind !== 'tug') return { error: '지금은 할 수 없어요' };
        const x = takePull(st.tug, st.tugX, { t: now - st.goAt, seed: st.seed, lv: st.s.level, bd: st.bd }, seat, a); return x ? { ...st, tugX: x } : st;
      }
      case 'choose': {
        if (st.phase !== 'go' || st.kind !== 'draw' || st.pic.step !== 'pick') return { error: '지금은 고를 수 없어요' };
        if (seat !== st.holder) return { error: '그릴 사람만 골라요' };
        return startPic(st, Math.max(0, Math.min(st.picX.words.length - 1, Math.floor(Number(a.i)) || 0)), ctx);
      }
      case 'ink':
      case 'cut': {
        if (st.phase !== 'go' || st.kind !== 'draw') return { error: '지금은 할 수 없어요' };
        // 끝나는 순간에 엇갈려 온 선은 조용히 버린다. 대리가 그리는 중이면 그 그림이 맞다
        if (st.pic.step !== 'draw' || seat !== st.holder || st.pic.auto) return st;
        const ink = a.type === 'ink' ? addInk(st.pic.ink, a) : cutInk(st.pic.ink, a.i); return ink === st.pic.ink ? st : { ...st, pic: { ...st.pic, ink } };
      }
      case 'guess': {
        if (st.phase !== 'go' || st.kind !== 'draw' || st.pic.step !== 'draw') return { error: '지금은 맞힐 수 없어요' };
        if (seat === st.holder) return { error: '그리는 사람은 맞힐 수 없어요' };
        if (st.pic.got[seat] !== undefined) return { error: '벌써 맞혔어요' };
        const text = String(a.text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, GUESS_MAX); if (!text) return { error: '낱말을 써 주세요' };
        const { word } = st.picX; const start = st.deadline - drawMs(st.s.level, st.pic.order.length); const { [seat]: _n, ...near } = st.picX.near;
        if (isRight(word, text)) return settlePic({ ...st, pic: { ...st.pic, got: { ...st.pic.got, [seat]: Math.max(0, Math.min(now, Number(a.at) || now) - start) } }, picX: { ...st.picX, near } }, ctx);
        const show = masked(word, text); return { ...st, pic: addSaid(st.pic, seat, show), picX: { ...st.picX, near: isNear(word, text) || show !== text ? { ...near, [seat]: text } : near } };
      }
      case 'judge': {
        if (st.phase !== 'go' || st.kind !== 'wordbomb' || !st.word) return { error: '지금은 심사할 게 없어요' };
        if (seat === st.holder) return { error: '자기 낱말은 심사하지 않아요' };
        if (now > st.judgeEnd) return late();
        return { ...st, judge: { ...st.judge, [seat]: !!a.ok } };
      }
      case 'ask': {
        if (st.phase !== 'ask') return { error: '지금은 질문을 바꿀 수 없어요' };
        const text = String(a.text ?? '').replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
        if (text.length < 2) return { error: '질문을 두 글자 이상 써 주세요' };
        return { ...st, question: text, custom: true, phase: 'go', phaseAt: now, deadline: now + VOTE_MS, log: pushLog(st.log, { at: now, kind: 'mask', seats: [seat] }) };
      }
      case 'ready': {
        if (st.phase !== 'ask') return { error: '지금은 할 수 없어요' };
        return { ...st, phase: 'go', phaseAt: now, deadline: now + VOTE_MS };
      }
      case 'vote':
      case 'pick': {
        if (st.phase !== 'go' || st.kind !== (a.type === 'vote' ? 'vote' : 'balance')) return { error: '지금은 할 수 없어요' };
        if (now > st.deadline) return late();
        const v = a.type === 'vote' ? String(a.to) : String(a.v);
        if (a.type === 'vote' && !st.participants.includes(v)) return { error: '이 방 사람만 고를 수 있어요' };
        if (a.type === 'pick' && v !== 'a' && v !== 'b') return { error: '둘 중 하나를 골라요' };
        // 마감 전에는 바꿀 수 있다
        return { ...st, votes: { ...st.votes, [seat]: v }, voted: { ...st.voted, [seat]: true } };
      }
      default:
        return { error: '모르는 행동이에요' };
    }
  },

  tick(st0, ctx) {
    const now = ctx.now;
    let st = st0;
    switch (st.phase) {
      case 'final':
        return null;
      case 'wait': {
        const next = startRound(st, ctx);
        return next.phase === 'wait' && next.participants.join() === st.participants.join() ? null : next;
      }
      case 'intro':
        return now >= st.phaseAt + introMs(st) ? startGo(st, ctx) : null;
      case 'result':
        return now >= st.phaseAt + showOf(st) + RESULT_MS ? startRound(st, ctx) : null;
      case 'ask':
        return now >= st.deadline ? { ...st, phase: 'go', phaseAt: now, deadline: now + VOTE_MS } : null;
      default:
        break;
    }
    // ── go ──
    const P = st.participants;
    if (isCourse(st.kind)) {
      const call = lifeCall(st, ctx, (x) => st.res[x] !== undefined); const early = call === 'end'; let changed = false;
      if (call !== 'end' && call !== st) { st = call; changed = true; }
      // NPC · 대리 결과는 정해 둔 시각에 낸다. 목숨제에서 사람이 다 끝났으면 나머지는 빨리 감아서 바로
      const res = { ...st.res }; const over = now >= st.deadline; const lasted = { ...st.lasted }; let news = false;
      for (const [x, t] of Object.entries(st.npcDue)) {
        const v = res[`~${x}`]; if (res[x] !== undefined || v === undefined || !(t <= now || early || (st.span.life && over))) continue;
        // 마지막 사람만 남아 판이 일찍 끝났으면 NPC 도 거기까지 한 만큼만
        res[x] = t <= now || early ? v : easeResult(st.kind as CourseKind, v, Math.min(1, (now - st.goAt) / Math.max(1, t - st.goAt)), st.seed, st.s.level, st.span);
        if (st.span.life) lasted[x] = Math.min(t, early ? t : now) - st.goAt; news = true;
      }
      if (news) { st = { ...st, res, lasted }; changed = true; }
      // 하는 중인 NPC 의 하트: 끝날 때가 가까울수록 준다
      if (st.span.life) { const full = heartsOf(st.s.level); const hp = { ...st.hp }; let less = false; for (const [x, t] of Object.entries(st.npcDue)) { const want = st.res[x] !== undefined ? (t < st.endAt ? 0 : Math.max(1, hp[x] ?? 1)) : Math.max(1, Math.min(hp[x] ?? full, Math.ceil((1 - (now - st.goAt) / Math.max(1, t - st.goAt)) * full))); if (want !== hp[x]) { hp[x] = want; less = true; } } if (less) { st = { ...st, hp }; changed = true; } }
      if (P.every((x) => st.res[x] !== undefined) || early || now >= st.deadline) return endRound(st, now); // early: 남은 사람이 자리를 비운 사람뿐이다
      return changed ? st : null;
    }
    if (isTurn(st.kind)) return tickTurn(st, ctx);
    if (st.kind === 'war') return tickWar(st, ctx);
    if (st.kind === 'duel') return tickDuel(st, ctx);
    if (st.kind === 'zoo') return tickZoo(st, ctx);
    if (isScored(st.kind)) return tickPin(st, ctx);
    if (st.kind === 'tangram') return tickTan(st, ctx);
    if (st.kind === 'bell') return tickBell(st, ctx);
    if (st.kind === 'draw') return tickPic(st, ctx);
    if (st.kind === 'tug') return pullRope(st, ctx);
    switch (st.kind) {
      case 'nunchi': {
        // NPC: 정해 둔 시각에 누른다. 보통 · 어려움은 남이 막 누른 순간이면 조금 미룬다
        const due = Object.entries(st.npcDue).filter(([x, t]) => t <= now && !st.presses.some((p) => p.seat === x)).sort((a, b) => a[1] - b[1]);
        for (const [x, t] of due) {
          const lv = autoOf(ctx, x).level;
          const lastAt = st.presses.length ? Math.max(...st.presses.map((p) => p.at)) : -Infinity;
          const near = t - lastAt < sameMs(st.tw) + 200 && t >= lastAt;
          const r = rngInt(st.rng, 1, 100);
          st = { ...st, rng: r.state };
          const dodge = near && (lv === 'hard' ? r.value <= 90 : lv === 'normal' ? r.value <= 50 : false);
          if (dodge) {
            const d = rngInt(st.rng, 400, 1200);
            st = { ...st, rng: d.state, npcDue: { ...st.npcDue, [x]: now + d.value } };
          } else {
            const { [x]: _done, ...rest } = st.npcDue;
            st = { ...st, presses: [...st.presses, { seat: x, at: t }], npcDue: rest };
          }
        }
        const lastAt = st.presses.length ? Math.max(...st.presses.map((p) => p.at)) : -Infinity;
        const waiting = P.filter((x) => !st.presses.some((p) => p.seat === x));
        // 한 사람만 남으면 (0.3초 더 기다려 동시에 누른 사람이 없는지 보고) 끝
        if ((waiting.length <= 1 && now >= lastAt + sameMs(st.tw) + 100) || now >= st.deadline) return endRound(st, now);
        return st === st0 ? null : st;
      }
      case 'bomb': {
        if (now >= st.explodeAt) {
          return endRound({ ...st, log: pushLog(st.log, { at: now, kind: 'mboom', seats: [st.holder] }) }, now);
        }
        const t = st.npcDue[st.holder];
        if (t !== undefined && t <= now) return doAnswer(st, st.res[`~${st.holder}`] ?? -1, ctx);
        // 폭탄을 든 사람이 막 자리를 비웠으면 대신 답할 시각을 정한다
        if (t === undefined && autoOf(ctx, st.holder).auto) return scheduleBomb(st, ctx);
        return null;
      }
      case 'wordbomb': {
        if (st.word) {
          const judges = P.filter((x) => x !== st.holder);
          if (!judges.every((x) => st.judge[x] !== undefined) && now < st.judgeEnd) return null;
          return judgeWord(st, now);
        }
        if (now >= st.explodeAt) return endRound({ ...st, log: pushLog(st.log, { at: now, kind: 'mboom', seats: [st.holder] }) }, now);
        return null;
      }
      case 'vote':
      case 'balance':
        if (P.every((x) => st.voted[x]) || now >= st.deadline) return endRound(st, now);
        return null;
      default:
        return null;
    }
  },

  publicView(st) {
    const { rng: _r, explodeAt: _e, votes: _v, npcDue: _n, bots: _b, zoos: _z, bellX: _x, picX: _p, tugX: _t, used: _u, res, ...rest } = st;
    // 숨겨 둔 NPC 결과(~자리)는 늘 뺀다
    const shown: Record<string, number> = {};
    for (const [k, v] of Object.entries(res)) if (!k.startsWith('~')) shown[k] = v;
    if (st.phase !== 'go') return { ...rest, res: shown, ...(st.phase === 'intro' ? { seed: 0 } : {}) };
    // 하는 동안은 남의 기록 · 심사를 안 보이고, 냈는지만 알린다 (내 것은 privateView 로)
    const marks = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(o).map((x) => [x, true]));
    return { ...rest, res: {}, sent: marks(shown), judge: {}, judged: marks(st.judge) };
  },

  privateView(st, seat) {
    // 투표 · 밸런스 · 배틀: 내가 고른 것만 나에게
    if (st.phase !== 'go' || !st.participants.includes(seat)) return null;
    const mine = { round: st.round, key: st.phaseAt, vote: st.votes[seat] ?? null, res: st.res[seat] ?? null, ok: st.judge[seat] ?? null };
    if (st.kind !== 'draw') return mine;
    // 그림 맞히기: 낱말은 그리는 사람과 이미 맞힌 사람에게만
    const { pic, picX } = st; const knows = seat === st.holder || pic.got[seat] !== undefined;
    return { ...mine, pic: { turn: pic.turn, words: seat === st.holder && pic.step === 'pick' ? picX.words.map((w) => readWord(w).name) : [], word: knows && pic.step === 'draw' ? readWord(picX.word).name : '', near: picX.near[seat] ?? '' } };
  },
  withMine(view, priv, seat) {
    const v = view as MiniState;
    const m = priv as { round?: number; key?: number; res?: number | null; ok?: boolean | null } | null;
    if (!m || v.phase !== 'go' || m.round !== v.round || m.key !== v.phaseAt) return view;
    return {
      ...v,
      res: typeof m.res === 'number' ? { ...v.res, [seat]: m.res } : v.res,
      judge: typeof m.ok === 'boolean' ? { ...v.judge, [seat]: m.ok } : v.judge,
    };
  },

  lazy: (a, before, after) => (a?.type === 'hurt' && !!after?.span.life) || (a?.type === 'tan' && !!before && !!after && Object.keys(before.tg.got).length === Object.keys(after.tg.got).length && before.tg.step === after.tg.step) || ((a?.type === 'ring' || a?.type === 'seen') && !!before && !!after
    // 종: 처음 울린 것과 판정은 바로 알리고, 그 사이의 대답은 모아 둔다 (느린 심판 폰이 하나씩 쓰다 밀리지 않게)
    ? before.bell.step === after.bell.step : false) || a?.type === 'send' || a?.type === 'beat' || a?.type === 'pull' || a?.type === 'ink' || a?.type === 'cut',

  chips(st) {
    return st.bank;
  },

  seen: (st) => st.used,

  normalize(raw) {
    const r = (raw ?? {}) as Partial<MiniState>;
    const s = fixSettings(r.s);
    const bank: Record<string, Chips> = {};
    for (const [seat, c] of Object.entries(r.bank ?? {})) bank[seat] = { n: c?.n ?? 0, debt: c?.debt ?? 0 };
    const q = r.quiz ?? EMPTY_QUIZ;
    const npcDue: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.npcDue ?? {})) if (typeof v === 'number') npcDue[k] = v;
    return {
      game: 'minigames',
      s,
      round: r.round ?? 0,
      kinds: r.kinds ?? [],
      kind: r.kind ?? '',
      tw: isTwist(r.tw) ? r.tw : '',
      tws: Object.values(r.tws ?? []),
      phase: r.phase ?? 'wait',
      phaseAt: r.phaseAt ?? 0,
      deadline: r.deadline ?? 0,
      participants: r.participants ?? [],
      res: r.res ?? {},
      proxy: r.proxy ?? {},
      goAt: r.goAt ?? 0,
      endAt: r.endAt ?? 0,
      seed: r.seed ?? 0,
      bd: r.bd ?? 0,
      span: fixSpan(r.span),
      hp: r.hp ?? {},
      lasted: r.lasted ?? {},
      trio: r.trio ?? {},
      used: fixSeen(r.used),
      presses: (r.presses ?? []).map((p) => ({ seat: p.seat, at: p.at })),
      holder: r.holder ?? '',
      quiz: { ...EMPTY_QUIZ, ...q, choices: q.choices ?? [] },
      passes: r.passes ?? 0,
      explodeAt: r.explodeAt ?? 0,
      loser: r.loser ?? '',
      topic: r.topic ?? '',
      word: r.word ?? '',
      words: r.words ?? [],
      judge: r.judge ?? {},
      judgeEnd: r.judgeEnd ?? 0,
      question: r.question ?? '',
      optA: r.optA ?? '',
      optB: r.optB ?? '',
      custom: !!r.custom,
      bt: fixBattle(r.bt),
      bots: Object.fromEntries(Object.entries(r.bots ?? {}).map(([x, v]) => [x, fixParcel(v)])),
      zoos: Object.fromEntries(Object.entries(r.zoos ?? {}).map(([x, v]) => [x, fixZoo(v)])),
      tg: fixTg(r.tg),
      bell: fixBell(r.bell),
      bellX: fixBellX(r.bellX),
      pic: fixPic(r.pic),
      picX: fixPicX(r.picX),
      tug: fixTug(r.tug),
      tugX: fixTugX(r.tugX),
      votes: r.votes ?? {},
      voted: r.voted ?? {},
      tally: r.tally ?? {},
      npcDue,
      rank: r.rank ?? {},
      pts: r.pts ?? {},
      total: r.total ?? {},
      bonus: r.bonus ?? {},
      bank,
      startNet: r.startNet ?? {},
      rng: r.rng ?? 1,
      log: r.log ?? [],
    };
  },
};
