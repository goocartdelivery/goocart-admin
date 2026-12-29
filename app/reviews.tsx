"use client";
/* eslint-disable react-hooks/set-state-in-effect, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { requestJson } from "../features/api-client";

type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED" | "HIDDEN";
type Review = {
  id: string;
  subjectType: string;
  subjectId: string;
  productId?: string;
  service?: string;
  vendorId?: string;
  orderId?: string;
  customerId?: string;
  stars: number;
  description?: string;
  tags?: string[];
  photos?: string[];
  status: ReviewStatus;
  reportCount?: number;
  reports?: unknown[];
  moderationReason?: string;
  createdAt?: string;
  updatedAt?: string;
};
type AnalyticsRow = { subjectType: string; service?: string; count: number; average: number };
type ReviewsResponse = { reviews: Review[]; pagination: { page: number; limit: number; total: number; pages: number } };
type AnalyticsResponse = { analytics: AnalyticsRow[] };

const statuses: ReviewStatus[] = ["PENDING", "APPROVED", "REJECTED", "HIDDEN"];
const tabs = [
  ["Overview", {}], ["Product Reviews", { subjectType: "PRODUCT" }],
  ["Restaurant Reviews", { unavailable: "The review API does not currently expose restaurant review subjects." }],
  ["Vendor Reviews", { unavailable: "The review API does not currently expose vendor review subjects." }],
  ["Delivery Partner Reviews", { unavailable: "The review API does not currently expose delivery-partner review subjects." }],
  ["Fresh365 Reviews", { subjectTypes: ["FRESH365_DELIVERY", "FRESH365_SUBSCRIPTION"] }],
  ["Bike Taxi Reviews", { subjectType: "SERVICE_ORDER", service: "Bike Taxi" }],
  ["Parcel Reviews", { subjectType: "SERVICE_ORDER", service: "Parcel" }],
  ["Reported Reviews", { reported: true }], ["Moderation Queue", { status: "PENDING" }],
  ["Review Analytics", { analytics: true }],
  ["Audit History", { unavailable: "A review-specific audit endpoint is not currently exposed." }],
] as const;

function formatDate(value?: string) { return value ? new Date(value).toLocaleString() : "—"; }
function ratingText(value: number) { return value > 0 ? `${value.toFixed(1)} / 5` : "No ratings yet"; }

export function ReviewsConsole() {
  const [tab, setTab] = useState("Overview");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsRow[]>([]);
  const [pagination, setPagination] = useState<ReviewsResponse["pagination"]>({ page: 1, limit: 25, total: 0, pages: 0 });
  const [status, setStatus] = useState<ReviewStatus | "">("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Review | null>(null);
  const [reason, setReason] = useState("");
  const [subjectId] = useState(() => typeof window === "undefined" ? "" : new URL(window.location.href).searchParams.get("subjectId") || "");
  const selectedTab = useMemo(() => (tabs.find(([label]) => label === tab)?.[1] ?? {}) as Record<string, string | boolean>, [tab]);
  const unavailable = typeof selectedTab.unavailable === "string" ? selectedTab.unavailable : undefined;
  const isAnalytics = "analytics" in selectedTab;

  const load = useCallback(async () => {
    if (unavailable || isAnalytics) return;
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      const tabStatus = "status" in selectedTab ? selectedTab.status : status;
      const subjectType = typeof selectedTab.subjectType === "string" ? selectedTab.subjectType : undefined;
      if (typeof tabStatus === "string" && tabStatus) params.set("status", tabStatus);
      if (typeof subjectType === "string" && subjectType) params.set("subjectType", subjectType);
      const data = await requestJson<ReviewsResponse>(`/api/v1/admin/reviews?${params}`);
      setReviews(data.reviews); setPagination(data.pagination);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load reviews."); }
    finally { setLoading(false); }
  }, [page, selectedTab, status, unavailable, isAnalytics]);

  const loadAnalytics = useCallback(async () => {
    if (!isAnalytics) return;
    setLoading(true); setError("");
    try { const data = await requestJson<AnalyticsResponse>("/api/v1/admin/reviews/analytics/summary"); setAnalytics(data.analytics); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load review analytics."); }
    finally { setLoading(false); }
  }, [isAnalytics]);

  useEffect(() => { void load(); void loadAnalytics(); }, [load, loadAnalytics]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reviews.filter((review) => {
      if ("reported" in selectedTab && !(review.reportCount || review.reports?.length)) return false;
      if (subjectId && review.subjectId !== subjectId && review.productId !== subjectId) return false;
      if (Array.isArray(selectedTab.subjectTypes) && !selectedTab.subjectTypes.includes(review.subjectType)) return false;
      if (typeof selectedTab.service === "string" && review.service !== selectedTab.service) return false;
      if (!query) return true;
      return [review.description, review.subjectId, review.productId, review.customerId, review.orderId, review.service]
        .filter(Boolean).join(" ").toLowerCase().includes(query);
    });
  }, [reviews, search, selectedTab, subjectId]);
  const summary = useMemo(() => {
    const total = analytics.reduce((sum, row) => sum + row.count, 0);
    const average = total ? analytics.reduce((sum, row) => sum + row.average * row.count, 0) / total : 0;
    return { total, average };
  }, [analytics]);

  const moderate = async (review: Review, next: ReviewStatus) => {
    if (!window.confirm(`${next === "APPROVED" ? "Approve" : next === "PENDING" ? "Restore" : next === "HIDDEN" ? "Hide" : "Reject"} this review? Negative reviews remain eligible for approval.`)) return;
    setBusyId(review.id); setError("");
    try {
      await requestJson(`/api/v1/admin/reviews/${encodeURIComponent(review.id)}/moderation`, { method: "PATCH", body: JSON.stringify({ status: next, reason: reason.trim() || undefined }) });
      setSelected(null); setReason(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update moderation state."); }
    finally { setBusyId(""); }
  };

  return <WorkspacePage eyebrow="CUSTOMER ENGAGEMENT" title="Ratings & Reviews" copy="Moderate customer feedback using the live review API. Tenant and branch scope are enforced by the backend.">
    <div className="review-tabs" role="tablist">{tabs.map(([label]) => <button key={label} className={tab === label ? "active" : ""} onClick={() => { setTab(label); setPage(1); setSearch(""); }}>{label}</button>)}</div>
    {unavailable ? <section className="panel"><h2>{tab}</h2><p className="muted-note">Unavailable: {unavailable}</p><p className="muted-note">No frontend-only placeholder is shown because the backend contract does not provide this data.</p></section> : isAnalytics ? <section className="panel">
      <div className="kpi-grid"><div><small>Total approved reviews</small><strong>{summary.total}</strong></div><div><small>Weighted average</small><strong>{ratingText(summary.average)}</strong></div><div><small>Groups returned</small><strong>{analytics.length}</strong></div></div>
      {loading ? <p className="muted-note">Loading analytics…</p> : !analytics.length ? <p className="muted-note">No approved review analytics yet.</p> : <div className="table-wrap"><table><thead><tr><th>Subject</th><th>Service</th><th>Reviews</th><th>Average</th></tr></thead><tbody>{analytics.map((row, i) => <tr key={`${row.subjectType}-${row.service}-${i}`}><td>{row.subjectType}</td><td>{row.service || "—"}</td><td>{row.count}</td><td>{ratingText(row.average)}</td></tr>)}</tbody></table></div>}
    </section> : <>
      <section className="panel review-toolbar"><label>Search current page<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Review, product, customer or order ID" /></label><label>Status<select value={status} onChange={(e) => { setStatus(e.target.value as ReviewStatus | ""); setPage(1); }}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></label><small>{pagination.total} review{pagination.total === 1 ? "" : "s"} returned by the backend</small></section>
      {error && <p className="auth-error">{error}</p>}{loading ? <section className="panel"><p className="muted-note">Loading reviews…</p></section> : !filtered.length ? <section className="panel"><p className="muted-note">No reviews match this view.</p></section> : <section className="panel"><div className="table-wrap"><table><thead><tr><th>Rating</th><th>Review</th><th>Subject</th><th>Status</th><th>Reports</th><th>Created</th><th>Actions</th></tr></thead><tbody>{filtered.map((review) => <tr key={review.id}><td><strong>{review.stars} ★</strong></td><td>{review.description || "—"}<small>{review.customerId || "Customer unavailable"}{review.photos?.length ? ` · ${review.photos.length} photo(s)` : ""}</small></td><td>{review.subjectType}<small>{review.service || review.subjectId}</small></td><td><span className={`status status-${review.status.toLowerCase()}`}>{review.status}</span></td><td>{review.reportCount || 0}</td><td>{formatDate(review.createdAt)}</td><td><button className="secondary" onClick={() => setSelected(review)}>View</button></td></tr>)}</tbody></table></div><div className="row-actions review-pagination"><button className="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><small>Page {pagination.page} of {Math.max(1, pagination.pages)}</small><button className="secondary" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></section>}
    </>}
    {selected && <div className="review-drawer-backdrop" onClick={() => setSelected(null)}><aside className="review-drawer" onClick={(e) => e.stopPropagation()}><button className="secondary" onClick={() => setSelected(null)}>Close</button><h2>Review details</h2><p><strong>{selected.stars} ★</strong> · {selected.status}</p><p>{selected.description || "No written feedback."}</p>{selected.photos?.length ? <div className="review-photos">{selected.photos.map((photo) => <a href={photo} target="_blank" rel="noreferrer" key={photo}>View photo</a>)}</div> : null}<dl><dt>Subject</dt><dd>{selected.subjectType} / {selected.subjectId}</dd><dt>Customer</dt><dd>{selected.customerId || "Unavailable from API"}</dd><dt>Order</dt><dd>{selected.orderId || "—"}</dd><dt>Created</dt><dd>{formatDate(selected.createdAt)}</dd><dt>Reports</dt><dd>{selected.reportCount || 0}</dd></dl><label>Moderation reason (optional)<textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the moderation decision" /></label><div className="row-actions">{selected.status !== "APPROVED" && <button className="primary" disabled={busyId === selected.id} onClick={() => void moderate(selected, "APPROVED")}>Approve</button>}{selected.status !== "REJECTED" && <button className="secondary danger-text" disabled={busyId === selected.id} onClick={() => void moderate(selected, "REJECTED")}>Reject</button>}{selected.status !== "HIDDEN" && <button className="secondary" disabled={busyId === selected.id} onClick={() => void moderate(selected, "HIDDEN")}>Hide</button>}{selected.status === "HIDDEN" && <button className="secondary" disabled={busyId === selected.id} onClick={() => void moderate(selected, "PENDING")}>Restore</button>}</div></aside></div>}
  </WorkspacePage>;
}

function WorkspacePage({ eyebrow, title, copy, children }: { eyebrow: string; title: string; copy: string; children: ReactNode }) { return <><div className="overview"><span><small>{eyebrow}</small><h2>{title}</h2><p>{copy}</p></span></div>{children}</>; }
