// 🗺️ 온 가족 말판 여행의 화면. 규칙은 engine/trip.ts, 지도와 말 · 주사위 · 볼거리 그림은 ui/trip/, 소리는 sound/tripSound.ts, 모양은 ui/trip/trip.css.
// 놀이(미니게임)가 도는 동안에는 이 화면 대신 그 게임의 화면이 나온다 (ui/Room.tsx 가 innerOf 로 꺼내 준다).
// 화면은 셋: 지도(위) + 이야기와 단추(아래, 가로는 오른쪽) · 놀이 소개와 놀이 결과 · 끝나면 여행 사진첩.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { iga } from '../engine/josa';
import { LEN } from '../engine/trip/map';
import { LANDS, SPOT, type SpotKind, type TripLen } from '../engine/trip/map';
import { ITEMS, SKIES, evOf } from '../engine/trip/events';
import { DEFAULTS, DICE_MS, REVEAL_MS, SKIP_MS, boardOf, ranks, type TripAction } from '../engine/trip';
import { tripAwards } from '../engine/trip/awards';
import type { Snap } from '../engine/trip/types';
import { GROUP_NAME, eventOf } from '../engine/fest';
import { dateText, shortName as cut, type CardData, type CardLine } from '../engine/shareCard';
import type { ChatMsg, Player } from '../net/room';
import type { Avatar as AvatarT } from '../profile/store';
import { buzz, play } from '../sound/sfx';
import { buzzWin, playWin } from '../sound/winSound';
import * as S from '../sound/tripSound';
import { Avatar } from './Avatar';
import { EventIcon, entryOf, eventTitle, lasts } from './Fest';
import { HelpSheet } from './HelpSheet';
import { LobbySheet } from './LobbyParts';
import { fullFx } from './Moments';
import { shortName } from './SeatStrip';
import { SharePhoto } from './SharePhoto';
import { fit } from './mini/Stage';
import { startLv } from './gfx';
import { drawTrip, hopOf, newMem, paidAt, shownPh, type View, type Who } from './trip/scene';
import { paintShow } from './trip/shows';
import { snapText, wordsOf } from './trip/words';

export type TripView = View;
interface Props {
  state: View | null; players: Record<string, Player>; names: Record<string, string>; away?: Record<string, unknown>; bubbles?: Record<string, ChatMsg | undefined>;
  mySeat: string; hostSeat?: string; isHost: boolean; now: number; together: boolean; clock: () => number;
  onAction: (a: TripAction) => void; onAgain: () => void; onLobby: () => void;
}
const act = (p: Props, a: TripAction) => { buzz(15); p.onAction(a); };
const nameOf = (p: Pick<Props, 'names'>, s: string) => shortName(p.names[s] ?? '나간 사람');
const faceOf = (p: Pick<Props, 'players'>, s: string): AvatarT => p.players[s]?.avatar ?? { face: '🙂', bg: '#dee2e6', acc: '' };
const PAINT = ['#ff8787', '#4dabf7', '#69db7c', '#ffd43b', '#da77f2', '#ff922b', '#3bc9db', '#f783ac'];
/** 말의 색: 사람은 고른 색, NPC 는 차례대로 */
const colorOf = (p: Pick<Props, 'players'>, s: string): string => { const a = p.players[s]; return a && !a.isNpc && a.color ? a.color : PAINT[Math.max(0, Object.keys(p.players).sort().indexOf(s)) % PAINT.length]; };
const whoOf = (p: Pick<Props, 'players' | 'names'>, s: string): Who => { const a = faceOf(p, s); return { face: a.face, acc: a.acc ?? '', color: colorOf(p, s), name: nameOf(p, s) }; };

export function rulesText(v: Pick<View, 's'>): string[] {
  return [
    '차례가 오면 주사위를 굴려서 말을 옮겨요. 사진(📷)을 가장 많이 모은 사람이 이겨요. 먼저 도착한 사람이 아니에요!',
    ...(Object.keys(SPOT) as SpotKind[]).map((k) => `${SPOT[k].e} ${SPOT[k].t} 칸: ${SPOT[k].say}`),
    '날마다 하늘이 달라요. 순풍이 부는 날도, 놀이부터 하는 날도 있어요.',
    '남의 차례에는 응원권을 쓸 수 있어요. 그 사람이 이번 차례에 받은 만큼 나도 사진을 받아요 (5장까지).',
    `여행 도구는 둘까지 가방에 넣어요. 주사위를 굴리기 전에 하나 쓸 수 있어요.`,
    `누가 처음 도착하면 다음 날 막차가 떠나요. 막차는 아무도 안 와도 ${LEN[v.s.len].days}일째에는 떠나요. 마지막 놀이는 사진이 두 배예요.`,
    ...(v.s.hinder === 'off' ? ['상대 방해를 껐어요. 남의 사진을 가져가거나 자리를 바꾸는 일이 안 나와요.'] : []),
  ];
}

export function TripGame(p: Props) {
  const v = p.state; if (!v) return <div class="center">여행을 준비하고 있어요…</div>;
  return v.phase === 'final' ? <Album {...p} state={v} /> : <Trip {...p} state={v} />;
}
type In = Props & { state: View };

