"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { requestJson } from "../features/api-client";

type Tenant = { tenantId: string; name: string; status: string; location?: { city?: string } };
type Plan = { _id: string; code: string; package: "DUO" | "FAMILY" | "PLUS" | "GRAND"; tier: "GOLD" | "PLATINUM"; memberLimit: number; pricePaise: number; validityDays: number; version: number; lifecycle: string; active: boolean; benefits?: Record<string, unknown> };
type PlanPayload = Partial<Plan> & { id?: string; status?: string; state?: string; price?: number; price_paise?: number; member_limit?: number; validity_days?: number; planCode?: string };

const normalizePlan = (value: unknown): Plan | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as PlanPayload;
  const id = String(raw._id ?? raw.id ?? "").trim();
  if (!id) return null;
  const tier = String(raw.tier ?? "GOLD").toUpperCase();
  const pkg = String(raw.package ?? "DUO").toUpperCase();
  const lifecycle = String(raw.lifecycle ?? raw.status ?? raw.state ?? "DRAFT").toUpperCase();
  const numberOr = (candidate: unknown, fallback: number) => {
    const number = Number(candidate);
    return Number.isFinite(number) ? number : fallback;
  };
  return {
    _id: id,
    code: String(raw.code ?? raw.planCode ?? "FRESH365 PLAN"),
    package: (["DUO", "FAMILY", "PLUS", "GRAND"] as const).includes(pkg as Plan["package"]) ? pkg as Plan["package"] : "DUO",
    tier: (["GOLD", "PLATINUM"] as const).includes(tier as Plan["tier"]) ? tier as Plan["tier"] : "GOLD",
    memberLimit: Math.max(1, numberOr(raw.memberLimit ?? raw.member_limit, 1)),
    pricePaise: Math.max(0, numberOr(raw.pricePaise ?? raw.price_paise ?? raw.price, 0)),
    validityDays: Math.max(1, numberOr(raw.validityDays ?? raw.validity_days, 28)),
    version: Math.max(1, numberOr(raw.version, 1)),
    lifecycle,
    active: raw.active !== false,
    benefits: raw.benefits && typeof raw.benefits === "object" ? raw.benefits : {},
  };
};
type Rule = { _id: string; branchId: string; planVersionId: string; productId: string | { _id: string; name?: string }; package: string; tier: string; quantityGrams: number; complimentary: boolean; active: boolean };
type RuleDraft = { planVersionId: string; productId: string; package: string; tier: string; quantityGrams: string; complimentary: boolean };
type Summary = { subscriptions?: { _id: string; count: number; revenuePaise: number }[]; fulfillments?: { _id: string; count: number }[]; deliveries?: { _id: string; count: number }[] };
type Customer = { _id?: string; name?: string; email?: string; phone?: string };
type Subscription = { _id: string; customerId: string; branchId: string; status: string; paymentStatus?: string; startsAt?: string; endsAt?: string; customer?: Customer | null; planSnapshot?: { code?: string; tier?: string; package?: string; pricePaise?: number; version?: number } };
type FreshOrder = { _id: string; subscriptionId: string; branchId: string; deliveryDate: string; status: string; partnerId?: string; stockReservationState?: string; customer?: Customer | null; subscription?: Subscription | null };
type Selection = { _id: string; subscriptionId: string; customerId: string; deliveryDate: string; status: string; mainVegetableGrams?: number; varietyCount?: number };
type Delivery = { _id: string; subscriptionId: string; customerId: string; branchId: string; deliveryDate: string; status: string; stockReservationState?: string; partnerId?: string };
type Slot = { _id: string; branchId: string; key: string; startTime: string; endTime: string; capacity: number; active: boolean };
type ProcurementRequirement = { productId?: string; name?: string; requiredGrams: number; deliveries: number };
type FreshProduct = { _id: string; name: string; service?: string };

async function freshApi<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`/api/v1/fresh365${path}`, init);
}

async function tenantsApi<T>(path: string): Promise<T> {
  return requestJson<T>(`/api/v1/tenants${path}`);
}

