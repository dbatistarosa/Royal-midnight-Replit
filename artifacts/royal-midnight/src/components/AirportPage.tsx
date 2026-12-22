import { Link } from "wouter";
import { PageSeo } from "@/components/PageSeo";
import { PopularRoutes } from "@/components/PopularRoutes";
import type { PopularRoute } from "@/lib/siteData";

export interface AirportInfo {
  code: PopularRoute["airport"];
  name: string;
  title: string;
  description: string;
  intro: string;
  /** What is different about being picked up at this airport. */
  notes: Array<{ title: string; text: string }>;
  questions: Array<{ question: string; answer: string }>;
}

export function AirportPage({ airport }: { airport: AirportInfo }) {
  const path = `/airports/${airport.code.toLowerCase()}`;
  return (
    <div className="py-24">
      <PageSeo
        title={airport.title}
        description={airport.description}
        path={path}
        schema={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: `${airport.code} airport car service`,
          serviceType: "Airport transfer",
          provider: { "@id": "https://www.royalmidnight.com/#business" },
          areaServed: { "@type": "Airport", name: airport.name, iataCode: airport.code },
          description: airport.description,
        }}
      />
      <div className="container mx-auto max-w-5xl px-4">
        <Link href="/services/airport-transfers" className="text-primary hover:underline mb-6 inline-block">&larr; Airport transfers</Link>
        <h1 className="font-serif text-4xl md:text-6xl mb-6">{airport.code} Airport Car Service</h1>
        <p className="text-xl text-muted-foreground max-w-3xl mb-8">{airport.intro}</p>
        <Link
          href={`/book?pickup=${airport.code}`}
          className="inline-flex items-center justify-center rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 h-12 px-8 mb-20"
        >
          See your price from {airport.code}
        </Link>

        <PopularRoutes airport={airport.code} />

        <section className="mb-20">
          <h2 className="font-serif text-3xl mb-8">Pickup at {airport.code}</h2>
          <div className="grid md:grid-cols-2 gap-8">
            {airport.notes.map((note) => (
              <div key={note.title}>
                <h3 className="font-medium text-lg mb-2">{note.title}</h3>
                <p className="text-muted-foreground">{note.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-serif text-3xl mb-8">Questions about {airport.code}</h2>
          <div className="space-y-8">
            {airport.questions.map((q) => (
              <div key={q.question}>
                <h3 className="font-medium text-lg mb-2">{q.question}</h3>
                <p className="text-muted-foreground max-w-3xl">{q.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
