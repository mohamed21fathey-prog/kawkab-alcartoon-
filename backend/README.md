# Kawkab Al Cartoon backend foundation

This is source code for the Cloudflare Workers + D1 backend. The owner has created a Cloudflare Worker named `kawkab-alcartoon-api` and attached the D1 database `kawkab-cartoon-db` to the Worker using binding `DB`. This does **not** mean the source has been deployed or the database schema has been applied.

## Implemented in this branch
- `backend/worker.js`: API health check, login, session inspection/logout, private project listing/creation/update/deletion, and admin identity check.
- PBKDF2-SHA-256 password verification; random session tokens are stored only as SHA-256 hashes.
- Secure, HttpOnly, SameSite=Strict session cookies; CSRF token and exact-origin checks for state-changing requests.
- Login throttling backed by hashed account/IP identifiers in D1.
- Project queries and updates/deletions are scoped to the authenticated user.
- JSON request bodies are capped at 128 KiB; storyboard JSON has a separate 100 KiB UTF-8 limit.
- Public registration is intentionally disabled until email verification and abuse controls are implemented.
- `backend/hash_password.py` creates a password hash for a manually provisioned first administrator.
- `wrangler.toml` is configured for Worker `kawkab-alcartoon-api`, D1 database `kawkab-cartoon-db`, and the current Vercel site origin.

## Not implemented / not live
- The Worker source in this repository has not yet been deployed to Cloudflare.
- The D1 schema has not been verified/applied by this repository workflow.
- No admin account exists until securely provisioned.
- No email/SMS delivery, public signup, password reset, payments, wallet crediting, uploads, video generation, TTS, or admin dashboard UI.
- No paid APIs or KIE.ai integration.

## Deployment and integration gates
1. Confirm the Cloudflare free-plan quotas and commercial-use terms in the owner's account.
2. Verify that D1 database `kawkab-cartoon-db` is empty before applying the initial schema. Never overwrite or initialize an existing database without inspecting it and reviewing a migration plan.
3. The D1 binding name in Cloudflare and Wrangler must remain exactly `DB`; the database ID is configured in `wrangler.toml`.
4. `ALLOWED_ORIGIN` is currently `https://kawkab-alcartoon.vercel.app`.
5. Deploy only to a preview/test environment first, then test health, authentication, CSRF, account isolation, expiry, throttling, and error handling.
6. Do not connect customer-facing login/session features while the API is on `workers.dev` and the frontend remains on Vercel: these are cross-site origins and the current `SameSite=Strict` cookies will not work reliably. First provide a same-site API route/domain, then test browser cookie behavior.
7. Merge and production deployment require the owner's separate explicit approval.

## Password hash generation
Run locally in a trusted terminal:

```sh
python backend/hash_password.py
```

The script prompts for a password and prints a PBKDF2-SHA-256 hash. Keep the output private; never commit it or send it in chat.

## Free-first limits
The API uses D1 for persistence. Free-tier quotas, commercial-use terms, and request limits can change and must be confirmed in the Cloudflare account. This source code alone does not create a live service or guarantee free operation at every traffic level.
