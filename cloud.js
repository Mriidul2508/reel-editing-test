// Login and calls to the posting helper. The key below is the public one; it opens nothing without a login.
const BASE = 'https://camyppalpeypcchvzfmm.supabase.co', KEY = 'sb_publishable_sgZCmmXn2bquchtn-vRsnA_1OI5zVBy';
const read = () => { try { return JSON.parse(localStorage.session || 'null'); } catch { return null; } };
const offline = () => new Error('Could not reach the posting helper. Check the internet. If it was not used for a week, it may need restarting in Supabase.');
export const loggedIn = () => !!read();
export const logOut = () => { localStorage.removeItem('session'); };

async function auth(kind, body) {
  let r, d; try { r = await fetch(`${BASE}/auth/v1/token?grant_type=${kind}`, {method: 'POST', headers: {apikey: KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}); d = await r.json(); } catch { throw offline(); }
  if (!r.ok) { if (kind === 'refresh_token' && r.status < 500) logOut(); throw new Error(kind === 'password' && r.status === 400 ? 'The email or password is not right.' : r.status >= 500 ? offline().message : 'Log in again in Settings.'); }
  localStorage.session = JSON.stringify({access: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in - 60) * 1000});
}
export const logIn = (email, password) => auth('password', {email, password});
let renewing = null;
async function access() {
  const s = read(); if (!s) throw new Error('Log in first, in Settings.');
  if (Date.now() > s.until) await (renewing ??= auth('refresh_token', {refresh_token: s.refresh}).finally(() => { renewing = null; }));
  return read().access;
}
export async function call(action, body = {}) {
  const token = await access(); let r, d;
  try { r = await fetch(`${BASE}/functions/v1/studio`, {method: 'POST', headers: {apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify({...body, action})}); d = await r.json(); } catch { throw offline(); }
  if (r.status === 401) logOut();
  if (!r.ok) throw new Error(d.error || d.message || 'The posting helper did not answer. Try again.');
  return d;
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
