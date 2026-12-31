"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { requestJson } from "../features/api-client";

type CouponService = "Food" | "Grocery" | "Vegetables" | "Mart" | "Medicine" | "Meat" | "Bike Taxi" | "Parcel" | "Fresh365";
type CouponType = "PERCENT" | "FLAT" | "FREE_DELIVERY" | "FREE_ITEM" | "FIXED_FARE" | "FREE_SUBSCRIPTION";
type BenefitMode = "amount" | "gift";

type AdminCoupon = {
  id: string;
  code: string;
  title: string;
  description: string;
  service: CouponService;
  type: CouponType;
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  active: boolean;
  firstOrderOnly: boolean;
  maxDistanceKm: number | null;
  startsAt: string | null;
  endsAt: string | null;
  targetCustomerPhones: string[];
  targetRestaurantIds: string[];
  targetFoodItemIds: string[];
  targetProductIds: string[];
  triggerCategoryKeys: string[];
  giftFoodItemIds: string[];
  giftProductIds: string[];
  giftLabel: string;
  giftQuantity: number;
  giftCategoryKey: string;
  showOnHome: boolean;
};

type Restaurant = { id: string; name: string; area: string };
type MenuItem = { id: string; name: string; price: number; categoryId?: string };
type ProductOption = { id: string; name: string; service: string; price: number; category?: string };
type CategoryOption = { key: string; label: string };

const SERVICES: { value: CouponService; label: string }[] = [
  { value: "Food", label: "Food" },
  { value: "Grocery", label: "Grocery" },
  { value: "Vegetables", label: "Vegetables" },
  { value: "Mart", label: "Mart" },
  { value: "Medicine", label: "Medicine" },
  { value: "Meat", label: "Meat" },
  { value: "Bike Taxi", label: "Bike Taxi" },
  { value: "Parcel", label: "Parcel" },
  { value: "Fresh365", label: "Fresh365 subscriptions" },
];

const STORE_SERVICES = new Set<CouponService>(["Grocery", "Vegetables", "Mart", "Medicine", "Meat"]);
const RIDE_SERVICES = new Set<CouponService>(["Bike Taxi", "Parcel"]);

async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`/api/v1/admin${path}`, init);
}

function emptyForm(service: CouponService = "Food") {
  return {
    code: "",
    title: "",
    description: "",
    service,
    benefitMode: "amount" as BenefitMode,
    type: "PERCENT" as CouponType,
    value: "10",
    minOrder: "0",
    maxDiscount: "",
    firstOrderOnly: false,
    maxDistanceKm: "",
    startsAt: "",
    endsAt: "",
    targetCustomerPhones: [] as string[],
    targetRestaurantIds: [] as string[],
    targetFoodItemIds: [] as string[],
    targetProductIds: [] as string[],
    triggerCategoryKeys: [] as string[],
    giftFoodItemIds: [] as string[],
    giftProductIds: [] as string[],
    giftLabel: "",
    giftQuantity: "1",
    giftCategoryKey: "",
    showOnHome: true,
    active: true,
  };
}

type FormState = ReturnType<typeof emptyForm>;

function describeCoupon(c: AdminCoupon) {
  if (c.type === "FREE_ITEM") {
    const gift = c.giftLabel || (c.giftFoodItemIds.length || c.giftProductIds.length ? "selected gifts" : c.giftCategoryKey || "free item");
    return `Free item · ${gift}`;
  }
  if (c.type === "FIXED_FARE") return `Fixed fare ₹${c.value}${c.maxDistanceKm != null ? ` ≤ ${c.maxDistanceKm} km` : ""}`;
  if (c.type === "FREE_DELIVERY") return "Free delivery";
  if (c.type === "FREE_SUBSCRIPTION") return "Free Fresh365 subscription";
  if (c.type === "PERCENT") return `${c.value}% off${c.maxDiscount ? ` up to ₹${c.maxDiscount}` : ""}`;
  return `₹${c.value} off`;
}

