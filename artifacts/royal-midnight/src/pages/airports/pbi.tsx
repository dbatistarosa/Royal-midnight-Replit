import { AirportPage } from "@/components/AirportPage";
import { useTr } from "@/lib/i18n";

export default function AirportPBI() {
  const tr = useTr();
  return (
    <AirportPage airport={{
      code: "PBI",
      name: "Palm Beach International Airport",
      title: tr("PBI Airport Car Service – Royal Midnight"),
      description: tr("Private car from Palm Beach International (PBI) to Palm Beach, West Palm Beach and Boca Raton. See the full price before you book."),
      intro: tr("A private car between Palm Beach International and Palm Beach, West Palm Beach, Boca Raton or anywhere in South Florida, at a price you see before you book."),
      notes: [
        { title: tr("One terminal"), text: tr("All airlines at PBI share one main terminal, so meeting your chauffeur is simpler than at the larger airports to the south.") },
        { title: tr("Waiting is included"), text: tr("Airport pickups include 60 minutes of waiting from your pickup time.") },
        { title: tr("Close to the island"), text: tr("Palm Beach is a few miles away across the bridges. Bridge openings can add a few minutes, so allow for them before a departing flight.") },
        { title: tr("Private flights"), text: tr("If you arrive at a private terminal, enter its name and address instead of PBI so your chauffeur goes to the right building.") },
      ],
      questions: [
        { question: tr("Is there a minimum for a short trip?"), answer: tr("Short trips are charged the base fare for the vehicle, plus the airport fee, tax and card fee. The price list above shows a full example.") },
        { question: tr("Can you take me from PBI to Miami?"), answer: tr("Yes. We drive anywhere in Florida. Enter both addresses to see the full price.") },
        { question: tr("Can I book a return trip?"), answer: tr("Yes. Book each way as its own trip, so each one has its own time and its own confirmation.") },
      ],
    }} />
  );
}
