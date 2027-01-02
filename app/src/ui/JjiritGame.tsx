// 찌릿! 통했다 화면 (규칙 engine/jjirit.ts). 쓰는 동안은 나와 짝, 그 사이의 느슨한 실. 열 때는 온 가족의 짝이 한 줄씩 차례로 이어지거나 풀린다.
// 글자 쓰기가 어려우면 「보기에서 고르기」: 그 폰만 낱말 카드로 바뀌고, 다음에도 기억한다.
// 폰 하나 모드는 폰을 가운데 놓고 짝끼리 「하나, 둘, 셋!」 하면 같이 외친다.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FACE_TOPICS, HEART_TOPICS } from '../data/heartTopics';
import { plain } from '../engine/chosung';
import {
  ALL_BONUS, COUNT_MS, LEAD_MS, OPEN_MS, POINTS, WORD_MAX, bestDuos, canVote, groupDone, openGroups, teleWord, telepathy, tidy, writers,
  type JjiritAction, type JjiritView,
} from '../engine/jjirit';
import { iga } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';
import * as Z from '../sound/zapSound';
import { Avatar } from './Avatar';
import { FinalBoard } from './FinalBoard';
import { GameMark } from './GameIcon';
import { HelpSheet } from './HelpSheet';
import { useKeyboardRoom } from './keyboardRoom';
import { isStopped, playLater, stopLater, type Later } from './mini/playClock';
import { shortName } from './SeatStrip';
import { Bubble } from './Social';
import { SeatFire } from './Streak';
import { useLongPress } from './Throw';

type Priv = { round?: number; turn?: number; word?: string } | null;

export function rulesText(st: Pick<JjiritView, 's' | 'total'>): string[] {
  const s = st.s; const again = s.again === 'on';
  if (s.one === 'on') return [
    '폰을 가운데 놓고 해요. 판마다 두 사람이 짝이 돼요.',
    '주제를 보고 속으로 떠올린 다음, 「하나, 둘, 셋!」 하면 둘이 같이 크게 말해요.',
    `같은 말을 했으면 「통했다!」를 눌러요. 첫 번에 통하면 ${POINTS[0]}점이에요.`,
    ...(again ? [`달랐으면 방금 들은 말을 떠올리면서 한 번 더! 이때 통하면 ${POINTS[1]}점이에요.`] : []),
    '비슷한 말을 봐줄지는 가족이 정해요.',
  ];
  return [
    '판마다 짝이 바뀌어요. 주제를 보고 떠오르는 낱말을 짝 몰래 써요. 소리 내어 말하기는 없기!',
    `짝도 같은 낱말을 썼으면 실이 찌릿! 첫 번에 통하면 ${POINTS[0]}점이에요.`,
    ...(again ? [`안 통했으면 서로 쓴 것을 보고 한 번 더 써요. 이때 통하면 ${POINTS[1]}점이에요.`] : []),
    `온 가족 실이 다 이어지면 모두 ${ALL_BONUS}점 더! (네 명부터)`,
    '띄어쓰기나 글자 하나 틀린 것은 같은 말로 봐요. 그래도 놓쳤으면 「봐주자!」를 둘이 눌러요. 짝이 아닌 사람이 한 명은 눌러야 해요.',
    '사람이 홀수면 한 팀은 셋이에요. 둘만 통하면 남은 한 사람이 첫소리를 보고 따라와요.',
    '글자 쓰기가 어려우면 「보기에서 고르기」를 눌러요.',
  ];
}

const CARDS_KEY = 'jw.jjcards';
const loadCards = () => { try { return localStorage.getItem(CARDS_KEY) === '1'; } catch { return false; } };
const saveCards = (on: boolean) => { try { localStorage.setItem(CARDS_KEY, on ? '1' : '0'); } catch { /* 못 적어도 된다 */ } };

