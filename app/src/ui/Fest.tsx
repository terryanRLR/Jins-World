// 🏅 온 가족 운동회 화면: 대기실 단추와 길이 고르기 · 사이 화면(다음 종목 소개, 점수판) · 시상식 · 방장의 멈춤 창.
// 규칙과 점수는 engine/fest.ts, 종목은 engine/fest/events.ts, 모양은 fest.css. 게임 화면은 평소 것을 그대로 쓴다 (ui/Room.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type Award, type Fest, type FestAct, type FestLen, type FestOpts, EVENTS, GROUP_NAME, LENS, awardsOf, board, counted, eventOf, familyStars, got, hated, totalOf,
} from '../engine/fest';
import type { SeatInfo } from '../engine/types';
import type { CardData, CardLine } from '../engine/shareCard';
import { dateText, shortName as cut } from '../engine/shareCard';
import { winText } from '../engine/fest/events';
import type { Player } from '../net/room';
import { play, buzz } from '../sound/sfx';
import { buzzWin, playWin } from '../sound/winSound';
import { loadFestOpts, saveFestOpts, type Avatar as AvatarT } from '../profile/store';
import { Avatar } from './Avatar';
import { gameEntries, type Entry } from './catalog';
import { LobbySheet } from './LobbyParts';
import { fullFx } from './Moments';
import { EntryIcon } from './PhonePicker';
import { shortName } from './SeatStrip';
import { makeShow } from './winCanvas';

// ── 종목의 이름과 그림: 게임 고르기 목록에서 ──
let all: Map<string, Entry> | null = null;
export const entryOf = (k: string): Entry | undefined => { all ??= new Map(gameEntries({ trial: true }).map((e) => [e.key, e])); return all.get(k); };
export const eventTitle = (k: string): string => entryOf(k)?.title ?? k;
export const EventIcon = (p: { k: string }) => { const e = entryOf(p.k); return e ? <EntryIcon e={e} /> : <>🏅</>; };
export const lasts = (sec: number) => { const m = Math.floor(sec / 60); const s = Math.round((sec % 60) / 30) * 30; return m === 0 ? (sec < 40 ? '30초쯤' : '1분쯤') : s === 60 ? `${m + 1}분쯤` : s ? `${m}분 ${s}초쯤` : `${m}분쯤`; };

// ═══ 대기실 ═══
/** 대기실의 한 줄 단추 (방장) */
export function FestButton(props: { onOpen: () => void }) {
  return (
    <button class="ft-open" onClick={() => { play('tap'); props.onOpen(); }}>
      <span class="ft-open-ic" aria-hidden="true">🏅</span>
      <span><b>온 가족 운동회</b><small>길이만 고르면 여러 게임이 이어져요</small></span>
    </button>
  );
}

