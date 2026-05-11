# store.agentics.org — Claude Code Configuration

## Project

Agentics merch store — React + Vite + TypeScript SPA served via nginx on Cloud Run. Products sourced from Printful (print-on-demand). Payments via Stripe. Optional Google OAuth sign-in via Firebase Auth.

**Live URL**: https://store.agentics.org  
**Cloud Run**: `store-agentics-org` in `agentics-487016 / us-central1`  
**Firebase project**: `agenticsorg` (Firestore + Auth)

## Rules

- Do what has been asked; nothing more, nothing less
- NEVER create files unless absolutely necessary — prefer editing existing files
- NEVER create documentation unless explicitly requested
- ALWAYS read a file before editing it
- NEVER commit secrets, credentials, or .env files
- Keep files under 500 lines

## Structure

```
src/
  App.tsx                        routes
  lib/
    api.ts                       Cloud Function callers
    cart.ts                      cart state (localStorage)
    firebase.ts                  Google OAuth (optional sign-in)
    stripe.ts                    Stripe.js loader
    types.ts                     shared TypeScript types
    utils.ts
  components/
    Header.tsx, Footer.tsx       layout
    CartDrawer.tsx               slide-out cart
    ProductCard.tsx              catalog card
    SEO.tsx, ScrollToTop.tsx     utility
    AccountMenu.tsx              Google sign-in menu
    ui/                          shadcn/ui components
  pages/
    Home.tsx                     hero + featured products
    Catalog.tsx                  product grid + filters
    ProductDetail.tsx            single product
    Cart.tsx                     cart review
    Checkout.tsx                 Stripe checkout redirect
    OrderSuccess.tsx             post-payment confirmation
    OrderStatus.tsx              order lookup by email
    OrderLookup.tsx
    NotFound.tsx
  hooks/                         (if any)
public/
  favicon.svg, robots.txt, sitemap.xml, site.webmanifest
docs/
  ADR-013-store-agentics-org-public-storefront.md
  ADR-025-store-google-oauth-optional.md
scripts/
  deploy.sh
Dockerfile                       multi-stage: node build → nginx serve
nginx.conf                       CSP headers, SPA fallback
```

## Development

```bash
npm install
npm run dev          # http://localhost:8080
npm run typecheck
npm run build
```

### Environment variables

Copy `.env.example` to `.env.local` and fill in values:

```bash
VITE_FIREBASE_FUNCTIONS_URL=https://us-central1-agenticsorg.cloudfunctions.net
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
VITE_GA4_PROPERTY_ID=G-...
```

For local emulators:

```bash
VITE_FIREBASE_FUNCTIONS_URL=http://localhost:5001/agenticsorg/us-central1 npm run dev
```

## Cloud Function endpoints

All deployed to `https://us-central1-agenticsorg.cloudfunctions.net/`

| Function | Method | Purpose |
|----------|--------|---------|
| `getProducts` | GET | List Printful catalog |
| `getProduct` | GET | Single product detail |
| `createCheckoutSession` | POST | Stripe Checkout session |
| `stripeWebhook` | POST | Stripe webhook — fulfil order via Printful |
| `getOrderStatus` | GET | Order lookup by email + order ID |
| `manageMerch` | POST | Admin: sync/manage Printful products |

Functions source: `crm/dashboard/functions/src/api/` in the [agenticsorg/agentics](https://github.com/agenticsorg/agentics) monorepo.

## Deployment

```bash
./scripts/deploy.sh
```

Or manually:

```bash
# 1. Build
npm run build

# 2. Docker (requires VITE_ build args)
docker build \
  --build-arg VITE_FIREBASE_FUNCTIONS_URL=https://us-central1-agenticsorg.cloudfunctions.net \
  --build-arg VITE_STRIPE_PUBLISHABLE_KEY=pk_live_... \
  --build-arg VITE_GA4_PROPERTY_ID=G-... \
  -t us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:latest .

docker push us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:latest

# 3. Cloud Run
gcloud run deploy store-agentics-org \
  --image us-central1-docker.pkg.dev/agentics-487016/cloud-run-source-deploy/store-agentics-org:latest \
  --project=agentics-487016 \
  --region=us-central1 \
  --allow-unauthenticated
```

## Secrets (GCP Secret Manager — project: agenticsorg)

| Secret | Used by |
|--------|---------|
| `STRIPE_SECRET_KEY` | createCheckoutSession, stripeWebhook |
| `STRIPE_WEBHOOK_SECRET` | stripeWebhook |
| `PRINTFUL_API_KEY` | getProducts, getProduct, manageMerch |
| `RESEND_API_KEY` | order confirmation emails |

Build-time env vars (`VITE_*`) are baked into the JS bundle at Docker build time — not runtime secrets.

## Design

- [ADR-013](docs/ADR-013-store-agentics-org-public-storefront.md) — full storefront architecture
- [ADR-025](docs/ADR-025-store-google-oauth-optional.md) — optional Google OAuth sign-in
