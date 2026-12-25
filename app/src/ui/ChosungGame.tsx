// 초성 퀴즈 화면: 가운데에 주제와 큰 초성 칸, 그 밑에 답 쓰는 칸. 자판이 올라오면 문제와 답 쓰는 칸만 남긴다 (keyboardRoom).
// 정답인지는 심판이 정한다. 초성이 다른 답은 보내기 전에 이 폰에서 먼저 거른다.
// 폰 하나 모드는 폰을 가운데 놓고 입으로 외친다: 외친 사람 얼굴 → 정답 → 맞았어요 · 틀렸어요.
import { GameMark } from './GameIcon';
import { useEffect, useRef, useState } from 'preact/hooks';
import { POINTS, TEXT_MAX, fits, plain, ranked, type ChosungAction, type ChosungState } from '../engine/chosung';
import { CHO_TOPICS } from '../data/chosungWords';
import type { ChatMsg, Player } from '../net/room';
import { Avatar } from './Avatar';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { useKeyboardRoom } from './keyboardRoom';
import { isStopped } from './mini/playClock';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<ChosungState, 'rng' | 'word' | 'open' | 'used' | 'npcDue' | 'wrap'>;
type Priv = { round?: number; word?: string } | null;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s; const one = s.one === 'on';
  return [
    '주제와 낱말의 첫소리가 나와요. 음식에 ㄱㅂ이면 김밥처럼, 맞는 낱말을 떠올려요.',
    one ? '폰을 가운데 놓고, 알면 먼저 외쳐요! 외친 사람 얼굴을 누르면 정답이 나와요. 맞았으면 1점이에요.'
      : s.win === 'first' ? '답을 써서 보내요. 가장 먼저 맞힌 한 사람만 1점을 받아요.' : `답을 써서 보내요. 빨리 맞힌 순서로 ${POINTS[0]}점, ${POINTS[1]}점, 그 뒤로는 ${POINTS[2]}점이에요.`,
    ...(one ? [] : ['틀려도 점수는 안 깎이니 몇 번이고 써 봐요.']),
    '같은 주제에서 초성이 같은 다른 낱말도 정답으로 쳐요.',
    s.hint === 'on' ? '시간이 반쯤 지나면 글자 하나가 열려요. 네 글자부터는 뒤에 하나 더 열려요.' : '힌트는 없어요.',
    `한 문제에 ${s.time}초, 모두 ${s.rounds}문제예요.${s.bonus === 'off' ? '' : ' 끝나면 1 · 2 · 3등이 은행에서 🪙 50 · 30 · 10을 받아요.'}`,
  ];
}

/** 초성 칸. 열린 글자는 금색 */
function Tiles(props: { hint: string; word?: string }) {
  const h = [...(props.word || props.hint)]; const first = [...props.hint]; const long = h.length > 7 ? ' long' : h.length > 4 ? ' mid' : '';
  return (
    <div class={`cq-tiles${long}${props.word ? ' done' : ''}`} style={{ '--n': Math.min(h.length, h.length > 7 ? Math.ceil(h.length / 2) : h.length) }} role="img" aria-label={props.word ? `정답 ${props.word}` : `${h.length}글자, 초성 ${h.join(' ')}`}>
      {h.map((c, i) => <span key={i} class={!props.word && /[가-힣]/.test(first[i] ?? '') ? 'on' : ''}>{c}</span>)}
    </div>
  );
}

