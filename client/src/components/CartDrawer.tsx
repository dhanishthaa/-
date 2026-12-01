import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "wouter";
import { ArrowUpRight, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useShopify } from "@/contexts/ShopifyContext";

function money(amount: string, currencyCode: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); } catch { return `${currencyCode} ${amount}`; }
}

export default function CartDrawer() {
  const [open, setOpen] = useState(false);
  const { configured, cart, cartBusy, error, updateLine, removeLine, checkout } = useShopify();
  useEffect(() => {
    const openCart = () => setOpen(true);
    window.addEventListener("isth:cart-open", openCart);
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => { window.removeEventListener("isth:cart-open", openCart); window.removeEventListener("keydown", closeOnEscape); };
  }, []);
  if (!configured) return null;
  const count = cart?.totalQuantity ?? 0;
  return <>
    <button className="cart-trigger" type="button" onClick={() => setOpen(true)} aria-label={`Open shopping bag${count ? `, ${count} items` : ""}`}><ShoppingBag size={17} /><span className="cart-count">{count}</span></button>
    {open && typeof document !== "undefined" && document.body && createPortal(<div className="cart-drawer-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
        <div className="cart-drawer-header"><div><p className="eyebrow">YOUR BAG</p><h2 id="cart-drawer-title">Selected pieces</h2></div><button type="button" className="cart-close" onClick={() => setOpen(false)} aria-label="Close shopping bag"><X size={18} /></button></div>
        {error && <p className="cart-error" role="alert">{error}</p>}
        {!cart?.lines.length ? <div className="cart-empty"><ShoppingBag size={26} /><p>Your bag is quiet.</p><button type="button" className="text-link" onClick={() => setOpen(false)}>Continue shopping</button></div> : <>
          <div className="cart-lines">{cart.lines.map((line) => <div className="cart-line" key={line.id}>
            {line.merchandise.product.featuredImage?.url ? <img className="cart-line-image" src={line.merchandise.product.featuredImage.url} alt={line.merchandise.product.featuredImage.altText || line.merchandise.product.title} /> : <div className="cart-line-image cart-line-image--empty" aria-hidden="true" />}
            <div className="cart-line-copy"><p>{line.merchandise.product.title}</p><small>{line.merchandise.title} · {money(line.cost.amountPerQuantity.amount, line.cost.amountPerQuantity.currencyCode)}</small><strong>{money(line.cost.totalAmount.amount, line.cost.totalAmount.currencyCode)}</strong><div className="cart-line-actions"><button type="button" onClick={() => updateLine(line.id, line.quantity - 1)} disabled={cartBusy} aria-label={`Decrease ${line.merchandise.product.title}`}><Minus size={13} /></button><span>{line.quantity}</span><button type="button" onClick={() => updateLine(line.id, line.quantity + 1)} disabled={cartBusy} aria-label={`Increase ${line.merchandise.product.title}`}><Plus size={13} /></button><button type="button" onClick={() => removeLine(line.id)} disabled={cartBusy} aria-label={`Remove ${line.merchandise.product.title}`}><Trash2 size={13} /></button></div></div>
          </div>)}</div>
          <div className="cart-drawer-footer"><div className="cart-subtotal"><span>Subtotal</span><strong>{money(cart.cost.subtotalAmount.amount, cart.cost.subtotalAmount.currencyCode)}</strong></div><p>Taxes, shipping, and payment options are calculated securely at Shopify checkout.</p><button type="button" className="cherry-button cart-checkout" onClick={checkout} disabled={cartBusy}><span>Proceed to checkout</span><ArrowUpRight size={16} aria-hidden="true" /></button><Link className="text-link cart-view-link" href="/cart/" onClick={() => setOpen(false)}>View full cart</Link><button type="button" className="text-link" onClick={() => setOpen(false)}>Continue shopping</button></div>
        </>}
      </aside>
    </div>, document.body)}
  </>;
}
