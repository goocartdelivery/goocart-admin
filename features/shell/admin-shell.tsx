"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Actor = { name: string; role: string };
type TenantChoice = { tenantId: string; name: string; status?: string };
type BranchChoice = { _id: string; name: string; status?: string };
type NavigationSection = { label: string; items: string[] };
type Props = { page: string; setPage: (page: string) => void; actor: Actor; nav: string[]; eyebrow?: string; onLogout: () => void; children: React.ReactNode };

const sections: NavigationSection[] = [
  { label: "Overview", items: ["Dashboard"] },
  { label: "Franchise management", items: ["Franchises", "Franchise Applications", "Franchise Branches", "Subscription Plans", "Platform Configuration"] },
  { label: "Business management", items: ["Vendors", "Catalog", "Combo Offers", "Discounts & Pricing"] },
  { label: "People", items: ["Delivery Partners", "Telecallers", "Customers"] },
  { label: "Operations", items: ["Live Orders", "Live Operations", "Orders", "Rides", "Parcels"] },
  { label: "Marketing", items: ["Banners", "Coupons", "Promotional Notifications"] },
  { label: "Fresh365", items: ["Fresh365"] },
  { label: "Finance", items: ["Finance"] },
  { label: "Customer engagement", items: ["Automation", "Ratings & Reviews"] },
  { label: "Support", items: ["Support"] },
  { label: "Analytics", items: ["Reports"] },
  { label: "Settings", items: ["Settings", "Tenant Settings"] },
];

function usePageHistory(page: string, setPage: (page: string) => void, allowedPages: string[]) {
  useEffect(() => {
    const restore = () => {
      const url = new URL(window.location.href);
      const requested = url.searchParams.get("page");
      if (requested && requested !== page && allowedPages.includes(requested)) setPage(requested);
      else if (requested && !allowedPages.includes(requested)) {
        url.searchParams.delete("page");
        window.history.replaceState({}, "", url);
      }
    };
    window.addEventListener("popstate", restore);
    const initial = window.setTimeout(restore, 0);
    return () => { window.clearTimeout(initial); window.removeEventListener("popstate", restore); };
  }, [page, setPage, allowedPages]);
  return useCallback((next: string) => {
    setPage(next);
    const url = new URL(window.location.href);
    url.searchParams.set("page", next);
    window.history.pushState({ page: next }, "", url);
  }, [setPage]);
}

function AdminScopeBar() {
  const [tenants, setTenants] = useState<TenantChoice[]>([]);
  const [branches, setBranches] = useState<BranchChoice[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const writeScope = (nextTenant: string, nextBranch: string) => {
    setTenantId(nextTenant);
    setBranchId(nextBranch);
    window.localStorage.setItem("goocart-admin-scope", JSON.stringify({ tenantId: nextTenant, branchId: nextBranch }));
    const url = new URL(window.location.href);
    if (nextTenant) url.searchParams.set("tenantId", nextTenant); else url.searchParams.delete("tenantId");
    if (nextBranch) url.searchParams.set("branchId", nextBranch); else url.searchParams.delete("branchId");
    window.history.replaceState({}, "", url);
    window.dispatchEvent(new CustomEvent("goocart-admin-scope-change", { detail: { tenantId: nextTenant, branchId: nextBranch } }));
  };

  useEffect(() => {
    let cancelled = false;
    const url = new URL(window.location.href);
    let saved: { tenantId?: string; branchId?: string } = {};
    try { saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}"); } catch { saved = {}; }
    const initialTenant = url.searchParams.get("tenantId") || saved.tenantId || "";
    const initialBranch = url.searchParams.get("branchId") || saved.branchId || "";
    void fetch("/api/v1/tenants", { cache: "no-store" }).then(async (response) => {
      const payload = await response.json() as { success?: boolean; data?: { tenants?: TenantChoice[] }; error?: { message?: string } };
      if (!response.ok || !payload.success) throw new Error(payload.error?.message || "Could not load franchises.");
      if (cancelled) return;
      const rows = payload.data?.tenants || [];
      const selected = rows.some((row) => row.tenantId === initialTenant) ? initialTenant : rows.length === 1 ? rows[0].tenantId : "";
      setTenants(rows);
      setTenantId(selected);
      if (selected && initialBranch) setBranchId(initialBranch);
      setLoading(false);
    }).catch((reason) => {
      if (!cancelled) { setError(reason instanceof Error ? reason.message : "Could not load franchise scope."); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    const reset = window.setTimeout(() => { setBranches([]); setError(""); }, 0);
    void fetch(`/api/v1/tenants/${encodeURIComponent(tenantId)}`, { cache: "no-store" }).then(async (response) => {
      const payload = await response.json() as { success?: boolean; data?: { branches?: BranchChoice[] }; error?: { message?: string } };
      if (!response.ok || !payload.success) throw new Error(payload.error?.message || "Could not load branches.");
      if (!cancelled) {
        const activeBranches = (payload.data?.branches || []).filter((branch) => branch.status === "ACTIVE");
        setBranches(activeBranches);
        // A branch from a previous tenant must never remain selected. When a
        // franchise has exactly one active branch, select it automatically so
        // operational pages always receive a valid branch context.
        let savedBranch = "";
        try {
          const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}") as { branchId?: string };
          savedBranch = new URL(window.location.href).searchParams.get("branchId") || String(saved.branchId || "");
        } catch { /* Ignore unavailable or malformed browser storage. */ }
        const nextBranch = activeBranches.some((branch) => branch._id === savedBranch)
          ? savedBranch
          : activeBranches.length === 1
            ? activeBranches[0]._id
            : "";
        setBranchId(nextBranch);
        const nextUrl = new URL(window.location.href);
        if (nextBranch) nextUrl.searchParams.set("branchId", nextBranch);
        else nextUrl.searchParams.delete("branchId");
        window.history.replaceState({}, "", nextUrl);
        try {
          const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}");
          window.localStorage.setItem("goocart-admin-scope", JSON.stringify({ ...saved, tenantId, branchId: nextBranch }));
        } catch { /* Ignore unavailable browser storage. */ }
        window.dispatchEvent(new CustomEvent("goocart-admin-scope-change", { detail: { tenantId, branchId: nextBranch } }));
      }
    }).catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load branches."); });
    return () => { cancelled = true; window.clearTimeout(reset); };
  }, [tenantId]);

  if (loading || error || !tenants.length) return error ? <div className="scope-bar scope-bar-error">{error}</div> : null;
  return <div className="scope-bar" aria-label="Current franchise and branch scope">
    <span className="scope-bar-label">WORKING SCOPE</span>
    <label>Franchise<select value={tenantId} onChange={(event) => writeScope(event.target.value, "")}><option value="">Choose franchise</option>{tenants.map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.name}</option>)}</select></label>
    <label>Branch<select value={branchId} disabled={!tenantId} onChange={(event) => writeScope(tenantId, event.target.value)}><option value="">{tenantId ? "Choose active branch" : "Choose franchise first"}</option>{(tenantId ? branches : []).map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}</select></label>
    <button type="button" className="scope-clear" onClick={() => writeScope("", "")}>Clear</button>
    <small>{branchId ? "Changes are scoped to this branch." : "Select a branch before creating or editing records."}</small>
  </div>;
}

