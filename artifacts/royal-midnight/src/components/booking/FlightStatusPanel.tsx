import { useState } from "react";
import { Plane, RefreshCw, Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/constants";
import { tr, useTr } from "@/lib/i18n";

type FlightTimes = { scheduled: string | null; estimated: string | null; actual: string | null };

type FlightResponse =
  | {
      available: true;
      status: string;
      airline: string;
      flightNumber: string;
      departure: FlightTimes & { iata: string };
      arrival: FlightTimes & { iata: string; terminal: string | null; gate: string | null };
      delayMinutes: number | null;
      fetchedAt: string;
      stale?: boolean;
      note?: string;
    }
  | { available: false; reason: string; fetchedAt?: string };

const REASONS: Record<string, string> = {
  not_configured: "Flight tracking is not set up.",
  not_found: "No matching flight found for this date. Check the flight number.",
  outside_window: "Live status opens 12 hours before pickup.",
  flight_limit: "Checked the maximum times for this flight; showing the last result.",
  monthly_limit: "Monthly flight-check allowance used up.",
  unavailable: "Flight status is temporarily unavailable.",
  no_flight_number: "No flight number on this booking.",
};

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  active: "In the air",
  landed: "Landed",
  cancelled: "Cancelled",
  diverted: "Diverted",
  incident: "Incident",
  unknown: "Unknown",
};

/** The provider reports airport-local times; show the clock time as given. */
function clock(iso: string | null): string | null {
  if (!iso) return null;
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return null;
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return tr("just now");
  if (mins < 60) return tr("{0} min ago", mins);
  return tr("{0} h ago", Math.round(mins / 60));
}

/**
 * Live flight status, fetched only when someone asks: each check can spend
 * one call of a 100-a-month plan (the server caches and caps them).
 */
export function FlightStatusPanel({ bookingId, flightNumber }: { bookingId: number; flightNumber: string }) {
  const tr = useTr();
  const [data, setData] = useState<FlightResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const check = async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/flight-status`, { credentials: "include" });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as FlightResponse);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const delayed = data?.available && (data.delayMinutes ?? 0) >= 15;
  const bad = data?.available && ["cancelled", "diverted", "incident"].includes(data.status);

  return (
    <div className="border border-white/10 bg-white/[0.02] p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="uppercase tracking-widest text-xs text-gray-400 flex items-center gap-1">
          <Plane className="w-3 h-3 text-primary" />{tr(" Flight {0}", flightNumber)}
        </p>
        <button
          type="button"
          onClick={check}
          disabled={loading}
          className="flex items-center gap-1 text-primary hover:text-primary/80 disabled:opacity-50 uppercase tracking-widest text-xs"
        >
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          {data ? tr("Refresh") : tr("Check flight status")}
        </button>
      </div>

      {error && <p className="mt-2 text-red-400">{tr("Could not load flight status.")}</p>}

      {data && !data.available && (
        <p className="mt-2 text-gray-400">
          {tr(REASONS[data.reason]) ?? tr("Flight status unavailable.")}
          {data.fetchedAt && <span className="text-gray-400">{tr(" · checked {0}", ago(data.fetchedAt))}</span>}
        </p>
      )}

      {data?.available && (
        <div className="mt-2 space-y-1">
          <p className={`font-medium ${bad ? "text-red-400" : delayed ? "text-amber-400" : "text-green-400"}`}>
            {tr(STATUS_LABEL[data.status]) ?? tr(data.status)}
            {delayed && tr(" · {0} min late", data.delayMinutes)}
          </p>
          <p className="text-gray-300">
            {data.departure.iata} → {data.arrival.iata}
            {data.airline && <span className="text-gray-400"> · {data.airline}</span>}
          </p>
          <p className="text-gray-300">
            {tr("Arrives {0}", clock(data.arrival.actual ?? data.arrival.estimated ?? data.arrival.scheduled) ?? "—")}
            {data.arrival.scheduled && (data.arrival.estimated || data.arrival.actual) && (
              <span className="text-gray-400">{tr(" (scheduled {0})", clock(data.arrival.scheduled))}</span>
            )}
          </p>
          {(data.arrival.terminal || data.arrival.gate) && (
            <p className="text-gray-300">
              {data.arrival.terminal && tr("Terminal {0}", data.arrival.terminal)}
              {data.arrival.terminal && data.arrival.gate && " · "}
              {data.arrival.gate && tr("Gate {0}", data.arrival.gate)}
            </p>
          )}
          <p className="text-gray-400">
            {tr("Updated {0}{1}", ago(data.fetchedAt), data.stale && data.note && ` · ${REASONS[data.note] ?? ""}`)}
          </p>
        </div>
      )}
    </div>
  );
}
