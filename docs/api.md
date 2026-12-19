# ÉLÉVÉ — REST API Contract

Base URL: `https://api.example.com/api/v1` · JSON only · Bearer tokens (Laravel Sanctum) · rate-limited.

Conventions: errors return `{ "message": string, "errors": { field: [msgs] } }` with 422 for validation, 401/403 for auth(z), 404/409 as appropriate. Money is sent as decimal strings; stock and amounts in the smallest unit where noted. Every response includes `meta.locale`.

## 1. Catalog (public)

```
GET   /products
      ?q=&cat[]=w-dresses&min=&max=&size[]=M&color[]=CHM&stock=1
      &col=noir-automne&preset=all|men|women|new|best
      &sort=featured|newest|price_asc|price_desc|popular&page=1&per=12
→ 200 { data: [ProductCard], meta: { total, page, pages } }

GET   /products/{slug}
→ 200 { data: Product }        // + variants[], images[], availability, reviews.summary

GET   /search/suggest?q=si&limit=6
→ 200 { data: [{ name, slug, price, image }] }

GET   /collections            → 200 { data: [Collection] }
GET   /collections/{slug}     → 200 { data: Collection, products: ProductCard[] }
GET   /banners?placement=shop → 200 { data: [Banner] }
```

`ProductCard` = `{ slug, name, price, salePrice, image, colors[], flags{isNew,bestSeller}, inStock }`.

## 2. Auth (public, rate-limited)

```
POST /auth/register  { firstName, lastName, email, password, passwordConfirmation, consent }
POST /auth/login     { email, password }          → 200 { token, user }   · 423 on lockout
POST /auth/logout    (auth)                       → 204
POST /auth/forgot    { email }                    → 200 (always; no user enumeration)
POST /auth/reset     { email, code, password }    → 200 | 422 invalid_code
```

Rules mirrored from the client engine: password ≥ 8 chars with upper+lower+digit; 5 failed logins per email → 60-second lockout (423 `{ retryAfter }`); reset codes expire after 15 minutes and are single-use.

## 3. Customer (auth)

```
GET   /me                     → 200 { user, addresses[], counts }
PATCH /me/profile             { firstName, lastName }
PUT   /me/password            { current, next }            → 200 | 422 wrong_current
GET   /me/sessions            → 200 { sessions[], loginHistory[] }
DELETE /me/sessions/others    → 204

GET   /me/addresses           POST /me/addresses           PATCH/DELETE /me/addresses/{id}
GET   /me/orders              → 200 { data: [OrderSummary] }
GET   /me/orders/{number}     → 200 { data: Order }        (owner or admin only)
POST   /me/orders/{number}/cancel                          → 200 (only pre-shipment)
GET   /me/wishlist            POST/DELETE /me/wishlist/{productId}
```

## 4. Cart & checkout

```
GET    /cart                       → 200 { items: [CartLine], totals }
POST   /cart/items                 { variantId, qty }    → 200 | 409 insufficient_stock
PATCH  /cart/items/{variantId}     { qty }               → 200 | 409
DELETE /cart/items/{variantId}
POST   /cart/merge                 (on login)            → 200  // guest cart → account cart

POST   /cart/coupon                { code }              → 200 { coupon } | 422 { reason: invalid|expired|min|limit, min }
DELETE /cart/coupon

GET    /shipping-methods           → 200 { data: [Method] }

POST   /checkout/validate          { contact, address, methodId }   → 422 with field errors
POST   /checkout/place             { contact, address, methodId, couponCode? }
       // Server: re-validates stock & prices, wraps in DB::transaction,
       // snapshots items/address/prices, decrements inventory (reservation),
       // creates order(status=awaiting_payment) + payment intent
→ 201 { order: { number, totals }, payment: { intentId, amount, signature } }
```

**The client never sends prices.** `qty`, `variantId`, `methodId` and `couponCode` are identifiers only; every monetary value in the response is computed server-side from the database. The delivered client already behaves this way (its `Totals.compute` reads only from the catalog store).

