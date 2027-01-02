// 🤸 몸으로 말해요 화면. 낱말은 privateView 로 몸짓하는 사람과 상대 편에게만 온다. 맞히는 사람 폰에는 무대와 주제만 나온다.
// 하는 동안 누르는 폰(몸짓하는 사람 · 상대 편의 누르는 사람)은 낱말과 큰 단추 둘만 남긴다: 바닥에 내려놓고도, 멀리서도 보이게.
// 폰 하나로 할 때(one)는 늘 지금 몸짓하는 사람의 화면이다. 낱말 칸을 누르면 가려진다.
import { useEffect, useRef, useState } from 'preact/hooks';
import { LEVELS, SIDES, TWISTS, guessersOf, isTeam, passesLeft, turnPts, type BodyAction, type BodyState, type Did } from '../engine/bodytalk';
import { bodyTopic, bodyWord, topicOfWord } from '../data/bodyWords';
import { iga } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import { Avatar } from './Avatar';
import { Bubble } from './Social';
import { GameMark } from './GameIcon';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow, shortName } from './SeatStrip';
import { Doll, Stage } from './body/Doll';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { timeUp } from '../sound/bodySound';

export type BodyView = Omit<BodyState, 'rng' | 'word' | 'used'> & { hint?: string };
type Priv = { round?: number; n?: number; word?: number } | null;

export function rulesText(st: Pick<BodyView, 's'>): string[] {
  const s = st.s; const team = isTeam(st);
  return [
    '한 명만 낱말을 봐요. 말도 소리도 입 모양도 안 돼요. 몸짓으로만 알려 주면 나머지가 크게 외쳐서 맞혀요!',
    '차례가 오면 낱말을 골라요. 🌱 쉬움 1점, 🙂 보통 2점, 🔥 어려움 3점. 쉬움은 글을 몰라도 그림만 보고 할 수 있어요.',
    team ? `두 편이 번갈아 해요. 우리 편이 몸짓하면 우리 편만 맞혀요. 한 차례에 ${s.time}초예요.` : `한 차례에 ${s.time}초예요. 맞힌 사람과 몸짓한 사람이 같은 점수를 받아요.`,
    team ? '상대 편 폰에는 낱말이 같이 나와요. 그 가운데 한 명이 「맞혔어요」와 「통과」를 눌러 줘요. 몸짓하는 사람이 눌러도 돼요.' : '누가 맞히면 몸짓하는 사람이 그 얼굴을 눌러요.',
    s.pass >= 99 ? '모르겠으면 「통과」! 몇 번이든 돼요.' : s.pass ? `모르겠으면 「통과」! 한 차례에 ${s.pass}번까지예요. 말이나 소리를 냈을 때도 통과로 넘겨요.` : '통과는 없어요.',
    '잘못 눌렀으면 차례가 끝난 뒤 낱말을 눌러서 고쳐요.',
    ...(s.twist === 'on' ? ['🎭 몸짓 약속: 차례마다 「앉아서만」 같은 약속이 하나씩 나와요.'] : []),
    ...(team ? ['편의 사람 수가 달라도 차례 수는 같아요. 적은 편은 돌아가며 한 번 더 해요.'] : []),
    '폰을 바닥에 내려놓으면 낱말을 눌러서 가려요. 둘레에 부딪힐 것이 없는지 먼저 봐요.',
    'NPC는 몸짓을 못 봐서 구경만 해요.',
  ];
}

const pts = (n: number) => `+${n}점`;

