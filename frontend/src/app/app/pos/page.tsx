"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Minus, Plus, Printer, Search, ShoppingBag, Trash2 } from "lucide-react";
import { api, type Product, type Sale } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";

type CartLine = { product: Product; qty: number };
export default function PointOfSalePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [receipt, setReceipt] = useState<Sale | null>(null);

  const loadProducts = useCallback(async () => {
    setLoadError("");
    try { setProducts(await api<Product[]>("/products/")); }
    catch (reason) { setLoadError(reason instanceof Error ? reason.message : "Could not load products."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadProducts(); }, [loadProducts]);

  const visible = products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase()));
  const total = useMemo(() => cart.reduce((sum, line) => sum + Number(line.product.price) * line.qty, 0), [cart]);

  function add(product: Product) {
    setError("");
    const line = cart.find((item) => item.product.id === product.id);
    if (line && line.qty >= product.stock) {
      setError(`Only ${product.stock} ${product.name} available in stock.`);
      return;
    }
    if (product.stock < 1) {
      setError(`${product.name} is out of stock.`);
      return;
    }
    setCart(line
      ? cart.map((item) => item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item)
      : [...cart, { product, qty: 1 }]);
  }

  function changeQty(productId: number, delta: number) {
    setCart((current) => current.flatMap((line) => {
      if (line.product.id !== productId) return [line];
      const qty = line.qty + delta;
      return qty < 1 ? [] : [{ ...line, qty: Math.min(qty, line.product.stock) }];
    }));
  }

  async function completeSale() {
    setProcessing(true); setError("");
    try {
      const sale = await api<Sale>("/sales/", {
        method: "POST",
        body: JSON.stringify({ items: cart.map(({ product, qty }) => ({ product_id: product.id, qty })) }),
      });
      setReceipt(sale);
      setCart([]);
      await loadProducts();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sale could not be completed.");
      await loadProducts();
    } finally { setProcessing(false); }
  }

  if (loading) return <LoadingState label="Loading checkout…" />;
  if (loadError && products.length === 0) return <ErrorState message={loadError} retry={() => { setLoading(true); void loadProducts(); }} />;

  if (receipt) return <div className="receipt">
    <div className="page-heading"><div><span className="eyebrow">Sale complete</span><h1 style={{ marginTop: 10 }}>Receipt #{receipt.id}</h1></div><button className="button secondary" onClick={() => window.print()}><Printer size={15} /> Print</button></div>
    <section className="card">
      <div className="receipt-head"><span className="eyebrow">Cornerstone Shop</span><div className="receipt-total" style={{ marginTop: 17 }}>{formatCurrency(receipt.total)}</div><span className="subtext">{new Date(receipt.created_at).toLocaleString()}</span></div>
      {receipt.items.map((item, index) => <div className="receipt-line" key={`${item.product_id}-${index}`}><span><strong>{item.name}</strong><small className="subtext">{item.qty} × {formatCurrency(item.unit_price)}</small></span><strong>{formatCurrency(item.subtotal)}</strong></div>)}
      <div className="cart-total"><span>Total</span><strong>{formatCurrency(receipt.total)}</strong></div>
      <div className="toolbar" style={{ justifyContent: "center", marginTop: 18 }}><button className="button" onClick={() => { setReceipt(null); setError(""); }}>Start next sale</button><Link className="button secondary" href={`/app/sales/${receipt.id}`}>View receipt</Link></div>
    </section>
  </div>;

  return <>
    <div className="page-heading"><div><span className="eyebrow">Checkout</span><h1 style={{ marginTop: 10 }}>New sale</h1><p>Add products to the cart; the server confirms the final prices and stock.</p></div></div>
    {loadError && <div className="error-banner" role="alert">{loadError} <button className="text-link" onClick={() => { setLoading(true); void loadProducts(); }}>Try again</button></div>}
    {error && <div className="error-banner" role="alert">{error}</div>}
    <div className="sales-layout">
      <section>
        <div className="pos-toolbar"><div style={{ position: "relative", flex: 1, minWidth: 180 }}><Search size={15} style={{ position: "absolute", left: 12, top: 12, color: "#758078" }} /><input className="search-input" style={{ width: "100%", paddingLeft: 36 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a product…" aria-label="Find a product" /></div><span className="role-pill">{visible.length} products</span></div>
        {!visible.length ? <div className="card"><EmptyState title={search ? "No products match" : "No products available"} message={search ? "Try another search." : "Ask an owner to add products to inventory."} /></div> : <div className="product-grid">{visible.map((product) => <button key={product.id} className="product-tile" disabled={!product.stock} onClick={() => add(product)}><span className="tile-icon"><ShoppingBag size={17} /></span><div className="tile-name">{product.name}</div><div className="tile-price">{formatCurrency(product.price)}</div><div className="tile-stock">{product.stock} in stock</div></button>)}</div>}
      </section>
      <aside className="card cart-card">
        <div className="card-heading"><h2>Current order</h2><span className="role-pill">{cart.reduce((sum, line) => sum + line.qty, 0)} items</span></div>
        {!cart.length ? <EmptyState title="Cart is empty" message="Choose a product to get started." /> : <div className="cart-list">{cart.map(({ product, qty }) => <div className="cart-item" key={product.id}><div><strong>{product.name}</strong><small className="subtext">{formatCurrency(product.price)} each</small><div className="cart-controls"><button className="icon-button" aria-label={`Remove one ${product.name}`} onClick={() => changeQty(product.id, -1)}><Minus size={13} /></button><span>{qty}</span><button className="icon-button" aria-label={`Add one ${product.name}`} disabled={qty >= product.stock} onClick={() => changeQty(product.id, 1)}><Plus size={13} /></button></div></div><div style={{ textAlign: "right" }}><strong>{formatCurrency(Number(product.price) * qty)}</strong><button className="icon-button" style={{ margin: "8px 0 0 auto" }} aria-label={`Remove ${product.name} from cart`} onClick={() => setCart((current) => current.filter((line) => line.product.id !== product.id))}><Trash2 size={13} /></button></div></div>)}</div>}
        <div className="cart-total"><span>Estimated total</span><strong>{formatCurrency(total)}</strong></div>
        <p className="subtext">Final total is calculated from current server prices. Browser-edited prices are ignored.</p>
        <button className="button" style={{ width: "100%" }} disabled={!cart.length || processing || Boolean(loadError)} onClick={completeSale}>{processing ? "Completing sale…" : "Complete sale"}</button>
      </aside>
    </div>
  </>;
}
