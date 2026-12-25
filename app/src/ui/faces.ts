// 캐릭터 얼굴 그림 꺼내기. 그림은 faceArt.ts (Design 저장소에서 만든 것), 열쇠는 프로필에 저장된 이모지.
// 그림이 없는 이모지(아주 옛 프로필)는 그 이모지를 그대로 쓴다.
import { ACC_ART, FACE_ART, FACE_FIT, PROP_ART } from './faceArt';

const uris = new Map<string, string>();
const uriOf = (key: string, svg: string | undefined): string => {
  if (!svg) return '';
  let u = uris.get(key); if (!u) { u = `data:image/svg+xml,${encodeURIComponent(svg)}`; uris.set(key, u); }
  return u;
};
export const faceUri = (e: string) => uriOf(`f${e}`, FACE_ART[e]);
export const accUri = (e: string) => uriOf(`a${e}`, ACC_ART[e]);
export const propUri = (id: string) => uriOf(`p${id}`, PROP_ART[id]);

const HATS = ['👑', '🎩', '🧢'];
/** 소품을 이 얼굴에 맞게 위아래로 얼마나 옮기나 (얼굴 크기에 견준 %) */
export function accShift(face: string, acc: string): number {
  const [hat, eye] = FACE_FIT[face] ?? [0, 0];
  return ((HATS.includes(acc) ? hat : acc === '🕶️' ? eye : 0) / 96) * 100;
}

// ── 캔버스 (카트 · 물풍선 · 알까기) ──
const imgs = new Map<string, HTMLImageElement>();
function ready(uri: string): HTMLImageElement | null {
  if (!uri || typeof Image === 'undefined') return null;
  let im = imgs.get(uri); if (!im) { im = new Image(); im.src = uri; imgs.set(uri, im); }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
const FONT = "system-ui, -apple-system, 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
/** 얼굴을 (x, y) 가운데에 size 크기로. 그림이 아직 안 읽혔으면 그동안은 이모지. 그림으로 그렸으면 true */
export function paintFace(g: CanvasRenderingContext2D, face: string, x: number, y: number, size: number, acc = ''): boolean {
  const im = ready(faceUri(face));
  if (im) g.drawImage(im, x - size / 2, y - size / 2, size, size);
  else { g.save(); g.font = `${size * 0.72}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(face, x, y + size * 0.04); g.restore(); }
  const a = acc ? ready(accUri(acc)) : null;
  if (a) g.drawImage(a, x - size / 2, y - size * 0.75 + (size * accShift(face, acc)) / 100, size, size * 1.25);
  return !!im;
}
