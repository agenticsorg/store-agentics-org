import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProductCard from "@/components/ProductCard";
import SEO, { storeJsonLd } from "@/components/SEO";
import { listProducts } from "@/lib/api";

export default function Home() {
  const { data: products = [], isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: listProducts,
  });
  const featured = products.slice(0, 4);

  return (
    <div>
      <SEO
        path="/"
        title="Official Agentics Foundation Merch"
        description="Shop official Agentics Foundation merchandise — premium hoodies, t-shirts, mugs, hats, and accessories. Print-on-demand, fulfilled responsibly."
        jsonLd={storeJsonLd}
      />
      <section className="relative overflow-hidden bg-gradient-to-br from-primary/10 via-background to-accent/30">
        <div className="container py-20 md:py-32">
          <div className="max-w-2xl">
            <h1 className="font-heading text-5xl md:text-7xl font-bold uppercase tracking-tight">
              Wear the
              <span className="block text-primary">Movement</span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground">
              Official Agentics Foundation merchandise. Premium print-on-demand apparel and accessories — built to last, fulfilled responsibly.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button asChild size="lg">
                <Link to="/catalog">
                  Shop Catalog <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/order">Track an Order</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="container py-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h2 className="font-heading text-3xl md:text-4xl font-bold uppercase">
              Featured Products
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">Hand-picked from the catalog.</p>
          </div>
          <Button asChild variant="link">
            <Link to="/catalog">View all <ArrowRight className="ml-1 h-4 w-4" /></Link>
          </Button>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-square rounded-md bg-muted animate-pulse" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <p className="text-center py-12 text-muted-foreground">
            Our catalog is being prepared. Check back soon.
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {featured.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
