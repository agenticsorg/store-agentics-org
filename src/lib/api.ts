import type { CartItem, MerchOrder, MerchProduct, ShippingAddress, ShippingRate } from "./types";

const FUNCTIONS_BASE =
  import.meta.env.VITE_FIREBASE_FUNCTIONS_URL ??
  "https://us-central1-agenticsorg.cloudfunctions.net";

class ApiError extends Error {
  constructor(public status: number, message: string, public detail?: unknown) {
    super(message);
  }
}

async function request<T>(name: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail: unknown = undefined;
    try {
      detail = await res.json();
    } catch {
      /* noop */
    }
    throw new ApiError(res.status, `${name} failed (${res.status})`, detail);
  }
  return res.json() as Promise<T>;
}

export async function listProducts(): Promise<MerchProduct[]> {
  const data = await request<{ products: MerchProduct[] }>("storeListProducts");
  return data.products ?? [];
}

export async function getProduct(id: string): Promise<MerchProduct | null> {
  const data = await request<{ product: MerchProduct | null }>(
    `storeGetProduct?id=${encodeURIComponent(id)}`
  );
  return data.product;
}

export async function getShippingRates(
  items: Array<{ productId?: string; variantId: number; catalogVariantId?: number; quantity: number }>,
  recipient: ShippingAddress
): Promise<ShippingRate[]> {
  const data = await request<{ rates: ShippingRate[] }>("storeShippingRates", {
    method: "POST",
    body: JSON.stringify({ items, recipient }),
  });
  return data.rates ?? [];
}

export async function createCheckoutSession(payload: {
  items: CartItem[];
  recipient: ShippingAddress;
  shippingRateId: string;
  email: string;
}): Promise<{ sessionId: string; url: string }> {
  return request("storeCreateCheckoutSession", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getOrderBySession(sessionId: string): Promise<MerchOrder | null> {
  const data = await request<{ order: MerchOrder | null }>(
    `storeGetOrderBySession?sessionId=${encodeURIComponent(sessionId)}`
  );
  return data.order;
}

export async function lookupOrder(
  email: string,
  orderId: string
): Promise<MerchOrder | null> {
  const data = await request<{ order: MerchOrder | null }>("storeOrderLookup", {
    method: "POST",
    body: JSON.stringify({ email, orderId }),
  });
  return data.order;
}

export { ApiError };
