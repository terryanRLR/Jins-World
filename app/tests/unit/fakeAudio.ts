// 시험용 소리 그리기: 게임이 쓰는 Web Audio 만큼만 흉내 내서 소리를 숫자로 그린다 (크기 · 찢어짐을 재려고).
const RATE = 22050;
type Ev = { k: 'set' | 'exp' | 'target'; v: number; t: number; c?: number };
class Param {
  ev: Ev[] = []; private v0: number;
  constructor(v: number) { this.v0 = v; }
  get value() { return this.v0; } set value(v: number) { this.v0 = v; this.ev = []; }
  setValueAtTime(v: number, t: number) { this.ev.push({ k: 'set', v, t }); return this; }
  exponentialRampToValueAtTime(v: number, t: number) { this.ev.push({ k: 'exp', v, t }); return this; }
  setTargetAtTime() { return this; }
  cancelScheduledValues() { return this; }
  at(t: number) {
    let v = this.v0; let pt = 0;
    for (const e of this.ev) {
      if (e.k === 'set') { if (t < e.t) return v; v = e.v; pt = e.t; }
      else { if (t < e.t) return v * (e.v / v) ** ((t - pt) / (e.t - pt)); v = e.v; pt = e.t; }
    }
    return v;
  }
}
class Node { inputs: Node[] = []; constructor(public context: FakeAudio) {} connect(n: Node) { n.inputs.push(this); return n; } render(n: number): Float32Array { return sum(this.inputs, n); } }
const memo = new Map<Node, Float32Array>();
const pull = (x: Node, n: number) => { let r = memo.get(x); if (!r) { r = x.render(n); memo.set(x, r); } return r; };
function sum(list: Node[], n: number) { const o = new Float32Array(n); for (const x of list) { const b = pull(x, n); for (let i = 0; i < n; i++) o[i] += b[i]; } return o; }
class Gain extends Node { gain = new Param(1); render(n: number) { const o = sum(this.inputs, n); const flat = this.gain.ev.length === 0; for (let i = 0; i < n; i++) if (o[i]) o[i] *= flat ? this.gain.value : this.gain.at(i / RATE); return o; } }
class Osc extends Node {
  type = 'sine'; frequency = new Param(440); a = 0; b = 0; start(t: number) { this.a = t; } stop(t: number) { this.b = t; }
  render(n: number) {
    const o = new Float32Array(n); let p = 0;
    for (let i = Math.ceil(this.a * RATE); i < Math.min(n, this.b * RATE); i++) {
      p += this.frequency.at(i / RATE) / RATE; const x = p % 1;
      o[i] = this.type === 'sine' ? Math.sin(2 * Math.PI * x) : this.type === 'square' ? (x < 0.5 ? 1 : -1) : this.type === 'sawtooth' ? 2 * x - 1 : 1 - 4 * Math.abs(x - 0.5);
    }
    return o;
  }
}
class Src extends Node {
  buffer: { d: Float32Array } | null = null; loop = false; a = 0; off = 0; b = 1e9; start(t: number, off = 0) { this.a = t; this.off = off; } stop(t: number) { this.b = t; }
  render(n: number) { const o = new Float32Array(n); const d = this.buffer!.d; const s = Math.ceil(this.a * RATE); let k = Math.floor(this.off * RATE); for (let i = s; i < Math.min(n, this.b * RATE); i++, k++) { if (k >= d.length) { if (!this.loop) break; k = 0; } o[i] = d[k]; } return o; }
}
class Biquad extends Node {
  type = 'lowpass'; Q = new Param(1); frequency = new Param(350);
  render(n: number) {
    const x = sum(this.inputs, n); const o = new Float32Array(n); let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0; let c = [0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (i % 32 === 0) { const w = 2 * Math.PI * Math.min(0.49, this.frequency.at(i / RATE) / RATE); const al = Math.sin(w) / (2 * this.Q.value); const a0 = 1 + al; c = [al / a0, 0, -al / a0, (-2 * Math.cos(w)) / a0, (1 - al) / a0]; }
      const y = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; o[i] = y;
    }
    return o;
  }
}
// 브라우저의 리미터와 같은 셈: 6ms 미리 보고, 누르는 데 attack 만큼 걸리고, 자동으로 키운다.
// 소리가 갑자기 시작하면 다 누르기 전의 첫 순간이 조금 새어 나온다 (진짜 브라우저도 그렇다)
class Comp extends Node {
  threshold = new Param(0); knee = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0);
  render(n: number) {
    const x = sum(this.inputs, n); const o = new Float32Array(n); const T = this.threshold.value; const R = this.ratio.value;
    const down = (a: number) => { const db = 20 * Math.log10(a + 1e-9); return db > T ? 10 ** ((T + (db - T) / R - db) / 20) : 1; };
    const make = down(1) ** -0.6; const look = Math.floor(RATE * 0.006);
    const up = 1 - Math.exp(-1 / (RATE * this.attack.value)); const rel = 1 - Math.exp(-1 / (RATE * this.release.value)); let g = 1;
    for (let i = -look; i < n; i++) { const want = down(Math.abs(x[i + look] ?? 0)); g += (want - g) * (want < g ? up : rel); if (i >= 0) o[i] = x[i] * g * make; }
    return o;
  }
}
/** 마지막 문. 들어온 가장 큰 값도 적어 둔다 */
class Shaper extends Node {
  curve: Float32Array | null = null; came = 0;
  render(n: number) {
    const x = sum(this.inputs, n); const c = this.curve!; const m = c.length - 1; this.came = 0;
    return x.map((v) => { this.came = Math.max(this.came, Math.abs(v)); const p = ((Math.max(-1, Math.min(1, v)) + 1) / 2) * m; const k = Math.min(m - 1, Math.floor(p)); return c[k] + (c[k + 1] - c[k]) * (p - k); });
  }
}

