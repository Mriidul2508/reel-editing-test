// Edits video on the phone itself. Nothing here sends a clip anywhere.
import {ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeVideo} from './vendor/mediabunny-1.66.8.min.mjs';
import {SAMPLE_FPS, mark, pickSegments} from './pick.js';

export const W = 1080, H = 1920, FPS = 30, BITRATE = 12e6;
const SW = 180, SH = 320, TEXT_SECONDS = 4;
export const STYLES = {
  mirror: {segment: 1.6, zoom: 0, y: 0.13, color: '#ffffff', script: 'Great Vibes', bold: 'Abril Fatface'},
  bed: {segment: 2, zoom: 0.06, y: 0.4, color: '#ffe9a8', script: 'Yellowtail', bold: 'Bebas Neue'},
};

export async function supported() {
  if (!('VideoEncoder' in window && 'VideoDecoder' in window)) return 'This browser cannot edit video. Update iOS and open the page in Safari.';
  if (!await canEncodeVideo('avc', {width: W, height: H, bitrate: BITRATE, frameRate: FPS})) return 'This phone cannot make a 1080p video in the browser.';
  return '';
}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});

async function open(file, index) {
  const input = new Input({source: new BlobSource(file), formats: ALL_FORMATS});
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('has no video in it');
    if (!await track.canDecode()) throw new Error('uses a video type this phone cannot read');
    const first = Math.max(0, await track.getFirstTimestamp()), duration = await track.computeDuration() - first;
    if (duration < 0.5) throw new Error('is too short');
    return {index, input, track, first, duration, hdr: await track.hasHighDynamicRange()};
  } catch (e) { input.dispose(); throw new Error(`${file.name} ${e.message}`); }
}

async function watch(clip) {
  const small = canvas(SW, SH), ctx = small.getContext('2d', {willReadFrequently: true}), marks = [];
  const sink = new CanvasSink(clip.track, {width: SW, height: SH, fit: 'cover', poolSize: 2});
  const times = Array.from({length: Math.max(1, Math.floor(clip.duration * SAMPLE_FPS))}, (_, i) => clip.first + i / SAMPLE_FPS);
  let before = null;
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (!frame) { marks.push(marks.at(-1) ?? [0, 0, 0]); continue; }
    ctx.drawImage(frame.canvas, 0, 0);
    const px = ctx.getImageData(0, 0, SW, SH).data, grey = new Uint8Array(SW * SH);
    for (let i = 0; i < grey.length; i++) grey[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114;
    marks.push(mark(grey, before, SW, SH)); before = grey;
  }
  return marks;
}

async function textLayer(text, style) {
  const layer = canvas(W, H), ctx = layer.getContext('2d');
  await Promise.all([style.script, style.bold, 'Poppins'].map(f => document.fonts.load(`80px "${f}"`)));
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  let y = H * style.y;
  for (const [raw, face, start, color] of [[text.top, style.script, 104, style.color], [text.main, style.bold, 92, style.color], [text.small, 'Poppins', 46, '#ffffff']]) {
    const line = (raw || '').trim().replace(/\s+/g, ' ');
    if (!line) continue;
    let size = start, rows;
    for (; ; size = Math.floor(size * 0.92)) {              // wrap to two rows, then shrink until it fits
      ctx.font = `${size}px "${face}", sans-serif`; rows = [''];
      for (const word of line.split(' ')) {
        const trial = `${rows.at(-1)} ${word}`.trim();
        if (rows.at(-1) && ctx.measureText(trial).width > W * 0.86) rows.push(word); else rows[rows.length - 1] = trial;
      }
      if (size <= 12 || (rows.length <= 2 && rows.every(r => ctx.measureText(r).width <= W * 0.86))) break;
    }
    for (const row of rows) {
      ctx.lineWidth = Math.max(4, size / 13); ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(row, W / 2, y + size);
      ctx.fillStyle = color; ctx.fillText(row, W / 2, y + size);
      y += size * 1.18;
    }
    y += 10;
  }
  return layer;
}

/** Returns {blob, seconds, parts, hdr, watchMs, makeMs}. progress(fraction, message); signal stops the work. */
export async function makeVideo(files, {style: name, text, length}, progress, signal) {
  const style = STYLES[name], clips = [], started = performance.now();
  let output = null;
  try {
    for (const [i, file] of files.entries()) {
      progress(i / files.length * 0.35, `Watching clip ${i + 1} of ${files.length}`);
      const clip = await open(file, i); clips.push(clip);
      clip.marks = await watch(clip);
      signal.throwIfAborted();
    }
    const segments = pickSegments(clips, length, style.segment), watched = performance.now();
    const layer = await textLayer(text, style), frame = canvas(W, H), ctx = frame.getContext('2d', {alpha: false});
    const target = new BufferTarget(), source = new CanvasSource(frame, {codec: 'avc', bitrate: BITRATE, keyFrameInterval: 2});
    output = new Output({format: new Mp4OutputFormat({fastStart: 'in-memory'}), target});
    output.addVideoTrack(source, {frameRate: FPS});
    await output.start();
    const counts = segments.map(s => Math.max(1, Math.round(s.length * FPS))), all = counts.reduce((a, b) => a + b, 0);
    const textEnd = Math.min(TEXT_SECONDS, all / FPS);
    let done = 0;
    for (const [n, seg] of segments.entries()) {
      const clip = clips[seg.index], sink = new CanvasSink(clip.track, {width: W, height: H, fit: 'cover', poolSize: 2});
      const times = Array.from({length: counts[n]}, (_, i) => clip.first + seg.start + i / FPS);
      let i = 0;
      for await (const got of sink.canvasesAtTimestamps(times)) {
        signal.throwIfAborted();
        if (got) {
          const grow = 1 + style.zoom * i / counts[n];
          ctx.globalAlpha = 1; ctx.drawImage(got.canvas, W * (1 - grow) / 2, H * (1 - grow) / 2, W * grow, H * grow);
        } else if (!done) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
        const t = done / FPS;
        // With no new picture the last one stays, and it already carries its text.
        if (t < textEnd && got) { ctx.globalAlpha = Math.max(0, Math.min(1, t / 0.3, (textEnd - t) / 0.3)); ctx.drawImage(layer, 0, 0); }
        await source.add(t, 1 / FPS);
        i++; done++;
        if (done % 10 === 0) progress(0.35 + done / all * 0.63, `Making part ${n + 1} of ${segments.length}`);
      }
    }
    progress(0.99, 'Finishing');
    await output.finalize();
    return {blob: new Blob([target.buffer], {type: 'video/mp4'}), seconds: all / FPS, parts: segments.length, hdr: clips.some(c => c.hdr),
      watchMs: watched - started, makeMs: performance.now() - watched};
  } catch (e) {
    if (output && output.state !== 'finalized') await output.cancel().catch(() => {});
    throw e;
  } finally { clips.forEach(c => c.input.dispose()); }
}
