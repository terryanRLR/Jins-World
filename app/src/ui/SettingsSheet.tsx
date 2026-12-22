// 방 안 설정: 아래에서 올라오는 큰 판. 스위치와 단추를 크게
import type { Settings } from '../profile/store';
import { APP_VERSION } from '../version';
import { LayoutPicker } from './LayoutPicker';
import { LobbySheet } from './LobbyParts';
import { play } from '../sound/sfx';

export function SettingsSheet(props: {
  settings: Settings;
  noThrow: boolean;
  isRef: boolean;
  onSettings: (s: Settings) => void;
  onNoThrow: (v: boolean) => void;
  /** 없으면 단추를 안 보여 준다 (방 화면에 이미 있을 때) */
  onShare?: () => void;
  onRecord?: () => void;
  onProfile: () => void;
  onClose: () => void;
}) {
  const s = props.settings;
  const row = (label: string, small: string, on: boolean, set: (v: boolean) => void) => (
    <label class="row switch"><span>{label}<small>{small}</small></span>
      <input type="checkbox" checked={on} onChange={(e) => set((e.target as HTMLInputElement).checked)} />
    </label>
  );
  function pick<K extends 'volume' | 'fx'>(key: K, label: string, small: string, now: string, list: [string, string][]) {
    return (
      <div class="row layout-row">
        <span class="setting-label"><b>{label}</b><small>{small}</small></span>
        <div class="chips seg">
          {list.map(([v, t]) => (
            <button key={v} class={`chip${now === v ? ' on' : ''}`} aria-pressed={now === v}
              onClick={() => { props.onSettings({ ...s, [key]: v }); if (key === 'volume') play('ding'); else play('tap'); }}>{t}</button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <LobbySheet title="⚙ 설정" onClose={props.onClose}>
      <div class="set-body">
        <div class="set-rows">
          {row('효과음', '카드 · 주사위 · 알림 소리', s.sound, (v) => props.onSettings({ ...s, sound: v }))}
          {s.sound && pick('volume', '소리 크기', '누르면 소리로 들려줘요', s.volume ?? 'high', [['low', '작게'], ['mid', '보통'], ['high', '크게']])}
          {pick('fx', '연출', '가볍게: 날아다니는 그림 없이 글자만', s.fx ?? 'full', [['full', '화려하게'], ['light', '가볍게']])}
          {row('진동', '안드로이드 폰에서만 돼요', s.vibrate, (v) => props.onSettings({ ...s, vibrate: v }))}
          {row('나한테 던지기 금지', '아무도 나에게 못 던져요', props.noThrow, props.onNoThrow)}
          <LayoutPicker onChange={(l) => props.onSettings({ ...s, layout: l })} />
        </div>
        <div class="set-acts">
          {props.onShare && <button class="btn" onClick={props.onShare}>📣 카톡으로 부르기</button>}
          {props.onRecord && <button class="btn" onClick={props.onRecord}>📊 오늘의 기록</button>}
          <button class="btn" onClick={props.onProfile}>✏️ 내 프로필 바꾸기</button>
          <p class="hint">버전 {APP_VERSION} · {props.isRef ? '이 폰이 지금 심판을 보고 있어요' : '심판은 다른 폰이 보고 있어요'}</p>
        </div>
      </div>
    </LobbySheet>
  );
}
