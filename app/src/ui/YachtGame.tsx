// 요트 주사위 화면 (확장안 2-3)
// 모두 동시에: 내 주사위 다섯 개를 굴리고, 남길 주사위를 눌러 고정하고, 세 번 안에 점수표 칸을 고른다.
// 이번 차례의 남의 주사위와 칸은 모두 고를 때까지 가려져 오고, 다 고르면 「지난번」 줄로 함께 열린다.
import { GameMark } from './GameIcon';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { YachtAction, YachtState } from '../engine/yacht';
import { MAX_ROLLS, TURNS, totalWith } from '../engine/yacht';
import { BONUS, BONUS_AT, CATS, CAT_HELP, CAT_LABEL, type Cat, openCats, scoreOf, upperSum } from '../engine/yachtMath';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { HelpSheet } from './HelpSheet';
import { LobbySheet } from './LobbyParts';
import { ChipText, FinalBoard } from './FinalBoard';
import { DieFace, oppGrid } from './Table';
import { shakeInHand } from '../sound/playSound';
import { buzz, play } from '../sound/sfx';

type View = Omit<YachtState, 'rng' | 'npcAt'>;

export function rulesText(st: Pick<View, 's'>): string[] {
  const s = st.s;
  return [
    `모두 동시에 해요. 차례마다 주사위 5개를 굴리고, 남길 주사위를 눌러 두고 다시 굴려요 (세 번까지).`,
    '이번 차례의 남의 주사위와 칸은 모두 고른 뒤에 함께 열려요.',
    `굴린 뒤 점수표 칸 하나를 골라 점수를 적어요. 한 번 쓴 칸은 다시 못 써요. 12칸을 다 채우면 끝.`,
    '1~6: 그 눈의 합 · 초이스: 다섯 개 합 · 포카드: 같은 눈 4개 이상이면 합 · 풀하우스: 3개 + 2개면 합',
    `작은 줄(4개 이어짐) 15 · 큰 줄(5개 이어짐) 30 · 요트(5개 모두 같음) ${s.yachtPts}`,
    s.bonus === 'on' ? `1~6 칸 합이 ${BONUS_AT} 이상이면 보너스 +${BONUS}.` : '위쪽 보너스는 없어요.',
    '맞는 칸이 없으면 아무 칸에 0점을 적어요.',
    `차례마다 ${s.time}초. 시간이 다 되면 가장 나은 칸에 대신 적어요.`,
    `처음에 🪙 ${s.bet}씩 걸고, 끝에 합계 순위대로 나눠요 (꼴찌는 0).`,
  ];
}

function SheetTable(props: { st: View; names: Record<string, string>; mySeat: string }) {
  const { st, names } = props;
  const P = st.participants;
  return (
    <table class="yc-table">
      <thead>
        <tr><th />{P.map((x) => <th key={x} class={x === props.mySeat ? 'mine' : ''}>{(names[x] ?? '?').slice(0, 4)}</th>)}</tr>
      </thead>
      <tbody>
        {CATS.map((c) => (
          <tr key={c}>
            <th>{CAT_LABEL[c]}</th>
            {P.map((x) => {
              const v = st.players[x]?.sheet[c];
              return <td key={x} class={(st.players[x]?.last || st.shown[x]?.cat) === c ? 'last' : ''}>{v === undefined ? '' : v}</td>;
            })}
          </tr>
        ))}
        {st.s.bonus === 'on' && (
          <tr><th>보너스</th>{P.map((x) => {
            const u = upperSum(st.players[x]?.sheet ?? {});
            return <td key={x} class="hint">{u >= BONUS_AT ? `+${BONUS}` : `${u}/${BONUS_AT}`}</td>;
          })}</tr>
        )}
        <tr class="sum"><th>합계</th>{P.map((x) => <td key={x}>{totalWith(st.players[x]?.sheet ?? {}, st.s)}</td>)}</tr>
      </tbody>
    </table>
  );
}

