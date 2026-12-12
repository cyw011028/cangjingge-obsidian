const { TaijiWebGLDisc } = require('./taiji');
const { InkStage } = require('./koi');
const { EARTHLY_BRANCHES, GRAPH_CLUSTER_COLORS, TAU, XIANTIAN_BAGUA, halo, inkLine, rim, silverGradient, spot, taijiPearl } = require('./drawing');

// 节点排布、连线和指针选择
// 盘外既不属阴也不属阳。按实际 S 形分界留出星珠与外沿的间距。
function fitsFish(x, y, R, yang) {
  if (x * x + y * y > (R * 0.90) ** 2) return false;
  const r = R / 2;
  const seam = Math.max(Math.min(x, Math.hypot(x, y + r) - r), r - Math.hypot(x, y - r));
  return yang ? seam < -8 : seam > 8;
}

class TaijiGraph3DEngine {
  constructor(canvas, glCanvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.glDisc = glCanvas ? new TaijiWebGLDisc(glCanvas) : null;
    this.callbacks = callbacks;
    this.showPulses = true;
    this.zenMode = false;
    this.filterGroup = 'all';
    this.searchQuery = '';
    this.selectedPath = null;
    this.hoveredPath = null;

    this.mousePx = { x: 0, y: 0 };
    this.mouseHover = 0;
    this.targetMouseHover = 0;

    this.R = 266;
    this.nodes = [];
    this.edges = [];
    this.nodeMap = new Map();
    this.neighborMap = new Map();
    this.stars = Array.from({ length: 110 }, (_, i) => ({
      x: ((i * 31.7 + 13) % 100) / 100,
      y: ((i * 53.3 + 29) % 100) / 100,
      r: 0.45 + (i % 4) * 0.32,
      p: i * 0.85,
    }));

    this.koiFish = [];
    for (const side of [0, 1]) {
      const tone = side ? 'white' : 'ink';
      for (let i = 0; i < 5; i++) {
        const eye = i < 2;
        this.koiFish.push({
          zone: 'inner', side, eye, tone: i === 3 ? 'celadon' : tone,
          phase: eye ? i * Math.PI : (i - 2) * Math.PI * 2 / 3 + 0.7,
          speed: eye ? 0.31 : -0.215, size: [1.16, 0.78, 0.66, 0.82, 0.58][i],
          crown: i === 0 || i === 4, wobble: i * 2.2 + side * 0.8,
        });
      }
      for (let i = 0; i < 6; i++) {
        const school = Math.floor(i / 2);
        this.koiFish.push({
          zone: 'outer', side, tone: ['white','celadon','ink','white','celadon','ink'][i],
          phase: school * Math.PI / 3 + (i % 2) * 0.225 + 0.23,
          lane: [0.96, 0.80, 0.66, 0.90, 0.84, 0.70][i],
          speed: 0.115, size: [1.44, 0.86, 1.16, 0.94, 1.30, 0.82][i],
          crown: i === 0 || i === 2, wobble: 0.7 + i * 2.4 + side * 1.2,
        });
      }
    }
    this.ripples = [];
    this.rippleClock = 0;
    this.stage = this.glDisc?.gl ? new InkStage(this.glDisc.gl) : null;

    this.projected = [];
    this.labelBoxes = [];
    this.buildTaijiGeometry();
    this.bindEvents();
  }

