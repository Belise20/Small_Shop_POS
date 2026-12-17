"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Boxes, CircleDollarSign, Package, ScanLine } from "lucide-react";
import { api, type Analytics, type Product, type Sale } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";

type Page<T> = { count: number; results: T[] };
export default function DashboardPage() {
  const { role, session } = useAuth();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [sales, setSales] = useState<Page<Sale> | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [salesPage, productList] = await Promise.all([
        api<Page<Sale>>("/sales/?page=1"),
        api<Product[]>("/products/"),
      ]);
      setSales(salesPage);
      setProducts(productList);
      setAnalytics(await api<Analytics>("/analytics/"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => { void load(); }, [load]);

  const name = session?.user.user_metadata.full_name || session?.user.email?.split("@")[0] || "there";

  if (loading) return <LoadingState label="Preparing your shop overview…" />;
  if (error) return <ErrorState message={error} retry={() => void load()} />;

  return (
    <>
      <div className="page-heading"><div><span className="eyebrow">{role === "owner" ? "Your shop, in focus" : "Your shift, in focus"}</span><h1 style={{ marginTop: 10 }}>Good day, {name}</h1><p>{role === "owner" ? "Here’s what’s happening across your shop today." : "A quick look at your shift and the latest checkouts."}</p></div><Link className="button" href="/app/pos"><ScanLine size={16} /> Start a sale</Link></div>
      <div className="grid stats-grid">
        <article className="card"><span className="stat-label">Sales today</span><div className="stat-value">{formatCurrency(analytics?.today.total ?? 0)}</div><span className="stat-foot">{analytics?.today.count ?? 0} completed checkouts{role === "cashier" ? " by you" : ""}</span></article>
        <article className="card"><span className="stat-label">Products listed</span><div className="stat-value">{products?.length ?? 0}</div><span className="stat-foot">Across your shop inventory</span></article>
        <article className="card"><span className="stat-label">Needs a restock</span><div className="stat-value">{analytics?.low_stock_items.length ?? 0}</div><span className="stat-foot">At or below 5 units</span></article>
        <article className="card"><span className="stat-label">Your role</span><div className="stat-value" style={{ textTransform: "capitalize" }}>{role}</div><span className="stat-foot">{role === "owner" ? "Inventory and business controls" : "Checkout and sales history"}</span></article>
      </div>
      <div className="grid dashboard-grid">
        <section className="card"><div className="card-heading"><h2>Recent sales</h2><Link className="text-link" href="/app/sales">View all <ArrowRight size={13} style={{ verticalAlign: "middle" }} /></Link></div>
          {!sales?.results.length ? <EmptyState title="No sales yet" message="Your completed checkouts will appear here." /> : <div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Time</th><th>Items</th><th>Total</th></tr></thead><tbody>{sales.results.slice(0, 5).map((sale) => <tr key={sale.id}><td><Link className="text-link" href={`/app/sales/${sale.id}`}>#{sale.id}</Link></td><td>{new Date(sale.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td><td>{sale.items.reduce((qty, item) => qty + item.qty, 0)}</td><td><strong>{formatCurrency(sale.total)}</strong></td></tr>)}</tbody></table></div>}
        </section>
        <section className="card"><div className="card-heading"><h2>{role === "owner" ? "Low stock watch" : "Quick actions"}</h2>{role === "owner" && <Link className="text-link" href="/app/inventory">Inventory</Link>}</div>
          {role === "owner" ? (!analytics?.low_stock_items.length ? <EmptyState title="Stock looks good" message="Nothing is at the restock threshold right now." /> : analytics.low_stock_items.slice(0, 5).map((product) => <div className="preview-row" key={product.id}><span><strong>{product.name}</strong><small className="subtext">{product.stock} left</small></span><span className="stock-pill low">Restock</span></div>))
            : <div className="grid" style={{ gap: 10 }}><Link className="button" href="/app/pos"><ScanLine size={16} /> New checkout</Link><Link className="button secondary" href="/app/sales"><CircleDollarSign size={16} /> My sales</Link><Link className="button secondary" href="/app/inventory"><Boxes size={16} /> Browse inventory</Link></div>}
        </section>
      </div>
    </>
  );
}
