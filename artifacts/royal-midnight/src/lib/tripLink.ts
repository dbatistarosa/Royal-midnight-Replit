import { floridaToday } from "./floridaTime";

export interface TripLink {
  pickup: string;
  dropoff: string;
  date: Date | undefined;
  time: string;
  passengers: number;
  /** Everything needed for a price is in the link. */
  complete: boolean;
}

/** The trip in an address such as /book?pickup=FLL&dropoff=…&date=2026-12-24&time=09:30&passengers=2. */
export function readTripLink(params: URLSearchParams, now: Date = new Date()): TripLink {
  const pickup = params.get("pickup") ?? "";
  const dropoff = params.get("dropoff") ?? "";

  const [, y, m, d] = (/^(\d{4})-(\d{2})-(\d{2})$/.exec(params.get("date") ?? "") ?? []).map(Number);
  const day = y && m && d ? new Date(y, m - 1, d) : undefined;
  const date = day && day.getMonth() === m! - 1 && day >= floridaToday(now) ? day : undefined;

  const asked = params.get("time") ?? "";
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(asked);
  const pax = Number(params.get("passengers"));

  return {
    pickup,
    dropoff,
    date,
    time: validTime ? asked : "12:00",
    passengers: Number.isInteger(pax) && pax >= 1 && pax <= 6 ? pax : 1,
    complete: pickup.length >= 3 && dropoff.length >= 3 && !!date && validTime,
  };
}
