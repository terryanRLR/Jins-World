// 쿵쾅 탱크의 3D 그리기 바탕 (WebGL 1). 라이브러리 없이 필요한 것만: 색칠한 세모 덩어리 · 반투명 조각 · 얼굴 그림 · 하늘과 물.
// 앞이 +x, 왼쪽이 +y, 위가 +z. 색은 꼭짓점마다 하나다.
export type V3 = [number, number, number];
export type M4 = Float32Array;
/** '#rrggbb' → 0 ~ 1 */
export const hex = (c: string): V3 => { const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export const mixC = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
/** 탱크 주인의 색이 들어갈 자리 (k 는 밝기) */
export const PAINT = (k = 1): V3 => [-k, 0, 0];

// ── 덩어리 만들기 ── 꼭짓점 하나에 자리 3 · 법선 3 · 색 3
/** 지금 만드는 덩어리의 촘촘함 (1 이 모두). 느린 폰은 둥근 것을 덜 둥글게, 상자는 귀를 안 깎고 만든다 */
let fine = 1;
export const fineNow = (): number => fine;
/** 둘레를 몇 조각으로 */
export const cut = (n: number, least = 5): number => (fine >= 1 ? n : Math.max(Math.min(n, least), Math.round(n * fine)));
export function withFine<T>(k: number, f: () => T): T { const was = fine; fine = k; try { return f(); } finally { fine = was; } }
/** 모양 하나. 촘촘함마다 처음 쓸 때 한 번만 빚어 둔다 */
export type Model = (k?: number) => Float32Array;
export function model(f: (s: Shape) => void): Model { const made = new Map<number, Float32Array>(); return (k = fine) => { let d = made.get(k); if (!d) { d = withFine(k, () => { const s = new Shape(); f(s); return s.done(); }); made.set(k, d); } return d; }; }

export class Shape {
  d: number[] = [];
  private v(p: V3, n: V3, c: V3) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2]); }
  tri(a: V3, b: V3, c: V3, col: V3, na?: V3, nb?: V3, nc?: V3) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; const f: V3 = [n[0] / l, n[1] / l, n[2] / l]; this.v(a, na ?? f, col); this.v(b, nb ?? f, col); this.v(c, nc ?? f, col);
  }
  quad(a: V3, b: V3, c: V3, d: V3, col: V3) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** 귀퉁이를 깎은 상자. 가운데 (x, y, z), 크기 (sx, sy, sz) */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, col: V3, o: { bev?: number; /** 위쪽을 좁힌다 */ taper?: number; lean?: number } = {}) {
    if (fine < 0.6) { const X = sx / 2; const Y = sy / 2; const t = o.taper ?? 1; const L = o.lean ?? 0; const P = (i: number, j: number, k: number): V3 => { const q = k > 0 ? t : 1; return [x + i * X * q + (k > 0 ? L : 0), y + j * Y * q, z + (k * sz) / 2]; }; for (const [a, b, c, d] of [[[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]], [[-1, -1], [1, -1]]].map(([p, q]) => [P(p[0], p[1], -1), P(q[0], q[1], -1), P(q[0], q[1], 1), P(p[0], p[1], 1)])) this.quad(a, b, c, d, col); this.quad(P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), P(-1, -1, 1), col); this.quad(P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), col); return this; }
    const b = Math.min(o.bev ?? 0.04, sx / 2.2, sy / 2.2, sz / 2.2); const t = o.taper ?? 1; const X = sx / 2; const Y = sy / 2; const Z = sz / 2; const L = o.lean ?? 0; const ring = (z0: number, i: number, k: number): V3[] => { const a = (X - i) * k; const c = (Y - i) * k; const B = b * k; return ([[a, -c + B], [a, c - B], [a - B, c], [-a + B, c], [-a, c - B], [-a, -c + B], [-a + B, -c], [a - B, -c]] as [number, number][]).map(([p, q]) => [x + p + L * (z0 / sz + 0.5), y + q, z + z0] as V3); };
    const R = [ring(-Z, b, 1), ring(-Z + b, 0, 1), ring(Z - b, 0, t), ring(Z, b, t)]; for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.quad(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i], col); } for (let i = 1; i < 7; i++) { this.tri(R[3][0], R[3][i], R[3][i + 1], col); this.tri(R[0][0], R[0][i + 1], R[0][i], col); } return this;
  }
  /** 통: 축은 'x' | 'y' | 'z', 반지름은 아래 r0 위 r1 */
  tube(ax: 'x' | 'y' | 'z', x: number, y: number, z: number, len: number, r0: number, r1: number, col: V3, n = 12, caps = true) {
    n = cut(n);
    const at = (u: number, a: number, r: number): V3 => { const c = Math.cos(a) * r; const s = Math.sin(a) * r; return ax === 'z' ? [x + c, y + s, z + u] : ax === 'x' ? [x + u, y + c, z + s] : [x + s, y + u, z + c]; }; const nr = (a: number): V3 => { const c = Math.cos(a); const s = Math.sin(a); return ax === 'z' ? [c, s, 0] : ax === 'x' ? [0, c, s] : [s, 0, c]; }; const e = (k: number): V3 => (ax === 'z' ? [0, 0, k] : ax === 'x' ? [k, 0, 0] : [0, k, 0]);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2; const A = at(0, a, r0); const B = at(0, b, r0); const C = at(len, b, r1); const D = at(len, a, r1); this.tri(A, B, C, col, nr(a), nr(b), nr(b)); if (r1 > 1e-4) this.tri(A, C, D, col, nr(a), nr(b), nr(a)); if (caps) { if (r0 > 1e-4) this.tri(at(0, 0, 0), B, A, col, e(-1), e(-1), e(-1)); if (r1 > 1e-4) this.tri(at(len, 0, 0), D, C, col, e(1), e(1), e(1)); } } return this;
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: V3, o: { n?: number; m?: number; from?: number; to?: number } = {}) {
    const n = cut(o.n ?? 12); const m = cut(o.m ?? 8, 4); const f = o.from ?? -1; const t = o.to ?? 1; const P = (i: number, j: number): [V3, V3] => { const s = f + ((t - f) * j) / m; const lat = (s * Math.PI) / 2; const a = (i / n) * Math.PI * 2; const c = Math.cos(lat); const N: V3 = [c * Math.cos(a), c * Math.sin(a), Math.sin(lat)]; const q: V3 = [N[0] / rx, N[1] / ry, N[2] / rz]; const l = Math.hypot(...q) || 1; return [[x + N[0] * rx, y + N[1] * ry, z + N[2] * rz], [q[0] / l, q[1] / l, q[2] / l]]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [a, na] = P(i, j); const [b, nb] = P(i + 1, j); const [c, nc] = P(i + 1, j + 1); const [d, nd] = P(i, j + 1); if (j > 0 || f > -1) this.tri(a, b, c, col, na, nb, nc); if (j < m - 1 || t < 1) this.tri(a, c, d, col, na, nc, nd); } return this;
  }
  done(): Float32Array { return new Float32Array(this.d); }
}

