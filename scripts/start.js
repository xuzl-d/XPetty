#!/usr/bin/env node
'use strict';

/**
 * 跨平台启动器。
 * 某些宿主（例如从 Electron 应用里打开的终端）会设置 ELECTRON_RUN_AS_NODE=1，
 * 这会让 electron 二进制退化成纯 Node，导致主进程里 require('electron').app 为 undefined。
 * 这里显式清掉该变量再启动真正的 Electron 运行时。
 */
const { spawn } = require('child_process');
const path = require('path');

const env = Object.assign({}, process.env);
delete env.ELECTRON_RUN_AS_NODE;

const args = process.argv.slice(2);
if (args.length === 0) args.push('.');

const executable = require('electron');
const child = spawn(executable, args, {
  stdio: 'inherit',
  env,
  cwd: path.join(__dirname, '..')
});

child.on('error', (err) => {
  console.error('[XPetty] failed to launch Electron:', err.message);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code == null ? 1 : code);
});
