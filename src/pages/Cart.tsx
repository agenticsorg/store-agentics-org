import { Link } from "react-router-dom";
import { Trash2, ArrowRight, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import SEO from "@/components/SEO";
import { useCart } from "@/lib/cart";
import { formatPrice } from "@/lib/utils";

export default function Cart() {
  const { items, remove, setQuantity, subtotal } = useCart();

  if (items.length === 0) {
    return (
      <div className="container py-16 text-center">
        <SEO path="/cart" title="Cart" noindex />
        <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <h1 className="font-heading text-3xl font-bold uppercase mb-2">Cart is empty</h1>
        <p className="text-muted-foreground mb-6">Find something you love.</p>
        <Button asChild><Link to="/catalog">Browse products</Link></Button>
      </div>
    );
  }

  return (
    <div className="container py-12">
      <SEO path="/cart" title="Cart" noindex />
      <h1 className="font-heading text-4xl font-bold uppercase mb-8">Cart</h1>
      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {items.map((item) => (
            <div key={item.variantId} className="flex gap-4 rounded-lg border border-border p-4">
              <img src={item.thumbnailUrl} alt={item.productName} className="h-24 w-24 rounded object-cover bg-muted" />
              <div className="flex-1 min-w-0">
                <h3 className="font-medium leading-tight">{item.productName}</h3>
                <p className="text-sm text-muted-foreground mt-1">{item.size} · {item.color}</p>
                <div className="mt-3 flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => setQuantity(item.variantId, Math.max(0, parseInt(e.target.value || "0", 10)))}
                    className="w-16 rounded border border-input bg-background px-2 py-1 text-sm"
                  />
                  <Button variant="ghost" size="sm" onClick={() => remove(item.variantId)}>
                    <Trash2 className="h-4 w-4 mr-1" /> Remove
                  </Button>
                </div>
              </div>
              <div className="text-right">
                <span className="font-medium">{formatPrice(parseFloat(item.retailPrice) * item.quantity)}</span>
              </div>
            </div>
          ))}
        </div>

        <aside className="rounded-lg border border-border p-6 h-fit">
          <h2 className="font-heading text-xl font-bold uppercase mb-4">Order Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-medium">{formatPrice(subtotal())}</span>
            </div>
            <p className="text-xs text-muted-foreground">Shipping calculated at checkout.</p>
          </div>
          <Separator className="my-4" />
          <Button asChild size="lg" className="w-full">
            <Link to="/checkout">Checkout <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
