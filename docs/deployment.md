# ÉLÉVÉ — Deployment Guide

## A. Running the delivered build (static, any hosting)

The shipped artifact is `index.html` + `assets/img/` — no build step, no database server, no runtime dependencies.

```bash
# any static web server works:
cd eleve && python3 -m http.server 8080          # local
# or: nginx root pointing at the folder, or any shared hosting public_html/
```

- Works from `file://` as well (localStorage-backed persistence is per-browser).
- To start fresh: DevTools → Application → Local Storage → clear `eleve.*` keys, or Admin → Settings → **Reset demonstration data**.
- Update content (hero, announcement, policies, FAQ, products, prices, stock) through **Admin** — changes persist immediately.

### Static-host notes
- Enable gzip/brotli + long-lived caching for `assets/img/*`; keep `index.html` on a short TTL (`no-cache` is fine) so content updates land instantly.
- Serve over HTTPS; add the security headers from `docs/security.md` §5 at the server level.

## B. Production deployment (Laravel 12 + MySQL 8 + Filament)

The full stack spec lives in `docs/architecture.md` (port map), `docs/database.md` (DDL/migrations) and `docs/api.md` (contract). Sequence:

### 1. Server requirements
- Linux + nginx + PHP-FPM 8.3 (`php8.3-{bcmath,ctype,curl,dom,fileinfo,gd,mbstring,openssl,pdo_mysql,zip,intl}`), MySQL 8.0, Composer 2, Node 20 (asset build only).
- Any VPS (2 vCPU / 2 GB is ample) or shared PHP host with SSH + cron (scheduler) works — no paid managed services required.

### 2. Install
```bash
composer create-project laravel/laravel eleve-api && cd eleve-api
composer require laravel/sanctum filament/filament:"^3.2" intervention/image
php artisan vendor:publish --tag=sanctum-config && php artisan filament:install --panels
php artisan migrate:fresh --seed        # seeders port ELV.SEED 1:1 (docs/database.md)
```
Copy `docs/database.md` into `database/migrations/` (one migration per table, in dependency order) and `docs/api.md` into `routes/api.php` + controllers.

### 3. Environment (`.env` — never committed)
```ini
APP_NAME=ÉLÉVÉ
APP_ENV=production          APP_DEBUG=false            APP_URL=https://eleve.example.com
DB_DATABASE=eleve           DB_USERNAME=eleve          DB_PASSWORD=…
PAYMENT_PROVIDER=stripe     PAYMENT_SIGNING_SECRET=$(openssl rand -hex 32)
STRIPE_SECRET=sk_live_…     STRIPE_WEBHOOK_SECRET=whsec_…
MAIL_HOST=…                 MAIL_FROM=noreply@eleve.example.com
SANCTUM_STATEFUL_DOMAINS=eleve.example.com
SESSION_SECURE_COOKIE=true
```
`php artisan config:cache && php artisan route:cache && php artisan event:cache`.

### 4. Front-end build
Keep the storefront as the delivered SPA: place `index.html` + `assets/` under `public/` (or a CDN) and point the domain's static routes at it; API under `/api`. If the team prefers the React/Vite rewrite later, the route + data contract is already fixed by `docs/api.md` — only the transport changes.

### 5. Services
- **Mail** (password reset, order confirmations): any SMTP provider; queue with `php artisan queue:work` + supervisor, or `QUEUE_CONNECTION=database` + cron on shared hosting.
- **Payments**: configure the chosen provider in Admin → Settings → Payment; set webhook endpoint to `POST /payments/webhook/{provider}`; test with provider sandbox keys first — the app must never be pointed at live keys before the webhook signature check is verified against a real event.
- **Backups**: nightly `php artisan backup:run` (spatie/laravel-backup) — DB + `storage/app/public` (uploads) to object storage.

### 6. Go-live checklist
```
[ ] APP_DEBUG=false, APP_ENV=production, config cached
[ ] HTTPS + HSTS enforced; security headers added (security.md §5)
[ ] PAYMENT_SIGNING_SECRET rotated from the demo value
[ ] Webhook signature verification tested with a live provider event
[ ] Demo admin password changed; no demo users remain
[ ] Test-mode banners disabled (feature flag `payment.test_mode=false`)
[ ] Sitemap regenerated with server routes; robots.txt points at it
[ ] php artisan down/up used for the cutover; smoke: place one real test order end-to-end
```

## C. Operations runbook

| Task | Where |
|---|---|
| Order stuck in `awaiting_payment` | Admin → Orders → open → Complete payment (re-enters gateway) — reservation is retained |
| Refund | Admin → Orders → status action `Refunded` (stock restored only pre-shipment) |
| Low stock | Admin → Inventory, filter *Low stock*; threshold in Settings |
| Content updates | Admin → Homepage / Content / Settings — no deploy needed |
| Data reset (demo) | Admin → Settings → Reset demonstration data |

## D. Testing instructions

```bash
# Embedded engineering suite (no tooling needed)
#   → open the app, sign in as admin, Admin → Diagnostics → Run test suite
#   → or console: ELV.runTests()

# End-to-end suite (43 checks, headless Chromium)
cd eleve && python3 -m http.server 8901 &
npm install -g agent-browser && agent-browser install
node tests/e2e.js

# Visual regression screenshots
bash tests/qa-shots.sh         # → tests/qa/*.png
```

Latest verified results: engineering suite **25/25**, E2E **43/43** (see `docs/DEVELOPMENT_LOG.md`).
