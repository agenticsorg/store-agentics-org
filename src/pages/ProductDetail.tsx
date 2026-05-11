import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SEO, { breadcrumbJsonLd, productJsonLd } from "@/components/SEO";
import { useCart } from "@/lib/cart";
import { getProduct } from "@/lib/api";
import { formatPrice } from "@/lib/utils";

export default function ProductDetail() {
  const { id = "" } = useParams();
  const { data: product, isLoading, error } = useQuery({
    queryKey: ["product", id],
    queryFn: () => getProduct(id),
    enabled: !!id,
  });
  const addToCart = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  const sizes = useMemo(
    () => Array.from(new Set((product?.variants ?? []).map((v) => v.size).filter(Boolean))),
    [product]
  );
  const colors = useMemo(
    () => Array.from(new Set((product?.variants ?? []).map((v) => v.color).filter(Boolean))),
    [product]
  );

  const [selectedSize, setSelectedSize] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("");

  if (isLoading) {
    return (
      <div className="container py-12">
        <div className="grid md:grid-cols-2 gap-12 animate-pulse">
          <div className="aspect-square bg-muted rounded-md" />
          <div className="space-y-4">
            <div className="h-8 bg-muted rounded w-3/4" />
            <div className="h-6 bg-muted rounded w-1/3" />
            <div className="h-24 bg-muted rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="container py-12 text-center">
        <p className="text-muted-foreground mb-4">Product not found.</p>
        <Button asChild variant="outline">
          <Link to="/catalog"><ArrowLeft className="mr-2 h-4 w-4" /> Back to catalog</Link>
        </Button>
      </div>
    );
  }

  const variant = product.variants.find(
    (v) => (!selectedSize || v.size === selectedSize) && (!selectedColor || v.color === selectedColor)
  );
  const canAdd = !!variant && variant.inStock;

  function handleAdd() {
    if (!variant) return;
    addToCart({
      variantId: variant.id,
      catalogVariantId: variant.catalogVariantId,
      productId: product!.id,
      productName: product!.name,
      variantName: variant.name,
      size: variant.size,
      color: variant.color,
      thumbnailUrl: product!.thumbnailUrl,
      retailPrice: variant.retailPrice,
      quantity: 1,
    });
    toast.success("Added to cart", { description: `${product!.name} (${variant.size} · ${variant.color})` });
    openCart();
  }

  const prices = product.variants.map((v) => parseFloat(v.retailPrice)).filter((n) => !Number.isNaN(n));
  const inStock = product.variants.some((v) => v.inStock);

  return (
    <div className="container py-8 md:py-12">
      <SEO
        path={`/product/${product.id}`}
        title={product.name}
        description={(product.storeDescription ?? product.description ?? `${product.name} — official Agentics Foundation merchandise.`).slice(0, 200)}
        image={product.thumbnailUrl}
        type="product"
        jsonLd={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Catalog", path: "/catalog" },
            { name: product.name, path: `/product/${product.id}` },
          ]),
          productJsonLd({
            name: product.name,
            description: product.storeDescription ?? product.description,
            image: product.thumbnailUrl,
            path: `/product/${product.id}`,
            prices,
            inStock,
          }),
        ]}
      />
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link to="/catalog"><ArrowLeft className="mr-2 h-4 w-4" /> Catalog</Link>
      </Button>

      <div className="grid md:grid-cols-2 gap-8 md:gap-12">
        <div className="aspect-square overflow-hidden rounded-lg bg-muted">
          {product.thumbnailUrl && (
            <img src={product.thumbnailUrl} alt={product.name} className="h-full w-full object-cover" />
          )}
        </div>

        <div>
          <h1 className="font-heading text-3xl md:text-4xl font-bold uppercase tracking-tight">
            {product.name}
          </h1>
          {variant && (
            <p className="mt-3 text-2xl font-medium text-primary">
              {formatPrice(variant.retailPrice)}
            </p>
          )}

          {(product.storeDescription ?? product.description) && (
            <p className="mt-4 text-sm text-muted-foreground whitespace-pre-line">
              {product.storeDescription ?? product.description}
            </p>
          )}

          <div className="mt-8 space-y-4">
            {sizes.length > 1 && (
              <div>
                <label className="text-sm font-medium block mb-2">Size</label>
                <Select value={selectedSize} onValueChange={setSelectedSize}>
                  <SelectTrigger><SelectValue placeholder="Select size" /></SelectTrigger>
                  <SelectContent>
                    {sizes.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {colors.length > 1 && (
              <div>
                <label className="text-sm font-medium block mb-2">Color</label>
                <Select value={selectedColor} onValueChange={setSelectedColor}>
                  <SelectTrigger><SelectValue placeholder="Select color" /></SelectTrigger>
                  <SelectContent>
                    {colors.map((c) => (<SelectItem key={c} value={c}>{c}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <Button size="lg" disabled={!canAdd} onClick={handleAdd} className="flex-1">
              <ShoppingBag className="mr-2 h-4 w-4" />
              {!variant ? "Select options" : variant.inStock ? "Add to cart" : "Out of stock"}
            </Button>
          </div>

          {variant && !variant.inStock && (
            <Badge variant="destructive" className="mt-4">Out of stock</Badge>
          )}
        </div>
      </div>
    </div>
  );
}
