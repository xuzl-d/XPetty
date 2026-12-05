'use strict';

const { app, BrowserWindow, ipcMain, Menu, Tray, screen, nativeImage } = require('electron');
const path = require('path');
const { createStore } = require('./store');

const BASE_WIDTH = 330;
const BASE_HEIGHT = 470;
const ROOT = path.join(__dirname, '../..');

let win = null;
let tray = null;
let store = null;
let isQuitting = false;
let dragOffset = null;
let traySummary = '哥伦比娅正在听月亮…';
let savePosTimer = null;

// 全局输入感知：桌宠窗口平时无焦点，渲染层收不到别的窗口里的键盘/鼠标事件。
// 主进程用 uiohook 监听系统级输入，只在「闲置 / 打字」状态切换时通知渲染层，
// 不逐键转发，避免高频 IPC。库不可用时（权限不足等）静默降级，不影响其它功能。
const ACTIVITY = {
  idleMs: 45000,        // 鼠标/键盘静默超过 45s -> 休息
  typingWindowMs: 1800, // 打字统计窗口
  typingThreshold: 14,  // 窗口内按键数 >= 14 -> 工作
  typingCalmMs: 2600    // 停止打字后 2.6s 恢复
};
// 主人身份关怀：连续输入满 1 小时提醒；继续专注 20 分钟后再追问一次。
const CARE = {
  focusMs: 60 * 60 * 1000,
  followUpMs: 20 * 60 * 1000,
  checkMs: 30 * 1000
};
let activity = {
  mode: 'active', lastInputAt: Date.now(), keyTimes: [], checkTimer: null,
  focusStart: 0, lastFocusNotice: 0, lastCareCheck: 0, noticeScenes: new Set()
};

function sendActivity(mode) {
  if (activity.mode === mode) return;
  activity.mode = mode;
  if (win && !win.isDestroyed()) win.webContents.send('pet:activity-mode', mode);
}

function resetFocus() {
  activity.focusStart = 0;
  activity.lastFocusNotice = 0;
  activity.noticeScenes.clear();
}

function sendCare(scene) {
  if (!store || !win || win.isDestroyed()) return;
  const config = store.get('config');
  if (!config || config.careReminders === false) return;
  win.webContents.send('pet:care-scene', {
    scene,
    identity: config.identity === 'student' ? 'student' : 'work',
    source: 'auto'
  });
}

function noteInput(isKey) {
  const now = Date.now();
  const wasIdle = now - activity.lastInputAt >= ACTIVITY.idleMs;
  activity.lastInputAt = now;
  if (wasIdle) resetFocus();
  if (!activity.focusStart) activity.focusStart = now;
  if (isKey) {
    activity.keyTimes.push(now);
    // 只保留窗口内的按键
    const cutoff = now - ACTIVITY.typingWindowMs;
    activity.keyTimes = activity.keyTimes.filter((t) => t >= cutoff);
    if (activity.keyTimes.length >= ACTIVITY.typingThreshold) {
      sendActivity('typing');
    }
  } else if (activity.mode === 'rest') {
    // 鼠标重新移动即离开休息
    sendActivity('active');
  }
}

/** 连续专注计时：满 1 小时提醒一次，之后又过 20 分钟再温柔追问一次。 */
function checkFocusCare(now) {
  if (!activity.focusStart) return;
  if (now - activity.lastInputAt >= ACTIVITY.idleMs) { resetFocus(); return; }
  const elapsed = now - activity.focusStart;
  if (!activity.noticeScenes.has('focus60') && elapsed >= CARE.focusMs) {
    activity.noticeScenes.add('focus60');
    activity.lastFocusNotice = now;
    sendCare('focus60');
  }
  if (activity.noticeScenes.has('focus60') && !activity.noticeScenes.has('eyeBreak') &&
      activity.lastFocusNotice && now - activity.lastFocusNotice >= CARE.followUpMs) {
    activity.noticeScenes.add('eyeBreak');
    sendCare('eyeBreak');
  }
}

