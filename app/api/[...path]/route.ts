// Every API call is served by the Node + MongoDB service in goocart-backend/.
//
// MongoDB cannot run on the Cloudflare Workers runtime this app previously
// deployed to (the Atlas Data API was retired in September 2025, and the
// driver requires net.Socket). Rather than maintain two implementations,
// this app forwards the whole /api surface to the Node service — this app
// is now plain Next.js, so a standard process.env read is all that's needed.
//
// Set GOOCART_API_URL to the deployed API origin in production.

// The production Admin host is exported as static files and Nginx forwards
// /api to the backend. `force-static` lets the static export complete; when
// the app runs with `next dev`, the handler still forwards request bodies.
export const dynamic = "force-static";

// Required by Next.js when this catch-all route is present in a static export.
// Nginx forwards production /api requests directly to the backend, so no API
// paths need to be prerendered into the Admin site.
export function generateStaticParams(): Array<{ path: string[] }> {
  // A placeholder keeps Next's static exporter satisfied. Production Nginx
  // forwards real /api requests to the backend instead of using this file.
  return [{ path: ["__static_placeholder__"] }];
}

// Production backend. Local development can still override this with
// GOOCART_API_URL=http://localhost:3001 in .env.local.
const DEFAULT_API = "https://api.goocartindia.com";

function apiBase(): string {
  const configured = process.env.GOOCART_API_URL?.trim();
  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("GOOCART_API_URL is required in production.");
  }

  const value = (configured || DEFAULT_API).replace(/\/$/, "");
  const parsed = new URL(value);
  const isLocal =
    ["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname) ||
    parsed.hostname.startsWith("192.168.") ||
    parsed.hostname.startsWith("10.");
  if (process.env.NODE_ENV === "production" && isLocal) {
    throw new Error("GOOCART_API_URL must be a deployed production API URL, not a local/development address.");
  }
  return value;
}

async function forward(request: Request, method: string): Promise<Response> {
  const incoming = new URL(request.url);
  const target = `${apiBase()}${incoming.pathname}${incoming.search}`;

  // Pass through only what the API needs to identify the caller. Hop-by-hop
  // and host headers are deliberately dropped.
  const headers = new Headers();
  for (const name of ["cookie", "authorization", "content-type", "accept", "x-goocart-branch", "x-goocart-service", "x-goocart-serviceability"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const hasBody = method !== "GET" && method !== "HEAD";
  // Forward the raw bytes for every request body. Reading JSON with
  // request.text() in local Turbopack can produce an empty body when the
  // handler is reached through the dynamic catch-all route.
  let body: BodyInit | undefined;
  if (hasBody) {
    body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body,
    });

    const responseHeaders = new Headers({ "content-type": upstream.headers.get("content-type") ?? "application/json" });
    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) responseHeaders.append("set-cookie", setCookie);

    return new Response(await upstream.text(), { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json(
      {
        success: false,
        error: {
          code: "API_UNREACHABLE",
          message: `Could not reach the Goocart API at ${apiBase()}. Start it with: cd goocart-backend && npm run dev`,
        },
      },
      { status: 503 },
    );
  }
}

// Use explicit wrappers so Next invokes the Request handler with the correct
// receiver in local Turbopack development as well as in production builds.
export const GET = (request: Request) => forward(request, "GET");
export const POST = (request: Request) => forward(request, "POST");
export const PUT = (request: Request) => forward(request, "PUT");
export const PATCH = (request: Request) => forward(request, "PATCH");
export const DELETE = (request: Request) => forward(request, "DELETE");
