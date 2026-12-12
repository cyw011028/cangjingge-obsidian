const { mountMemoryDashboard } = require('../src/dashboard');
const { BY_KEY, cloneDefaults } = require('../src/config');

const { example, incoming, ink } = JSON.parse(document.getElementById('sample').textContent);
const dialog=document.getElementById('reader');
const library=new Map(example.data.notes.map(n=>[n.path,n]));
const related=dialog.querySelector('nav');
dialog.querySelector('button').onclick=()=>dialog.close();
dialog.addEventListener('keydown',e=>e.stopPropagation());
function readVolume(path) {
  const n=library.get(path);
  dialog.querySelector('h2').textContent=n.title;
  dialog.querySelector('small').textContent=BY_KEY[n.category].label+'   ·   '+n.dateStr;
  dialog.querySelector('.prose').textContent=example.bodies[path];
  related.replaceChildren();
  for (const edge of example.data.links) {
    if(edge.source!==path) continue;
    const next=document.createElement('button');
    next.textContent=library.get(edge.target).title+'  ↗';
    next.onclick=()=>readVolume(edge.target);
    related.appendChild(next);
  }
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  dialog.querySelector('#dismiss').focus();
}
let settings=cloneDefaults();
mountMemoryDashboard(document.getElementById('app'),{
  demo: true,
  initialDate: example.data.notes[0].dateStr,
  getSettings:()=>settings,
  paintingUrl:name=>ink[name],
  saveSettings:async updated=>{settings=updated;},
  syncLabel:'立即同步',
  runSync:async()=>{
    if(library.has(incoming.note.path)) return '示例库已是最新 · 共 48 篇';
    // 示例库在本地演示一次入库，给图标留出一段可辨识的过渡时间。
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,820));
    const {note,body,stats,links}=incoming;
    library.set(note.path,note);
    example.bodies[note.path]=body;
    example.data.notes.unshift(note);
    example.data.stats=stats;
    example.data.links.push(...links);
    return '示例同步完成 · 新增《松间听泉》与 2 条星链';
  },
  loadVaultData:async()=>example.data,
  openNote:readVolume
});
document.querySelector('.md3d-root').appendChild(dialog);
