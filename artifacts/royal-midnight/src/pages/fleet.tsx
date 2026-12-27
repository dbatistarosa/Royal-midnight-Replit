import { useVehicleClasses } from "@/hooks/useVehicleClasses";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VehiclePhoto } from "@/components/VehiclePhoto";
import { PageSeo } from "@/components/PageSeo";
import { useTr } from "@/lib/i18n";

export default function Fleet() {
  const tr = useTr();
  const { vehicleClasses, isLoading } = useVehicleClasses();

  return (
    <div className="min-h-screen bg-black pt-32 pb-24">
      <PageSeo
        title={tr("Our Black Car Fleet – Royal Midnight")}
        description={tr("See the vehicles you can book with Royal Midnight in South Florida, with passenger and luggage capacity for each one.")}
        path="/fleet"
      />
      <div className="container mx-auto px-6">
        <div className="text-center mb-20 max-w-3xl mx-auto">
          <h1 className="text-3xl sm:text-5xl font-serif text-white mb-6">{tr("The Royal Fleet")}</h1>
          <p className="text-gray-400 text-lg leading-relaxed">
            {tr("Our vehicles are more than mere transportation; they are sanctuaries of privacy and comfort. Every vehicle in our fleet is meticulously maintained, featuring deep tinted windows, premium leather interiors, and complimentary amenities.")}
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : (
        <div className="space-y-16 sm:space-y-24 md:space-y-32">
          {vehicleClasses.map((vehicle, idx) => (
            <div 
              key={vehicle.id} 
              className={`flex flex-col md:flex-row items-center gap-8 sm:gap-12 lg:gap-24 ${
                idx % 2 !== 0 ? "md:flex-row-reverse" : ""
              }`}
            >
              <div className="w-full md:w-3/5 relative aspect-video">
                <div className="absolute inset-0 bg-primary/20 blur-3xl -z-10 rounded-full mix-blend-screen transform scale-75"></div>
                <VehiclePhoto
                  src={vehicle.image}
                  alt={tr(vehicle.name)} 
                  className="w-full h-full object-cover border border-white/10"
                  sizes="(min-width: 768px) 60vw, 100vw"
                  width={1408}
                  height={768}
                />
              </div>

              <div className="w-full md:w-2/5">
                <h3 className="text-primary text-sm uppercase tracking-widest mb-4 border-b border-primary/30 pb-2 inline-block">{tr(vehicle.category)}</h3>
                <h2 className="text-2xl sm:text-4xl font-serif text-white mb-4 sm:mb-6">{tr(vehicle.name)}</h2>
                {vehicle.onRequest && (
                  <span className="inline-block text-xs uppercase tracking-widest border border-amber-500/50 text-amber-300 px-2 py-0.5 mb-4">{tr("On request")}</span>
                )}
                <p className="text-gray-400 text-base sm:text-lg mb-6 sm:mb-8 leading-relaxed">
                  {tr("{0} Perfect for airport transfers, executive road shows, or a discreet night out.", tr(vehicle.description))}
                </p>
                
                <div className="grid grid-cols-2 gap-6 mb-10 border-t border-b border-white/10 py-6">
                  <div>
                    <span className="block text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Capacity")}</span>
                    <span className="text-white text-lg">{tr("{0} Passengers", vehicle.passengers)}</span>
                  </div>
                  <div>
                    <span className="block text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Luggage")}</span>
                    <span className="text-white text-lg">{tr("{0} Bags", vehicle.bags)}</span>
                  </div>
                </div>

                <Button asChild className="bg-primary text-black hover:bg-primary/90 font-medium uppercase tracking-widest text-sm px-10 py-6 rounded-none">
                  <Link href={`/book?class=${vehicle.id}`}>
                    {vehicle.onRequest ? tr("Request Vehicle") : tr("Select Vehicle")}
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
