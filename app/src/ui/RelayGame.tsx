// 이어 그리기 화면: 그리기(InkPad) → 쓰기 → … → 그림책을 한 장씩 펼쳐 보기 → 👏 → 다음 책.
// 손에 든 책의 앞 장은 privateView 로만 온다. 시간이 다 되면 이 폰이 그리던 것 · 쓰던 것을 알아서 낸다.
import { GameMark } from './GameIcon';
import { useEffect, useRef, useState } from 'preact/hooks';
import { RELAY_INK, TEXT_MAX, cleanText, kindAt, type OpenBook, type Page, type RelayAction, type RelayState, type RelayTask } from '../engine/relay';
import { plain } from '../engine/mini/draw';
import type { ChatMsg, Player } from '../net/room';
import { Avatar } from './Avatar';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { InkPad, InkThumb, InkView, draftOf } from './InkPad';
import { useKeyboardRoom } from './keyboardRoom';
import { isStopped } from './mini/playClock';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<RelayState, 'rng' | 'words' | 'books' | 'npcDue' | 'claps'> & { seen?: OpenBook; voted?: Record<string, boolean> };
type Priv = (Partial<RelayTask> & { book?: number; clap?: number }) | null;
/** 그림 하나를 틀어 주는 시간 */
const PLAY_MS = 3_200;
/** 이번 판에 본 그림책 (이 폰에만). 끝 화면에서 다시 본다 */
let album: { key: string; books: OpenBook[] } = { key: '', books: [] };

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s; const one = s.one === 'on';
  return [
    '저마다 낱말을 하나씩 받아서 그림으로 그려요. 글자와 숫자는 쓰지 않기!',
    '다 그리면 그림책을 옆 사람에게 넘겨요. 받은 사람은 그림만 보고 무엇인지 써요.',
    '그다음 사람은 그 낱말만 보고 또 그려요. 이렇게 이어 가요.',
    '다 돌면 그림책을 한 권씩 펼쳐 봐요. 어디서 엉뚱해졌을까요?',
    '내 그림을 다음 사람이 알아보면 둘 다 ⭐ 1점이에요.',
    ...(s.cheer === 'on' && !one ? ['책마다 가장 마음에 드는 그림이나 글에 👏 하나! 받은 사람은 1점이에요.'] : []),
    one ? '폰 하나로는 시간이 안 흘러요. 한 명씩 하고 다음 사람에게 건네요.' : `그리는 시간 ${s.time}초, 쓰는 시간 ${Math.max(10, Math.round(s.time / 2))}초예요. 다 되면 그리던 데까지 내요.`,
    ...(s.bonus === 'off' ? [] : ['끝나면 1 · 2 · 3등이 은행에서 🪙 50 · 30 · 10을 받아요.']),
  ];
}

/** 사과 → 🖍️ → 토마토 → … 지금까지 펼친 길 */
function Trail(props: { book: OpenBook; names: Record<string, string> }) {
  const pages = props.book.pages ?? [];
  return <div class="rl-trail" aria-hidden="true"><b>{props.book.word}</b>{pages.map((p, i) => <span key={i}><i>→</i>{p.kind === 'draw' ? <em>🖍️</em> : <b class={p.ok ? 'ok' : 'no'}>{p.text}</b>}</span>)}</div>;
}
/** 책 한 권을 칸으로 */
function PageCell(props: { page: Page; name: string; claps?: number; on?: boolean; onClick?: () => void; disabled?: boolean }) {
  const { page } = props; const inside = <>{page.kind === 'draw' ? <InkThumb ink={page.ink ?? []} /> : <span class={`rl-word${page.ok ? ' ok' : ''}`}>{page.text}</span>}<small>{props.name}</small>{props.claps ? <em class="rl-claps">👏 {props.claps}</em> : null}</>;
  const label = page.kind === 'draw' ? `${props.name}의 그림` : `${props.name}의 글 ${page.text}`;
  return props.onClick ? <button class={`rl-cell${props.on ? ' on' : ''}`} aria-label={label} aria-pressed={!!props.on} disabled={props.disabled} onClick={props.onClick}>{inside}</button> : <figure class="rl-cell" aria-label={label}>{inside}</figure>;
}

