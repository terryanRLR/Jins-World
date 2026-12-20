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
  const setParts = (patch: Partial<NameParts>) => setP({ ...p, parts: { ...p.parts, ...patch } });
  const name = composeName(p.parts, p.avatar.face);
  const got = useProgress().progress.got;
  const deco = normalizeDeco(p.deco, got);
  const setDeco = (patch: Partial<typeof deco>) => { play('tap'); setP({ ...p, deco: { ...deco, ...patch } }); };

  return (
    <div class="screen profile">
      <h2>{props.quick ? '누구세요?' : '내 프로필'}</h2>

      <div class="preview">
        <Avatar avatar={p.avatar} size={84} ring={p.color} />
        <div class="preview-name" style={{ color: p.color }}>
          {name.auto ? `${name.text}1` : name.text}
        </div>
        <div class="hint">
          {name.auto ? '세 칸을 다 비우면 동물 이름에 숫자가 붙어요' : `${charCount(name.text)} / ${NAME_MAX}글자`}
        </div>
      </div>

      <PartField label="호칭" value={p.parts.title} options={TITLES} placeholder="직접 쓰기 (비워도 돼요)"
        onChange={(v) => setParts({ title: v })} max={NAME_MAX} />

      {!more && (
        <button class="link" onClick={() => setMore(true)}>
          꾸밈말 · 이모지 · 아바타 꾸미기 ▾
        </button>
      )}

      {more && (
        <>
          <PartField label="꾸밈말" value={p.parts.mod} options={MODIFIERS} placeholder="직접 쓰기 (비워도 돼요)"
            onChange={(v) => setParts({ mod: v })} max={NAME_MAX} />
          <PartField label="이모지" value={p.parts.emoji} options={NAME_EMOJIS} placeholder="하나 (비워도 돼요)"
            onChange={(v) => setParts({ emoji: v })} max={2} />
          <button class="btn small" onClick={() => { play('tap'); setParts(suggestParts()); }}>
            🎲 꾸밈말 · 이모지 추천
          </button>

          <h3>얼굴</h3>
          <div class="grid faces">
            {FACES.map((f) => (
              <button key={f.emoji} class={`cell${p.avatar.face === f.emoji ? ' on' : ''}`}
                onClick={() => setP({ ...p, avatar: { ...p.avatar, face: f.emoji } })} aria-label={f.name}>
                {f.emoji}
              </button>
            ))}
          </div>
          <h3>배경색</h3>
          <div class="grid swatches">
            {BGS.map((c) => (
              <button key={c} class={`swatch${p.avatar.bg === c ? ' on' : ''}`} style={{ background: c }}
                onClick={() => setP({ ...p, avatar: { ...p.avatar, bg: c } })} aria-label={`배경 ${c}`} />
            ))}
          </div>
          <h3>소품</h3>
          <div class="grid faces">
            {ACCS.map((a) => (
              <button key={a || 'none'} class={`cell${p.avatar.acc === a ? ' on' : ''}`}
                onClick={() => setP({ ...p, avatar: { ...p.avatar, acc: a } })} aria-label={a || '없음'}>
                {a || '✕'}
              </button>
            ))}
          </div>
          <h3>내 색</h3>
          <div class="grid swatches">
            {COLORS.map((c) => (
              <button key={c} class={`swatch${p.color === c ? ' on' : ''}`} style={{ background: c }}
                onClick={() => setP({ ...p, color: c })} aria-label={`내 색 ${c}`} />
            ))}
          </div>

          <h3>말풍선 꾸미기</h3>
          <div class="deco-preview">
            <Bubble msg={{ seat: '', uid: '', text: '한 판 더!' }} deco={deco} color={p.color} />
          </div>
          <DecoGrid label="모양" items={BUBBLES} value={deco.bubble} got={got} onPick={(id) => setDeco({ bubble: id })} />
          <div class="part-label">글자색</div>
          <div class="grid swatches">
            {TEXT_COLORS.map((c) => (
              <button key={c.id} class={`swatch text-swatch${deco.text === c.id ? ' on' : ''}`}
                style={{ color: textColorOf({ ...deco, text: c.id }, p.color).dark }}
                onClick={() => setDeco({ text: c.id })} aria-label={`글자색 ${c.name}`}>가</button>
            ))}
          </div>
          <DecoGrid label="입장 효과" items={ENTRANCES} value={deco.entrance} got={got} onPick={(id) => setDeco({ entrance: id })} />
        </>
      )}

      <div class="actions sticky">
        {props.onCancel && <button class="btn ghost" onClick={props.onCancel}>취소</button>}
        <button class="btn primary big" onClick={() => props.onSubmit({ ...p, deco: normalizeDeco(p.deco, got) })}>{props.submitLabel}</button>
      </div>
    </div>
  );
}
