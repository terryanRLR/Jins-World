// 내 프로필: 이름 조합(설계안 4-1) · 아바타(4-2) · 내 색(4-3)
import { useState } from 'preact/hooks';
import { ACCS, BGS, COLORS, FACES, MODIFIERS, NAME_EMOJIS, TITLES } from '../data/names';
import { composeName, suggestParts, NAME_MAX, charCount, clampChars, type NameParts } from '../profile/name';
import type { Profile } from '../profile/store';
import { Avatar } from './Avatar';
import { play } from '../sound/sfx';
import { BUBBLES, ENTRANCES, TEXT_COLORS, isOpen, normalizeDeco, textColorOf, unlockText, type DecoItem } from '../profile/deco';
import { useProgress } from '../profile/myProgress';
import { Bubble } from './Social';

/** 말풍선 모양 · 입장 효과 고르기. 잠긴 것은 🔒 와 여는 법 */
function DecoGrid(props: { label: string; items: DecoItem[]; value: string; got: Record<string, number>; onPick: (id: string) => void }) {
  const [hint, setHint] = useState('');
  return (
    <div class="part">
      <div class="part-label">{props.label}</div>
      <div class="deco-grid">
        {props.items.map((it) => {
          const open = isOpen(it, props.got);
          return (
            <button key={it.id} class={`deco-cell${props.value === it.id ? ' on' : ''}${open ? '' : ' locked'}`}
              onClick={() => (open ? props.onPick(it.id) : setHint(unlockText(it)))} aria-label={it.name}>
              <span>{open ? it.icon : '🔒'}</span><small>{it.name}</small>
            </button>
          );
        })}
      </div>
      {hint && <p class="hint">{hint}</p>}
    </div>
  );
}

