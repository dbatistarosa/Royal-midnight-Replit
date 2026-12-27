import { useState, useEffect, useRef, useCallback } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { LayoutDashboard, History, DollarSign, User, Loader2, ChevronDown, ChevronUp, Star, MapPin, Phone, Car, Users, Briefcase, Plane, MessageSquare, Navigation, Route, MapPinCheck, PlayCircle, FlagTriangleRight, Clock, BarChart2, Thermometer, Music, Volume2, Coffee, DoorOpen, Tag, FileText, AlertTriangle, ShieldOff, XCircle, Upload } from "lucide-react";
import { differenceInDays, parseISO, isValid } from "date-fns";
import { format } from "@/lib/formatDate";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useDriverStatus } from "@/contexts/driverStatus";
import { useAuth } from "@/contexts/auth";
import { useSignedDocUrl } from "@/hooks/use-signed-doc-url";
import { API_BASE } from "@/lib/constants";
import { authHeaders } from "@/lib/authHeaders";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { driverNavItems } from "@/config/portalNav";
import { PassengerPreferencesPanel, type PassengerPreferences } from "@/components/PassengerPreferencesPanel";
import { CharterBadge, CharterDetails, TripExtras, type TripExtra } from "@/components/TripExtrasAndCharter";
import { CharterTimer } from "@/components/CharterTimer";
import { TripRouteMap } from "@/components/maps/TripRouteMap";
import { FlightStatusPanel } from "@/components/booking/FlightStatusPanel";
import { formatFlorida } from "@/lib/floridaTime";
import { tr, useTr } from "@/lib/i18n";

const LOCATION_LS_KEY = "rm_driver_location_sharing";


type DocType = "Driver License" | "Vehicle Registration" | "Insurance";
const DOC_TYPES: DocType[] = ["Driver License", "Vehicle Registration", "Insurance"];

type ComplianceDocs = {
  currentExpiries: Record<DocType, string | null>;
  complianceHold: boolean;
};

function daysUntilExpiry(expiry: string | null | undefined): number | null {
  if (!expiry) return null;
  try {
    const d = parseISO(expiry);
    if (!isValid(d)) return null;
    return differenceInDays(d, new Date());
  } catch {
    return null;
  }
}

type DriverAvailability = "available" | "on_break" | "unavailable";
type DisplayStatus = DriverAvailability | "on_duty";

// "on_duty" isn't one of the driver's own manual toggle choices — it's a
// derived, non-selectable override shown whenever they're on_way/on_location/
// in_progress on an active trip, same blue used for it on the admin dispatch map.
const STATUS_CONFIG: Record<DisplayStatus, { label: string; color: string; dot: string; bg: string; border: string }> = {
  available:   { label: "Available",    color: "text-green-400",  dot: "bg-green-400",  bg: "bg-green-400/10",  border: "border-green-400/20" },
  on_break:    { label: "On a Break",   color: "text-amber-400",  dot: "bg-amber-400",  bg: "bg-amber-400/10",  border: "border-amber-400/20" },
  unavailable: { label: "Unavailable",  color: "text-gray-400",   dot: "bg-gray-400",   bg: "bg-gray-400/10",   border: "border-gray-400/20"  },
  on_duty:     { label: "On Duty",      color: "text-blue-400",   dot: "bg-blue-400",   bg: "bg-blue-400/10",   border: "border-blue-400/20"  },
};

type BookingRow = {
  id: number;
  passengerName: string;
  passengerPhone?: string | null;
  pickupAddress: string;
  dropoffAddress: string;
  vehicleClass?: string | null;
  passengers?: number | null;
  luggageCount?: number | null;
  flightNumber?: string | null;
  specialRequests?: string | null;
  priceQuoted?: number | null;
  tipAmount?: number | null;
  status: string;
  pickupAt: string;
  driverEarnings?: number;
  driverFareEarnings?: number;
  driverExtrasEarnings?: number;
  driverOvertimeEarnings?: number;
  extras?: TripExtra[] | null;
  charterMode?: string | null;
  charterHours?: number | null;
  maxMilesPerHour?: number | null;
  hourlyRate?: number | null;
  tripStartedAt?: string | null;
  estimatedDistanceMiles?: number | null;
  estimatedDurationMinutes?: number | null;
  extraCharge?: number | string | null;
  passengerPreferences?: PassengerPreferences | null;
  checklistCompletedAt?: string | null;
  itinerary?: Array<{
    id: number;
    sequence: number;
    kind: "stop" | "final";
    address: string;
    arrivedAt?: string | null;
    departedAt?: string | null;
  }>;
};

type EarningsData = {
  today: number;
  thisWeek: number;
  thisMonth: number;
  totalEarnings: number;
  totalRides: number;
  avgPerRide: number;
  tipsTotal?: number;
  tipsThisWeek?: number;
  tipsToday?: number;
  recentPayouts: { date: string; amount: number; rides: number }[];
};

type Review = {
  id: number;
  rating: number;
  comment: string | null;
  createdAt: string;
};

/** Mirrors the backend's /admin/dispatch definition of "physically on this
 *  trip right now" (bookings.ts's ACTIVE_TRIP_STATUSES additionally includes
 *  "confirmed", which just means assigned — that can be a charter booked for
 *  next week, not the driver being on the road this second). */
const ON_DUTY_STATUSES = ["on_way", "on_location", "in_progress"];

type DashboardTab = "available" | "active_rides" | "in_progress";

const TABS: { key: DashboardTab; label: string }[] = [
  { key: "available",    label: "Available" },
  { key: "active_rides", label: "Active Rides" },
  { key: "in_progress",  label: "In Progress" },
];

const fmt$ = (n: number) => `$${n.toFixed(2)}`;
const labelClass = "text-gray-400 uppercase tracking-widest text-xs block mb-1.5";
const inputClass = "bg-white/5 border-white/10 text-white rounded-none h-11";

// "on_duty" is derived, not a manual choice — kept out of the dropdown list.
const MANUAL_STATUSES: DriverAvailability[] = ["available", "on_break", "unavailable"];

