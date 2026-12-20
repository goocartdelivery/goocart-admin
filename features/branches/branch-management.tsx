"use client";

import { useState } from "react";

export type BranchPoint = { latitude: number; longitude: number };
export type BranchZonePolygon = { type: "Polygon"; coordinates: number[][][] };
export type BranchZone = { service: string; active?: boolean; priority?: number; radiusKm?: number; pincodes?: string[]; polygon?: BranchZonePolygon };
export type ManagedBranch = { _id: string; name: string; city: string; address?: string; status: string; location?: BranchPoint; config?: Record<string, unknown> };
export type BranchTenant = { tenantId: string; name: string; services?: string[]; location?: { city?: string } };
type ApiEnvelope<T> = { success: boolean; data?: T; error?: { message?: string } };

const DEFAULT_SERVICES = ["FOOD", "GROCERY", "VEGETABLES", "MART", "MEAT", "MEDICINE", "BIKE_TAXI", "PARCEL"];
const SERVICE_LABELS: Record<string, string> = { FOOD: "Food", GROCERY: "Grocery", VEGETABLES: "Vegetables", MART: "Mart", MEAT: "Meat", MEDICINE: "Medicine", BIKE_TAXI: "Bike Taxi", PARCEL: "Parcel" };
const number = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : undefined;
const polygonPoints = (polygon?: BranchZonePolygon) => (polygon?.coordinates?.[0] ?? []).slice(0, -1).map(([longitude, latitude]) => ({ longitude, latitude }));

