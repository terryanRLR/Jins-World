// 설정의 「화면」 고르기 (자동 · 세로 · 가로). 고르면 바로 바뀌고 폰에 기억한다.
import { useState } from 'preact/hooks';
import { loadSettings, saveSettings, type Layout } from '../profile/store';
import { LAYOUTS, LAYOUT_LABEL, applyLayout } from './layout';
import { play } from '../sound/sfx';

export function LayoutPicker(props: { onChange?: (l: Layout) => void }) {
  const [layout, setLayout] = useState<Layout>(loadSettings().layout ?? 'auto');
  return (
    <div class="row layout-row layout-pick">
      <span class="setting-label"><b>화면</b><small>가로: 컴퓨터 · 태블릿 · 폰을 눕혔을 때 두 칸으로</small></span>
      <div class="chips seg">
        {LAYOUTS.map((l) => (
          <button key={l} class={`chip${layout === l ? ' on' : ''}`} aria-pressed={layout === l}
            onClick={() => {
              play('tap');
              setLayout(l);
              saveSettings({ ...loadSettings(), layout: l });
              applyLayout(l);
              props.onChange?.(l);
            }}>{LAYOUT_LABEL[l]}</button>
        ))}
      </div>
    </div>
  );
}
