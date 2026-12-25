import { useState } from 'preact/hooks';
import type { LastRoom, Profile } from '../profile/store';
import { composeName } from '../profile/name';
import { Avatar } from './Avatar';
import { propUri } from './faces';
import { Medal } from './GameIcon';
import { LayoutPicker } from './LayoutPicker';
import { play, unlockAudio } from '../sound/sfx';
import { ACHIEVEMENTS, achById, titleText } from '../engine/achievements';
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
  const my = useProgress().progress; const title = titleText(my.title);
  const canResume = props.last && Date.now() - props.last.at < 86_400_000;

  const tap = (f: () => void) => () => { unlockAudio(); play('tap'); f(); };

  return (
    <div class="screen home">
      <div class="hm-top">
        <div class="logo">
          <img class="logo-dice" src={propUri('die')} alt="" draggable={false} />
          <h1>Jin's world</h1>
          <p class="tagline">우리 가족 게임방</p>
        </div>
        <button class="hm-me" style={{ '--c': props.profile.color }} onClick={props.onEditProfile}>
          <Avatar avatar={props.profile.avatar} size={68} ring={props.profile.color} />
          <span class="hm-me-text">
            <b>{name}</b>
            <small>{title || '눌러서 내 모습을 꾸며요'}</small>
          </span>
          <span class="lb-change">✏️ 꾸미기</span>
        </button>
      </div>

      <div class="hm-main">
        {!props.online && (
          <div class="notice">
            온라인 준비 중이에요. Firebase 설정을 넣으면 방을 만들 수 있어요. (README 참고)
          </div>
        )}
        {props.online && (
          <>
            {canResume && (
              <button class="btn primary huge" disabled={props.busy} onClick={tap(props.onResume)}>
                ↩ 이어 하기 (방 {props.last!.code})
              </button>
            )}
            <button class={`btn huge ${canResume ? '' : 'primary'}`} disabled={props.busy} onClick={tap(props.onCreate)}>
              ＋ 방 만들기
            </button>
            <form class="join" onSubmit={(e) => { e.preventDefault(); unlockAudio(); if (code.length === 4) props.onJoin(code); }}>
              <input
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                placeholder="방 번호"
                value={code}
                onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4))}
                aria-label="방 번호"
              />
              <button class={`btn${code.length === 4 ? ' primary' : ''}`} disabled={code.length !== 4 || props.busy}>들어가기</button>
            </form>
          </>
        )}
        <div class="hm-tiles">
          <button class="game-tile" onClick={tap(props.onLocal)}>
            <img class="hm-art" src={propUri('phone')} alt="" draggable={false} /><b>폰 하나로 하기</b><small>인터넷 없이</small>
          </button>
          <button class="game-tile" onClick={tap(props.onAch)}>
            <Medal a={achById(my.title) ?? ACHIEVEMENTS.find((a) => a.id === 'champ')!} got /><b>내 칭호</b><small>{title || '업적 모으기'}</small>
          </button>
        </div>
        <section class="panel home-layout"><LayoutPicker /></section>
      </div>
    </div>
  );
}