const LEN_KEYS: FestLen[] = ['short', 'normal', 'long'];
/** 길이 고르기. 누르면 바로 시작한다. 나머지는 안 골라도 된다 */
export function FestSheet(props: { can: boolean; waiting: string; alone: boolean; onStart: (len: FestLen, opts: FestOpts) => void; onClose: () => void }) {
  const [opts, setOpts] = useState<FestOpts>(loadFestOpts); const [more, setMore] = useState(false);
  const put = (o: Partial<FestOpts>) => { play('tap'); const n = { ...opts, ...o }; setOpts(n); saveFestOpts(n); };
  const flip = (k: string) => put({ off: opts.off.includes(k) ? opts.off.filter((x) => x !== k) : [...opts.off, k] });
  const list = EVENTS.filter((e) => !e.d3 || opts.d3);
  return (
    <LobbySheet title="🏅 온 가족 운동회" done="닫기" onClose={props.onClose}>
      <p class="ft-lead">얼마나 할까요? 고르면 바로 시작해요. 게임은 저절로 이어지고, 마지막에 시상식을 해요.</p>
      <div class="ft-lens">
        {LEN_KEYS.map((l) => (
          <button key={l} class={`ft-len ${l}`} disabled={!props.can} onClick={() => { play('ding'); props.onStart(l, opts); }}>
            <i aria-hidden="true">{LENS[l].emoji}</i><b>{LENS[l].title}</b><span>{LENS[l].min}분쯤</span><small>{LENS[l].slots.length}종목</small>
          </button>
        ))}
      </div>
      {!props.can && <p class="notice">{props.waiting}</p>}
      {props.alone && props.can && <p class="ft-note">혼자라서 NPC 셋이 같이 뛰어요.</p>}
      <button class="chip ghost ft-more" aria-expanded={more} onClick={() => { play('tap'); setMore(!more); }}>{more ? '접기 ▴' : '더 고르기 (안 골라도 돼요) ▾'}</button>
      {more && (
        <div class="ft-opts">
          <label class="row switch"><span><b>상대 방해</b><small>끄면 남에게 방해를 보내는 것이 모든 종목에서 빠져요</small></span>
            <input type="checkbox" checked={opts.hinder === 'on'} onChange={(e) => put({ hinder: (e.target as HTMLInputElement).checked ? 'on' : 'off' })} /></label>
          <label class="row switch"><span><b>3D 게임도</b><small>쿵쾅 탱크 · 으라차차 링 · 거대 대장 토벌. 느린 폰에서는 버벅일 수 있어요</small></span>
            <input type="checkbox" checked={opts.d3} onChange={(e) => put({ d3: (e.target as HTMLInputElement).checked })} /></label>
          <div class="ft-off-head"><b>빼고 싶은 종목</b>{opts.off.length > 0 && <button class="chip ghost" onClick={() => put({ off: [] })}>↺ 모두 넣기</button>}</div>
          <div class="ft-offs">
            {list.map((e) => <button key={e.k} class={`ft-ev${opts.off.includes(e.k) ? ' off' : ''}`} aria-pressed={!opts.off.includes(e.k)} onClick={() => flip(e.k)}><span aria-hidden="true"><EventIcon k={e.k} /></span>{eventTitle(e.k)}</button>)}
          </div>
        </div>
      )}
    </LobbySheet>
  );
}

// ═══ 사이 화면 ═══
interface ScreenProps {
  fest: Fest; now: number; mySeat: string; isHost: boolean; together: boolean; hostSeat?: string;
  players: Record<string, Player>; names: Record<string, string>; seats: SeatInfo[];
  onAct: (a: FestAct) => void; onAgain: () => void; onLobby: () => void; onPhoto: () => void; /** 방장의 「그만하기」 창 */ onMenu: () => void;
}
const faceOf = (p: ScreenProps, s: string): AvatarT => p.players[s]?.avatar ?? { face: p.fest.who[s]?.f ?? '🙂', bg: '#dee2e6', acc: '' };
const nameOf = (p: Pick<ScreenProps, 'names' | 'fest'>, s: string): string => shortName(p.names[s] ?? p.fest.who[s]?.n ?? '나간 사람');
/** 지금 방에 있는 사람들의 자리 */
const here = (f: Fest, players: Record<string, Player>) => { const l = counted(f).filter((s) => players[s]); return l.length ? l : counted(f); };

/** 몇 번째 종목인지: 지난 것 · 지금 · 남은 것 · 마지막(별) */
function Dots(p: { f: Fest }) {
  const { f } = p; const done = f.log.length;
  return <div class="ft-dots" role="img" aria-label={`${f.plan.length}종목 가운데 ${Math.min(f.plan.length, f.i + 1)}번째`}>{f.plan.map((k, i) => <i key={i} class={`${i < done ? (f.log[i]?.skip ? 'skip' : 'done') : i === f.i ? 'now' : ''}${i === f.plan.length - 1 ? ' last' : ''}`}>{i < done && !f.log[i]?.skip ? <EventIcon k={k} /> : i === f.plan.length - 1 ? '★' : ''}</i>)}</div>;
}

export function FestScreen(p: ScreenProps) {
  const { fest: f } = p;
  return (
    <div class={`ft ft-${f.step}`}>
      {f.step === 'end' ? <End {...p} /> : f.step === 'tally' ? <Tally {...p} key={f.log.length} /> : f.step === 'next' ? <Next {...p} /> : <div class="ft-wait"><span class="ft-wait-ic" aria-hidden="true">🏅</span><b>운동회를 준비하고 있어요</b></div>}
    </div>
  );
}

