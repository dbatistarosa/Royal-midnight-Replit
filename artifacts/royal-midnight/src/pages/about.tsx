import { Building2, Shield, Star, Clock } from "lucide-react";
import { PageSeo } from "@/components/PageSeo";
import { useTr } from "@/lib/i18n";

export default function About() {
  const tr = useTr();
  return (
    <div className="py-24">
      <PageSeo
        title={tr("About Royal Midnight")}
        description={tr("Royal Midnight is a South Florida chauffeur service for airport, hourly and corporate trips in Miami, Fort Lauderdale and Palm Beach.")}
        path="/about"
      />
      <div className="container mx-auto max-w-6xl px-4">
        <div className="text-center mb-16">
          <h1 className="font-serif text-3xl sm:text-4xl md:text-6xl mb-6">{tr("About Royal Midnight")}</h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto">
            {tr("The premier luxury black car service of South Florida. Discreet, impeccable, and always on time.")}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-12 items-center mb-24">
          <div>
            <h2 className="font-serif text-3xl mb-6">{tr("Our Mission")}</h2>
            <p className="text-muted-foreground mb-4">
              {tr("Founded on the principles of uncompromising quality and absolute discretion, Royal Midnight was established to serve the exacting standards of South Florida's elite.")}
            </p>
            <p className="text-muted-foreground">
              {tr("We don't just provide transportation; we provide peace of mind. Every vehicle in our meticulously maintained fleet is a sanctuary, and every chauffeur is a trained professional dedicated to your comfort and security.")}
            </p>
          </div>
          <div className="bg-card border border-border p-8 rounded-lg">
            <h3 className="font-serif text-2xl mb-6 text-primary">{tr("The Royal Standard")}</h3>
            <ul className="space-y-4">
              {[
                "Immaculate late-model luxury vehicles",
                "Professionally trained, background-checked chauffeurs",
                "Strict confidentiality and privacy protocols",
                "60 minutes of waiting included at airports",
                "24/7 dedicated concierge support"
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3">
                  <Star className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <span>{tr(item)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="bg-card border border-border p-8 rounded-lg text-center">
            <Shield className="w-12 h-12 text-primary mx-auto mb-6" />
            <h3 className="font-serif text-xl mb-4">{tr("Uncompromising Safety")}</h3>
            <p className="text-muted-foreground">
              {tr("Rigorous vehicle maintenance schedules and exhaustive chauffeur vetting ensure your journey is always secure.")}
            </p>
          </div>
          <div className="bg-card border border-border p-8 rounded-lg text-center">
            <Clock className="w-12 h-12 text-primary mx-auto mb-6" />
            <h3 className="font-serif text-xl mb-4">{tr("Absolute Punctuality")}</h3>
            <p className="text-muted-foreground">
              {tr("To be early is to be on time. We guarantee arrival 15 minutes prior to your scheduled departure.")}
            </p>
          </div>
          <div className="bg-card border border-border p-8 rounded-lg text-center">
            <Building2 className="w-12 h-12 text-primary mx-auto mb-6" />
            <h3 className="font-serif text-xl mb-4">{tr("Corporate Excellence")}</h3>
            <p className="text-muted-foreground">
              {tr("Dedicated account managers and streamlined billing for our corporate and high-volume clients.")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
