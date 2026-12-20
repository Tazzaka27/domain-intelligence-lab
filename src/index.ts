import { withD3Edge } from "@d3-inc/d3-edge-cloudflare-adapter";

interface Env {
  ASSETS: Fetcher;
  ORIGIN_URL: string;
}

const site = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Keep the existing Vercel API functions as the origin during the first migration stage.
    if (url.pathname.startsWith("/api/")) {
      const origin = new URL(env.ORIGIN_URL);
      url.protocol = origin.protocol;
      url.hostname = origin.hostname;
      url.port = origin.port;
      return fetch(new Request(url.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
};

export default withD3Edge(site);
