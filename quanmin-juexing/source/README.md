# 全民觉醒：只有我的系统要看广告 · 工程源码

本目录是本作品的工程源码，与上一级目录的 `index.html` 内容保持一致。

- 运行方式：直接双击 `index.html`，或使用任意静态文件服务器打开。
- 技术栈：原生 HTML + CSS + JavaScript；无 npm、无构建步骤、无外部资源请求。
- 演示广告时长：修改 `index.html` 顶部的 `AD_SECONDS`（默认 5 秒）。
- 接入真实激励视频：在 `startAd(kind, onDone, options)` 中替换演示倒计时逻辑，只在平台 SDK 回调 `res.isEnded === true` 时调用 `onDone()`。
- 调试接口：`window.__qmjx.getState()`、`window.__qmjx.getBattle()`、`window.__qmjx.reset()`。

完整玩法、广告触点、商业化测算与测试记录见上一级 [`README.md`](../README.md)。