// ── 셈 ──
export function lookM(eye: V3, yaw: number, pit: number): M4 {
  const cp = Math.cos(pit); const sp = Math.sin(pit); const cy = Math.cos(yaw); const sy = Math.sin(yaw); const f = [cp * cy, cp * sy, sp]; const r = [sy, -cy, 0]; const u = [-sp * cy, -sp * sy, cp]; const d = (v: number[]) => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -d(r), -d(u), d(f), 1]);
}
export function persp(fov: number, asp: number, near: number, far: number): M4 { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]); }
export function times(a: M4, b: M4): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
/** 옮기고 · z 로 돌리고 · y 로 들고(코가 위로) · x 로 기울이고 · 키우기 */
export function place(x: number, y: number, z: number, yaw = 0, up = 0, roll = 0, s = 1, sz = s): M4 {
  const a = Math.cos(yaw); const b = Math.sin(yaw); const c = Math.cos(up); const d = Math.sin(up); const e = Math.cos(roll); const f = Math.sin(roll); return new Float32Array([a * c * s, b * c * s, d * s, 0, (-b * e - a * d * f) * s, (a * e - b * d * f) * s, c * f * s, 0, (b * f - a * d * e) * sz, (-a * f - b * d * e) * sz, c * e * sz, 0, x, y, z, 1]);
}
export const project = (m: M4, x: number, y: number, z: number, w: number, h: number): { x: number; y: number; d: number } | null => { const q = m[3] * x + m[7] * y + m[11] * z + m[15]; if (q < 0.1) return null; return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / q * 0.5 + 0.5) * w, y: (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / q) * 0.5) * h, d: q }; };

