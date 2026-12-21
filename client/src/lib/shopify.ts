import type { Product, ProductCommerce, ProductMedia, ProductVariant } from "@/data/products";
import { getProductRouteSlug, slugifyProductName } from "@/data/products";

export const SHOPIFY_API_PROXY_PATH = "/api/shopify";
export const shopifyConfigurationError: string | null = null;
export const isShopifyConfigured = true;
export const SHOPIFY_PROMOTION_CODE = "ISTH40";
const CART_STORAGE_KEY = "isth-shopify-cart-id";
const LEGACY_CART_STORAGE_KEY = CART_STORAGE_KEY;

type GraphQlResponse<T> = { data?: T; errors?: Array<{ message?: string }> };
type StorefrontProduct = {
  id: string;
  handle: string;
  title: string;
  description: string;
  featuredImage?: { url: string; altText?: string | null } | null;
  images: { nodes: Array<{ id: string; url: string; altText?: string | null }> };
  variants: { nodes: Array<{
    id: string;
    title: string;
    availableForSale: boolean;
    currentlyNotInStock: boolean;
    quantityAvailable?: number | null;
    sku?: string | null;
    price: { amount: string; currencyCode: string };
    compareAtPrice?: { amount: string; currencyCode: string } | null;
    selectedOptions: Array<{ name: string; value: string }>;
  }> };
};
type StorefrontProductConnection = {
  nodes: StorefrontProduct[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
};
type ShopifyCartLineConnection = { nodes: ShopifyCartLine[] };
type ShopifyCartResponse = Omit<ShopifyCart, "lines"> & { lines: ShopifyCartLineConnection };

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
  query IsthProducts($after: String) {
    products(first: 100, after: $after, sortKey: TITLE) {
      nodes {
        id
        handle
        title
        description
        featuredImage { url altText }
        images(first: 20) { nodes { id url altText } }
        variants(first: 100) {
          nodes {
            id
            title
            availableForSale
            currentlyNotInStock
            quantityAvailable
            sku
            price { amount currencyCode }
            compareAtPrice { amount currencyCode }
            selectedOptions { name value }
          }
        }
      }
      pageInfo { hasNextPage endCursor }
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
  try { return window.sessionStorage.getItem(CART_STORAGE_KEY); } catch { return null; }
}

function writeCartId(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(CART_STORAGE_KEY, id);
    else window.sessionStorage.removeItem(CART_STORAGE_KEY);
  } catch { /* Storage can be disabled; checkout still works for the current view. */ }
}

function clearLegacyPersistentCart() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(LEGACY_CART_STORAGE_KEY); } catch { /* Storage can be disabled. */ }
}

clearLegacyPersistentCart();

async function storefrontRequest<T>(query: string, variables?: Record<string, unknown>) {
  if (!isShopifyConfigured) throw new Error(shopifyConfigurationError ?? "Shopify Storefront API is not configured.");
  let response: Response;
  try {
    response = await fetch(SHOPIFY_API_PROXY_PATH, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    console.error("[ISTH Shopify] Storefront proxy request failed", { path: SHOPIFY_API_PROXY_PATH, detail });
    throw new Error(`Could not reach the ISTH Shopify API proxy at ${SHOPIFY_API_PROXY_PATH}. ${detail}`);
  }

  const responseText = await response.text();
  let payload: GraphQlResponse<T>;
  try {
    payload = JSON.parse(responseText) as GraphQlResponse<T>;
  } catch {
    const message = `Shopify returned a non-JSON response (${response.status} ${response.statusText}).`;
    console.error("[ISTH Shopify] Invalid proxy response", { path: SHOPIFY_API_PROXY_PATH, status: response.status, statusText: response.statusText });
    throw new Error(message);
  }
  if (!response.ok) {
    const details = payload.errors?.map((error) => error.message).filter(Boolean).join("; ");
    const message = `Shopify request failed (${response.status} ${response.statusText})${details ? `: ${details}` : ""}.`;
    console.error("[ISTH Shopify] HTTP proxy request failed", { path: SHOPIFY_API_PROXY_PATH, status: response.status, statusText: response.statusText, details });
    throw new Error(message);
  }
  if (payload.errors?.length) {
    const details = payload.errors.map((error) => error.message).filter(Boolean).join("; ");
    console.error("[ISTH Shopify] GraphQL request failed", { path: SHOPIFY_API_PROXY_PATH, details });
    throw new Error(details || "Shopify GraphQL request failed.");
  }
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
    compareAtPrice: variant.compareAtPrice?.amount ?? null,
    compareAtCurrencyCode: variant.compareAtPrice?.currencyCode ?? null,
    currencyCode: variant.price.currencyCode,
    availableForSale: variant.availableForSale,
    currentlyNotInStock: variant.currentlyNotInStock,
    quantityAvailable: variant.quantityAvailable ?? null,
    sku: variant.sku,
  }));
  return { id: product.id, handle: product.handle, variants };
}

