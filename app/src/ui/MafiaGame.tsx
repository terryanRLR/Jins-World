// 🌙 달밤 마피아 화면
// 내가 맡은 일은 privateView 로만 받는다. 옆 사람이 볼까 봐 카드를 톡 누르면 가려진다.
// 이야기는 입으로 하고, NPC 가 알아듣게 하고 싶은 말만 단추로 한다 (의심돼요 · 믿어요 · 나 경찰인데).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BONUS, MIN_SEATS, ROLES, SAY_MAX, WIN_CITIZEN, WIN_MAFIA, isGone, living, pickError, saidToday, type MafiaAction, type MafiaState, type Role, type Say } from '../engine/mafia';
import type { ChatMsg, Player } from '../net/room';
import { WinPlate } from './WinShow';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { FinalBoard } from './FinalBoard';
import { OppRow } from './SeatStrip';
import { buzz, play } from '../sound/sfx';

export type MafiaView = Omit<MafiaState, 'rng' | 'roles' | 'picks' | 'found' | 'kept' | 'bonus' | 'npcDue'>;
type Priv = { round?: number; role?: Role; pick?: string; vote?: string; mates?: string[]; team?: Record<string, string>; found?: Record<string, boolean>; kept?: string } | null;

export function rulesText(st: Pick<MafiaView, 's'>): string[] {
  const s = st.s;
  return [
    '마을에 마피아가 숨어 있어요. 저마다 맡은 일을 몰래 받아요. 남에게 보여 주지 마세요!',
    `🌙 밤: 모두 한 사람을 고르고 눈을 감아요. 마피아는 내보낼 사람을${s.jobs === 'none' ? '' : ', 경찰은 알아볼 사람을'}${s.jobs === 'both' ? ', 의사는 지킬 사람을' : ''} 골라요. 시민도 수상한 사람을 고르니 누가 무엇인지 티가 안 나요.`,
    ...(s.jobs === 'none' ? [] : ['🔎 경찰은 고르자마자 마피아인지 알아요.']), ...(s.jobs === 'both' ? ['💉 의사가 지킨 사람은 안 떠나요. 나를 지켜도 되지만, 같은 사람을 이틀 이어서는 못 지켜요.'] : []),
    s.first === 'calm' ? '첫날 밤은 조용해요. 아무도 안 떠나요.' : '첫날 밤부터 한 사람이 떠나요.',
    `☀️ 낮: ${s.talk}초 동안 이야기해요. NPC에게도 들리게 하려면 단추로 말해요 (하루 ${SAY_MAX}번). 거짓말해도 돼요!`,
    '🗳 투표: 가장 많이 받은 한 사람이 떠나요. 같으면 아무도 안 떠나요.',
    `마피아가 다 떠나면 시민이 이겨요. 마피아가 남은 사람의 반이 되면 마피아가 이겨요.`,
    `👻 떠난 사람은 유령이 되어 마피아를 짐작해요. 투표에는 안 들어가지만 맞히면 ${BONUS.vote}점이에요.`,
    `점수: 시민이 이기면 저마다 ${WIN_CITIZEN}점, 마피아가 이기면 마피아마다 ${WIN_MAFIA}점. 덤으로 마피아에게 투표 ${BONUS.vote}점, 경찰이 찾으면 ${BONUS.find}점, 의사가 살리면 ${BONUS.save}점, 끝까지 남으면 ${BONUS.alive}점.`,
    `NPC까지 모두 ${MIN_SEATS}명부터 할 수 있어요.`,
  ];
}
const SAID: Record<string, string> = { sus: '의심돼요 🤨', trust: '믿어요 🤝', bad: '경찰인데, 마피아예요! 🔎', good: '경찰인데, 마피아 아니에요 🔎' };
export const sayText = (q: Say) => SAID[q.k === 'cop' ? (q.bad ? 'bad' : 'good') : q.k];

