import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import ProductCard from "@/components/ProductCard";
import SEO, { breadcrumbJsonLd } from "@/components/SEO";
import { listProducts } from "@/lib/api";

export default function Catalog() {
  const [query, setQuery] = useState("");
  const { data: products = [], isLoading, error } = useQuery({
    queryKey: ["products"],
    queryFn: listProducts,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q)
    );
  }, [products, query]);

  return (
    <div className="container py-12">
      <SEO
        path="/catalog"
        title="Catalog"
        description={`Browse all ${products.length || "Agentics Foundation"} products — apparel, hats, mugs, drinkware, and accessories. Print-on-demand fulfillment.`}
        jsonLd={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Catalog", path: "/catalog" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            numberOfItems: products.length,
            itemListElement: products.slice(0, 20).map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `https://store.agentics.org/product/${p.id}`,
              name: p.name,
            })),
          },
        ]}
      />
      <h1 className="font-heading text-4xl md:text-5xl font-bold uppercase tracking-tight mb-2">
        Catalog
      </h1>
      <p className="text-muted-foreground mb-8">
        {products.length} {products.length === 1 ? "product" : "products"}
      </p>

      <div className="mb-8 max-w-md">
        <Input
          type="search"
          placeholder="Search products…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load products. Please refresh.
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-md bg-muted animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-center py-12 text-muted-foreground">
          {query ? "No products match your search." : "No products available yet."}
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {filtered.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
