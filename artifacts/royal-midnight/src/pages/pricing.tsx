import { Link } from "wouter";
import { Loader2 } from "lucide-react";
import { useListPricingRules } from "@workspace/api-client-react";
import { PopularRoutes } from "@/components/PopularRoutes";
import { PageSeo } from "@/components/PageSeo";
import { useTr } from "@/lib/i18n";

export default function Pricing() {
  const tr = useTr();
  const { data, isLoading } = useListPricingRules();

  const tiers = (data ?? [])
    .filter(r => r.isActive && r.vehicleClass && r.name && r.passengers != null)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  return (
    <div className="py-24">
      <PageSeo
        title={tr("Black Car Rates in South Florida – Royal Midnight")}
        description={tr("Full prices for popular airport trips from FLL, MIA and PBI, plus hourly rates. Tax, airport and card fees are included in every total.")}
        path="/pricing"
      />
      <div className="container mx-auto max-w-6xl px-4">
        <div className="text-center mb-16">
          <h1 className="font-serif text-4xl md:text-6xl mb-6">{tr("Transparent Pricing")}</h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            {tr("No surge pricing. Tax, airport fee and card fee are listed line by line before you pay.")}
          </p>
        </div>

        <PopularRoutes />

        <h2 className="font-serif text-3xl mb-8">{tr("How the fare is calculated")}</h2>
        {isLoading ? (
          <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-24">
          {tiers.map((tier) => (
            <div key={tier.id} className="bg-card border border-border rounded-lg p-6 flex flex-col">
              <h3 className="font-serif text-2xl mb-2">{tr(tier.name)}</h3>
              {tier.onRequest && (
                <div><span className="inline-block text-xs uppercase tracking-widest border border-amber-500/50 text-amber-300 px-2 py-0.5 mb-4">{tr("On request")}</span></div>
              )}
              <p className="text-muted-foreground text-sm mb-4">{tr(tier.description)}</p>

              <div className="mb-6 pb-6 border-b border-border">
                <div className="text-3xl font-bold text-primary mb-1">${tier.baseFare.toFixed(0)}</div>
                <div className="text-sm text-muted-foreground">{tr("Base fare{0}", !!tier.includedMiles && tr(", first {0} miles included", tier.includedMiles))}</div>
              </div>

              <div className="space-y-3 mb-8 flex-1 text-sm">
                {tier.hourlyRate != null && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{tr("Hourly:")}</span>
                    <span>${tier.hourlyRate.toFixed(0)}/hr</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{tier.includedMiles ? tr("Each extra mile:") : tr("Per mile:")}</span>
                  <span>${tier.ratePerMile.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{tr("Capacity:")}</span>
                  <span>{tr("Up to {0} passengers", tier.passengers)}</span>
                </div>
              </div>

              <Link
                href={`/book?class=${tier.vehicleClass}`}
                className="w-full inline-flex items-center justify-center rounded-md text-sm font-medium border border-primary text-primary hover:bg-primary hover:text-primary-foreground h-10 transition-colors"
              >
                {tier.onRequest ? tr("Request a Quote") : tr("Book Now")}
              </Link>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
