import { useState, useEffect } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { DateRangeFilter, type DateRange } from "@/components/DateRangeFilter";
import { generateDriverReportPdf } from "@/lib/generateDriverReportPdf";
import {
  LayoutDashboard, History, DollarSign, User, Loader2, BarChart2, FileText, Car,
  FileDown, Star,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useDriverStatus } from "@/contexts/driverStatus";
import { useAuth } from "@/contexts/auth";
import { API_BASE } from "@/lib/constants";
import { authHeaders } from "@/lib/authHeaders";
import { startOfMonth, endOfMonth } from "date-fns";
import { format } from "@/lib/formatDate";
import { driverNavItems } from "@/config/portalNav";
import { useTr } from "@/lib/i18n";


type EarningsData = {
  totalRides: number;
  avgPerRide: number;
  commissionPct?: number;
  periodEarnings: number;
  periodRides: number;
  periodTips: number;
  recentPayouts: { date: string; amount: number; rides: number }[];
};

const fmt$ = (n: number) => `$${n.toFixed(2)}`;

interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  color?: string;
  borderColor?: string;
}

function StatCard({ label, value, sub, color = "text-foreground", borderColor = "border-border" }: StatCardProps) {
  const tr = useTr();
  return (
    <div className={`bg-card border ${borderColor} rounded-none p-5`}>
      <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">{tr(label)}</p>
      <p className={`text-2xl font-serif font-semibold ${color}`}>{tr(value)}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{tr(sub)}</p>}
    </div>
  );
}

export default function DriverEarnings() {
  const tr = useTr();
  const { driverRecord, isLoading: driverLoading } = useDriverStatus();
  const { token } = useAuth();

  const now = new Date();
  const [dateRange, setDateRange] = useState<DateRange | null>({
    startDate: startOfMonth(now),
    endDate: endOfMonth(now),
  });
  const [earnings, setEarnings] = useState<EarningsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    if (!driverRecord?.id) return;
    setIsLoading(true);
    const params = new URLSearchParams();
    if (dateRange) {
      params.set("startDate", dateRange.startDate.toISOString());
      params.set("endDate", dateRange.endDate.toISOString());
    }
    fetch(`${API_BASE}/drivers/${driverRecord.id}/earnings?${params}`, {
      headers: authHeaders(token),
    })
      .then(r => r.ok ? r.json() as Promise<EarningsData> : Promise.resolve(null))
      .then(data => setEarnings(data))
      .catch(() => setEarnings(null))
      .finally(() => setIsLoading(false));
  }, [driverRecord?.id, token, dateRange]);

  const dateRangeLabel = dateRange
    ? `${format(dateRange.startDate, "MMM d, yyyy")} – ${format(dateRange.endDate, "MMM d, yyyy")}`
    : tr("All Time");

  const commissionPct = earnings?.commissionPct ?? 0.7;
  const periodFareCommission = Math.max(0, (earnings?.periodEarnings ?? 0) - (earnings?.periodTips ?? 0));
  const periodRides = earnings?.periodRides ?? 0;
  const periodAvg = periodRides > 0 ? (earnings?.periodEarnings ?? 0) / periodRides : 0;

  const handleDownloadPdf = async () => {
    if (!earnings) return;
    setPdfLoading(true);
    try {
      await generateDriverReportPdf({
        driverName: driverRecord?.name ?? tr("Driver"),
        dateRangeLabel,
        periodEarnings: earnings.periodEarnings,
        periodTips: earnings.periodTips,
        periodRides: earnings.periodRides,
        commissionPct,
        avgPerRide: periodAvg,
        recentPayouts: earnings.recentPayouts,
      });
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <PortalLayout title={tr("Driver Portal")} navItems={driverNavItems}>
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
        <h1 className="font-serif text-2xl sm:text-3xl">{tr("Earnings")}</h1>
        <button
          onClick={handleDownloadPdf}
          disabled={pdfLoading || isLoading || !earnings}
          className="flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-widest font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
          {tr("Download PDF")}
        </button>
      </div>

      {/* Date Range Filter */}
      <div className="mb-6 sm:mb-8">
        <DateRangeFilter value={dateRange} onChange={setDateRange} />
      </div>

      {driverLoading || isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-6 sm:space-y-8">

          {/* ── All stats scoped to the selected date range ──────────── */}
          <div>
            <h2 className="font-serif text-lg mb-4">{tr(dateRangeLabel)}</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <StatCard
                label={tr("Total Earnings")}
                value={fmt$(earnings?.periodEarnings ?? 0)}
                sub={tr("Fare share + tips")}
                color="text-primary"
                borderColor="border-primary/20"
              />
              <StatCard
                label={tr("Fare Commission")}
                value={fmt$(periodFareCommission)}
                sub={tr("{0}% of fares", (commissionPct * 100).toFixed(0))}
                color="text-green-400"
              />
              <StatCard
                label={tr("Tips Received")}
                value={fmt$(earnings?.periodTips ?? 0)}
                sub={tr("100% yours")}
                color="text-amber-400"
              />
              <StatCard
                label={tr("Completed Rides")}
                value={String(periodRides)}
                sub={tr("In selected period")}
                color="text-blue-400"
              />
              <StatCard
                label={tr("Avg Earnings / Ride")}
                value={fmt$(periodAvg)}
                sub={tr("Period average")}
              />
              <StatCard
                label={tr("All-Time Rides")}
                value={String(earnings?.totalRides ?? 0)}
                sub={tr("Career total")}
                color="text-muted-foreground"
              />
            </div>
          </div>

          {/* ── Daily Chart (scoped to selected period) ─────────────── */}
          <div className="bg-card border border-border rounded-none p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 sm:mb-6 gap-1">
              <h2 className="font-serif text-xl">{tr("Daily Earnings — {0}", tr(dateRangeLabel))}</h2>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-widest">
                <Star className="w-3.5 h-3.5 text-primary fill-primary" />
                {tr("{0} trips in period", periodRides)}
              </div>
            </div>
            {earnings?.recentPayouts && earnings.recentPayouts.length > 0 ? (
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={earnings.recentPayouts}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `$${val}`} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))", borderRadius: 0 }}
                      itemStyle={{ color: "hsl(var(--foreground))" }}
                      formatter={(val: number) => [`$${val.toFixed(2)}`, tr("Earnings")]}
                    />
                    <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">
                {tr("No completed trips in the selected period.")}
              </div>
            )}
          </div>

        </div>
      )}
    </PortalLayout>
  );
}
