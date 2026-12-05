'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// 只允许渲染层访问这些通道，避免暴露裸 ipcRenderer。
const INVOKE = new Set([
  'pet:load',
  'pet:set-scale',
  'pet:set-always-on-top',
  'pet:set-click-through',
  'pet:set-auto-start',
  'pet:set-dock',
  'pet:toggle-visible',
  'pet:hide',
  'pet:quit'
]);
const SEND = new Set([
  'pet:save-pet',
  'pet:save-config',
  'pet:drag-start',
  'pet:drag-move',
  'pet:drag-end',
  'pet:update-tray'
]);
const ON = new Set(['pet:tray-action', 'pet:visibility', 'pet:activity-mode', 'pet:care-scene']);

function guard(set, channel) {
  if (!set.has(channel)) throw new Error('Blocked IPC channel: ' + channel);
}

contextBridge.exposeInMainWorld('petAPI', {
  isElectron: true,
  platform: process.platform,
  invoke(channel, ...args) { guard(INVOKE, channel); return ipcRenderer.invoke(channel, ...args); },
  send(channel, ...args) { guard(SEND, channel); ipcRenderer.send(channel, ...args); },
  on(channel, callback) {
    guard(ON, channel);
    const listener = (_event, ...args) => callback(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }
});
