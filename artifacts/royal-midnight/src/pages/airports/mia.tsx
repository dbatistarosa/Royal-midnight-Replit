import { AirportPage } from "@/components/AirportPage";
import { useTr } from "@/lib/i18n";

export default function AirportMIA() {
  const tr = useTr();
  return (
    <AirportPage airport={{
      code: "MIA",
      name: "Miami International Airport",
      title: tr("MIA Airport Car Service – Royal Midnight"),
      description: tr("Private car from Miami International (MIA) to Brickell, South Beach and all of South Florida. See the full price before you book."),
      intro: tr("A private car between Miami International and Brickell, Miami Beach or anywhere in South Florida, at a price you see before you book."),
      notes: [
        { title: tr("A large airport"), text: tr("MIA has one long building split into North, Central and South terminals. Tell us your airline and flight number so your chauffeur waits near your baggage claim.") },
        { title: tr("International arrivals"), text: tr("Passport control and customs can take time. Airport pickups include 60 minutes of waiting.") },
        { title: tr("Going to PortMiami"), text: tr("Enter your cruise terminal as the destination. The port is a short drive from the airport, but its terminals are spread out.") },
        { title: tr("Rush hour"), text: tr("The Dolphin Expressway (836) and I-95 are slow on weekday mornings and evenings. Leave extra time for a departing flight.") },
      ],
      questions: [
        { question: tr("How much is a car from MIA to South Beach?"), answer: tr("The price list above shows the full total for each vehicle, with tax and fees included. Enter your address to see the exact price for your trip.") },
        { question: tr("Will the price go up at rush hour?"), answer: tr("No. We do not use surge pricing. The total you see when you book does not change with traffic.") },
        { question: tr("Can one car take my whole group?"), answer: tr("Each vehicle shows how many passengers and bags it carries. Enter both when you book and you will only see vehicles that fit.") },
      ],
    }} />
  );
}
