import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SEO from "@/components/SEO";
import { lookupOrder } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

export default function OrderLookup() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [orderId, setOrderId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user?.email) setEmail(user.email);
    else setEmail("");
  }, [user]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const order = await lookupOrder(email.trim(), orderId.trim());
      if (!order) {
        setError("We couldn't find that order. Please check the email and order ID.");
      } else {
        navigate(`/order/${order.id}`);
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container py-16 max-w-md">
      <SEO
        path="/order"
        title="Track an Order"
        description="Look up your Agentics Store order status by email and order ID."
      />
      <h1 className="font-heading text-4xl font-bold uppercase mb-2">Order Lookup</h1>
      <p className="text-muted-foreground mb-8">
        Enter the email used at checkout and your order ID.
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={!!user?.email}
          />
          {user?.email && (
            <p className="text-xs text-muted-foreground mt-1">Using your signed-in account.</p>
          )}
        </div>
        <div>
          <Label htmlFor="orderId">Order ID</Label>
          <Input id="orderId" required value={orderId} onChange={(e) => setOrderId(e.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Looking up…" : "Look up order"}
        </Button>
      </form>
    </div>
  );
}
