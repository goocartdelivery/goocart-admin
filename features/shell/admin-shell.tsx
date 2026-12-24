"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type Actor = { name: string; role: string };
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
  { label: "Customer engagement", items: ["Automation"] },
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
    <main><header><button type="button" className="mobile-menu-toggle" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>☰</button><span className="topbar-breadcrumbs"><small>ADMIN PORTAL</small><b aria-hidden="true">/</b><h1>{page}</h1></span><div className="topbar-user"><span className="topbar-identity">{actor.name}<small>{actor.role.replaceAll("_", " ").toLowerCase()}</small></span><button className="signout-link" onClick={onLogout}>Sign out</button></div></header><div className="workspace-content">{children}</div></main>
  </div>;
}
