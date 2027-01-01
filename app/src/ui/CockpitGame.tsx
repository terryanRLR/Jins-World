// 🚢 시끌벅적 조종실 화면. 규칙은 engine/cockpit.ts, 내 폰이 스스로 하는 셈은 engine/cockpit/helm.ts, 그림은 ui/cockpit/art.ts.
// 세우면 위에서부터 길 · 배 · 내 명령 쪽지 · 내 단추들. 눕히면 왼쪽에 배와 쪽지, 오른쪽에 단추들.
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { LEGS, PRAISE, REST, fameOf, goalsOf, praiseOf, readDeck, starsOf, type CockpitAction, type CockpitView } from '../engine/cockpit';
import { GEAR, orderText } from '../engine/cockpit/gear';
import { Helm, PLUG, type Hit } from '../engine/cockpit/helm';
import { HAPS, SEAS, SHIFT_AT } from '../engine/cockpit/sea';
import { iga } from '../engine/josa';
import type { ChatMsg, Player } from '../net/room';
import { buzz } from '../sound/sfx';
import * as S from '../sound/miniSound';
import { callSound, chirp, heaveSound, knobSound, newOrder, shipHorn, snore } from '../sound/shipSound';
import { Avatar, Face } from './Avatar';
import { FinalExtra } from './FinalBoard';
import { GameLabel } from './GameIcon';
import { HelpSheet } from './HelpSheet';
import { fullFx } from './Moments';
import { WinPlate } from './WinShow';
import { bubble, dragon, emoji, goblin, heaveButton, knob, leak, paper, round, sea, ship, sparrow, text, waves, type G, type Mate, type Rect } from './cockpit/art';
import { fitDeck, padOf, type Fit } from './cockpit/fit';
import { setClock, untilServer } from './mini/common';
import { Particles } from './mini/particles';
import { isStopped, playNow } from './mini/playClock';
import { Stage, type Pointer } from './mini/Stage';

const LEG = ['첫 번째 항해', '두 번째 항해', '마지막 항해']; const li = (n: number) => `${n.toLocaleString('ko-KR')}리`;
function rulesText(far: boolean): string[] {
  return [
    '온 가족이 솥단지 배 하나를 같이 몰아요. 이기고 지는 사람 없이, 다 같이 멀리 가서 별을 모아요.',
    far ? '내 쪽지에 명령이 떠요. 떨어져서 할 때는 서로의 명령이 말풍선으로도 보여요.' : '내 쪽지에 명령이 뜨면 크게 외쳐요! 그 단추는 거의 다른 사람 폰에 있어요.',
    '남이 외치는 말을 듣고, 내 단추에 있으면 얼른 눌러요. 가끔은 내 명령이 내 폰에 있기도 해요.',
    '「세 번!」은 그만큼 두드리고 잠깐 기다려요. 「꾹」은 노란 줄이 찰 때까지 눌러요.',
    '놓치지 않고 이어서 해낼수록 배가 더 멀리 가요. 열 번 이으면 신바람이 불어요.',
    ...(far ? [] : ['📣 나팔을 누르면 내 명령이 모두의 화면에 떠요. 한 항해에 세 번 쓸 수 있어요.']),
    '🤖 NPC의 명령은 말풍선으로 보여요. 자리를 비우거나 한참 못 누르면 NPC가 거들어 줘요.',
    ...Object.values(HAPS).map((h) => `${h.e} ${h.title} ${h.line}.`),
  ];
}
const SEC = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const Stars = (p: { n: number; big?: boolean }) => <span class={`bs-stars${p.big ? ' big' : ''}`} role="img" aria-label={`별 ${p.n}개`}>{[0, 1, 2].map((i) => <i key={i} class={i < p.n ? 'on' : ''} style={{ '--i': i }}>★</i>)}</span>;
interface Hud { left: number; dist: number; big: string; note: string; bad: boolean; live: boolean }
const HUD0: Hud = { left: 0, dist: 0, big: '', note: '', bad: false, live: false };

