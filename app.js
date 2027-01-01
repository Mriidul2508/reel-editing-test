import {H, W, artFor, firstPicture, makeVideo, supported} from './engine.js?v=b03f7f91';
import {cutOut, removeCutout, saveCutout, savedCutouts} from './cutout.js?v=b03f7f91';
import {COLOURS, LOOKS, PALETTES, drawLettering} from './looks.js?v=b03f7f91';
import {copyButton, freeUrls, h, returnsPage, videoPage, videosPage} from './pages.js?v=b03f7f91';
import {leaveSettings, settingsPage} from './posting.js?v=b03f7f91';
import {getPost, newId, savePost} from './store.js?v=b03f7f91';
import {pickOne, readProduct, writeCopy, writeWords} from './words.js?v=b03f7f91';

const $ = id => document.getElementById(id);
let latest = '', remake = '', stop = null, lock = null, hidden = 0;
const problem = text => { $('problem').textContent = text; $('problem').hidden = !text; if (text) $('problem').scrollIntoView({block: 'center'}); };
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

// ---- the look: picked by the app, different every time ----
const LINES = ['top', 'main', 'small'], colours = {top: '', main: '', small: ''};   // empty means the app picks
let cutouts = [], look = {}, back = null, turn = 0;
const field = name => new FormData($('form')).get(name);
const load = src => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('That picture did not open.')); i.src = src; });
const other = (list, now) => pickOne(list.length > 1 ? list.filter(x => x !== now) : list);
const mixed = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

function choose() {
  const fresh = cutouts.filter(c => !look.ids?.includes(c.id)), used = cutouts.filter(c => look.ids?.includes(c.id));
  look = {name: other(Object.keys(LOOKS), look.name), palette: other(PALETTES.map((_, i) => i), look.palette), ids: [...mixed(fresh), ...mixed(used)].slice(0, 2).map(c => c.id)};
}
function fillWords() { const words = writeWords($('product').value, field('style')); for (const id of ['top', 'main', 'small']) if (!$(id).dataset.mine) $(id).value = words[id]; }
const options = () => ({style: field('style'), look: look.name, palette: look.palette, length: 15, text: {top: $('top').value, main: $('main').value, small: $('small').value}, colours: LINES.map(id => colours[id]),
  stickers: look.ids.map(id => cutouts.find(c => c.id === id)?.img).filter(Boolean)});

function plain() {
  const c = Object.assign(document.createElement('canvas'), {width: W, height: H}), x = c.getContext('2d');
  x.fillStyle = '#cfc6c1'; x.fillRect(0, 0, W, H); return c;
}
async function preview() {
  const mine = ++turn, picture = back ?? plain(), {top, art} = await artFor(picture, options());
  if (mine !== turn) return;
  LINES.forEach((id, i) => { document.querySelector(`[data-line=${id}] span`).style.background = art.colors[i]; });
  const ctx = $('preview').getContext('2d'), from = Math.max(0, top - 60);
  ctx.drawImage(picture, 0, -from); drawLettering(ctx, art, top - from, 9, 99);
}
const show = () => preview().catch(e => problem(e.message));
const shuffle = () => { choose(); fillWords(); show(); };

function listCutouts() {
  $('cutouts').replaceChildren(...cutouts.map((c, n) => {
    const box = document.createElement('div'), img = new Image(), b = document.createElement('button'), x = document.createElement('span');
    img.src = c.img.src; img.alt = `Cutout ${n + 1}`; b.type = 'button'; b.setAttribute('aria-label', `Remove cutout ${n + 1}`); x.textContent = '×'; b.append(x);
    b.addEventListener('click', async () => { await removeCutout(c.id); await readCutouts(); if (look.ids.includes(c.id)) choose(); show(); });
    box.append(img, b); return box;
  }));
}
async function readCutouts() {
  const next = [];
  for (const row of await savedCutouts()) next.push(cutouts.find(c => c.id === row.id) ?? {id: row.id, img: await load(URL.createObjectURL(new Blob([row.png], {type: 'image/png'})))});
  cutouts = next; listCutouts();
}
$('add').addEventListener('change', async () => {
  const files = [...$('add').files]; $('add').value = ''; problem(''); $('go').disabled = true;
  const failed = [], added = [];
  for (const [i, f] of files.entries()) {
    $('cutting').textContent = `Cutting out picture ${i + 1} of ${files.length}`;
    await new Promise(r => setTimeout(r, 30));
    const src = URL.createObjectURL(f);
    try { added.push(await saveCutout((await cutOut(await load(src))).canvas)); } catch (e) { failed.push(`${f.name}: ${e.message}`); } finally { URL.revokeObjectURL(src); }
  }
  $('cutting').textContent = added.length ? `${added.length} added. Remove any that did not cut out well.` : ''; $('go').disabled = unusable;
  await readCutouts(); choose(); look.ids = [...new Set([...added.slice(-2), ...look.ids])].slice(0, 2); show();
  if (failed.length) problem(failed.join(' '));
});
for (const id of LINES) {
  const box = $(`${id}-colours`), dot = document.querySelector(`[data-line=${id}]`);
  const set = c => { colours[id] = c; box.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); show(); };
  const add = (name, c) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.setAttribute('aria-pressed', !c);
    if (c) { const s = document.createElement('span'); s.style.background = c; b.append(s); b.setAttribute('aria-label', name); } else b.textContent = name;
    b.addEventListener('click', () => set(c)); box.append(b);
  };
  add('Auto', ''); COLOURS.forEach(([name, c]) => add(name, c));
  const any = document.createElement('label'), input = document.createElement('input'); input.type = 'color'; input.value = '#8a0f2c'; input.setAttribute('aria-label', 'Any colour');
  any.append('Other', input); input.addEventListener('input', () => set(input.value)); box.append(any);
  dot.addEventListener('click', () => { box.hidden = !box.hidden; dot.setAttribute('aria-expanded', !box.hidden); });
}
$('shuffle').addEventListener('click', shuffle);
['top', 'main', 'small'].forEach(id => $(id).addEventListener('input', () => { $(id).dataset.mine = $(id).value ? '1' : ''; show(); }));
$('product').addEventListener('input', () => { $('budget').checked = false; fillWords(); show(); });
document.querySelectorAll('[name=style]').forEach(r => { r.checked = r.value === (localStorage.style || 'mirror'); r.addEventListener('change', () => { localStorage.style = r.value; fillWords(); show(); }); });
$('clips').addEventListener('change', async () => { back = null; const f = $('clips').files[0]; if (f) try { back = await firstPicture(f); } catch {} show(); });
let unusable = false;
readCutouts().catch(() => { $('cutting').textContent = 'Cutouts cannot be saved in this browser window. Leave Private Browsing to use them.'; }).then(shuffle);

