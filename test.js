import {H, W, makeVideo, supported} from './engine.js';

const $ = id => document.getElementById(id);
let url = '', file = null, stop = null, lock = null, hidden = 0;
const problem = text => { $('problem').textContent = text; $('problem').hidden = !text; if (text) $('problem').scrollIntoView({block: 'center'}); };
const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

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
    const r = await makeVideo(files, {style: new FormData($('form')).get('style'), length: 15, text: {top: $('top').value, main: $('main').value, small: $('small').value}},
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
