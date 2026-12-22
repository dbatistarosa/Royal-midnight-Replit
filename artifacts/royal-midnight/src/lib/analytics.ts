import { withoutSecrets } from "./privateUrl";

/**
 * Google Analytics 4. Off until VITE_GA_MEASUREMENT_ID is set in Vercel. No
 * name, email, phone or address is ever sent, and links that carry a token are
 * sent without it.
 */
type EventName =
  | "view_quote"
  | "select_vehicle"
  | "lead_saved"
  | "begin_checkout"
  | "purchase"
  | "quote_unavailable";
/** Set in this tab when payment starts, so opening the receipt again later, or
 *  from the confirmation email, is not counted as another sale. */
export const PURCHASE_PENDING_KEY = "rm_purchase_pending";

type Params = Record<string, string | number | undefined>;

const PORTALS = /^\/(admin|driver|passenger|corporate|auth)(\/(?!onboarding)|$)/;

let send: ((...args: unknown[]) => void) | null = null;

export function startAnalytics(id: string | undefined, path = "/"): void {
  send = null;
  if (PORTALS.test(path) || !id || !/^G-[A-Z0-9]+$/.test(id)) return;
  const page = window as unknown as { dataLayer?: unknown[] };
  const layer = (page.dataLayer ??= []);
  // gtag.js only reads `arguments` objects, not arrays.
  send = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  send("js", new Date());
  send("config", id, { send_page_view: false });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(script);
}

export function trackPage(path: string): void {
  if (!send || PORTALS.test(path)) return;
  const page_location = window.location.origin + withoutSecrets(path);
  // `set` makes every later event use this address, not the browser's.
  send("set", { page_location, page_referrer: "" });
  send("event", "page_view", { page_location });
}

export function track(name: EventName, params: Params = {}): void {
  send?.("event", name, params);
}