function Next(p: ScreenProps) {
  const { fest: f, now } = p; const k = f.plan[f.i]; const e = entryOf(k); const ev = eventOf(k); const last = f.i === f.plan.length - 1;
  const seated = p.players[p.mySeat]?.role === 'player'; const people = p.seats.filter((x) => x.role === 'player' && !x.isNpc && !x.brb && x.awayMs < 10_000);
  const ready = people.filter((x) => f.ok[x.id]).length; const nope = people.filter((x) => f.no[x.id]).length; const left = f.hold ? 0 : Math.max(0, Math.ceil((f.until - now) / 1000)); const ok = !!f.ok[p.mySeat];
  // 새 종목이 나올 때마다 한 번. 바꿔도 다시
  useEffect(() => { play('pop'); if (last) play('ding'); }, [k]);
  const rows = board(f, here(f, p.players));
  const why = people.length < 1 || p.seats.filter((x) => x.role === 'player' && !x.brb).length < 2 ? '한 사람 더 오면 시작해요' : f.hold ? '⏸ 잠깐 멈췄어요. 방장이 누르면 이어서 해요' : ready === people.length && ready > 0 ? '시작해요!' : `${left}초 뒤에 저절로 시작해요${people.length > 1 ? ` · 준비 ${ready}/${people.length}` : ''}`;
  return (
    <>
      <div class="ft-main">
        <Dots f={f} />
        <section class={`ft-card${last ? ' last' : ''}`} key={k} aria-live="polite">
          <div class="ft-card-top">
            <span class="ft-ic" aria-hidden="true"><EventIcon k={k} /></span>
            <span class="ft-tt"><small>{last ? '마지막 종목' : `${f.i + 1}번째 종목`}</small><b>{e?.title ?? k}</b><em>{ev ? `${GROUP_NAME[ev.group]} · ${lasts(ev.sec)}` : ''}</em></span>
            {last && <span class="ft-x2">점수<b>두 배</b></span>}
          </div>
          <div class="ft-how">
            {e?.about && <p>{e.about.play}</p>}
            {e?.about && <p class="ab-win"><span aria-hidden="true">🏆</span> {ev?.group === 'coop' ? '이기고 지는 사람이 없어요. 별을 많이 모을수록 모두 점수를 많이 받아요.' : winText(k, e.about.win)}</p>}
            {ev?.tip && <p class="ft-tip"><span aria-hidden="true">✂️</span> {ev.tip}</p>}
          </div>
        </section>
      </div>
      <div class="ft-side">
        {f.log.length > 0 && <div class="ft-chips" aria-label="지금까지 점수">{rows.map((r) => <span key={r.seat} class={r.seat === p.mySeat ? 'me' : ''}><Avatar avatar={faceOf(p, r.seat)} size={26} /><b>{r.total}</b></span>)}</div>}
        {f.log.length === 0 && <p class="ft-rule">1등 <b>5점</b> · 2등 <b>3점</b> · 3등 <b>2점</b> · 함께하면 <b>1점</b></p>}
        <p class={`ft-count${left <= 5 && !f.hold ? ' soon' : ''}`} role="status">{why}</p>
        {!seated ? <p class="ft-note big">{p.isHost ? '👀 구경하면서 진행하고 있어요' : '👀 구경하고 있어요. 앉으면 못 한 종목도 1점씩 받아요'}</p> : p.isHost
          ? <button class="btn primary huge" onClick={() => { play('tap'); buzz(15); p.onAct('go'); }}>▶ 바로 시작</button>
          : <button class={`btn huge${ok ? ' ft-ok' : ' primary'}`} aria-pressed={ok} onClick={() => { play('tap'); buzz(15); p.onAct('ok'); }}>{ok ? '✔ 준비됐어요' : '준비됐어요!'}</button>}
        <div class="ft-acts">
          {p.isHost && !seated && <button class="chip on" onClick={() => { play('tap'); p.onAct('go'); }}>▶ 바로 시작</button>}
          {p.isHost && <button class="chip" onClick={() => { play('tap'); p.onAct('swap'); }}>🔀 다른 종목</button>}
          {p.isHost && <button class={`chip${f.hold ? ' on' : ''}`} onClick={() => { play('tap'); p.onAct('hold'); }}>{f.hold ? '▶ 이어서' : '⏸ 멈추기'}</button>}
          {p.isHost && <button class="chip ghost" onClick={() => { play('tap'); p.onMenu(); }}>🏠 그만하기</button>}
          {seated && !p.isHost && <button class={`chip${f.no[p.mySeat] ? ' on' : ' ghost'}`} aria-pressed={!!f.no[p.mySeat]} onClick={() => { play('tap'); p.onAct('no'); }}>👎 이거 말고{nope > 0 ? ` ${nope}` : ''}</button>}
          {p.isHost && nope > 0 && <span class="ft-nope">👎 {nope}</span>}
        </div>
        {nope > 0 && !hated(f, p.seats) && <p class="ft-note">👎 가 반을 넘으면 다른 종목으로 바뀌어요</p>}
      </div>
    </>
  );
}

