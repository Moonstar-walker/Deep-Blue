# 星辰与钟表 · Clockwork & Starlight

致敬《Rabi-Ribi》与《TEVI》的二次元可爱像素风横版 2D 高速动作弹幕「最终 Boss 战」网页关卡。
640×360 像素内部分辨率 + Canvas 2D 渲染 + DOM HUD，Vite 原生 JS，无后端、无框架。

- Boss：**艾丝忒·克洛诺斯**（Estelle Chronos）——「星与钟的终焉魔女」，与主角等身比例的娇小魔女
- 主题：星辰与钟表（Clockwork & Starlight）
- 三个可无缝叠加的音乐层（`base / phase2 / lastspell`，各 44.65 s 无缝循环，172 BPM，D 小调）随阶段推进在 Web Audio 中动态切换

## 一键试玩

| 方式 | 说明 |
| --- | --- |
| 在线游玩 | `https://moonstar-walker.github.io/Deep-Blue/clockwork-starlight/` |
| 本地单文件 | 运行 `npm run single` 后在项目根目录生成 `星辰与钟表.html`（约 4.4 MB，内嵌 JS/CSS 与三层 OGG 的 base64，`file://` 可直接双击运行） |

> 音乐管线的外部工具（FluidSynth / Surge XT / sfizz / FFmpeg）与 SoundFont 音色库未随仓库提交，`source/assets/bgm/*.ogg` 已是预渲染成品，直接开发 / 构建 / 验收无需重新渲染 BGM。

## 开发与构建

需要 Node.js 18+。

```powershell
npm install            # 安装 vite 依赖
npm run dev            # 开发服务器 http://127.0.0.1:5173 （BGM 走 /assets/bgm/*.ogg）
npm run build          # 常规产物输出到 dist/
npm run preview        # 预览 dist/  （http://127.0.0.1:4173）
npm run single         # 生成单文件分发版 星辰与钟表.html（内嵌一切资源）
```

不想用 Vite 时，也可以在项目根目录 `python -m http.server 8080` 后访问 `http://127.0.0.1:8080/`（`index.html` 是原生 ES Module 入口，无需编译）。请使用本地 HTTP 服务而不是 `file://` 访问源码入口，避免模块与音频的 CORS 限制。

## 操作

| 按键 | 动作 |
| --- | --- |
| `A / D` 或 `← →` | 左右移动 |
| `Space / W / ↑` | 跳跃（空中再按：二段跳；按住跳得更高，松开提前截断） |
| `S / ↓` | 贴地滑铲（降低受击判定高度，可钻中高位弹幕；空中为快速下坠） |
| `J / Z` | 三段地面连斩（第三段为终结斩）；空中为两段空斩 |
| `Shift / X` | 冲刺（高速位移，**无无敌帧**） |
| `K / C` | 消弹爆发（消耗 1 格充能：0.62 s 无敌 + 净化周围 155 px 弹幕 + 对 Boss 120 伤害） |
| `L / V` | 后空翻闪避（2 格充能，前 0.27 s 无敌；无敌期间吸掉弹幕触发 PERFECT：返还闪避格 + 1 充能 + 480 风格分） |
| `T` | 切换 AI 托管（Auto 演示，可随时开关） |
| `P / Esc` | 暂停 / 继续 |
| `M` | 静音切换 |
| `R` | 结算或暂停时一键重开 |

标题页：`← →` 切换 Normal / Hell，`Enter` 开始挑战，`T` 直接进入 Auto 演示。触屏设备会自动显示虚拟按键。

## 玩法要点

