// 주사위 마당 화면 (설계안 1-1, 3-2)
import { useEffect, useState } from 'preact/hooks';
import type { DiceAction, DiceState, GuessQ } from '../engine/dice';
import { MODE_INFO, diceCount, guessChoices, guessLine } from '../engine/dice';
import { OP_LABEL, OPS, evalExpr, handOf, opValue, type Op, type Tok } from '../engine/diceMath';
import type { ChatMsg, Player } from '../net/room';
import { Seat } from './Seat';
import { DieFace, oppGrid } from './Table';
import { play } from '../sound/sfx';

export const PIPS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

type View = Omit<DiceState, 'rng'>;

function guessLabel(choice: string, dice: number): string {
  const line = guessLine(dice);
  if (/^[1-6]$/.test(choice)) return `${PIPS[Number(choice)]} ${choice}`;
  const one = dice === 1;
  return ({
    odd: '홀', even: '짝',
    high: one ? '큼 (4~6)' : `${line}보다 큼`, low: one ? '작음 (1~3)' : `${line}보다 작음`, exact: `딱 ${line}`,
    z12: '1 · 2', z34: '3 · 4', z56: '5 · 6',
  } as Record<string, string>)[choice] ?? choice;
}

function questionText(q: GuessQ, dice: number): string {
  if (dice === 1) {
    return ({
      oddeven: '홀일까, 짝일까?', highlow: '클까(4~6), 작을까(1~3)?',
      zone: '1 · 2 / 3 · 4 / 5 · 6 중 어디?', face: '무슨 눈이 나올까?',
    } as Record<GuessQ, string>)[q];
  }
  return q === 'oddeven' ? '합이 홀일까, 짝일까?' : `합이 ${guessLine(dice)}보다 클까, 작을까?`;
}

function valueLabel(st: View, d: number[]): string {
  if (d.length === 0) return '';
  if (st.s.mode === 'hand') return handOf(d).label;
  if (st.s.mode === 'big') return String(opValue((st.op || 'sum') as Op, d));
  if (st.s.mode === 'duel') return String(d[0]);
  return '';
}

function Dice(props: { dice: number[]; size?: 'small' | 'big'; win?: boolean }) {
  return (
    <span class={`dice-row ${props.size ?? 'small'}${props.win ? ' win' : ''}`}>
      {props.dice.map((d, i) => <DieFace key={i} n={d} />)}
    </span>
  );
}

function ExprBuilder(props: { dice: number[]; target: number; onSubmit: (e: Tok[]) => void }) {
  const [toks, setToks] = useState<{ t: Tok; die?: number }[]>([]);
  const used = new Set(toks.filter((x) => x.die !== undefined).map((x) => x.die));
  const expectNum = toks.length % 2 === 0;
  const expr = toks.map((x) => x.t);
  const complete = toks.length === props.dice.length * 2 - 1;
  const value = complete ? evalExpr(expr) : null;
  return (
    <div class="expr">
      <div class="expr-line">
        {toks.length === 0 ? <span class="hint">주사위를 눌러 식을 만들어요</span> : expr.join(' ')}
        {value !== null && <b> = {value}</b>}
        {value !== null && <span class="hint"> (목표까지 {Math.abs(value - props.target)})</span>}
      </div>
      <div class="expr-keys">
        {props.dice.map((d, i) => (
          <button key={i} class="key die-key" disabled={!expectNum || used.has(i)}
            onClick={() => { play('tap'); setToks([...toks, { t: d, die: i }]); }}><DieFace n={d} /></button>
        ))}
      </div>
      <div class="expr-keys">
        {OPS.map((o) => (
          <button key={String(o)} class="key" disabled={expectNum || complete}
            onClick={() => { play('tap'); setToks([...toks, { t: o }]); }}>{o}</button>
        ))}
        <button class="key" disabled={toks.length === 0} onClick={() => setToks(toks.slice(0, -1))} aria-label="하나 지우기">⌫</button>
      </div>
      <button class="btn primary big" disabled={!complete} onClick={() => props.onSubmit(expr)}>✋ 이 식으로 낼래요</button>
    </div>
  );
}