supported().then(text => { if (text) { problem(text); $('go').disabled = unusable = true; } });
document.addEventListener('visibilitychange', () => { if (!stop) return; if (document.hidden) hidden++; else awake(); });

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const files = [...$('clips').files];
  if (files.length > 12) return problem('Choose up to 12 clips for this test.');
  problem(''); hidden = 0;
  const redo = remake, used = options(), budget = $('budget').checked, product = $('product').value.trim(); remake = '';
  $('form').hidden = true; $('busy').hidden = false; $('bar').value = 0; $('status').textContent = 'Starting';
  stop = new AbortController(); await awake(); navigator.storage?.persist?.().catch(() => {});
  try {
    const r = await makeVideo(files, used, (n, text) => { $('bar').value = n; $('status').textContent = text; }, stop.signal);
    const mb = n => (n / 1e6).toFixed(1) + ' MB', sec = n => (n / 1000).toFixed(1) + ' s';
    const report = [`Result: finished`, `Clips: ${files.length}, ${mb(files.reduce((n, f) => n + f.size, 0))}, HDR: ${r.hdr ? 'yes' : 'no'}`,
      `Video: ${r.seconds.toFixed(1)} s, ${r.parts} parts, ${W}x${H}, ${mb(r.blob.size)}${r.blob.size > 50e6 ? ' (over 50 MB)' : ''}`,
      `Time: watching ${sec(r.watchMs)}, making ${sec(r.makeMs)}`, `Page left during editing: ${hidden} times`, `Browser: ${navigator.userAgent}`].join('\n');
    // A new look replaces the last try and keeps its captions, unless that one is already posted.
    const old = redo && await getPost(redo), same = old && !old.posted && !old.job && !old.doubt && !Object.values(old.tasks).some(Boolean) ? old : null;
    const post = {id: same?.id ?? newId(), created: Date.now(), kind: used.style, product, budget, name: readProduct(product).name || used.text.main || 'My video', words: used.text, report, covers: r.covers, cover: 0,
      copy: old?.copy ?? writeCopy({product, kind: used.style, name: used.text.main, budget, affiliate: localStorage.affiliate !== 'no'}), tasks: {}, wishlink: old?.wishlink ?? ''};
    await savePost(post, await r.blob.arrayBuffer());
    latest = post.id; const to = `#video/${post.id}`; if (location.hash === to) route(); else location.hash = to;
  } catch (err) {
    if (!stop.signal.aborted) { history.replaceState(null, '', '#new'); route(); problem(`It did not work: ${err.message.replace(/\.$/, '')}. ${hidden ? 'The page was left while editing. ' : ''}Send a screenshot of this message. Browser: ${navigator.userAgent}`); }
  } finally { stop = null; lock?.release().catch(() => {}); lock = null; $('busy').hidden = true; $('form').hidden = false; }
});
$('stop').addEventListener('click', () => stop?.abort());

// ---- tabs ----
let visit = 0;
async function route() {
  leaveSettings(); const mine = ++visit, [tab, id] = (location.hash.slice(1) || 'new').split('/'), isNew = !['videos', 'video', 'returns', 'settings'].includes(tab);
  document.querySelectorAll('nav a').forEach(a => { if (a.hash === (isNew ? '#new' : tab === 'video' ? '#videos' : `#${tab}`)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (isNew) { $('page').replaceChildren(); freeUrls(); $('page').hidden = true; $('new').hidden = false; return; }
  const again = id === latest && !stop ? () => { remake = id; shuffle(); location.hash = '#new'; $('form').requestSubmit(); } : null;
  try {
    const stale = $('page').childElementCount; if (stale) { $('page').replaceChildren(); freeUrls(); }
    const kids = await (tab === 'videos' ? videosPage() : tab === 'video' ? videoPage(id, again) : tab === 'settings' ? settingsPage(h, route, copyButton) : returnsPage(route));
    if (mine !== visit) return;
    $('new').hidden = true; $('page').hidden = false; $('page').replaceChildren(...kids.flat().filter(Boolean)); scrollTo(0, 0);
  } catch (e) { problem(e.message); }
}
addEventListener('hashchange', () => { problem(''); route(); }); route();
