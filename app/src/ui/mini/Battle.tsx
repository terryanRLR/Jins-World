// ⚔️ 배틀 화면 셋: 🧊 살얼음판 · ⛄ 눈싸움 · 🌠 운석 전쟁. 규칙은 engine/mini/battle.ts.
// 앞의 둘은 「몰래 고르기 → 한꺼번에 펼치기」. 펼칠 때의 연출은 모두의 폰이 같은 공개 상태로 각자 그린다.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { AMMO_MAX, BLIZZARD, GHOST_REST_MS, ICE, WAR_MS, WAR_STARS, alive, isOut, maxHp, pickMs, warned } from '../../engine/mini/battle';
import { FIELD_H, FIELD_W, SAFE_MS, SHIP_START, addShot, startMeteor, stepMeteor, warCourse } from '../../engine/mini/meteor';
import type { Player } from '../../net/room';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { Avatar } from '../Avatar';
import { fullFx } from '../Moments';
import { untilServer, useTick, type GameProps } from './common';
import { drawMeteor, type MeteorFx } from './meteorArt';
import { paintMeteor } from './MeteorRun';
import { Particles } from './particles';
import { Stage, keyOf, useFx, type Pointer } from './Stage';
import { playLater, playNow, stopLater } from './playClock';

export interface BattleProps extends GameProps { players: Record<string, Player>; names: Record<string, string>; myVote?: string }

export const Hearts = (props: { n: number; max?: number }) => <span class="bt-hearts" aria-label={`하트 ${props.n}`}>{'❤️'.repeat(Math.max(0, props.n))}{'🖤'.repeat(Math.max(0, (props.max ?? 0) - props.n))}</span>;
const Face = (props: { p?: Player; size: number }) => (props.p ? <Avatar avatar={props.p.avatar} size={props.size} ring={props.p.color} /> : null);

/** 위쪽 줄: 몇 번째 · 남은 시간 띠 */
function TurnHud(props: { st: GameProps['st']; total: number; children: ComponentChildren; right?: string }) {
  const { st } = props; const pick = st.bt.step === 'pick'; useTick(200, pick);
  const ms = Math.max(0, untilServer(st.deadline)); const sec = Math.ceil(ms / 1000);
  useEffect(() => { if (pick && sec <= 3 && sec > 0) S.hurry(sec); }, [sec, pick]);
  return (
    <div class={`mh${pick && sec <= 3 ? ' hurry' : ''}`}>
      <div class="mh-row"><b class="mh-main">{props.children}</b><span class="mh-right">{props.right ?? (pick ? `${sec}초` : '펼쳐요!')}</span></div>
      <i class="mh-bar" style={{ transform: `scaleX(${pick ? Math.min(1, ms / props.total) : 0})` }} />
    </div>
  );
}
/** 내가 고른 것: 보내자마자 보이고, 새로고침해도 심판이 나에게만 알려 준 것으로 보인다 */
function useMyPick(p: BattleProps) {
  const [mine, setMine] = useState<{ turn: number; v: string } | null>(null); const { bt } = p.st;
  return { v: bt.step !== 'pick' ? undefined : mine?.turn === bt.turn ? mine.v : p.myVote, set: (v: string) => { setMine({ turn: bt.turn, v }); p.onAction({ type: 'move', v }); } };
}
/** 펼치는 순간부터 ms 뒤에 할 일들 */
function useShow(st: GameProps['st'], list: [number, () => void][]) {
  useEffect(() => { if (st.bt.step !== 'show') return; const late = Math.max(0, -untilServer(st.phaseAt)); const ids = list.filter(([ms]) => ms >= late - 250).map(([ms, f]) => playLater(f, Math.max(0, ms - late))); return () => ids.forEach(stopLater); }, [st.bt.turn, st.bt.step]);
}
/** 펼친 뒤 ms 가 지났나. 그 전에는 하트와 글로 결과를 미리 말하지 않는다 */
function useReveal(st: GameProps['st'], ms: number): boolean {
  const key = `${st.round}:${st.bt.turn}:${st.bt.step}`; const [done, setDone] = useState('');
  useEffect(() => { if (st.bt.step !== 'show') return; const id = playLater(() => setDone(key), Math.max(0, untilServer(st.phaseAt + ms))); return () => stopLater(id); }, [key]);
  return st.bt.step !== 'show' || done === key;
}
const Waiting = (props: { st: GameProps['st'] }) => { const L = alive(props.st.bt, props.st.participants); return <>{L.filter((x) => props.st.voted[x]).length}/{L.length}명 골랐어요</>; };

