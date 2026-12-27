import { tr } from "@/lib/i18n";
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

function drivingTime(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours && `${hours} h`, minutes && `${minutes} min`].filter(Boolean).join(" ");
}

/** Miles and time behind the wheel, or null when no route was planned. */
export function drivingSummary({ estimatedDistance, estimatedDuration }: {
  estimatedDistance: number;
  estimatedDuration: number;
}): string | null {
  if (!estimatedDistance) return null;
  return tr("{0} mi · {1} driving", estimatedDistance, drivingTime(estimatedDuration));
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

/** A whole hourly itinerary measured by road (POST /hourly-route). */
export type HourlyRoute = { miles: number; minutes: number; hoursNeeded: number; milesPerHour: number };

/** Whether a measured itinerary fits the hours chosen, in the customer's words. */
export function hourlyFit(route: HourlyRoute, hours: number): { fits: boolean; hoursNeeded: number; message: string } {
  const included = hours * route.milesPerHour;
  const { hoursNeeded } = route;
  if (route.miles > included) {
    return { fits: false, hoursNeeded, message: tr("This trip is {0} miles in total. {1} hours include {2} miles for the whole trip, so it needs at least {3} hours.", route.miles, hours, included, hoursNeeded) };
  }
  if (route.minutes > hours * 60) {
    return { fits: false, hoursNeeded, message: tr("Driving this trip takes about {0}, so it needs at least {1} hours.", drivingTime(route.minutes), hoursNeeded) };
  }
  return { fits: true, hoursNeeded, message: tr("This trip is {0} of the {1} miles included in {2} hours.", route.miles, included, hours) };
}

/** The itinerary to measure, or null while an address is still being typed.
 *  Every address picked from the list has a comma or is "CODE - Airport". */
export function routeToMeasure(pickup: string, dropoff: string, stops: string[]) {
  const waypoints = stops.map((stop) => stop.trim()).filter(Boolean);
  const chosen = [pickup, dropoff, ...waypoints].every((address) => /,| - /.test(address));
  return chosen && waypoints.length > 0 ? { pickupAddress: pickup, dropoffAddress: dropoff, waypoints } : null;
}

/** Places reachable in the hours booked first; the others stay on the list. */
export function byReach<T extends { hoursNeeded?: number }>(places: T[], hours: number | undefined): T[] {
  const beyond = (place: T) => Number(hours != null && (place.hoursNeeded ?? 0) > hours);
  return [...places].sort((a, b) => beyond(a) - beyond(b));
}
