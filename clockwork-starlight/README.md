# 星辰与钟表 · Clockwork & Starlight

致敬《Rabi-Ribi》与《TEVI》的二次元可爱像素风横版 2D 高速动作弹幕「最终 Boss 战」网页关卡。
640×360 像素内部分辨率 + Canvas 2D 渲染 + DOM HUD，Vite 原生 JS，无后端、无框架。

**在线运行：** https://moonstar-walker.github.io/Deep-Blue/clockwork-starlight/

- Boss：**艾丝忒·克洛诺斯**（Estelle Chronos）——「星与钟的终焉魔女」，与主角等身比例的娇小魔女
- 主题：星辰与钟表（Clockwork & Starlight）
- 三个可无缝叠加的音乐层（`base / phase2 / lastspell`，各 44.65 s 无缝循环，172 BPM，D 小调）随阶段推进在 Web Audio 中动态切换；全部战斗 SFX 由 Web Audio 实时合成

## 目录

```
clockwork-starlight/
├─ index.html     单文件在线版（4.4 MB：内嵌 JS / CSS / 三层 OGG 的 base64，双击即可离线运行）
├─ README.md      本文件
└─ source/        完整工程源码、构建与验收脚本、音乐渲染管线的 Python 源码
   ├─ index.html / src/ / vite.config.js / package.json
   ├─ scripts/build-single.mjs   单文件内联构建
   ├─ scripts/verify.mjs         无头 Chrome 自动验收
   ├─ tools/music/               本地零 DAW BGM 管线源码（详见其 README）
   └─ assets/bgm/                预渲染三层 OGG + meta.json
```

## 玩法与操作

| 按键 | 动作 |
| --- | --- |
| `A / D` 或 `← →` | 左右移动 |
| `Space / W / ↑` | 跳跃（空中再按二段跳；按住跳得更高） |
| `S / ↓` | 贴地滑铲（降低受击判定高度，钻中高位弹幕） |
| `J / Z` | 三段地面连斩（第三段终结斩）；空中两段空斩 |
| `Shift / X` | 冲刺（高速位移，**无无敌帧**） |
| `K / C` | 消弹爆发（1 格充能：0.62 s 无敌 + 净化 155 px 内弹幕 + 对 Boss 120 伤害） |
| `L / V` | 后空翻闪避（2 格充能，0.27 s 无敌；无敌期间吸掉弹幕触发 PERFECT 并返还闪避格与充能） |
| `T` | 切换 AI 托管（Auto 演示） |
| `P / Esc` | 暂停；`M` 静音；`R` 重开 |

标题页：`← →` 切换 Normal / Hell，`Enter` 开始挑战，`T` 直接 Auto 演示。触屏设备自动显示虚拟按键。

**战斗结构**：阶段一（扇弹 / 齿轮钟阵 / 直线突进 / 升空「星屑钟摆」）→ 转阶段演出 → 阶段二（螺旋弹 / 星雨突进 / 齿轮激光 / 升空「天球仪·星环」）→ 终幕 **LAST SPELL**（四波 12 秒弹幕）→ 破绽倾泻 → 终结演出 → 结算评级（SSS / S / A / B）。

- 升空演出、转阶段与 Last Spell 期间 Boss **不可击破**（免疫伤害与破防），完整应对后落地进入硬直破绽期；常态下命中积攒破防条，满 100 触发 3.6 s「破防」硬直。
- 连击评级 `D → C → B → A → S → SS → SSS` 由连续命中、擦弹、精准后空翻与消弹累积，每级提升 2.5% 伤害。
- **Auto 演示**：前向模拟 AI，实时识读弹幕轨迹、激光时间窗、地波与 Boss 突进预警，枚举 13 种以上动作按 0.105 s 重规划，抓破绽贴身连段、Boss 吟唱时保持身位；Normal 与 Hell 都能完整跑通全阶段并通关。演示模式带额外容错（受击伤害 ×0.8、3 次「星之加护」复归），实测中通常一次都不会用到。

## 本地运行源码

```powershell
cd source
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # 常规构建 -> dist/
npm run single     # 生成单文件 星辰与钟表.html
node scripts/verify.mjs   # 无头 Chrome 自动验收（截图 + 真实键鼠输入 + Auto 全流程）
```

无需构建也可直接 `python -m http.server 8080`（`source/index.html` 为原生 ES Module 入口）。

## 自动验收实测（2026-12-28，Windows 11，无头 Chrome 1280×720）

- 加载 270 ms，控制台 **0 error / 0 warning**，BGM 三层解码成功、`AudioContext: running`。
- 真实键鼠事件手动项全部通过：移动 `240 → 334`、跳跃 `y=258, vy=-293`、二段跳 `used=2`、滑铲判定高度 `295`、普攻 `attack`、三段连击 `step=2`、冲刺 `vx=540`、消弹爆发 `burst 1.5 → 0.5`、后空翻 `slots 2 → 1`、暂停 `paused → fight`、Auto 切换 `true/false`、静音 `true/false`。
- **Auto Normal**：通关，144.44 s，评级 **S**，最高 S 级，最高连击 12 HIT，受击 3，精准后空翻 5，消弹爆发 1，复归 0，造成伤害 4581。
- **Auto Hell**：通关，157.62 s，评级 **SSS**，最高 SS 级，最高连击 19 HIT，受击 3，精准后空翻 7，消弹爆发 3，复归 0，造成伤害 5986。
- 复测一轮（`--out-dir preview/raw2`）：Auto Normal `win 147.85 s / SSS / 受击 2`，Auto Hell `win 131.22 s / SSS / 受击 1`，均通关且 0 复归；另有临时探针覆盖固定 1/60 步进与 1/45~1/72 s 变步长抖动共 6 局，6/6 通关。
- 两局均完整覆盖 开场横幅 → 阶段一（含升空「星屑钟摆」+ 落地硬直）→ 转阶段 → 阶段二（含升空「天球仪·星环」）→ **LAST SPELL** 四波弹幕 → 破绽倾泻 → 终结演出 → 结算页；`R` 重开与 900×560 视口缩放正常。
- 未验证 / 限制：本机无音频输出，BGM 与 SFX 未经人耳试听，仅验证了解码与播放状态（`bgmOk: true`、`layerTargets` 变化）；未在真机手机上点击触摸按键（仅验证桌面视口下隐藏）；未做真人手动通关测试；测试环境无头 Chrome 的 rAF 被节流到约 1 FPS，脚本用确定性逐帧步进（1/60 s）驱动，真实前台 60 FPS 手感与帧率未在本机实测。视觉结论来自 `preview/raw/*.png` 截图人工查看。

完整工程说明、模块表与音乐管线文档见 `source/README.md` 与 `source/tools/music/README.md`（音乐管线依赖 FluidSynth、Surge XT、sfizz、FFmpeg 与本地 SoundFont，这些二进制与音色库未随仓库提交，仅提交 Python 源码与预渲染 OGG）。