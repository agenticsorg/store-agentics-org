import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import type { MerchProduct } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

interface Props {
  product: MerchProduct;
}

export default function ProductCard({ product }: Props) {
  const prices = product.variants.map((v) => parseFloat(v.retailPrice)).filter((n) => !Number.isNaN(n));
  const min = prices.length ? Math.min(...prices) : 0;
  const max = prices.length ? Math.max(...prices) : 0;
  const inStock = product.variants.some((v) => v.inStock);

  return (
    <Link to={`/product/${product.id}`} className="group block">
      <Card className="overflow-hidden border-border transition-all hover:border-primary hover:shadow-lg">
        <div className="aspect-square bg-muted overflow-hidden">
          {product.thumbnailUrl ? (
            <img
              src={product.thumbnailUrl}
              alt={product.name}
              className="h-full w-full object-cover transition-transform group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center text-muted-foreground">No image</div>
          )}
        </div>
        <CardContent className="p-4">
          <h3 className="font-heading text-lg font-semibold leading-tight line-clamp-2">
            {product.name}
          </h3>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-sm font-medium text-primary">
              {min === max ? formatPrice(min) : `${formatPrice(min)} – ${formatPrice(max)}`}
            </span>
            {!inStock && (
              <span className="text-xs uppercase tracking-wider text-destructive">Out of stock</span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
