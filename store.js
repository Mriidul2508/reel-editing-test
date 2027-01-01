// Videos, captions, checklists and return dates, kept on this phone only.
const open = () => new Promise((ok, bad) => {
  const r = indexedDB.open('reel-posts', 1);
  r.onupgradeneeded = () => { for (const s of ['posts', 'videos', 'returns']) r.result.createObjectStore(s, {keyPath: 'id'}); };
  r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
});
async function run(stores, mode, work) {
  const d = await open();
  try {
    return await new Promise((ok, bad) => {
      const t = d.transaction(stores, mode); let out;
      const fail = () => bad(t.error?.name === 'QuotaExceededError' ? new Error('This phone is out of space. Delete old videos here or free some storage.') : t.error ?? new Error('Could not save on this phone.'));
      work(t, v => { out = v; }); t.oncomplete = () => ok(out); t.onerror = t.onabort = fail;
    });
  } finally { d.close(); }
}
const all = s => run([s], 'readonly', (t, done) => { t.objectStore(s).getAll().onsuccess = e => done(e.target.result); });
const get = (s, id) => run([s], 'readonly', (t, done) => { t.objectStore(s).get(id).onsuccess = e => done(e.target.result); });
// Reads and writes in one step, so two quick taps cannot undo each other.
const patch = (s, id, change) => run([s], 'readwrite', (t, done) => { const o = t.objectStore(s); o.get(id).onsuccess = e => { if (!e.target.result) return; const row = change(e.target.result); o.put(row); done(row); }; });
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const posts = async () => (await all('posts')).sort((a, b) => b.created - a.created);
export const getPost = id => get('posts', id);
export const changePost = (id, change) => patch('posts', id, change);
export const getVideo = async id => (await get('videos', id))?.data;
export const savePost = (post, data) => run(['posts', 'videos'], 'readwrite', t => { t.objectStore('posts').put(post); t.objectStore('videos').put({id: post.id, data}); });
export const deletePost = id => run(['posts', 'videos'], 'readwrite', t => { t.objectStore('posts').delete(id); t.objectStore('videos').delete(id); });

export const returns = async () => (await all('returns')).sort((a, b) => a.done - b.done || a.day.localeCompare(b.day));
export const saveReturn = r => run(['returns'], 'readwrite', t => { t.objectStore('returns').put(r); });
export const changeReturn = (id, change) => patch('returns', id, change);
export const deleteReturn = id => run(['returns'], 'readwrite', t => { t.objectStore('returns').delete(id); });
