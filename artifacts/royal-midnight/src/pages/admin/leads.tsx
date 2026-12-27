import { useCallback, useEffect, useState } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { Loader2, Phone, Mail, MessageCircle, RefreshCw, Link2, Copy } from "lucide-react";
import { format } from "@/lib/formatDate";
import { API_BASE } from "@/lib/constants";
import { useAuth } from "@/contexts/auth";
import { adminNavItems } from "@/config/portalNav";
import { formatFlorida } from "@/lib/floridaTime";
import { useTr } from "@/lib/i18n";

type Lead = {
  id: number;
  name: string;
  email: string;
  phone: string;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  pickupAt: string | null;
  vehicleClass: string | null;
  passengers: number | null;
  quotedTotal: number | null;
  createdAt: string;
  updatedAt: string;
  reachedPayment: boolean;
  /** Asked us to source a vehicle: waiting for an answer, not abandoned. */
  isRequest: boolean;
  /** Unpaid web checkout that a payment link can finish (pickup > 2h ahead). */
  unpaidBooking: { id: number; payToken: string; amount: number | null; pickupAt: string | null } | null;
};

function payUrl(lead: Lead): string {
  return lead.unpaidBooking ? `${window.location.origin}/pay/${lead.unpaidBooking.payToken}` : "";
}

function payWhatsappLink(lead: Lead): string {
  const digits = lead.phone.replace(/\D/g, "");
  const first = lead.name.split(" ")[0] ?? "";
  const amount = lead.unpaidBooking?.amount != null ? ` ($${lead.unpaidBooking.amount.toFixed(2)})` : "";
  const text = `Hi ${first}, this is Royal Midnight. Your ride is saved — you can complete your reservation${amount} here: ${payUrl(lead)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function payEmailLink(lead: Lead): string {
  const first = lead.name.split(" ")[0] ?? "";
  const when = lead.pickupAt ? ` on ${formatFlorida(lead.pickupAt, "EEEE, MMM d 'at' h:mm a", "en")}` : "";
  const subject = "Complete your Royal Midnight reservation";
  const body = `Hi ${first},\n\nYour ride${when} is saved but the payment was not completed. You can finish your reservation securely here:\n\n${payUrl(lead)}\n\nIf you have any questions, just reply to this email.\n\nRoyal Midnight`;
  return `mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function whatsappLink(lead: Lead): string {
  const digits = lead.phone.replace(/\D/g, "");
  const first = lead.name.split(" ")[0] ?? "";
  const when = lead.pickupAt ? ` on ${formatFlorida(lead.pickupAt, "MMM d", "en")}` : "";
  const text = lead.isRequest
    ? `Hi ${first}, this is Royal Midnight. We received your vehicle request${when} — do you have a moment to go over the details?`
    : `Hi ${first}, this is Royal Midnight. We saw you were booking a ride${when} — can we help you finish your reservation?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Checkout leads: people who left name, email and phone on /book (saved when
 * they continue to Review & Pay, or as soon as the fields are filled) and
 * have not booked since. A lead drops off this list once that email books.
 */
export default function AdminLeads() {
  const tr = useTr();
  const { token } = useAuth();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`${API_BASE}/admin/leads`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(String(res.status));
      setLeads((await res.json()) as Lead[]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  return (
    <PortalLayout title={tr("Royal Admin")} navItems={adminNavItems}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl">{tr("Checkout Leads")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {tr("Vehicle requests are waiting for your answer. The rest saw a price and left their details, but have not booked. Contact them the same day.")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="self-start sm:self-auto flex items-center gap-2 border border-white/20 px-4 min-h-[44px] text-xs uppercase tracking-widest hover:border-primary hover:text-primary"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />{tr(" Refresh")}
        </button>
      </div>

      {error && <p className="text-red-400 text-sm">{tr("Could not load leads.")}</p>}
      {!leads && !error && <Loader2 className="w-6 h-6 animate-spin text-primary" />}
      {leads && leads.length === 0 && <p className="text-muted-foreground text-sm">{tr("No pending leads.")}</p>}

      <div className="space-y-3">
        {leads?.map((lead) => (
          <div key={lead.id} className="bg-card border border-border p-4 sm:p-5">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-white font-medium">{lead.name}</p>
                  {lead.isRequest ? (
                    <span className="text-[10px] uppercase tracking-widest border border-primary/60 text-primary px-2 py-0.5">{tr("Vehicle request")}</span>
                  ) : lead.reachedPayment ? (
                    <span className="text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 px-2 py-0.5">{tr("Reached payment")}</span>
                  ) : (
                    <span className="text-[10px] uppercase tracking-widest border border-white/15 text-gray-400 px-2 py-0.5">{tr("Left at review")}</span>
                  )}
                </div>
                <p className="text-sm text-gray-300">{lead.phone} · {lead.email}</p>
                {(lead.pickupAddress || lead.dropoffAddress) && (
                  <p className="text-sm text-gray-400 break-words">{lead.pickupAddress ?? "—"} → {lead.dropoffAddress ?? "—"}</p>
                )}
                <p className="text-xs text-gray-500">
                  {lead.pickupAt && <>{tr("Ride {0} · ", formatFlorida(lead.pickupAt, "MMM d, yyyy h:mm a"))}</>}
                  {lead.vehicleClass && <span className="capitalize">{lead.vehicleClass}</span>}
                  {lead.passengers != null && <>{tr(" · {0} pax", lead.passengers)}</>}
                  {lead.quotedTotal != null && <>{tr(" · quoted ${0}", lead.quotedTotal.toFixed(2))}</>}
                </p>
                <p className="text-xs text-gray-600">{tr("Left details {0}", format(new Date(lead.updatedAt), "MMM d, h:mm a"))}</p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 border border-primary/40 text-primary px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-primary/10">
                  <Phone className="w-4 h-4" />{tr(" Call")}
                </a>
                <a href={whatsappLink(lead)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 border border-green-500/40 text-green-400 px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-green-500/10">
                  <MessageCircle className="w-4 h-4" />{tr(" WhatsApp")}
                </a>
                <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 border border-white/20 text-gray-300 px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-white/5">
                  <Mail className="w-4 h-4" />{tr(" Email")}
                </a>
              </div>
            </div>
            {lead.unpaidBooking && (
              <div className="mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="text-xs text-gray-400 flex-1">
                  <Link2 className="w-3.5 h-3.5 inline mr-1 text-primary" />
                  {tr("Unpaid reservation #{0}", lead.unpaidBooking.id)}
                  {lead.unpaidBooking.amount != null && <> · ${lead.unpaidBooking.amount.toFixed(2)}</>}
                  {tr(" — send the payment link. It becomes a booking once paid. Check a vehicle is still available first.")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <a href={payWhatsappLink(lead)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 bg-green-600/20 border border-green-500/50 text-green-300 px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-green-600/30">
                    <MessageCircle className="w-4 h-4" />{tr(" Pay link")}
                  </a>
                  <a href={payEmailLink(lead)} className="flex items-center gap-1.5 bg-primary/15 border border-primary/50 text-primary px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-primary/25">
                    <Mail className="w-4 h-4" />{tr(" Pay link")}
                  </a>
                  <button type="button" onClick={() => void navigator.clipboard?.writeText(payUrl(lead))} className="flex items-center gap-1.5 border border-white/20 text-gray-300 px-3 min-h-[40px] text-xs uppercase tracking-widest hover:bg-white/5">
                    <Copy className="w-4 h-4" />{tr(" Copy")}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </PortalLayout>
  );
}