function startActivityWatch() {
  let hook = null;
  try {
    hook = require('uiohook-napi').uIOhook;
    // 只用全局键盘：打字检测必须靠它（宠物窗口平时无焦点，收不到别的窗口的 keydown）。
    hook.on('keydown', () => noteInput(true));
    hook.start();
  } catch (err) {
    console.warn('[XPetty] global keyboard watch unavailable, typing auto-action disabled:', err.message);
  }
  // 鼠标位置轮询用 Electron 内置 API，不依赖 uiohook / 辅助功能权限。
  // 这样即使键盘库不可用，「长时间不动 -> 休息」依旧生效。
  let lastCursor = screen.getCursorScreenPoint();
  activity.lastCursor = { x: lastCursor.x, y: lastCursor.y };
  // 统一时钟：轮询鼠标位移 + 判定闲置 + 打字冷却
  activity.checkTimer = setInterval(() => {
    const now = Date.now();
    const p = screen.getCursorScreenPoint();
    if (Math.abs(p.x - activity.lastCursor.x) + Math.abs(p.y - activity.lastCursor.y) >= 6) {
      activity.lastCursor = { x: p.x, y: p.y };
      noteInput(false);
    }
    if (now - activity.lastInputAt >= ACTIVITY.idleMs) {
      sendActivity('rest');
      resetFocus();
      return;
    }
    if (now - activity.lastCareCheck >= CARE.checkMs) {
      activity.lastCareCheck = now;
      checkFocusCare(now);
    }
    if (activity.mode === 'typing') {
      const lastKey = activity.keyTimes[activity.keyTimes.length - 1] || 0;
      if (now - lastKey >= ACTIVITY.typingCalmMs) sendActivity('active');
    }
  }, 1000);
  app.on('before-quit', () => {
    if (activity.checkTimer) clearInterval(activity.checkTimer);
    try { if (hook) hook.stop(); } catch (_) { /* ignore */ }
  });
}

// 单实例：再次启动时把已有宠物叫出来，而不是开第二只。
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || min));
}

function defaultPosition(width, height) {
  const area = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.round(area.x + area.width - width - 40),
    y: Math.round(area.y + area.height - height - 24)
  };
}

function restorePosition(width, height) {
  const saved = store.get('window');
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    const visible = screen.getAllDisplays().some((display) => {
      const a = display.workArea;
      return saved.x >= a.x - width + 60 && saved.x <= a.x + a.width - 60 &&
             saved.y >= a.y - 40 && saved.y <= a.y + a.height - 60;
    });
    if (visible) return { x: Math.round(saved.x), y: Math.round(saved.y) };
  }
  return defaultPosition(width, height);
}

function createWindow() {
  const config = store.get('config');
  const width = Math.round(BASE_WIDTH * config.scale);
  const height = Math.round(BASE_HEIGHT * config.scale);
  const pos = restorePosition(width, height);

  win = new BrowserWindow({
    width,
    height,
    x: pos.x,
    y: pos.y,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: config.alwaysOnTop,
    acceptFirstMouse: true,
    backgroundColor: '#00000000',
    title: 'XPetty · 哥伦比娅',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(ROOT, 'src/renderer/index.html'));

  win.once('ready-to-show', () => {
    win.show();
    if (config.clickThrough) win.setIgnoreMouseEvents(true);
  });

  if (process.argv.includes('--dev')) {
    win.webContents.once('did-finish-load', () => win.webContents.openDevTools({ mode: 'detach' }));
  }

  win.on('move', () => {
    if (!win || win.isDestroyed()) return;
    if (savePosTimer) clearTimeout(savePosTimer);
    savePosTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      const [x, y] = win.getPosition();
      store.set('window', { x, y });
    }, 350);
  });

  win.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    win.hide();
    win.webContents.send('pet:visibility', false);
  });

  win.on('closed', () => { win = null; });
}

