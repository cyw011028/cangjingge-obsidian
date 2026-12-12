const { inkIcon } = require('./icons');
const { HOME_SUBTITLE, HOME_TITLE, MATERIAL_PRESETS, VOLUMES } = require('./config');

function buildLayout(root, state, syncLabel, demo) {
  const navItem = (key, label, icon, title, count = false) => `
    <button type="button" data-nav="${key}" title="${title}" class="md3d-nav-item${state.nav === key ? ' active' : ''}"${state.nav === key ? ' aria-current="page"' : ''}>
      ${inkIcon(icon)}<span>${label}</span>${count ? `<span class="md3d-nav-badge" data-badge="${key}">0</span>` : ''}
    </button>`;
  const control = (action, name, icon, cls='md3d-icon-btn') =>
    `<button type="button" class="${cls}" data-action="${action}" title="${name}" aria-label="${name}">${inkIcon(icon)}</button>`;

  root.dataset.view = state.viewMode;
  root.innerHTML = `
    <aside class="md3d-sidebar" aria-label="藏经阁目录">
      <div class="md3d-brand">
        <div class="md3d-brand-text"><span class="md3d-brand-mark">藏经阁</span>
          <span class="md3d-brand-sub">致虚极，守静笃</span></div>
      </div>
      <nav class="md3d-nav" data-role="nav" aria-label="主目录">
        <div class="md3d-nav-label">观 道</div>
        ${navItem('cockpit', '观复总览', 'compass', '回到首页并清除筛选')}
        ${navItem('graph', '太极星图', 'orbit', '查看太极八卦与笔记星链')}
        <div class="md3d-nav-label">典 藏</div>
        ${navItem('all', '藏经总目', 'library-big', '按更新时间浏览全部笔记', true)}
        ${VOLUMES.map(v => navItem(v.key,v.label,v.icon,({today:'每日沟通纪要',projects:'项目笔记',archive:'对话存档',review:'复盘、索引与偏好'})[v.key],true)).join('')}
        <div class="md3d-nav-label">修 习</div>
        ${navItem('prefs', '行事心法', 'scroll-text', '打开长期偏好与决策')}
        ${navItem('settings', '丹青设色', 'palette', '调整四幅画的色彩与动效')}
      </nav>
      <div class="md3d-sidebar-footer">
        <div class="md3d-digest" data-role="digest" title="按同步索引中的每日会话摘要计算，独立于笔记已读状态">
          <div class="md3d-digest-head">摘要整理<span data-role="kpi-pct"></span></div>
          <div class="md3d-kpi-bar"><div class="md3d-kpi-fill" data-role="kpi-fill"></div></div>
          <div data-role="kpi-sub"></div>
        </div>
        <button class="md3d-library" data-action="open-index" title="打开藏经索引">
          ${inkIcon('database')}<span><b>${demo ? '藏经索引 · 示例' : '藏经索引'}</b><small data-role="dual-sub"></small></span>
        </button>
      </div>
    </aside>
    <div class="md3d-sheet-shade" data-action="hide-sheet"></div>
    <main class="md3d-main${state.viewMode === 'graph' ? ' graph-mode' : ''}" data-role="main">
      <header class="md3d-topbar">
        ${control('nav-sheet','查看目录','menu','md3d-icon-btn md3d-menu-toggle')}
        <div class="md3d-title-block">
          <h1 class="md3d-title" data-role="page-title">${HOME_TITLE}</h1>
          <div class="md3d-subtitle" data-role="page-subtitle">${HOME_SUBTITLE}</div>
        </div>
        <div class="md3d-search-wrap">
          ${inkIcon('search')}
          <input class="md3d-search-input" data-role="search" type="search" aria-label="搜索笔记、目录或标签" placeholder="搜索笔记、目录或标签" />
        </div>
        <div class="md3d-actions">
          ${control('theme','切换墨绿与松青',state.settings.theme==='pine'?'moon':'sun')}
          ${control('drawer','丹青设色','sliders-horizontal')}
          ${control('open-index','打开藏经索引','book-open-text')}
          ${control('ins-sheet','查看笔记详情','panel-right-open','md3d-icon-btn md3d-ins-toggle')}
          <button class="md3d-primary-btn" data-action="sync" title="${syncLabel}" aria-label="${syncLabel}">${inkIcon('refresh-cw')}<span>${syncLabel}</span></button>
        </div>
      </header>
      <section class="md3d-cards-grid" data-role="cards" aria-label="按篇目筛选">
        ${VOLUMES.map((v,i) => `
          <div class="md3d-fluid-card" data-card-idx="${i}" data-filter="${v.key}">
            <canvas class="md3d-fluid-canvas" aria-hidden="true"></canvas>
            <div class="md3d-paint" aria-hidden="true"></div>
            <div class="md3d-fluid-glare" aria-hidden="true"></div>
            <button type="button" class="md3d-fluid-content" aria-pressed="false">
              <span class="md3d-card-title">${v.label}</span>
              <span class="md3d-card-metric"><span class="md3d-card-num" data-stat="${v.key}">0</span><span class="md3d-card-unit">${v.unit}</span></span>
              <span class="md3d-card-delta" data-delta="${v.key}"></span>
            </button>
            <button class="md3d-card-tune" data-tune-idx="${i}" aria-label="调整${v.label}配色" title="调整${v.label}配色">${inkIcon('sliders-horizontal')}</button>
          </div>`).join('')}
      </section>
      <section class="md3d-lower">
        <div class="md3d-queue-panel">
          <div class="md3d-queue-head">
            <span class="md3d-queue-title">${inkIcon('layers')}<span data-role="queue-title">经目一览</span></span>
            <span class="md3d-queue-badge" data-role="queue-count" aria-live="polite"></span>
          </div>
          <div class="md3d-queue-tabs" data-role="source-tabs" aria-label="笔记来源">
            <button class="md3d-qtab active" aria-pressed="true" data-src="all">全部</button>
            <button class="md3d-qtab" aria-pressed="false" data-src="codex" title="编程助手与共用笔记">编程助手</button>
            <button class="md3d-qtab" aria-pressed="false" data-src="antigravity" title="反重力与共用笔记">反重力</button>
          </div>
          <div class="md3d-queue-list" data-role="queue-list"></div>
        </div>

        <div class="md3d-stage-col">
          <div class="md3d-stage" data-role="stage" role="region" aria-label="水墨字帖，左右方向键换帖，回车打开" tabindex="0">
            <canvas class="md3d-pool-koi" aria-hidden="true"></canvas>
            <canvas class="md3d-stage-particles" data-role="stage-particles" aria-hidden="true"></canvas>
            <div class="md3d-stage-toolbar">
              <span class="md3d-stage-heading">${inkIcon('brush')}水墨字帖</span>
              <div class="md3d-stage-tools-right">
                <button class="md3d-stage-chip" data-stage="cruise" title="依次观赏字帖" aria-pressed="false">${inkIcon('play')}<span>自动换帖</span></button>
                <button class="md3d-stage-chip" data-stage="speed" title="切换一倍与两倍速度" aria-pressed="false" aria-label="一倍速度，切换为两倍">1×</button>
                <button class="md3d-stage-chip" data-stage="reset" title="回到第一帖并还原缩放" aria-label="归元复位">${inkIcon('rotate-cw')}<span>归元</span></button>
                <button class="md3d-stage-chip" data-stage="cycle-filter" title="切换类别" aria-label="切换类别">${inkIcon('list-filter')}<span data-role="ring-cat-badge">全部</span></button>
              </div>
            </div>
            <div class="md3d-ring-viewport" data-role="ring-viewport"></div>
            <div class="md3d-beads" data-role="beads" role="group" aria-label="玉珠选帖"></div>
            <div class="md3d-stage-empty" data-role="ring-empty" hidden></div>
            <div class="md3d-stage-bottom">
              <button data-stage="prev" aria-label="上一帖" title="上一帖">${inkIcon('chevron-left')}</button>
              <span class="md3d-position" data-role="position"></span>
              <button data-stage="next" aria-label="下一帖" title="下一帖">${inkIcon('chevron-right')}</button>
            </div>
          </div>
          <div class="md3d-timeline">
            <div class="md3d-tl-head">
              <span class="md3d-tl-title">${inkIcon('calendar-days')}日历</span>
              <div class="md3d-tl-month">
                <button class="md3d-tl-navbtn" data-tl="prev" aria-label="上个月">${inkIcon('chevron-left')}</button>
                <span data-role="tl-label"></span>
                <button class="md3d-tl-navbtn" data-tl="next" aria-label="下个月">${inkIcon('chevron-right')}</button>
              </div>
              <div class="md3d-tl-controls">
                <button class="md3d-tl-pill active" data-tl="clear" title="清除日期筛选">全部日期</button>
                <button class="md3d-tl-pill" data-tl="today">今日</button>
              </div>
            </div>
            <div class="md3d-tl-days" data-role="tl-days"></div>
          </div>
        </div>
      </section>

      <section class="md3d-graph-panel" data-role="graph-panel">
        <canvas class="md3d-graph-gl-canvas" data-role="graph-gl-canvas"></canvas>
        <canvas class="md3d-graph-canvas" data-role="graph-canvas" aria-label="太极星图，悬停预览笔记，单击查看详情，双击打开原文"></canvas>
        <div class="md3d-graph-hud-top">
          <div class="md3d-graph-pillbar">
            <button class="md3d-stage-chip active" data-gact="pulses">✧ 气脉流光</button>
          </div>
          <div class="md3d-graph-pillbar">
            <button class="md3d-stage-chip" data-gact="zen" title="全屏观赏，按退出键返回">全屏观赏</button>
          </div>
        </div>

        <div class="md3d-graph-kpi">
          <div class="md3d-kpi-label" data-role="g-kpi-title">太极八卦</div>
          <div class="md3d-kpi-val" data-role="g-nodes">0</div>
          <div class="md3d-kpi-sub" data-role="g-edges">0 条真实气脉</div>
          <div class="md3d-kpi-bar"><div class="md3d-kpi-fill" style="width: 100%"></div></div>
          <div class="md3d-graph-kpi-row"><span>阳 · 沉淀</span><strong data-role="g-yang">0</strong></div>
          <div class="md3d-graph-kpi-row"><span>阴 · 存档</span><strong data-role="g-yin">0</strong></div>
        </div>

        <div class="md3d-graph-hud-bottom">
          <div class="md3d-graph-pillbar">
            <button class="md3d-legend-chip active" data-gfilter="all">两仪全象</button>
            <button class="md3d-legend-chip" data-gfilter="core"><span class="md3d-dot md3d-dot-green"></span>双鱼眼</button>
            <button class="md3d-legend-chip" data-gfilter="projects"><span class="md3d-dot" style="background:#7DD3FC;box-shadow:0 0 6px #7DD3FC"></span>阳·项目</button>
            <button class="md3d-legend-chip" data-gfilter="review"><span class="md3d-dot" style="background: #df92ab;box-shadow:0 0 6px  #df92ab"></span>阳·心法</button>
            <button class="md3d-legend-chip" data-gfilter="today"><span class="md3d-dot" style="background:#67E8F9;box-shadow:0 0 6px #67E8F9"></span>阴·日课</button>
            <button class="md3d-legend-chip" data-gfilter="archive"><span class="md3d-dot" style="background:#A5B4FC;box-shadow:0 0 6px #A5B4FC"></span>阴·对话</button>
          </div>
        </div>

        <div class="md3d-zen-bar" aria-label="观赏控制">
          <button class="md3d-stage-chip" data-gact="zen">退出全屏</button>
        </div>

      </section>
    </main>

    <aside class="md3d-inspector" aria-label="笔记详情">
      <div class="md3d-ins-head">
        <div class="md3d-ins-title">${inkIcon('book-open-text')}帖中详情</div>
        ${demo ? control('open-split','阅读示例笔记','book-open') : control('open-split','在新分栏打开','columns-2')}
        ${control('hide-sheet','关闭详情','x','md3d-icon-btn md3d-ins-toggle')}
      </div>
      <div class="md3d-ins-body" data-role="inspector-body"></div>
      <div class="md3d-ins-footer">
        <button class="md3d-btn-secondary" data-action="edit-note">${inkIcon('book-open')}打开原文</button>
        <button class="md3d-btn-emerald" data-action="mark-read"></button>
      </div>
    </aside>

    <div class="md3d-drawer-backdrop" data-role="drawer-backdrop"></div>
    <section class="md3d-drawer" data-role="drawer" aria-label="丹青设色" role="dialog" inert>
      <div class="md3d-drawer-head">
        <div>
          <div class="md3d-drawer-kicker">四 象</div>
          <div class="md3d-drawer-title">丹青设色</div>
        </div>
        <button class="md3d-drawer-close" data-action="close-drawer" aria-label="关闭设置">${inkIcon("x")}</button>
      </div>
      <div class="md3d-drawer-body">
        <div class="md3d-field-row">
          <span class="md3d-field-label">当前画面</span>
          <select class="md3d-select" aria-label="当前画面" data-drawer="card-select">
            ${VOLUMES.map((v,i)=>'<'+'option value="'+i+'">'+v.label+'</option>').join('')}
          </select>
        </div>

        <div class="md3d-preview-card" data-drawer="preview-card">
          <canvas class="md3d-fluid-canvas" data-drawer="preview-canvas"></canvas>
          <div class="md3d-paint" aria-hidden="true"></div>
          <div class="md3d-preview-overlay">
            <div class="md3d-card-kicker">实时预览</div>
            <div class="md3d-card-title" data-drawer="preview-title">日课纪要</div>
            <div style="font-size:10.5px;opacity:0.78">调整水墨的颜色与流动</div>
          </div>
        </div>

        <div>
          <div class="md3d-section-cap">水墨配色</div>
          <div class="md3d-presets" data-drawer="presets">
            ${Object.entries(MATERIAL_PRESETS).map(([name,p])=>`<button class="md3d-preset-btn" data-preset="${name}"><span class="md3d-preset-swatch" style="background:linear-gradient(135deg,${p.colorC},${p.colorA},${p.colorB})"></span><span>${name}</span></button>`).join("")}
          </div>
        </div>

        <div>
          <div class="md3d-section-cap">自定义颜色</div>
          <div class="md3d-colors-grid">
            <label class="md3d-color-item">
              <span class="md3d-color-lbl">主色</span>
              <input class="md3d-color-picker" type="color" data-drawer="colorA" />

            </label>
            <label class="md3d-color-item">
              <span class="md3d-color-lbl">辅色</span>
              <input class="md3d-color-picker" type="color" data-drawer="colorB" />

            </label>
            <label class="md3d-color-item">
              <span class="md3d-color-lbl">墨底</span>
              <input class="md3d-color-picker" type="color" data-drawer="colorC" />

            </label>
          </div>
        </div>

        <div class="md3d-slider-block">
          <div class="md3d-section-cap" style="margin-bottom:2px">画面底色</div>
          <div class="md3d-slider-top"><span>底色不透明度</span><span class="md3d-slider-val" data-val="baseOpacity">78%</span></div>
          <input class="md3d-range" type="range" min="0" max="100" step="1" aria-label="底色不透明度" data-drawer="baseOpacity" />
          <div class="md3d-slider-hint">调高后，流动的色彩会渐渐沉入墨底。</div>
        </div>

        <div class="md3d-slider-block">
          <div class="md3d-section-cap" style="margin-bottom:2px">动态参数</div>
          <div class="md3d-slider-top"><span>流动速度</span><span class="md3d-slider-val" data-val="speed">0.85 倍</span></div>
          <input class="md3d-range" type="range" min="20" max="240" step="5" aria-label="流动速度" data-drawer="speed" />
          <div class="md3d-slider-top"><span>流体强度</span><span class="md3d-slider-val" data-val="intensity">100%</span></div>
          <input class="md3d-range" type="range" min="30" max="180" step="5" aria-label="流体强度" data-drawer="intensity" />
          <div class="md3d-slider-top"><span>鼠标扰动</span><span class="md3d-slider-val" data-val="perturb">115%</span></div>
          <input class="md3d-range" type="range" min="0" max="200" step="5" aria-label="鼠标扰动" data-drawer="perturb" />
        </div>

        <div class="md3d-field-row">
          <span class="md3d-field-label">渲染质量</span>
          <select class="md3d-select" style="min-width:110px" aria-label="渲染质量" data-drawer="quality">
            <option value="high">高质量</option>
            <option value="balanced">省电模式</option>
          </select>
        </div>
      </div>
      <div class="md3d-drawer-foot">
        <button class="md3d-foot-btn" data-drawer-act="reset">恢复默认</button>
        <button class="md3d-foot-btn" data-drawer-act="apply-all">统一动效</button>
        <button class="md3d-foot-btn md3d-foot-save" data-drawer-act="save">保存设置</button>
      </div>
    </section>

    <div class="md3d-toast" data-role="toast" role="status"></div>
  `;
}

module.exports = { buildLayout };