// ═══ 🧊 살얼음판 ═══
export function IceGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt } = st; const lv = st.s.level; const pick = useMyPick(p); const fx = useFx(); const grid = useRef<HTMLDivElement>(null);
  const show = bt.step === 'show'; const dead = isOut(bt, me); const wasDead = dead && !(show && bt.out[me] === bt.turn); const fell = new Set(show && bt.fell ? bt.fell.split(' ').map(Number) : []);
  const told = useReveal(st, 1_150); const hpNow = (bt.hp[me] ?? 0) - (told ? 0 : (bt.fx[me] ?? 0));
  const watch = wasDead && st.s.hinder === 'off'; const tile = (i: number) => grid.current?.children[i]; const live = st.participants.filter((x) => !isOut(bt, x) || bt.out[x] === bt.turn);
  const risk = warned(bt); const wave = bt.map === ICE.wave && risk.size > 0; const whale = bt.map === ICE.whale && risk.size > 0; const tilt = bt.map === ICE.isles && show && risk.size > 0;
  // 파도 · 고래가 오면 미리 소리로도 알려 준다
  useEffect(() => { if (!show && whale) S.glug(); }, [bt.turn, show]);
  useShow(st, [
    [0, () => { S.hop(); }],
    [820, () => { if (wave) S.plunge(); if (whale) { S.roar(); fx.say(tile([...risk][0]), '🐋', '#fff', 54); buzz(60); } if (tilt) S.crumble(); }],
    [900, () => { S.iceBreak(); for (const i of fell) fx.bad(tile(i)); if (bt.fx[me] === -1) buzz([60, 40, 90]); }],
    [1_150, () => { for (const x of live) { const at = tile(bt.on[x]); if (bt.fx[x] === -1) { S.plunge(); fx.say(at, isOut(bt, x) ? '탈락!' : '풍덩!', '#a5d8ff', 26); } else if (bt.fx[x] === 1) { S.yum(); fx.ok(at, 0, ['#ff8787', '#ffffff', '#ffe066']); fx.say(at, '+❤️', '#ffe066', 26); } } }],
  ]);
  const choose = (i: number) => (e: Event) => { e.preventDefault(); if (show || watch || bt.tiles[i] === 'x') return; pick.set(String(i)); if (wasDead) S.thud(); else S.hop(); buzz(15); };
  const line = show && !told ? '하나, 둘, 셋!' : show ? (bt.fx[me] === -1 ? (dead ? (st.s.hinder === 'off' ? '풍덩! 이제 구경해요' : '풍덩! 이제 물속에서 얼음을 두드려요') : '풍덩! 하트 하나를 잃었어요') : bt.fx[me] === 1 ? '냠! 하트 하나를 얻었어요' : wasDead ? '누가 버텼을까요?' : '휴, 버텼어요!')
    : watch ? '누가 버틸까요? 구경해요 👀' : wasDead ? (pick.v ? '톡톡! 다음에 여기에 금이 가요' : '물속이에요. 금 낼 얼음을 두드려요') : pick.v ? (risk.has(Number(pick.v)) ? (wave ? '거기는 파도가 와요! 다른 데로!' : '거기는 고래가 올라와요! 다른 데로!') : '여기로 뛸게요. 아직 바꿀 수 있어요')
    : wave ? '🌊 물결이 이는 줄에는 파도가 와요. 피해서 골라요!' : whale ? '🐋 그림자 위로 고래가 올라와요. 피해서 골라요!' : bt.map === ICE.isles ? '🏝️ 덜 붐빌 것 같은 섬을 골라요. 몰리면 기우뚱!' : bt.map === ICE.frost && bt.turn > 1 ? '❄️ 깨진 자리가 얇게 다시 얼었어요. 어디에 설까요?' : '설 얼음을 몰래 골라요. 둘이 겹치면 꼭 깨져요!';
  return (
    <div class="mini-box full ic">
      <TurnHud st={st} total={pickMs(lv)}>🧊 {bt.turn}번째 <Hearts n={hpNow} max={st.tw === 'heart' ? 0 : maxHp('ice', lv)} /></TurnHud>
      <div class="ic-sea"><div ref={grid} class={`ic-grid m${bt.map}${show ? ' show' : ''}`} style={{ gridTemplateColumns: `repeat(${bt.w}, 1fr)`, '--w': bt.w, '--h': bt.tiles.length / Math.max(1, bt.w) }} key={st.round}>
        {[...bt.tiles].map((c, i) => {
          const here = show ? live.filter((x) => bt.on[x] === i) : []; const knock = show ? st.participants.filter((x) => isOut(bt, x) && !live.includes(x) && bt.moves[x] === String(i)) : [];
          const mine = !show && pick.v === String(i); const stand = !show && !dead && pick.v === undefined && bt.on[me] === i;
          if (c === '_') return <span key={i} aria-hidden="true" />;
          return (
            <button key={i} class={`ic-tile${risk.has(i) ? (wave ? ' wave' : whale ? ' whale' : ' tilt') : ''}${c === 'x' ? (fell.has(i) ? ' falling' : ' gone') : ''}${c === '#' ? ' crack' : ''}${mine ? ' mine' : ''}`} disabled={show || watch || c === 'x'} onPointerDown={choose(i)}
              aria-label={`${i + 1}번 얼음${c === '#' ? ' 금 감' : c === 'x' ? ' 깨짐' : ''}${bt.fish === i ? ' 물고기' : ''}${!show && risk.has(i) ? (wave ? ' 파도가 와요' : ' 고래가 와요') : ''}`}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><path class="ic-side" d="M10 24 L88 18 L94 82 L80 96 L16 97 L6 84z" /><path class="ic-top" d="M12 10 L86 6 L95 80 L82 88 L14 90 L5 76z" /><path class="ic-shine" d="M20 20 L46 17 L28 46z" />{c === '#' && <path class="ic-line" d="M52 8 L44 30 L58 44 L46 62 L54 88 M44 30 L20 40 L8 36 M58 44 L78 38 L92 46 M46 62 L28 74 M58 44 L74 66 L88 70" />}</svg>
              {risk.has(i) && (wave || (whale && !show)) && <span class="ic-risk" style={{ '--i': i % 5 }}>{wave ? '🌊' : ''}</span>}
              {bt.fish === i && <span class="ic-fish">🐟</span>}
              {here.length > 0 && <span class={`ic-who n${Math.min(4, here.length)}`}>{here.map((x) => <span key={x} class={bt.fx[x] === -1 ? 'sink' : ''} title={names[x]}><Face p={players[x]} size={here.length > 1 ? 32 : 44} /></span>)}</span>}
              {(mine || stand) && !dead && <span class={`ic-who n1${stand ? ' faint' : ''}`}><span><Face p={players[me]} size={44} /></span></span>}
              {(knock.length > 0 || (mine && dead)) && <span class="ic-knock">🔨</span>}
            </button>
          );
        })}
      </div></div>
      <div class="hint strong bt-line">{line}</div>
      <div class="hint">{show && !told ? '\u00a0' : show ? `남은 사람 ${alive(bt, st.participants).length}명` : <Waiting st={st} />}</div>
      {fx.layer}
    </div>
  );
}

