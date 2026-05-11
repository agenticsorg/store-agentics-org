# store.agentics.org

Public storefront for Agentics merch. React + Vite + shadcn/ui. Deploys to Cloud Run on `agentics-487016`.

See `crm/docs/ADR-013-store-agentics-org-public-storefront.md` for design.

## Develop

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Deploy

```bash
docker build --platform=linux/amd64 \
  --build-arg VITE_FIREBASE_FUNCTIONS_URL="https://us-central1-agenticsorg.cloudfunctions.net" \
  --build-arg VITE_STRIPE_PUBLISHABLE_KEY="$STRIPE_PUBLISHABLE_KEY" \
  -t us-central1-docker.pkg.dev/agentics-487016/store-agentics-org/store-agentics-org:latest .
```
