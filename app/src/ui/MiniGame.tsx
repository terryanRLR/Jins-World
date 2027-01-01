// 미니게임 마당 화면 (설계안 1-5)
// 한 명씩 하는 게임은 ui/mini/ 에 하나씩 있다 (COURSE_VIEW). 여기는 같이 하는 게임(눈치 · 폭탄 · 투표)과 소개 · 결과.
// 시각은 모두 서버 시각을 이 폰 시계로 바꿔 쓴다 (ui/mini/common.tsx).
import { iga, roOf } from '../engine/josa';
import { GameLabel, GameMark, MiniIcon } from './GameIcon';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { INTRO_MS, QUESTION_MAX, TWIST_MS, WORD_MAX, introMs, showOf } from '../engine/minigames';
import { TWISTS, isTwist, sameMs } from '../engine/mini/twist';
import { HUMAN_ONLY, KIND_INFO, howOf, judgeNunchi, quizAnswer, quizText, type MiniKind } from '../engine/miniMath';
import { boardInfo } from '../engine/mini/boards';
import { courseDetail, isCourse, type CourseKind } from '../engine/miniCourse';
import { WORD_CHAIN } from '../data/questions';
import type { ChatMsg, Player } from '../net/room';
import { playLater, stopLater, type Later } from './mini/playClock';
import { useKeyboardRoom } from './keyboardRoom';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { clockNow, setClock, untilServer, useTick, type Act, type GameProps, type View } from './mini/common';
import { isBattle, isOut } from '../engine/mini/battle';
import { IceGame, SnowGame, WarGame } from './mini/Battle';
import { BellGame } from './mini/Bell';
import { Bricks } from './mini/Bricks';
import { DrawAlbum, DrawGame, type PicPriv } from './mini/Draw';
import { Dishes } from './mini/Dishes';
import { FireShow } from './mini/FireShow';
import { FireworkGame } from './mini/Firework';
import { FishingGame } from './mini/Fishing';
import { Flags } from './mini/Flags';
import { FlickGame } from './mini/Flick';
import { GolfGame } from './mini/Golf';
import { MeteorRun } from './mini/MeteorRun';
import { DuelGame, Sky } from './mini/Parcel';
import { SiegeGame } from './mini/Siege';
import { Colors, MathRace, OddColor, Stopwatch, Touch } from './mini/Quick';
import { PatchGame } from './mini/Patch';
import { PairsGame } from './mini/Pairs';
import { Reaction } from './mini/Reaction';
import { RhythmGame } from './mini/Rhythm';
import { Rush, SensorButton, askSensor, sensorNow } from './mini/Rush';
import { SlingGame } from './mini/Sling';
import { Stack } from './mini/Stack';
import { useFx } from './mini/Stage';
import { SachunGame } from './mini/Sachun';
import { SkyGame } from './mini/Sky';
import { SudokuGame } from './mini/Sudoku';
import { Load, ZooGame } from './mini/Zoo';
import { PinballGame } from './mini/Pinball';
import { BubbleGame } from './mini/Bubble';
import { TangramGame } from './mini/Tangram';
import { TugGame, TugScore, TugTeams, tugDetail, tugMark } from './mini/Tug';
import { Night, TwistBar, TwistReveal, useTwist } from './mini/twist';
import { clockText, spanTag } from '../engine/mini/span';
import type { BattleProps } from './mini/Battle';
import { LifeOut, heartsNow, outOf, useOut } from './mini/lives';
import { zooPlan } from '../engine/mini/zoo';

export { askSensor };

/** 한 명씩 하는 게임마다의 화면 */
const COURSE_VIEW: Record<CourseKind, ComponentType<GameProps & { color?: string }>> = {
  reaction: Reaction, mash: (p) => <Rush {...p} kind="mash" />, shake: (p) => <Rush {...p} kind="shake" />, stopwatch: Stopwatch, touch: Touch,
  flags: Flags, colors: Colors, oddcolor: OddColor, mathrace: MathRace, meteor: MeteorRun, stack: Stack,
  bricks: Bricks, dishes: Dishes, sudoku: SudokuGame, sky: SkyGame, patch: PatchGame, golf: GolfGame, pairs: PairsGame, sachun: SachunGame, sling: SlingGame, rhythm: RhythmGame, firework: FireworkGame, fishing: FishingGame,
};
const LEVEL_NAME = { easy: '🌱 쉬움', normal: '🙂 보통', hard: '🔥 어려움' } as const;