export function CockpitGame(props: {
  state: CockpitView | null; players: Record<string, Player>; names: Record<string, string>; away: Record<string, boolean>; bubbles: Record<string, ChatMsg>; mySeat: string; hostSeat?: string; isHost: boolean; now: number;
  onAction: (a: CockpitAction) => void; onAgain: () => void; onLobby: () => void;
  /** 화면 시계 (폰 하나 모드 · 미리보기). 없으면 서버 시각 */
  clock?: () => number;
  /** 미리보기: 폰 여러 대를 한 화면에 놓을 때 저마다의 소리를 끈다 */
  mute?: boolean;
}) {
  setClock(props.clock); const st = props.state; const [help, setHelp] = useState(false);
  if (!st || st.game !== 'cockpit') return <div class="center hint">게임을 준비하고 있어요…</div>;
  if (st.phase === 'final') return <TeamBoard {...props} st={st} />;
  if (st.phase === 'wait') return <div class="dice-game fit-game ck"><div class="target-box"><div class="cup">🚢</div><div>자리에 앉으면 배가 떠나요</div></div></div>;
  return (
    <div class={`dice-game fit-game ck ${st.sea}`}>
      <Deck key={`${st.seed}/${st.round}`} {...props} st={st} onHelp={() => setHelp(true)} />
      {st.phase === 'result' && <Landed {...props} st={st} />}
      {help && <HelpSheet title="🚢 시끌벅적 조종실" lines={rulesText(st.s.where === 'far')} onClose={() => setHelp(false)} />}
    </div>
  );
}
type P = Parameters<typeof CockpitGame>[0] & { st: CockpitView };

/** 항해가 끝났을 때 */
function Landed({ st }: P) {
  const d = st.legs[st.legs.length - 1]; if (!d) return null; const next = st.tour[st.round]; const goals = goalsOf(st.round - 1, st.participants.length, st.s, st.bots); const more = goals[d.stars];
  return (
    <div class="kt-result bs-closed" role="status">
      <h2>{SEAS[d.sea].title}</h2><Stars n={d.stars} big />
      <p class="bs-sum"><b>{li(d.dist)}</b></p>
      <ul><li>해낸 명령 <b>{d.ok}개</b></li><li>놓친 명령 <b>{d.miss}개</b></li><li>가장 길게 이은 것 <b>{d.best}개</b></li></ul>
      <p class="bs-more">{more ? `${li(more - d.dist)}만 더 갔으면 별이 하나 더!` : '별을 다 모았어요!'}{next && st.round < LEGS && <><br />다음은 <b>{SEAS[next].title}</b></>}</p>
      <WinPlate />
    </div>
  );
}
/** 다 끝났을 때: 등수 대신 배의 별과 저마다의 칭찬 */
function TeamBoard(p: P) {
  const { st, players, names, mySeat } = p; const extra = useContext(FinalExtra); const stars = st.legs.reduce((s, d) => s + d.stars, 0); const most = LEGS * 3; const seats = Object.keys(st.did).filter((x) => players[x]); const pr = praiseOf(st.did, seats); const sum = st.legs.reduce((s, d) => s + d.dist, 0);
  return (
    <div class="dice-game final fb bs-final">
      <div class="fb-scroll">
        <div class="fb-left">
          <h2 class="fb-title"><GameLabel text="🚢 시끌벅적 조종실" /> 끝!</h2>
          <div class="bs-fame"><small>우리 배는</small><b>{fameOf(stars, most)}</b><span>★ {stars}/{most} · {li(sum)}</span></div>
          <ul class="bs-days">{st.legs.map((d, i) => <li key={i}><span>{SEAS[d.sea].title}</span><Stars n={d.stars} /><small>{li(d.dist)}</small></li>)}</ul>
          <ol class="ranking bs-praise">{seats.map((x) => { const a = PRAISE[pr[x]?.stat ?? 'hand']; return <li key={x} id={`seat-${x}`} class={x === mySeat ? 'mine' : ''}><Avatar avatar={players[x].avatar} size={40} ring={players[x].color} /><span class="fb-name"><b>{names[x]}{x === mySeat && <span class="me-tag">나</span>}</b><small>{pr[x]?.n ?? 0}{a.unit}</small></span><span class="bs-tag">{a.emoji} {a.title}</span></li>; })}</ol>
        </div>
        {extra && <div class="fb-right">{extra}</div>}
      </div>
      {p.isHost ? <div class="actions fb-act"><button class="btn ghost" onClick={p.onLobby}>대기실로</button><button class="btn primary huge" onClick={p.onAgain}>🔁 한 번 더</button></div> : <p class="hint fb-act">방장이 다음 판을 고르고 있어요</p>}
    </div>
  );
}

/** 넓은 화면에서 방 위쪽 단추가 오른쪽 위 구석을 얼마나 덮나 */
function headOf(el: HTMLElement | null): { w: number; h: number } { const head = el?.closest('.fit')?.querySelector(':scope > .room-head'); const a = el?.getBoundingClientRect(); const b = head?.getBoundingClientRect(); const c = head?.firstElementChild?.getBoundingClientRect(); if (!a || !b || !c) return { w: 0, h: 0 }; const w = a.right - c.left; const h = b.bottom - a.top; return h > 8 && w > 0 && w < a.width ? { w, h } : { w: 0, h: 0 }; }
const hornOf = (c: Rect): Rect => ({ x: c.x + c.w - Math.min(66, c.h * 0.86) - 5, y: c.y + 6, w: Math.min(66, c.h * 0.86), h: c.h - 12 });
const inside = (r: Rect, x: number, y: number, m = 0) => x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;

