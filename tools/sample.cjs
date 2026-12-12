const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { collectVaultData } = require('../src/vault');

// 只索引下面创建的虚构笔记，不枚举本机目录。
module.exports = async function createSample(dest) {
  const root='跨项目记忆库/';
  const time=Date.parse('2026-12-12T18:36:00+08:00');
  const at=(days,minutes=0)=>time-days*86400000-minutes*60000;
  const day=timestamp=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short'}).format(new Date(timestamp));
  const files=new Map();
  const manifest={chats:{}}, reviewed={};
  function add(file, text, mtime){
    const rel=root+file;
    assert(!files.has(rel),rel);
    fs.mkdirSync(path.dirname(dest+rel),{recursive:true});
    fs.writeFileSync(dest+rel,text+'\n');
    fs.utimesSync(dest+rel,mtime/1000,mtime/1000);
    files.set(rel,{path:rel,basename:path.basename(file,'.md'),stat:{mtime}});
  }
  const note=(name,body,links,mtime)=>{
    const content=['# '+path.basename(name),body,'## 相关笔记',...links.map(n=>'[[跨项目记忆库/'+n+'|'+path.basename(n)+']]')].join('\n\n');
    add(name+'.md',content,mtime);
  };
  const books=[
    ['溪山行旅图册','第一册从清晨的渡口开始。翻过溪桥，循着松影入山，最后一页只留远处的一点帆。六幅小景已经排好，扉页题签待确认。','第一幅只取岸边半截栈桥，撑船人留在雾里。','松枝斜伸到画外，翻页后由下一座山接住。','先印小样，检查折页会不会把小舟截成两半。'],
    ['听雨茶席','竹帘垂到窗台，客席朝向院心。檐下的雨水落在青石上，坐在屋里便能听出疏密。','席上用两只青白瓷杯，一柄细竹茶则。','窗边留出一人走动的宽度，添水时不打扰客人。','在午后三时试了一遍，竹帘的影子恰好落在杯沿。'],
    ['竹影小筑','给溪边的小亭画一张立面图。檐角收在竹梢下，朝水一侧不装窗，抬头就能望见对岸。','保留两处旧柱脚，让栏杆顺着石岸转弯。','竹帘卷起时应当能看到完整的山尖。','亭边的路用碎石铺，雨天再看一遍排水。'],
    ['四时花笺','四张信纸各选一种枝叶。春桃、夏荷、秋桂、冬梅依次从纸角探入，中央留给手写的字。','春笺选浅粉桃花，只画一枝。','荷叶边缘保留水分自然渗开的痕迹。','四张纸的落款都向内收一指，装封后仍看得到。'],
    ['松风琴谱','这首小曲分为三段。前两段有松涛和石泉，最后一段放慢，收在一声很轻的泛音上。','第一段只用低音，空两拍再接第二句。','石泉这一节录了两次，第二遍的间隔更从容。','尾声保留自然散去的余音，等屋里静下来再停录。'],
    ['白鹤观云','在山坳选了两处观景台，准备画一组白鹤越过云层的连景。清晨逆光时的羽色待核实。','把近处的松针画深，给白鹤留一片亮天空。','第二张让翅尖越过山脊，和第一张的姿态错开。','傍晚在东侧平台看云，远山比午后多出一重。'],
    ['月下泛舟','沿芦苇荡画一张短途水路图。小舟穿过石拱桥，转向北岸，在月亮刚映到水面时靠岸。','岸上的两株柳树可以当作转弯的标志。','船尾画两笔淡淡的水痕，留出月影的位置。','最后一页记下回程的钟声和桥洞里的回响。'],
    ['山居雅集','春日雅集只设三席。东窗写字，西窗听琴，廊下备茶。来客可沿小径走到后院看花。','请柬只写日期与方位，背面添一幅手绘小路。','写字的长案靠窗，纸镇放在风来的那一边。','散席时把各自写下的一句诗装订成册。'],
  ];
  const subjects=['起意','推敲','收笔'];
  const journal=[],projects=[],logs=[];
  books.forEach(([title,intro,...entries],i)=>{
    const date=day(at(i)), pname='项目/'+title;
    const diary='沟通纪要/'+date+' 山居日课';
    const records=entries.map((_,j)=>'沟通存档/'+title+' · '+subjects[j]);
    journal.push(diary);projects.push(pname);logs.push(...records);
    note(pname,intro,[diary,...records],at(i));
    note(diary,'今日整理《'+title+'》。'+entries[0]+'\n\n'+entries[2],[pname,records[1]],at(i,15));
    records.forEach((name,j)=>{
      const agy=(i+j)%3===0;
      const key='example-'+(i*3+j+1);
      const mark='draft-'+i+'-'+j;
      manifest.chats[key]={source:agy?'antigravity':'codex',note:name+'.md',messages:2,dayDigests:{[date]:mark}};
      if(i!==0 || j===0) (reviewed[date]??={})[key]=mark;
      note(name,'问　'+['《'+title+'》从哪里开始？','还有什么细节值得再看一眼？','这一卷怎样收尾？'][j]+'\n\n答　'+entries[j],[pname],at(i,120-j*30));
    });
  });
  const reviews=['溪桥与疏雨','花笺入册','松涛与鹤影','月色归舟'];
  const weeks=reviews.map(s=>'每周复盘/'+s);
  reviews.forEach((title,k)=>note(weeks[k],
    ['把两卷从头到尾读了一遍。山路在雾里转弯，茶席的雨声刚好接上后半程。','亭子的竹影落到了纸上。下次试印时，把色样放在日光和灯下各看一遍。','琴谱和连景有相似的停顿。画上留一点云，曲子里也留一段静。','小舟停回渡口，这次雅集从图册里选了三张画挂在长廊。'][k],
    projects.slice(k*2,k*2+2).concat(journal.slice(k*2,k*2+2)),at(k*2,45)));
  note('记忆索引','这里是云间示例库。八个山居小项目串起一套虚构的日课、对话与复盘，点选关联笔记即可循迹阅读。',[...projects,'沟通存档/聊天索引','长期偏好与决策'],at(0,8));
  note('沟通存档/聊天索引','从起意、推敲到收笔，每个项目收录三段虚构对话。按下方链接可直接翻到对应的一卷。',logs,at(0,11));
  note('长期偏好与决策','先看山水，再动笔。小稿只记一件事，题签写在留白处。成册之前，逐页复核作者、日期与画名。',weeks,at(5,10));
  add('维护/同步索引.json',JSON.stringify(manifest,null,2),at(0));
  add('维护/已整理.json',JSON.stringify(reviewed,null,2),at(0));

  const app={metadataCache:{resolvedLinks:{}},vault:{
    getMarkdownFiles:()=>Array.from(files.values()).filter(f=>f.path.endsWith('.md')),
    getAbstractFileByPath:n=>files.get(n),
    cachedRead:async f=>fs.readFileSync(dest+f.path,'utf8'),
  }};
  const snapshot = await collectVaultData(app);
  const bodies=Object.fromEntries(snapshot.notes.map(n=>[n.path,fs.readFileSync(dest+n.path,'utf8').split('## 相关笔记')[0].split('\n').slice(1).join('\n').trim()]));

  // 第一次「立即同步」时加入一篇虚构项目，展示两条新关联。样例库原文件保持 47 篇。
  const subject='松间听泉';
  const extra={basename:subject,path:root+'项目/'+subject+'.md',stat:{mtime:at(0,-7)}};
  const prose='松径尽头有一方石潭。把琴声录在左岸，另一头只收水声。等竹亭里的晚风停了，再把两段声音合在一起。';
  const text=['# '+subject,prose,'## 相关笔记',...['松风琴谱','竹影小筑'].map(title=>'[[跨项目记忆库/项目/'+title+'|'+title+']]')].join('\n\n');
  files.set(extra.path,extra);
  const read=app.vault.cachedRead;
  app.vault.cachedRead=f=>f.path===extra.path?Promise.resolve(text):read(f);
  const next=await collectVaultData(app);
  const links=next.links.filter(l=>l.source===extra.path);
  assert.equal(next.links.length,128);
  const incoming = { note: next.notes[0], body: prose, stats: next.stats, links };
  for (const n of [...snapshot.notes, incoming.note]) n.shortAge = n.dateStr;
  return { example: { data: snapshot, bodies }, incoming };
};
