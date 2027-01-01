// The lettering: three mixed-font looks, staggered lines and photo cutouts, modelled on the creator's own examples.
const SCRIPT = {face: 'Nothing You Could Do', weight: 0.035, size: 1}, SERIF = {face: 'Instrument Serif', weight: 0.022, size: 1.12};
const BRUSH = {face: 'Caveat Brush', weight: 0, size: 1.08, slant: -0.14}, DECO = {face: 'Righteous', weight: 0, size: 0.8};
const WINE = '#8a0f2c', BUTTER = '#f8efb0', SLATE = '#50617f', MAUVE = '#9c5468', BLUSH = '#f7ccd6', ICE = '#d5e2f5';

const OLIVE = '#5f6b3c', CLAY = '#a8502f';

export const COLOURS = [['Wine', WINE], ['Butter', BUTTER], ['Slate blue', SLATE], ['Mauve', MAUVE], ['Olive', OLIVE], ['Clay', CLAY], ['Blush', BLUSH], ['Hot pink', '#d6336c'], ['White', '#ffffff'], ['Black', '#1c1618']];
export const LOOKS = {floral: [SCRIPT, BRUSH, SCRIPT], cosy: [SCRIPT, SERIF, DECO], classic: [SERIF, SCRIPT, DECO], signature: [SERIF, BRUSH, SCRIPT]};
// light: colours for pale backgrounds, dark: colours for dark ones, both in the order top, main, small.
export const PALETTES = [
  {light: [WINE, BUTTER, WINE], dark: [BLUSH, BUTTER, BLUSH]},
  {light: [BUTTER, SLATE, BUTTER], dark: [BUTTER, ICE, BUTTER]},
  {light: [MAUVE, WINE, WINE], dark: [BLUSH, '#fff8f0', BLUSH]},
  {light: [CLAY, OLIVE, CLAY], dark: ['#f3c9a8', '#eef0cf', '#f3c9a8']},
];

const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
const setFont = (ctx, font, size) => { if ('wordSpacing' in ctx) ctx.wordSpacing = font === SCRIPT ? `${-size * 0.16}px` : '0px'; ctx.font = `${size * font.size}px "${font.face}", system-ui, sans-serif`; };

function wrap(ctx, text, width) {
  const rows = [''];
  for (const word of text.split(' ')) {
    const trial = `${rows.at(-1)} ${word}`.trim();
    if (rows.at(-1) && ctx.measureText(trial).width > width) rows.push(word); else rows[rows.length - 1] = trial;
  }
  return rows;
}

function fit(ctx, font, text, start, width, most) {
  for (let size = start; ; size = Math.floor(size * 0.93)) {
    setFont(ctx, font, size);
    const rows = wrap(ctx, text, width);
    if (size <= 14 || (rows.length <= most && rows.every(r => ctx.measureText(r).width <= width))) return {size, rows, width: Math.max(...rows.map(r => ctx.measureText(r).width))};
  }
}

// One row looks best. Only a long main line, which would get too small, goes onto two.
function best(ctx, font, text, start, width, main) {
  const one = fit(ctx, font, text, start, width, 1);
  return main && one.size < 72 ? fit(ctx, font, text, 96, width, 2) : one;
}

