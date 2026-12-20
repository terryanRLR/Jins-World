import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInAnonymously, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { firebaseConfig } from './firebase-config';

/** 개발용: `npm run dev:emu` (vite --mode emulator) 나 주소에 ?emu 가 있으면 에뮬레이터를 쓴다. */
export const USE_EMULATOR =
  import.meta.env.MODE === 'emulator' || new URLSearchParams(location.search).has('emu');

const EMU_PROJECT = 'demo-jins-world';

export function isConfigured(): boolean {
  return USE_EMULATOR || firebaseConfig.apiKey.length > 0;
}

let app: FirebaseApp | null = null;
let db: Database | null = null;
let auth: Auth | null = null;

function init() {
  if (app) return;
  if (USE_EMULATOR) {
    app = initializeApp({
      apiKey: 'demo-key',
      projectId: EMU_PROJECT,
      databaseURL: `http://127.0.0.1:9000?ns=${EMU_PROJECT}-default-rtdb`,
    });
    auth = getAuth(app);
    db = getDatabase(app);
    const host = location.hostname || '127.0.0.1';
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, host, 9000);
  } else {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getDatabase(app);
  }
}

export function getDb(): Database {
  init();
  return db!;
}

let uidPromise: Promise<string> | null = null;

/** 익명 로그인. 같은 브라우저면 같은 uid 를 돌려준다 (설계안 2-5의 2번). */
export function signIn(): Promise<string> {
  init();
  if (!uidPromise) {
    uidPromise = new Promise((resolve, reject) => {
      const stop = onAuthStateChanged(auth!, (user) => {
        if (user) {
          stop();
          resolve(user.uid);
        }
      });
      // 저장된 로그인이 있으면 위에서 바로 풀린다. 없으면 새로 만든다.
      setTimeout(() => {
        if (!auth!.currentUser) signInAnonymously(auth!).catch(reject);
      }, 300);
    });
  }
  return uidPromise;
}
