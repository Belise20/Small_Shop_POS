import Link from "next/link";
import { ArrowRight, BarChart3, Boxes, ScanLine } from "lucide-react";

export default function LandingPage() {
  return (
    <main className="landing">
      <nav className="landing-nav">
        <Link className="brand" href="/"><span className="brand-mark"><Boxes size={18} /></span> Cornerstone</Link>
        <div className="nav-actions">
          <Link className="text-link" href="/login">Sign in</Link>
          <Link className="button" href="/signup">Get started <ArrowRight size={15} /></Link>
        </div>
      </nav>
      <section className="hero">
        <div>
          <span className="eyebrow">The calm behind every good shop</span>
          <h1>More time for the <span>people</span> in your shop.</h1>
          <p className="hero-copy">A straightforward point of sale and inventory workspace for independent retailers. Know what you have, keep checkout moving, and see how your day is going.</p>
          <div className="toolbar">
            <Link className="button" href="/signup">Create your workspace <ArrowRight size={16} /></Link>
            <Link className="button secondary" href="/login">Sign in</Link>
          </div>
          <p className="subtext" style={{ marginTop: 16 }}>One clear view for owners and cashiers. No clutter, just the essentials.</p>
        </div>
        <div className="hero-visual" aria-label="Preview of the shop dashboard">
          <div className="preview">
            <div className="preview-top"><span className="preview-title">Today at a glance</span><span className="preview-badge">● Live overview</span></div>
            <div className="preview-total">$1,284.50</div>
            <div className="preview-sub">Sales today · 28 completed checkouts</div>
            <div className="preview-chart" aria-hidden="true">{[32, 54, 43, 68, 51, 79, 62, 92, 75, 100, 84, 96].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div>
            <div className="preview-row"><span>Stock to review</span><strong>3 items</strong></div>
            <div className="preview-row"><small>Inventory is in good shape</small><BarChart3 size={16} color="#166a4c" /></div>
          </div>
        </div>
      </section>
      <section className="feature-strip">
        <div className="features">
          <article className="feature"><span className="feature-icon"><ScanLine size={18} /></span><div><h3>Checkout that stays simple</h3><p>Build a cart, confirm a sale, and get a clear receipt in a few steps.</p></div></article>
          <article className="feature"><span className="feature-icon"><Boxes size={18} /></span><div><h3>Inventory in sync</h3><p>Stock counts update with every sale. Owners can manage the product list.</p></div></article>
          <article className="feature"><span className="feature-icon"><BarChart3 size={18} /></span><div><h3>Useful daily insights</h3><p>Follow sales and catch low stock before it interrupts the day.</p></div></article>
        </div>
      </section>
      <footer className="landing-footer"><span>© {new Date().getFullYear()} Cornerstone Shop</span><span>Made for independent retail.</span></footer>
    </main>
  );
}