export function DiceGame(props: {
  state: View | null;
  priv: { round?: number; pick?: string | null; expr?: Tok[] | null; value?: number | null } | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: DiceAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 폰 하나 모드: 버튼 위에 차례인 사람 이름 */
  local?: boolean;
}) {
  const { state: st, players, names, mySeat, now } = props;
  const [reroll, setReroll] = useState<boolean[]>([]);
  const [help, setHelp] = useState(false);
  const me = st?.players[mySeat];
  useEffect(() => setReroll([]), [st?.round, me?.dice?.join(',')]);

  if (!st || st.game !== 'dice') return <div class="center hint">게임을 준비하고 있어요…</div>;
  const info = MODE_INFO[st.s.mode];
  const iPlay = st.participants.includes(mySeat);
  const left = Math.max(0, Math.ceil((st.deadline - now) / 1000));
  const seated = Object.entries(players).filter(([, p]) => p.role === 'player')
    .sort(([, a], [, b]) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
  const myPrivate = props.priv && props.priv.round === st.round ? props.priv : null;
  const showAll = st.phase !== 'play';
  const nDice = diceCount(st.s);
  const pot = st.pot + st.carry;
  const greed = st.s.mode === 'greed';
  const bad = st.s.bad ?? 1;
  const lastRoll = st.shared[0] ?? 0;
  const busted = greed && lastRoll === bad && st.gRolls.length > 0;

  // ── 가운데 안내 ──
  let center = null;
  if (st.s.mode === 'big' && nDice === 1) {
    center = <div class="roulette" key={`op${st.round}`}>🎲 주사위 하나 · <b>눈이 큰 사람</b>이 이겨요</div>;
  } else if (st.s.mode === 'big' && st.op) {
    center = <div class="roulette" key={`op${st.round}`}>🎰 이번 계산: <b>{OP_LABEL[st.op as Op]}</b></div>;
  } else if (greed) {
    center = (
      <div class="target-box greed">
        <div>🐷 목표 <b>{st.s.goal}</b>점 · 꽝 {PIPS[bad]}</div>
        {lastRoll > 0 ? <Dice dice={[lastRoll]} size="big" win={!busted} /> : <div class="cup">🥤</div>}
        {busted ? <b class="minus">💥 꽝! 안 멈춘 사람은 0점</b> : st.gRolls.length > 0 && <span class="hint">이번 라운드: {st.gRolls.map((v) => PIPS[v]).join(' ')}</span>}
      </div>
    );
  } else if (st.s.mode === 'duel' && st.dir) {
    center = <div class="roulette" key={`dir${st.round}`}>🎰 이번에는 <b>{st.dir === 'low' ? '⬇️ 작은 수' : '⬆️ 큰 수'}</b>가 이겨요</div>;
  } else if (st.s.mode === 'target') {
    center = (
      <div class="target-box">
        <div>🎯 목표 <b class="target">{st.target}</b></div>
        <Dice dice={st.shared} size="big" />
      </div>
    );
  } else if (st.s.mode === 'guess') {
    const q = (st.question || 'oddeven') as GuessQ;
    const sum = st.shared.reduce((a, b) => a + b, 0);
    center = (
      <div class="target-box">
        <div>🔮 {questionText(q, nDice)}</div>
        {showAll && st.shared.length > 0 ? <><Dice dice={st.shared} size="big" /> <b>{nDice === 1 ? `눈 ${sum}` : `합 ${sum}`}</b></> : <div class="cup">🥤</div>}
      </div>
    );
  } else if (st.s.mode === 'hand') {
    center = <div class="roulette">👑 세 개 같음 &gt; 연속 &gt; 한 쌍 &gt; 합</div>;
  }

  // ── 내 조작 ──
  let controls = null;
  if (greed && st.phase === 'play' && iPlay && me) {
    const who = props.local ? <b>{names[mySeat]}</b> : null;
    if (me.out === 'stop') controls = <div class="hint">✋ 저금했어요 (+{me.run ?? 0}) · 남은 사람을 지켜봐요</div>;
    else if (me.out === 'bust') controls = <div class="hint">💥 꽝… 이번 라운드는 0점. 다음 라운드를 기다려요</div>;
    else if (me.done) controls = <div class="hint">🎲 다음 굴림을 기다리는 중… (이번 라운드 {me.run ?? 0}점)</div>;
    else {
      controls = (
        <div class="my-dice">
          <div class="hint">{who} 이번 라운드 <b>{me.run ?? 0}</b>점 · 저금 {st.gTotal[mySeat] ?? 0}점 → 멈추면 {(st.gTotal[mySeat] ?? 0) + (me.run ?? 0)}점</div>
          <div class="actions">
            <button class="btn primary big" onClick={() => { play('tap'); props.onAction({ type: 'bank' }); }}>✋ 멈춤</button>
            <button class="btn big" onClick={() => { play('dice'); props.onAction({ type: 'go' }); }}>🎲 계속!</button>
          </div>
        </div>
      );
    }
  } else if (st.phase === 'play' && iPlay && me && !me.done) {
    if (st.s.mode === 'big' || st.s.mode === 'hand' || st.s.mode === 'duel') {
      if (me.dice.length === 0) {
        controls = <button class="btn primary huge" onClick={() => { play('dice'); props.onAction({ type: 'roll' }); }}>🎲 굴리기</button>;
      } else {
        // 주사위 하나는 고를 것 없이 그 하나를 다시 굴린다
        const one = me.dice.length === 1;
        const sel = me.dice.map((_, i) => one || !!reroll[i]);
        controls = (
          <div class="my-dice">
            <div class="hint">{one ? '마음에 안 들면 다시 굴려요' : '다시 굴릴 주사위를 눌러요'} · 지금 <b>{valueLabel(st, me.dice)}</b></div>
            <div class="dice-pick">
              {me.dice.map((d, i) => (
                <button key={i} class={`die-btn${sel[i] && !one ? ' sel' : ''}`} aria-label={`주사위 ${d}${sel[i] && !one ? ' 다시 굴림' : ''}`} disabled={one}
                  onClick={() => { play('tap'); const n = [...sel]; n[i] = !n[i]; setReroll(n); }}><DieFace n={d} label={false} /></button>
              ))}
            </div>
            <div class="actions">
              <button class="btn" disabled={!sel.some(Boolean)}
                onClick={() => { play('dice'); props.onAction({ type: 'reroll', keep: sel.map((x) => !x) }); }}>
                🎲 {one ? '다시 굴리기' : '고른 것 다시'} · {me.left}번
              </button>
              <button class="btn primary" onClick={() => { play('tap'); props.onAction({ type: 'stand' }); }}>✋ 이대로!</button>
            </div>
          </div>
        );
      }
    } else if (st.s.mode === 'guess') {
      const q = (st.question || 'oddeven') as GuessQ;
      const cs = guessChoices(q, nDice);
      controls = (
        <div class={`choices${cs.length > 3 ? ' grid' : ''}`}>
          {cs.map((c) => (
            <button key={c} class={`btn big ${c === 'exact' ? '' : 'primary'}`} onClick={() => { play('tap'); props.onAction({ type: 'pick', choice: c }); }}>
              {guessLabel(c, nDice)}{c === 'exact' ? ' 🎯' : ''}
            </button>
          ))}
        </div>
      );
    } else {
      controls = <ExprBuilder dice={st.shared} target={st.target} onSubmit={(e) => { play('tap'); props.onAction({ type: 'submit', expr: e }); }} />;
    }
  } else if (st.phase === 'play' && iPlay) {
    const mine = myPrivate?.pick ? `내 답: ${guessLabel(myPrivate.pick, nDice)} · `
      : myPrivate?.expr ? `내 식: ${myPrivate.expr.join(' ')} = ${myPrivate.value} · ` : '';
    controls = <div class="hint">{mine}다른 사람을 기다리는 중…</div>;
  } else if (st.phase === 'play') {
    controls = <div class="hint">다음 라운드부터 같이 해요</div>;
  }

  // ── 결과 줄 ──
  let resultLine = null;
  if (st.phase === 'tiebreak') resultLine = <div class="result-line">동점! {st.tie.map((x) => names[x]).join(' · ')} 한 번 더 굴려요 🎲</div>;
  if (st.phase === 'result' && greed) {
    resultLine = st.winners.length === 0
      ? <div class="result-line">이번 라운드는 아무도 저금 못 했어요 🐷</div>
      : <div class="result-line">🏆 이번 라운드 최고 저금: {st.winners.map((w) => `${names[w] ?? '?'} +${st.players[w]?.run ?? 0}`).join(' · ')}</div>;
  } else if (st.phase === 'result') {
    resultLine = st.winners.length === 0
      ? <div class="result-line">아무도 못 이겼어요 · 🪙 {st.carry} 이월!</div>
      : <div class="result-line">🏆 {st.winners.map((w) => `${names[w] ?? '?'} +${st.payout[w] ?? 0}`).join(' · ')} 🪙</div>;
  }

  // ── 끝 ──
  if (st.phase === 'final') {
    const rows = Object.keys(st.bank)
      .filter((x) => players[x])
      .map((x) => ({ seat: x, gain: st.bank[x].n - st.bank[x].debt - (st.startNet[x] ?? st.bank[x].n), n: st.bank[x].n, debt: st.bank[x].debt }))
      .sort((a, b) => b.gain - a.gain);
    return (
      <div class="dice-game final">
        <h2>🏁 {info.emoji} {info.title} 끝!</h2>
        <ol class="ranking">
          {rows.map((r, i) => (
            <li key={r.seat} class={r.seat === mySeat ? 'mine' : ''}>
              <span>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} {names[r.seat]}</span>
              <span class={r.gain >= 0 ? 'plus' : 'minus'}>{r.gain >= 0 ? '+' : ''}{r.gain}</span>
              <small>{greed ? `🐷 ${st.gTotal[r.seat] ?? 0}점 · ` : ''}🪙 {r.n}{r.debt > 0 ? ` (빚 ${r.debt})` : ''}</small>
            </li>
          ))}
        </ol>
        {props.isHost ? (
          <div class="actions">
            <button class="btn primary big" onClick={props.onAgain}>🔁 한 판 더</button>
            <button class="btn ghost" onClick={props.onLobby}>대기실로</button>
          </div>
        ) : <p class="hint">방장이 다음 판을 고르고 있어요</p>}
      </div>
    );
  }

  // ── 자리 하나 (상대 칸 · 내 줄 같이 씀) ──
  const seatView = (seat: string, p: Player, variant: 'pod' | 'bar') => {
    const ps = st.players[seat];
    const inRound = st.participants.includes(seat);
    const win = st.phase === 'result' && st.winners.includes(seat);
    const tie = st.phase === 'tiebreak' && st.tie.includes(seat);
    let body = null;
    if (!inRound) body = <span class="hint">다음 판</span>;
    else if (greed) {
      const icon = ps?.out === 'stop' ? '✋' : ps?.out === 'bust' ? '💥' : '🐷';
      body = <><b class="val">{st.gTotal[seat] ?? 0}점</b> <span class={ps?.out === 'bust' ? 'minus' : ''}>{icon} {ps?.out === 'bust' ? 0 : `+${ps?.run ?? 0}`}</span></>;
    }
    else if (tie && st.tieRolls[seat]) body = <><Dice dice={st.tieRolls[seat]} /> <b class="val">{valueLabel(st, st.tieRolls[seat])}</b></>;
    else if (st.s.mode === 'big' || st.s.mode === 'hand' || st.s.mode === 'duel') {
      body = ps?.dice.length
        ? <><Dice dice={ps.dice} win={win} /> <b class="val">{valueLabel(st, ps.dice)}</b>{ps.done && st.phase === 'play' ? <span title="다 했어요">✋</span> : null}</>
        : <span class="hint rolling">{st.phase === 'play' ? '🎲 굴리는 중' : '…'}</span>;
    } else if (st.s.mode === 'guess') {
      body = ps?.pick && ps.pick !== 'hidden' ? <b class="val">{guessLabel(ps.pick, nDice)}</b> : ps?.done ? <span>✔ 골랐음</span> : <span class="hint">…</span>;
    } else {
      body = showAll && ps?.expr?.length ? <span class="val small">{ps.expr.join('')}={ps.value}</span> : ps?.done ? <span>✔ 냈음</span> : <span class="hint">…</span>;
    }
    return (
      <Seat key={seat} id={seat} player={p} name={names[seat]} me={seat === mySeat} host={props.hostSeat === seat}
        away={props.away[seat]} bubble={props.bubbles[seat]} variant={variant}
        active={st.phase === 'play' && inRound && !ps?.done}>
        <div class={`dice${win ? ' win' : ''}`}>
          {body}
          {ps?.proxy && <span class="proxy" title="자리를 비워서 NPC가 대신 했어요">대리</span>}
        </div>
        <div class="score">🪙 {st.bank[seat]?.n ?? '—'}{st.phase === 'result' && st.payout[seat] ? <b class="plus"> +{st.payout[seat]}</b> : ''}</div>
        {win && <div class="crown">🏆</div>}
      </Seat>
    );
  };
  const opps = seated.filter(([seat]) => seat !== mySeat);
  const meSeated = seated.find(([seat]) => seat === mySeat);

  return (
    <div class="dice-game fit-game">
      <div class="round-head g-head">
        <b>{greed ? `${st.round}라운드` : `${st.round}/${st.s.rounds}라운드`} · {info.emoji} {info.title}</b>
        <span class="head-right">
          {(st.phase === 'play' || st.phase === 'tiebreak') && <span class="pill-pot">🪙 {pot}</span>}
          {st.phase === 'play' && <span class={`timer${left <= 5 ? ' hurry' : ''}`}>⏱ {left}</span>}
          <button class="chip ghost" onClick={() => setHelp(true)} aria-label="규칙 보기">?</button>
        </span>
      </div>
      <div {...oppGrid(opps.length, opps.length > 4 ? 3 : 2)}>
        {opps.map(([seat, p]) => seatView(seat, p, 'pod'))}
      </div>
      <div class="g-mid">
        {center}
        {st.carry > 0 && (st.phase === 'play' || st.phase === 'tiebreak') && <div class="hint">🪙 {st.carry} 이월 포함</div>}
        {resultLine}
      </div>
      <div class="g-me">
        {meSeated && seatView(meSeated[0], meSeated[1], 'bar')}
      </div>
      <div class="g-ctrl">
        {controls}
      </div>
      {help && (
        <div class="modal-backdrop" onClick={() => setHelp(false)}>
          <div class="modal">
            <b>{info.emoji} {info.title}</b>
            <p class="rule-text">{info.help}</p>
            <p class="hint">{greed
              ? `목표 ${st.s.goal}점 · 꽝 ${bad} · 처음에 🪙 ${st.s.bet * 5}씩 걸고 끝에 순위대로 나눠요. 모자라면 가족 대출 500!`
              : `주사위 ${nDice}개 · ${st.s.rounds}라운드 · 한 라운드에 🪙 ${st.s.bet}씩 걸어요. 모자라면 가족 대출 500!`}</p>
            <button class="btn primary" onClick={() => setHelp(false)}>알겠어</button>
          </div>
        </div>
      )}
    </div>
  );
}
