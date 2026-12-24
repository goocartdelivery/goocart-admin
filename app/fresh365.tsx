"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Envelope<T> = { success: boolean; data?: T; error?: { message?: string }; message?: string | null };
type Tenant = { tenantId: string; name: string; status: string; location?: { city?: string } };
type Plan = { _id: string; code: string; package: "DUO" | "FAMILY" | "PLUS" | "GRAND"; tier: "GOLD" | "PLATINUM"; memberLimit: number; pricePaise: number; validityDays: number; version: number; lifecycle: string; active: boolean; benefits?: Record<string, unknown> };
type Rule = { _id: string; branchId: string; planVersionId: string; productId: string; package: string; tier: string; quantityGrams: number; complimentary: boolean; active: boolean };
type Summary = { subscriptions?: { _id: string; count: number; revenuePaise: number }[]; fulfillments?: { _id: string; count: number }[]; deliveries?: { _id: string; count: number }[] };
type Subscription = { _id: string; customerId: string; branchId: string; status: string; paymentStatus?: string; startsAt?: string; endsAt?: string; planSnapshot?: { code?: string; tier?: string; package?: string; pricePaise?: number; version?: number } };
type Selection = { _id: string; subscriptionId: string; customerId: string; deliveryDate: string; status: string; mainVegetableGrams?: number; varietyCount?: number };
type Delivery = { _id: string; subscriptionId: string; customerId: string; branchId: string; deliveryDate: string; status: string; stockReservationState?: string; partnerId?: string };
type Slot = { _id: string; branchId: string; key: string; startTime: string; endTime: string; capacity: number; active: boolean };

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
  const [selections, setSelections] = useState<Selection[]>([]); const [deliveries, setDeliveries] = useState<Delivery[]>([]); const [slots, setSlots] = useState<Slot[]>([]);
  const [tab, setTab] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planForm, setPlanForm] = useState({ code: "GOLD-DUO", tier: "GOLD", package: "DUO", memberLimit: "2", price: "999", validityDays: "28" });
  const isSuper = role === "SUPER_ADMIN";

  const scope = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
  const load = useCallback(async () => {
    if (!tenantId) return;
    setError("");
    try {
      const [planData, ruleData, reportData, subscriptionData, selectionData, deliveryData, slotData] = await Promise.all([
        freshApi<{ plans: Plan[] }>(`/plans${scope}`),
        freshApi<{ rules: Rule[] }>(`/admin/product-rules${scope}`),
        freshApi<Summary>(`/admin/reports/summary${scope}`),
        freshApi<{ subscriptions: Subscription[] }>(`/admin/subscriptions${scope}`),
        freshApi<{ selections: Selection[] }>(`/admin/selections${scope}`),
        freshApi<{ deliveries: Delivery[] }>(`/admin/deliveries${scope}`),
        freshApi<{ slots: Slot[] }>(`/admin/slots${scope}`),
      ]);
      setPlans(planData.plans); setRules(ruleData.rules); setSummary(reportData); setSubscriptions(subscriptionData.subscriptions); setSelections(selectionData.selections); setDeliveries(deliveryData.deliveries); setSlots(slotData.slots);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load Fresh365 data."); }
  }, [tenantId, scope]);

  useEffect(() => { void tenantsApi<{ tenants: Tenant[] }>("/").then((data) => { setTenants(data.tenants); setTenantId((current) => current || data.tenants[0]?.tenantId || ""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load franchises.")); }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => { setBusy(true); setError(""); setNotice(""); try { await action(); setNotice(message); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(false); } };
  const seed = () => run(() => freshApi(`/admin/plans/seed-defaults`, { method: "POST", body: JSON.stringify({ tenantId }) }), "Default Fresh365 plans created as drafts.");
  const savePlan = () => run(async () => {
    const body = { tenantId, code: planForm.code, tier: planForm.tier, package: planForm.package, memberLimit: Number(planForm.memberLimit), pricePaise: Math.round(Number(planForm.price) * 100), validityDays: Number(planForm.validityDays), benefits: editingPlan?.benefits ?? {} };
    await freshApi(editingPlan ? `/admin/plans/${encodeURIComponent(editingPlan._id)}` : "/admin/plans", { method: editingPlan ? "PATCH" : "POST", body: JSON.stringify(body) });
    setShowPlanForm(false); setEditingPlan(null);
  }, editingPlan ? "Fresh365 draft updated." : "Fresh365 plan draft created.");
  // Backward-compatible alias for the existing form submit handler.
  const createPlan = savePlan;
  const editPlan = (plan: Plan) => { setEditingPlan(plan); setShowPlanForm(true); setPlanForm({ code: plan.code, tier: plan.tier, package: plan.package, memberLimit: String(plan.memberLimit), price: String(plan.pricePaise / 100), validityDays: String(plan.validityDays) }); };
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
      {tab === "Plans & packages" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Plans and packages</h2><small>Draft, edit, publish and version Fresh365 Gold and Platinum plans.</small></span><div className="tenant-row-actions"><button className="secondary" disabled={busy} onClick={() => void seed()}>Seed defaults</button><button className="primary" onClick={() => { setEditingPlan(null); setShowPlanForm((value) => !value); }}>+ New plan</button></div></div>{showPlanForm && <form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void savePlan(); }}><label>Code<input required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase() })}/></label><label>Tier<select value={planForm.tier} onChange={(e) => setPlanForm({ ...planForm, tier: e.target.value })}><option>GOLD</option><option>PLATINUM</option></select></label><label>Package<select value={planForm.package} onChange={(e) => setPlanForm({ ...planForm, package: e.target.value })}>{["DUO", "FAMILY", "PLUS", "GRAND"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Member limit<input required type="number" min="1" value={planForm.memberLimit} onChange={(e) => setPlanForm({ ...planForm, memberLimit: e.target.value })}/></label><label>Price (INR)<input required type="number" min="0" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}/></label><label>Validity (days)<input required type="number" min="1" value={planForm.validityDays} onChange={(e) => setPlanForm({ ...planForm, validityDays: e.target.value })}/></label><button className="primary tenant-field-wide" disabled={busy}>{editingPlan ? "Save draft changes" : "Create draft"}</button></form>}<div className="tenant-list">{plans.map((plan) => <div className="tenant-row tenant-row-static" key={plan._id}><span className="tenant-avatar">{plan.tier[0]}</span><span className="tenant-row-main"><b>{plan.code} · {plan.package}</b><small>{plan.tier} · v{plan.version} · {money(plan.pricePaise)} · {plan.memberLimit} members · {plan.validityDays} days</small></span><span className={`tenant-pill tenant-${plan.lifecycle.toLowerCase()}`}>{plan.lifecycle}</span>{plan.lifecycle === "DRAFT" && <><button className="secondary" disabled={busy} onClick={() => editPlan(plan)}>Edit</button><button className="secondary" disabled={busy} onClick={() => void publish(plan)}>Publish</button></>}</div>)}{!plans.length && <p className="tenant-muted">No Fresh365 plans found. Use Seed defaults or create a draft.</p>}</div></section>}
      {tab === "Product rules" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Product entitlement rules</h2><small>Live rules for this franchise scope.</small></span></div><div className="tenant-list">{rules.map((rule) => <div className="tenant-row tenant-row-static" key={rule._id}><span className="tenant-avatar">P</span><span className="tenant-row-main"><b>{rule.tier} · {rule.package}</b><small>Product {rule.productId} · {rule.quantityGrams}g · Branch {rule.branchId}</small></span><span className={`tenant-pill tenant-${rule.active ? "active" : "inactive"}`}>{rule.complimentary ? "FREE" : "PAID"}</span></div>)}{!rules.length && <p className="tenant-muted">No product rules configured for this franchise.</p>}</div></section>}
      {tab === "Subscriptions" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Customer subscriptions</h2><small>Tenant-scoped subscription records from the backend.</small></span></div><div className="tenant-list">{subscriptions.map((subscription) => <div className="tenant-row tenant-row-static" key={subscription._id}><span className="tenant-avatar">{subscription.planSnapshot?.tier?.[0] ?? "S"}</span><span className="tenant-row-main"><b>{subscription.planSnapshot?.code ?? "Fresh365 subscription"}</b><small>Customer {subscription.customerId} · {subscription.planSnapshot?.package ?? "Package"} · {money(subscription.planSnapshot?.pricePaise ?? 0)} · Branch {subscription.branchId}</small></span><span className={`tenant-pill tenant-${subscription.status.toLowerCase()}`}>{subscription.status}</span></div>)}{!subscriptions.length && <p className="tenant-muted">No Fresh365 subscriptions found for this franchise.</p>}</div></section>}
      {tab === "Delivery" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Delivery calendar and slots</h2><small>{deliveries.length} deliveries and {slots.length} configured slots in this scope.</small></span></div><div className="tenant-list">{deliveries.map((delivery) => <div className="tenant-row tenant-row-static" key={delivery._id}><span className="tenant-avatar">D</span><span className="tenant-row-main"><b>{delivery.deliveryDate.slice(0, 10)}</b><small>Subscription {delivery.subscriptionId} · Branch {delivery.branchId} · Stock {delivery.stockReservationState ?? "NONE"}</small></span><span className={`tenant-pill tenant-${delivery.status.toLowerCase()}`}>{delivery.status}</span></div>)}{!deliveries.length && <p className="tenant-muted">No Fresh365 deliveries found.</p>}</div></section>}
      {tab === "Inventory" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Daily selections and inventory demand</h2><small>Selections are read from the live backend; reservation actions remain backend-authorized.</small></span></div><div className="tenant-list">{selections.map((selection) => <div className="tenant-row tenant-row-static" key={selection._id}><span className="tenant-avatar">S</span><span className="tenant-row-main"><b>{selection.deliveryDate.slice(0, 10)}</b><small>Customer {selection.customerId} · {selection.mainVegetableGrams ?? 0}g · {selection.varietyCount ?? 0} varieties</small></span><span className={`tenant-pill tenant-${selection.status.toLowerCase()}`}>{selection.status}</span></div>)}{!selections.length && <p className="tenant-muted">No daily selections found.</p>}</div></section>}
      {!["Overview", "Plans & packages", "Product rules"].includes(tab) && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>{tab}</h2><small>This screen will be enabled when its backend contract is available.</small></span></div><p className="tenant-muted">No mock data is shown. The audit identified this workflow as pending backend support.</p></section>}
    </>}
  </section>;
}
