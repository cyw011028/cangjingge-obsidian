const { VERT_SRC } = require('./drawing');

// 太极盘面与水墨纹理
const TAIJI_FRAG_SRC = `
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform float uScale;
uniform float uRadius;
uniform vec2 uCenter;
uniform vec2 uMousePx;
uniform float uHover;
uniform float uIsLight;
uniform float uZen;

float hash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + vec2(2.3, 7.1);
    a *= 0.48;
  }
  return v;
}

void main() {
  // 屏幕像素坐标（与 Canvas2D 左上角原点完全对齐）
  vec2 fragPx = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);

  // 正面视角下，像素与指针共用盘面半径，盘面深度与玉珠投影一致。
  float discPx = uRadius * uScale * (860.0 / 878.0);
  vec2 pn = (fragPx - uCenter) / discPx;
  vec2 pm = (uMousePx - uCenter) / discPx;
  float rad = length(pn);

  vec2 md = pn - pm;
  float mDist = length(md);
  float mWave = exp(-mDist * mDist * 5.2) * uHover;
  float mSwirl = mWave * 1.15;
  mat2 mRot = mat2(cos(mSwirl), -sin(mSwirl), sin(mSwirl), cos(mSwirl));
  vec2 wp = pm + mRot * md;

  // 域扭曲宋画水墨丝绸流场（覆盖全屏，让整个画面处处皆是流动的阴阳气韵）
  float t = uTime * 0.24;
  vec2 q = vec2(
    fbm(wp * 1.55 + vec2(t * 0.48, -t * 0.32)),
    fbm(wp * 1.55 + vec2(-t * 0.38, t * 0.44) + vec2(3.8, 1.9))
  );
  vec2 r = vec2(
    fbm(wp * 2.15 + q * 1.65 + vec2(t * 0.24, 2.4)),
    fbm(wp * 2.15 + q * 1.65 + vec2(6.2, -t * 0.28))
  );
  float f = fbm(wp * 1.85 + r * 1.45);
  float silk = pow(clamp(1.0 - abs(f - 0.5) * 3.2, 0.0, 1.0), 2.1);

  // ==================== 全屏延展阴阳螺旋水墨海（满屏阴阳流转！） ====================
  float outerAng = atan(pn.y, pn.x);
  // 与中心太极盘左白阳(x<0)、右黑阴(x>0)自然衔接，向外舒展为双臂水墨旋流
  float swirlPhase = outerAng - log(max(rad, 0.65)) * 1.05 + (q.x - 0.5) * 1.35 + (r.y - 0.5) * 0.65;
  float outerYangField = -cos(swirlPhase);
  float outerYang = smoothstep(-0.58, 0.58, outerYangField);
  float outerSeam = exp(-abs(outerYangField) * 6.5) * (1.0 - smoothstep(0.95, 3.8, rad));
  float outerBoost = mix(0.76, 1.0, uZen);

  // 深色玄夜墨玉模式：一侧月白青烟云岚，一侧松烟深潭墨韵，间以浅青水纹
  vec3 seaYangDark = mix(vec3(0.11, 0.16, 0.14), vec3(0.28, 0.34, 0.31), clamp(f * 1.15 + 0.08, 0.0, 1.0));
  seaYangDark += vec3(0.64, 0.87, 0.77) * silk * 0.10 + vec3(0.20, 0.68, 0.48) * silk * 0.08;
  vec3 seaYinDark = mix(vec3(0.015, 0.025, 0.024), vec3(0.052, 0.095, 0.098), clamp(f * 1.18, 0.0, 1.0));
  seaYinDark += vec3(0.10, 0.34, 0.44) * silk * 0.11;
  vec3 seaDark = mix(seaYinDark, seaYangDark, outerYang);
  seaDark += mix(vec3(0.20, 0.76, 0.54), vec3(0.64, 0.89, 0.80), 0.5 + 0.5 * sin(rad * 3.0 - uTime * 0.9)) * outerSeam * 0.24;

  // 浅色宣纸云白模式：一侧温润宣纸素白，一侧水墨淡青烟岚，尽显宋画留白与墨韵
  vec3 seaYangLight = mix(vec3(0.95, 0.93, 0.88), vec3(0.99, 0.98, 0.95), clamp(f * 1.1 + 0.1, 0.0, 1.0));
  vec3 seaYinLight = mix(vec3(0.72, 0.76, 0.74), vec3(0.84, 0.86, 0.83), clamp(f * 1.15, 0.0, 1.0));
  seaYinLight -= vec3(0.09, 0.10, 0.09) * silk * 0.35;
  vec3 seaLight = mix(seaYinLight, seaYangLight, outerYang);
  seaLight -= vec3(0.12, 0.09, 0.04) * outerSeam * 0.22;

  // 叠墨沿两股水势回旋，远处渐隐。细青水线和纸纹不参与镜头缩放。
  float wash = smoothstep(0.1, 0.96, f);
  float current = 2.0 * outerAng - 3.6 * log(max(rad, 0.65)) + 0.58 * (q.y - 0.5);
  float thread = 0.5 + 0.5 * cos(11.0 * current - uTime * 0.5);
  float glints = pow(thread, 9.0) * smoothstep(0.38, 0.95, wash) * (0.18 + 0.82 * outerYang);
  seaDark *= vec3(0.63, 0.80, 0.83);
  seaDark += vec3(0.095, 0.19, 0.16) * glints;
  seaDark += vec3(0.04, 0.07, 0.06) * pow(0.5 + 0.5 * sin(current), 5.0) * wash;
  seaLight -= vec3(0.14, 0.15, 0.15) * glints;
  vec3 seaCol = mix(seaDark, seaLight, uIsLight);
  // 中心外环柔光过渡与远角雅致晕染
  float outerAura = exp(-max(0.0, rad - 0.96) * 4.5) * (1.0 - smoothstep(0.95, 2.2, rad));
  seaCol += mix(vec3(0.18, 0.62, 0.44), vec3(0.62, 0.84, 0.77), 0.42) * outerAura * (uIsLight > 0.5 ? 0.10 : 0.22);
  seaCol += mix(vec3(0.64, 0.89, 0.80), vec3(0.95, 0.95, 0.90), outerYang) * mWave * 0.18;
  float edgeFade = (1.0 - smoothstep(0.9, 4.6, rad));
  float seaAlpha = (uIsLight > 0.5 ? 0.88 : 0.92) * (0.66 + 0.34 * edgeFade) * outerBoost;
  vec2 screen = 2.0 * fragPx / uRes - 1.0;
  float edge = smoothstep(0.42, 1.85, dot(screen, screen));
  seaCol *= 1.0 - mix(0.58, 0.08, uIsLight) * edge;
  float grain = (hash(floor(fragPx)) - 0.5) * 0.032;
  seaCol += grain;

  // 精确太极 S 形有向距离场（左白阳鱼上黑眼、右黑阴鱼下白眼）
  vec2 topEye = vec2(0.0, -0.5);
  vec2 botEye = vec2(0.0, 0.5);
  float dTopHalf = length(pn - topEye) - 0.5;
  float dBotHalf = length(pn - botEye) - 0.5;
  float dYangExact = min(pn.x, dTopHalf);
  dYangExact = max(dYangExact, -dBotHalf);
  float isYang = 1.0 - smoothstep(-0.012, 0.012, dYangExact);

  // 阳鱼材质：宋画宣纸水墨烟云 + 柔和月光水波
  vec3 yangDark = mix(vec3(0.62, 0.67, 0.64), vec3(0.94, 0.95, 0.92), clamp(f * 1.15 + 0.16, 0.0, 1.0));
  yangDark -= vec3(0.10, 0.12, 0.11) * pow(clamp(1.0 - f, 0.0, 1.0), 2.0) * 0.30;
  yangDark += vec3(0.87, 0.99, 0.94) * silk * 0.18 + vec3(0.28, 0.84, 0.62) * silk * 0.10;

  vec3 yangLight = mix(vec3(0.92, 0.90, 0.85), vec3(0.99, 0.98, 0.96), clamp(f * 1.12 + 0.16, 0.0, 1.0));
  yangLight -= vec3(0.07, 0.07, 0.06) * pow(clamp(1.0 - f, 0.0, 1.0), 2.2) * 0.22;
  yangLight += vec3(0.28, 0.61, 0.50) * silk * 0.10;

  vec3 yangCol = mix(yangDark, yangLight, uIsLight);

  // 阴鱼材质：松烟徽墨深潭 + 幽微青玉水波
  vec3 yinDark = mix(vec3(0.015, 0.024, 0.026), vec3(0.06, 0.11, 0.13), clamp(f * 1.25 - 0.12, 0.0, 1.0));
  yinDark += vec3(0.14, 0.42, 0.56) * silk * 0.18 + vec3(0.18, 0.72, 0.52) * pow(q.x, 3.0) * 0.18;

  vec3 yinLight = mix(vec3(0.05, 0.065, 0.07), vec3(0.14, 0.18, 0.20), clamp(f * 1.15, 0.0, 1.0));
  yinLight += vec3(0.22, 0.46, 0.52) * silk * 0.16;

  vec3 yinCol = mix(yinDark, yinLight, uIsLight);

  vec3 discCol = mix(yinCol, yangCol, isYang);
  discCol = min(discCol, vec3(0.97)) + grain + vec3(-0.008, 0.005, -0.005) * isYang;
  discCol *= 1.0 - 0.13 * smoothstep(0.80, 1.0, rad);

  // 中央 S 曲线银青玉翠太极气脉
  float sGlow = exp(-abs(dYangExact) * 26.0) * (1.0 - smoothstep(0.92, 1.02, rad));
  float sCore = exp(-abs(dYangExact) * 82.0) * (1.0 - smoothstep(0.94, 1.00, rad));
  float sFlow = 0.65 + 0.35 * sin(pn.y * 8.0 - uTime * 2.2 + f * 4.0);
  vec3 seamCol = mix(vec3(0.22, 0.86, 0.60), vec3(0.53, 0.91, 0.77), 0.5 + 0.5 * sin(pn.y * 3.5 + uTime * 0.8));
  discCol += seamCol * sGlow * 0.50 * sFlow;
  discCol += vec3(0.81, 0.98, 0.93) * sCore * 0.58;

  // 双太极鱼眼星门底座：柔和融入黑子/白子核石的底层辉光
  float dEyeTop = length(pn - topEye);
  float dEyeBot = length(pn - botEye);

  float topWell = exp(-dEyeTop * dEyeTop * 46.0);
  float topRing = exp(-abs(dEyeTop - 0.145) * 38.0);
  discCol = mix(discCol, vec3(0.03, 0.05, 0.045), topWell * 0.58);
  discCol += vec3(0.53, 0.91, 0.77) * topRing * 0.72;

  float botWell = exp(-dEyeBot * dEyeBot * 46.0);
  float botRing = exp(-abs(dEyeBot - 0.145) * 38.0);
  discCol = mix(discCol, vec3(0.90, 0.96, 0.98), botWell * 0.52);
  discCol += vec3(0.38, 0.88, 0.82) * botRing * 0.75;

  // 鼠标互动液态银青涟漪
  discCol += mix(vec3(0.53, 0.91, 0.77), vec3(0.98, 0.97, 0.92), isYang) * mWave * 0.25;

  // 银青玉翠外环倒角高光
  float rim = exp(-abs(rad - 0.988) * 62.0);
  float rimAngleLight = 0.58 + 0.42 * sin(atan(pn.y, pn.x) + uTime * 0.5 + 1.2);
  discCol += mix(vec3(0.52, 0.82, 0.72), vec3(0.98, 0.96, 0.90), isYang * 0.65) * rim * (0.74 * rimAngleLight);

  // 圆盘与满屏阴阳水墨海无缝融合
  float discMask = 1.0 - smoothstep(0.988, 1.008, rad);
  float discAlpha = discMask * 0.985;

  vec3 outRgb = mix(seaCol, discCol, discMask);
  float outA = max(seaAlpha, discAlpha);
  gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0) * outA, outA);
}
`;

