# Deep Blue

个人互动创意作品统一发布库。每个作品在仓库中拥有独立子目录、独立可运行入口与完整工程源码，统一通过 GitHub Pages 在线运行。

**在线主页：** https://moonstar-walker.github.io/Deep-Blue/

## 在线作品

| 作品 | 简介 | 在线运行 | 源码目录 |
| --- | --- | --- | --- |
| **云岚飞瀑** · Cloudveil Falls | Three.js 体素自然景观：雪峰、双叠瀑布、穿云流动，晨曦 / 暮色 / 月汐三套光影 | https://moonstar-walker.github.io/Deep-Blue/yunlan-feipu/ | [`yunlan-feipu/source/`](yunlan-feipu/source/) |
| **桃源里** · Taoyuanli | 《桃花源记》主题 HD-2D 微缩盒景：Canvas 程序化像素贴图、SSAO、移轴景深、选择性 Bloom、昼夜与漫步 | https://moonstar-walker.github.io/Deep-Blue/taoyuanli/ | [`taoyuanli/source/`](taoyuanli/source/) |
| **世外桃源** · The Peach Blossom Spring | 《桃花源记》主题 HD-2D 微缩盒景：Canvas 程序化像素贴图、朝向相机的公告板、花瓣与流萤粒子、SSAO、移轴景深、局部 Bloom、昼昏夜光影与漫步 | https://moonstar-walker.github.io/Deep-Blue/taohuayuan/ | [`taohuayuan/source/`](taohuayuan/source/) |
| **SoloOps AI 动态路演** · SoloOps AI Pitch Deck | 14 页 16:9 动态路演：缺角圆环旋转切换四位 AI 员工、墨色从中心晕开的水墨转场、自动播放与讲稿 | https://moonstar-walker.github.io/Deep-Blue/soloops-ai/ | [`soloops-ai/`](soloops-ai/) |
| **异变纪元：星穹钟楼** · Clockwork & Starlight | 《异变纪元》完整版：6 格开场过场 CG、大厅主界面（副本 / 编队 / 养成 / 天命广告系统 / 我的）、教学楼与图书馆前两章 6 关回合副本，以及作为最后一关的终章最终 Boss 战（行动条、战技点、终结技三段 cut-in、破防击破、三幕＋终幕 Last Spell、三层无缝动态 BGM、Auto 演示与单文件离线分发） | https://moonstar-walker.github.io/Deep-Blue/xingqiong-zhonglou/ | [`xingqiong-zhonglou/source/`](xingqiong-zhonglou/source/) |

## 仓库结构

```text
Deep-Blue/
├─ index.html                 # Deep Blue 作品主页
├─ assets/                    # 主页使用的预览图（压缩 JPG）
├─ yunlan-feipu/
│  ├─ index.html              # 云岚飞瀑 · 可直接运行的独立单文件
│  ├─ README.md               # 作品说明与在线地址
│  └─ source/                 # 完整 Vite + Three.js 工程源码、构建与验收脚本
└─ taoyuanli/
   ├─ index.html              # 桃源里 · 可直接运行的独立单文件
   ├─ README.md               # 作品说明与在线地址
   └─ source/                 # 完整 Vite + Three.js 工程源码、构建与验收脚本
├─ taohuayuan/
│  ├─ index.html              # 世外桃源 · 可直接运行的独立单文件
│  ├─ README.md               # 作品说明与在线地址
│  └─ source/                 # 完整 Vite + Three.js 工程源码、构建与验收脚本
└─ soloops-ai/
   ├─ index.html              # SoloOps AI 动态路演 · 14 页 16:9 独立单文件
   ├─ assets/                 # 路演内用到的图片与二维码素材
   └─ README.md               # 作品说明与在线地址
└─ xingqiong-zhonglou/
   ├─ index.html              # 异变纪元：星穹钟楼 · 资源全内嵌的单文件分发版
   ├─ README.md               # 作品说明、玩法、模块结构与音频管线
   └─ source/                 # 原生 HTML/CSS/JS 多模块工程源码、素材与音频生成/构建/自检脚本
```

## 发布约定

- 所有新作品统一发布到本仓库，作品入口为 `https://moonstar-walker.github.io/Deep-Blue/<slug>/`。
- 每个作品目录包含可直接运行的 `index.html`，源码置于 `source/`（不提交 `node_modules` 与 `dist`）。
- 新增作品后同步更新根目录 `index.html` 的作品卡片与本 README 的在线作品表。

## 本地预览

```powershell
git clone https://github.com/Moonstar-walker/Deep-Blue.git
cd Deep-Blue
python -m http.server 8080
# 打开 http://localhost:8080/
```

各作品源码的安装、运行、构建与验收命令见对应 `source/README.md`。