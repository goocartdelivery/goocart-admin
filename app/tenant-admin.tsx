"use client";

import { useCallback, useEffect, useState } from "react";
import { BranchManagement, type ManagedBranch } from "../features/branches/branch-management";
import { Fresh365Console } from "./fresh365";

type Plan = { _id: string; code: string; name: string; active: boolean; services: string[]; features: string[]; maxBranches: number | null; maxVendors: number | null; billingInterval: string; price: number; currency: string };
type Tenant = { tenantId: string; name: string; status: string; plan: string; planId?: string; subscriptionStatus?: string; subscriptionStartsAt?: string | null; subscriptionEndsAt?: string | null; services: string[]; location?: { city?: string; state?: string; country?: string; timezone?: string }; config?: Record<string, unknown>; configVersion?: number; createdAt?: string };
type Branch = ManagedBranch;
type TenantAdmin = { id: string; name: string; email: string; role: string; status: string; branchId?: string | null; assignedBranchIds?: string[]; createdAt?: string };
type History = { version: number; scope: string; scopeId?: string | null; config: Record<string, unknown>; changedAt: string; actorId?: string };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string }; message?: string | null };

const SERVICES = ["GROCERY", "VEGETABLES", "MART", "FOOD", "BIKE_TAXI", "PARCEL"];
const SERVICE_NAMES: Record<string, string> = { GROCERY: "Grocery", VEGETABLES: "Vegetables", MART: "Mart", FOOD: "Food", BIKE_TAXI: "Bike Taxi", PARCEL: "Parcel" };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/tenants${path}`, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const payload = await response.json() as Envelope<T>;
  if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "The request could not be completed.");
  return payload.data;
}

async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/admin${path}`, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const payload = await response.json() as Envelope<T>;
  if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "The request could not be completed.");
  return payload.data;
}

function useTenantData() {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [tenantRows, planRows] = await Promise.all([api<{ tenants: Tenant[] }>("/"), api<{ plans: Plan[] }>("/plans")]);
      setTenants(tenantRows.tenants); setPlans(planRows.plans);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load franchise data."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void reload(), 0); return () => window.clearTimeout(timer); }, [reload]);
  return { tenants, plans, loading, error, reload };
}

