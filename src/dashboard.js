const { displayTerms, escHtml, extractDateFromText, folio, formatDateTime } = require('./format');
const { BY_KEY, HOME_SUBTITLE, HOME_TITLE, MATERIAL_PRESETS, MEMORY_ROOT, TAIJI_INFO, VOLUMES, cloneDefaults, displaySettings } = require('./config');
const { buildLayout } = require('./layout');
const { TaijiGraph3DEngine } = require('./graph');
const { FluidCardEngine, StageAmbientParticles } = require('./water');
const { inkIcon } = require('./icons');
const { InkStage } = require('./koi');
const { TAU, XIANTIAN_BAGUA } = require('./drawing');

// 观复台的目录、字帖、检索和全屏操作共用一份视图状态。
function mountMemoryDashboard(container, bridge, initialMode = 'cockpit') {
  const cleanups = [];
  const [year,month] = (bridge.initialDate || extractDateFromText('', Date.now())).split('-').map(Number);
  const state = {
    settings: displaySettings(bridge.getSettings()),
    notes: [],
    links: [],
    stats: {
      codexChats: 0,
      agyChats: 0,
      totalMessages: 0,
      pendingCount: 0,
      completionPct: 100,
      todayCount: 0,
      projectsCount: 0,
      archiveCount: 0,
      reviewCount: 0,
    },
    nav: initialMode === 'graph' ? 'graph' : 'cockpit',
    viewMode: initialMode === 'graph' ? 'graph' : 'cockpit',
    cardFilter: 'all',
    sourceTab: 'all',
    searchQuery: '',
    selectedDate: null,
    tlYear: year,
    tlMonth: month,
    selectedNotePath: null,
    ringIndex: 0,
    targetIndex: 0,
    ringZoom: 1,
    autoCruise: false,
    cruiseSpeed: 1,
    drawerOpen: false,
    editingCardIdx: 0,
    collapsedGroups: { archive: true },
  };

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'md3d-root' + (state.settings.theme === 'pine' ? ' md3d-pine' : '');
  container.appendChild(root);

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const syncLabel = bridge.syncLabel || '立即同步';
  buildLayout(root, state, syncLabel, bridge.demo);

  for (const layer of ['panels','stage','cards']) {
    const url = bridge.paintingUrl('guanfu-' + layer + '.jpg');
    root.style.setProperty('--md3d-' + layer, 'url("' + url + '")');
  }
  // 只在当前文档中使用开源字形，关闭视图时释放，无需安装系统字体。
  const fonts=root.ownerDocument.fonts;
  const family=new FontFace('藏经行楷','url("'+bridge.paintingUrl('MaShanZheng-Regular.ttf')+'")');
  fonts.add(family);
  cleanups.push(()=>fonts.delete(family));
  let toastTimer = null;
  function showToast(msg) {
    const el = root.querySelector('[data-role="toast"]');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // 水墨和节点各用一层画布，保持同一正面投影。
  const taijiGraph = new TaijiGraph3DEngine(
    root.querySelector('[data-role="graph-canvas"]'),
    root.querySelector('[data-role="graph-gl-canvas"]'),
    {
      onSelect: path => {
        if (path) {
          state.selectedNotePath = path;
          renderInspector();
        }
      },
      onOpen: path => bridge.openNote(path, false),
      onStats: gs => {
        root.querySelector('[data-role="g-nodes"]').textContent = `${gs.totalNodes}`;
        root.querySelector('[data-role="g-edges"]').textContent = `${gs.totalEdges} 条${bridge.demo ? '示例' : '真实'}星链`;
        root.querySelector('[data-role="g-yang"]').textContent = `${gs.yangCount} 篇`;
        root.querySelector('[data-role="g-yin"]').textContent = `${gs.yinCount} 篇`;
      },
    }
  );
  cleanups.push(() => taijiGraph.destroy());

  function syncGraphControls() {
    const meta = TAIJI_INFO;

    if (state.viewMode === 'graph') {
      root.querySelector('[data-role="page-title"]').textContent = meta.title;
      root.querySelector('[data-role="page-subtitle"]').textContent = meta.subtitle;
    }

    const zenTopBtn = root.querySelector('.md3d-graph-hud-top [data-gact="zen"]');
    if (zenTopBtn) zenTopBtn.classList.toggle('active', taijiGraph.zenMode);

    root.classList.toggle('zen-mode', Boolean(taijiGraph.zenMode && state.viewMode === 'graph'));

  }

  // 显式点击观赏才请求系统全屏。系统 Esc 和工具栏退出共用同一条恢复路径。
  const doc = root.ownerDocument;
  let idleTimer;
  function revealControls(e) {
    if (!taijiGraph.zenMode) return;
    if (e.type === 'pointermove') {
      const r = root.getBoundingClientRect();
      if (e.clientX < r.right - 156 || e.clientY > r.top + 78) return;
    }
    root.classList.remove('zen-idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => root.classList.add('zen-idle'), 2100);
  }

  function leaveZen() {
    if (!taijiGraph.zenMode) return;
    taijiGraph.zenMode = false;
    taijiGraph.clearHover();
    clearTimeout(idleTimer);
    root.classList.remove('zen-idle');
    syncGraphControls();
    if (doc.fullscreenElement === root) doc.exitFullscreen();
    root.querySelector('.md3d-graph-hud-top [data-gact="zen"]').focus({preventScroll:true});
    root.querySelector('[data-role="toast"]').classList.remove('show');
  }

  async function enterZen() {
    taijiGraph.zenMode = true;
    taijiGraph.clearHover();
    syncGraphControls();
    root.classList.add('zen-idle');
    root.querySelector('[data-role="toast"]').classList.remove('show');
    try {
      await root.requestFullscreen();
    } catch {
      showToast('系统全屏不可用，已展开至窗口内。按退出键返回');
    }
  }

  function onFullscreenChange() {
    if (doc.fullscreenElement !== root) leaveZen();
  }
  doc.addEventListener('fullscreenchange', onFullscreenChange);
  root.addEventListener('pointermove', revealControls);
  root.addEventListener('focusin', revealControls);
  root.addEventListener('pointerdown', revealControls);
  cleanups.push(() => {
    doc.removeEventListener('fullscreenchange', onFullscreenChange);
    root.removeEventListener('pointermove', revealControls);
    root.removeEventListener('focusin', revealControls);
    root.removeEventListener('pointerdown', revealControls);
    clearTimeout(idleTimer);
    if (doc.fullscreenElement === root) doc.exitFullscreen();
  });

  function syncNavigation() {
    const key = state.viewMode === 'graph' ? 'graph' : state.cardFilter !== 'all' ? state.cardFilter : state.nav === 'all' ? 'all' : 'cockpit';
    root.querySelectorAll('[data-nav]').forEach(btn => {
      const active = btn.dataset.nav === key;
      btn.classList.toggle('active',active);
      if (active) btn.setAttribute('aria-current','page');
      else btn.removeAttribute('aria-current');
    });
    if (key === 'graph') return;
    const sections = {
      cockpit: [HOME_TITLE, HOME_SUBTITLE],
      all: ['藏经总目','全部笔记，按更新时间排列'],
      today: ['日课纪要','以日为序，回看沟通与决策'],
      projects: ['项目经纬','从项目笔记追溯关联对话'],
      archive: ['对话实录','按来源查阅原始对话'],
      review: ['复盘心法','每周复盘、偏好与索引'],
    };
    const [title,subtitle] = sections[key];
    root.querySelector('[data-role="page-title"]').textContent = title;
    root.querySelector('[data-role="page-subtitle"]').textContent = subtitle;
    root.querySelector('[data-role="queue-title"]').textContent = key === 'all' ? '最近更新' : '经目一览';
  }

  function switchViewMode(mode) {
    state.viewMode = mode;
    root.dataset.view = mode;
    root.querySelector('[data-role="main"]').classList.toggle('graph-mode', mode === 'graph');
    if (mode === 'graph') {
      taijiGraph.selectedPath = null;
      syncGraphControls();
    } else {
      leaveZen();
    }
    syncNavigation();
    renderInspector();
  }

  syncGraphControls();

  // 四处题景与抽屉预览分别渲染，透视变化只作用于插画层。
  const cardEls = [...root.querySelectorAll('.md3d-fluid-card')];
  const cardEngines = [];
  const cardTiltStates = [];

  cardEls.forEach((cardEl, idx) => {
    const canvas = cardEl.querySelector('.md3d-fluid-canvas');
    const engine = new FluidCardEngine(canvas, () => state.settings.cards[idx], idx + 1.3);
    cardEngines.push(engine);
    const tilt = { rx: 0, ry: 0, trx: 0, try: 0, sc: 1, tsc: 1 };
    cardTiltStates.push(tilt);

    const onMove = e => {
      if (motion.matches) return;
      const rect = cardEl.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      engine.setPointer(nx, ny, true);
      tilt.try = (nx - 0.5) * 9;
      tilt.trx = -(ny - 0.5) * 8;
      tilt.tsc = 1.048;
      cardEl.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
      cardEl.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
    };
    const onLeave = () => {
      engine.setPointer(0.5, 0.5, false);
      tilt.trx = 0;
      tilt.try = 0;
      tilt.tsc = 1;
    };
    cardEl.addEventListener('pointermove', onMove);
    cardEl.addEventListener('pointerleave', onLeave);
    cleanups.push(() => {
      cardEl.removeEventListener('pointermove', onMove);
      cardEl.removeEventListener('pointerleave', onLeave);
    });
  });

  const previewCanvas = root.querySelector('[data-drawer="preview-canvas"]');
  const previewEngine = new FluidCardEngine(previewCanvas, () => state.settings.cards[state.editingCardIdx], 9.7);
  const stageParticles = new StageAmbientParticles(root.querySelector('[data-role="stage-particles"]'));

  function syncCardInkClasses() {
    cardEls.forEach((el, i) => {
      const active = state.cardFilter === el.dataset.filter;
      el.style.setProperty('--pigment',state.settings.cards[i].colorB);
      el.classList.toggle('selected', active);
      el.querySelector('.md3d-fluid-content').setAttribute('aria-pressed',String(active));
    });
    const preview = root.querySelector('[data-drawer="preview-card"]');
    preview.dataset.cardIdx = String(state.editingCardIdx);
    preview.style.setProperty('--pigment',state.settings.cards[state.editingCardIdx].colorB);
  }

  function getFilteredNotes() {
    const q = displayTerms(state.searchQuery).trim().toLowerCase();
    const notes = state.notes.filter(n => {
      if (state.cardFilter !== 'all' && n.category !== state.cardFilter) return false;
      if (state.sourceTab !== 'all' && n.source !== state.sourceTab && n.source !== 'dual') return false;
      if (state.selectedDate && n.dateStr !== state.selectedDate) return false;
      return !q || `${n.title} ${n.folder} ${n.summary} ${n.tags.join(' ')} ${n.path}`.toLowerCase().includes(q);
    });
    return state.nav === 'all' ? notes.sort((a,b) => b.mtime-a.mtime) : notes;
  }

  function renderQueue(list) {
    root.querySelector('[data-role="queue-count"]').textContent = `${list.length} 篇`;
    const wrap = root.querySelector('[data-role="queue-list"]');
    if (!list.length) {
      wrap.innerHTML = `<div class="md3d-blank">${inkIcon('search')}${state.notes.length?'未找到匹配的笔记':'暂无笔记'}</div>`;
      return;
    }
    const row = n => {
      const date = n.dateStr ? n.dateStr.slice(5).replace('-','/') : n.shortAge;
      const name = n.category === 'today' ? n.title.replace(/^(\d+)年(\d+)月(\d+)日/, '$2月$3日 ') : n.title;
      return `<button type="button" class="md3d-qitem${n.path === state.selectedNotePath ? ' active' : ''}" data-note-path="${escHtml(n.path)}" title="${escHtml(n.title)}">
        <span class="md3d-qitem-name">${escHtml(name)}</span>
        <span class="md3d-qitem-age">${escHtml(date)}</span>
      </button>`;
    };
    if (state.nav === 'all' && state.cardFilter === 'all') {
      wrap.innerHTML = list.map(row).join('');
      return;
    }
    wrap.innerHTML = ['projects','today','review','archive'].map(k => {
      const items = list.filter(n => n.category===k);
      if (!items.length) return '';
      const v=BY_KEY[k];
      const collapsed = state.cardFilter === 'all' && !state.searchQuery && !state.selectedDate && !!state.collapsedGroups[k];
      const simple = state.cardFilter !== 'all' || state.searchQuery || state.selectedDate;
      return `<div class="md3d-group" data-group="${k}">
        ${simple ? '' : `<button type="button" class="md3d-group-head" data-toggle-group="${k}" aria-expanded="${!collapsed}">
          <span class="md3d-category-dot" style="--tone:${v.tone}"></span>
          ${v.label}<span class="md3d-group-count">${items.length}</span>${inkIcon('chevron-down')}
        </button>`}
        <div class="md3d-group-items"${collapsed?' hidden':''}>${items.map(row).join('')}</div>
      </div>`;
    }).join('');
  }

  function highlightQueueActive() {
    const wrap = root.querySelector('[data-role="queue-list"]');
    const old = wrap.querySelector('.md3d-qitem.active');
    if (old) old.classList.remove('active');
    const current = [...wrap.querySelectorAll('.md3d-qitem')].find(el => el.dataset.notePath===state.selectedNotePath);
    if (!current) return;
    current.classList.add('active');
    const items=current.closest('.md3d-group-items');
    if(items?.hidden) {
      const head=items.previousElementSibling;
      items.hidden=false;
      head.setAttribute('aria-expanded','true');
      state.collapsedGroups[head.dataset.toggleGroup]=false;
    }
    const top=current.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
    if (top<0 || top+current.offsetHeight>wrap.clientHeight) {
      wrap.scrollTop += top - (wrap.clientHeight-current.offsetHeight)/2;
    }
  }

  function resetFilters() {
    state.nav = 'cockpit';
    state.sourceTab = state.cardFilter = 'all';
    state.selectedDate = null;
    state.searchQuery = searchInput.value = taijiGraph.searchQuery = '';
  }

  function refreshShelf(preferred = state.selectedNotePath) {
    const list = getFilteredNotes();
    const idx = Math.max(0, list.findIndex(n => n.path===preferred));
    state.selectedNotePath = list[idx]?.path || null;
    root.querySelectorAll('[data-src]').forEach(el => {
      const active = el.dataset.src === state.sourceTab;
      el.classList.toggle('active',active);
      el.setAttribute('aria-pressed',String(active));
    });
    syncNavigation();
    syncCardInkClasses();
    renderQueue(list);
    highlightQueueActive();
    setInscriptionList(list,idx);
    renderTimeline();
    renderInspector();
  }

  const stageEl=root.querySelector('[data-role="stage"]');
  const viewport=root.querySelector('[data-role="ring-viewport"]');
  const beads=root.querySelector('[data-role="beads"]');
  const positionLabel=root.querySelector('[data-role="position"]');
  const emptyStage=root.querySelector('[data-role="ring-empty"]');
  const pondGL=stageEl.querySelector('.md3d-pool-koi').getContext('webgl',{alpha:true,antialias:true});
  const pool=pondGL?new InkStage(pondGL):null;
  if(pool)cleanups.push(()=>{
    for(const parts of pool.shapes.values())for(const [v,i] of parts){
      pondGL.deleteBuffer(v);pondGL.deleteBuffer(i);
    }
    pondGL.deleteProgram(pool.program);
  });
  const visibleNotes=new Map();
  let ringNotes=[], drag=null, didDrag=false, glide=0, currentSpeed=0;
  const wrapIndex=i=>((i%ringNotes.length)+ringNotes.length)%ringNotes.length;

  function setInscriptionList(list,index){
    viewport.replaceChildren();beads.replaceChildren();visibleNotes.clear();
    stageParticles.nodes=[];
    stageParticles.sweep=null;
    ringNotes=list;
    state.ringIndex=state.targetIndex=index;
    glide=0;
    root.querySelector('[data-role="ring-cat-badge"]').textContent=BY_KEY[state.cardFilter]?.short||'全部';
    stageEl.querySelector('.md3d-stage-bottom').hidden=!list.length;
    emptyStage.hidden=!!list.length;
    if(!list.length) {
      emptyStage.innerHTML=state.notes.length
        ? '<strong>未找到匹配的笔记</strong><button data-action="clear-filters">清除筛选</button>'
        : `<strong>静候第一帖</strong><span>请在「${escHtml(MEMORY_ROOT)}」中添加笔记</span>`;
    }
    if(list.length<2) setCruise(false);
    for(const b of stageEl.querySelectorAll('[data-stage]')){
      if(b.dataset.stage!=='cycle-filter') b.disabled=list.length<2;
    }
    positionInscriptions();
  }

  function makeInscription(i){
    const note=ringNotes[i], {short,tone}=BY_KEY[note.category];
    const el=doc.createElement('div');
    el.className='md3d-inscription';
    el.dataset.ringIdx=String(i);
    el.dataset.notePath=note.path;
    el.setAttribute('aria-hidden','true');
    el.setAttribute('aria-label',note.title);
    const date=note.dateStr?.replaceAll('-',' · ')||'';
    const title=note.title.replace(/^\d{4}(?:年\d+月\d+日|-\d\d-\d\d)\s*/,'').replace(/[\s·]+/g,'')||note.title;
    const chars=Array.from(title);
    const text=chars.length>18?[...chars.slice(0,17),'…']:chars;
    const cols=text.length<=5?1:text.length<=12?2:3;
    const rows=Math.ceil(text.length/cols);
    const glyph=(ch,j)=>`<span class="md3d-ruling"><span style="--i:${j}">${escHtml(ch)}</span></span>`;
    const gua=XIANTIAN_BAGUA[i%8];
    el.innerHTML=`<div class="md3d-jade-face">
      <div class="md3d-jade-paint"></div>
      <span class="md3d-trigram">${gua.sym} ${gua.name}</span>
      <div class="md3d-script-lines" style="--rows:${rows};--cols:${cols}">${text.map(glyph).join('')}</div>
      <span class="md3d-red-seal">${short}</span>
      <span class="md3d-script-date">${escHtml(date)}</span>
    </div>`;
    const button=doc.createElement('button');
    button.className='md3d-bead';
    button.dataset.bead=String(i);
    button.setAttribute('aria-label','选帖 · '+note.title);
    button.title=note.title;
    const node={button,color:tone,hover:false};
    button.addEventListener('pointerenter',()=>{node.hover=true;});
    button.addEventListener('pointerleave',()=>{node.hover=false;});
    viewport.append(el);beads.append(button);
    return {el,button,node};
  }

  // 拖动、键盘、目录与玉珠均改变同一个连续位置。仅保留弧线上可见的画笺和玉珠。
  function positionInscriptions(){
    const count=ringNotes.length;
    const {w,h}=stageParticles;
    if(!count||!w||!h||state.viewMode==='graph') return;
    const center=Math.round(state.ringIndex);
    const active=wrapIndex(center);
    const half=w<485?3:4;
    const seen=new Set(),nodes=[];
    const first=Math.max(-half,-Math.floor((count-1)/2));
    const last=Math.min(half,first+count-1);
    for(let offset=first;offset<=last;offset++){
      const i=wrapIndex(center+offset);
      const d=center+offset-state.ringIndex;
      const abs=Math.abs(d);
      seen.add(i);
      if(!visibleNotes.has(i)) visibleNotes.set(i,makeInscription(i));
      const {el,button,node}=visibleNotes.get(i);
      const focus=i===active;
      // 以连续位置分配画面，即使笔记数并非五的倍数，首尾相接处仍是五种不同题景。
      const art=((center+offset)%5+5)%5;
      if(el.dataset.art!==String(art)) el.dataset.art=String(art);
      const a=Math.min(3,abs)*Math.PI/6;
      const sin=Math.sin(a),cos=Math.cos(a),side=Math.sign(d);
      const alpha=Math.max(0,Math.min(1,(2.50-abs)*2.65));
      el.hidden=alpha<=.005;
      if(!el.hidden){
        const zoom=state.ringZoom;
        const x=side*w*.401*sin*zoom;
        const z=(cos-1)*w*.402;
        const y=(1-cos)*h*.068;
        const scale=(.955+.045*cos)*zoom;
        el.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateY(${(-side*sin*43).toFixed(2)}deg) rotateZ(${(side*sin*2.1).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        el.style.opacity=String(alpha);
        el.style.setProperty('--depth',String(Math.min(.39,abs*.16)));
        el.style.setProperty('--glint',String(50-side*sin*45)+'%');
        el.style.zIndex=String(100-Math.round(32*abs));
        el.style.pointerEvents=alpha>.42?'auto':'none';
      }
      el.classList.toggle('focus',focus);
      node.focus=Math.max(0,1-abs);
      node.alpha=Math.min(1,Math.max(0,half+.5-abs));
      stageParticles.place(node,d*1.28/half);
      button.setAttribute('aria-pressed',String(focus));
      button.tabIndex=focus?0:-1;
      nodes.push(node);
    }
    for(const [i,{el,button}] of visibleNotes){
      if(seen.has(i)) continue;
      el.remove();button.remove();visibleNotes.delete(i);
    }
    stageParticles.nodes=nodes;
    const label=`${String(active+1).padStart(2,'0')} / ${String(count).padStart(2,'0')}`;
    if(positionLabel.textContent!==label) positionLabel.textContent=label;
    if(state.selectedNotePath!==ringNotes[active].path){
      if(!motion.matches) stageParticles.turn(state.autoCruise?1:glide || state.targetIndex-state.ringIndex || 1);
      state.selectedNotePath=ringNotes[active].path;
      renderInspector();
      highlightQueueActive();
    }
  }

  function turnTo(target,immediate=false) {
    if (!ringNotes.length) return;
    state.targetIndex=target;
    if(immediate || motion.matches || Math.abs(state.ringIndex-target)>3) {
      state.ringIndex=target;
      glide=0;
    }
    positionInscriptions();
  }
  function focusRingIndex(i, immediate=false) {
    const count=ringNotes.length;
    if (!count) return;
    const diff=i-wrapIndex(state.targetIndex);
    turnTo(state.targetIndex+diff-Math.round(diff/count)*count,immediate);
  }
  function setCruise(active) {
    if(state.autoCruise!==active){
      currentSpeed=0;glide=0;
      state.targetIndex=Math.round(state.ringIndex);
    }
    state.autoCruise=active;
    stageEl.classList.toggle('cruising',active);
    const b=stageEl.querySelector('[data-stage="cruise"]');
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
    b.innerHTML=active ? inkIcon('pause')+'<span>暂停换帖</span>' : inkIcon('play')+'<span>自动换帖</span>';
    b.title=active ? '暂停换帖' : '自动换帖';
  }
  function selectPath(path) {
    if (state.viewMode==='graph') {
      state.selectedNotePath=path;
      taijiGraph.focusNode(path);
      renderInspector();
      return;
    }
    setCruise(false);
    const i=ringNotes.findIndex(n=>n.path===path);
    if (i<0) {
      resetFilters();
      refreshShelf(path);
    } else {
      focusRingIndex(i,true);
    }
  }

  const stageResize=new ResizeObserver(() => {
    if (!stageEl.clientWidth) return;
    stageParticles.resize(stageEl.clientWidth,stageEl.clientHeight);
    positionInscriptions();
  });
  stageResize.observe(stageEl);
  cleanups.push(()=>stageResize.disconnect());

  stageEl.addEventListener('pointerdown',e=>{
    if (e.button!==0 || e.target.closest('button')) return;
    didDrag=false;
    if(ringNotes.length<2) return;
    glide=0;
    drag={x:e.clientX, lastX:e.clientX, time:e.timeStamp, index:state.ringIndex, speed:0};
  });
  stageEl.addEventListener('pointermove',e=>{
    if (!drag) return;
    const dx=e.clientX-drag.x;
    if (!didDrag) {
      if (Math.abs(dx)<5) return;
      didDrag=true;
      setCruise(false);
      stageEl.classList.add('dragging');
      stageEl.setPointerCapture(e.pointerId);
    }
    const stride=stageParticles.w*.222;
    const elapsed=Math.max(8,e.timeStamp-drag.time);
    drag.speed=.34*drag.speed+.66*(drag.lastX-e.clientX)*1000/(stride*elapsed);
    drag.lastX=e.clientX;
    drag.time=e.timeStamp;
    state.ringIndex=drag.index-dx/stride;
    state.targetIndex=Math.round(state.ringIndex);
    positionInscriptions();
  });
  function endDrag(e) {
    if (!drag) return;
    if(didDrag && e?.type==='pointerup' && !motion.matches && e.timeStamp-drag.time<85){
      glide=Math.max(-6,Math.min(6,drag.speed));
      const momentum=Math.sign(glide)*Math.min(.49,Math.abs(glide)*.11);
      state.targetIndex=Math.round(state.ringIndex+momentum);
    }
    if(motion.matches) turnTo(state.targetIndex,true);
    drag=null;
    stageEl.classList.remove('dragging');
  }
  stageEl.addEventListener('pointerup',endDrag);
  stageEl.addEventListener('pointercancel',endDrag);
  stageEl.addEventListener('lostpointercapture',endDrag);
  stageEl.addEventListener('pointerleave',()=>{if(!didDrag) endDrag();});

  let wheelAt=0;
  stageEl.addEventListener('wheel', e=>{
    if (!ringNotes.length) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      state.ringZoom = Math.max(.78,Math.min(1.14,state.ringZoom-e.deltaY*.001));
      positionInscriptions();
    } else if (ringNotes.length>1 && e.timeStamp-wheelAt>170) {
      const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if (Math.abs(delta)<2) return;
      wheelAt=e.timeStamp;
      setCruise(false);
      turnTo(state.targetIndex+Math.sign(delta));
    }
  },{passive:false});
  stageEl.addEventListener('keydown',e=>{
    if(!ringNotes.length) return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight') {
      e.preventDefault();
      setCruise(false);
      turnTo(state.targetIndex+(e.key==='ArrowLeft'?-1:1));
      stageEl.focus({preventScroll:true});
    } else if (e.key==='Enter' && e.target===stageEl && state.selectedNotePath) {
      e.preventDefault();
      bridge.openNote(state.selectedNotePath,false);
    }
  });

  function renderTimeline() {
    const {tlYear:y,tlMonth:m,selectedDate}=state;
    root.querySelector('[data-role="tl-label"]').textContent=`${y} 年 ${m} 月`;
    const wrap=root.querySelector('[data-role="tl-days"]');
    const days=new Date(y,m,0).getDate();
    const dates=new Map();
    for (const n of state.notes) dates.set(n.dateStr,(dates.get(n.dateStr)||0)+1);
    const today=extractDateFromText('',Date.now());
    wrap.style.setProperty('--days',String(days));
    root.querySelector('[data-tl="clear"]').classList.toggle('active',!selectedDate);
    root.querySelector('[data-tl="today"]').classList.toggle('active',today===selectedDate);
    wrap.innerHTML=Array.from({length:days},(_,i)=>{
      const ds=`${y}-${String(m).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`;
      const count=dates.get(ds)||0;
      const label=`${ds} · ${count} 篇`;
      return `<button class="md3d-tl-day${count?' has-notes':''}${selectedDate===ds?' active':''}${ds===today?' today':''}" title="${label}" aria-label="${label}" aria-pressed="${ds===selectedDate}" data-date="${ds}">${i+1}</button>`;
    }).join('');
  }

  function renderInspector() {
    const body=root.querySelector('[data-role="inspector-body"]');
    const note=state.notes.find(n=>n.path===state.selectedNotePath);
    const readBtn=root.querySelector('[data-action="mark-read"]');
    const footer=root.querySelector('.md3d-ins-footer');
    footer.hidden=!note;
    root.querySelector('[data-action="open-split"]').hidden=!note;
    if (!note) {
      body.innerHTML=`<div class="md3d-blank">${inkIcon('book-open')}选取一帖，查看详情</div>`;
      return;
    }
    if (body.dataset.path!==note.path) body.scrollTop=0;
    body.dataset.path=note.path;
    const isRead=state.settings.readNotes.includes(note.path);
    readBtn.innerHTML=isRead?inkIcon('check-check')+'已阅':inkIcon('check')+'标为已阅';
    readBtn.title=isRead?'已阅，点击打开笔记':'标为已阅';
    const source={codex:'编程助手',antigravity:'反重力',dual:'共用笔记'}[note.source];
    const volume=BY_KEY[note.category];
    const allNeighbors=taijiGraph.getNeighbors(note.path);
    const link=nb=>`<button class="md3d-neighbor-chip" data-jump-node="${escHtml(nb.path)}" title="${escHtml(nb.title)}"><span>${escHtml(nb.title)}</span>${inkIcon('arrow-up-right')}</button>`;
    const extra=allNeighbors.length-4;
    const summary=displayTerms(note.summary)
      .replace(/(?:来源\s*(?:反重力|编程助手)\s*·\s*)?项目路径\s*[（(]无绑定工作区[)）]/g,'')
      .replace(/(?:消息编号|会话编号)\s*[:：]?\s*(?:step|msg)[-_:]?\w+/gi,'')
      .replace(/(?:登记目录|项目路径|工作路径(?:记录为)?|工作目录(?:为)?)\s*[:：]?\s*(?:\/|[A-Z]:\\)[^\s。；，、]+[。]?/gi,'')
      .replace(/(?:消息编号|会话编号)\s*[:：]?\s*[\da-f-]{12,}/gi,'')
      .replace(/(?:·\s*)?(?:已归档\s*·\s*)?北京时间\s*(?=消息编号|$)/g,'')
      .replace(/^\s*[·，。、\s-]+|[·\s]+$/g,'').trim();
    const readable = summary.replace(/\/Users\/[^，。；、\n]+/g,'〔本地路径〕').replace(/\s+([。，])/g,'$1').trim();
    const lastEnd = Math.max(readable.lastIndexOf('。'),readable.lastIndexOf('！'),readable.lastIndexOf('？'));
    const summaryText = readable.length<4 ? '打开原文查看完整记录。'
      : lastEnd>=32 ? readable.slice(0,lastEnd+1)
      : note.summary.length>=148 && lastEnd!==readable.length-1 ? readable+'…' : readable;
    const row=(key,txt)=> `<div class="md3d-meta-row"><span class="md3d-meta-key">${key}</span><span class="md3d-meta-val">${escHtml(txt)}</span></div>`;
    body.innerHTML=`
      <section class="md3d-ins-lead">
        <div class="md3d-ins-code"><span>${volume.label}</span><small>${escHtml(note.code)}</small></div>
        <div class="md3d-ins-name-row"><span class="md3d-ins-name">${escHtml(note.title)}</span></div>
        <div class="md3d-ins-summary">${escHtml(summaryText)}</div>
        ${summaryText!==note.summary?`<details class="md3d-more-text"><summary>查看原始摘要</summary>${escHtml(note.summary)}</details>`:''}
      </section>
      <section class="md3d-meta-table">
        ${row('来源',source)}
        ${row('目录',note.folder)}
        ${row('更新',formatDateTime(note.mtime))}
        <div class="md3d-meta-row"><span class="md3d-meta-key">状态</span><span class="md3d-meta-val">
          <span class="md3d-state">${isRead?'已阅':'未读'}</span>${note.hasPending?'<span class="md3d-state pending">含待确认项</span>':''}
        </span></div>
        ${note.tags.length?`<div class="md3d-meta-row"><span class="md3d-meta-key">标签</span><span class="md3d-meta-val">${note.tags.map(t=>`<span class="md3d-tag-chip">${escHtml(t)}</span>`).join('')}</span></div>`:''}
      </section>
      ${note.pendingHint ? `<section class="md3d-pending">
        <div class="md3d-ai-title">${inkIcon('bookmark')}待核对</div>
        <p>${escHtml(displayTerms(note.pendingHint))}</p>
      </section>`:''}
      ${allNeighbors.length ? `<section class="md3d-related">
        <div class="md3d-ai-title">${inkIcon('waypoints')}关联笔记<span>${allNeighbors.length}</span></div>
        <div class="md3d-neighbor-list">${allNeighbors.slice(0,4).map(link).join('')}</div>
        ${extra>0?`<details><summary>其余 ${extra} 篇</summary><div class="md3d-neighbor-list">${allNeighbors.slice(4).map(link).join('')}</div></details>`:''}
      </section>`:''}`;
  }

  function renderStats() {
    const s=state.stats;
    const projects=state.notes.filter(n=>n.category==='projects'&&n.hasPending).length;
    const weeks=state.notes.filter(n=>n.category==='review'&&n.folder.startsWith('每周复盘')).length;
    const deltas={
      today:s.totalMessages ? `${Number(s.totalMessages).toLocaleString('zh-CN')} 条消息`:'每日沟通',
      projects:projects?`${projects} 项待核对`:'项目笔记',
      archive:s.codexChats+s.agyChats ? `编程助手 ${s.codexChats} · 反重力 ${s.agyChats}` : '对话存档',
      review:weeks?`${weeks} 篇周复盘`:'偏好与索引',
    };
    for (const v of VOLUMES) {
      const count=String(s[v.key+'Count']);
      root.querySelector(`[data-stat="${v.key}"]`).textContent=count;
      root.querySelector(`[data-badge="${v.key}"]`).textContent=count;
      root.querySelector(`[data-delta="${v.key}"]`).textContent=deltas[v.key];
    }
    root.querySelector('[data-role="dual-sub"]').textContent=`${state.notes.length} 篇笔记 · ${taijiGraph.edges.length} 条星链`;
    root.querySelector('[data-badge="all"]').textContent=String(state.notes.length);
    const pct=Math.min(100,Math.max(0,s.completionPct));
    root.querySelector('[data-role="digest"]').hidden=!(s.totalDayDigests ?? (s.pendingCount || pct<100));
    root.querySelector('[data-role="kpi-pct"]').textContent=pct+'%';
    root.querySelector('[data-role="kpi-sub"]').textContent=s.pendingCount?`${s.pendingCount} 条摘要待整理`:'全部摘要已整理';
    root.querySelector('[data-role="kpi-fill"]').style.width=pct+'%';
  }

  function syncDrawerUI() {
    const idx = state.editingCardIdx;
    const cfg = state.settings.cards[idx];
    const titles = VOLUMES.map(v=>v.label);
    root.querySelector('[data-drawer="card-select"]').value = String(idx);
    root.querySelector('[data-drawer="preview-title"]').textContent = titles[idx];

    ['colorA', 'colorB', 'colorC'].forEach(k => {
      root.querySelector(`[data-drawer="${k}"]`).value = cfg[k];
    });

    const opPct = Math.round((cfg.baseOpacity ?? 0.1) * 100);
    root.querySelector('[data-drawer="baseOpacity"]').value = String(opPct);
    root.querySelector('[data-val="baseOpacity"]').textContent = `${opPct}% · ${opPct <= 10 ? '薄墨' : opPct >= 80 ? '浓墨' : '淡墨'}`;

    const spVal = Math.round((cfg.speed ?? 0.85) * 100);
    root.querySelector('[data-drawer="speed"]').value = String(spVal);
    root.querySelector('[data-val="speed"]').textContent = `${(spVal / 100).toFixed(2)} 倍`;

    const inVal = Math.round((cfg.intensity ?? 1.0) * 100);
    root.querySelector('[data-drawer="intensity"]').value = String(inVal);
    root.querySelector('[data-val="intensity"]').textContent = `${inVal}%`;

    const ptVal = Math.round((cfg.perturb ?? 1.15) * 100);
    root.querySelector('[data-drawer="perturb"]').value = String(ptVal);
    root.querySelector('[data-val="perturb"]').textContent = `${ptVal}%`;

    root.querySelector('[data-drawer="quality"]').value = cfg.quality || 'high';

    root.querySelectorAll('[data-preset]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.preset === cfg.preset);
    });
    syncCardInkClasses();
  }

  let savedMaterials;
  let drawerTrigger;
  function setDrawerOpen(open, cardIdx) {
    if(open && !state.drawerOpen){
      drawerTrigger = doc.activeElement;
      savedMaterials = state.settings.cards;
      state.settings.cards = savedMaterials.map(c=>({...c}));
    }
    if(!open && savedMaterials){
      state.settings.cards=savedMaterials;
      savedMaterials=null;
      syncCardInkClasses();
    }
    if (typeof cardIdx === 'number') state.editingCardIdx = cardIdx;
    state.drawerOpen = open;
    root.querySelector('[data-role="drawer"]').inert = !open;
    for (const el of root.querySelectorAll('.md3d-sidebar,.md3d-main,.md3d-inspector')) el.inert=open;
    root.querySelector('[data-role="drawer"]').classList.toggle('open', open);
    root.querySelector('[data-role="drawer-backdrop"]').classList.toggle('open', open);
    if (open) {
      syncDrawerUI();
      root.querySelector('[data-action="close-drawer"]').focus({preventScroll:true});
    } else {
      drawerTrigger?.focus({preventScroll:true});
    }
  }

  root.addEventListener('click', async e => {
    const jumpBtn = e.target.closest('[data-jump-node]');
    if (jumpBtn) {
      selectPath(jumpBtn.dataset.jumpNode);
      return;
    }

    const gfilterBtn = e.target.closest('[data-gfilter]');
    if (gfilterBtn) {
      root.querySelectorAll('[data-gfilter]').forEach(x => x.classList.toggle('active', x === gfilterBtn));
      taijiGraph.filterGroup = gfilterBtn.dataset.gfilter;
      if (state.viewMode === 'graph') {
        taijiGraph.hoveredPath = null;
        taijiGraph.selectedPath = null;
      }
      return;
    }

    const gactBtn = e.target.closest('[data-gact]');
    if (gactBtn) {
      const act = gactBtn.dataset.gact;
      if (act === 'pulses') {
        taijiGraph.showPulses = !taijiGraph.showPulses;
        gactBtn.classList.toggle('active', taijiGraph.showPulses);
      } else if (act === 'zen') {
        if (taijiGraph.zenMode) leaveZen();
        else await enterZen();
      }
      return;
    }

    const tuneBtn = e.target.closest('[data-tune-idx]');
    if (tuneBtn) {
      e.stopPropagation();
      setDrawerOpen(true, Number(tuneBtn.dataset.tuneIdx));
      return;
    }

    const cardEl = e.target.closest('.md3d-fluid-card');
    if (cardEl) {
      const key = cardEl.dataset.filter;
      state.cardFilter = state.cardFilter===key ? 'all' : key;
      state.nav = state.cardFilter==='all'?'cockpit':key;
      refreshShelf();
      return;
    }

    const navEl = e.target.closest('[data-nav]');
    if (navEl) {
      const nav = navEl.dataset.nav;
      delete root.dataset.sheet;
      if (nav==='settings') return setDrawerOpen(true,state.editingCardIdx);
      if (nav==='prefs') return bridge.openNote(`${MEMORY_ROOT}/长期偏好与决策.md`,false);
      if (nav==='graph') {
        state.nav='graph';
        if(!state.selectedNotePath) state.selectedNotePath=state.notes[0]?.path || null;
        return switchViewMode('graph');
      }
      const fromGraph=state.viewMode==='graph';
      resetFilters();
      state.nav=nav;
      if (BY_KEY[nav]) state.cardFilter=nav;
      switchViewMode('cockpit');
      refreshShelf(fromGraph && nav==='cockpit' ? state.selectedNotePath : null);
      return;
    }
    const qtab=e.target.closest('[data-src]');
    if(qtab) {
      state.sourceTab=qtab.dataset.src;
      refreshShelf();
      return;
    }
    const group=e.target.closest('[data-toggle-group]');
    if(group) {
      const key=group.dataset.toggleGroup;
      const collapsed=!state.collapsedGroups[key];
      state.collapsedGroups[key]=collapsed;
      group.setAttribute('aria-expanded',String(!collapsed));
      group.nextElementSibling.hidden=collapsed;
      return;
    }
    const qitem=e.target.closest('.md3d-qitem');
    if(qitem) {
      selectPath(qitem.dataset.notePath);
      return;
    }
    const ring=e.target.closest('[data-ring-idx]');
    const bead=e.target.closest('[data-bead]');
    if(ring || bead) {
      if (ring && didDrag) {didDrag=false;return;}
      setCruise(false);
      const index=Number(ring ? ring.dataset.ringIdx : bead.dataset.bead);
      if (ring && state.selectedNotePath===ring.dataset.notePath) bridge.openNote(ring.dataset.notePath,false);
      else focusRingIndex(index);
      return;
    }
    const day=e.target.closest('[data-date]');
    const calendar=e.target.closest('[data-tl]');
    if(day||calendar) {
      if(day) {
        state.selectedDate=state.selectedDate===day.dataset.date?null:day.dataset.date;
      } else {
        const act=calendar.dataset.tl;
        state.selectedDate=null;
        if(act==='today') {
          state.selectedDate=extractDateFromText('',Date.now());
          [state.tlYear,state.tlMonth]=state.selectedDate.split('-').map(Number);
        } else if (act==='prev'||act==='next') {
          const dt=new Date(state.tlYear,state.tlMonth+(act==='prev'?-2:0),1);
          state.tlYear=dt.getFullYear();
          state.tlMonth=dt.getMonth()+1;
        }
      }
      refreshShelf();
      if (day) root.querySelector(`[data-date="${day.dataset.date}"]`)?.focus({preventScroll:true});
      return;
    }
    const stageBtn=e.target.closest('[data-stage]');
    if(stageBtn) {
      const act=stageBtn.dataset.stage;
      if (act==='cruise') {
        setCruise(!state.autoCruise);
      } else if (act==='speed') {
        state.cruiseSpeed=state.cruiseSpeed===1?2:1;
        const fast=state.cruiseSpeed===2;
        stageBtn.textContent=state.cruiseSpeed+'×';
        stageBtn.setAttribute('aria-pressed',String(fast));
        stageBtn.setAttribute('aria-label',fast?'两倍速度，切换为一倍':'一倍速度，切换为两倍');
      } else if (act==='cycle-filter') {
        const keys=['all',...VOLUMES.map(v=>v.key)];
        state.cardFilter=keys[(keys.indexOf(state.cardFilter)+1)%keys.length];
        state.nav=state.cardFilter==='all'?'cockpit':state.cardFilter;
        refreshShelf();
      } else {
        setCruise(false);
        if(act==='reset') {
          state.ringZoom=1;
          focusRingIndex(0);
        } else turnTo(state.targetIndex+(act==='prev'?-1:1));
      }
      return;
    }

    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      const name = presetBtn.dataset.preset;
      const p = MATERIAL_PRESETS[name];
      if (p) {
        Object.assign(state.settings.cards[state.editingCardIdx], { preset: name, ...p });
        syncDrawerUI();
      }
      return;
    }

    const drawerAct = e.target.closest('[data-drawer-act]');
    if (drawerAct) {
      const act = drawerAct.dataset.drawerAct;
      if (act === 'reset') {
        const defs = cloneDefaults();
        state.settings.cards[state.editingCardIdx] = defs.cards[state.editingCardIdx];
        syncDrawerUI();
        showToast('已恢复本幅画的原色');
      } else if (act === 'apply-all') {
        const { speed, intensity, perturb, quality, touch }=state.settings.cards[state.editingCardIdx];
        for(const card of state.settings.cards) Object.assign(card,{speed,intensity,perturb,quality,touch});
        syncDrawerUI();
        showToast('四景动效已统一，保留各自设色');
      } else if (act === 'save') {
        await bridge.saveSettings(state.settings);
        savedMaterials=null;
        showToast('已保存设色');
        setDrawerOpen(false);
      }
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (actionEl) {
      const act = actionEl.dataset.action;
      if(act==='clear-filters') {
        resetFilters();
        refreshShelf();
      } else if (act==='nav-sheet'||act==='ins-sheet') {
        root.dataset.sheet=act==='nav-sheet'?'menu':'detail';
      } else if (act==='hide-sheet') {
        delete root.dataset.sheet;
      } else if (act==='theme') {
        state.settings.theme=state.settings.theme==='pine'?'dark':'pine';
        const light=state.settings.theme==='pine';
        root.classList.toggle('md3d-pine',light);
        root.querySelector('.md3d-actions [data-action="theme"]').innerHTML=inkIcon(light?'moon':'sun');
        await bridge.saveSettings(state.settings);
      } else if (act==='drawer') {
        setDrawerOpen(!state.drawerOpen,state.editingCardIdx);
      } else if (act==='close-drawer') {
        setDrawerOpen(false);
      } else if (act==='open-index') {
        delete root.dataset.sheet;
        bridge.openNote(`${MEMORY_ROOT}/记忆索引.md`,false);
      } else if ((act==='edit-note'||act==='open-split') && state.selectedNotePath) {
        bridge.openNote(state.selectedNotePath,act==='open-split');
      } else if (act==='mark-read' && state.selectedNotePath) {
        if (state.settings.readNotes.includes(state.selectedNotePath)) {
          bridge.openNote(state.selectedNotePath,false);
        } else {
          state.settings.readNotes.push(state.selectedNotePath);
          await bridge.saveSettings(state.settings);
          renderInspector();
          showToast('已标为已阅');
        }
      } else if (act==='sync') {
        const label=actionEl.querySelector('span');
        actionEl.disabled=true;
        actionEl.classList.add('syncing');
        label.textContent='处理中';
        try {
          const msg=await bridge.runSync();
          await refreshData();
          showToast(msg);
        } catch (err) {
          console.error(err);
          showToast(syncLabel+'未完成，请检查笔记库与同步设置。');
        } finally {
          actionEl.classList.remove('syncing');
          actionEl.disabled=false;
          label.textContent=syncLabel;
        }
      }
    }
  });

  root.addEventListener('dblclick', e => {
    const qitem = e.target.closest('.md3d-qitem[data-note-path]');
    if (qitem) bridge.openNote(qitem.dataset.notePath, false);
  });

  root.querySelector('[data-role="drawer-backdrop"]').addEventListener('click', () => setDrawerOpen(false));

  const searchInput = root.querySelector('[data-role="search"]');
  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    taijiGraph.searchQuery = displayTerms(searchInput.value);
    if (state.viewMode === 'graph') {
      taijiGraph.hoveredPath = null;
      taijiGraph.selectedPath = null;
    }
    if (state.viewMode === 'graph' && searchInput.value.trim()) {
      const hit = state.notes.find(n => n.title.toLowerCase().includes(taijiGraph.searchQuery.trim().toLowerCase()));
      if (hit) {
        state.selectedNotePath = hit.path;
        taijiGraph.focusNode(hit.path);
        renderInspector();
      }
    } else {
      if (state.viewMode !== 'graph') refreshShelf();
    }
  });

  const onKeyDown = e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      if (!state.drawerOpen && !taijiGraph.zenMode && (root.contains(document.activeElement) || container.offsetParent !== null)) {
        e.preventDefault();
        searchInput.focus();
      }
    } else if (e.key === 'Escape') {
      if (state.drawerOpen) setDrawerOpen(false);
      else if (root.dataset.sheet) delete root.dataset.sheet;
      else if (taijiGraph.zenMode) leaveZen();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

  root.querySelector('[data-drawer="card-select"]').addEventListener('change', e => {
    state.editingCardIdx = Number(e.target.value);
    syncDrawerUI();
  });

  ['colorA', 'colorB', 'colorC'].forEach(k => {
    root.querySelector(`[data-drawer="${k}"]`).addEventListener('input', e => {
      state.settings.cards[state.editingCardIdx][k] = e.target.value;
      state.settings.cards[state.editingCardIdx].preset = 'Custom';
      syncDrawerUI();
    });
  });

  root.querySelector('[data-drawer="baseOpacity"]').addEventListener('input', e => {
    state.settings.cards[state.editingCardIdx].baseOpacity = Number(e.target.value) / 100;
    syncDrawerUI();
  });
  root.querySelector('[data-drawer="speed"]').addEventListener('input', e => {
    state.settings.cards[state.editingCardIdx].speed = Number(e.target.value) / 100;
    syncDrawerUI();
  });
  root.querySelector('[data-drawer="intensity"]').addEventListener('input', e => {
    state.settings.cards[state.editingCardIdx].intensity = Number(e.target.value) / 100;
    syncDrawerUI();
  });
  root.querySelector('[data-drawer="perturb"]').addEventListener('input', e => {
    state.settings.cards[state.editingCardIdx].perturb = Number(e.target.value) / 100;
    syncDrawerUI();
  });
  root.querySelector('[data-drawer="quality"]').addEventListener('change', e => {
    state.settings.cards[state.editingCardIdx].quality = e.target.value;
    syncDrawerUI();
  });

  let rafId = 0;
  let lastTs = performance.now(), lastMotion=lastTs;
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const isLight = false;

    if (state.viewMode === 'graph') {
      taijiGraph.render(motion.matches ? 0 : dt, motion.matches ? 0 : now * 0.001, isLight);
    } else {
      for (let i=0;i<cardEngines.length;i++) {
        cardEngines[i].render(motion.matches?0:dt);
        const t=cardTiltStates[i];
        t.rx+=(t.trx-t.rx)*Math.min(1,dt*11);
        t.ry+=(t.try-t.ry)*Math.min(1,dt*11);
        t.sc+=(t.tsc-t.sc)*Math.min(1,dt*11);
        cardEls[i].style.setProperty('--tilt',motion.matches?'none':`perspective(900px) rotateX(${t.rx.toFixed(2)}deg) rotateY(${t.ry.toFixed(2)}deg) scale(${t.sc.toFixed(4)})`);
      }
      // 保留旧版每圈十二个等分、每秒 0.24 弧度的速度，索引独立于笔记数。
      const elapsed=Math.min(.18,(now-lastMotion)/1000);
      lastMotion=now;
      const frozen=drag || state.drawerOpen || stageParticles.nodes.some(n=>n.hover);
      if(state.autoCruise && !frozen){
        const speed=state.cruiseSpeed*.24*12/TAU;
        currentSpeed+=(speed-currentSpeed)*(1-Math.exp(-elapsed*13));
        state.ringIndex+=elapsed*currentSpeed;
        state.targetIndex=Math.round(state.ringIndex);
        positionInscriptions();
      } else if(!state.autoCruise && !drag && state.targetIndex!==state.ringIndex) {
        const goal=state.targetIndex;
        const delta=state.ringIndex-goal;
        const v=glide+delta*14;
        const damp=Math.exp(-elapsed*14);
        state.ringIndex=goal+(delta+v*elapsed)*damp;
        glide=(glide-v*14*elapsed)*damp;
        if(Math.abs(state.ringIndex-goal)<.0008 && Math.abs(glide)<.02){
          glide=0;state.ringIndex=goal;
        }
        positionInscriptions();
      }
      const lakeTime=motion.matches?0:now*.001;
      stageParticles.render(lakeTime,elapsed,pool);
    }

    if (state.drawerOpen) {
      previewEngine.render(motion.matches?0:dt);
    }

    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);
  cleanups.push(() => cancelAnimationFrame(rafId));
  cleanups.push(() => {
    cardEngines.forEach(e => e.destroy());
    previewEngine.destroy();
  });

  async function refreshData() {
    const data = await bridge.loadVaultData();
    state.notes = data.notes.map((n,i)=>({
      ...n,title:displayTerms(n.title),folder:displayTerms(n.folder),tags:n.tags.map(displayTerms),
      code:/^第.+帖$/.test(n.code)?n.code:folio(i)
    }));
    state.links = data.links || [];
    state.stats = data.stats;
    taijiGraph.setData(state.notes, state.links);
    renderStats();
    if (state.viewMode==='graph') {
      if (!state.notes.some(n=>n.path===state.selectedNotePath)) state.selectedNotePath=state.notes[0]?.path||null;
      renderInspector();
    } else refreshShelf();
  }

  refreshData();

  return {
    refreshData,
    openHome() {root.querySelector('[data-nav="cockpit"]').click();},
    openGraphMode() {
      root.querySelectorAll('[data-nav]').forEach(x => x.classList.toggle('active', x.dataset.nav === 'graph'));
      state.nav = 'graph';
      switchViewMode('graph');
    },
    destroy() {
      clearTimeout(toastTimer);
      cleanups.forEach(fn => {
        try { fn(); } catch {}
      });
    },
  };
}

module.exports = { mountMemoryDashboard };
