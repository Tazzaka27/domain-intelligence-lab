import { withD3Edge } from "@d3-inc/d3-edge-cloudflare-adapter";

interface Env {
  ASSETS: Fetcher;
  ORIGIN_URL: string;
}

const site = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestUrl = new URL(request.url);

    // Keep the existing Vercel API functions as the origin during the first migration stage.
    // Follow Vercel's internal deployment redirects at the Worker, so visitors stay on workers.dev.
    if (requestUrl.pathname.startsWith("/api/")) {
      const origin = new URL(env.ORIGIN_URL);
      const upstreamUrl = new URL(requestUrl.pathname + requestUrl.search, origin);
      const upstreamRequest = new Request(upstreamUrl.toString(), request);
      return fetch(upstreamRequest);
    }

    return env.ASSETS.fetch(request);
  },
};

export default withD3Edge(site);
