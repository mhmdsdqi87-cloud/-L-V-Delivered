# ÉLÉVÉ — Premium Luxury Fashion E-Commerce Platform

**The Art of Modern Dressing** · Designed & Developed by TEKA

ÉLÉVÉ is a complete, production-oriented luxury fashion e-commerce platform: a full storefront, customer accounts, an order lifecycle with server-verified payments, and a complete administration panel — in one deployable package.

---

## 1. What is in this package

```
eleve/
├── index.html            ← the complete application (single self-contained file)
├── assets/img/           ← 26 art-directed editorial photographs (AI-generated, rights-clean)
├── assets/fonts/         ← self-hosted Estedad (Persian display, arabic+latin subsets) + est.css
├── robots.txt / sitemap.xml
├── docs/
│   ├── architecture.md   ← system design & data flow
│   ├── database.md       ← full MySQL schema (DDL) for the Laravel production port
│   ├── api.md            ← REST API contract the front end maps to
│   ├── deployment.md     ← installation & production deployment guide
│   ├── security.md       ← threat model & controls (incl. payments)
│   └── DEVELOPMENT_LOG.md← phase-by-phase build log with test results
└── tests/
    ├── e2e.js            ← 46-check end-to-end suite (headless Chromium)
    ├── qa-shots.sh       ← visual screenshot suite
    └── qa/               ← captured QA screenshots (Maison Navy release)
```

## 2. Quick start

**Option A — open directly.** Double-click `index.html`. Everything works from `file://` (localStorage persistence, auth, checkout, admin).

**Option B — serve it (recommended).**
```bash
cd eleve
python3 -m http.server 8080     # or any static file server
# open http://localhost:8080
```

### Demonstration accounts

| Role     | Email                | Password       |
|----------|----------------------|----------------|
| Admin    | `admin@eleve.demo`   | `Admin!234`    |
| Customer | `customer@eleve.demo`| `Customer!234` |

(The credentials are also displayed behind a toggle on the Sign In page.)

### Persian-first experience & Rial pricing

The storefront boots in **Persian (RTL)** by default with prices rendered in **Iranian Rial (IRR)** through a single formatting source (`ELV.money` → `Intl.NumberFormat`); English is one tap away in the header (or in the mobile menu). Stored price integers are the boutique's own figures — enter real Rial amounts per product/variant in **Admin → Products** (prices, shipping threshold and tax are admin-editable; nothing was auto-converted).

### Cinematic identity (Phase 8)

- Cinematic preloader with golden dust canvas and «خانه‌ای برای ظرافت» blessing.
- Three.js hero (tiered A/B): gold particle shader field, GLSL silk ribbon, gilded torus-knot + glass shard, mouse-reactive camera, scroll dolly — paused off-screen/hidden-tab, WebGL-less devices get a CSS dust fallback.
- GSAP + ScrollTrigger scroll storytelling (pinned hero dolly, clip-path reveals, parallax, marquee drift) with graceful degradation.
- Silk-band shader section («پارچه در حرکت»), chapter rail, scroll-progress hairline, custom cursor with magnetic CTAs (fine pointers only), opt-in ambient WebAudio sound (header toggle + mobile menu).

### Test-mode payment

Checkout uses a clearly-labelled **TEST MODE** gateway that simulates a hosted-checkout redirect with a signed (HMAC-SHA256) callback:

- `4242 4242 4242 4242` → payment succeeds, order marked **Paid** only after the callback signature is verified and captured idempotently.
- `4000 0000 0000 9995` → declined; the order stays **Awaiting Payment** with the reservation intact.
- *Cancel payment* → releases reserved stock and cancels the order.

No real charge is ever made, and no card data is stored. See `docs/security.md` for what must move server-side in production.

## 3. Feature map (all 46 required surfaces)

**Public** — Homepage (announcement bar, hero, featured collections, new arrivals, brand statement, best sellers, editorial lookbook, newsletter with consent + duplicate protection, footer), Shop All / Men / Women / New Arrivals / Best Sellers, Collections + collection pages, Product Details (gallery + zoom, colour/size variants with live stock, size guide, quantity, add-to-bag, buy-now, wishlist, accordions, related + recently viewed, reviews, JSON-LD), Search (debounced suggestions, filters, sorting, pagination, URL state), Cart (page + drawer, coupons, server-authoritative totals), Checkout (4 steps), Order Confirmation, Order Tracking, About, Contact (persisted messages), FAQ, Size Guide, Shipping / Returns / Privacy / Terms, 404.

