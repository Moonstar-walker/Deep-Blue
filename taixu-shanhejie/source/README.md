# 源码说明 · 太虚衍法录 · 山河劫

本目录的 `index.html` 即为完整单文件工程源码（与上层 `../index.html` 完全相同）。

## 文件内部分段结构

HTML 内部按 `<style>`、DOM 界面层与一个 `<script type="module">` 组织，模块脚本内按注释横幅分为以下逻辑段（自上而下）：

1. **常量 / 噪声 / 程序化 Canvas 图集**：`GLSL_NOISE`（hash、value noise、fbm）、建筑彩画/瓦当/窗棂贴图、鎏金巨剑铭文贴图、太极图与篆书符文图集、几何合批工具 `GeoBatch`。
2. **渲染器、灯光与后处理材质**：Three.js CDN 动态 `import`（jsDelivr 主源 + cdnjs 备源）、HalfFloat RT 链、天空/冷月/月晕材质、`volMat` 体积 Ray Marching 集成（山腰云海、贴岸薄岚、高空劫云、火焰龙卷、黑洞吸积盘、体积星云）、引力透镜 `lensMat`、God Rays `godMat`、Bloom 降采样/上采样与 ACES 合成 `finalMat`。
3. **仙侠世界**：主地形高度场 `baseHeight` / `sampleCurHeight`、地形形变与纹理 `heightTex`、反射水面与熔岩/焦土 shader、瀑布与瀑布水帘、中式宫殿 / 多重檐宝塔 / 牌坊 / 亭 / 跨江长桥模块化构建与琉璃化材质、远山剪影。
4. **御剑白衣修士**：修士骨骼层级、衣袂与发带飘动 shader、飞剑青光与瞄准法阵 `reticle`。
5. **物理破坏与时间回溯**：`deformers` 形变场（crater / rift / palm）、模块运动轨迹 `mod.tracks` 与轨道求值 `updateModulesState`、实例化碎片池 `debrisPools`、体积感烟团池 `smokePool` 与火星池 `sparkPoints`、水面波纹与冲击折射 `shockEvents`、林木倒伏与巨石崩落。
6. **神通三维模板**：天门 `buildHeavenGate`、分形闪电 `buildLightning`、青龙 `buildDragon` 与 `updateDragonRig`、巨剑与 36 飞剑 `createSwordArmament` / `evalSmallSwordPose`、多层红莲 `createRedLotus`、铜鎏金巨掌 `createDivinePalm`、空间裂隙 `buildSpaceRift`。
7. **五大神通 `prepare*` 与 `updateSpells` / `updateModulesState` / `applyEnvMood`**：每门神通一次性生成确定性随机种子轨道（`mulberry32` 种子可复现），逐帧纯时间解析所有巨物、地形、光照、大气与音效触发点。
8. **Web Audio 合成器 `audio`**：噪声缓冲池、滤波器包络与振荡器叠加合成雷、剑、火、龙、掌、黑洞与倒流音效。
9. **交互、镜头、倒流、主循环与初始化**：键盘/鼠标/触控绑定、`startRewind` / `finishRewind`（精确回滚并清理复原时刻之后的所有事件、轨道、形变与碎片槽）、`computeDirectorCamera` 导演机位、品质档位切换与异步分阶段场景构建。

## 二次开发

- 直接用任意文本编辑器修改本 `index.html` 后保存，刷新浏览器即可生效（需联网访问 Three.js CDN）。
- 若修改 `p*` 分段拼装逻辑：本作品最终发布采用单文件拼装，核心内容全部内联，无需任何打包器。
- 调试参数：URL 加 `?autostart=1&auto=0` 可跳过片头 veil 直接入场并关闭自动演法（便于定点手动测试神通）。