function Trip(p: In) {
  const v = p.state; const [help, setHelp] = useState(false);
  useSounds(p);
  const body = v.step === 'next' && v.g ? <Intro {...p} /> : v.step === 'tally' && v.g ? <Tally {...p} key={v.subNo} /> : v.step === 'wait' ? <div class="ft-wait"><span class="ft-wait-ic" aria-hidden="true">🧳</span><b>한 사람 더 오면 떠나요</b></div> : <MapView {...p} onHelp={() => setHelp(true)} />;
  return <div class={`trip tr-${v.step}`}>{body}{help && <HelpSheet title="🗺️ 온 가족 말판 여행" lines={rulesText(v)} onClose={() => setHelp(false)} />}</div>;
}

// ═══ 소리 ═══ 한자리에 모였으면 차례인 폰 하나에서만 (NPC 차례면 방장 폰)
function useSounds(p: In) {
  const v = p.state; const ref = useRef(p); ref.current = p; const heard = useRef('');
  useEffect(() => {
    const id = `${v.session}:${v.at}:${v.step}:${v.sc.k}`; if (heard.current === id) return; const first = !heard.current; heard.current = id; const late = p.clock() - v.at; if (first && late > 1_500) return;
    const who = v.sc.s ?? v.turn; const lead = p.players[who] && !p.players[who].isNpc ? who : p.hostSeat; const mine = who === p.mySeat; const on = !p.together || lead === p.mySeat; const todo: [number, () => void][] = []; const add = (ms: number, f: () => void) => { if (ms > late - 250) todo.push([Math.max(0, ms - late), f]); };
    if (v.step === 'turn' && v.turn === p.mySeat) add(0, S.myTurn); if (v.step === 'ask' && mine) add(0, () => { play('pop'); buzz(25); });
    if (v.step === 'tally' || v.step === 'next') return;
    if (on) {
      const pay = paidAt(v); const sum = Object.values(v.sc.d ?? {}).reduce((a, b) => a + b, 0);
      switch (v.step) {
        case 'day': add(0, S.day); break;
        case 'last': add(0, S.lastBus); add(pay, S.arrive); break;
        case 'ask': if (v.sc.k === 'event' && !v.sc.pot) add(0, S.wonder); break;
        case 'move': {
          if (v.sc.dice) { add(0, () => S.roll(v.sc.dice!.length)); add(DICE_MS * 0.58, () => S.stop(v.sc.n ?? 1)); } if (v.sc.k === 'ride') add(150, () => S.ride(v.sc.id as never)); if (v.sc.k === 'swap' || v.sc.k === 'fly') add(150, S.swap); if (v.sc.snap) add(pay, S.shutter); break;
        }
        case 'card': {
          const ev = v.sc.k === 'event' ? evOf(v.sc.id) : undefined;
          if (v.sc.dice) { add(0, () => S.roll(v.sc.dice!.length)); add(900, () => S.stop(v.sc.dice![0])); }
          if (ev) { if (!ev.opts && !v.sc.dice) add(0, S.wonder); add(pay, (v.sc.r ?? 0) < 0 ? S.good : sum < 0 || (ev.tone === 'bad') ? S.bad : ev.tone === 'wild' ? S.wild : S.good); }
          else add(v.sc.dice ? pay : 60, v.sc.k === 'snack' ? S.snack : v.sc.k === 'goal' ? S.arrive : v.sc.k === 'trap' ? S.bad : v.sc.k === 'cheer' ? S.cheer : v.sc.k === 'sign' || v.sc.k === 'closed' ? S.shutter : S.good);
        }
      }
    }
    const ids = todo.map(([ms, f]) => window.setTimeout(f, ms)); return () => ids.forEach(clearTimeout);
  }, [v.at, v.step, v.sc.k, v.session]);
  // 한 칸마다 발소리
  useEffect(() => {
    if (v.step !== 'move' || !v.sc.mv) return; let was = hopOf(v, p.clock()); const t = setInterval(() => { const q = ref.current; const s = q.state.sc.s ?? q.state.turn; const lead = q.players[s] && !q.players[s].isNpc ? s : q.hostSeat; const n = hopOf(q.state, q.clock()); if (n > was) { was = n; if (!q.together || lead === q.mySeat) S.hop(n); } }, 50); return () => clearInterval(t);
  }, [v.at]);
}

