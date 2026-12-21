# 异变纪元：星穹钟楼 · 终章 —「终末报时姬」

致敬《崩坏：星穹铁道》电影级回合制演出神韵的竖屏 9:16 最终 Boss 战。以《异变纪元》（中式都市怪谈＋系统流逆袭，「天命广告系统」）的世界观与角色为基底：主角＋沈知微 / 赵铁 / 林一 / 白露 / 陈默 六人挑战「校钟楼顶层 · 星穹演播厅」的最终 Boss「终末报时姬 · 星铃」。

纯原生 HTML / CSS / JS + Canvas，无框架、无构建依赖；战斗 SFX 由 Web Audio 实时合成；最终战 BGM 由本地 Python 音频管线离线合成（三层可叠加无缝循环）。`dist/index.html` 为全部资源（JS / CSS / 图片 / 音频）内嵌的单文件分发版，双击即玩、零外部请求。

**在线运行：** https://moonstar-walker.github.io/Deep-Blue/xingqiong-zhonglou/ ｜ **源码目录：** `source/`（当前目录结构与下方一致）

## 一、如何运行

**方式 A：双击单文件分发版**

```
dist/index.html
```

所有脚本、图片、BGM 都以 base64 内嵌，离线、`file://` 直接打开即可。

**方式 B：本地 HTTP 运行源码工程**（推荐用于开发调试）

```bash
python -m http.server 8000
# 浏览器打开 http://localhost:8000/index.html
```

> 源码版的 BGM 通过 `fetch` 读取 `assets/audio/*.ogg`，因此源码版需经由本地 HTTP 服务访问（避免 `file://` 的 CORS 限制）；单文件分发版不受此限制。

## 二、操作说明

| 操作 | 鼠标 / 触屏 | 键盘 |
| --- | --- | --- |
| 选择行动 | 点右下「普攻 / 战技 / 终结技 / 目标」或点角色卡释放终结技 | 1–6 释放对应角色终结技；A / D 或 ← / → 切换目标 |
| 选择目标 | 点画面中的 Boss 或弹窗小怪 | 同上 |
| Auto 托管 | 点右上「Auto」 | Tab |
| 倍速 | 点右上「×1 / ×2」 | F |
| 跳过终结技动画 | 点右上「跳过演出」 | — |
| 完美敲钟 | 终幕弹幕预警时点按画面 | 空格 / 回车 |
| 暂停 | 点右上「Ⅱ」 | Esc |
| 重开 | 结算页「再来一次」 | R |
| 静音 | 点右上「♪」 | M |
| 剧情 / 结局翻页 | 点击画面 | 空格 / 回车（Esc 跳过旁白） |

## 三、玩法与核心循环

- **竖屏 9:16 回合制**：6 人全员上阵 vs 星铃＋召唤物；沿用「无属性克制」「速度决定行动续条」「30 回合判负」。行动序列条按行动值排序，支持推条 / 拉条。
- **战技点**：全队共享 0–5（祝福可到 6）。普攻 +1，战技 −1，终结技不消耗。
- **终结技**：每人独立能量，满能后可随时释放——全屏三段式 cut-in（可跳过动画），并可在 Boss 回合的检查点「预约」插入。
- **破防 / 击破**：命中削减 Boss 破防条，打空触发击破：Boss 硬直 1 回合、易伤 +50%、我方拉条、林一追加「追笔」、主角额外 +1 战技点、沈知微拉条 25%。Boss 蓄力时被击破会被打断。
- **演出升空 · 不可击破**：转阶段与终幕 Last Spell 期间进入「星穹屏障」，Boss 免疫破防 / 硬直 / 推条，伤害大幅削减；演出结束落地进入「破绽期」（全队拉条、Boss 易伤），随后再次受击破影响。
- **三幕结构**：Phase 1「夜场开播」（100%–60%）→ 转阶段「星轨升空 · 逆行的十二点」＋天命广告三选一祝福 → Phase 2「逆行钟盘」（60%–25%）→ 终幕 Last Spell「午夜零点 · 终焉报时」（4–5 波固定弹幕、完美敲钟、波次间额外行动窗口）→ Boss 力竭落地 → 终结 → 慢动作 → 通关 CG 与结算。
- **星轨连携**：击破 / 追击 / 终结技 / 暴击 / 无伤回合 / 完美敲钟累积连携，评级 D→SSS，高评级为终结技增伤（最高 +15%）。
- **应急广告位**：全员倒下时触发一次「模拟 3 秒广告」复活续战（Auto 自动接受，手动可选放弃）。
- **难度**：Normal / Hell（Hell 提高 Boss 血量、攻击、破防条，召唤物更强，终幕多一波弹幕且伤害 +10%）。
- **Auto 演示**：标题页「Auto 演示」从头到尾自动打完并完整播放所有演出；战斗中可随时一键切换。

## 四、工程结构

