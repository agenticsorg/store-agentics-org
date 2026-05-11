import { Link, NavLink } from "react-router-dom";
import { ShoppingBag, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import AccountMenu from "@/components/AccountMenu";

export default function Header() {
  const itemCount = useCart((s) => s.itemCount());
  const open = useCart((s) => s.open);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <span className="font-heading text-2xl font-bold tracking-wider text-primary">
            AGENTICS
          </span>
          <span className="font-heading text-lg uppercase tracking-widest text-muted-foreground">
            Store
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6">
          <NavLink
            to="/catalog"
            className={({ isActive }) =>
              `text-sm font-medium hover:text-primary ${isActive ? "text-primary" : "text-foreground"}`
            }
          >
            Shop
          </NavLink>
          <NavLink
            to="/order"
            className={({ isActive }) =>
              `text-sm font-medium hover:text-primary ${isActive ? "text-primary" : "text-foreground"}`
            }
          >
            Order Lookup
          </NavLink>
          <a
            href="https://agentics.org"
            className="text-sm font-medium text-foreground hover:text-primary"
          >
            agentics.org
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/catalog" aria-label="Search catalog">
              <Search className="h-5 w-5" />
            </Link>
          </Button>
          <AccountMenu />
          <Button
            variant="ghost"
            size="icon"
            onClick={open}
            aria-label={`Cart with ${itemCount} items`}
            className="relative"
          >
            <ShoppingBag className="h-5 w-5" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {itemCount}
              </span>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
