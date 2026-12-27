import { useEffect } from 'preact/hooks';

/** 자판이 올라오면 화면을 남은 높이에 맞춘다: 문제와 답 쓰는 칸(.kb-ask)이 자판 위에 다 보이게 (그림 맞히기 · 초성 퀴즈). 나머지는 styles.css 의 .typing */
export function useKeyboardRoom() {
  useEffect(() => {
    const v = window.visualViewport; const root = document.documentElement; if (!v) return; let full = Math.max(window.innerHeight, v.height); let wide = window.innerWidth;
    const fitIn = () => {
      if (window.innerWidth !== wide) { wide = window.innerWidth; full = 0; } full = Math.max(full, v.height);
      const typing = !!document.activeElement?.matches?.('.kb-ask input') && v.height < full - 110; root.classList.toggle('typing', typing);
      if (typing) { root.style.setProperty('--vvh', `${Math.round(v.height)}px`); root.style.setProperty('--vvt', `${Math.round(v.offsetTop)}px`); }
    };
    // 단추를 누르면 글 쓰는 칸이 먼저 풀린다. 그때 바로 모양을 바꾸면 단추가 손가락 밑에서 움직여 첫 터치가 빗나가므로 조금 뒤에 바꾼다
    let later = 0; const out = () => { clearTimeout(later); later = window.setTimeout(fitIn, 250); };
    fitIn(); v.addEventListener('resize', fitIn); v.addEventListener('scroll', fitIn); document.addEventListener('focusin', fitIn); document.addEventListener('focusout', out);
    return () => { clearTimeout(later); v.removeEventListener('resize', fitIn); v.removeEventListener('scroll', fitIn); document.removeEventListener('focusin', fitIn); document.removeEventListener('focusout', out); root.classList.remove('typing'); };
  }, []);
}
