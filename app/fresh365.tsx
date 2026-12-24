"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Envelope<T> = { success: boolean; data?: T; error?: { message?: string }; message?: string | null };
type Tenant = { tenantId: string; name: string; status: string; location?: { city?: string } };
type Plan = { _id: string; code: string; package: "DUO" | "FAMILY" | "PLUS" | "GRAND"; tier: "GOLD" | "PLATINUM"; memberLimit: number; pricePaise: number; validityDays: number; version: number; lifecycle: string; active: boolean };
type Rule = { _id: string; branchId: string; planVersionId: string; productId: string; package: string; tier: string; quantityGrams: number; complimentary: boolean; active: boolean };
type Summary = { subscriptions?: { _id: string; count: number; revenuePaise: number }[]; fulfillments?: { _id: string; count: number }[]; deliveries?: { _id: string; count: number }[] };
type Subscription = { _id: string; customerId: string; branchId: string; status: string; paymentStatus?: string; startsAt?: string; endsAt?: string; planSnapshot?: { code?: string; tier?: string; package?: string; pricePaise?: number; version?: number } };

async function freshApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/fresh365${path}`, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...init?.headers } });
  const payload = await response.json() as Envelope<T>;
  if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "Fresh365 request failed.");
  return payload.data;
}

async function tenantsApi<T>(path: string): Promise<T> {
  const response = await fetch(`/api/v1/tenants${path}`, { cache: "no-store" });
  const payload = await response.json() as Envelope<T>;
  if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "Could not load franchise scope.");
  return payload.data;
}

const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function Fresh365Console({ role }: { role: string }) {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [tab, setTab] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planForm, setPlanForm] = useState({ code: "GOLD-DUO", tier: "GOLD", package: "DUO", memberLimit: "2", price: "999", validityDays: "28" });
  const isSuper = role === "SUPER_ADMIN";

  const scope = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
  const load = useCallback(async () => {
    if (!tenantId) return;
    setError("");
    try {
      const [planData, ruleData, reportData, subscriptionData] = await Promise.all([
        freshApi<{ plans: Plan[] }>(`/plans${scope}`),
        freshApi<{ rules: Rule[] }>(`/admin/product-rules${scope}`),
        freshApi<Summary>(`/admin/reports/summary${scope}`),
        freshApi<{ subscriptions: Subscription[] }>(`/admin/subscriptions${scope}`),
      ]);
      setPlans(planData.plans); setRules(ruleData.rules); setSummary(reportData); setSubscriptions(subscriptionData.subscriptions);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load Fresh365 data."); }
  }, [tenantId, scope]);

  useEffect(() => { void tenantsApi<{ tenants: Tenant[] }>("/").then((data) => { setTenants(data.tenants); setTenantId((current) => current || data.tenants[0]?.tenantId || ""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load franchises.")); }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => { setBusy(true); setError(""); setNotice(""); try { await action(); setNotice(message); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(false); } };
  const seed = () => run(() => freshApi(`/admin/plans/seed-defaults`, { method: "POST", body: JSON.stringify({ tenantId }) }), "Default Fresh365 plans created as drafts.");
  const createPlan = () => run(async () => { await freshApi(`/admin/plans`, { method: "POST", body: JSON.stringify({ tenantId, code: planForm.code, tier: planForm.tier, package: planForm.package, memberLimit: Number(planForm.memberLimit), pricePaise: Math.round(Number(planForm.price) * 100), validityDays: Number(planForm.validityDays), benefits: {} }) }); setShowPlanForm(false); }, "Fresh365 plan draft created.");
  const publish = (plan: Plan) => run(() => freshApi(`/admin/plans/${encodeURIComponent(plan._id)}/publish${scope}`, { method: "POST", body: JSON.stringify({ tenantId }) }), `Plan ${plan.code} v${plan.version} published.`);
  const selectedTenant = useMemo(() => tenants.find((item) => item.tenantId === tenantId), [tenants, tenantId]);
  const subscriptionCount = (summary?.subscriptions ?? []).reduce((total, item) => total + Number(item.count || 0), 0);
  const deliveryCount = (summary?.deliveries ?? []).reduce((total, item) => total + Number(item.count || 0), 0);

  return <section className="workspace-page tenant-console fresh365-console">
    <div className="tenant-intro"><div><small>FRESH365 SUBSCRIPTIONS</small><h2>Fresh365 operations</h2><p>Plans, entitlements and delivery operations for the selected franchise.</p></div><label className="tenant-select-label">Franchise<select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>{tenants.map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.name} · {tenant.location?.city || tenant.tenantId}</option>)}</select></label></div>
    {!tenants.length && !error && <p className="tenant-muted">No franchise scope is available for this account.</p>}
    {error && <p className="auth-error tenant-notice">{error}</p>}{notice && <p className="tenant-success">{notice}</p>}
    {selectedTenant && <><nav className="tenant-tabs">{["Overview", "Plans & packages", "Product rules", "Subscriptions", "Delivery", "Inventory", "Reports", "Settings"].map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
      {tab === "Overview" && <><div className="tenant-overview-grid"><article><small>Published plans</small><b>{plans.filter((plan) => plan.lifecycle === "PUBLISHED" && plan.active).length}</b><span>Active Fresh365 versions</span></article><article><small>Subscriptions</small><b>{subscriptionCount}</b><span>Current report scope</span></article><article><small>Deliveries</small><b>{deliveryCount}</b><span>Fresh365 delivery records</span></article><article><small>Franchise</small><b>{selectedTenant.name}</b><span>{selectedTenant.location?.city || "Location not set"}</span></article></div><div className="tenant-section-grid"><section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Implementation status</h2><small>Only controls backed by the current API are enabled.</small></span></div><div className="tenant-list"><div className="tenant-row tenant-row-static"><span className="tenant-avatar">✓</span><span className="tenant-row-main"><b>Plans and product rules</b><small>Connected to live Fresh365 APIs.</small></span><span className="tenant-pill tenant-active">AVAILABLE</span></div><div className="tenant-row tenant-row-static"><span className="tenant-avatar">!</span><span className="tenant-row-main"><b>Procurement, packing and QR labels</b><small>Backend contracts are not complete yet.</small></span><span className="tenant-pill tenant-pending">BLOCKED</span></div></div></section></div></>}
      {tab === "Plans & packages" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Plans and packages</h2><small>Draft, publish and version Fresh365 Gold and Platinum plans.</small></span><div className="tenant-row-actions"><button className="secondary" disabled={busy} onClick={() => void seed()}>Seed defaults</button><button className="primary" onClick={() => setShowPlanForm((value) => !value)}>＋ New plan</button></div></div>{showPlanForm && <form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void createPlan(); }}><label>Code<input required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase() })}/></label><label>Tier<select value={planForm.tier} onChange={(e) => setPlanForm({ ...planForm, tier: e.target.value })}><option>GOLD</option><option>PLATINUM</option></select></label><label>Package<select value={planForm.package} onChange={(e) => setPlanForm({ ...planForm, package: e.target.value })}>{["DUO", "FAMILY", "PLUS", "GRAND"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Member limit<input required type="number" min="1" value={planForm.memberLimit} onChange={(e) => setPlanForm({ ...planForm, memberLimit: e.target.value })}/></label><label>Price (INR)<input required type="number" min="0" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}/></label><label>Validity (days)<input required type="number" min="1" value={planForm.validityDays} onChange={(e) => setPlanForm({ ...planForm, validityDays: e.target.value })}/></label><button className="primary tenant-field-wide" disabled={busy}>Create draft</button></form>}<div className="tenant-list">{plans.map((plan) => <div className="tenant-row tenant-row-static" key={plan._id}><span className="tenant-avatar">{plan.tier[0]}</span><span className="tenant-row-main"><b>{plan.code} · {plan.package}</b><small>{plan.tier} · v{plan.version} · {money(plan.pricePaise)} · {plan.memberLimit} members · {plan.validityDays} days</small></span><span className={`tenant-pill tenant-${plan.lifecycle.toLowerCase()}`}>{plan.lifecycle}</span>{plan.lifecycle === "DRAFT" && <button className="secondary" disabled={busy} onClick={() => void publish(plan)}>Publish</button>}</div>)}{!plans.length && <p className="tenant-muted">No Fresh365 plans found. Use Seed defaults or create a draft.</p>}</div></section>}
      {tab === "Product rules" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Product entitlement rules</h2><small>Live rules for this franchise scope.</small></span></div><div className="tenant-list">{rules.map((rule) => <div className="tenant-row tenant-row-static" key={rule._id}><span className="tenant-avatar">P</span><span className="tenant-row-main"><b>{rule.tier} · {rule.package}</b><small>Product {rule.productId} · {rule.quantityGrams}g · Branch {rule.branchId}</small></span><span className={`tenant-pill tenant-${rule.active ? "active" : "inactive"}`}>{rule.complimentary ? "FREE" : "PAID"}</span></div>)}{!rules.length && <p className="tenant-muted">No product rules configured for this franchise.</p>}</div></section>}
      {tab === "Subscriptions" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Customer subscriptions</h2><small>Tenant-scoped subscription records from the backend.</small></span></div><div className="tenant-list">{subscriptions.map((subscription) => <div className="tenant-row tenant-row-static" key={subscription._id}><span className="tenant-avatar">{subscription.planSnapshot?.tier?.[0] ?? "S"}</span><span className="tenant-row-main"><b>{subscription.planSnapshot?.code ?? "Fresh365 subscription"}</b><small>Customer {subscription.customerId} · {subscription.planSnapshot?.package ?? "Package"} · {money(subscription.planSnapshot?.pricePaise ?? 0)} · Branch {subscription.branchId}</small></span><span className={`tenant-pill tenant-${subscription.status.toLowerCase()}`}>{subscription.status}</span></div>)}{!subscriptions.length && <p className="tenant-muted">No Fresh365 subscriptions found for this franchise.</p>}</div></section>}
      {!["Overview", "Plans & packages", "Product rules"].includes(tab) && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>{tab}</h2><small>This screen will be enabled when its backend contract is available.</small></span></div><p className="tenant-muted">No mock data is shown. The audit identified this workflow as pending backend support.</p></section>}
    </>}
  </section>;
}