**Customer account** — Login (rate-limited: 5 fails → 60 s lock), Registration, Forgot/Reset password (15-min code), Dashboard, Personal Information, Address book (CRUD + default), Order History, Order Details with status timeline, Wishlist with move-to-bag, Security (password change, sessions, sign-in history).

**Administration** — Dashboard (revenue/orders/pending/customers/products, 30-day revenue chart, best sellers, low-stock alerts, recent orders), Products CRUD (publish/draft, flags, SEO fields, images, variant matrix), Categories, Inventory (inline stock editing, low-stock threshold), Orders (status workflow with legal-transition guard, carrier + tracking, refunds), Customers (spend, block/activate) + Customer Messages + Newsletter subscribers, Coupons (percent/fixed/free-ship, limits, expiry), Payments (intent log + HMAC-verified callback trail), Review moderation, Homepage content management, Content management (FAQ + policies), Analytics (AOV, status distribution, CSV export), Settings (store, currency, tax, shipping threshold, payment signing key, SEO, social, contact) + demonstration-data reset, System Diagnostics (runs the 25-test engineering suite in-app).

## 4. Testing

**Embedded engineering suite (25 tests)** — runs in-app at `#/admin/diagnostics`, or from the console with `ELV.runTests()`. Covers: SHA-256/HMAC vectors, XSS escaping, pricing & sale logic, coupon validation (expired/min-order/unknown), totals math incl. tax & free-shipping threshold, stock guards, illegal order transitions, auth rules, order placement stock decrement, HMAC signature rejection + idempotent capture, cancellation stock restore, order snapshot integrity, referential integrity, and EN/FA i18n completeness (scans every translation key actually used).

**End-to-end suite (46 checks)** — real headless-Chromium run of the complete journeys:
```bash
# 1. serve the app        python3 -m http.server 8901  (from this folder)
# 2. install the driver   npm install -g agent-browser && agent-browser install
# 3. run                  node tests/e2e.js
```
Latest result: **46/46 passed** (cinema + fa/IRR checks included) (see `docs/DEVELOPMENT_LOG.md`).

**Visual suite** — `bash tests/qa-shots.sh` captures 10 annotated screenshots (desktop, mobile 390 px, RTL, admin, gateway) into `tests/qa/`.

## 5. Honest scope statement

This build runs entirely client-side because the target hosting environment for this delivery serves static files (no PHP/MySQL runtime). Within that constraint it implements **real** persistence, authentication, inventory, coupons, orders and payments — not mocked UI:

- Prices, stock, coupons and totals are always recomputed from the catalog store — never trusted from the client UI state.
- Order placement re-validates stock, writes full item/price/address **snapshots**, decrements inventory and records an audit trail inside an atomic transaction.
- Payments follow the production handshake (intent → signed callback → idempotent capture), with the signing key, logs and refund states modelled exactly as a server would.

What is deliberately *not* in this build (and where it lives instead):

| Production concern | Where it is specified |
|---|---|
| Laravel 12 REST API, Sanctum auth, Form Requests, Policies | `docs/api.md` + `docs/architecture.md` |
| MySQL schema, migrations, indexes, foreign keys | `docs/database.md` (complete DDL) |
| Payment gateway (Stripe/Adyen/local acquirer) integration | `docs/security.md` §4 + `docs/api.md` `/payments` |
| Email delivery (verification, password reset) | `docs/deployment.md` §5 |
| Image upload pipeline | `docs/security.md` §6 |

The front end is architected so each store operation maps 1:1 to an API endpoint — moving to the Laravel backend is a data-source swap, not a rewrite.

## 6. Internationalization

English and Persian (فارسی) ship complete — every interface string, including the admin panel. Persian switches the document to RTL with the Vazirmatn typeface and locale-aware currency formatting. Product/collection names remain house content (they are admin-editable fields); per-locale content columns are specified in `docs/database.md`.

## 7. Credits

Photography: AI-generated for this project (no third-party rights encumbrance; replace with licensed campaign photography before commercial launch). Typefaces: Cormorant Garamond, Jost, Vazirmatn (Google Fonts, OFL). Everything else — design, code, copy — **TEKA**.