// ═══ 지도 화면 ═══
/** 나중에 바뀌는 글(결과 · 늘어난 사진)이 제때 보이게 */
const openAt = (v: View) => (v.step === 'card' && v.sc.k === 'event' ? REVEAL_MS : paidAt(v));
function MapView(p: In & { onHelp: () => void }) {
  const v = p.state; const b = useMemo(() => boardOf(v.seed, v.s.len, v.crowd), [v.seed, v.s.len, v.crowd]); const [aim, setAim] = useState(0); const [, tick] = useState(0);
  useEffect(() => setAim(0), [v.at]);
  useEffect(() => { const ms = openAt(v) - (p.clock() - v.at); if (ms <= 0) return; const t = setTimeout(() => tick((x) => x + 1), ms + 20); return () => clearTimeout(t); }, [v.at]);
  const now = Math.max(p.now, p.clock()); const open = now - v.at >= openAt(v); const w = wordsOf(v, (s) => nameOf(p, s), p.mySeat, open); const who = v.step === 'day' || v.step === 'hello' || v.step === 'last' ? '' : v.sc.s ?? v.turn;
  // 카드를 일찍 넘기기: 그 차례의 사람과 방장
  const can = (v.step === 'card' || v.step === 'day' || v.step === 'last') && (p.isHost || v.turn === p.mySeat) && now - v.at > (v.step === 'card' && v.sc.k === 'event' ? REVEAL_MS + 800 : SKIP_MS); const skip = () => { if (can) { play('tap'); act(p, { type: 'trip', do: 'next' }); } };
  return (
    <>
      <Bar {...p} now={now} len={b.spots[0].left} left={(s) => b.spots[v.pos[s]]?.left ?? 0} lands={b.lands.map((l, r) => ({ e: LANDS[l].e, at: b.spots[b.gates[r]].left }))} />
      <div class="tr-view" onClick={skip}><Canvas {...p} aim={aim} /></div>
      <section class={`tr-side${w.tone ? ` ${w.tone}` : ''}`}>
        <div class="tr-say" aria-live="polite" key={`${v.at}:${v.sc.k}`}>
          {who && p.players[who] ? <Avatar avatar={faceOf(p, who)} size={46} ring={colorOf(p, who)} /> : w.e ? <span class="tr-e" aria-hidden="true">{w.e}</span> : null}
          <div><b>{w.t}</b>{w.say && <p class={w.res ? 'dim' : ''}>{w.say}</p>}{w.res && <p class="tr-res">{w.res}</p>}{v.step === 'turn' && v.turn !== p.mySeat && <p>{v.pos[v.turn] === b.goal ? '축제장에서 뽑기를 해요' : sightOf(v, b)}</p>}</div>
        </div>
        <div class="tr-act"><Actions {...p} now={now} setAim={setAim} atGoal={v.pos[p.mySeat] === b.goal} />
          <div class="tr-tools">{can && <button class="chip on" onClick={skip}>다음 ▶</button>}<button class="chip ghost" onClick={p.onHelp} aria-label="규칙 보기">? 규칙</button></div>
        </div>
      </section>
    </>
  );
}
const sightOf = (v: View, b: ReturnType<typeof boardOf>) => { const n = b.spots[v.pos[v.turn]]?.left ?? 0; return n > 0 ? `축제 섬까지 ${n}칸 남았어요` : ''; };

