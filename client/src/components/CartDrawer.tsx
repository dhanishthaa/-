import { useState } from "react";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useShopify } from "@/contexts/ShopifyContext";

function money(amount: string, currencyCode: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 }).format(Number(amount)); } catch { return `${currencyCode} ${amount}`; }
}

export default function CartDrawer() {
  const [open, setOpen] = useState(false);
  const { configured, cart, cartBusy, error, updateLine, removeLine, checkout } = useShopify();
  if (!configured) return null;
  const count = cart?.totalQuantity ?? 0;
  return <>
    <button className="cart-trigger" type="button" onClick={() => setOpen(true)} aria-label={`Open shopping bag${count ? `, ${count} items` : ""}`}><ShoppingBag size={17} /><span className="cart-count">{count}</span></button>
    {open && <div className="cart-drawer-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
        <div className="cart-drawer-header"><div><p className="eyebrow">YOUR BAG</p><h2 id="cart-drawer-title">Selected pieces</h2></div><button type="button" className="cart-close" onClick={() => setOpen(false)} aria-label="Close shopping bag"><X size={18} /></button></div>
        {error && <p className="cart-error" role="alert">{error}</p>}
        {!cart?.lines.length ? <div className="cart-empty"><ShoppingBag size={26} /><p>Your bag is quiet.</p><button type="button" className="text-link" onClick={() => setOpen(false)}>Continue shopping</button></div> : <>
          <div className="cart-lines">{cart.lines.map((line) => <div className="cart-line" key={line.id}><div><p>{line.merchandise.product.title}</p><small>{line.merchandise.title} · {money(line.merchandise.price.amount, line.merchandise.price.currencyCode)}</small></div><div className="cart-line-actions"><button type="button" onClick={() => updateLine(line.id, line.quantity - 1)} disabled={cartBusy} aria-label={`Decrease ${line.merchandise.product.title}`}><Minus size={13} /></button><span>{line.quantity}</span><button type="button" onClick={() => updateLine(line.id, line.quantity + 1)} disabled={cartBusy} aria-label={`Increase ${line.merchandise.product.title}`}><Plus size={13} /></button><button type="button" onClick={() => removeLine(line.id)} disabled={cartBusy} aria-label={`Remove ${line.merchandise.product.title}`}><Trash2 size={13} /></button></div></div>)}</div>
          <div className="cart-drawer-footer"><div className="cart-subtotal"><span>Subtotal</span><strong>{money(cart.cost.subtotalAmount.amount, cart.cost.subtotalAmount.currencyCode)}</strong></div><p>Taxes, shipping, and payment options are calculated securely at Shopify checkout.</p><button type="button" className="cherry-button cart-checkout" onClick={checkout} disabled={cartBusy}>Proceed to checkout</button><button type="button" className="text-link" onClick={() => setOpen(false)}>Continue shopping</button></div>
        </>}
      </aside>
    </div>}
  </>;
}