function PartField(props: {
  label: string;
  value: string;
  options: string[];
  placeholder: string;
  onChange: (v: string) => void;
  max: number;
}) {
  const { label, value, options, placeholder, onChange, max } = props;
  return (
    <div class="part">
      <div class="part-head">
        <span class="part-label">{label}</span>
        <input
          class="part-input"
          value={value}
          placeholder={placeholder}
          maxLength={max * 2}
          onInput={(e) => onChange(clampChars((e.target as HTMLInputElement).value, max))}
          aria-label={label}
        />
        {value && (
          <button class="chip ghost" onClick={() => onChange('')} aria-label={`${label} 비우기`}>
            비우기
          </button>
        )}
      </div>
      <div class="chips">
        {options.map((o) => (
          <button
            key={o}
            class={`chip${o === value ? ' on' : ''}`}
            onClick={() => { play('tap'); onChange(o === value ? '' : o); }}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

type Tab = 'name' | 'face' | 'color' | 'deco';
const TABS: { id: Tab; text: string }[] = [
  { id: 'name', text: '이름' }, { id: 'face', text: '얼굴' }, { id: 'color', text: '색' }, { id: 'deco', text: '말풍선' },
];

export function ProfileEditor(props: {
  initial: Profile;
  /** 링크로 바로 들어올 때: 호칭 버튼과 입장 버튼만 크게, 나머지는 접어 둔다 */
  quick?: boolean;
  submitLabel: string;
  onSubmit: (p: Profile) => void;
  onCancel?: () => void;
}) {
  const [p, setP] = useState<Profile>(props.initial);
  const [more, setMore] = useState(!props.quick);
  const [tab, setTab] = useState<Tab>('name');
  const setParts = (patch: Partial<NameParts>) => setP({ ...p, parts: { ...p.parts, ...patch } });
  const name = composeName(p.parts, p.avatar.face);
  const got = useProgress().progress.got;
  const deco = normalizeDeco(p.deco, got);
  const setDeco = (patch: Partial<typeof deco>) => { play('tap'); setP({ ...p, deco: { ...deco, ...patch } }); };

  const titleField = (
    <PartField label="호칭" value={p.parts.title} options={TITLES} placeholder="직접 쓰기 (비워도 돼요)"
      onChange={(v) => setParts({ title: v })} max={NAME_MAX} />
  );
  const faces = (label: string, list: { key: string; name: string; show: string }[], value: string, pick: (k: string) => void) => (
    <section class="pf-sec">
      <h3>{label}</h3>
      <div class="grid faces">
        {list.map((f) => (
          <button key={f.key || 'none'} class={`cell${value === f.key ? ' on' : ''}`}
            onClick={() => { play('tap'); pick(f.key); }} aria-label={f.name}>{f.show}</button>
        ))}
      </div>
    </section>
  );
  const swatches = (label: string, list: string[], value: string, pick: (c: string) => void) => (
    <section class="pf-sec">
      <h3>{label}</h3>
      <div class="grid swatches">
        {list.map((c) => (
          <button key={c} class={`swatch${value === c ? ' on' : ''}`} style={{ background: c }}
            onClick={() => { play('tap'); pick(c); }} aria-label={`${label} ${c}`} />
        ))}
      </div>
    </section>
  );

  // 스크롤은 가운데 고르는 칸(.pf-body)만 한다. 내 모습 · 갈래 단추 · 저장은 늘 보인다
  return (
    <div class={`screen profile pf${more ? '' : ' quick'}`}>
      <div class="pf-me">
        <Avatar avatar={p.avatar} size={84} ring={p.color} />
        <div class="pf-me-text">
          <h2>{props.quick ? '누구세요?' : '내 프로필'}</h2>
          <div class="preview-name" style={{ color: p.color }}>
            {name.auto ? `${name.text}1` : name.text}
          </div>
          <div class="hint">
            {name.auto ? '세 칸을 다 비우면 동물 이름에 숫자가 붙어요' : `${charCount(name.text)} / ${NAME_MAX}글자`}
          </div>
        </div>
      </div>

      {more && (
        <div class="pf-tabs">
          {TABS.map((t) => (
            <button key={t.id} class={`pf-tab${tab === t.id ? ' on' : ''}`} aria-pressed={tab === t.id}
              onClick={() => { play('tap'); setTab(t.id); }}>{t.text}</button>
          ))}
        </div>
      )}

      <div class="pf-body" key={more ? tab : 'quick'}>
        {!more && (
          <>
            {titleField}
            <button class="btn" onClick={() => { play('tap'); setMore(true); }}>🎨 꾸밈말 · 이모지 · 아바타 꾸미기</button>
          </>
        )}
        {more && tab === 'name' && (
          <>
            {titleField}
            <PartField label="꾸밈말" value={p.parts.mod} options={MODIFIERS} placeholder="직접 쓰기 (비워도 돼요)"
              onChange={(v) => setParts({ mod: v })} max={NAME_MAX} />
            <PartField label="이모지" value={p.parts.emoji} options={NAME_EMOJIS} placeholder="하나 (비워도 돼요)"
              onChange={(v) => setParts({ emoji: v })} max={2} />
            <button class="btn" onClick={() => { play('tap'); setParts(suggestParts()); }}>
              🎲 꾸밈말 · 이모지 추천
            </button>
          </>
        )}
        {more && tab === 'face' && (
          <>
            {faces('얼굴', FACES.map((f) => ({ key: f.emoji, name: f.name, show: f.emoji })), p.avatar.face,
              (face) => setP({ ...p, avatar: { ...p.avatar, face } }))}
            {faces('소품', ACCS.map((a) => ({ key: a, name: a || '없음', show: a || '✕' })), p.avatar.acc,
              (acc) => setP({ ...p, avatar: { ...p.avatar, acc } }))}
          </>
        )}
        {more && tab === 'color' && (
          <>
            {swatches('배경색', BGS, p.avatar.bg, (bg) => setP({ ...p, avatar: { ...p.avatar, bg } }))}
            {swatches('내 색', COLORS, p.color, (color) => setP({ ...p, color }))}
          </>
        )}
        {more && tab === 'deco' && (
          <>
            <div class="deco-preview">
              <Bubble msg={{ seat: '', uid: '', text: '한 판 더!' }} deco={deco} color={p.color} />
            </div>
            <DecoGrid label="말풍선 모양" items={BUBBLES} value={deco.bubble} got={got} onPick={(id) => setDeco({ bubble: id })} />
            <section class="pf-sec">
              <h3>글자색</h3>
              <div class="grid swatches">
                {TEXT_COLORS.map((c) => (
                  <button key={c.id} class={`swatch text-swatch${deco.text === c.id ? ' on' : ''}`}
                    style={{ color: textColorOf({ ...deco, text: c.id }, p.color).dark }}
                    onClick={() => setDeco({ text: c.id })} aria-label={`글자색 ${c.name}`}>가</button>
                ))}
              </div>
            </section>
            <DecoGrid label="입장 효과" items={ENTRANCES} value={deco.entrance} got={got} onPick={(id) => setDeco({ entrance: id })} />
          </>
        )}
      </div>

      <div class="pf-act">
        {props.onCancel && <button class="btn big ghost" onClick={props.onCancel}>취소</button>}
        <button class="btn primary huge" onClick={() => props.onSubmit({ ...p, deco: normalizeDeco(p.deco, got) })}>{props.submitLabel}</button>
      </div>
    </div>
  );
}
