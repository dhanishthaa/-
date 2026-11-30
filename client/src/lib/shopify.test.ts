import { describe, expect, it } from "vitest";
import { defaultProducts, getProductRouteSlug } from "@/data/products";
import { mergeShopifyProducts, normalizeShopifyApiVersion, normalizeShopifyCart, normalizeShopifyStoreDomain } from "./shopify";

describe("Shopify configuration normalization", () => {
  it("accepts a bare host and a full HTTPS URL without duplicating the scheme", () => {
    expect(normalizeShopifyStoreDomain("08iag9-ay.myshopify.com")).toBe("08iag9-ay.myshopify.com");
    expect(normalizeShopifyStoreDomain("https://08iag9-ay.myshopify.com/")).toBe("08iag9-ay.myshopify.com");
    expect(normalizeShopifyStoreDomain(" https://SHOP.EXAMPLE.COM/ ")).toBe("shop.example.com");
  });

  it("rejects malformed domains and defaults an empty API version to the current version", () => {
    expect(normalizeShopifyStoreDomain("https://08iag9-ay.myshopify.com/store")).toBeNull();
    expect(normalizeShopifyStoreDomain("http://08iag9-ay.myshopify.com")).toBeNull();
    expect(normalizeShopifyApiVersion("")).toBe("2026-10");
    expect(normalizeShopifyApiVersion("2026-10")).toBe("2026-10");
    expect(normalizeShopifyApiVersion("2026-08")).toBeNull();
  });
});

describe("Shopify catalog and cart response mapping", () => {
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
        image: `https://cdn.shopify.com/products/${index}.jpg`,
        commerce: { id: `gid://shopify/Product/${index + 1}`, handle, variants: [] },
      };
    });
    const merged = mergeShopifyProducts(defaultProducts, remote);
    expect(merged).toHaveLength(10);
    expect(merged.every((product) => product.commerce)).toBe(true);
    expect(merged.every((product) => product.image?.startsWith("https://cdn.shopify.com/"))).toBe(true);
    expect(merged.find((product) => product.id === "sacree-marine")?.name).toBe("The Oceans");
  });
});
