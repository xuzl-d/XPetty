# XPetty · 桌面端电子宠物

一只常驻在桌面角落的电子宠物。第一版角色是《原神》愚人众执行官第三席、代号「少女」的 **哥伦比娅（Columbina / 月之少女）**。

> 立绘按角色的公开形象特征重新绘制（AI 生成后抠成透明底），**不含任何官方立绘、3D 模型或贴图素材**：黑发带深姜红挑染、两条长辫与白色 X 形丝带、白色蕾丝网格眼罩、后脑六翼白鸽羽饰、白蓝月神长裙、胸前蓝色新月宝石、赤足与月牙水滴浮台，常态闭眼。角色系统做成配置驱动，后续可替换为你自己的立绘与台词。

## 快速开始

```bash
npm install       # 首次安装（会下载 Electron 二进制）
npm start         # 启动桌面宠物
```

不想装 Electron 也能立刻试玩：直接用浏览器打开 `src/renderer/index.html`，或执行 `npm run preview`。浏览器模式下窗口移动改为画面平移，托盘相关功能自动隐藏，其余交互、养成与持久化（localStorage）全部可用。

> `npm start` 走 `scripts/start.js`。部分宿主终端会注入 `ELECTRON_RUN_AS_NODE=1`，让 Electron 退化成纯 Node（表现为主进程里 `app` 为 undefined），启动器会清掉这个变量并跨平台启动真正的 Electron。若在高度受限的容器 / 沙箱里运行、遇到 Chromium sandbox 或 GPU 初始化失败，可追加兼容参数：`node scripts/start.js . --no-sandbox --disable-gpu`。日常桌面环境不需要。

调试用 `npm run dev` 会额外打开 DevTools；`npm run check` 做全部 JS 语法检查。

## 打包安装（macOS arm64）

```bash
npm run dist
# 产物：dist/XPetty-0.1.0-arm64.dmg
```

打开 dmg，把 **XPetty.app** 拖进「应用程序」即可。安装包约 216 MB：只带 WebP 动画图集，PNG 兜底素材和生成原图不进包。当前脚本只打 Apple Silicon（arm64）版本；Intel Mac 需要另外调整目标架构。

应用未签名，本机新构建通常可以直接打开；如果从其他机器拷贝后被 Gatekeeper 拦住，右键点应用选「打开」，或在「系统设置 → 隐私与安全性」里点「仍要打开」。首次启用全局键盘监听仍需在「辅助功能」里授权终端。

## 打包安装（Windows x64）

```bash
npm run dist:win           # NSIS 安装包：dist/XPetty-0.1.0-win-x64-setup.exe（约 210 MB）
npm run dist:win:portable  # 免安装便携版：dist/XPetty-0.1.0-win-x64-portable.exe（约 553 MB）
npm run dist:win:dir       # 仅解包目录，便于验证：dist/win-unpacked/
```

安装版会创建桌面和开始菜单快捷方式，安装目录可改；便携版双击即用、不写注册表。两者都只带 WebP 动画图集，`uiohook-napi` 的 Windows 原生模块（`win32-x64/uiohook-napi.node`）已随包解包，全局键盘监听在 Windows 上无需额外授权。应用未签名，首次运行若出现 SmartScreen 提示，选「更多信息 → 仍要运行」。

打包走 electron-builder，`npmRebuild: false` 避免交叉编译时用 node-gyp 重编原生模块（直接用 npmmirror 的预编译文件）。在 macOS/Linux 上交叉构建需先清理沙箱注入的 `NODE_OPTIONS`、`CODEBUDDY_SAFE_DELETE_SANDBOX` 等环境变量；在 Windows 本机直接运行上述命令即可，无需清理。若要生成 Arm64 版，把脚本里的 `--x64` 改为 `--arm64`。

## 第一版功能

**桌面形态**
- 透明、无边框、可置顶的小窗口，默认停在屏幕右下角，位置记忆
- 系统托盘常驻：状态摘要、唤起/隐藏、喂食/玩耍/休息、置顶/穿透/音效/开机自启/Dock 图标、退出
- 单实例（重复启动只会唤起已有宠物）、关闭窗口不退出、macOS 全工作区可见
- 缩放 70%–160%、整体不透明度 55%–100%、鼠标穿透（穿透后只能从托盘操作）

