"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Boxes, CircleDollarSign, LayoutDashboard, LogOut, Menu, PackagePlus, ScanLine, UsersRound, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, loading, role, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [today, setToday] = useState("");
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    if (!loading && !session) router.replace("/login");
    if (!loading && session && !role) router.replace("/login?error=role");
  }, [loading, session, role, router]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    setToday(new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
  }, []);

  if (loading || !session || !role) {
    return <div className="state"><div className="skeleton" style={{ width: 180 }} /><p style={{ marginTop: 14 }}>Loading your workspace…</p></div>;
  }

  const nav = [
    { href: "/app", label: "Overview", icon: LayoutDashboard },
    { href: "/app/pos", label: "Point of sale", icon: ScanLine },
    { href: "/app/sales", label: "Sales", icon: CircleDollarSign },
    { href: "/app/inventory", label: "Inventory", icon: Boxes },
    ...(role === "owner" ? [{ href: "/app/inventory/new", label: "Add product", icon: PackagePlus }] : []),
    ...(role === "owner" ? [{ href: "/app/analytics", label: "Reports", icon: BarChart3 }] : []),
    ...(role === "owner" ? [{ href: "/app/team", label: "Team approvals", icon: UsersRound }] : []),
  ];
  const heading = pathname.startsWith("/app/pos") ? "Point of sale"
    : pathname.startsWith("/app/sales") ? "Sales"
    : pathname.startsWith("/app/inventory/new") ? "Add product"
    : pathname.startsWith("/app/inventory") ? "Inventory"
    : pathname.startsWith("/app/analytics") ? "Reports"
    : pathname.startsWith("/app/team") ? "Team approvals"
    : role === "owner" ? "Owner dashboard" : "Cashier dashboard";
  const email = session.user.email ?? "Shop team member";

  async function logout() {
    const error = await signOut();
    if (error) {
      setLogoutError(error);
      return;
    }
    router.replace("/login");
  }

  return (
    <div className="app-layout">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <Link className="brand" href="/app"><span className="brand-mark"><Boxes size={17} /></span> Cornerstone</Link>
        <div className="nav-label">Workspace</div>
        {nav.map(({ href, label, icon: Icon }) => {
          const active = href === "/app" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return <Link key={href} className={`nav-link ${active ? "active" : ""}`} href={href}><Icon size={16} />{label}</Link>;
        })}
        <div className="sidebar-bottom">
          <div className="user-chip"><span className="avatar">{email[0].toUpperCase()}</span><div><div className="user-name">{email}</div><div className="user-role">{role} account</div></div></div>
          <button type="button" className="nav-link" style={{ width: "100%", border: 0, background: "transparent" }} onClick={logout}><LogOut size={16} />Sign out</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={16} /> : <Menu size={16} />}</button>
            <span className="topbar-title">{heading}</span>
          </div>
          <div className="topbar-right"><span>{today}</span><span className="role-pill">{role}</span></div>
        </header>
        <div className="content">{logoutError && <div className="error-banner" role="alert">{logoutError}</div>}{children}</div>
      </main>
    </div>
  );
}
