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

  const stopConn = onValue(ref(db, '.info/connected'), (s) => {
    if (s.val() !== true || !alive) return;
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
    document.removeEventListener('visibilitychange', onVis);
  };
}
