# ÉLÉVÉ — Architecture

## 1. System overview

```
┌────────────────────────────────────────────────────────────────────┐
│                        ÉLÉVÉ application                            │
│                                                                     │
│  Presentation          Domain (business rules)      Persistence     │
│  ────────────          ──────────────────────       ───────────     │
│  Router (hash)         Catalog.query()              ELV.store       │
│  Pages (24 routes)     Cart / Totals / Coupons  →   (localStorage,  │
│  UI components         Orders / Payments / Auth     JSON, versioned │
│  i18n (EN/FA+RTL)      Analytics / Audit            seed + tx)      │
└────────────────────────────────────────────────────────────────────┘
            │ 1:1 endpoint mapping (see docs/api.md)
            ▼
   Laravel 12 REST API  ·  Sanctum  ·  MySQL 8  (production port)
```

The delivered build implements all three layers client-side, with the **domain layer written exactly as a server layer would be**: every mutation that would be a database transaction is executed through `ELV.DB.tx()`, which snapshots state, applies the mutation and restores the snapshot on any exception — the same semantics as a SQL transaction rollback.

## 2. Layer responsibilities

### Presentation (`Router`, `Pages.*`, UI components)
- Hash-based router (`#/path?query`) with parameterised patterns, guards (`auth`, `admin`), per-route titles/meta/JSON-LD, scroll management and a page-transition animation. Guards redirect unauthenticated users to `#/login?next=…`.
- Pages render from the domain layer only — they never read raw persistence directly and never carry business values in the DOM that the domain would later trust.
- All user-generated content is escaped through `ELV.esc()` before insertion (XSS defence-in-depth; see security.md).

### Domain (`05-core.js`, `07-engine.js`)
Single-responsibility services, all pure against the store:

| Service | Responsibility |
|---|---|
| `Catalog` | published products, variant/price/availability resolution, query+filter+sort+paginate, search suggestions, related products |
| `Cart` | variant-validated line items, stock caps (`min(stock, 10)`), guest↔account merge, hydration against live catalog |
| `Coupons` | validation (active, expiry, global limit, per-user limit) and amount resolution |
| `Totals` | **single source of truth** for subtotal/discount/shipping/tax/total — used by drawer, cart, checkout, orders and admin |
| `Orders` | placement (re-validation + snapshots + stock decrement inside `tx`), status machine with legal-transition map, cancellation/refund with stock & coupon restoration, tracking |
| `Payments` | provider-independent intent creation, HMAC-signed callback verification, idempotent capture, decline/cancel handling, full event log |
| `Auth` | salted + stretched hashing (4 000 iterations), lockout counters, sessions, reset tokens |
| `Wishlist`, `Newsletter`, `Reviews`, `Account`, `Analytics`, `Audit` | per-feature domain rules |

### Persistence (`ELV.store`, `ELV.DB`)
- Namespaced keys (`eleve.db`, `eleve.session`, `eleve.cart.<actor>`, `eleve.wishlist.<actor>`, `eleve.recent`, `eleve.prefs`, `eleve.auth.attempts.<email>`).
- `eleve.db` holds catalog + users + orders + payments + content, seeded from `ELV.SEED` with a `seedVersion` gate; changing the version re-seeds safely.
- Actor-scoped carts/wishlists make guest→account synchronisation a merge operation on login/registration.

## 3. Order lifecycle (state machine)

```
 awaiting_payment ──► paid ──► processing ──► shipped ──► delivered
        │                │          │             │
        ▼                ▼          ▼             ▼
    cancelled        cancelled  cancelled     refunded
                         └──────────────────────────► refunded
```

- `Orders.canTransition(from, to)` is the single authority; illegal transitions throw (verified by tests).
- `awaiting_payment` orders hold **reserved stock** (decremented at placement). Cancel-before-ship restores stock and decrements coupon usage; shipped/delivered refunds do not (they are recorded only).
- Every transition appends to `order.statusHistory` with actor, timestamp and note — the timeline the customer sees in Order Details is this history.

## 4. Payment handshake (mirrors hosted-checkout redirects)

1. `Orders.place()` creates the order (`awaiting_payment`) and `Payments.createIntent()` stores `pi_…` with `amount`, `orderNumber`, `status: requires_action`, plus an HMAC-SHA256 signature over `intentId|amount|orderNumber` keyed by the store's signing secret.
2. The gateway page (`#/pay/:id?s=…&a=…`) is a stand-in for a provider-hosted page; it returns to `#/pay/callback/:id?s=…&a=…&outcome=…`.
3. `Payments.verifyCallback()` recomputes the HMAC, rejects forgeries (`bad_signature`), ignores replays (`idempotent`), captures on success (order → `paid`), and models decline/cancel (order keeps reservation; cancel releases stock).
4. Every step appends to the payment `logs[]` — visible in Admin → Payments.

In production the identical flow runs server-side (Laravel controller + webhook controller); see api.md `/payments/*` and security.md §4.

## 5. i18n architecture

- `ELV.I18N.{en,fa}` dictionaries; `ELV.t(key, vars)` with `{placeholder}` interpolation; locale persisted in `eleve.prefs`.
- Switching locale sets `html[lang]`, `html[dir]` and re-renders the active route; CSS uses logical properties (`inset-inline`, `margin-inline`) so RTL needs zero layout overrides; Persian swaps the font stack to Vazirmatn.
- A runtime test scans every `t('…')` call in the shipped source and fails if a static key is missing from either dictionary.

## 6. Performance & SEO decisions

- Single file, no framework runtime: parse cost ≈ 330 KB HTML; no build step at request time.
- All below-the-fold imagery `loading="lazy"`; hero `fetchpriority="high"`; CSS `aspect-ratio` reserves image boxes so layout never shifts (CLS ≈ 0).
- Scroll reveals via one `IntersectionObserver`; `prefers-reduced-motion` disables all animation.
- Route-level `document.title` + meta description + canonical; Product JSON-LD (`Product` + `Offer` + `AggregateRating`), Organization JSON-LD; breadcrumbs on PDP; `robots.txt` + `sitemap.xml` included (server-routed URL list noted for production).

## 7. Porting to Laravel (the 1:1 map)

| Client concept | Laravel counterpart |
|---|---|
| `ELV.DB.data.*` tables | Eloquent models + migrations (`docs/database.md`) |
| `ELV.DB.tx(fn)` | `DB::transaction(fn)` |
| `Catalog.query()` | `ProductController@index` + query scopes |
| `Totals.compute()` | `CheckoutService` (authoritative, server-side) |
| `Auth.*` | Sanctum controllers, `Hash::make`, rate limiters |
| `Payments.*` | `PaymentService` + webhook controller (verify signature server-side) |
| `Admin pages` | Filament resources (one per admin list in this build) |

The front end already treats every mutation as "call the service, then re-render"; pointing the services at HTTP endpoints is the only change required.