export function AdminShell({ page, setPage, actor, nav, eyebrow = "ADMIN PORTAL", onLogout, children }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = usePageHistory(page, setPage, nav);
  useEffect(() => {
    const restore = window.setTimeout(() => {
      const saved = window.localStorage.getItem("goocart-admin-sidebar-collapsed");
      if (saved !== null) setCollapsed(saved === "true");
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);
  const toggleSidebar = () => setCollapsed((current) => {
    const next = !current;
    window.localStorage.setItem("goocart-admin-sidebar-collapsed", String(next));
    return next;
  });
  const available = new Set(nav);
  return <div className={`workspace${collapsed ? " is-collapsed" : ""}${mobileOpen ? " mobile-nav-open" : ""}`}>
    <aside aria-label="Admin navigation">
      <div className="sidebar-brand"><div className="brand"><Image src="/goocart-logo.png" alt="Goocart" width={960} height={161} priority style={{ height: 26, width: "auto" }} /></div><button className="sidebar-collapse" type="button" onClick={toggleSidebar} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} aria-expanded={!collapsed}>{collapsed ? "›" : "‹"}</button></div>
      <small className="sidebar-eyebrow">{eyebrow}</small>
      <nav aria-label="Main navigation">{sections.map((section) => {
        const items = section.items.filter((item) => available.has(item));
        if (!items.length) return null;
        return <section className="nav-group" key={section.label}><small>{section.label}</small>{items.map((item) => <button type="button" className={page === item ? "active" : ""} aria-current={page === item ? "page" : undefined} title={collapsed ? item : undefined} onClick={() => { navigate(item); setMobileOpen(false); }} key={item}><i aria-hidden="true">{item[0]}</i><span>{item}</span></button>)}</section>;
      })}</nav>
      <div className="profile"><b>{actor.name.slice(0, 2).toUpperCase()}</b><span>{actor.name}<small>{actor.role.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</small></span></div>
    </aside>
    <button type="button" className="mobile-nav-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" tabIndex={mobileOpen ? 0 : -1} />
    <main><header><button type="button" className="mobile-menu-toggle" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>☰</button><span className="topbar-breadcrumbs"><small>ADMIN PORTAL</small><b aria-hidden="true">/</b><h1>{page}</h1></span><div className="topbar-user"><span className="topbar-identity">{actor.name}<small>{actor.role.replaceAll("_", " ").toLowerCase()}</small></span><button className="signout-link" onClick={onLogout}>Sign out</button></div></header><div className="workspace-content"><AdminScopeBar />{children}</div></main>
  </div>;
}