const PLACE = ['🥇', '🥈', '🥉'];
/** 한 종목이 끝난 뒤: 받은 점수가 붙고, 순서가 바뀐다 */
function Tally(p: ScreenProps) {
  const { fest: f, now } = p; const l = f.log[f.log.length - 1]; const seats = here(f, p.players); const [on, setOn] = useState(now - f.at > 4_000);
  useEffect(() => { if (on) return; const t = setTimeout(() => { setOn(true); play(got(l, p.mySeat) >= 4 ? 'win' : 'pop'); }, 1_500); return () => clearTimeout(t); }, []);
  const old = board(f, seats, f.log.slice(0, -1)); const fresh = board(f, seats); const rows = on ? fresh : old; const last = f.log.length === f.plan.length; const first = f.log.length === 1;
  const star = l?.star; const npcToo = !f.npc && Object.entries(f.who).some(([s, w]) => w.npc && p.players[s]);
  if (!l) return null;
  return (
    <>
      <Dots f={f} />
      <h2 class="ft-h"><span class="ft-ic sm" aria-hidden="true"><EventIcon k={l.k} /></span><span>{eventTitle(l.k)}{l.x ? <em>두 배!</em> : null}</span></h2>
      <p class="ft-sub">{star !== undefined ? <>다 같이 <b class="ft-stars">{'★'.repeat(star)}{'☆'.repeat(3 - star)}</b> 모두 {l.x ? 2 : 1}점에 별만큼 더!</> : npcToo ? 'NPC 는 등수에서 빼고 셌어요' : '이만큼 받았어요'}</p>
      <ol class="ft-rows" style={{ '--n': seats.length }}>
        {fresh.map((r) => {
          const i = rows.findIndex((x) => x.seat === r.seat); const row = rows[i]; const was = old.find((x) => x.seat === r.seat)!; const up = was.place - r.place; const n = got(l, r.seat); const did = l.p[r.seat] !== undefined; const rank = l.r?.[r.seat];
          return (
            <li key={r.seat} class={`${r.seat === p.mySeat ? 'me' : ''}${row.place === 1 && !(first && !on) ? ' top' : ''}`} style={{ transform: `translateY(calc(${i} * (var(--rh) + 6px)))` }}>
              <span class="ft-pl">{first && !on ? '·' : row.place}</span>
              <Avatar avatar={faceOf(p, r.seat)} size={34} ring={p.players[r.seat]?.color} />
              <span class="ft-nm"><b>{nameOf(p, r.seat)}</b><small>{!did ? '이번에는 쉬었어요' : rank ? `${PLACE[rank - 1] ?? ''} ${rank}등` : star !== undefined ? '함께했어요' : '모두 비겼어요'}</small></span>
              {on && !first && up !== 0 && <span class={`ft-mv ${up > 0 ? 'up' : 'dn'}`}>{up > 0 ? `▲${up}` : `▼${-up}`}</span>}
              <span class={`ft-plus${on ? ' in' : ''}`}>+{n}</span>
              <span class="ft-tot">{on ? r.total : r.total - n}</span>
            </li>
          );
        })}
      </ol>
      <div class="ft-foot">
        <p class="ft-count" role="status">{last ? '곧 시상식이에요!' : '곧 다음 종목이 나와요'}</p>
        {p.isHost && <button class="btn" onClick={() => { play('tap'); p.onAct('go'); }}>{last ? '🏅 시상식으로' : '다음 종목 ▶'}</button>}
      </div>
    </>
  );
}

