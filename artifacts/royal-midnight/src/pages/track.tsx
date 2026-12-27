import { useState, useEffect, useCallback } from "react";
import { useRoute } from "wouter";
import { API_BASE } from "@/lib/constants";
import { formatDistanceToNow } from "@/lib/formatDate";
import { Loader2, MapPin, Navigation, Clock, CheckCircle2 } from "lucide-react";
import { formatFlorida } from "@/lib/floridaTime";
import { useTr } from "@/lib/i18n";

type PublicBooking = {
  id: number;
  status: string;
  passengerName: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupAt: string;
  driverId: number | null;
};

const STATUS_COLORS: Record<string, string> = {
  pending: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  confirmed: "text-primary border-primary/30 bg-primary/10",
  driver_assigned: "text-primary border-primary/30 bg-primary/10",
  on_way: "text-sky-400 border-sky-400/30 bg-sky-400/10",
  on_location: "text-violet-400 border-violet-400/30 bg-violet-400/10",
  in_progress: "text-blue-400 border-blue-400/30 bg-blue-400/10",
  completed: "text-green-400 border-green-400/30 bg-green-400/10",
  cancelled: "text-gray-400 border-gray-400/30 bg-gray-400/10",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting confirmation",
  confirmed: "Booking confirmed",
  driver_assigned: "Chauffeur assigned",
  on_way: "Chauffeur en route",
  on_location: "Chauffeur at pickup",
  in_progress: "Journey in progress",
  completed: "Journey complete",
  cancelled: "Booking cancelled",
};

export default function Track() {
  const tr = useTr();
  const [, params] = useRoute("/track/:token");
  const token = params?.token ?? "";

  const [booking, setBooking] = useState<PublicBooking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);

  const loadBooking = useCallback(async () => {
    if (!token) { setIsLoading(false); return; }
    try {
      const response = await fetch(`${API_BASE}/bookings/track/${encodeURIComponent(token)}`, { cache: "no-store" });
      if (!response.ok) { setBooking(null); return; }
      setBooking(await response.json() as PublicBooking);
      setLastChecked(new Date());
    } catch {
      // Keep the last known status visible during a transient network failure.
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBooking();
    const interval = setInterval(() => void loadBooking(), 15000);
    return () => clearInterval(interval);
  }, [loadBooking]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white font-serif text-2xl">
        {tr("Booking not found.")}
      </div>
    );
  }

  const steps = [
    { key: "confirmed", label: tr("Booking Confirmed"), icon: CheckCircle2 },
    { key: "driver_assigned", label: tr("Chauffeur Assigned"), icon: Clock },
    { key: "en_route", label: tr("Chauffeur En Route"), icon: Navigation },
    { key: "arrived", label: tr("Chauffeur Arrived"), icon: MapPin },
    { key: "completed", label: tr("Journey Complete"), icon: CheckCircle2 },
  ];

  const getStepStatus = (stepIndex: number) => {
    if (booking.status === "completed") return "done";
    if (booking.status === "cancelled") return "cancelled";
    if (booking.status === "in_progress") {
      if (stepIndex <= 3) return "done";
      return "pending";
    }
    if (booking.status === "on_location") {
      if (stepIndex <= 3) return "done";
      return "pending";
    }
    if (booking.status === "on_way") {
      if (stepIndex <= 2) return "done";
      if (stepIndex === 3) return "active";
      return "pending";
    }
    if (stepIndex === 0) return "done";
    if (stepIndex === 1 && booking.driverId) return "done";
    if (stepIndex === 1 && !booking.driverId) return "active";
    return "pending";
  };

  return (
    <div className="min-h-screen bg-[#050505] pt-32 pb-24">
      <div className="container mx-auto px-6 max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-12">
        <div>
          <h1 className="text-3xl font-serif text-white mb-2">{tr("Journey Status")}</h1>
          <p className="text-primary font-mono tracking-widest text-sm mb-12">{tr("RM-{0}", booking.id.toString().padStart(6, "0"))}</p>

          <div className="bg-black border border-white/10 p-8 mb-8">
            <h3 className="text-xs uppercase tracking-widest text-gray-400 mb-6">{tr("Current Status")}</h3>
            <div className={`inline-block px-4 py-2 border uppercase tracking-widest text-xs font-bold mb-6 ${STATUS_COLORS[booking.status] ?? "text-gray-400 border-gray-400/30"}`} aria-live="polite">
              {tr(STATUS_LABELS[booking.status]) ?? tr(booking.status.replaceAll("_", " "))}
            </div>
            {lastChecked && <p className="text-xs text-gray-400 mb-6">{tr("Updates automatically · checked {0} ago", formatDistanceToNow(lastChecked))}</p>}

            <div className="space-y-6 border-t border-white/10 pt-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Scheduled For")}</p>
                <p className="text-white">{formatFlorida(booking.pickupAt, "PPPP 'at' p 'ET'")}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Passenger")}</p>
                <p className="text-white">{booking.passengerName}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Pick-up")}</p>
                <p className="text-white text-sm">{booking.pickupAddress}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest text-gray-400 mb-1">{tr("Drop-off")}</p>
                <p className="text-white text-sm">{booking.dropoffAddress}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-black border border-white/10 p-8 relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-transparent opacity-50"></div>
          <h3 className="text-xl font-serif text-white mb-8">{tr("Timeline")}</h3>

          <div className="relative">
            <div className="absolute left-[15px] top-4 bottom-4 w-[2px] bg-white/10"></div>
            <div className="space-y-8">
              {steps.map((step, idx) => {
                const status = getStepStatus(idx);
                const Icon = step.icon;
                return (
                  <div key={step.key} className="relative flex items-center gap-6">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 transition-colors ${
                      status === "done" ? "bg-primary text-black" :
                      status === "active" ? "bg-black border-2 border-primary text-primary" :
                      "bg-black border border-white/20 text-gray-400"
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className={`text-sm uppercase tracking-widest transition-colors ${
                        status === "done" ? "text-white" :
                        status === "active" ? "text-primary font-bold" :
                        "text-gray-400"
                      }`}>
                        {tr(step.label)}
                      </p>
                      {status === "active" && <p className="text-gray-400 text-xs mt-1 italic">{tr("Waiting for update...")}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
