function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 仅改变面板中的名称。原始文档、索引键和跳转路径保持不变。
function displayTerms(value) {
  return value.replace(/\bCodex\b/gi,'编程助手').replace(/\bAntigravity\b/gi,'反重力')
    .replace(/\bObsidian Vault\b/gi,'笔记库').replace(/\bObsidian\b/gi,'黑曜石').replace(/\bMarkdown\b/gi,'标记文档');
}
function folio(index) {
  const digits='〇一二三四五六七八九';
  return '第'+String(index+1).padStart(3,'0').replace(/\d/g,d=>digits[d])+'帖';
}

function formatRelTime(ts) {
  if (!ts) return '近期';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return mins <= 1 ? '刚刚' : `${mins}分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `今天 ${new Date(ts).toTimeString().slice(0, 5)}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return '昨天';
  if (days < 30) return `${days}天前`;
  return new Date(ts).toISOString().slice(0, 10);
}

function formatDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function extractDateFromText(name, mtime) {
  const cn = name.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (cn) return `${cn[1]}-${String(cn[2]).padStart(2, '0')}-${String(cn[3]).padStart(2, '0')}`;
  const iso = name.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  if (mtime) return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date(mtime));
  return '';
}

module.exports = { displayTerms, escHtml, extractDateFromText, folio, formatDateTime, formatRelTime };