export function rulesText(s: Partial<View['s']> = {}): string[] {
  const lv = s.level ?? 'normal';
  return [
    '경쟁은 각자 해서 기록을 겨루고, 배틀은 서로 맞붙어요. 섞기는 무작위로 이어 해요 (같은 게임이 붙어 나오지 않아요). 1판만 할 수도 있어요.',
    '한 판마다 나보다 아래 순위인 사람 수만큼 점수를 받아요. 총점 1 · 2 · 3등은 은행이 배틀칩 보너스를 줘요.',
    `지금 난이도: ${LEVEL_NAME[lv]}. 대기실 규칙에서 바꿔요.`,
    ...(Object.keys(KIND_INFO) as MiniKind[]).map((k) => `${KIND_INFO[k].emoji} ${KIND_INFO[k].title}: ${howOf(k, lv, s)}`),
    ...(s.hinder === 'off' ? ['지금은 상대 방해를 꺼 뒀어요: 밤송이 · 반품 · 운석을 안 보내고, 먼저 떨어진 사람은 구경만 해요.'] : []),
    s.life === 'life' ? '❤️ 지금은 목숨제예요: 벽돌 깨기 · 핀볼 · 낚시처럼 실수가 있는 게임은 하트가 다할 때까지 하고, 점수가 높은 사람이 이겨요. 나머지 게임은 시간제로 해요.' : '⏱ 지금은 시간제예요. 대기실 규칙의 「이기는 법」에서 목숨제로 바꿀 수 있어요.',
    s.time ? `한 판 시간을 ${s.time}분으로 골랐어요. 시간이 정해진 게임이 모두 ${s.time}분까지 해요.` : '한 판 시간은 게임마다 달라요. 대기실 규칙에서 1분 · 2분 · 3분 · 5분으로 바꿀 수 있어요.',
    s.twist === 'off' ? '지금은 돌발 규칙을 꺼 뒀어요.' : '🎪 가끔 판이 시작될 때 돌발 규칙이 튀어나와요: 점수 두 배, 좌우 반대, 깜깜한 밤 … 그 판에만, 모두에게 똑같아요. 대기실 규칙에서 끌 수 있어요.',
    '투표 · 밸런스 · 폭탄 낱말 돌리기에는 NPC 가 끼지 않아요.',
  ];
}

// ── 🧨 폭탄 낱말 돌리기 ──
function WordBomb(props: { st: View; me: string; names: Record<string, string>; onAction: Act }) {
  const { st, me } = props;
  useKeyboardRoom();
  const mine = st.holder === me;
  const [text, setText] = useState('');
  const [nope, setNope] = useState(false);
  const prev = useRef({ word: st.word, n: st.words.length });
  useTick(250, !!st.word);
  useEffect(() => { if (mine) { play('ding'); buzz([40, 30, 40]); setText(''); } }, [mine, st.passes]);
  useEffect(() => {
    // 심사가 끝났는데 낱말이 늘지 않았으면 👎 로 돌아온 것
    if (prev.current.word && !st.word && st.words.length === prev.current.n) { setNope(true); if (mine) play('error'); }
    if (st.word) setNope(false);
    prev.current = { word: st.word, n: st.words.length };
  }, [st.word, st.words.length]);
  const chain = st.topic === WORD_CHAIN;
  const lastWord = st.words[st.words.length - 1] ?? '';
  const lastChar = lastWord ? lastWord[lastWord.length - 1] : '';
  const judges = Math.max(0, st.participants.length - 1);
  const judged = Object.keys(st.judged ?? st.judge).length;
  const judgeLeft = Math.max(0, Math.ceil(untilServer(st.judgeEnd) / 1000));
  const iJudge = !mine && st.participants.includes(me) && st.judge[me] === undefined && !st.judged?.[me];
  const submit = (e: Event) => {
    e.preventDefault();
    if (!text.trim()) return;
    play('tap');
    props.onAction({ type: 'word', text });
  };
  return (
    <div class="mini-box">
      <BombArt st={st} mine={mine} />
      <div class="mini-question">{chain ? (lastChar ? `끝말잇기: 「${lastChar}」${roOf(lastChar)} 시작` : '끝말잇기: 아무 낱말이나') : `주제: ${st.topic}`}</div>
      <div class="hint">{mine ? '내가 들고 있어요! 빨리 써요' : `${iga(props.names[st.holder] ?? '?')} 들고 있어요`} · 넘긴 횟수 {st.passes}</div>
      {st.word ? (
        <>
          <div class="mini-word">「{st.word}」</div>
          {iJudge ? (
            <div class="mini-flags">
              <button class="btn big primary" onClick={() => { play('tap'); props.onAction({ type: 'judge', ok: true }); }}>👍 좋아</button>
              <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'judge', ok: false }); }}>👎 아니야</button>
            </div>
          ) : <div class="hint">{mine ? '가족이 심사하고 있어요…' : '심사했어요'}</div>}
          <div class="hint">심사 {judged}/{judges}명 · {judgeLeft}초</div>
        </>
      ) : mine ? (
        <form class="mini-ask kb-ask" onSubmit={submit}>
          <input value={text} maxLength={WORD_MAX} placeholder={chain && lastChar ? `「${lastChar}」${roOf(lastChar)} 시작하는 말` : `${st.topic} 하나`} aria-label="낱말 쓰기"
            onInput={(e) => setText((e.target as HTMLInputElement).value)} autoFocus />
          <button class="btn primary" type="submit" disabled={!text.trim()}>던지기 🧨</button>
        </form>
      ) : <div class="hint">낱말을 생각하는 중…</div>}
      {nope && <div class="hint strong">👎 가족이 아니래요! 다른 낱말을 써요</div>}
      {st.words.length > 0 && <div class="mini-words">{st.words.slice(-8).map((w, k) => <span key={k} class="chip">{w}</span>)}</div>}
    </div>
  );
}

