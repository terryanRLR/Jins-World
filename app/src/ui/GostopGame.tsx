// 고스톱 화면: 가운데가 바닥, 아래가 내가 먹은 패와 손패. 손패를 누르면 가져올 바닥 패가 빛나고, 한 번 더 누르거나 「내기」로 낸다.
// 남의 손패는 장수만 보인다. 먹은 패는 모두에게 보이고, 상대 칸의 숫자를 누르면 크게 펼쳐 본다.
import { GameMark } from './GameIcon';
import { useEffect, useLayoutEffect, useMemo, useState } from 'preact/hooks';
import { needOf, turnsLeft, type GostopAction, type GostopState } from '../engine/gostop';
import { CHEONGDAN, CHODAN, GODORI, HONGDAN, SSANGPI, alike, hwaLabel, kindOf, monthOf, scoreOf, type Hwa, type HwaKind } from '../engine/gostopMath';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { LobbySheet } from './LobbyParts';
import { FinalBoard, chipRows } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { HWATU_BACK, goFace } from './hwatuArt';
import { buzz, play } from '../sound/sfx';
import * as S from '../sound/miniSound';

type View = Omit<GostopState, 'rng' | 'npcAt' | 'deck' | 'hands'> & { counts?: Record<string, number>; deckLeft?: number; hands?: Record<string, Hwa[]> };
type Priv = { round?: number; hand?: Hwa[] } | null;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s; const three = s.seats === 3;
  return [
    `${three ? '셋이면 일곱 장씩 받고 3점, 둘이면(맞고) 열 장씩 받고 7점' : '둘씩 치는 맞고예요. 열 장씩 받고 7점'}부터 이길 수 있어요. 사람이 더 많으면 판마다 돌아가며 쉬어요.`,
    '차례마다 손패를 한 장 내고 더미에서 한 장 뒤집어요. 바닥에 같은 달이 있으면 둘 다 가져와요. 없으면 바닥에 놓여요.',
    '점수가 나면 「고」나 「스톱」을 골라요. 스톱하면 이기고, 고를 하면 1점씩 더 받지만 점수를 더 내야 다시 멈출 수 있어요. 3고부터는 두 배씩!',
    '쪽(낸 것을 뒤집은 장으로 먹기) · 따닥(넉 장 한꺼번에) · 싹쓸이 · 뻑 먹기: 다른 사람 피를 한 장씩 받아요. 내가 싼 뻑을 먹으면 두 장씩.',
    '뻑: 가져오려던 달이 더미에서 또 나오면 석 장이 그대로 바닥에 남아요. 한 판에 세 번 싸면 바로 이겨요.',
    '흔들기 · 폭탄: 같은 달 석 장이 손에 있을 때. 이기면 두 배예요. 폭탄을 던지면 다음 두 번은 손패를 안 내고 뒤집기만 해도 돼요.',
    '총통: 처음 받은 패에 같은 달 넉 장이 있으면 바로 이겨요.',
    s.bak === 'on' ? '박: 이긴 사람이 피로 점수를 냈는데 내 피가 적으면 피박, 광으로 냈는데 내가 광이 없으면 광박. 저마다 두 배로 내요. 고를 부르고 지면 고박이에요.' : '박(피박 · 광박 · 고박)은 없어요.',
    ...(s.carry === 'on' ? ['아무도 못 이기면 나가리. 다음 판이 두 배예요.'] : []),
    `1점에 🪙 ${s.per}이에요.${s.cap ? ` 한 사람이 한 판에 내는 돈은 🪙 ${s.cap}까지예요.` : ''} 제한시간 ${s.time}초 (넘기면 대신 내 줘요).`,
  ];
}

/** 화투 한 장. 크기는 부모의 --hw (폭) */
export function GoCard(props: { card?: Hwa; small?: boolean; extra?: string; label?: string; onClick?: () => void; pressed?: boolean; disabled?: boolean }) {
  const { card, small } = props; const back = card === undefined; const html = useMemo(() => ({ __html: back ? HWATU_BACK : goFace(card, small) }), [card, small]);
  const cls = `hw${back ? ' back' : ''}${props.extra ? ` ${props.extra}` : ''}`; const label = props.label ?? (back ? '엎은 화투' : hwaLabel(card)); const art = <svg viewBox="0 0 60 94" aria-hidden="true" dangerouslySetInnerHTML={html} />;
  return props.onClick ? <button class={cls} aria-label={label} aria-pressed={props.pressed} disabled={props.disabled} onClick={props.onClick}>{art}</button> : <span class={cls} role="img" aria-label={label}>{art}</span>;
}

