'use strict';

/**
 * 极简 JSON 持久化。数据落在本应用的用户数据目录，不污染项目目录。
 * 所有写入都是「临时文件 + rename」，避免中途退出把文件写坏。
 */
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  version: 1,
  pet: {
    name: '哥伦比娅',
    mood: 78,
    hunger: 72,
    energy: 82,
    affection: 12,
    interactions: 0,
    bornAt: Date.now(),
    lastSeen: Date.now()
  },
  config: {
    scale: 1,
    opacity: 1,
    alwaysOnTop: true,
    clickThrough: false,
    sound: true,
    showStats: true,
    autoStart: false,
    showDock: false,
    identity: 'work',
    careReminders: true
  },
  window: null
};

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const key of Object.keys(patch)) {
    const value = patch[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && out[key] && typeof out[key] === 'object') {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function createStore(userDataPath) {
  const file = path.join(userDataPath, 'xpetty-data.json');
  let data;

  try {
    const raw = fs.readFileSync(file, 'utf8');
    data = deepMerge(DEFAULTS, JSON.parse(raw));
  } catch (err) {
    data = JSON.parse(JSON.stringify(DEFAULTS));
  }

  function flush() {
    try {
      fs.mkdirSync(userDataPath, { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, file);
    } catch (err) {
      console.error('[store] write failed:', err.message);
    }
  }

  let timer = null;
  function flushSoon() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; flush(); }, 400);
  }

  return {
    file,
    all() { return JSON.parse(JSON.stringify(data)); },
    get(section) { return JSON.parse(JSON.stringify(data[section])); },
    patch(section, value) {
      data[section] = deepMerge(data[section], value);
      flushSoon();
      return JSON.parse(JSON.stringify(data[section]));
    },
    set(section, value) {
      data[section] = value;
      flushSoon();
    },
    flush,
    dispose() { if (timer) clearTimeout(timer); flush(); }
  };
}

module.exports = { createStore, DEFAULTS };