/** Lays the lettering out once. Returns {height, dark(bool), layers: [{canvas, delay}]}; every layer is W wide. */
export async function lettering(W, lookName, palette, text, stickers, dark, own = []) {
  const look = {fonts: LOOKS[lookName]}, colors = [...PALETTES[palette][dark ? 'dark' : 'light']];
  if (!dark && look.fonts[1] === SCRIPT && colors[1] === BUTTER) [colors[0], colors[1]] = [colors[1], colors[0]];  // thin yellow writing vanishes on pale cloth
  own.forEach((c, i) => { if (c) colors[i] = c; });            // the creator's choice always wins
  await Promise.all(look.fonts.map(f => document.fonts.load(`80px "${f.face}"`)));
  const ctx = canvas(1, 1).getContext('2d'), lines = [text.top, text.main, text.small].map(t => (t || '').trim().replace(/\s+/g, ' '));
  const starts = [104, 132, 74], widths = [0.5, 0.74, 0.56], rows = lines.map((t, i) => t ? best(ctx, look.fonts[i], t, starts[i], W * widths[i], i === 1) : null);
  const main = rows[1]?.width ?? W * 0.6, left = (W - main) / 2, right = left + main, pad = 135;
  // The first line starts a little left of the main line; the last one tucks under its right end.
  const place = [w => Math.max(W * 0.07, left - W * 0.05), w => left, w => Math.min(W * 0.93, right + W * 0.02) - w];
  const boxes = []; let y = pad, under = pad;
  for (const [i, r] of rows.entries()) {
    if (!r) continue;
    const step = r.size * look.fonts[i].size * (i === 1 ? 0.98 : 0.95);
    boxes.push({i, r, y, step}); y += step * r.rows.length; if (i < 2) under = y;
  }
  const height = Math.ceil(y + 210), layers = [];
  for (const {i, r, y, step} of boxes) {
    const layer = canvas(W, height), c = layer.getContext('2d'), font = look.fonts[i], x = place[i](r.width);
    setFont(c, font, r.size); c.fillStyle = c.strokeStyle = colors[i]; c.lineJoin = 'round'; c.lineWidth = r.size * font.weight;
    // A soft glow of shade instead of a black outline keeps pale letters readable.
    c.shadowColor = dark ? 'rgba(0,0,0,.45)' : 'rgba(60,35,30,.42)'; c.shadowBlur = 14; c.shadowOffsetY = 3;
    r.rows.forEach((row, n) => {
      c.save(); c.translate(x, y + step * (n + 0.8)); c.transform(1, 0, font.slant || 0, 1, 0, 0);
      c.fillText(row, 0, 0); c.shadowColor = 'transparent'; if (font.weight) c.strokeText(row, 0, 0); c.restore();
    });
    layers.push({canvas: layer, delay: layers.length * 0.18});
  }
  // Cutout places: tucked under the left end, above the right end, then under the middle.
  const S = 215, spots = [[Math.max(10, left - 95), under + 4, -10], [Math.min(W - S - 10, right - 90), Math.max(0, pad - 125), 10], [left + main * 0.4, y + 14, 6]];
  const behind = [];                                           // cutouts never cover the words
  stickers.slice(0, 3).forEach((img, n) => {
    const layer = canvas(W, height), c = layer.getContext('2d'), [sx, sy, turn] = spots[n], k = S / Math.max(img.width, img.height), w = img.width * k, h = img.height * k;
    c.translate(sx + S / 2, sy + S / 2); c.rotate(turn * Math.PI / 180);
    c.shadowColor = 'rgba(40,25,20,.3)'; c.shadowBlur = 16; c.shadowOffsetY = 6; c.imageSmoothingQuality = 'high';
    c.drawImage(img, -w / 2, -h / 2, w, h);
    behind.push({canvas: layer, delay: 0.3 + n * 0.15});
  });
  return {height, colors, layers: [...behind, ...layers]};
}

/** Draws the lettering at time t; each part eases up into place, and all fade out together before end. */
export function drawLettering(ctx, art, top, t, end) {
  const out = Math.min(1, Math.max(0, (end - t) / 0.35));
  for (const {canvas: layer, delay} of art.layers) {
    const p = Math.min(1, Math.max(0, (t - delay) / 0.45)), ease = 1 - (1 - p) ** 3;
    if (!ease || !out) continue;
    ctx.globalAlpha = ease * out; ctx.drawImage(layer, 0, top + (1 - ease) * 26);
  }
  ctx.globalAlpha = 1;
}

/** True when the picture behind the lettering is dark. */
export function isDark(source, top, height) {
  const small = canvas(16, 16), c = small.getContext('2d', {willReadFrequently: true});
  c.drawImage(source, 0, top, source.width, height, 0, 0, 16, 16);
  const px = c.getImageData(0, 0, 16, 16).data; let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
  return sum / 256 < 115;
}
