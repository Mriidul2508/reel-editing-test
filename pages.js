// My videos (captions, cover, checklist) and Returns.
import {changePost, changeReturn, deletePost, deleteReturn, getPost, getVideo, newId, posts, returns, saveReturn} from './store.js?v=34e15b3f';
import {postBox} from './posting.js?v=34e15b3f';
import {MOST_TAGS, countTags, linkIn, writeCopy} from './words.js?v=34e15b3f';

export const STEPS = [['saved', 'Save the video'], ['instagram', 'Post the reel on Instagram'], ['wishlink', 'Create the Wishlink'], ['youtube', 'Upload the YouTube Short'], ['tagged', 'Tag the product on YouTube'], ['story', 'Share to story with the link (optional)']];
const left = p => STEPS.filter(([k]) => k !== 'story' && !p.tasks[k]).length;

export function h(name, props = {}, ...kids) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  e.append(...kids.flat().filter(x => x || x === 0)); return e;
}
const problem = text => { const p = document.getElementById('problem'); p.textContent = text; p.hidden = !text; if (text) p.scrollIntoView({block: 'center'}); };
const safe = work => async (...a) => { try { await work(...a); } catch (e) { if (e.name !== 'AbortError') problem(e.message); } };
let urls = []; const link = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
export const freeUrls = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };
const coverOf = p => new Blob([p.covers[p.cover] ?? p.covers[0]], {type: 'image/jpeg'});
const date = (d, more = {}) => new Date(d).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', ...more});

async function copyText(button, text) {
  const was = button.dataset.was ??= button.textContent;
  try { await navigator.clipboard.writeText(text); }
  catch { const t = h('textarea', {value: text}); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) return problem('Copy did not work. Press and hold the text to copy it.'); }
  button.textContent = 'Copied'; setTimeout(() => { button.textContent = was; }, 1500);
}
export const copyButton = (label, text) => h('button', {type: 'button', onclick: e => copyText(e.currentTarget, text())}, label);
const go = (label, href) => h('a', {className: 'button', href, target: '_blank', rel: 'noopener'}, label);
function giveFile(label, file, main) {
  if (navigator.canShare?.({files: [file]})) return h('button', {type: 'button', className: main ? 'main' : '', onclick: safe(() => navigator.share({files: [file]}))}, label);
  return h('a', {className: 'button' + (main ? ' main' : ''), href: link(file), download: file.name}, label);
}
/** A button that asks once more, in place, before it deletes. */
function deleteButton(label, work) {
  let sure = false;
  return h('button', {type: 'button', className: 'danger', onclick: safe(async e => { if (sure) return work(); sure = true; const b = e.currentTarget; b.textContent = 'Tap again to delete'; setTimeout(() => { sure = false; b.textContent = label; }, 4000); })}, label);
}

export async function videosPage() {
  const list = await posts(), due = (await returns()).filter(r => !r.done && daysLeft(r.day) <= 3);
  return [h('h1', {}, 'My videos'),
    due.length && h('a', {className: 'note bad', href: '#returns'}, `Return soon: ${due.map(r => r.item).join(', ')}`),
    !list.length && h('p', {}, 'No videos yet. Make one and it will wait here with its captions, cover and checklist.'),
    !list.length && h('a', {className: 'button main', href: '#new'}, 'Make a video'),
    list.length && h('ul', {className: 'list'}, list.map(p => { const n = left(p); return h('li', {}, h('a', {href: `#video/${p.id}`}, h('img', {src: link(coverOf(p)), alt: ''}), h('span', {}, h('b', {}, p.name), h('span', {}, date(p.created)), h('span', {}, n ? `${n} step${n > 1 ? 's' : ''} left` : 'All done')))); }))];
}

