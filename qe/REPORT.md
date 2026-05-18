# store.agentics.org — Full User-Journey QE Report

**Date:** 2026-05-18  
**Tester:** Claude (QE agents + Playwright + axe-core)  
**Build:** local Vite dev server (`npm run dev`) pointing at live Cloud Functions (`agenticsorg/us-central1`)  
**Test artifacts:** [`qe/`](.) — 25 screenshots in [`screenshots/`](screenshots/), raw JSON in [`findings.json`](findings.json) and [`a11y-results.json`](a11y-results.json), scripts [`journey.mjs`](journey.mjs) and [`a11y.mjs`](a11y.mjs)

---

## Test scope & approach

Combined API-level (`curl` direct against Cloud Functions) and full UI E2E (headless Chromium via Playwright) to cover the storefront's whole user journey end-to-end:

| Layer | Tool | Coverage |
|---|---|---|
| API contract & edge cases | `curl` + JSON parsing | 5 Cloud Function endpoints (× 18 cases) |
| UI happy-path journey | Playwright | Home → Catalog → Product → Cart → Checkout → Stripe (intercepted) → OrderSuccess |
| UI validation & edge cases | Playwright | Blank submit, invalid email, negative/zero qty, bogus session_id, 404 |
| Responsive | Playwright contexts | Desktop 1280, Tablet 768, Mobile 375 |
| Accessibility | axe-core injected | All 7 routes, WCAG 2.1 AA + best-practice |
| Persistence | localStorage inspection | Cart state, drawer state |

**Live API calls observed during journey (all returned 200):** `storeListProducts`, `storeGetProduct`, `storeShippingRates`, `storeCreateCheckoutSession`, `storeGetOrderBySession`.

---

## What works well ✅

- **Catalog hydration**: 20 products served, all `publicListed=true`, 110 variants total, only 1 out-of-stock variant. All have thumbnails and at least one file.
- **Stripe Checkout integration**: live `storeCreateCheckoutSession` returns valid `cs_test_...` URL within ~6s with real cart data.
- **CORS posture**: production preflight returns `access-control-allow-origin: https://store.agentics.org` only — properly locked down.
- **Form validation**: blank checkout submit surfaces all 6 expected field-level errors; invalid email is rejected client-side via Zod *and* server-side.
- **Server-side validation**: most invalid input (missing fields, bad rate ID, empty cart) returns clean 400 responses with specific error messages.
- **SEO**: home has title, meta description, og:image, canonical, JSON-LD organization data; product page has 3 JSON-LD blocks (product + breadcrumb + org).
- **Responsive**: 0px horizontal overflow on mobile (375px) and tablet (768px) across home, catalog, checkout.
- **`<html lang="en">` set, viewport meta tag present.**
- **Catalog images**: 20/20 have alt text.

---

## Findings (risk-ranked)

### 🔴 CRITICAL

#### C1 — Form input missing label (WCAG A — Label)
**Where:** `src/pages/Cart.tsx:36-43`  
**Evidence:** axe `label` violation on `/cart`. The quantity `<input type="number">` has no `aria-label` or associated `<label htmlFor="…">`.  
**Impact:** Screen reader users hear only "spin button" with no indication it controls quantity.  
**Fix:** Add `aria-label={`Quantity for ${item.productName}`}` to the input, or wrap in a `<label>` that includes visible or `sr-only` text.

#### C2 — Variant `<Select>` triggers have no accessible name (WCAG A — Button Name)
**Where:** `src/pages/ProductDetail.tsx:142-148, 153-159`  
**Evidence:** axe `button-name` violation on `/product/...`. The Radix `<SelectTrigger>` renders as a `<button>`. The visible `<label>` above is not associated (no `htmlFor`/`id`).  
**Impact:** Screen reader announces the Size/Color dropdown buttons with no name. Users cannot tell what they control without scanning surrounding text.  
**Fix:** Either give the Select an `id` and the label an `htmlFor`, or add `aria-label="Size"` / `aria-label="Color"` to `<SelectTrigger>`.

---

### 🟠 HIGH

#### H1 — Negative/huge quantities reach the server and return 500 instead of 400
**Where:** `storeCreateCheckoutSession` Cloud Function  
**Evidence:**
- `quantity: -1` → HTTP 500 `{"error":"checkout failed"}`
- `quantity: 99999` → HTTP 500 `{"error":"checkout failed"}`

**Impact:** Client trusts UI-side validation (Cart.tsx coerces with `Math.max(0, …)` and filters), but the API has no upper or sign bound. A direct attacker (or a buggy client) sees a 500 with no actionable error. Server-side input validation should reject these explicitly.  
**Fix:** Validate `0 < quantity ≤ N` (e.g. 100) in the Cloud Function and return `400 {"error": "quantity must be 1..N"}`.

