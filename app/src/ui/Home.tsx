import { useState } from 'preact/hooks';
import type { LastRoom, Profile } from '../profile/store';
import { composeName } from '../profile/name';
import { Avatar } from './Avatar';
import { LayoutPicker } from './LayoutPicker';
import { play, unlockAudio } from '../sound/sfx';
import { titleText } from '../engine/achievements';
import { useProgress } from '../profile/myProgress';

export function Home(props: {
  profile: Profile;
  online: boolean;
  last: LastRoom | null;
  busy: boolean;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onResume: () => void;
  onEditProfile: () => void;
  onLocal: () => void;
  onAch: () => void;
}) {
  const [code, setCode] = useState('');
  const name = composeName(props.profile.parts, props.profile.avatar.face).text;
  const title = titleText(useProgress().progress.title);
  const canResume = props.last && Date.now() - props.last.at < 86_400_000;

  return (
    <div class="screen home">
      <div class="logo">
        <span class="logo-dice">🎲</span>
        <h1>Jin's world</h1>
        <p class="tagline">우리 가족 게임방</p>
      </div>

      <button class="me" onClick={props.onEditProfile}>
        <Avatar avatar={props.profile.avatar} size={44} ring={props.profile.color} />
        <span>{name}</span>
        <span class="edit">✏️</span>
      </button>

      {!props.online && (
        <div class="notice">
          온라인 준비 중이에요. Firebase 설정을 넣으면 방을 만들 수 있어요. (README 참고)
        </div>
      )}

      {props.online && (
        <div class="home-actions">
          {canResume && (
            <button class="btn primary big" disabled={props.busy}
              onClick={() => { unlockAudio(); play('tap'); props.onResume(); }}>
              ↩ 이어 하기 (방 {props.last!.code})
            </button>
          )}
          <button class={`btn big ${canResume ? '' : 'primary'}`} disabled={props.busy}
            onClick={() => { unlockAudio(); play('tap'); props.onCreate(); }}>
            ＋ 방 만들기
          </button>
          <form class="join" onSubmit={(e) => { e.preventDefault(); unlockAudio(); if (code.length === 4) props.onJoin(code); }}>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              placeholder="방 번호 4자리"
              value={code}
              onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4))}
              aria-label="방 번호"
            />
            <button class="btn" disabled={code.length !== 4 || props.busy}>들어가기</button>
          </form>
        </div>
      )}
      <div class="home-actions local-entry">
        <button class="btn big ghost" onClick={() => { unlockAudio(); play('tap'); props.onLocal(); }}>
          📱 폰 하나로 하기 (인터넷 없이)
        </button>
        <button class="btn big ghost" onClick={() => { unlockAudio(); play('tap'); props.onAch(); }}>
          🏅 내 칭호{title ? ` · ${title}` : ''}
        </button>
      </div>
      <section class="panel home-layout"><LayoutPicker /></section>
    </div>
  );
}