const KINDS: [HwaKind, string][] = [['gwang', '광'], ['yeol', '열'], ['tti', '띠'], ['pi', '피']];
/** 먹은 패를 광 · 열 · 띠 · 피로 나눠 겹쳐 놓는다 */
function Got(props: { cards: Hwa[]; fresh?: Hwa[]; empty?: string }) {
  const t = scoreOf(props.cards); const n: Record<HwaKind, number> = { gwang: t.gwang, yeol: t.yeol, tti: t.tti, pi: t.pi };
  if (!props.cards.length) return <div class="gs-got none">{props.empty ?? '아직 먹은 패가 없어요'}</div>;
  return <div class="gs-got">{KINDS.map(([k, name]) => { const list = props.cards.filter((c) => kindOf(c) === k); return list.length ? <span key={k} class="gs-set"><small>{name} {n[k]}</small><span class="gs-over">{list.map((c) => <span key={c}><GoCard card={c} small extra={props.fresh?.includes(c) ? 'new' : ''} /></span>)}</span></span> : null; })}</div>;
}
const TABLE: { name: string; how: string; cards: Hwa[] }[] = [
  { name: '오광 15점', how: '광 다섯 장', cards: [0, 8, 28, 40, 44] },
  { name: '사광 4점 · 삼광 3점', how: '12월 비광이 낀 삼광은 2점', cards: [0, 8, 28] },
  { name: '고도리 5점', how: '새 표시 석 장', cards: GODORI },
  { name: '홍단 3점', how: '1 · 2 · 3월 띠', cards: HONGDAN },
  { name: '청단 3점', how: '6 · 9 · 10월 띠', cards: CHEONGDAN },
  { name: '초단 3점', how: '4 · 5 · 7월 띠', cards: CHODAN },
  { name: '열끗 5장부터 1점', how: '한 장 늘 때마다 1점씩', cards: [16, 20, 36] },
  { name: '띠 5장부터 1점', how: '한 장 늘 때마다 1점씩', cards: [1, 13, 46] },
  { name: '피 10장부터 1점', how: '쌍 표시는 두 장으로 쳐요. 9월 술잔은 열끗이나 쌍피 가운데 점수가 높은 쪽', cards: [...SSANGPI, 32] },
];

