# SweMaps Worker – deployment

Cloudflare Worker for cloud sync, shared collections and Web Push.

## Endpoints

| Path | Method | Purpose |
|---|---|---|
| `/api/image-proxy?url=` | GET | Image proxy |
| `/auth/github` | GET | Start GitHub OAuth |
| `/auth/github/callback` | GET | OAuth callback → app with `#sync=<token>` |
| `/api/favorites` | GET/PUT | Synced favorites (Bearer token) |
| `/api/collections` | POST/GET | Shared collections (`{name,cams}` → id) |
| `/api/push/subscribe` | POST | Register push subscription + watched favorite ids |
| cron (`0 */6 * * *`) | – | Checks watched favorites against `health.json` and sends Web Push for broken cameras |

## Setup

1. **Create the KV namespace**
   ```bash
   cd cloudflare
   npx wrangler login
   npx wrangler kv namespace create FAVS
   ```
   Paste the returned id into `wrangler.toml` (`[[kv_namespaces]] id`).

2. **GitHub OAuth app** (GitHub → Settings → Developer settings → OAuth Apps → New)
   - Homepage URL: `https://thashamans-hub.github.io/swemaps`
   - Callback URL: `https://<your-worker>.<subdomain>.workers.dev/auth/github/callback`

3. **Secrets**
   ```bash
   npx wrangler secret put GITHUB_CLIENT_ID
   npx wrangler secret put GITHUB_CLIENT_SECRET
   npx wrangler secret put SESSION_SECRET      # e.g. openssl rand -hex 32
   npx wrangler secret put VAPID_PRIVATE_KEY   # from cloudflare/.dev.vars (NOT committed)
   ```

4. **Deploy**
   ```bash
   npx wrangler deploy
   ```
   The cron trigger is deployed with the worker.

5. **Connect the app**: open SweMaps → Favorites panel → paste the worker URL into "Worker-URL" → click "Logga in med GitHub".

## VAPID keys

The Web Push key pair:
- Public key is in `index.html` (`<meta name="swemaps-vapid">`) and `wrangler.toml`.
- Private key lives only in `cloudflare/.dev.vars` (gitignored) and as the `VAPID_PRIVATE_KEY` secret.

If you rotate the keys, regenerate the pair, update the meta tag, `wrangler.toml` and the secret.

## Local development

```bash
npx wrangler dev
node test-webpush.mjs   # RFC 8291 encryption round-trip test
```
