/**
 * Public pages, rendered to HTML at build time and listed in the sitemap.
 * Portals and links that carry a token are not here: vercel.json sends those to
 * app.html, an empty shell that search engines are told to ignore.
 */
export const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/services",
  "/services/airport-transfers",
  "/services/hourly-chauffeur",
  "/services/corporate",
  "/services/events",
  "/airports/fll",
  "/airports/mia",
  "/airports/pbi",
  "/fleet",
  "/pricing",
  "/contact",
  "/faq",
  "/book",
  "/privacy",
  "/terms",
  // A prospective chauffeur reads this before signing up, and an existing one
  // may need to produce it later.
  "/driver-agreement",
  "/driver-app",
  "/driver/onboarding",
];

/** Pages whose HTML includes the vehicles and prices. */
export const ROUTES_WITH_PRICES = new Set(["/", "/fleet", "/pricing", "/airports/fll", "/airports/mia", "/airports/pbi"]);

export const SITE = "https://www.royalmidnight.com";

export function sitemap(routes = PUBLIC_ROUTES) {
  const urls = routes.map((route) => `  <url><loc>${SITE}${route}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
