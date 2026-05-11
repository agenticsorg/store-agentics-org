import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="container py-12 grid gap-8 md:grid-cols-4">
        <div>
          <span className="font-heading text-2xl font-bold tracking-wider text-primary">
            AGENTICS
          </span>
          <p className="mt-2 text-sm text-muted-foreground">
            Official Agentics Foundation merchandise. Print-on-demand fulfillment.
          </p>
        </div>
        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider mb-3">Shop</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link to="/catalog" className="hover:text-primary">All Products</Link></li>
            <li><Link to="/cart" className="hover:text-primary">Cart</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider mb-3">Support</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link to="/order" className="hover:text-primary">Track Order</Link></li>
            <li><a href="mailto:hello@agentics.org" className="hover:text-primary">Contact</a></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider mb-3">Agentics</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><a href="https://agentics.org" className="hover:text-primary">agentics.org</a></li>
            <li><a href="https://agentics.org/about" className="hover:text-primary">About</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="container py-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Agentics Foundation. Powered by Printful + Stripe.
        </div>
      </div>
    </footer>
  );
}
