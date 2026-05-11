import { loadStripe, type Stripe } from "@stripe/stripe-js";

const PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? "";

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    if (!PUBLISHABLE_KEY) {
      console.warn("[stripe] VITE_STRIPE_PUBLISHABLE_KEY is not set");
      stripePromise = Promise.resolve(null);
    } else {
      stripePromise = loadStripe(PUBLISHABLE_KEY);
    }
  }
  return stripePromise;
}
