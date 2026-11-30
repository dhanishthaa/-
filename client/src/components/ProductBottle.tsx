import { type CSSProperties, useMemo, useState } from "react";
import { LoaderCircle, MessageCircle, ShoppingBag } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { getProductWhatsAppUrl } from "@/data/brand";
import type { Product } from "@/data/products";
import ProductBottleVisual from "@/components/ProductBottleVisual";
import { getProductPagePath } from "@/seo/site";
import { useShopify } from "@/contexts/ShopifyContext";

function formatPrice(amount: string, currencyCode: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); } catch { return `${currencyCode} ${amount}`; }
}

export default function ProductBottle({ product, compact = false, onOpen }: { product: Product; compact?: boolean; onOpen?: (product: Product) => void }) {
  const whatsappUrl = getProductWhatsAppUrl(product.name);
  const { configured, addToCart, cartBusy } = useShopify();
  const [adding, setAdding] = useState(false);
  const variant = useMemo(() => product.commerce?.variants.find((item) => item.availableForSale && item.size.toLowerCase().includes("30ml")) ?? product.commerce?.variants.find((item) => item.availableForSale) ?? product.commerce?.variants[0], [product.commerce]);

  const handleAddToCart = async () => {
    if (!variant?.availableForSale) {
      toast.error("This size is currently unavailable.");
      return;
    }
    setAdding(true);
    try {
      await addToCart(variant.id);
      toast.success(`${product.name} added to your bag.`);
    } catch { /* Provider exposes the error state; keep the card stable. */ }
    finally { setAdding(false); }
  };

  return (
    <article className={`product-card ${product.id === "kawaii-marshmallow" ? "is-kawaii" : ""} ${product.featured ? "is-featured" : ""} ${compact ? "is-compact" : ""}`} style={{ "--product-tone": product.color } as CSSProperties}>
      <button className="product-visual" onClick={() => onOpen?.(product)} aria-label={`View details for ${product.name}`}>
        <ProductBottleVisual product={product} />
      </button>
      <div className="product-card-copy">
        <div><h3><Link className="product-title-link" href={getProductPagePath(product)}>{product.name}</Link></h3>{variant && <p className="product-card-price">{formatPrice(variant.price, variant.currencyCode)} · {variant.size}</p>}</div>
        {configured && product.commerce ? <button className="product-buy" onClick={handleAddToCart} disabled={adding || cartBusy || !variant?.availableForSale}>{adding ? <LoaderCircle size={13} className="spin" /> : <ShoppingBag size={13} />} {variant?.availableForSale ? "Add to bag" : "Sold out"}</button> : <button className="product-buy" onClick={() => window.open(whatsappUrl, "_blank", "noopener,noreferrer")}><MessageCircle size={13} /> Buy now</button>}
      </div>
      <p className="product-notes">{product.notes}</p>
      {configured && <a className="product-support-link" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={11} /> Need help? WhatsApp</a>}
    </article>
  );
}