function Canvas(p: In & { aim: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const now = useRef(p); now.current = p; const mem = useRef(newMem());
  useEffect(() => {
    const full = fullFx(); const lv = startLv(); const most = lv >= 2 ? 2 : lv === 1 ? 1.4 : 1; let fps = lv === 0 ? 24 : lv === 1 ? 30 : 60; let id = 0; let drew = 0; let heavy = 0; const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = (at: number) => {
      id = requestAnimationFrame(loop); if (fps < 60 && at - drew < 1000 / fps - 6) return; drew = at;
      const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const { w, h, k } = fit(c, most); if (w < 2 || h < 2) return; const q = now.current; const t0 = performance.now(); g.setTransform(k, 0, 0, k, 0, 0); g.save();
      drawTrip(g, w, h, q.clock(), q.state, boardOf(q.state.seed, q.state.s.len, q.state.crowd), (s) => whoOf(q, s), q.mySeat, mem.current, { full: full && !still, k, aim: q.aim }); g.restore();
      // 그리는 데 오래 걸리는 폰은 1초에 30장만
      if (performance.now() - t0 > 14) { if (++heavy > 20 && fps > 30) fps = 30; } else if (heavy > 0) heavy--;
    };
    id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} class="tr-map" role="img" aria-label="여행 지도" />;
}

/** 맨 위: 누가 어디까지 왔나, 사진은 몇 장인가 */
function Bar(p: In & { len: number; left: (s: string) => number; lands: { e: string; at: number }[] }) {
  const v = p.state; const at = (left: number) => (1 - left / Math.max(1, p.len)) * 100; const sky = SKIES[v.sky]; const rows = ranks(Object.fromEntries(v.participants.map((s) => [s, shownPh(v, s, p.now)])), v.participants); const stack: Record<string, number> = {};
  return (
    <div class="tr-bar">
      <div class="tr-road" role="img" aria-label={`${v.round}일째`}>
        <span class="tr-date">{v.round > 0 ? <>{v.round}일째 <i>{sky.e}</i></> : '출발'}</span>
        <div class="tr-line">{p.lands.map((l, i) => <i key={i} style={{ left: `${at(l.at)}%` }}>{l.e}</i>)}{v.participants.map((s) => { const x = Math.round(at(p.left(s))); const n = (stack[x] = (stack[x] ?? -1) + 1); return <span key={s} class={s === p.mySeat ? 'me' : ''} style={{ left: `calc(${x}% + ${n * 6}px)`, zIndex: s === v.turn ? 9 : 5 - n }}><Avatar avatar={faceOf(p, s)} size={22} ring={colorOf(p, s)} /></span>; })}</div>
      </div>
      <div class={`tr-chips${rows.length > 5 ? ' many' : ''}`} aria-label="모은 사진">{rows.map((r) => <span key={r.seat} class={`${r.seat === p.mySeat ? 'me' : ''}${r.seat === v.turn ? ' now' : ''}${r.place === 1 && r.n > 0 ? ' top' : ''}`}><Avatar avatar={faceOf(p, r.seat)} size={26} /><b>{r.n}</b></span>)}</div>
    </div>
  );
}

/** 아래 단추: 굴리기 · 도구 · 고르기 · 응원 */
function Actions(p: In & { setAim: (n: number) => void; atGoal: boolean }) {
  const v = p.state; const me = p.mySeat; const [sent, setSent] = useState(-1); const [use, setUse] = useState(''); const [who, setWho] = useState(''); const [num, setNum] = useState(0);
  useEffect(() => { setUse(''); setWho(''); setNum(0); }, [v.at]); const busy = sent === v.at; const left = Math.max(0, Math.ceil((v.until - p.now) / 1000));
  const go = (a: TripAction) => { if (busy) return; setSent(v.at); setTimeout(() => setSent(-1), 2_500); act(p, a); };
  if (!v.participants.includes(me)) return <p class="tr-note">👀 구경하고 있어요. 다음 날 아침부터 같이 여행해요</p>;
  if (v.step === 'hello') return <button class={`btn huge ${v.cheer[me] ? 'ft-ok' : 'primary'}`} disabled={!!v.cheer[me]} onClick={() => { play('ding'); act(p, { type: 'trip', do: 'ok' }); }}>{v.cheer[me] ? '✔ 곧 떠나요' : '🧳 출발!'}</button>;
  if (v.step === 'turn' && v.turn === me) {
    const bag = v.bag[me] ?? []; const it = use ? ITEMS[use] : undefined; const pals = v.participants.filter((s) => s !== me && v.pos[s] !== undefined && !v.goal.includes(s)); const need = it?.ask === 'who' ? !who : it?.ask === 'num' ? !num : false;
    const pick = (k: string) => { play('tap'); const on = use === k ? '' : k; setUse(on); setWho(''); setNum(0); p.setAim(0); };
    return (
      <>
        {!p.atGoal && bag.length > 0 && <div class="tr-bag" role="group" aria-label="여행 도구">{bag.map((k, i) => <button key={`${k}${i}`} class={`tr-item${use === k ? ' on' : ''}`} disabled={!!ITEMS[k].auto || (ITEMS[k].ask === 'who' && !pals.length)} aria-pressed={use === k} onClick={() => pick(k)}><i aria-hidden="true">{ITEMS[k].e}</i><span><b>{ITEMS[k].t}</b><small>{ITEMS[k].say}</small></span></button>)}</div>}
        {it?.ask === 'num' && <div class="tr-nums">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} class={num === n ? 'on' : ''} onClick={() => { play('tap'); setNum(n); p.setAim(n); }}>{n}</button>)}</div>}
        {it?.ask === 'who' && <div class="tr-who">{pals.map((s) => <button key={s} class={who === s ? 'on' : ''} onClick={() => { play('tap'); setWho(s); }}><Avatar avatar={faceOf(p, s)} size={34} /><span>{nameOf(p, s)}</span></button>)}</div>}
        <button class="btn primary huge tr-roll" disabled={busy || need} onClick={() => go({ type: 'trip', do: 'roll', ...(use ? { i: use } : {}), ...(who ? { who } : {}), ...(num ? { n: num } : {}) })}>{need ? (it?.ask === 'num' ? '숫자를 골라요' : '사람을 골라요') : p.atGoal ? '🎲 뽑기 주사위!' : num ? `🎯 ${num}칸 가기` : it ? `${it.e} 쓰고 굴리기` : '🎲 주사위 굴리기'}{left <= 10 && <small>{left}</small>}</button>
      </>
    );
  }
  if (v.step === 'turn') {
    const on = !!v.cheer[me]; const tk = v.tk[me] ?? 0; const fans = Object.keys(v.cheer).length;
    return <button class={`btn huge tr-cheer${on ? ' ft-ok' : ''}`} disabled={on || tk <= 0} onClick={() => { S.cheer(); act(p, { type: 'trip', do: 'cheer' }); }}>{on ? `📣 응원했어요!${fans > 1 ? ` (${fans}명)` : ''}` : tk > 0 ? <span>📣 {nameOf(p, v.turn)} 응원하기<small>받는 만큼 나도 사진! 응원권 {tk}장 남음</small></span> : '응원권을 다 썼어요'}</button>;
  }
  if (v.step === 'ask' && v.sc.s === me) {
    const l = v.sc.ask ?? []; const pick = (x: string) => go({ type: 'trip', do: 'pick', v: x }); const ev = v.sc.k === 'event' ? evOf(v.sc.id) : undefined; const no = busy;
    if (v.sc.k === 'pick') return <div class="tr-picks">{l.map((k) => <button key={k} disabled={no} onClick={() => pick(k)}><EventIcon k={k} /><b>{eventTitle(k)}</b><small>{lasts(eventOf(k)?.sec ?? 60)}</small></button>)}</div>;
    if (v.sc.k === 'rival') return <div class="tr-who big">{l.map((s) => <button key={s} disabled={no} onClick={() => pick(s)}><Avatar avatar={faceOf(p, s)} size={40} /><span>{nameOf(p, s)}</span></button>)}</div>;
    const t: [string, string?][] = v.sc.k === 'fork' ? [['⚡ 빠른 길', '짧지만 아차 칸이 있어요'], ['🐌 구경 길', '돌아가지만 선물과 간식이 있어요']] : (ev?.opts ?? ['좋아요', '아니요']).map((x) => [x]);
    return <div class="tr-two">{l.map((x, i) => <button key={x} class={`btn ${i ? 'b' : 'a'}`} disabled={no} onClick={() => pick(x)}>{t[i]?.[0]}{t[i]?.[1] && <small>{t[i][1]}</small>}</button>)}</div>;
  }
  return <Mine {...p} />;
}
/** 기다리는 동안: 내 가방과 응원권 */
function Mine(p: In) { const v = p.state; const bag = v.bag[p.mySeat] ?? []; return <p class="tr-mine">{bag.length ? <>🎒 {bag.map((k) => `${ITEMS[k].e} ${ITEMS[k].t}`).join(' · ')}</> : '🎒 가방이 비었어요'}<span>📣 {v.tk[p.mySeat] ?? 0}장</span></p>; }

