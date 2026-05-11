import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Package, Truck, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function OrderStatus() {
  const { id = "" } = useParams();

  // Without a session-token-based lookup endpoint, we direct the user to the lookup form.
  return (
    <div className="container py-12 max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link to="/"><ArrowLeft className="mr-2 h-4 w-4" /> Home</Link>
      </Button>
      <h1 className="font-heading text-3xl font-bold uppercase mb-4">Order #{id.slice(0, 8)}…</h1>
      <p className="text-muted-foreground mb-6">
        For the latest status, please verify your order using the email at checkout.
      </p>
      <div className="rounded-lg border border-border p-6 space-y-4">
        <div className="flex items-center gap-3"><Package className="h-5 w-5 text-primary" /><span>Order placed</span><Badge>received</Badge></div>
        <div className="flex items-center gap-3 text-muted-foreground"><Truck className="h-5 w-5" /><span>In production / shipped</span></div>
        <div className="flex items-center gap-3 text-muted-foreground"><CheckCircle2 className="h-5 w-5" /><span>Delivered</span></div>
      </div>
      <div className="mt-6 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900 text-sm">
        <AlertTriangle className="h-4 w-4 mt-0.5" />
        <p>To see live status, use the lookup form with your email address.</p>
      </div>
      <Button asChild className="mt-6"><Link to="/order">Look up by email</Link></Button>
    </div>
  );
}
