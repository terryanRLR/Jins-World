// 🚀 연타왕(로켓) · 🍾 흔들기왕(탄산병) 화면. 마지막 3초는 피버(한 번이 두 번).
import { useEffect, useRef, useState } from 'preact/hooks';
import { RUSH_MS } from '../../engine/miniCourse';
import { FEVER_MS, alternate, countShakes, countTaps, hasFever, withFever } from '../../engine/miniMath';
import { buzz, play } from '../../sound/sfx';
import * as S from '../../sound/miniSound';
import { useFx } from './Stage';
import { Hud, useCourse, useTick, type GameProps } from './common';

/** 흔들기 센서 권한. 한 번 받으면 이 화면을 떠나기 전까지 쓴다 (아이폰은 버튼으로 받는다) */
let shakeSensor: 'wait' | 'on' | 'off' = 'wait';
export const sensorNow = () => shakeSensor;
export async function askSensor(): Promise<'on' | 'off'> {
  const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (!D) return (shakeSensor = 'off');
  try {
    if (D.requestPermission) return (shakeSensor = (await D.requestPermission()) === 'granted' ? 'on' : 'off');
    return (shakeSensor = 'on');
  } catch {
    return (shakeSensor = 'off');
  }
}
export function SensorButton(props: { onDone: (s: 'on' | 'off') => void }) {
  return (
    <div class="mini-box">
      <button class="btn primary big" onClick={async () => { play('tap'); props.onDone(await askSensor()); }}>📳 흔들기 준비 (센서 켜기)</button>
      <small class="hint">아이폰은 「허용」을 눌러 주세요</small>
    </div>
  );
}

function Rocket(props: { p: number; fever: boolean; gone: boolean }) {
  const y = 178 - 138 * Math.min(1, props.p);
  return (
    <svg class={`ru-art${props.fever ? ' fever' : ''}${props.gone ? ' gone' : ''}`} viewBox="0 0 200 240" role="img" aria-label={`로켓 높이 ${Math.round(props.p * 100)}%`}>
      <defs><linearGradient id="ru-sky" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#74c0fc" /><stop offset=".45" stop-color="#4263eb" /><stop offset="1" stop-color="#0b1030" /></linearGradient>
        <linearGradient id="ru-fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3bf" /><stop offset=".4" stop-color="#ff922b" /><stop offset="1" stop-color="#ff6b6b" stop-opacity="0" /></linearGradient></defs>
      <rect width="200" height="240" rx="18" fill="url(#ru-sky)" />
      {[[30, 30], [160, 22], [120, 48], [58, 66], [178, 74], [18, 92]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={i % 2 ? 1.4 : 2.2} fill="#fff" opacity=".9" />)}
      <circle cx="162" cy="42" r="15" fill="#ffe8a3" /><circle cx="156" cy="38" r="3.4" fill="#e8c96a" /><circle cx="167" cy="48" r="2.4" fill="#e8c96a" />
      <path d="M0 228 q30 -22 62 -8 t70 -4 t68 4 V240 H0z" fill="#2f9e44" /><ellipse cx="42" cy="160" rx="24" ry="8" fill="#fff" opacity=".55" /><ellipse cx="160" cy="134" rx="28" ry="8" fill="#fff" opacity=".45" />
      <g class="ru-ship" style={{ transform: `translate(100px, ${y}px)` }}>
        <path class="ru-flame" d={`M-13 34 Q0 ${66 + props.p * 40} 13 34z`} fill="url(#ru-fire)" />
        <path d="M-14 12 l-14 24 l15 -4z M14 12 l14 24 l-15 -4z" fill="#f03e3e" />
        <path d="M0 -42 q19 22 15 76 h-30 q-4 -54 15 -76z" fill="#f8f9fa" /><path d="M0 -42 q11 12 14 32 h-28 q3 -20 14 -32z" fill="#f03e3e" />
        <circle r="8" cy="4" fill="#4dabf7" stroke="#adb5bd" stroke-width="3" />
      </g>
    </svg>
  );
}
function Bottle(props: { p: number; fever: boolean; gone: boolean }) {
  const h = 12 + 96 * Math.min(1, props.p);
  return (
    <svg class={`ru-art bottle${props.fever ? ' fever' : ''}${props.gone ? ' gone' : ''}`} viewBox="0 0 200 240" role="img" aria-label={`거품 ${Math.round(props.p * 100)}%`}>
      <defs><clipPath id="ru-b"><path d="M84 46 h32 v26 q26 16 26 48 v88 q0 18 -18 18 h-48 q-18 0 -18 -18 v-88 q0 -32 26 -48z" /></clipPath></defs>
      <g class="ru-spray">{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={100 + (i - 4) * 13} cy={22 - ((i * 7) % 22)} r={4 + (i % 3) * 2.5} fill="#fff" opacity=".9" />)}</g>
      <g class="ru-body">
        <g clip-path="url(#ru-b)"><rect x="50" y="40" width="100" height="190" fill="#1c6e58" /><rect x="50" y="96" width="100" height="134" fill="#ff922b" />
          <rect x="50" y={118 - h * 0.7} width="100" height={h} fill="#fff4e6" /><circle cx="78" cy={150 - props.p * 30} r="5" fill="#fff" opacity=".7" /><circle cx="116" cy={184 - props.p * 60} r="7" fill="#fff" opacity=".6" /><circle cx="96" cy={208 - props.p * 80} r="4" fill="#fff" opacity=".7" />
          <rect x="62" y="60" width="9" height="150" rx="4" fill="#fff" opacity=".28" /></g>
        <rect x="58" y="142" width="84" height="46" rx="8" fill="#f8f9fa" /><text x="100" y="172" text-anchor="middle" font-size="24" font-weight="900" fill="#e8590c">톡톡!</text>
        <g class="ru-cork"><rect x="86" y="26" width="28" height="22" rx="5" fill="#c98f6b" /><rect x="82" y="22" width="36" height="9" rx="4" fill="#a86f4c" /></g>
      </g>
    </svg>
  );
}

