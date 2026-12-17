export const config = {
  matcher: '/((?!_next/static|_next/image|favicon.ico).*)',
};

export default async function middleware(request: Request) {
  const { createD3Middleware } = await import(
    '@d3-inc/d3-dna-vercel-middleware'
  );

  const handler = createD3Middleware();
  return handler(request);
}