function amountTypesFor(service: CouponService): { value: CouponType; label: string }[] {
  if (service === "Fresh365") {
    return [
      { value: "FREE_SUBSCRIPTION", label: "Free subscription (100% off)" },
      { value: "PERCENT", label: "Percentage off" },
      { value: "FLAT", label: "Flat ₹ off" },
    ];
  }
  if (RIDE_SERVICES.has(service)) {
    return [
      { value: "FIXED_FARE", label: "Fixed fare" },
      { value: "FLAT", label: "Flat ₹ off" },
      { value: "PERCENT", label: "Percentage off" },
    ];
  }
  return [
    { value: "PERCENT", label: "Percentage off" },
    { value: "FLAT", label: "Flat ₹ off" },
    { value: "FREE_DELIVERY", label: "Free delivery" },
  ];
}

export function CouponsStudio() {
  const [coupons, setCoupons] = useState<AdminCoupon[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [filterService, setFilterService] = useState<"" | CouponService>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const [restaurants, setRestaurants] = useState<Restaurant[] | null>(null);
  const [menus, setMenus] = useState<Record<string, MenuItem[]>>({});
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);

  const load = useCallback(async () => {
    try {
      const r = await adminApi<{ coupons: AdminCoupon[] }>("/coupons");
      setCoupons(r.coupons);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load coupons");
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    adminApi<{ restaurants: Restaurant[] }>("/restaurants")
      .then((r) => {
        if (!cancelled) setRestaurants(r.restaurants);
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!STORE_SERVICES.has(form.service)) {
      const timer = setTimeout(() => { setProducts([]); setCategories([]); }, 0);
      return () => clearTimeout(timer);
    }
    let cancelled = false;
    Promise.all([
      adminApi<{ products: ProductOption[] }>(`/products?service=${encodeURIComponent(form.service)}`),
      adminApi<{ categories: { key: string; label: string }[] }>(`/product-categories?service=${encodeURIComponent(form.service)}`),
    ])
      .then(([p, c]) => {
        if (cancelled) return;
        setProducts(p.products);
        setCategories(c.categories.map((row) => ({ key: row.key, label: row.label })));
      })
      .catch(() => {
        if (!cancelled) {
          setProducts([]);
          setCategories([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [form.service]);

  const filtered = useMemo(() => {
    if (!coupons) return [];
    if (!filterService) return coupons;
    return coupons.filter((c) => (c.service || "Food") === filterService);
  }, [coupons, filterService]);

  const openNew = () => {
    setSelectedId("new");
    setForm(emptyForm(filterService || "Food"));
    setSaved("");
    setError("");
  };

  const openEdit = (c: AdminCoupon) => {
    setSelectedId(c.id);
    const benefitMode: BenefitMode = c.type === "FREE_ITEM" ? "gift" : "amount";
    setForm({
      code: c.code,
      title: c.title || "",
      description: c.description || "",
      service: (c.service || "Food") as CouponService,
      benefitMode,
      type: c.type,
      value: String(c.value ?? 0),
      minOrder: String(c.minOrder ?? 0),
      maxDiscount: c.maxDiscount != null ? String(c.maxDiscount) : "",
      firstOrderOnly: Boolean(c.firstOrderOnly),
      maxDistanceKm: c.maxDistanceKm != null ? String(c.maxDistanceKm) : "",
      startsAt: c.startsAt ? String(c.startsAt).slice(0, 16) : "",
      endsAt: c.endsAt ? String(c.endsAt).slice(0, 16) : "",
      targetCustomerPhones: c.targetCustomerPhones || [],
      targetRestaurantIds: c.targetRestaurantIds || [],
      targetFoodItemIds: c.targetFoodItemIds || [],
      targetProductIds: c.targetProductIds || [],
      triggerCategoryKeys: c.triggerCategoryKeys || [],
      giftFoodItemIds: c.giftFoodItemIds || [],
      giftProductIds: c.giftProductIds || [],
      giftLabel: c.giftLabel || "",
      giftQuantity: String(c.giftQuantity || 1),
      giftCategoryKey: c.giftCategoryKey || "",
      showOnHome: c.showOnHome !== false,
      active: c.active !== false,
    });
    setSaved("");
    setError("");
    for (const restaurantId of c.targetRestaurantIds || []) {
      if (!menus[restaurantId]) {
        void adminApi<{ items: MenuItem[] }>(`/restaurants/${restaurantId}/menu`)
          .then((result) => setMenus((current) => ({ ...current, [restaurantId]: result.items })))
          .catch(() => undefined);
      }
    }
  };

  const setService = (service: CouponService) => {
    const types = amountTypesFor(service);
    setForm((current) => ({
      ...current,
      service,
      benefitMode: service === "Fresh365" ? "amount" : current.benefitMode,
      type: service === "Fresh365" ? types[0].value : current.benefitMode === "gift" ? "FREE_ITEM" : types[0].value,
      targetRestaurantIds: [],
      targetFoodItemIds: [],
      targetProductIds: [],
      triggerCategoryKeys: [],
      giftFoodItemIds: [],
      giftProductIds: [],
      giftCategoryKey: "",
      maxDistanceKm: RIDE_SERVICES.has(service) ? current.maxDistanceKm || "3" : "",
      firstOrderOnly: RIDE_SERVICES.has(service) ? current.firstOrderOnly : false,
    }));
  };

  const setBenefitMode = (benefitMode: BenefitMode) => {
    setForm((current) => ({
      ...current,
      benefitMode,
      type: benefitMode === "gift" ? "FREE_ITEM" : amountTypesFor(current.service)[0].value,
    }));
  };

  const toggleRestaurant = async (id: string) => {
    if (form.targetRestaurantIds.includes(id)) {
      const removed = new Set((menus[id] || []).map((item) => item.id));
      setForm((current) => ({
        ...current,
        targetRestaurantIds: current.targetRestaurantIds.filter((x) => x !== id),
        targetFoodItemIds: current.targetFoodItemIds.filter((x) => !removed.has(x)),
        giftFoodItemIds: current.giftFoodItemIds.filter((x) => !removed.has(x)),
      }));
      return;
    }
    setForm((current) => ({ ...current, targetRestaurantIds: [...current.targetRestaurantIds, id] }));
    if (!menus[id]) {
      try {
        const result = await adminApi<{ items: MenuItem[] }>(`/restaurants/${id}/menu`);
        setMenus((current) => ({ ...current, [id]: result.items }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load menu");
      }
    }
  };

  const toggleId = (field: keyof FormState, id: string) => {
    setForm((current) => {
      const list = current[field] as string[];
      return {
        ...current,
        [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  };

  const payload = () => {
    const type: CouponType = form.benefitMode === "gift" ? "FREE_ITEM" : form.type;
    return {
      code: form.code,
      title: form.title || form.code,
      description: form.description,
      service: form.service,
      type,
      value: type === "FREE_DELIVERY" || type === "FREE_ITEM" || type === "FREE_SUBSCRIPTION" ? 0 : Number(form.value),
      minOrder: Number(form.minOrder) || 0,
      maxDiscount: form.maxDiscount ? Number(form.maxDiscount) : null,
      firstOrderOnly: form.firstOrderOnly,
      maxDistanceKm: form.maxDistanceKm ? Number(form.maxDistanceKm) : null,
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
      targetCustomerPhones: form.targetCustomerPhones,
      targetRestaurantIds: form.targetRestaurantIds,
      targetFoodItemIds: form.targetFoodItemIds,
      targetProductIds: form.targetProductIds,
      triggerCategoryKeys: form.triggerCategoryKeys,
      giftFoodItemIds: form.giftFoodItemIds,
      giftProductIds: form.giftProductIds,
      giftLabel: form.giftLabel,
      giftQuantity: Number(form.giftQuantity) || 1,
      giftCategoryKey: form.giftCategoryKey,
      showOnHome: form.showOnHome,
      active: form.active,
    };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved("");
    try {
      if (selectedId === "new") {
        await adminApi("/coupons", { method: "POST", body: JSON.stringify(payload()) });
        setSaved("Coupon created");
      } else if (selectedId) {
        const update = payload();
        await adminApi(`/coupons/${selectedId}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(Object.entries(update).filter(([key]) => key !== "code"))) });
        setSaved("Coupon updated");
      }
      await load();
      if (selectedId === "new") {
        setSelectedId(null);
        setForm(emptyForm());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save coupon");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (c: AdminCoupon) => {
    setBusy(true);
    try {
      await adminApi(`/coupons/${c.id}`, { method: "PATCH", body: JSON.stringify({ active: !c.active }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update coupon");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: AdminCoupon) => {
    if (!confirm(`Delete coupon ${c.code}?`)) return;
    setBusy(true);
    try {
      await adminApi(`/coupons/${c.id}`, { method: "DELETE" });
      if (selectedId === c.id) setSelectedId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete coupon");
    } finally {
      setBusy(false);
    }
  };

  const showGift = form.benefitMode === "gift" && !RIDE_SERVICES.has(form.service);
  const showFoodTargets = form.service === "Food";
  const showStoreTargets = STORE_SERVICES.has(form.service);
  const showRideRules = RIDE_SERVICES.has(form.service);
  const showCustomerTarget = form.service === "Fresh365";

  return (
    <div className="coupons-studio">
      <header className="coupons-studio-hero">
        <div>
          <p className="coupons-studio-eyebrow">Promotions</p>
          <h1>Coupons</h1>
          <p>Category-based offers — amount off or free extras — for food, store, and rides.</p>
        </div>
        <button type="button" className="coupons-studio-primary" onClick={openNew}>
          New coupon
        </button>
      </header>

      {error && <p className="coupons-studio-error">{error}</p>}

      <div className="coupons-studio-layout">
        <aside className="coupons-studio-list">
          <div className="coupons-studio-filters">
            <select value={filterService} onChange={(e) => setFilterService(e.target.value as "" | CouponService)}>
              <option value="">All services</option>
              {SERVICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {coupons === null ? (
            <p className="coupons-studio-muted">Loading…</p>
          ) : !filtered.length ? (
            <p className="coupons-studio-muted">No coupons yet. Create one to get started.</p>
          ) : (
            <ul>
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`coupons-studio-card${selectedId === c.id ? " is-active" : ""}${c.active ? "" : " is-paused"}`}
                    onClick={() => openEdit(c)}
                  >
                    <div className="coupons-studio-card-top">
                      <strong>{c.code}</strong>
                      <span className="coupons-studio-chip">{c.service || "Food"}</span>
                    </div>
                    <small>{describeCoupon(c)}</small>
                    <div className="coupons-studio-card-actions">
                      <span className={`coupons-studio-status ${c.active ? "on" : "off"}`}>{c.active ? "Active" : "Paused"}</span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleActive(c);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.stopPropagation();
                            void toggleActive(c);
                          }
                        }}
                      >
                        {c.active ? "Pause" : "Activate"}
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        className="danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          void remove(c);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.stopPropagation();
                            void remove(c);
                          }
                        }}
                      >
                        Delete
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="coupons-studio-canvas">
          {!selectedId ? (
            <div className="coupons-studio-empty">
              <h2>Select or create a coupon</h2>
              <p>Pick a service, choose amount off or free items, then set who qualifies.</p>
            </div>
          ) : (
            <form onSubmit={(e) => void submit(e)} onChange={() => { if (error) setError(""); }} className="coupons-studio-form">
              <div className="coupons-studio-section">
                <h3>1 · Basics</h3>
                <div className="coupons-studio-grid">
                  <label>
                    Code
                    <input
                      required
                      disabled={selectedId !== "new"}
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                      placeholder="BIRYANI1"
                    />
                  </label>
                  <label>
                    Title
                    <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Buy biryani, get a drink" />
                  </label>
                  <label className="span-2">
                    Description
                    <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Shown to customers" />
                  </label>
                  <label>
                    Service
                    <select value={form.service} onChange={(e) => setService(e.target.value as CouponService)}>
                      {SERVICES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="coupons-studio-check">
                    <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                    Active
                  </label>
                </div>
              </div>

              <div className="coupons-studio-section">
                <h3>2 · Benefit</h3>
                <div className="coupons-studio-modes">
                  <button type="button" className={form.benefitMode === "amount" ? "is-active" : ""} onClick={() => setBenefitMode("amount")} disabled={false}>
                    Reduce amount
                  </button>
                  <button
                    type="button"
                    className={form.benefitMode === "gift" ? "is-active" : ""}
                    onClick={() => setBenefitMode("gift")}
                    disabled={RIDE_SERVICES.has(form.service)}
                  >
                    Extra free items
                  </button>
                </div>
                {form.benefitMode === "amount" ? (
                  <div className="coupons-studio-grid">
                    <label>
                      Type
                      <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CouponType })}>
                        {amountTypesFor(form.service).map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {form.type !== "FREE_DELIVERY" && (
                      <label>
                        {form.type === "FREE_SUBSCRIPTION" ? "Discount (%)" : form.type === "PERCENT" ? "Percent" : form.type === "FIXED_FARE" ? "Fare (₹)" : "Amount (₹)"}
                        <input
                          required={form.type !== "FREE_SUBSCRIPTION"}
                          type="number"
                          min={form.type === "FREE_SUBSCRIPTION" ? 100 : 1}
                          max={form.type === "FREE_SUBSCRIPTION" ? 100 : undefined}
                          value={form.type === "FREE_SUBSCRIPTION" ? "100" : form.value}
                          readOnly={form.type === "FREE_SUBSCRIPTION"}
                          disabled={form.type === "FREE_SUBSCRIPTION"}
                          onChange={(e) => setForm({ ...form, value: e.target.value })}
                        />
                        {form.type === "FREE_SUBSCRIPTION" && <small>Fresh365 free subscription is always a 100% discount.</small>}
                      </label>
                    )}
                    {form.type === "PERCENT" && (
                      <label>
                        Max discount (₹)
                        <input type="number" min="0" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} />
                      </label>
                    )}
                    <label>
                      Min order (₹)
                      <input type="number" min="0" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} />
                    </label>
                  </div>
                ) : (
                  <div className="coupons-studio-grid">
                    <label>
                      Gift quantity
                      <input type="number" min="1" value={form.giftQuantity} onChange={(e) => setForm({ ...form, giftQuantity: e.target.value })} />
                    </label>
                    <label>
                      Gift label (fallback)
                      <input value={form.giftLabel} onChange={(e) => setForm({ ...form, giftLabel: e.target.value })} placeholder="1 free drink" />
                    </label>
                    <label>
                      Gift category key (fallback)
                      <input value={form.giftCategoryKey} onChange={(e) => setForm({ ...form, giftCategoryKey: e.target.value })} placeholder="drinks / eggs" />
                    </label>
                    <label>
                      Min order (₹)
                      <input type="number" min="0" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} />
                    </label>
                  </div>
                )}
              </div>

              <div className="coupons-studio-section">
                <h3>3 · Targeting</h3>
                <p className="coupons-studio-hint">Leave targets empty for the whole service. Prefer specific items when set; otherwise category keys apply.</p>

                {showCustomerTarget && (
                  <label className="span-2">
                    Target customer mobile numbers (optional)
                    <textarea
                      rows={3}
                      value={form.targetCustomerPhones.join("\n")}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          targetCustomerPhones: e.target.value
                            .split(/\\n|[\n,]+/)
                            .map((phone) => phone.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="9391794211\n+919876543210"
                    />
                    <small>One registered customer number per line or comma-separated. Leave empty for all Fresh365 customers.</small>
                  </label>
                )}

                {showFoodTargets && (
                  <>
                    <div className="coupons-studio-picker">
                      <h4>Restaurants</h4>
                      <div className="coupons-studio-options">
                        {restaurants === null ? (
                          <small>Loading…</small>
                        ) : (
                          restaurants.map((r) => (
                            <label key={r.id} className="coupons-studio-option">
                              <input type="checkbox" checked={form.targetRestaurantIds.includes(r.id)} onChange={() => void toggleRestaurant(r.id)} />
                              <span>
                                {r.name}
                                <small>{r.area}</small>
                              </span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                    {form.targetRestaurantIds.length > 0 && (
                      <div className="coupons-studio-picker">
                        <h4>Trigger food items</h4>
                        <div className="coupons-studio-options">
                          {form.targetRestaurantIds.map((restaurantId) => {
                            const restaurant = restaurants?.find((item) => item.id === restaurantId);
                            const items = menus[restaurantId];
                            return (
                              <div key={restaurantId} className="coupons-studio-group">
                                <b>{restaurant?.name || "Restaurant"}</b>
                                {items === undefined ? (
                                  <small>Loading…</small>
                                ) : (
                                  items.map((item) => (
                                    <label key={item.id} className="coupons-studio-option">
                                      <input type="checkbox" checked={form.targetFoodItemIds.includes(item.id)} onChange={() => toggleId("targetFoodItemIds", item.id)} />
                                      <span>
                                        {item.name}
                                        <small>₹{item.price}</small>
                                      </span>
                                    </label>
                                  ))
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {showGift && form.targetRestaurantIds.length > 0 && (
                      <div className="coupons-studio-picker">
                        <h4>Gift food items</h4>
                        <div className="coupons-studio-options">
                          {form.targetRestaurantIds.map((restaurantId) => {
                            const items = menus[restaurantId] || [];
                            return items.map((item) => (
                              <label key={`gift-${item.id}`} className="coupons-studio-option">
                                <input type="checkbox" checked={form.giftFoodItemIds.includes(item.id)} onChange={() => toggleId("giftFoodItemIds", item.id)} />
                                <span>{item.name}</span>
                              </label>
                            ));
                          })}
                        </div>
                      </div>
                    )}
                    <label>
                      Trigger category keys (comma-separated)
                      <input
                        value={form.triggerCategoryKeys.join(", ")}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            triggerCategoryKeys: e.target.value
                              .split(",")
                              .map((x) => x.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="biryani, mains"
                      />
                    </label>
                  </>
                )}

                {showStoreTargets && (
                  <>
                    <div className="coupons-studio-picker">
                      <h4>Trigger products</h4>
                      <div className="coupons-studio-options dense">
                        {products.map((p) => (
                          <label key={p.id} className="coupons-studio-option">
                            <input type="checkbox" checked={form.targetProductIds.includes(p.id)} onChange={() => toggleId("targetProductIds", p.id)} />
                            <span>
                              {p.name}
                              <small>₹{p.price}</small>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                    {showGift && (
                      <div className="coupons-studio-picker">
                        <h4>Gift products</h4>
                        <div className="coupons-studio-options dense">
                          {products.map((p) => (
                            <label key={`gift-${p.id}`} className="coupons-studio-option">
                              <input type="checkbox" checked={form.giftProductIds.includes(p.id)} onChange={() => toggleId("giftProductIds", p.id)} />
                              <span>{p.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="coupons-studio-picker">
                      <h4>Trigger categories</h4>
                      <div className="coupons-studio-options">
                        {categories.map((c) => (
                          <label key={c.key} className="coupons-studio-option">
                            <input
                              type="checkbox"
                              checked={form.triggerCategoryKeys.includes(c.key)}
                              onChange={() => toggleId("triggerCategoryKeys", c.key)}
                            />
                            <span>{c.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {showRideRules && <p className="coupons-studio-hint">Ride coupons apply to fare — use eligibility below for first-time and distance caps.</p>}
              </div>

              <div className="coupons-studio-section">
                <h3>4 · Eligibility</h3>
                <div className="coupons-studio-grid">
                  <label className="coupons-studio-check">
                    <input type="checkbox" checked={form.firstOrderOnly} onChange={(e) => setForm({ ...form, firstOrderOnly: e.target.checked })} />
                    First-time users only
                  </label>
                  {(showRideRules || form.maxDistanceKm) && (
                    <label>
                      Max distance (km)
                      <input type="number" min="0" step="0.1" value={form.maxDistanceKm} onChange={(e) => setForm({ ...form, maxDistanceKm: e.target.value })} />
                    </label>
                  )}
                  <label>
                    Starts
                    <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                  </label>
                  <label>
                    Ends
                    <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
                  </label>
                </div>
              </div>

              <div className="coupons-studio-section">
                <h3>5 · Visibility</h3>
                <label className="coupons-studio-check">
                  <input type="checkbox" checked={form.showOnHome} onChange={(e) => setForm({ ...form, showOnHome: e.target.checked })} />
                  Show on customer app home
                </label>
              </div>

              {saved && <p className="coupons-studio-saved">{saved}</p>}
              <div className="coupons-studio-footer">
                <button type="button" className="coupons-studio-ghost" onClick={() => setSelectedId(null)}>
                  Cancel
                </button>
                <button type="submit" className="coupons-studio-primary" disabled={busy}>
                  {busy ? "Saving…" : selectedId === "new" ? "Create coupon" : "Save changes"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
