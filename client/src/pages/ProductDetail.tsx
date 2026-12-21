import { useEffect, useState } from "react";
import { ArrowLeft, LoaderCircle, MessageCircle, ShoppingBag, Sparkles } from "lucide-react";
import { Link, useRoute } from "wouter";
import ProductGallery from "@/components/ProductGallery";
import { DEFAULT_WHATSAPP_NUMBER, getProductWhatsAppUrl, INSTAGRAM_URL, readLogoUrl } from "@/data/brand";
import { useAutoHideNavbar } from "@/hooks/useAutoHideNavbar";
import { defaultProducts, findProductByRouteSlug, getFragrancePricing, getProductRouteSlug, type Product } from "@/data/products";
import { fetchRemoteProducts } from "@/lib/supabase";
import { getProductFaqs, getProductPagePath } from "@/seo/site";
import { useShopify } from "@/contexts/ShopifyContext";
import CartDrawer from "@/components/CartDrawer";
import { toast } from "sonner";

export default function ProductDetail() {
  const { navFolded } = useAutoHideNavbar();
  const [matched, params] = useRoute("/products/:productId");
  const [products, setProducts] = useState<Product[]>(defaultProducts);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const { commerceProducts, enrichProducts, configured, error, addToCart, buyNow, cartBusy } = useShopify();

  useEffect(() => {
    let active = true;
    fetchRemoteProducts().then((remote) => { if (active && remote?.length) setProducts(enrichProducts(remote)); });
    return () => { active = false; };
  }, [enrichProducts]);

  useEffect(() => {
    if (commerceProducts) setProducts((current) => enrichProducts(current));
  }, [commerceProducts, enrichProducts]);

  const product = matched ? findProductByRouteSlug(params?.productId ?? "", products) : undefined;

  useEffect(() => {
    if (product && params?.productId && params.productId !== getProductRouteSlug(product)) {
      window.location.replace(getProductPagePath(product));
    }
  }, [product, params?.productId]);

  if (!product) {
    return <main className="product-detail-not-found"><h1>Fragrance not found</h1><p>This fragrance is not part of the current ISTH collection.</p><Link href="/home/">Browse the collection</Link></main>;
  }

  const whatsappUrl = getProductWhatsAppUrl(product.name);
  const variants = product.commerce?.variants ?? [];
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId) ?? variants.find((variant) => variant.availableForSale) ?? variants[0];
  const pricing = getFragrancePricing(product);
  const hidePrice = product.id === "sweet-seduction";
  const formatPrice = (amount: string, currencyCode: string) => { try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); } catch { return `${currencyCode} ${amount}`; } };
  const handleAddToCart = async () => {
    if (!selectedVariant?.availableForSale) return toast.error("This size is currently unavailable.");
    setAdding(true);
    try { await addToCart(selectedVariant.id, quantity); toast.success(`${product.name} added to your bag.`); } catch { toast.error("We couldn't add this fragrance. Please try again."); }
    finally { setAdding(false); }
  };
  const handleBuyNow = async () => {
    if (!selectedVariant?.availableForSale) return toast.error("This size is currently unavailable.");
    try { await buyNow(selectedVariant.id, quantity); } catch { toast.error("We couldn't open Shopify checkout. Please try again."); }
  };

  return (
    <div className="site-shell about-editorial product-detail-page">
      <header className={`site-nav is-scrolled ${navFolded ? "is-folded" : ""}`}>
        <Link href="/home/" className="site-brand" aria-label="ISTH perfume collection">
          <img className="brand-logo brand-logo-dark" src={readLogoUrl()} alt="ISTH" />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/home/">Perfume collection</Link>
          <Link href="/about/">About ISTH</Link>
          <Link href="/guides/choosing-a-fragrance/">Choosing a fragrance</Link>
        </nav>
        <div className="site-actions"><CartDrawer /><Link href="/home/#collection" className="action-link">All fragrances</Link></div>
      </header>

      <main className="product-detail-main">
        <nav className="product-detail-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">ISTH</Link><span aria-hidden="true">/</span>
          <Link href="/home/">Perfume collection</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{product.name}</span>
        </nav>

        <section className="product-detail-layout" aria-labelledby="product-detail-title">
          <div className="product-detail-media"><ProductGallery product={product} /></div>
          <div className="product-detail-copy">
            <p className="product-detail-kicker">ISTH · {product.collection}</p>
            <h1 id="product-detail-title">{product.name}</h1>
            <p className="product-detail-description">{product.description}</p>
            {error && <p className="cart-error" role="alert">Shopify purchasing is unavailable: {error}</p>}
            {configured && variants.length > 0 && <div className="product-commerce-panel" aria-label="Purchase options">
              {hidePrice ? <p className="product-availability">Out of stock</p> : <div className="product-commerce-price">{selectedVariant && pricing ? <><span className="product-commerce-mrp">MRP {formatPrice(String(pricing.mrp), selectedVariant.currencyCode)}</span><strong>{formatPrice(String(pricing.offer), selectedVariant.currencyCode)}</strong><small>{pricing.discountPercent}% OFF · buying price</small></> : selectedVariant && formatPrice(selectedVariant.price, selectedVariant.currencyCode)}</div>}
              <div className="product-commerce-options" role="group" aria-label="Choose size">
                {variants.map((variant) => <button key={variant.id} type="button" className={variant.id === selectedVariant?.id ? "is-selected" : ""} disabled={!variant.availableForSale} onClick={() => setSelectedVariantId(variant.id)}>{variant.size}<span>{variant.availableForSale ? formatPrice(String(pricing?.offer ?? variant.price), variant.currencyCode) : "Out of stock"}</span></button>)}
              </div>
              <div className="product-commerce-actions"><label>Quantity <select value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value)))} aria-label="Quantity">{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label><button className="cherry-button product-add-to-bag" type="button" onClick={handleAddToCart} disabled={adding || cartBusy || !selectedVariant?.availableForSale}>{adding ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <span className="commerce-cta-icon" aria-hidden="true"><ShoppingBag className="commerce-cta-bag" size={17} /><Sparkles className="commerce-cta-sparkles" size={10} /></span>} <span>{adding ? "Adding to bag" : "Add to bag"}</span></button><button className="product-buy-now" type="button" onClick={handleBuyNow} disabled={cartBusy || !selectedVariant?.availableForSale}>Buy now</button></div>
              <p className="product-availability">{selectedVariant?.availableForSale ? selectedVariant.currentlyNotInStock ? "Available to order · backorder" : "Available to order" : "Currently unavailable"}</p>
            </div>}
            <div className="product-detail-notes">
              <h2>Listed fragrance notes</h2>
              <p>{product.notes}</p>
              <small>Notes are shown as published in the ISTH collection; no top, middle, or base-note structure is implied.</small>
            </div>
            <section className="product-detail-faq" aria-labelledby="product-faq-title">
              <h2 id="product-faq-title">Frequently asked questions</h2>
              {getProductFaqs(product).map((faq) => (
                <div key={faq.question}>
                  <h3>{faq.question}</h3>
                  <p>{faq.answer}</p>
                </div>
              ))}
            </section>
            <p className="product-detail-order-note">{configured ? "Need a little more detail before choosing? Our fragrance team can help." : "Online ordering will be available once the Shopify Storefront connection is configured."}</p>
            <div className="product-detail-actions">
              <a className="cherry-button" href={whatsappUrl} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> Ask about this scent</a>
              <Link className="product-detail-back" href="/home/#collection"><ArrowLeft size={14} /> Back to the collection</Link>
            </div>
          </div>
        </section>

        <section className="product-detail-context" aria-label="More about ISTH fragrances">
          <p>Part of the current ISTH fragrance collection.</p>
          <Link href="/guides/choosing-a-fragrance/">Read the note-led guide to choosing a fragrance</Link>
        </section>
      </main>

      <footer className="site-footer about-footer product-detail-footer">
        <div className="footer-top">
          <div><Link href="/home/" className="footer-brand"><img className="brand-logo brand-logo-dark" src={readLogoUrl()} alt="ISTH" /></Link><p>estd. 2021</p></div>
          <div className="footer-links">
            <div><span>Explore</span><Link href="/home/#collection">The collection</Link><Link href="/about/">About ISTH</Link><Link href="/guides/choosing-a-fragrance/">Choosing a fragrance</Link></div>
            <div><span>Direct</span><a href="mailto:isth.support@gmail.com">Email</a><a href={`https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="footer-instagram" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><img src="/assets/instagram-icon.png" alt="" aria-hidden="true" width={16} height={16} />Instagram</a></div>
          </div>
        </div>
        <div className="footer-bottom"><span>© 2026 isth Fragrance House</span><span>Gujarat, India / Mon–Sat, 10am–7pm IST</span></div>
      </footer>
    </div>
  );
}
