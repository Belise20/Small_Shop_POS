"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Analytics } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";

export default function AnalyticsPage() {
  const { role } = useAuth();
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await api<Analytics>("/analytics/")); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load reports."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (role !== "owner") return <ErrorState message="Reports are available to owners only." />;
  if (loading) return <LoadingState label="Preparing your reports…" />;
  if (error) return <ErrorState message={error} retry={() => void load()} />;
  if (!data) return null;

  const highest = Math.max(...data.daily_sales.map((day) => Number(day.total)), 1);
  return <>
    <div className="page-heading"><div><h1>Reports</h1><p>Sales performance and inventory that needs attention.</p></div></div>
    <div className="grid stats-grid" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
      <article className="card"><span className="stat-label">Today’s sales</span><div className="stat-value">{formatCurrency(data.today.total)}</div><span className="stat-foot">{data.today.count} completed checkouts</span></article>
      <article className="card"><span className="stat-label">Restock alerts</span><div className="stat-value">{data.low_stock_items.length}</div><span className="stat-foot">Products at or below {data.low_stock_threshold} units</span></article>
    </div>
    <div className="grid dashboard-grid">
      <section className="card"><div className="card-heading"><h2>Daily sales · last 30 days</h2></div>
        {!data.daily_sales.length ? <EmptyState title="No sales to chart yet" message="Once your team completes checkouts, daily totals will appear here." /> : data.daily_sales.map((day) => <div key={day.date} style={{ display: "grid", gridTemplateColumns: "95px 1fr 90px", alignItems: "center", gap: 12, margin: "13px 0" }}><span className="subtext">{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span><div style={{ height: 9, background: "#edf2ed", borderRadius: 9 }}><div style={{ height: "100%", width: `${Math.max(3, Number(day.total) / highest * 100)}%`, background: "#33835e", borderRadius: 9 }} /></div><strong style={{ textAlign: "right", fontSize: 12 }}>{formatCurrency(day.total)}</strong></div>)}
      </section>
      <section className="card"><div className="card-heading"><h2>Low stock</h2></div>
        {!data.low_stock_items.length ? <EmptyState title="All caught up" message="Nothing needs restocking at the moment." /> : data.low_stock_items.map((product) => <div className="preview-row" key={product.id}><span><strong>{product.name}</strong><small className="subtext">{formatCurrency(product.price)} each</small></span><span className="stock-pill low">{product.stock} left</span></div>)}
      </section>
    </div>
  </>;
}
