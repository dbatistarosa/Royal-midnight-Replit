/** Miles per hour included in an hourly charter, counted over the whole trip:
 *  pickup, every stop and the final destination. */
export const DEFAULT_MAX_MILES_PER_HOUR = 30;

/** Roads are longer than the straight line between two points. */
const ROAD_FACTOR = 1.2;
const METERS_PER_MILE = 1609.344;

export type LngLat = [number, number];

/** Hours to book so both the miles and the driving time of a trip fit. */
export function hoursForTrip(miles: number, minutes: number): number {
  return Math.max(1, Math.ceil(miles / DEFAULT_MAX_MILES_PER_HOUR), Math.ceil(minutes / 60));
}

export function milesBetween(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[1] - a[1]) * rad) / 2) ** 2
    + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

/** Estimated hours to go from the pickup to a place and on to the end of the
 *  trip. An end that is not known yet adds nothing. The chosen itinerary is
 *  always measured by road afterwards. */
export function hoursToVisit(pickup: LngLat, place: LngLat, end: LngLat | null): number {
  return hoursForTrip((milesBetween(pickup, place) + (end ? milesBetween(place, end) : 0)) * ROAD_FACTOR, 0);
}

/** Same, when only the place's distance from the pickup is known. The way on
 *  to the end is then at least the difference between both distances. */
export function hoursAtDistance(metersFromPickup: number, pickup: LngLat, end: LngLat | null): number {
  const out = metersFromPickup / METERS_PER_MILE;
  return hoursForTrip((out + (end ? Math.abs(out - milesBetween(pickup, end)) : 0)) * ROAD_FACTOR, 0);
}
