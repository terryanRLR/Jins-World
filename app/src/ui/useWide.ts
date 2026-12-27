import { useEffect, useState } from 'preact/hooks';
import { LAYOUT_EVENT } from './layout';

function useMark(name: 'wide' | 'phone'): boolean {
  const read = () => document.documentElement.classList.contains(name);
  const [on, setOn] = useState(read);
  useEffect(() => {
    const f = () => setOn(read());
    f();
    window.addEventListener(LAYOUT_EVENT, f);
    return () => window.removeEventListener(LAYOUT_EVENT, f);
  }, []);
  return on;
}

/** 지금 가로 화면인지 (화면을 돌리거나 설정을 바꾸면 다시 그린다) */
export const useWide = (): boolean => useMark('wide');
/** 손에 쥐는 폰인지 (세우든 눕히든) */
export const usePhone = (): boolean => useMark('phone');
