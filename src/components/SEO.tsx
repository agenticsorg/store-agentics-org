import { Helmet } from "react-helmet-async";

const SITE_NAME = "Agentics Store";
const BASE_URL = "https://store.agentics.org";
const DEFAULT_DESCRIPTION =
  "Official Agentics Foundation merchandise. Premium print-on-demand apparel, mugs, hoodies, hats, and accessories — built to last, fulfilled responsibly.";
const DEFAULT_OG_IMAGE = `${BASE_URL}/og-image.png`;

interface Props {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
  type?: "website" | "article" | "product";
  noindex?: boolean;
  jsonLd?: object | object[];
}

export default function SEO({
  title,
  description = DEFAULT_DESCRIPTION,
  path = "",
  image = DEFAULT_OG_IMAGE,
  type = "website",
  noindex = false,
  jsonLd,
}: Props) {
  const fullTitle = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} — Official Agentics Foundation Merch`;
  const url = `${BASE_URL}${path}`;
  const ldArray = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph */}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={type} />
      <meta property="og:image" content={image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {ldArray.map((ld, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(ld)}
        </script>
      ))}
    </Helmet>
  );
}

export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Agentics Foundation",
  url: "https://agentics.org",
  logo: "https://agentics.org/favicon.svg",
  sameAs: ["https://store.agentics.org"],
};

export const storeJsonLd = {
  "@context": "https://schema.org",
  "@type": "Store",
  name: "Agentics Store",
  url: BASE_URL,
  description: DEFAULT_DESCRIPTION,
  parentOrganization: organizationJsonLd,
};

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: it.name,
      item: `${BASE_URL}${it.path}`,
    })),
  };
}

export function productJsonLd(p: {
  name: string;
  description?: string;
  image?: string;
  path: string;
  prices: number[];
  inStock: boolean;
  brand?: string;
}) {
  const min = p.prices.length ? Math.min(...p.prices) : 0;
  const max = p.prices.length ? Math.max(...p.prices) : 0;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description || `${p.name} — official Agentics Foundation merchandise.`,
    image: p.image,
    url: `${BASE_URL}${p.path}`,
    brand: { "@type": "Brand", name: p.brand || "Agentics Foundation" },
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: min.toFixed(2),
      highPrice: max.toFixed(2),
      offerCount: p.prices.length,
      availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${BASE_URL}${p.path}`,
    },
  };
}
