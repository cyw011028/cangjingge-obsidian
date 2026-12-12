const { MEMORY_ROOT } = require('./config');
const { extractDateFromText, folio, formatRelTime } = require('./format');

// 笔记与链接解析工具
function parseNoteSummary(text) {
  const lines = String(text || '').split(/\r?\n/);
  const kept = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('>') || line.startsWith('|') || line.startsWith('```')) continue;
    if (line.startsWith('[打开原聊天]') || line.startsWith('以下是聊天证据')) continue;
    const cleaned = line
      .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
      .replace(/\[\[([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`]/g, '');
    if (cleaned.length >= 6) kept.push(cleaned);
    if (kept.join(' ').length > 130) break;
  }
  return kept.join(' ').slice(0, 150) || '打开原文查看完整内容。';
}

function extractPendingHint(text) {
  const body = String(text || '')
    .split(/\r?\n/)
    .filter(l => !l.trim().startsWith('#'))
    .join('\n');
  const m = body.match(/[^。；\n]{0,20}(?:待验收|待确认|待核实|待修复|待推进|尚待|尚未独立核实)[^。；\n]{0,22}/);
  return m ? m[0].replace(/[*_`\[\]]/g, '').trim() : '';
}

function extractWikilinksFromText(text, validPathSet) {
  const out = [];
  const re = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let target = m[1].trim();
    if (!target) continue;
    if (!target.endsWith('.md')) target += '.md';
    if (validPathSet.has(target)) out.push(target);
    else if (validPathSet.has(`${MEMORY_ROOT}/${target}`)) out.push(`${MEMORY_ROOT}/${target}`);
  }
  return out;
}

async function collectVaultData(app) {
  const files = app.vault.getMarkdownFiles().filter(f =>
    f.path.startsWith(`${MEMORY_ROOT}/`) && !f.path.includes('/维护/版本/')
  );
  const validPathSet = new Set(files.map(f => f.path));

  async function readIndex(name) {
    const file = app.vault.getAbstractFileByPath(`${MEMORY_ROOT}/维护/${name}.json`);
    if (!file) return {};
    try {
      return JSON.parse(await app.vault.cachedRead(file)) || {};
    } catch {
      console.warn(`藏经阁未能读取「${name}」，本次按笔记目录整理。`);
      return {};
    }
  }
  const manifest = await readIndex('同步索引');
  const reviewed = await readIndex('已整理');

  const chatByNote = new Map();
  let totalMessages = 0;
  let totalDayDigests = 0;
  let pendingCount = 0;

  for (const [id, c] of Object.entries(manifest.chats || {})) {
    if (!c || !c.note) continue;
    const path = `${MEMORY_ROOT}/${c.note}`;
    if (!validPathSet.has(path)) continue;
    const source = c.source || (id.startsWith('agy:') ? 'antigravity' : 'codex');
    if (source === 'codex' || source === 'antigravity') chatByNote.set(path, source);
    const messages = Number(c.messages);
    if (Number.isInteger(messages) && messages > 0) totalMessages += messages;
    for (const [d, dig] of Object.entries(c.dayDigests || {})) {
      totalDayDigests++;
      if (reviewed[d]?.[id] !== dig) pendingCount++;
    }
  }

  const notes = [];
  const links = [];
  const resolved = (app.metadataCache && app.metadataCache.resolvedLinks) || {};

  for (const f of files) {
    const rel = f.path.slice(MEMORY_ROOT.length + 1);
    const parts = rel.split('/');
    const topDir = parts.length > 1 ? parts[0] : '核心入口';
    let category = 'review';
    if (topDir === '沟通纪要') category = 'today';
    else if (topDir === '项目') category = 'projects';
    else if (topDir === '沟通存档' && f.basename !== '聊天索引') category = 'archive';

    const text = await app.vault.cachedRead(f);
    // 同步索引优先。没有外部索引时，两个智能体各写入自己的子目录即可。
    const folderSource = category === 'archive' && parts.length > 2 ? parts[1] : '';
    let source = chatByNote.get(f.path);
    if (!source) {
      if (folderSource === '编程助手') source = 'codex';
      else if (folderSource === '反重力') source = 'antigravity';
      else if (text.includes('conversation://') && !text.includes('codex://')) source = 'antigravity';
      else source = 'dual';
    }

    const dateStr = extractDateFromText(f.basename, f.stat.mtime);
    const pendingHint = extractPendingHint(text);
    const tags = [topDir];
    if (parts.length > 2) tags.push(parts[1]);
    tags.push(source === 'antigravity' ? '反重力' : source === 'codex' ? '编程助手' : '双工具');

    // 合并 Obsidian 元数据解析链接 + 正则双向链接
    const cachedTargets = resolved[f.path] ? Object.keys(resolved[f.path]) : [];
    const regexTargets = extractWikilinksFromText(text, validPathSet);
    const mergedTargets = new Set([...cachedTargets, ...regexTargets]);
    for (const target of mergedTargets) {
      if (validPathSet.has(target) && target !== f.path) {
        links.push({ source: f.path, target });
      }
    }

    notes.push({
      path: f.path,
      title: f.basename,
      folder: parts.length > 2 ? `${parts[0]}/${parts[1]}` : topDir,
      category,
      source,
      mtime: f.stat.mtime,
      dateStr,
      shortAge: formatRelTime(f.stat.mtime),
      summary: parseNoteSummary(text),
      tags: [...new Set(tags)].slice(0, 4),
      hasPending: Boolean(pendingHint),
      pendingHint,
      code: folio(notes.length),
    });
  }

  const catRank = { projects: 0, today: 1, review: 2, archive: 3 };
  notes.sort((a, b) => (catRank[a.category] - catRank[b.category]) || (b.mtime - a.mtime));

  const todayCount = notes.filter(n => n.category === 'today').length;
  const projectsCount = notes.filter(n => n.category === 'projects').length;
  const archive = notes.filter(n => n.category === 'archive');
  const archiveCount = archive.length;
  const codexChats = archive.filter(n => n.source === 'codex').length;
  const agyChats = archive.filter(n => n.source === 'antigravity').length;
  const reviewCount = notes.filter(n => n.category === 'review').length;
  const completionPct = totalDayDigests > 0
    ? Math.round(((totalDayDigests - pendingCount) / totalDayDigests) * 100)
    : 100;

  return {
    notes,
    links,
    stats: {
      codexChats,
      agyChats,
      totalMessages,
      totalDayDigests,
      pendingCount,
      completionPct,
      todayCount,
      projectsCount,
      archiveCount,
      reviewCount,
    },
  };
}

module.exports = { collectVaultData };