function Card({ title, description, children, action }: { title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>{title}</h2>{description && <small>{description}</small>}</span>{action}</div>{children}</section>;
}
function Notice({ error, success }: { error?: string; success?: string }) { return <>{error && <p className="auth-error tenant-notice">{error}</p>}{success && <p className="tenant-success">{success}</p>}</>; }
function ServicePicker({ value, onChange, allowed }: { value: string[]; onChange: (next: string[]) => void; allowed?: string[] }) {
  const choices = allowed ?? SERVICES;
  return <div className="tenant-services">{choices.map((service) => <label key={service} className="tenant-check"><input type="checkbox" checked={value.includes(service)} onChange={(e) => onChange(e.target.checked ? [...value, service] : value.filter((x) => x !== service))} /><span>{SERVICE_NAMES[service] ?? service}</span></label>)}</div>;
}

export function FranchiseConsole({ mode, role }: { mode: string; role: string }) {
  const { tenants, plans, loading, error, reload } = useTenantData();
  const [selectedId, setSelectedId] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("tenantId") ?? "");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [admins, setAdmins] = useState<TenantAdmin[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [globalVersion, setGlobalVersion] = useState(0);
  const [globalConfig, setGlobalConfig] = useState("{}");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const isSuper = role === "SUPER_ADMIN";
  const activeId = tenants.some((tenant) => tenant.tenantId === selectedId) ? selectedId : tenants[0]?.tenantId || "";
  const selected = tenants.find((x) => x.tenantId === activeId) ?? null;
  const selectTenant = useCallback((tenantId: string, replace = false) => {
    setSelectedId(tenantId);
    setBranches([]); setAdmins([]); setHistory([]); setErrorMessage("");
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (tenantId) url.searchParams.set("tenantId", tenantId); else url.searchParams.delete("tenantId");
    window.history[replace ? "replaceState" : "pushState"](window.history.state, "", url);
  }, []);
  useEffect(() => {
    const syncTenantFromUrl = () => {
      const tenantId = new URLSearchParams(window.location.search).get("tenantId") ?? "";
      setSelectedId(tenantId); setBranches([]); setAdmins([]); setHistory([]); setErrorMessage("");
    };
    window.addEventListener("popstate", syncTenantFromUrl);
    return () => window.removeEventListener("popstate", syncTenantFromUrl);
  }, []);
  useEffect(() => {
    if (loading || tenants.length === 0) return;
    const requestedId = new URLSearchParams(window.location.search).get("tenantId") ?? "";
    const fallbackId = tenants.some((tenant) => tenant.tenantId === selectedId) ? selectedId : tenants[0].tenantId;
    if (requestedId !== fallbackId) {
      const url = new URL(window.location.href);
      url.searchParams.set("tenantId", fallbackId);
      window.history.replaceState(window.history.state, "", url);
    }
  }, [loading, tenants, selectedId]);

  const loadDetail = useCallback(async (tenantId: string) => {
    if (!tenantId) return;
    setErrorMessage("");
    try {
      const [detail, adminRows, configHistory] = await Promise.all([
        api<{ tenant: Tenant; branches: Branch[] }>(`/${encodeURIComponent(tenantId)}`),
        role === "BRANCH_ADMIN" ? Promise.resolve({ admins: [] as TenantAdmin[] }) : api<{ admins: TenantAdmin[] }>(`/${encodeURIComponent(tenantId)}/admins`),
        role === "BRANCH_ADMIN" ? Promise.resolve({ history: [] as History[] }) : api<{ history: History[] }>(`/${encodeURIComponent(tenantId)}/config/history`),
      ]);
      setBranches(detail.branches); setAdmins(adminRows.admins); setHistory(configHistory.history);
    } catch (e) { setErrorMessage(e instanceof Error ? e.message : "Could not load franchise details."); }
  }, [role]);
  useEffect(() => { if (!activeId || !["Franchises", "Franchise Applications", "Franchise Branches", "Tenant Settings"].includes(mode)) return; const timer = window.setTimeout(() => void loadDetail(activeId), 0); return () => window.clearTimeout(timer); }, [activeId, loadDetail, mode]);
  useEffect(() => {
    if (mode !== "Platform Configuration" || !isSuper) return;
    void api<{ version: number; config: Record<string, unknown> }>("/global-config").then((result) => { setGlobalVersion(result.version); setGlobalConfig(JSON.stringify(result.config, null, 2)); }).catch((e) => setErrorMessage(e instanceof Error ? e.message : "Could not load platform configuration."));
  }, [mode, isSuper]);

  const act = async (task: () => Promise<unknown>, message: string, refresh = true) => {
    setBusy(true); setErrorMessage(""); setSuccess("");
    try { await task(); setSuccess(message); if (refresh) { await reload(); if (activeId) await loadDetail(activeId); } }
    catch (e) { setErrorMessage(e instanceof Error ? e.message : "The action could not be completed."); }
    finally { setBusy(false); }
  };

  if (mode === "Fresh365") return <Fresh365Console role={role} />;
  if (mode === "Subscription Plans") return <PlansScreen plans={plans} isSuper={isSuper} busy={busy} error={error || errorMessage} success={success} act={act} />;
  if (mode === "Platform Configuration") return <GlobalConfigScreen version={globalVersion} value={globalConfig} setValue={setGlobalConfig} error={errorMessage} success={success} busy={busy} onSave={() => act(async () => { const config = JSON.parse(globalConfig); const updated = await api<{ version: number; config: Record<string, unknown> }>("/global-config", { method: "PATCH", body: JSON.stringify({ version: globalVersion, config }) }); setGlobalVersion(updated.version); setGlobalConfig(JSON.stringify(updated.config, null, 2)); }, "Platform configuration saved and synchronized.", false)} />;

  const filtered = tenants.filter((tenant) => (mode !== "Franchise Applications" || tenant.status === "PENDING") && `${tenant.name} ${tenant.tenantId} ${tenant.status} ${tenant.location?.city ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  if (mode === "Franchises" || mode === "Franchise Applications") return <div className="workspace-page tenant-console">
    <div className="tenant-intro"><div><small>FRANCHISE NETWORK</small><h2>{mode === "Franchise Applications" ? "Franchise applications" : "Franchise management"}</h2><p>Create franchises, assign plans and track rollout readiness from one place.</p></div>{isSuper && <button className="primary" onClick={() => setShowCreate(!showCreate)}>{showCreate ? "Close setup" : "＋ New franchise"}</button>}</div>
    <Notice error={error || errorMessage} success={success} />
    {showCreate && isSuper && <CreateFranchise plans={plans} busy={busy} onSubmit={(body) => act(async () => { const result = await adminApi<{ franchise: Tenant }>("/franchises/quick-setup", { method: "POST", body: JSON.stringify(body) }); selectTenant(result.franchise.tenantId); setShowCreate(false); }, "Franchise, first branch and Franchise Admin created.")} />}
    <Card title="Franchise directory" description={`${tenants.length} franchises · search, review status and continue onboarding`} action={<input className="tenant-search" placeholder="Search name, ID or city" value={query} onChange={(e) => setQuery(e.target.value)} />}>
      {loading ? <p className="tenant-muted">Loading franchise data…</p> : filtered.length === 0 ? <p className="tenant-muted">No franchises match this search.</p> : <div className="tenant-list">{filtered.map((tenant) => {
        const branchCount = selected?.tenantId === tenant.tenantId ? branches.length : null;
        const adminCount = selected?.tenantId === tenant.tenantId ? admins.length : null;
        return <button key={tenant.tenantId} className={`tenant-row ${selected?.tenantId === tenant.tenantId ? "selected" : ""}`} onClick={() => selectTenant(tenant.tenantId)}>
          <span className="tenant-avatar">{tenant.name.slice(0, 1).toUpperCase()}</span><span className="tenant-row-main"><b>{tenant.name}</b><small>{tenant.tenantId} · {tenant.location?.city || "Location not set"} · {tenant.plan || "Unassigned plan"}</small></span>
          <span className={`tenant-pill tenant-${tenant.status.toLowerCase()}`}>{tenant.status}</span><span className="tenant-row-meta">{branchCount === null ? "Branches" : `${branchCount} branches`}<small>{adminCount === null ? "Administrators" : `${adminCount} admins`}</small></span><span className="tenant-arrow">›</span>
        </button>;
      })}</div>}
    </Card>
    {selected && <TenantDetails tenant={selected} plans={plans} branches={branches} admins={admins} history={history} isSuper={isSuper} busy={busy} onChangeTenant={async (patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Franchise details updated.")} onCreateBranch={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches`, { method: "POST", body: JSON.stringify(body) }), "Branch created.")} onUpdateBranch={async (branch, patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches/${encodeURIComponent(branch._id)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Branch updated.")} onCreateAdmin={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/admins`, { method: "POST", body: JSON.stringify(body) }), "Administrator provisioned. Share the temporary password securely.")} onSaveConfig={async (config) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/config`, { method: "PATCH", body: JSON.stringify({ config }) }), "Franchise configuration saved and synchronized.")} onRollback={async (item) => { if (!confirm(`Restore ${item.scope.toLowerCase()} configuration from version ${item.version}? This creates a new version.`)) return; await act(() => api(`/${encodeURIComponent(selected.tenantId)}/config/rollback`, { method: "POST", body: JSON.stringify({ version: item.version, scope: item.scope, ...(item.scopeId ? { scopeId: item.scopeId } : {}) }) }), "Configuration restored from history."); }} />}
  </div>;
  if (mode === "Franchise Branches") return <div className="workspace-page tenant-console"><div className="tenant-intro"><div><small>BRANCH NETWORK</small><h2>Franchise branches</h2><p>Branch access and status are enforced by the backend for each account.</p></div></div><Notice error={errorMessage || error} success={success}/>{tenants.length > 1 && <label className="tenant-select-label">Franchise<select value={selected?.tenantId ?? ""} onChange={(e) => selectTenant(e.target.value)}>{tenants.map((t) => <option key={t.tenantId} value={t.tenantId}>{t.name} · {t.tenantId}</option>)}</select></label>}{selected && <TenantDetails key={`${selected.tenantId}-${selected.configVersion}`} tenant={selected} plans={plans} branches={branches} admins={admins} history={history} isSuper={isSuper} busy={busy} readOnly={role === "BRANCH_ADMIN"} branchesOnly onChangeTenant={async (patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Franchise details updated.")} onCreateBranch={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches`, { method: "POST", body: JSON.stringify(body) }), "Branch created.")} onUpdateBranch={async (branch, patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches/${encodeURIComponent(branch._id)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Branch updated.")} onCreateAdmin={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/admins`, { method: "POST", body: JSON.stringify(body) }), "Administrator provisioned.")} onSaveConfig={async (config) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/config`, { method: "PATCH", body: JSON.stringify({ config }) }), "Configuration saved.")} onRollback={async () => undefined}/>}</div>;
  return <div className="workspace-page tenant-console"><div className="tenant-intro"><div><small>FRANCHISE CONFIGURATION</small><h2>Tenant settings</h2><p>Inherited settings resolve from platform to franchise, city, branch and vendor.</p></div></div><Notice error={errorMessage || error} success={success}/>{tenants.length > 1 && <label className="tenant-select-label">Franchise<select value={selected?.tenantId ?? ""} onChange={(e) => selectTenant(e.target.value)}>{tenants.map((t) => <option key={t.tenantId} value={t.tenantId}>{t.name} · {t.tenantId}</option>)}</select></label>}{selected && <TenantDetails key={`${selected.tenantId}-${selected.configVersion}`} tenant={selected} plans={plans} branches={branches} admins={admins} history={history} isSuper={isSuper} busy={busy} readOnly={role === "BRANCH_ADMIN"} settingsOnly onChangeTenant={async (patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Franchise details updated.")} onCreateBranch={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches`, { method: "POST", body: JSON.stringify(body) }), "Branch created.")} onUpdateBranch={async (branch, patch) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/branches/${encodeURIComponent(branch._id)}`, { method: "PATCH", body: JSON.stringify(patch) }), "Branch updated.")} onCreateAdmin={async (body) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/admins`, { method: "POST", body: JSON.stringify(body) }), "Administrator provisioned.")} onSaveConfig={async (config) => act(() => api(`/${encodeURIComponent(selected.tenantId)}/config`, { method: "PATCH", body: JSON.stringify({ config }) }), "Franchise configuration saved and synchronized.")} onRollback={async (item) => { if (role === "BRANCH_ADMIN" || !confirm(`Restore configuration from version ${item.version}?`)) return; await act(() => api(`/${encodeURIComponent(selected.tenantId)}/config/rollback`, { method: "POST", body: JSON.stringify({ version: item.version, scope: item.scope, ...(item.scopeId ? { scopeId: item.scopeId } : {}) }) }), "Configuration restored from history."); }}/>}</div>;
}

function CreateFranchise({ plans, busy, onSubmit }: { plans: Plan[]; busy: boolean; onSubmit: (body: Record<string, unknown>) => Promise<void> }) {
  const activePlans = plans.filter((plan) => plan.active);
  const [name, setName] = useState(""); const [tenantId, setTenantId] = useState(""); const [planId, setPlanId] = useState(""); const [services, setServices] = useState<string[]>([]); const [city, setCity] = useState(""); const [state, setState] = useState("");
  const [branchName, setBranchName] = useState(""); const [address, setAddress] = useState(""); const [latitude, setLatitude] = useState(""); const [longitude, setLongitude] = useState(""); const [radiusKm, setRadiusKm] = useState("10");
  const [adminName, setAdminName] = useState(""); const [adminEmail, setAdminEmail] = useState(""); const [temporaryPassword, setTemporaryPassword] = useState("");
  const chosenPlan = activePlans.find((plan) => plan._id === planId);
  return <Card title="Quick setup · Franchise, branch and admin" description="Create the complete first setup in one step. You can add more branches and administrators later."><form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void onSubmit({ franchise: { tenantId, name, city, state, planId, services }, branch: { name: branchName, city, address, latitude: Number(latitude), longitude: Number(longitude), radiusKm: Number(radiusKm) }, admin: { name: adminName, email: adminEmail, temporaryPassword } }); }}>
    <label>Franchise name<input required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); if (!tenantId || tenantId === slug(name)) setTenantId(slug(e.target.value)); }}/></label>
    <label>Unique tenant ID<input required pattern="[a-z0-9][a-z0-9-]{1,48}[a-z0-9]" title="Use 3–50 lowercase letters, numbers or hyphens." value={tenantId} onChange={(e) => setTenantId(e.target.value.toLowerCase())}/></label>
    <label>Subscription plan<select required value={planId} onChange={(e) => { setPlanId(e.target.value); setServices(activePlans.find((p) => p._id === e.target.value)?.services ?? []); }}><option value="">Choose a plan</option>{activePlans.map((plan) => <option key={plan._id} value={plan._id}>{plan.name} · ₹{plan.price}/{plan.billingInterval.toLowerCase()}</option>)}</select></label>
    <label>City<input required maxLength={100} value={city} onChange={(e) => setCity(e.target.value)}/></label><label>State<input value={state} onChange={(e) => setState(e.target.value)}/></label>
    <div className="tenant-field-wide"><b>Enabled services</b><ServicePicker value={services} allowed={chosenPlan?.services ?? []} onChange={setServices}/></div>
    <h3 className="tenant-field-wide">First branch</h3>
    <label>Branch name<input required value={branchName} onChange={(e) => setBranchName(e.target.value)}/></label><label>Address<input required value={address} onChange={(e) => setAddress(e.target.value)}/></label>
    <label>Latitude<input required type="number" step="any" min="-90" max="90" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="17.1234"/></label><label>Longitude<input required type="number" step="any" min="-180" max="180" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="81.2345"/></label><label>Coverage radius (km)<input required type="number" min="0.1" max="500" step="0.1" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)}/></label>
    <h3 className="tenant-field-wide">Franchise Admin login</h3>
    <label>Admin name<input required value={adminName} onChange={(e) => setAdminName(e.target.value)}/></label><label>Admin email<input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)}/></label><label>Temporary password<input required minLength={12} type="password" value={temporaryPassword} onChange={(e) => setTemporaryPassword(e.target.value)}/></label>
    <p className="tenant-help tenant-field-wide">The admin must change this temporary password at first login. Save the credentials securely.</p>
    <button className="primary tenant-field-wide" disabled={busy || !activePlans.length || !planId || !services.length}>{busy ? "Creating setup…" : "Create franchise setup"}</button>
    {!activePlans.length && <p className="auth-error tenant-field-wide">Create an active subscription plan before onboarding a franchise.</p>}
  </form></Card>;
}
function slug(value: string) { return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50); }

