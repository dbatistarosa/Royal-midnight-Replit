import { build } from "vite";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PUBLIC_ROUTES, ROUTES_WITH_PRICES, SITE, sitemap } from "./routes.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "dist/public");
const serverOutDir = join(root, "dist/server");

// React 19 renders react-helmet-async's <title>/<meta>/<link>/<script> tags
// inline (no head-context capture in SSR — see entry-server.tsx). Pull them
// back out of the rendered body string and hoist them into <head> ourselves.
const HEAD_TAG_PATTERN = /<title>[\s\S]*?<\/title>|<meta\b[^>]*\/>|<link\b[^>]*\/>|<script type="application\/ld\+json">[\s\S]*?<\/script>/g;

function extractHeadTags(html) {
  const headTags = html.match(HEAD_TAG_PATTERN) ?? [];
  const body = html.replace(HEAD_TAG_PATTERN, "");
  return { headTags, body };
}

// The static template's own <title> and <meta name="description"> (set for the
// homepage, before the <!-- Open Graph --> marker) must be stripped too, or the
// per-page ones extracted below end up duplicating rather than replacing them.
const STATIC_TITLE_PATTERN = /<title>[\s\S]*?<\/title>/;
const STATIC_DESCRIPTION_PATTERN = /<meta\s+name="description"[^>]*>/;
const STATIC_ROBOTS_PATTERN = /<meta\s+name="robots"[^>]*>/;

/** Public data from the live site, or null: the build must not depend on it. */
async function fetchPublic(path) {
  try {
    const res = await fetch(`${process.env.PRERENDER_API ?? SITE}/api${path}`, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`prerender: ${path} is not available (${err.message}); pages will load it in the browser`);
    return null;
  }
}

/** Point the business data at the social profiles saved in Admin > Settings. */
function addProfiles(template, settings) {
  const links = ["social_instagram_url", "social_facebook_url", "social_google_profile_url"]
    .map((key) => settings?.[key])
    .filter((url) => typeof url === "string" && /^https:\/\//.test(url));
  return template.replace('"sameAs": []', () => `"sameAs": ${JSON.stringify(links).replace(/</g, "\\u003c")}`);
}

function splice(template, path, html, data) {
  const ogMarker = "<!-- Open Graph -->";
  const tailMarker = "<!-- Favicon -->";
  const ogIdx = template.indexOf(ogMarker);
  const tailIdx = template.indexOf(tailMarker);
  if (ogIdx === -1 || tailIdx === -1) {
    throw new Error(`prerender: could not find head markers while rendering ${path}`);
  }

  // React hides a page that failed to render behind its loading message.
  if (html.includes("<!--$!-->")) throw new Error(`prerender: ${path} did not render`);
  const { headTags, body } = extractHeadTags(html);
  if (!headTags.some((t) => t.startsWith("<title>"))) {
    throw new Error(`prerender: no <title> found in rendered output for ${path} — PageSeo likely missing`);
  }

  let prefix = template
    .slice(0, ogIdx)
    .replace(STATIC_TITLE_PATTERN, "")
    .replace(STATIC_DESCRIPTION_PATTERN, "");
  if (headTags.some((t) => t.includes('name="robots"'))) prefix = prefix.replace(STATIC_ROBOTS_PATTERN, "");
  const tail = template.slice(tailIdx);
  const withHead = prefix + headTags.join("") + "\n    " + tail;
  // Read by src/main.tsx so the first render matches this HTML.
  const dataTag = data
    ? `\n    <script type="application/json" id="rm-site-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`
    : "";
  return withHead.replace('<div id="root"></div>', () => `<div id="root">${body}</div>${dataTag}`);
}

async function main() {
  const [pricing, popularRoutes, settings] = await Promise.all(
    ["/pricing", "/popular-routes", "/settings/public"].map(fetchPublic),
  );
  const template = addProfiles(await readFile(join(outDir, "index.html"), "utf-8"), settings);

  // Vite's React plugin selects its production JSX runtime from NODE_ENV.
  // This process is the production prerender phase, so make that mode
  // explicit before building the SSR entry.
  process.env.NODE_ENV = "production";
  // Build the SSR entry as a real production bundle. Loading the source entry
  // through Vite's development ModuleRunner can create a second React copy in
  // a pnpm workspace; a production SSR bundle uses one Node module graph.
  await build({
    configFile: join(root, "vite.config.ts"),
    root,
    mode: "production",
    build: {
      ssr: "src/entry-server.tsx",
      outDir: serverOutDir,
      emptyOutDir: true,
      rollupOptions: {
        output: { entryFileNames: "entry-server.js" },
      },
    },
  });

  // No cache-busting query here: the page files import this same address, and
  // under another one they would load a second React.
  const { render } = await import(pathToFileURL(join(serverOutDir, "entry-server.js")).href);

  const siteData = {
    ...(Array.isArray(pricing) && { pricing }),
    ...(Array.isArray(popularRoutes) && popularRoutes.length > 0 && { popularRoutes }),
  };
  const hasData = Object.keys(siteData).length > 0;

  const write = async (file, content) => {
    const outPath = join(outDir, file);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, content, "utf-8");
    console.log(`wrote ${file}`);
  };

  // Portals and private links: no content, and nothing for a search engine.
  await write("app.html", template.replace(STATIC_ROBOTS_PATTERN, '<meta name="robots" content="noindex, nofollow" />'));

  for (const route of PUBLIC_ROUTES) {
    const data = hasData && ROUTES_WITH_PRICES.has(route) ? siteData : undefined;
    const { html } = await render(route, data);
    await write(route === "/" ? "index.html" : `${route.slice(1)}/index.html`, splice(template, route, html, data));
  }

  // Vercel answers with this file, and status 404, when no address matches.
  await write("404.html", splice(template, "/404", (await render("/404")).html));
  await write("sitemap.xml", sitemap());
}

main().catch((err) => {
  console.error("prerender failed:", err);
  process.exit(1);
});