  buildTaijiGeometry() {
    const R = this.R;
    const r2 = R * 0.5;
    const N = 48;
    // 左白阳鱼闭合轮廓（3D z=-18）
    const yangPts = [];
    for (let i = 0; i <= N; i++) {
      const a = -Math.PI / 2 - (Math.PI * i) / N; // top -> left -> bottom
      yangPts.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    for (let i = 1; i <= N / 2; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / (N / 2); // bottom -> left curve -> center
      yangPts.push([Math.cos(a) * r2, r2 + Math.sin(a) * r2]);
    }
    for (let i = 1; i < N / 2; i++) {
      const a = Math.PI / 2 - (Math.PI * i) / (N / 2); // center -> right curve -> top
      yangPts.push([Math.cos(a) * r2, -r2 + Math.sin(a) * r2]);
    }

    // 右黑阴鱼闭合轮廓
    const yinPts = [];
    for (let i = 0; i <= N; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / N; // top -> right -> bottom
      yinPts.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    for (let i = 1; i <= N / 2; i++) {
      const a = Math.PI / 2 + (Math.PI * i) / (N / 2); // bottom -> left curve -> center
      yinPts.push([Math.cos(a) * r2, r2 + Math.sin(a) * r2]);
    }
    for (let i = 1; i < N / 2; i++) {
      const a = Math.PI / 2 - (Math.PI * i) / (N / 2); // center -> right curve -> top
      yinPts.push([Math.cos(a) * r2, -r2 + Math.sin(a) * r2]);
    }

    // 中央 S 曲线
    const sCurve = [];
    for (let i = 0; i <= N / 2; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / (N / 2);
      sCurve.push([Math.cos(a) * r2, -r2 + Math.sin(a) * r2]);
    }
    for (let i = 1; i <= N / 2; i++) {
      const a = -Math.PI / 2 - (Math.PI * i) / (N / 2);
      sCurve.push([Math.cos(a) * r2, r2 + Math.sin(a) * r2]);
    }

    // 外圈星盘
    const outerRing = [];
    for (let i = 0; i <= 72; i++) {
      const a = (Math.PI * 2 * i) / 72;
      outerRing.push([Math.cos(a) * R * 1.11, Math.sin(a) * R * 1.11]);
    }

    this.taijiGeo = { yangPts, yinPts, sCurve, outerRing };
  }

  setData(notes, links) {
    this.nodeMap.clear();
    this.neighborMap.clear();
    const degree = new Map();
    const validPaths = new Set(notes.map(n => n.path));

    const edgeSet = new Set();
    const cleanEdges = [];
    for (const e of links || []) {
      if (!validPaths.has(e.source) || !validPaths.has(e.target) || e.source === e.target) continue;
      const key = e.source < e.target ? `${e.source}||${e.target}` : `${e.target}||${e.source}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      cleanEdges.push({ source: e.source, target: e.target });
      degree.set(e.source, (degree.get(e.source) || 0) + 1);
      degree.set(e.target, (degree.get(e.target) || 0) + 1);
      if (!this.neighborMap.has(e.source)) this.neighborMap.set(e.source, new Set());
      if (!this.neighborMap.has(e.target)) this.neighborMap.set(e.target, new Set());
      this.neighborMap.get(e.source).add(e.target);
      this.neighborMap.get(e.target).add(e.source);
    }

    const coreNames = new Set(['记忆索引', '项目索引', '长期偏好与决策', '维护流程', '聊天索引']);
    const R = this.R;

    const yangNodes = [];
    const yinNodes = [];

    this.nodes = notes.map((note, idx) => {
      const deg = degree.get(note.path) || 0;
      const isCore = coreNames.has(note.title);
      let group = note.category;
      let colorKey = 'projects';
      let side = 'yang';

      if (note.title === '记忆索引') {
        group = 'core';
        colorKey = 'coreYang';
        side = 'yang-eye';
      } else if (note.title === '聊天索引') {
        group = 'core';
        colorKey = 'coreYin';
        side = 'yin-eye';
      } else if (isCore) {
        group = 'core';
        colorKey = 'coreYang';
        side = 'yang';
      } else if (note.category === 'projects') {
        colorKey = 'projects';
        side = 'yang';
      } else if (note.category === 'review') {
        colorKey = 'review';
        side = 'yang';
      } else if (note.category === 'today') {
        colorKey = 'today';
        side = 'yin';
      } else {
        colorKey = note.source === 'antigravity' ? 'archiveAgy' : 'archiveCodex';
        side = 'yin';
      }

      const baseSize = side.includes('eye')
        ? 22.0
        : isCore
          ? 8.2
          : note.category === 'projects'
            ? 6.4 + Math.min(2.6, deg * 0.20)
            : note.category === 'today' || note.category === 'review'
              ? 5.0 + Math.min(2.0, deg * 0.16)
              : 3.4 + Math.min(1.6, deg * 0.16);

      const n = {
        path: note.path,
        title: note.title,
        note,
        group,
        colorKey,
        side,
        deg,
        size: baseSize,
        taijiPos: { x: 0, y: 0, z: 22 },
        x: 0, y: 0, z: 0,
        idx,
      };
      this.nodeMap.set(note.path, n);
      if (side === 'yang') yangNodes.push(n);
      else if (side === 'yin') yinNodes.push(n);
      return n;
    });

    // 1. 围绕「黑子 (0, -R/2)」与「白子 (0, +R/2)」两颗中心子呈向心星环排布，严格落在阴阳鱼内
    const sampleOrbitalPoints = (wantYang, count, centerY) => {
      const pts = [];
      const otherY = -centerY;
      const rings = wantYang
        ? [{ r: 78, n: 6 }, { r: 128, n: 10 }, { r: 176, n: 14 }, { r: 222, n: 18 }]
        : [{ r: 70, n: 12 }, { r: 112, n: 18 }, { r: 152, n: 24 }, { r: 192, n: 30 }, { r: 230, n: 34 }];
      for (const ring of rings) {
        if (pts.length >= count) break;
        const offset = wantYang ? -Math.PI * 0.65 : Math.PI * 0.35;
        for (let i = 0; i < ring.n && pts.length < count; i++) {
          const a = offset + (Math.PI * 2 * i) / ring.n;
          const x = Math.cos(a) * ring.r;
          const y = centerY + Math.sin(a) * ring.r;
          if (!fitsFish(x, y, R, wantYang)) continue;
          if (Math.hypot(x, y - centerY) < 62) continue;
          if (Math.hypot(x, y - otherY) < 58) continue;
          pts.push({ x, y });
        }
      }
      // 不足时用黄金角在对应鱼腹内兜底补齐
      const golden = Math.PI * (3 - Math.sqrt(5));
      let k = 1;
      for (let attempt = 0; pts.length < count && attempt < 4000; attempt++, k++) {
        const rad = R * 0.88 * Math.sqrt(((k % 97) / 97) * 0.92 + 0.06);
        const x = Math.cos(k * golden) * rad;
        const y = Math.sin(k * golden) * rad;
        if (!fitsFish(x, y, R, wantYang)) continue;
        if (Math.hypot(x, y - centerY) < 62 || Math.hypot(x, y - otherY) < 58) continue;
        pts.push({ x, y });
      }
      // 轻度松弛防碰撞，同时保持围绕对应中心子的向心秩序
      for (let iter = 0; iter < 42; iter++) {
        for (let i = 0; i < pts.length; i++) {
          let fx = 0, fy = 0;
          for (let j = 0; j < pts.length; j++) {
            if (i === j) continue;
            const dx = pts[i].x - pts[j].x;
            const dy = pts[i].y - pts[j].y;
            const d = Math.hypot(dx, dy) || 0.1;
            const minGap = wantYang ? 50 : 31;
            if (d < minGap) {
              const push = (minGap - d) * 0.28;
              fx += (dx / d) * push;
              fy += (dy / d) * push;
            }
          }
          const nx = pts[i].x + fx;
          const ny = pts[i].y + fy;
          if (fitsFish(nx, ny, R, wantYang) && Math.hypot(nx, ny - centerY) >= 60 && Math.hypot(nx, ny - otherY) >= 56) {
            pts[i].x = nx;
            pts[i].y = ny;
          }
        }
      }
      return pts;
    };

    const yangSlots = sampleOrbitalPoints(true, yangNodes.length, -R * 0.5);
    const yinSlots = sampleOrbitalPoints(false, yinNodes.length, R * 0.5);

    // 阳鱼与阴鱼节点保持对称和谐的 3D 悬浮高度（z=+4..+14），阴阳均衡不偏坠
    yangNodes.sort((a, b) => (a.group === 'core' ? -1 : 1) - (b.group === 'core' ? -1 : 1) || (b.deg - a.deg));
    yangSlots.sort((a, b) => Math.hypot(a.x, a.y + R * 0.5) - Math.hypot(b.x, b.y + R * 0.5));
    yangNodes.forEach((n, i) => {
      const s = yangSlots[i] || { x: -R * 0.45, y: -20 + i * 10 };
      const lift = n.group === 'core' ? 12 : (n.group === 'projects' ? 9 : 5);
      n.taijiPos = { x: s.x, y: s.y, z: lift + (i % 3) * 2.0 };
    });

    yinNodes.sort((a, b) => (a.group === 'today' ? -1 : 1) - (b.group === 'today' ? -1 : 1) || (b.deg - a.deg));
    yinSlots.sort((a, b) => Math.hypot(a.x, a.y - R * 0.5) - Math.hypot(b.x, b.y - R * 0.5));
    yinNodes.forEach((n, i) => {
      const s = yinSlots[i] || { x: R * 0.45, y: 20 - i * 4 };
      const lift = n.group === 'today' ? 10 : 5;
      n.taijiPos = { x: s.x, y: s.y, z: lift + (i % 3) * 2.0 };
    });

    // 黑子（阳中玄核）与白子（阴中明核）100% 像素锁死在太极双鱼眼中心（z=-18，与 WebGL 太极平面严格同面！）
    this.nodes.forEach(n => {
      if (n.side === 'yang-eye') n.taijiPos = { x: 0, y: -R * 0.5, z: -18 };
      else if (n.side === 'yin-eye') n.taijiPos = { x: 0, y: R * 0.5, z: -18 };
    });

    const yangEyeNode = this.nodes.find(n => n.side === 'yang-eye');
    const yinEyeNode = this.nodes.find(n => n.side === 'yin-eye');
    this.nodes.forEach(n => {
      Object.assign(n,n.taijiPos);
    });

    // 确保黑白双子之间存在贯通阴阳的母脉连线
    if (yangEyeNode && yinEyeNode) {
      const kBridge = yangEyeNode.path < yinEyeNode.path ? `${yangEyeNode.path}||${yinEyeNode.path}` : `${yinEyeNode.path}||${yangEyeNode.path}`;
      if (!edgeSet.has(kBridge)) {
        edgeSet.add(kBridge);
        cleanEdges.push({ source: yangEyeNode.path, target: yinEyeNode.path, isTwinBridge: true });
        this.neighborMap.get(yangEyeNode.path)?.add(yinEyeNode.path);
        this.neighborMap.get(yinEyeNode.path)?.add(yangEyeNode.path);
      }
    }

    this.edges = cleanEdges.map((e, i) => {
      const a = this.nodeMap.get(e.source);
      const b = this.nodeMap.get(e.target);
      const isTwinBridge = Boolean(e.isTwinBridge || (a && b && a.side.includes('eye') && b.side.includes('eye')));
      const touchesEye = Boolean(a && b && (a.side.includes('eye') || b.side.includes('eye')));
      return { a, b, phase: (i * 0.37) % 1, isTwinBridge, touchesEye };
    }).filter(e => e.a && e.b);

    this.callbacks.onStats && this.callbacks.onStats({
      totalNodes: this.nodes.length,
      totalEdges: this.edges.length,
      yangCount: this.nodes.filter(n => n.side.startsWith('yang')).length,
      yinCount: this.nodes.filter(n => n.side.startsWith('yin')).length,
    });
  }

  getNeighbors(path) {
    const set = this.neighborMap.get(path);
    if (!set) return [];
    return [...set].map(p => this.nodeMap.get(p)).filter(Boolean);
  }

  clearHover() {
    this.hoveredPath = null;
    this.targetMouseHover = 0;
    this.canvas.removeAttribute('title');
    this.canvas.style.cursor = 'default';
  }

  focusNode(path) {
    this.selectedPath = path;
  }

  projectPoint(x, y, z, cx, cy, scale) {
    const pScale = scale * 860 / (860 - z);
    return { sx: cx + x * pScale, sy: cy + y * pScale, depth:z, pScale };
  }

  hitTest(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    for (const box of this.labelBoxes) {
      if (mx>=box.x && mx<=box.x+box.w && my>=box.y && my<=box.y+box.h) return box.node;
    }
    // 先看指针距节点中心有多近，同距时选择前景节点。忽略已筛除的笔记。
    let nearest = null;
    let best = Infinity;
    for (const p of this.projected) {
      if (!p.match) continue;
      const d = Math.hypot(mx - p.sx, my - p.sy);
      if (d <= best && d <= Math.max(9, p.r + 4)) { best = d; nearest = p.node; }
    }
    return nearest;
  }

  bindEvents() {
    const canvas = this.canvas;
    let start = null;
    const clear = () => { start = null; this.clearHover(); };
    const move = e => {
      if (this.zenMode) return;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) start = null;
      const rect = canvas.getBoundingClientRect();
      this.mousePx.x = e.clientX - rect.left;
      this.mousePx.y = e.clientY - rect.top;
      this.targetMouseHover = 1;
      const hit = this.hitTest(e.clientX, e.clientY);
      this.hoveredPath = hit?.path || null;
      const title = hit?.side.includes('eye') ? hit.title : '';
      if (canvas.title !== title) canvas.title = title;
      canvas.style.cursor = hit ? 'pointer' : 'default';
    };
    const down = e => {
      if (!this.zenMode && e.button === 0) start = {x:e.clientX, y:e.clientY};
    };
    const up = e => {
      const click = start && Math.hypot(e.clientX - start.x,e.clientY - start.y) <= 5;
      start = null;
      if (!click || this.zenMode || e.button !== 0) return;
      const hit = this.hitTest(e.clientX, e.clientY);
      this.selectedPath = hit && this.selectedPath !== hit.path ? hit.path : null;
      this.callbacks.onSelect?.(this.selectedPath);
    };
    const open = e => {
      if (this.zenMode) return;
      const hit = this.hitTest(e.clientX, e.clientY);
      if (hit) this.callbacks.onOpen?.(hit.path);
    };
    this.events = {pointerdown:down, pointermove:move, pointerleave:clear,
                   pointercancel:clear, pointerup:up, dblclick:open};
    for (const [name, listener] of Object.entries(this.events)) canvas.addEventListener(name,listener);
  }

  destroy() {
    for (const [name, listener] of Object.entries(this.events)) this.canvas.removeEventListener(name,listener);
    this.glDisc?.destroy();
  }

  sampleKoiPos(f, t, w, h, scale, raw = false) {
    const a = f.phase + t * f.speed;
    const sign = f.side ? -1 : 1;
    if (f.zone === 'outer') {
      const short = Math.min(w, h);
      const lane = f.lane + 0.024 * Math.sin(a * 3 + f.wobble);
      const reach = span => short * 0.442 + (span - short) * 0.45 * lane
        + short * (0.005 * Math.sin(2 * a + f.wobble) + (lane - 0.82) * 0.032);
      return { sx: (w / 2 + sign * Math.cos(a) * reach(w)), sy: (h / 2 + sign * Math.sin(a) * reach(h)), pScale: short / 995 };
    }
    let x, y;
    if (f.eye) {
      const r = 74 + 6 * Math.sin(2 * a);
      x = r * Math.cos(a);
      y = -this.R / 2 + r * Math.sin(a);
    } else {
      const angle = Math.PI + 0.29 + 0.84 * Math.sin(a);
      const r = 193 + 22 * Math.cos(a);
      x = r * Math.cos(angle);
      y = r * Math.sin(angle);
    }
    const pos=[sign*x,sign*y,-17+2*Math.sin(t+f.wobble)];
    return raw ? pos : this.projectPoint(...pos,w/2,h/2,scale);
  }

  drawInkKoiPond(ctx, w, h, scale, dt, nowSec, isLight) {
    const fish = this.koiFish;
    this.rippleClock += dt;
    if (this.rippleClock > 0.45) {
      this.rippleClock = 0;
      const f = fish[Math.floor(nowSec * 3.7) % fish.length];
      const p = this.sampleKoiPos(f, nowSec, w, h, scale);
      this.ripples.push({ x: p.sx / w, y: p.sy / h, age: 0, outer: f.zone === 'outer', dark: f.tone === 'ink' });
    }
    ctx.save();
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt / 2.9;
      if (r.age >= 1) { this.ripples.splice(i, 1); continue; }
      ctx.strokeStyle = (r.outer ? isLight : r.dark) ? '#0e443a' : '#ace5d6';
      for (const delay of [0, 0.19]) {
        const age = r.age - delay;
        if (age < 0) continue;
        const rad = (8 + age * (r.outer ? 67 : 40)) * Math.min(w,h) / 880;
        ctx.globalAlpha = 0.30 * (1 - r.age) ** 2 * Math.min(1, age * 10);
        ctx.beginPath();
        ctx.ellipse(w * r.x, h * r.y, rad, rad * 0.92, 0, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (this.stage) return;
    for (const f of fish) {
      const p = this.sampleKoiPos(f, nowSec, w, h, scale);
      const next = this.sampleKoiPos(f, nowSec + 0.04, w, h, scale);
      const heading = Math.atan2(next.sy - p.sy, next.sx - p.sx);
      const phase = 4.1 * nowSec + f.wobble;
      const bend = 5 * Math.sin(phase);
      const tail = 13 * Math.sin(phase - 1.2);
      const outer = f.zone === 'outer';
      const ink = f.tone === 'ink', celadon = f.tone === 'celadon';
      const size = f.size * p.pScale * (this.zenMode ? 1 : 0.8);
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(heading);
      ctx.scale(size, size);
      ctx.translate(38, 0);
      // 侧鳍和分叉的薄尾稍晚于躯干换向。长度只随个体和景深变化。
      const fin = ink ? '#658078' : celadon ? '#60c5b3' : (isLight && outer ? '#7f958a' : '#e3f1e9');
      const rim = ink ? '#8fd3bd' : celadon ? '#ace5d6' : (isLight && outer ? '#689e91' : '#f5faf6');
      ctx.lineWidth = 0.55;
      for (const side of [-1, 1]) {
        ctx.fillStyle = fin;
        ctx.strokeStyle = rim;
        ctx.globalAlpha = 0.44;
        ctx.beginPath();
        ctx.moveTo(-17, side * 5);
        ctx.quadraticCurveTo(-23, side * (18 + bend * 0.35), -36, side * 15 + bend);
        ctx.quadraticCurveTo(-30, side * 10 + bend, -30, side * 3 + bend);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-49, bend);
        ctx.bezierCurveTo(-63, tail * 0.62, -69, tail + side * 13, -84, tail + side * 11 - bend);
        ctx.quadraticCurveTo(-72, tail + side * 6, -67, tail);
        ctx.quadraticCurveTo(-59, tail * 0.45, -49, bend);
        ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 0.33;
        ctx.beginPath();
        ctx.moveTo(-54, bend);
        ctx.quadraticCurveTo(-64, tail + side * 4, -78, tail + side * 9 - bend);
        ctx.stroke();
      }
      const body = new Path2D();
      body.moveTo(1, 0);
      body.bezierCurveTo(0, -6, -13, -10, -26, -7 + bend * 0.35);
      body.bezierCurveTo(-39, -5 + bend, -46, bend - 1.8, -57, tail * 0.31 + bend * 0.65);
      body.bezierCurveTo(-46, bend + 1.8, -39, 5 + bend, -26, 7 + bend * 0.35);
      body.bezierCurveTo(-13, 10, 0, 6, 1, 0);
      ctx.save();
      ctx.translate(-4, 5);
      ctx.fillStyle = 'rgba(1,15,14,0.24)';
      ctx.globalAlpha = 0.85;
      ctx.fill(body);
      ctx.restore();
      const g = ctx.createLinearGradient(0, -9, 0, 9);
      g.addColorStop(0, ink ? '#6e8174' : celadon ? '#e7f8f3' : '#bccdc9');
      g.addColorStop(0.43, ink ? '#182727' : celadon ? '#227e77' : '#fffdf1');
      g.addColorStop(1, ink ? '#070d11' : celadon ? '#194e47' : '#9bb4af');
      ctx.globalAlpha = outer || this.zenMode ? 0.97 : 0.72;
      ctx.fillStyle = g;
      ctx.fill(body);
      ctx.strokeStyle = rim;
      ctx.stroke(body);
      ctx.save();
      ctx.clip(body);
      ctx.fillStyle = f.crown ? '#cd432c' : celadon ? '#e7f8f3' : ink ? '#689e91' : '#60c5b3';
      ctx.beginPath();
      ctx.ellipse(-9, -0.7, 4.6, 4.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha *= 0.73;
      for (const [x,y,r] of [[-20,5,4.7],[-25,2,3.1],[-32,-5,4.6],[-38,-3,2.6]]) {
        ctx.beginPath();
        ctx.arc(x, y + bend * (-x / 50), r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = rim;
      ctx.globalAlpha = 0.70;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.quadraticCurveTo(-27, 0, -47, bend);
      ctx.stroke();
      ctx.fillStyle = ink ? '#8fd3bd' : '#182321';
      for (const side of [-1,1]) {
        ctx.beginPath(); ctx.arc(-6, 4.45 * side, 1, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.restore();
    }
  }

  // 绘制先天八卦 3D 银青星盘 + 十二地支天球星轨 + 日月双星
  drawArmillaryRings(ctx, cx, cy, scale, isLight) {
    const celadon = isLight ? '#0e443a' : '#8fd3bd';
    const jade = isLight ? '#0F8A5B' : '#34D399';
    const zBase = -16;

    // 1. 先天八卦八角银青外阵（正面投影）
    const octR = this.R * 1.22;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8 + Math.PI / 8;
      const p = this.projectPoint(Math.cos(a) * octR, Math.sin(a) * octR, zBase, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.closePath();
    ctx.strokeStyle = isLight ? 'rgba(19, 96, 76, 0.34)' : 'rgba(148, 213, 191, 0.32)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // 内圈八卦护盘玉线
    const innerR = this.R * 1.05;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (Math.PI * 2 * i) / 72;
      const p = this.projectPoint(Math.cos(a) * innerR, Math.sin(a) * innerR, zBase, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.strokeStyle = isLight ? 'rgba(19, 96, 76, 0.24)' : 'rgba(148, 213, 191, 0.24)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 内沿一周细刻度，随卦位同步转动。
    ctx.beginPath();
    for (let i = 0; i < 120; i++) {
      const a = i * Math.PI / 60;
      const len = i % 5 === 0 ? 7 : 3;
      const p = this.projectPoint((innerR - len) * Math.cos(a), (innerR - len) * Math.sin(a), zBase, cx, cy, scale);
      const b = this.projectPoint(innerR * Math.cos(a), innerR * Math.sin(a), zBase, cx, cy, scale);
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(b.sx, b.sy);
    }
    ctx.strokeStyle = isLight ? 'rgba(24, 90, 73,.56)' : 'rgba(161, 219, 198,.54)';
    ctx.stroke();

    // 2. 绘制八组立体先天八卦阳爻/阴爻（真实 3D 矢量三爻 + 银青卦名）
    for (const g of XIANTIAN_BAGUA) {
      const cosA = Math.cos(g.angle);
      const sinA = Math.sin(g.angle);
      // 切向单位向量
      const tx = -sinA;
      const ty = cosA;
      const halfSpan = 16;
      const gapSpan = 3.6;

      // 三爻由内向外排布（初爻在内、上爻在外）
      for (let row = 0; row < 3; row++) {
        const rr = this.R * 1.088 + row * 7.2;
        const bx = cosA * rr;
        const by = sinA * rr;
        const isYangYao = g.yao[2 - row] === 1;
        ctx.strokeStyle = isLight ? 'rgba(22, 93, 79, 0.82)' : 'rgba(174, 223, 204, 0.84)';
        ctx.lineWidth = Math.max(1.5, 2.3 * scale);
        ctx.lineCap = 'round';
        if (isYangYao) {
          const p1 = this.projectPoint(bx - tx * halfSpan, by - ty * halfSpan, zBase + 1, cx, cy, scale);
          const p2 = this.projectPoint(bx + tx * halfSpan, by + ty * halfSpan, zBase + 1, cx, cy, scale);
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
        } else {
          const p1 = this.projectPoint(bx - tx * halfSpan, by - ty * halfSpan, zBase + 1, cx, cy, scale);
          const p2 = this.projectPoint(bx - tx * gapSpan, by - ty * gapSpan, zBase + 1, cx, cy, scale);
          const p3 = this.projectPoint(bx + tx * gapSpan, by + ty * gapSpan, zBase + 1, cx, cy, scale);
          const p4 = this.projectPoint(bx + tx * halfSpan, by + ty * halfSpan, zBase + 1, cx, cy, scale);
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.moveTo(p3.sx, p3.sy);
          ctx.lineTo(p4.sx, p4.sy);
          ctx.stroke();
        }
      }

      // 卦名汉字（乾 兑 离 震 坤 艮 坎 巽）
      const lblR = this.R * 1.245;
      const lp = this.projectPoint(cosA * lblR, sinA * lblR, zBase + 2, cx, cy, scale);
      ctx.font = `700 ${Math.max(10, Math.round(12 * lp.pScale))}px "Songti SC", "STSong", "PingFang SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = celadon;
      ctx.globalAlpha = isLight ? 0.82 : 0.86;
      ctx.fillText(g.name, lp.sx, lp.sy);
      ctx.globalAlpha = 1;
    }

    // 3. 外层十二地支浑天星轨（子丑寅卯辰巳午未申酉戌亥）+ 两道交错立体天球仪环
    const branchR = this.R * 1.35;
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (Math.PI * 2 * i) / 96;
      const p = this.projectPoint(Math.cos(a) * branchR, Math.sin(a) * branchR, zBase - 5, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    }
    ctx.strokeStyle = isLight ? 'rgba(15, 138, 91, 0.22)' : 'rgba(52, 211, 153, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / 12;
      const p = this.projectPoint(Math.cos(a) * (branchR + 13), Math.sin(a) * (branchR + 13), zBase - 5, cx, cy, scale);
      ctx.font = `500 ${Math.max(10, Math.round(11.5 * p.pScale))}px "Songti SC", "STSong", "PingFang SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLight ? 'rgba(21, 84, 72, 0.82)' : 'rgba(172, 217, 204, 0.73)';
      ctx.fillText(EARTHLY_BRANCHES[i], p.sx, p.sy);
    }

    // 4. 立体交错浑天星轨与日月双星
    const gimbals = [
      { rad: this.R * 1.26, tiltX: 0.32, tiltY: -0.19, angle: 2.83, col: celadon, alpha: isLight ? 0.18 : 0.20 },
      { rad: this.R * 1.32, tiltX: -0.24, tiltY: 0.20, angle: -.36, col: jade, alpha: isLight ? 0.14 : 0.16 },
    ];
    for (const ring of gimbals) {
      const cxT = Math.cos(ring.tiltX), sxT = Math.sin(ring.tiltX);
      const cyT = Math.cos(ring.tiltY), syT = Math.sin(ring.tiltY);
      const rotRing = a => {
        const x0 = Math.cos(a) * ring.rad;
        const y0 = Math.sin(a) * ring.rad;
        const z0 = -14;
        const y1 = y0 * cxT - z0 * sxT;
        const z1 = y0 * sxT + z0 * cxT;
        const x2 = x0 * cyT + z1 * syT;
        const z2 = -x0 * syT + z1 * cyT;
        return this.projectPoint(x2, y1, z2, cx, cy, scale);
      };
      ctx.globalAlpha = ring.alpha;
      ctx.strokeStyle = ring.col;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i <= 84; i++) {
        const p = rotRing((Math.PI * 2 * i) / 84);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();

      const sat = rotRing(ring.angle);
      ctx.globalAlpha = 0.95;
      const sg = ctx.createRadialGradient(sat.sx, sat.sy, 0.5, sat.sx, sat.sy, 10);
      sg.addColorStop(0, '#FFFFFF');
      sg.addColorStop(0.35, ring.col);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sat.sx, sat.sy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 鱼眼名称随指针显示。选中后保留右栏详情，盘外不设固定入口。
  drawNoteLabels(ctx,w,h,light,focus,query,scale) {
    const filtered=Boolean(query)||this.filterGroup!=='all';
    if(!focus && !filtered)return;
    const points=this.projected, boxes=this.labelBoxes;
    const active=points.find(p=>p.match && !p.core && p.node.path===focus);
    if(!active && !filtered)return;
    const inset=w<810?8:16, center=w/2;
    const low=w<435?119:w<750?88:55,high=h-(w<398?78:54);
    const font='-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const sideSpace=center-368*scale;
    const room=b=>!points.some(p=>
      Math.hypot(Math.max(b.x-p.sx,0,p.sx-b.x-b.w),
        Math.max(b.y-p.sy,0,p.sy-b.y-b.h))<p.r+3);
    const clear=b=>!boxes.some(a=>b.x<a.x+a.w+5 && b.x+b.w+5>a.x && b.y<a.y+a.h+4 && b.y+b.h+4>a.y);
    function paint(b,p,text,side=0){
      const marked=p===active;
      const y=b.y+b.h*.5;
      const near=side===1?b.x:b.x+b.w;
      ctx.save();
      if(marked){
        const u=side?near:Math.min(b.x+b.w-8,Math.max(b.x+8,p.sx));
        const v=side?y:p.sy<b.y?b.y:b.y+b.h;
        const a=Math.atan2(v-p.sy,u-p.sx);
        const start={sx:p.sx+Math.cos(a)*(p.r+5),sy:p.sy+Math.sin(a)*(p.r+5)};
        inkLine(ctx,start,{sx:u,sy:v},'rgba(6,39,32,.36)',2.2);
        inkLine(ctx,start,{sx:u,sy:v},'rgba(161,238,213,.85)',1);
      }
      ctx.beginPath();ctx.roundRect(b.x+.5,b.y+.5,b.w-1,b.h-1,b.h*.5);
      ctx.shadowColor='rgba(3,20,15,.19)';ctx.shadowBlur=7;ctx.shadowOffsetY=2;
      ctx.fillStyle=marked?'#155548':light?'rgba(247,252,248,.97)':'rgba(10,30,25,.94)';
      ctx.fill();ctx.shadowColor='transparent';
      ctx.lineWidth=1;
      ctx.strokeStyle=marked?'#7ee4bd':light?'rgba(18,82,64,.33)':'rgba(170,222,201,.36)';
      ctx.stroke();
      const bx=side===-1?b.x+b.w-16:b.x+16;
      spot(ctx,bx,y,3.3,GRAPH_CLUSTER_COLORS[p.node.colorKey][light&&!marked?'light':'dark']);
      ctx.font=(side?'600 12.5px ':'500 12.5px ')+font;
      ctx.fillStyle=light&&!marked?'#103c32':'#edf9f2';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(text,b.x+b.w*.5+(side===-1?-8:8),y+.65);
      ctx.restore();
      boxes.push({...b,node:p.node});
    }
    ctx.save();
    const fit=(title,width)=>{
      const letters=Array.from(title);
      while(letters.length>1 && ctx.measureText(title).width>width){
        letters.pop();title=letters.join('')+'…';
      }
      return title;
    };
    // 同一筛选下位置只随画布大小改变，指针在标签间移动不会引起重排。
    if(filtered && !this.zenMode && h>460 && sideSpace-inset>=108){
      const matches=points.filter(p=>p.match && !p.core).sort((a,b)=>a.node.idx-b.node.idx);
      const rows=Math.ceil(matches.length/2);
      const top=Math.max(w>=750?226:low,Math.round(h/2-rows*18+3));
      if(matches.length>1 && rows<=6 && top+rows*36<=high){
        const width=Math.min(158,Math.floor(sideSpace)-inset-5);
        const rects=matches.map((p,i)=>({
          x:i<rows?inset:w-inset-width,y:top+(i%rows)*36,w:width,h:30
        }));
        if(rects.every(room)){
          ctx.font='600 12.5px '+font;
          matches.forEach((p,i)=>paint(rects[i],p,fit(p.node.title,width-35),i<rows?-1:1));
          ctx.restore();
          return;
        }
      }
    }
    ctx.font='500 12.5px '+font;
    if(active){
      const p=active;
      const text=fit(p.node.title,Math.min(w-2*inset-44,252));
      const tw=Math.ceil(ctx.measureText(text).width)+38,th=27;
      const x=p.sx,y=p.sy,space=Math.max(10,p.r+7);
      const safe=(left,top)=>({x:Math.round(Math.max(inset,Math.min(w-inset-tw,left))),
        y:Math.round(Math.max(low,Math.min(high-th,top))),w:tw,h:th});
      const candidates=[safe(x-tw/2,y-th-space),safe(x-tw/2,y+space),
        safe(x+space,y-th/2),safe(x-tw-space,y-th/2)];
      if(w>=630 && !this.zenMode){
        const left=x<center?inset:w-inset-tw;
        for(let j=0;j<10;j++){
          const top=Math.round(h*.5)-14+Math.ceil(j/2)*(j%2?-33:33);
          if(top<(left===inset?225:low)||top+th>high)continue;
          candidates.push(safe(left,top));
        }
      }
      const put=candidates.find(b=>clear(b)&&room(b)
          &&!(w>=750&&b.x<158&&b.y<220)&&
            !(this.zenMode&&b.y<72&&b.x+b.w>w-490));
      if(put)paint(put,p,text);
      else{
        // 小窗或放大后优先在工具条下方找一处完整、可读的空白。
        const right=safe(w-inset-tw,low+6),left=safe(inset,low+6);
        const options=[right,left,safe(inset,high-th),safe(w-inset-tw,high-th)];
        const fallback=options.find(b=>room(b)&&clear(b)&&!(w>=750&&b.x<158&&b.y<220));
        if(fallback)paint(fallback,p,text);
        else paint(safe((w-tw)/2,y>h*.5?low+6:high-th),p,text);
      }
    }
    ctx.restore();
  }

  // 每组使用与下方图例相同的玉色，暗部用月白边缘，明部用深墨边缘。
  drawJadeMarkers(ctx,t,quiet,filtered) {
    ctx.save();
    for(const p of this.projected){
      const {node:n,sx:x,sy:y,core,selected,near,dim,beat,r}=p;
      const brightHalf=n.side.startsWith('yang');
      const palette=GRAPH_CLUSTER_COLORS[n.colorKey];
      const color=brightHalf?palette.light:palette.dark;
      ctx.globalAlpha=dim ? .20 : 1;
      if(quiet && !core){
        if(!this.stage)spot(ctx,x,y,r,brightHalf?'rgba(27,90,75,.49)':'rgba(179,239,220,.70)');
        continue;
      }
      if(core){
        halo(ctx,x,y,r*2.55,'rgba(116,242,196,.35)','rgba(113,232,194,.16)');
        rim(ctx,x,y,r*(1.46+.062*beat),brightHalf?'rgba(13,105,85,.55)':'rgba(151,232,206,.65)',1);
        ctx.beginPath();
        ctx.ellipse(x,y,r*1.49,r*.52,(brightHalf?1:-1)*(.38*Math.sin(t*.7)-.31),0,TAU);
        ctx.strokeStyle=brightHalf?'#318c76':'#98d8c8';ctx.lineWidth=1.2;ctx.stroke();
        if(this.stage && !dim) {
          ctx.globalCompositeOperation='destination-out';
          spot(ctx,x,y,r,'#000');
          ctx.globalCompositeOperation='source-over';
          rim(ctx,x,y,r,silverGradient(ctx,x,y,r),Math.max(.8,r*.066));
        } else taijiPearl(ctx,x,y,r,!brightHalf);
      }else{
        if(!dim&&(selected||near||(!brightHalf&&n.group!=='archive'))){
          halo(ctx,x,y,r*(selected?3.5:2.35),color,brightHalf?'rgba(16,130,99,.15)':'rgba(139,230,212,.17)');
        }
        const g=ctx.createRadialGradient(x-r*.29,y-r*.37,0,x,y,r);
        g.addColorStop(0,'#effff9');g.addColorStop(.42,brightHalf?palette.dark:color);
        g.addColorStop(.79,brightHalf?color:palette.light);g.addColorStop(1,'#0e3b32');
        if(this.stage && !dim) {
          ctx.globalCompositeOperation='destination-out';
          spot(ctx,x,y,r,'#000');
          ctx.globalCompositeOperation='source-over';
          ctx.globalAlpha=.56;
        }
        spot(ctx,x,y,r,g);
        ctx.globalAlpha=dim ? .20 : 1;
        rim(ctx,x,y,r+.35,brightHalf?'rgba(11,58,47,.76)':'rgba(221,253,242,.62)',.85);
      }
      if(selected || (!quiet&&filtered&&p.match)){
        ctx.globalAlpha=1;
        const outer=r+(core?7:3.4);
        rim(ctx,x,y,outer,brightHalf?'#074d3e':'#cbfff0',selected?2.25:1.32);
        if(selected)rim(ctx,x,y,outer+3,brightHalf?'rgba(10,100,72,.42)':'rgba(136,233,201,.49)',1);
      }
    }
    ctx.restore();
  }

  render(dt, nowSec, isLight) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const quiet = this.zenMode;
    this.mouseHover += (this.targetMouseHover - this.mouseHover) * Math.min(1, dt * 6);

    for (const s of this.stars) {
      const a = (0.10 + 0.24 * Math.sin(nowSec * 1.2 + s.p)) * (isLight ? 0.45 : 0.9);
      ctx.fillStyle = isLight ? `rgba(16, 185, 129, ${a})` : `rgba(210, 248, 232, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const cx = w / 2;
    const cy = h / 2;
    const inset = this.zenMode ? 0 : (w < 750 ? 82 : 50);
    const span = Math.min(w, Math.max(h / 2, h - 2 * inset));
    const viewDiameter = this.zenMode ? 836 : 786;
    const scale = Math.max(0.01, (span - 22) / viewDiameter);
    const glRendered = this.glDisc ? this.glDisc.render({
      time: nowSec,
      scale,
      radius: this.R,
      cx,
      cy,
      mouseX: this.mousePx.x,
      mouseY: this.mousePx.y,
      hover: this.mouseHover,
      isLight,
      zenMode: this.zenMode,
    }) : false;

    // 按当前相机与筛选建立投影。
    const requestedFocus = quiet ? null : this.hoveredPath || this.selectedPath;
    const q = this.searchQuery.trim().toLowerCase();

    const isMatch = n => {
      if (this.filterGroup !== 'all' && n.group !== this.filterGroup) return false;
      if (q && !`${n.title} ${n.note.folder} ${n.note.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    };

    const projByPath = new Map();
    const projected = this.nodes.map(n => {
      const pt = this.projectPoint(n.x, n.y, n.z, cx, cy, scale);
      const r = Math.max(2.55, n.size * pt.pScale * (n.side.includes('eye') ? 0.91 : 0.825));
      const item = { node: n, sx: pt.sx, sy: pt.sy, depth: pt.depth, pScale: pt.pScale, r, match: isMatch(n) };
      projByPath.set(n.path, item);
      return item;
    });
    projected.sort((a, b) => a.depth - b.depth);
    this.projected = projected;
    this.labelBoxes.length = 0;
    const focusPath = projByPath.get(requestedFocus)?.match ? requestedFocus : null;
    const activeNeighbors = focusPath ? (this.neighborMap.get(focusPath) || new Set()) : null;

    const filtered = this.filterGroup !== 'all' || Boolean(q);
    for (const p of projected) {
      const n = p.node;
      p.core = n.side.includes('eye');
      p.selected = !quiet && p.match && n.path === focusPath;
      p.near = !quiet && p.match && activeNeighbors?.has(n.path);
      p.dim = !quiet && (!p.match || (focusPath && !p.selected && !p.near));
      p.beat = .5 + .5 * Math.sin(nowSec * 1.15 + n.idx * 2.4);
      if (!p.core && quiet) p.r = Math.max(.65, (.78 + p.beat * .96) * p.pScale);
      else if (!p.core && (p.selected || p.near || (filtered && p.match))) p.r = Math.max(4.5, p.r * 1.12);
    }

    if(this.stage)this.stage.render(this,w,h,cx,cy,scale,nowSec,quiet);
    if (!glRendered) this.drawTaijiBaseplate(ctx, cx, cy, scale, nowSec, isLight);
    this.drawInkKoiPond(ctx, w, h, scale, dt, nowSec, isLight);
    this.drawArmillaryRings(ctx, cx, cy, scale, isLight);

    // 3. 真三维空间抛物拱桥气脉（在 3D XYZ 空间架起立体弧线）+ 彗星拖尾流光
    for (const e of quiet ? [] : this.edges) {
      const pa = projByPath.get(e.a.path);
      const pb = projByPath.get(e.b.path);
      if (!pa || !pb) continue;
      const isFocusedEdge = focusPath && (e.a.path === focusPath || e.b.path === focusPath);
      const bothMatch = pa.match && pb.match;
      if (!bothMatch) continue;
      if (focusPath && !isFocusedEdge) continue;
      // 默认收起密集的存档连线，聚焦节点时展示关联。
      if (!isFocusedEdge && !e.isTwinBridge && !focusPath) {
        if (e.a.group === 'archive' || e.b.group === 'archive' || e.a.group === 'today' || e.b.group === 'today') continue;
      }

      const dist3d = Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y);
      const archZ = Math.max(e.a.z, e.b.z) + Math.min(82, 18 + dist3d * 0.22);
      const midY3 = (e.a.y + e.b.y) * 0.5;
      const pMid = this.projectPoint((e.a.x + e.b.x) * 0.5, midY3, archZ, cx, cy, scale);
      const midX = pMid.sx;
      const midY = pMid.sy;

      if (isFocusedEdge) {
        // 关联很多的索引只显示细线，主标题保持可读。
        ctx.strokeStyle = isLight ? 'rgba(16, 185, 129, 0.28)' : 'rgba(52, 211, 153, 0.30)';
        ctx.lineWidth = activeNeighbors.size>12 ? 1 : 3;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.quadraticCurveTo(midX, midY, pb.sx, pb.sy);
        ctx.stroke();

        // 内层锐利极光丝线
        const grad = ctx.createLinearGradient(pa.sx, pa.sy, pb.sx, pb.sy);
        grad.addColorStop(0, isLight ? '#059669' : '#6EE7B7');
        grad.addColorStop(0.5, isLight ? '#248e85' : '#bbefdc');
        grad.addColorStop(1, isLight ? '#2563EB' : '#7DD3FC');
        ctx.strokeStyle = grad;
        ctx.lineWidth = activeNeighbors.size>12 ? .52 : 1.18;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.quadraticCurveTo(midX, midY, pb.sx, pb.sy);
        ctx.stroke();

        // 彗星拖尾流光粒子
        if (this.showPulses && (activeNeighbors.size <= 12 || e.isTwinBridge)) {
          const headT = (nowSec * 0.52 + e.phase) % 1;
          for (let step = 0; step < 5; step++) {
            const t = Math.max(0, headT - step * 0.022);
            const inv = 1 - t;
            const bx = inv * inv * pa.sx + 2 * inv * t * midX + t * t * pb.sx;
            const by = inv * inv * pa.sy + 2 * inv * t * midY + t * t * pb.sy;
            ctx.fillStyle = step === 0 ? '#FFFFFF' : (isLight ? `rgba(16,185,129,${0.7 - step * 0.14})` : `rgba(167,243,208,${0.82 - step * 0.16})`);
            ctx.beginPath();
            ctx.arc(bx, by, 2.8 - step * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (e.isTwinBridge && !focusPath) {
        // 黑子 ↔ 白子 贯通阴阳双核的银青玉翠母脉
        const gBridge = ctx.createLinearGradient(pa.sx, pa.sy, pb.sx, pb.sy);
        gBridge.addColorStop(0, 'rgba(148, 213, 191, 0.72)');
        gBridge.addColorStop(0.5, 'rgba(52, 211, 153, 0.85)');
        gBridge.addColorStop(1, 'rgba(125, 211, 252, 0.78)');
        ctx.strokeStyle = 'rgba(148, 213, 191, 0.16)';
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.quadraticCurveTo(midX, midY, pb.sx, pb.sy);
        ctx.stroke();

        ctx.strokeStyle = gBridge;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.quadraticCurveTo(midX, midY, pb.sx, pb.sy);
        ctx.stroke();

        if (this.showPulses) {
          for (let d = 0; d < 2; d++) {
            const t = d === 0 ? ((nowSec * 0.35) % 1) : (1 - ((nowSec * 0.35 + 0.5) % 1));
            const inv = 1 - t;
            const bx = inv * inv * pa.sx + 2 * inv * t * midX + t * t * pb.sx;
            const by = inv * inv * pa.sy + 2 * inv * t * midY + t * t * pb.sy;
            ctx.fillStyle = d === 0 ? '#a5ecd4' : '#E0F2FE';
            ctx.beginPath();
            ctx.arc(bx, by, 3.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // 连接黑白双子主核的星脉更清晰凸显向心结构
        const baseAlpha = focusPath ? 0.032 : (e.touchesEye ? (isLight ? 0.24 : 0.26) : (isLight ? 0.10 : 0.10));
        ctx.strokeStyle = e.touchesEye
          ? (isLight ? `rgba(19, 96, 76, ${baseAlpha})` : `rgba(148, 213, 191, ${baseAlpha})`)
          : (isLight ? `rgba(16, 185, 129, ${baseAlpha})` : `rgba(167, 243, 208, ${baseAlpha})`);
        ctx.lineWidth = e.touchesEye ? 1.05 : 0.6;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.quadraticCurveTo(midX, midY, pb.sx, pb.sy);
        ctx.stroke();

        if (this.showPulses && !focusPath && e.touchesEye) {
          const t = (nowSec * 0.22 + e.phase) % 1;
          const inv = 1 - t;
          const bx = inv * inv * pa.sx + 2 * inv * t * midX + t * t * pb.sx;
          const by = inv * inv * pa.sy + 2 * inv * t * midY + t * t * pb.sy;
          ctx.fillStyle = isLight ? 'rgba(19, 96, 76, 0.58)' : 'rgba(159, 215, 201, 0.70)';
          ctx.beginPath();
          ctx.arc(bx, by, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4. 节点按深度排序并确保黑白双子永远居于最高视觉层级（零错位、零被遮挡）
    projected.sort((a, b) => {
      const aEye = a.node.side.includes('eye') ? 1 : 0;
      const bEye = b.node.side.includes('eye') ? 1 : 0;
      return (aEye - bEye) || (a.depth - b.depth);
    });

    this.drawJadeMarkers(ctx,nowSec,quiet,filtered);
    if(!quiet)this.drawNoteLabels(ctx,w,h,isLight,focusPath,q,scale);
  }

  drawTaijiBaseplate(ctx, cx, cy, scale, nowSec, isLight) {
    const zBase = -18;
    const { yangPts, yinPts, sCurve, outerRing } = this.taijiGeo;

    // 外圈星盘轨道
    ctx.beginPath();
    outerRing.forEach((pt, i) => {
      const p = this.projectPoint(pt[0], pt[1], zBase - 4, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.strokeStyle = isLight ? 'rgba(22, 163, 74, 0.22)' : 'rgba(52, 211, 153, 0.20)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 外圈 24 刻度星针
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      const rIn = this.R * 1.07;
      const rOut = this.R * (i % 3 === 0 ? 1.15 : 1.11);
      const p1 = this.projectPoint(Math.cos(a) * rIn, Math.sin(a) * rIn, zBase - 4, cx, cy, scale);
      const p2 = this.projectPoint(Math.cos(a) * rOut, Math.sin(a) * rOut, zBase - 4, cx, cy, scale);
      ctx.strokeStyle = isLight ? 'rgba(22, 163, 74, 0.26)' : 'rgba(110, 231, 183, 0.24)';
      ctx.lineWidth = i % 3 === 0 ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
    }

    // 1) 左白阳鱼玻璃面（沉淀 · 阳）
    ctx.beginPath();
    yangPts.forEach((pt, i) => {
      const p = this.projectPoint(pt[0], pt[1], zBase, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.fillStyle = isLight ? '#f5faf6' : '#d9e0d9';
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 20, 0.22)' : 'rgba(235, 248, 242, 0.40)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 2) 右黑阴鱼玻璃面（存档 · 阴）
    ctx.beginPath();
    yinPts.forEach((pt, i) => {
      const p = this.projectPoint(pt[0], pt[1], zBase, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.closePath();
    ctx.fillStyle = isLight ? 'rgba(15, 23, 20, 0.78)' : 'rgba(4, 9, 8, 0.64)';
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(15, 23, 20, 0.45)' : 'rgba(52, 211, 153, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 3) 太极双鱼眼底座圆环（左白阳鱼上黑眼、右黑阴鱼下白眼）
    const drawEyeSocket = (ey, fill, rim) => {
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = (Math.PI * 2 * i) / 32;
        const p = this.projectPoint(Math.cos(a) * 30, ey + Math.sin(a) * 30, zBase + 1, cx, cy, scale);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };
    drawEyeSocket(-this.R * 0.5, isLight ? 'rgba(12, 16, 15, 0.85)' : 'rgba(6, 10, 9, 0.88)', 'rgba(52, 211, 153, 0.55)');
    drawEyeSocket(this.R * 0.5, isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(241, 247, 244, 0.82)', 'rgba(56, 189, 248, 0.65)');

    // 4) 发光翡翠 S 形阴阳分界流光曲线
    ctx.beginPath();
    sCurve.forEach((pt, i) => {
      const p = this.projectPoint(pt[0], pt[1], zBase + 2, cx, cy, scale);
      if (i === 0) ctx.moveTo(p.sx, p.sy);
      else ctx.lineTo(p.sx, p.sy);
    });
    ctx.strokeStyle = isLight ? 'rgba(16, 185, 129, 0.68)' : 'rgba(52, 211, 153, 0.62)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // S 曲线上流动的一颗阴阳平衡光点
    const idx = Math.floor(((nowSec * 0.35) % 1) * (sCurve.length - 1));
    const sp = this.projectPoint(sCurve[idx][0], sCurve[idx][1], zBase + 3, cx, cy, scale);
    ctx.fillStyle = '#A7F3D0';
    ctx.beginPath();
    ctx.arc(sp.sx, sp.sy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (this.zenMode) return;
    // 阴阳半区微标
    const pYang = this.projectPoint(-this.R * 0.68, -this.R * 0.62, zBase + 3, cx, cy, scale);
    const pYin = this.projectPoint(this.R * 0.68, this.R * 0.62, zBase + 3, cx, cy, scale);
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isLight ? 'rgba(15, 23, 20, 0.48)' : 'rgba(235, 248, 242, 0.52)';
    ctx.fillText('阳 · 沉淀与项目', pYang.sx, pYang.sy);
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.68)' : 'rgba(110, 231, 183, 0.56)';
    ctx.fillText('阴 · 对话与纪要', pYin.sx, pYin.sy);
  }
}

module.exports = { TaijiGraph3DEngine };