function TenantDetails({ tenant, plans, branches, admins, history, isSuper, busy, branchesOnly = false, settingsOnly = false, readOnly = false, onChangeTenant, onCreateBranch, onUpdateBranch, onCreateAdmin, onSaveConfig, onRollback }: {
  tenant: Tenant; plans: Plan[]; branches: Branch[]; admins: TenantAdmin[]; history: History[]; isSuper: boolean; busy: boolean; branchesOnly?: boolean; settingsOnly?: boolean; readOnly?: boolean;
  onChangeTenant: (patch: Record<string, unknown>) => Promise<void>; onCreateBranch: (body: Record<string, unknown>) => Promise<void>; onUpdateBranch: (branch: Branch, patch: Record<string, unknown>) => Promise<void>; onCreateAdmin: (body: Record<string, unknown>) => Promise<void>; onSaveConfig: (config: Record<string, unknown>) => Promise<void>; onRollback: (item: History) => Promise<void>;
}) {
  const [tab, setTab] = useState(branchesOnly ? "Branches" : settingsOnly ? "Settings" : "Overview");
  const [adminName, setAdminName] = useState(""); const [adminEmail, setAdminEmail] = useState(""); const [adminPassword, setAdminPassword] = useState(""); const [adminRole, setAdminRole] = useState("FRANCHISE_ADMIN"); const [branchIds, setBranchIds] = useState<string[]>([]);
  const [configText, setConfigText] = useState(JSON.stringify(tenant.config ?? {}, null, 2)); const [configError, setConfigError] = useState("");
  const [editName, setEditName] = useState(tenant.name); const [editPlan, setEditPlan] = useState(tenant.planId ?? ""); const [editServices, setEditServices] = useState(tenant.services ?? []); const [city, setCity] = useState(tenant.location?.city ?? ""); const [state, setState] = useState(tenant.location?.state ?? "");
  const tabs = branchesOnly ? ["Branches"] : settingsOnly ? (readOnly ? ["Settings"] : ["Settings", "History"]) : ["Overview", "Branches", "Administrators", "Settings", "History"];
  const plan = plans.find((item) => item._id === (tenant.planId ?? ""));
  const progress = [true, branches.length > 0, admins.length > 0, Boolean(tenant.configVersion), Boolean(tenant.services?.length)].filter(Boolean).length;
  const saveConfig = async () => { setConfigError(""); try { const value: unknown = JSON.parse(configText); if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("Configuration must be a JSON object."); await onSaveConfig(value as Record<string, unknown>); } catch (e) { setConfigError(e instanceof Error ? e.message : "Invalid configuration JSON."); } };
  return <div className="tenant-detail">
    {!branchesOnly && !settingsOnly && <>
      <div className="tenant-detail-heading"><div><span className={`tenant-pill tenant-${tenant.status.toLowerCase()}`}>{tenant.status}</span><h2>{tenant.name}</h2><p>{tenant.tenantId} · {tenant.location?.city || "Location pending"} · {plan?.name ?? tenant.plan ?? "Plan pending"}</p></div>{isSuper && <label className="tenant-inline-status">Franchise status<select value={tenant.status} onChange={(e) => { const next = e.target.value; if (next === "ACTIVE" && (!branches.length || !admins.length)) { alert("Add at least one branch and provision an administrator before activating this franchise."); return; } void onChangeTenant({ status: next }); }}>{["PENDING", "ACTIVE", "SUSPENDED", "INACTIVE", "ARCHIVED"].map((x) => <option key={x}>{x}</option>)}</select></label>}</div>
      <div className="tenant-progress"><b>Onboarding progress</b><span>{progress}/5 setup items</span><div><i style={{ width: `${progress * 20}%` }}/></div><small>Franchise created · services configured · franchise settings version {tenant.configVersion ?? 1} · {branches.length} branches · {admins.length} administrators</small></div>
      <nav className="tenant-tabs">{tabs.map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
    </>}
    {tab === "Overview" && <><div className="tenant-overview-grid"><article><small>Subscription</small><b>{plan?.name ?? tenant.plan}</b><span>{tenant.subscriptionStatus ?? "TRIAL"} · {plan ? `₹${plan.price} ${plan.billingInterval.toLowerCase()}` : "Plan not linked"}</span></article><article><small>Services</small><b>{tenant.services?.length ?? 0} enabled</b><span>{(tenant.services ?? []).map((x) => SERVICE_NAMES[x] ?? x).join(" · ") || "None"}</span></article><article><small>Network</small><b>{branches.length} branches</b><span>{admins.length} franchise and branch administrators</span></article><article><small>Configuration</small><b>Version {tenant.configVersion ?? 1}</b><span>Changes synchronize through the backend configuration service.</span></article></div>{isSuper && <Card title="Continue onboarding" description={`Next, create the Franchise Admin for ${tenant.name}. You can add branches after assigning the franchise administrator.`}><div className="tenant-row-actions"><button className="primary" onClick={() => setTab("Administrators")}>{admins.length ? "Manage administrators" : "1 · Create franchise admin"}</button><button className="secondary" onClick={() => setTab("Branches")}>{branches.length ? "Manage branches" : "2 · Add a branch"}</button></div></Card>}</>}
    {tab === "Branches" && <BranchManagement branches={branches} tenant={tenant} busy={busy} readOnly={readOnly} onCreateBranch={onCreateBranch} onUpdateBranch={onUpdateBranch} />}
    {tab === "Administrators" && <div className="tenant-section-grid"><Card title="Franchise administrators" description="Temporary passwords must be shared out of band and changed at first sign-in."><div className="tenant-list">{admins.map((admin) => <div className="tenant-row tenant-row-static" key={admin.id}><span className="tenant-avatar">{admin.name.slice(0, 1)}</span><span className="tenant-row-main"><b>{admin.name}</b><small>{admin.email} · {admin.role.replaceAll("_", " ")}</small></span><span className={`tenant-pill tenant-${admin.status.toLowerCase()}`}>{admin.status}</span></div>)}{!admins.length && <p className="tenant-muted">No franchise administrators yet.</p>}</div></Card>
      {isSuper && <Card title="Provision administrator" description="The backend creates tenant-scoped access and requires a password change at first sign-in."><form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void onCreateAdmin({ name: adminName, email: adminEmail, role: adminRole, temporaryPassword: adminPassword, ...(adminRole === "BRANCH_ADMIN" ? { branchIds } : {}) }); setAdminName(""); setAdminEmail(""); setAdminPassword(""); }}><label>Full name<input required value={adminName} onChange={(e) => setAdminName(e.target.value)}/></label><label>Email<input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)}/></label><label>Role<select value={adminRole} onChange={(e) => setAdminRole(e.target.value)}><option value="FRANCHISE_ADMIN">Franchise Admin</option><option value="BRANCH_ADMIN">Branch Admin</option></select></label><label>Temporary password<input required minLength={12} type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)}/></label>{adminRole === "BRANCH_ADMIN" && <div className="tenant-field-wide"><b>Assigned branches</b><div className="tenant-services">{branches.map((branch) => <label key={branch._id} className="tenant-check"><input type="checkbox" checked={branchIds.includes(branch._id)} onChange={(e) => setBranchIds(e.target.checked ? [...branchIds, branch._id] : branchIds.filter((id) => id !== branch._id))}/><span>{branch.name}</span></label>)}</div></div>}<button className="primary tenant-field-wide" disabled={busy || (adminRole === "BRANCH_ADMIN" && !branchIds.length)}>Create administrator</button></form></Card>}</div>}
    {tab === "Settings" && <div className="tenant-section-grid">{!readOnly && <Card title="Franchise details" description="Plans constrain which services are available to this franchise."><form className="tenant-form-grid" onSubmit={(e) => { e.preventDefault(); void onChangeTenant({ name: editName, ...(isSuper && editPlan ? { planId: editPlan } : {}), services: editServices, location: { city, state, country: "India", timezone: "Asia/Kolkata" } }); }}><label>Franchise name<input required maxLength={120} value={editName} onChange={(e) => setEditName(e.target.value)}/></label><label>Plan<select disabled={!isSuper} value={editPlan} onChange={(e) => { setEditPlan(e.target.value); setEditServices(plans.find((p) => p._id === e.target.value)?.services ?? []); }}>{plans.map((item) => <option key={item._id} value={item._id} disabled={!item.active}>{item.name} · {item.code}</option>)}</select></label><label>City<input value={city} onChange={(e) => setCity(e.target.value)}/></label><label>State<input value={state} onChange={(e) => setState(e.target.value)}/></label><div className="tenant-field-wide"><b>Enabled services</b><ServicePicker value={editServices} allowed={plans.find((p) => p._id === editPlan)?.services ?? SERVICES} onChange={setEditServices}/></div><button className="primary tenant-field-wide" disabled={busy}>Save franchise details</button></form></Card>}
      <Card title={readOnly ? "Resolved configuration" : "Configuration overrides"} description={`Version ${tenant.configVersion ?? 1} · Global → franchise → city → branch → vendor`}><p className="tenant-help">{readOnly ? "This account has read-only access to franchise settings." : "Save only the values you want this franchise to override. The backend merges these with higher-level defaults and publishes a new configuration version."}</p><textarea className="tenant-json" spellCheck={false} readOnly={readOnly} value={configText} onChange={(e) => setConfigText(e.target.value)}/><Notice error={configError}/>{!readOnly && <button className="primary" disabled={busy} onClick={() => void saveConfig()}>Save configuration</button>}</Card></div>}
    {tab === "History" && <Card title="Configuration history" description="Restore a previous snapshot; restoration creates a new version."><div className="tenant-list">{history.map((item, index) => <div className="tenant-row tenant-row-static" key={`${item.scope}-${item.version}-${index}`}><span className="tenant-avatar">v{item.version}</span><span className="tenant-row-main"><b>{item.scope}{item.scopeId ? ` · ${item.scopeId}` : ""}</b><small>Version {item.version} · {new Date(item.changedAt).toLocaleString()}</small></span>{item.scope !== "GLOBAL" && !readOnly && <button className="secondary" disabled={busy} onClick={() => void onRollback(item)}>Restore</button>}</div>)}{!history.length && <p className="tenant-muted">No saved configuration versions yet.</p>}</div></Card>}
  </div>;
}

