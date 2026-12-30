import officialGameReleases from '../../../packages/ui/src/officialGameReleases.json' with { type: 'json' };

const canonicalOrigin = 'https://trainerhub.cc';
const canonicalRedirectHosts = new Set([
  'rehabtrainerhub.pages.dev',
]);

export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (canonicalRedirectHosts.has(url.hostname.toLowerCase())) {
    return Response.redirect(`${canonicalOrigin}/`, 301);
  }
  if (/^\/activities(?:\/|$)/.test(url.pathname)) return Response.redirect(new URL('/', url), 301);
  if (/^\/developer(?:\/|$)/.test(url.pathname)) return Response.redirect(new URL('/about/#contact', url), 301);
  if (/^\/activity-map(?:\/|$)/.test(url.pathname)) return Response.redirect(new URL('/admin/', url), 301);
  // Pages can retain deleted assets for a week; stop migrated assets before next() reads that cache.
  const gameAsset = url.pathname.match(/^\/games\/([^/]+)\/(.+)$/);
  if (gameAsset && Object.hasOwn(officialGameReleases, gameAsset[1]) && gameAsset[2] !== 'index.html') {
    return new Response(null, { status: 410, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } });
  }
  return next();
}

export { canonicalOrigin, canonicalRedirectHosts };
