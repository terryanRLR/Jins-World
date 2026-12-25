// 🤫 내 낱말을 그려 줘 화면: 주제 고르기 → 낱말 쓰기 → 그리고 맞히기 (그림 맞히기 화면을 빌려 쓴다) → 다음 주제.
// 낱말은 낸 사람 · 그리는 사람 · 맞힌 사람의 폰에만 온다 (privateView).
import { GameMark } from './GameIcon';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { READY_MS, TOPIC_MAX, WORD_MAX, cleanWord, drawable, wordOk, type MywordsAction, type MywordsState } from '../engine/mywords';
import { canDoodle } from '../engine/mini/draw';
import { DOODLE_NAMES } from '../engine/mini/doodles';
import { topicOf } from '../data/topics';
import type { ChatMsg, Player } from '../net/room';
import { Avatar } from './Avatar';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { useKeyboardRoom } from './keyboardRoom';
import { DrawAlbum, DrawGame, type PicPriv } from './mini/Draw';
import type { TableProps } from './mini/Bell';
import { isStopped } from './mini/playClock';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<MywordsState, 'rng' | 'words' | 'plan' | 'picX' | 'npcDue'>;
type Priv = { round?: number; mine?: string; owns?: boolean; pic?: PicPriv } | null;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    s.who === 'pick' ? '한 사람이 주제를 골라요. 셋 중에 고르거나 직접 써도 돼요.' : '주제가 하나 나와요.',
    '주제에 맞는 낱말을 저마다 하나씩 몰래 써요. 쓰고 싶은 아무 말이나 돼요.',
    '낱말을 섞어서 나눠 가져요. 내 낱말은 다른 사람이 그려요!',
    '한 명씩 그리고, 나머지는 무엇인지 써서 맞혀요. 글자와 숫자는 그리지 않기!',
    '빨리 맞힐수록 점수가 커요 (10 ~ 20점, 가장 먼저 맞히면 3점 더).',
    '그린 사람은 많이 맞힐수록 점수가 커요. 모두 맞히면 20점이에요.',
    '낱말을 낸 사람은 답을 아니까 그 그림은 쉬어요. 누가 맞히면 5점을 받아요.',
    '사람이 셋보다 적으면 내 낱말은 NPC가 그리고, 나는 NPC가 낸 낱말을 그려요.',
    `그리는 시간 ${s.time}초, 주제는 모두 ${s.rounds}개예요.${s.bonus === 'off' ? '' : ' 끝나면 1 · 2 · 3등이 은행에서 🪙 50 · 30 · 10을 받아요.'}`,
  ];
}
const mix = <T,>(list: T[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };

function TopicPick(p: { st: View; mine: boolean; name: string; face?: Player; onAction: (a: MywordsAction) => void }) {
  const { st, mine } = p; const input = useRef<HTMLInputElement>(null);
  if (!mine) return <div class="mini-box mw-box"><div class="mw-wait">{p.face && <Avatar avatar={p.face.avatar} size={84} ring={p.face.color} />}<b>{p.name} 님이 주제를 고르고 있어요</b><span>{st.choices.map((x) => { const t = topicOf(x); return t ? `${t.emoji} ${t.title}` : ''; }).join('  ·  ')}</span></div></div>;
  const own = (e: Event) => { e.preventDefault(); const text = input.current?.value.trim() ?? ''; if (!text || isStopped()) return; play('tap'); input.current?.blur(); p.onAction({ type: 'topic', text }); };
  return (
    <div class="mini-box mw-box">
      <div class="hint strong">주제를 골라 주세요</div>
      <div class="mw-topics">{st.choices.map((x) => { const t = topicOf(x); return t && <button key={x} class="btn big" onClick={() => { play('tap'); buzz(20); p.onAction({ type: 'topic', id: x }); }}><i>{t.emoji}</i><b>{t.title}</b></button>; })}</div>
      {st.swap && <form class="mini-ask kb-ask" onSubmit={own}><input ref={input} maxLength={TOPIC_MAX} placeholder="직접 쓰기 (보기: 아빠 하면)" aria-label="주제 직접 쓰기" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="done" /><button class="btn primary" type="submit" onPointerDown={(e) => e.preventDefault()}>이걸로</button></form>}
    </div>
  );
}

function WordWrite(p: { st: View; mine: string; me: string; names: Record<string, string>; players: Record<string, Player>; onAction: (a: MywordsAction) => void }) {
  const { st } = p; const t = topicOf(st.topic); const [edit, setEdit] = useState(!p.mine); const [note, setNote] = useState(''); const [k, setK] = useState(0); const input = useRef<HTMLInputElement>(null);
  const got = useRef(p.mine); useEffect(() => { if (p.mine && p.mine !== got.current) { setEdit(false); S.gotIt(); } got.current = p.mine; }, [p.mine]);
  // 떠오르지 않을 때 고를 낱말. 사람이 적으면 NPC 가 그릴 수 있는 것만
  const pool = useMemo(() => mix(st.swap ? t?.words ?? DOODLE_NAMES : drawable(t).length ? drawable(t) : DOODLE_NAMES.filter(canDoodle)), [st.round, st.topic, st.swap]); const n = Math.min(4, pool.length); const chips = pool.length ? Array.from({ length: n }, (_, i) => pool[(k * n + i) % pool.length]) : [];
  const send = (raw: string) => { const text = cleanWord(raw); if (isStopped()) return; const bad = wordOk(text, st.swap); if (bad) { setNote(bad); S.near(); return; } setNote(''); play('tap'); buzz(20); input.current?.blur(); if (text === p.mine) setEdit(false); p.onAction({ type: 'word', text }); };
  const waiting = st.participants.filter((x) => !st.wrote[x] && p.players[x]);
  if (p.mine && !edit) return (
    <div class="mini-box mw-box">
      <div class="mw-card"><small>내가 낸 낱말 (쉿!)</small><b>{p.mine}</b></div>
      <div class="mw-wait"><span>{waiting.length ? '아직 쓰는 사람' : '곧 시작해요!'}</span><div class="rl-faces">{waiting.map((x) => <span key={x}><Avatar avatar={p.players[x].avatar} size={44} ring={p.players[x].color} /><small>{p.names[x]}</small></span>)}</div></div>
      <button class="btn ghost" onClick={() => setEdit(true)}>다른 낱말로 바꾸기</button>
    </div>
  );
  return (
    <div class="mini-box mw-box">
      <div class="mw-title"><small>이번 주제</small><b>{t?.emoji ?? '✏️'} {st.title}</b></div>
      <div class="hint">{st.swap ? '떠오르는 낱말을 몰래 써요. 다른 사람이 그릴 거예요!' : '낱말을 하나 내요. NPC가 그릴 거예요!'}</div>
      <form class="mini-ask kb-ask" onSubmit={(e) => { e.preventDefault(); send(input.current?.value ?? ''); }}>
        <input ref={input} maxLength={WORD_MAX} defaultValue={p.mine} placeholder={`보기: ${st.swap ? t?.ex ?? '무엇이든' : chips[0] ?? '사과'}`} aria-label="낱말 쓰기" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="done" onInput={() => note && setNote('')} />
        <button class="btn primary" type="submit" onPointerDown={(e) => e.preventDefault()}>낼래요</button>
      </form>
      <div class="mw-note" role="status">{note}</div>
      <div class="mw-chips"><span>생각이 안 나면</span><div>{chips.map((w) => <button key={w} class="btn" onClick={() => send(w)}>{w}</button>)}<button class="btn ghost" aria-label="다른 낱말 보기" onClick={() => { S.flick(); setK((v) => v + 1); }}>🎲 다른 것</button></div></div>
    </div>
  );
}

export function MyWordsGame(props: {
  state: View | null; priv: Priv; players: Record<string, Player>; names: Record<string, string>; away: Record<string, boolean>; bubbles: Record<string, ChatMsg>;
  mySeat: string; hostSeat?: string; isHost: boolean; now: number; onAction: (a: MywordsAction) => void; onAgain: () => void; onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props; useKeyboardRoom(); const [help, setHelp] = useState(false); const phase = st?.phase; const priv = props.priv?.round === st?.round ? props.priv : null;
  const chooses = phase === 'topic' && st?.chooser === mySeat; useEffect(() => { if (phase === 'write' || chooses) { play('ding'); buzz([30, 40, 30]); } }, [phase, st?.round]);
  if (!st || st.game !== 'mywords') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat); const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  if (st.phase === 'final') {
    const pts = (x: string) => st.points[x] ?? 0; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => pts(b) - pts(a));
    const rows = list.map((x) => ({ seat: x, main: `${pts(x)}점`, place: list.filter((y) => pts(y) > pts(x)).length + 1, sub: st.bonus[x] ? `은행 보너스 🪙 +${st.bonus[x]}` : undefined }));
    return <FinalBoard title="🤫 내 낱말을 그려 줘" rows={rows} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}><DrawAlbum st={st} names={names} me={mySeat} /></FinalBoard>;
  }

  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000)); const act = props.onAction; const { pic } = st; let body;
  if (st.phase === 'wait') body = <div class="target-box"><div class="cup">🤫</div><div>세 명 이상 모이면 시작해요 (NPC도 돼요)</div></div>;
  else if (st.phase === 'topic') body = <TopicPick key={st.round} st={st} mine={chooses} name={names[st.chooser] ?? '?'} face={players[st.chooser]} onAction={act} />;
  else if (st.phase === 'write') body = iPlay ? <WordWrite key={st.round} st={st} mine={priv?.mine ?? ''} me={mySeat} names={names} players={players} onAction={act} /> : <div class="mini-box mw-box"><div class="mw-title"><small>이번 주제</small><b>{st.title}</b></div><div class="mw-wait"><span>모두 몰래 낱말을 쓰고 있어요</span></div></div>;
  // 그림 맞히기 화면이 읽는 것(holder · pic · deadline · goAt · participants · proxy · s.level)은 여기에도 같은 이름으로 있다
  else body = <DrawGame key={st.round} st={st as unknown as TableProps['st']} me={mySeat} players={players} names={names} priv={priv?.pic ?? null} own={{ ms: st.s.time * 1000, pickMs: READY_MS, owns: !!priv?.owns, author: st.author, base: st.base }} onAction={act as unknown as TableProps['onAction']} />;

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const gain = st.phase === 'turn' && pic.step === 'show' ? pic.gain[seat] : undefined;
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'turn' ? st.holder === seat : st.phase === 'topic' && st.chooser === seat}>
        <div class="score">⭐ {st.points[seat] ?? 0}{gain ? <b class="plus"> +{gain}</b> : null}</div>
        <div class="dice">{!st.participants.includes(seat) ? <span class="hint">다음 주제</span> : st.phase === 'write' ? <span aria-label={st.wrote[seat] ? '다 썼음' : '쓰는 중'}>{st.wrote[seat] ? '✅' : '✏️'}</span> : st.phase === 'topic' ? (st.chooser === seat ? <span aria-label="주제 고르는 중">🤔</span> : null) : st.holder === seat ? <span aria-label="그리는 사람">🖍️</span> : pic.got[seat] !== undefined ? <span aria-label="맞혔음">✅</span> : null}</div>
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat); const me = seated.find(([seat]) => seat === mySeat);
  return (
    <div class={`dice-game fit-game mg mw ${st.phase}`}>
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds} · <GameMark id="mywords" />{st.phase === 'turn' ? st.title : '내 낱말을 그려 줘'}</b>
        <span class="head-right">
          {(st.phase === 'topic' || st.phase === 'write') && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} focus={st.phase === 'turn' ? st.holder : undefined} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</OppRow>
      <div class="mg-body">{body}</div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      {help && <HelpSheet title="🤫 내 낱말을 그려 줘" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
