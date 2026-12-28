// Chooses the best moments. Same rules as pick_segments in app/editor.py.
export const SAMPLE_FPS = 5;

/** clips: [{index, duration, marks: [[sharpness, exposure, steadiness], ...]}], each mark 0 to 1. */
export function pickSegments(clips, target, baseLength) {
  let best = [];
  const total = list => list.reduce((n, s) => n + s.length, 0);
  for (const stretch of [1, 1.5, 2, 3, 4]) {
    const found = pick(clips, target, baseLength * stretch);
    if (total(found) > total(best) + 0.05) best = found;
    if (total(best) >= target - 0.3) break;
  }
  return best;
}

function pick(clips, target, base) {
  const count = Math.max(1, Math.round(target / base));
  const length = clips.length <= count ? base : Math.max(0.8, target / clips.length);
  const options = clips.map(({index, duration, marks}) => {
    const seg = Math.min(length, duration);
    const trim = duration > seg + 0.8 ? 0.3 : 0;            // phones shake when recording starts and stops
    const found = [];
    for (let i = 0; ; i++) {
      const start = trim + i / 10;
      if (start + seg > duration - trim + 1e-6) break;
      const first = Math.floor(start * SAMPLE_FPS), win = marks.slice(first, Math.max(first + 1, Math.floor((start + seg) * SAMPLE_FPS)));
      if (win.length) found.push({index, start, length: seg, score: score(win)});
    }
    if (!found.length) found.push({index, start: 0, length: seg, score: 0});
    const chosen = [];
    for (const s of found.sort((a, b) => b.score - a.score)) if (chosen.every(c => Math.abs(c.start - s.start) >= seg - 1e-6)) chosen.push(s);
    return chosen;
  });
  const result = []; let total = 0;
  for (let turn = 0; turn < Math.max(...options.map(o => o.length)); turn++)
    for (const chosen of options) if (turn < chosen.length && total < target - 0.3) { result.push(chosen[turn]); total += chosen[turn].length; }
  return result;
}

function score(win) {
  const mean = win.reduce((n, [a, b, c]) => n + a * 0.45 + b * 0.25 + c * 0.3, 0) / win.length;
  const worst = [0, 1, 2].reduce((n, k) => n + Math.min(...win.map(m => m[k])), 0) / 3;
  return mean * 0.7 + worst * 0.3;
}

/** Marks one small grey picture against the one before it. */
export function mark(grey, before, w, h) {
  let sum = 0, square = 0, n = 0, light = 0, move = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = grey[i - w] + grey[i + w] + grey[i - 1] + grey[i + 1] - 4 * grey[i];
    sum += v; square += v * v; n++;
  }
  for (let i = 0; i < grey.length; i++) { light += grey[i]; if (before) move += Math.abs(grey[i] - before[i]); }
  const sharp = square / n - (sum / n) ** 2, clamp = v => Math.min(1, Math.max(0, v));
  return [sharp / (sharp + 150), clamp(1 - Math.abs(light / grey.length - 135) / 135), clamp(1 - move / grey.length / 40)];
}
