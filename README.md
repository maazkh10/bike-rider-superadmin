# bike-rider-superadmin

React JS + Vite website for the dedicated `/api/superuser` backend. Built from the 15 November 2026 API handoff and checked against backend branch `maaz`, revision `5476808`. This is separate from the mobile ADMIN customer app.

## Run locally

```sh
npm ci
npm run dev
```

Open the HTTPS localhost URL printed by Vite (normally `https://127.0.0.1:5173`). Development uses a self-signed certificate: the computer owner must trust the local certificate themselves. Secure cookies require HTTPS. The backend must allow the exact browser origin, including port. Copy `.env.example` to `.env` to change the server-side `API_PROXY_TARGET`; restart Vite after changing it. No frontend password/token environment variables are required.

Requests use `/api/superuser`, and the development proxy forwards them to Render. Browser Origin is preserved. Do not rewrite Origin, disable CSRF, or put mobile JWTs into this app to bypass a configuration problem.

## Features

- Fixed operator account login, server-side cookie sessions, CSRF header, session restoration and logout.
- Real backend counts, search, verification filters and pagination.
- Rider account/contact/status, masked identity and bank fields, optional address.
- Explicit approve/remove decisions, mandatory review reason, optimistic version checks and refreshed audit history.
- Disabled account protection, loading/empty/error states, request timeouts, mobile layout and keyboard-accessible review dialog.
- No rider data, passwords or session bearer values are persisted in browser storage. No production fixture data is bundled.

Only the backend decides eligibility and authorization. Approval allows future dispatch through the verified-rider filter; it does not guarantee a ride, change availability, cancel active rides, approve payment accounts, or validate documents with government/bank providers. The documented API has document numbers only, not document images. No image upload API is invented here.

## Production hosting

```sh
npm run build
```

Serve `dist/` through an HTTPS reverse proxy. `npm run preview` is a static build preview, not a production API proxy. An Nginx location example is in `deploy/nginx.conf.example`; incorporate it into an existing HTTPS host, set its absolute build root, and configure the host's certificate normally. The API path must reach the Java backend and preserve Origin/cookies. Do not cache the API. Prefer the same-origin proxy rather than third-party cross-site cookies.

Backend owner setup (not applied by this frontend):

1. Deploy the reviewed Super Admin backend changes and rehearse/apply the matching production V3 migration, preserving the current database/payment/push settings. New email changes may also require V4; follow the backend migration history.
2. Set `SUPERUSER_USERNAME_1`, `SUPERUSER_PASSWORD_HASH_1`, `SUPERUSER_USERNAME_2`, `SUPERUSER_PASSWORD_HASH_2` to the two distinct operator identities and locally generated BCrypt password hashes (cost 10–14).
3. Set `SUPERUSER_ALLOWED_ORIGINS` to the exact HTTPS frontend origin(s), no wildcard; use `SUPERUSER_COOKIE_SAME_SITE=Strict` for same-origin proxy deployment.
4. Enable `SUPERUSER_ENABLED=true` after configuration/migration review.
5. Sign in using an operator account, not a mobile customer ADMIN or RIDER login.

Never put operator passwords, BCrypt hashes, service-account keys or backend secrets in React code or `VITE_*` variables.

## Validation and limits

Production build passed. Browser checks against a separate temporary local API fixture covered login, review fields, confirmation reason, verified status and history updates. Fixtures are not part of this project. Real Render validation initially timed out and owner login/configuration is still required. These checks are not proof of a deployed working session or a real rider decision.

Live acceptance: owner signs in over HTTPS; compare counts/detail with authorized backend records; confirm ordinary customer login is denied; review an owner-selected test rider, test stale-version conflict, confirm audit entry and future dispatch eligibility; logout and verify protected reads fail. Do not approve an actual rider just to test the UI.


## Connection repair — 25 December 2026

The development proxy now retries transient DNS lookup failures twice (250ms / 750ms), without replaying HTTP requests. TLS validation and the real browser Origin are preserved. Proxy errors return sanitized no-store JSON; the frontend distinguishes DNS, network, timeout and CORS failures. API requests have a 60-second deadline to accommodate a slow backend startup; a failed mutation is never automatically resubmitted.

Run `npm test` for the six focused connection/authentication regression checks. Production build also passes.

Live checks: backend `/health` returned 200 after intermittent DNS/response failures; the local HTTPS dashboard returned 200; the proxied session endpoint returned 401 (normal while signed out). A direct backend preflight for `Origin: https://localhost:5173` returned 403 `Invalid CORS request`. This is a deployed backend allowlist problem, not a React password validation error. Frontend code cannot safely change the backend's access policy.

Backend owner action: inspect `SUPERUSER_ALLOWED_ORIGINS` on the deployed Rider Booking App service. If this local dashboard is an intended client, add the exact `https://localhost:5173` origin to its existing comma-separated list, preserve other approved origins, and apply/redeploy through the owner's normal process. Do not disable CORS/CSRF or rewrite Origin in the proxy. No Render setting, password, rider verification or live account data was changed by this local repair.


## Login repair — 31 December 2026

Restored the browser API base to `/api/superuser`. Pointing browser fetch directly at Render bypasses the same-origin proxy and can prevent the secure session cookie from working. Configure `API_PROXY_TARGET` on the server side instead; do not put the Render URL or backend secrets into browser authentication code.

Login now trims username whitespace without changing case, checks the SUPERUSER session response, and confirms `/auth/session` succeeds with the browser cookie before showing the dashboard. Missing cookies, malformed session responses and account mismatches are reported without exposing credentials. Repeated login clicks are blocked, and older unauthorized requests cannot clear a newer login session.

`npm test` passes 10 connection/session tests; `npm run build` passes. Live `/health` is UP. The backend still returns 403 for the `https://localhost:5173` login preflight; successful live login and real rider approval remain blocked by the backend's allowed-origin configuration. No backend security policy or live rider record was changed.


## Vercel hosting

`vercel.json` forwards `/api/superuser/*` to the same path at `https://rider-booking-app.onrender.com`, with API caching disabled. Vercel builds with `npm run build` and serves `dist/`. Keep the frontend API base relative (`/api/superuser`) so the secure HttpOnly cookie belongs to the dashboard domain.

Open `https://bike-rider-superadmin.vercel.app/` to use the production origin approved by the backend. Opening `https://localhost:5173/` still uses the local Origin and requires its own backend approval. The Network panel will show the dashboard URL for a proxied request; Vercel forwards it to Render internally. That displayed URL is expected and is not evidence that the request missed Render.

The deployed backend must allow `https://bike-rider-superadmin.vercel.app` in `SUPERUSER_ALLOWED_ORIGINS`. Origin and CSRF checks remain enabled. Login, cookie restoration, rider reads and review/history requests all use the same proxy route. No passwords or backend credentials belong in Vercel frontend environment variables.
