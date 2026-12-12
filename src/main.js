/*! 藏经阁 · 观复台　作者 potato */
const { MEMORY_ROOT, VIEW_TYPE, cloneDefaults } = require('./config');
const { mountMemoryDashboard } = require('./dashboard');
const { collectVaultData } = require('./vault');

const { Plugin, ItemView, Notice } = require('obsidian');

class MemoryDashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.appController = null;
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return '藏经阁 · 观复台'; }
  getIcon() { return 'sparkles'; }

  async onOpen() {
    this.appController = mountMemoryDashboard(this.contentEl, {
      getSettings: () => this.plugin.settings,
      paintingUrl: file => this.app.vault.adapter.getResourcePath(this.plugin.manifest.dir + '/' + file),
      saveSettings: async s => {
        this.plugin.settings = s;
        await this.plugin.saveData(s);
      },
      loadVaultData: () => this.plugin.collectVaultData(),
      openNote: (path, split) => {
        if (!this.app.vault.getAbstractFileByPath(path)) {
          new Notice('未找到笔记 · ' + path);
          return;
        }
        this.app.workspace.openLinkText(path, '', split ? 'split' : false);
      },
      runSync: async () => '本地索引已同步',
    }, this.plugin.pendingOpenMode || this.plugin.settings.pinnedView || 'cockpit');
    this.plugin.pendingOpenMode = this.plugin.settings.pinnedView || 'cockpit';
  }

  async onClose() {
    if (this.appController) {
      this.appController.destroy();
      this.appController = null;
    }
  }

  openGraphMode() {
    if (this.appController) this.appController.openGraphMode();
  }

  refresh() {
    if (this.appController) this.appController.refreshData();
  }
}

class MemoryDashboardPlugin extends Plugin {
  async onload() {
    const saved = (await this.loadData()) || {};
    this.settings = Object.assign(cloneDefaults(), saved);
    if (!Array.isArray(this.settings.cards) || this.settings.cards.length !== 4) {
      this.settings.cards = cloneDefaults().cards;
    }
    if (!Array.isArray(this.settings.readNotes)) this.settings.readNotes = [];
    this.pendingOpenMode = this.settings.pinnedView || 'cockpit';

    this.registerView(VIEW_TYPE, leaf => new MemoryDashboardView(leaf, this));

    this.addRibbonIcon('sparkles', '打开观复台', () => {
      this.activateView('cockpit');
    });

    this.addRibbonIcon('orbit', '打开太极星图', () => {
      this.activateView('graph');
    });

    this.addCommand({
      id: 'open-memory-dashboard-3d',
      name: '打开观复台',
      callback: () => this.activateView('cockpit'),
    });

    this.addCommand({
      id: 'open-memory-taiji-graph',
      name: '打开太极星图',
      callback: () => this.activateView('graph'),
    });

    let timer = null;
    const prefix = MEMORY_ROOT + '/';
    const scheduleRefresh = (file, oldPath) => {
      if (!file.path.startsWith(prefix) && !oldPath?.startsWith(prefix)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        this.app.workspace.getLeavesOfType(VIEW_TYPE).forEach(leaf => {
          if (leaf.view && typeof leaf.view.refresh === 'function') leaf.view.refresh();
        });
      }, 700);
    };
    for (const event of ['modify', 'create', 'delete', 'rename']) {
      this.registerEvent(this.app.vault.on(event, scheduleRefresh));
    }
    this.register(() => clearTimeout(timer));

    if (this.settings.autoOpenOnStartup) {
      this.app.workspace.onLayoutReady(() => {
        if (this.app.workspace.getLeavesOfType(VIEW_TYPE).length === 0) {
          this.activateView(this.settings.pinnedView || 'cockpit');
        }
      });
    }
  }

  async activateView(mode = 'cockpit') {
    const { workspace } = this.app;
    this.pendingOpenMode = mode;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    } else if (mode === 'graph' && leaf.view && typeof leaf.view.openGraphMode === 'function') {
      leaf.view.openGraphMode();
    } else if (mode==='cockpit' && leaf.view?.appController) {
      leaf.view.appController.openHome();
    }
    workspace.revealLeaf(leaf);
  }

  collectVaultData() {
    return collectVaultData(this.app);
  }
}

module.exports = MemoryDashboardPlugin;
