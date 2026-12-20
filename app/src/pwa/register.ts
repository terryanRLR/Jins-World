// 서비스 워커 등록: 배포된 사이트(https)에서만. 개발 서버에서는 안 한다 (설계안 2-1, 2-7)
export function registerSw() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* 못 해도 온라인은 된다 */ });
  });
}
