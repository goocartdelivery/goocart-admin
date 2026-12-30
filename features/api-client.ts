type ErrorEnvelope = { success?: boolean; error?: { code?: string; message?: string }; message?: string | null };

/** Add the branch selected in the Admin scope bar to every API request. */
export function adminScopeHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  if (typeof window !== "undefined") {
    try {
      const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}") as { branchId?: string };
      // The URL is the current source of truth after the shared scope bar
      // changes it. A stale localStorage value must never override it.
      const branchId = String(new URL(window.location.href).searchParams.get("branchId") || saved.branchId || "").trim();
      if (branchId) headers.set("x-goocart-branch", branchId);
    } catch { /* Ignore unavailable or malformed browser storage. */ }
  }
  return headers;
}

export function adminScopedPath(path: string): string {
  if (typeof window === "undefined") return path;
  try {
    const saved = JSON.parse(window.localStorage.getItem("goocart-admin-scope") || "{}") as { branchId?: string };
    const branchId = String(new URL(window.location.href).searchParams.get("branchId") || saved.branchId || "").trim();
    if (!branchId) return path;
    return `${path}${path.includes("?") ? "&" : "?"}branchId=${encodeURIComponent(branchId)}`;
  } catch {
    return path;
  }
}

/** Parse API responses consistently so HTML proxy errors never become JSON syntax errors. */
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: adminScopeHeaders({ ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }), ...init?.headers }),
  });
  const contentType = response.headers.get("content-type") || "";
  const raw = await response.text();
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(response.status >= 500 ? "The Goocart backend is temporarily unavailable. Please retry." : `The server returned an unexpected response (${response.status}).`);
  }
  let payload: (ErrorEnvelope & { data?: T });
  try { payload = JSON.parse(raw) as ErrorEnvelope & { data?: T }; }
  catch { throw new Error("The server returned invalid JSON. Please retry."); }
  if (!response.ok || !payload.success || payload.data === undefined) {
    const error = new Error(payload.error?.message || payload.message || "Request failed.") as Error & { code?: string; status?: number };
    error.code = payload.error?.code;
    error.status = response.status;
    throw error;
  }
  return payload.data;
}
