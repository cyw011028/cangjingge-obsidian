// 只读测试。以示例库模拟 Obsidian 的文件列表，调用插件的真实笔记解析器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const dist = new URL('../dist/memory-dashboard-3d/', import.meta.url);
const sample = fileURLToPath(new URL('../dist/示例库/', import.meta.url));
const payload = readFileSync(new URL('main.js', dist), 'utf8');
const loader = {
  module: {exports: {}},
  require(id) {
    assert.equal(id, 'obsidian');
    return { Plugin: class {}, ItemView: class {}, Notice: class {} };
  }
};
runInNewContext(payload, loader);
const Dashboard = loader.module.exports;

function vault(files) {
  const plugin = new Dashboard();
  plugin.app = {
    metadataCache: {resolvedLinks: {}},
    vault: {
      getMarkdownFiles: () => files.filter(f => f.path.endsWith('.md')),
      getAbstractFileByPath: name => files.find(f => f.path === name),
      cachedRead: async f => readFileSync(join(sample, f.path), 'utf8')
    }
  };
  return plugin;
}

function list(folder) {
  return readdirSync(join(sample, folder), {withFileTypes:true}).flatMap(entry => {
    const path = folder + '/' + entry.name;
    if (entry.isDirectory()) return list(path);
    return [{path, basename:entry.name.replace(/\.md$/, ''), stat:statSync(join(sample,path))}];
  });
}

test('示例库的分类、摘要进度与星链符合示例内容', async () => {
  const files = list('跨项目记忆库').map(f => ({...f, stat:{mtime:f.stat.mtimeMs}}));
  const { notes, links, stats } = await vault(files).collectVaultData();
  assert.equal(notes.length, 47);
  assert.deepEqual({...stats}, {
    todayCount:8, projectsCount:8, archiveCount:24, reviewCount:7,
    totalDayDigests:24, pendingCount:2, completionPct:92,
    totalMessages:48, codexChats:16, agyChats:8
  });
  assert.equal(notes.filter(n => n.hasPending).length, 2);
  assert.equal(links.length, 126);
  const pairs = new Set(links.map(e => [e.source, e.target].sort().join('|')));
  assert.equal(pairs.size, 94);
  const names = new Set(notes.map(n => n.path));
  for (const link of links) {
    assert(names.has(link.source) && names.has(link.target));
    assert.notEqual(link.source, link.target);
  }
});

test('空库可打开，库外笔记不入图', async () => {
  for (const files of [[], [{path:'其他目录/笔记.md'}]]) {
    const { notes, links, stats } = await vault(files).collectVaultData();
    assert.equal(notes.length + links.length + stats.totalDayDigests, 0);
  }
});

test('安装资源齐备，品牌为纯文字', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json',dist)));
  assert.equal(manifest.id, 'memory-dashboard-3d');
  const files = readdirSync(dist);
  for (const filename of ['main.js','styles.css','guanfu-cards.jpg','MaShanZheng-Regular.ttf','OFL.txt','guanfu-panels.jpg','guanfu-stage.jpg']) {
    assert(files.includes(filename), filename);
  }
  assert(!files.includes('data.json'));
  const brand = payload.slice(payload.indexOf('class="md3d-brand"'),payload.indexOf('<nav'));
  assert.match(brand, /藏经阁/);
  assert.doesNotMatch(brand, /<img|<svg|inkIcon\(/i);
  assert.equal(manifest.name, '藏经阁 · 观复台');
  assert.equal(manifest.isDesktopOnly,true);
  assert.equal(manifest.author,'');
  assert.match(payload,/全屏观赏/);
  assert.doesNotMatch(payload,/graph:open|class="md3d-graph-hint"|class="md3d-zen-caption"|data-gact="(?:lock|autorot)"/);
});

test('再次读取可见新增或删除的笔记，引用只计一次，排除自链、版本和库外文件', async () => {
  const name = '跨项目记忆库/项目/';
  const files = ['松风琴谱','竹影小筑'].map(basename => ({
    basename,path:name+basename+'.md',stat:{mtime:1767225600000}
  }));
  const plugin = vault(files);
  const {notes} = await plugin.collectVaultData();
  assert.equal(notes.length,2);
  const entry = {basename:'松间听泉',path:name+'松间听泉.md',stat:{mtime:1767225600001}};
  const read = plugin.app.vault.cachedRead;
  plugin.app.vault.cachedRead = f => f === entry
    ? '泉声穿过堂前松影。[[项目/竹影小筑]] [[项目/竹影小筑]] [[项目/松风琴谱#试音|曲谱]] [[项目/松间听泉]] [[其他目录/幽径]]'
    : read(f);
  files.push(entry, {path:'跨项目记忆库/维护/版本/卷一.md'}, {path:'其他目录/幽径.md'});
  plugin.app.metadataCache.resolvedLinks[entry.path] = {[files[0].path]:1};
  for(let i=0;i<2;i++) {
    const data = await plugin.collectVaultData();
    assert.equal(data.notes.length,3);
    assert.equal(data.notes[0].title,'松间听泉');
    assert.deepEqual(new Set(data.links.map(l=>l.target)),new Set(files.slice(0,2).map(f=>f.path)));
    assert.equal(data.links.length,2);
    assert.equal(data.stats.totalDayDigests,0);
  }
  files.splice(2,1);
  const after = await plugin.collectVaultData();
  assert.equal(after.notes.length,2);
  assert.equal(after.links.length,0);
});

