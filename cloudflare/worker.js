// SweMaps Cloudflare Worker
// - /api/image-proxy?url=      image proxy (existing)
// - /auth/github              GitHub OAuth start  (env: GITHUB_CLIENT_ID)
// - /auth/github/callback      OAuth callback     (env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, APP_URL, SESSION_SECRET)
// - /api/favorites            GET/PUT synced favorites (Bearer token, KV: FAVS)
// - /api/collections          POST {name,cams} -> {id}; GET ?id= -> collection (KV: FAVS)
// - /api/push/subscribe       POST push subscription (KV: FAVS, for future web-push sending)
// Bindings: FAVS (KV namespace). Secrets: see above.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', ...CORS },
});

function b64url(str) {
  let b = '';
  for (const ch of new TextEncoder().encode(str)) b += String.fromCharCode(ch);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function makeToken(secret, login) {
  const payload = b64url(`${login}.${Date.now()}`);
  return `${payload}.${await hmac(secret, payload)}`;
}
async function verifyToken(secret, token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  if (await hmac(secret, payload) !== sig) return null;
  const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
  const login = decoded.split('.')[0];
  return login || null;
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
      await env.FAVS.put(`push:${id}`, JSON.stringify({ ...body, savedAt: Date.now() }), { expirationTtl: 60 * 60 * 24 * 90 });
      return json({ ok: true, id });
    }

    return new Response('SweMaps worker', { status: 200, headers: CORS });
  }
};