**交互**
- 拖动角色搬位置；单击摸头；双击打开状态面板；右键呼出菜单
- **真实逐帧动作 + 通用动作引擎**：不再做两张图片切换。每个动作都是完整人物连续帧序列，按 15 fps 播放，包含抬手、摆手、转头、下沉、起身等真实中间姿态。动作名与角色解耦，`ACTIONS` 表统一声明动作对应的动画、回退动作与时长
- 当前哥伦比娅有六组真实帧动画：`wave` 挥手（37 帧）、`shake` 摇头（30 帧）、`squat` 蹲起（75 帧）、`peek` 俏皮探头（39 帧）、`rest` 打盹（76 帧）、`work` 打字（76 帧）。待机随机播放，摸头触发探头，玩耍触发蹲起
- **自动状态感知**：鼠标/键盘静默 45 秒 → 自动切到打盹动作；1.8 秒内敲键 ≥14 次 → 切到打字动作，停手 2.6 秒后恢复。系统级输入由主进程用 `uiohook-napi` 全局监听（宠物窗口平时无焦点也能感知），鼠标位移另用 Electron 内置轮询兜底；自动状态只改动画表现，不碰养成数值，也不与菜单里的正式休息冲突。macOS 首次运行可能需要在「系统设置 → 隐私与安全性 → 辅助功能」里给终端授权键盘监听，否则仅闲置检测生效
- **主人身份与贴心提醒**：设置面板或托盘可切换「工作 / 学生」身份。身份会改变问候、打字状态、闲聊与提醒文案：工作模式聊待办和会议，学生模式聊自习和备考。连续鼠标/键盘活动满 1 小时，哥伦比娅会用人物气泡顺口提醒（工作：「专注满一小时啦……」，学生：「自习满一小时啦……」）；继续专注 20 分钟后再提醒远眺或喝水。深夜 23:00–05:00 每晚提醒一次，久别回来也会说一句欢迎。所有提示统一走带打字机效果的人物气泡，不弹卡片；设置面板可开关提醒、预览五类场景
- **高清素材**：待机立绘从 1024×1536 源图抠图、紧裁切后做边缘增强 + 饱和度/对比度微调（UnsharpMask r=1/180%、饱和 1.08、对比 1.03，alpha 边缘保护避免白边；不做 AI 重绘以免细节被磨软），再高质量放大到 **1766×2722**（动画帧 768×1184 的 2.3 倍）；宽高比 0.6488 与动画帧一致，显示尺寸差仅 0.05px，不会出现放缩跳变。逐帧动画按源视频原生 768×1184 抽帧（不再降采样到 384×591），保持视频帧的自然质感，不做锐化。图集用 WebP q95 存储（六组共约 82M），PNG 作为兜底保留，加载时优先 WebP。`build-animations.py` 支持只重建指定动作（如 `python3 scripts/build-animations.py rest work`），避免新增动作时覆盖已有图集。


