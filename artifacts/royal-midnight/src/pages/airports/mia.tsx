import { AirportPage } from "@/components/AirportPage";

export default function AirportMIA() {
  return (
    <AirportPage airport={{
      code: "MIA",
      name: "Miami International Airport",
      title: "MIA Airport Car Service – Royal Midnight",
      description: "Private car from Miami International (MIA) to Brickell, South Beach and all of South Florida. See the full price before you book.",
      intro: "A private car between Miami International and Brickell, Miami Beach or anywhere in South Florida, at a price you see before you book.",
      notes: [
        { title: "A large airport", text: "MIA has one long building split into North, Central and South terminals. Tell us your airline and flight number so your chauffeur waits near your baggage claim." },
        { title: "International arrivals", text: "Passport control and customs can take time. Airport pickups include 60 minutes of waiting." },
        { title: "Going to PortMiami", text: "Enter your cruise terminal as the destination. The port is a short drive from the airport, but its terminals are spread out." },
        { title: "Rush hour", text: "The Dolphin Expressway (836) and I-95 are slow on weekday mornings and evenings. Leave extra time for a departing flight." },
      ],
      questions: [
        { question: "How much is a car from MIA to South Beach?", answer: "The price list above shows the full total for each vehicle, with tax and fees included. Enter your address to see the exact price for your trip." },
        { question: "Will the price go up at rush hour?", answer: "No. We do not use surge pricing. The total you see when you book does not change with traffic." },
        { question: "Can one car take my whole group?", answer: "Each vehicle shows how many passengers and bags it carries. Enter both when you book and you will only see vehicles that fit." },
      ],
    }} />
  );
}
