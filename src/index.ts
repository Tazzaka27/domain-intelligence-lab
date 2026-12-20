import { withD3Edge } from "@d3-inc/d3-edge-cloudflare-adapter";

interface Env {
  ASSETS: Fetcher;
  ORIGIN_URL: string;
}

const site = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url);

    // Keep existing Vercel API functions as the origin during the first migration stage.
    if (requestUrl.pathname.startsWith("/api/")) {
      const origin = new URL(env.ORIGIN_URL);
      const upstreamUrl = new URL(requestUrl.pathname + requestUrl.search, origin);

      const upstreamRequest = new Request(upstreamUrl.toString(), request);
      const upstreamResponse = await fetch(upstreamRequest, { redirect: "manual" });

      // Keep same-origin Vercel redirects on the current Worker hostname.
      const headers = new Headers(upstreamResponse.headers);
      const location = headers.get("Location");

      if (location) {
        const redirectUrl = new URL(location, origin);
        if (redirectUrl.origin === origin.origin) {
          redirectUrl.protocol = requestUrl.protocol;
          redirectUrl.host = requestUrl.host;
          headers.set("Location", redirectUrl.toString());
        }
      }

      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};

export default withD3Edge(site);