// ── 👀 눈치게임 ──
function Nunchi(props: { st: View; me: string; names: Record<string, string>; onAction: Act }) {
  const { st, me } = props;
  const pressed = st.presses.some((p) => p.seat === me);
  const groups = judgeNunchi(st.presses, sameMs(st.tw));
  const next = groups.filter((g) => !g.clash).length + 1;
  const last = groups[groups.length - 1];
  const fx = useFx();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!last) return;
    S.pressed(last.n, last.clash);
    if (last.clash) { fx.bad(btn.current); fx.say(btn.current, '부딪혔다!', '#ff8787', 34); buzz(60); }
  }, [st.presses.length]);
  return (
    <div class="mini-box full">
      <ol class="mini-presses nc">
        {groups.map((g, i) => (
          <li key={i} class={g.clash ? 'clash' : ''}>
            <b>{g.n}</b> {g.seats.map((x) => props.names[x] ?? '?').join(' · ')}{g.clash ? ' 💥' : ''}
          </li>
        ))}
      </ol>
      <button ref={btn} class={`btn primary huge nc-btn${pressed ? '' : ' live'}`} disabled={pressed}
        onPointerDown={(e) => { e.preventDefault(); if (pressed) return; buzz(30); fx.ok(btn.current, 0); props.onAction({ type: 'press' }); }}>
        {pressed ? '눌렀어요 🙈' : `${next}!`}
      </button>
      {fx.layer}
    </div>
  );
}

