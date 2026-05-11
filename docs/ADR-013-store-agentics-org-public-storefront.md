# ADR-013: store.agentics.org — Public Merch Storefront

**Status**: Proposed
**Date**: 2026-04-29
**Author**: Claude (AI-assisted), with rUv
**Branch**: `feat/store-agentics-org`
**Supersedes**: ADR-005 Phase 5 (Storefront & Public Catalog) — elevated from "low priority/future" to a first-class deliverable.
**Related**: ADR-005 (Printful Integration), ADR-006 (Printful Enhanced), ADR-010 (Secure MCP), ADR-012 (ADR Management)

---

## 1. Context

### 1.1 Current State

The Agentics merch platform today is **admin-only**. `manage.agentics.org/merch` (built in `crm/management-ui`) provides:

- Product sync from Printful → Firestore (`merch_products`)
- Order sync from Printful → Firestore (`merch_orders`)
- Manual order creation by staff (no payments — Printful is billed against the org account)
- Catalog browsing of Printful's full product library
- Webhook receiver for order/shipment status updates
- Dashboard analytics (revenue, top sellers, fulfillment status, out-of-stock alerts)

Backend lives in `crm/dashboard/functions/src/api/manage-merch.ts` and exports seven HTTP Cloud Functions (`merchSyncProducts`, `merchSyncOrders`, `merchStoreStats`, `merchShippingRates`, `merchCatalog`, `merchCreateOrder`, `merchWebhook`) on the `agenticsorg` Firebase project. The `PRINTFUL_API_KEY` lives in Google Secret Manager on `agentics-487016` (per memory notes; ADR-005 anticipated copying to `agenticsorg` — verify in §10).

Customers today have **no way to buy merch**. There is no payment flow, no public catalog, no cart, and no checkout.

### 1.2 What We Want

A public-facing storefront at **`store.agentics.org`** where:

1. Anyone can browse the active product catalog without authentication.
2. Customers add items to a cart and check out with credit card (Stripe).
3. On successful payment, an order is automatically placed with Printful and recorded in Firestore.
4. Order status (placed → in production → shipped → delivered) is visible to the customer via an order-lookup page (email + order ID) and to staff at `manage.agentics.org/merch`.
5. Staff can manage which products are exposed publicly, set retail prices, and view all customer orders alongside existing admin-created orders.

### 1.3 Constraints

- **Reuse Printful integration** — the auth/sync/webhook plumbing in `manage-merch.ts` is working. Do not duplicate it.
- **Single source of truth** — customer orders and staff-placed orders live in the same `merch_orders` Firestore collection so the management dashboard sees everything.
- **Vite + shadcn template** — agentics-org-v2 (`agentics-org-v2/` submodule) is the canonical frontend stack: React 18 + Vite 5 + TypeScript + shadcn/ui + TanStack Query + react-router 6 + react-hook-form + zod. The new storefront uses the same stack.
- **GCP-deployed** — Cloud Run on `agentics-487016`, fronted by Cloudflare. Same shape as agentics-org-v2 (multistage Dockerfile → nginx:alpine, port 8080).
- **Stripe required** — Payment processing must be added; today no Stripe SDK is wired into either app's frontend (only schema references in v2's Supabase types).

---

## 2. Decision

Create a **new sibling app** `store-agentics-org/` at the repo root, scaffolded from the agentics-org-v2 vite/shadcn template, deployed independently to Cloud Run as `store-agentics-org` on `agentics-487016`, mapped to `store.agentics.org` via Cloudflare CNAME → Cloud Run domain mapping.

Extend the existing Firebase Functions backend (`crm/dashboard/functions`) with a new public-facing module **`api/store.ts`** that exposes a small, hardened set of public endpoints. The existing `manage-merch.ts` admin endpoints stay unchanged. Both modules share the same Printful client, Firestore collections, and webhook handler.

