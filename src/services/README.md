# Petze services

All Supabase / R2 access lives here. Screens and `src/data/*` modules call these functions; they never import `@supabase/supabase-js` or R2 SDKs directly.

| File | Responsibility |
|------|----------------|
| `auth.service.js` | Supabase Auth (phone OTP + email/password), profiles, memberships, verification applications |
| `storage.service.js` | R2 uploads via Edge Function signed URLs |
| `pets.service.js` | Pet Profile Hub — list/get/CRUD pets + vaccinations, weights, history, documents, allergies, conditions |
| `stores.service.js` / `cart.service.js` / `orders.service.js` | Order Now — stores, cart sync, `place_order` / `preview_promo` / `submit_prescription` |
| `providers.service.js` / `sos.service.js` | Services directory + SOS nearest vets/partners + stray reports |
| `places.service.js` / `lostfound.service.js` | Places + Lost & Found (public map, sightings, share/phone RPCs) |
| `chat.service.js` / `reviews.service.js` / `notifications.service.js` | Chat RPCs, create_review, notifications + settings |
| `…` | Added per domain in Phase 4 |

While `VITE_USE_MOCK=true` (default), `src/data/*` keeps using localStorage seeds. Set `VITE_USE_MOCK=false` after Phase 2–3 to route through services.

## Auth (Phase 3)

- Customers: phone OTP (`+20`), session via Supabase client (persist + auto-refresh).
- Vendor / provider / admin: email + password. Signup creates `verification_applications` with `requested_role` only — never elevates `profiles.role` on the client.
- Facades: `src/data/auth.js`, `vendorAuth.js`, `providerAuth.js`, `adminAuth.js` keep the same export shapes; live path delegates here.
- Local OTP: `supabase/config.jsonc` → `auth.sms.test_otp` (no Twilio).