const money = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function Fresh365Console({ role }: { role: string }) {
  void role;
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [plans, setPlans] = useState<Plan[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [freshOrders, setFreshOrders] = useState<FreshOrder[]>([]);
  const [selections, setSelections] = useState<Selection[]>([]); const [deliveries, setDeliveries] = useState<Delivery[]>([]); const [slots, setSlots] = useState<Slot[]>([]);
  const [requirements, setRequirements] = useState<ProcurementRequirement[]>([]);
  const [freshProducts, setFreshProducts] = useState<FreshProduct[]>([]);
  const [ruleForms, setRuleForms] = useState<RuleDraft[]>([{ planVersionId: "", productId: "", package: "DUO", tier: "GOLD", quantityGrams: "400", complimentary: true }]);
  const [tab, setTab] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planForm, setPlanForm] = useState({ code: "GOLD-DUO", tier: "GOLD", package: "DUO", memberLimit: "2", price: "999", validityDays: "28" });

  const [branchId, setBranchId] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const urlBranch = new URLSearchParams(window.location.search).get("branchId");
      if (urlBranch) return urlBranch;
      const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}") as { branchId?: string };
      return String(saved.branchId || "");
    } catch { return ""; }
  });
  useEffect(() => {
    const syncBranch = (event?: Event) => {
      const detail = (event as CustomEvent<{ branchId?: string }> | undefined)?.detail;
      if (detail && "branchId" in detail) { setBranchId(String(detail.branchId || "")); return; }
      try {
        const urlBranch = new URLSearchParams(window.location.search).get("branchId");
        const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}") as { branchId?: string };
        setBranchId(String(urlBranch || saved.branchId || ""));
      } catch { setBranchId(""); }
    };
    window.addEventListener("goocart-admin-scope-change", syncBranch);
    window.addEventListener("popstate", syncBranch);
    return () => { window.removeEventListener("goocart-admin-scope-change", syncBranch); window.removeEventListener("popstate", syncBranch); };
  }, []);
  const scope = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}` : "";
  const load = useCallback(async () => {
    if (!tenantId) return;
    setError("");
    try {
      const [planData, adminPlanData, ruleData, reportData, subscriptionData, orderData, selectionData, deliveryData, slotData, procurementData, productData] = await Promise.all([
        freshApi<{ plans: Plan[] }>(`/plans${scope}`),
        freshApi<{ plans: Plan[] }>(`/admin/plans${scope}`),
        freshApi<{ rules: Rule[] }>(`/admin/product-rules${scope}`),
        freshApi<Summary>(`/admin/reports/summary${scope}`),
        freshApi<{ subscriptions: Subscription[] }>(`/admin/subscriptions${scope}`),
        freshApi<{ orders: FreshOrder[] }>(`/admin/orders${scope}`),
        freshApi<{ selections: Selection[] }>(`/admin/selections${scope}`),
        freshApi<{ deliveries: Delivery[] }>(`/admin/deliveries${scope}`),
        freshApi<{ slots: Slot[] }>(`/admin/slots${scope}`),
        freshApi<{ requirements: ProcurementRequirement[] }>(`/admin/procurement/requirements${scope}`),
        freshApi<{ products: FreshProduct[] }>(`/products${scope}`),
      ]);
      const adminPlans = Array.isArray(adminPlanData?.plans) ? adminPlanData.plans.map(normalizePlan).filter((plan): plan is Plan => Boolean(plan)) : [];
      const publishedPlans = Array.isArray(planData?.plans) ? planData.plans.map(normalizePlan).filter((plan): plan is Plan => Boolean(plan)) : [];
      setPlans(adminPlans.length ? adminPlans : publishedPlans);
      setRules(Array.isArray(ruleData?.rules) ? ruleData.rules : []); setSummary(reportData ?? null);
      setSubscriptions(Array.isArray(subscriptionData?.subscriptions) ? subscriptionData.subscriptions : []);
      setFreshOrders(Array.isArray(orderData?.orders) ? orderData.orders : []); setSelections(Array.isArray(selectionData?.selections) ? selectionData.selections : []);
      setDeliveries(Array.isArray(deliveryData?.deliveries) ? deliveryData.deliveries : []); setSlots(Array.isArray(slotData?.slots) ? slotData.slots : []);
      setRequirements(Array.isArray(procurementData?.requirements) ? procurementData.requirements : []); setFreshProducts(Array.isArray(productData?.products) ? productData.products : []);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load Fresh365 data."); }
  }, [tenantId, scope]);

  useEffect(() => { void tenantsApi<{ tenants: Tenant[] }>("/").then((data) => { setTenants(data.tenants); setTenantId((current) => current || data.tenants[0]?.tenantId || ""); }).catch((e) => setError(e instanceof Error ? e.message : "Could not load franchises.")); }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => { setBusy(true); setError(""); setNotice(""); try { await action(); setNotice(message); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Action failed."); } finally { setBusy(false); } };
  const seed = () => run(() => freshApi(`/admin/plans/seed-defaults`, { method: "POST", body: JSON.stringify({ tenantId }) }), "Default Fresh365 plans created as drafts.");
  const savePlan = () => run(async () => {
    const body = { tenantId, code: planForm.code, tier: planForm.tier, package: planForm.package, memberLimit: Number(planForm.memberLimit), pricePaise: Math.round(Number(planForm.price) * 100), validityDays: Number(planForm.validityDays), benefits: editingPlan?.benefits ?? {} };
    await freshApi(editingPlan ? `/admin/plans/${encodeURIComponent(editingPlan._id)}` : "/admin/plans", { method: editingPlan ? "PATCH" : "POST", body: JSON.stringify(body) });
    setShowPlanForm(false); setEditingPlan(null);
  }, editingPlan ? "Fresh365 draft updated." : "Fresh365 plan draft created.");
  const editPlan = (plan: Plan) => { setEditingPlan(plan); setShowPlanForm(true); setPlanForm({ code: plan.code, tier: plan.tier, package: plan.package, memberLimit: String(plan.memberLimit), price: String(plan.pricePaise / 100), validityDays: String(plan.validityDays) }); };
  const publish = (plan: Plan) => run(() => freshApi(`/admin/plans/${encodeURIComponent(plan._id)}/publish${scope}`, { method: "POST", body: JSON.stringify({ tenantId }) }), `Plan ${plan.code} v${plan.version} published.`);
  const deliveryAction = (id: string, path: string, body: Record<string, unknown> = {}, message: string) => run(() => freshApi(`/deliveries/${encodeURIComponent(id)}/${path}`, path === "qr-label" ? undefined : { method: "POST", body: JSON.stringify(body) }), message);
  const updateRule = (index: number, patch: Partial<RuleDraft>) => setRuleForms((current) => current.map((rule, row) => row === index ? { ...rule, ...patch } : rule));
  const addRule = () => setRuleForms((current) => [...current, { ...current[0], productId: "", quantityGrams: "400" }]);
  const removeRule = (index: number) => setRuleForms((current) => current.length === 1 ? current : current.filter((_, row) => row !== index));
  const saveRules = () => run(async () => {
    const branch = branchId || deliveries[0]?.branchId;
    if (!branch) throw new Error("Select a branch before saving product rules.");
    if (ruleForms.some((rule) => !rule.planVersionId || !rule.productId || !Number.isInteger(Number(rule.quantityGrams)) || Number(rule.quantityGrams) < 1 || Number(rule.quantityGrams) > 400)) throw new Error("Choose a plan and vegetable for every row. Each quantity must be between 1g and 400g.");
    await Promise.all(ruleForms.map((rule) => freshApi("/admin/product-rules", { method: "POST", body: JSON.stringify({ tenantId, branchId: branch, ...rule, quantityGrams: Number(rule.quantityGrams) }) })));
  }, `${ruleForms.length} product rule${ruleForms.length === 1 ? "" : "s"} saved.`);
  const selectedTenant = useMemo(() => tenants.find((item) => item.tenantId === tenantId), [tenants, tenantId]);
  const subscriptionCount = (summary?.subscriptions ?? []).reduce((total, item) => total + Number(item.count || 0), 0);
  const deliveryCount = (summary?.deliveries ?? []).reduce((total, item) => total + Number(item.count || 0), 0);

  return <section className="workspace-page tenant-console fresh365-console">
    <div className="tenant-intro"><div><small>FRESH365 SUBSCRIPTIONS</small><h2>Fresh365 operations</h2><p>Plans, entitlements and delivery operations for the selected franchise.</p></div><label className="tenant-select-label">Franchise<select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>{tenants.map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.name} · {tenant.location?.city || tenant.tenantId}</option>)}</select></label></div>
    {!tenants.length && !error && <p className="tenant-muted">No franchise scope is available for this account.</p>}
    {error && <p className="auth-error tenant-notice">{error}</p>}{notice && <p className="tenant-success">{notice}</p>}
    {selectedTenant && <><nav className="tenant-tabs">{["Overview", "Plans & packages", "Product rules", "Subscriptions", "Fresh365 orders", "Delivery", "Inventory", "Reports", "Settings"].map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
      {tab === "Overview" && <><div className="tenant-overview-grid"><article><small>Published plans</small><b>{plans.filter((plan) => plan.lifecycle === "PUBLISHED" && plan.active).length}</b><span>Active Fresh365 versions</span></article><article><small>Subscriptions</small><b>{subscriptionCount}</b><span>Current report scope</span></article><article><small>Deliveries</small><b>{deliveryCount}</b><span>Fresh365 delivery records</span></article><article><small>Franchise</small><b>{selectedTenant.name}</b><span>{selectedTenant.location?.city || "Location not set"}</span></article></div><div className="tenant-section-grid"><section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Implementation status</h2><small>Live controls are connected to the Fresh365 backend.</small></span></div><div className="tenant-list"><div className="tenant-row tenant-row-static"><span className="tenant-avatar">✓</span><span className="tenant-row-main"><b>Plans, subscriptions and product rules</b><small>Create drafts, publish versions and review customer entitlements.</small></span><span className="tenant-pill tenant-active">AVAILABLE</span></div><div className="tenant-row tenant-row-static"><span className="tenant-avatar">✓</span><span className="tenant-row-main"><b>Procurement, packing and QR labels</b><small>Requirements, stock reservation, packing and package labels are available from Inventory and Delivery.</small></span><span className="tenant-pill tenant-active">AVAILABLE</span></div></div></section></div></>}
      {tab === "Plans & packages" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Plans and packages</h2><small>Draft, edit, publish and version Fresh365 Gold and Platinum plans.</small></span><div className="tenant-row-actions"><button className="secondary" disabled={busy} onClick={() => void seed()}>Seed defaults</button><button className="primary" onClick={() => { setEditingPlan(null); setShowPlanForm((value) => !value); }}>+ New plan</button></div></div>{showPlanForm && <form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void savePlan(); }}><label>Code<input required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value.toUpperCase() })}/></label><label>Tier<select value={planForm.tier} onChange={(e) => setPlanForm({ ...planForm, tier: e.target.value })}><option>GOLD</option><option>PLATINUM</option></select></label><label>Package<select value={planForm.package} onChange={(e) => setPlanForm({ ...planForm, package: e.target.value })}>{["DUO", "FAMILY", "PLUS", "GRAND"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Member limit<input required type="number" min="1" value={planForm.memberLimit} onChange={(e) => setPlanForm({ ...planForm, memberLimit: e.target.value })}/></label><label>Price (INR)<input required type="number" min="0" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}/></label><label>Validity (days)<input required type="number" min="1" value={planForm.validityDays} onChange={(e) => setPlanForm({ ...planForm, validityDays: e.target.value })}/></label><button className="primary tenant-field-wide" disabled={busy}>{editingPlan ? "Save draft changes" : "Create draft"}</button></form>}<div className="tenant-list">{plans.map((plan) => { const lifecycle = String(plan.lifecycle || "DRAFT").toUpperCase(); const tier = String(plan.tier || "GOLD").toUpperCase(); return <div className="tenant-row tenant-row-static" key={plan._id}><span className="tenant-avatar">{tier.slice(0, 1)}</span><span className="tenant-row-main"><b>{plan.code || "Fresh365 plan"} · {plan.package || "DUO"}</b><small>{tier} · v{plan.version || 1} · {money(plan.pricePaise)} · {plan.memberLimit || 1} members · {plan.validityDays || 28} days</small></span><span className={`tenant-pill tenant-${lifecycle.toLowerCase()}`}>{lifecycle}</span>{lifecycle === "DRAFT" && <><button className="secondary" disabled={busy} onClick={() => editPlan(plan)}>Edit</button><button className="secondary" disabled={busy} onClick={() => void publish(plan)}>Publish</button></>}</div>; })}{!plans.length && <p className="tenant-muted">No Fresh365 plans found. Use Seed defaults or create a draft.</p>}</div></section>}
      {tab === "Product rules" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Product entitlement rules</h2><small>Add multiple vegetables one by one. Each vegetable can be configured from 1g to 400g and changes are reflected in customer selection.</small></span><button className="secondary" type="button" onClick={addRule}>+ Add vegetable</button></div>{ruleForms.map((ruleForm, index) => <form className="tenant-form-grid" key={`rule-form-${index}`} onSubmit={(e) => { e.preventDefault(); void saveRules(); }}><label>Plan<select required value={ruleForm.planVersionId} onChange={(e) => updateRule(index, { planVersionId: e.target.value })}><option value="">Choose a plan</option>{plans.filter((plan) => plan.lifecycle === "PUBLISHED" || plan.lifecycle === "DRAFT").map((plan) => <option key={plan._id} value={plan._id}>{plan.code} · {plan.package}</option>)}</select></label><label>Product<select required value={ruleForm.productId} onChange={(e) => updateRule(index, { productId: e.target.value })}><option value="">Choose a vegetable</option>{freshProducts.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}</select></label><label>Quantity (grams)<input required type="number" min="1" max="400" step="1" value={ruleForm.quantityGrams} onChange={(e) => updateRule(index, { quantityGrams: e.target.value })}/><small>Maximum 400g per vegetable</small></label><label>Package<select value={ruleForm.package} onChange={(e) => updateRule(index, { package: e.target.value })}>{["DUO", "FAMILY", "PLUS", "GRAND"].map((value) => <option key={value}>{value}</option>)}</select></label><label>Tier<select value={ruleForm.tier} onChange={(e) => updateRule(index, { tier: e.target.value })}><option>GOLD</option><option>PLATINUM</option></select></label><label className="tenant-check"><input type="checkbox" checked={ruleForm.complimentary} onChange={(e) => updateRule(index, { complimentary: e.target.checked })}/> Complimentary</label>{ruleForms.length > 1 && <button className="secondary" type="button" onClick={() => removeRule(index)}>Remove vegetable</button>}{index === ruleForms.length - 1 && <button className="primary tenant-field-wide" type="submit" disabled={busy || !branchId && !deliveries.length}>Save {ruleForms.length} product rule{ruleForms.length === 1 ? "" : "s"}</button>}</form>)}<div className="tenant-list">{rules.map((rule) => <div className="tenant-row tenant-row-static" key={rule._id}><span className="tenant-avatar">P</span><span className="tenant-row-main"><b>{rule.tier} · {rule.package}</b><small>Product {typeof rule.productId === "object" ? rule.productId.name ?? rule.productId._id : rule.productId} · {rule.quantityGrams}g · Branch {rule.branchId}</small></span><span className={`tenant-pill tenant-${rule.active ? "active" : "inactive"}`}>{rule.complimentary ? "FREE" : "PAID"}</span></div>)}{!rules.length && <p className="tenant-muted">No product rules configured for this franchise.</p>}</div></section>}
      {tab === "Subscriptions" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Customer subscriptions</h2><small>{subscriptions.length} subscriptions in this franchise. Customer phone numbers are shown for operations.</small></span></div><div className="tenant-list">{subscriptions.map((subscription) => <div className="tenant-row tenant-row-static" key={subscription._id}><span className="tenant-avatar">{subscription.planSnapshot?.tier?.[0] ?? "S"}</span><span className="tenant-row-main"><b>{subscription.planSnapshot?.code ?? "Fresh365 subscription"}</b><small>{subscription.customer?.name || "Customer"} · {subscription.customer?.phone || "Phone not available"} · {subscription.customer?.email || "No email"}</small><small>{subscription.planSnapshot?.package ?? "Package"} · {money(subscription.planSnapshot?.pricePaise ?? 0)} · Branch {subscription.branchId}</small></span><span className={`tenant-pill tenant-${subscription.status.toLowerCase()}`}>{subscription.status}</span></div>)}{!subscriptions.length && <p className="tenant-muted">No Fresh365 subscriptions found for this franchise.</p>}</div></section>}
      {tab === "Fresh365 orders" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Fresh365 orders</h2><small>Fresh365 delivery orders only — separated from Food, Grocery and other platform orders.</small></span><span className="tenant-pill tenant-active">{freshOrders.length} loaded</span></div><div className="tenant-list">{freshOrders.map((order) => <div className="tenant-row tenant-row-static" key={order._id}><span className="tenant-avatar">O</span><span className="tenant-row-main"><b>{order.deliveryDate.slice(0, 10)} · {order.customer?.name || "Customer"}</b><small>{order.customer?.phone || "Phone not available"} · {order.subscription?.planSnapshot?.code || "Fresh365 subscription"} · Branch {order.branchId}</small><small>Order {order._id} · Stock {order.stockReservationState || "NONE"}{order.partnerId ? ` · Partner ${order.partnerId}` : ""}</small></span><span className={`tenant-pill tenant-${order.status.toLowerCase()}`}>{order.status}</span></div>)}{!freshOrders.length && <p className="tenant-muted">No Fresh365 orders found for this franchise.</p>}</div></section>}
      {tab === "Delivery" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Delivery calendar and fulfillment</h2><small>{deliveries.length} deliveries and {slots.length} configured slots in this scope. Use the actions to reserve stock, create labels and advance fulfillment.</small></span></div><div className="tenant-list">{deliveries.map((delivery) => <div className="tenant-row tenant-row-static" key={delivery._id}><span className="tenant-avatar">D</span><span className="tenant-row-main"><b>{delivery.deliveryDate.slice(0, 10)}</b><small>Subscription {delivery.subscriptionId} · Branch {delivery.branchId} · Stock {delivery.stockReservationState ?? "NONE"}</small></span><span className={`tenant-pill tenant-${delivery.status.toLowerCase()}`}>{delivery.status}</span><span className="tenant-row-actions">{delivery.stockReservationState !== "ALLOCATED" && <button className="secondary" disabled={busy} onClick={() => void deliveryAction(delivery._id, "reserve-stock", {}, "Stock reserved.")}>Reserve stock</button>}{delivery.stockReservationState === "ALLOCATED" && <button className="secondary" disabled={busy} onClick={() => void deliveryAction(delivery._id, "fulfillment", {}, "Fulfillment created.")}>Create fulfillment</button>}<button className="secondary" disabled={busy} onClick={() => void deliveryAction(delivery._id, "qr-label", {}, "Package QR label issued.")}>Issue QR</button></span></div>)}{!deliveries.length && <p className="tenant-muted">No Fresh365 deliveries found.</p>}</div></section>}
      {tab === "Inventory" && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>Procurement and inventory demand</h2><small>Aggregated requirements for upcoming Fresh365 deliveries, plus customer selections.</small></span></div><div className="tenant-list">{requirements.map((item, index) => <div className="tenant-row tenant-row-static" key={`${item.productId ?? item.name}-${index}`}><span className="tenant-avatar">P</span><span className="tenant-row-main"><b>{item.name || item.productId || "Product"}</b><small>{item.requiredGrams}g required · {item.deliveries} deliveries</small></span><span className="tenant-pill tenant-active">PROCURE</span></div>)}{!requirements.length && <p className="tenant-muted">No upcoming procurement requirements.</p>}{selections.map((selection) => <div className="tenant-row tenant-row-static" key={selection._id}><span className="tenant-avatar">S</span><span className="tenant-row-main"><b>{selection.deliveryDate.slice(0, 10)}</b><small>Customer {selection.customerId} · {selection.mainVegetableGrams ?? 0}g · {selection.varietyCount ?? 0} varieties</small></span><span className={`tenant-pill tenant-${selection.status.toLowerCase()}`}>{selection.status}</span></div>)}</div></section>}
      {!["Overview", "Plans & packages", "Product rules", "Subscriptions", "Fresh365 orders", "Delivery", "Inventory"].includes(tab) && <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>{tab}</h2><small>This screen will be enabled when its backend contract is available.</small></span></div><p className="tenant-muted">No mock data is shown. The audit identified this workflow as pending backend support.</p></section>}
    </>}
  </section>;
}
