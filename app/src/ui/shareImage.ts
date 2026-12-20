// 카드 줄들을 Canvas 로 그려서 PNG 로 만든다 (설계안 7-3 「사진으로 저장」). 새 라이브러리 없이.
import type { CardData, CardLine } from '../engine/shareCard';

const W = 1080;
const PAD = 72;
const FONT = "'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', system-ui, sans-serif";
const SIZE: Record<CardLine['size'], { px: number; weight: number }> = {
  h1: { px: 68, weight: 900 },
  h2: { px: 44, weight: 800 },
  big: { px: 72, weight: 900 },
  body: { px: 40, weight: 600 },
  small: { px: 32, weight: 500 },
};
const GAP_BEFORE: Record<CardLine['size'], number> = { h1: 0, h2: 36, big: 8, body: 6, small: 6 };

/** 폭을 넘는 줄을 글자 단위로 나눈다 (한글은 띄어쓰기가 적어서 글자 단위) */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of [...text]) {
    if (ctx.measureText(cur + ch).width > max && cur) { out.push(cur); cur = ch.trimStart(); } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function layout(ctx: CanvasRenderingContext2D, card: CardData) {
  const items: { text: string; line: CardLine; y: number }[] = [];
  let y = PAD + SIZE.h1.px;
  items.push({ text: card.title, line: { text: card.title, size: 'h1' }, y });
  y += 24;
  for (const line of card.lines) {
    const s = SIZE[line.size];
    ctx.font = `${s.weight} ${s.px}px ${FONT}`;
    y += GAP_BEFORE[line.size];
    for (const part of wrap(ctx, line.text, W - PAD * 2 - 40)) {
      y += Math.round(s.px * 1.4);
      items.push({ text: part, line, y });
    }
  }
  return { items, height: y + PAD + 90 };
}

export async function drawCard(card: CardData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이 브라우저는 그림을 못 그려요');
  const { items, height } = layout(ctx, card);
  canvas.width = W;
  canvas.height = height;
  // 배경: 게임 테이블처럼 초록 펠트
  const g = ctx.createRadialGradient(W / 2, height * 0.3, 60, W / 2, height * 0.3, Math.max(W, height));
  g.addColorStop(0, '#1d5c41');
  g.addColorStop(1, '#14382a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, height);
  ctx.strokeStyle = 'rgba(255,224,102,.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, W - 48, height - 48);
  ctx.textBaseline = 'alphabetic';
  for (const it of items) {
    const s = SIZE[it.line.size];
    ctx.font = `${s.weight} ${s.px}px ${FONT}`;
    ctx.fillStyle = it.line.color ?? (it.line.size === 'small' ? '#b8c7bf' : '#ffffff');
    ctx.textAlign = it.line.left ? 'left' : 'center';
    ctx.fillText(it.text, it.line.left ? PAD + 20 : W / 2, it.y);
  }
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = '#b8c7bf';
  ctx.textAlign = 'center';
  ctx.fillText("🎲 Jin's world · 우리 가족 게임방", W / 2, height - PAD + 10);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했어요'))), 'image/png'));
}