export async function videoPage(id, again) {
  let p = await getPost(id); const data = p && await getVideo(id);
  if (!p) return [h('h1', {}, 'Video not found'), h('a', {className: 'button', href: '#videos'}, 'My videos')];
  const name = (p.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'reel').slice(0, 40);
  const video = new File([data], `${name}.mp4`, {type: 'video/mp4'}), player = h('video', {controls: true, playsInline: true, preload: 'metadata', src: link(video), poster: link(coverOf(p))});

  // ---- cover ----
  const coverSave = h('div'), covers = h('div', {className: 'covers', role: 'group', 'aria-label': 'Cover pictures'});
  const showCover = () => { [...covers.children].forEach((b, i) => b.setAttribute('aria-pressed', i === p.cover)); player.poster = link(coverOf(p)); coverSave.replaceChildren(giveFile('Save this cover', new File([coverOf(p)], `${name}-cover.jpg`, {type: 'image/jpeg'}))); };
  p.covers.forEach((c, i) => covers.append(h('button', {type: 'button', 'aria-label': `Cover ${i + 1}`, onclick: safe(async () => { p = await changePost(id, x => ({...x, cover: i})); showCover(); })}, h('img', {src: link(new Blob([c], {type: 'image/jpeg'})), alt: ''}))));
  showCover();

  // ---- captions ----
  const fields = {}, kept = h('p', {role: 'status', className: 'soft'}); let timer = 0;
  const keep = async () => { clearTimeout(timer); timer = 0; const copy = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value])); p = await changePost(id, x => ({...x, copy})) ?? p; kept.textContent = 'Saved'; };
  const box = (key, label, rows, max) => { fields[key] = h('textarea', {id: `f-${key}`, rows, maxLength: max, value: p.copy[key], oninput: () => { showTags(); kept.textContent = ''; clearTimeout(timer); timer = setTimeout(safe(keep), 400); }, onchange: safe(keep)}); return [h('label', {htmlFor: `f-${key}`}, label), fields[key]]; };
  const tagNote = h('p', {role: 'status'});
  const showTags = () => { const n = fields.hashtags ? countTags(`${fields.caption.value} ${fields.hashtags.value}`) : 0, over = n - MOST_TAGS; tagNote.className = over > 0 ? 'note bad' : 'soft'; tagNote.textContent = over > 0 ? `Instagram allows ${MOST_TAGS} hashtags. Remove ${over}.` : `${n} of ${MOST_TAGS} hashtags used`; };
  /** Puts a hashtag in without going over the limit: the last one makes room. */
  const withTag = (tag, first) => { const rest = fields.hashtags.value.split(/\s+/).filter(t => t && t.toLowerCase() !== tag).slice(0, MOST_TAGS - 1); return (first ? [tag, ...rest] : [...rest, tag]).join(' '); };
  const rewrite = h('button', {type: 'button', onclick: safe(async () => { const c = writeCopy({product: p.product, kind: p.kind, name: p.words.main, budget: !!p.budget, affiliate: localStorage.affiliate !== 'no'}); for (const k in fields) fields[k].value = c[k]; showTags(); await keep(); })}, 'Write new captions');
  const label = h('input', {type: 'checkbox', checked: localStorage.affiliate !== 'no', onchange: safe(async e => {
    localStorage.affiliate = e.target.checked ? 'yes' : 'no'; const rest = fields.hashtags.value.replace(/#affiliate\b\s*/gi, '').trim(), d = fields.ytDescription.value.replace(/#affiliate\b[ ]*/gi, '').replace('\nThis video uses affiliate links.', '');
    fields.hashtags.value = e.target.checked ? withTag('#affiliate', true) : rest; fields.ytDescription.value = e.target.checked ? `${d}\nThis video uses affiliate links.` : d; showTags(); await keep();
  })});
  const budget = h('input', {type: 'checkbox', checked: !!p.budget, onchange: safe(async e => {
    const on = e.target.checked; p = await changePost(id, x => ({...x, budget: on})) ?? p;
    for (const k of ['caption', 'ytDescription']) { const plain = fields[k].value.replace(' | under budget', ''); fields[k].value = on ? plain.replace(/ wear$/m, '$& | under budget') : plain; }
    const title = fields.ytTitle.value.replace(' wear under budget', ' wear'); fields.ytTitle.value = (on ? title.replace(' wear', ' wear under budget') : title).slice(0, 100);
    fields.hashtags.value = on ? withTag('#underbudget') : fields.hashtags.value.replace(/#underbudget\b\s*/gi, '').trim(); showTags(); await keep();
  })});

  // ---- checklist ----
  const count = h('p', {role: 'status'}), product = linkIn(p.product);
  const showCount = () => { const n = left(p); count.textContent = n ? `${n} step${n > 1 ? 's' : ''} left` : 'All done. Well done!'; };
  const step = (key, ...kids) => h('li', {}, h('label', {className: 'pick'}, h('input', {type: 'checkbox', 'data-step': key, checked: !!p.tasks[key], onchange: safe(async e => { const on = e.target.checked; p = await changePost(id, x => ({...x, tasks: {...x.tasks, [key]: on}})); showCount(); })}), STEPS.find(([k]) => k === key)[1]), ...kids);
  const wish = h('input', {id: 'wish', type: 'url', value: p.wishlink, placeholder: 'https://', autocomplete: 'off', onchange: safe(async () => { p = await changePost(id, x => ({...x, wishlink: wish.value.trim()})); })});
  showCount();
  const posting = postBox({h, copyButton, share: () => giveFile('2. Share the video, choose Instagram, then Reel', video, true), post: p, video, coverOf: x => coverOf(x), caption: () => `${fields.caption.value}\n\n${fields.hashtags.value}`.trim(), onPosted: x => { p = x; const t = document.querySelector('[data-step=instagram]'); if (t) t.checked = true; showCount(); }});
  return [h('a', {className: 'back', href: '#videos'}, '‹ My videos'), h('h1', {}, p.name), player, giveFile('Share or save the video', video, true),
    again && h('button', {type: 'button', id: 'another', onclick: again}, 'Make it again with a new look'),
    h('h2', {}, 'Cover'), h('p', {}, 'Tap the picture you like best.'), covers, coverSave,
    h('h2', {}, 'Captions'), h('p', {}, 'Written for you. Change anything; it saves by itself.'), box('caption', 'Instagram caption', 8, 1800), box('hashtags', 'Hashtags', 3, 400), (showTags(), tagNote), box('ytTitle', 'YouTube title', 2, 100), box('ytDescription', 'YouTube description', 6, 4000), kept,
    h('label', {className: 'pick'}, label, 'Say that links are affiliate links'), h('label', {className: 'pick'}, budget, 'Budget find (adds "under budget")'), rewrite,
    posting, h('h2', {}, 'Posting checklist'), count,
    h('ol', {className: 'steps'},
      step('saved', h('p', {}, 'Use the two Save buttons above to put the video and cover in Photos.')),
      step('instagram', h('p', {}, 'Ticked for you when the app posts it. By hand: start a new reel, choose the video, add a trending song, paste the caption and choose your cover.'), copyButton('Copy caption and hashtags', () => `${fields.caption.value}\n\n${fields.hashtags.value}`), go('Open Instagram', 'https://www.instagram.com/')),
      step('wishlink', h('p', {}, product ? 'Paste the product link in Wishlink and choose this reel. Then keep your Wishlink here.' : 'No product link was added to this video, so copy it from the shop. Then keep your Wishlink here.'), product && copyButton('Copy product link', () => product), h('label', {htmlFor: 'wish'}, 'Your Wishlink'), wish),
      step('youtube', h('p', {}, 'Tap +, choose the video, then Add sound. Pick a song from Shopping sounds only, so the product tag keeps working.'), copyButton('Copy title', () => fields.ytTitle.value), copyButton('Copy description', () => fields.ytDescription.value), go('Open YouTube', 'https://www.youtube.com/')),
      step('tagged', h('p', {}, 'In Tag products, paste the product link and check that it is exactly the same item.'), product && copyButton('Copy product link', () => product)),
      step('story', h('p', {}, 'On the reel tap Share, then Add to story. Add the Link sticker and paste your Wishlink.'), copyButton('Copy Wishlink', () => wish.value.trim()))),
    h('details', {}, h('summary', {}, 'Test result'), h('pre', {id: 'report'}, p.report), copyButton('Copy result', () => p.report)),
    deleteButton('Delete this video', async () => { await deletePost(id); location.hash = '#videos'; })];
}

// ---- returns ----
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const asDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysLeft = s => Math.round((asDay(s) - today()) / 864e5);
const say = n => n < 0 ? `Date passed ${-n} day${n < -1 ? 's' : ''} ago` : n === 0 ? 'Last day is today' : n === 1 ? 'Last day is tomorrow' : `${n} days left`;

/** A calendar event at 10 AM on the last day, with alerts 2 days before, 1 day before and that morning. */
export function calendar(r, now = new Date()) {
  const esc = t => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'), day = r.day.replaceAll('-', ''), title = esc(`Last day to return: ${r.item}`), size = s => new TextEncoder().encode(s).length;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Reel maker//EN', 'BEGIN:VEVENT', `UID:${r.id}@reel-maker`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${day}T100000`, `DTEND:${day}T103000`, `SUMMARY:${title}`,
    ...['-P2D', '-P1D', 'PT0S'].flatMap(t => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, `TRIGGER:${t}`, 'END:VALARM']), 'END:VEVENT', 'END:VCALENDAR'];
  return lines.flatMap(l => { const out = ['']; for (const c of l) { if (size(out.at(-1) + c) > 73) out.push(' '); out[out.length - 1] += c; } return out; }).join('\r\n') + '\r\n';
}

export async function returnsPage(redraw) {
  const list = await returns(), item = h('input', {id: 'item', maxLength: 80, required: true, autocomplete: 'off'}), day = h('input', {id: 'day', type: 'date', required: true});
  const add = safe(async e => { e.preventDefault(); if (!item.value.trim()) return problem('Type what you need to return.'); await saveReturn({id: newId(), item: item.value.trim(), day: day.value, done: false}); problem(''); await redraw(); });
  return [h('h1', {}, 'Returns'), h('p', {}, 'Add the last return date from your order. The app reminds you; you still place the return in Myntra.'),
    h('form', {onsubmit: add}, h('label', {htmlFor: 'item'}, 'Item'), item, h('label', {htmlFor: 'day'}, 'Last day to return'), day, h('button', {className: 'main'}, 'Add return')),
    h('ul', {className: 'list returns'}, list.map(r => { const n = daysLeft(r.day); return h('li', {}, h('b', {}, r.item), h('p', {className: !r.done && n <= 3 ? 'late' : ''}, `${date(asDay(r.day), {year: 'numeric'})} · ${r.done ? 'Returned' : say(n)}`),
      !r.done && n >= 0 && giveFile('Add phone alerts', new File([calendar(r)], 'return.ics', {type: 'text/calendar'})),
      h('button', {type: 'button', onclick: safe(async () => { await changeReturn(r.id, x => ({...x, done: !x.done})); await redraw(); })}, r.done ? 'Not returned yet' : 'Mark returned'),
      deleteButton('Delete', async () => { await deleteReturn(r.id); await redraw(); })); }))];
}
