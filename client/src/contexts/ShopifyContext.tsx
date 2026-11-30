import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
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
  updateShopifyCartLine,
  type ShopifyCart,
} from "@/lib/shopify";

const ShopifyContext = createContext<ShopifyStore | null>(null);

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isShopifyConfigured) return;
    let active = true;
    Promise.all([fetchShopifyCommerceProducts(), getStoredShopifyCart()])
      .then(([products, storedCart]) => {
        if (!active) return;
        setCommerceProducts(products);
        setCart(storedCart);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Shopify is temporarily unavailable."); })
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
    enrichProducts: (products) => mergeShopifyProducts(products, commerceProducts),
    addToCart: async (variantId, quantity = 1) => {
      const nextCart = await runCartOperation(() => addShopifyCartLines(variantId, quantity));
      window.dispatchEvent(new Event("isth:cart-open"));
      return nextCart;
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
  }), [cart, cartBusy, commerceProducts, error, loading]);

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