function StatusToggle({ driverId, currentStatus, authHeader, inTrip }: { driverId: number; currentStatus: string; authHeader: string; inTrip: boolean }) {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const [localStatus, setLocalStatus] = useState<DriverAvailability>(
    ["available", "on_break", "unavailable"].includes(currentStatus)
      ? (currentStatus as DriverAvailability)
      : "unavailable"
  );
  const [saving, setSaving] = useState(false);
  const { setDriverRecord } = useDriverStatus();

  // "On duty" overrides the badge while a trip is actively underway — the
  // manual toggle keeps whatever the driver last picked underneath, in case
  // they want a different state queued up for after the trip ends.
  const cfg = inTrip ? STATUS_CONFIG.on_duty : STATUS_CONFIG[localStatus];

  async function setStatus(s: DriverAvailability) {
    if (s === localStatus) { setOpen(false); return; }
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/drivers/${driverId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: authHeader },
        body: JSON.stringify({ status: s }),
      });
      if (res.ok) {
        setLocalStatus(s);
        setDriverRecord(prev => prev ? { ...prev, status: s } : prev);
      }
    } finally {
      setSaving(false);
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        disabled={saving}
        className={`flex items-center gap-2 px-4 py-2 border text-sm font-medium transition-colors ${cfg.bg} ${cfg.border} ${cfg.color}`}
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />}
        {tr(cfg.label)}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-card border border-border shadow-xl min-w-[160px]">
          {MANUAL_STATUSES.map(key => {
            const c = STATUS_CONFIG[key];
            return (
            <button
              key={key}
              onClick={() => setStatus(key)}
              className={`w-full flex items-center gap-2 px-4 py-3 text-sm text-left transition-colors hover:bg-muted/50 ${key === localStatus ? c.color : "text-foreground"}`}
            >
              <span className={`w-2 h-2 rounded-full ${c.dot}`} />
              {tr(c.label)}
            </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LocationShareToggle({ driverId, authHeader }: { driverId: number; authHeader: string }) {
  const tr = useTr();
  const { toast } = useToast();

  // Whether geolocation is actively running in this session.
  // Deliberately NOT initialised from localStorage — iOS Safari requires a
  // user gesture before watchPosition can be called without a permission prompt.
  const [sharing, setSharing] = useState(false);

  // When localStorage says the driver had sharing ON last session, show a one-tap
  // "Resume" banner so we can restart via a user gesture (no permission re-prompt).
  const [pendingResume, setPendingResume] = useState<boolean>(() => {
    try { return localStorage.getItem(LOCATION_LS_KEY) === "true"; } catch { return false; }
  });

  const [geoError, setGeoError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPosRef = useRef<{ lat: number; lng: number } | null>(null);

  const sendLocation = useCallback(async (lat: number, lng: number) => {
    try {
      await fetch(`${API_BASE}/drivers/${driverId}/location`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: authHeader },
        body: JSON.stringify({ lat, lng }),
      });
    } catch {
      // Silently ignore network errors — will retry on next tick
    }
  }, [driverId, authHeader]);

  // Must only be called from a user gesture (click handler) to satisfy iOS Safari.
  const startSharing = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError(tr("Geolocation is not supported by this browser."));
      return;
    }

    const geoOptions: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 };

    watchIdRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        lastPosRef.current = { lat: coords.latitude, lng: coords.longitude };
        void sendLocation(coords.latitude, coords.longitude);
        setGeoError(null);
      },
      (err) => {
        setGeoError(tr(err.message) || tr("Location access denied."));
        setSharing(false);
        localStorage.setItem(LOCATION_LS_KEY, "false");
      },
      geoOptions,
    );

    // Heartbeat every 5 s so dispatch "last updated" stays fresh even when stationary.
    heartbeatRef.current = setInterval(() => {
      if (lastPosRef.current) {
        void sendLocation(lastPosRef.current.lat, lastPosRef.current.lng);
      } else {
        navigator.geolocation.getCurrentPosition(
          ({ coords: c }) => {
            lastPosRef.current = { lat: c.latitude, lng: c.longitude };
            void sendLocation(c.latitude, c.longitude);
          },
          () => {},
          geoOptions,
        );
      }
    }, 5000);
  }, [sendLocation]);

  const stopSharing = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    lastPosRef.current = null;
  }, []);

  // Cleanup only — no auto-start on mount (iOS Safari requires user gesture).
  useEffect(() => {
    return () => stopSharing();
  }, [stopSharing]);

  const enable = () => {
    setPendingResume(false);
    setSharing(true);
    startSharing();
    localStorage.setItem(LOCATION_LS_KEY, "true");
    toast({ title: tr("Location sharing enabled"), description: tr("Your position will update every 5 seconds.") });
  };

  const disable = () => {
    stopSharing();
    setSharing(false);
    setPendingResume(false);
    localStorage.setItem(LOCATION_LS_KEY, "false");
    toast({ title: tr("Location sharing disabled"), description: tr("Dispatch will no longer see your position.") });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      {pendingResume && !sharing ? (
        <button
          onClick={enable}
          className="flex items-center gap-2 px-4 py-2 border border-amber-400/30 bg-amber-400/10 text-amber-400 text-sm font-medium transition-colors hover:border-amber-400/60"
          title={tr("Tap to resume location sharing")}
        >
          <MapPin className="w-4 h-4" />
          {tr("Tap to Resume Sharing")}
        </button>
      ) : sharing ? (
        <button
          onClick={disable}
          className="flex items-center gap-2 px-4 py-2 border border-blue-500/20 bg-blue-500/10 text-blue-400 text-sm font-medium transition-colors"
          title={tr("Disable location sharing")}
        >
          <MapPin className="w-4 h-4" />
          {tr("Sharing Location · 5s")}
        </button>
      ) : (
        <button
          onClick={enable}
          className="flex items-center gap-2 px-4 py-2 border border-white/10 bg-white/5 text-muted-foreground text-sm font-medium transition-colors hover:text-white"
          title={tr("Enable location sharing")}
        >
          <MapPin className="w-4 h-4" />
          {tr("Share Location")}
        </button>
      )}
      {geoError && <span className="text-xs text-red-400 max-w-[200px] text-right">{tr(geoError)}</span>}
    </div>
  );
}

function vehicleLabel(vc?: string | null) {
  if (vc === "business") return tr("Business Class Sedan");
  if (vc === "suv") return tr("Premium SUV");
  return vc ?? "—";
}

