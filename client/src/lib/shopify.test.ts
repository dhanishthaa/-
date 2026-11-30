import { describe, expect, it } from "vitest";
import { defaultProducts, getProductRouteSlug } from "@/data/products";
import { isShopifyConfigured, mergeShopifyProducts, normalizeShopifyCart, SHOPIFY_API_PROXY_PATH, shopifyConfigurationError } from "./shopify";

describe("Shopify browser transport", () => {
  it("uses a same-origin Pages Function and keeps runtime credentials off the client", () => {
    expect(SHOPIFY_API_PROXY_PATH).toBe("/api/shopify");
    expect(isShopifyConfigured).toBe(true);
    expect(shopifyConfigurationError).toBeNull();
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
        description: `Shopify description for ${product.name}`,
        image: `https://cdn.shopify.com/products/${index}.jpg`,
        commerce: { id: `gid://shopify/Product/${index + 1}`, handle, variants: [] },
      };
    });
    const merged = mergeShopifyProducts(defaultProducts, remote);
    expect(merged).toHaveLength(10);
    expect(merged.every((product) => product.commerce)).toBe(true);
    expect(merged.every((product) => product.image?.startsWith("https://cdn.shopify.com/"))).toBe(true);
    expect(merged.find((product) => product.id === "eclat-courinne")?.description).toBe("Shopify description for First Love");
    expect(merged.find((product) => product.id === "sacree-marine")?.name).toBe("The Oceans");
  });
});
