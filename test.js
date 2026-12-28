import {H, W, artFor, firstPicture, makeVideo, supported} from './engine.js';
import {LOOKS, STICKERS, drawLettering} from './looks.js';

const $ = id => document.getElementById(id);
let url = '', file = null, stop = null, lock = null, hidden = 0;
const problem = text => { $('problem').textContent = text; $('problem').hidden = !text; if (text) $('problem').scrollIntoView({block: 'center'}); };
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

// ---- lettering, stickers and preview ----
const pictures = new Map(); let chosen = [...LOOKS.floral.stickers], back = null, turn = 0;
const field = name => new FormData($('form')).get(name);
const load = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('That sticker did not open')); i.src = src; });
const picture = id => { if (!pictures.has(id)) pictures.set(id, load(`stickers/${id}.png`)); return pictures.get(id); };
const options = async () => ({style: field('style'), look: field('look'), length: 15, text: {top: $('top').value, main: $('main').value, small: $('small').value}, stickers: await Promise.all(chosen.map(picture))});

function plain() {
  const c = Object.assign(document.createElement('canvas'), {width: W, height: H}), x = c.getContext('2d');
  x.fillStyle = '#cfc6c1'; x.fillRect(0, 0, W, H); return c;
}
async function preview() {
  const mine = ++turn, picture = back ?? plain(), {top, art} = await artFor(picture, await options());
  if (mine !== turn) return;
  const ctx = $('preview').getContext('2d'), from = Math.max(0, top - 120);
  ctx.drawImage(picture, 0, -from); drawLettering(ctx, art, top - from, 9, 99);
}
const show = () => preview().catch(e => problem(e.message));
function addSticker(id, src, label) {
  const b = document.createElement('button'), i = new Image(); i.src = src; i.alt = ''; b.type = 'button'; b.dataset.id = id; b.setAttribute('aria-label', label); b.append(i);
  b.addEventListener('click', () => { chosen = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id].slice(-3); press(); show(); });
  $('stickers').append(b);
}
const press = () => document.querySelectorAll('#stickers button').forEach(b => b.setAttribute('aria-pressed', chosen.includes(b.dataset.id)));
STICKERS.forEach(id => addSticker(id, `stickers/${id}.png`, id.replaceAll('_', ' '))); press(); show();
document.querySelectorAll('[name=look]').forEach(r => r.addEventListener('change', () => { chosen = [...LOOKS[r.value].stickers]; press(); show(); }));
document.querySelectorAll('[name=style]').forEach(r => r.addEventListener('change', show));
['top', 'main', 'small'].forEach(id => $(id).addEventListener('input', show));
$('clips').addEventListener('change', async () => { back = null; const f = $('clips').files[0]; if (f) try { back = await firstPicture(f); } catch {} show(); });
$('own').addEventListener('change', async () => {
  const f = $('own').files[0]; if (!f) return;
  const id = `own${pictures.size}`, src = URL.createObjectURL(f);
  try { const img = await load(src); pictures.set(id, Promise.resolve(img)); addSticker(id, src, 'Your sticker'); chosen = [...chosen, id].slice(-3); press(); show(); } catch (e) { problem(e.message); }
});

supported().then(text => { if (text) { problem(text); $('go').disabled = true; } });
document.addEventListener('visibilitychange', () => { if (!stop) return; if (document.hidden) hidden++; else awake(); });

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const files = [...$('clips').files];
  if (files.length > 12) return problem('Choose up to 12 clips for this test.');
  problem(''); URL.revokeObjectURL(url); file = null; hidden = 0;
  $('form').hidden = true; $('done').hidden = true; $('busy').hidden = false;
  stop = new AbortController(); await awake();
  try {
    const r = await makeVideo(files, await options(),
      (n, text) => { $('bar').value = n; $('status').textContent = text; }, stop.signal);
    file = new File([r.blob], 'reel-test.mp4', {type: 'video/mp4'}); url = URL.createObjectURL(file);
    $('video').src = url; $('save').href = url;
    const mb = n => (n / 1e6).toFixed(1) + ' MB', sec = n => (n / 1000).toFixed(1) + ' s';
    $('report').textContent = [`Result: finished`, `Clips: ${files.length}, ${mb(files.reduce((n, f) => n + f.size, 0))}, HDR: ${r.hdr ? 'yes' : 'no'}`,
      `Video: ${r.seconds.toFixed(1)} s, ${r.parts} parts, ${W}x${H}, ${mb(file.size)}${file.size > 50e6 ? ' (over 50 MB)' : ''}`,
      `Time: watching ${sec(r.watchMs)}, making ${sec(r.makeMs)}`, `Page left during editing: ${hidden} times`, `Browser: ${navigator.userAgent}`].join('\n');
    $('share').hidden = !navigator.canShare?.({files: [file]}); $('done').hidden = false; $('done').scrollIntoView();
  } catch (err) {
    if (!stop.signal.aborted) problem(`It did not work: ${err.message.replace(/\.$/, "")}. ${hidden ? 'The page was left while editing. ' : ''}Send a screenshot of this message. Browser: ${navigator.userAgent}`);
  } finally { stop = null; lock?.release().catch(() => {}); lock = null; $('busy').hidden = true; $('form').hidden = false; }
});
$('stop').addEventListener('click', () => stop?.abort());
$('share').addEventListener('click', async () => { try { await navigator.share({files: [file]}); } catch (e) { if (e.name !== 'AbortError') problem('Sharing did not work. Use Download instead.'); } });
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('report').textContent); $('copy').textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('report')); $('copy').textContent = 'Press Copy on the selected text'; }
});
