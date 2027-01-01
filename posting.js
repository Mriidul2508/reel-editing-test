// Settings (private code, Instagram, songs) and the Approve and post box.
import {call, lock, startPost, unlock, unlocked} from './cloud.js?v=34e15b3f';
import {MOST_TAGS, countTags} from './words.js?v=34e15b3f';
import {changePost} from './store.js?v=34e15b3f';

const wait = ms => new Promise(r => setTimeout(r, ms));
let playing = null;
const stopSound = () => { playing?.pause(); playing = null; };

const plain = t => String(t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** True when every word typed is in the song's name or singer. Instagram also returns songs that only feel similar. */
export const isMatch = (song, query) => { const has = new Set(plain(`${song.title} ${song.artist}`)), want = plain(query); return want.length > 0 && want.every(w => has.has(w)); };

export function postBox({h, copyButton, share, post, video, coverOf, caption, onPosted}) {
  const box = h('div', {className: 'post'}), say = h('p', {role: 'status'}); let p = post, alive = () => box.isConnected, all = [], at = 0, name = '';
  const keep = async change => { p = await changePost(p.id, x => ({...x, ...change})) ?? p; };
  const draw = (...kids) => box.replaceChildren(h('h2', {}, 'Post to Instagram'), ...kids.flat().filter(Boolean));
  const again = text => [h('p', {className: 'note bad', role: 'alert'}, text)];

  async function follow(job) {
    draw(say); const from = Date.now();
    while (true) {
      let r; try { r = await call('check', {job}); } catch (e) { if (Date.now() - from > 15e3) return draw(again(e.message), h('button', {type: 'button', onclick: () => follow(job)}, 'Check again')); r = {status: 'processing'}; }
      if (r.status === 'posted') { await keep({job: null, posted: r.link || 'yes', tasks: {...p.tasks, instagram: true}}); onPosted(p); return ready(); }
      if (r.status === 'failed' || r.status === 'new') { await keep({job: null}); return ready(r.error || 'The upload did not finish. Nothing was posted.'); }
      if (r.status === 'unknown') { await keep({job: null, doubt: true}); return ready(); }
      say.textContent = 'Instagram is preparing the reel. Keep this page open.';
      await wait(5000); if (!alive()) return;
    }
  }
  const song = () => all[at];
  function choose(error) {
    let sure = false;
    const pick = h('select', {id: 'song', onchange: e => { at = Number(e.target.value); if (at === -2) { at = all.length ? 0 : -1; byHand(); } }}, all.map((s, i) => h('option', {value: i, selected: i === at}, s.artist ? `${s.title} - ${s.artist}` : s.title)), h('option', {value: -1, selected: at < 0}, 'No song'), h('option', {value: -2}, 'Any other song (add it in Instagram)'));
    const go = h('button', {type: 'button', className: 'main', onclick: async () => {
      if (!sure) { sure = true; go.textContent = `Tap again to post to @${name}`; setTimeout(() => { sure = false; go.textContent = 'Approve and post'; }, 5000); return; }
      if (countTags(caption()) > MOST_TAGS) return choose(`Instagram allows ${MOST_TAGS} hashtags. Remove some above, then try again.`);
      const used = song(); draw(say); let job = '';
      try { await startPost({video, cover: coverOf(p), caption: caption(), song: used?.audio_id, say: t => { say.textContent = t; }, keep: async j => { job = j; await keep({job: j, doubt: false}); }}); await follow(job); }
      catch (e) { if (job) return follow(job); ready(e.message); }        // the request may have arrived, so ask before offering another try
    }}, 'Approve and post');
    draw(error && again(error), h('label', {htmlFor: 'song'}, 'Song'), pick,
      !all.length && h('p', {}, 'Your song list is empty, so the reel would have no sound. ', h('a', {href: '#settings'}, 'Add songs in Settings')),
      h('p', {}, 'Uses the caption, hashtags and cover chosen on this page. You cannot hear the song on the reel before it is posted.'), go);
  }
  /** Apps cannot attach most famous songs, but the creator can, inside Instagram. */
  function byHand() {
    const song = h('input', {id: 'own', maxLength: 100, autocomplete: 'off', placeholder: 'For example, Apna Bana Le'});
    draw(h('p', {}, 'Instagram has far more songs inside its own app. You add the song there, and the rest is ready.'),
      h('label', {htmlFor: 'own'}, 'Song name'), song, copyButton('1. Copy the song name', () => song.value.trim()), h('p', {}, 'Your phone remembers one copied text at a time. Paste the song name in Instagram first, then come back here for the caption.'), share(), copyButton('3. Copy caption and hashtags', caption),
      h('button', {type: 'button', onclick: async () => { await keep({posted: 'yes', tasks: {...p.tasks, instagram: true}}); onPosted(p); ready(); }}, 'I posted it'), h('button', {type: 'button', onclick: () => choose()}, 'Back to automatic posting'));
  }
  async function ready(error) {
    if (p.posted) return draw(h('p', {className: 'note good'}, 'Posted on Instagram.'), p.posted !== 'yes' && h('a', {className: 'button', href: p.posted, target: '_blank', rel: 'noopener'}, 'Open the reel'));
    if (p.doubt) return draw(again('Instagram did not confirm this post, so it may already be live. Look at your profile first.'),
      h('button', {type: 'button', onclick: async () => { await keep({doubt: false, posted: 'yes', tasks: {...p.tasks, instagram: true}}); onPosted(p); ready(); }}, 'It is posted'), h('button', {type: 'button', onclick: async () => { await keep({doubt: false}); ready(); }}, 'It is not there'));
    if (!unlocked()) return draw(h('p', {}, 'Enter the private code in Settings to post from here, or use the steps below.'), h('a', {className: 'button', href: '#settings'}, 'Open Settings'));
    draw(h('p', {role: 'status'}, 'Loading'));
    try {
      const s = await call('status'); name = s.username;
      if (!s.connected || s.days < 0) return draw(h('p', {}, s.connected ? 'The Instagram connection has expired.' : 'Instagram is not connected yet.'), h('a', {className: 'button', href: '#settings'}, 'Open Settings'));
      all = s.songs; at = all.length ? 0 : -1; choose(error);
    } catch (e) { draw(again(error || e.message), h('button', {type: 'button', onclick: () => ready()}, 'Try again')); }
  }
  if (p.job) setTimeout(() => follow(p.job)); else ready();
  return box;
}

export async function settingsPage(h, redraw, copyButton) {
  const say = h('p', {role: 'alert', className: 'note bad', hidden: true}), tell = t => { say.textContent = t; say.hidden = !t; };
  const safe = work => async e => { e?.preventDefault(); const b = e?.submitter ?? e?.currentTarget; if (b) b.disabled = true; tell(''); try { await work(); } catch (x) { tell(x.message); } finally { if (b) b.disabled = false; } };
  const title = h('h1', {}, 'Settings');
  if (!unlocked()) {
    const code = h('input', {id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, required: true});
    return [title, h('p', {}, 'Enter the private code once to post reels from this phone. Making videos works without it.'), say, h('form', {onsubmit: safe(async () => { await unlock(code.value); await redraw(); })}, h('label', {htmlFor: 'code'}, 'Private code'), code, h('button', {className: 'main'}, 'Unlock posting'))];
  }
  const out = h('button', {type: 'button', onclick: () => { lock(); redraw(); }}, 'Lock posting on this phone');
  let s; try { s = await call('status'); } catch (e) { tell(e.message); return [title, say, h('button', {type: 'button', onclick: redraw}, 'Try again'), out]; }

  const token = h('input', {id: 'token', type: 'password', autocomplete: 'off', required: true}), which = h('div');
  const connect = async igId => { const r = await call('connect', {token: token.value.trim(), igId}); if (!r.choose) return redraw(); which.replaceChildren(h('p', {}, 'Which account?'), ...r.choose.map(a => h('button', {type: 'button', onclick: safe(() => connect(a.id))}, `@${a.username}`))); };
  const form = h('form', {onsubmit: safe(() => connect())}, h('label', {htmlFor: 'token'}, 'Access token from Graph API Explorer'), token, h('button', {className: 'main'}, 'Connect Instagram'), which);

  const mine = h('ul', {className: 'list'}), found = h('ul', {className: 'list'}), note = h('p', {role: 'status', hidden: true}), q = h('input', {id: 'q', maxLength: 80, autocomplete: 'off', placeholder: 'Singer, song or mood'});
  const has = id => s.songs.some(x => x.audio_id === id), label = x => h('span', {className: 'song'}, h('b', {}, x.title), x.artist);
  const drawMine = () => mine.replaceChildren(...s.songs.map(x => h('li', {className: 'row'}, label(x), h('button', {type: 'button', 'aria-label': `Remove ${x.title}`, onclick: safe(async () => { s.songs = (await call('removeSong', {audio_id: x.audio_id})).songs; drawMine(); })}, 'Remove'))));
  const listen = x => x.preview ? h('button', {type: 'button', 'aria-label': `Play ${x.title}`, onclick: e => { const b = e.currentTarget, same = playing?.src === x.preview; document.querySelectorAll('.play').forEach(o => { o.textContent = 'Play'; }); stopSound(); if (same) return; playing = new Audio(x.preview); playing.onended = () => { b.textContent = 'Play'; playing = null; }; playing.play().then(() => { b.textContent = 'Stop'; }, () => tell('This song did not play. Try another.')); }, className: 'play'}, 'Play')
    : x.open && h('a', {className: 'button', href: x.open, target: '_blank', rel: 'noopener'}, 'Listen');
  const search = safe(async () => { stopSound(); const asked = q.value.trim(), r = await call('search', {q: asked}), exact = r.songs.filter(x => isMatch(x, asked)), list = [...exact, ...r.songs.filter(x => !exact.includes(x))]; note.hidden = !asked; note.className = `note ${exact.length ? 'good' : 'bad'}`; note.textContent = exact.length ? 'Found. Check the singer, because covers can have the same name.' : `"${asked}" is not in the songs Instagram gives to apps. Check the spelling. The songs below are different ones. To use the exact song, open your video and choose "Any other song".`; found.replaceChildren(...list.map(songRow)); if (!r.songs.length) found.append(h('li', {}, 'Nothing found. Try another word.')); });
  const songRow = x => { const add = h('button', {type: 'button', disabled: has(x.audio_id), 'aria-label': `Add ${x.title}`, onclick: safe(async () => { s.songs = (await call('addSong', x)).songs; drawMine(); add.textContent = 'Added'; setTimeout(() => { add.disabled = true; }); })}, has(x.audio_id) ? 'Added' : 'Add'); return h('li', {className: 'row'}, label(x), listen(x), add); };
  const hot = h('ul', {className: 'list'}), hotNote = h('p', {role: 'status', hidden: true});
  const trending = safe(async () => {
    stopSound(); hotNote.hidden = false; hotNote.className = ''; hotNote.textContent = 'Checking which songs can be posted. This takes a few seconds.'; hot.replaceChildren();
    let r; try { r = await call('trending'); } catch (e) { hotNote.hidden = true; throw new Error(e.message === 'Unknown action.' ? 'The trending list is not online yet.' : e.message); }
    const can = r.songs.filter(x => x.match), cannot = r.songs.filter(x => !x.match);
    hotNote.textContent = `${r.source}: ${can.length} of ${r.songs.length} can be posted automatically. For the others, copy the name and choose "Any other song" on your video.`;
    hot.replaceChildren(...can.map(x => songRow(x.match)), ...cannot.map(x => h('li', {className: 'row'}, label(x), copyButton('Copy name', () => `${x.title} ${x.artist}`.trim()))));
  });
  drawMine();
  return [title, say, h('h2', {}, 'Instagram'),
    s.connected ? h('p', {className: `note ${s.days < 7 ? 'bad' : 'good'}`}, s.days < 0 ? 'The connection has expired. Connect again.' : `Connected to @${s.username}. Connect again within ${s.days} days.`) : h('p', {}, 'Not connected yet.'),
    s.connected && s.days >= 7 ? h('details', {}, h('summary', {}, 'Connect again'), form) : form,
    s.connected && [h('h2', {}, 'My songs'), h('p', {}, 'Add 10 to 15 songs. Each reel starts with the one that has waited longest. Instagram allows only some songs here, so many famous ones are missing.'), mine,
      h('button', {type: 'button', onclick: trending}, 'Show songs trending in India'), hotNote, hot,
      h('form', {onsubmit: search}, h('label', {htmlFor: 'q'}, 'Find songs'), q, h('button', {}, 'Search')), note, found].flat(),
    h('h2', {}, 'This phone'), out].flat();
}
export const leaveSettings = stopSound;
