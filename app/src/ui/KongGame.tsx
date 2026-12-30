// 🌱 콩알총 대소동 화면. 셈은 engine/kong (내 폰이 굴리는 KongRun), 그림은 ui/kong/, 규칙과 별은 engine/kong.ts.
// 화면 아무 데나 누른 채 밀면 걷는다. 총은 저절로 나간다. 컴퓨터는 화살표나 WASD. 들판은 넓고, 화면은 나를 따라다닌다.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { PRAISE, fameOf, fieldOf, fledOf, picking, playNo, praiseOf, routeOf, sackAt, sacksOf, starsOf, waveNo, type KongAction, type KongView } from '../engine/kong';
import { ARMS, BAG, BEAT, DRAGON, FIELD, FIELD_NAME, FLOORS, FOES, GRIND, ITEMS, LID, MAX_LV, MOLE, TASTES, THUNDER, TWISTS, U, cardName, cardText, isArm, isBoss, lvOf, modsOf, ownedOf, waveOf, type Card } from '../engine/kong/data';
import { KongRun } from '../engine/kong/run';
import { HELP_T, STATS, tofuAt, type Event } from '../engine/kong/world';
import { iga } from '../engine/josa';
import type { NpcLevel } from '../engine/types';
import type { ChatMsg, Player } from '../net/room';
import type { LiveLink, OpenLive } from '../net/live';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { Avatar, Face } from './Avatar';
import { FinalExtra } from './FinalBoard';
import { GameLabel } from './GameIcon';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { TAU, bean, bolt, boomer, cloud, colorOf, floor, foe, gift, grinding, ground, hero, hunt, meteor, mound, peanut, pea, pod, pointer, puffy, ray, redbean, rock, rolling, seed, serpent, strike, swipe, text, tofu, warn, type G } from './kong/art';
import { CardPic, FoePic } from './kong/Pic';
import { setClock, untilServer } from './mini/common';
import { Particles } from './mini/particles';
import { isStopped, playNow } from './mini/playClock';
import { Stage, type Pointer } from './mini/Stage';

export function rulesText(s: KongView['s']): string[] {
  return [
    '온 가족이 한편이에요. 콩밭으로 몰려드는 먹깨비를 다 같이 막아요.',
    '화면 아무 데나 누른 채 밀면 걸어요. 총은 저절로 나가니까 잘 피하기만 하면 돼요. (컴퓨터는 화살표나 WASD)',
    '먹깨비가 떨군 콩을 주워요. 콩주머니가 찰 때마다 물결이 끝나고 고를 카드가 한 장 늘어요. 못 주운 콩은 참새가 먹어요.',
    `물결 하나를 막으면 카드를 골라 무기를 키워요. 무기는 네 가지, 도움 물건은 세 가지까지 들 수 있고, 다섯 단계까지 키우면 특제 무기가 돼요.`,
    '먹깨비에게 닿으면 하트가 하나 줄어요. 다 줄면 콩깍지에 들어가요. 식구가 옆에 2초쯤 서 있으면 일어나고, 아무도 안 와도 14초 뒤에 일어나요.',
    `모두 쓰러지면 ${TASTES[s.taste].spare ? `다 같이 ${TASTES[s.taste].spare}번 더 일어날 수 있어요. ` : ''}${TASTES[s.taste].spare ? '그다음에는 끝나요.' : '거기서 끝나요.'} 한두 명이면 한 번 더 봐줘요.`,
    '들판과 대장, 별난 먹깨비, 고를 수 있는 무기가 할 때마다 달라져요. 물결마다 별난 일이 생기기도 해요: ' + Object.values(TWISTS).map((x) => `${x.emoji} ${x.name}`).join(' · '),
    '보따리깨비를 잡으면 선물이 나와요: ' + ITEMS.map((x) => `${x.emoji} ${x.text}`).join(' · '),
    ...FOES.slice(1).map((f) => `${f.name}: ${f.text}`),
  ];
}
const SECS = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const Stars = (p: { n: number; big?: boolean }) => <span class={`bs-stars${p.big ? ' big' : ''}`} role="img" aria-label={`별 ${p.n}개`}>{[0, 1, 2].map((i) => <i key={i} class={i < p.n ? 'on' : ''} style={{ '--i': i }}>★</i>)}</span>;
const Hearts = (p: { n: number; of: number }) => <span class="kg-hearts" role="img" aria-label={`하트 ${p.n}개`}>{p.of > 8 ? <><i class="on">♥</i><b>{p.n}</b></> : Array.from({ length: p.of }, (_, i) => <i key={i} class={i < p.n ? 'on' : ''}>♥</i>)}</span>;

