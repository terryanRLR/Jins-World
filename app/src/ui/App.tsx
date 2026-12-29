// 화면 흐름 (설계안 3장): 첫 화면 → 프로필 → 방 만들기 / 참가 → (자리 되찾기) → 방
import { useEffect, useState } from 'preact/hooks';
import { isConfigured, signIn } from '../net/firebase';
import { serverNow } from '../net/time';
import * as R from '../net/room';
import { reclaimableSeats, isGone, RECLAIM_MS, type Presence } from '../net/takeover';
import { onValue, ref } from 'firebase/database';
import { getDb } from '../net/firebase';
import { displayNames } from '../profile/name';
import {
  inAppHintSeen, loadLast, loadProfile, markInAppHintSeen, randomProfile, saveLast, saveProfile, type Profile,
} from '../profile/store';
import { Home } from './Home';
import { Guard } from './Guard';
import { ProfileEditor } from './ProfileEditor';
import { Room } from './Room';
import { AchievementScreen } from './Achievements';
import { LocalApp } from './LocalApp';
import { Avatar } from './Avatar';
import { play, unlockAudio } from '../sound/sfx';

type After = { k: 'home' } | { k: 'join'; code: string } | { k: 'room'; code: string };

type View =
  | { k: 'boot' }
  | { k: 'home' }
  | { k: 'profile'; quick: boolean; after: After }
  | { k: 'busy'; text: string }
  | { k: 'reclaim'; code: string; gone: string[]; others: string[]; players: Record<string, R.Player>; presence: Record<string, Presence>; meta: R.Meta }
  | { k: 'waitClaim'; code: string; seat: string }
  | { k: 'room'; code: string; /** 프로필을 고치는 중: 방은 뒤에서 그대로 돈다 */ edit?: boolean }
  | { k: 'local' }
  | { k: 'ach' };

function codeFromUrl(): string | null {
  const q = new URLSearchParams(location.search);
  const c = q.get('방') ?? q.get('room');
  return c && /^\d{4}$/.test(c) ? c : null;
}

function setUrlCode(code: string | null) {
  const url = new URL(location.href);
  url.searchParams.delete('방');
  url.searchParams.delete('room');
  if (code) url.searchParams.set('방', code);
  history.replaceState(null, '', url.toString());
}

