import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { defaultProducts, getProductRouteSlug } from "@/data/products";
import { fetchShopifyCommerceProducts, isShopifyConfigured, mergeShopifyProducts, normalizeShopifyCart, SHOPIFY_API_PROXY_PATH, shopifyConfigurationError } from "./shopify";

describe("Shopify browser transport", () => {
  it("uses a same-origin Pages Function and keeps runtime credentials off the client", () => {
    expect(SHOPIFY_API_PROXY_PATH).toBe("/api/shopify");
    expect(isShopifyConfigured).toBe(true);
    expect(shopifyConfigurationError).toBeNull();
  });

  it("keeps the cart ID in the current tab session instead of restoring it after a window closes", () => {
    const source = readFileSync("client/src/lib/shopify.ts", "utf8");
    expect(source).toContain("window.sessionStorage.getItem(CART_STORAGE_KEY)");
    expect(source).toContain("window.sessionStorage.setItem(CART_STORAGE_KEY, id)");
    expect(source).not.toContain("window.localStorage.getItem(CART_STORAGE_KEY)");
  });
});

describe("Shopify catalog and cart response mapping", () => {
  it("maps Shopify product galleries and inventory availability from the live Storefront response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { products: {
      nodes: [{
        id: "gid://shopify/Product/1",
        handle: "first-love",
        title: "First Love",
        description: "A live Shopify description.",
        featuredImage: { url: "https://cdn.shopify.com/first-love-cover.jpg", altText: "Bottle" },
        images: { nodes: [{ id: "gid://shopify/ProductImage/1", url: "https://cdn.shopify.com/first-love-detail.jpg", altText: "Bottle detail" }] },
        variants: { nodes: [{
          id: "gid://shopify/ProductVariant/1",
          title: "10ml",
          availableForSale: true,
          currentlyNotInStock: true,
          quantityAvailable: 0,
          sku: "ISTH-FL-1113-10",
          price: { amount: "1099.00", currencyCode: "INR" },
          compareAtPrice: { amount: "1299.00", currencyCode: "INR" },
          selectedOptions: [{ name: "Size", value: "10ml" }],
        }] },
      }],
      pageInfo: { hasNextPage: false, endCursor: null },
    } } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const products = await fetchShopifyCommerceProducts();
      expect(products?.[0].media).toEqual([{ id: "gid://shopify/ProductImage/1", kind: "image", url: "https://cdn.shopify.com/first-love-detail.jpg", fit: "contain", alt: "Bottle detail" }]);
      expect(products?.[0].commerce.variants[0]).toMatchObject({ price: "1099.00", compareAtPrice: "1299.00", availableForSale: true, currentlyNotInStock: true, quantityAvailable: 0 });
      const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
      const body = JSON.parse(String(request?.body));
      expect(body.query).toContain("images(first: 20)");
      expect(body.query).toContain("currentlyNotInStock");
      expect(body.query).toContain("quantityAvailable");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("normalizes Shopify's lines.nodes connection to the array expected by cart UI", () => {
    const line = {
      id: "gid://shopify/CartLine/1",
      quantity: 2,
      cost: {
        amountPerQuantity: { amount: "1200", currencyCode: "INR" },
        totalAmount: { amount: "2400", currencyCode: "INR" },
      },
      merchandise: {
        id: "gid://shopify/ProductVariant/1",
        title: "50ml",
        product: { title: "First Love", handle: "first-love" },
        price: { amount: "1200", currencyCode: "INR" },
      },
    };
    const cart = normalizeShopifyCart({
      id: "gid://shopify/Cart/1",
      checkoutUrl: "https://checkout.example.test/",
      totalQuantity: 2,
      cost: {
        subtotalAmount: { amount: "2400", currencyCode: "INR" },
        totalAmount: { amount: "2400", currencyCode: "INR" },
      },
      lines: { nodes: [line] },
    });
    expect(cart?.lines).toEqual([line]);
    expect(cart?.lines.map((item) => item.id)).toEqual([line.id]);
  });

  it("matches and enriches all ten website products using Shopify handles, including The Ocean's alias", () => {
    const remote = defaultProducts.map((product, index) => {
      const handle = product.id === "sacree-marine" ? "the-oceans" : getProductRouteSlug(product);
      return {
        title: product.id === "sacree-marine" ? "The Oceans" : `${product.name} Shopify`,
        handle,
        description: `Shopify description for ${product.name}`,
        image: `https://cdn.shopify.com/products/${index}.jpg`,
        media: [{ id: `gid://shopify/ProductImage/${index + 1}`, kind: "image" as const, url: `https://cdn.shopify.com/products/${index}-detail.jpg`, alt: product.name }],
        commerce: { id: `gid://shopify/Product/${index + 1}`, handle, variants: [] },
      };
    });
    const merged = mergeShopifyProducts(defaultProducts, remote);
    expect(merged).toHaveLength(10);
    expect(merged.every((product) => product.commerce)).toBe(true);
    expect(merged.every((product) => product.image?.startsWith("https://cdn.shopify.com/"))).toBe(true);
    expect(merged.every((product) => product.media?.some((item) => item.url.includes("-detail.jpg")))).toBe(true);
    expect(merged.find((product) => product.id === "eclat-courinne")?.description).toBe("Shopify description for First Love");
    expect(merged.find((product) => product.id === "sacree-marine")?.name).toBe("The Oceans");
  });
});
