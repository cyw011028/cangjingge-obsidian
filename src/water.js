const { TAU, VERT_SRC, halo, hexToRgb01, rim, silverGradient, spot, taijiPearl } = require('./drawing');

// 四景的水墨扰动与字帖下方的水面
const FRAG_SRC = `
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec2 uVel;
uniform float uHover;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uBaseOpacity;
uniform float uIntensity;
uniform float uPerturb;
uniform float uSeed;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.50;
  }
  return v;
}

float particleLayer(vec2 uv, float scale, float t, float seedOffset) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float h = hash(id + seedOffset);
  vec2 offset = vec2(
    sin(t * (0.7 + h * 1.4) + h * 6.2831),
    cos(t * (0.6 + h * 1.2) + h * 12.566)
  ) * 0.34;
  float d = length(f - offset);
  float radius = mix(0.035, 0.095, fract(h * 19.31));
  float spark = smoothstep(radius, 0.0, d);
  float twinkle = 0.55 + 0.45 * sin(t * 2.4 + h * 25.0);
  return spark * spark * twinkle * step(0.42, h);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 m = vec2((uMouse.x - 0.5) * aspect, uMouse.y - 0.5);

  vec2 diff = p - m;
  float dist = length(diff);
  float influence = exp(-dist * dist * 5.2) * uHover * uPerturb;
  float swirlAngle = influence * 1.65;
  mat2 swirl = mat2(cos(swirlAngle), -sin(swirlAngle), sin(swirlAngle), cos(swirlAngle));
  vec2 warpedP = m + swirl * diff - uVel * influence * 0.24;

  float t = uTime * 0.32 + uSeed * 7.3;

  vec2 q = vec2(
    fbm(warpedP * 1.9 + vec2(t * 0.55, -t * 0.32)),
    fbm(warpedP * 1.9 + vec2(-t * 0.41, t * 0.48) + vec2(4.2, 1.8))
  );
  vec2 r = vec2(
    fbm(warpedP * 2.3 + q * (1.85 * uIntensity) + vec2(t * 0.28, 2.7)),
    fbm(warpedP * 2.3 + q * (1.85 * uIntensity) + vec2(8.1, -t * 0.34))
  );
  float f = fbm(warpedP * 1.7 + r * (1.65 * uIntensity));

  float rightBloom = smoothstep(0.04, 0.94, uv.x + (r.x - 0.5) * 0.42);
  float mixAB = clamp(smoothstep(0.24, 0.78, f + (q.y - 0.46) * 0.48), 0.0, 1.0);
  vec3 vibrant = mix(uColorA, uColorB, mixAB);
  vec3 leftShade = mix(vec3(0.03, 0.04, 0.06), uColorC * 0.55, 0.65);
  vec3 fluid = mix(leftShade, vibrant, clamp(rightBloom * 0.94 + f * 0.24, 0.0, 1.0));

  float ridge = pow(clamp(1.0 - abs(f - 0.52) * 3.1, 0.0, 1.0), 2.4);
  fluid += mix(uColorA, vec3(1.0), 0.45) * ridge * (0.24 * uIntensity);

  vec2 pUv = vec2(uv.x * aspect, uv.y) + (q - 0.5) * 0.24 + (r - 0.5) * 0.16;
  pUv += (warpedP - p) * 0.95;
  float pts = 0.0;
  pts += particleLayer(pUv, 10.5, uTime * 0.9, uSeed + 1.1) * 0.85;
  pts += particleLayer(pUv + vec2(0.37, 0.61), 17.0, uTime * 1.25, uSeed + 5.7) * 0.65;
  pts += particleLayer(pUv - vec2(0.21, 0.19), 26.0, uTime * 1.55, uSeed + 11.3) * 0.42;

  float mouseGlow = exp(-dist * dist * 7.5) * uHover;
  vec3 particleColor = mix(mix(uColorA, uColorB, 0.45), vec3(1.0), 0.55);
  fluid += particleColor * pts * (0.72 + mouseGlow * 0.95) * clamp(uIntensity, 0.4, 1.6);
  fluid += mix(uColorA, vec3(1.0), 0.35) * mouseGlow * 0.14;

  vec3 baseGlass = mix(vec3(.03,.08,.07),uColorC,.55);
  float fluidMix = mix(0.92, 0.28, uBaseOpacity * uBaseOpacity);
  vec3 finalCol = mix(baseGlass, fluid, fluidMix);

  float topSheen = smoothstep(0.84, 1.0, uv.y) * 0.10;
  finalCol += vec3(topSheen);

  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

class FluidCardEngine {
  constructor(canvas, getConfig, seed) {
    this.canvas = canvas;
    this.getConfig = getConfig;
    this.seed = seed;
    this.time = seed * 3.1;
    this.mouse = { x: 0.72, y: 0.52, tx: 0.72, ty: 0.52, vx: 0, vy: 0 };
    this.hover = 0;
    this.targetHover = 0;
    this.gl = null;
    this.ctx2d = null;
    this.program = null;
    this.uniforms = {};
    this.particles2d = [];
    this.initContext();
  }

  initContext() {
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    } catch {
      gl = null;
    }
    if (gl) {
      const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          this.gl = gl;
          this.program = prog;
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, 'aPos');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          ['uRes', 'uTime', 'uMouse', 'uVel', 'uHover', 'uColorA', 'uColorB', 'uColorC', 'uBaseOpacity', 'uIntensity', 'uPerturb', 'uSeed']
            .forEach(name => { this.uniforms[name] = gl.getUniformLocation(prog, name); });
          return;
        }
      }
    }
    this.ctx2d = this.canvas.getContext('2d');
    this.particles2d = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 73 + this.seed * 31) % 100) / 100,
      y: ((i * 41 + this.seed * 19) % 100) / 100,
      r: 1 + (i % 3) * 0.7,
      vx: ((i % 7) - 3) * 0.0004,
      vy: (((i * 3) % 7) - 3) * 0.0004,
    }));
  }

  compile(gl, type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  resize() {
    const cfg = this.getConfig();
    const dpr = cfg.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.8) : 1.0;
    const w = Math.max(2, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  setPointer(nx, ny, active) {
    this.targetHover = active ? 1 : 0;
    if (active) {
      this.mouse.vx = (nx - this.mouse.tx) * 2.2;
      this.mouse.vy = (ny - this.mouse.ty) * 2.2;
      this.mouse.tx = nx;
      this.mouse.ty = ny;
    }
  }

  render(dt) {
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return;
    this.resize();
    const cfg = this.getConfig();
    const speed = Number(cfg.speed ?? 0.85);
    this.time += dt * speed;
    this.hover += (this.targetHover - this.hover) * Math.min(1, dt * 8);
    this.mouse.x += (this.mouse.tx - this.mouse.x) * Math.min(1, dt * 10);
    this.mouse.y += (this.mouse.ty - this.mouse.y) * Math.min(1, dt * 10);
    this.mouse.vx *= Math.pow(0.08, dt);
    this.mouse.vy *= Math.pow(0.08, dt);

    if (this.gl && this.program) {
      const gl = this.gl;
      const u = this.uniforms;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.program);
      const a = hexToRgb01(cfg.colorA);
      const b = hexToRgb01(cfg.colorB);
      const c = hexToRgb01(cfg.colorC);
      gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform2f(u.uMouse, this.mouse.x, 1.0 - this.mouse.y);
      gl.uniform2f(u.uVel, this.mouse.vx, -this.mouse.vy);
      gl.uniform1f(u.uHover, this.hover);
      gl.uniform3f(u.uColorA, a[0], a[1], a[2]);
      gl.uniform3f(u.uColorB, b[0], b[1], b[2]);
      gl.uniform3f(u.uColorC, c[0], c[1], c[2]);
      gl.uniform1f(u.uBaseOpacity, Number(cfg.baseOpacity ?? 0.1));
      gl.uniform1f(u.uIntensity, Number(cfg.intensity ?? 1.0));
      gl.uniform1f(u.uPerturb, Number(cfg.perturb ?? 1.1));
      gl.uniform1f(u.uSeed, this.seed);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    if (this.ctx2d) {
      const ctx = this.ctx2d;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, cfg.colorC);
      grad.addColorStop(0.55, cfg.colorA);
      grad.addColorStop(1, cfg.colorB);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (const p of this.particles2d) {
        p.x = (p.x + p.vx * speed + 1) % 1;
        p.y = (p.y + p.vy * speed + 1) % 1;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  destroy() {
    if (this.gl) {
      const ext = this.gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }
  }
}

// 水面的两仪和玉珠共用一台透视相机。绘制和点击都取同一组投影坐标。
class StageAmbientParticles {
  constructor(canvas) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.nodes=[];
    this.phase=0;
  }

  resize(w,h) {
    this.w=w; this.h=h;
    const dpr=Math.min(2,window.devicePixelRatio || 1);
    this.canvas.width=Math.round(w*dpr);
    this.canvas.height=Math.round(h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.rx=Math.min(w*.382,h*.74);
    this.ry=Math.min(h*.103,this.rx*.28);
    this.cx=w/2;
    this.cy=h*.713;
  }

  project(x,depth,z=0) {
    const k=1/(1-.15*depth);
    return {x:this.cx+this.rx*x*k,y:this.cy+(this.ry*depth-z)*k,k};
  }

  place(node,angle) {
    const p=this.project(Math.sin(angle),Math.cos(angle),2);
    Object.assign(node,p);
    node.button.style.transform=`translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%)`;
  }

  // 墨迹从纸边掠过，尾部散开。和字形分层，墨点不遮盖正在阅读的标题。
  turn(direction) {
    this.sweep={time:0,direction:direction<0?-1:1};
  }

  scatter(c,w,h,dt){
    const sweep=this.sweep;
    if(!sweep)return;
    sweep.time+=dt;
    const t=Math.min(1,sweep.time/.98),side=sweep.direction;
    if(t===1){this.sweep=null;return;}
    const u=1-(1-t)**2,fade=Math.sin(Math.PI*t);
    c.save();
    if(side<0){c.translate(w,0);c.scale(-1,1);}
    for(let i=0;i<31;i++){
      const s=(i+1)/32;
      const y=h*(.467+.084*s);
      const x=w*(.062+.88*u);
      const len=w*(.13+.33*(1-t))*(.85+.14*Math.sin(i*.7));
      c.beginPath();
      c.moveTo(x-len,y+.06*h*(1-t));
      c.bezierCurveTo(x-len*.66,y-h*.103,x-len*.19,y+.047*h,x,y-.07*h*Math.sin(3*u));
      c.lineWidth=.45+2.5*Math.sin(s*Math.PI)**4;
      c.globalAlpha=fade*(.18+.41*Math.sin(i*1.82)**2);
      c.strokeStyle=i%7===0?'#c0ebd7':i%5===0?'#488979':'#0a2421';c.stroke();
    }
    for(let i=1;i<=55;i++){
      const age=(u-i*.007);
      if(age<0)continue;
      const x=w*(.079+.86*age+.032*t*Math.cos(24*i));
      const y=h*(.521-.065*Math.sin(age*3)+t*.185*Math.sin(i*7.7)+.045*Math.cos(i*2.4));
      c.globalAlpha=fade*(.25+.65*Math.cos(i*3.1)**2);
      spot(c,x,y,(.5+(i%9===0?2.9:1.36))*Math.sin(t*Math.PI)**.5,i%4?'#11362e':'#bcf3de');
    }
    c.beginPath();
    c.globalAlpha=.8*(1-t);
    c.ellipse(w/2,h*.707,this.rx*(.18+.89*u),this.ry*(.18+.89*u),0,0,TAU);
    c.strokeStyle='#d0fff1';c.lineWidth=1.65-t;c.stroke();
    c.restore();
  }

  petals(c,w,h,t){
    for(let i=0;i<7;i++){
      const v=(i*.327+t*.039)%1;
      const a=t*.85+i*.93;
      const x=(i%2?.84:.06)+.09*Math.sin(a*.69)+v*.088;
      c.save();
      c.translate(x*w,(v*.81+.067)*h);
      c.rotate(a);
      c.scale(Math.min(w/630,1.34),Math.sin(a*.91)*.86);
      c.globalAlpha=.76*Math.sin(v*Math.PI);
      const tint=c.createLinearGradient(-5,0,5,2);
      tint.addColorStop(0,'#fff2ef'); tint.addColorStop(1,'#db7998');
      c.fillStyle=tint;
      c.beginPath();c.moveTo(5,0);
      c.bezierCurveTo(1,-4,-5,-4,-4,-.6);
      c.quadraticCurveTo(-6,3,-2,3);
      c.quadraticCurveTo(2,3,5,0);c.fill();c.restore();
    }
  }

  render(t,dt,pool) {
    const {ctx:c,w,h,cx,cy,rx,ry,nodes}=this;
    if (!w || !h) return;
    c.clearRect(0,0,w,h);
    pool?.swim(this,t);
    if (!nodes.length) return;
    if (t && !nodes.some(p=>p.hover)) this.phase+=dt*.27;
    const spin=this.phase-.92;
    this.petals(c,w,h,t);
    c.save();
    for(let i=0;i<54;i++){
      const x=(i*79%101)/101*w+Math.sin(t*.36+i)*9;
      const y=((i*.31-t*.006)%1+1)%1*h;
      spot(c,x,y,.46+i%4*.2,`rgba(217,255,242,${.22+.16*Math.sin(t*1.18+i*1.3)})`);
    }
    c.save();
    c.translate(cx,cy);
    c.scale(1,ry/rx);
    halo(c,0,0,rx*1.26,'#98e4ca59','#77e2c42e');
    c.restore();
    const polar=(a,r=1)=>this.project(r*Math.sin(a),r*Math.cos(a));
    function trace(start,end,r,n=90) {
      for(let i=0;i<=n;i++){
        const p=polar(start+(end-start)*i/n,r);
        c.lineTo(p.x,p.y);
      }
    }
    const stroke=(color,width)=>{
      c.strokeStyle=color; c.lineWidth=width; c.stroke();
    };
    // 内圈阴阳鱼由两个半径相等的弧面相接，旋转时保持阴阳鱼眼的透视。
    const radius=.691, half=radius/2;
    const ca=Math.cos(spin),sa=Math.sin(spin);
    const orient=(x,y)=>this.project(ca*x+sa*y,ca*y-sa*x);
    function crest(dir){
      for(let i=0;i<=40;i++){
        const a=Math.PI*i/40;
        const p=orient(dir*half*Math.sin(a),half*(dir+Math.cos(a)));
        c.lineTo(p.x,p.y);
      }
    }
    c.beginPath();trace(0,TAU,radius);c.closePath();
    const deep=c.createLinearGradient(cx,cy-ry,cx,cy+ry);
    deep.addColorStop(0,'#06282775');deep.addColorStop(1,'#011c1cc4');
    c.fillStyle=deep;c.fill();
    c.beginPath();crest(1);crest(-1);trace(spin+Math.PI,spin+TAU,radius,55);c.closePath();
    const jade=c.createLinearGradient(cx-rx*.32,cy-ry,cx+rx*.22,cy+ry);
    jade.addColorStop(0,'#e0eee8c4');jade.addColorStop(.48,'#c0ebd7ae');jade.addColorStop(1,'#7bcfa6a1');
    c.fillStyle=jade;c.fill();
    stroke('#c9f6e6b5',1);
    for(const [r,color,lw] of [[radius,'#eafff8c9',1.05],[.723,'#b6f0db59',.72],[.922,'#87dfc376',.76],[1,'#acf2dba4',1.1],[1.088,'#8ddbc94a',.74]]){
      c.beginPath(); trace(0,TAU,r); c.closePath(); stroke(color,lw);
    }
    c.beginPath();
    for(let i=0;i<96;i++) {
      const angle=TAU*i/96+spin*.42;
      const a=polar(angle,.939),b=polar(angle,i%4?.954:.982);
      c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);
    }
    stroke('#cffae67f',.85);
    // 沿水面运动的一对鱼眼和从鱼尾散去的涟漪。
    for (const side of [-1,1]) {
      const eye=orient(0,side*half);
      const r=Math.min(9,Math.max(4,rx*.039))*eye.k;
      for(let j=0;j<2;j++){
        const u=(this.phase*.76+j*.5)%1;
        c.beginPath(); c.ellipse(eye.x,eye.y,r*(1.3+u*3.8),r*(.48+1.4*u),0,0,TAU);
        stroke(`rgba(201,251,233,${.72*(1-u)})`,.8);
      }
      if(side===-1) halo(c,eye.x,eye.y-r*.32,r*3.5,'#d6fff0c5','#baffea4a');
      taijiPearl(c,eye.x,eye.y-r*.35,r,side===-1);
      const a=(side===1?0:Math.PI)-spin*1.43;
      for(let j=0;j<=20;j++) {
        const p=polar(a-j*.022,1.038);
        c.beginPath();spot(c,p.x,p.y,.35+1.36*(1-j/21),`rgba(192,255,233,${.93*(1-j/21)})`);
        if(!j) halo(c,p.x,p.y,10,'#d9fff0dc','#96ffda48');
      }
    }
    if(t) this.scatter(c,w,h,dt);
    for(const p of nodes){
      const {x,y,k,color,focus,hover,alpha}=p;
      const r=(4.4+focus*3.6+(hover?2:0))*k;
      c.globalAlpha=alpha;
      c.beginPath();
      c.ellipse(x,y+r*.82,r*1.64,r*.415,0,0,TAU);
      c.fillStyle='#0213108a'; c.fill();
      if(focus>.1 || hover){
        halo(c,x,y,r*3.7,'#c2ffe8dd','#7bfdcc60');
        rim(c,x,y,r+4+.85*Math.sin(t*1.9),'#d4ffedda',1.1);
        rim(c,x,y,r+7.7,'#b5f7e572',.85);
      }
      if(focus>.85){
        taijiPearl(c,x,y,r,true);
      }else{
        const g=c.createRadialGradient(x-r*.3,y-r*.42,.15,x,y,r);
        g.addColorStop(0,'#f3fffb');g.addColorStop(.39,color);g.addColorStop(.81,'#1a605c');g.addColorStop(1,'#062522');
        spot(c,x,y,r,g);
        rim(c,x,y,r,silverGradient(c,x,y,r),.95);
      }
    }
    c.restore();
  }
}

module.exports = { FluidCardEngine, StageAmbientParticles };
