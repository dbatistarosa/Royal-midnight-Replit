import { useState, useEffect } from "react";
import { useGetRevenueStats } from "@workspace/api-client-react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { DateRangeFilter, type DateRange } from "@/components/DateRangeFilter";
import { generateReportPdf } from "@/lib/generateReportPdf";
import {
  LayoutDashboard, Calendar, Users, Car, Map, DollarSign, Tag, MessageSquare,
  BarChart, Settings, TrendingUp, TrendingDown, CheckCircle, Wallet, FileDown,
  Loader2, CreditCard, Building2, Receipt, Gift, AlertTriangle,
} from "lucide-react";
import { startOfMonth, endOfMonth } from "date-fns";
import { format } from "@/lib/formatDate";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart as RechartsBarChart, Bar,
} from "recharts";
import { adminNavItems } from "@/config/portalNav";
import { useTr } from "@/lib/i18n";


interface FinancialCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  color: string;
  borderColor?: string;
}

function FinancialCard({ label, value, sub, icon: Icon, color, borderColor }: FinancialCardProps) {
  const tr = useTr();
  return (
    <div className={`bg-card border ${borderColor ?? "border-border"} rounded-none p-5`}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground leading-tight">{tr(label)}</p>
        <Icon className={`w-4 h-4 shrink-0 ${color}`} />
      </div>
      <p className={`text-2xl font-serif font-semibold ${color}`}>{tr(value)}</p>
      {sub && <p className="text-xs text-muted-foreground mt-1">{tr(sub)}</p>}
    </div>
  );
}

function WaterfallRow({ label, value, isDeduction, isFinal }: {
  label: string; value: string; isDeduction?: boolean; isFinal?: boolean;
}) {
  const tr = useTr();
  return (
    <div className={`flex items-center justify-between px-5 py-3 ${
      isFinal ? "bg-green-400/5 border-t border-green-400/20" : "border-b border-border/50"
    }`}>
      <span className={`text-sm ${
        isFinal ? "font-semibold text-green-400" : isDeduction ? "text-muted-foreground" : "text-foreground"
      }`}>{tr(label)}</span>
      <span className={`text-sm tabular-nums font-medium ${
        isFinal ? "text-green-400 text-base font-serif" : isDeduction ? "text-red-400" : "text-foreground"
      }`}>{tr(value)}</span>
    </div>
  );
}

