import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";
import { useCart } from "@/lib/cart";
import { getOrderBySession } from "@/lib/api";
import { formatPrice } from "@/lib/utils";

export default function OrderSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id") ?? "";
  const clearCart = useCart((s) => s.clear);

  const { data: order, isLoading, refetch } = useQuery({
    queryKey: ["order-session", sessionId],
    queryFn: () => getOrderBySession(sessionId),
    enabled: !!sessionId,
    refetchInterval: (q) => (q.state.data?.printfulId ? false : 3000),
  });

  useEffect(() => {
    if (order?.paymentStatus === "paid") clearCart();
  }, [order?.paymentStatus, clearCart]);

  return (
    <div className="container py-16 max-w-2xl">
      <SEO path="/order/success" title="Order Confirmed" noindex />
      <div className="text-center">
        <CheckCircle2 className="mx-auto h-16 w-16 text-primary mb-4" />
        <h1 className="font-heading text-4xl font-bold uppercase mb-2">Thanks for your order!</h1>
        <p className="text-muted-foreground">A confirmation email is on its way.</p>
      </div>

      {!sessionId && (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          Missing session reference. <Link to="/order" className="underline">Look up your order</Link> with email + order ID.
        </p>
      )}

      {isLoading && <p className="mt-8 text-center text-sm text-muted-foreground">Loading order details…</p>}

      {order && (
        <div className="mt-10 rounded-lg border border-border p-6">
          <div className="flex justify-between mb-4">
            <span className="text-sm text-muted-foreground">Order ID</span>
            <code className="text-xs">{order.id}</code>
          </div>
          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.variantId} className="flex justify-between text-sm">
                <span>{item.quantity}× {item.name}</span>
                <span className="font-medium">{formatPrice(parseFloat(item.retailPrice) * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatPrice(order.subtotal)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{formatPrice(order.shippingCost)}</span></div>
            <div className="flex justify-between font-semibold mt-2"><span>Total</span><span>{formatPrice(order.total)}</span></div>
          </div>
          <Button asChild className="w-full mt-6">
            <Link to={`/order/${order.id}`}>Track this order <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </div>
      )}

      {!order && !isLoading && sessionId && (
        <div className="mt-8 rounded-md border border-border p-4 text-center">
          <p className="text-sm text-muted-foreground">
            Your payment is being processed. This may take a moment.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Refresh
          </Button>
        </div>
      )}

      <div className="mt-8 text-center">
        <Button asChild variant="outline">
          <Link to="/catalog">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