test('公开插件只导入宿主接口，离线示例禁止联网', () => {
  assert.deepEqual([...payload.matchAll(/\brequire\(['"](.+?)['"]\)/g)].map(m=>m[1]),['obsidian']);
  assert.doesNotMatch(payload,/\b(?:child_process|execFile|fetch|XMLHttpRequest|WebSocket)\b/);
  const demo = readFileSync(new URL('../demo.html',dist),'utf8');
  assert.match(demo,/connect-src 'none'/);
  assert.match(demo,/云间示例库 · 虚构笔记/);
  assert.match(demo,/示例同步完成/);
  assert.doesNotMatch(demo,/navigator\.sendBeacon|<script\s+src=|<iframe|<form\b/);
});

test('两个智能体分目录写入，项目与两篇对话互相关联，无需维护索引', async () => {
  const items = [
    ['项目/秋山.md', '秋日入山，留下两段记录。'],
    ['沟通存档/编程助手/初稿.md', '拟定行程。[[项目/秋山]]'],
    ['沟通存档/反重力/校对.md', '对照路标。[[项目/秋山]]'],
  ];
  const files = items.map(([name, body]) => ({
    path: '跨项目记忆库/' + name, body, basename: name.split('/').pop().slice(0,-3),
    stat: { mtime: 1767225600000 }
  }));
  const plugin = vault(files);
  plugin.app.vault.cachedRead = async file => file.body;
  for (let i=0; i<2; i++) {
    const { notes, links, stats } = await plugin.collectVaultData();
    assert.equal(notes.length, 3);
    assert.equal(links.length, 2);
    assert.equal(stats.codexChats, 1);
    assert.equal(stats.agyChats, 1);
    assert.equal(stats.totalMessages, 0);
    assert.equal(notes.find(n => n.title === '秋山').source, 'dual');
    assert.equal(notes.find(n => n.title === '初稿').source, 'codex');
    assert.equal(notes.find(n => n.title === '校对').source, 'antigravity');
  }
});

test('离线体验只嵌入虚构笔记，首次同步预置一篇和两条星链', () => {
  const html = readFileSync(new URL('../demo.html',dist),'utf8');
  const match = html.match(/<script type="application\/json" id="sample">([^<]+)<\/script>/);
  const {example, incoming} = JSON.parse(match[1]);
  assert.equal(example.data.notes.length,47);
  assert.equal(incoming.note.title,'松间听泉');
  assert.equal(incoming.links.length,2);
  const files = list('跨项目记忆库').map(f=>f.path).filter(path=>path.endsWith('.md'));
  assert.deepEqual(Object.keys(example.bodies).sort(), files.sort());
  const links = example.data.links.concat(incoming.links);
  assert.equal(new Set(links.map(e => [e.source,e.target].sort().join('|'))).size,96);
});

test('自动同步跟随本地笔记的新增、修改、移出和删除，停用时停止刷新', async () => {
  const events = new Map();
  const tasks = new Map();
  const views = [];
  const noop = () => {};
  let unload;
  const host = {
    ...loader,
    module: { exports: {} },
    setTimeout(fn, ms) { tasks.set(fn, ms); return fn; },
    clearTimeout(fn) { tasks.delete(fn); }
  };
  runInNewContext(payload, host);
  const plugin = new host.module.exports();
  const files = [];
  const refresh = () => views.push(plugin.collectVaultData());
  plugin.app = {
    vault: {
      ...vault(files).app.vault,
      cachedRead: async f => f.body,
      on: (event, handler) => events.set(event, handler)
    },
    workspace: { getLeavesOfType: () => [{ view: { refresh } }] }
  };
  Object.assign(plugin, {
    registerView: noop, addRibbonIcon: noop, addCommand: noop, registerEvent: noop,
    loadData: async () => ({}), register: callback => { unload = callback; }
  });
  await plugin.onload();
  async function flush() {
    assert.equal(tasks.size, 1);
    const [fn, delay] = tasks.entries().next().value;
    assert.equal(delay, 700);
    tasks.delete(fn);
    fn();
    return views.pop();
  }
  const draft = {
    path: '跨项目记忆库/沟通存档/编程助手/新稿.md', basename: '新稿',
    stat: { mtime: 1767225600000 }, body: '项目的第一版草稿。'
  };
  events.get('create')({path: '其他目录/新稿.md'});
  assert.equal(tasks.size, 0);
  files.push(draft);
  events.get('create')(draft);
  draft.body = '第二版的细节待确认。';
  events.get('modify')(draft);
  const changed = await flush();
  assert.equal(changed.stats.codexChats, 1);
  assert.equal(changed.notes[0].summary, draft.body);
  const old = draft.path;
  draft.path = '其他目录/新稿.md';
  events.get('rename')(draft, old);
  assert.equal((await flush()).notes.length, 0);
  draft.path = old.replace('编程助手', '反重力');
  events.get('rename')(draft, '其他目录/新稿.md');
  assert.equal((await flush()).stats.agyChats, 1);
  files.pop();
  events.get('delete')(draft);
  assert.equal((await flush()).notes.length, 0);
  events.get('create')(draft);
  unload();
  assert.equal(tasks.size, 0);
});
