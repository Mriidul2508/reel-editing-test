// Turns a picture into a cutout: the object stays, the background goes. Runs on the phone.
const MOST = 900;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});

/** Returns {canvas, how} or throws a message for the creator. */
export async function cutOut(image) {
  const k = Math.min(1, MOST / Math.max(image.width, image.height)), w = Math.max(8, Math.round(image.width * k)), h = Math.max(8, Math.round(image.height * k));
  const c = canvas(w, h), ctx = c.getContext('2d', {willReadFrequently: true}); ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h), px = data.data;
  let clear = 0; for (let i = 3; i < px.length; i += 4) if (px[i] < 20) clear++;
  let keep, how;
  if (clear > w * h * 0.03) { how = 'already'; keep = Uint8Array.from({length: w * h}, (_, i) => px[i * 4 + 3]); }
  else {
    const plain = plainColours(px, w, h);
    if (plain) { how = 'plain'; keep = soften(wideFromEdges(w, h, i => nearLine(px, i * 4, plain)), w, h); }
    else {
      how = 'photo'; const m = await askModel(c);
      // Only what connects to the edge is background, so pale patches inside the object stay.
      const out = fromEdges(w, h, i => m[i] < 0.5);
      keep = Uint8Array.from(m, (v, i) => out[i] ? 255 * Math.min(1, Math.max(0, (v - 0.25) / 0.25)) : 255);
    }
    dropSpecks(keep, w, h);
  }
  for (let i = 0; i < keep.length; i++) px[i * 4 + 3] = keep[i];
  let x0 = w, y0 = h, x1 = -1, y1 = -1, left = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (keep[y * w + x] > 40) { left++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (left < w * h * 0.01 || left > w * h * 0.97) throw new Error('Could not find one clear object. Try a picture with one item on a plain background.');
  ctx.putImageData(data, 0, 0);
  const s = Math.min(1, 480 / Math.max(x1 - x0 + 1, y1 - y0 + 1)), out = canvas(Math.max(1, Math.round((x1 - x0 + 1) * s)), Math.max(1, Math.round((y1 - y0 + 1) * s))), o = out.getContext('2d');
  o.imageSmoothingQuality = 'high'; o.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, out.width, out.height);
  return {canvas: out, how};
}

// A plain background is one colour, or the two greys of a saved "transparent" checkerboard.
function plainColours(px, w, h) {
  const ring = [];
  for (let x = 0; x < w; x += 2) for (const y of [1, h - 2]) ring.push((y * w + x) * 4);
  for (let y = 0; y < h; y += 2) for (const x of [1, w - 2]) ring.push((y * w + x) * 4);
  const at = i => [px[i], px[i + 1], px[i + 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const common = list => {
    const bins = new Map();
    for (const i of list) { const p = at(i), key = p.map(v => v >> 3).join(); if (!bins.has(key)) bins.set(key, []); bins.get(key).push(p); }
    const top = [...bins.values()].sort((a, b) => b.length - a.length)[0] ?? [];
    return top.length ? [0, 1, 2].map(k => top.reduce((n, p) => n + p[k], 0) / top.length) : null;
  };
  const a = common(ring), rest = ring.filter(i => far(at(i), a) > 7), grey = p => Math.max(...p) - Math.min(...p) < 10;
  let b = rest.length > ring.length * 0.15 ? common(rest) : null;
  if (!b || !grey(a) || !grey(b) || far(a, b) > 130) b = a;
  const same = ring.filter(i => nearLine(px, i, [a, b])).length;
  // A shaded wall or bedsheet is not plain, so those need nearly the whole edge to match.
  const studio = b !== a || Math.min(...a) > 238;
  return same > ring.length * (studio ? 0.6 : 0.93) ? [a, b] : null;
}

function nearLine(px, i, [a, b]) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = [px[i] - a[0], px[i + 1] - a[1], px[i + 2] - a[2]], n = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const t = n ? Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / n)) : 0;
  return Math.hypot(p[0] - t * d[0], p[1] - t * d[1], p[2] - t * d[2]) < (n > 1 ? 12 : 18);
}

function fromEdges(w, h, isBack) {
  const out = new Uint8Array(w * h), todo = [];
  const visit = i => { if (!out[i] && isBack(i)) { out[i] = 1; todo.push(i); } };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (todo.length) { const i = todo.pop(), x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w); }
  return out;
}

