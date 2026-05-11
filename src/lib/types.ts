export interface PrintfulVariant {
  id: number;
  catalogVariantId?: number;
  name: string;
  size: string;
  color: string;
  price: string;
  retailPrice: string;
  inStock: boolean;
}

export interface PrintfulFile {
  type: string;
  url: string;
  thumbnailUrl: string;
}

export interface MerchProduct {
  id: string;
  printfulId: number;
  name: string;
  description: string;
  storeDescription?: string;
  thumbnailUrl: string;
  variants: PrintfulVariant[];
  files: PrintfulFile[];
  isActive: boolean;
  publicListed?: boolean;
  category?: string;
  sortOrder?: number;
  syncedAt: string;
  createdAt: string;
}

export type MerchOrderStatus =
  | "draft"
  | "pending"
  | "failed"
  | "canceled"
  | "inprocess"
  | "onhold"
  | "partial"
  | "fulfilled";

export type PaymentStatus = "pending" | "paid" | "refunded" | "failed";

export interface MerchOrderItem {
  variantId: number;
  name: string;
  quantity: number;
  price: string;
  retailPrice: string;
  thumbnailUrl: string;
}

export interface MerchOrderShipment {
  carrier: string;
  service: string;
  trackingNumber: string;
  trackingUrl: string;
  shippedAt: string;
}

export interface MerchOrder {
  id: string;
  printfulId?: number;
  status: MerchOrderStatus;
  paymentStatus: PaymentStatus;
  source: "admin" | "storefront";
  items: MerchOrderItem[];
  shipments: MerchOrderShipment[];
  recipientName: string;
  recipientEmail: string;
  customerEmail?: string;
  subtotal: string;
  shippingCost: string;
  total: string;
  stripeSessionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShippingAddress {
  name: string;
  email: string;
  address1: string;
  address2?: string;
  city: string;
  stateCode: string;
  countryCode: string;
  zip: string;
  phone?: string;
}

export interface ShippingRate {
  id: string;
  name: string;
  rate: string;
  currency: string;
  minDeliveryDays?: number;
  maxDeliveryDays?: number;
}

export interface CartItem {
  variantId: number;
  catalogVariantId?: number;
  productId: string;
  productName: string;
  variantName: string;
  size: string;
  color: string;
  thumbnailUrl: string;
  retailPrice: string;
  quantity: number;
}