export function YachtGame(props: {
  state: View | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: YachtAction) => void;
  onAgain: () => void;
  onLobby: () => void;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [help, setHelp] = useState(false);
  const [table, setTable] = useState(false);
  const [keep, setKeep] = useState<boolean[]>([false, false, false, false, false]);
  const me = st?.players?.[mySeat];
  // 새 차례면 남김을 비운다. 굴릴 때마다 서버가 알려 준 남김으로 맞춘다
  // 고른 것 비우기는 화면이 그려지기 전에: 그린 뒤에 하면 그 사이에 누른 카드가 지워진다
  useLayoutEffect(() => { setKeep(me?.held ?? [false, false, false, false, false]); }, [st?.turn, me?.rolls]);
  useEffect(() => { if (st?.phase === 'play' && me && !me.done && me.rolls === 0) { play('ding'); buzz([30, 50, 30]); } }, [st?.turn]);

  if (!st || st.game !== 'yacht') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const iPlay = st.participants.includes(mySeat);
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = st.ranking.filter((x) => players[x]).map((x) => ({
      seat: x, main: `${st.totals[x] ?? 0}점`,
      sub: <>{(st.payout[x] ?? 0) >= 0 ? '+' : ''}{st.payout[x] ?? 0} · <ChipText chips={st.bank[x]} /></>,
    }));
    return (
      <FinalBoard title="⛵ 요트 주사위" rows={rows} players={players} names={names} mySeat={mySeat}
        isHost={props.isHost} onAgain={props.onAgain} onLobby={props.onLobby}>
        <button class="btn ghost" onClick={() => setTable(!table)}>📋 점수표 {table ? '닫기' : '보기'}</button>
        {table && <SheetTable st={st} names={names} mySeat={mySeat} />}
      </FinalBoard>
    );
  }

  const roll = () => {
    if (!me) return;
    shakeInHand();
    buzz(30);
    props.onAction({ type: 'roll', hold: me.rolls === 0 ? [] : keep });
  };
  const pick = (c: Cat) => {
    play('tap');
    props.onAction({ type: 'score', cat: c });
  };

  // ── 내 판 ──
  let mine = null;
  let myDice = null;
  if (st.phase === 'play' && iPlay && me) {
    const open = openCats(me.sheet);
    const canRoll = !me.done && me.rolls < MAX_ROLLS && !(me.rolls > 0 && keep.every(Boolean));
    myDice = (
      <div class="yc-dice">
        {me.dice.length === 0
          ? <span class="hint">🎲 굴리기를 눌러요</span>
          : me.dice.map((d, i) => (
            <button key={i} class={`die-btn${keep[i] ? ' keep' : ''}`} disabled={me.done || me.rolls >= MAX_ROLLS}
              aria-label={`주사위 ${d}${keep[i] ? ' 남김' : ''}`}
              onClick={() => { play('tap'); const n = [...keep]; n[i] = !n[i]; setKeep(n); }}><DieFace n={d} label={false} /></button>
          ))}
      </div>
    );
    mine = (
      <div class="yc-mine">
        {!me.done && (
          <button class="btn primary big" disabled={!canRoll} onClick={roll}>
            🎲 {me.rolls === 0 ? '굴리기' : '다시 굴리기'} ({me.rolls}/{MAX_ROLLS})
          </button>
        )}
        {!me.done && me.rolls > 0 && me.rolls < MAX_ROLLS && <div class="hint">남길 주사위를 누르고 다시 굴려요. 아니면 바로 칸을 골라요</div>}
        {me.done ? (
          <div class="hint">{CAT_LABEL[me.last as Cat] ?? ''}에 적었어요. 모두 고르면 함께 열어요 🥤</div>
        ) : me.rolls > 0 && (
          <div class="yc-cats">
            {CATS.map((c) => {
              const used = me.sheet[c] !== undefined;
              const pts = c === 'yacht' && scoreOf(c, me.dice) > 0 ? st.s.yachtPts : scoreOf(c, me.dice);
              return (
                <button key={c} class={`yc-cat${used ? ' used' : pts > 0 ? ' good' : ''}`} disabled={used || !open.includes(c)}
                  title={CAT_HELP[c]} onClick={() => pick(c)}>
                  <span>{CAT_LABEL[c]}</span>
                  <b>{used ? me.sheet[c] : pts}</b>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  } else if (st.phase === 'play' || (st.phase === 'wait' && !iPlay)) {
    mine = <div class="hint">{st.phase === 'wait' ? '두 명 이상 모이면 시작해요' : '다음 판부터 같이 해요'}</div>;
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const ps = st.players[seat];
    const inGame = st.participants.includes(seat);
    // 이번 차례 주사위는 나만 보인다. 남의 칸에는 지난 차례에 낸 것을 둔다
    const past = ps && ps.dice.length === 0 ? st.shown[seat] : undefined;
    const mark = !ps || st.phase !== 'play' ? null
      : ps.done ? <span title="칸을 골랐어요">✋</span>
        : ps.rolled && ps.dice.length === 0 ? <span class="cup-closed" title="굴리고 있어요. 모두 고르면 함께 열어요">🥤</span> : null;
    return (
      <Seat key={seat} variant={variant} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} active={st.phase === 'play' && !!ps && !ps.done}>
        <div class="dice">
          {!inGame || !ps ? <span class="hint">다음 판</span>
            : past ? <span class="dice-row past">{past.dice.map((d, i) => <DieFace key={i} n={d} />)}</span>
            : ps.dice.length === 0 ? <span class="hint">…</span>
              : <span class="dice-row">{ps.dice.map((d, i) => <span key={i} class={`die-wrap${ps.held[i] ? ' hit' : ''}`}><DieFace n={d} /></span>)}</span>}
          {st.proxy[seat] && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        {ps?.done && ps.last ? <div class="said">{CAT_LABEL[ps.last as Cat]} {ps.sheet[ps.last as Cat]}</div>
          : past?.cat ? <div class="said">지난번 {CAT_LABEL[past.cat as Cat]} {past.pts}</div> : null}
        <div class="score">{ps ? `${totalWith(ps.sheet, st.s)}점` : ''}{mark && <> {mark}</>}</div>
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game yacht fit-game">
      <div class="round-head g-head">
        <b><GameMark id="yacht" />요트 주사위 · {st.turn}/{TURNS}</b>
        <span class="head-right">
          {st.phase === 'play' && <span class={`timer${left <= 10 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setTable(true)} aria-label="점수표 보기">📋</button>
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {myDice}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
      </div>
      <div class="g-ctrl">
        {mine}
      </div>
      {table && <LobbySheet title="📋 점수표" done="닫기" onClose={() => setTable(false)}><SheetTable st={st} names={names} mySeat={mySeat} /></LobbySheet>}
      {help && <HelpSheet title="⛵ 요트 주사위" lines={rulesText(st)} onClose={() => setHelp(false)} />}
    </div>
  );
}
