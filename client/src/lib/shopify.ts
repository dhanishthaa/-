import type { Product, ProductCommerce, ProductVariant } from "@/data/products";

const storeDomain = String(import.meta.env.VITE_SHOPIFY_STORE_DOMAIN ?? "").trim();
const storefrontToken = String(import.meta.env.VITE_SHOPIFY_STOREFRONT_ACCESS_TOKEN ?? "").trim();
const apiVersion = String(import.meta.env.VITE_SHOPIFY_API_VERSION ?? "2025-10").trim();

export const isShopifyConfigured = Boolean(storeDomain && storefrontToken && !storeDomain.includes("%VITE_") && !storefrontToken.includes("%VITE_"));
const endpoint = isShopifyConfigured ? `https://${storeDomain}/api/${apiVersion}/graphql.json` : "";
const CART_STORAGE_KEY = "isth-shopify-cart-id";

type GraphQlResponse<T> = { data?: T; errors?: Array<{ message?: string }> };
type StorefrontProduct = {
  id: string;
  handle: string;
  title: string;
  descriptionHtml: string;
  featuredImage?: { url: string; altText?: string | null } | null;
  variants: { nodes: Array<{ id: string; title: string; availableForSale: boolean; quantityAvailable?: number | null; sku?: string | null; price: { amount: string; currencyCode: string }; selectedOptions: Array<{ name: string; value: string }> }> };
};

export type ShopifyCartLine = {
  id: string;
  quantity: number;
  cost: { amountPerQuantity: { amount: string; currencyCode: string }; totalAmount: { amount: string; currencyCode: string } };
  merchandise: { id: string; title: string; product: { title: string; handle: string; featuredImage?: { url: string; altText?: string | null } | null }; price: { amount: string; currencyCode: string } };
};

export type ShopifyCart = {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: { subtotalAmount: { amount: string; currencyCode: string }; totalAmount: { amount: string; currencyCode: string } };
  lines: ShopifyCartLine[];
};

const PRODUCT_QUERY = `#graphql
  query IsthProducts {
    products(first: 50, sortKey: TITLE) {
      nodes {
        id
        handle
        title
        descriptionHtml
        featuredImage { url altText }
        variants(first: 20) {
          nodes {
            id
            title
            availableForSale
            quantityAvailable
            sku
            price { amount currencyCode }
            selectedOptions { name value }
          }
        }
      }
    }
  }
`;

const CART_FRAGMENT = `#graphql
  fragment IsthCart on Cart {
    id
    checkoutUrl
    totalQuantity
    cost {
      subtotalAmount { amount currencyCode }
      totalAmount { amount currencyCode }
    }
    lines(first: 50) {
      nodes {
        id
        quantity
        cost { amountPerQuantity { amount currencyCode } totalAmount { amount currencyCode } }
        merchandise {
          ... on ProductVariant {
            id
            title
            product { title handle featuredImage { url altText } }
            price { amount currencyCode }
          }
        }
      }
    }
  }
`;

function readCartId() {
  try { return window.localStorage.getItem(CART_STORAGE_KEY); } catch { return null; }
}

function writeCartId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(CART_STORAGE_KEY, id);
    else window.localStorage.removeItem(CART_STORAGE_KEY);
  } catch { /* Storage can be disabled; checkout still works for the current view. */ }
}

async function storefrontRequest<T>(query: string, variables?: Record<string, unknown>) {
  if (!isShopifyConfigured) throw new Error("Shopify Storefront API is not configured.");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": storefrontToken },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`Shopify request failed (${response.status}).`);
  const payload = await response.json() as GraphQlResponse<T>;
  if (payload.errors?.length) throw new Error(payload.errors.map((error) => error.message).filter(Boolean).join("; ") || "Shopify request failed.");
  if (!payload.data) throw new Error("Shopify returned no data.");
  return payload.data;
}

function sizeForVariant(variant: StorefrontProduct["variants"]["nodes"][number]) {
  return variant.selectedOptions.find((option) => option.name.toLowerCase() === "size")?.value || variant.title;
}

function toCommerceProduct(product: StorefrontProduct): ProductCommerce {
  const variants: ProductVariant[] = product.variants.nodes.map((variant) => ({
    id: variant.id,
    title: variant.title,
    size: sizeForVariant(variant),
    price: variant.price.amount,
    currencyCode: variant.price.currencyCode,
    availableForSale: variant.availableForSale,
    quantityAvailable: variant.quantityAvailable,
    sku: variant.sku,
  }));
  return { id: product.id, handle: product.handle, variants };
}

