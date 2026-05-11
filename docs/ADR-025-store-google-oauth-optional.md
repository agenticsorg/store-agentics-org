# ADR-025: store.agentics.org — Optional Google OAuth Sign-In

**Status**: Accepted
**Date**: 2026-05-05
**Author**: Claude (AI-assisted), with rUv
**Branch**: `feat/store-agentics-org`
**Related**: ADR-013 (Public Storefront), ADR-014 (Google Workspace Groups — staff auth)

---

## 1. Context

### 1.1 Current state

`store.agentics.org` (built per ADR-013) is a fully **anonymous** storefront:

- No auth library is installed (`store-agentics-org/package.json` has no `firebase`, no auth SDK).
- Checkout (`src/pages/Checkout.tsx`) is a plain react-hook-form: customer types email + shipping address, backend creates a Stripe Checkout Session, Stripe redirects.
- Order lookup (`src/pages/OrderLookup.tsx`) is a two-field form: **email + order ID**. Customers must remember (or dig out of email) the order ID Stripe sent.
- Backend orders (`merch_orders` collection on `agenticsorg`) are keyed by Stripe checkout-session metadata, not by any user identity. There is no `uid` on the order.
- The CRM portal `manage.agentics.org` is on the same Firebase project (`agenticsorg`) and already uses `firebase/auth` with a Google provider — but that flow is **`@agentics.org`-domain-restricted** for staff. We must **not** reuse that whitelist; public customers will sign in with any Google account.

### 1.2 What we want

A "Sign in with Google" affordance on the storefront that is genuinely **optional**:

1. Anonymous checkout works exactly as today. Login is never required.
2. A signed-in customer's Checkout form has email and name **prefilled** from the Google account.
3. A signed-in customer's Order Lookup page has email **prefilled** so they only need the order ID.
4. The signed-in user's name + sign-out are visible in the Header. Signed-out users see a "Sign in" button.

Out of scope for v1 (deferred to a follow-up):