#### H2 — Special characters in `id` param crash `storeGetProduct` (500)
**Where:** `storeGetProduct?id=<script>alert(1)</script>` (URL-encoded)  
**Evidence:** HTTP 500 `{"error":"failed"}` (compared with non-existent ID → HTTP 200 `{"product":null}`).  
**Impact:** Information leak via differential error mapping (server-side throw vs not-found). Not exploitable as XSS (response is JSON, not echoed into HTML), but a 500 should be a 400/404. May fill error logs.  
**Fix:** Validate `id` against `/^[A-Za-z0-9]+$/` (Firestore ID shape) before querying; return 400 on malformed.

#### H3 — `OrderSuccess` page always announces "Thanks for your order!" even with a bogus/missing `session_id`
**Where:** `src/pages/OrderSuccess.tsx:32`  
**Evidence:** Navigating to `/order/success?session_id=cs_test_bogus` (or even no param) renders a green checkmark and "Thanks for your order! / A confirmation email is on its way." Below it shows "Your payment is being processed. This may take a moment." indefinitely (polls every 3s forever).  
**Impact:** A user whose payment failed and got redirected to success-with-no-order will believe the order was placed. Also, a shareable "Thanks for your order!" URL is misleading.  
**Fix:** Only show the success header when `order` is loaded *and* `order.paymentStatus === "paid"`. Show "Looking up order…" / "Couldn't find this order — check your email or use order lookup" otherwise. Cap polling at e.g. 60s.

---

### 🟡 MEDIUM

#### M1 — Color-contrast violations on every page (WCAG AA)
**Where:** every route, total ~33 nodes across the journey  
**Evidence:** axe `color-contrast` (serious) — primary brand color (orange `#E25C3D`) used as button background with white text fails AA 4.5:1; `text-primary` underline links also fail in some contexts.  
**Impact:** Low-vision users may struggle to read CTA buttons. Affects compliance posture.  
**Fix:** Darken the primary color slightly, or change CTA text to a higher-contrast variant. Verify with a contrast checker against the tokens in `tailwind.config.ts`.

#### M2 — Heading-order skips (WCAG best-practice)
**Where:** Catalog, Cart, Checkout, Order Lookup, ProductDetail, 404  
**Evidence:** axe `heading-order` (moderate) — pages jump from `h1` directly to `h3`/`h4` without an `h2`. Specifically, `SheetTitle` in `CartDrawer.tsx` renders an `h2` adjacent to a page `h1`, and product detail uses `h1` then `h3`s in the variant section.  
**Impact:** Screen-reader users navigating by heading lose document structure.  
**Fix:** Use the next consecutive level. For drawer titles, can stay as `h2` since they're modal-scoped — axe sometimes false-positives this; verify per-route.

#### M3 — Cart drawer `isOpen` state is persisted to localStorage
**Where:** `src/lib/cart.ts:54`  
**Evidence verified in browser:** After adding to cart, `localStorage.agentics-store-cart` contains `{"state":{ "items":[...], "isOpen":true }}`. Reloading the page re-opens the drawer overlay even though it can be dismissed.  
**Impact:** Minor — a user who closes the tab with the drawer open then returns sees the drawer auto-opened. Easily dismissed by clicking outside or pressing Esc (this works correctly). Not a blocker.  
**Fix:** One-line — add `partialize: (s) => ({ items: s.items })` to the `persist` options so only `items` is written to storage.

#### M4 — `OrderSuccess` polls every 3s forever when no order is ever found
**Where:** `src/pages/OrderSuccess.tsx:20` — `refetchInterval: (q) => (q.state.data?.printfulId ? false : 3000)`  
**Impact:** Battery/network waste on user devices; if a user lands on `/order/success` with a bad/old `session_id` and walks away, the tab pings the Cloud Function every 3 seconds indefinitely.  
**Fix:** Cap with a counter (e.g. stop after 10 attempts / 30s) and show a "We couldn't confirm this order — look it up" CTA.

---

### 🟢 LOW