- **常态地面交锋**：Boss 在地面释放扇弹、齿轮钟阵、直线突进、追踪星雨与激光组合；命中会积攒破防条，打满触发「破防」硬直 3.6 s。
- **升空演出（不可击破）**：阶段一「星屑钟摆」、阶段二「天球仪·星环」、终幕「LAST SPELL」（12 秒切指针 → 十二时之雨 → 时针分针扫射 → 终焉之钟）。演出期间 Boss 免疫一切伤害与破防，完整应对后落地进入硬直破绽期。
- **终幕**：HP 低于 30% 触发 Last Spell；HP 归零后进入慢动作终结演出与结算。
- **Style Rank**：`D → C → B → A → S → SS → SSS`，由连续命中、擦弹、精准闪避与消弹累积，闲置会衰减；高评级提高造成的伤害（每级 +2.5%）。
- **Auto 演示**：内置前向模拟 AI，实时识读弹幕轨迹/激光时间窗/地波/Boss 突进预警，枚举 13 种以上动作（含二段跳、滑铲、冲刺、后空翻、消弹爆发）按 0.105 s 重规划，抓破绽贴身连段、Boss 吟唱时保持身位；Normal 与 Hell 均可完整跑通全阶段并通关。Auto 为演示模式提供额外容错：受击伤害 ×0.8，并拥有 3 次「星之加护」复归（倒下时以 65% HP 复活并清屏），实战中通常一次都不会用到。

## 工程结构

```
index.html                 页面骨架 + HUD / 标题 / 暂停 / 结算 DOM
src/style.css              全 em 自适应布局与像素 UI 风格
src/main.js                入口：Input + AudioEngine + Game 装配
src/core/input.js          键盘 / 触屏 -> 边沿触发输入缓冲
src/core/audio.js          Web Audio：三层 BGM 无缝同步调度 + 30 余种程序化 SFX
src/core/math.js           数学工具
src/game/constants.js      数值、难度表、连招/评级/颜色表
src/game/sprites.js        程序化像素点阵精灵（主角、Boss、水晶/齿轮/钟盘/残影）
src/game/fx.js             粒子、光环、残影、伤害数字、顿帧、慢动作、震屏、闪屏
src/game/background.js     多层视差舞台（远景齿轮钟塔、中景拱廊、近景地面与灯柱，昼夜/阶段配色）
src/game/camera.js         带指数阻尼与目标夹取的跟随相机
src/game/bullets.js        弹幕对象池（orb/star/pendulum/laser/marker/wave）
src/game/player.js         主角状态机与物理（土狼时间、跳跃缓冲、可变跳高、滑铲、冲刺、后空翻、爆发）
src/game/boss.js           脚本化协程 Boss 与全部弹幕编排、阶段/终幕/死亡演出
src/game/ai.js             Auto 演示 AI（前向模拟 + 威胁场）
src/game/ui.js             HUD / 横幅 / 特写 / 警告 / 暂停 / 结算 / 标题 与 localStorage 最佳记录
src/game/game.js           主循环、状态机、碰撞、命中结算、相机调度与渲染分层
scripts/build-single.mjs   单文件内联构建（Vite build API + base64 内嵌音频）
scripts/verify.mjs         无头 Chrome 自动验收（截图 + 真实键鼠输入 + Auto 全流程）
tools/music/               本地零 DAW 音乐管线（见 tools/music/README.md）
assets/bgm/                预渲染的三层 OGG 与 meta.json
```

## 音乐与音效

- **BGM**：`tools/music/` 下的 Python 管线（FluidSynth 采样库 + pedalboard 加载 Surge XT VST3 + numpy/scipy 合成鼓组 + 分轨 EQ / 侧链 / 混响母带）渲染 32 小节 172 BPM D 小调终战主题，切为 `base / phase2 / lastspell` 三层，各自首尾无缝、样本数严格等于 1,969,116。浏览器端通过 Web Audio `AudioBufferSourceNode` 同时启动三路循环，用增益斜坡无缝增减层；转阶段/终幕/爆发时自动 `setLayers()` 并配合 `setDuck()`。
- **SFX**：全部由 `src/core/audio.js` 用振荡器/噪声缓冲/包络实时合成：挥砍（三段音高递增）、命中、免疫叮声、跳跃/二段跳、冲刺、滑铲、落地、受击、PERFECT、擦弹、消弹爆发、射击、齿轮滴答、激光预警/发射、地波、破防、眩晕、评级提升、净化、转阶段、钟声、终幕、Boss 终结与胜利/失败旋律等。
- **重新生成 BGM**（可选）：

```powershell
cd tools/music
pip install mido numpy scipy soundfile pedalboard
python make_bgm.py all        # 渲染 → 混音 → 校验 → 写出 assets/bgm/*.ogg
python verify_bgm.py -v       # 仅校验
```

## 自动验收（scripts/verify.mjs）