// ═══ ⛄ 눈싸움 ═══
const MOVE: Record<string, { e: string; t: string }> = { make: { e: '⚪', t: '뭉치기' }, block: { e: '🛡️', t: '막기' }, hit: { e: '🎯', t: '던지기' }, melt: { e: '🔥', t: '녹이기' }, none: { e: '💤', t: '멍하니' } };
export function SnowGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt } = st; const lv = st.s.level; const pick = useMyPick(p); const fx = useFx(); const box = useRef<HTMLDivElement>(null);
  const show = bt.step === 'show'; const dead = isOut(bt, me); const wasDead = dead && !(show && bt.out[me] === bt.turn); const P = st.participants; const max = st.tw === 'heart' ? 1 : maxHp('snow', lv); const storm = bt.turn >= BLIZZARD || st.tw === 'ammo';
  const card = (x: string) => box.current?.querySelector(`[data-seat="${CSS.escape(x)}"]`); const ammo = bt.ammo[me] ?? 0; const watch = wasDead && st.s.hinder === 'off';
  const fly = (a: string, b: string, melt: boolean) => {
    const A = card(a)?.getBoundingClientRect(); const B = card(b)?.getBoundingClientRect(); const O = box.current?.getBoundingClientRect(); if (!A || !B || !O) return;
    const d = document.createElement('i'); d.className = 'sn-ball'; d.textContent = melt ? '🔥' : ''; const x0 = A.left + A.width / 2 - O.left; const y0 = A.top + A.height / 2 - O.top; const dx = B.left + B.width / 2 - O.left - x0; const dy = B.top + B.height / 2 - O.top - y0;
    d.style.left = `${x0}px`; d.style.top = `${y0}px`; box.current!.appendChild(d);
    d.animate([{ transform: 'translate(-50%,-50%) scale(.7)' }, { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 46}px)) scale(1.35)`, offset: 0.5 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)` }], { duration: 480, easing: 'linear', fill: 'forwards' });
    playLater(() => d.remove(), 490);
  };
  const throwers = P.filter((x) => bt.moves[x]?.startsWith('hit:')); const melters = P.filter((x) => bt.moves[x]?.startsWith('melt:'));
  useShow(st, [
    [0, () => { S.pack(); }],
    [750, () => { if (throwers.length) S.hurl(); for (const x of throwers) fly(x, bt.moves[x].slice(4), false); for (const x of melters) fly(x, bt.moves[x].slice(5), true); }],
    [1_230, () => {
      let hurt = false; let block = false;
      for (const x of P) { if (bt.fx[x] === -1) { hurt = true; fx.ok(card(x), 0, ['#ffffff', '#d0ebff', '#a5d8ff']); fx.say(card(x), bt.out[x] === bt.turn ? '눈사람!' : '퍽!', '#ffffff', 30); } else if (bt.fx[x] === 1) { block = true; fx.say(card(x), '막았다!', '#8ce99a', 26); } }
      if (hurt) S.poof(); if (block) S.thud(); if (bt.fx[me] === -1) buzz([60, 40, 60]);
    }],
  ]);
  const go = (v: string) => (e: Event) => { e.preventDefault(); if (show) return; pick.set(v); if (v === 'make') S.pack(); else if (v === 'block') S.thud(); else S.pickUp(); buzz(15); };
  const target = pick.v?.split(':')[1]; const canHit = !watch && (wasDead || ammo > 0);
  const told = useReveal(st, 1_230); const line = show && !told ? '모두 펼쳤어요!' : show ? (bt.fx[me] === -1 ? (dead ? (st.s.hinder === 'off' ? '눈사람이 됐어요! 이제 구경해요' : '눈사람이 됐어요! 이제 남의 눈뭉치를 녹여요') : '퍽! 하트 하나를 잃었어요') : bt.fx[me] === 1 ? '막아서 눈뭉치가 하나 생겼어요!' : '휴, 안 맞았어요!')
    : watch ? '누가 이길까요? 구경해요 👀' : wasDead ? '눈뭉치를 녹일 사람을 눌러요' : pick.v ? `${pick.v === 'make' ? '눈을 뭉칠게요' : pick.v === 'block' ? '막을게요' : `${names[target ?? ''] ?? ''}에게 던질게요`}. 아직 바꿀 수 있어요` : canHit ? '사람을 누르면 던져요' : '눈뭉치가 없어요. 뭉치거나 막아요';
  const foes = P.filter((x) => x !== me);
  // 화면이 다시 그려져도 카드가 새로 생기지 않게 부품이 아니라 함수로 (움직임이 처음부터 다시 돌지 않는다)
  const cardOf = (x: string, big = false) => {
    const out = isOut(bt, x) && !(show && bt.out[x] === bt.turn); const mv = show ? bt.moves[x]?.split(':')[0] : undefined;
    return (
      <button key={x} data-seat={x} class={`sn-card${out ? ' out' : ''}${big ? ' me' : ''}${target === x ? ' aim' : ''}${show && bt.fx[x] === -1 ? ' hurt' : ''}`} disabled={show || big || isOut(bt, x) || !canHit} onPointerDown={big ? undefined : go(`${wasDead ? 'melt' : 'hit'}:${x}`)}>
        <span class="sn-face">{isOut(bt, x) && !show || out ? <span class="sn-man">⛄</span> : <Face p={players[x]} size={big ? 46 : 42} />}{mv && !out && <b class="sn-move">{MOVE[mv]?.e}</b>}{!show && st.voted[x] && <b class="sn-move ok">✔</b>}{!show && bt.tired[x] && !out && <b class="sn-tired" title="이번에는 못 막아요">😮‍💨</b>}</span>
        <b class="sn-name">{big ? '나' : names[x]}</b>
        {out ? <small>눈사람</small> : <><Hearts n={(bt.hp[x] ?? 0) + (!told && bt.fx[x] === -1 ? 1 : 0)} max={max} /><span class="sn-ammo" aria-label={`눈뭉치 ${bt.ammo[x] ?? 0}`}>{Array.from({ length: AMMO_MAX }, (_, i) => <i key={i} class={i < (bt.ammo[x] ?? 0) ? 'on' : ''} />)}</span></>}
      </button>
    );
  };
  return (
    <div class={`mini-box full sn${storm ? ' storm' : ''}`} ref={box}>
      <TurnHud st={st} total={pickMs(lv)}>⛄ {bt.turn}번째{storm && <small> {st.tw === 'ammo' ? '눈이 펑펑!' : '눈보라!'} 눈뭉치 +1</small>}</TurnHud>
      <div class={`sn-foes n${foes.length}`}>{foes.map((x) => cardOf(x))}</div>
      <div class="hint strong bt-line">{line}</div>
      <div class="sn-me">
        {cardOf(me, true)}
        {!wasDead && <><button class={`btn big sn-act${pick.v === 'make' ? ' on' : ''}`} disabled={show || ammo >= AMMO_MAX} onPointerDown={go('make')}><span>⚪</span>뭉치기</button>
          <button class={`btn big sn-act${pick.v === 'block' ? ' on' : ''}`} disabled={show || !!bt.tired[me]} onPointerDown={go('block')}><span>🛡️</span>{bt.tired[me] ? '쉬는 중' : '막기'}</button></>}
      </div>
      <div class="hint">{show && !told ? '\u00a0' : show ? `남은 사람 ${alive(bt, P).length}명` : <Waiting st={st} />}</div>
      {fx.layer}
    </div>
  );
}

