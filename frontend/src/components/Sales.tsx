"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { api, type Sale } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";

type SalesPage = { count: number; next: string | null; previous: string | null; results: Sale[] };
export function SalesList() {
  const [data, setData] = useState<SalesPage | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await api<SalesPage>(`/sales/?page=${page}`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load sales."); }
    finally { setLoading(false); }
  }, [page]);
  useEffect(() => { void load(); }, [load]);
  return <>
    <div className="page-heading"><div><h1>Sales</h1><p>Completed receipts and checkout history.</p></div></div>
    <section className="card">
      {loading ? <LoadingState label="Loading sales…" /> : error ? <ErrorState message={error} retry={() => void load()} /> : !data?.results.length ? <EmptyState title="No sales yet" message="Completed checkouts will appear here." /> :
        <><div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Date and time</th><th>Items</th><th>Cashier</th><th>Total</th></tr></thead><tbody>{data.results.map((sale) => <tr key={sale.id}><td><Link className="text-link" href={`/app/sales/${sale.id}`}>#{sale.id}</Link></td><td>{new Date(sale.created_at).toLocaleString()}</td><td>{sale.items.reduce((count, item) => count + item.qty, 0)}</td><td><span className="subtext">{sale.cashier_id.slice(0, 8)}…</span></td><td><strong>{formatCurrency(sale.total)}</strong></td></tr>)}</tbody></table></div>
          <div className="pagination"><span>{data.count} receipts</span><div className="toolbar"><button className="icon-button" disabled={!data.previous} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft size={15} /></button><span>Page {page}</span><button className="icon-button" disabled={!data.next} onClick={() => setPage((value) => value + 1)} aria-label="Next page"><ChevronRight size={15} /></button></div></div></>}
    </section>
  </>;
}

export function SaleDetail() {
  const params = useParams<{ id: string }>();
  const [sale, setSale] = useState<Sale | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!params.id) return;
    setLoading(true); setError("");
    try { setSale(await api<Sale>(`/sales/${params.id}/`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load this receipt."); }
    finally { setLoading(false); }
  }, [params.id]);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <LoadingState label="Loading receipt…" />;
  if (error) return <><Link className="text-link" href="/app/sales"><ArrowLeft size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />All sales</Link><ErrorState message={error} retry={() => void load()} /></>;
  if (!sale) return null;
  return <div className="receipt">
    <div className="page-heading"><Link className="text-link" href="/app/sales"><ArrowLeft size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />All sales</Link><button className="button secondary" onClick={() => window.print()}><Printer size={15} /> Print</button></div>
    <section className="card">
      <div className="receipt-head"><span className="eyebrow">Cornerstone Shop</span><h1 style={{ margin: "15px 0 4px" }}>Receipt #{sale.id}</h1><p className="subtext">{new Date(sale.created_at).toLocaleString()}</p><div className="receipt-total">{formatCurrency(sale.total)}</div><span className="subtext">Paid in full</span></div>
      {sale.items.map((item, index) => <div className="receipt-line" key={`${item.product_id}-${index}`}><span><strong>{item.name}</strong><small className="subtext">{item.qty} × {formatCurrency(item.unit_price)}</small></span><strong>{formatCurrency(item.subtotal)}</strong></div>)}
      <div className="cart-total"><span>Total</span><strong>{formatCurrency(sale.total)}</strong></div>
      <div className="subtext" style={{ textAlign: "center", marginTop: 18 }}>Thank you for shopping with us.</div>
    </section>
  </div>;
}