class TaijiWebGLDisc {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.u = {};
    this.init();
  }

  init() {
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    } catch {
      gl = null;
    }
    if (!gl) return;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, TAIJI_FRAG_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    this.gl = gl;
    this.program = prog;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.discBuffer = buf;
    const loc = this.discLoc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uTime', 'uScale', 'uRadius', 'uCenter', 'uMousePx', 'uHover', 'uIsLight', 'uZen']
      .forEach(name => { this.u[name] = gl.getUniformLocation(prog, name); });
  }

  render(params) {
    if (!this.gl || !this.program) return false;
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.discBuffer);
    gl.enableVertexAttribArray(this.discLoc);
    gl.vertexAttribPointer(this.discLoc,2,gl.FLOAT,false,0,0);
    const u = this.u;
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uTime, params.time);
    gl.uniform1f(u.uScale, params.scale * dpr);
    gl.uniform1f(u.uRadius, params.radius);
    gl.uniform2f(u.uCenter, params.cx * dpr, params.cy * dpr);
    gl.uniform2f(u.uMousePx, params.mouseX * dpr, params.mouseY * dpr);
    gl.uniform1f(u.uHover, params.hover);
    gl.uniform1f(u.uIsLight, params.isLight ? 1.0 : 0.0);
    gl.uniform1f(u.uZen, params.zenMode ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  destroy() {
    if (this.gl) {
      const ext = this.gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }
  }
}

module.exports = { TaijiWebGLDisc };
