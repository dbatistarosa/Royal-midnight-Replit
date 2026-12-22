import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PriceBreakdown } from "./PriceBreakdown";
import type { QuoteResult } from "@/lib/quoteOutcome";

const quote = {
  vehicleClass: "business", baseFare: 20, distanceCharge: 49.75, surgeAdjustment: 0, airportFee: 10, subtotal: 79.75,
  taxRate: 0.07, taxAmount: 5.58, cardProcessingFeeRate: 0.04, cardProcessingFee: 3.41, totalWithTax: 88.74,
  includedMiles: 8, billableMiles: 19.9, estimatedDistance: 27.9, estimatedDuration: 40,
} as QuoteResult;
const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("PriceBreakdown", () => {
  it("shows tax, airport and card fee as their own lines", () => {
    const shown = text(<PriceBreakdown quote={quote} />);
    expect(shown).toContain("Fare $69.75");
    expect(shown).toContain("Airport fee $10.00");
    expect(shown).toContain("Florida tax (7%) $5.58");
    expect(shown).toContain("Card processing (4%) $3.41");
    expect(shown).not.toMatch(/external fees/i);
  });
  it("uses the amounts recalculated with add-ons", () => {
    const shown = text(<PriceBreakdown quote={quote} fees={{ taxAmount: 6.28, cardProcessingFee: 3.84, extrasTotal: 10 }} />);
    expect(shown).toContain("Add-ons $10.00");
    expect(shown).toContain("$6.28");
    expect(shown).toContain("$3.84");
  });
  it("leaves out charges that do not apply", () => {
    const shown = text(<PriceBreakdown quote={{ ...quote, airportFee: 0, cardProcessingFee: 0 }} />);
    expect(shown).not.toContain("Airport fee");
    expect(shown).not.toContain("Card processing");
  });
});