// ═══ 놀이 소개 ═══
const HOW = { all: '놀이 칸', coop: '힘을 모아요', fin: '마지막 놀이', duel: '맞대결' } as const;
function Intro(p: In) {
  const v = p.state; const g = v.g!; const me = p.mySeat; const e = entryOf(g.k); const ev = eventOf(g.k); const seated = v.participants.includes(me); const duel = g.how === 'duel'; const mine = !duel || g.duo.includes(me); const ok = !!g.ok[me]; const left = Math.max(0, Math.ceil((v.until - p.now) / 1000));
  const people = v.participants.filter((s) => p.players[s] && !p.players[s].isNpc); const ready = people.filter((s) => g.ok[s]).length; const bet = g.bet[me]; const two = v.sky === 'party' && g.how !== 'fin';
  useEffect(() => { play('pop'); if (g.how !== 'all') play('ding'); }, [g.k, v.subNo]);
  return (
    <div class="ft ft-next">
      <div class="ft-main">
        <section class={`ft-card${g.how === 'fin' ? ' last' : ''}`} aria-live="polite">
          <div class="ft-card-top"><span class="ft-ic" aria-hidden="true"><EventIcon k={g.k} /></span>
            <span class="ft-tt"><small>{HOW[g.how]}{g.by && g.how === 'all' ? `, ${iga(nameOf(p, g.by))} 골랐어요` : ''}</small><b>{e?.title ?? g.k}</b><em>{ev ? `${GROUP_NAME[ev.group]} · ${lasts(ev.sec)}` : ''}</em></span>
            {(g.how === 'fin' || two) && <span class="ft-x2">사진<b>두 배</b></span>}</div>
          {duel && <div class="tr-vs">{g.duo.map((s, i) => <span key={s}>{i > 0 && <i>VS</i>}<Avatar avatar={faceOf(p, s)} size={56} ring={colorOf(p, s)} /><b>{nameOf(p, s)}</b></span>)}</div>}
          <div class="ft-how">{e?.about && <p>{e.about.play}</p>}
            <p class="ab-win"><span aria-hidden="true">📷</span> {duel ? '이기면 5장, 져도 2장! 구경하는 사람은 누가 이길지 맞히면 2장' : g.how === 'coop' ? '모두 한편이에요. 별을 많이 모을수록 모두 사진을 많이 받아요' : `1등이 사진을 가장 많이 받아요${g.by ? `. ${iga(nameOf(p, g.by))} 1등 하면 2장 더!` : ''}`}</p>
            {ev?.tip && <p class="ft-tip"><span aria-hidden="true">✂️</span> {ev.tip}</p>}</div>
        </section>
      </div>
      <div class="ft-side">
        <p class={`ft-count${left <= 5 ? ' soon' : ''}`} role="status">{people.length > 0 && ready === people.length ? '시작해요!' : `${left}초 뒤에 시작해요${people.length > 1 ? ` · 준비 ${ready}/${people.length}` : ''}`}</p>
        {!seated ? <p class="ft-note big">👀 구경하고 있어요</p> : !mine ? (
          <div class="tr-bet"><p>누가 이길까요?</p><div class="tr-who big">{g.duo.map((s) => <button key={s} class={bet === s ? 'on' : ''} aria-pressed={bet === s} onClick={() => { play('tap'); act(p, { type: 'trip', do: 'bet', v: s }); }}><Avatar avatar={faceOf(p, s)} size={44} /><span>{nameOf(p, s)}</span></button>)}</div></div>
        ) : <button class={`btn huge${ok ? ' ft-ok' : ' primary'}`} aria-pressed={ok} onClick={() => { play('tap'); act(p, { type: 'trip', do: 'ok' }); }}>{ok ? '✔ 준비됐어요' : '준비됐어요!'}</button>}
        {p.isHost && <div class="ft-acts">{people.length > 1 && <button class="chip on" onClick={() => { play('tap'); act(p, { type: 'trip', do: 'next' }); }}>▶ 바로 시작</button>}<button class="chip ghost" onClick={() => { play('tap'); act(p, { type: 'trip', do: 'skip' }); }}>⏭ 이 놀이 건너뛰기</button></div>}
      </div>
    </div>
  );
}