Add **Stripe Checkout** as the payment processor. Stripe webhook (`checkout.session.completed`) triggers Printful order creation server-side, ensuring no order can be placed without verified payment.

---

## 3. Architecture

### 3.1 High-Level Diagram

```
┌──────────────────────┐      ┌────────────────────────┐
│  store.agentics.org  │      │ manage.agentics.org    │
│  (Cloud Run, public) │      │ (Cloud Run, staff)     │
└──────────┬───────────┘      └────────────┬───────────┘
           │                               │
           │ public API                    │ admin API (Firebase Auth)
           ▼                               ▼
┌────────────────────────────────────────────────────────┐
│       Firebase Functions on agenticsorg                 │
│  ┌──────────────────┐    ┌────────────────────────┐   │
│  │ api/store.ts     │    │ api/manage-merch.ts     │   │
│  │ (public)         │    │ (admin, existing)       │   │
│  └────────┬─────────┘    └────────────┬────────────┘   │
│           │                           │                 │
│           └───────────┬───────────────┘                 │
│                       ▼                                 │
│             shared printfulClient + Firestore           │
└────────────┬──────────────────────────┬─────────────────┘
             │                          │
             ▼                          ▼
       ┌──────────┐               ┌──────────┐
       │ Printful │               │  Stripe  │
       │   API    │               │ Checkout │
       └──────────┘               └──────────┘
```

### 3.2 Order Lifecycle (Customer Flow)