export function Rush(p: GameProps & { kind: 'mash' | 'shake' }) {
  const mash = p.kind === 'mash';
  const lv = p.st.s.level;
  const taps = useRef<{ t: number; side: 0 | 1 }[]>([]);
  const samples = useRef<{ t: number; a: number }[]>([]);
  const [n, setN] = useState(0);
  const [side, setSide] = useState<0 | 1>(0);
  const [sensor, setSensor] = useState<'wait' | 'on' | 'off'>(mash ? 'off' : shakeSensor);
  const two = mash && (lv === 'hard' || p.st.tw === 'swap'); const hot = p.st.tw === 'fever'; // 돌발 규칙 「끝까지 피버」
  const fx = useFx();
  const art = useRef<HTMLDivElement>(null);
  const lastN = useRef(0);
  const calc = () => {
    const late = RUSH_MS - FEVER_MS;
    if (!mash && sensor === 'on') { const all = countShakes(samples.current); return hot ? all * 2 : withFever(all, all - countShakes(samples.current.filter((x) => x.t < late)), lv); }
    const list = two ? alternate(taps.current) : taps.current.map((x) => x.t);
    const all = countTaps(list); const v = hot ? all * 2 : withFever(all, all - countTaps(list.filter((x) => x < late)), lv);
    return mash ? v : Math.floor(v / 2);
  };
  const c = useCourse(p, () => { const v = calc(); setN(v); if (mash) S.liftoff(); else S.cork(); fx.ok(art.current, 12); fx.say(art.current, `${v}!`, '#ffe066', 54); buzz([40, 30, 80]); return v; });
  useTick(120, !c.done);
  const t = c.t();
  const run = c.running();
  const fever = run && (hot || (hasFever(lv) && t >= RUSH_MS - FEVER_MS));
  useEffect(() => { if (fever) { S.fever(); fx.say(art.current, '피버! ×2', '#ff922b', 46); buzz(60); } }, [fever]);
  const bump = () => {
    const v = calc(); if (v === lastN.current) return;
    lastN.current = v; setN(v); if (mash) S.pump(v); else S.slosh();
    if (v % 25 === 0) fx.say(art.current, `${v}!`, '#ffe066', 36);
  };
  useEffect(() => {
    if (mash || sensor !== 'on') return;
    const on = (e: DeviceMotionEvent) => {
      if (!c.running()) return;
      const acc = e.acceleration;
      let a: number;
      if (acc && acc.x !== null) a = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      else { const g = e.accelerationIncludingGravity; a = Math.abs(Math.hypot(g?.x ?? 0, g?.y ?? 0, g?.z ?? 0) - 9.8); }
      samples.current.push({ t: c.t(), a });
      bump();
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, [sensor]);
  const tap = (s: 0 | 1) => (e: Event) => {
    e.preventDefault();
    if (!c.running()) return;
    taps.current.push({ t: c.t(), side: s });
    if (two) setSide(s === 0 ? 1 : 0);
    bump();
  };
  if (!mash && sensor === 'wait' && !c.done) return <SensorButton onDone={setSensor} />;
  const Art = mash ? Rocket : Bottle;
  const shown = p.st.res[p.me] ?? n;
  return (
    <div class={`mini-box full ru${fever ? ' fever' : ''}`}>
      <Hud c={c} total={RUSH_MS}>{mash ? '🚀' : '🍾'} {shown}{fever ? <small> ×2 피버!</small> : null}</Hud>
      <div class="ru-stage" ref={art}><Art p={shown / (mash ? (lv === 'easy' ? 80 : 105) : lv === 'easy' ? 35 : 45) / (hot ? 1.8 : 1)} fever={fever} gone={c.done} /></div>
      {sensor === 'off' || mash ? (
        <div class={`ru-keys${two ? ' two' : ''}`}>
          {(two ? [0, 1] as const : [0] as const).map((s) => (
            <button key={s} class={`btn primary huge mini-tap${two && side === s ? ' next' : ''}`} onPointerDown={tap(s)} disabled={!run}>
              {mash ? (two ? (s === 0 ? '👈 왼쪽' : '오른쪽 👉') : '👆 연타!') : '📳 센서가 없어서 눌러요 (2번 = 1회)'}
            </button>
          ))}
        </div>
      ) : <div class="mini-shake">{run ? '📳 흔들어요!' : '📳'}</div>}
      {fx.layer}
    </div>
  );
}