const PLACE = ['🥇', '🥈', '🥉'];
function Tally(p: In) {
  const v = p.state; const g = v.g!; const { sc } = v; const seats = v.participants; const [on, setOn] = useState(p.clock() - v.at > 3_000); const got = (s: string) => sc.d?.[s] ?? 0;
  useEffect(() => { if (on) return; const t = setTimeout(() => { setOn(true); play(got(p.mySeat) >= 4 ? 'win' : 'pop'); }, 1_500); return () => clearTimeout(t); }, []);
  const fresh = ranks(v.ph, seats); const old = ranks(Object.fromEntries(seats.map((s) => [s, (v.ph[s] ?? 0) - got(s)])), seats); const rows = on ? fresh : old;
  return (
    <div class="ft ft-tally">
      <h2 class="ft-h"><span class="ft-ic sm" aria-hidden="true"><EventIcon k={g.k} /></span><span>{eventTitle(g.k)}{sc.n || g.how === 'fin' ? <em>두 배!</em> : null}</span></h2>
      <p class="ft-sub">{sc.star !== undefined ? <>다 같이 <b class="ft-stars">{'★'.repeat(sc.star)}{'☆'.repeat(Math.max(0, 3 - sc.star))}</b></> : '놀이에서 받은 사진이에요'}</p>
      <ol class="ft-rows" style={{ '--n': seats.length }}>{fresh.map((r) => { const i = rows.findIndex((x) => x.seat === r.seat); const row = rows[i]; const rank = sc.rk?.[r.seat]; const hit = g.how === 'duel' && !g.duo.includes(r.seat); return (
        <li key={r.seat} class={`${r.seat === p.mySeat ? 'me' : ''}${row.place === 1 ? ' top' : ''}`} style={{ transform: `translateY(calc(${i} * (var(--rh) + 6px)))` }}>
          <span class="ft-pl">{row.place}</span><Avatar avatar={faceOf(p, r.seat)} size={34} ring={colorOf(p, r.seat)} />
          <span class="ft-nm"><b>{nameOf(p, r.seat)}</b><small>{hit ? (got(r.seat) ? '딱 맞혔어요!' : g.bet[r.seat] ? '아깝게 못 맞혔어요' : '구경했어요') : rank ? `${PLACE[rank - 1] ?? ''} ${rank}등` : sc.star !== undefined ? '함께했어요' : '비겼어요'}</small></span>
          <span class={`ft-plus${on ? ' in' : ''}`}>+{got(r.seat)}</span><span class="ft-tot">{on ? r.n : r.n - got(r.seat)}</span>
        </li>); })}</ol>
      <div class="ft-foot"><p class="ft-count" role="status">{g.how === 'fin' ? '이제 사진첩을 펼쳐요!' : '여행을 계속해요'}</p>{p.isHost && <button class="btn" onClick={() => { play('tap'); act(p, { type: 'trip', do: 'next' }); }}>{g.how === 'fin' ? '📖 사진첩 보기' : '지도로 ▶'}</button>}</div>
    </div>
  );
}

