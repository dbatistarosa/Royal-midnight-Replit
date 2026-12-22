import { AirportPage } from "@/components/AirportPage";

export default function AirportPBI() {
  return (
    <AirportPage airport={{
      code: "PBI",
      name: "Palm Beach International Airport",
      title: "PBI Airport Car Service – Royal Midnight",
      description: "Private car from Palm Beach International (PBI) to Palm Beach, West Palm Beach and Boca Raton. See the full price before you book.",
      intro: "A private car between Palm Beach International and Palm Beach, West Palm Beach, Boca Raton or anywhere in South Florida, at a price you see before you book.",
      notes: [
        { title: "One terminal", text: "All airlines at PBI share one main terminal, so meeting your chauffeur is simpler than at the larger airports to the south." },
        { title: "Waiting is included", text: "Airport pickups include 60 minutes of waiting from your pickup time." },
        { title: "Close to the island", text: "Palm Beach is a few miles away across the bridges. Bridge openings can add a few minutes, so allow for them before a departing flight." },
        { title: "Private flights", text: "If you arrive at a private terminal, enter its name and address instead of PBI so your chauffeur goes to the right building." },
      ],
      questions: [
        { question: "Is there a minimum for a short trip?", answer: "Short trips are charged the base fare for the vehicle, plus the airport fee, tax and card fee. The price list above shows a full example." },
        { question: "Can you take me from PBI to Miami?", answer: "Yes. We drive anywhere in Florida. Enter both addresses to see the full price." },
        { question: "Can I book a return trip?", answer: "Yes. Book each way as its own trip, so each one has its own time and its own confirmation." },
      ],
    }} />
  );
}
