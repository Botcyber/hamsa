// Sends queued notifications to Android devices through FCM HTTP v1.
// No-ops cleanly while no service account is configured.
import crypto from 'node:crypto';

const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const KEY = process.env.PUSH_KEY;
const RAW = process.env.FCM_SERVICE_ACCOUNT || '';

if (!URL || !ANON || !KEY) { console.error('missing supabase env'); process.exit(1); }
if (!RAW.trim()) { console.log('no FCM_SERVICE_ACCOUNT secret yet, nothing to do'); process.exit(0); }

let sa;
try { sa = JSON.parse(RAW); } catch (e) { console.error('FCM_SERVICE_ACCOUNT is not valid json'); process.exit(1); }
if (!sa.client_email || !sa.private_key || !sa.project_id) { console.error('service account missing client_email/private_key/project_id'); process.exit(1); }

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + claim);
  const jwt = header + '.' + claim + '.' + b64url(signer.sign(sa.private_key));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt })
  });
  const j = await res.json();
  if (!res.ok) throw new Error('oauth ' + res.status + ' ' + JSON.stringify(j).slice(0, 200));
  return j.access_token;
}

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

const token = await accessToken();
const due = (await rpc('fcm_due', { p_key: KEY, p_limit: 100 })) || [];
const done = [];
const dead = [];

for (const item of due) {
  for (const dev of item.tokens || []) {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token: dev,
          notification: { title: item.title || 'همسة', body: item.body || '' },
          data: { link: item.link || '/#/notifications' },
          android: { priority: 'HIGH', notification: { channel_id: 'hamsa', default_sound: true } }
        }
      })
    });
    if (!res.ok) {
      const t = await res.text();
      if (res.status === 404 || res.status === 400 && t.includes('UNREGISTERED')) dead.push(dev);
      else console.log('fcm failed', res.status, t.slice(0, 160));
    }
  }
  done.push(item.id);
}

if (done.length) await rpc('fcm_done', { p_key: KEY, p_ids: done, p_dead: dead.length ? dead : null });
console.log('fcm pending', due.length, 'handled', done.length, 'dead tokens', dead.length);