export default function AdminReports() {
  const tr = useTr();
  const now = new Date();
  const [dateRange, setDateRange] = useState<DateRange | null>({
    startDate: startOfMonth(now),
    endDate: endOfMonth(now),
  });
  const [pdfLoading, setPdfLoading] = useState(false);

  const rangeParams = dateRange
    ? { startDate: dateRange.startDate.toISOString(), endDate: dateRange.endDate.toISOString() }
    : undefined;

  const { data: stats, isLoading } = useGetRevenueStats(rangeParams, {
    query: { enabled: true },
  });

  const commissionPctDisplay = stats?.commissionPct != null
    ? `${(stats.commissionPct * 100).toFixed(0)}%`
    : "—";
  const taxPctDisplay = stats?.taxRatePct != null
    ? `${(stats.taxRatePct * 100).toFixed(1)}%`
    : "—";
  const ccFeePctDisplay = stats?.ccFeePct != null
    ? `${(stats.ccFeePct * 100).toFixed(1)}%`
    : "0%";

  const dateRangeLabel = dateRange
    ? `${format(dateRange.startDate, "MMM d, yyyy")} – ${format(dateRange.endDate, "MMM d, yyyy")}`
    : tr("All Time");

  const handleDownloadPdf = async () => {
    if (!stats) return;
    setPdfLoading(true);
    try {
      await generateReportPdf({
        dateRangeLabel,
        completedRides: stats.completedRides,
        totalGrossIncome: stats.totalGrossIncome ?? stats.totalRevenue,
        totalTaxesCollected: stats.totalTaxesCollected ?? 0,
        totalFeesCollected: stats.totalFeesCollected ?? 0,
        totalDriverCommissions: stats.totalDriverCommissions ?? stats.totalCommissionPaid,
        companyNetIncome: stats.companyNetIncome ?? stats.totalCompanyRevenue,
        taxRatePct: stats.taxRatePct ?? 0,
        ccFeePct: stats.ccFeePct ?? 0,
        commissionPct: stats.commissionPct,
      });
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <PortalLayout title={tr("Royal Admin")} navItems={adminNavItems}>
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 sm:mb-8">
        <h1 className="font-serif text-2xl sm:text-3xl">{tr("Reports & Analytics")}</h1>
        <button
          onClick={handleDownloadPdf}
          disabled={pdfLoading || isLoading || !stats}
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

      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-8">

          {/* ── Financial Summary Cards ──────────────────────────────────────── */}
          <div>
            <h2 className="font-serif text-lg mb-4">{tr("Financial Summary")}</h2>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <FinancialCard
                label={tr("Total Gross Income")}
                value={`$${(stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0).toFixed(2)}`}
                sub={tr("{0} completed rides", stats?.completedRides ?? 0)}
                icon={DollarSign}
                color="text-primary"
                borderColor="border-primary/20"
              />
              <FinancialCard
                label={tr("Taxes Collected")}
                value={`$${(stats?.totalTaxesCollected ?? 0).toFixed(2)}`}
                sub={tr("Florida tax @ {0}", taxPctDisplay)}
                icon={Receipt}
                color="text-blue-400"
              />
              <FinancialCard
                label={tr("CC Processing Fees")}
                value={`$${(stats?.totalFeesCollected ?? 0).toFixed(2)}`}
                sub={tr("CC fee @ {0}", ccFeePctDisplay)}
                icon={CreditCard}
                color="text-amber-400"
              />
              <FinancialCard
                label={tr("Driver Commissions")}
                value={`$${(stats?.totalDriverCommissions ?? stats?.totalCommissionPaid ?? 0).toFixed(2)}`}
                sub={tr("Driver share @ {0}", commissionPctDisplay)}
                icon={TrendingDown}
                color="text-orange-400"
              />
              <FinancialCard
                label={tr("Company Net Income")}
                value={`$${(stats?.companyNetIncome ?? stats?.totalCompanyRevenue ?? 0).toFixed(2)}`}
                sub={tr("After all deductions")}
                icon={Building2}
                color="text-green-400"
                borderColor="border-green-400/20"
              />
            </div>
          </div>

          {/* ── Calculation Waterfall ────────────────────────────────────────── */}
          <div className="bg-card border border-border rounded-none overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h2 className="font-serif text-lg">{tr("Income Calculation")}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{tr(dateRangeLabel)}</p>
            </div>
            <WaterfallRow
              label={tr("Gross Income (charged to passengers)")}
              value={`$${(stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0).toFixed(2)}`}
            />
            <WaterfallRow
              label={tr("– Florida Taxes @ {0}", taxPctDisplay)}
              value={`($${(stats?.totalTaxesCollected ?? 0).toFixed(2)})`}
              isDeduction
            />
            <WaterfallRow
              label={tr("– CC Processing Fees @ {0}", ccFeePctDisplay)}
              value={`($${(stats?.totalFeesCollected ?? 0).toFixed(2)})`}
              isDeduction
            />
            <WaterfallRow
              label={(stats?.totalDriverExtras ?? 0) > 0
                  ? tr("– Driver Pay ({0} of fare + add-ons paid in full)", commissionPctDisplay)
                  : tr("– Driver Commissions @ {0} of subtotal", commissionPctDisplay)}
              value={`($${(stats?.totalDriverCommissions ?? stats?.totalCommissionPaid ?? 0).toFixed(2)})`}
              isDeduction
            />
            <WaterfallRow
              label={tr("= Company Net Income")}
              value={`$${(stats?.companyNetIncome ?? stats?.totalCompanyRevenue ?? 0).toFixed(2)}`}
              isFinal
            />
            {/* Gratuities sit outside the calculation on purpose: they are
                collected and passed to the chauffeur in full, so they belong in
                neither gross income nor company net. Shown because an operator
                reconciling a Stripe payout still has to account for them. */}
            {(stats?.totalTips ?? 0) > 0 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-border/50">
                <span className="text-sm text-muted-foreground">
                  {tr("Gratuities collected and passed to chauffeurs")}
                  <span className="block text-xs text-muted-foreground/70">{tr("Not part of gross income or net")}</span>
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">${(stats?.totalTips ?? 0).toFixed(2)}</span>
              </div>
            )}
          </div>

          {/* Say so when some rows had to be estimated, rather than implying a
              precision the data does not have. A muted caption here was easy to
              read past while scanning the dollar figures above it — this is
              exactly the note that explains why a booking's tax can look like
              the wrong percentage of its total (add-ons on an estimated row
              weren't part of the taxable base under the pricing rules in force
              when it was booked). */}
          {(stats?.estimatedRows ?? 0) > 0 && (
            <div className="border border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-300">
                <strong>{tr("{0} booking{1} estimated.", stats?.estimatedRows, stats?.estimatedRows === 1 ? tr(" was") : tr("s were"))}</strong>{" "}
                <span className="text-amber-300/80">
                  {tr("{0} taken before the per-line tax and fee breakdown was recorded, so its tax and processing figures above are reverse-calculated from today's rates rather than read from what was actually charged — this is why its tax may not look like exactly {1} of its total. Every booking after that point is exact.", stats?.estimatedRows === 1 ? tr("It was") : tr("They were"), taxPctDisplay)}
                </span>
              </p>
            </div>
          )}

          {/* ── Revenue Split Visual ──────────────────────────────────────────── */}
          {(stats?.totalRevenue ?? 0) > 0 && (
            <div className="bg-card border border-border rounded-none p-6">
              <h2 className="font-serif text-lg mb-4">{tr("Revenue Split")}</h2>
              {/* Percentages of actual gross, not the commission rate. The
                  legend used to read "Company Net (30%) · Drivers (70%)"
                  regardless of what the bar underneath it showed — on a charter
                  where tax and add-ons dominated, the two disagreed completely. */}
              <div className="flex flex-wrap gap-4 text-sm mb-3">
                {(() => {
                  const gross = stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0;
                  const pct = (n: number) => (gross > 0 ? `${Math.round((n / gross) * 100)}%` : "—");
                  return (
                    <>
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-green-400 inline-block" />
                        {tr("Company Net ({0})", pct(stats?.companyNetIncome ?? stats?.totalCompanyRevenue ?? 0))}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />
                        {tr("Drivers ({0})", pct(stats?.totalDriverCommissions ?? stats?.totalCommissionPaid ?? 0))}
                      </span>
                    </>
                  );
                })()}
                {(stats?.totalTaxesCollected ?? 0) > 0 && (
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-blue-400 inline-block" />
                    {tr("Taxes")}
                  </span>
                )}
                {(stats?.totalFeesCollected ?? 0) > 0 && (
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-orange-400 inline-block" />
                    {tr("CC Fees")}
                  </span>
                )}
              </div>
              {(() => {
                const gross = stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0;
                if (gross === 0) return null;
                const net = (stats?.companyNetIncome ?? stats?.totalCompanyRevenue ?? 0);
                const taxes = stats?.totalTaxesCollected ?? 0;
                const fees = stats?.totalFeesCollected ?? 0;
                const comms = stats?.totalDriverCommissions ?? stats?.totalCommissionPaid ?? 0;
                return (
                  <>
                    <div className="w-full h-5 bg-background border border-border overflow-hidden flex">
                      <div className="h-full bg-green-400/70 transition-all" style={{ width: `${Math.round(net / gross * 100)}%` }} />
                      <div className="h-full bg-amber-400/70 transition-all" style={{ width: `${Math.round(comms / gross * 100)}%` }} />
                      <div className="h-full bg-blue-400/70 transition-all" style={{ width: `${Math.round(taxes / gross * 100)}%` }} />
                      <div className="h-full bg-orange-400/70 transition-all" style={{ width: `${Math.round(fees / gross * 100)}%` }} />
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground mt-2">
                      <span>{tr("Net: ${0}", net.toFixed(2))}</span>
                      <span>{tr("Drivers: ${0}", comms.toFixed(2))}</span>
                      <span>{tr("Taxes: ${0}", taxes.toFixed(2))}</span>
                      <span>{tr("Fees: ${0}", fees.toFixed(2))}</span>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {/* ── Revenue Chart ─────────────────────────────────────────────────── */}
          <div className="bg-card border border-border rounded-none p-6">
            <h2 className="font-serif text-xl mb-6">
              {dateRange ? tr("Revenue — Selected Period") : tr("Daily Revenue (Last 30 Days)")}
            </h2>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats?.daily ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}
                    itemStyle={{ color: "hsl(var(--foreground))" }}
                    formatter={(v: number) => [`$${v.toFixed(2)}`, tr("Gross Revenue")]}
                  />
                  <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── By Vehicle Class ─────────────────────────────────────────────── */}
          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-card border border-border rounded-none p-6">
              <h2 className="font-serif text-xl mb-6">{tr("Revenue by Class")}</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart data={stats?.byVehicleClass ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="vehicleClass" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false}
                      tickFormatter={(v) => v === "business" ? tr("Business") : v === "suv" ? "SUV" : v} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}
                      itemStyle={{ color: "hsl(var(--foreground))" }}
                      formatter={(v: number) => [`$${v.toFixed(2)}`, tr("Revenue")]}
                    />
                    <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-card border border-border rounded-none p-6">
              <h2 className="font-serif text-xl mb-6">{tr("Bookings by Class")}</h2>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart data={stats?.byVehicleClass ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="vehicleClass" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false}
                      tickFormatter={(v) => v === "business" ? tr("Business") : v === "suv" ? "SUV" : v} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", borderColor: "hsl(var(--border))" }}
                      itemStyle={{ color: "hsl(var(--foreground))" }}
                    />
                    <Bar dataKey="bookings" fill="hsl(var(--muted-foreground))" radius={[2, 2, 0, 0]} />
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* ── Completed Rides stat ─────────────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <FinancialCard
              label={tr("Completed Rides")}
              value={String(stats?.completedRides ?? 0)}
              sub={dateRangeLabel}
              icon={CheckCircle}
              color="text-blue-400"
            />
            <FinancialCard
              label={tr("Avg. per Ride")}
              value={(stats?.completedRides ?? 0) > 0
                ? `$${((stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0) / (stats?.completedRides ?? 1)).toFixed(2)}`
                : "$0.00"}
              sub={tr("Gross income / ride")}
              icon={TrendingUp}
              color="text-primary"
            />
            <FinancialCard
              label={tr("Driver Rate")}
              value={commissionPctDisplay}
              sub={tr("Of subtotal (excl. taxes & fees)")}
              icon={TrendingDown}
              color="text-orange-400"
            />
            <FinancialCard
              label={tr("Company Margin")}
              value={(stats?.totalGrossIncome ?? stats?.totalRevenue ?? 0) > 0
                ? `${Math.round(((stats?.companyNetIncome ?? stats?.totalCompanyRevenue ?? 0) / (stats?.totalGrossIncome ?? stats?.totalRevenue ?? 1)) * 100)}%`
                : "—"}
              sub={tr("Net / Gross")}
              icon={Building2}
              color="text-green-400"
            />
          </div>

        </div>
      )}
    </PortalLayout>
  );
}