// ── 그리기 ──
const HEAD = 'precision mediump float;\n';
const FOG = 'float fogOf(vec3 w){float d=distance(w,eye);return clamp((d-fogR.x)/(fogR.y-fogR.x),0.0,1.0);}\n';
const SOLID_V = `attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform mat4 VP;uniform mat4 M;uniform vec3 sun;uniform vec3 eye;uniform vec2 fogR;uniform vec3 paint;uniform vec4 glow;uniform float fat;uniform vec3 amb;varying vec3 vc;varying float vf;${FOG}
void main(){vec4 w=M*vec4(p,1.0);vec3 N=normalize((M*vec4(n,0.0)).xyz);w.xyz+=N*fat;vec3 k=c.r<0.0?paint*(-c.r):c;float d=max(dot(N,sun),0.0);float rim=pow(1.0-abs(dot(N,normalize(eye-w.xyz))),3.0);vec3 l=amb*(0.9+0.1*N.z)+vec3(0.4,0.37,0.3)*d;vc=fat>0.0?vec3(0.15,0.1,0.17):k*l+rim*0.09;vc=mix(vc,glow.rgb,glow.a);vf=fogOf(w.xyz);gl_Position=VP*w;}`;
const SOLID_F = `${HEAD}uniform vec3 fogC;uniform float alpha;varying vec3 vc;varying float vf;void main(){gl_FragColor=vec4(mix(vc,fogC,vf),alpha);}`;
const SOFT_V = 'attribute vec3 p;attribute vec4 c;attribute vec2 u;uniform mat4 VP;varying vec4 vc;varying vec2 vu;void main(){vc=c;vu=u;gl_Position=VP*vec4(p,1.0);}';
const SOFT_F = `${HEAD}varying vec4 vc;varying vec2 vu;void main(){float r=length(vu);float a=vc.a*(1.0-smoothstep(0.72,1.0,r));if(a<0.004)discard;gl_FragColor=vec4(vc.rgb,a);}`;
const FACE_V = 'attribute vec3 p;attribute vec2 u;uniform mat4 VP;varying vec2 vu;void main(){vu=u;gl_Position=VP*vec4(p,1.0);}';
const FACE_F = `${HEAD}uniform sampler2D T;varying vec2 vu;void main(){vec4 t=texture2D(T,vu);if(t.a<0.3)discard;gl_FragColor=vec4(t.rgb/max(t.a,0.001),t.a);}`;
const SEA_V = `attribute vec2 p;uniform mat4 VP;uniform float z;uniform vec3 eye;uniform vec2 fogR;varying vec2 vp;varying float vf;${FOG}void main(){vec3 w=vec3(p,z);vp=p;vf=fogOf(w);gl_Position=VP*vec4(w,1.0);}`;
const SEA_F = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform vec3 a;uniform vec3 b;uniform vec3 fogC;uniform float t;varying vec2 vp;varying float vf;void main(){float w=sin(vp.x*1.7+t+sin(vp.y*1.1+t*0.7)*1.3)+sin(vp.y*2.1-t*0.8+sin(vp.x*0.9)*1.6);float k=smoothstep(1.25,1.55,w);vec3 c=mix(a,b,k*0.8);gl_FragColor=vec4(mix(c,fogC,vf),1.0);}';
const SKY_V = 'attribute vec2 p;varying float y;void main(){y=p.y;gl_Position=vec4(p,0.999,1.0);}';
const SKY_F = `${HEAD}uniform vec3 a;uniform vec3 b;uniform float hz;uniform float span;varying float y;void main(){float k=clamp((y-hz)/span,0.0,1.0);gl_FragColor=vec4(mix(b,a,pow(k,0.8)),1.0);}`;

