import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import SEO from "@/components/SEO";
import { useCart } from "@/lib/cart";
import { createCheckoutSession, getShippingRates, ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import type { ShippingRate } from "@/lib/types";
import { useAuth } from "@/hooks/useAuth";

const schema = z.object({
  email: z.string().email("Valid email required"),
  name: z.string().min(2, "Name required"),
  address1: z.string().min(3, "Address required"),
  address2: z.string().optional(),
  city: z.string().min(1, "City required"),
  stateCode: z.string().min(2, "State / region required").max(3),
  zip: z.string().min(3, "Postal code required"),
  countryCode: z.string().length(2, "Country code (2 letters)"),
  phone: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export default function Checkout() {
  const navigate = useNavigate();
  const { items, subtotal } = useCart();
  const { user } = useAuth();
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [selectedRate, setSelectedRate] = useState<string>("");
  const [loadingRates, setLoadingRates] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      name: "",
      address1: "",
      address2: "",
      city: "",
      stateCode: "",
      zip: "",
      countryCode: "US",
      phone: "",
    },
  });

  const prefilledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user) return;
    if (prefilledFor.current === user.uid) return;
    const email = user.email ?? "";
    const name = user.displayName ?? "";
    if (!form.getValues("email") && email) form.setValue("email", email, { shouldValidate: false });
    if (!form.getValues("name") && name) form.setValue("name", name, { shouldValidate: false });
    prefilledFor.current = user.uid;
  }, [user, form]);

  if (items.length === 0) {
    navigate("/cart");
    return null;
  }

  async function onCalculateRates(values: FormValues) {
    setLoadingRates(true);
    try {
      const result = await getShippingRates(
        items.map((i) => ({ productId: i.productId, variantId: i.variantId, catalogVariantId: i.catalogVariantId, quantity: i.quantity })),
        { ...values, address2: values.address2 ?? "" }
      );
      setRates(result);
      if (result[0]) setSelectedRate(result[0].id);
    } catch (err) {
      const msg = err instanceof ApiError ? `Error ${err.status}` : "Could not calculate shipping";
      toast.error(msg);
    } finally {
      setLoadingRates(false);
    }
  }

  async function onPlaceOrder(values: FormValues) {
    if (!selectedRate) {
      toast.error("Please select a shipping option");
      return;
    }
    setSubmitting(true);
    try {
      const { url } = await createCheckoutSession({
        items,
        recipient: { ...values, address2: values.address2 ?? "" },
        shippingRateId: selectedRate,
        email: values.email,
      });
      window.location.href = url;
    } catch (err) {
      toast.error(err instanceof ApiError ? `Error ${err.status}` : "Checkout failed");
      setSubmitting(false);
    }
  }

  const shippingCost = rates.find((r) => r.id === selectedRate)?.rate;
  const total = subtotal() + (shippingCost ? parseFloat(shippingCost) : 0);

  return (
    <div className="container py-12">
      <SEO path="/checkout" title="Checkout" noindex />
      <h1 className="font-heading text-4xl font-bold uppercase mb-8">Checkout</h1>
      <form
        onSubmit={form.handleSubmit(rates.length ? onPlaceOrder : onCalculateRates)}
        className="grid lg:grid-cols-3 gap-8"
      >
        <div className="lg:col-span-2 space-y-6">
          <section>
            <h2 className="font-heading text-2xl font-bold uppercase mb-4">Contact</h2>
            <div className="grid gap-4">
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...form.register("email")} />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-heading text-2xl font-bold uppercase mb-4">Shipping Address</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" {...form.register("name")} />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="address1">Address</Label>
                <Input id="address1" {...form.register("address1")} />
                {form.formState.errors.address1 && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.address1.message}</p>
                )}
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="address2">Apartment, suite, etc. (optional)</Label>
                <Input id="address2" {...form.register("address2")} />
              </div>
              <div>
                <Label htmlFor="city">City</Label>
                <Input id="city" {...form.register("city")} />
                {form.formState.errors.city && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.city.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="stateCode">State / Province</Label>
                <Input id="stateCode" placeholder="e.g. CA, NY, ON" {...form.register("stateCode")} />
                <p className="text-xs text-muted-foreground mt-1">2-letter state/province code</p>
                {form.formState.errors.stateCode && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.stateCode.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="zip">ZIP / Postal code</Label>
                <Input id="zip" {...form.register("zip")} />
                {form.formState.errors.zip && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.zip.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="countryCode">Country</Label>
                <Input id="countryCode" placeholder="US" maxLength={2} {...form.register("countryCode")} />
                <p className="text-xs text-muted-foreground mt-1">2-letter country code (US, CA, GB, AU, ...)</p>
                {form.formState.errors.countryCode && (
                  <p className="text-xs text-destructive mt-1">{form.formState.errors.countryCode.message}</p>
                )}
              </div>
            </div>
          </section>

          {rates.length > 0 && (
            <section>
              <h2 className="font-heading text-2xl font-bold uppercase mb-4">Shipping</h2>
              <div className="space-y-2">
                {rates.map((rate) => (
                  <label
                    key={rate.id}
                    className="flex items-center justify-between rounded-md border border-border p-3 cursor-pointer hover:border-primary"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="shippingRate"
                        value={rate.id}
                        checked={selectedRate === rate.id}
                        onChange={() => setSelectedRate(rate.id)}
                      />
                      <div>
                        <p className="text-sm font-medium">{rate.name}</p>
                        {rate.minDeliveryDays != null && rate.maxDeliveryDays != null && (
                          <p className="text-xs text-muted-foreground">
                            {rate.minDeliveryDays}–{rate.maxDeliveryDays} business days
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-sm font-medium">{formatPrice(rate.rate, rate.currency)}</span>
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="rounded-lg border border-border p-6 h-fit">
          <h2 className="font-heading text-xl font-bold uppercase mb-4">Order Summary</h2>
          <div className="space-y-3 text-sm">
            {items.map((i) => (
              <div key={i.variantId} className="flex justify-between gap-2">
                <span className="line-clamp-1">
                  {i.quantity}× {i.productName}
                </span>
                <span className="font-medium whitespace-nowrap">
                  {formatPrice(parseFloat(i.retailPrice) * i.quantity)}
                </span>
              </div>
            ))}
          </div>
          <Separator className="my-4" />
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatPrice(subtotal())}</span></div>
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>{shippingCost ? formatPrice(shippingCost) : "—"}</span>
            </div>
            <Separator className="my-2" />
            <div className="flex justify-between font-semibold text-base"><span>Total</span><span>{formatPrice(total)}</span></div>
          </div>
          <Button type="submit" size="lg" className="w-full mt-6" disabled={loadingRates || submitting}>
            {loadingRates
              ? "Calculating shipping…"
              : rates.length === 0
                ? "Calculate shipping"
                : submitting
                  ? "Redirecting to Stripe…"
                  : "Pay with Stripe"}
          </Button>
          <p className="text-xs text-muted-foreground text-center mt-3">
            You'll be redirected to Stripe for secure payment.
          </p>
        </aside>
      </form>
    </div>
  );
}