// ═══ 🌠 운석 전쟁 ═══
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const LIFT = 13;
export function WarGame(p: BattleProps) {
  const { st, me, players, names } = p; const { bt } = st; const lv = st.s.level; const calm = st.s.hinder === 'off';
  const course = useMemo(() => warCourse(st.seed, lv, WAR_MS, maxHp('war', lv)), [st.seed, lv]);
  const run = useRef(startMeteor(course)).current; const goal = useRef({ ...SHIP_START }).current; const keys = useRef(new Set<string>()).current;
  const fx = useRef<MeteorFx | null>(null); fx.current ??= { ps: new Particles(fullFx()), tilt: 0, flash: 0, banner: null, color: players[me]?.color };
  const t0 = useRef(playNow() + untilServer(st.goAt)).current; const t = () => playNow() - t0;
  const used = useRef(0); const got = useRef(-1); const shown = useRef(0); const wave = useRef(0); const warned = useRef(0); const act = useRef(p.onAction); act.current = p.onAction;
  const [hud, setHud] = useState({ hp: run.hp, stars: 0, shield: false, sec: 0 }); const [ghost, setGhost] = useState(isOut(bt, me)); const [last, setLast] = useState(0); const [aim, setAim] = useState('');
  const live = alive(bt, st.participants); const foes = live.filter((x) => x !== me);
  // 하다가 다시 들어온 폰은 남은 하트부터
  if (got.current < 0) { got.current = 0; run.hp = Math.min(run.hp, bt.hp[me] ?? run.hp); if (isOut(bt, me)) run.over = bt.out[me]; }
  useEffect(() => { // 나에게 날아온 운석 (늦게 들어왔으면 지난 것은 지나간 것으로)
    for (const s of bt.shots.slice(got.current)) if (s.to === me && run.over === null && -untilServer(s.at) < 3_000) { addShot(course, run, s.p, Math.max(0, t())); fx.current!.banner = { text: `${names[s.by] ?? '누군가'}의 ${s.p === 2 ? '거대 운석' : '혜성'}!`, at: t() }; S.incoming(); buzz([30, 30, 30]); }
    got.current = bt.shots.length;
  }, [bt.shots.length]);
  useEffect(() => { if (isOut(bt, me) && run.over === null) { run.over = bt.out[me]; setGhost(true); } }, [bt.out[me]]);
  useEffect(() => { play('beep'); const down = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow')) { keys.add(keyOf(e.key)); e.preventDefault(); } }; const up = (e: KeyboardEvent) => { if (keys.delete(keyOf(e.key)) && keys.size === 0) { goal.x = run.x; goal.y = run.y; } }; window.addEventListener('keydown', down); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); }; }, []);
  useTick(200, ghost);
  const step = (dt: number) => {
    const f = fx.current!; f.ps.step(dt); f.flash = Math.max(0, f.flash - dt / 500); const now = t(); if (now < 0) return;
    if (keys.size) { goal.x = run.x + (keys.has('ArrowRight') ? 30 : 0) - (keys.has('ArrowLeft') ? 30 : 0); goal.y = run.y + (keys.has('ArrowDown') ? 30 : 0) - (keys.has('ArrowUp') ? 30 : 0); }
    if (run.over === null) {
      if (now - run.t > 700) { run.t = now; run.safe = now + SAFE_MS; } // 늦게 들어왔거나 화면이 멈췄던 폰
      const hp = run.hp; const x0 = run.x;
      for (const e of stepMeteor(run, course, goal, Math.min(now, course.ms))) paintMeteor(e, run, f);
      f.tilt += (Math.max(-1, Math.min(1, dt > 0 ? ((run.x - x0) / dt) * 9 : 0)) - f.tilt) * Math.min(1, dt / 90);
      if (run.hp < hp && run.hp > 0) act.current({ type: 'hurt', v: run.hp });
      if (run.over !== null && run.hp <= 0) { act.current({ type: 'out', v: run.over }); playLater(() => setGhost(true), 1_300); }
      if (run.stars - used.current * WAR_STARS >= WAR_STARS && run.hp > 0 && calm) { used.current++; run.shield = true; S.shieldOn(); f.ps.text(50, 62, '보호막!', '#63e6be', 9, 1_300); f.ps.ring(run.x, run.y, '#63e6be', 22); }
      else if (run.stars - used.current * WAR_STARS >= WAR_STARS && run.hp > 0) { used.current++; act.current({ type: 'throw' }); S.zap(); f.ps.text(50, 62, '거대 운석 발사!', '#ffe066', 9, 1_300); f.ps.ring(run.x, run.y, '#ffe066', 22); }
      while (warned.current < course.rocks.length && course.rocks[warned.current].t <= now + 900) { if (course.rocks[warned.current].k === 'comet') S.siren(); warned.current++; }
      while (wave.current < course.waves.length && course.waves[wave.current].t <= now) { if (now - course.waves[wave.current].t < 800) { f.banner = { text: course.waves[wave.current].name, at: now }; S.wave(); } wave.current++; }
    }
    if (now - shown.current > 120) { shown.current = now; setHud({ hp: run.hp, stars: Math.min(WAR_STARS, run.stars - used.current * WAR_STARS), shield: run.shield, sec: Math.ceil((WAR_MS - now) / 1000) }); }
  };
  const point = (q: Pointer, w: number, h: number) => { if (q.type === 'up') return; const k = Math.min(w / FIELD_W, h / FIELD_H); goal.x = Math.max(0, Math.min(FIELD_W, (q.x - (w - FIELD_W * k) / 2) / k)); goal.y = (q.y - (h - FIELD_H * k) / 2) / k - (q.touch ? LIFT : 0); };
  const news = bt.shots[bt.shots.length - 1]; const wait = Math.max(0, GHOST_REST_MS - (playNow() - last));
  const line = news && -untilServer(news.at) < 5_000 ? `${names[news.by] ?? '?'} ${news.p === 2 ? '🌠' : '☄️'} ${names[news.to] ?? '?'}` : `남은 사람 ${live.length}명`;
  if (ghost) return (
    <div class="mini-box full wr">
      <div class="mh"><div class="mh-row"><b class="mh-main">👻 유령이 됐어요</b><span class="mh-right">{calm ? '구경' : wait > 0 ? `${Math.ceil(wait / 1000)}초` : '던져요!'}</span></div><i class="mh-bar" style={{ transform: `scaleX(${1 - wait / GHOST_REST_MS})` }} /></div>
      <div class="hint strong">{calm ? '누가 끝까지 버틸까요? 👀' : '혜성을 던질 사람을 눌러요!'}</div>
      <div class={`wr-foes n${foes.length}`}>{foes.map((x) => (
        <button key={x} class={`sn-card wr-foe${aim === x && wait > 0 ? ' aim' : ''}`} disabled={calm || wait > 0} onPointerDown={(e) => { e.preventDefault(); if (calm || playNow() - last < GHOST_REST_MS) return; setLast(playNow()); setAim(x); S.hurl(); buzz(30); act.current({ type: 'throw', to: x }); }}>
          <Face p={players[x]} size={60} /><b class="sn-name">{names[x]}</b><Hearts n={bt.hp[x] ?? 0} />{aim === x && wait > 2_400 && <span class="wr-fly">☄️</span>}
        </button>))}</div>
      <div class="hint">{line}</div>
    </div>
  );
  return (
    <div class="mini-box full wr">
      <div class="mh"><div class="mh-row"><b class="mh-main"><span class="wr-stars" aria-label={`별 ${hud.stars}`}>{Array.from({ length: WAR_STARS }, (_, i) => <i key={i} class={i < hud.stars ? 'on' : ''}>⭐</i>)}</span> <small>{line}</small></b><span class="mh-right"><Hearts n={hud.hp} max={st.tw === 'heart' ? 1 : maxHp('war', lv)} />{hud.shield ? '🛡️' : ''}</span></div><i class="mh-bar" style={{ transform: `scaleX(${Math.max(0, Math.min(1, (hud.sec * 1000) / WAR_MS))})` }} /></div>
      <Stage label="운석을 피해 살아남기" class="space" step={step} draw={(g, w, h) => drawMeteor(g, w, h, course, run, Math.max(0, run.over ?? t()), fx.current!, mk)} onPointer={point} />
    </div>
  );
}