```powershell
node scripts/verify.mjs                         # 默认测试 星辰与钟表.html
node scripts/verify.mjs --file dist/index.html  # 或指定其它构建产物
```

脚本通过 CDP 驱动无头 Chrome（1280×720）：真实鼠标点击「开始挑战」→ 真实键盘事件逐项验证移动 / 跳跃 / 二段跳 / 滑铲 / 普攻 / 三段连击 / 冲刺 / 消弹爆发 / 后空翻 / 暂停 / Auto 切换 / 静音 → 快进模拟 Auto Normal 与 Auto Hell 全流程并截图 → `R` 键重开 → 改变视口检查自适应；结果写入 `preview/raw/verify_report.json`，截图写入 `preview/raw/*.png`。

### 最近一次实测结果（2026-12-28，Windows 11，无头 Chrome）

- 加载：`loaded true 270ms`；控制台 **0 error / 0 warning**；BGM 三层解码成功，`AudioContext: running`。
- 真实键鼠手动项全部通过：移动 `240 → 334`（朝向 1）、跳跃 `y=258, vy=-293, used=1`、二段跳 `used=2, vy=-309`、滑铲 `state=slide, 判定高度 295`、普攻 `attack`、三段连击 `step=2`、冲刺 `vx=540`、消弹爆发 `burst 1.5 → 0.5`、后空翻 `slots 2 → 1`、暂停 `paused → fight`、Auto 切换 `true/false` + 徽标显示、静音 `true/false`。
- **Auto Normal**：`win`，用时 144.44 s，评级 **S**，最高 S 级（maxRank 4），最高连击 12 HIT，受击 3 次，精准后空翻 5 次，消弹爆发 1 次，复归 0 次，造成伤害 4581。
- **Auto Hell**：`win`，用时 157.62 s，评级 **SSS**，最高 SS 级（maxRank 5），最高连击 19 HIT，受击 3 次，精准后空翻 7 次，消弹爆发 3 次，复归 0 次，造成伤害 5986。
- 复测一次（`--out-dir preview/raw2`，独立截图目录）：Auto Normal `win 147.85 s / SSS / 受击 2 / 复归 0`，Auto Hell `win 131.22 s / SSS / 受击 1 / 复归 0`，两次均通关。
- 两局都完整经历了：开场横幅 → 阶段一（含升空「星屑钟摆」+ 落地硬直）→ 转阶段演出与 PHASE 2 横幅 → 阶段二（含升空「天球仪·星环」）→ **LAST SPELL** 四波弹幕 → 破绽倾泻 → 终结演出 → 结算页（`STAGE CLEAR · FINAL BOSS DEFEATED`）。
- 稳定性抽样（临时探针脚本：固定 1/60 步进的 Normal / Hell 各 2 次 + 变步长 1/45~1/72 s 抖动各 1 次）：6/6 通关，受击 2~6 次，复归 0 次。
- `R` 重开：`state=intro, auto=true, diff=hell, hp=100`；视口 900×560 时舞台等比缩放为 900×506，HUD 与提示栏仍完整可见。

### 未验证 / 已知限制

- 无头环境没有音频输出设备，**未做人耳听感验收**：BGM 与 SFX 只验证了缓冲解码、播放状态与层切换数值（`bgmOk: true`、`layerTargets` 变化）。
- 未在真实手机 / 平板上人工试玩；虚拟触屏按键的 DOM 注入逻辑已接好，但自动脚本只验证了触屏按键在桌面视口隐藏、未逐键点击。
- 未做真人全程手动通关测试，难度数值来自自动化对局与静态计算，手动手感（尤其 Hell）可能仍需按体感微调。
- 测试环境（无头 Chrome 且桌面会话被遮挡）下 `requestAnimationFrame` 被节流到约 1 FPS，自动脚本因此改用确定性逐帧步进（1/60 s）驱动输入与 Auto 对局；Auto 的 6 次变步长抽样中已覆盖 1/45~1/72 s 帧间隔抖动，但真实前台 60 FPS 下的手感与帧率未在本机实测。
- `scripts/verify.mjs` 中变视口、关卡结算、`R` 重开与触屏隐藏断言依赖 DOM，均已通过；其余视觉结论来自 `preview/raw/*.png` 截图人工查看。