// ── 💣 폭탄 돌리기 ──
/** 심지가 타들어 가는 폭탄. 언제 터질지는 모르니 지난 시간만큼만 점점 급해진다 */
function BombArt(props: { st: View; mine: boolean }) {
  const [, beat] = useState(0);
  useEffect(() => {
    let id: Later;
    const go = () => { const sec = Math.max(0, -untilServer(props.st.goAt)) / 1000; if (props.mine) S.fuse(); beat((x) => x + 1); id = playLater(go, Math.max(260, 900 - sec * 17)); };
    id = playLater(go, 500);
    return () => stopLater(id);
  }, [props.mine, props.st.round]);
  const hot = Math.min(1, Math.max(0, -untilServer(props.st.goAt)) / 40_000);
  return (
    <svg class={`bb${props.mine ? ' mine' : ''}`} style={{ '--fast': `${0.7 - 0.45 * hot}s` }} viewBox="0 0 160 160" aria-hidden="true">
      <defs><radialGradient id="bb-g" cx=".35" cy=".3"><stop offset="0" stop-color="#868e96" /><stop offset=".45" stop-color="#343a40" /><stop offset="1" stop-color={hot > 0.5 ? '#6b1111' : '#0b0d0f'} /></radialGradient></defs>
      <path d="M98 42 q8 -26 34 -20" fill="none" stroke="#e8c48a" stroke-width="6" stroke-linecap="round" />
      <rect x="82" y="36" width="28" height="18" rx="4" fill="#495057" transform="rotate(28 96 45)" />
      <circle cx="76" cy="94" r="52" fill="url(#bb-g)" /><ellipse cx="56" cy="70" rx="13" ry="8" fill="#fff" opacity=".45" transform="rotate(-35 56 70)" />
      <g class="bb-spark" style={{ transformOrigin: '132px 22px' }}>{[0, 45, 90, 135].map((a) => <line key={a} x1="116" y1="22" x2="148" y2="22" stroke={a % 90 ? '#ff922b' : '#ffe066'} stroke-width="5" stroke-linecap="round" transform={`rotate(${a} 132 22)`} />)}<circle cx="132" cy="22" r="7" fill="#fff" /></g>
      <circle cx="58" cy="96" r="5" fill="#fff" /><circle cx="92" cy="96" r="5" fill="#fff" /><path d="M62 114 q13 -9 26 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" />
    </svg>
  );
}
function Bomb(props: { st: View; me: string; names: Record<string, string>; onAction: Act }) {
  const { st, me } = props;
  const mine = st.holder === me;
  const fx = useFx();
  const board = useRef<HTMLDivElement>(null);
  const passes = useRef(st.passes);
  useEffect(() => { if (mine) { play('ding'); buzz([40, 30, 40]); } }, [mine, st.passes]);
  useEffect(() => { if (st.passes > passes.current) { S.toss(); fx.ok(board.current, 0); } passes.current = st.passes; }, [st.passes]);
  return (
    <div class="mini-box full">
      <BombArt st={st} mine={mine} />
      <div class={`hint strong${mine ? ' bb-mine' : ''}`}>{mine ? '내가 들고 있어요! 빨리 맞혀요' : `${iga(props.names[st.holder] ?? '?')} 들고 있어요`} · {st.passes}번 넘김</div>
      <div class={`mt-board${st.quiz.ask ? ' say' : ''}`} ref={board} key={`${st.passes}${quizText(st.quiz)}`}>{quizText(st.quiz)}</div>
      {mine && (
        <div class="mini-choices">
          {st.quiz.choices.map((c) => (
            <button key={`${st.passes}:${c}`} class="btn big" onClick={(e) => { if (c === quizAnswer(st.quiz)) S.good(2); else { S.bad(); fx.bad(e.currentTarget); buzz(30); } props.onAction({ type: 'answer', v: c }); }}>{st.quiz.names?.[c] ?? c}</button>
          ))}
        </div>
      )}
      {fx.layer}
    </div>
  );
}

// ── 🗳️ 투표 · ⚖️ 밸런스 ──
function Vote(props: { st: View; me: string; names: Record<string, string>; myVote?: string; onAction: Act }) {
  const { st, me } = props;
  useKeyboardRoom();
  const [text, setText] = useState('');
  const iVote = st.participants.includes(me);
  const count = Object.keys(st.voted).length;
  if (st.phase === 'ask') {
    return (
      <div class="mini-box">
        <div class="mini-question">「{st.question}」</div>
        {iVote ? (
          <>
            <button class="btn primary big" onClick={() => { play('tap'); props.onAction({ type: 'ready' }); }}>이 질문으로 ▶</button>
            <div class="mini-ask kb-ask">
              <input value={text} maxLength={QUESTION_MAX} placeholder="질문 직접 쓰기" aria-label="질문 직접 쓰기"
                onInput={(e) => setText((e.target as HTMLInputElement).value)} />
              <button class="btn" disabled={text.trim().length < 2} onClick={() => { play('tap'); (document.activeElement as HTMLElement | null)?.blur?.(); props.onAction({ type: 'ask', text }); }}>바꾸기</button>
            </div>
          </>
        ) : <div class="hint">질문을 고르는 중…</div>}
      </div>
    );
  }
  const opts = st.kind === 'vote'
    ? st.participants.map((x) => ({ v: x, label: props.names[x] ?? '?' }))
    : [{ v: 'a', label: st.optA }, { v: 'b', label: st.optB }];
  return (
    <div class="mini-box">
      <div class="mini-question">「{st.question}」{st.custom ? <small> ✍️</small> : ''}</div>
      {iVote ? (
        <div class={st.kind === 'balance' ? 'mini-balance' : 'mini-choices'}>
          {opts.map((o) => (
            <button key={o.v} class={`btn big${props.myVote === o.v ? ' primary' : ''}`}
              onClick={() => { play('tap'); props.onAction(st.kind === 'vote' ? { type: 'vote', to: o.v } : { type: 'pick', v: o.v as 'a' | 'b' }); }}>
              {o.label}
            </button>
          ))}
        </div>
      ) : <div class="hint">사람들끼리 고르는 중이에요 (NPC 는 쉬어요)</div>}
      {st.tw === 'minor' && <div class="hint strong">🐜 {st.kind === 'vote' ? '가장 적게 뽑힌 사람을 골라야 이겨요' : '적게 고른 쪽이 이겨요'}</div>}
      <div class="hint">{count}/{st.participants.length}명 골랐어요 · 아무도 누가 뭘 골랐는지 몰라요</div>
    </div>
  );
}

