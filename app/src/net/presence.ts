// 접속 표시와 화면 뒤로 보내기 (설계안 2-5의 1번).
// - 연결되면 online: true, 끊기면 서버가 online: false 를 적는다 (onDisconnect)
// - 화면을 뒤로 보내면 awayAt 을 적고, 돌아오면 지운다. 10초 넘으면 다른 폰에 💤 로 보인다.
import {
  goOnline, onDisconnect, onValue, ref, serverTimestamp, update,
} from 'firebase/database';
import { getDb } from './firebase';
import { serverNow } from './time';
import { loadLast, saveLast } from '../profile/store';

export function startPresence(code: string, uid: string, seat: string): () => void {
  const db = getDb();
  const pRef = ref(db, `rooms/${code}/presence/${uid}`);
  let alive = true;
  let linked = false;

  const stopConn = onValue(ref(db, '.info/connected'), (s) => {
    linked = s.val() === true;
    if (!linked || !alive) return;
    onDisconnect(pRef)
      .update({ online: false, at: serverTimestamp() })
      .then(() =>
        update(pRef, {
          online: true,
          at: serverTimestamp(),
          seat,
          awayAt: document.visibilityState === 'hidden' ? serverTimestamp() : null,
        }),
      )
      .catch(() => {});
  });

  // 새로고침하거나 인터넷이 바뀌면, 끊긴 옛 연결이 뒤늦게 「나갔음」을 적을 때가 있다. 멀쩡히 있는 사람이 방장을 잃지 않게 바로 고친다
  const stopMine = onValue(pRef, (s) => {
    if (alive && linked && (s.val() as { online?: boolean } | null)?.online === false) update(pRef, { online: true, at: serverTimestamp() }).catch(() => {});
  });

  const onVis = () => {
    if (!alive) return;
    if (document.visibilityState === 'hidden') {
      const last = loadLast();
      if (last?.code === code) saveLast({ ...last, hiddenAt: serverNow() });
      update(pRef, { awayAt: serverTimestamp() }).catch(() => {});
    } else {
      goOnline(db);
      update(pRef, { awayAt: null, online: true }).catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return () => {
    alive = false;
    stopConn();
    stopMine();
    // 앱은 켜 둔 채 방만 떠났거나 자리가 다른 폰으로 갔다: 여기 있는 것처럼 남으면 방장 · 심판을 아무도 못 넘겨받는다
    update(pRef, { online: false, at: serverTimestamp() }).catch(() => {});
    document.removeEventListener('visibilitychange', onVis);
  };
}
