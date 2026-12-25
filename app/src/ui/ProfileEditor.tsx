// 내 프로필: 위는 내 캐릭터가 서 있는 무대, 아래는 고르는 칸 (설계안 4-1 이름 · 4-2 얼굴 · 4-3 내 색 · 5-2 말풍선과 등장).
// 무엇을 고르든 무대에서 바로 보인다: 얼굴은 통통, 말풍선은 진짜 모양으로, 등장 효과는 그 자리에서 한 번.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACCS, BGS, COLORS, FACES, MODIFIERS, NAME_EMOJIS, TITLES } from '../data/names';
import { composeName, suggestParts, NAME_MAX, charCount, clampChars, type NameParts } from '../profile/name';
import { randomProfile, type Profile } from '../profile/store';
import { Avatar, Face } from './Avatar';
import { play } from '../sound/sfx';
import { BUBBLES, ENTRANCES, TEXT_COLORS, isOpen, normalizeDeco, textColorOf, unlockText, type Deco, type DecoItem } from '../profile/deco';
import { useProgress } from '../profile/myProgress';
import { Bubble } from './Social';
import { ENTRANCE_MS, EntranceScene } from './Entrance';
import { achById } from '../engine/achievements';
import { accUri, propUri } from './faces';

const SAY: Record<string, string> = { basic: '한 판 더!', cloud: '두둥실~', heart: '사랑해!', bolt: '내가 이긴다!', star: '반짝반짝', hanji: '에헴, 한 수 두게', neon: '오늘 밤 주인공', hand: '편지 왔어요' };

/** 이름 한 칸: 고르는 단추가 먼저, 직접 쓰기는 누르면 나온다 */
function PartField(props: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  max: number;
  kind?: 'title' | 'emoji';
}) {
  const { label, value, options, onChange, max } = props;
  const own = value !== '' && !options.includes(value);
  const [write, setWrite] = useState(own);
  const input = useRef<HTMLInputElement>(null);
  return (
    <section class="pf-sec">
      <h3>{label}{value && <button class="pf-clear" onClick={() => { play('tap'); onChange(''); setWrite(false); }} aria-label={`${label} 비우기`}>비우기</button>}</h3>
      <div class={`pf-picks ${props.kind ?? ''}`}>
        {options.map((o) => (
          <button key={o} class={`pf-pick${o === value ? ' on' : ''}`} aria-pressed={o === value}
            onClick={() => { play('tap'); setWrite(false); onChange(o === value ? '' : o); }}>{o}</button>
        ))}
        {!write && <button class="pf-pick write" onClick={() => { play('tap'); setWrite(true); setTimeout(() => input.current?.focus(), 30); }}>✏️ 직접</button>}
      </div>
      {write && (
        <input ref={input} class="part-input" value={own ? value : ''} placeholder={`${label} 직접 쓰기`} maxLength={max * 2}
          onInput={(e) => onChange(clampChars((e.target as HTMLInputElement).value, max))} aria-label={label} />
      )}
    </section>
  );
}

type Tab = 'name' | 'face' | 'color' | 'deco' | 'show';
const TABS: { id: Tab; text: string }[] = [
  { id: 'name', text: '이름' }, { id: 'face', text: '얼굴' }, { id: 'color', text: '색' }, { id: 'deco', text: '말풍선' }, { id: 'show', text: '등장' },
];

/** 등장 효과 칸의 작은 그림 */
function ShowArt(props: { id: string }) {
  if (props.id === 'none') return <span class="sa-none" />;
  if (props.id === 'royal') return <img src={accUri('👑')} alt="" class="sa-crown" />;
  if (props.id === 'fireworks') return <span class="sa-fire">{['#ff5a6e', '#ffcf3f', '#5fd8ff', '#8ce99a', '#c78bff', '#ff9ae0', '#ffcf3f', '#5fd8ff'].map((c, i) => <i key={i} style={{ '--r': `${i * 45}deg`, background: c }} />)}</span>;
  if (props.id === 'door') return <span class="sa-door"><img src={propUri('frame')} alt="" /><img src={propUri('leaf')} alt="" class="l" /></span>;
  return <img src={propUri(({ zzan: 'burst', parachute: 'chute' } as Record<string, string>)[props.id] ?? props.id)} alt="" />;
}