/** 느린 폰의 물결: 한 점에 물결 셈 둘만 */
const SEA_F1 = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform vec3 a;uniform vec3 b;uniform vec3 fogC;uniform float t;varying vec2 vp;varying float vf;void main(){float k=step(0.62,sin(vp.x*1.3+t)*sin(vp.y*1.7-t*0.8));gl_FragColor=vec4(mix(mix(a,b,k*0.4),fogC,vf),1.0);}';

interface Prog { p: WebGLProgram; a: Record<string, number>; u: Record<string, WebGLUniformLocation | null> }
/** 덩어리 하나. 뒤에 테두리용 꼭짓점 ink 개가 이어 붙어 있다 */
export interface Batch { buf: WebGLBuffer; n: number; ink: number; vao?: unknown }
interface Vao { createVertexArrayOES(): unknown; bindVertexArrayOES(v: unknown): void; deleteVertexArrayOES(v: unknown): void }
export interface Air { sun: V3; amb: V3; fog: V3; near: number; far: number }

const PLAIN: V3 = [1, 1, 1]; const DIM: [number, number, number, number] = [0, 0, 0, 0];
export class Painter {
  private solid: Prog; private soft: Prog; private face: Prog; private sea: Prog; private sky: Prog; private quad: WebGLBuffer; private dyn: WebGLBuffer; private tex: WebGLTexture | null; private seaBuf: WebGLBuffer; VP: M4 = new Float32Array(16); eye: V3 = [0, 0, 0]; private air!: Air; private on: Prog | null = null; private live = 0; private sea1: Prog; private va: Vao | null; private held: Batch | null = null; private was = { paint: [-1, 0, 0] as V3, glow: [-1, 0, 0, 0] as [number, number, number, number], alpha: -1, fat: -1 };
  /** 물결을 자세히 (느린 폰은 끈다) */ rich = true;
  constructor(readonly g: WebGLRenderingContext) {
    this.va = g.getExtension('OES_vertex_array_object') as Vao | null;
    this.solid = this.make(SOLID_V, SOLID_F); this.soft = this.make(SOFT_V, SOFT_F); this.face = this.make(FACE_V, FACE_F); this.sea = this.make(SEA_V, SEA_F); this.sea1 = this.make(SEA_V, SEA_F1); this.sky = this.make(SKY_V, SKY_F); this.quad = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), g.STATIC_DRAW); this.dyn = g.createBuffer()!; this.seaBuf = g.createBuffer()!; this.tex = g.createTexture(); g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.depthFunc(g.LEQUAL);
  }
  private make(v: string, f: string): Prog {
    const g = this.g; const sh = (k: number, s: string) => { const o = g.createShader(k)!; g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(o) ?? 'shader'); return o; }; const p = g.createProgram()!; g.attachShader(p, sh(g.VERTEX_SHADER, v)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p) ?? 'link');
    const a: Record<string, number> = {}; const u: Record<string, WebGLUniformLocation | null> = {}; for (let i = 0; i < (g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES) as number); i++) { const x = g.getActiveAttrib(p, i)!; a[x.name] = g.getAttribLocation(p, x.name); } for (let i = 0; i < (g.getProgramParameter(p, g.ACTIVE_UNIFORMS) as number); i++) { const x = g.getActiveUniform(p, i)!; u[x.name] = g.getUniformLocation(p, x.name); } return { p, a, u };
  }
  private use(p: Prog, stride: number, parts: [string, number][]): void { const g = this.g; if (this.held) { this.held = null; this.va?.bindVertexArrayOES(null); } if (this.on !== p) { if (this.on) for (const k of Object.values(this.on.a)) g.disableVertexAttribArray(k); g.useProgram(p.p); this.on = p; } let o = 0; for (const [k, n] of parts) { const l = p.a[k]; if (l !== undefined && l >= 0) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, stride * 4, o * 4); } o += n; } }
  mesh(d: Float32Array, old?: Batch, ink?: Float32Array): Batch { const g = this.g; const buf = old?.buf ?? g.createBuffer()!; let all = d; if (ink) { all = new Float32Array(d.length + ink.length); all.set(d); all.set(ink, d.length); } g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, all, old ? g.DYNAMIC_DRAW : g.STATIC_DRAW); return { buf, n: d.length / 9, ink: (ink?.length ?? 0) / 9, vao: old?.vao }; }
  drop(b: Batch): void { this.g.deleteBuffer(b.buf); if (b.vao) this.va?.deleteVertexArrayOES(b.vao); }
  /** 덩어리를 손에 든다. 같은 것을 이어서 그리면 다시 안 든다 (부르는 횟수가 느린 폰에서는 그대로 시간이다) */
  private hold(b: Batch): void {
    if (this.held === b && this.on === this.solid) return; const g = this.g; const s = this.solid; const lay = () => { g.bindBuffer(g.ARRAY_BUFFER, b.buf); let o = 0; for (const k of ['p', 'n', 'c']) { const l = s.a[k]; if (l !== undefined && l >= 0) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 3, g.FLOAT, false, 36, o); } o += 12; } };
    if (this.on !== s) { if (this.on) { if (this.held) this.va?.bindVertexArrayOES(null); for (const k of Object.values(this.on.a)) g.disableVertexAttribArray(k); } g.useProgram(s.p); this.on = s; this.ready = false; }
    if (!this.va) lay(); else if (b.vao) this.va.bindVertexArrayOES(b.vao); else { b.vao = this.va.createVertexArrayOES(); this.va.bindVertexArrayOES(b.vao); lay(); } this.held = b;
  }
  begin(w: number, h: number, VP: M4, eye: V3, air: Air): void { const g = this.g; g.viewport(0, 0, w, h); this.VP = VP; this.eye = eye; this.air = air; g.disable(g.BLEND); g.depthMask(true); g.clearColor(air.fog[0], air.fog[1], air.fog[2], 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (this.held) { this.held = null; this.va?.bindVertexArrayOES(null); } if (this.on) for (const k of Object.values(this.on.a)) g.disableVertexAttribArray(k); this.on = null; this.ready = false; this.live = 0; }
  /** 하늘: hz 는 지평선 높이 (−1 아래 ~ 1 위) */
  heaven(top: V3, low: V3, hz: number, span: number): void { const g = this.g; g.depthMask(false); g.disable(g.CULL_FACE); g.bindBuffer(g.ARRAY_BUFFER, this.quad); this.use(this.sky, 2, [['p', 2]]); const u = this.sky.u; g.uniform3fv(u.a, top); g.uniform3fv(u.b, low); g.uniform1f(u.hz, hz); g.uniform1f(u.span, span); g.drawArrays(g.TRIANGLES, 0, 6); g.depthMask(true); g.enable(g.CULL_FACE); }
  water(z: number, a: V3, b: V3, t: number, cx: number, cy: number): void { const g = this.g; g.bindBuffer(g.ARRAY_BUFFER, this.seaBuf); const R = 90; const d: number[] = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x0 = cx - R + (i * R) / 3; const y0 = cy - R + (j * R) / 3; const s = R / 3; d.push(x0, y0, x0 + s, y0, x0 + s, y0 + s, x0, y0, x0 + s, y0 + s, x0, y0 + s); } g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.DYNAMIC_DRAW); const sea = this.rich ? this.sea : this.sea1; this.use(sea, 2, [['p', 2]]); const u = sea.u; g.uniformMatrix4fv(u.VP, false, this.VP); g.uniform1f(u.z, z); g.uniform3fv(u.eye, this.eye); g.uniform2f(u.fogR, this.air.near, this.air.far); g.uniform3fv(u.a, a); g.uniform3fv(u.b, b); g.uniform3fv(u.fogC, this.air.fog); g.uniform1f(u.t, t); g.drawArrays(g.TRIANGLES, 0, d.length / 2); }
  private ready = false;
  draw(b: Batch, m: M4, o: { paint?: V3; glow?: [number, number, number, number]; alpha?: number; /** 까만 테두리 두께 (테두리용 꼭짓점은 덩어리 뒤에 붙어 있다) */ line?: number } = {}): void {
    if (!b.n) return; const g = this.g; const u = this.solid.u; const w = this.was; this.hold(b); if (!this.ready) { g.uniformMatrix4fv(u.VP, false, this.VP); g.uniform3fv(u.sun, this.air.sun); g.uniform3fv(u.amb, this.air.amb); g.uniform3fv(u.eye, this.eye); g.uniform2f(u.fogR, this.air.near, this.air.far); g.uniform3fv(u.fogC, this.air.fog); this.ready = true; }
    // 앞의 것과 같은 값은 다시 안 보낸다
    const P = o.paint ?? PLAIN; const G = o.glow ?? DIM; const al = o.alpha ?? 1; const fat = (k: number) => { if (w.fat !== k) { w.fat = k; g.uniform1f(u.fat, k); } };
    g.uniformMatrix4fv(u.M, false, m); if (P[0] !== w.paint[0] || P[1] !== w.paint[1] || P[2] !== w.paint[2]) { w.paint = [P[0], P[1], P[2]]; g.uniform3fv(u.paint, P); } if (G[0] !== w.glow[0] || G[1] !== w.glow[1] || G[2] !== w.glow[2] || G[3] !== w.glow[3]) { w.glow = [G[0], G[1], G[2], G[3]]; g.uniform4fv(u.glow, G); } if (al !== w.alpha) { w.alpha = al; g.uniform1f(u.alpha, al); } if (al < 1) { g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); }
    fat(0); g.drawArrays(g.TRIANGLES, 0, b.n); this.live += b.n; if (o.line && al >= 1) { const ink = b.ink || b.n; g.cullFace(g.FRONT); fat(o.line); g.drawArrays(g.TRIANGLES, b.ink ? b.n : 0, ink); g.cullFace(g.BACK); this.live += ink; } if (al < 1) g.disable(g.BLEND);
  }
  /** 반투명 조각: 자리 3 · 색 4 · 둥글기 2 */
  smoke(d: Float32Array, n: number, add = false): void { if (!n) return; const g = this.g; g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, add ? g.ONE : g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); g.disable(g.CULL_FACE); g.bindBuffer(g.ARRAY_BUFFER, this.dyn); g.bufferData(g.ARRAY_BUFFER, d.subarray(0, n * 9), g.DYNAMIC_DRAW); this.use(this.soft, 9, [['p', 3], ['c', 4], ['u', 2]]); g.uniformMatrix4fv(this.soft.u.VP, false, this.VP); g.drawArrays(g.TRIANGLES, 0, n); g.depthMask(true); g.enable(g.CULL_FACE); g.disable(g.BLEND); }
  setFaces(c: TexImageSource): void { const g = this.g; g.bindTexture(g.TEXTURE_2D, this.tex); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); }
  /** 얼굴 팻말: 자리 3 · 그림 자리 2 */
  faces(d: number[]): void { if (!d.length) return; const g = this.g; g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.disable(g.CULL_FACE); g.bindTexture(g.TEXTURE_2D, this.tex); g.bindBuffer(g.ARRAY_BUFFER, this.dyn); g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.DYNAMIC_DRAW); this.use(this.face, 5, [['p', 3], ['u', 2]]); g.uniformMatrix4fv(this.face.u.VP, false, this.VP); g.uniform1i(this.face.u.T, 0); g.drawArrays(g.TRIANGLES, 0, d.length / 5); g.enable(g.CULL_FACE); g.disable(g.BLEND); }
  get triangles(): number { return this.live / 3; }
  free(): void { this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
}
/** 그림판을 연다. 3D 를 못 그리는 폰이면 null */
export function openGL(c: HTMLCanvasElement, smooth = true): Painter | null {
  try { const o = { antialias: smooth, alpha: false, depth: true, powerPreference: 'high-performance' } as WebGLContextAttributes; const g = (c.getContext('webgl', o) ?? c.getContext('experimental-webgl', o)) as WebGLRenderingContext | null; return g && typeof g.createShader === 'function' ? new Painter(g) : null; } catch (e) { console.warn('[탱크] 3D', e); return null; }
}
