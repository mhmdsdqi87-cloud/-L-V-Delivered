# ÉLÉVÉ — Development Log

Maintained per the project's execution rules (phase summaries, files, test results, remaining work). All timestamps 2026-12-10.

## Phase 0 — Environment & stack decision

- Inspected sandbox: Node 24, Python 3.12, headless Chromium (agent-browser) available; **no PHP/Composer/MySQL runtime** — the delivery environment serves static files only.
- Decision (documented honestly): implement the complete platform as a **single self-contained client application** with genuine persistence/transactions/auth/order-payments semantics, and ship the full Laravel/MySQL production specification (`docs/database.md` DDL, `docs/api.md` contract, port map in `docs/architecture.md`) so the stack demanded by the brief is fully designed, not abandoned.
- Generated the visual identity assets: 23 AI-generated editorial photographs (white/silver art direction, rights-clean) → `assets/img/`. One batch-rate-limit issue during generation; resolved with a retry pass (23/23 present, all verified non-empty).

## Phase 1–2 — Foundation

Files: `src/01-head.html`, `02-styles-1.css`, `03-styles-2.css`, `04-shell.html`, `05-core.js`, `06-data.js`, `07-engine.js`, `08-ui.js`.

- Design tokens exactly per brief (`#FFFFFF/#FAFAFA/#D9DDE1/#ECEEF0/#202124/#111111/#85888C`), Cormorant Garamond display / Jost UI / Vazirmatn FA, hairline borders, no decorative gradients/shadows.
- Core: pure-JS SHA-256 (+ key stretching), HMAC, escaping, actor-scoped store, hash router with auth/admin guards, EN/FA i18n (≈230 keys), toast/modal/confirm with focus management, form validation engine.
- Seed: 13 categories, 4 collections, 14 products, **141 variants** (size×colour with per-variant SKU, price overrides, targeted zero/low stock), 3 users, 4 coupons (incl. an expired one for negative-path demos), 5 demo orders with full snapshots + status history, reviews (incl. a pending spam sample for moderation), policies, FAQ, messages, subscribers.

## Phase 3–5 — Storefront, commerce, admin

Files: `09-pages-shop.js`, `10-pages-cart.js`, `11-pages-content.js`, `12-pages-account.js`, `13-pages-admin.js`, `14-pages-admin2.js`, `15-main.js`.

- All 21 public pages, 11 account surfaces (4 auth + 7 account), 15 admin surfaces — 46 route registrations in total.
- Commerce engine: single-source `Totals.compute`, coupon validation chain, order state machine with legal-transition map, stock reservation/restore, HMAC-signed test gateway with idempotent capture, guest→account cart/wishlist merge.
- Admin: dashboard analytics (revenue SVG chart, best sellers, low stock), full CRUD + moderation + content management + settings + in-app diagnostics.
- Accessibility: skip link, focus-visible, aria labels/landmarks, dialog semantics, `prefers-reduced-motion` honoured.

## Phase 6 — Build, QA, fixes

Build: `scripts/eleve/build.py` assembles `download/eleve/index.html`; JS syntax-checked via `node --check` on every build.

**Bugs found by testing and fixed (all re-verified):**

| # | Bug | Fix |
|---|---|---|
| 1 | Seed referenced `products[14]` (index out of range) → boot crash | `products[13]` |
| 2 | `Seeder` getter-only `data` blocked `this.data = …` | removed getter |
| 3 | Missing ternary alternative in product-card badges → syntax error | `: ''` added |
| 4 | `ELV.updateHeaderChrome` misnamed call | `ELV.Header.updateChrome()` |
| 5 | Newsletter input couldn't shrink → 90 px overflow @390 px | `min-width:0` + flex |
| 6 | **HMAC hashed the hex string instead of the raw digest** — RFC 4231 vector failed | raw 32-byte inner digest fed to outer pass; RFC vector passes |
| 7 | Payment record lacked `orderNumber` → callback signature check compared against `undefined` → all gateway callbacks rejected | `orderNumber` stored on intent; E2E payment flow passes |
| 8 | `display:flex` overrode `[hidden]` → "0" badge always visible | `.count[hidden]{display:none}` |
| 9 | Header overflow @1024 px (6 icon buttons + nav) | compressed nav metrics ≤1200 px |
| 10 | Inline `grid-template-columns` on admin dashboard beat the mobile collapse → overflow @390 px | dedicated `.grid-2-1` class + `min-width:0` guards |
| 11 | i18n completeness test: missing `o.order` key; dynamic-prefix false positives | key added; dynamic keys filtered |

## Test results (executed, not claimed)

**Embedded engineering suite — 25/25 PASS** (`ELV.runTests()`, runnable at `#/admin/diagnostics`):
sha256 RFC vector · HMAC RFC vector · XSS escaping · sale-price & variant-override pricing · expired/min/unknown coupon rejection · percent-coupon totals math (incl. tax + free-ship threshold) · out-of-stock add rejection · quantity cap at stock · illegal status transition rejection · composed catalog filters · SKU search · duplicate registration rejection · password-stretch determinism · i18n EN/FA completeness (all 168 static keys verified in both dictionaries) · order placement stock decrement · forged-signature rejection · valid-callback capture + idempotent replay · paid→shipped→delivered lifecycle · cancellation stock restore · order snapshot integrity · variant referential integrity.

**End-to-end suite — 43/43 PASS** (headless Chromium, `tests/e2e.js`): fresh boot without JS errors · homepage composition · PDP (gallery, sale strike-through, disabled out-of-stock sizes, stock note, add-to-bag enablement) · cart drawer + badge · coupon application + discount + tax rows · 4-step checkout · test gateway (success **and** decline paths) · HMAC-verified confirmation · order remains awaiting-payment after decline · tracking by number+email (hit + miss) · registration → dashboard · wishlist · guest route guard · admin login → dashboard stats/chart · product/order management incl. status transition to Processing · embedded suite run from UI · search · FA locale switch + RTL · no horizontal overflow @360/390/768/1024/1440 · PDP + admin @390.

**Visual suite** (`tests/qa-shots.sh`): 10 screenshots captured across desktop/mobile/RTL/admin/gateway and reviewed; issues found in review (badge, header overflow) were fixed and re-captured.

## Remaining work (honest list)

- Server-side enforcement: the client enforces all business rules, but production authority must move to the Laravel API as specified in `docs/api.md`/`docs/security.md` (marked ⚠︎ there).
- Real payment provider credentials and webhook endpoint wiring (interface ready, test mode clearly labelled).
- Email delivery (verification/reset mails) — reset codes are displayed in-app for the demo, documented.
- Optional roadmap: React/Vite rebuild of the presentation layer against the same API contract; per-locale product content columns (schema specified).