- Binding `uid` onto Firestore `merch_orders` so signed-in users see *all* their orders without an order ID.
- Server-side ID-token verification for any storefront API call (none of today's storefront endpoints need user identity).
- Any other identity provider (Apple, GitHub, email link, etc.).

### 1.3 Constraints

- **No `@agentics.org` whitelist.** The CRM auth helper (`crm/management-ui/src/lib/firebase.ts:38`) signs out non-staff. The storefront must accept any Google account.
- **No backend changes in v1.** Checkout still POSTs the same `email`, `recipient`, `items` payload to `merchCreateCheckoutSession`. Adding `uid` is a follow-up ADR.
- **Bundle budget.** Firebase Auth + App SDK adds ~70–90 KB gzipped. Acceptable: lazy-load is not required for v1, but we import only `firebase/app` and `firebase/auth` (not `firestore`/`storage`).
- **Same Firebase project.** Reuse `agenticsorg`. The Web API key is a non-secret identifier and is committed as a default in code, with `VITE_FIREBASE_*` env-var overrides matching the CRM convention.
- **Firebase Auth authorized domains.** `store.agentics.org` (and the Cloud Run preview URL) must be added to *Authentication → Settings → Authorized domains* in the `agenticsorg` Firebase console before Google OAuth popups will succeed in production.

---

## 2. Decision

Add Firebase Web SDK + Google OAuth to `store-agentics-org` as a **client-only prefill layer**. No backend changes.

### 2.1 Files added

| File | Purpose |
|---|---|
| `src/lib/firebase.ts` | Init `firebase/app` + `firebase/auth`, export `signInWithGoogle()`, `logOut()`, `onAuthChange()`. **No domain restriction.** |
| `src/hooks/useAuth.ts` | React hook returning `{ user, loading }` via `onAuthStateChanged`. |
| `src/components/AccountMenu.tsx` | Header widget: "Sign in" button when signed out; user-name pill + sign-out when signed in. |
| `.env.example` | Documents the four `VITE_FIREBASE_*` variables. |

### 2.2 Files edited

| File | Change |
|---|---|
| `package.json` | Add `firebase` dependency. |
| `src/components/Header.tsx` | Mount `<AccountMenu />` next to cart icon. |
| `src/pages/Checkout.tsx` | When `useAuth()` returns a user, `form.reset({ email, name, ... })` once on first render with auth. User can still edit fields. |
| `src/pages/OrderLookup.tsx` | If signed in, prefill `email` state from `user.email` and disable the email input. |

### 2.3 Auth flow

1. User clicks **Sign in** in Header → `signInWithGoogle()` opens Google popup → on success, `onAuthStateChanged` fires → React tree re-renders.
2. Popup blocked? Helper falls back to `signInWithRedirect`. `getRedirectResult` is awaited at module init so the post-redirect landing is handled silently.
3. Sign-out clears the form prefill back to empty defaults.
4. **No** redirect/guard on any route. Every page works signed out.

---

## 3. Alternatives considered

| Option | Why rejected |
|---|---|
| **Add Google OAuth as the only checkout path** | Forces account creation on a low-friction merch flow; would tank conversion. The whole point is "optional". |
| **Bind `uid` to orders in v1** | Requires editing `crm/dashboard/functions/src/api/store.ts` (Stripe session metadata) + Firestore rules + an Order History page. Doubles the surface area. Better as a follow-up ADR once OAuth is shipped and we know how many users actually sign in. |
| **Magic-link / passwordless email** | Adds an SMTP dependency on the storefront and a longer auth round-trip. Google Sign-In is one click for the audience we expect (developers and Agentics community). |
| **Reuse the CRM `firebase.ts` directly** | That file enforces the `@agentics.org` domain whitelist and would lock out every public customer. We need a parallel, public-facing helper. |

---

## 4. Consequences

### 4.1 Positive

- Returning customers skip 6+ form fields at checkout.
- Order lookup becomes one field (order ID) instead of two for signed-in users.
- Lays groundwork for a future `Order History` page once orders carry `uid`.

### 4.2 Negative / risks

- **Bundle weight**: +~80 KB gzipped on first load. Mitigation: only `firebase/app` + `firebase/auth` imported; no Firestore/Storage on storefront.
- **Authorized domains gotcha**: forgetting to whitelist `store.agentics.org` in the Firebase console makes popups silently fail in prod. Captured in §5 deploy checklist.
- **Popup blockers**: handled by `signInWithRedirect` fallback already used in CRM.
- **No identity verification on backend**: a determined user can spoof `email` in the checkout payload. This was already true before this ADR — Stripe Checkout's customer email is what actually matters for order fulfillment. Documented to avoid false sense of security.

---

## 5. Deploy checklist

1. **Identity Toolkit authorized domains** (`agenticsorg` project) — managed via `gcloud` access token + Identity Toolkit REST, **not** the Firebase console (project convention; matches CRM `manage.agentics.org` setup). Note: PATCH with `updateMask=authorizedDomains` **replaces the whole list**, so first GET, append, then PATCH:

   ```bash
   # GET current list
   curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" \
     -H "x-goog-user-project: agenticsorg" \
     "https://identitytoolkit.googleapis.com/admin/v2/projects/agenticsorg/config" \
     | python3 -c "import sys,json; print(json.load(sys.stdin)['authorizedDomains'])"

   # PATCH with store.agentics.org appended
   curl -s -X PATCH \
     -H "Authorization: Bearer $(gcloud auth print-access-token)" \
     -H "Content-Type: application/json" \
     -H "x-goog-user-project: agenticsorg" \
     "https://identitytoolkit.googleapis.com/admin/v2/projects/agenticsorg/config?updateMask=authorizedDomains" \
     -d '{"authorizedDomains":["localhost","agenticsorg.firebaseapp.com","agenticsorg.web.app","crm-management-667037737667.us-central1.run.app","manage.agentics.org","store.agentics.org"]}'
   ```

   Repeat the PATCH after the storefront's Cloud Run revision URL is known (post-deploy) to add it to the list. Google sign-in is already enabled on the project for the CRM — no Sign-in method toggle needed.
2. `npm run typecheck && npm run build` in `store-agentics-org/`.
3. Docker build + Cloud Run deploy (same flow as ADR-013 §10).
4. Smoke test: signed-out checkout still works → sign in → email/name prefill on Checkout → sign in → email prefill on Order Lookup → sign out → fields editable again.

---

## 6. Follow-ups (out of scope here)

- **ADR-026 (proposed)**: Bind `uid` onto `merch_orders` and add `/account/orders` page. Needs `merchCreateCheckoutSession` to read the Firebase ID token, verify it server-side, and persist `uid` in Stripe session metadata.
- Account-deletion flow (GDPR): not relevant in v1 since no user data is stored — only Firebase Auth records, deletable via console.
