'use strict';

/**
 * 角色层 + 通用动作引擎。
 *
 * 设计要点：动作与角色解耦。
 * - 角色只在 CHARACTERS[id].poses 里声明「有哪些姿态图」（idle 必需，其余可选）。
 * - ACTIONS 是全局通用的动作表：动作名 -> 候选姿态 + 骨骼动画 + 时长。
 * - 引擎按候选顺序挑角色实际拥有的姿态；一张图都没有时回退 idle + 骨骼动画。
 *   因此新增角色只要一张透明立绘就能跑全部动作，后续补姿态图即可逐步升级为真实肢体动作。
 *
 * 角色动画由 PixiJS AnimatedSprite 播放真实逐帧序列，动作之间不做图片切换。
 * 每个动作拥有独立 spritesheet 与 fps，缺少帧素材时回退到整体 CSS 动作。
 * 持续的「活着」感由整体层的呼吸/浮动/摇摆承担，不切割人物本身。
 *
 * 当前角色：愚人众执行官代号「少女」——哥伦比娅（月之少女），同人风重绘，非官方素材。
 */
(function (global) {
  function star(x, y, size, opacity, fill) {
    return `<g class="float-star" transform="translate(${x} ${y}) scale(${size})" opacity="${opacity == null ? 1 : opacity}">
      <path d="M0 -10 Q2.4 -2.4 10 0 Q2.4 2.4 0 10 Q-2.4 2.4 -10 0 Q-2.4 -2.4 0 -10 Z"
            fill="${fill || 'url(#starGold)'}" stroke="rgba(88,94,148,.6)" stroke-width="1.1"
            stroke-linejoin="round" paint-order="stroke"/>
    </g>`;
  }

  function wingPaths() {
    return `<path d="M118 120 C86 96 56 86 28 92 C54 102 76 116 96 134 Z" fill="url(#wingGrad)" opacity=".55"/>
            <path d="M120 146 C88 128 54 122 24 130 C54 140 82 152 104 166 Z" fill="url(#wingGrad)" opacity=".45"/>
            <path d="M122 172 C96 162 66 162 38 172 C68 178 94 188 112 196 Z" fill="url(#wingGrad)" opacity=".35"/>`;
  }

  /** 所有角色共用的月光装饰层；角色可传 decor:false 关掉。 */
  function buildHalo() {
    return `
<svg class="moon-halo" viewBox="0 0 260 360" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="moonGlow" cx="50%" cy="50%" r="50%">
      <stop offset="55%" stop-color="#b9d4f2" stop-opacity="0"/>
      <stop offset="88%" stop-color="#a8c6ec" stop-opacity=".38"/>
      <stop offset="100%" stop-color="#c9b7e8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#dfe9ff"/><stop offset="50%" stop-color="#a9b6e6"/><stop offset="100%" stop-color="#e7d6ad"/>
    </linearGradient>
    <linearGradient id="wingGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#eef5ff" stop-opacity=".9"/><stop offset="100%" stop-color="#9fb8e6" stop-opacity=".15"/>
    </linearGradient>
    <linearGradient id="starGold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff8e2"/><stop offset="100%" stop-color="#d9bd80"/>
    </linearGradient>
  </defs>

  <g class="halo-spin">
    <circle cx="130" cy="184" r="112" fill="#a9c6ec" opacity=".09"
            stroke="#9aa9d6" stroke-width="1.4" stroke-opacity=".38"/>
    <!-- 深色衬环：浅色壁纸下虚线环仍可辨认 -->
    <circle cx="130" cy="184" r="104" fill="none" stroke="#6f7ab8" stroke-width="3.2" stroke-dasharray="3 11" opacity=".62"/>
    <circle cx="130" cy="184" r="104" fill="none" stroke="url(#ringGrad)" stroke-width="1.6" stroke-dasharray="3 11" opacity=".9"/>
    <circle class="halo-inner-ring" cx="130" cy="184" r="90" fill="none" stroke="#6f7ab8" stroke-width="2.8" stroke-dasharray="1 15" opacity=".6"/>
    <circle class="halo-inner-ring" cx="130" cy="184" r="90" fill="none" stroke="#b6a9dd" stroke-width="1.3" stroke-dasharray="1 15" opacity=".75"/>
    ${star(130, 80, 0.55, 0.7)}${star(130, 288, 0.5, 0.65)}${star(26, 184, 0.5, 0.65)}${star(234, 184, 0.5, 0.65)}
  </g>

  <g class="wing-glow">${wingPaths()}</g>
  <g class="wing-glow wing-right" transform="translate(260 0) scale(-1 1)">${wingPaths()}</g>

  <g transform="translate(38 52)">
    <path d="M0 -13 A13 13 0 1 0 13 0 A10 10 0 1 1 0 -13 Z" fill="#f6ecc9"
          stroke="#b09a5e" stroke-width="1.4" stroke-linejoin="round" opacity=".92"/>
  </g>
  ${star(214, 66, 0.7, 0.85)}${star(44, 250, 0.55, 0.7)}${star(220, 262, 0.45, 0.65)}
  ${star(70, 300, 0.4, 0.55, '#bcd8f7')}${star(192, 314, 0.5, 0.6, '#bcd8f7')}
  <ellipse cx="52" cy="318" rx="3" ry="5" fill="#a9ccee" stroke="#8e97c8" stroke-width="1" opacity=".7"/>
  <ellipse cx="208" cy="326" rx="2.5" ry="4" fill="#a9ccee" stroke="#8e97c8" stroke-width="1" opacity=".65"/>
</svg>`;
  }

  /** 面部柔光/腮红覆盖层，同样是通用装饰。 */
  function buildFaceOverlay() {
    return `
<svg class="face-overlay" viewBox="0 0 260 360" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="veilLight2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".9"/><stop offset="100%" stop-color="#dbe7ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="blushLight2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#f2a0bd" stop-opacity=".7"/><stop offset="100%" stop-color="#f2a0bd" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g class="veil-shimmer"><ellipse cx="119" cy="62" rx="34" ry="16" fill="url(#veilLight2)"/></g>
  <g class="blush-overlay">
    <ellipse cx="100" cy="72" rx="15" ry="9" fill="url(#blushLight2)"/>
    <ellipse cx="138" cy="72" rx="15" ry="9" fill="url(#blushLight2)"/>
  </g>
</svg>`;
  }

  /* ------------------------------------------------------------------ *
   * 角色注册表：新增角色只需在这里加一份，动作引擎无需改动。
   * poses 中 idle 必需，其余按已有的姿态图声明；文件与 character.js 同目录。
   * ------------------------------------------------------------------ */
  const CHARACTERS = {
    columbina: {
      id: 'columbina',
      name: '哥伦比娅',
      title: '「少女」· 月之少女',
      element: '水 / 月',
      palette: { primary: '#8fa9d8', accent: '#d9c48a' },
      description: '总闭着眼睛的月之少女。蒙着白色蕾丝面纱，后脑是六翼白鸽羽饰，赤足踏在月牙与水珠上。喜欢安静、甜点和哼到一半的歌。',
      poses: {
        idle: 'columbina.png'
      },
      animations: {
        wave:  { sheet: 'animations/wave.json',  fps: 15, loop: false },
        shake: { sheet: 'animations/shake.json', fps: 15, loop: false },
        squat: { sheet: 'animations/squat.json', fps: 15, loop: false, speed: 1.15, deepen: true },
        peek:  { sheet: 'animations/peek.json',  fps: 15, loop: false },
        // 自动状态动作：闲置打盹 / 疯狂打字，循环播放直到用户重新交互。
        rest:  { sheet: 'animations/rest.json',  fps: 15, loop: true },
        work:  { sheet: 'animations/work.json',  fps: 15, loop: true }
      }
    }
  };

  /* ------------------------------------------------------------------ *
   * 通用动作表：动作名 -> 候选姿态（按优先级）+ 骨骼动画 + 持续时长。
   * 引擎会挑角色实际具备的第一个姿态；都没有则只用骨骼动画。
   * pose:null 表示纯骨骼动画（摇头、升级、拖拽这类无需换姿态的动作）。
   * ------------------------------------------------------------------ */
  const ACTIONS = {
    wave:    { animation: 'wave',  motion: 'wave',    duration: 2600 },
    pat:     { animation: 'peek',  motion: 'peek',    duration: 2700 },
    eat:     { animation: null,    motion: 'eat',     duration: 1400 },
    jump:    { animation: null,    motion: 'jump',    duration: 1250 },
    squat:   { animation: 'squat', motion: 'squat',   duration: 4500 },
    sleep:   { animation: null,    motion: 'sleep',   duration: 0 },
    stretch: { animation: null,    motion: 'stretch', duration: 1800 },
    peek:    { animation: 'peek',  motion: 'peek',    duration: 2700 },
    spin:    { animation: null,    motion: 'spin',    duration: 1600 },
    shake:   { animation: 'shake', motion: 'shake',   duration: 2100 },
    levelup: { animation: null,    motion: 'levelup', duration: 1600 },
    drag:    { animation: null,    motion: 'drag',    duration: 0 },
    // 持续时间由 app.js 的闲置/打字检测决定，duration:0 表示不自动 timeout。
    rest:    { animation: 'rest',  motion: null,      duration: 0 },
    work:    { animation: 'work',  motion: null,      duration: 0 }
  };

  /** 静态 idle 立绘 + PixiJS 逐帧画布；二者从不同时显示。 */
  function buildPoseStage(poses) {
    const idle = poses.idle || Object.values(poses)[0];
    return `<div class="pose-stage base active" data-pose="idle">`
      + `<img class="pose-art" src="${idle}" alt="桌面宠物" draggable="false">`
      + `</div><div class="sprite-host" aria-hidden="true"></div>`;
  }

  class Character {
    constructor(container) {
      this.container = container;
      container._character = this;
      this.composition = document.createElement('div');
      this.composition.className = 'pet-composition';
      this.particles = document.createElement('div');
      this.particles.className = 'particle-layer';
      container.appendChild(this.composition);
      container.appendChild(this.particles);
      this.expression = 'normal';
      this.blinkTimer = null;
      this.animTimers = {};
      this.sleeping = false;
      this.dragging = false;
      this.currentPose = 'idle';
      this.poseOwner = null;
      this.poseTimer = null;
      this.spriteApp = null;
      this.spriteReady = false;
      this.spriteLoadFailed = false;
      this.sprites = {};
      this.loadingSprites = {};
      this.activeAnimation = null;
      this.pendingAnimation = null;
      this.render(CHARACTERS.columbina);
    }

    render(character) {
      this.character = character;
      const decor = character.decor === false ? '' : buildHalo();
      const face = character.face === false ? '' : buildFaceOverlay();
      this.composition.innerHTML = `
        ${decor}
        <div class="pose-wrap">${buildPoseStage(character.poses)}</div>
        ${face}`;
      this.stages = {};
      this.composition.querySelectorAll('.pose-stage').forEach((el) => {
        this.stages[el.dataset.pose] = el;
      });
      this.halo = this.composition.querySelector('.moon-halo');
      this.blush = this.composition.querySelector('.blush-overlay');
      this.spriteHost = this.composition.querySelector('.sprite-host');
      this.idleStage = this.stages.idle;
      this.currentPose = 'idle';
      this.setExpression(this.expression);
      this.initSpriteEngine(character);
    }

    /**
     * 使用 PixiJS 的 spritesheet 解析与资源加载，播放层采用 Canvas2D。
     * Electron 透明窗口 + WebGL 的 capturePage 会出现残影，Canvas2D 更稳定。
     */
    async initSpriteEngine(character) {
      if (!global.PIXI || !character.animations || !this.spriteHost) return;
      try {
        const canvas = document.createElement('canvas');
        // 画布内部保持源帧分辨率，由浏览器 CSS object-fit 一次性缩放到显示尺寸。
        // 之前内部只有 260x360，768 源帧先在 canvas 里被压小、再被 CSS 拉伸，
        // 等于两次降质，而待机立绘是浏览器直接缩放，所以一动就明显变糊。
        canvas.width = 768;
        canvas.height = 1184;
        canvas.className = 'sprite-canvas';
        this.spriteHost.appendChild(canvas);
        this.frameCanvas = canvas;
        this.frameContext = canvas.getContext('2d');
        this.spriteReady = true;
        if (this.pendingAnimation) {
          const pending = this.pendingAnimation;
          this.pendingAnimation = null;
          this.playSprite(pending.animation);
          this.poseOwner = pending.action;
        }
      } catch (err) {
        this.spriteLoadFailed = true;
        console.warn('[XPetty] sprite engine fallback:', err.message);
      }
    }

    /** 浏览器 file:// 直开时 fetch JSON 会被 CORS 拦截，改用 script 标签已注入的数据 + img 图集。 */
    async loadSheetFallback(name, def) {
      const data = global.__XPETTY_ANIM__ && global.__XPETTY_ANIM__[name];
      if (!data) throw new Error('inline sheet data unavailable');
      // 优先 WebP（体积仅 PNG 的 1/4，解码更快），不支持时回退 PNG。
      const base = def.sheet.replace(/\.json$/, '');
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => {
          if (img.src.endsWith('.webp')) {
            img.onerror = () => reject(new Error('atlas image failed: ' + base));
            img.src = base + '.png';
          } else {
            reject(new Error('atlas image failed: ' + img.src));
          }
        };
        img.src = base + '.webp';
      });
      const frames = data.animations[name].map((key) => {
        const f = data.frames[key].frame;
        // drawFrame 读取 x/y/width/height（PixiJS Rectangle 的字段），JSON 里是 w/h
        return {
          source: { resource: img },
          frame: { x: f.x, y: f.y, width: f.w, height: f.h }
        };
      });
      return { frames, def };
    }

    async ensureSprite(name) {
      if (this.sprites[name] || this.loadingSprites[name]) return;
      const def = this.character.animations[name];
      if (!def) return;
      this.loadingSprites[name] = true;
      try {
        let loaded = null;
        if (location.protocol === 'file:') {
          try { loaded = await this.loadSheetFallback(name, def); }
          catch (err) {
            // 内联脚本缺失时仍尝试 PixiJS（例如换了预览服务）
            const sheet = await PIXI.Assets.load(def.sheet);
            const textures = sheet.animations[name] || sheet.animations[Object.keys(sheet.animations)[0]];
            loaded = {
              frames: textures.map((item) => item.frame ? item : sheet.textures[item]).filter(Boolean), def
            };
          }
        } else {
          const sheet = await PIXI.Assets.load(def.sheet);
          const textures = sheet.animations[name] || sheet.animations[Object.keys(sheet.animations)[0]];
          loaded = {
            frames: textures.map((item) => item.frame ? item : sheet.textures[item]).filter(Boolean), def
          };
        }
        this.sprites[name] = {
          frames: loaded.frames, def,
          currentFrame: 0, startedAt: 0, visible: false
        };
        if (this.pendingAnimation && this.pendingAnimation.animation === name) {
          const pending = this.pendingAnimation;
          this.pendingAnimation = null;
          this.playSprite(name);
          this.poseOwner = pending.action;
        }
      } catch (err) {
        console.warn('[XPetty] animation load failed:', name, err.message);
      } finally {
        delete this.loadingSprites[name];
      }
    }

    drawFrame(name) {
      const sprite = this.sprites[name];
      const texture = sprite && sprite.frames[sprite.currentFrame];
      if (!texture || !this.frameContext) return;
      const ctx = this.frameContext;
      const source = texture.source.resource;
      const f = texture.frame;
      // 1:1 把源帧搬进画布，不做任何内部缩放；缩放交给 CSS，与待机立绘同一路径。
      ctx.clearRect(0, 0, 768, 1184);
      ctx.save();
      if (name === 'squat') {
        const total = Math.max(1, sprite.frames.length - 1);
        const phase = (sprite.currentFrame / total) * Math.PI * 4;
        const depth = (1 - Math.cos(phase)) / 2;
        // 坐标按 768x1184 源画布换算（原 260x360 的锚点 130/360 -> 384/1184）
        ctx.translate(384, 1184 + depth * 23);
        ctx.scale(1 + depth * 0.055, 1 - depth * 0.13);
        ctx.translate(-384, -1184);
      }
      ctx.drawImage(source, f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
      ctx.restore();
    }

    tickFrames(now) {
      if (!this.activeAnimation) return;
      const sprite = this.sprites[this.activeAnimation];
      if (!sprite) return;
      const frameMs = 1000 / ((sprite.def.fps || 15) * (sprite.def.speed || 1));
      const elapsed = now - sprite.startedAt;
      let index = Math.floor(elapsed / frameMs);
      if (index >= sprite.frames.length) {
        if (sprite.def.loop) {
          sprite.startedAt = now;
          index = 0;
        } else {
          const finished = this.activeAnimation;
          sprite.currentFrame = sprite.frames.length - 1;
          this.drawFrame(finished);
          this.stop(finished);
          return;
        }
      }
      sprite.currentFrame = index;
      this.drawFrame(this.activeAnimation);
      this.frameRAF = requestAnimationFrame((t) => this.tickFrames(t));
    }

    playSprite(name) {
      if (!this.spriteReady || !this.character.animations[name]) return false;
      if (!this.sprites[name]) { this.ensureSprite(name); return false; }
      if (this.frameRAF) cancelAnimationFrame(this.frameRAF);
      Object.values(this.sprites).forEach((sprite) => { sprite.visible = false; });
      const sprite = this.sprites[name];
      sprite.visible = true;
      sprite.currentFrame = 0;
      sprite.startedAt = performance.now();
      // 关键顺序：先把首帧画进 canvas，确认有内容后再隐藏 idle 立绘。
      // 反过来的话，切换瞬间 idle 已消失而 canvas 还没内容，会露出背后的月光暗盘（看起来像黑影闪帧）。
      this.activeAnimation = name;
      this.poseOwner = name;
      this.drawFrame(name);
      if (this.frameCanvas) this.frameCanvas.classList.add('visible');
      if (this.idleStage) this.idleStage.style.visibility = 'hidden';
      this.frameRAF = requestAnimationFrame((t) => this.tickFrames(t));
      return true;
    }

    stopSprite(name) {
      const sprite = this.sprites[name];
      if (sprite) sprite.visible = false;
      if (this.activeAnimation === name) {
        this.activeAnimation = null;
        if (this.frameRAF) cancelAnimationFrame(this.frameRAF);
        // 先恢复 idle 立绘，再隐藏 canvas，避免两者都不显示的空档闪黑。
        if (this.idleStage) this.idleStage.style.visibility = '';
        if (this.frameCanvas) this.frameCanvas.classList.remove('visible');
        if (this.frameContext) this.frameContext.clearRect(0, 0, 768, 1184);
      }
    }

    /** 切换姿态：新姿态以硬边揭示覆盖旧姿态，没有则保持当前姿态。 */
    setPose(name) {
      if (!name || !this.stages[name] || name === this.currentPose) return false;
      const previous = this.stages[this.currentPose];
      const next = this.stages[name];
      if (previous) previous.classList.remove('active');
      next.classList.add('active');
      if (!next.classList.contains('base')) {
        next.classList.remove('revealing');
        void next.offsetWidth; // 重排以便连续切换时动画可重新触发
        next.classList.add('revealing');
        clearTimeout(this.revealTimer);
        this.revealTimer = setTimeout(() => next.classList.remove('revealing'), 480);
      }
      this.currentPose = name;
      return true;
    }

    setExpression(name) {
      this.expression = name;
      this.composition.dataset.expression = name;
    }

    /** 角色常态闭眼，眨眼改作「月光掠过面纱」的一瞬微光。 */
    blink() {
      if (this.sleeping || this.dragging) return;
      this.composition.classList.add('shimmer');
      setTimeout(() => this.composition.classList.remove('shimmer'), 160);
    }

    /** 整个人物轻微视差 + 光环反向移动，产生看向鼠标的感觉（不切分人物）。 */
    gaze(x, y) {
      const dx = Math.max(-1, Math.min(1, x)) * 3;
      const dy = Math.max(-1, Math.min(1, y)) * 2;
      const wrap = this.composition.querySelector('.pose-wrap');
      if (wrap) wrap.style.transform = `translate(${dx}px, ${dy}px)`;
      if (this.halo) this.halo.style.transform = `translate(${-dx * 0.6}px, ${-dy * 0.6}px)`;
    }

    /**
     * 通用动作入口：查动作表 -> 挑可用姿态 -> 叠加骨骼动画 -> 定时复位。
     * 新角色缺姿态图时会自动回退到 idle，不会报错也不影响其他动作。
     */
    animate(name) {
      if (!this.composition) return;
      const def = ACTIONS[name] || { poses: [], motion: name, duration: 900 };
      if (name === 'sleep') this.sleeping = true;
      if (name === 'drag') this.dragging = true;

      if (def.animation) {
        this.poseOwner = name;
        if (this.playSprite(def.animation)) this.poseOwner = name;
        else this.pendingAnimation = { action: name, animation: def.animation };
      }

      // 有真实帧动画时不再叠加整图 CSS 动作；缺素材时才回退。
      if (!def.animation && def.motion && def.motion !== 'sleep' && def.motion !== 'drag') {
        const cls = 'anim-' + def.motion;
        this.composition.classList.remove(cls);
        void this.composition.offsetWidth;
        this.composition.classList.add(cls);
      }
      if (name === 'sleep') this.composition.classList.add('anim-sleep');
      if (name === 'drag') this.composition.classList.add('anim-drag');

      if (this.animTimers[name]) clearTimeout(this.animTimers[name]);
      if (def.duration) {
        this.animTimers[name] = setTimeout(() => this.stop(name), def.duration);
      }
    }

    /** 停止动作：骨骼动画与姿态一起复位到 idle。 */
    stop(name) {
      if (!this.composition) return;
      if (name === 'sleep') this.sleeping = false;
      if (name === 'drag') this.dragging = false;
      const def = ACTIONS[name] || { motion: name };
      if (def.motion) this.composition.classList.remove('anim-' + def.motion);
      this.composition.classList.remove('anim-' + name);
      if (this.animTimers[name]) { clearTimeout(this.animTimers[name]); delete this.animTimers[name]; }
      if (def.animation) this.stopSprite(def.animation);
      if (this.poseOwner === name) {
        this.poseOwner = null;
        if (!this.sleeping && !this.dragging && this.idleStage) this.idleStage.style.visibility = '';
      }
    }

    hotBlush(on) {
      if (this.blush) this.blush.classList.toggle('hot', !!on);
    }

    emit(kind, count) {
      const symbols = { heart: '♥', star: '✦', note: '♪', zzz: 'z', spark: '☾' }[kind] || '✦';
      const total = count || 5;
      for (let i = 0; i < total; i++) {
        const el = document.createElement('span');
        el.className = 'particle particle-' + kind;
        el.textContent = symbols;
        el.style.left = (26 + Math.random() * 48) + '%';
        el.style.bottom = (34 + Math.random() * 22) + '%';
        el.style.animationDelay = (i * 90) + 'ms';
        el.style.fontSize = (13 + Math.random() * 10) + 'px';
        this.particles.appendChild(el);
        el.addEventListener('animationend', () => el.remove(), { once: true });
      }
    }

    startIdleLoop() {
      const loop = () => {
        this.blinkTimer = setTimeout(() => {
          if (!this.sleeping && !this.dragging) this.blink();
          loop();
        }, 2600 + Math.random() * 4600);
      };
      loop();
    }
  }

  global.XPetty = global.XPetty || {};
  global.XPetty.CHARACTERS = CHARACTERS;
  global.XPetty.ACTIONS = ACTIONS;
  global.XPetty.Character = Character;
})(window);