export class FakeAudio {
  static last: FakeAudio | null = null;
  sampleRate = RATE; currentTime = 0; state = 'running'; destination = new Node(this);
  constructor() { FakeAudio.last = this; }
  resume() { return Promise.resolve(); }
  createGain() { return new Gain(this); } createOscillator() { return new Osc(this); } createBiquadFilter() { return new Biquad(this); }
  createBufferSource() { return new Src(this); } createDynamicsCompressor() { return new Comp(this); } createWaveShaper() { return new Shaper(this); }
  createBuffer(_: number, len: number, rate: number) { const d = new Float32Array(len); return { d, sampleRate: rate, getChannelData: () => d }; }
}

/** make 가 낸 소리를 sec 초 그려서 (스피커로 나가는 소리로) 잰다. peak 가장 큰 값 · came 마지막 문에 들어온 가장 큰 값 (1 에 가까우면 그 소리가 너무 세다) · loud 가장 시끄러운 0.2초의 크기 · len 들리는 길이(초) */
export function measure(make: () => void, sec = 3) {
  const w = globalThis as unknown as { window?: unknown }; w.window ??= { AudioContext: FakeAudio };
  const m0 = FakeAudio.last && masterOf(); if (m0) m0.inputs = []; // 앞에서 잰 소리는 치운다
  memo.clear();
  make();
  const out = pull(FakeAudio.last!.destination, Math.floor(sec * RATE));
  // 폰 스피커는 낮은 소리를 거의 못 낸다 → 시끄러운 정도는 300Hz 아래를 깎고 잰다
  const ear = new Float32Array(out.length); const k = Math.exp((-2 * Math.PI * 300) / RATE);
  for (let i = 1; i < out.length; i++) ear[i] = k * (ear[i - 1] + out[i] - out[i - 1]);
  let peak = 0; let end = 0; let best = 0; const win = Math.floor(RATE * 0.2);
  let acc = 0;
  for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; if (a > 0.01) end = i; acc += ear[i] ** 2; if (i >= win) acc -= ear[i - win] ** 2; if (acc > best) best = acc; }
  return { peak, came: chain().gate!.came, loud: Math.sqrt(Math.max(0, best) / win), len: end / RATE, out, rate: RATE };
}
const chain = () => { const gate = FakeAudio.last!.destination.inputs.find((n) => n instanceof Shaper) as Shaper | undefined; return { gate, comp: gate?.inputs[0] }; };
const masterOf = () => chain().comp?.inputs[0];
