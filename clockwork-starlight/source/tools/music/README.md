# 星辰与钟表 — 终战 BGM 本地零 DAW 渲染管线

三层可无缝叠加的 32 小节 D 小调 172 BPM 终战主题（约 44.651 秒，44.1 kHz 立体声），全部由本目录 Python 管线离线渲染，不依赖任何 DAW。

## 产物

- `assets/bgm/base.ogg` — 第 1 层：始终播放（钢琴托卡塔、弦乐、羽管键琴、竖琴、钢片琴、合成贝斯、轻鼓组）
- `assets/bgm/phase2.ogg` — 第 2 层：阶段二 / 终幕起叠加（合唱、SuperSaw 主奏、长笛、定音鼓、铜管、合成琶音、四踩底鼓）
- `assets/bgm/lastspell.ogg` — 第 3 层：Last Spell 叠加（高八度主奏、管风琴、钟琴、弦乐固定音型、高音合唱、钢琴震音、太鼓/Impact/Riser）
- `assets/bgm/meta.json` — 循环长度（样本数 / 秒）、BPM、层说明
- `tools/music/build/final/*.wav` — 混音母带 WAV（16-bit PCM，无接缝，样本数 1,969,116）

## 模块

| 文件 | 职责 |
| --- | --- |
| `config.py` | 路径、采样率、BPM、循环长度；自动发现 FluidSynth / Surge XT / sfizz / FFmpeg 与音色库 |
| `backends.py` | 统一渲染后端：FluidSynth（SF2 离线干声）、Surge XT（pedalboard 加载 VST3，按参数编程音色）、sfizz（CLI 渲染 SFZ）、MIDI 写出与 WAV 读取 |
| `patches.py` | 以编程方式构造的 Surge XT 合成器音色：`bass`、`lead_supersaw`、`lead_bright`、`arp_soft`、`arp_bright` |
| `compose.py` | 32 小节总谱：和弦进行、钢琴左右手、弦乐、羽管键琴、竖琴、钢片琴、合唱、主旋律（32 小节 Hook）、长笛、定音鼓、铜管、管风琴、钟琴、震音等 |
| `synth_dsp.py` | numpy/scipy 纯 DSP 合成：软/硬 Kick、军鼓、拍手、闭/开镲、沙锤、通鼓、太鼓、Crash、Impact、Sub-drop、Riser、Downlifter，并输出底鼓触发时间表供侧链使用 |
| `render.py` | 逐声部渲染到 `build/wav/*.wav`（带缓存，`--force` 强制重渲，`--only a,b` 只渲指定声部） |
| `mix_master.py` | 分轨高低切 EQ → Active RMS 配平 → 声像 → 底鼓触发侧链抽吸（基鼓/二阶段鼓/终幕鼓分别驱动对应层）→ 统一混响发送总线（Pedalboard Reverb）→ 尾音折返循环（wrap-add）→ 共享线性母带 EQ（高频搁架 +3.5 dB @6.5k、320 Hz 轻削）→ 统一增益限幅 → WAV/OGG 导出 |
| `make_bgm.py` | 一键入口：`all` / `render` / `mix` / `verify` |
| `verify_bgm.py` | 自动校验：WAV 样本数 == 循环样本数、OGG 时长、44.1 kHz 立体声、无削波、接缝跳变、三层叠加响度提升 > 1.5 / 1.0 dB、无静音轨 |
| `inspect_sf2.py` | 列出 SF2/SF3 内的预设（bank / program / 名称） |
| `selftest_sfizz.py` | 生成迷你 SFZ 音色并自测 sfizz 后端 |

## 依赖与音色库

Python 包：`mido`、`numpy`、`scipy`、`soundfile`、`pedalboard`。
外部工具：FluidSynth 2.6.4、Surge XT 1.4.1（VST3 单文件副本 `tools/cache/SurgeXT.vst3`，由 `config.py` 从 `tools/bin/surge/.../x86_64-win/Surge XT.vst3` 自动复制为纯 ASCII 路径）、sfizz 1.2.3、FFmpeg。

音色库（默认读取 `../soundbanks/sf2/`，可用环境变量 `CS_SF2_DIR` 覆盖）：

- `Nice-Steinway-v3.8.sf2`（钢琴）
- `Nice-Strings-PlusOrchestra-v1.6.sf2`（Full Strings / Slow Strings / Fast Strings / 羽管键琴 / 竖琴 / 铜管）
- `KBH-Real-Choir-V2.5.sf2`（合唱）
- `Expressive Flute SSO-v1.2.sf2`（长笛）
- `Timpani v2.0.sf2`（定音鼓）
- `GeneralUser_GS_v1_471.sf2`（钢片琴、钟琴、管风琴）

可选：把 `.sfz` 乐器放到 `../soundbanks/sfz/`，并在 `compose.py` 中添加 `{'kind': 'sfz', 'sf2': '<sfz 文件名不含扩展名>', ...}` 声部，`render.py` 会通过 `SfizzBackend` 渲染。

## 运行

```powershell
cd "C:\Users\moon-\Documents\字节跳动\星辰与钟表\tools\music"
pip install mido numpy scipy soundfile pedalboard
python inspect_sf2.py ..\..\..\soundbanks\sf2\Nice-Steinway-v3.8.sf2   # 可选：查看预设
python make_bgm.py all                                                  # 全流程
python verify_bgm.py -v                                                 # 仅校验
```

说明：Surge XT 首次加载（含扫描缓存）约 80–90 秒，之后同一进程内每个声部渲染约 1 秒；FluidSynth 每个声部约 1 秒。整个 `all` 流程约 2 分钟（缓存命中时约 15 秒）。

## 实测结果（2026-12-28，本机 Windows）

- 22 个乐器声部 + 3 套 DSP 鼓组全部渲染成功，`choir_high` 因原 SF2 高音区上限为 85（C#6）已下调一个八度后重新渲染（峰值 0.227）。
- 循环长度 1,969,116 样本（44.6512 s）；三个 OGG 解码后均为 1,969,116 样本、44.1 kHz 立体声，峰值 0.51–0.54。
- 三层叠加后的分层响度：base −21.25 dB → +phase2 −17.87 dB（+3.38 dB）→ +lastspell −15.51 dB（再 +2.36 dB）；叠加峰值 0.933，无削波。
- 全层频谱占比：sub −18.9 / bass −7.0 / low-mid −6.5 / mid −5.3 / high-mid −6.8 / air −12.9 dB（相对总能量）。
- sfizz 后端自测通过（迷你 SFZ + MIDI → 峰值 0.720）。因未下载 SFZ 音色库，正式曲目未使用 sfizz 声部。
- 未能进行的验证：本环境无音频输出设备，未做人工听感试听；音乐质量结论仅基于编排设计、响度/频谱/接缝与分层数据的客观校验。