- **开源播放底座**：使用 [PixiJS](https://github.com/pixijs/pixijs)（MIT）的 spritesheet 解析与资源加载；透明 Electron 窗口下改用 Canvas2D 逐帧合成，避免 WebGL 合成残影。PixiJS 已本地化到 `src/renderer/vendor/`，运行不依赖 CDN。动画画布内部保持 768×1184 源分辨率、1:1 搬运帧，由 CSS `object-fit: contain` 缩放到显示区，与待机立绘走同一缩放路径，避免二次降质导致「一动就糊」
- **完整人物、无切图**：所有帧都是完整立绘，不把头、手、裙子切成图层，也没有半透明交叉淡入。待机呼吸、浮动、鼠标视差与月光光环作用于整体；说话气泡带打字机效果
- 摸头（俏皮探头+腮红）、喂食（点头）、玩耍（蹲起）、休息（缓慢起伏）各有动作、粒子与合成音效（WebAudio，无音频素材文件）

**养成**
- 心情 / 饱食 / 精力随时间缓慢衰减，离线时长结算（最多按 6 小时计，且有下限，回来不会是一只蔫掉的宠物）
- 亲密度与羁绊等级：初遇 → 熟悉 → 亲近 → 默契 → 羁绊
- 情绪驱动的自动表情与主动搭话（饿了、困了、低落时会主动提醒）
- 陪伴天数、互动次数统计；状态写入用户数据目录，重启后继续

## 操作速查

| 操作 | 效果 |
| --- | --- |
| 拖动角色 | 移动桌宠窗口，位置会被记住 |
| 单击角色 | 摸头：心情 +、脸红、爱心粒子 |
| 双击角色 | 打开 / 关闭状态面板 |
| 右键 | 快捷菜单（四项互动、状态、隐藏） |
| 底部状态条 | 悬停后点击打开状态与设置（平时自动隐藏） |
| 设置 → 主人身份 | 切换工作 / 学生，改变回复与提醒文案（托盘也可切） |
| 设置 → 贴心提醒 | 开关自动关怀；可预览连续专注、远眺、深夜、久别回来、压力五类场景 |
| 悬停角色 / 窗口 | 显现右侧四个快捷圆按钮与底部状态条，移开自动淡出 |
| 托盘图标 | 唤起宠物并查看状态摘要 |

## 目录结构

```
XPetty/
├── package.json
├── assets/
│   ├── columbina.png       # 桌宠立绘（透明背景，AI 生成后抠图）
│   ├── columbina-source.png# 带浅色背景的生成原图，留作再处理
│   ├── icon.png / tray.png # 应用 / 托盘图标（scripts/make-icons.py 生成）
│   ├── preview.png         # 真实 Electron 窗口效果截图
│   ├── animations/         # 生成视频与动作素材
│   # assets/columbina.png 是源素材；src/renderer/columbina.png 是同目录副本，
│   # 保证浏览器 / 静态预览直接打开 index.html 时也能加载立绘
├── scripts/
│   ├── make-icons.py
│   ├── build-animations.py # 视频抠绿幕 -> 逐帧 atlas -> PixiJS JSON + file:// 降级数据 JS
│   ├── package-mac.sh      # macOS arm64 打包：ditto + asar + hdiutil
│   └── win-portable.json   # Windows 便携版打包配置（electron-builder 覆盖项）
└── src/
    ├── main/
    │   ├── main.js         # 窗口 / 托盘 / IPC / 拖拽坐标计算 / 单实例
    │   ├── preload.js      # 受限的 contextBridge 桥接
    │   └── store.js        # JSON 持久化（原子写 + 延迟合并）
    └── renderer/
        ├── index.html      # 窗口结构
        ├── styles.css      # 玻璃拟态 UI + 整体呼吸摆动动画
        ├── vendor/         # PixiJS 本地构建与 MIT 许可证
        ├── animations/     # 六组动作的 PNG/WebP atlas + JSON + data.js（file:// 降级）
        ├── bridge.js       # 统一 petAPI；浏览器打开时提供等价 mock
        ├── character.js    # 角色注册表 + PixiJS 资源加载 + Canvas2D 逐帧引擎 + 月相光环
        ├── state.js        # 养成状态机
        ├── dialogue.js     # 分情境原创台词库 + 身份化回复 + 五类关怀场景
        ├── audio.js        # WebAudio 合成音效
        ├── ui.js           # 人物气泡 / 场景预览 / 状态条 / 面板 / 菜单 / 配置
        └── app.js          # 交互编排与定时任务
```

数据位置：Electron 下为 `app.getPath('userData')/xpetty-data.json`（macOS 通常是 `~/Library/Application Support/XPetty/`）；浏览器预览下为 localStorage 的 `xpetty-preview-v1`。

## 加一个新角色

1. 准备透明背景立绘放进 `assets/`，并复制一份到 `src/renderer/`（预览服务只读渲染层目录）。最少一张 `idle` 站姿。
2. 想要真实肢体动作时，为角色制作逐帧序列：每帧都是同一画布、同一尺寸的完整立绘。用 `scripts/build-animations.py` 的打包逻辑生成 `animations/<动作>.png` 与同名 JSON；每张 JSON 包含 `frames` 与 `animations`。
3. 在 `src/renderer/character.js` 的 `CHARACTERS` 里注册配置：`id / name / title / element / description / poses / animations`。`animations` 的格式为 `{ 动作名: { sheet: 'animations/xxx.json', fps: 15, loop: false } }`。
4. 在 `src/renderer/dialogue.js` 的 `LIBRARY` 里加同 id 的台词分组，缺失的 key 自动回退到 `columbina`。
5. 在 `app.js` 里把 `characterData = P.CHARACTERS.columbina` 换成选中的 id（或做成设置项里的角色切换）。

动作引擎（`ACTIONS` 表）、PixiJS 加载、Canvas2D 播放、状态机、UI、托盘全部按动作名通用，不需要为新角色改动。要加全新动作，只需在 `ACTIONS` 里加一条 `{ animation, motion, duration }`。没有帧素材的动作会自动回退到整体 CSS 动作；所有人物帧保持完整不做切片。

## 已知边界与后续可以做的事

- 目前六组动作是预渲染逐帧素材，不是实时骨骼绑定；新增动作需要生成或制作对应帧序列。情绪仍通过光环、粒子与气泡表达，后续可补表情帧。
- macOS 下 Electron 的「鼠标穿透」开启后窗口不再接收任何鼠标事件，只能从托盘菜单关闭；Windows 尚可做更细的动态穿透，第一版统一用托盘开关。
- 打包脚本覆盖 macOS arm64 与 Windows x64（安装版 + 便携版）；Intel Mac、Windows Arm64、代码签名公证需要另外配置或证书。
- 「开机自启」在未打包的开发模式下不生效，打包后由系统登录项接管。
- 后续可扩展：多角色切换与换装、点击穿透的智能判定、成就与日记、跟随鼠标走动、桌面小游戏、系统级通知（当前是窗内人物气泡）、自定义台词包。
