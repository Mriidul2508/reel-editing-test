// The private code and calls to the posting helper. The key below is the public one; it opens nothing without the code.
const BASE = 'https://camyppalpeypcchvzfmm.supabase.co', KEY = 'sb_publishable_sgZCmmXn2bquchtn-vRsnA_1OI5zVBy';
const offline = () => new Error('Could not reach the posting helper. Check the internet. If it was not used for a week, it may need restarting in Supabase.');
export const unlocked = () => !!localStorage.code;
export const lock = () => { localStorage.removeItem('code'); };
localStorage.removeItem('session');

export async function call(action, body = {}) {
  if (!unlocked()) throw new Error('Enter the private code first, in Settings.');
  let r, d;
  try { r = await fetch(`${BASE}/functions/v1/studio`, {method: 'POST', headers: {apikey: KEY, 'x-code': localStorage.code, 'Content-Type': 'application/json'}, body: JSON.stringify({...body, action})}); d = await r.json(); } catch { throw offline(); }
  if (r.status === 401) lock();
  if (!r.ok) throw new Error(d.error || d.message || 'The posting helper did not answer. Try again.');
  return d;
}
/** Keeps the code on this phone only if the helper accepts it. */
export async function unlock(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!code) throw new Error('Enter the private code.');
  localStorage.code = code; try { await call('status'); } catch (e) { lock(); throw e; }
}
const send = (url, blob, progress) => new Promise((ok, bad) => {
  const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('Content-Type', blob.type);
  x.upload.onprogress = e => e.lengthComputable && progress(e.loaded / e.total);
  x.onload = () => x.status < 300 ? ok() : bad(new Error('The video did not upload. Nothing was posted.')); x.onerror = () => bad(new Error('The upload was interrupted. Nothing was posted.')); x.send(blob);
});
/** Uploads and asks for the post. keep(jobId) is called before Instagram is asked, so the result is never lost. */
export async function startPost({video, cover, caption, song, keep, say}) {
  if (video.size > 50e6) throw new Error('This video is over 50 MB. Post it by hand with the steps below.');
  say('Starting'); const b = await call('begin');
  await send(b.cover, cover, () => {}); await send(b.video, video, n => say(`Uploading ${Math.round(n * 100)}%`));
  await keep(b.job); say('Sending to Instagram');
  return call('post', {job: b.job, caption, song});
}