export function ProfileEditor(props: {
  initial: Profile;
  /** 링크로 바로 들어올 때: 부르는 이름과 얼굴만 크게, 나머지는 접어 둔다. 처음 온 사람도 이렇게 시작한다 */
  quick?: boolean;
  submitLabel: string;
  onSubmit: (p: Profile) => void;
  onCancel?: () => void;
}) {
  const [p, setP] = useState<Profile>(props.initial);
  const first = !props.onCancel;
  const [more, setMore] = useState(!props.quick && !first);
  const [tab, setTab] = useState<Tab>('name');
  /** 바뀔 때마다 캐릭터가 통통 뛴다 */
  const [hop, setHop] = useState(0);
  /** 무대에서 트는 등장 장면 */
  const [show, setShow] = useState<{ n: number; kind: string } | null>(null);
  useEffect(() => { if (!show) return; const t = setTimeout(() => setShow(null), ENTRANCE_MS); return () => clearTimeout(t); }, [show]);
  const change = (next: Profile) => { setP(next); setHop((n) => n + 1); };
  const setParts = (patch: Partial<NameParts>) => setP({ ...p, parts: { ...p.parts, ...patch } });
  const name = composeName(p.parts, p.avatar.face);
  const shown = name.auto ? `${name.text}1` : name.text;
  const got = useProgress().progress.got;
  const deco = normalizeDeco(p.deco, got);
  const setDeco = (patch: Partial<Deco>) => setP({ ...p, deco: { ...deco, ...patch } });
  const perform = (kind: string) => { if (kind === 'none') { setShow(null); return; } setShow((s) => ({ n: (s?.n ?? 0) + 1, kind })); play('join'); };
  const surprise = () => { play('dice'); const r = randomProfile(); change({ ...p, avatar: { ...r.avatar, acc: ACCS[Math.floor(Math.random() * ACCS.length)] }, color: r.color }); };

  const titleField = <PartField label="뭐라고 부를까요?" kind="title" value={p.parts.title} options={TITLES} onChange={(v) => setParts({ title: v })} max={NAME_MAX} />;
  const faces = (
    <section class="pf-sec">
      <h3>{more ? '얼굴' : '내 캐릭터'}</h3>
      <div class={more ? 'pf-faces' : 'pf-faces strip'}>
        {FACES.map((f) => (
          <button key={f.emoji} class={`pf-face${p.avatar.face === f.emoji ? ' on' : ''}`} aria-label={f.name} aria-pressed={p.avatar.face === f.emoji}
            onClick={() => { play('tap'); change({ ...p, avatar: { ...p.avatar, face: f.emoji } }); }}><Face face={f.emoji} /></button>
        ))}
      </div>
    </section>
  );
  const locked = (it: DecoItem) => !isOpen(it, got);
  const lockNote = (it: DecoItem) => <small class="pf-lock" aria-label={unlockText(it)}>🔒 {it.unlock && 'ach' in it.unlock ? `${achById(it.unlock.ach)?.title} 칭호` : `칭호 ${it.unlock?.count}개`}</small>;

  // 스크롤은 가운데 고르는 칸(.pf-body)만 한다. 무대 · 갈래 단추 · 저장은 늘 보인다
  return (
    <div class={`screen profile pf${more ? '' : ' quick'}`}>
      <div class="pf-stage" style={{ '--c': p.color, '--bg': p.avatar.bg }}>
        <i class="pf-light" /><i class="pf-floor" />
        {!(more && tab === 'deco') && <h2>{first ? (props.quick ? '어서 와요! 누구예요?' : '반가워요! 누구예요?') : '내 모습'}</h2>}
        <button class="pf-dice" onClick={surprise} aria-label="아무 모습으로 바꾸기"><img src={propUri('die')} alt="" />아무거나</button>
        <div class={`pf-hero${show ? ' away' : ''}${more && tab === 'deco' ? ' talk' : ''}`}>
          {more && tab === 'deco' && <Bubble key={deco.bubble} msg={{ seat: '', uid: '', text: SAY[deco.bubble] ?? '한 판 더!' }} deco={deco} color={p.color} />}
          <span key={hop} class={hop ? 'pf-hop' : ''}><Avatar avatar={p.avatar} size={128} ring={p.color} /></span>
        </div>
        {show && <div class="pf-show" key={show.n}><EntranceScene kind={show.kind} avatar={p.avatar} color={p.color} name={shown} /></div>}
        <div class="pf-plate preview-name"><b>{shown}</b>{more && tab === 'name' && !name.auto && <small>{charCount(name.text)}/{NAME_MAX}</small>}</div>
      </div>

      {more && (
        <div class="pf-tabs">
          {TABS.map((t) => (
            <button key={t.id} class={`pf-tab${tab === t.id ? ' on' : ''}`} aria-pressed={tab === t.id}
              onClick={() => { play('tap'); setTab(t.id); setShow(null); }}>{t.text}</button>
          ))}
        </div>
      )}

      <div class="pf-body" key={more ? tab : 'quick'}>
        {!more && (
          <>
            {titleField}
            {faces}
            <button class="btn pf-more" onClick={() => { play('tap'); setMore(true); }}>🎨 더 꾸미기 <small>꾸밈말 · 소품 · 색 · 말풍선 · 등장</small></button>
          </>
        )}
        {more && tab === 'name' && (
          <>
            {titleField}
            <PartField label="앞에 붙는 꾸밈말" value={p.parts.mod} options={MODIFIERS} onChange={(v) => setParts({ mod: v })} max={NAME_MAX} />
            <PartField label="뒤에 붙는 이모지" kind="emoji" value={p.parts.emoji} options={NAME_EMOJIS} onChange={(v) => setParts({ emoji: v })} max={2} />
            <button class="btn" onClick={() => { play('dice'); setParts(suggestParts()); }}>🎲 꾸밈말 · 이모지 추천</button>
          </>
        )}
        {more && tab === 'face' && (
          <>
            {faces}
            <section class="pf-sec">
              <h3>소품</h3>
              <div class="pf-accs">
                {ACCS.map((a) => (
                  <button key={a || 'none'} class={`pf-acc${p.avatar.acc === a ? ' on' : ''}`} aria-label={a ? `소품 ${a}` : '소품 없음'} aria-pressed={p.avatar.acc === a}
                    onClick={() => { play('tap'); change({ ...p, avatar: { ...p.avatar, acc: a } }); }}><Avatar avatar={{ ...p.avatar, acc: a }} size={54} /></button>
                ))}
              </div>
            </section>
          </>
        )}
        {more && tab === 'color' && (
          <>
            <section class="pf-sec">
              <h3>내 색 <small>이름과 테두리</small></h3>
              <div class="pf-inks">
                {COLORS.map((c) => (
                  <button key={c} class={`pf-ink${p.color === c ? ' on' : ''}`} style={{ '--k': c }} aria-label={`내 색 ${c}`} aria-pressed={p.color === c}
                    onClick={() => { play('tap'); change({ ...p, color: c }); }} />
                ))}
              </div>
            </section>
            <section class="pf-sec">
              <h3>배경</h3>
              <div class="pf-accs">
                {BGS.map((bg) => (
                  <button key={bg} class={`pf-acc${p.avatar.bg === bg ? ' on' : ''}`} aria-label={`배경색 ${bg}`} aria-pressed={p.avatar.bg === bg}
                    onClick={() => { play('tap'); change({ ...p, avatar: { ...p.avatar, bg } }); }}><Avatar avatar={{ ...p.avatar, acc: '', bg }} size={54} /></button>
                ))}
              </div>
            </section>
          </>
        )}
        {more && tab === 'deco' && (
          <>
            <section class="pf-sec">
              <h3>말풍선 모양</h3>
              <div class="pf-bubbles">
                {BUBBLES.map((it) => (
                  <button key={it.id} class={`pf-bub${deco.bubble === it.id ? ' on' : ''}${locked(it) ? ' locked' : ''}`} aria-label={it.name} aria-pressed={deco.bubble === it.id}
                    disabled={locked(it)} onClick={() => { play('tap'); setDeco({ bubble: it.id }); }}>
                    <Bubble msg={{ seat: '', uid: '', text: it.name }} deco={{ ...deco, bubble: it.id }} color={p.color} />
                    {locked(it) && lockNote(it)}
                  </button>
                ))}
              </div>
            </section>
            <section class="pf-sec">
              <h3>글자색</h3>
              <div class="pf-inks">
                {TEXT_COLORS.map((c) => (
                  <button key={c.id} class={`pf-ink word${deco.text === c.id ? ' on' : ''}`} style={{ color: textColorOf({ ...deco, text: c.id }, p.color).dark }}
                    onClick={() => { play('tap'); setDeco({ text: c.id }); }} aria-label={`글자색 ${c.name}`} aria-pressed={deco.text === c.id}>가</button>
                ))}
              </div>
            </section>
          </>
        )}
        {more && tab === 'show' && (
          <section class="pf-sec">
            <h3>등장 효과 <small>내가 들어가면 가족들에게 보여요</small></h3>
            <div class="pf-shows">
              {ENTRANCES.map((it) => (
                <button key={it.id} class={`pf-scene${deco.entrance === it.id ? ' on' : ''}${locked(it) ? ' locked' : ''}`} aria-pressed={deco.entrance === it.id}
                  onClick={() => { if (!locked(it)) setDeco({ entrance: it.id }); if (it.id === 'none') play('tap'); perform(it.id); }}>
                  <ShowArt id={it.id} /><b>{it.name}</b>{locked(it) && lockNote(it)}
                </button>
              ))}
            </div>
            <p class="hint">잠긴 것도 눌러서 미리 볼 수 있어요</p>
          </section>
        )}
      </div>

      <div class="pf-act">
        {props.onCancel && <button class="btn big ghost" onClick={props.onCancel}>취소</button>}
        <button class="btn primary huge" onClick={() => props.onSubmit({ ...p, deco: normalizeDeco(p.deco, got) })}>{props.submitLabel}</button>
      </div>
    </div>
  );
}