// ═══ 실 ═══
export type Yarn = 'slack' | 'tight' | 'hit' | 'miss';
const ZIG = 'M0 15L10 7L21 22L33 6L45 24L57 7L69 23L80 8L90 21L100 15';
/** 두 사람 사이의 실. 칸에 맞춰 늘어난다 */
function Thread(props: { state: Yarn; children?: ComponentChildren }) {
  const { state } = props;
  return (
    <span class={`jj-yarn ${state}`} aria-hidden={props.children ? undefined : true}>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">
        {state === 'hit' ? <><path class="glow" pathLength={100} d={ZIG} fill="none" stroke="#ffd43b" stroke-width="9" stroke-opacity=".4" /><path class="core" pathLength={100} d={ZIG} fill="none" stroke="#fff3bf" stroke-width="3.6" /></>
          : state === 'miss' ? <><path class="end a" d="M0 13Q18 12 33 28" fill="none" stroke="#ff8fb1" stroke-width="3" /><path class="end b" d="M100 13Q82 12 67 28" fill="none" stroke="#ff8fb1" stroke-width="3" /></>
            : state === 'tight' ? <path class="line" d="M0 15Q50 17 100 15" fill="none" stroke="#ff8fb1" stroke-width="3" /> : <path class="line" d="M0 12Q50 34 100 12" fill="none" stroke="#ff8fb1" stroke-width="3" />}
      </svg>
      {state === 'hit' && <i class="spark" />}
      {props.children}
    </span>
  );
}

interface Table {
  players: Record<string, Player>; names: Record<string, string>; away: Record<string, boolean>; bubbles: Record<string, ChatMsg>; mySeat: string; hostSeat?: string;
}
/** 한 사람: 얼굴과 이름. id 를 붙여 두어 던지기 · 말풍선 · 승자 연출이 이 자리를 찾는다 */
function Who(props: { t: Table; seat: string; size: number; mark?: string; ring?: boolean; plus?: number; children?: ComponentChildren; plain?: boolean }) {
  const { t, seat, size } = props; const p = t.players[seat]; const press = useLongPress(seat);
  if (!p) return <div class="jj-who gone"><Avatar avatar={{ face: '👋', bg: '#868e96', acc: '' }} size={size} dim /><b>나간 사람</b>{props.children}</div>;
  const off = t.away[seat] || p.brb;
  return (
    <div class={`jj-who${seat === t.mySeat ? ' me' : ''}`} id={`seat-${seat}`}>
      <Bubble msg={t.bubbles[seat]} deco={p.deco} color={p.color} />
      <span class="jj-face" {...press}>
        {!props.plain && <SeatFire seat={seat} />}
        <Avatar avatar={p.avatar} size={size} dim={off} ring={props.ring ? '#ffe066' : p.color} badge={p.brb ? '🚽' : off ? '💤' : p.isNpc && !props.plain ? '🤖' : undefined} />
        {props.plus ? <em class="jj-plus">+{props.plus}</em> : props.mark && <i class="jj-mark">{props.mark}</i>}
      </span>
      <b style={{ color: p.color }}>{t.hostSeat === seat && <span title="방장">👑</span>}{seat === t.mySeat ? '나' : shortName(t.names[seat] ?? '?')}</b>
      {props.children}
    </div>
  );
}

/** 쓴 말 한 장. 얼굴 주제면 얼굴과 이름 */
function Word(props: { t: Table; face: boolean; text: string; open: boolean; on?: boolean }) {
  const { t, text, open } = props; const p = props.face ? t.players[text] : undefined; const long = text.length > 8 ? ' s' : text.length > 5 ? ' m' : '';
  if (!open) return <span class="jj-word back" aria-label="아직 안 열었어요">?</span>;
  if (!text) return <span class="jj-word none">못 썼어요</span>;
  return <span class={`jj-word${props.on ? ' on' : ''}${p ? ' m' : long}`}>{p ? <><Avatar avatar={p.avatar} size={24} /> {text === t.mySeat ? '나' : shortName(t.names[text] ?? '?')}</> : text}</span>;
}

/** 통한 사람끼리 붙게 줄을 세운다 */
const lined = (g: string[], hit: Record<string, number>) => [...g].sort((a, b) => (hit[b] ? 1 : 0) - (hit[a] ? 1 : 0));