export function GostopGame(props: {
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
  onAction: (a: GostopAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false); const [table, setTable] = useState(false); const [look, setLook] = useState(''); const [sel, setSel] = useState(-1); const [pick, setPick] = useState(-1); const [sent, setSent] = useState('');
  const key = st ? `${st.round}:${st.phase}:${st.turn}:${st.last?.at ?? 0}:${st.phaseAt}` : ''; const mine = !!st && st.turn === mySeat && (st.phase === 'play' || st.phase === 'pick' || st.phase === 'go');
  // 고른 것 비우기는 화면이 그려지기 전에: 그린 뒤에 하면 그 사이에 누른 카드가 지워진다
  useLayoutEffect(() => { setSel(-1); setPick(-1); }, [key, mySeat]);
  useEffect(() => { if (mine) { play('ding'); buzz([30, 50, 30]); } }, [mine, st?.phase === 'go']);

  if (!st || st.game !== 'gostop') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <FinalBoard title="🎴 고스톱" rows={chipRows(st, players)} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  const P = st.participants; const iPlay = P.includes(mySeat); const live = st.phase === 'play' || st.phase === 'pick' || st.phase === 'go'; const duo = P.length === 2; const need = needOf(P.length);
  const hand = st.phase === 'result' ? st.hands?.[mySeat] ?? [] : props.priv && props.priv.round === st.round ? props.priv.hand ?? [] : [];
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0)); const left = Math.max(0, Math.min(st.s.time, Math.ceil((st.deadline - now) / 1000)));
  const can = mine && sent !== key; const send = (a: GostopAction) => { if (!can) return; setSent(key); setTimeout(() => setSent((v) => (v === key ? '' : v)), 1500); play('tap'); buzz(30); props.onAction(a); };
  const nm = (x: string) => names[x] ?? '?';

  // ── 고른 손패 ──
  const on = (c: Hwa) => st.floor.filter((f) => monthOf(f) === monthOf(c)); const my = can && st.phase === 'play' && hand.includes(sel) ? sel : -1; const hits = my >= 0 ? on(my) : []; const same = my >= 0 ? hand.filter((c) => monthOf(c) === monthOf(my)).length : 0;
  const ask = hits.length === 2 && !alike(hits[0], hits[1]); const bomb = same === 3 && hits.length === 1; const shake = same === 3 && hits.length === 0; const go2 = (more: { shake?: boolean; bomb?: boolean; pick?: Hwa } = {}) => { if (my >= 0 && !(ask && more.pick === undefined && pick < 0)) send({ type: 'play', card: my, ...(ask ? { pick: more.pick ?? pick } : {}), ...(more.shake ? { shake: true } : {}), ...(more.bomb ? { bomb: true } : {}) }); };
  const tap = (c: Hwa) => { if (!can || st.phase !== 'play') return; if (c === my && !ask && !bomb && !shake) { go2(); return; } S.pickUp(); setPick(-1); setSel(c); };
  const tapFloor = (c: Hwa) => { if (st.phase === 'pick' && st.choice.includes(c)) send({ type: 'take', card: c }); else if (my >= 0 && hits.includes(c)) { if (ask) go2({ pick: c }); else if (!bomb) go2(); } };

  // ── 단추 ──
  const sc = scoreOf(st.got[mySeat] ?? []); const free = st.free[mySeat] ?? 0; let controls = null;
  if (mine && st.phase === 'go') {
    const g = (st.go[mySeat] ?? 0) + 1;
    controls = <><div class="hint gs-now">지금 <b>{sc.sum + g - 1}점</b> · {[...sc.parts.map((p) => `${p.name} ${p.n}`), ...(g > 1 ? [`${g - 1}고 ${g - 1}`] : [])].join(' + ')}</div><div class="gs-go"><button class="btn primary huge" disabled={!can} onClick={() => send({ type: 'go' })}>🔥 {g}고!</button><button class="btn huge" disabled={!can} onClick={() => send({ type: 'stop' })}>✋ 스톱</button></div></>;
  } else if (mine && st.phase === 'pick') controls = <><div class="hint">뒤집은 {monthOf(st.last?.flip ?? 0)}월로 무엇을 가져올까요?</div><div class="gs-two">{st.choice.map((c) => <button key={c} class="btn" aria-label={`${hwaLabel(c)} 가져오기`} disabled={!can} onClick={() => send({ type: 'take', card: c })}><GoCard card={c} small /> {hwaLabel(c).split(' ').slice(1).join(' ')}</button>)}</div></>;
  else if (mine) {
    const word = my < 0 ? (hand.length ? '내 차례예요! 낼 화투를 골라요' : '손패가 없어요. 더미를 뒤집어요') : ask ? '바닥에서 가져올 것을 골라요' : hits.length ? `${monthOf(my)}월 ${hits.length === 3 ? '넉 장을 모두' : '짝을'} 가져와요` : `바닥에 ${monthOf(my)}월이 없어서 놓고 와요`;
    controls = (
      <>
        <div class="hint">{word}</div>
        {ask ? <div class="gs-two">{hits.map((c) => <button key={c} class="btn" aria-label={`${hwaLabel(c)} 가져오기`} onClick={() => go2({ pick: c })}><GoCard card={c} small /> {hwaLabel(c).split(' ').slice(1).join(' ')}</button>)}</div>
          : bomb ? <div class="gs-go"><button class="btn primary big" onClick={() => go2({ bomb: true })}>💣 폭탄 (두 배)</button><button class="btn big" onClick={() => go2()}>한 장만</button></div>
            : shake ? <div class="gs-go"><button class="btn primary big" onClick={() => go2({ shake: true })}>🔔 흔들기 (두 배)</button><button class="btn big" onClick={() => go2()}>그냥 내기</button></div>
              : <div class="gs-go">{hand.length > 0 && <button class="btn primary big" disabled={my < 0} onClick={() => go2()}>🎴 내기</button>}{free > 0 && my < 0 && <button class={`btn big${hand.length ? '' : ' primary'}`} disabled={!can} onClick={() => send({ type: 'flip' })}>뒤집기만 ({free}번)</button>}</div>}
      </>
    );
  } else if (live) controls = <div class="hint">{iPlay ? '' : '이번 판은 쉬면서 구경해요 👀 '}{nm(st.turn)} {st.phase === 'go' ? '고민 중… 고? 스톱?' : '차례예요…'}</div>;
  else if (st.phase === 'wait') controls = <div class="hint">두 명 이상 모이면 시작해요</div>;

  // ── 가운데 ──
  const months = [...new Set(st.floor.map(monthOf))]; const l = st.last; const lit = new Set([...(st.phase === 'pick' ? st.choice : []), ...hits]);
  const said = l ? `${l.words.length ? `${l.words.join(' · ')}!` : l.took.length ? `${l.took.length}장 가져감` : '바닥에 놓음'}${l.stole.length ? ` 피 ${l.stole.length}장 받음` : ''}` : '';
  let center;
  if (st.phase === 'wait') center = <div class="target-box"><div class="cup">🎴</div><div>두 명 이상 모이면 시작해요</div></div>;
  else if (st.phase === 'result') {
    const w = st.win; center = !w ? <div class="gs-sum"><b>나가리!</b><span>아무도 점수를 못 냈어요{st.carried ? '. 다음 판은 두 배!' : ''}</span></div> : (
      <div class="gs-sum">
        <b>{nm(w.seat)} {w.points}점!</b>
        <ul>{w.parts.map((p) => <li key={p.name}>{p.name} <em>{p.n}점</em></li>)}{w.go > 0 && <li>{w.go}고 <em>+{w.go}점</em></li>}{w.mults.map((m) => <li key={m.name} class="x">{m.name} <em>× {m.x}</em></li>)}</ul>
        <Got cards={st.got[w.seat] ?? []} empty="먹은 패 없이 이겼어요" />
      </div>
    );
  } else center = (
    <>
      <div class={`gs-last${l?.words.length ? ' loud' : ''}`} key={l?.at ?? 0}>{l ? <><small>{nm(l.seat)}</small><span class="gs-two-cards">{l.played.map((c) => <GoCard key={c} card={c} small />)}<GoCard card={l.flip} small extra="flip" /></span><b>{st.phase === 'pick' ? '고르는 중…' : said}</b></> : <small>{st.carried ? `나가리 다음 판이라 ${2 ** st.carried}배! ` : ''}{nm(st.turn)}부터 시작해요</small>}</div>
      <div class="gs-floor">
        <span class="gs-deck"><GoCard label={`더미 ${st.deckLeft ?? 0}장`} /><b>{st.deckLeft ?? 0}</b></span>
        {months.map((m) => { const list = st.floor.filter((c) => monthOf(c) === m); return <span key={m} class={`gs-pile${list.length === 3 ? ' ppuk' : ''}`}>{list.map((c) => lit.has(c) ? <GoCard key={c} card={c} extra="lit" label={`${hwaLabel(c)} 가져오기`} onClick={() => tapFloor(c)} /> : <GoCard key={c} card={c} extra={l && (l.played.includes(c) || l.flip === c) ? 'new' : ''} />)}</span>; })}
      </div>
    </>
  );

  // ── 자리 ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const plays = P.includes(seat); const got = st.got[seat] ?? []; const t = scoreOf(got); const go = st.go[seat] ?? 0; const pod = variant === 'pod'; const tags = st.win?.tags[seat] ?? []; const shook = st.shook[seat] ?? [];
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} away={props.away[seat]} bubble={props.bubbles[seat]} active={live && st.turn === seat} extra={plays ? undefined : 'gs-rest'}>
        <div class="dice">
          {!plays ? <span class="hint">쉬는 중</span> : <>
            {pod && st.phase !== 'result' && <span class="oc-count"><i class="mini-backs" aria-hidden="true" />×{st.counts?.[seat] ?? 0}</span>}
            <button class="gs-pts" aria-label={`${nm(seat)} ${t.sum}점, 먹은 패 보기`} onClick={() => { play('tap'); setLook(seat); }}><b>{t.sum}점</b>{pod && <small>광{t.gwang} 열{t.yeol} 띠{t.tti} 피{t.pi}</small>}</button>
          </>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {live && plays && (go > 0 || shook.length > 0) && <div class="said gs-tag">{[go > 0 ? `🔥 ${go}고` : '', shook.length ? `🔔 ${shook.join(' · ')}월` : ''].filter(Boolean).join(' ')}</div>}
        {st.phase === 'result' && tags.length > 0 && <div class="said gs-tag bad">{tags.join(' · ')}</div>}
        <div class="score">🪙 {st.bank[seat] ? st.bank[seat].n : '—'}
          {st.phase === 'result' && st.payout[seat] !== undefined && <b class={st.payout[seat] >= 0 ? 'plus' : 'minus'}> {st.payout[seat] > 0 ? '+' : ''}{st.payout[seat]}</b>}
        </div>
        {st.phase === 'result' && st.winners.includes(seat) && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  // 치는 사람을 앞에
  const opps = seated.filter(([seat]) => seat !== mySeat).sort(([a], [b]) => Number(P.includes(b)) - Number(P.includes(a))); const me = seated.find(([seat]) => seat === mySeat); const rows = hand.length > 7 ? 2 : 1;
  return (
    <div class="dice-game fit-game gs">
      <div class="round-head g-head">
        <b>{st.round}/{st.s.rounds}판 · <GameMark id="gostop" />{duo ? '맞고' : '고스톱'}{live ? <span class="head-more"> · {need}점부터</span> : ''}</b>
        <span class="head-right">
          {live && now >= st.readyAt && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => { play('tap'); setTable(true); }}>📜 점수</button>
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <OppRow n={opps.length} focus={live ? st.turn : undefined} says={{ seats: opps.map(([seat]) => seat), bubbles: props.bubbles, names, players }}>{opps.map(([seat, p]) => seatView(seat, p, 'pod'))}</OppRow>
      <div class="g-mid">{center}<span class="sr-only" aria-live="polite">{l ? `${nm(l.seat)} ${said}` : ''}</span></div>
      <div class="g-me">
        {me && seatView(me[0], me[1], 'bar')}
        {iPlay && live && <div class="gs-mine">
          <Got cards={st.got[mySeat] ?? []} fresh={l?.seat === mySeat ? [...l.took, ...l.stole] : []} />
          <div class="gs-hand" style={{ '--n': Math.max(5, Math.ceil(hand.length / rows)), '--rows': rows }}>{hand.map((c) => <GoCard key={c} card={c} extra={`${c === my ? 'sel' : ''}${can && st.phase === 'play' && on(c).length ? ' hit' : ''}`} label={`${hwaLabel(c)}${on(c).length ? ', 바닥에 짝이 있어요' : ''}`} pressed={c === my} disabled={!can || st.phase !== 'play'} onClick={() => tap(c)} />)}</div>
        </div>}
      </div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🎴 고스톱" lines={rulesText(st)} onClose={() => setHelp(false)} />}
      {table && <LobbySheet title="📜 고스톱 점수" done="알겠어" onClose={() => setTable(false)}><ol class="hw-ranks">{TABLE.map((r) => <li key={r.name}><span class="hw-two">{r.cards.slice(0, 3).map((c) => <GoCard key={c} card={c} small />)}</span><span><b>{r.name}</b><small>{r.how}</small></span></li>)}</ol></LobbySheet>}
      {look && P.includes(look) && <LobbySheet title={`${nm(look)} · ${scoreOf(st.got[look] ?? []).sum}점`} done="닫기" onClose={() => setLook('')}><div class="gs-look"><Got cards={st.got[look] ?? []} /><p>{scoreOf(st.got[look] ?? []).parts.map((p) => `${p.name} ${p.n}점`).join(' · ') || '아직 점수가 없어요'}{turnsLeft(st, look) > 0 && live ? ` · 남은 차례 ${turnsLeft(st, look)}번` : ''}</p></div></LobbySheet>}
    </div>
  );
}
