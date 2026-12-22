import { renderToString } from "react-dom/server";
import App, { queryClient } from "./App";
import { preloadPages } from "./lib/lazyPage";
import { seedSiteData, type SiteData } from "./lib/siteData";

// react-helmet-async only renders <title>/<meta>/<link> inline on React 19 (no
// context capture — see its README's "React 19 SSR note"); scripts/prerender.mjs
// pulls those tags back out of `html` via regex and hoists them into <head> itself.
export async function render(path: string, data: SiteData = {}): Promise<{ html: string }> {
  await preloadPages();
  queryClient.clear();
  seedSiteData(queryClient, data);
  return { html: renderToString(<App ssrPath={path} />) };
}