/** 한 팀의 줄: 얼굴 · 말 — 실 — 말 · 얼굴 */
function Row(props: { st: JjiritView; t: Table; g: string[]; words: Record<string, string>; open: boolean; fresh?: boolean; waiting?: boolean; gain?: boolean; vote?: ComponentChildren }) {
  const { st, t, words, open } = props; const list = open ? lined(props.g, st.hit) : props.g; const face = st.kind === 'face';
  const yarn = (a: string, b: string): Yarn => (!open ? 'tight' : st.hit[a] && st.hit[b] ? 'hit' : props.waiting ? 'slack' : 'miss');
  const done = open && groupDone(props.g, st.hit);
  return (
    <li class={`jj-row n${list.length}${open ? ' open' : ''}${props.fresh ? ' fresh' : ''}${done ? ' hit' : ''}${props.g.includes(t.mySeat) ? ' mine' : ''}`}>
      {list.flatMap((x, i) => [
        i > 0 && <Thread key={`y${i}`} state={yarn(list[i - 1], x)}>{list.length === 2 && props.vote}</Thread>,
        <Who key={x} t={t} seat={x} size={list.length > 2 || st.groups.length > 3 ? 34 : 40} ring={open && !!st.hit[x]} mark={props.waiting && !st.hit[x] ? (st.done[x] ? '✅' : '✍️') : undefined}
          plus={props.gain ? st.gain[x] : undefined}>
          <Word t={t} face={face} text={words[x] ?? ''} open={open} on={!!st.hit[x]} />
        </Who>,
      ])}
      {list.length > 2 && props.vote && <div class="jj-vote">{props.vote}</div>}
    </li>
  );
}

/** 지금까지 연 팀 수. 팀마다 소리도 낸다. 늦게 들어온 폰은 이미 연 것부터 */
function useOpened(st: JjiritView | null, now: number, me: string): number {
  const live = !!st && (st.phase === 'show' || st.phase === 'result') && st.s.one !== 'on'; const key = live ? `${st.round}:${st.turn}:${st.phase}` : '';
  const [n, setN] = useState({ key: '', n: 0 });
  useEffect(() => {
    if (!live || !st) return;
    const list = openGroups(st); const went = now - st.phaseAt; const from = st.quick ? list.length : list.filter((_, i) => went >= LEAD_MS + i * OPEN_MS).length; const wait: Later[] = []; let hits = st.groups.filter((g, i) => !list.includes(i) && groupDone(g, st.hit)).length;
    setN({ key, n: from });
    list.forEach((gi, i) => {
      if (i < from) { if (groupDone(st.groups[gi], st.hit)) hits++; return; }
      wait.push(playLater(() => { setN({ key, n: i + 1 }); const g = st.groups[gi]; const on = g.filter((x) => st.hit[x]); if (on.length) { Z.zap(hits++); if (on.includes(me)) buzz([30, 40, 90]); } else { Z.snap(); if (g.includes(me)) buzz(25); } }, LEAD_MS + i * OPEN_MS - went));
    });
    return () => wait.forEach(stopLater);
  }, [key]);
  return n.key === key ? n.n : 0;
}

