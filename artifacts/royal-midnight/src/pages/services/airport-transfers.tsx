import { Plane, CheckCircle2 } from "lucide-react";
import { Link } from "wouter";
import { PageSeo } from "@/components/PageSeo";
import { AIRPORTS } from "@/lib/constants";
import { SCHEMA } from "@/config/schema";
import { useTr } from "@/lib/i18n";

export default function AirportTransfers() {
  const tr = useTr();
  return (
    <div className="py-24">
      <PageSeo
        title={tr("FLL, MIA & PBI Airport Car Service – Royal Midnight")}
        description={tr("Private car to and from Fort Lauderdale (FLL), Miami (MIA) and Palm Beach (PBI) airports. 60 minutes of waiting included on arrivals.")}
        path="/services/airport-transfers"
        schema={SCHEMA.airportTransfers}
      />
      <div className="container mx-auto max-w-6xl px-4">
        <div className="max-w-3xl mb-16">
          <Link href="/services" className="text-primary hover:underline mb-6 inline-block">{tr("← Back to Services")}</Link>
          <h1 className="font-serif text-4xl md:text-6xl mb-6">{tr("Airport Transfers")}</h1>
          <p className="text-xl text-muted-foreground">
            {tr("Impeccable service to and from Miami International (MIA), Fort Lauderdale-Hollywood (FLL), and Palm Beach International (PBI) airports.")}
          </p>
        </div>

        <nav aria-label={tr("Airports")} className="flex flex-wrap gap-4 mb-16">
          {AIRPORTS.map((a) => (
            <Link key={a.value} href={`/airports/${a.value.toLowerCase()}`} className="border border-border hover:border-primary rounded-md px-5 py-3 transition-colors">
              {tr(a.label)}
            </Link>
          ))}
        </nav>

        <div className="grid md:grid-cols-2 gap-12 items-start mb-16">
          <div>
            <h2 className="font-serif text-2xl mb-6">{tr("The Departure Experience")}</h2>
            <p className="text-muted-foreground mb-6">
              {tr("Begin your journey in absolute tranquility. Your chauffeur will arrive exactly 15 minutes before your scheduled departure time, assisting with luggage and ensuring a smooth, stress-free ride to the terminal.")}
            </p>
            
            <h2 className="font-serif text-2xl mb-6 mt-12">{tr("The Arrival Experience")}</h2>
            <p className="text-muted-foreground mb-6">
              {tr("Give us your flight number and our team can check its status before pickup. Your chauffeur will be waiting in the arrivals hall or curbside, ready to provide immediate relief from the chaos of travel.")}
            </p>
          </div>

          <div className="bg-card border border-border p-8 rounded-lg">
            <Plane className="w-12 h-12 text-primary mb-6" />
            <h3 className="font-serif text-2xl mb-6">{tr("Included in every transfer:")}</h3>
            <ul className="space-y-4">
              {[
                "Flight status check when you give us your flight number",
                "60 minutes complimentary wait time for arrivals",
                "Meet & Greet service in arrivals hall",
                "Luggage assistance",
                "Complimentary bottled water",
                "Wi-Fi equipped vehicles"
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <span>{tr(item)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 pt-8 border-t border-border">
              <Link 
                href="/book?service=airport" 
                className="w-full inline-flex items-center justify-center rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 h-11 px-8"
              >
                {tr("Book Airport Transfer")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