function PlansScreen({ plans, isSuper, busy, error, success, act }: { plans: Plan[]; isSuper: boolean; busy: boolean; error: string; success: string; act: (task: () => Promise<unknown>, message: string, refresh?: boolean) => Promise<void> }) {
  const [editing, setEditing] = useState<Plan | null>(null); const [form, setForm] = useState({ code: "", name: "", price: "0", billingInterval: "MONTHLY", maxBranches: "", maxVendors: "", services: ["FOOD"], features: "" });
  const save = async (e: React.FormEvent) => { e.preventDefault(); await act(async () => { const payload = { name: form.name, price: Number(form.price), ...(editing ? {} : { billingInterval: form.billingInterval }), maxBranches: form.maxBranches ? Number(form.maxBranches) : null, maxVendors: form.maxVendors ? Number(form.maxVendors) : null, services: form.services, features: form.features.split(",").map((x) => x.trim()).filter(Boolean) }; if (editing) await api(`/plans/${encodeURIComponent(editing._id)}`, { method: "PATCH", body: JSON.stringify({ ...payload, active: editing.active }) }); else await api("/plans", { method: "POST", body: JSON.stringify({ ...payload, code: form.code, currency: "INR" }) }); }, editing ? "Subscription plan updated." : "Subscription plan created."); setEditing(null); };
  return <div className="workspace-page tenant-console"><div className="tenant-intro"><div><small>SUBSCRIPTIONS</small><h2>Subscription plans</h2><p>Plans define allowed services, branch/vendor limits and recurring price.</p></div></div><Notice error={error} success={success}/>{isSuper && <Card title={editing ? `Edit ${editing.name}` : "Create a plan"}><form className="tenant-form-grid" onSubmit={(e) => void save(e)}>{!editing && <label>Plan code<input required pattern="[A-Za-z0-9_-]{2,40}" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}/></label>}<label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></label><label>Price (INR)<input required min="0" type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}/></label><label>Billing interval<select disabled={!!editing} value={form.billingInterval} onChange={(e) => setForm({ ...form, billingInterval: e.target.value })}>{["MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"].map((x) => <option key={x}>{x}</option>)}</select></label><label>Maximum branches<input min="1" type="number" placeholder="Unlimited" value={form.maxBranches} onChange={(e) => setForm({ ...form, maxBranches: e.target.value })}/></label><label>Maximum vendors<input min="1" type="number" placeholder="Unlimited" value={form.maxVendors} onChange={(e) => setForm({ ...form, maxVendors: e.target.value })}/></label><label className="tenant-field-wide">Features (comma separated)<input value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })}/></label><div className="tenant-field-wide"><b>Services included</b><ServicePicker value={form.services} onChange={(services) => setForm({ ...form, services })}/></div><button className="primary tenant-field-wide" disabled={busy}>{editing ? "Save plan" : "Create plan"}</button></form></Card>}
    <Card title="Available plans" description={`${plans.length} subscription plans`}><div className="tenant-list">{plans.map((plan) => <div className="tenant-row tenant-row-static" key={plan._id}><span className="tenant-avatar">{plan.name.slice(0, 1)}</span><span className="tenant-row-main"><b>{plan.name} <small>({plan.code})</small></b><small>₹{plan.price} / {plan.billingInterval.toLowerCase()} · {plan.services.map((x) => SERVICE_NAMES[x] ?? x).join(", ")} · {plan.maxBranches ?? "Unlimited"} branches</small></span><span className={`tenant-pill tenant-${plan.active ? "active" : "inactive"}`}>{plan.active ? "ACTIVE" : "INACTIVE"}</span>{isSuper && <div className="tenant-row-actions"><button className="secondary" onClick={() => { setEditing(plan); setForm({ code: plan.code, name: plan.name, price: String(plan.price), billingInterval: plan.billingInterval, maxBranches: String(plan.maxBranches ?? ""), maxVendors: String(plan.maxVendors ?? ""), services: plan.services, features: plan.features.join(", ") }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button className="secondary" disabled={busy} onClick={() => void act(() => api(`/plans/${encodeURIComponent(plan._id)}`, { method: "PATCH", body: JSON.stringify({ active: !plan.active }) }), `Plan ${plan.active ? "deactivated" : "activated"}.`)}>{plan.active ? "Deactivate" : "Activate"}</button></div>}</div>)}{!plans.length && <p className="tenant-muted">No plans are configured.</p>}</div></Card></div>;
}

function GlobalConfigScreen({ version, value, setValue, error, success, busy, onSave }: { version: number; value: string; setValue: (value: string) => void; error: string; success: string; busy: boolean; onSave: () => void }) {
  const [history, setHistory] = useState<History[]>([]); const [historyError, setHistoryError] = useState("");
  useEffect(() => { void api<{ history: History[] }>("/global-config/history").then((result) => setHistory(result.history)).catch((e) => setHistoryError(e instanceof Error ? e.message : "Could not load history.")); }, []);
  const save = () => { try { const parsed: unknown = JSON.parse(value); if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error("Configuration must be a JSON object."); onSave(); } catch (e) { setHistoryError(e instanceof Error ? e.message : "Invalid JSON."); } };
  return <div className="workspace-page tenant-console"><div className="tenant-intro"><div><small>PLATFORM DEFAULTS</small><h2>Global configuration</h2><p>Franchises inherit these defaults and may override selected values.</p></div><span className="tenant-pill tenant-active">VERSION {version}</span></div><Notice error={error || historyError} success={success}/><Card title="Platform defaults" description="Changes are versioned and published through the backend configuration service."><textarea className="tenant-json tenant-json-large" spellCheck={false} value={value} onChange={(e) => setValue(e.target.value)}/><button className="primary" disabled={busy} onClick={save}>Save platform defaults</button></Card><Card title="Global configuration history"><div className="tenant-list">{history.map((item) => <div className="tenant-row tenant-row-static" key={`${item.version}-${item.changedAt}`}><span className="tenant-avatar">v{item.version}</span><span className="tenant-row-main"><b>Version {item.version}</b><small>{new Date(item.changedAt).toLocaleString()}</small></span><button className="secondary" disabled={busy} onClick={() => { if (!confirm(`Restore platform configuration from version ${item.version}?`)) return; void api("/global-config/rollback", { method: "POST", body: JSON.stringify({ version: item.version }) }).then(() => window.location.reload()).catch((e) => setHistoryError(e instanceof Error ? e.message : "Could not restore configuration.")); }}>Restore</button></div>)}{!history.length && <p className="tenant-muted">No configuration history yet.</p>}</div></Card></div>;
}