/** NPC 는 모두 같은 회색이라 지붕은 집마다 다르게 */
const ROOFS = ['#ff8787', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa', '#f783ac', '#38d9a9'];
const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
/** 마을 그림: 사람마다 집 한 채. 눈을 감으면 불이 꺼지고, 떠나면 빈집이 된다 */
function Village(props: { st: MafiaView; players: Record<string, Player>; names: Record<string, string> }) {
  const { st, players, names } = props; const night = st.phase === 'night' || st.phase === 'role'; const P = st.participants; const n = Math.max(1, P.length); const W = 360; const step = W / n;
  return (
    <svg class={`mf-village${night ? ' night' : ''}`} viewBox={`0 0 ${W} 118`} role="img" aria-label={night ? '밤의 마을' : '낮의 마을'} preserveAspectRatio="xMidYMax meet">
      {night ? <g><path d="M306 11 A15 15 0 1 1 292 32 A13 13 0 0 0 306 11Z" fill="#ffe9a8" />{Array.from({ length: 16 }, (_, i) => <circle key={i} cx={hash(i) * W} cy={hash(i + 40) * 46 + 4} r={0.8 + hash(i + 9)} fill="#fff" opacity={0.4 + hash(i + 3) * 0.5} />)}</g>
        : <g><circle cx="306" cy="26" r="15" fill="#ffd43b" /><g fill="#fff" opacity=".85"><ellipse cx="70" cy="24" rx="24" ry="8" /><ellipse cx="86" cy="18" rx="15" ry="9" /><ellipse cx="205" cy="32" rx="22" ry="7" /></g></g>}
      <path d={`M0 84 Q60 60 130 80 T260 76 T360 82 V118 H0Z`} fill={night ? '#1f3d3a' : '#69b36a'} /><rect y="98" width={W} height="20" fill={night ? '#17302e' : '#4f9a55'} />
      {P.map((x, i) => {
        const gone = !!st.gone[x]; const off = gone || (st.phase === 'night' && st.closed[x]); const cx = step * (i + 0.5); const w = Math.min(34, step * 0.74); const roof = gone ? '#6c757d' : players[x]?.isNpc ? ROOFS[i % ROOFS.length] : players[x]?.color ?? '#ff922b'; const lit = off ? '#2b2f45' : night ? '#ffe066' : '#d0ebff';
        return (
          <g key={x} opacity={gone ? 0.65 : 1}>
            <rect x={cx - w / 2} y="70" width={w} height="30" rx="2" fill={night ? '#8d7b68' : '#fff3df'} /><path d={`M${cx - w / 2 - 4} 71 L${cx} 52 L${cx + w / 2 + 4} 71Z`} fill={roof} stroke="rgba(0,0,0,.25)" />
            <rect x={cx - w * 0.36} y="77" width={w * 0.28} height="9" rx="1.5" fill={lit} /><rect x={cx + w * 0.08} y="77" width={w * 0.28} height="9" rx="1.5" fill={lit} /><rect x={cx - 4} y="89" width="8" height="11" rx="1.5" fill="#7a4b2a" />
            {gone && <path d={`M${cx - 9} 79 L${cx + 9} 91 M${cx + 9} 79 L${cx - 9} 91`} stroke="#495057" stroke-width="3" stroke-linecap="round" />}
            <text x={cx} y="112" text-anchor="middle" font-size={n > 6 ? 9.5 : 11} font-weight="800" fill="#fff">{(names[x] ?? '?').slice(0, n > 6 ? 4 : n > 4 ? 6 : 8)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function MafiaGame(props: {
  state: MafiaView | null;
  priv: Priv;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: MafiaAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props; const [help, setHelp] = useState(false); const [hide, setHide] = useState(false); const [aim, setAim] = useState(''); const feed = useRef<HTMLDivElement>(null);
  const phase = st?.phase;
  // 고른 것 비우기는 화면이 그려지기 전에: 그린 뒤에 하면 그 사이에 누른 카드가 지워진다
  useLayoutEffect(() => { setAim(''); }, [phase, st?.day, st?.round]);
  useEffect(() => { if (phase === 'vote' || phase === 'night') { play('ding'); buzz([30, 50, 30]); } if (phase === 'role') setHide(false); }, [phase, st?.day, st?.round]);
  const saysN = st?.says.length ?? 0; useEffect(() => { const el = feed.current; if (el) el.scrollTop = el.scrollHeight; if (saysN && phase === 'day') play('tap'); }, [saysN]);
  if (!st || st.game !== 'mafia') return <div class="center hint">게임을 준비하고 있어요…</div>;

  const P = st.participants; const iPlay = P.includes(mySeat); const priv = props.priv && props.priv.round === st.round ? props.priv : null; const role = priv?.role; const info = role ? ROLES[role] : null; const ghost = iPlay && isGone(st, mySeat); const live = living(st); const nm = (x: string) => names[x] ?? '?';
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player').sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0)); const send = (a: MafiaAction) => { play('tap'); buzz(20); props.onAction(a); };
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000)); const last = st.hist[st.hist.length - 1];
  const wasRole = (x: string) => { const g = st.gone[x]; return g?.role ? `${ROLES[g.role].emoji} ${ROLES[g.role].title}` : ''; };

  if (st.phase === 'final') {
    const rows = Object.keys(st.points).filter((x) => players[x]).sort((a, b) => (st.points[b] ?? 0) - (st.points[a] ?? 0)).map((x) => ({ seat: x, main: `${st.points[x] ?? 0}점`, note: st.reveal?.roles[x] ? `${ROLES[st.reveal.roles[x]].emoji} ${ROLES[st.reveal.roles[x]].title}` : undefined }));
    return <FinalBoard title="🌙 달밤 마피아" rows={rows} players={players} names={names} mySeat={mySeat} isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby} />;
  }

  // ── 가운데: 마을과 소식 ──
  let news = null;
  if (st.phase === 'wait') news = <div class="mf-news"><b>모두 {MIN_SEATS}명이 모이면 시작해요</b><small>가족이 모자라면 NPC를 넣어요</small></div>;
  else if (st.phase === 'role') news = <div class="mf-news"><b>맡은 일을 몰래 확인해요</b><small>마을에 마피아가 {st.count}명 숨어 있어요</small></div>;
  else if (st.phase === 'night') news = <div class="mf-news"><b>{st.day}일째 밤이에요</b><small>{st.day <= 1 && st.s.first === 'calm' ? '첫날 밤은 조용해요. 아무도 안 떠나요' : '모두 눈을 감으면 아침이 와요'}</small></div>;
  else if (st.phase === 'dawn') news = st.dawn ? <div class="mf-news big"><b>{nm(st.dawn)} 님이 밤사이 마을을 떠났어요</b>{wasRole(st.dawn) && <small>맡은 일은 {wasRole(st.dawn)}</small>}</div> : <div class="mf-news big"><b>아무도 안 떠났어요 🌅</b><small>모두 무사한 아침이에요</small></div>;
  else if (st.phase === 'verdict' && last) news = last.out ? <div class="mf-news big"><b>{nm(last.out)} 님이 투표로 떠나요</b>{wasRole(last.out) && <small>{st.gone[last.out]?.role === 'mafia' ? '마피아를 찾았어요!' : '마피아가 아니었어요…'} 맡은 일은 {wasRole(last.out)}</small>}</div> : <div class="mf-news big"><b>표가 갈려서 아무도 안 떠나요</b></div>;
  else if (st.phase === 'result' && st.reveal) news = (
    <div class="mf-news big"><b>{st.reveal.win === 'mafia' ? '🕶️ 마피아가 이겼어요!' : '🎉 시민이 이겼어요!'}</b>
      <div class="mf-roles">{P.map((x) => <span key={x} class={st.reveal!.roles[x] === 'mafia' ? 'bad' : ''}>{ROLES[st.reveal!.roles[x]]?.emoji} {nm(x)} +{st.reveal!.got[x] ?? 0}</span>)}</div>
    </div>);
  const today = st.says.filter((q) => q.day === st.day); const talkOn = st.phase === 'day' || st.phase === 'vote';
  const talk = talkOn && (
    <div class="mf-feed" ref={feed} aria-live="polite">
      {today.length === 0 ? <p class="hint">{st.phase === 'day' ? '이야기를 시작해요. 누가 수상한가요?' : '이제 투표해요'}</p> : today.map((q, i) => <p key={`${q.by}${i}`} class={q.k === 'cop' ? 'cop' : q.by === mySeat ? 'mine' : ''}><b>{nm(q.by)}:</b> <span>{nm(q.to)}, {sayText(q)}</span></p>)}
    </div>);

  // ── 내 카드 ──
  const mates = priv?.mates ?? []; const found = Object.entries(priv?.found ?? {});
  const card = info && !ghost && (
    <button class={`mf-card${role === 'mafia' && !hide ? ' bad' : ''}`} onClick={() => setHide(!hide)} aria-label={hide ? '내 카드 보기' : '내 카드 가리기'}>
      {hide ? <span>🙈 내 카드 (누르면 보여요)</span> : <><b>{info.emoji} {info.title}</b><small>{mates.length ? `동료: ${mates.map(nm).join(', ')}. ` : ''}{found.length ? found.map(([x, bad]) => `${nm(x)} ${bad ? '마피아!' : '아님'}`).join(' · ') : mates.length ? '들키지 마세요!' : info.text}</small></>}
    </button>);
  const grid = (list: string[], on: string, click: (x: string) => void, why?: (x: string) => string | null, tag?: (x: string) => string) => (
    <div class="mf-pick">{list.map((x) => { const no = why?.(x); return <button key={x} class={`btn${on === x ? ' on' : ''}`} disabled={!!no} onClick={() => click(x)}><i style={{ background: players[x]?.isNpc ? ROOFS[P.indexOf(x) % ROOFS.length] : players[x]?.color ?? '#888' }} />{x === mySeat ? '나' : nm(x)}{tag?.(x)}</button>; })}</div>);

  // ── 조작 ──
  let controls = null;
  if (!iPlay) controls = st.phase === 'day' && !mySeat ? <div class="hint strong">📱 폰을 가운데 놓고 다 같이 이야기해요</div> : st.phase !== 'result' ? <div class="hint">{mySeat ? '다음 판부터 같이 해요' : ''}</div> : null;
  else if (st.phase === 'role') controls = <>{card}{st.seen[mySeat] ? <div class="hint">다른 사람이 보는 중…</div> : <button class="btn primary big" onClick={() => { send({ type: 'seen' }); setHide(true); }}>👀 확인했어요</button>}</>;
  else if (ghost && st.phase !== 'vote' && st.phase !== 'result') controls = <div class="hint strong">👻 유령이 되었어요. 마을을 지켜봐요{wasRole(mySeat) ? '' : ' (맡은 일은 비밀!)'}</div>;
  else if (st.phase === 'night' && role) {
    const mine = priv?.pick ?? ''; const list = P.filter((x) => !st.gone[x] && (x !== mySeat || role === 'doctor')); const know = role === 'cop' && mine ? priv?.found?.[mine] : undefined;
    controls = st.closed[mySeat] ? <><div class="hint strong">😴 눈을 감았어요. {live.filter((x) => st.closed[x]).length}/{live.length}</div></> : (
      <>{card}<div class="hint strong">{ROLES[role].night}</div>
        {grid(list, mine, (x) => send({ type: 'pick', seat: x }), (x) => (role === 'cop' && mine ? '끝' : pickError({ ...st, kept: priv?.kept ?? '' }, role, mySeat, x)), (x) => { const t = Object.entries(priv?.team ?? {}).filter(([, v]) => v === x).length; return t ? ' 🕶️'.repeat(t) : ''; })}
        {know !== undefined && <div class={`mf-know${know ? ' bad' : ''}`}>🔎 {nm(mine)} 님은 {know ? '마피아예요!' : '마피아가 아니에요'}</div>}
        <button class="btn primary big" disabled={!mine} onClick={() => send({ type: 'close' })}>{mine ? '😴 눈 감기' : '한 사람을 골라요'}</button></>);
  } else if (st.phase === 'day') {
    const used = saidToday(st, mySeat); const people = live.filter((x) => x !== mySeat); const doneN = live.filter((x) => st.done[x]).length;
    controls = (
      <>{card}
        {used >= SAY_MAX ? <div class="hint">단추로 할 말은 다 했어요. 이제 입으로!</div> : aim ? <button class="btn ghost mf-back" onClick={() => setAim('')}>← {nm(aim)} 님은…</button> : grid(people, aim, (x) => { play('tap'); setAim(aim === x ? '' : x); })}
        {aim && used < SAY_MAX && <div class="mf-say">{([['sus', undefined], ['trust', undefined], ['cop', true], ['cop', false]] as [Say['k'], boolean | undefined][]).map(([k, bad]) => <button key={`${k}${bad}`} class="btn" onClick={() => { send({ type: 'say', k, seat: aim, ...(bad === undefined ? {} : { bad }) }); setAim(''); }}>{SAID[k === 'cop' ? (bad ? 'bad' : 'good') : k]}</button>)}</div>}
        {st.done[mySeat] ? <div class="hint">다른 사람이 끝내기를 기다려요 ({doneN}명 끝냄)</div> : <button class="btn big" onClick={() => send({ type: 'done' })}>🗳 이야기 끝, 투표하기</button>}
      </>);
  } else if (st.phase === 'vote') {
    const mine = priv?.vote ?? ''; controls = mine ? <div class="hint strong">🗳 {mine === '-' ? '아무도 안 고르기로 했어요' : `${nm(mine)} 님을 골랐어요`}. 다른 사람을 기다려요</div> : (
      <>{!ghost && card}<div class="hint strong">{ghost ? `👻 누가 마피아일까요? 맞히면 ${BONUS.vote}점` : '🗳 마피아라고 생각하는 사람을 골라요'}</div>{grid(live.filter((x) => x !== mySeat), '', (x) => send({ type: 'vote', seat: x }))}<button class="btn ghost" onClick={() => send({ type: 'vote', seat: '-' })}>{ghost ? '모르겠어요' : '아무도 안 보내기'}</button></>);
  } else if (st.phase === 'dawn') controls = card || null;

  // ── 자리 ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const g = st.gone[seat]; const pod = variant === 'pod'; const v = (st.phase === 'verdict' || st.phase === 'result') && last ? last.votes[seat] : ''; const got = st.phase === 'verdict' && last ? Object.values(last.votes).filter((x) => x === seat).length : 0; const r = st.phase === 'result' ? st.reveal?.roles[seat] : ''; let mark = null;
    if (!P.includes(seat)) mark = <span class="hint">다음 판</span>; else if (r) mark = <b>{ROLES[r].emoji}{pod ? '' : ` ${ROLES[r].title}`}</b>; else if (g) mark = <span aria-label="떠남">👻{g.role ? ROLES[g.role].emoji : ''}</span>;
    else if (st.phase === 'role') mark = <span aria-label={st.seen[seat] ? '확인했음' : '보는 중'}>{st.seen[seat] ? '✔' : p.isNpc ? '✔' : '⏳'}</span>; else if (st.phase === 'night') mark = <span aria-label={st.closed[seat] ? '눈 감음' : '고르는 중'}>{st.closed[seat] ? '😴' : '👀'}</span>; else if (st.phase === 'day') mark = st.done[seat] ? <span aria-label="이야기 끝">✔</span> : null; else if (st.phase === 'vote') mark = <span aria-label={st.votes[seat] ? '투표했음' : '고르는 중'}>{st.votes[seat] ? '🗳' : '⏳'}</span>; else if (got) mark = <b>🗳 {got}</b>;
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat} variant={variant} away={props.away[seat]} bubble={props.bubbles[seat]}>
        {P.includes(seat) && (st.round > 1 || st.phase === 'result') && <div class="score">⭐ {st.points[seat] ?? 0}</div>}
        {mark && <div class="dice">{mark}</div>}
        {st.phase === 'verdict' && v && <div class="said">→ {v === '-' ? '아무도' : nm(v)}</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([x]) => x !== mySeat); const me = seated.find(([x]) => x === mySeat); const title = st.phase === 'night' ? `🌙 ${st.day}일째 밤` : st.phase === 'day' ? `☀️ ${st.day}일째 낮` : st.phase === 'vote' ? `🗳 ${st.day}일째 투표` : '🌙 달밤 마피아';
  return (
    <div class={`dice-game fit-game mafia${st.phase === 'night' || st.phase === 'role' ? ' dark' : ''}`}>
      <div class="round-head g-head"><b>{st.s.rounds > 1 ? `${st.round}/${st.s.rounds}판 · ` : ''}{title}</b><span class="head-right">{!['wait', 'result', 'dawn', 'verdict'].includes(st.phase) && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}<button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button></span></div>
      <OppRow n={opps.length} all={st.phase === 'verdict' || st.phase === 'result'} says={{ seats: opps.map(([x]) => x), bubbles: props.bubbles, names, players }}>{opps.map(([x, p]) => seatView(x, p, 'pod'))}</OppRow>
      <div class={`g-mid mf-mid${talkOn ? ' talk' : ''}`}><Village st={st} players={players} names={names} />{news}{talk}</div>
      <div class="g-me">{me && seatView(me[0], me[1], 'bar')}</div>
      <div class="g-ctrl">{controls}<WinPlate /></div>
      {help && <HelpSheet title="🌙 달밤 마피아" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
