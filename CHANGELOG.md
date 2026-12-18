# Changelog

## 0.10.2-local.1 — 2026-12-18

- 输入框「识图」右侧新增「抽帧」档位按钮：概览 / 标准 / 细致 / 手动固定帧数，默认标准。
- 新增按画面内容自动抽帧：本地低分辨率预扫描、按内容取基础间隔、对大幅变化补帧；单次最多 24 帧，长视频按批继续。
- 手动固定帧数可在菜单项右侧直接输入，自动保存，范围 1–9999。
- 抽帧档位保存在插件自己的偏好文件中，切换不重载 DSH 全局设置；界面支持中英文。
- 适配 DSH 0.3.0-rc.4；本地目录安装需先在插件目录执行 `pnpm install`。

### English

- Added a **Frame** preset button to the right of Vision in the composer: Overview / Standard / Detailed / Manual fixed count (default Standard).
- Added content-aware automatic sampling with a low-resolution local prescan, base intervals, extra frames around large visual changes, a 24-frame batch limit and continuation metadata.
- Added inline manual fixed-count input (1–9999), saved automatically.
- Sampling preferences now live in a plugin-local file so switching doesn't reload DSH settings; UI copy is available in Chinese and English.
- Added DSH 0.3.0-rc.4 compatibility; local-folder installs need `pnpm install` in the plugin directory first.

## 0.10.2 — 2026-11-10

精确取帧与去重、零帧音频、多帧请求、完整音频区间及事件、DSH 原生图片附件适配、观看进度与缓存一致性。修复零帧视觉采样范围误报。

[完整更新与测试结果](https://github.com/Tests4gptplay/dsh-video-vision/blob/v0.10.2/docs/releases/v0.10.2.md)

[0.10.1 历史发行](https://github.com/Tests4gptplay/dsh-video-vision/releases/tag/v0.10.1)