/** 답을 쓰거나 고르는 칸 */
function Ask(props: { st: JjiritView; t: Table; mine: string; now: number; onSay: (text: string) => void }) {
  const { st, t, mine, now } = props; const face = st.kind === 'face'; const key = `${st.round}:${st.turn}`;
  const [cards, setCards] = useState(loadCards); const [edit, setEdit] = useState(''); const [note, setNote] = useState(''); const input = useRef<HTMLInputElement>(null);
  const done = !!st.done[t.mySeat] || !!mine; const latest = useRef({ done, mine }); latest.current = { done, mine };
  useEffect(() => { setNote(''); setEdit(''); }, [key]);
  // 시간이 다 돼 가는데 보내지 않은 글이 있으면 그대로 낸다
  const typing = !face && !cards;
  useEffect(() => {
    if (!typing) return;
    const h = playLater(() => { const v = plain(input.current?.value); if (tidy(v) && v !== latest.current.mine) props.onSay(v); }, st.deadline - now - 900);
    return () => stopLater(h);
  }, [key, typing]);
  // 보기는 사람마다 다른 차례로: 「맨 앞 것」으로 통하는 일이 없게
  const order = useMemo(() => { const h = (x: string) => [...`${t.mySeat}${st.round}${x}`].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5); return face ? st.cards : [...st.cards].sort((a, b) => h(a) - h(b)); }, [key, st.cards.join()]);
  const submit = (e: Event) => {
    e.preventDefault(); const v = plain(input.current?.value).slice(0, WORD_MAX); if (isStopped()) return;
    if (!tidy(v)) { S.near(); setNote('낱말을 써 주세요'); return; }
    setNote(''); setEdit(''); play('tap'); buzz(20); props.onSay(v); input.current?.blur();
  };
  const choose = (v: string) => { if (isStopped()) return; play('tap'); buzz(20); props.onSay(v); };
  const toggle = () => { play('tap'); setCards(!cards); saveCards(!cards); };
  const flip = !face && <button class="btn small ghost jj-flip" onClick={toggle}>{cards ? '⌨️ 직접 쓰기' : '🃏 보기에서 고르기'}</button>;
  if (face) return (
    <div class="jj-ask">
      <div class="jj-faces">{order.filter((x) => t.players[x]).map((x) => (
        <button key={x} class={`btn${mine === x ? ' on' : ''}`} aria-pressed={mine === x} onClick={() => choose(x)}><Avatar avatar={t.players[x].avatar} size={40} ring={t.players[x].color} /><b>{x === t.mySeat ? '나' : shortName(t.names[x] ?? '?')}</b></button>
      ))}</div>
      <p class="jj-note" role="status">{mine ? '골랐어요! 짝을 기다려요. 다른 얼굴을 누르면 바뀌어요' : '짝도 이 사람을 고를까요?'}</p>
    </div>
  );
  if (cards) return (
    <div class="jj-ask">
      <div class="jj-cards">{order.map((w) => <button key={w} class={`btn${mine === w ? ' on' : ''}`} aria-pressed={mine === w} onClick={() => choose(w)}>{w}</button>)}</div>
      <p class="jj-note" role="status">{mine ? `「${mine}」 골랐어요! 짝을 기다려요` : '짝도 고를 것 같은 낱말을 골라요'}</p>{flip}
    </div>
  );
  if (done && mine && edit !== key) return (
    <div class="jj-ask">
      <div class="jj-sent"><b>{mine}</b><button class="btn small" onClick={() => { play('tap'); setEdit(key); }}>고치기</button></div>
      <p class="jj-note" role="status">썼어요! 짝을 기다려요</p>
    </div>
  );
  return (
    <div class="jj-ask">
      <form class="mini-ask kb-ask" onSubmit={submit}>
        <input key={key} ref={input} maxLength={WORD_MAX + 4} defaultValue={edit === key ? mine : ''} aria-label="낱말 쓰기" placeholder="떠오른 낱말" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="send" />
        <button class="btn primary" type="submit" onPointerDown={(e) => e.preventDefault()}>정했다!</button>
      </form>
      <p class="jj-note" role="status">{note || (st.turn === 2 ? '이번에는 같은 말을 쓸 수 있을까요?' : '짝도 떠올릴 것 같은 말을 써요')}</p>{flip}
    </div>
  );
}

/** 온 가족이 얼마나 통했나: 끝 화면의 아래 칸 */
function Finale(props: { st: JjiritView; t: Table }) {
  const { st, t } = props; const pct = telepathy(st.tele); const duos = bestDuos(st).filter((d) => d.seats.every((x) => t.players[x])).slice(0, 2); const nm = (x: string) => shortName(t.names[x] ?? '?');
  return (
    <div class="jj-end">
      <div class="jj-tele"><span class="jj-ring" style={{ '--p': `${pct}%` }}><b>{pct}</b></span><p><small>우리 가족 텔레파시</small><b>{teleWord(pct)}</b>{st.alls > 0 && <em>⚡ 온 가족이 다 이어진 판 {st.alls}번</em>}</p></div>
      {duos.map((d) => <div key={d.seats.join()} class="jj-duo"><Avatar avatar={t.players[d.seats[0]].avatar} size={34} ring={t.players[d.seats[0]].color} /><Thread state="hit" /><Avatar avatar={t.players[d.seats[1]].avatar} size={34} ring={t.players[d.seats[1]].color} /><p><small>오늘의 찰떡궁합</small><b>{nm(d.seats[0])} · {nm(d.seats[1])}</b></p></div>)}
    </div>
  );
}