export async function fetchShopifyCommerceProducts() {
  if (!isShopifyConfigured) return null;
  const products: StorefrontProduct[] = [];
  let after: string | null = null;
  let hasNextPage = true;
  while (hasNextPage) {
    const data: { products: StorefrontProductConnection } = await storefrontRequest<{ products: StorefrontProductConnection }>(PRODUCT_QUERY, { after });
    products.push(...data.products.nodes);
    hasNextPage = data.products.pageInfo.hasNextPage;
    after = data.products.pageInfo.endCursor;
    if (hasNextPage && !after) throw new Error("Shopify returned a product page without a cursor.");
  }
  return products.map((product) => {
    const media: ProductMedia[] = product.images.nodes.map((image) => ({
      id: image.id,
      kind: "image",
      url: image.url,
      fit: "contain",
      alt: image.altText || product.title,
    }));
    return {
      title: product.title,
      handle: product.handle,
      description: product.description,
      commerce: toCommerceProduct(product),
      image: product.featuredImage?.url,
      media,
    };
  });
}

const SHOPIFY_HANDLE_ALIASES_BY_ID: Record<string, string[]> = {
  "eclat-courinne": ["first-love"],
  "kawaii-marshmallow": [],
  "lesprit-epice": ["cashmere-oud"],
  "17k-pirate": ["orion"],
  "sacree-marine": ["the-ocean", "the-ocean-s", "the-oceans"],
  "nuit-de-velours": ["velvet-night"],
  "enigme-imperial": ["imperial"],
  "reve-oud": ["northern-star"],
  "fiery-soul": [],
  "sweet-seduction": [],
};