function Deck(p: P & { onHelp: () => void }) {
  const { st, players, names, mySeat: me } = p; const now = useRef(p); now.current = p; const V = useRef({ ms: 0, big: '', bigAt: -1e9, note: '', noteAt: -1e9, bad: false, shown: 0, count: 9, tick: 99, fx: new Particles(fullFx()), seen: st.no, fit: null as Fit | null, w: 0, h: 0, head: { w: 0, h: 0 }, headAt: -1e9, pos: new Map<number, { x: number; y: number }>(), down: new Map<number, number>(), pressed: new Map<number, number>(), right: new Map<number, number>(), freshAt: new Map<number, number>(), had: null as string[] | null, dist: st.dist, run: 0, joy: 0, hurt: 0, glow: {} as Record<string, number>, stars: starsOf(st.dist, goalsOf(st.round - 1, st.participants.length, st.s, st.bots)), ord: '', okAt: -1e9, okBy: '', okMine: false, missAt: -1e9, wake: 0, night: 0, evAt: -1, snoreAt: 0, chirpAt: 0, sang: false }).current; const root = useRef<HTMLDivElement>(null); const [hud, setHud] = useState<Hud>(HUD0);
  // 심판이 바뀌면 goAt 이 조금 뒤로 갈 수 있다 → 그때마다 다시 맞춘다
  const T0 = useRef({ at: NaN, t: 0 }); if (T0.current.at !== st.goAt) T0.current = { at: st.goAt, t: playNow() + untilServer(st.goAt) }; const clock = () => playNow() - T0.current.t;
  const helm = useRef<Helm>(null as never); helm.current ??= new Helm(me, st, (a) => now.current.onAction(a)); const R = helm.current; const mine = R.mine; const goals = goalsOf(st.round - 1, st.participants.length, st.s, st.bots); const far = st.s.where === 'far'; const quiet = !!p.mute; const snd = (f: () => void) => { if (!quiet) f(); }; const bz = (x: number | number[]) => { if (!quiet) buzz(x); };
  const big = (t: string) => { V.big = t; V.bigAt = V.ms; }; const note = (t: string, bad = false) => { V.note = t; V.noteAt = V.ms; V.bad = bad; }; const nm = (x?: string) => (x && names[x]) || '누군가';
  const heart = (): [number, number, number] => { const f = V.fit; if (!f) return [0, 0, 40]; const top = f.wide ? 50 : 44; const r = Math.min(f.scene.w * 0.145, (f.scene.h - top) * 0.34); return [f.scene.x + f.scene.w * 0.7, f.scene.h - r * 1.05, r]; };

  useEffect(() => {
    R.sync(st, clock());
    for (const f of st.fx) { if (f.i < V.seen) continue; const [x, y, r] = heart(); const fx = V.fx; fx.full = fullFx();
      if (f.k === 'ok') { const my = f.o === me; V.run = st.run; if (f.s) V.glow[f.s] = 1; if (f.o) V.glow[f.o] = 1; if (f.c !== undefined) V.right.set(f.c, V.ms); fx.burst(x, y - r * 0.4, ['#ffe066', '#fff', '#8ce99a'], 12, r * 5, { size: r * 0.12, ms: 620, gravity: r * 6 }); if (f.c !== undefined) fx.text(x, y - r * 1.2, GEAR[f.c].e, '#fff', r * 0.9, 900); if (my) { V.okAt = V.ms; V.okBy = f.s && f.s !== me ? nm(f.s) : ''; V.okMine = f.s === me; snd(S.ding); bz([20, 30, 40]); } else if (f.s !== me) snd(() => S.good(Math.min(10, st.run))); }
      else if (f.k === 'miss') { V.hurt = 1; if (f.o === me) { V.missAt = V.ms; snd(S.bad); bz(60); } note(f.o === me ? '앗, 내 명령을 놓쳤어요' : `${nm(f.o)}의 명령을 놓쳤어요`, true); fx.quake(r * 0.12); }
      else if (f.k === 'gale') { V.joy = 1; snd(S.fever); big('신바람이다!'); bz([30, 30, 30, 30, 90]); note(`🌈 ${st.run}개를 이어서 해냈어요!`); for (let i = 0; i < 4; i++) fx.burst(x, y - r * 0.5, ['#ff6b6b', '#ffe066', '#69db7c', '#4dabf7', '#fff'], 16, r * (4 + i * 3), { size: r * 0.15, ms: 900, gravity: r * 3 }); }
      else if (f.k === 'wake') { V.wake = 1; V.hurt = 1; snd(S.roar); big('용이 깼다!'); bz([80, 60, 120]); fx.quake(r * 0.3); note(`🔥 ${iga(nm(f.s))} 엉뚱한 단추를 눌렀어요`, true); }
      else if (f.k === 'horn') { snd(callSound); if (f.o !== me) note(`📣 ${iga(nm(f.o))} 나팔을 불었어요`); }
      else if (f.k === 'shift') { snd(S.tumble); bz(50); }
      else if (f.k === 'win') { const h = f.h!; V.joy = Math.max(V.joy, 0.8); snd(h === 'heave' ? S.liftoff : S.clear); big(h === 'heave' ? '영차아!' : h === 'hush' ? '살금살금 성공!' : h === 'hole' ? '다 막았다!' : '훠이훠이!'); note(h === 'hush' ? '😴 용이 안 깼어요! 쭉 나아가요' : h === 'heave' ? '💪 한마음으로 해냈어요!' : h === 'hole' ? '🧯 구멍을 다 막았어요!' : '🐦 참새를 다 쫓았어요!'); fx.burst(x, y - r * 0.5, ['#ffe066', '#fff', '#74c0fc'], 30, r * 8, { size: r * 0.15, ms: 900 }); }
      else if (f.k === 'fail') { V.hurt = 1; snd(S.giveUp); fx.quake(r * 0.25); note(f.h === 'heave' ? '박자가 안 맞았어요. 배가 멈칫!' : f.h === 'hole' ? '물이 새서 배가 느려졌어요' : '참새가 실컷 놀다 갔어요', true); } }
    V.seen = st.no;
    // 새로 온 단추에 표시
    const l = readDeck(st.decks[me]).map((k) => String(k.c)); if (V.had) for (const c of l) if (!V.had.includes(c)) { V.freshAt.set(Number(c), V.ms); note(`👹 「${GEAR[Number(c)].name}」 단추가 새로 왔어요!`); bz([40, 40, 40]); } V.had = l;
    const o = st.ords[me]; const key = o ? `${o.c}/${o.at}` : ''; if (key && key.split('/')[0] !== V.ord.split('/')[0]) { snd(newOrder); bz(25); } V.ord = key;
    const e = st.ev; if (e && e.at !== V.evAt) { V.evAt = e.at; const h = HAPS[e.k]; big(h.title); const inIt = e.who.includes(me); note(e.k === 'hole' || e.k === 'bird' ? (inIt ? `${h.e} ${e.k === 'hole' ? '내 배에 구멍이! 꾹 막아요' : '내 단추에 참새가! 톡톡 쫓아요'}` : `${h.e} ${nm(e.who[0])}${e.who.length > 1 ? ` 말고도 ${e.who.length - 1}명` : ''} 폰에 ${e.k === 'hole' ? '구멍이 났어요' : '참새가 앉았어요'}`) : `${h.e} ${e.k === 'move' ? '단추가 다른 폰으로 이사 가요' : e.k === 'swap' ? '단추 자리가 바뀌어요' : e.k === 'hush' ? '속삭이고, 맞는 단추만 눌러요' : '하나, 둘, 셋! 하고 같이 눌러요'}`, inIt && (e.k === 'hole' || e.k === 'bird')); bz([60, 40, 60]); snd(e.k === 'heave' ? S.siren : e.k === 'hush' ? snore : e.k === 'hole' ? S.plunge : e.k === 'bird' ? chirp : e.k === 'move' ? S.boing : S.crumble); if (e.k === 'swap') V.fx.quake(10); }
  }, [st]);

  const press = (q: Pointer) => {
    const T = clock(); if (q.type === 'up') { const c = V.down.get(q.id ?? 0); if (c !== undefined) V.pressed.delete(c); V.down.delete(q.id ?? 0); R.up(q.id ?? 0, T); return; } const f = V.fit; if (q.type !== 'down' || !f || mine < 0 || players[me]?.brb || isStopped()) return; const live = now.current.st; const id = q.id ?? 0; const hit = (h: Hit) => R.down(id, h, T);
    if (live.phase === 'play' && live.ev?.k === 'heave') { hit({ k: 'heave' }); return; }
    const hole = R.hole(); if (hole) { const [x, y, r] = holeAt(f, hole); if (Math.hypot(q.x - x, q.y - y) < r * 1.7) { hit({ k: 'hole' }); return; } }
    if (!far && inside(hornOf(f.card), q.x, q.y, 6)) { hit({ k: 'call' }); return; }
    const deck = R.deck(); const i = f.cells.findIndex((r) => inside(r, q.x, q.y, 3)); const k = deck[i]; if (!k) return; const g = GEAR[k.c]; const pad = padOf(f.cells[i]); V.down.set(id, k.c); V.pressed.set(k.c, V.ms);
    // 떠나기 전에는 소리만: 제 단추가 무엇인지 익힌다
    if (live.phase === 'ready') { snd(() => knobSound(g.snd)); bz(8); return; }
    hit({ k: 'knob', c: k.c, seg: g.opts ? Math.max(0, Math.min(g.opts.length - 1, Math.floor(((q.x - pad.x) / pad.w) * g.opts.length))) : 0 });
  };
  /** 말풍선(왼쪽)을 안 가리게 배 쪽에 */
  const holeAt = (f: Fit, [u, v]: [number, number]): [number, number, number] => { const top = 48; const r = Math.min(32, (f.scene.h - top) * 0.24); return [f.scene.x + f.scene.w * (0.6 + 0.3 * u), top + r * 1.4 + v * Math.max(0, f.scene.h - top - r * 2.8), r]; };
  const hear = () => {
    const l = R.events; if (!l.length) return; R.events = []; const f = V.fit; const deck = R.deck(); const mid = (c: number): [number, number] => { const r = f?.cells[deck.findIndex((k) => k.c === c)]; return r ? [r.x + r.w / 2, r.y + r.h / 2] : [0, 0]; };
    for (const e of l) {
      if (e.hit && 'c' in e) { V.right.set(e.c, V.ms); const [x, y] = mid(e.c); V.fx.burst(x, y, ['#8ce99a', '#ffe066', '#fff'], 14, 210, { size: 5, ms: 560 }); V.fx.text(x, y - 18, '맞아!', '#d3f9d8', 24, 700); snd(S.gotIt); bz([15, 25, 30]); }
      switch (e.k) { case 'tap': case 'set': case 'held': snd(() => knobSound(GEAR[e.c].snd)); if (!e.hit) bz(14); break; case 'beat': snd(() => knobSound(GEAR[e.c].snd)); bz(10); break; case 'early': note('노란 줄이 찰 때까지 꾹!', true); break; case 'peck': snd(chirp); bz(12); break; case 'shoo': { snd(S.flickOff); const [x, y] = mid(e.c); V.fx.burst(x, y, ['#a9713f', '#fbead2'], 12, 200, { size: 4, ms: 600, shard: true, gravity: 260 }); V.fx.text(x, y, '짹!', '#fff', 24, 600); break; } case 'plug': snd(S.cork); bz([30, 30, 60]); V.fx.text(f ? f.scene.w / 2 : 0, f ? f.scene.h * 0.5 : 0, '막았다!', '#8ce99a', 30, 900); break; case 'heave': snd(heaveSound); bz(70); break; default: }
    }
  };
  const step = (dt: number) => {
    V.ms += dt; const T = clock(); const live = now.current.st; const c = Math.ceil(-T / 1000);
    if (live.phase === 'ready' && c <= 3 && c >= 1 && c < V.count) { V.count = c; snd(() => S.count(c)); big(String(c)); } if (T >= 0 && V.count > 0 && T < 1_500) { V.count = 0; snd(shipHorn); big('출발!'); bz(60); }
    if (!isStopped()) { R.step(Math.max(0, T)); hear(); } V.fx.step(dt); const ease = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, dt / k);
    V.dist = ease(V.dist, live.dist, 420); V.joy = Math.max(0, V.joy - dt / 4_200); V.hurt = Math.max(0, V.hurt - dt / 700); V.wake = Math.max(0, V.wake - dt / 1_800); V.night = ease(V.night, live.ev?.k === 'hush' ? 1 : 0, 260); for (const x of Object.keys(V.glow)) V.glow[x] = Math.max(0, V.glow[x] - dt / 900);
    if (live.ev?.k === 'hush' && V.ms - V.snoreAt > 3_600) { V.snoreAt = V.ms; snd(snore); } if (live.ev?.k === 'bird' && live.ev.who.includes(me) && R.birds.some((x) => R.perched(x)) && V.ms - V.chirpAt > 1_700) { V.chirpAt = V.ms; snd(chirp); }
    const n = starsOf(live.dist, goals); if (n > V.stars) { V.stars = n; snd(S.starUp.bind(null, n * 3)); big(`별 ${['하나', '둘', '셋'][n - 1]}!`); }
    const left = live.s.time * 1000 - Math.max(0, T); const sec = Math.ceil(left / 1000); if (live.phase === 'play' && sec <= 5 && sec > 0 && sec < V.tick) { V.tick = sec; snd(() => S.hurry(sec)); } if (live.phase === 'result' && !V.sang) { V.sang = true; snd(shipHorn); }
    if (V.ms - V.shown > 110) { V.shown = V.ms; const h: Hud = { left: Math.ceil(Math.max(0, left) / 1000) * 1000, dist: live.dist, big: V.ms - V.bigAt < 1_300 ? V.big : '', note: V.ms - V.noteAt < 2_600 ? V.note : '', bad: V.bad, live: T > 0 && live.phase === 'play' }; setHud((o) => ((Object.keys(h) as (keyof Hud)[]).every((x) => o[x] === h[x]) ? o : h)); }
  };

  const draw = (g: G, w: number, h: number) => {
    const live = now.current.st; const T = clock(); if (V.ms - V.headAt > 500) { V.headAt = V.ms; V.head = headOf(root.current); } const deck = R.deck(); const f = fitDeck(w, h, deck.length, V.head); V.fit = f; V.w = w; V.h = h; if (root.current && f.wide) root.current.style.setProperty('--ck-side', `${f.side}px`); const full = fullFx(); const e = live.phase === 'play' ? live.ev : null; const { scene } = f; const run = V.dist * (scene.h / 9);
    // 배와 바다
    g.save(); V.fx.jolt(g); g.save(); round(g, scene.x, scene.y, scene.w, scene.h, 0); g.clip(); sea(g, live.sea, scene.x, scene.y, scene.w, scene.h, run, V.ms, full); const [sx, sy, sr] = heart(); if (e?.k === 'hush' || V.wake > 0) { g.fillStyle = `rgba(16,20,66,${0.5 * Math.max(V.night, V.wake)})`; g.fillRect(scene.x, scene.y, scene.w, scene.h); }
    const crew: Mate[] = live.participants.map((x) => ({ face: players[x]?.avatar.face ?? '🙂', acc: players[x]?.avatar.acc ?? '', me: x === me, auto: !!live.auto[x], glow: V.glow[x] ?? 0 })); const tilt = e?.k === 'swap' ? Math.sin(Math.max(0, T - e.at) / 210) * 0.34 : 0; waves(g, live.sea, scene.x, sy + sr * 0.42, scene.w, scene.h, sr * 0.62, run * 0.6, V.ms + 900); ship(g, sx, sy, sr, { clock: V.ms, tilt, joy: Math.max(V.joy, Math.min(0.75, live.run / 14)), hurt: V.hurt, crew, full }); waves(g, live.sea, scene.x, sy + sr * 0.86, scene.w, scene.h, sr * 0.62, run, V.ms);
    if (V.night > 0.05 || V.wake > 0.02) dragon(g, scene.x + scene.w * 0.27, scene.h - sr * 0.1 + (1 - Math.max(V.night, Math.min(1, V.wake * 3))) * sr * 2.4, sr * 1.02, V.ms, V.wake); if (e?.k === 'move') { const q = (T - e.at) / HAPS.move.ms; goblin(g, scene.x - sr + q * (scene.w + sr * 2), scene.h - sr * 0.95, sr * 0.72, V.ms, 1); }
    g.restore();
    // 남의 명령 가운데 모두에게 보이는 것: NPC · 나팔 · 떨어져서 하기. 내 단추에 있는 것은 꼭 보이게 하되 어느 것인지는 안 알려 준다
    if (live.phase === 'play' && e?.k !== 'heave') {
      const mineSet = new Set(deck.map((k) => k.c)); const heard = Object.entries(live.ords).filter(([x, o]) => x !== me && (live.auto[x] || o.sh !== undefined || far || mine < 0) && T > o.at + (live.auto[x] ? 500 : 0)); const top = f.wide ? 84 : 47; const bh = Math.max(25, Math.min(scene.w > 560 ? 46 : 34, (scene.h - top) * 0.25)); const most = Math.max(2, Math.min(5, Math.floor((scene.h - top - 4) / (bh + 4)))); const pick = [...heard.filter(([, o]) => mineSet.has(o.c)), ...heard.filter(([, o]) => !mineSet.has(o.c))].slice(0, most).sort((a, b) => a[1].at - b[1].at);
      pick.forEach(([x, o], i) => bubble(g, scene.x + 6, top + i * (bh + 4), bh, scene.w * 0.58, players[x]?.avatar.face ?? '🙂', orderText(o.c, o.v), (T - o.at) / Math.max(1, o.by - o.at)));
    }
    // 내 명령 쪽지
    const o = live.ords[me]; const horn = hornOf(f.card); const callable = !far && live.phase === 'play' && mine >= 0; const cr: Rect = callable ? { ...f.card, w: f.card.w - horn.w - 10 } : f.card; const hush = e?.k === 'hush';
    if (live.phase !== 'result') {
      if (mine < 0) paper(g, f.card, { t: '구경하는 중', sub: '다음 항해부터 같이 해요', left: -1, c: '#e9ecef', clock: V.ms }); else if (live.phase === 'ready') paper(g, f.card, { t: '내 단추를 외워 둬요!', sub: '눌러 보면 소리가 나요', left: -1, clock: V.ms });
      else if (players[me]?.brb) paper(g, cr, { t: 'NPC가 맡고 있어요', sub: '🚽 잠깐 쉬는 중', left: -1, c: '#e9ecef', clock: V.ms });
      else if (V.ms - V.okAt < REST + 250 && !(o && T - o.at < 5_000 && V.ms - V.okAt > REST)) paper(g, cr, { t: V.okMine ? '내가 해냈다!' : '해냈다!', sub: V.okBy ? `${V.okBy} 덕분이에요` : '잘했어요', left: -1, c: '#b2f2bb', clock: V.ms });
      else if (o) paper(g, cr, { t: orderText(o.c, o.v), sub: e?.k === 'heave' ? '⏸ 영차부터 하고!' : o.sh !== undefined ? '📣 모두의 화면에 떴어요' : hush ? '🤫 쉿! 속삭여서 알려요' : far ? '서로의 말풍선에 보여요' : live.participants.length < 2 ? '얼른 찾아서 눌러요' : live.participants.every((x) => x === me || live.auto[x]) ? 'NPC가 듣고 눌러 줘요' : '크게 외쳐요!', left: e?.k === 'heave' ? 1 : Math.max(0, Math.min(1, (o.by - T) / (o.by - o.at))), c: hush ? '#c5d0ff' : undefined, shake: o.by - T < 2_500 && e?.k !== 'heave' ? 0.7 : 0, clock: V.ms });
      else paper(g, cr, { t: V.ms - V.missAt < 1_000 ? '앗, 놓쳤다!' : '귀를 쫑긋!', sub: V.ms - V.missAt < 1_000 ? '괜찮아요, 다음 것!' : '다른 사람 말을 들어요', left: -1, c: V.ms - V.missAt < 1_000 ? '#ffc9c9' : '#fff3bf', clock: V.ms });
      if (callable) { const n = live.horns[me] ?? 0; const on = !!o && o.sh === undefined && n > 0; g.globalAlpha = on ? 1 : 0.5; g.fillStyle = 'rgba(20,12,24,.4)'; round(g, horn.x, horn.y + 3, horn.w, horn.h, 14); g.fill(); g.fillStyle = on ? '#ff922b' : '#868e96'; round(g, horn.x, horn.y, horn.w, horn.h, 14); g.fill(); emoji(g, '📣', horn.x + horn.w / 2, horn.y + horn.h * 0.38, Math.min(30, horn.h * 0.46)); for (let i = 0; i < 3; i++) { g.fillStyle = i < n ? '#fff3bf' : 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(horn.x + horn.w / 2 + (i - 1) * 12, horn.y + horn.h * 0.8, 4, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; }
    }
    // 내 단추들
    deck.forEach((k, i) => {
      const r0 = f.cells[i]; let q = V.pos.get(k.c); if (!q || Math.abs(q.x - r0.x) + Math.abs(q.y - r0.y) > w + h) { q = { x: r0.x, y: r0.y }; V.pos.set(k.c, q); } q.x += (r0.x - q.x) * 0.2; q.y += (r0.y - q.y) * 0.2; const off = e?.k === 'swap' && T < e.at + SHIFT_AT ? Math.sin(T / 60 + i) * 5 : 0; const r = { ...r0, x: q.x + off, y: q.y }; const fresh = V.ms - (V.freshAt.get(k.c) ?? -1e9);
      knob(g, r, k.c, { v: k.v, beat: R.beatOf(k.c), hold: R.holdOf(k.c, T), pressed: V.pressed.has(k.c) || R.holdOf(k.c, T) > 0 ? 1 : 0, right: Math.max(0, 1 - (V.ms - (V.right.get(k.c) ?? -1e9)) / 900), fresh: fresh < 5_000 ? 0.5 + 0.5 * Math.sin(V.ms / 120) : 0, night: hush }); if (fresh < 5_000) { g.save(); g.translate(r.x + r.w - 20, r.y + 6); g.rotate(0.15); text(g, '새것!', 0, 0, 15, '#ffe066', '#c92a2a', 0.3); g.restore(); }
      if (R.perched(k.c)) { const s = Math.min(r.h * 0.72, r.w * 0.38, 62); g.fillStyle = 'rgba(43,29,51,.38)'; round(g, r.x, r.y, r.w, r.h, 14); g.fill(); for (let b = 0; b < 3; b++) sparrow(g, r.x + r.w * (0.22 + b * 0.28), r.y + r.h * (0.42 + (b % 2) * 0.2), s, V.ms + b * 130 + i * 70); }
    });
    // 구멍
    const hole = R.hole(); if (hole) { const [x, y, r] = holeAt(f, hole); leak(g, x, y, r, R.plug / PLUG, R.plugging(), V.ms, full); }
    // 다 같이 영차
    if (e?.k === 'heave' && live.phase === 'play') { const a = f.panel; g.fillStyle = 'rgba(24,12,30,.74)'; round(g, a.x - 4, a.y - 4, a.w + 8, a.h + 8, 16); g.fill(); const people = live.participants.filter((x) => !live.auto[x]); const got = people.filter((x) => e.ok[x] !== undefined && T - e.ok[x] < 1_800).length; const down = T - R.heaveAt < 1_500; const r = Math.min(a.w * 0.34, (a.h - 58) * 0.46); const cx = a.x + a.w / 2; text(g, down ? `${got}명이 눌렀어요` : '하나, 둘, 셋! 하고 같이', cx, a.y + 20, Math.min(22, a.w * 0.066), '#ffe066', '#2b1d33', 0.24); heaveButton(g, cx, a.y + 36 + r, r, V.ms, down, T > e.at + 300); const q = Math.max(0, (e.by - T) / (e.by - e.at)); g.fillStyle = 'rgba(255,255,255,.25)'; round(g, a.x + 12, a.y + a.h - 14, a.w - 24, 8, 4); g.fill(); g.fillStyle = '#ffe066'; round(g, a.x + 12, a.y + a.h - 14, Math.max(8, (a.w - 24) * q), 8, 4); g.fill(); }
    V.fx.draw(g); g.restore();
  };
  const T = clock(); const talk = Object.entries(p.bubbles).filter(([x, m]) => x !== me && m?.text).slice(-2); const card = st.phase === 'ready' && T < -4_600; const [, redraw] = useState(0); useEffect(() => { if (st.phase !== 'ready') return; const id = setInterval(() => redraw((x) => x + 1), 250); return () => clearInterval(id); }, [st.phase]); const def = SEAS[st.sea]; const top = goals[2]; const sign = st.plot[0]?.k ?? def.sign;
  return (
    <div class="bs-root ck-root" ref={root}>
      <Stage label={mine < 0 ? '배가 가는 모습' : `내 단추: ${R.deck().map((k) => GEAR[k.c].name).join(', ')}`} class="cockpit" step={step} draw={draw} onPointer={press} />
      <div class="bs-top">
        <div class={`bs-time${hud.live && hud.left <= 15_000 ? ' hot' : ''}`} role="timer">{SEC(hud.left)}</div>
        <div class="bs-goal" role="img" aria-label={`간 거리 ${li(hud.dist)}, 별 셋은 ${li(top)}`}><i style={{ width: `${Math.min(100, (hud.dist / top) * 100)}%` }} />{goals.map((x, i) => <span key={i} class={hud.dist >= x ? 'on' : ''} style={{ left: `${(x / top) * 100}%` }}>★</span>)}<b>{li(hud.dist)}</b></div>
        <button class="chip ghost bs-help" onClick={p.onHelp} aria-label="규칙 보기">?</button>
      </div>
      {hud.big && !card && <div class="kt-big bs-big" key={hud.big} aria-live="assertive">{hud.big}</div>}
      {hud.note && !card && <div class={`kt-note bs-note${hud.bad ? '' : ' ok'}`} key={hud.note} role="status">{hud.note}</div>}
      {/* 화면을 못 보는 사람에게도 내 명령을 읽어 준다 */}
      <div class="ck-say" aria-live="assertive">{st.ords[me] ? orderText(st.ords[me].c, st.ords[me].v) : ''}</div>
      {talk.length > 0 && <div class="kt-talk bs-talk">{talk.map(([x, m]) => <div key={x}>{players[x] && <Face face={players[x].avatar.face} />} {m.text}</div>)}</div>}
      {card && (
        <div class="bs-card ck-card">
          <small>{LEG[st.round - 1]}</small><h2>{def.title}</h2><p>{def.line}</p>
          <ul>
            <li><i>{st.participants.length < 2 ? '👀' : far ? '💬' : '📣'}</i><span>{st.participants.length < 2 ? <>명령이 나오면 <b>얼른 찾아서</b> 눌러요</> : far ? <>서로의 명령이 <b>말풍선</b>으로 보여요</> : <>내 명령이 뜨면 <b>크게 외쳐요!</b> 단추는 남의 폰에 있어요</>}</span></li>
            {st.participants.length > 1 && <li><i>👂</i><span>남이 외치면 <b>내 단추에서 찾아</b> 얼른 눌러요</span></li>}
            <li><i>{HAPS[sign].e}</i><span><b>{HAPS[sign].title}</b> {HAPS[sign].line}</span></li>
          </ul>
        </div>
      )}
    </div>
  );
}
