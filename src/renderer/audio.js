'use strict';

/** 用 WebAudio 合成极轻的反馈音，不需要任何音频素材文件。 */
(function (global) {
  const PATTERNS = {
    pat: [660, 880],
    feed: [523, 659, 784],
    play: [523, 659, 784, 1046],
    rest: [784, 659, 523],
    wake: [659, 880, 1046],
    levelup: [523, 659, 784, 1046, 1318],
    bubble: [880],
    blocked: [330, 294]
  };

  let ctx = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    try { ctx = new AudioCtx(); } catch (err) { return null; }
    return ctx;
  }

  function note(freq, start, duration, volume, wave) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function play(kind) {
    if (!enabled) return;
    const freqs = PATTERNS[kind];
    if (!freqs) return;
    const audio = ensure();
    if (!audio) return;
    if (audio.state === 'suspended') audio.resume();
    const now = audio.currentTime + 0.01;
    const volume = kind === 'bubble' ? 0.018 : 0.035;
    freqs.forEach((freq, i) => note(freq, now + i * 0.075, 0.16, volume, kind === 'blocked' ? 'triangle' : 'sine'));
  }

  global.XPetty = global.XPetty || {};
  global.XPetty.Audio = {
    play,
    setEnabled(flag) { enabled = !!flag; },
    /** 浏览器需要用户手势后才能出声，首次点击时调用一次。 */
    unlock() { const audio = ensure(); if (audio && audio.state === 'suspended') audio.resume(); }
  };
})(window);
