// 서비스 워커 만들기 (설계안 2-1: 한 번 열면 인터넷 없이도 폰 하나 모드가 된다)
// 빌드가 끝나면 나온 파일 목록으로 sw.js 를 만든다. 파일 이름에 해시가 붙어서, 버전이 바뀌면 캐시 이름도 바뀐다.
// 따로 플러그인을 깔지 않으려고 직접 만들었다 (vite-plugin-pwa 대신).
import type { Plugin } from 'vite';

export function swSource(version: string, files: string[]): string {
  const list = JSON.stringify(['./', ...files.map((f) => `./${f}`)]);
  return `// 자동으로 만든 파일 (src/pwa/swPlugin.ts). 고치지 마세요.
const CACHE = 'jw-${version}';
const FILES = ${list};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('jw-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase 같은 바깥 주소는 건드리지 않는다
  if (url.origin !== self.location.origin) return;
  // 화면(index.html)은 인터넷 먼저 → 안 되면 저장해 둔 것. 나머지(해시 붙은 파일 · 그림)는 저장해 둔 것 먼저
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; })
      .catch(() => caches.match('./', { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
`;
}

export function serviceWorker(version: string, publicFiles: string[] = []): Plugin {
  return {
    name: 'jins-world-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      // public/ 의 그림 · 매니페스트도 같이 (카톡 미리보기 그림 og.png 는 빼도 되지만 작아서 둔다)
      const files = [...Object.keys(bundle), ...publicFiles].filter((f) => !f.endsWith('.map') && f !== 'sw.js');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(version, files) });
    },
  };
}