export async function fetchShopifyCommerceProducts() {
  if (!isShopifyConfigured) return null;
  const data = await storefrontRequest<{ products: { nodes: StorefrontProduct[] } }>(PRODUCT_QUERY);
  return data.products.nodes.map((product) => ({
    title: product.title,
    handle: product.handle,
    commerce: toCommerceProduct(product),
    image: product.featuredImage?.url,
  }));
}

function skuSequence(product: Product) {
  const sku = product.commerce?.variants.find((variant) => variant.sku)?.sku ?? "";
  const match = sku.match(/-(111[1-9]|1120)-/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function mergeShopifyProducts(products: Product[], remote: Awaited<ReturnType<typeof fetchShopifyCommerceProducts>>) {
  if (!remote?.length) return products;
  return products.map((product) => {
    const match = remote.find((candidate) => candidate.handle === product.id || candidate.handle === product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || candidate.title.toLowerCase() === product.name.toLowerCase());
    if (!match) return product;
    return { ...product, commerce: match.commerce, image: product.image ?? match.image };
  }).sort((left, right) => skuSequence(left) - skuSequence(right));
}

async function fetchCart(id: string) {
  const data = await storefrontRequest<{ cart: ShopifyCart | null }>(`${CART_FRAGMENT}\nquery IsthCart($id: ID!) { cart(id: $id) { ...IsthCart } }`, { id });
  return data.cart;
}

export async function getStoredShopifyCart() {
  if (!isShopifyConfigured) return null;
  const id = readCartId();
  if (!id) return null;
  try {
    const cart = await fetchCart(id);
    if (!cart) writeCartId(null);
    return cart;
  } catch {
    writeCartId(null);
    return null;
  }
}

export async function createShopifyCart(variantId: string, quantity: number) {
  const data = await storefrontRequest<{ cartCreate: { cart: ShopifyCart | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartCreate($input: CartInput!) { cartCreate(input: $input) { cart { ...IsthCart } userErrors { message } } }`, { input: { lines: [{ merchandiseId: variantId, quantity }] } });
  if (data.cartCreate.userErrors.length || !data.cartCreate.cart) throw new Error(data.cartCreate.userErrors.map((error) => error.message).join("; ") || "Unable to create cart.");
  writeCartId(data.cartCreate.cart.id);
  return data.cartCreate.cart;
}

export async function addShopifyCartLines(variantId: string, quantity: number) {
  const cartId = readCartId();
  if (!cartId) return createShopifyCart(variantId, quantity);
  const data = await storefrontRequest<{ cartLinesAdd: { cart: ShopifyCart | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lines: [{ merchandiseId: variantId, quantity }] });
  if (data.cartLinesAdd.userErrors.length || !data.cartLinesAdd.cart) throw new Error(data.cartLinesAdd.userErrors.map((error) => error.message).join("; ") || "Unable to add to cart.");
  return data.cartLinesAdd.cart;
}

export async function updateShopifyCartLine(lineId: string, quantity: number) {
  const cartId = readCartId();
  if (!cartId) throw new Error("Cart is no longer available.");
  const data = await storefrontRequest<{ cartLinesUpdate: { cart: ShopifyCart | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lines: [{ id: lineId, quantity }] });
  if (data.cartLinesUpdate.userErrors.length || !data.cartLinesUpdate.cart) throw new Error(data.cartLinesUpdate.userErrors.map((error) => error.message).join("; ") || "Unable to update cart.");
  return data.cartLinesUpdate.cart;
}

export async function removeShopifyCartLine(lineId: string) {
  const cartId = readCartId();
  if (!cartId) throw new Error("Cart is no longer available.");
  const data = await storefrontRequest<{ cartLinesRemove: { cart: ShopifyCart | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesRemove($cartId: ID!, $lineIds: [ID!]!) { cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lineIds: [lineId] });
  if (data.cartLinesRemove.userErrors.length || !data.cartLinesRemove.cart) throw new Error(data.cartLinesRemove.userErrors.map((error) => error.message).join("; ") || "Unable to remove cart item.");
  return data.cartLinesRemove.cart;
}

export function clearStoredShopifyCart() { writeCartId(null); }
