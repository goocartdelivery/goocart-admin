type ErrorEnvelope = { success?: boolean; error?: { code?: string; message?: string }; message?: string | null };

/** Parse API responses consistently so HTML proxy errors never become JSON syntax errors. */
export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: { ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }), ...init?.headers },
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
