import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { LoaderCircle, MessageCircle, ShoppingBag } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { getProductWhatsAppUrl } from "@/data/brand";
import { getFragrancePricing, type Product } from "@/data/products";
import ProductBottleVisual from "@/components/ProductBottleVisual";
import { getProductPagePath } from "@/seo/site";
import { useShopify } from "@/contexts/ShopifyContext";

function formatPrice(amount: string, currencyCode: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); } catch { return `${currencyCode} ${amount}`; }
}

export default function ProductBottle({ product, compact = false, onOpen }: { product: Product; compact?: boolean; onOpen?: (product: Product) => void }) {
  const whatsappUrl = getProductWhatsAppUrl(product.name);
  const { configured, loading, error, addToCart, cartBusy } = useShopify();
  const [adding, setAdding] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const variants = product.commerce?.variants ?? [];
  const variant = useMemo(() => variants.find((item) => item.id === selectedVariantId) ?? variants.find((item) => item.availableForSale && item.size.toLowerCase().includes("30ml")) ?? variants.find((item) => item.availableForSale) ?? variants[0], [variants, selectedVariantId]);
  const pricing = getFragrancePricing(product);
  const hidePrice = product.id === "sweet-seduction";
  useEffect(() => { if (variant) setSelectedVariantId(variant.id); }, [variant?.id]);

  const handleAddToCart = async () => {
    if (!variant?.availableForSale) {
      toast.error("This size is currently unavailable.");
      return;
    }
    setAdding(true);
    try {
      await addToCart(variant.id);
      toast.success(`${product.name} added to your bag.`);
    } catch { toast.error("We couldn't add this fragrance. Please try again."); }
    finally { setAdding(false); }
  };

  return (
    <article className={`product-card ${product.id === "kawaii-marshmallow" ? "is-kawaii" : ""} ${product.featured ? "is-featured" : ""} ${compact ? "is-compact" : ""}`} style={{ "--product-tone": product.color } as CSSProperties}>
      <button className="product-visual" onClick={() => onOpen?.(product)} aria-label={`View details for ${product.name}`}>
        <ProductBottleVisual product={product} />
      </button>
      <div className="product-card-copy">
        <div><h3><Link className="product-title-link" href={getProductPagePath(product)}>{product.name}</Link></h3>{!hidePrice && variant && pricing ? <p className="product-card-price"><span className="product-card-mrp">MRP {formatPrice(String(pricing.mrp), variant.currencyCode)}</span><strong>{formatPrice(String(pricing.offer), variant.currencyCode)}</strong> · {variant.size}<small>{pricing.discountPercent}% OFF</small></p> : !hidePrice && variant && <p className="product-card-price">{formatPrice(variant.price, variant.currencyCode)} · {variant.size}</p>}</div>
        {configured && product.commerce ? <>
          {variants.length > 1 && <label className="product-card-variant-label">Size <select aria-label={`Choose ${product.name} size`} value={variant?.id ?? ""} onChange={(event) => setSelectedVariantId(event.target.value)}>{variants.map((item) => <option key={item.id} value={item.id} disabled={!item.availableForSale}>{item.size}{item.availableForSale ? ` · ${formatPrice(String(pricing?.offer ?? item.price), item.currencyCode)}` : " · Sold out"}</option>)}</select></label>}
          <button className="product-buy" onClick={handleAddToCart} disabled={adding || cartBusy || !variant?.availableForSale}>{adding ? <LoaderCircle size={13} className="spin" /> : <ShoppingBag size={13} />} {variant?.availableForSale ? "Add to bag" : "Out of stock"}</button>
        </> : <button className="product-buy" type="button" disabled aria-disabled="true" title={error ?? (loading ? "Loading Shopify products…" : "This product is not currently published on Shopify")}><ShoppingBag size={13} /> {!configured ? "Shopify not configured" : loading ? "Loading prices…" : error ? "Shopify unavailable" : "Product unavailable"}</button>}
      </div>
      <p className="product-notes">{product.notes}</p>
      <a className="product-support-link" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={11} /> Need help? WhatsApp</a>
    </article>
  );
}