export function RelayGame(props: {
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
  onAction: (a: RelayAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props; useKeyboardRoom();
  const [help, setHelp] = useState(false); const [sent, setSent] = useState(''); const [note, setNote] = useState(''); const [pick, setPick] = useState(''); const input = useRef<HTMLInputElement>(null);
  const phase = st?.phase; const one = st?.s.one === 'on'; const id = st ? `${st.phaseAt}:${st.step}:${mySeat}` : ''; const task = st && phase === 'work' && props.priv?.step === st.step && props.priv.kind ? props.priv : null; const done = !!st?.done[mySeat];
  const late = !!st && phase === 'work' && !one && now >= st.deadline; const act = useRef(props.onAction); act.current = props.onAction;
  const key = st ? `${st.order.join()}:${st.total}` : '';
  useEffect(() => { if (phase === 'work') { play('ding'); buzz([30, 50, 30]); setNote(''); } }, [phase === 'work' ? id : '']);
  // 시간이 다 되면 그리던 것 · 쓰던 것을 낸다
  useEffect(() => {
    if (!late || !task || done || sent === id) return;
    if (task.kind === 'draw') { const ink = draftOf(id); if (ink.length) { setSent(id); act.current({ type: 'draw', step: st!.step, ink }); } } else { const text = cleanText(input.current?.value); if (plain(text)) { setSent(id); act.current({ type: 'guess', step: st!.step, text }); } }
  }, [late, !!task, done]);
  // 본 그림책을 모아 둔다
  const seen = st?.seen; const pages = seen?.pages ?? [];
  useEffect(() => { if (phase === 'work' && album.books.length) album = { key: '', books: [] }; if (!st || !seen || pages.length < st.total) return; if (album.key !== key) album = { key, books: [] }; album.books[st.book] = { ...seen, pages }; }, [phase, st?.book, pages.length]);
  const last = pages[pages.length - 1]; const openKey = phase === 'show' ? `${st!.book}:${pages.length}` : '';
  useEffect(() => { if (last?.kind === 'guess') { if (last.ok) S.gotIt(); else S.boing(); } }, [openKey]);

  if (!st || st.game !== 'relay') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const nm = (x?: string) => (x === mySeat && !one ? '나' : names[x ?? ''] ?? '?'); const iPlay = st.participants.includes(mySeat); const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  if (st.phase === 'final') {
    const pts = (x: string) => st.points[x] ?? 0; const list = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => pts(b) - pts(a)); const books = album.key === key ? album.books.filter(Boolean) : [];
    const rows = list.map((x) => ({ seat: x, main: `${pts(x)}점`, place: list.filter((y) => pts(y) > pts(x)).length + 1, sub: [`통한 것 ${st.hits[x] ?? 0}`, st.got[x] ? `👏 ${st.got[x]}` : '', st.bonus[x] ? `🪙 +${st.bonus[x]}` : ''].filter(Boolean).join(' · ') }));
    return (
      <FinalBoard title="🖍️ 이어 그리기" rows={rows} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}>
        {books.length > 0 && <section class="rl-album" aria-label="오늘의 그림책"><h3>📖 오늘의 그림책</h3>{books.map((b, i) => <div key={i}><b>「{b.word}」 <small>{names[b.owner] ?? '?'}의 책</small></b><div class="rl-row">{b.pages.map((p, k) => <PageCell key={k} page={p} name={names[p.seat] ?? '?'} />)}</div></div>)}</section>}
      </FinalBoard>
    );
  }

  const submitInk = (ink: string[]) => { if (!ink.length || sent === id) return; play('tap'); buzz(30); setSent(id); setTimeout(() => setSent((v) => (v === id ? '' : v)), 2500); props.onAction({ type: 'draw', step: st.step, ink }); };
  const submitText = (e: Event) => {
    e.preventDefault(); const text = cleanText(input.current?.value); if (sent === id || isStopped()) return; if (!plain(text)) { setNote('무엇인지 써 주세요'); return; }
    play('tap'); buzz(20); setSent(id); setTimeout(() => setSent((v) => (v === id ? '' : v)), 2500); input.current?.blur(); props.onAction({ type: 'guess', step: st.step, text });
  };

  let center; let controls = null; const waiting = st.order.filter((x) => !st.done[x]);
  if (st.phase === 'wait') center = <div class="target-box"><div class="cup">🖍️</div><div>세 명 이상 모이면 시작해요 (NPC도 돼요)</div></div>;
  else if (st.phase === 'work' && task && !done && sent !== id) center = task.kind === 'draw' ? (
    <>
      <div class="rl-ask"><small>{st.step ? `${nm(task.from)}에게 받은 낱말` : '내 낱말'} · 글자는 쓰지 않기</small><b>{task.word}</b></div>
      <InkPad key={id} id={id} max={RELAY_INK} label={`${task.word} 그리는 곳`} onDone={submitInk} />
    </>
  ) : (
    <>
      <div class="rl-ask q"><small>{nm(task.from)}의 그림</small><b>무엇일까요?</b></div>
      <InkView key={id} ink={task.ink ?? []} label="받은 그림" ms={1_800} />
      <form class="mini-ask kb-ask rl-form" onSubmit={submitText}>
        <input ref={input} maxLength={TEXT_MAX} placeholder="보이는 대로 써요" aria-label="낱말 쓰기" autocomplete="off" autocapitalize="off" spellcheck={false} enterkeyhint="send" onInput={() => note && setNote('')} />
        <button class="btn primary" type="submit" onPointerDown={(e) => e.preventDefault()}>다 썼어요</button>
      </form>
      {note && <div class="hint" role="status">{note}</div>}
    </>
  );
  else if (st.phase === 'work') center = (
    <div class="rl-wait">
      <b>{!iPlay ? '모두 몰래 이어 가는 중이에요' : '다 했어요! 👏'}</b><span>{kindAt(st.step) === 'draw' ? '아직 그리는 사람' : '아직 쓰는 사람'}</span>
      <div class="rl-faces">{waiting.map((x) => players[x] && <span key={x}><Avatar avatar={players[x].avatar} size={44} ring={players[x].color} /><small>{names[x]}</small></span>)}</div>
    </div>
  );
  else if (seen && st.phase === 'show') {
    const at = pages.map((p) => p.kind).lastIndexOf('draw'); const pic = pages[at]; const from = at > 0 ? pages[at - 1].text : seen.word; const guess = last?.kind === 'guess' ? last : null;
    center = !pic ? <div class="rl-first" key={st.book}><i>📖</i><small>{nm(seen.owner)}의 그림책</small><b>{seen.word}</b><span>이 낱말이 어떻게 될까요?</span></div> : (
      <>
        <div class="rl-ask"><small>{nm(pic.seat)}의 그림{pic.auto ? ' (NPC가 대신)' : ''}</small><b>{from}</b></div>
        <InkView key={`${st.book}:${at}`} ink={pic.ink ?? []} label={`${names[pic.seat] ?? ''}의 그림`} ms={PLAY_MS} />
        <div class={`rl-guess${guess ? (guess.ok ? ' ok' : ' no') : ''}`} role="status">{guess ? <><small>{nm(guess.seat)}{guess.auto ? ' (NPC가 대신)' : ''}</small><b>「{guess.text}」</b><em>{guess.ok ? '통했다! 둘 다 +1' : '엉뚱해졌다!'}</em></> : <small>다음 사람은 뭐라고 썼을까요?</small>}</div>
        <Trail book={{ ...seen, pages }} names={names} />
      </>
    );
    const mine = one || seen.owner === mySeat; const nk = `n${openKey}`;
    controls = mine ? <button class="btn primary huge" disabled={sent === nk} onClick={() => { play('tap'); setSent(nk); setTimeout(() => setSent((v) => (v === nk ? '' : v)), 1500); props.onAction({ type: 'next', book: st.book, open: st.open }); }}>다음 장 ▶</button> : <div class="hint">{nm(seen.owner)}의 책이에요. 저절로 넘어가요</div>;
  } else if (seen) {
    const cheer = st.phase === 'cheer'; const count = (i: number) => Object.values(seen.claps ?? {}).filter((v) => v === i).length; const chosen = props.priv?.clap ?? (pick.startsWith(`${st.book}:`) ? Number(pick.split(':')[1]) : -1);
    center = (
      <>
        <div class="rl-ask"><small>{nm(seen.owner)}의 그림책 「{seen.word}」</small><b>{cheer ? '어느 장이 제일 좋았어요?' : Object.keys(seen.claps ?? {}).length ? '👏 받은 장이에요' : '다음 책으로 가요'}</b></div>
        <div class={`rl-grid n${pages.length}`}>{pages.map((p, i) => cheer && iPlay ? <PageCell key={i} page={p} name={nm(p.seat)} on={chosen === i} disabled={p.seat === mySeat} onClick={() => { play('tap'); buzz(20); setPick(`${st.book}:${i}`); props.onAction({ type: 'clap', book: st.book, page: i }); }} /> : <PageCell key={i} page={p} name={nm(p.seat)} claps={count(i)} />)}</div>
      </>
    );
    if (cheer) controls = <div class="hint">{!iPlay ? '모두 고르는 중이에요' : chosen >= 0 ? '👏 보냈어요. 다른 사람을 기다려요 (바꿔도 돼요)' : '마음에 드는 장을 눌러 박수를 보내요'}</div>;
  }

  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const busy = st.phase === 'work' && st.order.includes(seat);
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat && !one} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'show' && last?.seat === seat}>
        <div class="score">⭐ {st.points[seat] ?? 0}</div>
        <div class="dice">{!st.participants.includes(seat) ? <span class="hint">구경</span> : busy ? <span aria-label={st.done[seat] ? '다 했음' : '하는 중'}>{st.done[seat] ? '✅' : '✏️'}</span> : st.phase === 'cheer' && st.voted?.[seat] ? <span aria-label="박수 보냄">👏</span> : null}</div>
      </Seat>
    );
  };
  const opps = one ? seated : seated.filter(([seat]) => seat !== mySeat); const me = one ? undefined : seated.find(([seat]) => seat === mySeat); const timed = (st.phase === 'work' && !one) || st.phase === 'cheer';
  return (
    <div class={`dice-game fit-game rl ${st.phase}${task && !done && sent !== id ? ` ${task.kind}` : ''}`}>
      <div class="round-head g-head">
        <b><GameMark id="relay" />이어 그리기{st.phase === 'work' ? ` · ${st.step + 1}/${st.total}장` : seen ? ` · ${st.book + 1}/${st.order.length}권` : ''}</b>
        <span class="head-right">
          {timed && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} focus={last?.seat} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</OppRow>
      <div class="g-mid">{center}</div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}</div>
      {help && <HelpSheet title="🖍️ 이어 그리기" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