export function App() {
  const online = isConfigured();
  const [profile, setProfile] = useState<Profile | null>(loadProfile());
  const [uid, setUid] = useState<string | null>(null);
  const [view, setView] = useState<View>({ k: 'boot' });
  const [msg, setMsg] = useState<string | null>(null);
  const [inApp, setInApp] = useState(/KAKAOTALK/i.test(navigator.userAgent) && !inAppHintSeen());

  const say = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3000); };

  // 시작: 로그인 → 링크에 방 번호가 있으면 바로 들어간다 (버튼 없이, 설계안 2-5의 2번)
  useEffect(() => {
    if (!online) { setView(profile ? { k: 'home' } : { k: 'profile', quick: false, after: { k: 'home' } }); return; }
    // 인터넷이 없으면(비행기 모드) 로그인을 기다리지 않고 첫 화면으로: 폰 하나 모드는 인터넷 없이 된다 (설계안 2-6)
    let shown = false;
    const showHome = () => { if (!shown) { shown = true; setView(profile ? { k: 'home' } : { k: 'profile', quick: false, after: { k: 'home' } }); } };
    if (!navigator.onLine) showHome();
    const slow = setTimeout(showHome, 6000);
    signIn().then((u) => {
      clearTimeout(slow);
      setUid(u);
      // 이미 첫 화면을 보여 줬으면(인터넷이 늦게 붙음) 화면은 그대로 두고 로그인만 해 둔다. 링크로 왔으면 그 방으로
      if (shown && !codeFromUrl()) return;
      const code = codeFromUrl();
      if (!profile) setView({ k: 'profile', quick: !!code, after: code ? { k: 'join', code } : { k: 'home' } });
      else if (code) void enter(code, u, profile);
      else setView({ k: 'home' });
    }).catch(() => { clearTimeout(slow); say('로그인에 실패했어요. 인터넷을 확인해 주세요'); if (!shown) setView({ k: 'home' }); });
  }, []);

  async function enter(code: string, u = uid!, p = profile!, again = true): Promise<void> {
    setView({ k: 'busy', text: `방 ${code}에 들어가는 중…` });
    try {
      const meta = await R.getMeta(code);
      if (!meta) {
        if (loadLast()?.code === code) saveLast(null);
        setUrlCode(null);
        say('없는 방이에요. 방 번호를 확인해 주세요');
        setView({ k: 'home' });
        return;
      }
      setUrlCode(code);
      if (await R.getMySeat(code, u)) { setView({ k: 'room', code }); return; }
      const { players, presence } = await R.getPlayersAndPresence(code);
      const now = serverNow();
      const gone = reclaimableSeats(players, presence, now, u);
      const others = Object.entries(players)
        .filter(([, pl]) => !pl.isNpc && pl.uid !== u && !isGone(presence[pl.uid], now, RECLAIM_MS))
        .map(([s]) => s);
      if (gone.length > 0) { setView({ k: 'reclaim', code, gone, others, players, presence, meta }); return; }
      await joinNew(code, u, p, meta, players);
    } catch (e) {
      console.warn(e);
      // 여럿이 같은 순간에 들어오면 서버가 한 번 막을 때가 있다: 조금 뒤에 한 번만 더 해 본다
      if (again) { await new Promise((f) => setTimeout(f, 700)); return enter(code, u, p, false); }
      say('들어가지 못했어요. 잠시 뒤 다시 해 주세요');
      setView({ k: 'home' });
    }
  }

  async function joinNew(code: string, u: string, p: Profile, meta: R.Meta, players: Record<string, R.Player>) {
    const res = await R.joinNew(code, p, u, meta, players);
    if (res.role === 'spectator') say(res.full ? '자리가 꽉 차서 관전으로 들어왔어요' : '게임 중이라 관전으로 들어왔어요. 「자리에 앉기 요청」을 눌러 주세요');
    setView({ k: 'room', code });
  }

  // 「자리 넘겨주기」를 기다리는 중: 자리 주인이 바뀌면 들어간다
  useEffect(() => {
    if (view.k !== 'waitClaim' || !uid) return;
    const { code, seat } = view;
    return onValue(ref(getDb(), `rooms/${code}/players/${seat}/uid`), (s) => {
      if (s.val() === uid) void R.confirmMembership(code, seat, uid).then(() => setView({ k: 'room', code }));
    });
  }, [view, uid]);

  const leave = (m?: string) => {
    setUrlCode(null);
    if (m) say(m);
    setView({ k: 'home' });
  };

  const saveAndGo = async (p: Profile, after: After) => {
    unlockAudio();
    play('join');
    saveProfile(p);
    setProfile(p);
    if (after.k === 'join') return enter(after.code, uid!, p);
    if (after.k === 'room') {
      const seat = await R.getMySeat(after.code, uid!);
      if (seat) await R.updateProfileInRoom(after.code, seat, p);
      setView({ k: 'room', code: after.code });
      return;
    }
    setView({ k: 'home' });
  };

  let body;
  switch (view.k) {
    case 'boot':
    case 'busy':
      body = <div class="screen center"><div class="spinner" />{view.k === 'busy' ? view.text : '여는 중…'}</div>;
      break;
    case 'home':
      body = (
        <Home profile={profile ?? randomProfile()} online={online} last={loadLast()} busy={!uid}
          onCreate={async () => {
            setView({ k: 'busy', text: '방을 만드는 중…' });
            try { const code = await R.createRoom(profile!, uid!); setUrlCode(code); setView({ k: 'room', code }); }
            catch (e) { say(e instanceof Error ? e.message : '방을 만들지 못했어요'); setView({ k: 'home' }); }
          }}
          onJoin={(code) => enter(code)}
          onResume={() => enter(loadLast()!.code)}
          onEditProfile={() => setView({ k: 'profile', quick: false, after: { k: 'home' } })}
          onLocal={() => setView({ k: 'local' })}
          onAch={() => setView({ k: 'ach' })}
        />
      );
      break;
    case 'ach':
      body = <AchievementScreen online={online && !!uid && navigator.onLine} onBack={() => setView({ k: 'home' })} />;
      break;
    case 'local':
      body = <LocalApp profile={profile ?? randomProfile()} onExit={() => setView({ k: 'home' })} />;
      break;
    case 'profile':
      body = (
        <ProfileEditor initial={profile ?? randomProfile()} quick={view.quick}
          submitLabel={view.after.k === 'join' ? '입장하기' : '저장'}
          onSubmit={(p) => saveAndGo(p, view.after)}
          onCancel={profile ? () => setView({ k: 'home' }) : undefined}
        />
      );
      break;
    case 'reclaim': {
      const names = displayNames(Object.entries(view.players).map(([id, pl]) => ({ id, name: pl.name, auto: pl.auto, joinedAt: pl.joinedAt })));
      body = (
        <div class="screen reclaim">
          <h2>돌아온 사람인가요?</h2>
          <p class="hint">내 아바타를 누르면 그 자리로 돌아가요. 배틀칩 · 손패가 그대로예요.</p>
          <div class="table">
            {view.gone.map((seat) => (
              <button key={seat} class="seat pick" onClick={async () => {
                unlockAudio();
                try { await R.reclaimSeat(view.code, seat, uid!); play('join'); setView({ k: 'room', code: view.code }); }
                catch { say('그 자리는 지금 주인이 쓰고 있어요'); void enter(view.code); }
              }}>
                <Avatar avatar={view.players[seat].avatar} size={64} ring={view.players[seat].color} badge="💤" />
                <div class="seat-name">{names[seat]}</div>
              </button>
            ))}
          </div>
          {view.others.length > 0 && (
            <>
              <p class="hint">다른 폰에서 아직 쓰고 있는 자리 (누르면 그 폰에 「넘겨줄까요?」를 물어요)</p>
              <div class="table">
                {view.others.map((seat) => (
                  <button key={seat} class="seat pick small" onClick={async () => {
                    const p = profile!;
                    await R.requestClaim(view.code, seat, uid!, names[seat] ?? p.parts.title);
                    setView({ k: 'waitClaim', code: view.code, seat });
                  }}>
                    <Avatar avatar={view.players[seat].avatar} size={48} />
                    <div class="seat-name">{names[seat]}</div>
                  </button>
                ))}
              </div>
            </>
          )}
          <div class="actions">
            <button class="btn primary big" onClick={() => { unlockAudio(); void joinNew(view.code, uid!, profile!, view.meta, view.players); }}>
              처음 왔어요 (새로 들어가기)
            </button>
          </div>
        </div>
      );
      break;
    }
    case 'waitClaim':
      body = (
        <div class="screen center">
          <div class="spinner" />
          <p>그 폰에서 「넘겨주기」를 누르면 바로 들어가요</p>
          <button class="btn ghost" onClick={() => { void R.answerClaim(view.code, view.seat, uid!, false); void enter(view.code); }}>취소</button>
        </div>
      );
      break;
    case 'room':
      body = (
        <Room code={view.code} uid={uid!} profile={profile!} onLeave={leave}
          onEditProfile={() => setView({ k: 'room', code: view.code, edit: true })} />
      );
      break;
  }

  return (
    <>
      {inApp && (
        <div class="banner">
          카톡 안 브라우저예요. 크롬 · 사파리로 열거나 홈 화면에 추가하면 돌아오기 더 편해요.
          <button class="chip" onClick={() => { markInAppHintSeen(); setInApp(false); }}>알겠어</button>
        </div>
      )}
      <Guard name={view.k} on={view.k}>
        {body}
        {/* 방 화면을 없애면 이 폰이 보던 심판까지 멈춰서 모두의 게임이 선다 → 방 위에 덮는다 */}
        {view.k === 'room' && view.edit && profile && (
          <div class="over-room">
            <ProfileEditor initial={profile} submitLabel="저장" onSubmit={(p) => saveAndGo(p, { k: 'room', code: view.code })}
              onCancel={() => setView({ k: 'room', code: view.code })} />
          </div>
        )}
      </Guard>
      {msg && <div class="toast">{msg}</div>}
    </>
  );
}
