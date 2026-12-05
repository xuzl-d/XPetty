'use strict';

/** 交互编排：把状态机、角色动画、UI、主进程桥接串起来。 */
(function (global) {
  const P = global.XPetty;
  const api = global.petAPI;
  const $ = (id) => document.getElementById(id);

  let state;
  let characterData;
  let chara;
  let ui;
  let config;
  let version = '0.1.0';

  let pointerDown = false;
  let dragStarted = false;
  let suppressClick = false;
  let startClient = null;
  let downScreen = null;
  let clickTimer = null;
  let restTimer = null;
  let expressionLockUntil = 0;
  let lastNeedTalk = 0;
  // 系统级输入感知的状态：由主进程在闲置/打字状态切换时推送。
  // 只驱动动画表现，不改养成数值，也不与 state.act('rest') 的正式休息冲突。
  let activityMode = 'active';
  let activityBubbleAt = 0;
  // 身份化关怀：自动场景、手动预览与冷却
  let lastCareAt = 0;
  let lastNightCareDay = '';
  let pendingCare = null;

  function currentIdentity() {
    return config && config.identity === 'student' ? 'student' : 'work';
  }

  /** 同一情境按主人身份选不同台词；未配置身份化台词时回退到普通台词。 */
  const say = (key, options) => {
    const identityLine = P.Dialogue.pickIdentity('columbina', currentIdentity(), key);
    ui.bubble(identityLine || P.Dialogue.pick('columbina', key), options);
  };

  /** 所有关怀提示统一走人物气泡，像顺口说一句，不弹卡片。 */
  function showCare(scene, options) {
    const opts = options || {};
    if (!config || (!opts.manual && config.careReminders === false)) return;
    if (state && state.isSleeping() && !opts.manual) return;
    if (!opts.manual && ui.isPanelOpen()) return;
    const item = P.Dialogue.pickCare(opts.identity || currentIdentity(), scene);
    const line = item.title.replace(/[。！？]$/, '') + '。' + item.text;
    if (opts.manual) ui.closePanel();
    ui.closeMenu();
    ui.bubble(line, { duration: Math.min(9000, 4200 + line.length * 90) });
    chara.animate('peek');
    chara.emit('star', 2);
    P.Audio.play('bubble');
    lastCareAt = Date.now();
  }

  /** 用户正在交互时先存起来，等空下来再说，不抢动作。 */
  function queueCare(payload) {
    if (!payload) return;
    if (pointerDown || dragStarted || ui.isPanelOpen() || ui.isTalking()) {
      pendingCare = payload;
      setTimeout(flushPendingCare, 2500);
      return;
    }
    showCare(payload.scene, { identity: payload.identity });
  }

  function flushPendingCare() {
    if (!pendingCare) return;
    if (pointerDown || dragStarted || ui.isPanelOpen() || ui.isTalking()) {
      setTimeout(flushPendingCare, 2500);
      return;
    }
    const payload = pendingCare;
    pendingCare = null;
    showCare(payload.scene, { identity: payload.identity });
  }

  function onChange() {
    if (!ui || !state) return;
    api.send('pet:save-pet', state.serialize());
    ui.render(state, characterData, { version });
    api.send('pet:update-tray', state.summary());
  }

  function syncExpression() {
    if (Date.now() < expressionLockUntil) return;
    chara.setExpression(state.expression());
  }

  function lockExpression(name, ms) {
    expressionLockUntil = Date.now() + ms;
    chara.setExpression(name);
  }

  function doAction(action) {
    if (!action) return;
    P.Audio.unlock();
    ui.closeMenu();
    // 任何主动交互都取消自动状态，避免打盹/工作动画抢用户的动作
    if (activityMode !== 'active') applyActivityMode('active');

    if (action === 'open-panel') { ui.openPanel('status'); say('menu'); return; }
    if (action === 'hide') { api.invoke('pet:hide'); return; }
    if (action === 'toggle-visible') { api.invoke('pet:toggle-visible'); return; }

    const result = state.act(action);
    if (!result.ok) {
      if (result.key === 'cooldown') return; // 连点时不打扰
      const key = { feedFull: 'feedFull', playTired: 'playTired', blocked: 'blocked' }[result.key] || 'blocked';
      say(key);
      P.Audio.play('blocked');
      chara.animate('shake');
      if (key === 'playTired') lockExpression('sleepy', 2200);
      return;
    }

    switch (action) {
      case 'pat':
        lockExpression('happy', 2000);
        chara.animate('peek');
        chara.hotBlush(true);
        chara.emit('heart', 5);
        P.Audio.play('pat');
        say('pat');
        setTimeout(() => chara.hotBlush(false), 1900);
        break;
      case 'feed':
        lockExpression('happy', 1800);
        chara.animate('eat');
        chara.emit('star', 4);
        P.Audio.play('feed');
        say('feed');
        break;
      case 'play':
        lockExpression('happy', 1800);
        chara.animate('squat');
        chara.emit('note', 5);
        P.Audio.play('play');
        say('play');
        break;
      case 'rest':
        chara.setExpression('sleepy');
        chara.animate('sleep');
        ui.setSleeping(true);
        P.Audio.play('rest');
        say('rest');
        if (restTimer) clearTimeout(restTimer);
        restTimer = setTimeout(() => {
          state.finishRest();
          chara.stop('sleep');
          ui.setSleeping(false);
          chara.animate('wave');
          chara.emit('star', 3);
          P.Audio.play('wake');
          say('wake');
          expressionLockUntil = 0;
          syncExpression();
        }, 6200);
        break;
      default:
        return;
    }

    if (result.levelUp) {
      setTimeout(() => {
        chara.animate('levelup');
        chara.emit('star', 9);
        P.Audio.play('levelup');
        say('levelup');
      }, 700);
    }
  }

  async function applyConfigChange(key, value) {
    config[key] = value;
    api.send('pet:save-config', config);
    switch (key) {
      case 'scale': await api.invoke('pet:set-scale', value); break;
      case 'opacity': break;
      case 'alwaysOnTop': await api.invoke('pet:set-always-on-top', value); break;
      case 'clickThrough':
        await api.invoke('pet:set-click-through', value);
        break;
      case 'sound': P.Audio.setEnabled(value); break;
      case 'identity':
        ui.updateCareScenes(value);
        ui.closePanel();
        chara.animate('wave');
        say('careOn');
        break;
      case 'careReminders':
        ui.closePanel();
        say(value ? 'careOn' : 'careOff');
        break;
      case 'autoStart':
        await api.invoke('pet:set-auto-start', value);
        break;
      case 'showDock': await api.invoke('pet:set-dock', value); break;
      default: break;
    }
    ui.applyConfig(config);
  }

  async function reloadConfig() {
    const data = await api.invoke('pet:load');
    Object.assign(config, data.config);
    ui.applyConfig(config);
    P.Audio.setEnabled(config.sound);
  }

  function scheduleIdleTalk() {
    setTimeout(() => {
      if (!ui.isPanelOpen() && !ui.isTalking() && !state.isSleeping()) {
        const expression = state.expression();
        const needKey = ['hungry', 'sleepy', 'sad'].indexOf(expression) >= 0 ? expression : 'idle';
        const canCare = config && config.careReminders !== false &&
          Date.now() - lastCareAt > 30 * 60000 && Math.random() < 0.22;
        if (canCare) {
          const hour = new Date().getHours();
          const pool = ['goal'];
          if (hour >= 23 || hour < 5) pool.push('lateNight');
          showCare(pool[Math.floor(Math.random() * pool.length)]);
        } else {
          say(needKey);
          P.Audio.play('bubble');
        }
      }
      scheduleIdleTalk();
    }, 9000 + Math.random() * 13000);
  }

  /** 自动状态：闲置->打盹，打字->工作，恢复->idle。与正式休息(state.rest)互斥。 */
  function applyActivityMode(mode) {
    if (mode === activityMode) return;
    activityMode = mode;
    if (activityBubbleAt) { clearTimeout(activityBubbleAt); activityBubbleAt = 0; }

    // 退出旧状态：正式休息时不要抢回人物
    if (state.isSleeping()) return;
    chara.stop('rest');
    chara.stop('work');

    if (mode === 'rest') {
      chara.setExpression('sleepy');
      chara.animate('rest');
      chara.emit('zzz', 4);
      P.Audio.play('rest');
      say('doze');
    } else if (mode === 'typing') {
      chara.setExpression('happy');
      chara.animate('work');
      chara.emit('spark', 4);
      say('work');
    } else {
      expressionLockUntil = 0;
      syncExpression();
      chara.animate('wave');
    }
  }

  function scheduleIdleMotion() {
    setTimeout(() => {
      if (activityMode === 'active' && !state.isSleeping() && !dragStarted && !ui.isPanelOpen()) {
        const r = Math.random();
        if (r < 0.30) { chara.animate('wave'); chara.emit('star', 2); }
        else if (r < 0.52) chara.animate('peek');
        else if (r < 0.72) chara.animate('shake');
        else if (r < 0.84) chara.animate('squat');
        else if (r < 0.94) chara.emit('star', 3);
        else chara.blink();
      }
      scheduleIdleMotion();
    }, 2800 + Math.random() * 4800);
  }

  function maybeNeedTalk() {
    if (Date.now() - lastNeedTalk < 90000 || ui.isTalking() || ui.isPanelOpen()) return;
    const expression = state.expression();
    if (['hungry', 'sleepy', 'sad'].indexOf(expression) >= 0) {
      say(expression);
      lastNeedTalk = Date.now();
    }
  }

  /** 深夜场景：每晚最多主动提醒一次，不和其他卡片/面板抢画面。 */
  function checkNightCare() {
    if (!config || config.careReminders === false || ui.isPanelOpen() || ui.isTalking()) return;
    const now = new Date();
    const hour = now.getHours();
    if (hour < 23 && hour >= 5) return;
    const day = now.toDateString();
    if (lastNightCareDay === day || Date.now() - lastCareAt < 60 * 60000) return;
    lastNightCareDay = day;
    showCare('lateNight');
  }

  function bindPointer() {
    const figure = $('pet-figure');
    const appEl = $('app');

    figure.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      P.Audio.unlock();
      pointerDown = true;
      dragStarted = false;
      suppressClick = false;
      startClient = { x: event.clientX, y: event.clientY };
      downScreen = { x: event.screenX, y: event.screenY };
    });

    document.addEventListener('mousemove', (event) => {
      // 视线跟随鼠标
      const rect = figure.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.42;
      chara.gaze((event.clientX - cx) / (rect.width / 2), (event.clientY - cy) / (rect.height / 2));

      if (!pointerDown) return;
      const distance = Math.hypot(event.clientX - startClient.x, event.clientY - startClient.y);
      if (!dragStarted && distance > 5) {
        dragStarted = true;
        suppressClick = true;
        chara.animate('drag');
        ui.closePanel();
        ui.closeMenu();
        api.send('pet:drag-start', { x: downScreen.x, y: downScreen.y });
      }
      if (dragStarted) api.send('pet:drag-move', { x: event.screenX, y: event.screenY });
    });

    document.addEventListener('mouseup', () => {
      if (!pointerDown) return;
      pointerDown = false;
      if (dragStarted) {
        api.send('pet:drag-end');
        chara.stop('drag');
        if (Math.random() < 0.35) setTimeout(() => say('drag'), 260);
        setTimeout(() => { suppressClick = false; }, 40);
      }
      dragStarted = false;
    });

    figure.addEventListener('click', () => {
      if (suppressClick || dragStarted) return;
      if (clickTimer) clearTimeout(clickTimer);
      clickTimer = setTimeout(() => doAction('pat'), 210);
    });

    figure.addEventListener('dblclick', () => {
      if (clickTimer) clearTimeout(clickTimer);
      ui.togglePanel('status');
    });

    $('world').addEventListener('contextmenu', (event) => {
      event.preventDefault();
      const rect = appEl.getBoundingClientRect();
      const root = document.documentElement;
      const dx = parseFloat(root.style.getPropertyValue('--drag-x')) || 0;
      const dy = parseFloat(root.style.getPropertyValue('--drag-y')) || 0;
      const x = (event.clientX - rect.left) / config.scale - dx;
      const y = (event.clientY - rect.top) / config.scale - dy;
      ui.openMenu(x, y);
      if (Math.random() < 0.4) say('menu', { duration: 2200 });
    });
  }

  /** 浏览器预览（无主进程）下的本地输入模拟，行为与全局检测一致。 */
  function bindLocalActivity() {
    if (api.isElectron) return;
    let keyTimes = [];
    let lastMove = 0;
    document.addEventListener('mousemove', () => {
      const now = Date.now();
      if (now - lastMove < 250) return;
      lastMove = now;
      if (activityMode === 'rest') applyActivityMode('active');
    });
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const now = Date.now();
      keyTimes.push(now);
      keyTimes = keyTimes.filter((t) => now - t < 1800);
      if (keyTimes.length >= 14) {
        applyActivityMode('typing');
        clearTimeout(activityBubbleAt);
        activityBubbleAt = setTimeout(() => applyActivityMode('active'), 2600);
      }
    });
  }

  function onTrayAction(action) {
    if (action === 'config-sync') { reloadConfig(); return; }
    doAction(action);
  }

  async function init() {
    const loaded = await api.invoke('pet:load');
    config = loaded.config;
    version = loaded.version;
    characterData = P.CHARACTERS.columbina;

    state = new P.PetState(loaded.pet);
    state.data.name = characterData.name; // 角色换版后同步显示名，兼容旧存档
    chara = new P.Character($('pet-figure'));
    ui = new P.UI({
      onAction: doAction,
      onConfigChange: applyConfigChange,
      onCarePreview: (scene) => showCare(scene, { manual: true }),
      onHide: () => api.invoke('pet:hide'),
      onQuit: () => api.invoke('pet:quit'),
      onReset: () => {
        state = new P.PetState({ name: characterData.name }, onChange);
        state.data.bornAt = Date.now();
        state.data.lastSeen = Date.now();
        if (restTimer) clearTimeout(restTimer);
        chara.stop('sleep');
        ui.setSleeping(false);
        expressionLockUntil = 0;
        syncExpression();
        onChange();
        ui.closePanel();
        chara.animate('wave');
        say('resetDone');
      }
    });
    state.onChange = onChange;

    ui.applyConfig(config);
    P.Audio.setEnabled(config.sound);

    const away = state.settle(Date.now());
    onChange();
    syncExpression();
    bindPointer();
    api.on('pet:tray-action', onTrayAction);
    api.on('pet:visibility', () => {});
    api.on('pet:activity-mode', (mode) => {
      // 用户正在和宠物直接交互时不抢动作
      if (pointerDown || dragStarted || ui.isPanelOpen() || state.isSleeping()) return;
      applyActivityMode(mode);
    });
    api.on('pet:care-scene', (payload) => queueCare(payload));
    bindLocalActivity();

    changelogGreeting(away, loaded.pet);
    chara.startIdleLoop();
    scheduleIdleTalk();
    scheduleIdleMotion();

    setInterval(() => {
      state.tick(Date.now());
      syncExpression();
      maybeNeedTalk();
      checkNightCare();
    }, 2000);
  }

  function changelogGreeting(away, initialPet) {
    const isFresh = initialPet.interactions === 0 && Date.now() - (initialPet.bornAt || 0) < 120000;
    const key = isFresh ? 'boot' : away > 2 * 3600000 ? 'returnLong' : away > 30000 ? 'returnShort' : 'idle';
    setTimeout(() => {
      say(key);
      // 若启动瞬间用户已在打字/闲置，别用问候动作覆盖自动状态
      if (activityMode !== 'active') return;
      chara.animate('wave');
      chara.emit('star', 3);
    }, 1100);
    if (away > 2 * 3600000 && config && config.careReminders !== false) {
      setTimeout(() => showCare('longIdle'), 4200);
    }
  }

  init().catch((err) => {
    console.error('[XPetty] init failed:', err);
    const badge = $('preview-badge');
    badge.textContent = '初始化失败：' + err.message;
    badge.style.display = 'block';
  });
})(window);