#### L1 — Order lookup silently returns `{order: null}` for invalid emails
**Where:** `storeOrderLookup` Cloud Function  
**Evidence:** `{"email":"not-an-email", "orderId":"x"}` and `{"email":"x@y.com", "orderId":"1 OR 1=1"}` both return HTTP 200 `{"order":null}`.  
**Impact:** Intentional anti-enumeration design is fine (don't leak whether email is known). But inconsistent with other endpoints that validate format. Either approach is defensible.  
**Fix:** Optional — return a generic 400 if `email` does not match a basic regex, to give clients faster feedback without leaking presence.

#### L2 — `storeGetOrderBySession?sessionId=bogus` returns `"sessionId required"` error
**Where:** `storeGetOrderBySession`  
**Evidence:** With a non-empty but invalid `sessionId`, error message implies the param is missing.  
**Fix:** Message should be `"order not found"` or similar.

---

## API edge-case test matrix

| # | Endpoint | Input | Expected | Actual | ✓/✗ |
|---|---|---|---|---|---|
| 1 | storeListProducts | GET | 200, 20 products | 200, 20 products, 110 variants | ✓ |
| 2 | storeGetProduct?id=valid | GET | 200, product object | 200 | ✓ |
| 3 | storeGetProduct?id=DOES_NOT_EXIST | GET | 200 + null | 200 + null | ✓ |
| 4 | storeGetProduct (no id) | GET | 400 | 400 "id required" | ✓ |
| 5 | storeGetProduct?id=`<script>alert(1)</script>` | GET | 400 | **500** | ✗ H2 |
| 6 | storeShippingRates (US, valid) | POST | 200, ≥1 rate | 200, 1 rate ($4.99) | ✓ |
| 7 | storeShippingRates (no recipient) | POST | 400 | 400 specific msg | ✓ |
| 8 | storeShippingRates (empty items) | POST | 400 | 400 "items 1..50 required" | ✓ |
| 9 | storeShippingRates (bad country code) | POST | 400 | **500** "failed to compute shipping" | △ |
| 10 | storeShippingRates GET | GET | 405 | 405 "POST only" | ✓ |
| 11 | storeCreateCheckoutSession (valid) | POST | 200 + Stripe URL | 200, valid cs_test_ session | ✓ |
| 12 | createCheckoutSession (no email) | POST | 400 | 400 "valid email required" | ✓ |
| 13 | createCheckoutSession (bad shipping rate) | POST | 400 | 400 "shipping rate no longer valid" | ✓ |
| 14 | createCheckoutSession (qty -1) | POST | 400 | **500** | ✗ H1 |
| 15 | createCheckoutSession (qty 99999) | POST | 400 or 200 with cap | **500** | ✗ H1 |
| 16 | storeGetOrderBySession (no sid) | GET | 400 | 400 | ✓ |
| 17 | storeGetOrderBySession (bogus sid) | GET | 404 / null | 400 misleading msg | △ L2 |
| 18 | storeOrderLookup (anything) | POST | 200 + null (anti-enum) | 200 + null | ✓ design |
| 19 | CORS preflight from evil.example.com | OPTIONS | 204 with allow-origin=store.agentics.org | ✓ correctly restricts | ✓ |

---

## UI journey checklist

| # | Journey | Result |
|---|---|---|
| 1 | Home loads in <2s | ✓ (1.2s) |
| 2 | Catalog shows 20 products | ✓ |
| 3 | Product detail loads, structured data present | ✓ (3 JSON-LD blocks) |
| 4 | Add to cart opens drawer with correct count | ✓ |
| 5 | Drawer +/- buttons adjust qty | ✓ |
| 6 | Cart page reflects items + accepts qty changes | ✓ |
| 7 | Negative quantity coerces to 0 → removes item | ✓ (intended) |
| 8 | Zero quantity removes item | ✓ |
| 9 | Multi-item cart works | ✓ |
| 10 | Checkout blank submit → 6 field errors | ✓ |
| 11 | Checkout invalid email → flagged | ✓ |
| 12 | Calc shipping with real address → live rates returned | ✓ ($4.99 USPS) |
| 13 | Pay with Stripe → live `cs_test_...` session created | ✓ (HTTP 200) |
| 14 | OrderSuccess with bogus session_id | ✗ H3 misleading "Thanks for your order!" |
| 15 | OrderSuccess with no session_id | ✗ H3 same problem |
| 16 | Order lookup page renders | ✓ |
| 17 | 404 page shows "Not Found" | ✓ |
| 18 | Mobile (375px) home/catalog/checkout — no horizontal overflow | ✓ |
| 19 | Tablet (768px) home | ✓ |
| 20 | Cart drawer Esc + click-outside dismissal | ✓ |
| 21 | Cart drawer state persistence | ✗ M3 isOpen persisted |

---

## Recommended fix priority

1. **C1, C2** — a11y violations are quick code fixes (one `aria-label` each) and clear compliance wins.
2. **H1, H2** — API-side input validation tightening (5-10 lines per endpoint).
3. **H3, M4** — `OrderSuccess` UX: gate the success message on confirmed payment + cap the polling loop.
4. **M1** — color-contrast review for the brand orange used in CTAs.
5. **M3** — one-line `partialize` in `cart.ts`.
6. **L1, L2** — error-message wording polish.

---

## Test reproduction

Scripts live alongside this report: [`journey.mjs`](journey.mjs), [`a11y.mjs`](a11y.mjs).

```bash
# 1. Start dev server (in repo root)
npm install && npm run dev

# 2. Install Playwright + axe in a scratch dir
mkdir -p /tmp/qe-run && cd /tmp/qe-run
npm init -y && npm install playwright@1.60.0 axe-core@4.10.0
npx playwright install chromium --with-deps

# 3. Copy and run the suites
cp <repo>/qe/journey.mjs <repo>/qe/a11y.mjs .
node journey.mjs
node a11y.mjs
```

API tests are inline `curl` invocations against `https://us-central1-agenticsorg.cloudfunctions.net/` — see the test matrix above for exact payloads.
