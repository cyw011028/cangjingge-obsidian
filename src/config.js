const VIEW_TYPE = 'memory-dashboard-3d';
const MEMORY_ROOT = '跨项目记忆库';

// 卷名用于显示。笔记路径、分类键、筛选状态和已保存的阅读记录保持独立。
const VOLUMES = [
  { key: 'today',    label: '日课纪要', short: '日课', icon: 'notebook-pen',   unit: '篇', tone: '#9cddec' },
  { key: 'projects', label: '项目经纬', short: '项目', icon: 'folder-kanban',  unit: '项', tone: '#6cdbb4' },
  { key: 'archive',  label: '对话实录', short: '对话', icon: 'messages-square',unit: '篇', tone: '#a9c7fd' },
  { key: 'review',   label: '复盘心法', short: '心法', icon: 'book-marked',    unit: '篇', tone: '#e9a5b8' },
];
const BY_KEY = Object.fromEntries(VOLUMES.map(v => [v.key, v]));
const HOME_TITLE = '观复台';
const HOME_SUBTITLE = '万物并作，吾以观复。';
const MATERIAL_PRESETS = {
  '月下青山': {colorA:'#396995',colorB:'#95CAF0',colorC:'#0C1C26',baseOpacity:0.08},
  '竹影松风': {colorA:'#288F71',colorB:'#94D6B2',colorC:'#0D201D',baseOpacity:0.06},
  '云中白鹤': {colorA:'#785A91',colorB:'#CEAFE9',colorC:'#171828',baseOpacity:0.06},
  '桃花照水': {colorA:'#9A576D',colorB:'#DF9FAE',colorC:'#22181E',baseOpacity:0.06},
};
const DEFAULT_SETTINGS = {
  theme: 'dark',
  autoOpenOnStartup: false,
  pinnedView: 'cockpit',
  pinnedZen: false,
  readNotes: [],
  cards: VOLUMES.map(({key}, i) => {
    const preset = Object.keys(MATERIAL_PRESETS)[i];
    return {id:key,preset,...MATERIAL_PRESETS[preset],speed:0.85,intensity:1,perturb:1.15,quality:'high',touch:true};
  }),
};

// 仅替换旧版自带配色，保留手选的颜色、透明度以及渲染设置。打开视图不写回磁盘。
function displaySettings(saved) {
  const legacy = [
    ['玉白太极','#F2EFE6','#8C9690','#111614',0.78],
    ['青龙翡翠','#1EC98B','#D8B45B','#0B1310',0.07],
    ['玄武星墨','#2E5CE6','#D8B45B','#0A0E16',0.06],
    ['朱雀鎏金','#D8B45B','#C95633','#14100C',0.07],
    ['月下青山','#72AFA6','#B7DBD2','#0C1F21',0.08],
    ['云中白鹤','#4D8BBE','#A7CEE7','#0A192B',0.06],
  ];
  const settings = JSON.parse(JSON.stringify(saved));
  delete settings.pinnedGraphMode;
  for (const card of settings.cards) {
    const i = legacy.findIndex(([p,a,b,c]) => card.preset===p && card.colorA===a && card.colorB===b && card.colorC===c);
    if (i < 0) continue;
    const fresh = DEFAULT_SETTINGS.cards[i<4 ? i : i===4 ? 0 : 2];
    if (card.baseOpacity === legacy[i][4]) card.baseOpacity = fresh.baseOpacity;
    Object.assign(card, {preset:fresh.preset, colorA:fresh.colorA,colorB:fresh.colorB,colorC:fresh.colorC});
  }
  return settings;
}

const TAIJI_INFO = {
  title: '太极八卦 · 阴阳相生',
  subtitle: '阳鱼映项目与心法，阴鱼藏日课与对话',
  kpi: '太极八卦',
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

module.exports = { BY_KEY, HOME_SUBTITLE, HOME_TITLE, MATERIAL_PRESETS, MEMORY_ROOT, TAIJI_INFO, VIEW_TYPE, VOLUMES, cloneDefaults, displaySettings };
