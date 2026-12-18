import { spawn } from 'node:child_process';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export const FRAME_PRESET_IDS = ['overview', 'standard', 'detailed', 'manual'];
export const BATCH_FRAME_LIMIT = 24;

// The tooltip copy lives in the client. The numbers here are the defaults used
// when no explicit timestamps or frame count were requested.
export const FRAME_PRESETS = Object.freeze({
  overview: Object.freeze({ interval: 60, minFrames: 6, extraFrames: 8 }),
  standard: Object.freeze({ interval: 30, minFrames: 12, extraFrames: 24 }),
  detailed: Object.freeze({ interval: 15, minFrames: 24, extraFrames: 24 })
});

const SCAN_VERSION = 1;
const SCAN_W = 96;
const SCAN_H = 54;
const SCAN_FPS = 1;
const WINDOW_SECONDS = 30;

export function isFramePreset(value) {
  return value === 'overview' || value === 'standard' || value === 'detailed' || value === 'manual';
}

export function samplingPresetOf(args = {}, config = {}) {
  const value = args.frame_preset ?? config.framePreset ?? 'standard';
  if (!isFramePreset(value)) throw new Error('frame_preset must be overview, standard, detailed, or manual.');
  return value;
}

function quantile(sorted, ratio) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))];
}

function statsOf(values) {
  if (!values.length) return { mean: 0, median: 0, p90: 0, p99: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    median: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    p99: quantile(sorted, 0.99)
  };
}

function classifyValues(values) {
  const stats = statsOf(values);
  if (stats.mean >= 8 || stats.p90 >= 20) return 'motion';
  if (stats.p99 >= 18 && stats.p90 < 1.8) return 'slides';
  if (stats.mean >= 0.8 || stats.p90 >= 1) return 'screen';
  return 'talking';
}

function windowStats(scan, start, end) {
  const values = [];
  // scan.diffs[i] compares the frame at i seconds with the frame at i + 1.
  for (let i = Math.max(0, Math.ceil(start)); i < scan.diffs.length; i++) {
    const at = i + 1;
    if (at > end) break;
    values.push(scan.diffs[i]);
  }
  return values;
}

function buildWindowTypes(scan) {
  const windows = [];
  for (let start = 0; start < scan.duration; start += WINDOW_SECONDS) {
    const end = Math.min(scan.duration, start + WINDOW_SECONDS);
    windows.push({ start, end, type: classifyValues(windowStats(scan, start, end)) });
  }
  return windows;
}

function typeAtTime(windows, time) {
  for (const window of windows) if (time >= window.start && time < window.end) return window.type;
  return windows.at(-1)?.type ?? 'talking';
}

function intervalFor(preset, type) {
  // Only screen recordings are made deliberately denser within a preset.
  // Slides, talking heads and natural footage stay on the preset interval;
  // large-change points add extra frames below.
  if (type === 'screen') {
    if (preset === 'overview') return 45;
    if (preset === 'detailed') return 8;
    return 20;
  }
  return FRAME_PRESETS[preset].interval;
}

function addIfMissing(sorted, value, limit) {
  if (!Number.isFinite(value) || value < 0 || value > limit) return false;
  if (sorted.some(v => Math.abs(v - value) < 0.75)) return false;
  sorted.push(value);
  return true;
}

function normaliseTimes(times, duration) {
  const sorted = [...times].filter(t => Number.isFinite(t) && t >= 0 && t <= duration).sort((a, b) => a - b);
  const result = [];
  for (const time of sorted) {
    if (!result.length || time - result.at(-1) >= 0.75) result.push(time);
  }
  return result;
}

function buildPlanFromScan(scan, preset) {
  const config = FRAME_PRESETS[preset];
  const windows = buildWindowTypes(scan);
  const allActivity = scan.diffs;
  const overallType = classifyValues(allActivity);
  const nonQuietWindowTypes = new Set(windows.map(w => w.type).filter(t => t !== 'talking'));
  const videoType = nonQuietWindowTypes.size > 1 ? 'mixed' : overallType;

  // Baseline sampling follows the selected preset's interval. Screen activity
  // uses the shorter end of the interval range; everything else uses the
  // preset's base interval.
  let baseTimes = [];
  for (let t = 0; t <= scan.duration; t += intervalFor(preset, typeAtTime(windows, t))) {
    baseTimes.push(t);
  }
  if (baseTimes.at(-1) < scan.duration) baseTimes.push(scan.duration);
  if (baseTimes.length < config.minFrames) {
    baseTimes = Array.from({ length: config.minFrames }, (_, i) =>
      config.minFrames === 1 ? 0 : scan.duration * i / (config.minFrames - 1));
  }

  const times = normaliseTimes(baseTimes, scan.duration);
  const baseCount = times.length;

  // Peaks are candidate large-change events. The highest-scoring events get
  // the extra budget; events too close together are already represented by
  // the same visual change.
  const sortedActivity = [...allActivity].sort((a, b) => a - b);
  const threshold = Math.max(10, quantile(sortedActivity, 0.99) * 0.5);
  const peaks = [];
  for (let i = 1; i < allActivity.length - 1; i++) {
    const score = allActivity[i];
    if (score >= threshold && score >= allActivity[i - 1] && score >= allActivity[i + 1]) {
      peaks.push({ time: i + 1, score });
    }
  }
  peaks.sort((a, b) => b.score - a.score);

  let extraAdded = 0;
  let eventCount = 0;
  const beforeExtra = times.length;
  for (const peak of peaks) {
    if (extraAdded >= config.extraFrames) break;
    const candidates = [peak.time - 1, peak.time];
    let addedHere = 0;
    for (const candidate of candidates) {
      if (extraAdded >= config.extraFrames) break;
      if (addIfMissing(times, candidate, scan.duration)) {
        extraAdded++;
        addedHere++;
      }
    }
    if (addedHere) eventCount++;
  }

  const finalTimes = normaliseTimes(times, scan.duration);

  return {
    version: SCAN_VERSION,
    preset,
    video_type: videoType,
    window_types: windows.map(w => ({ start: w.start, end: w.end, type: w.type })),
    interval_seconds: config.interval,
    batch_limit: BATCH_FRAME_LIMIT,
    total_frames: finalTimes.length,
    base_frames: Math.min(baseCount, finalTimes.length),
    extra_frames: Math.max(0, finalTimes.length - Math.min(baseCount, finalTimes.length)),
    change_events: eventCount,
    times: finalTimes
  };
}

