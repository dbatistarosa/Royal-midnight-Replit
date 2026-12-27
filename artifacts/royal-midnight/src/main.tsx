import { createRoot, hydrateRoot } from "react-dom/client";
import App, { queryClient } from "./App";
import "./index.css";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { initSentry } from "./lib/sentry";
import { startAnalytics } from "./lib/analytics";
import { preloadPages } from "./lib/lazyPage";
import { initLanguage } from "./lib/i18n";
import { seedSiteData, SITE_DATA_ID, type SiteData } from "./lib/siteData";

initSentry();
startAnalytics(import.meta.env.VITE_GA_MEASUREMENT_ID, window.location.pathname);

// No bootstrap token getter on the web build: the session lives in an HttpOnly
// cookie that is sent automatically with same-origin API requests, and is
// deliberately unreadable from JavaScript (CN-014). AuthProvider still
// registers an in-memory getter for the current tab after a fresh login.

const rootEl = document.getElementById("root")!;

// The page was rendered with these prices; start from the same ones so the
// first render matches, then refresh them.
const siteData = document.getElementById(SITE_DATA_ID)?.textContent;
if (siteData) {
  try {
    seedSiteData(queryClient, JSON.parse(siteData) as SiteData, 0);
  } catch {
    /* The page asks the API for them anyway. */
  }
}

// Prerendered pages ship real markup inside #root; load that page's code first
// and hydrate it. Portals get the empty shell.
if (rootEl.hasChildNodes()) {
  // The page was built in English, so attach in English and switch after.
  const hydrate = () => {
    hydrateRoot(rootEl, <App />);
    void initLanguage();
  };
  preloadPages(window.location.pathname).then(hydrate, hydrate);
} else {
  // Nothing on screen yet: load the saved language first, so it never flashes.
  void initLanguage().finally(() => createRoot(rootEl).render(<App />));
}