function BookingDetailPanel({ booking, showEarnings }: { booking: BookingRow; showEarnings?: boolean }) {
  const tr = useTr();
  const routeStops = [...(booking.itinerary ?? [])]
    .filter(item => item.kind === "stop")
    .sort((a, b) => a.sequence - b.sequence)
    .map(item => item.address);
  return (
    <div className="mt-4 pt-4 border-t border-white/8 space-y-3">
      <TripRouteMap
        pickupAddress={booking.pickupAddress}
        dropoffAddress={booking.dropoffAddress}
        stops={routeStops}
      />
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {booking.vehicleClass && (
          <div className="flex items-start gap-2">
            <Car className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Vehicle")}</p>
              <p className="text-xs text-gray-300">{tr(vehicleLabel(booking.vehicleClass))}</p>
            </div>
          </div>
        )}
        {booking.passengers != null && (
          <div className="flex items-start gap-2">
            <Users className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Passengers")}</p>
              <p className="text-xs text-gray-300">{booking.passengers}</p>
            </div>
          </div>
        )}
        {booking.luggageCount != null && (
          <div className="flex items-start gap-2">
            <Briefcase className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Luggage")}</p>
              <p className="text-xs text-gray-300">{booking.luggageCount} {booking.luggageCount === 1 ? tr("bag") : tr("bags")}</p>
            </div>
          </div>
        )}
        {booking.passengerPhone && (
          <div className="flex items-start gap-2">
            <Phone className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Phone")}</p>
              <p className="text-xs text-gray-300">{booking.passengerPhone}</p>
            </div>
          </div>
        )}
        {booking.flightNumber && (
          <div className="col-span-full">
            <FlightStatusPanel bookingId={booking.id} flightNumber={booking.flightNumber} />
          </div>
        )}
        {showEarnings && booking.driverEarnings != null && (
          <div className="flex items-start gap-2">
            <DollarSign className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-widest text-gray-400">{tr("Your Earnings")}</p>
              <p className="text-xs text-primary font-semibold">${booking.driverEarnings.toFixed(2)}</p>
              {/* Broken down when it is more than just the fare, so the driver
                  can check the number rather than take it on trust. */}
              {(booking.driverExtrasEarnings ?? 0) > 0 && (
                <p className="text-xs text-emerald-400/80">
                  {tr("incl. ${0} add-ons", booking.driverExtrasEarnings!.toFixed(2))}
                </p>
              )}
              {(booking.driverOvertimeEarnings ?? 0) > 0 && (
                <p className="text-xs text-amber-300/80">
                  {tr("incl. ${0} extra time", booking.driverOvertimeEarnings!.toFixed(2))}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {booking.specialRequests && (
        <div className="flex items-start gap-2 pt-1">
          <MessageSquare className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs uppercase tracking-widest text-gray-400 mb-0.5">{tr("Special Requests")}</p>
            <p className="text-xs text-gray-400 italic">{booking.specialRequests}</p>
          </div>
        </div>
      )}
      {/* Shared with the admin passenger screen's "as the driver sees it"
          preview — same component, so the two can never drift apart. */}
      <PassengerPreferencesPanel preferences={booking.passengerPreferences} />
      <CharterDetails booking={booking} audience="driver" />
      {booking.charterMode === "hourly" && (booking.itinerary?.length ?? 0) > 0 && (
        <div className="border border-white/10 bg-white/[0.02] p-3 space-y-2">
          <p className="text-xs uppercase tracking-widest text-primary">{tr("Hourly itinerary")}</p>
          {[...(booking.itinerary ?? [])].sort((a, b) => a.sequence - b.sequence).map(item => (
            <div key={item.id} className="flex items-start gap-2 text-xs">
              <span className={item.arrivedAt ? "text-green-400" : "text-gray-400"}>{item.arrivedAt ? "✓" : "○"}</span>
              <div>
                <span className="text-gray-400 uppercase tracking-wider mr-2">
                  {item.kind === "final" ? tr("Final") : tr("Stop {0}", item.sequence + 1)}
                </span>
                <span className="text-gray-200">{item.address}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <TripExtras extras={booking.extras} audience="driver" />
      {/* Only once the passenger is actually aboard: the clock the customer is
          billed from starts at pickup, not at assignment. */}
      {booking.status === "in_progress" && (
        <CharterTimer
          startedAt={booking.tripStartedAt}
          charterHours={booking.charterHours}
          hourlyRate={booking.hourlyRate}
        />
      )}
    </div>
  );
}

const TRIP_STATUS_BADGE: Record<string, string> = {
  confirmed:   "bg-primary/10 text-primary border-primary/20",
  on_way:      "bg-sky-400/10 text-sky-400 border-sky-400/20",
  on_location: "bg-violet-400/10 text-violet-400 border-violet-400/20",
  in_progress: "bg-blue-400/10 text-blue-400 border-blue-400/20",
};

const CHECKLIST_ITEMS = [
  "Vehicle is clean and detailed",
  "Vehicle is fueled (>¼ tank)",
  "Cabin temperature set to passenger preference",
  "Refreshments / requested amenities prepared",
  "Dress code / uniform is appropriate",
];

function TripActionButton({
  bookingId,
  authHeader,
  currentStatus,
  pickupAt,
  checklistCompletedAt,
  itinerary = [],
  onRefresh,
}: {
  bookingId: number;
  authHeader: string;
  currentStatus: string;
  pickupAt: string;
  checklistCompletedAt?: string | null;
  itinerary?: BookingRow["itinerary"];
  onRefresh: () => void;
}) {
  const tr = useTr();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [, setTick] = useState(0);
  const [showChecklist, setShowChecklist] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [checklistDone, setChecklistDone] = useState(!!checklistCompletedAt);

  // Re-render every 30 s so the countdown / unlock state stays current
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const minsUntilPickup = (new Date(pickupAt).getTime() - Date.now()) / 60_000;
  const onWayDisabled = minsUntilPickup > 60;

  const callEndpoint = async (path: string) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/trip/${path}`, {
        method: "POST",
        headers: { Authorization: authHeader },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: tr("Request failed") })) as { error?: string };
        toast({ title: tr("Error"), description: tr(err.error) ?? tr("Could not update trip status."), variant: "destructive" });
        return;
      }
      const STATUS_SUCCESS: Record<string, string> = {
        "on-way":      tr("Status updated — passenger notified you're on the way."),
        "on-location": tr("Status updated — passenger notified you've arrived."),
        "start":       tr("Trip started. Safe driving!"),
        "complete":    tr("Trip completed. Great job!"),
      };
      toast({ title: tr("Trip updated"), description: tr(STATUS_SUCCESS[path]) ?? tr("Trip status updated.") });
      onRefresh();
    } catch {
      toast({ title: tr("Network error"), description: tr("Could not reach the server. Please try again."), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const callItineraryAction = async (sequence: number, action: "arrive" | "depart") => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/trip/itinerary/${sequence}/${action}`, {
        method: "POST",
        headers: { Authorization: authHeader },
      });
      const body = await res.json().catch(() => ({})) as { error?: string };
      if (!res.ok) {
        toast({ title: tr("Error"), description: tr(body.error) ?? tr("Could not update the itinerary."), variant: "destructive" });
        return;
      }
      toast({ title: action === "arrive" ? tr("Arrival recorded") : tr("Trip resumed"), description: tr("The hourly timer is still running.") });
      onRefresh();
    } finally {
      setLoading(false);
    }
  };

  const submitChecklist = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/trip/checklist`, {
        method: "POST",
        headers: { Authorization: authHeader },
      });
      if (!res.ok) throw new Error("Failed");
      setChecklistDone(true);
      setShowChecklist(false);
      toast({ title: tr("Pre-ride checklist complete"), description: tr("You can now mark yourself On the Way.") });
    } catch {
      toast({ title: tr("Error"), description: tr("Could not save checklist."), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (currentStatus === "confirmed") {
    const minsLabel = onWayDisabled ? tr("{0} min until unlock", Math.ceil(minsUntilPickup - 60)) : null;
    const allChecked = checked.size === CHECKLIST_ITEMS.length;

    if (!checklistDone && showChecklist) {
      return (
        <div className="border border-primary/30 bg-primary/5 p-3 space-y-2">
          <p className="text-xs uppercase tracking-widest text-primary mb-2">{tr("Pre-Ride Checklist")}</p>
          {CHECKLIST_ITEMS.map((item, i) => (
            <label key={i} className="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
              <input
                type="checkbox"
                checked={checked.has(i)}
                onChange={() => setChecked(prev => {
                  const next = new Set(prev);
                  if (next.has(i)) next.delete(i); else next.add(i);
                  return next;
                })}
                className="accent-primary w-3.5 h-3.5"
              />
              {tr(item)}
            </label>
          ))}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => void submitChecklist()}
              disabled={!allChecked || loading}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs uppercase tracking-widest bg-primary text-black font-semibold disabled:opacity-40"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              {tr("Confirm & Continue")}
            </button>
            <button onClick={() => setShowChecklist(false)} className="px-3 py-2 text-xs text-muted-foreground border border-white/10">
              {tr("Cancel")}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-1.5">
        {!checklistDone && (
          <button
            onClick={() => setShowChecklist(true)}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs uppercase tracking-widest border border-primary/30 text-primary/80 hover:border-primary hover:text-primary transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />{tr(" Complete Pre-Ride Checklist")}
          </button>
        )}
        {checklistDone && (
          <div className="flex items-center gap-1.5 text-xs text-green-400 justify-center py-1">
            <FlagTriangleRight className="w-3 h-3" />{tr(" Checklist complete")}
          </div>
        )}
        <button
          onClick={() => void callEndpoint("on-way")}
          disabled={loading || onWayDisabled || !checklistDone}
          className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-primary text-black font-semibold hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
          {onWayDisabled ? (
            <span className="flex items-center gap-1.5">
              {tr("On the Way ")}<span className="font-normal opacity-60">({tr(minsLabel)})</span>
            </span>
          ) : !checklistDone ? tr("Complete Checklist First") : tr("On the Way")}
        </button>
      </div>
    );
  }

  if (currentStatus === "on_way") {
    return (
      <button
        onClick={() => void callEndpoint("on-location")}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-sky-500 text-white font-semibold hover:bg-sky-500/90 transition-colors disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPinCheck className="w-3.5 h-3.5" />}
        {tr("Arrived at Location")}
      </button>
    );
  }

  if (currentStatus === "on_location") {
    return (
      <button
        onClick={() => void callEndpoint("start")}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-violet-500 text-white font-semibold hover:bg-violet-500/90 transition-colors disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
        {tr("Start Trip (Passenger In Car)")}
      </button>
    );
  }

  if (currentStatus === "in_progress") {
    const ordered = [...itinerary].sort((a, b) => a.sequence - b.sequence);
    const currentStop = ordered.find(stop => !stop.departedAt);
    if (currentStop && !currentStop.arrivedAt) {
      return (
        <button
          onClick={() => void callItineraryAction(currentStop.sequence, "arrive")}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-violet-600 text-white font-semibold hover:bg-violet-500 transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPinCheck className="w-3.5 h-3.5" />}
          {currentStop.kind === "final" ? tr("Arrived at Final Destination") : tr("Arrived at Stop {0}", currentStop.sequence + 1)}
        </button>
      );
    }
    if (currentStop?.kind === "stop" && currentStop.arrivedAt && !currentStop.departedAt) {
      return (
        <button
          onClick={() => void callItineraryAction(currentStop.sequence, "depart")}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-blue-600 text-white font-semibold hover:bg-blue-500 transition-colors disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
          {tr("Passenger Back in Vehicle — Continue")}
        </button>
      );
    }
    return (
      <button
        onClick={() => void callEndpoint("complete")}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 py-2.5 text-xs uppercase tracking-widest bg-green-600 text-white font-semibold hover:bg-green-600/90 transition-colors disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlagTriangleRight className="w-3.5 h-3.5" />}
        {tr("Complete Trip (Drop Off)")}
      </button>
    );
  }

  return null;
}

function BookingCard({ booking, authHeader, onRefresh }: { booking: BookingRow; authHeader?: string; onRefresh?: () => void }) {
  const tr = useTr();
  const [expanded, setExpanded] = useState(false);
  const hasTripActions = authHeader && onRefresh && ["confirmed", "on_way", "on_location", "in_progress"].includes(booking.status);
  const badgeClass = TRIP_STATUS_BADGE[booking.status] ?? "bg-muted/30 text-muted-foreground border-border";

  return (
    <div className="bg-card border border-border rounded-none p-5">
      <div className="flex justify-between items-start mb-3">
        <div>
          <div className="text-xs text-primary font-medium mb-1 uppercase tracking-widest">#{booking.id}</div>
          <div className="font-medium">{booking.passengerName}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={`text-xs px-2 py-1 border capitalize ${badgeClass}`}>
            {tr(booking.status.replace(/_/g, " "))}
          </span>
          {booking.driverEarnings != null && (
            <span className="text-sm font-semibold text-primary tabular-nums">
              ${booking.driverEarnings.toFixed(2)}
            </span>
          )}
        </div>
      </div>
      <div className="text-sm text-muted-foreground">
        {booking.pickupAddress} → {booking.dropoffAddress}
      </div>
      {booking.pickupAt && (
        <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
          <Clock className="w-3 h-3 flex-shrink-0" />
          {formatFlorida(booking.pickupAt, "MMM d, yyyy 'at' h:mm a")}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        {booking.estimatedDistanceMiles != null && (
          <span className="inline-flex items-center gap-1.5">
            <Route className="w-3.5 h-3.5 text-primary" />
            {tr("{0} miles", booking.estimatedDistanceMiles.toFixed(1))}
          </span>
        )}
        {booking.estimatedDurationMinutes != null && (
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-primary" />
            {tr("About {0} min driving", Math.max(1, Math.round(booking.estimatedDurationMinutes)))}
          </span>
        )}
        {booking.charterMode === "hourly" && booking.charterHours != null && (
          <span className="inline-flex items-center gap-1.5 text-primary">
            <Clock className="w-3.5 h-3.5" />
            {tr("{0} hr service", booking.charterHours)}
          </span>
        )}
      </div>

      {expanded && <BookingDetailPanel booking={booking} />}

      <button
        onClick={() => setExpanded(e => !e)}
        className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs uppercase tracking-widest text-gray-400 hover:text-primary transition-colors py-1.5"
      >
        {expanded ? (
          <><ChevronUp className="w-3 h-3" />{tr(" Hide Details")}</>
        ) : (
          <><ChevronDown className="w-3 h-3" />{tr(" See Details")}</>
        )}
      </button>

      {hasTripActions && (
        <div className="mt-3 pt-3 border-t border-border">
          <TripActionButton
            bookingId={booking.id}
            authHeader={authHeader}
            currentStatus={booking.status}
            pickupAt={booking.pickupAt}
            checklistCompletedAt={(booking as BookingRow).checklistCompletedAt}
            itinerary={booking.itinerary}
            onRefresh={onRefresh}
          />
        </div>
      )}
    </div>
  );
}

type DriverVehicle = {
  id: number;
  make: string | null;
  model: string | null;
  year: string | null;
  color: string | null;
  isDefault: boolean;
  regPlate: string | null;
  vehicleClass: string | null;
  passengerCapacity: number | null;
  luggageCapacity: number | null;
};

function AvailableRideCard({
  booking,
  authHeader,
  driverId,
  onAccepted,
  onRejected,
}: {
  booking: BookingRow;
  authHeader: string;
  driverId?: number;
  onAccepted: (b: BookingRow) => void;
  onRejected: (id: number) => void;
}) {
  const tr = useTr();
  const [accepting, setAccepting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [vehicles, setVehicles] = useState<DriverVehicle[] | null>(null);
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const { toast } = useToast();

  const vehicleFitsTrip = (vehicle: DriverVehicle) =>
    (vehicle.vehicleClass === booking.vehicleClass ||
      (vehicle.vehicleClass === "suv" && booking.vehicleClass === "business")) &&
    (vehicle.passengerCapacity ?? 0) >= (booking.passengers ?? 1) &&
    (vehicle.luggageCapacity ?? 0) >= (booking.luggageCount ?? 0);

  const doAccept = async (vehicleId?: number) => {
    setAccepting(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${booking.id}/accept`, {
        method: "POST",
        headers: { Authorization: authHeader, "Content-Type": "application/json" },
        body: vehicleId != null ? JSON.stringify({ vehicleId }) : undefined,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: tr("Failed to accept") })) as { error?: string };
        toast({ title: tr("Could not accept ride"), description: tr(err.error) ?? tr("Please try again."), variant: "destructive" });
        return;
      }
      const updated = await res.json() as BookingRow;
      toast({ title: tr("Ride accepted"), description: tr("Trip #{0} is now yours.", booking.id) });
      onAccepted(updated);
    } finally {
      setAccepting(false);
    }
  };

  const handleAccept = async () => {
    if (!driverId) { await doAccept(); return; }
    // Lazy-load vehicles on first accept click
    if (vehicles === null) {
      const r = await fetch(`${API_BASE}/drivers/${driverId}/vehicles`, { headers: { Authorization: authHeader } });
      const data: DriverVehicle[] = r.ok ? await r.json() : [];
      const compatible = data.filter(vehicleFitsTrip);
      setVehicles(compatible);
      if (compatible.length === 0) {
        toast({
          title: tr("No compatible vehicle"),
          description: tr("Register a vehicle in this category with enough passenger and luggage capacity before accepting this trip."),
          variant: "destructive",
        });
        return;
      }
      if (compatible.length > 1) {
        const def = compatible.find(v => v.isDefault);
        setSelectedVehicleId(def?.id ?? compatible[0]?.id ?? null);
        setShowVehiclePicker(true);
        return;
      }
      await doAccept(compatible[0]?.id);
      return;
    }
    if (vehicles.length > 1) {
      setShowVehiclePicker(true);
      return;
    }
    await doAccept(vehicles[0]?.id);
  };

  return (
    <div className="bg-card border border-border rounded-none p-5">
      <div className="flex justify-between items-start mb-3">
        <div>
          <div className="text-xs text-primary font-medium mb-1 uppercase tracking-widest">#{booking.id}</div>
          <div className="font-medium">{booking.passengerName}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="text-xs px-2 py-1 bg-primary/10 text-primary border border-primary/20">
            {tr("Available")}
          </span>
          {booking.driverEarnings != null && (
            <span className="text-sm font-semibold text-primary tabular-nums">
              ${booking.driverEarnings.toFixed(2)}
            </span>
          )}
        </div>
      </div>
      <div className="text-sm text-muted-foreground mb-1">
        <span className="inline-block">{booking.pickupAddress}</span>
        <span className="mx-1.5 text-primary">→</span>
        <span className="inline-block">{booking.dropoffAddress}</span>
      </div>
      {booking.pickupAt && (
        <div className="text-xs text-muted-foreground mt-1">
          {formatFlorida(booking.pickupAt, "MMM d, yyyy 'at' h:mm a")}
        </div>
      )}

      {/* Both are decision information, not detail: an hourly charter is a
          different job from a transfer, and a car seat or a pet decides whether
          this driver can take the trip at all. Neither belongs behind
          "See Details" — and neither was shown anywhere before. */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <CharterBadge booking={booking} />
        {(booking.extras ?? []).map(e => (
          <span
            key={e.id}
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs uppercase tracking-widest border ${
              e.paidToDriver
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                : "border-white/15 bg-white/5 text-gray-400"
            }`}
          >
            {tr(e.name)}{e.quantity > 1 ? ` ×${e.quantity}` : ""}
            {e.paidToDriver && <span className="text-emerald-400/70">+${Number(e.total).toFixed(0)}</span>}
          </span>
        ))}
      </div>

      {expanded && <BookingDetailPanel booking={booking} />}

      <button
        onClick={() => setExpanded(e => !e)}
        className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs uppercase tracking-widest text-gray-400 hover:text-primary transition-colors py-1"
      >
        {expanded ? (
          <><ChevronUp className="w-3 h-3" />{tr(" Hide Details")}</>
        ) : (
          <><ChevronDown className="w-3 h-3" />{tr(" See Details")}</>
        )}
      </button>

      <div className="flex gap-3 pt-3 mt-1 border-t border-border">
        <button
          onClick={() => onRejected(booking.id)}
          className="flex-1 py-2 text-xs uppercase tracking-widest border border-white/20 text-muted-foreground hover:border-red-500/50 hover:text-red-400 transition-colors"
        >
          {tr("Reject")}
        </button>
        <button
          onClick={handleAccept}
          disabled={accepting}
          className="flex-1 py-2 text-xs uppercase tracking-widest bg-primary text-black font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {accepting ? tr("Accepting...") : tr("Accept")}
        </button>
      </div>

      {/* Vehicle picker — shown when driver has multiple registered vehicles */}
      {showVehiclePicker && vehicles && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-card border border-border w-full max-h-[90vh] overflow-y-auto max-w-sm">
            <div className="px-6 py-5 border-b border-border">
              <h3 className="font-serif text-lg">{tr("Which vehicle?")}</h3>
              <p className="text-xs text-muted-foreground mt-1">{tr("Select the vehicle you'll use for this trip.")}</p>
            </div>
            <div className="p-4 space-y-2">
              {vehicles.map(v => (
                <button
                  key={v.id}
                  onClick={() => setSelectedVehicleId(v.id)}
                  className={`w-full text-left px-4 py-3 border text-sm transition-all ${selectedVehicleId === v.id ? "border-primary/50 bg-primary/5 text-white" : "border-white/10 text-muted-foreground hover:border-white/20"}`}
                >
                  {[v.color, v.year, v.make, v.model].filter(Boolean).join(" ") || tr("Vehicle #{0}", v.id)}
                  {v.regPlate && <span className="ml-2 font-mono text-xs text-muted-foreground">({v.regPlate})</span>}
                  {v.isDefault && <span className="ml-2 text-xs text-primary uppercase tracking-widest">{tr("default")}</span>}
                </button>
              ))}
            </div>
            <div className="px-4 pb-5 flex gap-3">
              <button onClick={() => setShowVehiclePicker(false)} className="flex-1 py-2 text-xs uppercase tracking-widest border border-white/20 text-muted-foreground hover:bg-white/5">{tr("Cancel")}</button>
              <button
                onClick={async () => { setShowVehiclePicker(false); await doAccept(selectedVehicleId ?? undefined); }}
                disabled={accepting || selectedVehicleId == null}
                className="flex-1 py-2 text-xs uppercase tracking-widest bg-primary text-black font-semibold hover:bg-primary/90 disabled:opacity-50"
              >
                {accepting ? tr("Accepting...") : tr("Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TabAvailable({ authHeader, driverId, onRideAccepted }: { authHeader: string; driverId?: number; onRideAccepted?: () => void }) {
  const tr = useTr();
  const [trips, setTrips] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrips = () => {
    // ONE request, not two.
    //
    // This used to fetch ?status=pending and ?status=authorized and concatenate
    // the results. But the server treats either value as "the driver wants the
    // open pool" and deliberately ignores the status filter — the pool has to
    // include unassigned corporate bookings, which are "confirmed". So both
    // calls returned the identical full pool and every trip was rendered twice.
    fetch(`${API_BASE}/bookings?status=pending`, { headers: { Authorization: authHeader } })
      .then(r => (r.ok ? (r.json() as Promise<BookingRow[]>) : Promise.resolve([])))
      .then(pool => {
        // Defensive: dedupe by id so this can never come back if the server
        // ever does start returning overlapping sets.
        const byId = new Map<number, BookingRow>();
        for (const b of pool) byId.set(b.id, b);
        const combined = [...byId.values()];
        combined.sort((a, b) => new Date(a.pickupAt).getTime() - new Date(b.pickupAt).getTime());
        setTrips(combined);
      })
      .catch(() => setTrips([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTrips();
  }, [authHeader]);

  const handleAccepted = (_updated: BookingRow) => {
    setTrips(prev => prev.filter(t => t.id !== _updated.id));
    onRideAccepted?.();
  };

  const handleRejected = (id: number) => {
    setTrips(prev => prev.filter(t => t.id !== id));
  };

  if (loading) return <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-32 bg-card/50 animate-pulse border border-border" />)}</div>;

  return trips.length > 0 ? (
    <div className="space-y-3">
      {trips.map(b => (
        <AvailableRideCard
          key={b.id}
          booking={b}
          authHeader={authHeader}
          driverId={driverId}
          onAccepted={handleAccepted}
          onRejected={handleRejected}
        />
      ))}
    </div>
  ) : (
    <div className="bg-card border border-border p-8 text-center text-muted-foreground text-sm">
      {tr("No open trips available right now.")}
    </div>
  );
}

// Active Rides: bookings assigned to this driver that haven't started yet (pending / confirmed)
function TabActiveRides({ driverId, authHeader, refreshKey }: { driverId: number; authHeader: string; refreshKey?: number }) {
  const tr = useTr();
  const [rides, setRides] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRides = useCallback(() => {
    setLoading(true);
    fetch(`${API_BASE}/bookings?driverId=${driverId}`, { headers: { Authorization: authHeader } })
      .then(r => r.ok ? r.json() as Promise<BookingRow[]> : Promise.resolve([]))
      .then(data => setRides(Array.isArray(data) ? data.filter(b => ["pending", "confirmed", "assigned"].includes(b.status)) : []))
      .catch(() => setRides([]))
      .finally(() => setLoading(false));
  }, [driverId, authHeader]);

  useEffect(() => { loadRides(); }, [loadRides, refreshKey]);

  if (loading) return <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-24 bg-card/50 animate-pulse border border-border" />)}</div>;

  return rides.length > 0 ? (
    <div className="space-y-3">
      {rides.map(b => (
        <BookingCard key={b.id} booking={b} authHeader={authHeader} onRefresh={loadRides} />
      ))}
    </div>
  ) : (
    <div className="bg-card border border-border p-8 text-center text-muted-foreground text-sm">{tr("No upcoming rides at this time.")}</div>
  );
}

// In Progress: bookings where the driver has started the trip sequence
function TabInProgress({ driverId, authHeader, refreshKey }: { driverId: number; authHeader: string; refreshKey?: number }) {
  const tr = useTr();
  const [rides, setRides] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRides = useCallback(() => {
    setLoading(true);
    fetch(`${API_BASE}/bookings?driverId=${driverId}`, { headers: { Authorization: authHeader } })
      .then(r => r.ok ? r.json() as Promise<BookingRow[]> : Promise.resolve([]))
      .then(data => setRides(Array.isArray(data) ? data.filter(b => ["on_way", "on_location", "in_progress"].includes(b.status)) : []))
      .catch(() => setRides([]))
      .finally(() => setLoading(false));
  }, [driverId, authHeader]);

  useEffect(() => { loadRides(); }, [loadRides, refreshKey]);

  if (loading) return <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-24 bg-card/50 animate-pulse border border-border" />)}</div>;

  return rides.length > 0 ? (
    <div className="space-y-3">
      {rides.map(b => (
        <BookingCard key={b.id} booking={b} authHeader={authHeader} onRefresh={loadRides} />
      ))}
    </div>
  ) : (
    <div className="bg-card border border-border p-8 text-center text-muted-foreground text-sm">{tr("No trips currently in progress.")}</div>
  );
}

function TabEarnings({ driverId, authHeader }: { driverId: number; authHeader: string }) {
  const tr = useTr();
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/drivers/${driverId}/earnings`, { headers: { Authorization: authHeader } })
      .then(r => r.ok ? r.json() as Promise<EarningsData> : Promise.resolve(null))
      .then(data => setEarnings(data))
      .catch(() => setEarnings(null))
      .finally(() => setLoading(false));
  }, [driverId, authHeader]);

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: tr("Today"), val: earnings?.today ?? 0, accent: true },
          { label: tr("This Week"), val: earnings?.thisWeek ?? 0 },
          { label: tr("This Month"), val: earnings?.thisMonth ?? 0 },
          { label: tr("Avg / Ride"), val: earnings?.avgPerRide ?? 0 },
        ].map(({ label, val, accent }) => (
          <div key={label} className="bg-card border border-border p-5">
            <h3 className="text-muted-foreground text-xs uppercase tracking-widest mb-2">{tr(label)}</h3>
            <div className={`text-3xl font-serif ${accent ? "text-primary" : "text-foreground"}`}>{fmt$(val)}</div>
          </div>
        ))}
      </div>
      {((earnings?.tipsThisWeek ?? 0) > 0 || (earnings?.tipsTotal ?? 0) > 0) && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-card border border-primary/20 p-5">
            <h3 className="text-primary/70 text-xs uppercase tracking-widest mb-2">{tr("Tips This Week")}</h3>
            <div className="text-2xl font-serif text-primary">{fmt$(earnings?.tipsThisWeek ?? 0)}</div>
          </div>
          <div className="bg-card border border-primary/20 p-5">
            <h3 className="text-primary/70 text-xs uppercase tracking-widest mb-2">{tr("Total Tips")}</h3>
            <div className="text-2xl font-serif text-primary">{fmt$(earnings?.tipsTotal ?? 0)}</div>
          </div>
        </div>
      )}
      <div className="bg-card border border-border p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-serif text-lg">{tr("Last 30 Days")}</h2>
          <span className="text-xs text-muted-foreground uppercase tracking-widest">{tr("{0} trips total", earnings?.totalRides ?? 0)}</span>
        </div>
        {earnings?.recentPayouts && earnings.recentPayouts.length > 0 ? (
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={earnings.recentPayouts}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `$${v}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: 0 }}
                  formatter={(val: number) => [`$${val.toFixed(2)}`, tr("Your earnings")]}
                />
                <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-[240px] flex items-center justify-center text-muted-foreground text-sm">{tr("No completed trips in the last 30 days.")}</div>
        )}
      </div>
    </div>
  );
}

function TabStats({ driverId, authHeader, rating, totalRides }: { driverId: number; authHeader: string; rating: number | null; totalRides: number }) {
  const tr = useTr();
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/drivers/${driverId}/earnings`, { headers: { Authorization: authHeader } })
      .then(r => r.ok ? r.json() as Promise<EarningsData> : Promise.resolve(null))
      .then(data => setEarnings(data))
      .catch(() => setEarnings(null))
      .finally(() => setLoading(false));
  }, [driverId, authHeader]);

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const stats = [
    { label: tr("Avg Rating"), value: rating != null ? `${rating.toFixed(2)} / 5` : "—", sub: tr("Overall score") },
    { label: tr("Total Rides"), value: String(totalRides), sub: tr("Completed trips") },
    { label: tr("Total Earnings"), value: fmt$(earnings?.totalEarnings ?? 0), sub: tr("Driver share (all time)") },
    { label: tr("Total Tips"), value: fmt$(earnings?.tipsTotal ?? 0), sub: tr("All-time tip income"), accent: true },
    { label: tr("Avg / Ride"), value: fmt$(earnings?.avgPerRide ?? 0), sub: tr("Commission-based avg") },
    { label: tr("This Month"), value: fmt$(earnings?.thisMonth ?? 0), sub: tr("Current month") },
    { label: tr("This Week"), value: fmt$(earnings?.thisWeek ?? 0), sub: tr("Current week") },
    { label: tr("Tips This Week"), value: fmt$(earnings?.tipsThisWeek ?? 0), sub: tr("Tip income this week"), accent: true },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
      {stats.map(s => (
        <div key={s.label} className={`bg-card border p-6 ${s.accent ? "border-primary/20" : "border-border"}`}>
          <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">{tr(s.label)}</div>
          <div className={`text-2xl font-serif mb-1 ${s.accent ? "text-primary" : ""}`}>{s.value}</div>
          <div className="text-xs text-muted-foreground">{tr(s.sub)}</div>
        </div>
      ))}
    </div>
  );
}

