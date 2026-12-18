# DSH Video Vision · Automatic Frame Sampling

[中文](README.md) | English

A modified edition of [Tests4gptplay/dsh-video-vision](https://github.com/Tests4gptplay/dsh-video-vision) 0.10.2, versioned `0.10.2-local.1`. It keeps the original online/local video analysis, subtitles, speech transcription, site methods, cache and browser-session features, and adds content-aware automatic frame sampling with a composer button.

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

- A low-resolution local FFmpeg/ffprobe scan estimates whether each part looks like slides, screen activity, talking-head footage, or animation/high-motion video.
- The preset's base interval is combined with extra frames around large visual changes.
- At most 24 frames are returned per call. The result includes `sampling_plan` with the total frame count, frames returned, remaining frames and where to continue.
- If `remaining > 0`, call `watch` again without a time range to continue the same video.
- Scan results are cached in the video's cache directory, so later lookups don't rescan the whole file.
- Explicit `timestamps` or `frames` keep the original manual behavior.

### Manual fixed count

- Clicking **Manual fixed count** puts a number field directly to the right of that menu row — there is no Apply button.
- Enter an integer from `1` to `9999`; it saves on Enter or shortly after typing. In manual mode, if a tool call omits `frames`, the saved count is used.
- Values outside the range get an immediate message instead of silently reverting to an older value.
- Very large counts (thousands of frames) will be slow; choose a realistic number.

## Installation

Tested with DSH `0.3.0-rc.3`. Open **DSH → Plugins → Add plugin → package name or address** and enter:

```text
github:aug20051208/dsh-video-vision
```

Alternatively, clone this repository and add its local folder as a plugin. After enabling it, a **Frame** button appears to the right of **Vision** beside the composer.

FFmpeg and ffprobe are required. If they are not on PATH, set their paths in **Settings → Video Vision**. Speech recognition and browser-session features use the original plugin's settings and DSH configuration.

## Notes

- The content type and “large change” detection are heuristic; some videos may be classified imperfectly. For exact control, use a manual fixed count or explicit timestamps.
- For the original plugin's settings, cache, site methods, viewing progress and browser-session documentation, see the [upstream repository](https://github.com/Tests4gptplay/dsh-video-vision).
- This repository is based on Tests4gptplay's open-source work. The original MIT license and copyright notice are preserved; the fork modifications are maintained by aug20051208.

## License

[MIT](LICENSE) · Original copyright Tests4gptplay; fork modifications by aug20051208.