function detail(st: View, x: string): string {
  if (isCourse(st.kind)) return `${courseDetail(st.kind, st.res[x], st.seed, st.s.level, st.span)}${lastedText(st, x)}`;
  if (st.kind === 'flick') { const n = st.bt.soak[x] ?? 0; return `${isOut(st.bt, x) ? `${st.bt.out[x]}번째에 훈수꾼` : `알 ${st.bt.hp[x] ?? 0}개 남음`}${n ? ` · ${n}개 떨어뜨림` : ''}`; }
  if (st.bt.score[x] !== undefined && (st.kind === 'zoo' || st.kind === 'pinball' || st.kind === 'bubble')) return `${st.bt.score[x].toLocaleString()}점${lastedText(st, x)}`;
  if (isBattle(st.kind)) return !isOut(st.bt, x) ? `살아남음 ${'❤️'.repeat(Math.max(1, st.bt.hp[x] ?? 1))}` : st.kind === 'war' || st.kind === 'duel' || st.kind === 'zoo' ? `${(st.bt.out[x] / 1000).toFixed(1)}초 버팀` : `${st.bt.out[x]}번째에 ${st.kind === 'ice' ? '풍덩' : st.kind === 'siege' ? '먹구름' : '눈사람'}`;
  switch (st.kind) {
    case 'nunchi': {
      const g = judgeNunchi(st.presses, sameMs(st.tw)).find((y) => y.seats.includes(x));
      return !g ? '못 누름' : g.clash ? `${g.n} 💥` : `${g.n}`;
    }
    case 'bomb':
    case 'wordbomb':
      return st.loser === x ? '💥 펑!' : '살았다';
    case 'vote':
      return `${st.tally[x] ?? 0}표`;
    case 'tangram':
      return `${st.tg.score[x] ?? 0}점 · ${Math.round((st.tg.time[x] ?? 0) / 1000)}초`;
    case 'bell':
      return `${st.bell.score[x] ?? 0}점 · 🔔 ${st.bell.hit[x] ?? 0}번`;
    case 'tug':
      return tugDetail(st.tug, x);
    case 'draw':
      return `${st.pic.score[x] ?? 0}점`;
    default:
      return '';
  }
}

/** 목숨제: 얼마나 버텼나 (폰 하나 모드는 시계가 따로 흘러서 뺀다) */
const lastedText = (st: View, x: string) => { if (!st.span.life || st.s.solo === 'on' || st.kind === 'meteor') return ''; const ms = isCourse(st.kind) ? st.lasted[x] : st.bt.out[x]; return ms === undefined ? (isCourse(st.kind) || !st.bt.hp[x] ? '' : ` · ${'❤️'.repeat(st.bt.hp[x])} 남음`) : ms >= st.span.ms - 500 ? ' · 끝까지' : ` · ${clockText(ms)} 버팀`; };
/** ❤️ 목숨제 · ⏱ 한 판 시간의 이름표 (소개에) */
export function SpanTag(p: { kind?: string; lv?: View['s']['level']; s?: { life?: unknown; time?: unknown } }) {
  const b = spanTag((p.kind ?? '') as MiniKind | '', p.lv ?? 'normal', p.s ?? {}); return b && <div class="mini-bd mini-span"><b>{b.emoji} {b.title}</b><span>{b.text}</span></div>;
}

/** 🗺️ 이번 판의 이름표 (판이 여러 가지인 게임의 소개에) */
export function BoardTag(p: { kind?: string; bd?: number }) {
  const b = boardInfo((p.kind ?? '') as MiniKind | '', p.bd ?? 0); return b && <div class="mini-bd"><b>{b.emoji} {b.title}</b><span>{b.text}</span></div>;
}

/** 하트를 다 쓴 내 점수 */
const outScore = (st: View, x: string): string => (isCourse(st.kind) ? (st.res[x] === undefined ? '' : courseDetail(st.kind, st.res[x], st.seed, st.s.level, st.span)) : `${(st.bt.score[x] ?? 0).toLocaleString()}점`);

