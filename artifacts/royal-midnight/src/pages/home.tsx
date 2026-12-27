import { Link, useLocation } from "wouter";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { floridaCalendarDate, floridaToday } from "@/lib/floridaTime";
import { preloadPages } from "@/lib/lazyPage";
import { useVehicleClasses } from "@/hooks/useVehicleClasses";
import { PlacesAutocomplete } from "@/components/maps/PlacesAutocomplete";
import { VehiclePhoto } from "@/components/VehiclePhoto";
import heroImage from "@/assets/hero-bg.webp";
import interiorImage from "@/assets/interior.webp";
import { PageSeo } from "@/components/PageSeo";
import { useTr } from "@/lib/i18n";

const fieldClass = "w-full bg-white/5 border border-white/10 text-white rounded-none h-12 px-4 text-sm focus:outline-none focus:border-primary [color-scheme:dark]";

export default function Home() {
  const tr = useTr();
  const [, setLocation] = useLocation();
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [passengers, setPassengers] = useState("1");
  const [today, setToday] = useState<string>();
  const { vehicleClasses } = useVehicleClasses();

  // Set after the first render: the page was written on the day it was built.
  useEffect(() => setToday(floridaCalendarDate(floridaToday())), []);

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    const search = new URLSearchParams();
    if (pickup) search.set("pickup", pickup);
    if (dropoff) search.set("dropoff", dropoff);
    if (date) search.set("date", date);
    if (time) search.set("time", time);
    search.set("passengers", passengers);
    setLocation(`/book?${search.toString()}`);
  };

  return (
    <div className="w-full">
      <PageSeo
        title={tr("Black Car Service in South Florida – Royal Midnight")}
        description={tr("Black car service in Miami, Fort Lauderdale and Palm Beach. Airport transfers at FLL, MIA and PBI and hourly chauffeur. See the full price before you book.")}
        path="/"
      />
      {/* Hero Section */}
      <section className="relative min-h-[max(700px,calc(100svh-6rem))] flex items-center py-12">
        <div className="absolute inset-0 z-0">
          <img
            src={heroImage}
            alt={tr("Luxury black sedan at night")}
            className="w-full h-full object-cover object-center opacity-60"
            loading="eager"
            decoding="async"
            fetchPriority="high"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/40 to-black"></div>
        </div>

        <div className="container mx-auto px-4 sm:px-6 relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="max-w-2xl text-left">
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-serif text-white mb-4 md:mb-6 leading-tight animate-in fade-in slide-in-from-bottom-8 duration-1000">
              {tr("Black Car Service in ")}<span className="text-primary italic">{tr("South Florida")}</span>
            </h1>
            <p className="text-xl md:text-2xl font-serif text-white mb-4">{tr("The pinnacle of South Florida transport.")}</p>
            <p className="text-base md:text-lg text-gray-300 mb-6 md:mb-10 max-w-xl leading-relaxed animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-200">
              {tr("Discretion, reliability, and first-class comfort. No surge pricing, no uncertainty. Just flat-rate luxury rides booked in advance.")}
            </p>
          </div>

          {/* Quick Booking Widget */}
          <div className="w-full lg:w-auto lg:flex-shrink-0 max-w-md animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-300">
            <div className="bg-black/80 backdrop-blur-xl border border-white/10 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-50"></div>
              <h3 className="text-xl font-serif text-white mb-6 tracking-widest uppercase">{tr("Reserve a Vehicle")}</h3>
              
              <form onSubmit={handleBook} onFocus={() => void preloadPages("/book")} className="space-y-4">
                <div>
                  <label className="block text-xs uppercase tracking-widest text-gray-400 mb-2">{tr("Pick-up Location")}</label>
                  <PlacesAutocomplete
                    value={pickup}
                    onChange={setPickup}
                    placeholder={tr("Hotel, restaurant, airport or address")}
                    className="w-full bg-white/5 border border-white/10 text-white rounded-none h-12 px-4 text-sm focus:outline-none focus:border-primary placeholder:text-gray-600"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-widest text-gray-400 mb-2">{tr("Drop-off Location")}</label>
                  <PlacesAutocomplete
                    value={dropoff}
                    near={pickup}
                    onChange={setDropoff}
                    placeholder={tr("Hotel, restaurant, airport or address")}
                    className="w-full bg-white/5 border border-white/10 text-white rounded-none h-12 px-4 text-sm focus:outline-none focus:border-primary placeholder:text-gray-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="home-date" className="block text-xs uppercase tracking-widest text-gray-400 mb-2">{tr("Date")}</label>
                    <input id="home-date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
                  </div>
                  <div>
                    <label htmlFor="home-time" className="block text-xs uppercase tracking-widest text-gray-400 mb-2">{tr("Time (Florida)")}</label>
                    <input id="home-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
                  </div>
                </div>
                <div>
                  <label htmlFor="home-passengers" className="block text-xs uppercase tracking-widest text-gray-400 mb-2">{tr("Passengers")}</label>
                  <select id="home-passengers" value={passengers} onChange={(e) => setPassengers(e.target.value)} className={fieldClass}>
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n} className="bg-black">{n}</option>)}
                  </select>
                </div>
                <Button type="submit" className="w-full h-14 mt-4 bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-sm rounded-none">
                  {tr("Get a Quote")}
                </Button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Services / Philosophy */}
      <section className="py-16 md:py-32 bg-black border-t border-white/5 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-1/3 h-full bg-primary/5 blur-[120px] rounded-full pointer-events-none"></div>
        <div className="container mx-auto px-4 sm:px-6 relative z-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-16">
            <div className="text-center md:text-left">
              <h3 className="text-primary text-sm uppercase tracking-widest mb-4">{tr("Discretion")}</h3>
              <h4 className="text-2xl font-serif text-white mb-4">{tr("Silent & Private")}</h4>
              <p className="text-gray-400 leading-relaxed">
                {tr("Our chauffeurs are trained to provide a serene environment. Whether you need to conduct business calls or simply rest, your privacy is our highest priority.")}
              </p>
            </div>
            <div className="text-center md:text-left">
              <h3 className="text-primary text-sm uppercase tracking-widest mb-4">{tr("Reliability")}</h3>
              <h4 className="text-2xl font-serif text-white mb-4">{tr("Always Ahead of Time")}</h4>
              <p className="text-gray-400 leading-relaxed">
                {tr("Your chauffeur plans to arrive 15 minutes early. Airport pickups include 60 minutes of waiting, so a slow baggage belt does not cost you more.")}
              </p>
            </div>
            <div className="text-center md:text-left">
              <h3 className="text-primary text-sm uppercase tracking-widest mb-4">{tr("Transparency")}</h3>
              <h4 className="text-2xl font-serif text-white mb-4">{tr("Flat-Rate Luxury")}</h4>
              <p className="text-gray-400 leading-relaxed">
                {tr("No meters and no surge pricing. You see the total before you pay, with tax, airport and card fees on their own lines.")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Fleet Teaser */}
      <section className="py-16 md:py-32 bg-[#0a0a0a]">
        <div className="container mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-serif text-white mb-4">{tr("An Impeccable Fleet")}</h2>
          <p className="text-gray-400 max-w-2xl mx-auto mb-10 md:mb-16">
            {tr("Meticulously maintained. Perfectly appointed. Choose the vehicle that suits your occasion.")}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 md:gap-8">
            {vehicleClasses.slice(0, 3).map((vehicle) => (
              <div key={vehicle.id} className="group relative overflow-hidden bg-black border border-white/5 aspect-[4/3]">
                <VehiclePhoto
                  src={vehicle.image}
                  alt={tr(vehicle.name)}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-105 transition-all duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"></div>
                <div className="absolute bottom-0 left-0 p-8 text-left w-full">
                  <h3 className="text-2xl font-serif text-white mb-2">{tr(vehicle.name)}</h3>
                  <p className="text-primary text-sm uppercase tracking-widest mb-4">{tr("Up to {0} Passengers{1}", vehicle.passengers, vehicle.onRequest && tr(" · On request"))}</p>
                  <Link href="/book" className="text-white text-sm uppercase tracking-widest border-b border-primary pb-1 hover:text-primary transition-colors inline-block">
                    {vehicle.onRequest ? tr("Request") : tr("Reserve")}
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-16">
            <Button asChild variant="outline" className="border-white/20 text-white hover:bg-white hover:text-black font-medium uppercase tracking-widest text-sm px-10 py-6 rounded-none h-auto">
              <Link href="/fleet">
                {tr("View Entire Fleet")}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Experience Image */}
      <section className="relative h-[600px] flex items-center justify-center">
        <div className="absolute inset-0 z-0">
          <img
            src={interiorImage}
            alt={tr("Luxury interior")}
            className="w-full h-full object-cover opacity-50"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black"></div>
        </div>
        <div className="relative z-10 text-center px-6 max-w-4xl mx-auto">
          <h2 className="text-4xl md:text-6xl font-serif text-white mb-8 italic">{tr("\"The anticipation of the journey should equal the destination.\"")}</h2>
          <Button asChild className="bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-sm px-8 sm:px-12 py-7 rounded-none">
            <Link href="/book">
              {tr("Begin Your Journey")}
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
