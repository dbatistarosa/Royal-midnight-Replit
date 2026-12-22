import { useQuery, type QueryClient } from "@tanstack/react-query";
import { getListPricingRulesQueryKey } from "@workspace/api-client-react";
import { API_BASE } from "./constants";

export interface PopularRoute {
  slug: string;
  airport: "FLL" | "MIA" | "PBI";
  to: string;
  address: string;
  miles: number;
  minutes: number;
  /** Full price by vehicle class, tax and every fee included. */
  totals: Record<string, number>;
}

const POPULAR_ROUTES_KEY = ["/api/popular-routes"] as const;

export function usePopularRoutes() {
  return useQuery({
    queryKey: POPULAR_ROUTES_KEY,
    queryFn: async (): Promise<PopularRoute[]> => {
      const res = await fetch(`${API_BASE}/popular-routes`);
      if (!res.ok) throw new Error("Routes are not available");
      return res.json() as Promise<PopularRoute[]>;
    },
    staleTime: 10 * 60 * 1000,
  });
}

/** Prices known when the site was built, written into the page's HTML. */
export interface SiteData {
  pricing?: unknown;
  popularRoutes?: unknown;
}

export const SITE_DATA_ID = "rm-site-data";

/** Fill the cache. In the browser the data is marked old, so it refreshes. */
export function seedSiteData(client: QueryClient, data: SiteData, updatedAt?: number): void {
  if (Array.isArray(data.pricing)) client.setQueryData(getListPricingRulesQueryKey(), data.pricing, { updatedAt });
  if (Array.isArray(data.popularRoutes)) client.setQueryData(POPULAR_ROUTES_KEY, data.popularRoutes, { updatedAt });
}