export function MiniGame(props: {
  state: View | null;
  priv: { round?: number; vote?: string | null; pic?: PicPriv } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: Act;
  onAgain: () => void;
  onLobby: () => void;
  /** 폰 하나 모드: 서버 시각 대신 쓸 시계 */
  clock?: () => number;
}) {
  setClock(props.clock);
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const key = st ? `${st.round}:${st.phase}` : '';
  useEffect(() => {
    if (!st) return;
    if (st.phase === 'result' && (st.kind === 'bomb' || st.kind === 'wordbomb')) play('boom');
  }, [key]);
  /** 🎆 합동 불꽃이 터지는 중: 결과와 점수는 아직 안 보인다 */
  const showing = !!st && showOf(st) > 0 && clockNow() < st.phaseAt + showOf(st);
  useTick(250, !!st && (st.phase === 'intro' || showing));
  const sec = st?.phase === 'intro' ? Math.ceil((st.phaseAt + introMs(st) - clockNow()) / 1000) : 0;
  useTwist(st?.tw, st?.phase === 'go');
  useEffect(() => { if (sec > 0 && sec <= 3) S.count(sec); }, [sec]);

  const outNow = useOut(!!st && !!mySeat && st.participants?.includes(mySeat) && st.kind !== 'zoo' && st.s.solo !== 'on' && outOf(st, mySeat), `${st?.round}`);
  if (!st || st.game !== 'minigames') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const kind = st.kind as MiniKind;
  const info = kind ? KIND_INFO[kind] : null;
  /** 이번 판 (판이 여러 가지인 게임만) */
  const bd = boardInfo(st.kind, st.bd ?? 0);
  const iPlay = st.participants.includes(mySeat);
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.total).filter((x) => players[x]).sort((a, b) => (st.total[b] ?? 0) - (st.total[a] ?? 0))
      .map((x) => ({
        seat: x, main: `${st.total[x] ?? 0}점`, place: st.rank[x],
        sub: `${st.bonus[x] ? `은행 보너스 🪙 +${st.bonus[x]} · ` : ''}🪙 ${st.bank[x]?.n ?? '—'}`,
      }));
    return (
      <FinalBoard title="⚡ 미니게임 마당" rows={rows} players={players} names={names} mySeat={mySeat}
        isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}>
        <p class="hint">한 게임: {st.kinds.map((k, i) => <span key={i} role="img" aria-label={KIND_INFO[k].title} title={KIND_INFO[k].title}><GameMark id={k} mini /></span>)}</p>
      </FinalBoard>
    );
  }

  let body = null;
  if (st.phase === 'wait') {
    body = <div class="target-box"><div class="cup">⚡</div><div>두 명 이상 모이면 시작해요 (투표 · 밸런스는 사람 둘 이상)</div></div>;
  } else if (st.phase === 'intro' && info && st.tw && clockNow() < st.phaseAt + TWIST_MS) {
    // 돌발 규칙이 나온 판: 무엇인지 먼저 크게 알려 준다
    body = <TwistReveal key={`tw${st.round}`} tw={st.tw} kind={kind} at={st.phaseAt} />;
  } else if (st.phase === 'intro' && info) {
    const left = Math.min(Math.ceil(INTRO_MS / 1000), Math.max(1, Math.ceil((st.phaseAt + introMs(st) - clockNow()) / 1000)));
    body = (
      <div class="mini-intro" key={st.round}>
        <div class="mini-emoji"><MiniIcon id={kind} emoji={info.emoji} /></div>
        <h2>{info.title}</h2>
        <span class={`mini-lv ${st.s.level}`}>{LEVEL_NAME[st.s.level]}</span>
        <p>{howOf(kind, st.s.level, st.s)}</p>
        <BoardTag kind={kind} bd={st.bd} />
        <SpanTag kind={kind} lv={st.s.level} s={st.s} />
        {kind === 'tug' && <TugTeams st={st} me={mySeat} players={players} names={names} />}
        <TwistBar tw={st.tw} kind={kind} full />
        <div class="mini-count" key={left}>{left}</div>
        {kind === 'shake' && iPlay && sensorNow() === 'wait' && <SensorButton onDone={() => buzz(20)} />}
      </div>
    );
  } else if ((st.phase === 'go' || st.phase === 'ask') && !iPlay) {
    body = <div class="hint center-line">{HUMAN_ONLY.includes(kind) ? '사람들끼리 하는 게임이에요. 구경해요' : '다음 판부터 같이 해요'}</div>;
  } else if (st.phase === 'go' || st.phase === 'ask') {
    const pv = props.priv && props.priv.round === st.round ? props.priv.vote ?? undefined : undefined;
    const One = isCourse(kind) ? COURSE_VIEW[kind] : null;
    const Fight = kind === 'ice' ? IceGame : kind === 'snow' ? SnowGame : kind === 'war' ? WarGame : kind === 'duel' ? DuelGame : kind === 'zoo' ? ZooGame : kind === 'pinball' ? PinballGame : kind === 'bubble' ? BubbleGame : kind === 'siege' ? SiegeGame : kind === 'flick' ? FlickGame : null;
    const Any = (Fight ?? One) as unknown as ComponentType<BattleProps>;
    body = outNow ? <LifeOut key={`out${st.round}`} st={st} me={mySeat} players={players} names={names} myVote={undefined} onAction={props.onAction} Game={Any} score={outScore(st, mySeat)} />
      : Fight ? <Fight key={st.round} st={st} me={mySeat} players={players} names={names} myVote={pv} onAction={props.onAction} />
      : One ? <One key={st.round} st={st} me={mySeat} onAction={props.onAction} color={players[mySeat]?.color} />
        : kind === 'wordbomb' ? <WordBomb key={st.round} st={st} me={mySeat} names={names} onAction={props.onAction} />
        : kind === 'tangram' ? <TangramGame key={st.round} st={st} me={mySeat} players={players} names={names} onAction={props.onAction} />
        : kind === 'bell' ? <BellGame key={st.round} st={st} me={mySeat} players={players} names={names} onAction={props.onAction} />
        : kind === 'tug' ? <TugGame key={st.round} st={st} me={mySeat} players={players} names={names} onAction={props.onAction} />
        : kind === 'draw' ? <DrawGame key={st.round} st={st} me={mySeat} players={players} names={names} priv={props.priv?.round === st.round ? props.priv.pic : null} onAction={props.onAction} />
        : kind === 'nunchi' ? <Nunchi st={st} me={mySeat} names={names} onAction={props.onAction} />
          : kind === 'bomb' ? <Bomb st={st} me={mySeat} names={names} onAction={props.onAction} />
            : <Vote key={st.round} st={st} me={mySeat} names={names} myVote={pv} onAction={props.onAction} />;
  } else if (showing) {
    body = <FireShow key={`show${st.round}`} st={st} names={names} colors={Object.fromEntries(st.participants.map((x) => [x, players[x]?.color]))} />;
  } else if (st.phase === 'result') {
    const rows = [...st.participants].sort((a, b) => (st.rank[a] ?? 9) - (st.rank[b] ?? 9));
    body = (
      <div class="mini-box">
        <WinPlate small />
        {isTwist(st.tw) && <div class="tw-tag"><b>{TWISTS[st.tw].emoji} {TWISTS[st.tw].title}</b>{st.tw === 'double' ? ' 받은 점수가 모두 ×2!' : ' 판이었어요'}</div>}
        {kind === 'tug' && <TugScore g={st.tug} names={names} />}
        {kind === 'draw' && <DrawAlbum st={st} names={names} me={mySeat} />}
        {kind === 'balance' && <div class="mini-question">{st.optA} {st.tally.a ?? 0} : {st.tally.b ?? 0} {st.optB}</div>}
        {kind === 'vote' && <div class="mini-question">「{st.question}」</div>}
        {kind === 'wordbomb' && <div class="hint">{st.topic} · 나온 낱말 {st.words.length ? st.words.join(', ') : '없음'}</div>}
        <ol class="ranking">
          {rows.map((x) => (
            <li key={x} class={x === mySeat ? 'mine' : ''}>
              <span>{st.rank[x] === 1 ? '🏆' : `${st.rank[x]}.`} {names[x] ?? '?'}</span>
              <span class="plus">+{st.pts[x] ?? 0}</span>
              <small>{detail(st, x)}</small>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const inRound = st.participants.includes(seat);
    let mark = '';
    if (st.phase === 'go' && inRound) {
      if ((kind === 'bomb' || kind === 'wordbomb') && st.holder === seat) mark = kind === 'bomb' ? '💣' : '🧨';
      else if ((kind === 'vote' || kind === 'balance') && st.voted[seat]) mark = '✔';
      else if (kind === 'nunchi' && st.presses.some((x) => x.seat === seat)) mark = '🙋';
      else if (kind === 'tangram') mark = st.tg.step === 'show' ? `${st.tg.score[seat] ?? 0}점` : st.tg.got[seat] !== undefined ? '✅' : `🧩${st.tg.put[seat] ?? 0}/7`;
      else if (kind === 'bell') mark = `🔔${st.bell.score[seat] ?? 0}${(st.bell.rest[seat] ?? 0) > st.bell.n && st.bell.step === 'flip' ? ' 🙈' : ''}`;
      else if (kind === 'tug') mark = tugMark(st.tug, seat);
      else if (kind === 'draw') mark = st.holder === seat ? '🖍️' : st.pic.got[seat] !== undefined ? '✅' : '';
      else if (kind === 'flick') mark = isOut(st.bt, seat) && !(st.bt.step === 'show' && st.bt.out[seat] === st.bt.turn) ? '👆' : `⚫${(st.bt.hp[seat] ?? 0) - (st.bt.step === 'show' ? st.bt.fx[seat] ?? 0 : 0)}${st.bt.step === 'pick' && st.voted[seat] ? ' ✔' : ''}`; // 펼치는 동안은 결과를 미리 말하지 않는다
      else if (isBattle(kind) && st.bt.step === 'show' && (st.bt.fx[seat] === -1 || (kind === 'siege' && st.bt.fx[seat]))) mark = `❤️${(st.bt.hp[seat] ?? 0) - st.bt.fx[seat]}`; // 펼치는 동안은 결과를 미리 말하지 않는다
      else if ((kind === 'zoo' || kind === 'pinball' || kind === 'bubble') && st.bt.score[seat] !== undefined) mark = !st.span.life ? `${st.bt.score[seat].toLocaleString()}점` : isOut(st.bt, seat) ? '💔' : `❤️${st.bt.hp[seat] ?? 0}`; // 목숨제: 좁은 칸에는 하트만, 등수는 점수줄에
      else if (st.span.life && isCourse(kind)) mark = outOf(st, seat) ? '💔' : `❤️${heartsNow(st, seat)}`;
      else if (isBattle(kind)) mark = isOut(st.bt, seat) ? (kind === 'ice' ? '💦' : kind === 'snow' ? '⛄' : kind === 'siege' ? '☁️' : kind === 'duel' ? '🚪' : kind === 'zoo' ? '🐿️' : '👻') : `❤️${st.bt.hp[seat] ?? 0}`;
      else if (st.sent?.[seat] || st.res[seat] !== undefined) mark = '✔';
    }
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} variant={variant}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={(kind === 'bomb' || kind === 'wordbomb' || kind === 'draw') && st.phase === 'go' && st.holder === seat}>
        <div class="score">⭐ {(st.total[seat] ?? 0) - (showing ? st.pts[seat] ?? 0 : 0)}{st.phase === 'result' && !showing && st.pts[seat] ? <b class="plus"> +{st.pts[seat]}</b> : ''}{mark && <b class="mini-mark"> {mark}</b>}</div>
        {kind === 'duel' && st.phase === 'go' && inRound && variant === 'pod' && <Sky sky={st.bt.sky[seat]} out={isOut(st.bt, seat)} />}
        {kind === 'zoo' && !(st.s.hinder === 'off' && !st.span.life) && st.phase === 'go' && inRound && variant === 'pod' && <Load n={st.bt.load[seat]} cap={zooPlan(st.s.level).cap} out={isOut(st.bt, seat)} />}
        {(!inRound || st.proxy[seat]) && (
          <div class="dice">
            {!inRound && <span class="hint">{kind && HUMAN_ONLY.includes(kind) ? '쉬는 중' : '다음 판'}</span>}
            {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
          </div>
        )}
        {st.phase === 'result' && !showing && st.rank[seat] === 1 && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const live = st.phase === 'go' || st.phase === 'ask'; const tw = live && iPlay ? st.tw : '';
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  // 꽉 찬 판이지만 가운데와 버튼을 안 나눈다: 미니게임은 화면 전체가 놀이판이다 (.mg)
  return (
    <div class="dice-game fit-game mg">
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}판 · <GameLabel text={info ? `${info.emoji} ${info.title}` : '⚡ 미니게임 마당'} />{bd && st.phase !== 'intro' && <small class="head-bd"> {bd.emoji} {bd.title}</small>}</b>
        <span class="head-right">
          {(st.phase === 'go' || st.phase === 'ask') && st.deadline > 0 && !isCourse(kind) && !isBattle(kind) && kind !== 'bomb' && kind !== 'wordbomb' && kind !== 'bell' && kind !== 'tangram' && kind !== 'draw' && (
            <span class="timer">⏱ {Math.max(0, Math.ceil((st.deadline - now) / 1000))}</span>
          )}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} focus={(kind === 'bomb' || kind === 'wordbomb' || kind === 'draw') && st.phase === 'go' ? st.holder : undefined} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </OppRow>
      <div class={`mg-body${tw ? ` tw-${tw}` : ''}`}>{live && <TwistBar tw={st.tw} kind={kind} />}{body}{tw === 'dark' && st.phase === 'go' && <Night />}</div>
      <div class="g-me">{meSeated && seatView(meSeated[0], meSeated[1], 'bar')}</div>
      {help && <HelpSheet title="⚡ 미니게임 마당" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