export function JjiritGame(props: Table & {
  state: JjiritView | null; priv: Priv; isHost: boolean; now: number;
  onAction: (a: JjiritAction) => void; onAgain: () => void; onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props; const t: Table = props;
  useKeyboardRoom();
  const [help, setHelp] = useState(false); const [sent, setSent] = useState({ key: '', text: '' });
  const phase = st?.phase; const key = `${st?.round ?? 0}:${st?.turn ?? 1}`; const one = st?.s.one === 'on';
  useEffect(() => { if (phase === 'ready') Z.meet(); if (phase === 'play') { play('ding'); buzz(25); } if (one && phase === 'result' && st) { if (st.groups[0]?.some((x) => st.hit[x])) { Z.zap(0); buzz([30, 40, 90]); } else Z.snap(); } }, [phase, key]);
  // 폰 하나 모드의 하나 · 둘 · 셋
  useEffect(() => {
    if (!one || phase !== 'play' || !st) return;
    const left = st.deadline - now; const hs = [3, 2, 1].map((n) => playLater(() => { S.count(n); buzz(30); }, left - (n * COUNT_MS) / 3)); hs.push(playLater(() => { S.count(0); buzz(90); }, left)); return () => hs.forEach(stopLater);
  }, [phase, key]);
  const opened = useOpened(st, now, mySeat);
  // 온 가족이 다 이어졌다: 마지막 실까지 열린 다음에, 또는 「봐주자!」로 마지막 실이 이어졌을 때
  const tied = !!st && phase === 'result' && st.all && opened >= openGroups(st).length; const met = useRef(tied);
  useEffect(() => { if (tied && !met.current) { Z.allTied(); buzz([60, 50, 60, 50, 160]); } met.current = tied; }, [tied]);

  if (!st || st.game !== 'jjirit') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const nm = (x: string) => (x === mySeat && !one ? '나' : shortName(names[x] ?? '나간 사람'));
  if (st.phase === 'final') {
    const pts = (x: string) => st.points[x] ?? 0; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => pts(b) - pts(a));
    const rows = list.map((x) => ({ seat: x, main: `${pts(x)}점`, place: list.filter((y) => pts(y) > pts(x)).length + 1 }));
    return <FinalBoard title="💘 찌릿! 통했다" rows={rows} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}><Finale st={st} t={t} /></FinalBoard>;
  }

  const q = st.kind === 'face' ? FACE_TOPICS[st.topic] : HEART_TOPICS[st.topic]; const left = Math.max(0, st.deadline - now); const sec = Math.ceil(left / 1000);
  const gi = st.groups.findIndex((g) => g.includes(mySeat)); const my = gi >= 0 && !one ? st.groups[gi] : undefined; const mates = my?.filter((x) => x !== mySeat) ?? []; const iWrite = !one && phase === 'play' && writers(st).includes(mySeat);
  const mine = sent.key === key ? sent.text : props.priv?.round === st.round && (props.priv?.turn ?? 1) === st.turn ? props.priv?.word ?? '' : '';
  const say = (text: string) => { setSent({ key, text }); props.onAction({ type: 'say', text }); };
  const topic = q && <div class={`jj-topic${st.kind === 'face' ? ' face' : ''}`}><i aria-hidden="true">{q.emoji}</i><p>{st.kind === 'face' && <small>우리 가족 가운데 누구일까?</small>}<b>{q.q}</b></p></div>;
  /** 나와 짝. 셋이면 내가 가운데 */
  const trio = my && my.length > 2; const pair = my ? (trio ? [mates[0], mySeat, mates[1]] : [mySeat, mates[0]]) : [];
  const scene = (size: number, o: { words?: Record<string, string>; marks?: boolean }) => (
    <div class={`jj-pair n${pair.length}`}>{pair.flatMap((x, i) => [
      i > 0 && <Thread key={`y${i}`} state={st.hit[pair[i - 1]] && st.hit[x] ? 'hit' : 'slack'} />,
      <Who key={x} t={t} seat={x} size={size} mark={o.marks && !st.hit[x] ? (st.done[x] ? '✅' : '✍️') : undefined}>{o.words && <Word t={t} face={st.kind === 'face'} text={o.words[x] ?? ''} open on={!!st.hit[x]} />}</Who>,
    ])}</div>
  );
  const rest = (marks: boolean) => { const list = st.groups.filter((_, i) => i !== gi); return list.length > 0 && (
    <div class={`jj-rest${list.length > 2 ? ' many' : ''}`} aria-label="다른 짝">{list.map((g) => <div key={g.join()} class={`jj-pod n${g.length}`}>{g.flatMap((x, i) => [i > 0 && <Thread key={`y${i}`} state={st.hit[g[i - 1]] && st.hit[x] ? 'hit' : 'slack'} />, <Who key={x} t={t} seat={x} size={30} plain mark={marks && !st.hit[x] && st.done[x] ? '✅' : undefined} />])}</div>)}</div>
  ); };
  const score = my && <span class="jj-me-pts">⭐ {st.points[mySeat] ?? 0}</span>;

  let body: ComponentChildren; let ctrl: ComponentChildren = null;
  if (st.phase === 'wait') body = <div class="target-box"><div class="cup">💘</div><div>두 명 이상 모이면 시작해요</div></div>;
  else if (one) {
    const g = st.groups[0] ?? []; const hit = groupDone(g, st.hit); const bots = g.filter((x) => players[x]?.isNpc && st.words[x]);
    const count = phase === 'play' && left <= COUNT_MS ? Math.max(1, Math.ceil(left / (COUNT_MS / 3))) : 0; const over = phase === 'result';
    body = (
      <div class="jj-one">
        <div class={`jj-pair big n${g.length}`}>{g.flatMap((x, i) => [i > 0 && <Thread key={`y${i}`} state={over ? (hit ? 'hit' : 'miss') : phase === 'ready' ? 'slack' : 'tight'} />, <Who key={x} t={{ ...t, mySeat: '' }} seat={x} size={72} plus={over ? st.gain[x] : undefined} />])}</div>
        {phase === 'ready' ? <div class="jj-say"><b>이번 짝!</b><span>곧 주제가 나와요</span></div> : <>
          {topic}
          {phase === 'play' ? (count ? <div key={count} class="jj-count">{['', '셋!', '둘', '하나'][count]}</div> : <div class="jj-say"><b>{st.turn === 2 ? '한 번 더!' : '속으로 떠올려요'}</b><span>{st.turn === 2 ? '방금 들은 말을 생각하면서' : '「하나, 둘, 셋!」 하면 둘이 같이 크게!'}</span></div>)
            : phase === 'judge' ? <div class="jj-say"><b>같은 말을 했나요?</b>{bots.map((x) => <span key={x}>{iga(nm(x))} 떠올린 말: <Word t={t} face={st.kind === 'face'} text={st.words[x]} open /></span>)}</div>
              : <div class={`jj-say${hit ? ' hit' : ''}`}><b>{hit ? '찌릿! 통했다' : '이번에는 안 통했어요'}</b><span>{hit ? `두 사람 모두 ${POINTS[(st.hit[g[0]] ?? 1) - 1]}점` : '괜찮아요, 다음 짝!'}</span></div>}
        </>}
      </div>
    );
    if (phase === 'judge') ctrl = <div class="jj-judge"><button class="btn huge" onClick={() => { play('tap'); props.onAction({ type: 'judge', ok: false }); }}>달랐어요</button><button class="btn primary huge" onClick={() => props.onAction({ type: 'judge', ok: true })}>통했다!</button></div>;
    else if (over) ctrl = <button class="btn big" onClick={() => { play('tap'); props.onAction({ type: 'next' }); }}>{st.round >= st.total ? '결과 보기' : '다음 짝 →'}</button>;
    else ctrl = <div class="jj-tally">{Object.keys(st.points).filter((x) => players[x]).map((x) => <span key={x}><Avatar avatar={players[x].avatar} size={26} ring={players[x].color} /> {st.points[x]}</span>)}</div>;
  } else if (st.phase === 'ready') body = (
    <div class="jj-ready">
      {my ? <><b class="jj-big">{trio ? '이번에는 셋이 한 팀!' : `이번 짝은 ${nm(mates[0])}!`}</b>{scene(68, {})}</> : <b class="jj-big">짝이 정해졌어요</b>}
      <span class="hint">곧 주제가 나와요</span>{rest(false)}
    </div>
  );
  else if (st.phase === 'play') {
    const again = st.turn === 2; const lost = st.groups.filter((g) => !groupDone(g, st.hit));
    body = iWrite && my ? (
      <div class="jj-play">
        <div class="jj-left">{topic}{again && <div class="jj-again">{st.said[gi] ? (st.kind === 'face' ? '둘이 통했어요! 누구를 골랐을까요?' : <>둘이 통했어요! 첫소리는 <b>{st.said[gi]}</b></>) : '서로 쓴 것을 보고 한 번 더!'}</div>}{scene(again ? 44 : 54, { marks: true, words: again ? st.first : undefined })}</div>
        <div class="jj-right"><Ask st={st} t={t} mine={mine} now={now} onSay={say} />{rest(true)}</div>
      </div>
    ) : (
      <div class="jj-open">
        {topic}<div class="jj-again">{my ? '우리는 통했어요! 다른 짝을 응원해요' : '다음 판부터 같이 해요'}</div>
        <ul class="jj-board">{(again ? lost : st.groups).map((g) => <Row key={g.join()} st={st} t={t} g={g} words={again ? st.first : {}} open={again} waiting />)}</ul>
        {again && <div class="jj-rest">{st.groups.filter((g) => groupDone(g, st.hit)).map((g) => <div key={g.join()} class={`jj-pod n${g.length}`}>{g.flatMap((x, i) => [i > 0 && <Thread key={`y${i}`} state="hit" />, <Who key={x} t={t} seat={x} size={30} plain />])}</div>)}</div>}
      </div>
    );
  } else {
    const list = openGroups(st); const end = st.phase === 'result'; const all = opened >= list.length; const people = st.participants.filter((x) => players[x] && !players[x].isNpc);
    const vote = (i: number) => {
      if (!canVote(st, i) || !st.participants.includes(mySeat)) return null; const v = st.votes[i] ?? []; const on = v.includes(mySeat); const need = Math.min(2, people.length);
      return <button class={`jj-same${v.length ? ' some' : ''}`} disabled={on} onClick={() => { play('tap'); buzz(20); props.onAction({ type: 'same', g: i }); }}>{on ? `기다려요 ${v.length}/${need}` : v.length ? `봐주자! ${v.length}/${need}` : '봐주자!'}</button>;
    };
    body = (
      <div class={`jj-open${end && st.all && all ? ' all' : ''}`}>
        {topic}
        <ul class="jj-board">{st.groups.map((g, i) => { const k = list.indexOf(i); const open = k < 0 || k < opened; return <Row key={g.join()} st={st} t={t} g={g} words={st.words} open={open} fresh={k >= 0} gain={end && all} vote={open && all ? vote(i) : null} />; })}</ul>
      </div>
    );
    ctrl = !all ? null : end ? (st.all ? <div class="jj-all" role="status"><b>⚡ 온 가족 실이 다 이어졌어요!</b><span>모두 {ALL_BONUS}점 더</span></div> : <div class="hint">{my && groupDone(my, st.hit) ? '우리 짝은 통했어요! 💘' : st.groups.some((g) => canVote(st, st.groups.indexOf(g))) ? '뜻이 같은데 안 이어졌으면 「봐주자!」를 눌러요' : '다음 판에는 짝이 바뀌어요'}</div>)
      : <div class="hint">{my && groupDone(my, st.hit) ? '통했다! 안 통한 짝은 한 번 더 써요' : '잘 봐 두세요. 안 통한 짝은 한 번 더!'}</div>;
  }

  return (
    <div class={`dice-game fit-game jj ${st.phase}${one ? ' one' : ''}`}>
      <div class="round-head g-head">
        <b>{st.round}/{st.total}{one ? '번째 짝' : '판'} · <GameMark id="jjirit" />찌릿! 통했다</b>
        <span class="head-right">
          {score}
          {phase === 'play' && !(one && left <= COUNT_MS) && <span class={`timer${sec <= 5 && !one ? ' hurry' : ''}`}>⏱ {one ? Math.max(0, Math.ceil((left - COUNT_MS) / 1000)) : sec}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div class={`g-mid jj-mid ${st.phase}`}>{body}</div>
      <div class="g-ctrl">{ctrl}</div>
      {help && <HelpSheet title="💘 찌릿! 통했다" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
