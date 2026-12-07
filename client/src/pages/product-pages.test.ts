import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultProducts, getProductRouteSlug } from "../data/products";
import { getProductPagePath } from "../seo/site";

const readProjectFile = (path: string) => readFileSync(path, "utf8");

const currentProductSlugs = [
  "first-love",
  "kawaii-marshmallow",
  "cashmere-oud",
  "orion",
  "the-ocean",
  "velvet-night",
  "imperial",
  "northern-star",
  "fiery-soul",
  "sweet-seduction",
];

describe("indexable product pages", () => {
  it("connects each product card to its canonical route and keeps unsupported ordering disabled", () => {
    const card = readProjectFile("client/src/components/ProductBottle.tsx");
    const app = readProjectFile("client/src/App.tsx");
    expect(card).toContain("href={getProductPagePath(product)}");
    expect(card).toContain('disabled aria-disabled="true"');
    expect(card).toContain("Choose ${product.name} size");
    expect(card).not.toContain('window.open(whatsappUrl');
    expect(app).toContain('<Route path="/products/:productId" component={ProductDetail} />');
    expect(defaultProducts).toHaveLength(10);
    expect(defaultProducts.map(getProductRouteSlug)).toEqual(currentProductSlugs);
    expect(defaultProducts.map(getProductPagePath)).toEqual(currentProductSlugs.map((slug) => `/products/${slug}/`));
  });

  it("publishes direct permanent redirects for every legacy product URL", () => {
    const redirects = readProjectFile("client/public/_redirects");
    expect(redirects).toContain("/products/eclat-courinne/ /products/first-love/ 301");
    expect(redirects).toContain("/products/lesprit-epice/ /products/cashmere-oud/ 301");
    expect(redirects).toContain("/products/17k-pirate/ /products/orion/ 301");
    expect(redirects).toContain("/products/sacree-marine/ /products/the-ocean/ 301");
    expect(redirects).toContain("/products/nuit-de-velours/ /products/velvet-night/ 301");
    expect(redirects).toContain("/products/enigme-imperial/ /products/imperial/ 301");
    expect(redirects).toContain("/products/reve-oud/ /products/northern-star/ 301");
    expect(readProjectFile("vite.config.ts")).not.toContain("PRODUCT_ROUTE_ALIASES.forEach");
    expect(readProjectFile("server/index.ts")).toContain("res.redirect(301");
  });

  it("shows published descriptions and notes while keeping WhatsApp for questions, not orders", () => {
    const detail = readProjectFile("client/src/pages/ProductDetail.tsx");
    expect(detail).toContain("findProductByRouteSlug");
    expect(detail).toContain("{product.description}");
    expect(detail).toContain("{product.notes}");
    expect(detail).toContain("DEFAULT_WHATSAPP_NUMBER");
    expect(detail).toContain("Our fragrance team can help.");
    expect(detail).not.toContain("current ordering details");
    expect(detail).not.toMatch(/₹|aggregateRating|ratingValue|\\bOffer\\b/);
  });

  it("generates direct static route documents and keeps the missing-photo fallback accessible", () => {
    const vite = readProjectFile("vite.config.ts");
    const gallery = readProjectFile("client/src/components/ProductGallery.tsx");
    expect(vite).toContain("closeBundle()");
    expect(vite).toContain("products/${page.productSlug}/index.html");
    expect(vite).toContain("guides/choosing-a-fragrance/index.html");
    expect(vite).not.toContain("PRODUCT_ROUTE_ALIASES.forEach");
    expect(gallery).toContain('role="img" aria-label={`${product.name} bottle illustration; no product photograph is available`}');
    expect(gallery).toContain("onError={() => setFailedImageUrl(current.url)}");
  });

  it("routes to a Shopify-backed full cart and opens the drawer after a successful add", () => {
    const app = readProjectFile("client/src/App.tsx");
    const context = readProjectFile("client/src/contexts/ShopifyContext.tsx");
    const drawer = readProjectFile("client/src/components/CartDrawer.tsx");
    const cart = readProjectFile("client/src/pages/Cart.tsx");
    const shopify = readProjectFile("client/src/lib/shopify.ts");
    const vite = readProjectFile("vite.config.ts");
    expect(app).toContain('<Route path="/cart" component={Cart} />');
    expect(context).not.toContain('new Event("isth:cart-open")');
    expect(drawer).not.toContain('window.addEventListener("isth:cart-open"');
    expect(drawer).toContain('onClick={() => setOpen(true)}');
    expect(context).toContain("const top = window.scrollY");
    expect(context).toContain("restoreScrollPosition(left, top)");
    expect(cart).toContain("Proceed to checkout");
    expect(cart).toContain("updateLine(line.id");
    expect(shopify).toContain("featuredImage { url altText }");
    expect(vite).toContain('path.join(outputDirectory, "cart", "index.html")');
  });

  it("publishes a useful note-led comparison guide without rankings or performance claims", () => {
    const guide = readProjectFile("client/src/pages/ChoosingAFragrance.tsx");
    const app = readProjectFile("client/src/App.tsx");
    expect(app).toContain('<Route path="/guides/choosing-a-fragrance" component={ChoosingAFragrance} />');
    expect(guide).toContain("defaultProducts.map");
    expect(guide).toContain("getProductPagePath(product)");
    expect(guide).toContain("not a ranking");
    expect(guide).toContain("Prices, sizes, and availability are not displayed");
  });

  it("keeps the landing tagline unchanged while making it the visible semantic H1", () => {
    const landing = readProjectFile("client/src/pages/ZipLanding.tsx");
    expect(landing).toContain("className=\"hero-copy\"");
    expect(landing).toContain("Embrace the fragrance.");
    expect(landing).toContain("Become isth.");
  });
});
