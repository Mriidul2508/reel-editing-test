// Edits video on the phone itself. Nothing here sends a clip anywhere.
import {ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeVideo} from './vendor/mediabunny-1.66.8.min.mjs';
import {drawLettering, isDark, lettering} from './looks.js?v=b03f7f91';
import {SAMPLE_FPS, mark, pickSegments} from './pick.js?v=b03f7f91';

export const W = 1080, H = 1920, FPS = 30, BITRATE = 12e6;
const SW = 180, SH = 320, TEXT_SECONDS = 4;
export const STYLES = {
  mirror: {segment: 1.6, zoom: 0, y: 0.08},
  bed: {segment: 2, zoom: 0.06, y: 0.12},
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

/** One full-size picture from the start of a clip, for the preview. */
export async function firstPicture(file) {
  const clip = await open(file, 0);
  try { return (await new CanvasSink(clip.track, {width: W, height: H, fit: 'cover'}).getCanvas(clip.first + Math.min(0.5, clip.duration / 2)))?.canvas; }
  finally { clip.input.dispose(); }
}

/** Lettering in the colours that suit the picture behind it. */
export async function artFor(picture, {style, look, palette, text, stickers, colours}) {
  const top = H * STYLES[style].y;
  return {top, art: await lettering(W, look, palette, text, stickers, isDark(picture, top, 480), colours)};
}

async function coverFrom(frame, options) {
  const c = canvas(W, H), x = c.getContext('2d'); x.drawImage(frame, 0, 0);
  const {art, top} = await artFor(frame, options); drawLettering(x, art, top, 9, 99);
  return (await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9))).arrayBuffer();
}

/** Returns {blob, seconds, parts, covers, hdr, watchMs, makeMs}. progress(fraction, message); signal stops the work. */
export async function makeVideo(files, options, progress, signal) {
  const {length} = options, style = STYLES[options.style], clips = [], started = performance.now();
  let output = null;
  try {
    for (const [i, file] of files.entries()) {
      progress(i / files.length * 0.35, `Watching clip ${i + 1} of ${files.length}`);
      const clip = await open(file, i); clips.push(clip);
      clip.marks = await watch(clip);
      signal.throwIfAborted();
    }
    const segments = pickSegments(clips, length, style.segment), watched = performance.now();
    const frame = canvas(W, H), ctx = frame.getContext('2d', {alpha: false});
    const target = new BufferTarget(), source = new CanvasSource(frame, {codec: 'avc', bitrate: BITRATE, keyFrameInterval: 2});
    output = new Output({format: new Mp4OutputFormat({fastStart: 'in-memory'}), target});
    output.addVideoTrack(source, {frameRate: FPS});
    await output.start();
    const counts = segments.map(s => Math.max(1, Math.round(s.length * FPS))), all = counts.reduce((a, b) => a + b, 0);
    const textEnd = Math.min(TEXT_SECONDS, all / FPS);
    let done = 0, words = null;
    // The six strongest moments become cover pictures, taken from the middle of each part.
    const best = new Set([...segments].sort((a, b) => b.score - a.score).slice(0, 6)), covers = [];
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
        if (got && i === counts[n] >> 1 && best.has(seg)) covers.push({score: seg.score, data: await coverFrom(frame, options)});
        // With no new picture the last one stays, and it already carries its text.
        if (t < textEnd && got) { words ??= await artFor(frame, options); drawLettering(ctx, words.art, words.top, t, textEnd); }
        await source.add(t, 1 / FPS);
        i++; done++;
        if (done % 10 === 0) progress(0.35 + done / all * 0.63, `Making part ${n + 1} of ${segments.length}`);
      }
    }
    if (!covers.length) covers.push({score: 0, data: await coverFrom(frame, options)});
    progress(0.99, 'Finishing');
    await output.finalize();
    return {blob: new Blob([target.buffer], {type: 'video/mp4'}), seconds: all / FPS, parts: segments.length, covers: covers.sort((a, b) => b.score - a.score).map(c => c.data), hdr: clips.some(c => c.hdr),
      watchMs: watched - started, makeMs: performance.now() - watched};
  } catch (e) {
    if (output && output.state !== 'finalized') await output.cancel().catch(() => {});
    throw e;
  } finally { clips.forEach(c => c.input.dispose()); }
}
