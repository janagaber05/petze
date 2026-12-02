# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Local database seed (safety)

`supabase/seed.sql` is for **local** `supabase db reset` only. It aborts unless `petze.env=local`, which `supabase/seed_env.sql` sets (listed first in `db.seed.sql_paths` in `supabase/config.jsonc`). The CLI cannot put custom GUCs under `db.settings`, and `ALTER DATABASE … SET` is denied on the local image.

- **NEVER** run the seed against a linked/remote project.
- **NEVER** use `--include-seed` on `supabase db push`.

## Auth (production checklist)

Local auth uses SMS `test_otp` and has email confirmations off for fast demos. Before production:

- Enable **email confirmations** for vendor / provider / admin signups (`auth.email.enable_confirmations`).
- Plan **MFA** for admin accounts (TOTP or similar via Supabase Auth MFA).

## Launch TODOs

- TODO: Before launch: rate-limit `preview_promo` (e.g. max 10 attempts/min per user).
- TODO: Before launch: rate-limit `stray_reports` inserts (e.g. 5/hour per user).
- TODO: Before launch: replace `tile.openstreetmap.org` with a production tile provider (MapTiler / Stadia / Mapbox) — OSM’s public tiles aren’t for app traffic.
- TODO: Before launch: rate-limit `get_lost_found_phone` (e.g. 20/hour per user).
- TODO: Later: paginate chat inbox (and conversation messages) for large threads.

## Phase 4 complete — open decisions

Phase 4 (through 4j admin + suspend enforcement) is done. Still decide before launch:

1. **SOS stray reports vs suspension** — Today `is_active_user()` blocks `stray_reports` INSERT/UPDATE for suspended accounts. Confirm whether emergency/SOS reporting should stay open to suspended users (exception in RLS/RPC) or remain blocked.
2. **Suspend vendor → suspend entities** — Admin “suspend user” currently sets `profiles.suspended_at` only. Decide that suspending a vendor/provider also flips `stores.is_suspended` / provider (and kennel/SOS partner) suspension for every entity they own, in the same RPC.

## Phase 5 — Media (Cloudflare R2)

Edge Functions (Deno):

- `media-upload-url` — logged-in + `is_active_user`; returns presigned PUT (5 min) + public URL or private key
- `media-view-url` — short-lived GET for private kinds after `can_view_media` RPC
- `media-local-put` — local mock store when `R2_LOCAL_MOCK=true` / R2 secrets missing (dev only)
- `admin-ban-user` — staff-only; sets/clears Auth `ban_duration` after suspend/restore

Secrets (never in the Vite client): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BASE_URL` via `supabase secrets set` (or `supabase/functions/.env` for local serve). Local mock only runs when `SUPABASE_URL` is localhost / `127.0.0.1` / `kong`; elsewhere missing R2 secrets is a hard error.

Serve the **public** bucket behind a custom domain (set as `R2_PUBLIC_BASE_URL`) with response header `X-Content-Type-Options: nosniff` so browsers never MIME-sniff uploads.

```bash
cp supabase/functions/.env.example supabase/functions/.env
npx supabase functions serve --env-file supabase/functions/.env
node scripts/test-5-media-upload.mjs
```

## Phase 6 — Realtime (review)

`supabase_realtime` publication: `messages`, `conversation_participants`, `orders`, `order_status_history`, `notifications` only.

Sensitive tables use **private broadcast** (`realtime.send`) with allow-listed fields:

- `stray_reports` → topics `sos:reporter:<uid>`, `sos:<partner_id>`, `sos:staff`, and on INSERT/`new` also `sos:city:<city_id>` (no location / location_salt / reporter_id)
- `prescriptions` → `rx:<store_id>` + `order:<order_id>` (no image keys)
- `delivery_tracking` → `order:<order_id>` (rider point only)

Private channel RLS is on `realtime.messages`. Mock mode skips Realtime.

```bash
node scripts/test-6-realtime.mjs
```


