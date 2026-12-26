// 🏺 김장독을 지켜라 화면. 셈은 engine/kimjang (내 폰이 굴리는 KimjangRun), 그림은 ui/kimjang/, 규칙과 별은 engine/kimjang.ts.
// 빈 자리를 누르면 무기를 고르고, 세운 무기를 누르면 키우거나 되판다. 도둑은 바로 눌러서 꿀밤을 준다. 마당은 세로로 10 × 13, 넓은 화면에서는 눕힌다.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { GOALS, PRAISE, fameOf, praiseOf, yardNo, yardsOf, type KimjangAction, type KimjangView } from '../engine/kimjang';
import { nextUp } from '../engine/kimjang/bot';
import { KimjangRun } from '../engine/kimjang/run';
import { JARS, SKILL, SKILL_GAP, STEP, TAP, hpOf, skillOf, type Why } from '../engine/kimjang/world';
import { ARM, ARMS, H, HOME, THIEF, W, YARDS, comers, hidden, roadsOf, sellOf, spotOn, wavesOf, type Arm, type Kind } from '../engine/kimjang/yard';
import { iga } from '../engine/josa';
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
import { paintFace } from './faces';
import { colorOf, text } from './bunsik/art';
import type { G } from './bunsik/food';
import { ARM_COLOR, ground, jar, plot, shelf, shot, thief, tower } from './kimjang/art';
import { Pic } from './kimjang/Pic';
import { setClock, untilServer } from './mini/common';
import { Particles } from './mini/particles';
import { isStopped, playNow } from './mini/playClock';
import { Stage, type Pointer } from './mini/Stage';

const NTH = ['첫째 마당', '둘째 마당', '셋째 마당'];
export function rulesText(s: KimjangView['s']): string[] {
  return [
    '온 가족이 한편이에요. 이기고 지는 사람 없이, 김치 도둑한테서 장독 열 개를 지켜요.',
    '＋ 자리를 누르고 무기를 골라 세워요. 세운 무기를 누르면 더 세게 키우거나 되팔 수 있어요.',
    '배춧잎은 온 가족이 주머니 하나를 같이 써요. 도둑을 잡거나 새 떼가 올 때마다 늘어요.',
    ...ARMS.map((k) => `${ARM[k].emoji} ${ARM[k].name}: ${ARM[k].line}`),
    '매운 고추를 맞은 도둑이 배추 대포에 맞거나(버무리기!), 동치미로 차가워진 도둑이 무에 맞으면(아삭!) 반 배 더 아파요. 섞어서 세워 봐요.',
    '도둑을 직접 눌러서 꿀밤을 줄 수 있어요. 무기가 안 닿는 곳에서 특히 좋아요.',
    '독을 든 도둑은 온 길로 달아나요. 나가기 전에 잡으면 독이 돌아와요!',
    `저마다 솜씨가 하나씩 있어요. ${SKILL_GAP / 10}초마다 다시 쓸 수 있고, 마당이 바뀌면 솜씨도 바뀌어요.`,
    ...(s.yard === 'tour' || s.yard === 'hill' ? ['도깨비가 무기를 재우면, 그 무기를 눌러서 깨워요.'] : []),
    `독이 하나라도 남으면 별 하나, ${GOALS[1]}개면 둘, ${GOALS[2]}개면 셋이에요.`,
  ];
}
const TELL: Record<Why, string> = { poor: '배춧잎이 모자라요', taken: '다른 가족이 먼저 했어요', wait: '솜씨는 조금 더 있어야 해요', full: '여기는 못 세워요' };
const TAG: Record<Arm, string> = { g: '빨라요', c: '여럿 펑!', w: '느리게', m: '세고 멀리' };
const BOOM: Partial<Record<Kind, string>> = { R: '너구리 두목이다!', B: '산적 멧돼지다!', D: '도깨비다!' };

interface Hud { money: number; jars: number; held: number; wave: number; next: number; big: string; note: string; bad: boolean; live: boolean; skill: number; sleep: boolean; pick: string }
const HUD0: Hud = { money: 0, jars: JARS, held: 0, wave: -1, next: 0, big: '', note: '', bad: false, live: false, skill: 1, sleep: false, pick: '' };
const Stars = (p: { n: number; big?: boolean }) => <span class={`bs-stars${p.big ? ' big' : ''}`} role="img" aria-label={`별 ${p.n}개`}>{[0, 1, 2].map((i) => <i key={i} class={i < p.n ? 'on' : ''} style={{ '--i': i }}>★</i>)}</span>;