1. Customer browses `store.agentics.org` → product cards rendered from `storeListProducts` (only products where `isActive && publicListed`)
2. Customer adds items to cart (client-side state, persisted to `localStorage`)
3. Customer hits checkout → frontend calls `storeCreateCheckoutSession` with cart contents + shipping address
4. Backend validates cart, computes Printful shipping rates, creates a Stripe Checkout session, persists a `pending` document in `merch_orders` with `source: 'storefront'` and `stripeSessionId`
5. Customer is redirected to Stripe-hosted Checkout, pays with card
6. Stripe POSTs `checkout.session.completed` to `storeStripeWebhook`
7. Webhook handler verifies signature, retrieves the matching `merch_orders` document, calls Printful `POST /orders` with `confirm: true`, updates the document with `printfulId`, sets status to `pending` (Printful's own state machine)
8. Customer is redirected to `/order/success?session_id=...` which calls `storeGetOrderBySession`
9. Existing `merchWebhook` (Printful → Firestore) updates status as Printful processes the order — same code path as admin-created orders

### 3.3 Why a Separate App (not a route in agentics-org-v2)?

- **Blast radius**: Storefront outages must not affect agentics.org or vice-versa. Independent Cloud Run services give independent rollout, scaling, and rollback.
- **Bundle size**: Storefront ships Stripe.js, cart logic, and checkout UI; agentics.org should not pay this cost.
- **Domain isolation**: `store.agentics.org` carries different cookies, CSP, and analytics than `agentics.org`. Separate origins make this clean.
- **Independent deploys**: The store can be iterated rapidly without coordinating with marketing site changes.

### 3.4 Why Reuse `crm/dashboard/functions` (not a new functions project)?

The Printful client, Firestore schema, secrets, webhook handler, and admin dashboard analytics already live there. Splitting public/admin across two Functions deployments would force secret duplication, double webhook plumbing, and divergent schemas. A single deployment with two route modules (`store.ts`, `manage-merch.ts`) keeps shared code shared and lets the admin dashboard query the same `merch_orders` documents customers create.

---

## 4. New Repository Layout

```
store-agentics-org/             # NEW — sibling to agentics-org-v2/
  src/
    pages/
      Home.tsx                  # Hero + featured products
      Catalog.tsx               # Full product grid w/ filter/search
      ProductDetail.tsx         # Variant picker, add to cart
      Cart.tsx                  # Cart drawer/page
      Checkout.tsx              # Shipping form → Stripe Checkout redirect
      OrderSuccess.tsx          # Post-payment confirmation
      OrderLookup.tsx           # Email + order ID lookup
      OrderStatus.tsx           # Status timeline w/ tracking link
    components/
      ProductCard.tsx
      VariantSelector.tsx
      CartDrawer.tsx
      ShippingForm.tsx          # react-hook-form + zod
      OrderTimeline.tsx
    lib/
      api.ts                    # fetch wrappers for storeListProducts etc.
      cart.ts                   # cart store (Zustand or React context + localStorage)
      stripe.ts                 # Stripe.js loader
      types.ts                  # Re-export shared types from crm/management-ui/src/lib/merch-types.ts (copy, not import — different repos at deploy time)
    hooks/
      useCart.ts
      useProducts.ts            # TanStack Query
      useOrder.ts
  Dockerfile                    # Multistage: node:20-alpine → nginx:alpine, port 8080
  nginx.conf                    # SPA routing + gzip + asset caching
  vite.config.ts                # Same as agentics-org-v2
  package.json
  README.md

crm/dashboard/functions/src/
  api/
    store.ts                    # NEW — public-facing endpoints
    manage-merch.ts             # EXISTING — unchanged
    _printful.ts                # NEW — extracted shared Printful client
                                # (refactor: pull printfulFetch + rate-limit out of manage-merch.ts)
  index.ts                      # Add exports for new store* functions
```

---

## 5. Public API Surface (`api/store.ts`)

All endpoints CORS-enabled for `https://store.agentics.org` only. No Firebase Auth required (public). Aggressive rate limiting via Firebase Functions concurrency settings + per-IP token bucket in Firestore.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/storeListProducts` | Public catalog — filter by `isActive=true AND publicListed=true`. Returns id, name, description, thumbnail, retail price range, in-stock variants. |
| GET | `/storeGetProduct?id=` | Single-product detail with variant matrix and pricing. |
| POST | `/storeShippingRates` | `{items, recipient}` → rate options from Printful. Pre-checkout. |
| POST | `/storeCreateCheckoutSession` | `{items, recipient, shippingRateId, email}` → `{stripeSessionUrl, sessionId}`. Creates a `pending` Firestore order. |
| POST | `/storeStripeWebhook` | Stripe webhook receiver. Verifies signature, places Printful order on `checkout.session.completed`. |
| GET | `/storeGetOrderBySession?sessionId=` | Look up order by Stripe session (used by `/order/success` page). Only returns orders created in the last hour to avoid enumeration. |
| POST | `/storeOrderLookup` | `{email, orderId}` → order details. Rate-limited; returns 200 + null if mismatch (no enumeration leak). |

Existing `merchWebhook` (Printful) handles status updates for both admin-created and customer-created orders — no changes needed.

---

## 6. Data Model Changes

### 6.1 `merch_products` — additions

```ts
{
  // ... existing fields ...
  publicListed: boolean;       // NEW — controls visibility on store.agentics.org
  retailPrice: string;         // EXISTING — used as customer-facing price
  storeDescription?: string;   // NEW — marketing copy distinct from Printful's product description
  category?: string;           // NEW — for store-side filtering (apparel, accessories, etc.)
  sortOrder?: number;          // NEW — staff-controlled display order
}
```

Default `publicListed: false` for all existing products. Staff opts products in via `manage.agentics.org/merch/products/:id`.

### 6.2 `merch_orders` — additions

```ts
{
  // ... existing fields ...
  source: 'admin' | 'storefront';     // NEW — track origin
  stripeSessionId?: string;            // NEW — link to Stripe Checkout
  stripePaymentIntentId?: string;      // NEW — link to Stripe Payment
  customerEmail: string;               // NEW (was sometimes blank for admin orders)
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'failed';  // NEW
  paidAt?: Timestamp;                  // NEW
}
```

### 6.3 New collection: `store_rate_limits`

Per-IP request counters for storefront endpoints with TTL via scheduled cleanup function.

### 6.4 New collection: `store_carts` *(optional, phase 3)*

For abandoned-cart recovery emails. Phase 1 stores cart in localStorage only.

---

## 7. Secrets & Configuration

### 7.1 New secrets (Google Secret Manager on `agenticsorg` — same project as Functions)

| Secret | Purpose |
|--------|---------|
| `STRIPE_SECRET_KEY` | Stripe API key (server-side). Already exists per ADR-005 §Phase 5. Verify scope. |
| `STRIPE_WEBHOOK_SECRET` | Verify Stripe webhook signatures. Already exists. Confirm it's the storefront-specific one or create a new endpoint signing secret for `storeStripeWebhook`. |
| `STORE_FRONTEND_ORIGIN` | `https://store.agentics.org` — for CORS allowlist. (env var, not secret-grade) |

### 7.2 Existing secrets reused

- `PRINTFUL_API_KEY` (currently on `agentics-487016`; verify mirror on `agenticsorg` or use cross-project access).
- `RESEND_API_KEY` for order-confirmation emails (reuse from ADR-004).

### 7.3 Frontend env vars (build-time, baked into Vite bundle)

- `VITE_STRIPE_PUBLISHABLE_KEY` (publishable key — safe to ship to browser)
- `VITE_FIREBASE_FUNCTIONS_URL` (e.g. `https://us-central1-agenticsorg.cloudfunctions.net`)
- `VITE_GA4_PROPERTY_ID` (analytics)

---

## 8. Frontend Stack & Conventions

Match `agentics-org-v2` exactly:

- React 18.3, Vite 5.4, TypeScript 5.8
- shadcn/ui via @radix-ui primitives + lucide-react
- TanStack Query 5 for server state
- react-router-dom 6 for routing
- react-hook-form 7 + @hookform/resolvers + zod for forms
- @stripe/stripe-js + @stripe/react-stripe-js for Checkout redirect
- Cart state: lightweight Zustand store with `persist` middleware → localStorage (avoids context re-renders)
- Theme: same orange (#E25C3D) brand palette

Cart UX: side-drawer pattern (shadcn `Sheet`), persistent across pages, optimistic add-to-cart with toast confirmation.

---

## 9. GCP Deployment

### 9.1 Cloud Run service

- **Service**: `store-agentics-org`
- **Project**: `agentics-487016` (same as agentics-org-v2)
- **Region**: `us-central1`
- **Image**: `us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:<sha>`
- **Min instances**: 0 (cold-start acceptable for storefront)
- **Max instances**: 10
- **Memory**: 256 MiB
- **CPU**: 1
- **Concurrency**: 80
- **Allow unauthenticated**: yes (public site)

### 9.2 Domain mapping

- Cloudflare DNS: `store.agentics.org` CNAME → `ghs.googlehosted.com` (Cloud Run domain mapping target)
- Cloud Run domain mapping: `store.agentics.org` → `store-agentics-org` service
- TLS: Google-managed certificate (automatic via Cloud Run domain mapping)

### 9.3 Build & deploy

Two-stage deploy mirroring agentics-org-v2:

```bash
# 1. Build & push image
docker build --platform=linux/amd64 \
  -t us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:$(git rev-parse --short HEAD) \
  store-agentics-org/

docker push us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:$(git rev-parse --short HEAD)

# 2. Deploy
gcloud run deploy store-agentics-org \
  --project agentics-487016 \
  --region us-central1 \
  --image us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:$(git rev-parse --short HEAD) \
  --allow-unauthenticated \
  --port 8080 \
  --memory 256Mi \
  --max-instances 10 \
  --set-env-vars "VITE_FIREBASE_FUNCTIONS_URL=..."
```

Functions deploy (only the new exports):

```bash
firebase deploy \
  --project agenticsorg \
  --only functions:storeListProducts,functions:storeGetProduct,functions:storeShippingRates,functions:storeCreateCheckoutSession,functions:storeStripeWebhook,functions:storeGetOrderBySession,functions:storeOrderLookup
```

### 9.4 CORS

- `manage-merch.ts` endpoints continue to allow `https://manage.agentics.org` only.
- `store.ts` endpoints allow `https://store.agentics.org` only.
- Stripe webhook accepts requests from Stripe IPs only (verified by signature, not origin).

---

## 10. Open Questions / Pre-Implementation Verification

1. **`PRINTFUL_API_KEY` location**: ADR-005 anticipated mirroring to `agenticsorg`. Confirm where it currently lives and where Functions read it. If still on `agentics-487016`, either copy to `agenticsorg` or use `gcloud secrets add-iam-policy-binding` to grant the Functions runtime SA cross-project read.
2. **`STRIPE_SECRET_KEY` scope**: Existing key (per memory: `agenticsorg/STRIPE_SECRET_KEY`) — confirm it's a live-mode key, not test, and that it's the same Stripe account that will receive storefront payments.
3. **Stripe webhook signing secret**: Is the existing `STRIPE_WEBHOOK_SECRET` for an existing endpoint, or shared? Stripe issues a unique signing secret per endpoint — we'll need a new one for `storeStripeWebhook`.
4. **Tax**: Stripe Tax vs. flat-rate vs. none for v1? Recommend Stripe Tax for v1 — it's a one-flag enable on Checkout.
5. **Refund flow**: Out of scope for v1. Refunds processed manually via Stripe dashboard + Printful dashboard. Firestore order updated by hand.
6. **Cart abandonment / email capture**: Phase 3.
7. **Inventory**: Printful is print-on-demand (no inventory), but variant `inStock` flags exist. Honor them at add-to-cart and checkout.
8. **Auth for order history**: Optional Firebase Auth for logged-in customers to see all their orders without re-entering email + order ID. Phase 3.

---

## 11. Phasing

### Phase 1 — MVP storefront (2 weeks)
- Scaffold `store-agentics-org/` from agentics-org-v2 template
- `api/store.ts` with the 7 endpoints
- Stripe Checkout integration (server-side session, webhook → Printful order)
- Pages: Home, Catalog, ProductDetail, Cart, Checkout, OrderSuccess, OrderLookup, OrderStatus
- Cloud Run deploy + Cloudflare CNAME
- Add `publicListed` toggle to MerchProductDetail in `manage.agentics.org`

### Phase 2 — Polish (1 week)
- Order confirmation email via Resend
- GA4 ecommerce events (view_item, add_to_cart, begin_checkout, purchase)
- Improved order timeline (carrier ETA, tracking link)
- Mobile responsive review
- Empty/error states
- SEO: Open Graph tags, sitemap.xml, robots.txt

### Phase 3 — Growth (later)
- Customer auth for order history
- Abandoned cart recovery emails (uses `store_carts` collection)
- Discount codes
- Embeddable product widget for agentics.org
- Refund tooling in `manage.agentics.org/merch`

---

## 12. Security Considerations

- **No Printful API key in browser** — all Printful calls server-side only.
- **No Stripe secret key in browser** — only publishable key.
- **Webhook signature verification** — both Stripe and Printful webhooks verify HMAC signatures.
- **Idempotency** — Stripe `checkout.session.completed` webhook is idempotent (Stripe retries up to 3 days). Use `stripeSessionId` as idempotency key when creating Printful orders to prevent duplicate fulfillment on webhook retry.
- **Rate limiting** — `store_rate_limits` collection with per-IP token bucket on `storeShippingRates`, `storeCreateCheckoutSession`, `storeOrderLookup`.
- **PII** — customer name/address stored in `merch_orders` (already true for admin orders). No card details ever touch our infrastructure (Stripe Checkout hosted page).
- **CORS** — strict origin allowlist; storefront endpoints reject all other origins.
- **No order enumeration** — `storeOrderLookup` returns 200/null for both "not found" and "wrong email" to prevent probing.
- **CSP** on `nginx.conf`: allow `js.stripe.com`, `*.stripe.com`, `*.cloudfunctions.net`; deny everything else.

---

## 13. Observability

- Cloud Logging on Functions (already in place)
- Firestore audit log for `merch_orders` writes
- Stripe Dashboard as source-of-truth for payment health
- GA4 ecommerce funnel: catalog → cart → checkout → success
- Cloud Monitoring uptime check on `https://store.agentics.org/` and `/storeListProducts`

---

## 14. Rollout / Cutover

1. Merge `feat/store-agentics-org` to main behind a "Coming Soon" landing page.
2. Deploy Functions in test mode (Stripe test keys, internal product flagged `publicListed`).
3. End-to-end test with a single low-value product, real Printful order, Stripe test cards.
4. Switch Stripe to live mode + flag 5–10 launch products `publicListed: true`.
5. Update Cloudflare CNAME → enable `store.agentics.org`.
6. Announce.

---

## 15. Consequences

### Positive
- First customer-facing revenue channel. Removes manual staff-mediated ordering as the only path.
- Reuses existing Printful integration — minimal backend duplication.
- Independent deploys — store changes never risk `agentics.org` or `manage.agentics.org`.
- Same Firestore source-of-truth — admin dashboard sees customer orders automatically.

### Negative / Trade-offs
- Adds Stripe to the dependency surface (PCI scope handled by Stripe Checkout, but ops surface grows).
- Three separate Cloud Run services to monitor (`agentics-org-v2`, `manage-agentics-org`, `store-agentics-org`).
- Refunds are manual in v1 — staff have to reconcile Stripe ↔ Printful by hand.
- Public endpoints expand attack surface; rate limiting and CORS strictness become load-bearing.

### Risks
- **Webhook race**: Stripe webhook fires before frontend `/order/success` page loads → user sees "pending" briefly. Mitigate with optimistic UI on success page.
- **Printful order failure post-payment**: If Stripe charges but Printful order creation fails, we have a paid order with no fulfillment. Mitigate: retry Printful order creation 3× with backoff; if still failing, flag the order `paymentStatus: paid, status: failed` and alert staff via Resend email; refund tooling in admin UI (Phase 3).
- **Cross-project secret access**: If `PRINTFUL_API_KEY` stays on `agentics-487016`, the `agenticsorg` Functions SA needs cross-project Secret Accessor — adds an IAM dependency.

---

## 16. Acceptance Criteria

- [ ] `store.agentics.org` resolves and serves the storefront.
- [ ] A non-staff user can browse, add to cart, check out with a Stripe test card, and see an order confirmation.
- [ ] On payment, a Printful order is created within 30 s of `checkout.session.completed`.
- [ ] The same order appears in `manage.agentics.org/merch/orders` with `source: storefront` and customer email.
- [ ] Order lookup at `/order` works with email + order ID.
- [ ] Printful webhooks update status visible to both customer (lookup page) and staff (admin dashboard).
- [ ] No PCI data passes through our infrastructure (verified via Stripe Checkout integration).
- [ ] CORS rejects requests from origins other than `https://store.agentics.org` for store endpoints.
- [ ] Lighthouse score ≥ 90 on Home and Catalog (mobile).

---

## 17. References

- `crm/dashboard/functions/src/api/manage-merch.ts` — existing admin merch backend
- `crm/management-ui/src/pages/merch/` — existing admin merch UI
- `crm/management-ui/src/lib/merch-types.ts` — shared types
- `agentics-org-v2/` — vite/shadcn template baseline
- ADR-005, ADR-006 — Printful integration history
- [Stripe Checkout docs](https://stripe.com/docs/payments/checkout)
- [Printful Orders API](https://developers.printful.com/docs/#tag/Orders-API)
- [Cloud Run domain mappings](https://cloud.google.com/run/docs/mapping-custom-domains)
