'use strict';

/** 渲染层 UI：气泡、状态条、面板、右键菜单、轻提示、配置同步。 */
(function (global) {
  const $ = (id) => document.getElementById(id);

  class UI {
    constructor(handlers) {
      this.handlers = handlers || {};
      this.isElectron = !!global.petAPI.isElectron;
      this.platform = global.petAPI.platform;

      this.bubbleBox = $('bubble');
      this.bubbleText = $('bubble-text');
      this.panel = $('panel');
      this.world = $('world');
      this.menu = $('context-menu');
      this.statBar = $('stat-bar');
      this.toastBox = $('toast');
      this.sleepMark = $('sleep-mark');
      this.typeTimer = null;
      this.hideTimer = null;
      this.toastTimer = null;

      if (!this.isElectron) document.body.classList.add('is-preview');
      this.bind();
    }

    bind() {
      this.statBar.addEventListener('click', () => this.openPanel('status'));
      $('panel-close').addEventListener('click', () => this.closePanel());
      this.panel.querySelectorAll('.tab').forEach((tab) => {
        tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
      });

      document.querySelectorAll('[data-action]').forEach((btn) => {
        if (btn.closest('#context-menu')) return;
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.handlers.onAction(btn.dataset.action);
        });
      });
      this.menu.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.closeMenu();
          this.handlers.onAction(btn.dataset.action);
        });
      });

      $('set-scale').addEventListener('input', (e) => this.handlers.onConfigChange('scale', Number(e.target.value) / 100));
      $('set-opacity').addEventListener('input', (e) => this.handlers.onConfigChange('opacity', Number(e.target.value) / 100));
      const toggles = {
        'set-top': 'alwaysOnTop', 'set-sound': 'sound', 'set-stats': 'showStats',
        'set-through': 'clickThrough', 'set-autostart': 'autoStart', 'set-dock': 'showDock'
      };
      Object.keys(toggles).forEach((id) => {
        $(id).addEventListener('change', (e) => this.handlers.onConfigChange(toggles[id], e.target.checked));
      });

      document.querySelectorAll('[data-identity]').forEach((btn) => {
        btn.addEventListener('click', () => this.handlers.onConfigChange('identity', btn.dataset.identity));
      });
      $('set-care').addEventListener('change', (e) => this.handlers.onConfigChange('careReminders', e.target.checked));
      $('btn-care-preview').addEventListener('click', () => this.handlers.onCarePreview($('care-scene').value));

      $('btn-hide').addEventListener('click', () => this.handlers.onHide());
      $('btn-quit').addEventListener('click', () => this.handlers.onQuit());

      const resetBtn = $('btn-reset');
      let armed = false;
      resetBtn.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          resetBtn.textContent = '再点一次确认';
          resetBtn.classList.add('danger');
          this.toast('再次点击将清空养成数据');
          setTimeout(() => {
            if (!armed) return;
            armed = false;
            resetBtn.textContent = '重置养成数据';
            resetBtn.classList.remove('danger');
          }, 4000);
        } else {
          armed = false;
          resetBtn.textContent = '重置养成数据';
          resetBtn.classList.remove('danger');
          this.handlers.onReset();
        }
      });

      document.addEventListener('click', (event) => {
        if (!this.menu.contains(event.target)) this.closeMenu();
      });
      document.addEventListener('contextmenu', (event) => event.preventDefault());
    }

    /* ---------- 气泡 ---------- */
    bubble(text, options) {
      const opts = options || {};
      if (this.typeTimer) clearInterval(this.typeTimer);
      if (this.hideTimer) clearTimeout(this.hideTimer);
      this.bubbleText.textContent = '';
      this.bubbleBox.classList.add('show');
      let index = 0;
      this.typeTimer = setInterval(() => {
        index += 1;
        this.bubbleText.textContent = text.slice(0, index);
        if (index >= text.length) {
          clearInterval(this.typeTimer);
          this.typeTimer = null;
          const duration = opts.duration || Math.min(6500, 2300 + text.length * 90);
          this.hideTimer = setTimeout(() => this.bubbleBox.classList.remove('show'), duration);
        }
      }, 28);
    }

    isTalking() { return this.bubbleBox.classList.contains('show'); }

    toast(text) {
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastBox.textContent = text;
      this.toastBox.classList.add('show');
      this.toastTimer = setTimeout(() => this.toastBox.classList.remove('show'), 2100);
    }

    setSleeping(flag) {
      this.sleepMark.classList.toggle('show', !!flag);
    }

    /* ---------- 关怀场景预览 ---------- */
    updateCareScenes(identity) {
      const D = global.XPetty.Dialogue;
      const mode = identity === 'student' ? 'student' : 'work';
      const table = D.CARE_SCENES[mode] || {};
      const select = $('care-scene');
      select.innerHTML = '';
      D.SCENE_ORDER.forEach((key) => {
        if (!table[key]) return;
        const option = document.createElement('option');
        option.value = key;
        option.textContent = table[key].label;
        select.appendChild(option);
      });
    }

    /* ---------- 面板与菜单 ---------- */
    openPanel(tab) {
      this.closeMenu();
      if (tab) this.switchTab(tab);
      this.panel.classList.add('open');
      this.world.classList.add('panel-open');
    }

    closePanel() {
      this.panel.classList.remove('open');
      this.world.classList.remove('panel-open');
    }

    togglePanel(tab) {
      if (this.panel.classList.contains('open')) this.closePanel();
      else this.openPanel(tab);
    }

    isPanelOpen() { return this.panel.classList.contains('open'); }

    switchTab(name) {
      this.panel.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
      this.panel.querySelectorAll('.tab-page').forEach((p) => p.classList.toggle('active', p.dataset.page === name));
    }

    openMenu(x, y) {
      this.closePanel();
      const left = Math.max(4, Math.min(x, 330 - 146));
      const top = Math.max(4, Math.min(y, 470 - 196));
      this.menu.style.left = left + 'px';
      this.menu.style.top = top + 'px';
      this.menu.classList.add('open');
    }

    closeMenu() { this.menu.classList.remove('open'); }

    /* ---------- 数值渲染 ---------- */
    render(state, character, meta) {
      const d = state.data;
      const level = state.level();
      $('bar-name').textContent = d.name;
      $('bar-level').textContent = level.name;
      $('bar-mood').style.width = d.mood + '%';
      $('bar-hunger').style.width = d.hunger + '%';
      $('bar-energy').style.width = d.energy + '%';

      $('profile-name').textContent = d.name;
      $('profile-title').textContent = character.title;
      $('profile-element').textContent = character.element;
      $('level-name').textContent = level.name;
      $('affection-text').textContent = level.next ? Math.round(d.affection) + ' / ' + level.next.at : Math.round(d.affection) + ' · 已满';
      $('bond-fill').style.width = Math.min(100, level.progress * 100) + '%';

      const rows = [['mood', d.mood], ['hunger', d.hunger], ['energy', d.energy]];
      rows.forEach(([key, value]) => {
        $('stat-' + key).style.width = value + '%';
        $('num-' + key).textContent = Math.round(value);
      });

      const days = Math.max(1, Math.ceil((Date.now() - (d.bornAt || Date.now())) / 86400000));
      $('meta-days').textContent = '陪伴 ' + days + ' 天';
      $('meta-interactions').textContent = '互动 ' + d.interactions + ' 次';
      $('bio-text').textContent = character.description;
      if (meta && meta.version) {
        $('version-text').textContent = 'XPetty v' + meta.version + ' · 第一版' + (this.isElectron ? '' : ' · 浏览器预览');
      }
    }

    applyConfig(config) {
      const root = document.documentElement;
      root.style.setProperty('--app-scale', config.scale);
      root.style.setProperty('--app-opacity', config.opacity);
      this.statBar.classList.toggle('hidden', !config.showStats);

      $('set-scale').value = Math.round(config.scale * 100);
      $('val-scale').textContent = Math.round(config.scale * 100) + '%';
      $('set-opacity').value = Math.round(config.opacity * 100);
      $('val-opacity').textContent = Math.round(config.opacity * 100) + '%';
      const toggles = {
        'set-top': 'alwaysOnTop', 'set-sound': 'sound', 'set-stats': 'showStats',
        'set-through': 'clickThrough', 'set-autostart': 'autoStart', 'set-dock': 'showDock'
      };
      Object.keys(toggles).forEach((id) => { $(id).checked = !!config[toggles[id]]; });

      $('set-care').checked = config.careReminders !== false;
      const identity = config.identity === 'student' ? 'student' : 'work';
      document.querySelectorAll('[data-identity]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.identity === identity);
      });
      this.updateCareScenes(identity);

      document.querySelectorAll('.electron-only').forEach((el) => { el.style.display = this.isElectron ? '' : 'none'; });
      document.querySelectorAll('.mac-only').forEach((el) => { el.style.display = this.platform === 'darwin' ? '' : 'none'; });
    }
  }

  global.XPetty = global.XPetty || {};
  global.XPetty.UI = UI;
})(window);