function showWindow() {
  if (!win || win.isDestroyed()) { createWindow(); return; }
  win.show();
  win.focus();
  win.webContents.send('pet:visibility', true);
}

function hideWindow() {
  if (win && !win.isDestroyed()) {
    win.hide();
    win.webContents.send('pet:visibility', false);
  }
}

function trayAction(key) {
  if (!win || win.isDestroyed()) createWindow();
  showWindow();
  win.webContents.send('pet:tray-action', key);
}

function buildTrayMenu() {
  const config = store.get('config');
  const isMac = process.platform === 'darwin';
  const menu = Menu.buildFromTemplate([
    { label: traySummary, enabled: false },
    { type: 'separator' },
    { label: '显示 / 唤起宠物', click: () => showWindow() },
    { label: '暂时藏起来', click: () => hideWindow() },
    { type: 'separator' },
    { label: '摸摸头', click: () => trayAction('pat') },
    { label: '喂食', click: () => trayAction('feed') },
    { label: '玩耍', click: () => trayAction('play') },
    { label: '休息一下', click: () => trayAction('rest') },
    { type: 'separator' },
    { label: '状态与设置', click: () => trayAction('open-panel') },
    { type: 'separator' },
    { label: `主人身份：${config.identity === 'student' ? '学生' : '工作'}`, submenu: [
      { label: '工作', type: 'radio', checked: config.identity !== 'student', click: () => setIdentity('work') },
      { label: '学生', type: 'radio', checked: config.identity === 'student', click: () => setIdentity('student') }
    ] },
    { label: '贴心提醒', type: 'checkbox', checked: config.careReminders !== false, click: (item) => {
      store.patch('config', { careReminders: item.checked });
      if (item.checked) resetFocus();
      if (win && !win.isDestroyed()) win.webContents.send('pet:tray-action', 'config-sync');
      buildTrayMenu();
    } },
    { type: 'separator' },
    { label: '窗口置顶', type: 'checkbox', checked: config.alwaysOnTop, click: (item) => setAlwaysOnTop(item.checked) },
    { label: '鼠标穿透（仅托盘可操作）', type: 'checkbox', checked: config.clickThrough, click: (item) => setClickThrough(item.checked) },
    { label: '音效', type: 'checkbox', checked: config.sound, click: (item) => {
      store.patch('config', { sound: item.checked });
      if (win && !win.isDestroyed()) win.webContents.send('pet:tray-action', 'config-sync');
    } },
    { label: '开机自启', type: 'checkbox', checked: config.autoStart, click: (item) => setAutoStart(item.checked) },
    ...(isMac ? [{
      label: '显示 Dock 图标', type: 'checkbox', checked: config.showDock, click: (item) => setDockVisible(item.checked)
    }] : []),
    { type: 'separator' },
    { label: '退出 XPetty', click: () => { isQuitting = true; app.quit(); } }
  ]);
  if (tray) tray.setContextMenu(menu);
}

function createTray() {
  const image = nativeImage.createFromPath(path.join(ROOT, 'assets/tray.png'));
  const icon = image.isEmpty() ? nativeImage.createEmpty() : image.resize({ width: 20, height: 20 });
  tray = new Tray(icon);
  tray.setToolTip('XPetty · 少女 · 哥伦比娅');
  tray.on('click', () => { buildTrayMenu(); showWindow(); });
  buildTrayMenu();
}

function setIdentity(identity) {
  const value = identity === 'student' ? 'student' : 'work';
  store.patch('config', { identity: value });
  resetFocus();
  if (win && !win.isDestroyed()) win.webContents.send('pet:tray-action', 'config-sync');
  buildTrayMenu();
}

function setAlwaysOnTop(flag) {
  store.patch('config', { alwaysOnTop: !!flag });
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(!!flag, 'floating');
    win.webContents.send('pet:tray-action', 'config-sync');
  }
  buildTrayMenu();
}

