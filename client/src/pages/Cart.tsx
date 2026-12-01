import { ArrowLeft, ArrowUpRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Link } from "wouter";
import CartDrawer from "@/components/CartDrawer";
import { readLogoUrl } from "@/data/brand";
import { useShopify } from "@/contexts/ShopifyContext";

function money(amount: string, currencyCode: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); }
  catch { return `${currencyCode} ${amount}`; }
}

export default function CartPage() {
  const { configured, loading, cart, cartBusy, error, updateLine, removeLine, checkout } = useShopify();
  return <div className="site-shell about-editorial cart-page">
    <header className="site-nav is-scrolled"><Link href="/home/" className="site-brand" aria-label="ISTH home"><img className="brand-logo brand-logo-dark" src={readLogoUrl()} alt="ISTH" /></Link><nav className="desktop-nav" aria-label="Main navigation"><Link href="/home/#collection">The collection</Link></nav><div className="site-actions"><CartDrawer /></div></header>
    <main className="cart-page-main">
      <p className="eyebrow">ISTH · YOUR BAG</p><h1>Your selected pieces</h1><Link className="cart-back-link" href="/home/#collection"><ArrowLeft size={15} /> Continue shopping</Link>
      {!configured ? <section className="cart-page-empty"><ShoppingBag size={28} /><h2>Online ordering is not configured yet.</h2><p>Shopify Storefront credentials are required before orders can be placed.</p></section> : loading ? <section className="cart-page-empty" role="status"><h2>Restoring your bag…</h2></section> : error && !cart ? <section className="cart-page-empty" role="alert"><h2>Your bag could not be loaded.</h2><p>{error}</p></section> : !cart?.lines.length ? <section className="cart-page-empty"><ShoppingBag size={28} /><h2>Your bag is quiet.</h2><p>Explore the collection and choose a scent that feels like you.</p><Link className="cherry-button" href="/home/#collection">Discover the collection</Link></section> : <div className="cart-page-layout">
        <section className="cart-page-lines" aria-label="Shopping bag items">
          {cart.lines.map((line) => <article className="cart-page-line" key={line.id}>
            {line.merchandise.product.featuredImage?.url ? <img src={line.merchandise.product.featuredImage.url} alt={line.merchandise.product.featuredImage.altText || line.merchandise.product.title} /> : <div className="cart-page-image-placeholder" aria-hidden="true" />}
            <div className="cart-page-line-copy"><h2>{line.merchandise.product.title}</h2><p>{line.merchandise.title}</p><small>{money(line.cost.amountPerQuantity.amount, line.cost.amountPerQuantity.currencyCode)} each</small>
              <div className="cart-page-controls"><div className="cart-line-actions"><button type="button" onClick={() => updateLine(line.id, line.quantity - 1)} disabled={cartBusy} aria-label={`Decrease ${line.merchandise.product.title} quantity`}><Minus size={14} /></button><span>{line.quantity}</span><button type="button" onClick={() => updateLine(line.id, line.quantity + 1)} disabled={cartBusy} aria-label={`Increase ${line.merchandise.product.title} quantity`}><Plus size={14} /></button></div><button type="button" className="cart-page-remove" onClick={() => removeLine(line.id)} disabled={cartBusy}><Trash2 size={13} /> Remove</button></div>
            </div><strong className="cart-page-line-total">{money(line.cost.totalAmount.amount, line.cost.totalAmount.currencyCode)}</strong>
          </article>)}
        </section>
        <aside className="cart-page-summary"><h2>Order summary</h2><div><span>Subtotal</span><strong>{money(cart.cost.subtotalAmount.amount, cart.cost.subtotalAmount.currencyCode)}</strong></div><p>Taxes, shipping and payment options are calculated securely at Shopify checkout.</p>{error && <p className="cart-error" role="alert">{error}</p>}<button type="button" className="cherry-button cart-checkout" onClick={checkout} disabled={cartBusy}><span>Proceed to checkout</span><ArrowUpRight size={16} aria-hidden="true" /></button></aside>
      </div>}
    </main>
    <footer className="site-footer about-footer"><div className="footer-bottom"><span>© 2026 isth Fragrance House</span><span>Gujarat, India / Mon–Sat, 10am–7pm IST</span></div></footer>
  </div>;
}