export interface KongProps {
  state: KongView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: KongAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 자리를 바로 알리는 길 (온라인만) */
  live?: OpenLive;
  /** 한 장면마다: 지난 ms · 셈과 그림에 든 ms · 먹깨비 수 (미리보기에서 버벅임을 잰다) */
  onFrame?: (dt: number, cost: number, foes: number) => void;
}
type P = KongProps & { st: KongView };
export function KongGame(props: KongProps) {
  setClock(props.clock); const st = props.state; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'kong') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <TeamBoard {...props} st={st} />;
  if (st.phase === 'wait') return <div class="dice-game fit-game kg"><div class="target-box"><div class="cup">🌱</div><div>자리에 앉으면 콩밭으로 나가요</div></div></div>;
  return (
    <div class={`dice-game fit-game kg ${fieldOf(st)}`}>
      {st.phase === 'pick' ? <Picker key={`p${playNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} /> : <Arena key={`a${playNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />}
      {st.phase === 'result' && <Closed {...props} st={st} />}
      {help && <HelpSheet title="🌱 콩알총 대소동" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}

// ═══ 카드 고르기 ═══
const Pips = ({ lv }: { lv: number }) => <span class="kg-pips" aria-hidden="true">{Array.from({ length: MAX_LV }, (_, i) => <i key={i} class={i < lv ? 'on' : i === lv ? 'new' : ''} />)}</span>;
function Picker(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const took = st.took[me] ?? 0; const [mine, setMine] = useState<{ n: number; c: Card } | null>(null); const brb = !!players[me]?.brb; const l = picking(st, me); const wait = mine !== null && mine.n >= took; const left = st.deal - took; const last = st.past[st.past.length - 1]; const g = st.gear[me]; const ahead = waveOf(st.seed, waveNo(st));
  const sec = Math.max(0, Math.ceil(untilServer(st.endAt) / 1000)); useEffect(() => { if (sec <= 5 && sec > 0 && l.length && !wait) S.hurry(sec); }, [sec]); useEffect(() => { S.unfold(); }, [took]);
  const pick = (c: Card) => { if (wait || brb) return; setMine({ n: took, c }); buzz(20); if (lvOf(g, c) + 1 >= MAX_LV) S.quiltDone(); else S.power(); p.onAction({ type: 'pick', n: took, c }); };
  return (
    <div class="kg-pick">
      <div class="kg-head">
        {last ? <><small>{last.win ? `물결 ${st.round - 1} 막았다!` : ''}</small><h2>{left > 0 && l.length ? (st.deal > 1 ? `카드 고르기 ${Math.min(st.deal, took + 1)}/${st.deal}` : '카드 고르기') : '다 골랐어요'}</h2><p>먹깨비 <b>{last.kills}마리</b> · 콩 <b>{last.beans}알</b>{st.deal > 1 && <> · 콩주머니가 차서 <b>카드 +{st.deal - 1}</b></>}</p></> : <><small>콩알총은 누구나 들고 있어요</small><h2>첫 무기 고르기</h2><p>식구마다 다른 것을 들면 더 든든해요</p></>}
        {last && <p class="kg-next">다음 {ahead.boss >= 0 ? <><FoePic k={ahead.boss} size={26} /> <b>{FOES[ahead.boss].name}</b></> : ahead.twist ? <b>{TWISTS[ahead.twist].emoji} {TWISTS[ahead.twist].name}</b> : <b>물결 {st.round}</b>}</p>}
        <button class="chip ghost kg-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>
      {l.length > 0 && g && !brb ? <div class="kg-cards" key={took}>{l.map((c, i) => { const lv = lvOf(g, c); const best = lv + 1 >= MAX_LV; return (
        <button key={c} class={`kg-card${isArm(c) ? '' : ' help'}${best ? ' best' : ''}${wait && mine?.c === c ? ' took' : wait ? ' not' : ''}`} style={{ '--i': i }} disabled={wait} onClick={() => pick(c)}>
          <CardPic c={c} size={62} /><span class="kg-ct"><em>{best ? '특제!' : lv ? `${lv + 1}단계` : isArm(c) ? '새 무기' : '새 도움'}</em><b>{cardName(c, lv + 1)}</b><small>{cardText(c, lv)}</small><Pips lv={lv} /></span>
        </button>); })}</div>
        : <div class="kg-waitbox">{brb ? '🚽 쉬는 동안 NPC가 골라 줘요' : g ? '식구들이 고르고 있어요…' : '👀 다음 물결부터 같이 해요'}</div>}
      {g && <div class="kg-mine" aria-label="내가 가진 것">{ownedOf(g).map((x) => <span key={x.c} class={x.lv >= MAX_LV ? 'best' : ''}><CardPic c={x.c} size={30} label={cardName(x.c, x.lv)} /><b>{x.lv}</b></span>)}</div>}
      <div class="kg-crew">{st.participants.map((x) => players[x] && <span key={x} id={`seat-${x}`} class={(st.took[x] ?? 0) >= st.deal ? 'ok' : ''}><span class="seat-avatar"><Face face={players[x].avatar.face} /></span><small>{(st.took[x] ?? 0) >= st.deal ? '✓' : `${st.took[x] ?? 0}/${st.deal}`}</small></span>)}<b class={`kg-left${sec <= 5 ? ' hot' : ''}`} role="timer">{sec}</b></div>
      <span class="sr-only">{names[me]}</span>
    </div>
  );
}

// ═══ 끝 ═══
function Closed({ st }: P) {
  const all = routeOf(st.s).length; const n = st.past.filter((x) => x.win).length; const stars = starsOf(st); const kills = st.past.reduce((a, x) => a + x.kills, 0);
  return (
    <div class="kt-result bs-closed kg-closed" role="status">
      <h2>{n >= all ? '콩밭을 지켰다!' : `물결 ${st.past.length}에서 쓰러졌어요`}</h2><Stars n={stars} big />
      <ul><li>막은 물결 <b>{n}/{all}</b></li><li>물리친 먹깨비 <b>{kills.toLocaleString('ko-KR')}마리</b></li><li>모은 콩 <b>{st.beans.toLocaleString('ko-KR')}알</b></li></ul>
      {n >= all && fledOf(st) && <p class="bs-more">대왕을 놓쳤어요. 대왕까지 잡으면 별 셋!</p>}
      <WinPlate />
    </div>
  );
}
function TeamBoard(p: P) {
  const { st, players, names, mySeat } = p; const extra = useContext(FinalExtra); const all = routeOf(st.s).length; const n = st.past.filter((x) => x.win).length; const stars = starsOf(st); const seats = Object.keys(st.did).filter((x) => players[x]); const pr = praiseOf(st.did, seats); const kills = st.past.reduce((a, x) => a + x.kills, 0); const K = STATS.indexOf('kill');
  return (
    <div class="dice-game final fb bs-final">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text="🌱 콩알총 대소동" /> 끝!</h2>
          <div class="bs-fame"><small>우리가 지킨 곳은</small><b>{fameOf(stars)}</b><Stars n={stars} /><span>물결 {n}/{all} · 먹깨비 {kills.toLocaleString('ko-KR')}마리</span></div>
          <ol class="ranking bs-praise">{seats.map((x) => { const a = PRAISE[pr[x]?.stat ?? 'kill']; const g = st.gear[x]; return <li key={x} id={`seat-${x}`} class={x === mySeat ? 'mine' : ''}><Avatar avatar={players[x].avatar} size={40} ring={players[x].color} /><span class="fb-name"><b>{names[x]}{x === mySeat && <span class="me-tag">나</span>}</b><small>{(st.did[x]?.[K] ?? 0).toLocaleString('ko-KR')}마리{pr[x] && pr[x].stat !== 'kill' ? ` · ${pr[x].n.toLocaleString('ko-KR')}${a.unit}` : ''}</small>{g && <span class="kg-mine small">{ownedOf(g).filter((o) => isArm(o.c)).map((o) => <span key={o.c} class={o.lv >= MAX_LV ? 'best' : ''}><CardPic c={o.c} size={22} label={cardName(o.c, o.lv)} /><b>{o.lv}</b></span>)}</span>}</span><span class="bs-tag">{a.emoji} {a.title}</span></li>; })}</ol>
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {p.isHost ? <div class="actions fb-act"><button class="btn ghost" onClick={p.onLobby}>대기실로</button><button class="btn primary huge" onClick={p.onAgain}>🔁 한 번 더</button></div> : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}

// ═══ 싸움 ═══
interface Hud { left: number; kills: number; hp: number; down: boolean; big: string; note: string; bad: boolean; live: boolean; sack: number; cards: number; crew: string; boss: number; spare: number; cold: boolean; wait: boolean; more: boolean }
const HUD0: Hud = { left: 0, kills: 0, hp: 9, down: false, big: '', note: '', bad: false, live: false, sack: 0, cards: 0, crew: '', boss: -1, spare: 0, cold: false, wait: false, more: false };
/** 화면 가로세로에 맞춘 한 칸의 크기: 짧은 쪽에 열한 칸, 긴 쪽이 스물두 칸을 안 넘게 (그 밖에서 먹깨비가 나온다) */
export const zoomOf = (w: number, h: number): number => Math.max(Math.min(w, h) / 11, Math.max(w, h) / 21.5);
const KEYS: Record<string, [number, number]> = { ArrowUp: [0, -1], w: [0, -1], W: [0, -1], 'ㅈ': [0, -1], ArrowRight: [1, 0], d: [1, 0], D: [1, 0], 'ㅇ': [1, 0], ArrowDown: [0, 1], s: [0, 1], S: [0, 1], 'ㄴ': [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], 'ㅁ': [-1, 0] };
const POP = ['#c79bff', '#ff9fc0', '#7fd0d8', '#ffc078', '#c0eb75', '#ffe066', '#a5d8ff', '#ff8787', '#d8b48a', '#e599f7', '#ced4da', '#ffe066', '#8ce99a', '#a5c4ff', '#ff922b', '#d9b08c'];
/** 처음 나오는 먹깨비: 앞 물결에 없던 것 */
const newFoes = (st: KongView): number[] => { const r = routeOf(st.s); const seen = new Set<number>(); r.slice(0, st.round - 1).forEach((w) => waveOf(st.seed, w).mix.forEach((v, k) => v && seen.add(k))); const w = waveOf(st.seed, waveNo(st)); return [...(w.boss >= 0 ? [w.boss] : []), ...w.mix.flatMap((v, k) => (v && !seen.has(k) ? [k] : []))].slice(0, 3); };

function Arena(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(playNow() + untilServer(st.goAt)).current; const clock = () => playNow() - T0; const field = fieldOf(st); const wave = waveOf(st.seed, waveNo(st)); const twist = wave.twist ? TWISTS[wave.twist] : null; const end = wave.secs * 1000;
  const link = useRef<LiveLink | null>(null); const run = useRef<KongRun>(null as never); const levels = useRef<Record<string, NpcLevel>>(null as never); levels.current ??= Object.fromEntries(st.participants.filter((x) => players[x]?.isNpc).map((x) => [x, players[x].npcLevel ?? 'normal'])); run.current ??= new KongRun(me, st, levels.current, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l) }, clock()); const R = run.current; const mine = R.mine; const brb = !!players[me]?.brb;
  const V = useRef({ ms: 0, count: 9, big: '', bigAt: -1e9, note: '', noteAt: -1e9, bad: false, shown: -1e9, s: 36, cx: FIELD / 2, cy: FIELD / 2, w: 0, h: 0, fx: new Particles(fullFx()), pad: -1, ox: 0, oy: 0, dx: 0, dy: 0, keys: new Set<string>(), hot: new Map<number, number>(), fire: new Map<string, number>(), aim: [] as number[], look: new Map<number, number>(), swipes: [] as { p: number; r: number; a: number; wide: number; at: number }[], bolts: [] as { l: number[]; at: number }[], rays: [] as { p: number; x: number; y: number; d: number; r: number; l: number; at: number }[], strikes: [] as { x: number; y: number; at: number }[], picks: [] as { x: number; y: number; p: number; at: number; big: boolean }[], popAt: -1e9, pewAt: -1e9, mile: 0, sacks: sacksOf(st.beans, st.participants.length), slow: 0, lite: false, cost: 0, order: [] as number[], bossId: 0, slam: -1e9, tick: 99, more: false }).current;
  const [hud, setHud] = useState<Hud>(HUD0); const big = (t: string) => { V.big = t; V.bigAt = V.ms; }; const note = (t: string, bad = false) => { V.note = t; V.noteAt = V.ms; V.bad = bad; }; const nm = (i: number) => names[st.participants[i]] ?? '누군가';
  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line)) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]); useEffect(() => { R.sleep(brb); }, [brb]);

  /** 손가락 · 글자판에서 걷고 싶은 쪽을 고른다 */
  const steer = () => { let x = V.dx; let y = V.dy; if (V.keys.size) { x = 0; y = 0; for (const k of V.keys) { x += KEYS[k][0]; y += KEYS[k][1]; } } else if (Math.hypot(x, y) < 9) { x = 0; y = 0; } R.want = x || y ? ((Math.round((Math.atan2(y, x) / TAU) * 32) % 32) + 32) % 32 : -1; };
  const press = (q: Pointer) => {
    if (q.type === 'down') { if (V.pad >= 0) return; V.pad = q.id ?? 0; V.ox = q.x; V.oy = q.y; V.dx = 0; V.dy = 0; steer(); return; } if (V.pad < 0 || (q.id ?? 0) !== V.pad) return; if (q.type === 'up') { V.pad = -1; V.dx = 0; V.dy = 0; steer(); return; }
    let dx = q.x - V.ox; let dy = q.y - V.oy; const l = Math.hypot(dx, dy); const far = 52; if (l > far) { V.ox += dx * (1 - far / l); V.oy += dy * (1 - far / l); dx *= far / l; dy *= far / l; } V.dx = dx; V.dy = dy; steer();
  };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {}); keys.current = (e, on) => { if ((e.target as HTMLElement | null)?.closest?.('input,textarea,[role=dialog]') || !KEYS[e.key]) return; if (on) V.keys.add(e.key); else V.keys.delete(e.key); steer(); e.preventDefault(); };
  useEffect(() => { const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys.clear(); V.pad = -1; V.dx = 0; V.dy = 0; steer(); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off); return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); }; }, []);

  const px = (x: number, y: number): [number, number] => [V.w / 2 + (x / U - V.cx) * V.s, V.h / 2 + (y / U - V.cy) * V.s]; const seen = (x: number, y: number, m = 1): boolean => { const [a, b] = px(x, y); return a > -m * V.s && b > -m * V.s && a < V.w + m * V.s && b < V.h + m * V.s; };
  const say = (l: Event[]) => {
    const fx = V.fx; const s = V.s; const pop = () => { if (V.ms - V.popAt > 70) { V.popAt = V.ms; S.brick(1 + (R.w.kills % 7)); } };
    for (const e of l) switch (e.k) {
      case 'fire': { V.fire.set(`${e.p}`, V.ms); V.aim[e.p] = (e.d / 64) * TAU; const a = ARMS[e.a]; if (a === 'whip') V.swipes.push({ p: e.p, r: R.p.arms[e.p].find((x) => x.i === e.a)!.s.r / U, a: (e.d / 64) * TAU, wide: lvOf(st.gear[st.participants[e.p]], 'whip') >= MAX_LV ? Math.PI : 1.45, at: V.ms }); if (e.p === mine && V.ms - V.pewAt > (a === 'pea' ? 120 : 60)) { V.pewAt = V.ms; if (a === 'pea') S.pew(); else if (a === 'fan') S.rip(3, false); else if (a === 'bomb') S.toss(); else if (a === 'whip') S.flick(); else if (a === 'boom') S.unfold(); else if (a === 'puff') S.poof(); else if (a === 'mine') S.putBox(false); } break; }
      case 'hit': V.hot.set(e.id, V.ms); if (isBoss(e.f) && seen(e.x, e.y) && Math.random() < 0.4) { const [x, y] = px(e.x, e.y); fx.burst(x, y - s * 0.4, ['#fff', '#ffe066'], 3, s * 3, { size: s * 0.08, ms: 300 }); } break;
      case 'kill': { V.hot.delete(e.id); V.look.delete(e.id); if (!seen(e.x, e.y, 0.5)) break; const [x, y] = px(e.x, e.y); const n = V.lite ? 3 : 6; fx.burst(x, y, [POP[e.f], '#fff', POP[e.f]], e.f === 1 ? n - 2 : n, s * 3.6, { size: s * 0.12, ms: 380 }); if (!V.lite || e.p === mine) fx.ring(x, y, POP[e.f], s * (FOES[e.f].r / U) * 1.1, 240); pop(); break; }
      case 'blast': { if (!seen(e.x, e.y, e.r / U)) break; const [x, y] = px(e.x, e.y); const r = (e.r / U) * s; fx.ring(x, y, e.a === 7 ? '#ffc078' : e.a === 2 ? '#ff8787' : '#ffe066', r, 330); fx.burst(x, y, e.a === 2 ? ['#ff6b6b', '#ffd43b', '#7a1020'] : ['#ffc078', '#fff3b0', '#e8590c'], V.lite ? 5 : 11, r * 2.3, { size: s * 0.15, ms: 420 }); if (e.r > 1_000 && e.a !== 14) { S.popAir(); fx.quake(e.p === mine ? 3 : 1.5); } break; }
      case 'beam': V.rays.push({ p: e.p, x: e.x, y: e.y, d: (e.d / 64) * TAU, r: e.r / U, l: e.l / U, at: V.ms }); if (e.p === mine && V.ms - V.pewAt > 60) { V.pewAt = V.ms; S.zap(); fx.quake(2); } break;
      case 'star': { if (!seen(e.x, e.y, 2)) break; const [x, y] = px(e.x, e.y); S.firework(); fx.quake(7); for (let i = 0; i < (V.lite ? 1 : 3); i++) fx.burst(x, y, ['#ffe066', '#ff922b', '#fff', '#74c0fc'], 12, s * (6 + i * 2), { size: s * 0.18, ms: 620, shard: true }); fx.ring(x, y, '#ffe066', (e.r / U) * s, 420); break; }
      case 'pop': if (seen(e.x, e.y)) { const [x, y] = px(e.x, e.y); if (e.f === MOLE) { S.crumble(); fx.burst(x, y, ['#9a6a45', '#b98a62'], 8, s * 3, { size: s * 0.14, ms: 420, gravity: s * 6 }); } else { S.popAir(); fx.burst(x, y, ['#ff922b', '#ffe066', '#fff'], V.lite ? 5 : 12, s * 5.5, { size: s * 0.18, ms: 460 }); fx.quake(3); } } break;
      case 'zap': V.bolts.push({ l: e.l, at: V.ms }); if (e.p === mine) S.starUp(3); break;
      case 'ouch': if (e.p === mine) { S.splat(8); buzz([60, 30, 60]); fx.quake(9); note(`💔 하트 ${R.w.hp[mine]}개`, true); } break;
      case 'down': if (e.p === mine) { S.fall(); buzz([90, 50, 120]); fx.quake(12); big('으악!'); note(st.participants.length > 1 ? '콩깍지 속이에요. 식구를 기다려요!' : '콩깍지 속이에요…', true); } else { S.whistle(); note(`🆘 ${iga(nm(e.p))} 쓰러졌어요! 옆에 서서 일으켜요`, true); } break;
      case 'up': { const [x, y] = px(R.w.px[e.p], R.w.py[e.p]); fx.ring(x, y, '#8ce99a', s * 2.4, 420); S.grow(); if (e.p === mine) { buzz([30, 30, 60]); big('다시!'); if (e.by >= 0) note(`🤝 ${iga(nm(e.by))} 일으켜 줬어요!`); } else if (e.by === mine) note(`🤝 ${nm(e.p)} 구하기 성공!`); break; }
      case 'team': S.fever(); big('다 같이 다시!'); note(`남은 다시 일어나기 ${R.w.spare}번`, true); break;
      case 'bean': { if (V.lite && e.p !== mine) break; if (seen(e.x, e.y) && V.picks.length < 40) V.picks.push({ x: e.x, y: e.y, p: e.p, at: V.ms, big: e.n > 1 }); if (e.p === mine && V.ms - V.pewAt > 40) S.pickUp(); break; }
      case 'item': { const [x, y] = px(e.x, e.y); S.shieldOn(); fx.ring(x, y, '#ffe066', s * 2, 500); big(['잘 먹겠습니다!', '뻥이요!', '콩 싹쓸이!', '꽁꽁 얼어라!'][e.i]); note(`${ITEMS[e.i].emoji} ${ITEMS[e.i].name}: ${ITEMS[e.i].text}`); if (e.i === 1) { fx.quake(14); S.blast(14); buzz([50, 30, 90]); } break; }
      case 'mob': S.wave(); big(e.how === 'ring' ? '둘러싸였다!' : e.how === 'rush' ? '쪼르르 떼다!' : e.how === 'pinch' ? '앞뒤로 온다!' : '우르르 온다!'); buzz(60); break;
      case 'boss': S.roar(); buzz([80, 60, 80]); big(FOES[e.f].name + '!'); note(FOES[e.f].text, true); break;
      case 'bossdead': { const [x, y] = px(e.x, e.y); S.firework(); S.crumble(); fx.quake(18); buzz([60, 40, 60, 40, 140]); big('대장을 잡았다!'); for (let i = 0; i < 4; i++) fx.burst(x, y, ['#ffd43b', '#ff8787', '#8ce99a', '#74c0fc', '#fff'], 18, s * (5 + i * 2), { size: s * 0.2, ms: 900, gravity: s * 4 }); break; }
      case 'slam': { const [x, y] = px(e.x, e.y); if (seen(e.x, e.y, 2)) { const hot = wave.boss === DRAGON; if (wave.boss === THUNDER) { S.zap(); V.strikes.push({ x: e.x, y: e.y, at: V.ms }); } else S.thud(); fx.quake(wave.boss === THUNDER ? 4 : 8); fx.ring(x, y, hot ? '#ff922b' : '#fff', (e.r / U) * s, 300); fx.burst(x, y, hot ? ['#ff6b6b', '#ff922b', '#ffe066'] : wave.boss === THUNDER ? ['#ffe066', '#fff'] : ['#d9b38c', '#fff'], hot ? 16 : 9, s * 5, { size: s * (hot ? 0.24 : 0.16), ms: hot ? 560 : 420 }); } break; }
      case 'spit': if (seen(e.x, e.y)) S.chip(); break; case 'over': if (e.win) { S.clear(); big('막았다!'); buzz([40, 40, 100]); } else { S.giveUp(); big('모두 쓰러졌다…'); } break;
    }
  };
  const step = (dt: number) => {
    const t0 = performance.now(); V.ms += dt; const T = clock(); const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; S.count(c); } else if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; S.green(); big('나가자!'); buzz(60); }
    if (!isStopped() && st.phase !== 'result') { R.step(T); if (R.events.length) { const l = R.events; R.events = []; V.fx.full = fullFx() && !V.lite; say(l); } } V.fx.step(dt); const w = R.w;
    // 버벅이면 조각과 그림자를 줄인다 (한 번 줄이면 이 물결 동안 그대로)
    if (T > 1_000 && dt > 0) { V.slow += ((dt > 26 ? 1 : 0) - V.slow) * 0.02; if (V.slow > 0.5) V.lite = true; }
    const mile = Math.floor(w.kills / 100); if (mile > V.mile) { V.mile = mile; if (V.ms - V.bigAt > 1_500) big(`${mile * 100}마리!`); } const N = STATS.length; const n = st.participants.length; let got = st.beans; for (let i = 0; i < n; i++) got += w.did[i * N + 1]; const k = sacksOf(got, n); if (k > V.sacks) { V.sacks = k; if (k - st.lv <= 3) { S.quiltDone(); big('콩주머니가 찼다!'); note('🃏 물결이 끝나면 카드 한 장 더!'); } }
    const late = R.p.boss >= 0 && T > end && !w.bossAt; if (late && !V.more) { V.more = true; note(st.round >= routeOf(st.s).length ? '대왕을 잡아야 별 셋!' : '대장을 마저 잡아요!', true); } const left = end + (late ? 40_000 : 0) - Math.max(0, T); const sec = Math.ceil(left / 1000); if (!w.over && sec <= 5 && sec > 0 && sec < V.tick && R.p.boss < 0) { V.tick = sec; S.hurry(sec); }
    if (V.ms - V.shown > 120) {
      V.shown = V.ms; const b = w.bossId && !w.bossAt ? w.eid.indexOf(w.bossId) : -1; const h: Hud = { left: Math.ceil(Math.max(0, left) / 1000) * 1000, kills: w.kills, hp: mine >= 0 ? w.hp[mine] : 0, down: mine >= 0 && w.down[mine] > 0, big: V.ms - V.bigAt < 1_150 ? V.big : '', note: V.ms - V.noteAt < 2_200 ? V.note : '', bad: V.bad, live: T > 0, sack: Math.round((100 * (got - sackAt(k, n))) / Math.max(1, sackAt(k + 1, n) - sackAt(k, n))), cards: Math.min(3, k - st.lv), crew: st.participants.map((_, i) => (w.down[i] ? 'x' : w.hp[i])).join(' '), boss: b >= 0 && b < w.ne ? Math.ceil((100 * w.eh[b]) / Math.max(1, FOES[w.ek[b]].hp * TASTES[st.s.taste].hp * (0.35 + 0.65 * n))) : -1, spare: w.spare, cold: w.t < w.freeze, wait: R.waiting && st.phase === 'play', more: late };
      setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h));
    }
    V.cost = performance.now() - t0; V.slam = dt;
  };
  const draw = (g: G, W: number, H: number) => {
    const t0 = performance.now(); const T = clock(); const w = R.w; const f = R.part(T); const s = zoomOf(W, H); V.s = s; V.w = W; V.h = H; const eyes = mine >= 0 ? mine : 0; const [mx, my] = R.spot(eyes, f);
    // 나를 가운데에. 들판 끝에서는 조금만 더 보인다
    const hold = (v: number, half: number, a = 1.6, b = 1.6) => (half * 2 >= FIELD + a + b ? (FIELD + b - a) / 2 : Math.max(half - a, Math.min(FIELD - half + b, v))); V.cx = hold(mx / U, W / 2 / s); /* 위아래 끝에 붙어도 하트 · 대장 힘 · 알림 글에 안 가리게 더 넘어간다 */ V.cy = hold(my / U, H / 2 / s, 150 / s, 130 / s); const ms = V.ms; const t = T / BEAT; const lite = V.lite;
    g.save(); V.fx.jolt(g); ground(g, field, W, H, s, V.cx, V.cy, FIELD); const cold = w.t < w.freeze;
    for (const o of R.p.floors) if (seen(o.x, o.y, o.r / U)) { const [x, y] = px(o.x, o.y); floor(g, field, o.r / U, s, x, y, ms); }
    for (let i = 0; i < w.nz; i++) if (w.zk[i] === 1) { const [x, y] = px(w.zx[i], w.zy[i]); warn(g, s, x, y, w.zr[i] / U, 1 - (w.zt[i] - t) / 26); }
    for (let i = 0; i < w.n; i++) { const a = R.p.arms[i].find((x) => x.a === 'stink'); if (a && !w.down[i]) { const [x, y] = px(...R.spot(i, f)); cloud(g, s, x, y, a.s.r / U, ms, i === mine); } }
    for (let i = 0; i < w.nn; i++) if (seen(w.nx[i], w.ny[i], 0.5)) { const [x, y] = px(w.nx[i], w.ny[i]); bean(g, s * (w.nv[i] > 1 ? 0.56 : 0.42) * (wave.twist === 'gold' ? 1.12 : 1), x, y + (lite ? 0 : Math.sin(ms / 260 + i) * s * 0.03), w.nv[i] > 1); }
    for (let i = 0; i < w.nb; i++) if (w.bk[i] === 7 && seen(w.bx[i], w.by[i], 0.5)) { const [x, y] = px(w.bx[i], w.by[i]); peanut(g, s * 0.62, x, y, Math.floor(ms / 260 + i) % 4 === 0); }
    // 서 있는 것들은 위에서 아래로 그린다: 바위 · 먹깨비 · 사람
    const L = V.order; L.length = 0; for (let i = 0; i < w.ne; i++) if (seen(w.ex[i], w.ey[i], isBoss(w.ek[i]) ? 2.5 : 1.2)) L.push(w.ey[i] * 1_000 + i); R.p.rocks.forEach((o, i) => { if (seen(o.x, o.y, 2.5)) L.push(o.y * 1_000 + 700 + i); }); for (let i = 0; i < w.n; i++) L.push(w.py[i] * 1_000 + 800 + i); for (let i = 0; i < w.ni; i++) L.push(w.iy[i] * 1_000 + 900 + i); L.sort((a, b) => a - b);
    for (const v of L) {
      const i = v % 1_000; if (i >= 900) { const j = i - 900; const [x, y] = px(w.ix[j], w.iy[j]); if (w.it[j] - t > 60 || Math.floor(ms / 120) % 2) gift(g, w.ik[j], s * 0.95, x, y, ms); continue; }
      if (i >= 800) { const j = i - 800; const [x, y] = px(...R.spot(j, f)); const pl = now.current.players[st.participants[j]]; const face = pl?.avatar.face ?? '🙂'; if (w.down[j]) { pod(g, s, x, y, { i: j, face, q: w.res[j] / HELP_T, clock: ms, me: j === mine }); continue; } const d = V.aim[j] ?? (w.pd[j] / 64) * TAU; hero(g, s, x, y, { i: j, face, acc: pl?.avatar.acc ?? '', go: j === mine && !brb ? R.want >= 0 : w.go[j] > 0, look: 1, me: j === mine, clock: ms + j * 137, safe: w.safe[j] > w.t, aim: d, hot: ms - (V.fire.get(`${j}`) ?? -1e9) < 70 }); continue; }
      if (i >= 700) { const o = R.p.rocks[i - 700]; const [x, y] = px(o.x, o.y); rock(g, o.k, o.r / U, s, x, y); continue; }
      const id = w.eid[i]; const k = w.ek[i]; const o = R.drift(id); const wx = w.eox[i] + (w.ex[i] - w.eox[i]) * f + (o?.x ?? 0); const wy = w.eoy[i] + (w.ey[i] - w.eoy[i]) * f + (o?.y ?? 0); const [x, y] = px(wx, wy); const hot = ms - (V.hot.get(id) ?? -1e9) < 75; const gap = w.px[w.eg[i]] - w.ex[i]; let look = V.look.get(id) ?? 1; if (Math.abs(gap) > 300) { const n = (gap > 0 ? 1 : -1) * (k === BAG ? -1 : 1); if (n !== look) { look = n; V.look.set(id, n); } }
      if (k === LID && w.es[i] === 2) { rolling(g, s, x, y, ms); continue; } if (k === LID && w.es[i] === 1) { const a = (w.ed[i] / 64) * TAU; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgba(224,49,49,${0.2 + 0.15 * Math.sin(ms / 60)})`; g.fillRect(0, -1.2 * s, 9 * s, 2.4 * s); g.restore(); }
      if (k === MOLE && w.es[i] < 2) { mound(g, s, x, y, ms + id * 41, w.es[i] === 1); continue; } if (k === GRIND && w.es[i] === 2) { grinding(g, s, x, y, ms); continue; }
      if (k === DRAGON && w.es[i] === 3) { const a = (w.ed[i] / 64) * TAU; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgba(224,49,49,${0.2 + 0.15 * Math.sin(ms / 60)})`; g.fillRect(0, -1.5 * s, 9.5 * s, 3 * s); g.restore(); } const fly = k === DRAGON ? (w.es[i] === 4 ? 0.1 : 0.45 + 0.12 * Math.sin(ms / 230)) * s : 0; if (k === DRAGON && w.es[i] === 4 && !lite) V.fx.burst(x, y, ['#ff922b', '#ffe066', '#ff6b6b'], 2, s * 3, { size: s * 0.3, ms: 380 });
      const jig = (k === GRIND || k === THUNDER || k === DRAGON) && (w.es[i] === 1 || w.es[i] === 3) ? Math.sin(ms / 22) * s * 0.08 : k === 3 && w.es[i] === 1 ? Math.sin(ms / 22) * s * 0.06 : 0; foe(g, k, s, x + jig, y - fly, look, ms + id * 97, hot || (k === 3 && w.es[i] === 1 && Math.floor(ms / 80) % 2 === 0), cold, !lite || isBoss(k)); if (k === 3 && w.es[i] === 1) text(g, '!', x, y - s * 0.85, s * 0.6, '#ff6b6b');
    }
    // 날아다니는 것
    for (let i = 0; i < w.nb; i++) { const k = w.bk[i]; if (k === 7) continue; const wx = w.bx[i] - w.bvx[i] * (1 - f); const wy = w.by[i] - w.bvy[i] * (1 - f); if (!seen(wx, wy, 1)) continue; const [x, y] = px(wx, wy); if (k === 10) serpent(g, s, x, y, Math.atan2(w.bvy[i], w.bvx[i]), ms + i * 90, lvOf(st.gear[st.participants[w.bo[i]]] ?? '', 'dragon') >= MAX_LV, ((R.p.arms[w.bo[i]]?.find((q) => q.i === 10)?.s.r ?? 640) / 640) * 0.95); else if (k === 4) boomer(g, s * 0.85, x, y, ms / 55); else if (k === 6) puffy(g, s * (R.p.arms[w.bo[i]]?.find((q) => q.i === 6)?.s.r ?? 620) * 0.0021, x, y, ms / 180); else pea(g, s * (k === 0 ? 0.44 : 0.38), x, y, lvOf(st.gear[st.participants[w.bo[i]]] ?? '', ARMS[k]) >= MAX_LV); }
    for (let i = 0; i < w.n; i++) { if (w.down[i]) continue; const a = R.p.arms[i].find((x) => x.a === 'tofu'); if (!a) continue; const [x, y] = px(...R.spot(i, f)); for (let j = 0; j < a.s.n; j++) { const q = (tofuAt(w.t + f, j, a.s.n) / 64) * TAU; tofu(g, s * 0.56, x + Math.cos(q) * (a.s.r / U) * s, y + Math.sin(q) * (a.s.r / U) * s, Math.sin(q) * 0.3); } }
    for (let i = 0; i < w.nz; i++) if (w.zk[i] === 0) { const q = Math.max(0, Math.min(1, 1 - (w.zt[i] - w.t - f) / 14)); const [ax, ay] = px(w.zfx[i], w.zfy[i]); const [bx, by] = px(w.zx[i], w.zy[i]); const x = ax + (bx - ax) * q; const y = ay + (by - ay) * q; g.fillStyle = 'rgba(20,25,20,.25)'; g.beginPath(); g.ellipse(x, y, s * 0.24, s * 0.1, 0, 0, TAU); g.fill(); redbean(g, s * 0.72, x, y - Math.sin(q * Math.PI) * s * 2.6, ms / 70); }
    for (let i = 0; i < w.nz; i++) if (w.zk[i] === 2) { const q = Math.max(0, Math.min(1, 1 - (w.zt[i] - w.t - f) / 16)); if (seen(w.zx[i], w.zy[i], 3)) meteor(g, s, ...px(w.zfx[i], w.zfy[i]), ...px(w.zx[i], w.zy[i]), w.zr[i] / U, q); }
    for (let i = 0; i < w.ns; i++) { const wx = w.sx[i] - w.svx[i] * (1 - f); const wy = w.sy[i] - w.svy[i] * (1 - f); if (seen(wx, wy, 0.5)) { const [x, y] = px(wx, wy); seed(g, s * 0.62, x, y, Math.atan2(w.svy[i], w.svx[i])); } }
    V.swipes = V.swipes.filter((q) => ms - q.at < 230); for (const q of V.swipes) { const [x, y] = px(...R.spot(q.p, f)); swipe(g, s, x, y, q.r, q.a, q.wide, (ms - q.at) / 230); } V.bolts = V.bolts.filter((q) => ms - q.at < 190); for (const q of V.bolts) { const l: number[] = []; for (let i = 0; i < q.l.length; i += 2) l.push(...px(q.l[i], q.l[i + 1])); bolt(g, l, s, (ms - q.at) / 190); }
    V.rays = V.rays.filter((q) => ms - q.at < 240); for (const q of V.rays) { const [x, y] = px(...R.spot(q.p, f)); ray(g, s, x, y, q.d, q.l, q.r, (ms - q.at) / 240, lvOf(st.gear[st.participants[q.p]] ?? '', 'beam') >= MAX_LV); } V.strikes = V.strikes.filter((q) => ms - q.at < 260); V.strikes.forEach((q, i) => { const [x, y] = px(q.x, q.y); strike(g, s, x, y, (ms - q.at) / 260, i + Math.floor(ms / 70)); });
    V.picks = V.picks.filter((q) => ms - q.at < 200); for (const q of V.picks) { const k = (ms - q.at) / 200; const [ax, ay] = px(q.x, q.y); const [bx, by] = px(...R.spot(q.p, f)); bean(g, s * (q.big ? 0.5 : 0.38) * (1 - k * 0.4), ax + (bx - ax) * k * k, ay + (by - ay) * k * k, q.big); }
    V.fx.draw(g); if (cold) { g.fillStyle = 'rgba(116,192,252,.14)'; g.fillRect(0, 0, W, H); } if (field === 'moon') { const [x, y] = px(mx, my); const d = g.createRadialGradient(x, y, s * 3, x, y, Math.max(W, H) * 0.75); d.addColorStop(0, 'rgba(12,16,50,0)'); d.addColorStop(1, 'rgba(12,16,50,.55)'); g.fillStyle = d; g.fillRect(-20, -20, W + 40, H + 40); }
    // 떼 속에서도 내가 어디 있는지
    if (mine >= 0 && !w.down[mine] && T >= 2_500) { const [x, y] = px(mx, my); const u = y - s * (1.12 + 0.06 * Math.sin(ms / 170)); g.fillStyle = '#ffe066'; g.strokeStyle = 'rgba(30,22,45,.85)'; g.lineWidth = Math.max(2, s * 0.08); g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - s * 0.2, u - s * 0.24); g.lineTo(x + s * 0.2, u - s * 0.24); g.lineTo(x, u); g.closePath(); g.stroke(); g.fill(); }
    // 이름은 시작할 때만. 화면 밖 식구는 화살표로
    for (let i = 0; i < w.n; i++) { const [wx, wy] = R.spot(i, f); const [x, y] = px(wx, wy); const pl = now.current.players[st.participants[i]]; if (seen(wx, wy, -0.2)) { if (T < 2_500 || w.down[i]) text(g, i === mine ? '나' : nm(i), x, y - s * 1.25, Math.max(13, s * 0.4), i === mine ? '#ffe066' : '#fff'); continue; } if (i === mine) continue; const a = Math.atan2(y - H / 2, x - W / 2); const m = s * 0.95; const q = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(Math.cos(a))), (H / 2 - m * 1.6) / Math.max(1e-6, Math.abs(Math.sin(a)))); pointer(g, W / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q + s * 0.3, a, s * 0.86, colorOf(i), pl?.avatar.face ?? '🙂', w.down[i] > 0, ms); }
    // 화면 밖 대장도: 어디 있는지 몰라서 못 잡는 일이 없게
    { const i = w.bossId && !w.bossAt ? w.eid.indexOf(w.bossId) : -1; if (i >= 0 && i < w.ne && !seen(w.ex[i], w.ey[i], 0.3)) { const [x, y] = px(w.ex[i], w.ey[i]); const a = Math.atan2(y - H / 2, x - W / 2); const m = s * 1.05; const q = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(Math.cos(a))), (H / 2 - m) / Math.max(1e-6, Math.abs(Math.sin(a)))); hunt(g, W / 2 + Math.cos(a) * q, Math.max(150 + s * 0.8, H / 2 + Math.sin(a) * q), a, s, w.ek[i], ms); } }
    for (let i = 0; i < w.ni; i++) if (!seen(w.ix[i], w.iy[i], -0.3)) { const [x, y] = px(w.ix[i], w.iy[i]); const a = Math.atan2(y - H / 2, x - W / 2); const m = s * 0.7; const q = Math.min((W / 2 - m) / Math.max(1e-6, Math.abs(Math.cos(a))), (H / 2 - m * 2) / Math.max(1e-6, Math.abs(Math.sin(a)))); gift(g, w.ik[i], s * 0.7, W / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q, ms); }
    g.restore(); if (V.pad >= 0) { g.fillStyle = 'rgba(255,255,255,.16)'; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(V.ox, V.oy, 56, 0, TAU); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(V.ox + V.dx, V.oy + V.dy, 25, 0, TAU); g.fill(); }
    if (V.look.size > 900) V.look.clear(); if (V.hot.size > 400) for (const [k, v] of V.hot) if (ms - v > 200) V.hot.delete(k); now.current.onFrame?.(V.slam, V.cost + performance.now() - t0, w.ne);
  };
  const g = st.gear[me]; const hearts = g ? TASTES[st.s.taste].hearts + modsOf(g).hearts : 0; const crew = hud.crew ? hud.crew.split(' ') : []; const bubbles = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2); const fresh = newFoes(st); const can = mine >= 0 && !brb; const intro = !hud.live && st.phase === 'ready';
  return (
    <div class="bs-root kg-root">
      <Stage label="콩밭. 누른 채 밀면 걷고, 총은 저절로 나가요" class="kong" step={step} draw={draw} onPointer={press} />
      <div class="kg-top">
        <div class="kg-row"><span class="kg-wave">물결 {st.round}/{routeOf(st.s).length}</span><span class={`kg-time${hud.more || (hud.live && hud.left <= 5_000) ? ' hot' : ''}`} role="timer">{SECS(hud.live ? hud.left : end)}</span><span class="kg-kills" aria-label={`잡은 먹깨비 ${hud.kills}`}>👾 {hud.kills}</span><button class="chip ghost kg-help" onClick={p.onHelp} aria-label="규칙 보기">?</button></div>
        <div class="kg-row">{can && <Hearts n={hud.down ? 0 : Math.min(hearts, hud.hp)} of={hearts} />}<span class="kg-sack" role="img" aria-label={`콩주머니 ${hud.sack}%`}><i style={{ width: `${hud.sack}%` }} /><b>{hud.cards > 0 ? `카드 +${hud.cards}` : '콩주머니'}</b></span></div>
        {hud.boss >= 0 && <div class="kg-boss" role="img" aria-label={`${FOES[wave.boss]?.name} 힘 ${hud.boss}%`}><i style={{ width: `${Math.min(100, hud.boss)}%` }} /><b>{FOES[wave.boss]?.name}</b></div>}
      </div>
      {st.participants.length > 1 && <ol class={`kg-team${st.participants.length > 5 ? ' many' : ''}`} aria-label="식구들">{st.participants.map((x, i) => players[x] && x !== me && <li key={x} id={`seat-${x}`} class={crew[i] === 'x' ? 'out' : ''} style={{ '--c': colorOf(i) }}><span class="seat-avatar"><Face face={players[x].avatar.face} /></span><b>{p.away[x] ? '💤' : crew[i] === 'x' ? '🆘' : `♥${crew[i] ?? ''}`}</b></li>)}</ol>}
      {hud.big && !(intro && /^\d$/.test(hud.big)) && <div class="kt-big kg-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && <div class={`kt-note kg-note${hud.bad ? '' : ' ok'}`} key={hud.note} role="status">{hud.note}</div>}
      {bubbles.length > 0 && <div class="kt-talk kg-talk">{bubbles.map(([x, m]) => <div key={x}>{players[x] && <Face face={players[x].avatar.face} />} {m.text}</div>)}</div>}
      {intro && <div class="kg-intro">{/^\d$/.test(hud.big) && <span class="bs-count" key={hud.big} aria-live="assertive">{hud.big}</span>}<small>물결 {st.round} · {FIELD_NAME[field]}</small><h2>{wave.line}</h2>{twist && <p class="kg-twist"><b>{twist.emoji} {twist.name}</b>{twist.text}</p>}{FLOORS[field] && (st.round === 1 || fieldOf({ ...st, round: st.round - 1 }) !== field) && <p class="kg-floor">{FLOORS[field]!.text}</p>}{fresh.length > 0 && <ul>{fresh.map((k) => <li key={k}><FoePic k={k} size={46} /><span><b>{FOES[k].name}</b><small>{FOES[k].text}</small></span></li>)}</ul>}<p>누른 채 밀면 걸어요. 총은 저절로 나가요!</p></div>}
      {hud.wait && <div class="kt-tip">싸움터로 달려가는 중…</div>}
      {!can && st.phase === 'play' && <div class="kt-tip low">{brb ? '🚽 쉬는 동안 NPC가 맡고 있어요' : '👀 다음 물결부터 같이 해요'}</div>}
      {hud.down && can && <div class="kt-tip low kg-low">{st.participants.length > 1 ? '식구가 옆에 서 있으면 일어나요' : '조금만 기다려요'}</div>}
    </div>
  );
}