export function KimjangGame(props: {
  state: KimjangView | null;
  players: Record<string, Player>;
  names: Record<string, string>;
  away: Record<string, boolean>;
  bubbles: Record<string, ChatMsg>;
  mySeat: string;
  hostSeat?: string;
  isHost: boolean;
  now: number;
  onAction: (a: KimjangAction) => void;
  onAgain: () => void;
  onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 폰끼리 바로 알리는 길 (온라인만) */
  live?: OpenLive;
}) {
  setClock(props.clock); const st = props.state; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'kimjang') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <TeamBoard {...props} st={st} />;
  if (st.phase === 'wait') return <div class="dice-game fit-game kj"><div class="target-box"><div class="cup">🏺</div><div>자리에 앉으면 도둑을 막으러 가요</div></div></div>;
  return (
    <div class={`dice-game fit-game kj ${st.k}`}>
      <Field key={`${yardNo(st)}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Closed {...props} st={st} />}
      {help && <HelpSheet title="🏺 김장독을 지켜라" lines={rulesText(st.s)} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof KimjangGame>[0] & { st: KimjangView };

/** 마당 하나가 끝났을 때: 별과 남은 독 */
function Closed({ st }: P) {
  const d = st.bouts[st.bouts.length - 1]; if (!d) return null; const next = yardsOf(st.s)[st.round]; const more = GOALS[d.stars];
  return (
    <div class="kt-result bs-closed kj-closed" role="status">
      <h2>{YARDS[d.k].title}</h2><Stars n={d.stars} big />
      <p class="bs-sum"><b>장독 {d.jars}개</b> 지켰어요</p>
      <ul><li>잡은 도둑 <b>{d.caught}마리</b></li><li>잃은 장독 <b>{d.lost}개</b></li></ul>
      <p class="bs-more">{more ? `독을 ${more - d.jars}개만 더 지켰으면 별이 하나 더!` : '별을 다 모았어요!'}{next && <><br />다음은 <b>{YARDS[next].title}</b></>}</p>
      <WinPlate />
    </div>
  );
}
/** 다 끝났을 때: 등수 대신 별과 저마다의 칭찬 */
function TeamBoard(p: P) {
  const { st, players, names, mySeat } = p; const extra = useContext(FinalExtra); const stars = st.bouts.reduce((s, d) => s + d.stars, 0); const most = yardsOf(st.s).length * 3; const seats = Object.keys(st.did).filter((x) => players[x]); const pr = praiseOf(st.did, seats); const all = st.bouts.reduce((s, d) => s + d.caught, 0);
  return (
    <div class="dice-game final fb bs-final">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text="🏺 김장독을 지켜라" /> 끝!</h2>
          <div class="bs-fame"><small>우리 집은</small><b>{fameOf(stars, most)}</b><span>★ {stars}/{most} · 도둑 {all}마리</span></div>
          {st.bouts.length > 1 && <ul class="bs-days">{st.bouts.map((d, i) => <li key={i}><span>{YARDS[d.k].title}</span><Stars n={d.stars} /><small>장독 {d.jars}개</small></li>)}</ul>}
          <ol class="ranking bs-praise">{seats.map((x) => { const a = PRAISE[pr[x].stat]; return <li key={x} id={`seat-${x}`} class={x === mySeat ? 'mine' : ''}><Avatar avatar={players[x].avatar} size={40} ring={players[x].color} /><span class="fb-name"><b>{names[x]}{x === mySeat && <span class="me-tag">나</span>}</b><small>{pr[x].n}{a.unit}</small></span><span class="bs-tag">{a.emoji} {a.title}</span></li>; })}</ol>
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {p.isHost ? <div class="actions fb-act"><button class="btn ghost" onClick={p.onLobby}>대기실로</button><button class="btn primary huge" onClick={p.onAgain}>🔁 한 번 더</button></div> : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}

/** 넓은 화면에서 방 위쪽 단추가 오른쪽 위 구석을 얼마나 덮나 */
function headOf(el: HTMLElement | null): { w: number; h: number } { const head = el?.closest('.fit')?.querySelector(':scope > .room-head'); const a = el?.getBoundingClientRect(); const b = head?.getBoundingClientRect(); const c = head?.firstElementChild?.getBoundingClientRect(); if (!a || !b || !c) return { w: 0, h: 0 }; const w = a.right - c.left; const h = b.bottom - a.top; return h > 8 && w > 0 && w < a.width ? { w, h } : { w: 0, h: 0 }; }
/** 넓은 화면에서 왼쪽 칸의 폭 (styles.css 의 --kj-side 와 같다) · 세로 화면에서 아래 칸의 높이 */
export const sideOf = (w: number): number => Math.min(250, Math.max(190, w * 0.27)); export const FOOT = 108;
/** 마당을 화면 어디에 얼마나 크게 놓을까 */
export function fitYard(w: number, h: number, head: { w: number; h: number }): { s: number; x0: number; y0: number; wide: boolean } {
  const wide = w > h; const put = (l: number, r: number, t: number, b: number) => { const s = Math.floor(Math.min((w - l - r) / (wide ? H : W), (h - t - b) / (wide ? W : H)) * 4) / 4; return { s, x0: Math.round(l + (w - l - r - s * (wide ? H : W)) / 2), y0: Math.round(t + (h - t - b - s * (wide ? W : H)) / 2), wide }; };
  if (!wide) return put(6, 6, 50, FOOT + 6); const side = sideOf(w) + 14; if (!head.w) return put(side, 8, 8, 8); const under = put(side, 8, head.h + 6, 8); const beside = put(side, head.w + 8, 8, 8); return under.s > beside.s ? under : beside;
}
/** 장독 열 개가 서는 곳 */
const jarSpot = (i: number): [number, number] => [HOME[0] + ((i % 5) - 2) * 0.78 + (i > 4 ? 0.16 : -0.16), HOME[1] + 0.78 + (i > 4 ? 0.52 : 0)];

function Field(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const T0 = useRef(playNow() + untilServer(st.goAt)).current; const clock = () => playNow() - T0;
  const link = useRef<LiveLink | null>(null); const run = useRef<KimjangRun>(null as never); run.current ??= new KimjangRun(me, st, { act: (a) => now.current.onAction(a), send: (l) => link.current?.send(l) }, clock()); const R = run.current; const mine = R.mine; const def = YARDS[st.k]; const roads = roadsOf(st.k); const waves = wavesOf(st.k, st.s.len).length; const skill = mine >= 0 ? skillOf(R.e, mine) : 'pepper'; const SK = SKILL[skill];
  const V = useRef({ ms: 0, count: 9, big: '', bigAt: -1e9, note: '', noteAt: -1e9, bad: false, shown: 0, s: 30, x0: 0, y0: 0, wide: false, fx: new Particles(fullFx()), head: { w: 0, h: 0 }, headAt: -1e9, back: null as HTMLCanvasElement | null, backKey: '', turn: [] as number[], kick: [] as number[], ouch: new Map<number, number>(), way: new Map<number, number>(), px: new Map<number, number>(), marks: [] as { x: number; y: number; at: number }[], hands: [] as { x: number; y: number; i: number; at: number; t: string }[], snd: new Map<string, number>(), pow: [] as { x: number; y: number; r: number; at: number; c: string }[], dogs: [] as { x: number; y: number; at: number }[], sel: -1, armed: false, jig: -1e9 }).current;
  const root = useRef<HTMLDivElement>(null); const [hud, setHud] = useState<Hud>(HUD0); const [sel, setSel0] = useState(-1); const [armed, setArmed0] = useState(false); const setSel = (n: number) => { V.sel = n; setSel0(n); if (n >= 0 && V.armed) setArmed(false); }; const setArmed = (b: boolean) => { V.armed = b; setArmed0(b); if (b) { V.sel = -1; setSel0(-1); } }; const brb = !!players[me]?.brb; const can = mine >= 0 && !brb;
  const big = (t: string) => { V.big = t; V.bigAt = V.ms; }; const note = (t: string, bad = false) => { V.note = t; V.noteAt = V.ms; V.bad = bad; }; const nm = (i: number) => names[st.participants[i]] ?? '누군가'; const often = (k: string, ms: number, f: () => void) => { if (V.ms - (V.snd.get(k) ?? -1e9) < ms) return; V.snd.set(k, V.ms); f(); };
  useEffect(() => { link.current = p.live?.((seat, line) => R.hear(seat, line, clock())) ?? null; return () => link.current?.stop(); }, []);
  useEffect(() => { R.sync(st, clock()); }, [st]);

  const put = (x: number, y: number): [number, number] => (V.wide ? [V.x0 + y * V.s, V.y0 + x * V.s] : [V.x0 + x * V.s, V.y0 + y * V.s]); const slot = (i: number) => put(...def.spots[i]);
  const ready = () => can && now.current.st.phase === 'play' && clock() >= 0 && !isStopped() && !R.w.end; const go = (k: number, a: number, b: number) => { if (ready()) R.press(k, a, b, clock()); };
  const press = (q: Pointer) => {
    if (q.type !== 'down' || !ready()) return; const [u, v] = [(q.x - V.x0) / V.s, (q.y - V.y0) / V.s]; const [x, y] = V.wide ? [v, u] : [u, v]; if (x < -0.8 || y < -0.8 || x > W + 0.8 || y > H + 0.8) return; const T = clock(); V.marks.push({ x: q.x, y: q.y, at: V.ms });
    if (V.armed) { setArmed(false); go(TAP.skill, Math.round(Math.max(0, Math.min(W, x)) * 10), Math.round(Math.max(0, Math.min(H, y)) * 10)); return; }
    // 가까운 것: 도둑은 넉넉하게 잡아 준다 (움직이니까)
    let best = 0.92; let f = 0; let at = -1; def.spots.forEach(([a, b], i) => { const d = Math.max(Math.abs(a - x), Math.abs(b - y)) / 0.92; if (d < best) { best = d; at = i; } });
    for (const o of R.w.foes) { const d0 = R.at(o, T); if (hidden(roads[o.r], d0)) continue; const [a, b0] = spotOn(roads[o.r], d0); const lift = roads[o.r].air ? 0.5 : 0; const [c, b] = V.wide ? [a - lift, b0] : [a, b0 - lift]; const d = Math.sqrt((c - x) ** 2 + (b - y) ** 2) / (0.95 + THIEF[o.k].size * 0.35); if (d < Math.min(best, 0.95)) { best = d; f = o.id; at = -1; } }
    if (f) { go(TAP.poke, f, 0); return; } if (at < 0) { setSel(-1); return; } const o = R.w.towers[at]; if (o && o.stun > R.w.t) { go(TAP.fix, at, 0); buzz(20); return; } S.nudge(); buzz(8); setSel(V.sel === at ? -1 : at);
  };
  const say = () => {
    const l = R.events; if (!l.length) return; R.events = []; const fx = V.fx; fx.full = fullFx(); const s = V.s;
    for (const e of l) { const my = 's' in e && e.s === mine; switch (e.k) {
      case 'build': case 'up': { const [x, y] = slot(e.at); S.putBox(true); fx.burst(x, y, ['#ffe066', '#fff', ARM_COLOR[e.arm]], e.k === 'up' ? 18 : 12, s * 3.4, { size: s * 0.12, ms: 520 }); if (e.k === 'up') { S.power(); fx.text(x, y - s, e.lv === 3 ? '최고 손맛!' : '손맛 업!', '#ffe066', s * 0.55); } V.hands.push({ x, y, i: e.s, at: V.ms, t: '' }); if (my) { buzz(25); if (V.sel === e.at) setSel(-1); } else if (V.sel === e.at && e.k === 'build') { setSel(-1); note(`${iga(nm(e.s))} 먼저 세웠어요`); } break; }
      case 'sell': { const [x, y] = slot(e.at); S.pack(); fx.text(x, y - s * 0.6, `+${e.n}`, '#b2f2bb', s * 0.6); if (V.sel === e.at) setSel(-1); if (!my) note(`${iga(nm(e.s))} 되팔았어요`); break; }
      case 'no': if (my) { S.bad(); buzz(40); note(TELL[e.why], true); } break;
      case 'fire': { V.kick[e.at] = V.ms; if (e.arm === 'g') often('g', 130, S.pew); else if (e.arm === 'c') often('c', 220, S.hurl); else if (e.arm === 'w') often('w', 240, S.slosh); else often('m', 200, S.toss); break; }
      case 'hit': { const [x, y] = put(e.x, e.y); const c = e.arm === 'c' ? ['#8ce05f', '#d8f5a2', '#fff'] : e.arm === 'w' ? ['#a5d8ff', '#fff'] : e.arm === 'm' ? ['#fff', '#d0bfff'] : ['#ff8787', '#ffe066']; fx.burst(x, y, c, e.arm === 'g' ? 4 : 9, s * (e.big ? 4 : 2.4), { size: s * (e.arm === 'g' ? 0.07 : 0.11), ms: 380 }); if (e.big) fx.ring(x, y, c[0], s * 1.1, 300); if (e.arm === 'c') often('hc', 160, S.thud); if (e.arm === 'm') { often('hm', 160, S.chop); fx.quake(s * 0.05); } if (e.mix) often('mix', 420, () => fx.text(x, y - s * 0.7, e.arm === 'c' ? '버무렸다!' : '아삭!', '#ffd8a8', s * 0.5, 650)); break; }
      case 'poke': { const [x, y] = put(e.x, e.y); if (my) { S.chip(); buzz(14); } else often('pk', 200, S.nudge); fx.burst(x, y - s * 0.3, ['#ffe066', '#fff'], 5, s * 2.6, { size: s * 0.09, ms: 300 }); V.hands.push({ x, y: y - s * 0.5, i: e.s, at: V.ms, t: '콩!' }); break; }
      case 'skill': { const [x, y] = put(e.x, e.y); const r = SKILL[e.skill].r * s; V.pow.push({ x, y, r, at: V.ms, c: { pepper: '#ff6b6b', ice: '#74c0fc', dog: '#ffd43b', drum: '#ffa94d' }[e.skill] }); V.hands.push({ x, y: y - s, i: e.s, at: V.ms, t: SKILL[e.skill].name }); if (e.skill === 'pepper') { S.blast(10); fx.quake(s * 0.12); fx.burst(x, y, ['#ff6b6b', '#ffa94d', '#ffe066'], 30, r * 2.6, { size: s * 0.16, ms: 640 }); } else if (e.skill === 'ice') { S.iceBreak(); fx.burst(x, y, ['#a5d8ff', '#fff'], 26, r * 2.2, { size: s * 0.13, ms: 700, shard: true }); } else if (e.skill === 'dog') { S.roar(); V.dogs.push({ x, y, at: V.ms }); } else { S.rushBell(); fx.burst(x, y, ['#ffd43b', '#ffa94d', '#fff'], 20, r * 2, { size: s * 0.12, ms: 600 }); } if (my) { buzz([20, 30, 60]); if (!e.n) note('아무도 안 맞았어요'); } break; }
      case 'down': { const [x, y] = put(e.x, e.y); often('dn', 70, S.popAir); fx.burst(x, y, ['#ffe066', '#fff', '#8ce99a'], THIEF[e.kind].boss ? 40 : 10, s * (THIEF[e.kind].boss ? 7 : 3.4), { size: s * 0.12, ms: 560 }); fx.text(x, y - s * 0.4, `+${e.pay}`, '#b2f2bb', s * 0.46, 620); if (e.jar) { S.starUp(4); V.jig = V.ms; note(e.s >= 0 ? `🏺 ${e.s === mine ? '내가' : iga(nm(e.s))} 독을 되찾았어요!` : '🏺 독을 되찾았어요!'); } if (THIEF[e.kind].boss) { S.clear(); fx.quake(s * 0.2); big('잡았다!'); buzz([60, 40, 120]); } break; }
      case 'grab': S.siren(); V.jig = V.ms; buzz([50, 40, 50]); note(`${THIEF[e.kind].name}: 독 ${e.n}개를 들었어요! 잡아요!`, true); break;
      case 'drop': { const [x, y] = put(e.x, e.y); S.starUp(3); fx.text(x, y - s, '툭!', '#ffe066', s * 0.6); note('🐕 바둑이가 독을 되찾았어요!'); break; }
      case 'lost': S.giveUp(); buzz(120); note(`😭 독 ${e.n}개를 잃었어요`, true); break;
      case 'wave': S.wave(); big(e.last ? '마지막 떼!' : `${e.n + 1}번째 떼!`); break;
      case 'boss': S.roar(); big(BOOM[e.kind] ?? '두목이다!'); buzz([80, 60, 80]); note(`${THIEF[e.kind].name}: ${THIEF[e.kind].line}`, true); break;
      case 'stun': { const [x, y] = slot(e.at); S.zap(); fx.text(x, y - s, '뚝딱!', '#d0bfff', s * 0.7); note('💤 무기가 잠들었어요. 눌러서 깨워요!', true); break; }
      case 'fix': { const [x, y] = slot(e.at); S.yum(); fx.burst(x, y, ['#ffe066', '#fff'], 12, s * 3, { size: s * 0.1, ms: 420 }); break; }
      case 'call': { const [x, y] = put(e.x, e.y); S.whistle(); fx.text(x, y - s * 1.2, '얘들아!', '#e5dbff', s * 0.6); break; }
      case 'end': if (e.win) S.quiltDone(); else S.fall(); big(e.win ? '지켜 냈다!' : '다 가져갔어요…'); break;
    } }
  };
  const step = (dt: number) => {
    V.ms += dt; const T = clock(); const c = Math.ceil(-T / 1000); if (T < 0 && c <= 3 && c < V.count) { V.count = c; S.count(c); big(String(c)); } else if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; S.green(); big('지켜라!'); buzz(60); }
    if (!isStopped() && st.phase !== 'result') { const hp = new Map(R.w.foes.map((f) => [f.id, f.hp])); R.step(Math.max(0, T)); for (const f of R.w.foes) if ((hp.get(f.id) ?? f.hp) > f.hp) V.ouch.set(f.id, V.ms); say(); } V.fx.step(dt);
    if (V.ms - V.shown > 100) {
      V.shown = V.ms; const w = R.w; const h0 = mine >= 0 ? w.hands[mine] : null; const o = V.sel >= 0 ? w.towers[V.sel] : null; if (V.ouch.size > 200) V.ouch.clear();
      const h: Hud = { money: w.money, jars: w.jars, held: w.foes.reduce((n, f) => n + f.jar, 0), wave: w.wave, next: w.wave + 1 < waves ? Math.max(0, Math.ceil((w.nextAt - w.t) / 10)) : -1, big: V.ms - V.bigAt < 1_250 ? V.big : '', note: V.ms - V.noteAt < 2_100 ? V.note : '', bad: V.bad, live: T > 0, skill: h0 ? Math.min(1, Math.round((1 - (h0.skill - w.t) / SKILL_GAP) * 40) / 40) : 0, sleep: w.towers.some((x) => x && x.stun > w.t), pick: o ? `${o.k}${o.lv}` : '' };
      setHud((q) => ((Object.keys(h) as (keyof Hud)[]).every((x) => q[x] === h[x]) ? q : h));
    }
  };
  const draw = (g: G, w: number, h: number) => {
    const T = Math.max(0, clock()); if (V.ms - V.headAt > 500) { V.headAt = V.ms; V.head = headOf(root.current); } const f = fitYard(w, h, V.head); if (f.s < 6) return; Object.assign(V, f); const s = V.s; const world = R.w; const live = st.phase === 'play' && T > 0; const [bw, bh] = V.wide ? [H * s, W * s] : [W * s, H * s];
    // 풀밭과 길은 크기가 바뀔 때만 다시 그려서 붙인다
    const k = Math.min(globalThis.devicePixelRatio || 1, 2); const key = `${s}/${V.wide}/${k}`; if (V.backKey !== key) { V.backKey = key; const c = document.createElement('canvas'); c.width = Math.ceil(bw * k); c.height = Math.ceil(bh * k); const q = c.getContext('2d'); if (q) { q.scale(k, k); ground(q, st.k, (x, y) => (V.wide ? [y * s, x * s] : [x * s, y * s]), s, 0, 0, bw, bh); } V.back = c; }
    g.save(); V.fx.jolt(g); g.fillStyle = 'rgba(20,14,30,.3)'; g.fillRect(V.x0 + 4, V.y0 + 6, bw, bh); if (V.back) g.drawImage(V.back, V.x0, V.y0, bw, bh);
    // 장독대
    const [hx, hy] = put(HOME[0], HOME[1] + 1.02); shelf(g, s, hx, hy, (V.wide ? 1.3 : 4.4) * s, (V.wide ? 4.4 : 1.3) * s); const jig = V.ms - V.jig < 500 ? 1 - (V.ms - V.jig) / 500 : 0; for (let i = 0; i < world.jars; i++) { const [x, y] = put(...jarSpot(i)); jar(g, s * 0.82, x, y, V.ms + i * 50, jig); }
    // 자리 · 무기
    def.spots.forEach((_, i) => { const [x, y] = slot(i); const o = world.towers[i]; if (!o) { plot(g, s, x, y, V.sel === i, V.ms, live && world.money >= ARM.g.cost[0]); return; } if (V.sel === i) { const r = ARM[o.k].range[o.lv - 1] * s; g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.stroke(); } });
    for (const o of world.shots) { const goal = world.foes.find((z) => z.id === o.id); const [x, y] = slot(o.s); const [a, b] = goal ? put(...spotOn(roads[goal.r], R.at(goal, T))) : put(o.x / 100, o.y / 100); V.turn[o.s] = Math.atan2(b - y, a - x); }
    // 도둑과 무기를 아래쪽이 앞에 오게 섞어 그린다
    const items: { y: number; f: () => void }[] = []; world.towers.forEach((o, i) => { if (!o) return; const [x, y] = slot(i); items.push({ y, f: () => tower(g, o.k, s, x, y, { lv: o.lv, turn: V.turn[i] ?? -Math.PI / 2, kick: Math.max(0, 1 - (V.ms - (V.kick[i] ?? -1e9)) / 160), stun: o.stun > world.t, up: o.up > world.t, clock: V.ms + i * 90 }) }); });
    const first = world.foes.reduce<number>((m, f) => (f.jar && (m < 0 || f.d < (world.foes.find((z) => z.id === m)?.d ?? 1e9)) ? f.id : m), -1);
    for (const o of world.foes) { const d = R.at(o, T); const road = roads[o.r]; if (hidden(road, d)) { const [x, y] = put(...spotOn(road, d)); items.push({ y, f: () => { for (let j = 0; j < 3; j++) { g.fillStyle = 'rgba(90,70,60,.55)'; g.beginPath(); g.arc(x + Math.sin(V.ms / 90 + j * 2 + o.id) * s * 0.2, y + (j - 1) * s * 0.12, s * 0.13, 0, Math.PI * 2); g.fill(); } } }); continue; }
      const [x, y] = put(...spotOn(road, d)); const was = V.px.get(o.id) ?? x; if (Math.abs(x - was) > 0.25) V.way.set(o.id, x > was ? 1 : -1); V.px.set(o.id, x); const t = THIEF[o.k]; items.push({ y: y + (road.air ? 1e3 : 0), f: () => thief(g, o.k, t.size * s * 1.12, x, y - s * 0.1, { way: V.way.get(o.id) ?? 1, clock: V.ms + o.id * 137, hp: o.hp / hpOf(R.e, o.k, o.v), cold: o.cold > world.t, ice: o.ice > world.t, hot: o.hot > world.t, jar: o.jar, boss: !!t.boss, fly: road.air, call: o.id === first, ouch: Math.max(0, 1 - (V.ms - (V.ouch.get(o.id) ?? -1e9)) / 140) }) }); }
    if (V.px.size > 300) { V.px.clear(); V.way.clear(); } items.sort((a, b) => a.y - b.y); for (const o of items) o.f();
    for (const o of world.shots) { const goal = world.foes.find((z) => z.id === o.id); const [x, y] = slot(o.s); const [a, b] = goal ? put(...spotOn(roads[goal.r], R.at(goal, T))) : put(o.x / 100, o.y / 100); const q = Math.max(0, Math.min(1, (T / STEP - o.from) / Math.max(1, o.at - o.from))); shot(g, o.k, o.lv, s, x + (a - x) * q, y - s * 0.2 + (b - y + s * 0.2) * q, Math.atan2(b - y, a - x), q); }
    // 솜씨: 퍼지는 자리 · 바둑이
    V.pow = V.pow.filter((o) => V.ms - o.at < 620); for (const o of V.pow) { const q = (V.ms - o.at) / 620; g.globalAlpha = 0.5 * (1 - q); g.fillStyle = o.c; g.beginPath(); g.arc(o.x, o.y, o.r * Math.min(1, 0.4 + q * 2), 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; } V.dogs = V.dogs.filter((o) => V.ms - o.at < 900); for (const o of V.dogs) { const q = (V.ms - o.at) / 900; const a = q * Math.PI * 3; paintFace(g, '🐶', o.x + Math.cos(a) * s * 0.9, o.y + Math.sin(a) * s * 0.6 - Math.abs(Math.sin(q * 14)) * s * 0.3, s * 1.3, ''); text(g, '멍멍!', o.x, o.y - s * 1.4, s * 0.6, '#ffe066'); }
    if (V.armed) { g.fillStyle = `rgba(255,224,102,${0.12 + 0.06 * Math.sin(V.ms / 140)})`; g.fillRect(V.x0, V.y0, bw, bh); }
    // 누가 했나: 그 사람 얼굴이 잠깐 뜬다
    V.hands = V.hands.filter((o) => V.ms - o.at < (o.t === '콩!' ? 420 : 1_100)).slice(-14); for (const o of V.hands) { const q = (V.ms - o.at) / (o.t === '콩!' ? 420 : 1_100); const pl = players[st.participants[o.i]]; g.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1; const y = o.y - s * (0.7 + q * 0.4); g.fillStyle = colorOf(o.i); g.beginPath(); g.arc(o.x, y, s * 0.4, 0, Math.PI * 2); g.fill(); paintFace(g, pl?.avatar.face ?? '🙂', o.x, y, s * 0.68, ''); if (o.t) text(g, o.t, o.x, y - s * 0.62, Math.max(12, s * 0.42), '#fff'); g.globalAlpha = 1; }
    V.marks = V.marks.filter((m) => V.ms - m.at < 300); for (const m of V.marks) { const q = (V.ms - m.at) / 300; g.globalAlpha = 1 - q; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(m.x, m.y, 8 + q * 18, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; } V.fx.draw(g); g.restore();
  };
  const bubbles = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2); const o = sel >= 0 && hud.pick ? { k: hud.pick[0] as Arm, lv: Number(hud.pick[1]) } : null; const upCost = o && o.lv < 3 ? ARM[o.k].cost[o.lv] : 0; const coming = hud.wave + 1 < waves ? nextUp(R.e, hud.wave + 1) : []; const kinds = [...new Set(wavesOf(st.k, st.s.len).flatMap((_, i) => comers(st.k, st.s.len, i).map((x) => x[1])))];
  const card = !hud.live && st.phase === 'ready';
  const tip = !can ? (brb ? '🚽 쉬는 동안 NPC가 맡고 있어요' : '👀 다음 마당부터 같이 해요') : armed ? <><b>{SK.name}</b> 어디에 쓸까요? 마당을 눌러요</> : hud.held > 0 ? <><b>독을 들고 달아나요!</b> 눌러서 꿀밤!</> : hud.sleep ? <><b>잠든 무기</b>를 눌러서 깨워요</> : hud.wave < 0 ? <><b>＋ 자리</b>를 눌러서 무기를 세워요</> : hud.money >= 110 ? <>배춧잎이 넉넉해요. <b>＋ 자리</b>나 무기를 눌러요</> : <><b>도둑을 콕콕</b> 눌러서 꿀밤을 줘요</>;
  return (
    <div class="kj-root" ref={root}>
      <Stage label="마당. 빈 자리를 눌러 무기를 세우고, 도둑을 눌러 꿀밤을 줘요" class="kimjang" step={step} draw={draw} onPointer={press} />
      <div class="kj-top">
        <span class={`kj-chip${hud.held ? ' hot' : ''}`} role="img" aria-label={`남은 장독 ${hud.jars}개`}><Pic of="jar" size={26} /><b>{hud.jars}</b>{hud.held > 0 && <small>+{hud.held}</small>}</span>
        <span class="kj-wave"><b>{hud.wave < 0 ? '준비' : `${hud.wave + 1}/${waves}`}</b>{hud.next >= 0 && coming.length > 0 && <span class="kj-next"><small>{hud.next}초</small>{coming.slice(0, 3).map((x) => <Pic key={x.k} of="thief" id={x.k} size={25} label={THIEF[x.k as Kind].name} />)}</span>}</span>
        <span class="kj-chip leaf" role="img" aria-label={`배춧잎 ${hud.money}장`}><Pic of="leaf" size={22} /><b>{hud.money}</b></span>
        <button class="chip ghost bs-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>
      {hud.big && !card && <div class="kt-big bs-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && <div class={`kt-note bs-note${hud.bad ? '' : ' ok'}`} key={hud.note} role="status">{hud.note}</div>}
      {bubbles.length > 0 && <div class="kt-talk bs-talk">{bubbles.map(([x, m]) => <div key={x}>{players[x] && <Face face={players[x].avatar.face} />} {m.text}</div>)}</div>}
      {card && (
        <div class="bs-card kj-card">
          {hud.big && <b class="bs-count" key={hud.big} aria-live="assertive">{hud.big}</b>}<small>{yardsOf(st.s).length > 1 ? NTH[st.round - 1] : '오늘'}</small><h2>{def.title}</h2><p>{def.line}</p>
          <ul>{kinds.map((k) => <li key={k}><Pic of="thief" id={k} size={36} /><span><b>{THIEF[k].name}</b><small>{THIEF[k].line}</small></span></li>)}</ul>
          {mine >= 0 && <p class="bs-role">내 솜씨는 {SK.emoji} <b>{SK.name}</b><br />{SK.line}</p>}
        </div>
      )}
      {st.phase !== 'result' && (hud.live || st.phase === 'play') && (
        <div class="kj-foot">
          <div class="kj-panel">
            {sel >= 0 && can ? (o ? (
              <div class="kj-tower">
                <Pic of="arm" id={o.k} lv={o.lv} size={50} /><span class="kj-what"><b>{ARM[o.k].name} {o.lv}단계</b><small>{o.lv === 3 ? ARM[o.k].top : o.lv === 2 ? `다음: ${ARM[o.k].top}` : ARM[o.k].line}</small></span>
                {upCost > 0 && <button class={`kj-up${hud.money < upCost ? ' poor' : ''}`} onClick={() => go(TAP.up, sel, o.lv + 1)}><b>키우기</b><span><Pic of="leaf" size={16} />{upCost}</span></button>}
                <button class="kj-sell" onClick={() => go(TAP.sell, sel, o.lv)}><b>되팔기</b><span>+{sellOf(o.k, o.lv)}</span></button>
              </div>
            ) : <div class="kj-arms">{ARMS.map((k, i) => <button key={k} class={hud.money < ARM[k].cost[0] ? 'poor' : ''} style={{ '--c': ARM_COLOR[k] }} onClick={() => go(TAP.build, sel, i)} aria-label={`${ARM[k].name}, 배춧잎 ${ARM[k].cost[0]}장. ${ARM[k].line}`}><Pic of="arm" id={k} size={38} /><b>{ARM[k].name}</b><small>{TAG[k]}</small><span><Pic of="leaf" size={15} />{ARM[k].cost[0]}</span></button>)}</div>) : <div class="kj-tip">{tip}</div>}
          </div>
          {mine >= 0 && <button class={`kj-skill${hud.skill >= 1 ? ' on' : ''}${armed ? ' armed' : ''}`} style={{ '--q': hud.skill }} disabled={!can} onClick={() => { if (hud.skill < 1) { S.bad(); note(TELL.wait, true); return; } S.pickUp(); buzz(12); setArmed(!armed); }} aria-label={`${SK.name}. ${SK.line}`}><i>{SK.emoji}</i><b>{armed ? '그만' : SK.name}</b></button>}
        </div>
      )}
    </div>
  );
}
