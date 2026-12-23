# 星愿圣诞树 · Starwish Christmas Tree

> 在线体验：https://moonstar-walker.github.io/Deep-Blue/starwish-tree/
>
> 单文件独立版：`星愿圣诞树.html`（约 647 KB，Three.js 已内联，双击即可在浏览器打开）

一棵在深蓝极光雪原上缓缓苏醒、逐层点亮的圣诞树。打开页面即自动进入约 **40.8 秒** 的七章「点亮全过程」，随后进入可互动的终章：拖拽旋转、滚轮缩放、点击星星或按钮许愿、开启程序化八音盒、重新点亮。

---

## 一、运行方式

环境要求：Node.js 18+（实测 Node v22），Chrome / Edge 等支持 WebGL2 的现代浏览器。

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（http://127.0.0.1:5190）
npm run dev

# 3. 构建单文件产物（dist/index.html，并导出 星愿圣诞树.html）
npm run build

# 4. 预览构建产物（http://127.0.0.1:4190）
npm run preview

# 5. 多时间点自动截图（无头 Chrome）
npm run shots

# 6. 自动化验收（26 项检查 + 自然全流程播放 + 移动端布局）
npm run verify
```

也可以直接双击打开根目录的 `星愿圣诞树.html`，无需任何服务器或联网。

---

## 二、操作与交互

| 操作 | 效果 |
| --- | --- |
| 鼠标拖拽 / 触屏单指拖动 | 旋转视角（自动分镜 + 用户偏移叠合） |
| 滚轮 / 触屏双指捏合 | 缩放（带阻尼与距离限制） |
| 点击顶部五角星 / 「点一颗星，许一个愿」 | 触发许愿烟花、冲击光环与屏幕闪光，并轮换祝福语 |
| 「音乐盒」 | 开启 / 关闭 WebAudio 程序化八音盒（Jingle Bells 旋律 + 和弦垫 + 卷积混响，默认关闭） |
| 「跳过等待」 | 直接进入终章并触发终章烟花 |
| 「重新点亮」 | 从第一章重新播放全过程 |

移动端（宽 < 900px 或竖屏）自动进入 `.compact` 布局：祝福区居中上方，时间轴贴底，粒子与针叶数量按比例精简。

---

## 三、七章时间轴

| 时间 | 章节 | 画面事件 |
| --- | --- | --- |
| 0.0s | 01 星火初临 A STAR IS BORN | 顶部五角星拖着金色星光尾迹自高空降下，雪岛符文微亮 |
| 4.1s | 02 光脉蜿蜒 RIBBON OF LIGHT | 五股金 / 白 / 粉 / 青螺旋光带自星尖蜿蜒点亮 |
| 11.4s | 03 松枝舒展 EVERGREEN BLOOM | 七层松枝粒子自下而上生长，树干随生长升起 |
| 19.6s | 04 繁星点灯 LIGHTS & ORNAMENTS | 三股螺旋灯串亮起，60 颗五色装饰球依次弹出并泛出光晕 |
| 27.2s | 05 雪原来信 GIFTS IN THE SNOW | 11 个不同包装 / 丝带 / 蝴蝶结的礼盒从雪地弹出，带发光星点 |
| 33.6s | 06 祝福降临 A WISH UPON THE STARS | 六发脚本烟花依次升空，祝福文字逐字揭示 |
| 40.8s | 07 星愿盛放 MAKE A WISH | 终章：金色大字「圣诞快乐」与轮换祝福语，许愿交互开放，持续随机烟花 |

---

## 四、场景与视觉构成

- **夜空**：`makeSkyTexture()` 使用 Canvas 2D 程序化绘制 1024×512 深靛蓝渐变 + 两层青绿 / 蓝 / 紫 / 洋红极光幕并烘焙为纹理，`skyMesh` 缓慢旋转漂移；1750 颗闪烁星点由自定义 Shader 绘制。
- **悬浮雪岛**：基于 `snowY(x,z)` 高度场生成的起伏雪地网格、冰晶簇、发光边环、地面星点与六芒符文法阵。
- **圣诞树**：约 1.0k 个柔和松枝团块 + 约 9.5k 根发光针叶（`bodyMat` / `needleMat` 顶点着色器按 `uGrow` 自下而上生长）；5 股 × 440 点光带（`ribbonMat`）；3 股螺旋灯串 + 光晕；6 组共 60 颗 `InstancedMesh` 金属光泽装饰球；顶部挤出成型金色五角星 + `starGlow` 程序化星芒。
- **礼物**：11 个独立包装盒（不同尺寸、颜色、丝带、蝴蝶结），弹出时带星点与地面软阴影贴片。
- **粒子**：1450 片雪花、380 粒尘埃、4200 容量对象池烟花（上升拖尾弹壳 + 球状 / 环状 / 垂柳状爆裂 + 终章持续烟花）、许愿星爆与冲击光环。
- **灯光**：半球光 + 冷色平行月光 + 顶部星灯 + 地面暖灯（圣诞树主色由粒子自发光与光晕承担）。
- **后期**：`EffectComposer`（`RenderPass` → `OutputPass`，ACES 色调映射 + 输出色彩空间统一），不使用高开销 Bloom / SSAO / 阴影贴图；辉光由自发光材质与加色 `Points` / `Sprite` 光晕实现。
- **UI**：极简现代国风像素风 —— 左上品牌、右上玻璃胶囊按钮（音乐盒 / 跳过等待 / 重新点亮）、终章左侧祝福区、左下章节编号 + 章节名 + 进度条 + 七节点、右下手势提示、加载幕。

---

## 五、性能与稳定性设计

- **帧率上限 60fps**：无头环境 rAF 不限帧，统一限帧避免 GPU 命令队列堆积。
- **渲染分辨率预算**：像素预算 1.05e6（1440×900 下 DPR 约 0.9），初始质量 1.0；`autoQuality` 在持续低于 30fps 时按 0.12 步进降至 0.64。
- **着色器预热**：启动时临时显示全部隐藏对象，调用 `renderer.compileAsync(scene, camera)` 预编译所有材质，避免播放中途首次编译造成卡顿。
- **轻量材质**：装饰球 / 礼物 / 冰晶使用 `MeshStandardMaterial` 而非 `MeshPhysicalMaterial`，减少 clearcoat 逐片元开销；仅保留 2 盏点光源 + 平行光 + 半球光。
- **点精灵限幅**：各粒子 Shader 对 `gl_PointSize` 设上限（松枝团 92、针叶 64、光带 72、灯串光晕 72、雪花 30、烟花 56），控制加色混合 overdraw。
- **对象池与实例化**：雪花、尘埃、烟花全部为预分配 `BufferGeometry` + 对象池，并带并发粒子上限与连续许愿降载；装饰球按 5 种材质分组 `InstancedMesh`，每帧仅更新矩阵；冲击感由星芒脉冲、屏幕闪光与烟花承担，不额外叠加全屏冲击环网格。
- **时间无关动画**：全部动画基于 `dt` 更新，`dt` 上限 0.05s，暂停 / 后台切换不跳变。
- **上下文兜底**：监听 `webglcontextlost`（`preventDefault`）与 `webglcontextrestored`（自动重载恢复）。
- **移动端适配**：`compact` 布局 + `Q = 0.64` 精简针叶 / 内芯 / 光带 / 灯串 / 星点 / 雪量。

---

## 六、实测结果

验收命令：`npm run verify`（Windows 11 / Node v22 / Chrome headless / NVIDIA GeForce RTX 4060 Laptop GPU，ANGLE D3D11）

> 验收分三段各自使用全新浏览器会话（交互检查 / 自然全流程播放 / 移动端布局），避免单页长时间压力累积导致的无头驱动波动。

- 自动化检查：**26 / 26 全部通过**，`errors = 0`，`warnings = 0`，无外部请求。
- 自然全流程播放：50.3 秒内 `T=0 → 47.17`，依次经过章节 0–6，终章祝福显示，峰值烟花粒子 254，最大卡顿 0ms，全程 `contextLost = false`。
- 帧率：终章实测渲染帧率 **51.4fps**（`quality = 1`，`dpr = 0.9`，60fps 上限）；自然播放阶段平滑帧率最低 48fps，无长卡顿。
- 多时间点截图（`npm run shots`）：7 张桌面截图全部成功，0 报错 / 0 警告 / 0 上下文丢失，恢复播放后实测 52.2fps。
- 关键对象计数（桌面）：`blobs 1008, needles 9504, ribbon 2200, garland 540, ornaments 60, gifts 11, snow 1450, stars 1750, fwMax 4200, dust 380`。

> 硬件提示：在双显卡笔记本上，若浏览器默认使用核显（如 AMD Radeon 610M），长时间高负载 WebGL 可能触发驱动 TDR 造成上下文丢失。建议在 Windows「设置 → 系统 → 屏幕 → 显示卡」中把浏览器设为「高性能」（本机已为 Chrome 设置 NVIDIA 高性能首选项）；页面同时内置上下文丢失自动重载恢复、限帧与自适应降质兜底。

---

## 七、项目结构

```
星愿圣诞树/
├─ 星愿圣诞树.html          # 独立单文件成品（双击可运行）
├─ index.html               # Vite 入口
├─ package.json
├─ vite.config.js           # base './'，vite-plugin-singlefile，端口 5190 / 4190
├─ src/
│  ├─ main.js               # 场景、粒子、时间轴、烟花池、音频、输入、UI、调试 API
│  └─ style.css             # 界面样式（玻璃胶囊、金色渐变标题、compact 布局）
├─ scripts/
│  ├─ export-standalone.mjs # dist/index.html → 星愿圣诞树.html
│  ├─ preview.mjs           # 多时间点无头截图 + 状态 / FPS / 日志
│  └─ verify.mjs            # 26 项自动验收（交互 / 自然播放 / 移动端三段独立会话）
├─ preview/
│  ├─ final/                # 最终 7 张预览截图
│  └─ verify-report.json    # 最近一次验收报告
├─ dist/index.html          # 构建产物
└─ README.md
```

---

## 八、调试接口

页面暴露 `window.__STARWISH__`（供自动化验收使用）：

- `getState()`：`ready / T / paused / chapter / wishShown / audioOn / contextLost / line / progress / fxActive / pulse / fps / qualityScale / dpr / compact / counts / rig / user`
- 方法：`skip() / replay() / setTime(t) / resume() / freeze() / wish() / toggleMusic() / setAutoQuality(bool) / setFpsCap(n) / setTrail(bool) / measureFps(ms) / projectStar() / isContextLost() / getPerf()`
- `window.__DBG__`：`scene / camera / renderer / moon / hemi / snowMat / foliageU / rig / points`

---

*圣诞快乐 · MERRY CHRISTMAS 2026*