export function BodyTalkGame(props: {
  state: BodyView | null; priv: Priv; players: Record<string, Player>; names: Record<string, string>; away: Record<string, boolean>; bubbles: Record<string, ChatMsg>;
  mySeat: string; hostSeat?: string; isHost: boolean; now: number; /** 폰 하나 모드 */ one?: boolean;
  onAction: (a: BodyAction) => void; onAgain: () => void; onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now, one } = props;
  const [help, setHelp] = useState(false); const [hide, setHide] = useState(false); const [peek, setPeek] = useState(0); const [fix, setFix] = useState(-1);
  const phase = st?.phase; const round = st?.round ?? 0; const iAct = !!st && st.actor === mySeat; const iPress = !!st && (iAct || st.judge === mySeat);
  const ms = st ? st.deadline - now : 0; const sec = Math.max(0, Math.ceil(ms / 1000)); const live = phase === 'play'; const n = st?.n ?? 0; const good = st?.done.filter((d) => d.ok).length ?? 0;

  // ── 소리: 누르는 폰에서만 난다 (한방에 모여 있으니 폰마다 나면 시끄럽다). 나머지는 떨림만 ──
  const loud = one || iPress;
  useEffect(() => { if (phase === 'count' && sec > 0 && sec <= 3 && loud) S.count(sec); }, [phase, phase === 'count' ? sec : 0]);
  useEffect(() => { if (live && sec > 0 && sec <= 5 && loud) S.hurry(sec); }, [live, live ? sec : 0]);
  const was = useRef({ phase: '' as string, done: 0, round: 0 });
  useEffect(() => {
    const w = was.current; const same = w.round === round;
    if (same && w.phase === 'count' && phase === 'play') { if (loud) play('beep'); buzz(60); }
    if (same && w.phase === 'play' && phase === 'review') { if (loud) timeUp(); buzz([120, 60, 120]); }
    if (phase === 'ready' && (!same || w.phase !== 'ready') && iAct) { play('ding'); buzz([30, 50, 30]); }
    if (phase === 'play' && same && (st?.done.length ?? 0) > w.done) { const ok = st!.done[st!.done.length - 1].ok; if (loud) (ok ? S.good(good) : S.near()); if (ok) buzz(30); }
    was.current = { phase: phase ?? '', done: phase === 'play' ? st?.done.length ?? 0 : 0, round };
  });
  // 가려 두고 하면 새 낱말만 잠깐 보여 준다
  const shut = useRef(hide); shut.current = hide;
  useEffect(() => { if (!live || !shut.current) return; setPeek(n); const id = setTimeout(() => setPeek(0), 3_000); return () => clearTimeout(id); }, [live, n]);
  useEffect(() => { setHide(false); setFix(-1); }, [round]);
  // 폰 하나로 할 때는 바닥에 두는 동안 화면이 꺼지면 안 된다 (방에서는 Room 이 한다)
  useEffect(() => {
    if (!one) return; let lock: { release: () => Promise<void> } | null = null; let off = false;
    const req = () => { const w = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock; if (w && document.visibilityState === 'visible') void w.request('screen').then((l) => { if (off) void l.release(); else lock = l; }).catch(() => { /* 없으면 넘어간다 */ }); };
    req(); document.addEventListener('visibilitychange', req); return () => { off = true; document.removeEventListener('visibilitychange', req); void lock?.release().catch(() => { /* 이미 풀렸다 */ }); };
  }, [one]);

  if (!st || st.game !== 'bodytalk') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const nm = (x: string) => shortName(names[x] ?? '?'); const call = (x: string) => (x === mySeat && !one ? '나' : nm(x)); const send = (a: BodyAction) => { play('tap'); buzz(20); props.onAction(a); };
  const team = isTeam(st); const iPlay = st.participants.includes(mySeat); const actor = players[st.actor]; const mySide = st.sides[mySeat]; const side = st.sides[st.actor] ?? 0;
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0)).map(([x]) => x);
  const twist = TWISTS.find((t) => t.id === st.twist); const lv = LEVELS[st.level]; const gs = guessersOf(st); const iGuess = gs.includes(mySeat);

  if (phase === 'final') {
    const pt = (x: string) => st.points[x] ?? 0; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => pt(b) - pt(a) || (st.told[b] ?? 0) - (st.told[a] ?? 0)); const all = Object.values(st.told).reduce((a, b) => a + b, 0);
    const sub = (x: string) => [team && st.sides[x] !== undefined ? `${SIDES[st.sides[x]].emoji} ${SIDES[st.sides[x]].name}` : '', st.told[x] ? `몸짓 ${st.told[x]}개` : '', st.caught[x] ? `맞힘 ${st.caught[x]}개` : ''].filter(Boolean).join(' · ');
    const rows = list.map((x) => ({ seat: x, main: `${pt(x)}점`, place: list.filter((y) => pt(y) > pt(x)).length + 1, sub: sub(x) || undefined }));
    const star = [...st.hist].sort((a, b) => b.n - a.n || b.pts - a.pts)[0];
    return (
      <FinalBoard title="🤸 몸으로 말해요" rows={rows} players={players} names={names} mySeat={one ? '' : mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}>
        <div class="bt-end">
          {team && <b>{SIDES[0].emoji} {st.score[0]} : {st.score[1]} {SIDES[1].emoji}{st.score[0] === st.score[1] ? ' 비겼어요!' : ` ${SIDES[st.score[0] > st.score[1] ? 0 : 1].name}이 이겼어요!`}</b>}
          {!team && list.length === 2 && <b>둘이서 낱말 {all}개를 통했어요!</b>}
          {star && star.n > 0 && <span>🎭 오늘의 몸짓: {nm(star.seat)}, 한 차례에 {star.n}개</span>}
        </div>
      </FinalBoard>
    );
  }

  // ── 편 칸 · 얼굴 줄 ──
  const face = (x: string, size: number, tap?: () => void) => {
    const p = players[x]; if (!p) return null; const role = phase === 'team' ? '' : x === st.actor ? '🤸' : x === st.judge ? '👆' : '';
    const inner = <><Bubble msg={props.bubbles[x]} deco={p.deco} color={p.color} /><span class="seat-avatar"><Avatar avatar={p.avatar} size={size} dim={props.away[x] || p.brb} ring={x === st.actor && phase !== 'team' ? '#ffe066' : p.color} badge={p.brb ? '🚽' : props.away[x] ? '💤' : role || undefined} /></span><small>{call(x)}</small></>;
    return tap ? <button key={x} id={`seat-${x}`} class="bt-face tap" onClick={tap} aria-label={`${nm(x)}, 눌러서 편 바꾸기`}>{inner}</button> : <span key={x} id={`seat-${x}`} class="bt-face">{inner}</span>;
  };
  const sides = (big: boolean) => (
    <div class={`bt-sides${big ? ' big' : ''}`}>
      {[0, 1].map((k) => {
        const list = st.participants.filter((x) => st.sides[x] === k); const on = phase !== 'team' && side === k; const gain = on && phase === 'review' ? turnPts(st) : 0;
        return (
          <div key={k} class={`bt-side s${k}${list.length > (big ? 2 : 3) ? ' many' : ''}${on ? ' on' : ''}${mySide === k && !one ? ' mine' : ''}`}>
            <b><span>{SIDES[k].emoji} {SIDES[k].name}</span>{!big && <i>{st.score[k]}{gain > 0 && <em> +{gain}</em>}</i>}</b>
            <div>{list.map((x) => face(x, big ? (list.length > 2 ? 40 : 50) : list.length > 3 ? 27 : 32, big && (iPlay || one) ? () => send({ type: 'move', seat: x }) : undefined))}</div>
          </div>
        );
      })}
    </div>
  );
  const pod = (x: string, variant: 'pod' | 'bar') => {
    const p = players[x]; if (!p) return null; const inn = st.participants.includes(x); const mine = st.done.filter((d) => d.ok && (d.who === x || (x === st.actor))).length * lv.pts; const gain = phase === 'review' && inn ? mine : 0;
    return (
      <Seat key={x} variant={variant} id={x} player={p} name={names[x]} me={x === mySeat && !one} host={props.hostSeat === x} away={props.away[x]} bubble={props.bubbles[x]} active={x === st.actor}>
        {inn && <div class="score">⭐ {st.points[x] ?? 0}{gain ? <b class="plus"> +{gain}</b> : null}</div>}
        <div class="dice">{!inn ? <span class="hint">{p.isNpc ? '구경 중' : '다음 차례'}</span> : x === st.actor ? <span>🤸</span> : null}</div>
      </Seat>
    );
  };

  // ── 낱말 칸 (누르는 사람 · 상대 편) ──
  const known = props.priv && props.priv.round === st.round && props.priv.n === st.n ? bodyWord(props.priv.word ?? -1) : undefined; const sees = iAct || (team && iPlay && mySide !== undefined && mySide !== side);
  const openNow = live || (phase === 'count' && ms <= 0); const covered = hide && (peek === 0 || peek !== st.n);
  const tally = <div class="bt-tally"><span class="ok">⭕ {good}</span><span>{pts(turnPts(st))}</span>{st.s.pass > 0 && st.s.pass < 99 && <span>통과 {passesLeft(st)}번 남음</span>}</div>;
  const card = () => {
    const t = known ? topicOfWord(known.id) : undefined; const long = known ? [...known.text].length : 0;
    return (
      <button class={`bt-card l${st.level}${covered ? ' shut' : ''}`} key={st.n} onClick={() => { play('tap'); if (covered) setHide(false); else setHide(true); setPeek(0); }} aria-label={covered ? '가린 낱말, 눌러서 보기' : `낱말 ${known?.text ?? ''}, 눌러서 가리기`}>
        {!known ? <b class="wait">…</b> : covered ? <><i>🙈</i><b>가렸어요</b><small>누르면 다시 보여요</small></>
          : <><span class="bt-chip">{t?.emoji} {t?.title} · {lv.pts}점</span><i>{known.emoji}</i><b class={long > 12 ? 'xs' : long > 6 ? 's' : ''}>{known.text}</b><small>🙈 누르면 가려져요</small></>}
      </button>
    );
  };
  const chips = (list: Did[]) => <div class="bt-words">{list.map((d, i) => { const w = bodyWord(d.w); return w && <span key={i} class={d.ok ? 'ok' : ''}>{d.ok ? '⭕' : '⏭'} {w.text}</span>; })}</div>;
  const promise = twist && <div class="bt-twist">{twist.emoji} 이번 약속: <b>{twist.text}</b></div>;

  let mid = null; let ctrl = null; let bare = false;
  if (phase === 'wait') mid = <Stage><Doll moving /><b class="bt-say">사람이 두 명 이상 모이면 시작해요</b><small>NPC는 몸짓을 못 봐서 구경만 해요</small></Stage>;
  else if (phase === 'team') {
    const bad = [0, 1].some((k) => st.participants.filter((x) => st.sides[x] === k).length < 2);
    const head = (k: number) => players[st.participants.find((x) => st.sides[x] === k) ?? '']?.avatar;
    mid = <Stage><b class="bt-say">어느 편 할까요?</b><div class="bt-duo">{[0, 1].map((k) => <Doll key={k} face={head(k)?.face} bg={head(k)?.bg} moving />)}</div>{sides(true)}<small>얼굴을 누르면 편이 바뀌어요</small></Stage>;
    ctrl = !iPlay && !one ? <div class="hint">다음 차례부터 같이 해요</div> : (
      <div class="bt-two">
        <button class="btn huge" onClick={() => send({ type: 'mix' })}>🔀 섞기</button>
        {props.isHost ? <button class="btn primary huge" disabled={bad} onClick={() => send({ type: 'begin' })}>{bad ? '한 편에 둘부터' : '이대로 시작!'}</button> : <div class="hint bt-wait">방장이 시작해요 ({sec})</div>}
      </div>
    );
  } else if (phase === 'ready') {
    const mayGo = iAct || (team && st.judge === mySeat && !!props.away[st.actor]);
    mid = (
      <Stage>
        <Doll face={actor?.avatar.face} bg={actor?.avatar.bg} moving={!iAct} />
        <b class="bt-say">{one ? `${nm(st.actor)} 차례! 폰을 받아요` : iAct ? '내 차례예요! 낱말을 골라요' : `${iga(nm(st.actor))} 몸짓할 차례예요`}</b>
        {one ? <small>낱말은 {nm(st.actor)}만 봐요 🙈 {team ? `${SIDES[side].name}이 맞혀요` : '나머지가 맞혀요'}</small>
          : iAct ? <small>말도 소리도 안 돼요. {team ? '우리 편이 맞혀요' : '맞힌 얼굴을 눌러 줘요'}</small>
            : iGuess ? <small>{team ? '우리 편이에요! ' : ''}몸짓을 보고 크게 외쳐요</small>
              : st.judge === mySeat ? <small>👆 이번에는 내가 눌러요. 낱말이 내 폰에도 나와요</small>
                : <small>상대 편 차례예요. 낱말이 보여도 쉿!</small>}
        {promise}
      </Stage>
    );
    ctrl = mayGo ? (
      <>
        {!iAct && <div class="hint">{iga(nm(st.actor))} 폰을 안 보고 있어요. 대신 골라 줄 수 있어요</div>}
        <div class="bt-levels">{LEVELS.map((l, i) => <button key={i} class={`btn l${i}`} onClick={() => send({ type: 'go', level: i as 0 | 1 | 2 })}><i>{l.emoji}</i><b>{l.title}</b><em>{l.pts}점</em><small>{l.say}</small></button>)}</div>
      </>
    ) : !iPlay ? <div class="hint">다음 차례부터 같이 해요</div> : <div class="hint bt-wait">{iga(nm(st.actor))} 낱말을 고르고 있어요 ({sec})</div>;
  } else if (phase === 'review') {
    const pickWho = (i: number) => { const d = st.done[i]; if (team) send({ type: 'fix', i, ok: !d.ok }); else setFix(fix === i ? -1 : i); };
    mid = (
      <div class="bt-review">
        <b class="bt-say">{good ? `${nm(st.actor)}, ${good}개 통했어요! ${pts(turnPts(st))}` : '괜찮아요, 다음에는 통할 거예요!'}</b>
        <ul>{st.done.map((d, i) => { const w = bodyWord(d.w); return w && (
          <li key={i} class={d.ok ? 'ok' : ''}>
            <button onClick={() => pickWho(i)} disabled={!iPlay && !one} aria-label={`${w.text}, ${d.ok ? '맞힘' : '못 맞힘'}, 눌러서 고치기`}><i>{w.emoji}</i><b>{w.text}</b><em>{d.ok ? (team ? '⭕' : `⭕ ${call(d.who)}`) : d.last ? '⌛ 시간 끝' : '⏭ 통과'}</em></button>
            {fix === i && <div class="bt-fix">{gs.map((x) => <button key={x} class="btn small" onClick={() => { setFix(-1); send({ type: 'fix', i, ok: true, seat: x }); }}>{call(x)}</button>)}<button class="btn small ghost" onClick={() => { setFix(-1); send({ type: 'fix', i, ok: false }); }}>못 맞혔어요</button></div>}
          </li>); })}</ul>
        <small>잘못 눌렀으면 낱말을 눌러서 고쳐요</small>
      </div>
    );
    ctrl = iPlay || one ? <button class="btn primary huge" onClick={() => send({ type: 'next' })}>{st.round >= st.total ? '결과 보기 🏆' : '다음 차례 ▶'}{one ? '' : ` (${sec})`}</button> : null;
  } else if (!openNow) { // 셋 · 둘 · 하나
    bare = sees;
    mid = <Stage dim><b class="bt-count" key={sec}>{Math.max(1, sec)}</b><small>{iAct ? '나만 보이게 폰을 돌려요' : sees ? '낱말이 곧 나와요. 쉿!' : `${nm(st.actor)}, 준비!`}</small>{promise}</Stage>;
  } else if (sees) { // 낱말을 보는 폰
    bare = true;
    mid = <div class="bt-see">{promise}{card()}{tally}</div>;
    ctrl = !iPress ? <div class="hint bt-wait">🤫 상대 편 차례예요. 낱말을 말하면 안 돼요!</div> : team ? (
      <div class="bt-press">
        <button class="btn bt-pass" disabled={!live || passesLeft(st) <= 0} onClick={() => props.onAction({ type: 'pass', n: st.n })}>통과</button>
        <button class="btn bt-hit" disabled={!live} onClick={() => props.onAction({ type: 'hit', n: st.n })}>맞혔어요!</button>
      </div>
    ) : (
      <div class="bt-press each">
        <div class={`bt-who n${Math.min(8, gs.length)}`}>{gs.map((x) => players[x] && <button key={x} class="btn bt-hit" disabled={!live} onClick={() => props.onAction({ type: 'hit', n: st.n, seat: x })} aria-label={`${iga(nm(x))} 맞혔어요`}><Avatar avatar={players[x].avatar} size={44} ring={players[x].color} /><b>{nm(x)}</b></button>)}</div>
        <button class="btn bt-pass" disabled={!live || passesLeft(st) <= 0} onClick={() => props.onAction({ type: 'pass', n: st.n })}>통과</button>
      </div>
    );
  } else { // 맞히는 폰 · 구경하는 폰
    const t = st.hint ? bodyTopic(st.hint) : undefined;
    mid = (
      <Stage>
        {t && <span class="bt-chip big">{t.emoji} {t.title}</span>}
        <Doll face={actor?.avatar.face} bg={actor?.avatar.bg} moving />
        <b class="bt-say">{iGuess ? `${nm(st.actor)}의 몸짓을 보고 외쳐요!` : `${iga(nm(st.actor))} 몸으로 말하는 중`}</b>
        {promise}
        {st.done.length > 0 && chips(st.done.slice(-3))}
      </Stage>
    );
    ctrl = tally;
  }

  const opps = one ? seated : seated.filter((x) => x !== mySeat);
  return (
    <div class={`dice-game fit-game bt ${phase}${bare ? ' bare' : ''}${one ? ' one' : ''}`}>
      <div class="round-head g-head">
        <b>{st.round > 0 ? `${st.round}/${Math.max(st.round, st.total)}차례 · ` : ''}<GameMark id="bodytalk" />몸으로 말해요</b>
        <span class="head-right">
          {live && <span class={`timer${sec <= 10 ? ' hurry' : ''}`}>⏱ {sec}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      {live && <i class={`bt-bar${sec <= 10 ? ' hurry' : ''}`}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, ms / (st.s.time * 1000)))})` }} /></i>}
      {!bare && phase !== 'team' && phase !== 'wait' && (team ? <div class="g-opps bt-row">{sides(false)}</div>
        : <OppRow n={opps.length} all={phase === 'review'} focus={st.actor} says={{ seats: opps, bubbles: props.bubbles, names, players }}>{opps.map((x) => pod(x, 'pod'))}</OppRow>)}
      <div class="g-mid">{mid}</div>
      {!bare && !team && !one && phase !== 'wait' && seated.includes(mySeat) && <div class="g-me">{pod(mySeat, 'bar')}</div>}
      <div class="g-ctrl">{ctrl}</div>
      {help && <HelpSheet title="🤸 몸으로 말해요" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
