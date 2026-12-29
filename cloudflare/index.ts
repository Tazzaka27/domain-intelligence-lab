interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return Response.json(
        {
          ok: false,
          error: "API proxy is disabled on isolated Cloudflare Previews. Use the Vercel Preview for API integration tests."
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return env.ASSETS.fetch(request);
  }
};
