import { withD3Edge } from "@d3-inc/d3-edge-cloudflare-adapter";

interface Env {
  ASSETS: Fetcher;
  ORIGIN_URL: string;
}

async function proxyApiRequest(request: Request, origin: URL): Promise<Response> {
  const incomingUrl = new URL(request.url);
  let upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, origin);

  // Follow Vercel's deployment/canonical redirects inside the Worker.
  // This prevents a Location header from sending the visitor's browser to vercel.app.
  for (let attempt = 0; attempt < 6; attempt++) {
    const upstreamRequest = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers: request.headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    const response = await fetch(upstreamRequest);
    const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
    const location = response.headers.get("Location");

    if (!isRedirect || !location) {
      return response;
    }

    upstreamUrl = new URL(location, upstreamUrl);

    // API routes are read-only GET/HEAD today; normalize 303 redirects safely.
    if (response.status === 303 && request.method !== "HEAD") {
      request = new Request(request.url, { method: "GET", headers: request.headers });
    }
  }

  return Response.json(
    { ok: false, error: "The API origin redirected too many times." },
    { status: 502 }
  );
}

const site = {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      // Keep Vercel as the single source of truth for both pages/assets and API routes.
      return await proxyApiRequest(request, new URL(env.ORIGIN_URL));
    } catch {
      // Retain the last uploaded static assets as an outage fallback.
      const requestUrl = new URL(request.url);
      if (!requestUrl.pathname.startsWith("/api/")) {
        return env.ASSETS.fetch(request);
      }
      return Response.json(
        { ok: false, error: "The application origin is temporarily unavailable." },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }
  },
};

export default withD3Edge(site);
