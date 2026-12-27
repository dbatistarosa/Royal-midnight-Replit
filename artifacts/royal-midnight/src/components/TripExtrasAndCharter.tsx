import { Clock, Gauge, PawPrint, Baby, Wine, Flower2, Package } from "lucide-react";
import { useTr } from "@/lib/i18n";

/**
 * "What kind of trip is this, and what does it need?"
 *
 * Hourly charters looked identical to point-to-point rides on every screen —
 * the driver could not tell a 3-hour charter from an airport run, and neither
 * could the admin or the passenger. And add-ons were stored on every booking
 * since the day extras shipped but returned by no endpoint, so a chauffeur had
 * no way to know a car seat or a pet was expected. That is the one case where
 * not knowing means arriving unable to do the job.
 *
 * One component for all three portals so they cannot drift.
 */

/** Postgres `numeric` reaches the browser as a string whenever a serializer
 *  forgets to parse it. Coerce at the edge so a display component can never be
 *  the thing that crashes a page — this exact mistake took the admin bookings
 *  screen down the first time a real hourly booking existed. */
const n = (v: number | string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const parsed = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(parsed) ? parsed : null;
};

export type TripExtra = {
  id: number;
  name: string;
  category: string;
  quantity: number;
  price: number | string;
  total: number | string;
  paidToDriver: boolean;
};

export type CharterInfo = {
  charterMode?: string | null;
  charterHours?: number | string | null;
  maxMilesPerHour?: number | string | null;
  hourlyRate?: number | string | null;
};

export function isHourly(b: CharterInfo): boolean {
  return b.charterMode === "hourly" && (n(b.charterHours) ?? 0) > 0;
}

/** Included mileage on an hourly charter: the per-hour allowance times the
 *  booked hours. Null when either half is unknown, rather than showing "0 mi"
 *  and implying the passenger may not travel. */
export function includedMiles(b: CharterInfo): number | null {
  if (!isHourly(b)) return null;
  const perHour = n(b.maxMilesPerHour) ?? 30; // the default frozen at booking
  const hours = n(b.charterHours) ?? 0;
  const total = perHour * hours;
  return total > 0 ? total : null;
}

function iconFor(category: string, name: string) {
  const n = name.toLowerCase();
  if (category === "pet" || n.includes("pet")) return PawPrint;
  if (category === "equipment" || n.includes("seat")) return Baby;
  if (n.includes("champagne") || n.includes("wine")) return Wine;
  if (n.includes("flower") || n.includes("bouquet")) return Flower2;
  return Package;
}

/**
 * The hourly-charter badge. Shown wherever a trip is listed so an hourly
 * booking is never mistaken for a transfer.
 */
export function CharterBadge({ booking, className = "" }: { booking: CharterInfo; className?: string }) {
  const tr = useTr();
  if (!isHourly(booking)) return null;
  const hours = n(booking.charterHours)!;
  const miles = includedMiles(booking);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs uppercase tracking-widest border border-primary/30 bg-primary/10 text-primary ${className}`}>
      <Clock className="w-3 h-3" />
      {tr("{0} hr{1} hourly", hours, hours === 1 ? "" : "s")}
      {miles != null && <span className="text-primary/60">{tr("· {0} mi incl.", miles)}</span>}
    </span>
  );
}

/**
 * Charter terms in full. `audience` decides whose money is described: a
 * chauffeur is told what they keep, everyone else is told what it costs.
 */
export function CharterDetails({
  booking,
  audience,
}: {
  booking: CharterInfo;
  audience: "driver" | "admin" | "passenger";
}) {
  const tr = useTr();
  if (!isHourly(booking)) return null;
  const hours = n(booking.charterHours)!;
  const miles = includedMiles(booking);
  const rate = n(booking.hourlyRate);

  return (
    <div className="mt-3 pt-3 border-t border-primary/20">
      <p className="text-xs uppercase tracking-widest text-primary mb-2 flex items-center gap-1.5">
        <Clock className="w-3 h-3" />{tr(" Hourly Charter")}
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div className="flex items-start gap-2">
          <Clock className="w-3.5 h-3.5 text-primary/70 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Booked Time")}</p>
            <p className="text-xs text-gray-300">{tr("{0} hour{1}", hours, hours === 1 ? "" : "s")}</p>
          </div>
        </div>
        {miles != null && (
          <div className="flex items-start gap-2">
            <Gauge className="w-3.5 h-3.5 text-primary/70 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Included Miles")}</p>
              <p className="text-xs text-gray-300">{tr("{0} mi", miles)}</p>
            </div>
          </div>
        )}
      </div>
      <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
        {audience === "driver"
          ? tr("The clock starts when you pick the passenger up. Finishing early changes nothing. Past 20 minutes over, another full hour is charged.")
          : audience === "passenger"
            ? tr("The clock starts at pickup. Finishing early does not reduce the fare. If the vehicle is kept more than 20 minutes past the booked time, another full hour is charged{0}.", rate ? tr(" at ${0}/hr", rate.toFixed(2)) : "")
            : tr("Timer starts at pickup. 20-minute allowance, then billed by the whole hour{0}.", rate ? tr(" at ${0}/hr", rate.toFixed(2)) : "")}
      </p>
    </div>
  );
}

/**
 * The add-ons on a trip. For a chauffeur, the ones they keep are called out —
 * they are paid in full with no commission, and it should be obvious which.
 */
export function TripExtras({
  extras,
  audience,
}: {
  extras: TripExtra[] | null | undefined;
  audience: "driver" | "admin" | "passenger";
}) {
  const tr = useTr();
  if (!extras || extras.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-primary/20">
      <p className="text-xs uppercase tracking-widest text-primary mb-2 flex items-center gap-1.5">
        <Package className="w-3 h-3" />{tr(" Add-ons for this trip")}
      </p>
      <div className="space-y-1.5">
        {extras.map(e => {
          const Icon = iconFor(e.category, e.name);
          return (
            <div key={e.id} className="flex items-center gap-2">
              <Icon className="w-3.5 h-3.5 text-primary/70 flex-shrink-0" />
              <span className="text-xs text-gray-300 flex-1">
                {tr(e.name)}
                {e.quantity > 1 && <span className="text-gray-400"> × {e.quantity}</span>}
              </span>
              {audience === "driver" ? (
                e.paidToDriver ? (
                  <span className="text-xs text-emerald-400">{tr("+${0} to you", (n(e.total) ?? 0).toFixed(2))}</span>
                ) : (
                  <span className="text-[11px] text-gray-400">{tr("included")}</span>
                )
              ) : (
                <span className="text-xs text-gray-400">${(n(e.total) ?? 0).toFixed(2)}</span>
              )}
            </div>
          );
        })}
      </div>
      {audience === "driver" && extras.some(e => e.paidToDriver) && (
        <p className="text-[11px] text-emerald-400/70 mt-2">
          {tr("Add-ons marked “to you” are paid in full — no commission is taken.")}
        </p>
      )}
    </div>
  );
}
