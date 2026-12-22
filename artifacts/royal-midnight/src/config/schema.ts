const SITE_URL = "https://www.royalmidnight.com";
const BUSINESS_ID = `${SITE_URL}/#business`;

export const airportTransferSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Luxury Airport Transfer Service South Florida",
  provider: { "@id": BUSINESS_ID },
  serviceType: "Black Car Airport Transfer",
  areaServed: ["Fort Lauderdale", "Miami", "Palm Beach", "Boca Raton"],
  description:
    "Flat-rate luxury black car airport transfers to and from Fort Lauderdale-Hollywood International (FLL), Miami International (MIA), and Palm Beach International (PBI). Professional chauffeurs, meet & greet, 60 minutes of waiting included on arrivals, and no surge pricing.",
  offers: {
    "@type": "Offer",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    description: "Full price shown before booking, tax and fees included",
  },
};

export const hourlyChauffeurSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Hourly Chauffeur Service South Florida",
  provider: { "@id": BUSINESS_ID },
  serviceType: "Hourly Chauffeur",
  areaServed: ["Fort Lauderdale", "Miami", "Palm Beach"],
  description:
    "Book a professional chauffeur by the hour for business meetings, events, and full-day transportation across South Florida. Flat hourly rates, no surge pricing.",
  offers: {
    "@type": "Offer",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
};

export const corporateSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Corporate Black Car Service South Florida",
  provider: { "@id": BUSINESS_ID },
  serviceType: "Corporate Executive Transportation",
  areaServed: ["Fort Lauderdale", "Miami", "Palm Beach", "Boca Raton"],
  description:
    "Executive transportation and corporate accounts for South Florida businesses. Centralized billing, dedicated fleet, and professional chauffeurs for executive teams and frequent travelers.",
  offers: {
    "@type": "Offer",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
};

export const eventsSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Special Events Luxury Transportation South Florida",
  provider: { "@id": BUSINESS_ID },
  serviceType: "Event Transportation",
  areaServed: ["Fort Lauderdale", "Miami", "Palm Beach"],
  description:
    "Luxury black car service for weddings, galas, proms, and special occasions in South Florida. Arrive in style with Royal Midnight's professional fleet.",
  offers: {
    "@type": "Offer",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
};

// Single source of truth for FAQ content — rendered visibly on /faq and used to
// generate the FAQPage JSON-LD below, so the two can never say different things.
export const FAQ_ITEMS = [
  {
    question: "How do I book a Royal Midnight ride?",
    answer:
      "You can book online at royalmidnight.com/book in minutes. Simply enter your pickup and dropoff locations, select your date and time, choose a vehicle, and confirm your reservation. You'll receive an email confirmation with full details.",
  },
  {
    question: "What airports does Royal Midnight serve?",
    answer:
      "Royal Midnight provides luxury black car service to and from Fort Lauderdale-Hollywood International (FLL), Miami International (MIA), and Palm Beach International (PBI). Add your flight number when you book so we can check its status before pickup.",
  },
  {
    question: "Is the pricing flat-rate or metered?",
    answer:
      "There is no meter and no surge pricing. You see the total before you pay, with tax, airport fee and card fee on their own lines. For hourly service, extra time you ask for during the trip is charged separately.",
  },
  {
    question: "What is your cancellation policy?",
    answer:
      "Cancellation fees are based on how close to pickup you cancel: 12 or more hours before pickup is a full refund with no fee, 2–12 hours before is a 25% fee (75% refund), and within 2 hours of pickup (including no-shows) is a 100% charge with no refund.",
  },
  {
    question: "How do I find my chauffeur at the airport?",
    answer:
      "Your chauffeur will meet you in the arrivals hall holding a customized digital name sign. For expedited service, curbside pickup is also available upon request.",
  },
  {
    question: "What if my flight is delayed?",
    answer:
      "Add your flight number when you book. Our team can check its status before pickup, and airport pickups include 60 minutes of waiting at no extra charge. If you know about a long delay, call or text us so we can move the pickup.",
  },
  {
    question: "Do you provide child seats?",
    answer:
      "Yes, premium child safety seats can be provided upon request at the time of booking. Please specify the age and weight of the child.",
  },
  {
    question: "Can I make multiple stops?",
    answer:
      "Yes, multiple stops can be arranged. For maximum flexibility with numerous stops, we recommend booking our Hourly Chauffeur service.",
  },
  {
    question: "What areas does Royal Midnight serve?",
    answer:
      "We serve all of South Florida including Miami, Miami Beach, Fort Lauderdale, Boca Raton, West Palm Beach, and surrounding communities, plus long-distance transfers throughout Florida.",
  },
  {
    question: "Do you offer corporate accounts?",
    answer:
      "Yes. Royal Midnight provides dedicated corporate accounts with streamlined invoicing, account management, and priority service. Contact us at support@royalmidnight.com to set up a corporate account.",
  },
];

export const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export const SCHEMA = {
  airportTransfers: [airportTransferSchema],
  hourlyChauffeur: [hourlyChauffeurSchema],
  corporate: [corporateSchema],
  events: [eventsSchema],
  faq: [faqSchema],
};