// ═══ 끝: 여행 사진첩 ═══
const STAGE = [1_000, 2_800, 4_800, 7_000];
function Album(p: In) {
  const v = p.state; const seats = v.participants; const t = p.now - v.phaseAt; const stage = STAGE.filter((x) => t >= x).length; const live = t < STAGE[3] + 1_500; const rows = ranks(v.ph, seats); const at = (n: number) => rows.filter((r) => r.place === n); const [champ, second, third] = [at(1), at(2), at(3)]; const iWon = champ.some((r) => r.seat === p.mySeat);
  const [big, setBig] = useState<Snap | null>(null); const [photo, setPhoto] = useState(false); const awards = useMemo(() => tripAwards(v, seats), [v.phaseAt]); const pics = useMemo(() => bestSnaps(v.album), [v.phaseAt]);
  const was = useRef(live ? 0 : 9); const stop = useRef<() => void>(() => {}); useEffect(() => () => stop.current(), []);
  useEffect(() => {
    if (stage <= was.current) return; was.current = stage; if (!live) return; if (stage === 1 && third.length) play('pop'); else if (stage === 2 && second.length) play('ding'); else if (stage === 3) { const lead = champ.find((r) => p.players[r.seat] && !p.players[r.seat].isNpc)?.seat ?? p.hostSeat; stop.current = playWin(5, { main: iWon || lead === p.mySeat ? 'mine' : p.together ? 'none' : 'other', lose: false }); buzzWin(5, iWon, false); }
  }, [stage]);
  const block = (l: typeof rows, n: 1 | 2 | 3, from: number) => <div class={`ft-pod p${n}${stage >= from ? ' in' : ''}`}><div class="ft-pod-who">{l.slice(0, 4).map((r) => <span key={r.seat} class="ft-pod-one"><Avatar avatar={faceOf(p, r.seat)} size={n === 1 ? (l.length > 2 ? 46 : 68) : l.length > 2 ? 34 : 48} ring={colorOf(p, r.seat)} /><b>{nameOf(p, r.seat)}</b></span>)}</div><div class="ft-pod-box"><i>{PLACE[n - 1]}</i><span>📷 {l[0]?.n ?? 0}</span></div></div>;
  return (
    <div class="ft trip tr-end">
      <div class="tr-book">
        <h2 class="ft-h end">📖 우리 가족 여행 사진첩</h2>
        <p class="ft-sub" role="status">{stage < 3 ? '사진을 세고 있어요…' : champ.length === seats.length && seats.length > 1 ? '모두 똑같이 모았어요!' : `${champ.map((r) => nameOf(p, r.seat)).join(' · ')} 우승! 사진 ${champ[0]?.n ?? 0}장`}</p>
        <div class={`ft-podium n${1 + Number(second.length > 0) + Number(third.length > 0)}`}>{second.length > 0 && block(second, 2, 2)}{block(champ, 1, 3)}{third.length > 0 && block(third, 3, 1)}</div>
      </div>
      <div class={`tr-pages ft-awards${stage >= 4 ? ' in' : ''}`}>{stage >= 4 && <>
        {pics.length > 0 && <div class="tr-pics">{pics.map((s, i) => <button key={i} class="tr-pic" style={{ '--tilt': `${((i * 37) % 7) - 3}deg` }} onClick={() => { S.shutter(); setBig(s); }}><Shot {...p} s={s} /><span>{snapText(s.c, nameOf(p, s.s), s.to ? nameOf(p, s.to) : undefined, eventTitle)}</span></button>)}</div>}
        <ul>{awards.map((a, i) => { const r = rows.find((x) => x.seat === a.seat)!; return <li key={a.seat} class={a.seat === p.mySeat ? 'me' : ''} style={{ animationDelay: `${i * 0.1}s` }}><Avatar avatar={faceOf(p, a.seat)} size={38} /><span><b>{nameOf(p, a.seat)}<small> {r.place}등 · {r.n}장</small></b><em>{a.e} {a.t}</em><small>{a.why}</small></span></li>; })}</ul></>}
      </div>
      <div class="ft-foot end">
        {stage >= 3 && <button class="btn" onClick={() => { play('tap'); setPhoto(true); }}>📸 사진으로 저장</button>}
        {p.isHost ? <><button class="btn ghost" onClick={() => { play('tap'); p.onLobby(); }}>대기실로</button><button class="btn primary" onClick={() => { play('ding'); p.onAgain(); }}>🔁 또 떠나기</button></> : <p class="hint">방장이 다음을 고르고 있어요</p>}
      </div>
      {big && <div class="modal-backdrop" onClick={() => setBig(null)}><div class="tr-big" role="dialog" aria-label="여행 사진" onClick={() => setBig(null)}><Shot {...p} s={big} live /><b>{snapText(big.c, nameOf(p, big.s), big.to ? nameOf(p, big.to) : undefined, eventTitle)}</b><small>{big.day}일째</small></div></div>}
      {photo && <SharePhoto card={tripCard(v, p.names)} fileName={`trip-${v.phaseAt}.png`} onClose={() => setPhoto(false)} />}
    </div>
  );
}
/** 사진첩에 넣을 사진: 같은 것은 하나씩, 열두 장까지 */
export function bestSnaps(l: Snap[]): Snap[] { const seen = new Set<string>(); const out = l.filter((s) => { const k = s.c; if (seen.has(k)) return false; seen.add(k); return true; }); return out.length <= 12 ? out : out.filter((_s, i) => Math.floor((i * 12) / out.length) !== Math.floor(((i - 1) * 12) / out.length)); }
/** 여행 사진 한 장. live 면 움직인다 */
function Shot(p: In & { s: Snap; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null); const { s } = p;
  useEffect(() => {
    const c = ref.current; const g = c?.getContext?.('2d'); if (!c || !g) return; const a = whoOf(p, s.s); const b = s.to ? whoOf(p, s.to) : undefined; const [k, id] = s.c.split(/:(.*)/); const name = k === 'ride' ? LANDS[id as keyof typeof LANDS]?.ride : k === 'ev' ? evOf(id)?.show ?? 'flash' : k === 'last' ? 'bus' : 'burst'; let raf = 0; let n = 0; const t0 = performance.now();
    const draw = (ms: number, t: number) => { const { w, h, k: q } = fit(c, 2); if (w < 2) return; g.setTransform(q, 0, 0, q, 0, 0); g.globalAlpha = 1; g.fillStyle = k === 'win' ? '#5f3dc4' : '#9bd4f5'; g.fillRect(0, 0, w, h); paintShow(g, name ?? 'burst', w, h, t, { face: a.face, acc: a.acc, color: a.color, face2: b?.face, color2: b?.color, full: fullFx(), ms }); };
    if (p.live) { const loop = (at: number) => { const ms = at - t0; draw(ms + 1_000, (ms % 4_200) / 4_200); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }
    // 얼굴 그림이 아직 안 읽혔을 수 있어서 몇 번 다시 그린다
    const again = () => { draw(1_240, 0.5); if (++n < 4) raf = window.setTimeout(again, 350); }; again(); return () => clearTimeout(raf);
  }, [s.c, s.s]);
  return <canvas ref={ref} aria-hidden="true" />;
}
export function tripCard(v: View, names: Record<string, string>): CardData {
  const name = (s: string) => cut(names[s] ?? '나간 사람'); const rows = ranks(v.ph, v.participants); const aw = tripAwards(v, v.participants); const gold = '#ffe066'; const b = boardOf(v.seed, v.s.len, v.crowd);
  const lines: CardLine[] = [{ text: dateText(v.phaseAt), size: 'small' }, { text: `🏆 ${rows.filter((r) => r.place === 1).map((r) => name(r.seat)).join(' · ')} 우승`, size: 'big', color: gold }, { text: b.lands.map((l) => LANDS[l].e).join(' → '), size: 'body' }];
  for (const r of rows) { const a = aw.find((x) => x.seat === r.seat); lines.push({ text: `${PLACE[r.place - 1] ?? `${r.place}.`} ${name(r.seat)}   📷 ${r.n}장`, size: 'body', left: true, color: r.place === 1 ? gold : undefined }); if (a) lines.push({ text: `        ${a.e} ${a.t}: ${a.why}`, size: 'small', left: true }); }
  const best = bestSnaps(v.album).filter((s) => !s.c.startsWith('win')).slice(0, 5); if (best.length) lines.push({ text: '여행 사진', size: 'h2' }, ...best.map((s): CardLine => ({ text: `${s.day}일째 ${snapText(s.c, name(s.s), s.to ? name(s.to) : undefined, eventTitle)}`, size: 'small' })));
  return { title: '🗺️ 온 가족 말판 여행', lines };
}

// ═══ 대기실 ═══
export function TripButton(p: { onOpen: () => void }) {
  return <button class="ft-open trip-open" onClick={() => { play('tap'); p.onOpen(); }}><span class="ft-open-ic" aria-hidden="true">🗺️</span><span><b>온 가족 말판 여행</b><small>주사위 굴려 떠나는 미니게임 여행</small></span></button>;
}
const LEN_E: Record<TripLen, string> = { short: '🎒', normal: '🧳', long: '🚀' };
/** 길이 고르기. 누르면 바로 떠난다. 나머지는 안 골라도 된다 */
export function TripSheet(p: { can: boolean; waiting: string; alone: boolean; saved?: Record<string, unknown>; onStart: (set: Record<string, string>) => void; onClose: () => void }) {
  const [level, setLevel] = useState(String(p.saved?.level ?? DEFAULTS.level)); const [hinder, setHinder] = useState(p.saved?.hinder !== 'off'); const [more, setMore] = useState(false);
  return (
    <LobbySheet title="🗺️ 온 가족 말판 여행" done="닫기" onClose={p.onClose}>
      <p class="ft-lead">어디까지 갈까요? 고르면 바로 떠나요. 주사위로 말을 옮기고, 칸마다 미니게임이나 깜짝 사건이 생겨요.</p>
      <div class="ft-lens">{(['short', 'normal', 'long'] as TripLen[]).map((l) => <button key={l} class={`ft-len ${l}`} disabled={!p.can} onClick={() => { play('ding'); p.onStart({ len: l, level, hinder: hinder ? 'on' : 'off' }); }}><i aria-hidden="true">{LEN_E[l]}</i><b>{LEN[l].title}</b><span>{LEN[l].min}</span><small>고장 {LEN[l].lands + 1}곳</small></button>)}</div>
      {!p.can && <p class="notice">{p.waiting}</p>}
      {p.alone && p.can && <p class="ft-note">혼자라서 NPC 셋이 같이 떠나요.</p>}
      <button class="chip ghost ft-more" aria-expanded={more} onClick={() => { play('tap'); setMore(!more); }}>{more ? '접기 ▴' : '더 고르기 (안 골라도 돼요) ▾'}</button>
      {more && <div class="ft-opts">
        <label class="row switch"><span><b>상대 방해</b><small>끄면 남의 사진을 가져가거나 자리를 바꾸는 일이 안 나와요</small></span><input type="checkbox" checked={hinder} onChange={(e) => { play('tap'); setHinder((e.target as HTMLInputElement).checked); }} /></label>
        <div class="tr-level" role="group" aria-label="놀이 난이도"><b>놀이 난이도</b>{[['easy', '🌱 쉬움'], ['normal', '🙂 보통'], ['hard', '🔥 어려움']].map(([k, t]) => <button key={k} class={`chip${level === k ? ' on' : ''}`} aria-pressed={level === k} onClick={() => { play('tap'); setLevel(k); }}>{t}</button>)}</div>
      </div>}
    </LobbySheet>
  );
}

// ═══ 방 화면과 나눠 쓰는 것 ═══
/** 놀이 중에도 여행 중인 것을 알게: 방 번호 자리에 */
export const TripTag = (p: { v: Pick<View, 'round' | 's' | 'sky' | 'step'> }) => <span class="ft-tag" title="온 가족 말판 여행">🗺️ <b>{Math.max(1, p.v.round)}</b>일째{p.v.step === 'over' && <em>곧 지도로</em>}</span>;
/** 방장이 🏠 를 누르면 */
export function TripMenu(p: { step: string; onAct: (a: TripAction) => void; onLobby: () => void; onClose: () => void }) {
  const go = (fn: () => void) => () => { play('tap'); p.onClose(); fn(); }; const row = (t: ComponentChildren, fn: () => void) => <button class="btn big" onClick={go(fn)}>{t}</button>;
  return (
    <div class="modal-backdrop" onClick={p.onClose}><div class="modal" role="dialog" aria-label="말판 여행" onClick={(e) => e.stopPropagation()}>
      <b class="lb-ask">여행을 어떻게 할까요?</b>
      {['play', 'over', 'next'].includes(p.step) && row('⏭ 이 놀이는 건너뛰기', () => p.onAct({ type: 'trip', do: 'skip' }))}
      {row('📖 여기까지 하고 사진첩 보기', () => p.onAct({ type: 'trip', do: 'finish' }))}{row('🏠 그만하고 대기실로', p.onLobby)}
      <button class="btn primary big" onClick={go(() => {})}>계속하기</button>
    </div></div>
  );
}
