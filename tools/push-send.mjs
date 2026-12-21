// Sends queued web pushes. Runs from GitHub Actions on a schedule; free tier, no server.
import webpush from 'web-push';

const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const KEY = process.env.PUSH_KEY;
const VAPID_PUBLIC = process.env.VAPID_PUBLIC;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:hamsa@hamsaapp.duckdns.org';

if (!URL || !ANON || !KEY || !VAPID_PUBLIC || !VAPID_PRIVATE) {
  console.error('missing env');
  process.exit(1);
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

async function rpc(name, body) {
  const res = await fetch(`${URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: 'Bearer ' + ANON },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(name + ' ' + res.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}

const due = (await rpc('push_due', { p_key: KEY, p_limit: 100 })) || [];
const done = [];
const dead = [];

for (const item of due) {
  for (const sub of item.subs || []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: item.title, body: item.body, link: item.link })
      );
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(sub.endpoint);
      else console.log('send failed', e.statusCode || e.message);
    }
  }
  done.push(item.id);
}

if (done.length) await rpc('push_done', { p_key: KEY, p_ids: done, p_dead: dead.length ? dead : null });
console.log('pending', due.length, 'handled', done.length, 'dead subs', dead.length);
