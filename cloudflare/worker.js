// SweMaps Cloudflare Worker
// - /api/image-proxy?url=      image proxy
// - /auth/github              GitHub OAuth start  (env: GITHUB_CLIENT_ID)
// - /auth/github/callback      OAuth callback     (env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, APP_URL, SESSION_SECRET)
// - /api/favorites            GET/PUT synced favorites (Bearer token, KV: FAVS)
// - /api/collections          POST {name,cams} -> {id}; GET ?id= -> collection (KV: FAVS)
// - /api/push/subscribe       POST push subscription + watched favorite ids (KV: FAVS)
// - scheduled()              cron: check watched favorites against health.json and send Web Push
// Bindings: FAVS (KV namespace). Vars/secrets: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET,
// SESSION_SECRET, APP_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', ...CORS },
});

const enc = new TextEncoder();
const b64uEncode = bytes => {
  let b = '';
  for (const x of bytes) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64uDecode = s => {
  const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
  const u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
};
const concat = (...arrays) => {
  const len = arrays.reduce((a, x) => a + x.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
};

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function makeToken(secret, login) {
  const payload = b64uEncode(enc.encode(`${login}.${Date.now()}`));
  return `${payload}.${await hmac(secret, payload)}`;
}
async function verifyToken(secret, token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  if (await hmac(secret, payload) !== sig) return null;
  const decoded = new TextDecoder().decode(b64uDecode(payload));
  return decoded.split('.')[0] || null;
}
function bearer(request) {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}
function shortId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map(b => chars[b % chars.length]).join('');
}

async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

// RFC 8291 (aes128gcm) payload encryption for Web Push.
export async function webpushEncrypt(subscription, payload) {
  const uaPublic = b64uDecode(subscription.keys.p256dh);
  const authSecret = b64uDecode(subscription.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdf(shared, authSecret,
    concat(enc.encode('WebPush: info\x00'), uaPublic, asPublic), 32);
  const cek = await hkdf(prk, salt, enc.encode('Content-Encoding: aes128gcm\x00'), 16);
  const nonce = await hkdf(prk, salt, enc.encode('Content-Encoding: nonce\x00'), 12);
  const padded = concat(payload, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded));
  const rs = new Uint8Array([0, 0, 0x10, 0x00]); // record size 4096
  const idlen = new Uint8Array([asPublic.length]);
  return concat(salt, rs, idlen, asPublic, ciphertext);
}

async function vapidHeaders(endpoint, env) {
  const pub = b64uDecode(env.VAPID_PUBLIC_KEY);
  const d = b64uDecode(env.VAPID_PRIVATE_KEY);
  const x = b64uEncode(pub.slice(1, 33)), y = b64uEncode(pub.slice(33, 65));
  const key = await crypto.subtle.importKey('jwk',
    { kty: 'EC', crv: 'P-256', x, y, d: b64uEncode(d) }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const aud = new URL(endpoint).origin;
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64uEncode(enc.encode(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || 'mailto:admin@example.com'
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`)));
  return {
    Authorization: `vapid t=${header}.${claims}.${b64uEncode(sig)}, k=${env.VAPID_PUBLIC_KEY}`,
    TTL: '86400',
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
  };
}

export async function sendWebPush(subscription, payload, env) {
  const body = await webpushEncrypt(subscription, payload);
  const headers = await vapidHeaders(subscription.endpoint, env);
  return fetch(subscription.endpoint, { method: 'POST', headers, body });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    // --- image proxy ---
    if (url.pathname === '/api/image-proxy') {
      const target = url.searchParams.get('url');
      if (!target || !/^https?:\/\//i.test(target)) return new Response('Bad url', { status: 400 });
      const upstream = await fetch(target, { headers: { 'User-Agent': 'SweMapsProxy/1.0' } });
      const headers = new Headers(upstream.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cache-Control', 'public, max-age=120');
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    // --- GitHub OAuth ---
    if (url.pathname === '/auth/github') {
      if (!env.GITHUB_CLIENT_ID) return json({ error: 'GITHUB_CLIENT_ID not configured' }, 500);
      const p = new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        redirect_uri: `${url.origin}/auth/github/callback`,
        scope: 'read:user',
        state: crypto.randomUUID(),
      });
      return Response.redirect(`https://github.com/login/oauth/authorize?${p}`, 302);
    }
    if (url.pathname === '/auth/github/callback') {
      const code = url.searchParams.get('code');
      if (!code || !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return json({ error: 'OAuth not configured' }, 500);
      const tr = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
      });
      const td = await tr.json();
      if (!td.access_token) return json({ error: 'token exchange failed' }, 400);
      const ur = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${td.access_token}`, 'User-Agent': 'SweMapsWorker/1.0', Accept: 'application/vnd.github+json' },
      });
      const user = await ur.json();
      if (!user.login) return json({ error: 'user lookup failed' }, 400);
      const token = await makeToken(env.SESSION_SECRET || 'dev-secret', user.login);
      const app = env.APP_URL || url.origin;
      return Response.redirect(`${app}/#sync=${token}&user=${encodeURIComponent(user.login)}`, 302);
    }

    // --- synced favorites ---
    if (url.pathname === '/api/favorites') {
      const login = await verifyToken(env.SESSION_SECRET || 'dev-secret', bearer(request));
      if (!login) return json({ error: 'unauthorized' }, 401);
      const key = `fav:${login}`;
      if (request.method === 'GET') return json({ user: login, favorites: (await env.FAVS.get(key, 'json')) || [] });
      if (request.method === 'PUT') {
        const body = await request.json().catch(() => null);
        if (!body || !Array.isArray(body.favorites)) return json({ error: 'favorites[] required' }, 400);
        await env.FAVS.put(key, JSON.stringify(body.favorites.slice(0, 500)));
        return json({ ok: true, count: Math.min(body.favorites.length, 500) });
      }
      return json({ error: 'method not allowed' }, 405);
    }

    // --- shared collections ---
    if (url.pathname === '/api/collections') {
      if (request.method === 'POST') {
        const body = await request.json().catch(() => null);
        if (!body || !Array.isArray(body.cams)) return json({ error: 'cams[] required' }, 400);
        const id = shortId();
        await env.FAVS.put(`col:${id}`, JSON.stringify({ name: String(body.name || 'Samling').slice(0, 80), cams: body.cams.slice(0, 500), createdAt: Date.now() }), { expirationTtl: 60 * 60 * 24 * 180 });
        return json({ id });
      }
      if (request.method === 'GET') {
        const id = String(url.searchParams.get('id') || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
        if (!id) return json({ error: 'id required' }, 400);
        const col = await env.FAVS.get(`col:${id}`, 'json');
        return col ? json({ id, ...col }) : json({ error: 'not found' }, 404);
      }
      return json({ error: 'method not allowed' }, 405);
    }

    // --- push subscription registry ---
    if (url.pathname === '/api/push/subscribe' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || !body.endpoint) return json({ error: 'endpoint required' }, 400);
      const id = (await hmac('pushid', body.endpoint)).slice(0, 24);
      const rec = {
        endpoint: body.endpoint, keys: body.keys || {},
        favIds: Array.isArray(body.favIds) ? body.favIds.slice(0, 200) : [],
        savedAt: Date.now(),
      };
      await env.FAVS.put(`push:${id}`, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 90 });
      return json({ ok: true, id });
    }

    return new Response('SweMaps worker', { status: 200, headers: CORS });
  },

  // Cron: check watched favorites against health.json and send Web Push.
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const app = String(env.APP_URL || '').replace(/\/+$/, '');
      if (!app || !env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) return;
      let health = {};
      try {
        const r = await fetch(`${app}/data/health.json`, { cf: { cacheTtl: 300 } });
        health = ((await r.json()).cams) || {};
      } catch (_) { return; }
      let cursor, pages = 0;
      do {
        const list = await env.FAVS.list({ prefix: 'push:', cursor });
        cursor = list.cursor;
        for (const k of list.keys) {
          const sub = await env.FAVS.get(k.name, 'json');
          if (!sub || !sub.endpoint || !sub.favIds?.length) continue;
          const broken = sub.favIds.filter(id => health[id] && health[id].ok === false);
          if (!broken.length) continue;
          const payload = enc.encode(JSON.stringify({
            title: 'SweMaps',
            body: `${broken.length} bevakad(e) kamera(or) svarar inte`,
            url: `${app}/`,
          }));
          try {
            const res = await sendWebPush(sub, payload, env);
            if (res.status === 404 || res.status === 410) await env.FAVS.delete(k.name);
          } catch (_) {}
        }
        pages++;
      } while (cursor && pages < 10);
    })());
  }
};
