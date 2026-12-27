import { tr } from "@/lib/i18n";
export interface QuoteResult {
  vehicleClass: string;
  baseFare: number;
  includedMiles: number;
  billableMiles: number;
  distanceCharge: number;
  airportFee: number;
  surgeAdjustment: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  cardProcessingFeeRate: number;
  cardProcessingFee: number;
  totalWithTax: number;
  estimatedDistance: number;
  estimatedDuration: number;
  fixedRoutePrice?: number | null;
  fixedRouteId?: number | null;
}

export interface QuoteProblem {
  code: string | null;
  message: string;
}

type RawQuote = Partial<QuoteResult> & { estimatedPrice?: number };

function toQuoteResult(r: RawQuote, vehicleClass: string): QuoteResult {
  const price = r.estimatedPrice ?? 0;
  return {
    vehicleClass: r.vehicleClass ?? vehicleClass,
    baseFare: r.baseFare ?? 0,
    includedMiles: r.includedMiles ?? 0,
    billableMiles: r.billableMiles ?? r.estimatedDistance ?? 0,
    distanceCharge: r.distanceCharge ?? 0,
    airportFee: r.airportFee ?? 0,
    surgeAdjustment: r.surgeAdjustment ?? 0,
    subtotal: r.subtotal ?? price,
    taxRate: r.taxRate ?? 0.07,
    taxAmount: r.taxAmount ?? 0,
    cardProcessingFeeRate: r.cardProcessingFeeRate ?? 0,
    cardProcessingFee: r.cardProcessingFee ?? 0,
    totalWithTax: r.totalWithTax ?? price,
    estimatedDistance: r.estimatedDistance ?? 0,
    estimatedDuration: r.estimatedDuration ?? 0,
    // Flat-rate route fields — without these the whole fixed-price flow
    // (Flat Rate chip, fareSubtotal, auto-applied total) goes dead.
    fixedRoutePrice: r.fixedRoutePrice ?? null,
    fixedRouteId: r.fixedRouteId ?? null,
  };
}

/**
 * Sort one /quote answer per vehicle class into what can be sold now, what can
 * only be requested (we know the price but have no chauffeur free), and — when
 * neither exists — the reason to show.
 */
export function readQuotes(classes: string[], results: ReadonlyArray<PromiseSettledResult<unknown>>) {
  const quotes: Record<string, QuoteResult | null> = {};
  const onRequest: Record<string, QuoteResult> = {};
  let firstProblem: QuoteProblem | null = null;

  results.forEach((result, i) => {
    const vc = classes[i]!;
    if (result.status === "fulfilled") {
      quotes[vc] = toQuoteResult(result.value as RawQuote, vc);
      return;
    }
    quotes[vc] = null;
    const data = (result.reason as { data?: { code?: string; error?: unknown; estimate?: RawQuote } } | null)?.data;
    if (data?.code === "FLEET_CAPACITY_UNAVAILABLE" && data.estimate?.totalWithTax) {
      onRequest[vc] = toQuoteResult(data.estimate, vc);
      return;
    }
    firstProblem ??= {
      code: data?.code ?? null,
      message: typeof data?.error === "string" ? tr(data.error) : tr("We could not get a price right now. Please try again."),
    };
  });

  const somethingToOffer = Object.values(quotes).some(Boolean) || Object.keys(onRequest).length > 0;
  return { quotes, onRequest, problem: somethingToOffer ? null : (firstProblem as QuoteProblem | null) };
}