// ═══ 시상식 ═══
/** 셋째 · 둘째 · 첫째가 나오는 때, 상 목록이 나오는 때 (ms) */
const STAGE = [1_200, 3_200, 5_600, 8_400];
function End(p: ScreenProps) {
  const { fest: f, now } = p; const t = now - f.at; const stage = STAGE.filter((x) => t >= x).length; const live = t < STAGE[3] + 1_500;
  const seats = here(f, p.players); const rows = board(f, seats); const played = f.log.filter((l) => !l.skip); const none = played.length === 0;
  const at = (n: number) => rows.filter((r) => r.place === n); const champ = at(1); const second = at(2); const third = at(3);
  const iWon = champ.some((r) => r.seat === p.mySeat); const awards = awardsOf(f, seats); const stars = familyStars(f.log);
  const cv = useRef<HTMLCanvasElement>(null); const stop = useRef<() => void>(() => {}); const was = useRef(live ? 0 : 9);
  useEffect(() => () => stop.current(), []);
  useEffect(() => {
    if (none || stage <= was.current) return; was.current = stage; if (!live) return;
    if (stage === 1 && third.length) { play('pop'); buzz(20); } else if (stage === 2 && second.length) { play('ding'); buzz([20, 40, 20]); } else if (stage === 3) {
      // 한자리에 모였으면 큰 소리는 우승한 폰 하나에서 (그 폰이 없으면 방장 폰)
      const lead = champ.find((r) => p.players[r.seat] && !p.players[r.seat].isNpc && !(p.seats.find((x) => x.id === r.seat)?.awayMs))?.seat ?? p.hostSeat;
      stop.current(); stop.current = playWin(5, { main: iWon || lead === p.mySeat ? 'mine' : p.together ? 'none' : 'other', lose: false }); buzzWin(5, iWon, false); party(cv.current, f.id);
    } else if (stage === 4) play('join');
  }, [stage]);
  if (none) return (<><div class="ft-wait"><span class="ft-wait-ic" aria-hidden="true">🏅</span><b>아직 끝난 종목이 없어서 시상식은 다음에 해요</b></div><Close {...p} photo={false} /></>);
  const block = (l: typeof rows, n: 1 | 2 | 3, from: number) => (
    <div class={`ft-pod p${n}${stage >= from ? ' in' : ''}`}>
      <div class="ft-pod-who">{l.slice(0, 4).map((r) => <span key={r.seat} class="ft-pod-one"><Avatar avatar={faceOf(p, r.seat)} size={n === 1 ? (l.length > 2 ? 48 : 74) : l.length > 2 ? 36 : 52} ring={p.players[r.seat]?.color} /><b>{nameOf(p, r.seat)}</b></span>)}</div>
      <div class="ft-pod-box"><i>{PLACE[n - 1]}</i><span>{l[0]?.total ?? 0}점</span></div>
    </div>
  );
  return (
    <>
      <canvas ref={cv} class="ft-party" aria-hidden="true" />
      <div class="ft-endmain">
        <h2 class="ft-h end">🏅 시상식</h2>
        <p class="ft-sub" role="status">{stage < 1 ? '두구두구두구…' : stage < 3 ? (stage === 1 && third.length ? '3등!' : second.length ? '2등! 그리고…' : '그리고…') : `${champ.length > 2 ? `${champ.length}명이 나란히` : champ.map((r) => nameOf(p, r.seat)).join(' · ')} 우승!`}</p>
        <div class={`ft-podium n${1 + Number(second.length > 0) + Number(third.length > 0)}`}>
          {second.length > 0 && block(second, 2, 2)}{block(champ, 1, 3)}{third.length > 0 && block(third, 3, 1)}
        </div>
      </div>
      <div class={`ft-awards${stage >= 4 ? ' in' : ''}`}>
        {stage >= 4 && <>
          <p class="ft-sub">{played.length}종목을 함께했어요{stars > 0 ? ` · 다 같이 모은 별 ★${stars}` : ''}</p>
          <ul>{awards.map((a, i) => <Prize key={a.seat} a={a} i={i} p={p} total={totalOf(f.log, a.seat)} place={rows.find((r) => r.seat === a.seat)?.place ?? 0} />)}</ul>
        </>}
      </div>
      <Close {...p} photo={stage >= 3} />
    </>
  );
}
function Prize(q: { a: Award; i: number; p: ScreenProps; total: number; place: number }) {
  const { a, p } = q;
  return <li class={a.seat === p.mySeat ? 'me' : ''} style={{ animationDelay: `${q.i * 0.12}s` }}><Avatar avatar={faceOf(p, a.seat)} size={38} /><span><b>{nameOf(p, a.seat)}<small> {q.place}등 · {q.total}점</small></b><em>{a.emoji} {a.title}</em><small>{a.why}</small></span></li>;
}
function Close(p: ScreenProps & { photo: boolean }) {
  return (
    <div class="ft-foot end">
      {p.photo && <button class="btn" onClick={() => { play('tap'); p.onPhoto(); }}>📸 사진으로 저장</button>}
      {p.isHost ? <><button class="btn ghost" onClick={() => { play('tap'); p.onLobby(); }}>대기실로</button><button class="btn primary" onClick={() => { play('ding'); p.onAgain(); }}>🔁 한 번 더</button></> : <p class="hint">방장이 다음을 고르고 있어요</p>}
    </div>
  );
}
/** 색종이와 불꽃 (승자 연출의 그림을 같이 쓴다) */
function party(c: HTMLCanvasElement | null, seed: number) {
  const g = c?.getContext('2d'); if (!c || !g) return; const full = fullFx(); const W = window.innerWidth; const H = window.innerHeight; const dpr = Math.min(window.devicePixelRatio || 1, full ? 1.5 : 1); const ms = 5_200;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const draw = makeShow({ w: W, h: H, level: full ? 5 : 3, ms, tone: 'final', color: '#ffe066', stars: [{ x: W / 2, y: H * 0.3 }], flows: [], seed: seed % 1e9 }, (w, h) => { const n = document.createElement('canvas'); n.width = w; n.height = h; return n; });
  const t0 = performance.now(); let was = t0; let slow = 0; let half = !full;
  const loop = (at: number) => { if (!c.isConnected) return; const t = at - t0; if (at - was > 34 && ++slow > 5) half = true; was = at; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (t >= ms) { c.width = 0; c.height = 0; return; } draw(g, Math.max(0, t), half); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

// ═══ 게임 중 ═══
/** 게임 위쪽의 방 번호 자리에: 🏅 3/8 */
export const FestTag = (p: { f: Fest }) => <span class="ft-tag" title="온 가족 운동회">🏅 <b>{p.f.i + 1}</b>/{p.f.plan.length}{p.f.i === p.f.plan.length - 1 && <em>두 배</em>}</span>;

/** 방장이 게임 중에 🏠 를 누르면 */
export function FestMenu(p: { f: Fest; onAct: (a: FestAct) => void; onLobby: () => void; onClose: () => void }) {
  const go = (fn: () => void) => () => { play('tap'); p.onClose(); fn(); }; const done = p.f.log.some((l) => !l.skip); const mid = p.f.step === 'play';
  return (
    <div class="modal-backdrop" onClick={p.onClose}>
      <div class="modal" role="dialog" aria-label="운동회" onClick={(e) => e.stopPropagation()}>
        <b class="lb-ask">운동회를 어떻게 할까요?</b>
        {mid && <button class="btn big" onClick={go(() => p.onAct('skip'))}>⏭ 이 종목은 건너뛰기</button>}
        {done && <button class="btn big" onClick={go(() => p.onAct('finish'))}>🏅 여기까지 하고 시상식</button>}
        <button class="btn big" onClick={go(p.onLobby)}>🏠 그만하고 대기실로</button>
        <button class="btn primary big" onClick={go(() => {})}>계속하기</button>
      </div>
    </div>
  );
}

// ═══ 사진 ═══
export function festCard(f: Fest, names: Record<string, string>, seats: string[]): CardData {
  const name = (s: string) => cut(names[s] ?? f.who[s]?.n ?? '나간 사람'); const rows = board(f, seats); const gold = '#ffe066'; const awards = awardsOf(f, seats); const played = f.log.filter((l) => !l.skip); const stars = familyStars(f.log);
  const lines: CardLine[] = [{ text: dateText(f.id), size: 'small' }, { text: `🏆 ${rows.filter((r) => r.place === 1).map((r) => name(r.seat)).join(' · ')} 우승`, size: 'big', color: gold }, { text: '점수', size: 'h2' }];
  for (const r of rows) { const a = awards.find((x) => x.seat === r.seat); lines.push({ text: `${PLACE[r.place - 1] ?? `${r.place}.`} ${name(r.seat)}   ${r.total}점`, size: 'body', left: true, color: r.place === 1 ? gold : undefined }); if (a) lines.push({ text: `        ${a.emoji} ${a.title}: ${a.why}`, size: 'small', left: true }); }
  lines.push({ text: `${played.length}종목`, size: 'h2' }, { text: played.map((l) => eventTitle(l.k)).join(' · '), size: 'small' });
  if (stars) lines.push({ text: `다 같이 모은 별 ★${stars}`, size: 'body', color: gold });
  return { title: '🏅 온 가족 운동회', lines };
}
export { here as festSeats };
