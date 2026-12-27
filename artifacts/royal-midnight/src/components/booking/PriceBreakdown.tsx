import type { QuoteResult } from "@/lib/quoteOutcome";
import { useTr } from "@/lib/i18n";

const round2 = (n: number) => Math.round(n * 100) / 100;
const percent = (rate: number) => `${round2(rate * 100)}%`;

/**
 * Every part of the total on its own line, in the vehicle cards and in the
 * final summary. The quote is priced before add-ons are chosen, so the summary
 * passes the recalculated charges in `fees`.
 */
export function PriceBreakdown({ quote, fees }: {
  quote: QuoteResult;
  fees?: { taxAmount: number; cardProcessingFee: number; extrasTotal: number };
}) {
  const tr = useTr();
  const isFlat = quote.fixedRoutePrice != null;
  const fare = quote.fixedRoutePrice ?? round2(quote.baseFare + quote.distanceCharge + (quote.surgeAdjustment ?? 0));
  const taxAmount = fees?.taxAmount ?? quote.taxAmount;
  const cardFee = fees?.cardProcessingFee ?? quote.cardProcessingFee;
  const lines = [
    { label: isFlat ? tr("Flat route fare") : tr("Fare"), amount: fare, always: true },
    { label: tr("Add-ons"), amount: fees?.extrasTotal ?? 0 },
    { label: tr("Airport fee"), amount: quote.airportFee },
    { label: tr("Florida tax ({0})", percent(quote.taxRate)), amount: taxAmount },
    { label: tr("Card processing ({0})", percent(quote.cardProcessingFeeRate)), amount: cardFee },
  ].filter((line) => line.always || line.amount > 0);

  return (
    <dl className="space-y-3">
      {lines.map((line) => (
        <div key={line.label} className="flex justify-between items-center gap-4">
          <dt className="text-gray-400">{tr(line.label)}</dt>
          {" "}
          <dd className="text-gray-200 font-medium">${line.amount.toFixed(2)}</dd>
        </div>
      ))}
    </dl>
  );
}
