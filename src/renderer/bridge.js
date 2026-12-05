'use strict';

/**
 * 统一的主进程桥接层。
 * Electron 下由 preload 注入 petAPI；直接用浏览器打开 index.html 时，
 * 这里提供一份等价的 mock，让整个桌宠在浏览器里也能预览和试用。
 */
(function (global) {
  if (global.petAPI) return;

  const KEY = 'xpetty-preview-v1';
  const DEFAULTS = {
    pet: {
      name: '哥伦比娅', mood: 78, hunger: 72, energy: 82, affection: 12,
      interactions: 0, bornAt: Date.now(), lastSeen: Date.now()
    },
    config: {
      scale: 1, opacity: 1, alwaysOnTop: true, clickThrough: false,
      sound: true, showStats: true, autoStart: false, showDock: false,
      identity: 'work', careReminders: true
    }
  };

  function read() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULTS));
      const parsed = JSON.parse(raw);
      return {
        pet: Object.assign({}, DEFAULTS.pet, parsed.pet || {}),
        config: Object.assign({}, DEFAULTS.config, parsed.config || {})
      };
    } catch (err) {
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  let data = read();
  const listeners = Object.create(null);
  let drag = null;

  function persist() {
    try { global.localStorage.setItem(KEY, JSON.stringify(data)); } catch (err) { /* 隐私模式下静默降级 */ }
  }

  function emit(channel, ...args) {
    (listeners[channel] || []).forEach((fn) => fn(...args));
  }

  // 浏览器预览：用 CSS 变量把整个世界平移，模拟窗口被拖动。
  function previewMove(x, y) {
    const root = global.document.documentElement;
    root.style.setProperty('--drag-x', x + 'px');
    root.style.setProperty('--drag-y', y + 'px');
  }

  const mock = {
    isElectron: false,
    platform: 'browser',
    invoke(channel, ...args) {
      switch (channel) {
        case 'pet:load':
          return Promise.resolve({ pet: Object.assign({}, data.pet), config: Object.assign({}, data.config), platform: 'browser', version: '0.1.0-preview' });
        case 'pet:set-scale': {
          const value = Math.min(1.6, Math.max(0.7, Number(args[0]) || 1));
          data.config.scale = value; persist(); return Promise.resolve(value);
        }
        case 'pet:set-always-on-top':
        case 'pet:set-click-through':
        case 'pet:set-auto-start':
        case 'pet:set-dock': {
          const key = { 'pet:set-always-on-top': 'alwaysOnTop', 'pet:set-click-through': 'clickThrough', 'pet:set-auto-start': 'autoStart', 'pet:set-dock': 'showDock' }[channel];
          data.config[key] = !!args[0]; persist(); return Promise.resolve(!!args[0]);
        }
        case 'pet:toggle-visible': return Promise.resolve(true);
        case 'pet:hide': return Promise.resolve(true);
        case 'pet:quit': return Promise.resolve(true);
        default: return Promise.resolve(undefined);
      }
    },
    send(channel, ...args) {
      switch (channel) {
        case 'pet:save-pet': data.pet = Object.assign({}, data.pet, args[0] || {}); persist(); break;
        case 'pet:save-config': data.config = Object.assign({}, data.config, args[0] || {}); persist(); break;
        case 'pet:drag-start': {
          const p = args[0] || { x: 0, y: 0 };
          const root = global.document.documentElement;
          drag = {
            sx: p.x, sy: p.y,
            ox: parseFloat(root.style.getPropertyValue('--drag-x')) || 0,
            oy: parseFloat(root.style.getPropertyValue('--drag-y')) || 0
          };
          break;
        }
        case 'pet:drag-move': {
          if (!drag) break;
          const p = args[0] || { x: drag.sx, y: drag.sy };
          const maxX = Math.max(0, (global.innerWidth - 330) / 2);
          const maxY = Math.max(0, (global.innerHeight - 470) / 2);
          const nx = Math.max(-maxX, Math.min(maxX, drag.ox + p.x - drag.sx));
          const ny = Math.max(-maxY, Math.min(maxY, drag.oy + p.y - drag.sy));
          previewMove(nx, ny);
          break;
        }
        case 'pet:drag-end': drag = null; break;
        case 'pet:update-tray': global.document.title = String(args[0] || 'XPetty'); break;
        default: break;
      }
    },
    on(channel, callback) {
      (listeners[channel] || (listeners[channel] = [])).push(callback);
      return () => {
        listeners[channel] = (listeners[channel] || []).filter((fn) => fn !== callback);
      };
    }
  };

  global.petAPI = mock;
  global.XPettyBridge = { isPreview: true, read, persist };
})(window);
