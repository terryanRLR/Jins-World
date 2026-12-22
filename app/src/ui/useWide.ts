import { useEffect, useState } from 'preact/hooks';
import { LAYOUT_EVENT } from './layout';

/** 지금 가로 화면인지 (화면을 돌리거나 설정을 바꾸면 다시 그린다) */
export function useWide(): boolean {
  const read = () => document.documentElement.classList.contains('wide');
  const [wide, setWide] = useState(read);
  useEffect(() => {
    const f = () => setWide(read());
    f();
    window.addEventListener(LAYOUT_EVENT, f);
    return () => window.removeEventListener(LAYOUT_EVENT, f);
  }, []);
  return wide;
}
