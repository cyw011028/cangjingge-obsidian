// 先天八卦（正南乾天起，顺逆分阴阳）
const XIANTIAN_BAGUA = [
  { name: '乾', sym: '☰', angle: -Math.PI / 2, yao: [1, 1, 1] },
  { name: '兑', sym: '☱', angle: -Math.PI * 0.75, yao: [0, 1, 1] },
  { name: '离', sym: '☲', angle: Math.PI, yao: [1, 0, 1] },
  { name: '震', sym: '☳', angle: Math.PI * 0.75, yao: [0, 0, 1] },
  { name: '坤', sym: '☷', angle: Math.PI / 2, yao: [0, 0, 0] },
  { name: '艮', sym: '☶', angle: Math.PI * 0.25, yao: [1, 0, 0] },
  { name: '坎', sym: '☵', angle: 0, yao: [0, 1, 0] },
  { name: '巽', sym: '☴', angle: -Math.PI * 0.25, yao: [1, 1, 0] },
];

const EARTHLY_BRANCHES = ['午', '未', '申', '酉', '戌', '亥', '子', '丑', '寅', '卯', '辰', '巳'];

const TAU = Math.PI * 2;
function spot(c, x, y, r, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function halo(c, x, y, r, inner, outer) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,inner); g.addColorStop(0.43,outer); g.addColorStop(1, 'rgba(0,0,0,0)');
  spot(c,x,y,r,g);
}
function rim(c, x, y, r, color, width) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function inkLine(c, a, b, color, width) {
  c.beginPath(); c.moveTo(a.sx,a.sy); c.lineTo(b.sx,b.sy);
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}

function hexToRgb01(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16) || 0;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// 青玉珠、银青外沿和墨色锦鲤共用同一个相机。
function silverGradient(c, x, y, r) {
  const g=c.createLinearGradient(x-r,y-r*0.5,x+r,y+r*0.5);
  g.addColorStop(0,'#0e443a'); g.addColorStop(.22,'#ace5d6');
  g.addColorStop(.38,'#e7f8f3'); g.addColorStop(.57,'#689e91');
  g.addColorStop(.84,'#ace5d6'); g.addColorStop(1,'#0e443a');
  return g;
}
function taijiPearl(c,x,y,r,light=false) {
  const g=c.createRadialGradient(x-r*.32,y-r*.42,r*.03,x,y,r);
  g.addColorStop(0,light?'#fffef7':'#578e83');
  g.addColorStop(.35,light?'#f5faf6':'#173e39');
  g.addColorStop(.8,light?'#b5cabb':'#061e20');
  g.addColorStop(1,light?'#ace5d6':'#2c655a');
  spot(c,x,y,r,g);
  rim(c,x,y,r,silverGradient(c,x,y,r),Math.max(.8,r*.066));
}

const GRAPH_CLUSTER_COLORS = {
  coreYang: { dark: '#34D399', light: '#059669', label: '核心笔记' },
  coreYin: { dark: '#F8FAFC', light: '#0F172A', label: '核心笔记' },
  projects: { dark: '#7DD3FC', light: '#205e89', label: '活跃项目' },
  today: { dark: '#67E8F9', light: '#196e78', label: '沟通纪要' },
  review: { dark: '#df92ab', light: '#a1476b', label: '复盘与偏好' },
  archiveCodex: { dark: '#A5B4FC', light: '#495e82', label: '编程助手存档' },
  archiveAgy: { dark: '#5EEAD4', light: '#0D9488', label: '反重力存档' },
};

module.exports = { EARTHLY_BRANCHES, GRAPH_CLUSTER_COLORS, TAU, VERT_SRC, XIANTIAN_BAGUA, halo, hexToRgb01, inkLine, rim, silverGradient, spot, taijiPearl };
