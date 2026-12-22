export type CharterMode = "route" | "hourly";

/**
 * The address a trip ends at. An hourly round trip ends where it started; any
 * other trip needs its own dropoff, so one left over from a round trip is
 * cleared for the customer to fill in.
 */
export function tripEnd({ charterMode, roundTrip, pickup, dropoff }: {
  charterMode: CharterMode;
  roundTrip: boolean;
  pickup: string;
  dropoff: string;
}): string {
  if (charterMode === "hourly" && roundTrip) return pickup;
  return dropoff === pickup ? "" : dropoff;
}

/** Whether the addresses so far describe a trip back to the pickup. */
export function endsAtPickup(pickup: string, dropoff: string): boolean {
  return !dropoff || dropoff === pickup;
}

/** Miles and time behind the wheel, or null when no route was planned. */
export function drivingSummary({ estimatedDistance, estimatedDuration }: {
  estimatedDistance: number;
  estimatedDuration: number;
}): string | null {
  if (!estimatedDistance) return null;
  const hours = Math.floor(estimatedDuration / 60);
  const minutes = estimatedDuration % 60;
  const time = [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(" ");
  return `${estimatedDistance} mi · ${time} driving`;
}

/** Hourly service is sold to go somewhere and wait, so it always shows a stop
 *  to fill in. A transfer keeps only the stops that were written. */
export function stopsFor(charterMode: CharterMode, stops: string[]): string[] {
  if (charterMode === "hourly") return stops.length > 0 ? stops : [""];
  return stops.filter((stop) => stop.trim());
}

/** An hourly trip that cannot be quoted yet. The server applies the same rule. */
export function missingHourlyStop(charterMode: CharterMode, stops: string[]): boolean {
  return charterMode === "hourly" && !stops.some((stop) => stop.trim().length >= 3);
}