function normalizedTitle(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function mergeShopifyProducts(products: Product[], remote: Awaited<ReturnType<typeof fetchShopifyCommerceProducts>>) {
  if (!remote?.length) return products;
  return products.map((product) => {
    const handles = new Set([
      product.id,
      getProductRouteSlug(product),
      slugifyProductName(product.name),
      ...(SHOPIFY_HANDLE_ALIASES_BY_ID[product.id] ?? []),
    ].map((handle) => handle.toLowerCase()));
    const match = remote.find((candidate) => handles.has(candidate.handle.toLowerCase()))
      ?? remote.find((candidate) => normalizedTitle(candidate.title) === normalizedTitle(product.name));
    if (!match) {
      console.warn("[ISTH Shopify] No published Shopify product matched the local catalog item", { productId: product.id, productName: product.name });
      return product;
    }
    const shopifyMedia = match.media ?? [];
    const shopifyImageUrls = new Set(shopifyMedia.map((item) => item.url));
    const media = [...shopifyMedia, ...(product.media ?? []).filter((item) => !shopifyImageUrls.has(item.url))];
    return { ...product, name: match.title, description: match.description || product.description, commerce: match.commerce, image: match.image || product.image, media };
  }).sort((left, right) => skuSequence(left) - skuSequence(right));
}

function skuSequence(product: Product) {
  const sku = product.commerce?.variants.find((variant) => variant.sku)?.sku ?? "";
  const match = sku.match(/-(111[1-9]|1120)-/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function normalizeShopifyCart(cart: ShopifyCartResponse | ShopifyCart | null): ShopifyCart | null {
  if (!cart) return null;
  const lines = Array.isArray(cart.lines)
    ? cart.lines
    : (cart.lines as ShopifyCartLineConnection | undefined)?.nodes ?? [];
  return { ...cart, lines } as ShopifyCart;
}

async function fetchCart(id: string) {
  const data = await storefrontRequest<{ cart: ShopifyCartResponse | null }>(`${CART_FRAGMENT}\nquery IsthCart($id: ID!) { cart(id: $id) { ...IsthCart } }`, { id });
  return normalizeShopifyCart(data.cart);
}

export async function getStoredShopifyCart() {
  if (!isShopifyConfigured) return null;
  const id = readCartId();
  if (!id) return null;
  try {
    const cart = await fetchCart(id);
    if (!cart) writeCartId(null);
    return cart;
  } catch (cause) {
    writeCartId(null);
    throw cause;
  }
}

export async function createShopifyCart(variantId: string, quantity: number) {
  const data = await storefrontRequest<{ cartCreate: { cart: ShopifyCartResponse | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartCreate($input: CartInput!) { cartCreate(input: $input) { cart { ...IsthCart } userErrors { message } } }`, { input: { lines: [{ merchandiseId: variantId, quantity }], discountCodes: [SHOPIFY_PROMOTION_CODE] } });
  const cart = normalizeShopifyCart(data.cartCreate.cart);
  if (data.cartCreate.userErrors.length || !cart) throw new Error(data.cartCreate.userErrors.map((error) => error.message).join("; ") || "Unable to create cart.");
  writeCartId(cart.id);
  return cart;
}

export async function addShopifyCartLines(variantId: string, quantity: number) {
  const cartId = readCartId();
  if (!cartId) return createShopifyCart(variantId, quantity);
  const data = await storefrontRequest<{ cartLinesAdd: { cart: ShopifyCartResponse | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lines: [{ merchandiseId: variantId, quantity }] });
  const cart = normalizeShopifyCart(data.cartLinesAdd.cart);
  if (data.cartLinesAdd.userErrors.length || !cart) throw new Error(data.cartLinesAdd.userErrors.map((error) => error.message).join("; ") || "Unable to add to cart.");
  return cart;
}

export async function updateShopifyCartLine(lineId: string, quantity: number) {
  const cartId = readCartId();
  if (!cartId) throw new Error("Cart is no longer available.");
  const data = await storefrontRequest<{ cartLinesUpdate: { cart: ShopifyCartResponse | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lines: [{ id: lineId, quantity }] });
  const cart = normalizeShopifyCart(data.cartLinesUpdate.cart);
  if (data.cartLinesUpdate.userErrors.length || !cart) throw new Error(data.cartLinesUpdate.userErrors.map((error) => error.message).join("; ") || "Unable to update cart.");
  return cart;
}

export async function removeShopifyCartLine(lineId: string) {
  const cartId = readCartId();
  if (!cartId) throw new Error("Cart is no longer available.");
  const data = await storefrontRequest<{ cartLinesRemove: { cart: ShopifyCartResponse | null; userErrors: Array<{ message: string }> } }>(`${CART_FRAGMENT}\nmutation IsthCartLinesRemove($cartId: ID!, $lineIds: [ID!]!) { cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ...IsthCart } userErrors { message } } }`, { cartId, lineIds: [lineId] });
  const cart = normalizeShopifyCart(data.cartLinesRemove.cart);
  if (data.cartLinesRemove.userErrors.length || !cart) throw new Error(data.cartLinesRemove.userErrors.map((error) => error.message).join("; ") || "Unable to remove cart item.");
  return cart;
}

export function clearStoredShopifyCart() { writeCartId(null); }
