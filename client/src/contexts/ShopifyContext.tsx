import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { defaultProducts, type Product } from "@/data/products";
import {
  addShopifyCartLines,
  clearStoredShopifyCart,
  createShopifyCart,
  fetchShopifyCommerceProducts,
  getStoredShopifyCart,
  isShopifyConfigured,
  mergeShopifyProducts,
  removeShopifyCartLine,
  shopifyConfigurationError,
  updateShopifyCartLine,
  type ShopifyCart,
} from "@/lib/shopify";

const ShopifyContext = createContext<ShopifyStore | null>(null);

function restoreScrollPosition(left: number, top: number) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const restore = () => {
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ left, top, behavior: "auto" });
    root.style.scrollBehavior = previousBehavior;
  };
  restore();
  window.requestAnimationFrame(() => window.requestAnimationFrame(restore));
}

type ShopifyStore = {
  configured: boolean;
  loading: boolean;
  error: string | null;
  commerceProducts: Awaited<ReturnType<typeof fetchShopifyCommerceProducts>>;
  cart: ShopifyCart | null;
  cartBusy: boolean;
  enrichProducts: (products: Product[]) => Product[];
  addToCart: (variantId: string, quantity?: number) => Promise<ShopifyCart>;
  buyNow: (variantId: string, quantity?: number) => Promise<void>;
  updateLine: (lineId: string, quantity: number) => Promise<void>;
  removeLine: (lineId: string) => Promise<void>;
  checkout: () => void;
};

export function ShopifyProvider({ children }: { children: ReactNode }) {
  const [commerceProducts, setCommerceProducts] = useState<ShopifyStore["commerceProducts"]>(null);
  const [cart, setCart] = useState<ShopifyCart | null>(null);
  const [loading, setLoading] = useState(isShopifyConfigured);
  const [cartBusy, setCartBusy] = useState(false);
  const [error, setError] = useState<string | null>(shopifyConfigurationError);
  const enrichProducts = useCallback((products: Product[]) => mergeShopifyProducts(products, commerceProducts), [commerceProducts]);

  useEffect(() => {
    if (!isShopifyConfigured) return;
    let active = true;
    Promise.allSettled([fetchShopifyCommerceProducts(), getStoredShopifyCart()])
      .then(([productsResult, cartResult]) => {
        if (!active) return;
        const failures: string[] = [];
        if (productsResult.status === "fulfilled") setCommerceProducts(productsResult.value);
        else failures.push(productsResult.reason instanceof Error ? productsResult.reason.message : "Shopify products could not be loaded.");
        if (cartResult.status === "fulfilled") setCart(cartResult.value);
        else failures.push(cartResult.reason instanceof Error ? cartResult.reason.message : "Your Shopify cart could not be restored.");
        if (failures.length) setError(failures.join("; "));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const runCartOperation = async (operation: () => Promise<ShopifyCart>) => {
    setCartBusy(true);
    setError(null);
    try {
      const nextCart = await operation();
      setCart(nextCart);
      return nextCart;
    } catch (cause: unknown) {
      const message = cause instanceof Error ? cause.message : "Unable to update the cart.";
      console.error("[ISTH Shopify] Cart operation failed", message);
      setError(message);
      throw cause;
    } finally {
      setCartBusy(false);
    }
  };

  const store = useMemo<ShopifyStore>(() => ({
    configured: isShopifyConfigured,
    loading,
    error,
    commerceProducts,
    cart,
    cartBusy,
    enrichProducts,
    addToCart: async (variantId, quantity = 1) => {
      const left = window.scrollX;
      const top = window.scrollY;
      try {
        return await runCartOperation(() => addShopifyCartLines(variantId, quantity));
      } finally {
        restoreScrollPosition(left, top);
      }
    },
    buyNow: async (variantId, quantity = 1) => {
      const nextCart = await runCartOperation(() => createShopifyCart(variantId, quantity));
      window.location.assign(nextCart.checkoutUrl);
    },
    updateLine: async (lineId, quantity) => {
      if (quantity < 1) return runCartOperation(() => removeShopifyCartLine(lineId)).then(() => undefined);
      await runCartOperation(() => updateShopifyCartLine(lineId, quantity));
    },
    removeLine: async (lineId) => { await runCartOperation(() => removeShopifyCartLine(lineId)); },
    checkout: () => { if (cart?.checkoutUrl) window.location.assign(cart.checkoutUrl); },
  }), [cart, cartBusy, commerceProducts, enrichProducts, error, loading]);

  useEffect(() => {
    if (!isShopifyConfigured && cart) {
      clearStoredShopifyCart();
      setCart(null);
    }
  }, [cart]);

  return <ShopifyContext.Provider value={store}>{children}</ShopifyContext.Provider>;
}

export function useShopify() {
  const context = useContext(ShopifyContext);
  if (!context) throw new Error("useShopify must be used inside ShopifyProvider.");
  return context;
}

export { defaultProducts };
