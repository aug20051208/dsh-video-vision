# DSH Video Vision · Automatic Frame Sampling

[中文](README.md) | English · [Changelog](CHANGELOG.md)

A modified edition of [Tests4gptplay/dsh-video-vision](https://github.com/Tests4gptplay/dsh-video-vision) 0.10.2, versioned `0.10.2-local.1`. It keeps the original online/local video analysis, subtitles, speech transcription, site methods, cache and browser-session features, and adds content-aware automatic frame sampling with a composer button.

## Why this fork

Fixed-interval sampling either returns too many frames or misses big moments such as a slide change or a sharp cut. This version first makes a quick low-resolution pass over the video and then decides what to sample: a preset interval for ordinary moments, plus extra frames around large visual changes. Long videos are returned in batches of at most 24 frames.

## What's new

### A Frame button beside Vision

- A **Frame · Standard** button sits immediately to the right of **识图 / Vision** in the chat composer. Its width is fixed, so switching presets never pushes neighboring controls around.
- Presets: **Overview / Standard / Detailed / Manual fixed count**. Standard is the default.
- Hover hints:
  - Overview: 1 frame every 45–60 seconds
  - Standard: 1 frame every 20–30 seconds
  - Detailed: 1 frame every 8–15 seconds
- The preset is saved in the plugin's own preference file (`~/.dsh/video-vision/frame-sampling.json`). Changes apply immediately without reloading DSH's global settings.
- The button and menu follow DSH's Chinese/English language setting.

### Content-aware automatic sampling

When the model calls `video_vision` `open` or `watch` without explicit `timestamps` or `frames`, the selected preset drives an automatic sampling plan:

- A low-resolution local FFmpeg/ffprobe scan estimates whether each section looks like slides, screen activity, talking-head footage, or animation/high-motion video. Mixed videos are evaluated per time window.
- The preset's base interval is combined with extra frames around large visual changes.
- At most 24 frames are returned per call. The result includes `sampling_plan` with the total frame count, frames returned, remaining frames and where to continue.
- If `remaining > 0`, call `watch` again without a time range to continue the same video.
- Scan results are cached in the video's cache directory, so later lookups don't rescan the whole file.
- Explicit `timestamps` or `frames` keep the original manual behavior.

### Choosing a preset

| Preset | Base interval for general footage | Base interval for screen activity | Extra frames for large changes | Best for |
| --- | --- | --- | --- | --- |
| Overview | 60 s | 45 s | 8 frames | A quick pass over a long video |
| Standard | 30 s | 20 s | 24 frames | Everyday use |
| Detailed | 15 s | 8 s | 24 frames | Tutorials, slides and detail-heavy videos |

Large-change frames are added for every content type; the preset only sets the base density and the extra-frame budget. The actual total varies with video length, content type and how much the picture changes — it is not fixed at 24.

### Manual fixed count

- Clicking **Manual fixed count** puts a number field directly to the right of that menu row — there is no Apply button.
- Enter an integer from `1` to `9999`; it saves on Enter or shortly after typing. In manual mode, if a tool call omits `frames`, the saved count is used.
- Values outside the range get an immediate message instead of silently reverting to an older value.
- Very large counts (thousands of frames) will be slow; choose a realistic number.

## Quick start

1. Open **DSH → Plugins → Add plugin → package name or address** and enter `github:aug20051208/dsh-video-vision`, then install and enable it.
2. FFmpeg and ffprobe are required. If they are not on PATH, set their paths in **Settings → Video Vision**.
3. A **Frame · Standard** button appears to the right of **Vision** beside the composer.
4. Send a local video path or a video link and ask the model to summarize the video with both visuals and audio. Long videos are returned in batches; when `sampling_plan.remaining > 0`, ask the model to continue.

Tested with DSH `0.3.0-rc.3` and `0.3.0-rc.4`. You can also clone this repository, run `pnpm install` in the plugin directory, then add its local folder as a plugin.

## FAQ

- **The Frame button is missing, or the plugin shows “not running”.** Make sure the plugin is enabled. For a local-folder install, if it reports that `@deepseek-ai/schemastery` cannot be found, run `pnpm install` in that directory and re-enable the plugin or restart DSH.
- **The first analysis takes a while.** The first pass makes a low-resolution scan of the video; long videos can take tens of seconds. Its result is cached, so later passes on the same video are much faster.
- **I only want one segment.** Ask for that range in chat, for example “look at 1:20 to 2:00”. Explicit `timestamps` or `frames` use the original manual sampling path.
- **The automatic classification is not ideal.** Try Detailed, or use Manual fixed count/explicit timestamps. Content classification is heuristic and may not fit every video.
- **How do I restore defaults?** Pick Standard in the Frame menu. The manual count is stored separately and is used only in Manual fixed count mode.
- **How do I update?** Reinstall the latest repository if you installed it by GitHub address; for a local-directory install, pull the latest code and re-enable the plugin.

## Notes

- The content type and “large change” detection are heuristic; some videos may be classified imperfectly. For exact control, use a manual fixed count or explicit timestamps.
- For the original plugin's settings, cache, site methods, viewing progress and browser-session documentation, see the [upstream repository](https://github.com/Tests4gptplay/dsh-video-vision).
- This repository is based on Tests4gptplay's open-source work. The original MIT license and copyright notice are preserved; the fork modifications are maintained by aug20051208.

## For developers

- `lib/frame-plan.js`: automatic sampling plan, heuristic content classification, large-change events and batch slicing.
- `client.js`: composer Frame button, preset menu, manual count input and reading/writing the plugin preference.
- `lib/settings.js`: plugin preference file `frame-sampling.json` and the `frame-preset` RPC.
- `index.js`: wires automatic planning and manual fixed counts into `video_vision` `open` / `watch`.

See [CHANGELOG.md](CHANGELOG.md) for a summary of changes. The original technical documents remain in [docs](docs), copyright the original author.

## License

[MIT](LICENSE) · Original copyright Tests4gptplay; fork modifications by aug20051208.