export function ChosungGame(props: {
  state: View | null;
  priv: Priv;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: ChosungAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  useKeyboardRoom();
  const [help, setHelp] = useState(false); const [note, setNote] = useState<{ round: number; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null); const round = st?.round ?? 0; const phase = st?.phase; const iGot = st?.got[mySeat] !== undefined; const one = st?.s.one === 'on';
  // 문제가 나오면 땡. 맞힌 소리는 게임 중 연출(moments)이 낸다
  useEffect(() => { if (phase === 'play') { play('ding'); buzz(25); } if (phase !== 'play' && input.current) input.current.value = ''; }, [phase, round]);
  const was = useRef(''); useEffect(() => { const k = `${round}`; if (iGot && phase === 'play' && was.current !== k) buzz([30, 40, 60]); if (iGot) was.current = k; }, [iGot, round]);
  // 내가 보낸 답이 틀렸다고 돌아왔다
  const wrong = st?.said.filter((x) => x.seat === mySeat).at(-1); const wrongN = wrong ? `${round}:${wrong.n}` : ''; const heard = useRef(wrongN);
  useEffect(() => { if (wrongN && wrongN !== heard.current) { S.bad(); buzz(40); setNote({ round, text: `「${wrong!.text}」 아니에요. 다시!` }); } heard.current = wrongN; }, [wrongN]);

  if (!st || st.game !== 'chosung') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const nm = (x: string) => (x === mySeat && !one ? '나' : names[x] ?? '?'); const iPlay = st.participants.includes(mySeat); const topic = CHO_TOPICS.find((t) => t.id === st.topic);
  const left = Math.max(0, st.deadline - now); const sec = Math.ceil(left / 1000); const total = st.s.time * 1000;
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  if (st.phase === 'final') {
    const pts = (x: string) => st.points[x] ?? 0; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => pts(b) - pts(a));
    const rows = list.map((x) => ({ seat: x, main: `${pts(x)}점`, place: list.filter((y) => pts(y) > pts(x)).length + 1, sub: st.bonus[x] ? `은행 보너스 🪙 +${st.bonus[x]}` : undefined }));
    return <FinalBoard title="💡 초성 퀴즈" rows={rows} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }

  const order = ranked(st.got); const live = st.phase === 'play'; const known = props.priv?.round === st.round ? props.priv.word : undefined;
  const submit = (e: Event) => {
    e.preventDefault(); const el = input.current; const text = plain(el?.value); if (!el || !text || !live || iGot || isStopped()) return;
    if (!fits(st.hint, text)) { S.near(); buzz(20); setNote({ round, text: [...text].length === [...st.hint].length ? `「${text}」 초성이 달라요` : `${[...st.hint].length}글자로 써 주세요` }); el.select(); return; }
    setNote(null); play('tap'); props.onAction({ type: 'guess', text }); el.value = '';
    // 어떤 자판은 보낸 뒤에 마지막 글자를 다시 넣는다
    setTimeout(() => { if (live && el.value && text.endsWith(plain(el.value))) el.value = ''; }, 0);
  };
  const others = st.said.filter((x) => x.seat !== mySeat).slice(-3);

  let center;
  if (st.phase === 'wait') center = <div class="target-box"><div class="cup">💡</div><div>두 명 이상 모이면 시작해요</div></div>;
  else if (st.phase === 'ready') center = <div class="cq-ready"><i>{topic?.emoji}</i><b>{topic?.title}</b><span>곧 초성이 나와요</span></div>;
  else if (st.phase === 'result' || st.phase === 'judge') center = (
    <>
      <div class="cq-topic">{topic?.emoji} {topic?.title}</div>
      <Tiles hint={st.hint} word={st.answer} />
      {st.also.length > 0 && <div class="hint">이것도 정답: {st.also.join(', ')}</div>}
      {st.phase === 'judge' ? <div class="cq-line">{names[st.buzzer] ?? '?'}, 맞혔나요?</div>
        : order.length ? <ol class="cq-got">{order.slice(0, 4).map((x, i) => <li key={x}><span>{['🥇', '🥈', '🥉'][i] ?? '✅'} {nm(x)}</span>{!one && <small>{(st.got[x] / 1000).toFixed(1)}초</small>}<i>{st.gain[x] ? `+${st.gain[x]}` : ''}</i></li>)}{order.length > 4 && <li class="more">그리고 {order.length - 4}명 더</li>}</ol>
          : <div class="cq-line">아무도 못 맞혔어요</div>}
    </>
  );
  else center = (
    <>
      <div class="cq-topic">{topic?.emoji} {topic?.title}</div>
      <Tiles hint={st.hint} word={known} />
      <i class={`cq-bar${sec <= 5 ? ' hurry' : ''}`}><i style={{ transform: `scaleX(${Math.min(1, left / total)})` }} /></i>
    </>
  );

  // 답 쓰는 칸은 문제가 바뀌어도 그대로 둔다: 자판이 내려갔다 올라오지 않게
  const ask = !one && iPlay && st.phase !== 'wait' && (
    <div class="cq-ask">
      <form class="mini-ask kb-ask" onSubmit={submit}>
        <input ref={input} maxLength={TEXT_MAX + 4} aria-label="답 쓰기" placeholder={live ? (iGot ? '맞혔어요!' : '답을 써요') : st.phase === 'ready' ? '곧 나와요' : '다음 문제를 기다려요'}
          autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="send" />
        <button class="btn primary" type="submit" disabled={!live || iGot} onPointerDown={(e) => e.preventDefault()}>맞히기</button>
      </form>
      <div class="cq-note" role="status">{iGot && live ? <b class="ok">정답! {order.indexOf(mySeat) + 1}등이에요 🎉</b> : note?.round === st.round && live ? <b>{note.text}</b>
        : live && others.length ? <span>{others.map((x) => <em key={x.n}><b style={{ color: players[x.seat]?.color }}>{nm(x.seat)}</b> {x.text}</em>)}</span> : null}</div>
    </div>
  );

  let controls = null;
  if (one && st.phase !== 'wait') controls = st.phase === 'judge' ? (
    <div class="cq-judge">
      <button class="btn huge cq-no" onClick={() => { S.bad(); props.onAction({ type: 'judge', ok: false }); }}>틀렸어요</button>
      <button class="btn primary huge" onClick={() => { S.clear(); props.onAction({ type: 'judge', ok: true }); }}>맞았어요!</button>
    </div>
  ) : (
    <>
      <div class="hint">먼저 외친 사람을 눌러요</div>
      <div class="cq-faces">{st.participants.filter((x) => players[x] && !players[x].isNpc).map((x) => (
        <button key={x} class="btn" disabled={!live} onClick={() => { play('tap'); buzz(30); props.onAction({ type: 'buzz', seat: x }); }}><Avatar avatar={players[x].avatar} size={38} ring={players[x].color} /><b>{names[x]}</b></button>
      ))}</div>
      <button class="btn ghost" disabled={!live} onClick={() => { play('tap'); props.onAction({ type: 'skip' }); }}>모르겠어요, 정답 볼래요</button>
    </>
  );
  else if (!iPlay && st.phase !== 'wait') controls = <div class="hint">다음 문제부터 같이 해요</div>;

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const i = order.indexOf(seat); const gain = st.phase === 'result' ? st.gain[seat] : undefined;
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat && !one} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={(live && i >= 0) || (st.phase === 'judge' && st.buzzer === seat)}>
        <div class="score">⭐ {st.points[seat] ?? 0}{gain ? <b class="plus"> +{gain}</b> : null}</div>
        <div class="dice">{!st.participants.includes(seat) ? <span class="hint">다음 문제</span> : i >= 0 ? <span class="cq-ok">✅ {st.s.win === 'all' && !one ? `${i + 1}등` : ''}</span> : live && !one ? <span class="hint" aria-label="생각하는 중">🤔</span> : null}</div>
      </Seat>
    );
  };
  // 폰 하나 모드는 모두가 같은 화면을 보니 「내 줄」 없이 다 위에
  const opps = one ? seated : seated.filter(([seat]) => seat !== mySeat); const me = one ? undefined : seated.find(([seat]) => seat === mySeat);
  return (
    <div class={`dice-game fit-game cq${one ? ' one' : ''}`}>
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}문제 · <GameMark id="chosung" />초성 퀴즈</b>
        <span class="head-right">
          {live && <span class={`timer${sec <= 5 ? ' hurry' : ''}`}>⏱ {sec}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} all={st.phase === 'result'} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </OppRow>
      <div class={`g-mid cq-mid ${st.phase}`}>{center}{ask}</div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}</div>
      {help && <HelpSheet title="💡 초성 퀴즈" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
