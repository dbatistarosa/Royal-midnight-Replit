/**
 * The site's Content-Security-Policy, shared by every host that serves the
 * frontend. vercel.json carries the same string as a static header; the test
 * next to this file fails if the two drift apart (CN-014).
 *
 * img-src lists the hosts the app actually loads images from instead of any
 * https: origin, so injected markup cannot beacon data to an arbitrary host.
 * style-src keeps 'unsafe-inline': Mapbox GL, framer-motion and inline style
 * props depend on it, and script-src stays strict, which is what blocks XSS.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' https://js.stripe.com https://m.stripe.network; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://api.mapbox.com https://*.stripe.com https://www.royalmidnight.com; worker-src 'self' blob:; child-src 'self' blob:; connect-src 'self' https://qpqmefenkleyzwnlleih.supabase.co https://api.mapbox.com https://events.mapbox.com https://api.stripe.com https://maps.stripe.com https://merchant-ui-api.stripe.com https://m.stripe.network https://r.stripe.com https://q.stripe.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io; frame-src https://js.stripe.com https://hooks.stripe.com https://m.stripe.network; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