```
index.html                 源码版入口
src/
  styles.css               全部界面样式（以 --u 按 9:16 舞台等比缩放）
  js/
    assets.js              资源清单、图片预载、剪影缓存、随机数、wait()
    persist.js             localStorage 设置与最佳战绩
    audio.js               BGM 三层调度（同起点同步循环 + 增益交叉淡入）+ 程序化 SFX
    camera.js              镜头缩放 / 聚焦 / 震动 / 闪屏
    particles.js           粒子系统（火花、星屑、环形波、斩击、光束、浮动伤害数字）
    units.js               六名角色的数据、命途、祝福、文案
    damage.js              伤害公式、状态、破防 / 击破、追加攻击、护盾 / 治疗
    boss.js                Boss 数据、阶段轮转、弹幕攻击、转阶段演出、Last Spell 波次、完美敲钟
    turn.js                战斗状态机：行动条、回合、战技点、指令、自动战斗入口、结算
    auto.js                Auto AI：目标选择、战技点规划、终结技时机、祝福偏好
    cutin.js               终结技全屏 cut-in 绘制
    render.js              Canvas 场景渲染（背景视差、Boss、召唤物、立绘、护盾、钟盘法阵）
    ui.js                  DOM HUD / 标题 / 字幕 / 横幅 / 弹窗 / 结算 / 暂停 / 祝福
    input.js               键鼠触屏输入、失焦 / 切页自动暂停
    main.js                启动、固定步长主循环、流程（开场 / 重开 / 返回标题）、无头模拟
assets/
  img/                     压缩后的图片（JPG / 透明 PNG）
  audio/                   离线合成的 OGG（bgm_l1/l2/l3、bgm_title、stingers、victory、defeat）
  raw/                     生图原图与临时 WAV（不参与分发）
scripts/
  prepare_assets.py        生图 → 压缩 / 裁切 / 透明立绘
  prepare_avatars.py       头像裁切
  gen_music.py             零 DAW 音频管线（BGM / stinger / 胜败乐句）
  build.py                 单文件内嵌构建
  test_sim.py              无头数值模拟（Auto 通关率 / 回合数 / 评级）
  test_ui.py               完整 Auto 流程 + 截图
  test_ui2.py              手动交互流程（必杀插入、暂停、祝福、终幕、敲钟、重开）
  test_audio.py            音频加载 / 三层增益 / 静音 / 帧率
  test_dist.py             单文件分发版 file:// 冒烟测试
dist/index.html            资源全内嵌的单文件分发版（约 8.9 MB）
shots/                     自检截图
```

## 五、音频管线（本地零 DAW）

`scripts/gen_music.py` 用纯 Python（numpy / scipy）合成全部音色并混音，FFmpeg（libvorbis）编码：

- **规格**：D 小调、172 BPM、4/4、32 小节（44.65 s），三层长度完全一致（1,969,116 采样）：
  - `bgm_l1.ogg`：钟摆 / 八音盒 16 分琶音 / 羽管键琴 / 弦乐垫 / 钢琴主题（Phase 1）
  - `bgm_l2.ogg`：鼓组、合成贝斯、失真吉他强力和弦、合成主音、弦乐断奏、人声垫（Phase 2 叠加）
  - `bgm_l3.ogg`：合唱、管风琴、女高音主题、太鼓、Reese 贝斯、双倍吉他、大钟（Last Spell 叠加）
- **合成器**：加法钟声 / 八音盒 / 拨弦 / 钢琴、多振荡器弦乐与断奏、共振峰合唱与女高音、风琴、失真吉他、合成贝斯 / Lead / Reese、全套鼓（kick / snare / hat / crash / taiko / click）、Riser 与 Sub-drop。
- **混音**：总线分组、底鼓侧链抽吸（应用于贝斯 / 垫底 / 吉他）、循环卷积混响（混响尾巴回卷到开头，保证无缝）、高频搁架提亮、软限幅；三层相加峰值归一避免破音。
- **其他音轨**：`bgm_title.ogg`（3/4 标题循环）、`stinger_phase.ogg`、`stinger_last.ogg`、`victory.ogg`、`defeat.ogg`。
- **浏览器调度**：首次用户交互后初始化 `AudioContext`；三层在同一 `currentTime` 同步 `start()`，`loop=true`；阶段推进用 `GainNode` 线性交叉淡入（L1 → L1+L2 → L1+L2+L3），并配合 stinger / 闪屏。音量与静音保存在 `localStorage`。
- **与原始提示词附录的差异**：本机没有 FluidSynth、sfizz、Surge XT、pedalboard 与 SF2 音色库，因此没有走 SoundFont / VST3 后端，全部乐器由 Python DSP 合成；未使用 mido 编写 MIDI，而是直接在脚本内以小节 / 拍点数据编排。

## 六、构建与自检

```bash
python scripts/build.py        # 重新生成 dist/index.html（内嵌全部资源）
python scripts/test_sim.py normal 8   # 无头模拟：Normal 难度 8 局
python scripts/test_ui.py      # Auto 完整流程 + 截图（约 2 分钟）
python scripts/test_audio.py   # 音频 / 帧率检查
python scripts/test_dist.py    # 单文件分发版 file:// 测试
```

## 七、已知限制

- 终幕「完美敲钟」窗口约 0.86 秒，Auto 会自动命中；手动需在金色圆环收拢结束前按空格 / 点击画面。
- Auto 在 Normal 难度下经无头模拟稳定通关（17–20 回合、评级 S/SSS）；Hell 难度更高，Auto 通关率并非 100%，建议手动操作或使用护盾 / 敲钟应对。
- 本作不使用《崩坏：星穹铁道》的角色、美术或音乐素材；「命途」名称与部分演出语法作为致敬。
- 源码版依赖本地 HTTP 服务；单文件分发版无此依赖。