// Moves in from the edges with a wide brush, so it cannot slip into the object through a small pale patch.
function wideFromEdges(w, h, isBack) {
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.012)), back = Uint8Array.from({length: w * h}, (_, i) => isBack(i) ? 1 : 0);
  const spread = src => {                                      // grows the marked area by r, as a square
    const mid = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0, last = -1e9; x < w + r; x++) { if (x < w && src[y * w + x]) last = x; if (x >= r && x - r < w && last >= x - 2 * r) mid[y * w + x - r] = 1; }
    for (let x = 0; x < w; x++) for (let y = 0, last = -1e9; y < h + r; y++) { if (y < h && mid[y * w + x]) last = y; if (y >= r && y - r < h && last >= y - 2 * r) out[(y - r) * w + x] = 1; }
    return out;
  };
  const near = spread(back.map(v => 1 - v)), reached = spread(fromEdges(w, h, i => !near[i]));
  return reached.map((v, i) => v && back[i] ? 1 : 0);
}

// Trims the thin pale rim and softens the cut edge.
function soften(out, w, h) {
  const keep = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0, c = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { c++; n += 1 - out[Y * w + X]; } }
    keep[y * w + x] = out[y * w + x] ? 0 : 255 * Math.min(1, Math.max(0, (n / c - 0.45) / 0.4));
  }
  return keep;
}

function dropSpecks(keep, w, h) {
  const seen = new Uint8Array(w * h), groups = [];
  for (let s = 0; s < keep.length; s++) {
    if (seen[s] || keep[s] < 40) continue;
    const g = [s]; seen[s] = 1;
    for (let k = 0; k < g.length; k++) { const i = g[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < keep.length && !seen[j] && keep[j] >= 40) { seen[j] = 1; g.push(j); } }
    groups.push(g);
  }
  const most = groups.reduce((n, g) => Math.max(n, g.length), 0);
  for (const g of groups) if (g.length < most * 0.12) for (const i of g) keep[i] = 0;
}

let session = null;
async function askModel(source) {
  const ort = await import('./vendor/ort.wasm.min.mjs');
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
  session ??= ort.InferenceSession.create(new URL('./model/u2netp.onnx', import.meta.url).href, {executionProviders: ['wasm']}).catch(e => { session = null; throw e; });
  const net = await session, S = 320, small = canvas(S, S), c = small.getContext('2d', {willReadFrequently: true}); c.drawImage(source, 0, 0, S, S);
  const px = c.getImageData(0, 0, S, S).data, input = new Float32Array(3 * S * S); let top = 1;
  for (let i = 0; i < px.length; i++) if (i % 4 < 3) top = Math.max(top, px[i]);
  [[0.485, 0.229], [0.456, 0.224], [0.406, 0.225]].forEach(([mean, std], k) => { for (let i = 0; i < S * S; i++) input[k * S * S + i] = (px[i * 4 + k] / top - mean) / std; });
  const y = (await net.run({[net.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S])}))[net.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (const v of y) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const img = c.createImageData(S, S); for (let i = 0; i < S * S; i++) { img.data[i * 4] = 255 * (y[i] - lo) / (hi - lo || 1); img.data[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0);
  const big = canvas(source.width, source.height), b = big.getContext('2d', {willReadFrequently: true}); b.imageSmoothingQuality = 'high'; b.drawImage(small, 0, 0, big.width, big.height);
  const d = b.getImageData(0, 0, big.width, big.height).data; return Float32Array.from({length: big.width * big.height}, (_, i) => d[i * 4] / 255);
}

// ---- cutouts kept on this phone ----
const db = () => new Promise((ok, bad) => { const r = indexedDB.open('reel-cutouts', 1); r.onupgradeneeded = () => r.result.createObjectStore('cutouts', {keyPath: 'id', autoIncrement: true}); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
async function store(mode, work) {
  const d = await db();
  try { return await new Promise((ok, bad) => { const t = d.transaction('cutouts', mode), r = work(t.objectStore('cutouts')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => bad(t.error); }); } finally { d.close(); }
}
export const savedCutouts = () => store('readonly', s => s.getAll());
export const removeCutout = id => store('readwrite', s => s.delete(id));
export async function saveCutout(c) {
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), png = await blob.arrayBuffer();
  return store('readwrite', s => s.add({png}));
}
