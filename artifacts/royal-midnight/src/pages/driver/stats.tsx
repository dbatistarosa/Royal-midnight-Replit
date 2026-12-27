import { useState, useEffect } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { LayoutDashboard, History, DollarSign, User, Loader2, BarChart2, FileText, Car } from "lucide-react";
import { useDriverStatus } from "@/contexts/driverStatus";
import { useAuth } from "@/contexts/auth";
import { API_BASE } from "@/lib/constants";
import { authHeaders } from "@/lib/authHeaders";
import { driverNavItems } from "@/config/portalNav";
import { useTr } from "@/lib/i18n";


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

const fmt$ = (n: number) => `$${n.toFixed(2)}`;

export default function DriverStats() {
  const tr = useTr();
  const { driverRecord, isLoading: driverLoading } = useDriverStatus();
  const { token } = useAuth();
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!driverRecord?.id) return;
    setIsLoading(true);
    fetch(`${API_BASE}/drivers/${driverRecord.id}/earnings`, {
      headers: authHeaders(token),
    })
      .then(r => r.ok ? r.json() as Promise<EarningsData> : Promise.resolve(null))
      .then(data => setEarnings(data))
      .catch(() => setEarnings(null))
      .finally(() => setIsLoading(false));
  }, [driverRecord?.id, token]);

  const rating = driverRecord?.rating != null ? parseFloat(String(driverRecord.rating)) : null;
  const totalRides = driverRecord?.totalRides ?? 0;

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
    <PortalLayout title={tr("Driver Portal")} navItems={driverNavItems}>
      <h1 className="font-serif text-2xl sm:text-3xl mb-6 sm:mb-8">{tr("My Stats")}</h1>

      {driverLoading || isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
          {stats.map(s => (
            <div key={s.label} className={`bg-card border p-6 ${s.accent ? "border-primary/20" : "border-border"}`}>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">{tr(s.label)}</div>
              <div className={`text-2xl sm:text-3xl font-serif mb-1 ${s.accent ? "text-primary" : ""}`}>{s.value}</div>
              <div className="text-xs text-muted-foreground">{tr(s.sub)}</div>
            </div>
          ))}
        </div>
      )}
    </PortalLayout>
  );
}
