import { Link } from "wouter";
import { useVehicleClasses } from "@/hooks/useVehicleClasses";
import { usePopularRoutes, type PopularRoute } from "@/lib/siteData";
import { useTr } from "@/lib/i18n";

/** Full prices for real trips, from the same calculation as the checkout. */
export function PopularRoutes({ airport }: { airport?: PopularRoute["airport"] }) {
  const tr = useTr();
  const { data } = usePopularRoutes();
  const { vehicleClasses } = useVehicleClasses();
  const routes = (Array.isArray(data) ? data : []).filter((r) => !airport || r.airport === airport);
  const classes = vehicleClasses.filter((v) => routes.some((r) => r.totals[v.id] != null));
  if (routes.length === 0 || classes.length === 0) return null;

  return (
    <section aria-labelledby="popular-routes" className="mb-24">
      <h2 id="popular-routes" className="font-serif text-3xl mb-3">
        {airport ? tr("What a ride from {0} costs", airport) : tr("Popular airport trips")}
      </h2>
      <p className="text-muted-foreground mb-8 max-w-2xl">
        {tr("Total for the whole vehicle, one way. Tax, airport fee and card fee are already included.")}
      </p>
      <ul className="border border-border divide-y divide-border rounded-lg overflow-hidden">
        {routes.map((route) => (
          <li key={route.slug} className="bg-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
            <div className="md:flex-1">
              <h3 className="font-medium text-lg">{tr("{0} to {1}", route.airport, route.to)}</h3>
              <p className="text-sm text-muted-foreground">
                {tr("About {0} miles and {1} minutes of driving", Math.round(route.miles), route.minutes)}
              </p>
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              {classes.map((v) => (
                <div key={v.id}>
                  <dt className="text-sm text-muted-foreground">{tr(v.name.trim())}{v.onRequest && tr(" (on request)")}</dt>
                  <dd className="text-xl text-primary font-medium">${route.totals[v.id]?.toFixed(2) ?? "—"}</dd>
                </div>
              ))}
            </dl>
            <Link
              href={`/book?${new URLSearchParams({ pickup: route.airport, dropoff: route.address })}`}
              aria-label={tr("Book {0} to {1}", route.airport, route.to)}
              className="inline-flex items-center justify-center rounded-md text-sm font-medium border border-primary text-primary hover:bg-primary hover:text-primary-foreground h-11 px-6 transition-colors"
            >
              {tr("Book this trip")}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground mt-4">{tr("Your exact address can change the total. You see it before you pay.")}</p>
    </section>
  );
}