## 5. Payments (provider-independent)

```
GET  /payments/{intentId}                 → 200 { status, amount, orderNumber }  (polling fallback)
POST /payments/{intentId}/return         { signature, outcome }                  // redirect handshake
POST /payments/webhook/{provider}        (signature header verified server-side)
```

Handshake rules (implemented by the client engine, enforced by the server in production):

1. The signature is `HMAC_SHA256(signing_secret, intentId|amount|orderNumber)`. The signing secret lives in `PAYMENT_SIGNING_SECRET` (env), never in source.
2. **Verify before acting**: bad signature → `403` and a `callback.forgery_attempt` log entry.
3. **Idempotent capture**: a repeat success callback returns `200` with `idempotent: true` and does not re-apply side effects.
4. Success → payment `succeeded`, order → `paid`, coupon `used_count++` (idempotently), audit log entry.
5. Decline → payment `failed`, order stays `awaiting_payment` (reservation retained for retry). Cancel → payment `cancelled`, reservation **released**, order `cancelled`.
6. Refund (admin) → payment `refunded`, order `refunded`, stock restored if pre-shipment.

## 6. Content (public)

```
GET /content/settings      → 200 { announcement, hero, statement, newsletter, lookbook, contact, social, seo }
GET /content/faq           GET /policies/{shipping|returns|privacy|terms}
POST /newsletter           { email, consent:true }   → 201 | 409 duplicate
POST /contact              { name, email, subject, message }
GET  /orders/track?number=&email=   → 200 { number, status, history[] } | 404
```

## 7. Admin (role:admin — enforced by Policies, never by UI alone)

Filament serves the admin panel; these endpoints back the same operations:

```
GET/PATCH           /admin/products            POST /admin/products   DELETE /admin/products/{id}
POST                /admin/products/{id}/variants/generate    { sizes[], colors[] }
GET/PATCH           /admin/inventory           { variantId: stock, … }   // bulk, transactional
GET                 /admin/orders              ?status=&q=
PATCH               /admin/orders/{id}/status  { status, note?, carrier?, tracking? }
                    // 409 on illegal transition (server mirrors STATUS_FLOW map)
POST                /admin/orders/{id}/refund  { restoreStock:bool }
GET                 /admin/customers           PATCH /admin/customers/{id}/status
GET                 /admin/payments            GET /admin/reviews   PATCH /admin/reviews/{id} { status }
CRUD                /admin/coupons  /admin/categories  /admin/collections  /admin/banners
PUT                 /admin/settings            PUT /admin/homepage   (hero, announcement, statement, lookbook)
GET                 /admin/analytics           → { revenue30[], bestSellers[], lowStock[], statusDist, AOV }
GET                 /admin/subscribers/export  → text/csv
```

Authorization: every admin controller action is gated by `ProductPolicy`/`OrderPolicy`/… with `role === 'admin'`; ordinary customers receive 403 regardless of what the UI would show — the delivered client enforces the same rule in its route guards (`opts.admin`).

## 8. Mapping table (client service → endpoint)

| Client call | Endpoint |
|---|---|
| `Catalog.query(opt)` | `GET /products` |
| `Catalog.suggestions(q)` | `GET /search/suggest` |
| `Cart.add/update/remove/hydrated` | `/cart/*` |
| `Coupons.validate` | `POST /cart/coupon` |
| `Totals.compute` | included in every cart/checkout response |
| `Orders.place` | `POST /checkout/place` |
| `Payments.verifyCallback` | `POST /payments/{id}/return` + webhook |
| `Orders.setStatus` | `PATCH /admin/orders/{id}/status` |
| `Auth.*` | `/auth/*` |
| `Newsletter.subscribe` | `POST /newsletter` |
| `Reviews.add` | `POST /products/{slug}/reviews` (pending by default) |