async function scanFileIdentity(engine, asset) {
  const media = await stat(asset.mediaPath);
  return {
    version: SCAN_VERSION,
    mediaPath: asset.mediaPath,
    mediaSize: media.size,
    mediaMtimeMs: media.mtimeMs,
    duration: asset.duration,
    width: SCAN_W,
    height: SCAN_H,
    fps: SCAN_FPS
  };
}

async function scanWithFfmpeg(engine, asset, signal) {
  const frames = Math.max(1, Math.ceil(asset.duration * SCAN_FPS));
  const frameBytes = SCAN_W * SCAN_H;
  const ffmpeg = engine.config.ffmpegPath;
  return await new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-i', asset.mediaPath,
      '-vf', `fps=${SCAN_FPS},scale=${SCAN_W}:${SCAN_H},format=gray`,
      '-an', '-sn', '-f', 'rawvideo', 'pipe:1'
    ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buffer = Buffer.alloc(0);
    let previous = null;
    let sampleCount = 0;
    let diffs = [];
    let stderr = '';
    let failure;
    let ending = false;

    const finish = (fn) => {
      if (ending) return;
      ending = true;
      signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const onAbort = () => {
      failure = signal?.reason ?? new Error('Frame scan aborted.');
      try { child.kill('SIGKILL'); } catch {}
    };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    child.stdout.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= frameBytes) {
        const frame = buffer.subarray(0, frameBytes);
        buffer = buffer.subarray(frameBytes);
        if (previous) {
          let sum = 0;
          for (let i = 0; i < frameBytes; i++) sum += Math.abs(frame[i] - previous[i]);
          diffs.push(sum / frameBytes);
        }
        previous = frame;
        sampleCount++;
      }
    });
    child.stderr.on('data', chunk => { if (stderr.length < 4096) stderr += chunk.toString(); });
    child.once('error', error => finish(() => reject(error)));
    child.once('close', code => {
      finish(() => {
        if (failure) reject(failure);
        else if (code !== 0) reject(new Error(`Frame scan failed with ffmpeg exit ${code}: ${stderr.trim().slice(-1500)}`));
        else if (sampleCount < 2) reject(new Error('Frame scan produced fewer than two samples.'));
        else resolve({ sampleCount, diffs });
      });
    });
  });
}

async function loadScan(engine, asset, signal) {
  const folder = engine.folder(asset.id);
  const cachePath = join(folder, 'frame-plan-scan.json');
  const identity = await scanFileIdentity(engine, asset);
  try {
    const cached = JSON.parse(await readFile(cachePath, 'utf8'));
    if (cached?.version === SCAN_VERSION &&
        cached.mediaPath === identity.mediaPath &&
        cached.mediaSize === identity.mediaSize &&
        cached.mediaMtimeMs === identity.mediaMtimeMs &&
        Math.abs((cached.duration ?? 0) - identity.duration) < 0.05 &&
        Array.isArray(cached.diffs)) {
      return cached;
    }
  } catch {}
  const scanned = await scanWithFfmpeg(engine, asset, signal);
  const result = { ...identity, sampleCount: scanned.sampleCount, diffs: scanned.diffs };
  await writeFile(cachePath, JSON.stringify(result), 'utf8').catch(() => {});
  return result;
}

export async function buildSamplingPlan(engine, asset, { preset = 'standard', signal } = {}) {
  if (preset === 'manual') throw new Error('Manual frame sampling does not use an automatic plan.');
  if (!FRAME_PRESETS[preset]) throw new Error('Unknown frame sampling preset: ' + preset);
  const scan = await loadScan(engine, asset, signal);
  return buildPlanFromScan(scan, preset);
}

export function slicePlan(plan, { start, end, after, limit = BATCH_FRAME_LIMIT } = {}) {
  const low = start ?? 0;
  const high = end ?? Infinity;
  const cursor = after ?? -Infinity;
  const times = plan.times.filter(t => t >= low - 1e-6 && t <= high + 1e-6 && t > cursor + 1e-6)
    .slice(0, limit);
  const remaining = plan.times.filter(t => t <= high + 1e-6 && t > (times.length ? times.at(-1) : cursor) + 1e-6).length;
  return { times, remaining };
}

export function planSummary(plan, selected, remaining) {
  return {
    mode: 'auto',
    preset: plan.preset,
    video_type: plan.video_type,
    total_frames: plan.total_frames,
    batch_limit: plan.batch_limit,
    returned: selected,
    remaining,
    next_start_seconds: null
  };
}
