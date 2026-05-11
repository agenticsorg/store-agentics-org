#!/usr/bin/env bash
# Deploy store.agentics.org to Cloud Run
# Usage: ./scripts/deploy.sh [--skip-build]
#
# Requires these env vars (or set them below):
#   VITE_FIREBASE_FUNCTIONS_URL
#   VITE_STRIPE_PUBLISHABLE_KEY
#   VITE_GA4_PROPERTY_ID
set -euo pipefail

PROJECT="agentics-487016"
REGION="us-central1"
SERVICE="store-agentics-org"
IMAGE="us-central1-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE}:latest"

# Defaults — override via env or edit here
FUNCTIONS_URL="${VITE_FIREBASE_FUNCTIONS_URL:-https://us-central1-agenticsorg.cloudfunctions.net}"
STRIPE_PK="${VITE_STRIPE_PUBLISHABLE_KEY:-}"
GA4_ID="${VITE_GA4_PROPERTY_ID:-}"

echo "==> Checking gcloud auth..."
gcloud auth print-access-token > /dev/null 2>&1 || {
  echo "Not authenticated. Run: gcloud auth login"
  exit 1
}

if [[ "${1:-}" != "--skip-build" ]]; then
  echo "==> Type-checking..."
  npm run typecheck

  echo "==> Building frontend..."
  npm run build
fi

echo "==> Pruning Docker (free disk space)..."
docker system prune -f

echo "==> Configuring Docker auth..."
gcloud auth configure-docker us-central1-docker.pkg.dev --quiet

echo "==> Building Docker image..."
docker build \
  --build-arg VITE_FIREBASE_FUNCTIONS_URL="$FUNCTIONS_URL" \
  --build-arg VITE_STRIPE_PUBLISHABLE_KEY="$STRIPE_PK" \
  --build-arg VITE_GA4_PROPERTY_ID="$GA4_ID" \
  -t "$IMAGE" .

echo "==> Pushing image..."
docker push "$IMAGE"

echo "==> Deploying to Cloud Run..."
gcloud run deploy "$SERVICE" \
  --image "$IMAGE" \
  --project="$PROJECT" \
  --region="$REGION" \
  --allow-unauthenticated \
  --quiet

echo ""
echo "Deployed: https://store.agentics.org"