function SectionCard({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="panel tenant-card"><div className="tenant-card-head"><span><h2>{title}</h2>{description && <small>{description}</small>}</span></div>{children}</section>;
}

function Feedback({ error, success }: { error?: string; success?: string }) {
  return <>{error && <p className="auth-error tenant-notice">{error}</p>}{success && <p className="tenant-success">{success}</p>}</>;
}

export function BranchManagement({ branches, tenant, busy, readOnly, onCreateBranch, onUpdateBranch }: {
  branches: ManagedBranch[]; tenant: BranchTenant; busy: boolean; readOnly: boolean;
  onCreateBranch: (body: Record<string, unknown>) => Promise<void>;
  onUpdateBranch: (branch: ManagedBranch, patch: Record<string, unknown>) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState("");
  return <div className="tenant-section-grid">
    <SectionCard title="Branches" description={`${branches.length} branches in ${tenant.name}`}>
      <div className="tenant-list">{branches.map((branch) => <div key={branch._id}>
        <div className="tenant-row tenant-row-static">
          <span className="tenant-avatar">{branch.name.slice(0, 1)}</span>
          <span className="tenant-row-main"><b>{branch.name}</b><small>{branch.city} · {branch.address || "Address not set"}{branch.location ? ` · ${branch.location.latitude.toFixed(5)}, ${branch.location.longitude.toFixed(5)}` : " · Map pin not set"}</small></span>
          <span className={`tenant-pill tenant-${branch.status.toLowerCase()}`}>{branch.status}</span>
          {!readOnly && <><button className="secondary" disabled={busy} onClick={() => setEditingId(editingId === branch._id ? "" : branch._id)}>{editingId === branch._id ? "Close editor" : "Edit branch"}</button><button className="secondary" disabled={busy} onClick={() => void onUpdateBranch(branch, { status: branch.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" })}>{branch.status === "ACTIVE" ? "Deactivate" : "Activate"}</button></>}
        </div>
        {editingId === branch._id && <BranchEditor key={branch._id} branch={branch} tenant={tenant} busy={busy} onSave={(patch) => onUpdateBranch(branch, patch)} />}
      </div>)}{!branches.length && <p className="tenant-muted">No branches added yet.</p>}</div>
    </SectionCard>
    {!readOnly && <BranchEditor key={`new-${tenant.tenantId}`} tenant={tenant} busy={busy} onSave={onCreateBranch} />}
    <ServiceabilityCheck />
  </div>;
}

function BranchEditor({ branch, tenant, busy, onSave }: { branch?: ManagedBranch; tenant: BranchTenant; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<void> }) {
  const initialConfig = branch?.config ?? {};
  const initialRules = initialConfig.serviceability && typeof initialConfig.serviceability === "object" ? initialConfig.serviceability as { zones?: BranchZone[]; [key: string]: unknown } : {};
  const [name, setName] = useState(branch?.name ?? "");
  const [city, setCity] = useState(branch?.city ?? tenant.location?.city ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [latitude, setLatitude] = useState(branch?.location ? String(branch.location.latitude) : "");
  const [longitude, setLongitude] = useState(branch?.location ? String(branch.location.longitude) : "");
  const [zones, setZones] = useState<BranchZone[]>(initialRules.zones ?? []);
  const [error, setError] = useState("");
  const services = tenant.services?.length ? tenant.services : DEFAULT_SERVICES;
  const updateZone = (index: number, patch: Partial<BranchZone>) => setZones((current) => current.map((zone, i) => i === index ? { ...zone, ...patch } : zone));

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const hasLatitude = latitude.trim() !== ""; const hasLongitude = longitude.trim() !== "";
    if (hasLatitude !== hasLongitude) { setError("Enter both map coordinates, or leave both blank."); return; }
    const location = hasLatitude ? { latitude: Number(latitude), longitude: Number(longitude) } : undefined;
    if (location && (!Number.isFinite(location.latitude) || location.latitude < -90 || location.latitude > 90 || !Number.isFinite(location.longitude) || location.longitude < -180 || location.longitude > 180)) { setError("Enter valid latitude and longitude values."); return; }
    const validZones: BranchZone[] = [];
    for (const zone of zones) {
      const service = zone.service.trim().toUpperCase().replace(/[\s-]+/g, "_");
      const radiusText = String(zone.radiusKm ?? "").trim();
      const radiusKm = radiusText ? Number(radiusText) : undefined;
      const pincodes = (zone.pincodes ?? []).map((pin) => pin.trim()).filter(Boolean);
      const points = polygonPoints(zone.polygon);
      if (!service && !radiusText && !pincodes.length && !points.length) continue;
      if (!service || (radiusKm === undefined && !pincodes.length && points.length < 3) || (radiusKm !== undefined && (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 500)) || pincodes.some((pin) => !/^\d{6}$/.test(pin)) || (points.length > 0 && points.length < 3)) {
        setError("Each service zone needs a service and a radius, a six-digit pincode, or a polygon with at least three points."); return;
      }
      if (points.length && !location) { setError("Add the branch map pin before drawing a polygon zone."); return; }
      const ring = points.length ? [...points.map((point) => [point.longitude, point.latitude]), [points[0].longitude, points[0].latitude]] : undefined;
      validZones.push({
        service,
        active: zone.active !== false,
        priority: Math.max(0, Math.min(1000, Math.round(Number(zone.priority) || 0))),
        ...(radiusKm !== undefined ? { radiusKm } : {}),
        ...(pincodes.length ? { pincodes } : {}),
        ...(ring ? { polygon: { type: "Polygon", coordinates: [ring] } } : {}),
      });
    }
    if (validZones.length > 50) { setError("A branch can have up to 50 service zones."); return; }
    const body: Record<string, unknown> = { name, address, ...(location ? { location } : {}), config: { ...initialConfig, serviceability: { ...initialRules, zones: validZones } } };
    if (!branch) {
      if (!name.trim() || !city.trim()) { setError("Branch name and city are required."); return; }
      body.city = city;
    }
    await onSave(body);
  };

  return <SectionCard title={branch ? `Edit ${branch.name}` : "Add branch"} description="Configure its map pin, service coverage and the area priority used when coverage overlaps.">
    <form className="tenant-form-grid" onSubmit={(event) => void save(event)}>
      <label>Branch name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
      {!branch && <label>City<input required value={city} onChange={(event) => setCity(event.target.value)} /></label>}
      <label className="tenant-field-wide">Address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
      <label>Latitude<input type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} placeholder="e.g. 17.1234" /></label>
      <label>Longitude<input type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} placeholder="e.g. 81.2345" /></label>
      <div className="tenant-field-wide"><b>Service zones</b><p className="tenant-help">Set a radius, pincodes, a polygon boundary, or combine them. Higher priority wins in overlapping areas. Inactive zones are ignored.</p>
        <div className="tenant-service-zones">{zones.map((zone, index) => <div className="tenant-service-zone-card" key={`${zone.service}-${index}`}>
          <div className="tenant-service-zone-fields">
            <label>Service<select value={zone.service} onChange={(event) => updateZone(index, { service: event.target.value })}><option value="">Choose a service</option>{services.map((service) => <option key={service} value={service}>{SERVICE_LABELS[service] ?? service.replaceAll("_", " ")}</option>)}</select></label>
            <label>Radius (km)<input type="number" step="0.1" min="0.1" max="500" value={zone.radiusKm ?? ""} onChange={(event) => updateZone(index, { radiusKm: event.target.value === "" ? undefined : Number(event.target.value) })} placeholder="Optional" /></label>
            <label>Priority<input type="number" min="0" max="1000" step="1" value={zone.priority ?? 0} onChange={(event) => updateZone(index, { priority: number(event.target.value) })} /></label>
            <label className="tenant-zone-pincodes">Pincodes<input value={(zone.pincodes ?? []).join(", ")} onChange={(event) => updateZone(index, { pincodes: event.target.value.split(",").map((pin) => pin.trim()).filter(Boolean) })} placeholder="Six digits, comma separated" /></label>
            <label className="tenant-check tenant-zone-active"><input type="checkbox" checked={zone.active !== false} onChange={(event) => updateZone(index, { active: event.target.checked })} /><span>Zone active</span></label>
            <button type="button" className="secondary" onClick={() => setZones((current) => current.filter((_, i) => i !== index))}>Remove zone</button>
          </div>
          <PolygonEditor polygon={zone.polygon} branchLocation={locationOrStored(locationFromFields(latitude, longitude), branch?.location)} onChange={(polygon) => updateZone(index, { polygon })} />
        </div>)}{!zones.length && <p className="tenant-muted">No coverage zones configured. New franchise orders will not be accepted until a matching service zone is added.</p>}</div>
        <button type="button" className="secondary" disabled={zones.length >= 50} onClick={() => setZones((current) => [...current, { service: "", active: true, priority: 0 }])}>＋ Add service zone</button>
      </div>
      <div className="tenant-field-wide"><Feedback error={error} /></div>
      <button className="primary tenant-field-wide" disabled={busy}>{branch ? "Save branch and coverage" : "Create branch and coverage"}</button>
    </form>
  </SectionCard>;
}

function locationFromFields(latitude: string, longitude: string): BranchPoint | undefined {
  if (!latitude.trim() || !longitude.trim()) return undefined;
  const point = { latitude: Number(latitude), longitude: Number(longitude) };
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) ? point : undefined;
}
function locationOrStored(value?: BranchPoint, fallback?: BranchPoint) { return value ?? fallback; }

function PolygonEditor({ polygon, branchLocation, onChange }: { polygon?: BranchZonePolygon; branchLocation?: BranchPoint; onChange: (polygon?: BranchZonePolygon) => void }) {
  const [points, setPoints] = useState(() => polygonPoints(polygon));
  const width = 360; const height = 180;
  const halfHeight = 0.06;
  const halfWidth = branchLocation ? halfHeight / Math.max(0.15, Math.cos(branchLocation.latitude * Math.PI / 180)) : halfHeight;
  const toScreen = (point: { longitude: number; latitude: number }) => ({
    x: ((point.longitude - (branchLocation?.longitude ?? 0)) / (halfWidth * 2) + 0.5) * width,
    y: (0.5 - (point.latitude - (branchLocation?.latitude ?? 0)) / (halfHeight * 2)) * height,
  });
  const addPoint = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!branchLocation) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(width, ((event.clientX - bounds.left) / bounds.width) * width));
    const y = Math.max(0, Math.min(height, ((event.clientY - bounds.top) / bounds.height) * height));
    const next = [...points, {
      longitude: branchLocation.longitude + (x / width - 0.5) * halfWidth * 2,
      latitude: branchLocation.latitude + (0.5 - y / height) * halfHeight * 2,
    }];
    setPoints(next);
    if (next.length >= 3) {
      const ring = [...next.map((point) => [point.longitude, point.latitude]), [next[0].longitude, next[0].latitude]];
      onChange({ type: "Polygon", coordinates: [ring] });
    }
  };
  const removeLast = () => {
    const next = points.slice(0, -1); setPoints(next);
    if (next.length >= 3) onChange({ type: "Polygon", coordinates: [[...next.map((point) => [point.longitude, point.latitude]), [next[0].longitude, next[0].latitude]]] });
    else onChange(undefined);
  };
  const screenPoints = points.map(toScreen).map((point) => `${point.x},${point.y}`).join(" ");
  return <div className="tenant-polygon-editor">
    <div className="tenant-polygon-heading"><span><b>Polygon boundary</b><small>Click to add boundary points around the branch pin.</small></span><div><button type="button" className="secondary" disabled={!points.length} onClick={removeLast}>Undo point</button><button type="button" className="secondary" disabled={!points.length} onClick={() => { setPoints([]); onChange(undefined); }}>Clear</button></div></div>
    {!branchLocation ? <p className="tenant-muted">Enter a branch latitude and longitude to draw a polygon.</p> : <svg className="tenant-polygon-canvas" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Click the coverage grid to draw a polygon around the branch pin" onClick={addPoint}>
      <defs><pattern id="zone-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e2e8f0" strokeWidth="1" /></pattern></defs>
      <rect width={width} height={height} fill="url(#zone-grid)" />
      {points.length >= 3 && <polygon points={screenPoints} fill="#ff6b0022" stroke="#ff6b00" strokeWidth="2" />}
      {points.length > 0 && points.length < 3 && <polyline points={screenPoints} fill="none" stroke="#ff6b00" strokeWidth="2" />}
      {points.map((point, index) => { const screen = toScreen(point); return <circle key={index} cx={screen.x} cy={screen.y} r="4" fill="#d94f00" />; })}
      <circle cx={width / 2} cy={height / 2} r="5" fill="#152033" stroke="white" strokeWidth="2" />
      <text x={width / 2 + 8} y={height / 2 - 8} fontSize="10" fill="#172033">Branch</text>
    </svg>}
    <small className="tenant-polygon-note">Coverage sketch only; it uses coordinates without map tiles or geocoding. Add at least three points. Current points: {points.length}.</small>
  </div>;
}

