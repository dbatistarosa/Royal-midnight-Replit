import { AirportPage } from "@/components/AirportPage";
import { useTr } from "@/lib/i18n";

export default function AirportFLL() {
  const tr = useTr();
  return (
    <AirportPage airport={{
      code: "FLL",
      name: "Fort Lauderdale-Hollywood International Airport",
      title: tr("FLL Airport Car Service – Royal Midnight"),
      description: tr("Private car from Fort Lauderdale airport (FLL) to Las Olas, South Beach, Boca Raton and beyond. See the full price before you book."),
      intro: tr("A private car between Fort Lauderdale-Hollywood International and your hotel, home or cruise ship, at a price you see before you book."),
      notes: [
        { title: tr("Several terminals"), text: tr("FLL has several terminals, each with its own baggage claim. Add your airline and flight number when you book so your chauffeur goes to the right one.") },
        { title: tr("Waiting is included"), text: tr("Pickups at the airport include 60 minutes of waiting, so passport control or a slow baggage belt does not cost you more.") },
        { title: tr("Going to a cruise"), text: tr("Port Everglades is next to the airport. Enter your ship's terminal as the destination, because the port has several entrances.") },
        { title: tr("Early flights"), text: tr("Book ahead and choose a pickup time that leaves room for traffic on I-95 and for airline check-in cut-offs.") },
      ],
      questions: [
        { question: tr("Can I fly into FLL if I am staying in Miami Beach?"), answer: tr("Yes. It is a common trip, and the price list above shows the full cost to South Beach. The drive takes longer than from Miami International, so compare it with your air fare.") },
        { question: tr("Does the price include the airport fee?"), answer: tr("Yes. Every total on this page includes the airport fee, tax and card processing fee.") },
        { question: tr("What if my flight into FLL is late?"), answer: tr("Give us your flight number. Our team can check its status before pickup, and 60 minutes of waiting are included. For a long delay, call or text us so we can move the pickup.") },
      ],
    }} />
  );
}
