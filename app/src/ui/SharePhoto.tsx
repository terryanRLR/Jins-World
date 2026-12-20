// 「📸 사진으로 저장」 미리보기: 공유하기(카톡 등) · 저장하기 · 길게 눌러 저장 (설계안 7-3)
import { useEffect, useState } from 'preact/hooks';
import type { CardData } from '../engine/shareCard';
import { drawCard } from './shareImage';
import { play } from '../sound/sfx';

export function SharePhoto(props: { card: CardData; fileName: string; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    drawCard(props.card)
      .then((b) => { const f = new File([b], props.fileName, { type: 'image/png' }); u = URL.createObjectURL(b); setFile(f); setUrl(u); })
      .catch((e) => setErr(e instanceof Error ? e.message : '그림을 만들지 못했어요'));
    return () => { if (u) URL.revokeObjectURL(u); };
  }, []);

  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const share = async () => {
    if (!file) return;
    play('tap');
    try { await navigator.share({ files: [file], title: "Jin's world" }); } catch { /* 공유 창을 닫았다 */ }
  };

  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal share-photo" onClick={(e) => e.stopPropagation()}>
        <b>📸 사진으로 저장</b>
        {err && <p class="hint">{err}</p>}
        {!err && !url && <div class="center"><div class="spinner" /></div>}
        {url && <img src={url} alt={props.card.title} class="share-img" />}
        {url && <p class="hint">사진을 길게 눌러도 저장할 수 있어요.</p>}
        <div class="share-actions">
          {canShare && <button class="btn primary" onClick={share}>📤 카톡으로 공유</button>}
          {url && <a class="btn" href={url} download={props.fileName} onClick={() => play('tap')}>💾 저장하기</a>}
          <button class="btn ghost" onClick={props.onClose}>닫기</button>
        </div>
      </div>
    </div>
  );
}
