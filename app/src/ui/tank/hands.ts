// 탱크를 모는 손: 왼손은 움직이기, 오른손은 둘러보기와 쏘기. 컴퓨터는 WASD · 마우스, 또는 화살표 · 스페이스. 쿵쾅 탱크와 거대 대장 토벌이 같이 쓴다.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TankRun } from '../../engine/tank/run';
import { buzz } from '../../sound/sfx';
import * as S from '../../sound/tankSound';

/** 손이 지금 하고 있는 것 (그리는 쪽도 읽는다) */
export interface HandV { scope: boolean; keys: Set<string>; pad: number; ox: number; oy: number; dx: number; dy: number; eye: number; ex: number; ey: number; fire: number; fx: number; fy: number; edge: number; moved: boolean; watch: string }
export const newHands = (): HandV => ({ scope: false, keys: new Set<string>(), pad: -1, ox: 0, oy: 0, dx: 0, dy: 0, eye: -1, ex: 0, ey: 0, fire: -1, fx: 0, fy: 0, edge: 0, moved: false, watch: '' });
/** live 싸우는 중인가 · busy 글자판을 다른 단추가 쓰고 있나 (탱크 고르기) */
export function useHands(R: TankRun, V: HandV, live: () => boolean, busy: () => boolean) {
  const [down, setDown] = useState(false); const [touch, setTouch] = useState(true);
  const hands = () => {
    const k = V.keys; let f = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0); let r = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0); if (V.pad >= 0) { const L = Math.hypot(V.dx, V.dy); if (L > 9) { const q = Math.min(1, (L - 9) / 34); r = (V.dx / L) * q; f = (-V.dy / L) * q; V.moved = true; } } else if (f || r) { const L = Math.hypot(f, r); f /= L; r /= L; V.moved = true; }
    const yaw = R.me?.yaw ?? 0; const c = Math.cos(yaw); const s = Math.sin(yaw); R.go = { x: c * f + s * r, y: s * f - c * r };
  };
  const turn = (dx: number, dy: number, k = 1) => { const q = 0.0066 * k * (V.scope ? 0.42 : 1) * (R.pow >= 0 ? 0.72 : 1); R.look(-dx * q, -dy * q * 0.8); };
  const press = () => { if (live()) { R.press(); setDown(true); } }; const release = () => { setDown(false); R.fire(); };
  const sight = (on = !V.scope) => { if (V.scope === on) return; V.scope = on; S.scope(on); buzz(10); }; const special = () => { if (!R.special()) return; buzz(25); };
  const grab = (e: PointerEvent) => { try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* 없어도 된다 */ } };
  const pad = (e: PointerEvent, type: 'down' | 'move' | 'up') => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = e.clientX - b.left; const y = e.clientY - b.top; const mouse = e.pointerType === 'mouse'; if (type === 'down') { e.preventDefault(); grab(e); } if (mouse === touch) setTouch(!mouse);
    if (mouse) { if (type === 'down') { if (e.button === 2) sight(); else press(); } else if (type === 'up') { if (e.button !== 2) release(); } else { if (V.eye === 1) turn(x - V.ex, y - V.ey, 0.62); V.eye = 1; V.ex = x; V.ey = y; V.edge = x < b.width * 0.05 ? -1 : x > b.width * 0.95 ? 1 : 0; } return; }
    if (type === 'down') { if (!R.alive && live()) { V.watch = ''; } if (x < b.width * 0.46 && V.pad < 0) { V.pad = e.pointerId; V.ox = x; V.oy = y; V.dx = V.dy = 0; } else if (V.eye < 0) { V.eye = e.pointerId; V.ex = x; V.ey = y; } }
    else if (type === 'move') { if (e.pointerId === V.pad) { V.dx = x - V.ox; V.dy = y - V.oy; const L = Math.hypot(V.dx, V.dy); if (L > 62) { V.ox += (V.dx * (L - 62)) / L; V.oy += (V.dy * (L - 62)) / L; } if (L > 52) { V.dx *= 52 / L; V.dy *= 52 / L; } } else if (e.pointerId === V.eye) { turn(x - V.ex, y - V.ey); V.ex = x; V.ey = y; } }
    else { if (e.pointerId === V.pad) { V.pad = -1; V.dx = V.dy = 0; } if (e.pointerId === V.eye) V.eye = -1; }
  };
  // 쏘기 단추: 누른 채 밀면 겨눈다
  const trig = (e: PointerEvent, type: 'down' | 'move' | 'up' | 'off') => { if (type === 'down') { e.preventDefault(); grab(e); V.fire = e.pointerId; V.fx = e.clientX; V.fy = e.clientY; press(); return; } if (e.pointerId !== V.fire) return; if (type === 'move') { turn(e.clientX - V.fx, e.clientY - V.fy); V.fx = e.clientX; V.fy = e.clientY; return; } V.fire = -1; if (type === 'off') { setDown(false); R.cancel(); } else release(); };
  const keys = useRef<(e: KeyboardEvent, on: boolean) => void>(() => {});
  keys.current = (e, on) => {
    if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return; const k = e.key.toLowerCase(); const map: Record<string, string> = { w: 'f', 'ㅈ': 'f', arrowup: 'f', s: 'b', 'ㄴ': 'b', arrowdown: 'b', a: 'l', 'ㅁ': 'l', d: 'r', 'ㅇ': 'r', arrowleft: 'tl', arrowright: 'tr', r: 'up', 'ㄱ': 'up', f: 'dn', 'ㄹ': 'dn' }; const m = map[k];
    if (m) { if (on) V.keys.add(m); else V.keys.delete(m); if (on && m !== 'f') setTouch(false); } else if (k === ' ' || k === 'enter') { if ((e.target as HTMLElement | null)?.closest?.('button') && busy()) return; if (on && !e.repeat) press(); else if (!on) release(); } else if (k === 'shift' || k === 'q' || k === 'ㅂ') { if (on && !e.repeat) sight(); } else if (k === 'e' || k === 'ㄷ' || k === 'control') { if (on && !e.repeat) special(); } else return; e.preventDefault();
  };
  useEffect(() => {
    const a = (e: KeyboardEvent) => keys.current(e, true); const b = (e: KeyboardEvent) => keys.current(e, false); const off = () => { V.keys.clear(); V.pad = V.eye = V.fire = -1; V.dx = V.dy = V.edge = 0; R.cancel(); setDown(false); }; window.addEventListener('keydown', a); window.addEventListener('keyup', b); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('keydown', a); window.removeEventListener('keyup', b); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, []);
  /** 글자판과 모서리로 도는 것 (장면마다) */
  const spin = (dt: number) => { const k = dt / 1000; const a = (V.keys.has('tr') ? 1 : 0) - (V.keys.has('tl') ? 1 : 0) + V.edge; if (a) R.look(-a * k * (V.scope ? 0.7 : 2.1), 0); const nod = (V.keys.has('up') ? 1 : 0) - (V.keys.has('dn') ? 1 : 0); if (nod) R.look(0, nod * k * 0.8); };
  return { hands, spin, down, setDown, touch, sight, special, pad, trig };
}
