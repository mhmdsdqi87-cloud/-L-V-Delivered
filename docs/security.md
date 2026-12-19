# ÉLÉVÉ — Security

## 1. Security model of the delivered build

The delivered application runs in the browser, so its threat model is a **single-trust-domain demo**: everything executes client-side, and the "server-side rules" are enforced by the domain layer with the same discipline a backend would apply. Where a rule can only truly be enforced server-side, it is marked ⚠︎ and specified for the Laravel port — nothing in the client claims server authority it does not have.

### Implemented and verified in this build

| Control | Implementation | Verified by |
|---|---|---|
| Output escaping / self-XSS | every dynamic string rendered through `ELV.esc()`; no `innerHTML` with raw user data | test `XSS escaping (esc)` |
| Credential storage | per-user random salt + SHA-256 stretched 4 000 iterations; never plain text | test `password stretch deterministic` |
| Brute-force resistance | 5 failed logins per email → 60 s lockout (persisted counter) | manual E2E; server-side limiter specified ⚠︎ |
| Session handling | opaque token, single active session per user, sign-in supersedes prior sessions, session list + sign-out in Account → Security | E2E `protected route redirects guest` |
| Route authorization | `auth`/`admin` route guards; admin surfaces unreachable for customers | E2E admin journey |
| Price/stock/coupon integrity | totals always recomputed from catalog store; client-submitted price/qty beyond stock rejected | tests `Cart: caps…`, `Totals: …` |
| Coupon abuse | expiry, global usage limit, per-user limit, min-order; usage incremented atomically on placement, restored on cancel/refund | tests `Coupon: …` |
| Payment forgery | HMAC-SHA256 over `intentId|amount|orderNumber`; forged signature rejected; replay ignored (idempotent) | tests `Payments: …` |
| Inventory integrity | stock re-validated at placement; decrement inside atomic `tx`; restore on cancel/refund pre-shipment | tests `Inventory: …` |
| Audit trail | `auditLog` (auth events, order events) + full payment event log + order status history with actor | Admin → Payments / Orders |
| SQL injection | no SQL; store is JSON with schema-shaped writes (in production: Eloquent + bound queries) | n/a |
| CSRF | n/a client-side (no cross-site writes); production uses Sanctum CSRF middleware ⚠︎ |
| Reset-token hygiene | codes expire in 15 min, single-use, cleared on success | `auth.reset_*` events |

### ⚠︎ Server-authoritative in production (must move behind the API)

1. **Everything in §4 below** (payment capture, refunds).
2. Session issuance/revocation, password hashing with bcrypt, rate limiting (login, checkout, contact) at the edge.
3. Ownership checks on order/address endpoints (policies), admin role checks (policies + middleware) — the client guard is UX only.
4. CSRF protection on cookie-based flows and `Referer`/origin checks on webhooks.

## 2. Hardening checklist already applied

- No secrets in source: the demo signing secret is a documented demo value stored in settings, flagged in Admin → Settings as an environment variable (`PAYMENT_SIGNING_SECRET`) in production.
- Errors are surfaced as friendly toasts; stack traces are never shown to users (production: `APP_DEBUG=false`, `Sentry` optional).
- Uploaded imagery: none accepted at runtime in this build (admin picks from the curated asset set or pastes URLs) — this removes the file-upload attack surface entirely for the demo. The production upload pipeline is specified in §6.
- `robots.txt` disallows `/#/admin`; sitemap contains only public surfaces.
- Dependency surface: zero runtime dependencies (no npm packages ship to the browser) — no supply-chain exposure in the delivered artifact.

## 3. Threat model highlights (STRIDE, abridged)

| Threat | Vector | Mitigation |
|---|---|---|
| Price manipulation | tampered checkout payload | server computes totals; client sends identifiers only |
| Stock manipulation | concurrent/racing orders | reservation + `DB::transaction` with row locks in production; atomic `tx` + re-validation in demo |
| Payment callback forgery | crafted `#/pay/callback` URL | HMAC verification before any state change; forgery logged |
| Coupon abuse | sharing exhausted codes | per-user + global counters, min order, expiry |
| Account takeover | credential stuffing | lockout + (production) rate limiter + optional 2FA roadmap |
| Privilege escalation | customer calling admin endpoints | policies server-side; admin UI hidden + guarded client-side |
| XSS | user-generated review/contact/product fields | escaping on render; moderation queue before publication |
| Enumeration | order tracking | requires matching number + email pair |

## 4. Payment security (production)

- Integrate a **licensed provider** appropriate to the deployment market (Stripe, Adyen, or a local acquirer/gateway). The `PaymentService` interface (see architecture.md) is provider-independent: `createIntent`, `verifyReturn`, `verifyWebhook`, `refund`.
- Never trust redirect parameters alone — always reconcile against the provider's server API or verified webhook.
- Card data never touches ÉLÉVÉ systems: hosted fields/redirect or provider SDK only; SAQ-A scope.
- Sign webhooks with the provider's secret, verify timestamp tolerance (≤ 5 min), process **idempotently by event id**, and log every event to `payment_logs`.
- Refunds: admin-initiated only, double-entry with the payment record, stock restoration policy chosen per refund (pre-shipment restore, post-delivery no-restore — as implemented here).

## 5. Transport & headers (production)

TLS-only (HSTS), `Content-Security-Policy` (self + fonts.googleapis; no inline script in the Laravel-served build — assets are versioned files), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` / `frame-ancestors`, `Referrer-Policy: strict-origin-when-cross-origin`, secure `SameSite=Lax` session cookies.

## 6. File uploads (production spec)

1. Validate server-side: MIME sniff (not extension), extension allow-list (`jpg/jpeg/png/webp/avif`), size cap (5 MB), image re-encode via GD/Intervention (strips EXIF incl. GPS).
2. Random filenames (`Str::random(40).'.webp'`), stored on the public disk; never trust client path/`$_FILES['name']`.
3. Generate responsive derivatives (srcset widths 480/768/1080/1440) at upload; serve via CDN with immutable cache headers.

## 7. Privacy

Data minimisation is enforced in the schema: no card data, no behavioural tracking, newsletter only with explicit consent (checkbox required, consent flag stored), contact messages visible only to admins. Right-to-erasure path: account deletion clears user PII while retaining anonymised order financials (required for accounting). The demo stores everything in the visitor's own localStorage — leaving no server-side footprint at all.