function setClickThrough(flag) {
  store.patch('config', { clickThrough: !!flag });
  if (win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(!!flag);
    win.webContents.send('pet:tray-action', 'config-sync');
  }
  buildTrayMenu();
}

function setAutoStart(flag) {
  store.patch('config', { autoStart: !!flag });
  try {
    app.setLoginItemSettings({ openAtLogin: !!flag });
  } catch (err) {
    console.warn('[tray] login item not available:', err.message);
  }
  buildTrayMenu();
}

function setDockVisible(flag) {
  store.patch('config', { showDock: !!flag });
  if (process.platform === 'darwin' && app.dock) {
    if (flag) app.dock.show(); else app.dock.hide();
  }
  buildTrayMenu();
}

function registerIpc() {
  ipcMain.handle('pet:load', () => ({
    pet: store.get('pet'),
    config: store.get('config'),
    platform: process.platform,
    version: app.getVersion()
  }));

  ipcMain.handle('pet:set-scale', (_e, scale) => {
    const value = clamp(scale, 0.7, 1.6);
    store.patch('config', { scale: value });
    if (win && !win.isDestroyed()) win.setContentSize(Math.round(BASE_WIDTH * value), Math.round(BASE_HEIGHT * value));
    return value;
  });

  ipcMain.handle('pet:set-always-on-top', (_e, flag) => { setAlwaysOnTop(!!flag); return !!flag; });
  ipcMain.handle('pet:set-click-through', (_e, flag) => { setClickThrough(!!flag); return !!flag; });
  ipcMain.handle('pet:set-auto-start', (_e, flag) => { setAutoStart(!!flag); return !!flag; });
  ipcMain.handle('pet:set-dock', (_e, flag) => { setDockVisible(!!flag); return !!flag; });
  ipcMain.handle('pet:toggle-visible', () => {
    if (win && !win.isDestroyed() && win.isVisible()) hideWindow(); else showWindow();
    return !!(win && win.isVisible());
  });
  ipcMain.handle('pet:hide', () => { hideWindow(); return true; });
  ipcMain.handle('pet:quit', () => { isQuitting = true; app.quit(); return true; });

  ipcMain.on('pet:save-pet', (_e, pet) => { store.patch('pet', pet); });
  ipcMain.on('pet:save-config', (_e, config) => {
    const previous = store.get('config');
    store.patch('config', config);
    if (config && (config.careReminders === false || (config.identity && config.identity !== previous.identity))) {
      resetFocus();
    }
    buildTrayMenu();
  });
  ipcMain.on('pet:update-tray', (_e, summary) => {
    traySummary = String(summary).slice(0, 100);
    if (tray) tray.setToolTip(traySummary);
  });

  // 拖拽：主进程以光标绝对坐标计算，避免渲染层累加误差造成的抖动。
  ipcMain.on('pet:drag-start', () => {
    if (!win || win.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    const [x, y] = win.getPosition();
    dragOffset = { x: cursor.x - x, y: cursor.y - y };
  });
  ipcMain.on('pet:drag-move', () => {
    if (!dragOffset || !win || win.isDestroyed()) return;
    const cursor = screen.getCursorScreenPoint();
    win.setPosition(Math.round(cursor.x - dragOffset.x), Math.round(cursor.y - dragOffset.y));
  });
  ipcMain.on('pet:drag-end', () => {
    dragOffset = null;
    if (win && !win.isDestroyed()) {
      const [x, y] = win.getPosition();
      store.set('window', { x, y });
    }
  });
}

app.whenReady().then(() => {
  store = createStore(app.getPath('userData'));
  registerIpc();
  createWindow();
  createTray();

  const config = store.get('config');
  if (process.platform === 'darwin' && app.dock && !config.showDock) app.dock.hide();

  startActivityWatch();
  app.on('activate', () => showWindow());
});

app.on('before-quit', () => {
  isQuitting = true;
  if (store) store.flush();
});

// 托盘常驻：窗口全部关闭也不退出应用。
app.on('window-all-closed', () => { /* intentionally empty */ });
