"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, PackagePlus, Search } from "lucide-react";
import { api, type Product } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";

export function InventoryList() {
  const { role } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setProducts(await api<Product[]>("/products/")); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load products."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase()));

  return <>
    <div className="page-heading"><div><h1>Inventory</h1><p>Keep an eye on products and available stock.</p></div>{role === "owner" && <Link className="button" href="/app/inventory/new"><PackagePlus size={16} /> Add product</Link>}</div>
    <section className="card">
      <div className="toolbar" style={{ justifyContent: "space-between", marginBottom: 16 }}>
        <div style={{ position: "relative", width: "min(310px,100%)" }}><Search size={15} style={{ position: "absolute", left: 12, top: 12, color: "#758078" }} /><input className="search-input" style={{ paddingLeft: 36 }} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products…" aria-label="Search products" /></div>
        <span className="stat-foot">{filtered.length} products</span>
      </div>
      {loading ? <LoadingState label="Loading inventory…" /> : error ? <ErrorState message={error} retry={() => void load()} /> : !filtered.length ? <EmptyState title={search ? "No matches found" : "No products yet"} message={search ? "Try a different product name." : "Products added by an owner will show up here."} /> :
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>Price</th><th>In stock</th><th>Status</th>{role === "owner" && <th />}</tr></thead><tbody>{filtered.map((product) => <tr key={product.id}><td><span className="product-name">{product.name}</span><span className="subtext">SKU #{product.id}</span></td><td>{formatCurrency(product.price)}</td><td>{product.stock}</td><td><span className={`stock-pill ${product.stock <= 5 ? "low" : ""}`}>{product.stock <= 5 ? "Low stock" : "In stock"}</span></td>{role === "owner" && <td><Link className="text-link" href={`/app/inventory/${product.id}`}>Edit</Link></td>}</tr>)}</tbody></table></div>}
    </section>
  </>;
}

export function ProductForm({ editing = false }: { editing?: boolean }) {
  const { role } = useAuth();
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const id = params?.id;
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!editing || !id) return;
    api<Product>(`/products/${id}/`).then(setProduct).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load this product.")).finally(() => setLoading(false));
  }, [editing, id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true); setError(""); setSuccess("");
    const data = { name: String(form.get("name") ?? "").trim(), price: String(form.get("price") ?? ""), stock: Number(form.get("stock")) };
    try {
      const saved = await api<Product>(editing ? `/products/${id}/` : "/products/", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(data),
      });
      if (editing) { setProduct(saved); setSuccess("Product changes saved."); }
      else router.push(`/app/inventory/${saved.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save product.");
    } finally { setSaving(false); }
  }

  async function remove() {
    if (!id || !window.confirm("Delete this product? Products with sales history cannot be deleted.")) return;
    setSaving(true); setError("");
    try { await api(`/products/${id}/`, { method: "DELETE" }); router.push("/app/inventory"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete product."); }
    finally { setSaving(false); }
  }

  if (role !== "owner") return <ErrorState message="Only owners can add or edit products." />;
  if (loading) return <LoadingState label="Loading product…" />;

  return <>
    <div className="page-heading"><div><Link className="text-link" href="/app/inventory"><ArrowLeft size={14} style={{ verticalAlign: "middle", marginRight: 5 }} />Inventory</Link><h1 style={{ marginTop: 13 }}>{editing ? "Edit product" : "Add a product"}</h1><p>{editing ? "Update product details and available stock." : "Add an item to your shop inventory."}</p></div></div>
    <section className="card form-card">
      {error && <div className="error-banner" role="alert">{error}</div>}
      {success && <div className="notice" role="status">{success}</div>}
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field"><label htmlFor="name">Product name</label><input id="name" name="name" maxLength={150} defaultValue={product?.name ?? ""} required /></div>
          <div className="field"><label htmlFor="price">Price</label><input id="price" name="price" type="number" min="0" step="0.01" defaultValue={product?.price ?? ""} required /></div>
          <div className="field"><label htmlFor="stock">Stock quantity</label><input id="stock" name="stock" type="number" min="0" step="1" defaultValue={product?.stock ?? 0} required /></div>
        </div>
        <div className="form-actions"><button className="button" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create product"}</button><Link className="button secondary" href="/app/inventory">Cancel</Link>{editing && <button className="button danger" type="button" style={{ marginLeft: "auto" }} onClick={remove} disabled={saving}>Delete</button>}</div>
      </form>
    </section>
  </>;
}