type TripReview = { bookingId: number; rating: number; comment: string | null };

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1,2,3,4,5].map(s => (
        <Star key={s} className={`w-3 h-3 ${s <= rating ? "text-primary fill-primary" : "text-muted-foreground/30"}`} />
      ))}
      <span className="text-xs text-muted-foreground ml-1">{rating}/5</span>
    </div>
  );
}

function TabFinished({ driverId, authHeader }: { driverId: number; authHeader: string }) {
  const tr = useTr();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [reviews, setReviews] = useState<TripReview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE}/bookings?driverId=${driverId}`, { headers: { Authorization: authHeader } })
        .then(r => r.ok ? r.json() as Promise<BookingRow[]> : Promise.resolve([]))
        .then(data => Array.isArray(data) ? data.filter(b => b.status === "completed") : []),
      fetch(`${API_BASE}/reviews?driverId=${driverId}`)
        .then(r => r.ok ? r.json() as Promise<TripReview[]> : Promise.resolve([]))
        .then(data => Array.isArray(data) ? data : []),
    ])
      .then(([trips, revs]) => { setBookings(trips); setReviews(revs); })
      .catch(() => { setBookings([]); setReviews([]); })
      .finally(() => setLoading(false));
  }, [driverId, authHeader]);

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const reviewMap = new Map(reviews.map(r => [r.bookingId, r]));

  return bookings.length > 0 ? (
    <div className="bg-card border border-border rounded-none overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[700px]">
          <thead className="bg-background/50 border-b border-border">
            <tr>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Date")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Passenger")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Route")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs text-right">{tr("Earnings")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs text-right">{tr("Tip")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs text-right">{tr("Total")}</th>
              <th className="px-5 py-3 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Rating")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {bookings.map(b => {
              const review = reviewMap.get(b.id);
              const tip = b.tipAmount != null ? b.tipAmount : 0;
              return (
                <tr key={b.id} className="hover:bg-background/50 transition-colors">
                  <td className="px-5 py-3 whitespace-nowrap">{formatFlorida(b.pickupAt, "MMM d, HH:mm")}</td>
                  <td className="px-5 py-3">{b.passengerName}</td>
                  <td className="px-5 py-3 max-w-[160px] truncate text-muted-foreground" title={tr("{0} to {1}", b.pickupAddress, b.dropoffAddress)}>
                    {b.pickupAddress.split(",")[0]} → {b.dropoffAddress.split(",")[0]}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">{fmt$(b.driverEarnings ?? 0)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {tip > 0 ? <span className="text-primary font-medium">+{fmt$(tip)}</span> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-primary tabular-nums">
                    {fmt$((b.driverEarnings ?? 0) + tip)}
                  </td>
                  <td className="px-5 py-3">
                    {review ? <StarRating rating={review.rating} /> : <span className="text-muted-foreground text-xs">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  ) : (
    <div className="bg-card border border-border p-12 text-center text-muted-foreground">{tr("No finished trips yet.")}</div>
  );
}

function TabProfile({ driverId, authHeader }: { driverId: number; authHeader: string }) {
  const tr = useTr();
  const { driverRecord, refetch } = useDriverStatus();
  const { user } = useAuth();
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [phone, setPhone] = useState(driverRecord?.phone ?? "");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  useEffect(() => {
    if (driverRecord?.phone) setPhone(driverRecord.phone);
  }, [driverRecord?.phone]);

  useEffect(() => {
    fetch(`${API_BASE}/reviews?driverId=${driverId}`)
      .then(r => r.ok ? r.json() as Promise<Review[]> : Promise.resolve([]))
      .then(data => setReviews(Array.isArray(data) ? data : []))
      .catch(() => setReviews([]))
      .finally(() => setReviewsLoading(false));
  }, [driverId]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/drivers/${driverId}/contact`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: authHeader },
        body: JSON.stringify({ phone }),
      });
      if (!res.ok) {
        const err = await res.json() as { error?: string };
        toast({ title: tr("Save failed"), description: tr(err.error) ?? tr("Could not save profile."), variant: "destructive" });
        return;
      }
      toast({ title: tr("Profile updated"), description: tr("Your changes have been saved.") });
      refetch();
    } catch {
      toast({ title: tr("Error"), description: tr("Could not save profile."), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="bg-card border border-border p-7">
        <h2 className="text-sm text-muted-foreground uppercase tracking-widest mb-5">{tr("Account Information")}</h2>
        <div className="space-y-4">
          <div>
            <label className={labelClass}>{tr("Email Address")}</label>
            <Input value={user?.email ?? ""} disabled className={inputClass + " opacity-50"} />
          </div>
          <div>
            <label className={labelClass}>{tr("Full Name")}</label>
            <Input value={driverRecord?.name ?? user?.name ?? ""} disabled className={inputClass + " opacity-50"} />
            <p className="text-xs text-muted-foreground mt-1">{tr("Contact admin to change legal name.")}</p>
          </div>
          <div>
            <label className={labelClass}>{tr("Phone Number")}</label>
            <Input value={phone} onChange={e => setPhone(e.target.value)} className={inputClass} placeholder="+1 (305) 555-0000" />
          </div>
          <div className="pt-2">
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="bg-primary text-black hover:bg-primary/90 rounded-none uppercase tracking-[0.2em] text-xs px-8 h-11"
            >
              {isSaving ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />{tr("Saving...")}</> : tr("Save Changes")}
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border p-7">
        <h2 className="text-sm text-muted-foreground uppercase tracking-widest mb-5">{tr("Performance")}</h2>
        <div className="grid grid-cols-3 gap-4">
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 mb-1">
              <Star className="w-4 h-4 text-primary fill-primary" />
              <span className="text-2xl font-serif">{driverRecord?.rating?.toFixed(1) ?? "—"}</span>
            </div>
            <div className="text-xs text-muted-foreground uppercase tracking-widest">{tr("Rating")}</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-serif mb-1">{driverRecord?.totalRides ?? 0}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-widest">{tr("Total Rides")}</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-serif mb-1 capitalize">{driverRecord?.approvalStatus ?? "—"}</div>
            <div className="text-xs text-muted-foreground uppercase tracking-widest">{tr("Status")}</div>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border p-7">
        <h2 className="text-sm text-muted-foreground uppercase tracking-widest mb-5">{tr("Customer Reviews")}</h2>
        {reviewsLoading ? (
          <div className="space-y-3">{[1,2].map(i => <div key={i} className="h-16 bg-muted/20 animate-pulse" />)}</div>
        ) : reviews.length > 0 ? (
          <div className="space-y-4">
            {reviews.slice(0, 10).map(review => (
              <div key={review.id} className="border border-border/50 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1">
                    {[1,2,3,4,5].map(s => (
                      <Star key={s} className={`w-3.5 h-3.5 ${s <= review.rating ? "text-primary fill-primary" : "text-muted-foreground/30"}`} />
                    ))}
                    <span className="text-xs text-muted-foreground ml-1">{review.rating}/5</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{format(new Date(review.createdAt), "MMM d, yyyy")}</span>
                </div>
                {review.comment && <p className="text-sm text-foreground/80 italic">"{review.comment}"</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{tr("No reviews yet. Complete your first ride to receive feedback.")}</p>
        )}
      </div>
    </div>
  );
}

export default function DriverDashboard() {
  const tr = useTr();
  const { driverRecord, isLoading } = useDriverStatus();
  const { user, token } = useAuth();
  const [activeTab, setActiveTab] = useState<DashboardTab>("available");

  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [upcomingCount, setUpcomingCount] = useState<number | null>(null);
  const [inTrip, setInTrip] = useState(false);
  const [myRidesRefreshKey, setMyRidesRefreshKey] = useState(0);
  const [compliance, setCompliance] = useState<ComplianceDocs | null>(null);
  // Profile photos live in the private bucket and need a signed URL (CN-003).
  // Declared here so the hook runs before any early return below.
  const { url: signedProfilePicUrl } = useSignedDocUrl(driverRecord?.profilePicture ?? null);

  const authHeader = `Bearer ${token ?? ""}`;

  // Load headline stats once driver record is available
  useEffect(() => {
    if (!driverRecord?.id) return;
    // Not gated on `token`: it is memory-only and gone after any reload, and the
    // HttpOnly session cookie is what actually authenticates. Gating on it here
    // is why a refreshed dashboard showed no earnings and no rides until the
    // chauffeur signed out and back in.
    const header = authHeaders(token);

    fetch(`${API_BASE}/drivers/${driverRecord.id}/earnings`, { headers: header })
      .then(r => r.ok ? r.json() as Promise<EarningsData> : Promise.resolve(null))
      .then(data => setEarnings(data))
      .catch(() => setEarnings(null));

    // Load compliance doc expiries for the warning banner
    fetch(`${API_BASE}/drivers/${driverRecord.id}/documents`, { headers: header })
      .then(r => r.ok ? r.json() as Promise<ComplianceDocs> : Promise.resolve(null))
      .then(data => setCompliance(data))
      .catch(() => setCompliance(null));
  }, [driverRecord?.id, token]);

  // Polled separately (not just on mount/refreshKey) because the header's
  // "On Duty" badge needs to flip within seconds of the driver tapping
  // "I'm on my way" / "Arrived" / "Start Trip" inside the tabs below, and
  // those actions don't otherwise notify this header component.
  useEffect(() => {
    if (!driverRecord?.id) return;
    const header = authHeaders(token);

    const loadBookingStatus = () => {
      fetch(`${API_BASE}/bookings?driverId=${driverRecord.id}`, { headers: header })
        .then(r => r.ok ? r.json() as Promise<BookingRow[]> : Promise.resolve([]))
        .then(data => {
          const list = Array.isArray(data) ? data : [];
          const upcoming = list.filter(b => ["pending", "confirmed", "assigned", "on_way", "on_location", "in_progress"].includes(b.status)).length;
          setUpcomingCount(upcoming);
          setInTrip(list.some(b => ON_DUTY_STATUSES.includes(b.status)));
        })
        .catch(() => setUpcomingCount(0));
    };

    loadBookingStatus();
    const interval = setInterval(loadBookingStatus, 15000);
    return () => clearInterval(interval);
  }, [driverRecord?.id, token, myRidesRefreshKey]);

  if (isLoading) {
    return (
      <PortalLayout title={tr("Driver Portal")} navItems={driverNavItems}>
        <div className="flex items-center justify-center py-32">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      </PortalLayout>
    );
  }

  const initials = user?.name?.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() ?? "DR";
  const currentStatus = driverRecord?.status ?? "unavailable";
  // Signed URL — the profile photo lives in the private bucket (CN-003).
  const profilePicUrl = signedProfilePicUrl;
  const normalizedStatus: DriverAvailability = ["available", "on_break", "unavailable"].includes(currentStatus)
    ? (currentStatus as DriverAvailability)
    : "unavailable";

  // Docs expiring within 30 days (but not yet expired)
  const expiringDocs = compliance
    ? DOC_TYPES.filter(dt => {
        const days = daysUntilExpiry(compliance.currentExpiries[dt]);
        return days !== null && days >= 0 && days <= 30;
      })
    : [];

  // Expired docs (for lockout screen detail)
  const expiredDocs = compliance
    ? DOC_TYPES.filter(dt => {
        const days = daysUntilExpiry(compliance.currentExpiries[dt]);
        return days !== null && days < 0;
      })
    : [];

  return (
    <PortalLayout title={tr("Driver Portal")} navItems={driverNavItems}>
      {/* Compliance hold full-page lockout */}
      {compliance?.complianceHold && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center px-6">
          <div className="max-w-lg w-full text-center">
            <div className="w-16 h-16 border border-red-900/40 bg-red-900/20 flex items-center justify-center mx-auto mb-6">
              <ShieldOff className="w-8 h-8 text-red-500" />
            </div>
            <h2 className="text-2xl font-serif text-white mb-2">{tr("Account on Hold")}</h2>
            <p className="text-red-400 text-base font-medium mb-3 leading-relaxed">
              {tr("You can't accept trips because you have documents pending upload.")}
            </p>
            <p className="text-gray-400 text-sm mb-6 leading-relaxed">
              {tr("Hello {0}, your account has been placed on a compliance hold because one or more required documents have expired. You cannot accept new rides until your documents are reviewed and approved.", (user?.name ?? driverRecord?.name ?? tr("Driver")).split(" ")[0])}
            </p>
            {expiredDocs.length > 0 && (
              <div className="bg-red-900/10 border border-red-900/30 p-4 mb-6 text-left space-y-2">
                <p className="text-xs uppercase tracking-widest text-red-500 mb-3">{tr("Expired Documents")}</p>
                {expiredDocs.map(dt => (
                  <div key={dt} className="flex items-center gap-2 text-sm text-gray-300">
                    <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                    {tr(dt)}
                    {compliance.currentExpiries[dt] && (
                      <span className="text-gray-400 text-xs ml-auto">{tr("Expired {0}", compliance.currentExpiries[dt])}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            <a
              href="/driver/documents"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-black text-sm font-semibold uppercase tracking-widest hover:bg-primary/90 transition-colors"
            >
              <Upload className="w-4 h-4" />
              {tr("Upload Documents Now")}
            </a>
            <p className="text-xs text-gray-400 mt-4">
              {tr("Your hold will be lifted once an admin approves your renewed documents.")}
            </p>
          </div>
        </div>
      )}

      {/* Expiry warning banner (≤30 days, not yet expired) */}
      {!compliance?.complianceHold && expiringDocs.length > 0 && (
        <div className="mb-6 border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-2 flex-1">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-amber-300">{tr("Document Expiry Warning")}</p>
              <p className="text-xs text-amber-400/80 mt-0.5">
                {expiringDocs.map(dt => {
                  const days = daysUntilExpiry(compliance!.currentExpiries[dt]);
                  return tr("{0} expires in {1} day{2}", tr(dt), days, days === 1 ? "" : "s");
                }).join(" · ")}
              </p>
            </div>
          </div>
          <a
            href="/driver/documents"
            className="self-start sm:self-auto flex items-center gap-1.5 text-xs uppercase tracking-widest text-amber-400 border border-amber-500/40 px-4 py-2 hover:bg-amber-500/10 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {tr("Upload Now")}
          </a>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 sm:mb-8 gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          {profilePicUrl ? (
            <img
              src={profilePicUrl}
              alt={user?.name ?? tr("Driver")}
              className="w-10 h-10 sm:w-12 sm:h-12 object-cover border border-primary/30 flex-shrink-0"
            />
          ) : (
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-none bg-primary/20 border border-primary/30 flex items-center justify-center text-primary font-serif text-base sm:text-lg flex-shrink-0">
              {initials}
            </div>
          )}
          <div>
            <h1 className="font-serif text-xl sm:text-2xl leading-tight">{user?.name ?? tr("Driver")}</h1>
            <div className="text-xs sm:text-sm text-muted-foreground">
              {tr("{0}{1} rides completed", driverRecord?.rating != null ? `${driverRecord.rating.toFixed(1)} ★ · ` : "", driverRecord?.totalRides ?? 0)}
            </div>
          </div>
        </div>
        {driverRecord && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <LocationShareToggle driverId={driverRecord.id} authHeader={authHeader} />
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="text-xs text-muted-foreground uppercase tracking-widest hidden sm:block">{tr("Status")}</span>
              <StatusToggle driverId={driverRecord.id} currentStatus={normalizedStatus} authHeader={authHeader} inTrip={inTrip} />
            </div>
          </div>
        )}
      </div>

      {!driverRecord ? (
        <div className="bg-card border border-border p-8 text-center text-muted-foreground text-sm">
          {tr("Driver profile not found.")}
        </div>
      ) : (
        <>
          {/* Stats Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-6 sm:mb-8">
            <div className="bg-card border border-border p-5">
              <h3 className="text-muted-foreground text-xs uppercase tracking-widest mb-2">{tr("Today's Earnings")}</h3>
              <div className="text-3xl font-serif text-primary">
                {earnings ? fmt$(earnings.today) : <span className="text-muted-foreground text-xl">—</span>}
              </div>
            </div>
            <div className="bg-card border border-border p-5">
              <h3 className="text-muted-foreground text-xs uppercase tracking-widest mb-2">{tr("Weekly Earnings")}</h3>
              <div className="text-3xl font-serif text-foreground">
                {earnings ? fmt$(earnings.thisWeek) : <span className="text-muted-foreground text-xl">—</span>}
              </div>
            </div>
            <div className="bg-card border border-border p-5">
              <h3 className="text-muted-foreground text-xs uppercase tracking-widest mb-2">{tr("Upcoming Trips")}</h3>
              <div className="text-3xl font-serif text-foreground">
                {upcomingCount != null ? upcomingCount : <span className="text-muted-foreground text-xl">—</span>}
              </div>
            </div>
            <div className="bg-card border border-border p-5">
              <h3 className="text-muted-foreground text-xs uppercase tracking-widest mb-2">{tr("Rating")}</h3>
              <div className="text-3xl font-serif text-foreground">
                {driverRecord.rating != null ? driverRecord.rating.toFixed(1) : "—"}
              </div>
            </div>
          </div>

          {/* Tab Bar */}
          <div className="flex border-b border-border mb-6 overflow-x-auto scrollbar-hide -mx-4 sm:mx-0 px-4 sm:px-0">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`px-4 sm:px-5 py-3 text-xs uppercase tracking-widest font-medium transition-colors border-b-2 -mb-px whitespace-nowrap flex-shrink-0 ${
                  activeTab === key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tr(label)}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === "available" && (
            <TabAvailable
              authHeader={authHeader}
              driverId={driverRecord.id}
              onRideAccepted={() => {
                setMyRidesRefreshKey(k => k + 1);
                setUpcomingCount(c => (c ?? 0) + 1);
                setActiveTab("active_rides");
              }}
            />
          )}
          {activeTab === "active_rides" && <TabActiveRides driverId={driverRecord.id} authHeader={authHeader} refreshKey={myRidesRefreshKey} />}
          {activeTab === "in_progress" && <TabInProgress driverId={driverRecord.id} authHeader={authHeader} refreshKey={myRidesRefreshKey} />}
        </>
      )}
    </PortalLayout>
  );
}