function ServiceabilityCheck() {
  const [service, setService] = useState("FOOD"); const [pincode, setPincode] = useState("");
  const [latitude, setLatitude] = useState(""); const [longitude, setLongitude] = useState("");
  const [result, setResult] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const check = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(""); setResult("");
    try {
      const body: Record<string, unknown> = { service };
      if (pincode.trim()) body.pincode = pincode.trim();
      if (latitude.trim() || longitude.trim()) {
        if (!latitude.trim() || !longitude.trim()) throw new Error("Enter both customer coordinates, or leave both blank.");
        body.location = { latitude: Number(latitude), longitude: Number(longitude) };
      }
      if (!body.pincode && !body.location) throw new Error("Enter a pincode or both customer coordinates.");
      const response = await fetch("/api/v1/serviceability/resolve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json() as ApiEnvelope<{ available: boolean; branch?: { branchName?: string; city?: string; distanceKm?: number | null } | null }>;
      if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error?.message || "Could not check service coverage.");
      const branch = payload.data.branch;
      setResult(payload.data.available && branch ? `Covered by ${branch.branchName ?? "a branch"}${branch.city ? ` · ${branch.city}` : ""}${branch.distanceKm != null ? ` · ${branch.distanceKm} km` : ""}.` : "No active branch currently matches this service area.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not check service coverage."); }
    finally { setBusy(false); }
  };
  return <SectionCard title="Check a customer service area" description="Preview which active branch the Backend resolves for a service and location.">
    <form className="tenant-form-grid" onSubmit={(event) => void check(event)}>
      <label>Service<select value={service} onChange={(event) => setService(event.target.value)}>{DEFAULT_SERVICES.map((item) => <option key={item} value={item}>{SERVICE_LABELS[item]}</option>)}</select></label>
      <label>Customer pincode<input inputMode="numeric" maxLength={6} value={pincode} onChange={(event) => setPincode(event.target.value.replace(/\D/g, ""))} placeholder="Optional, six digits" /></label>
      <label>Latitude<input type="number" step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} placeholder="Optional" /></label>
      <label>Longitude<input type="number" step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} placeholder="Optional" /></label>
      <button className="primary tenant-field-wide" disabled={busy}>{busy ? "Checking…" : "Check coverage"}</button>
      <div className="tenant-field-wide"><Feedback error={error} success={result} /></div>
    </form>
  </SectionCard>;
}
