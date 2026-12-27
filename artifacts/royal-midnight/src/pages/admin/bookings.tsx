import { useState, useEffect, useCallback, useRef, Fragment } from "react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { LayoutDashboard, Calendar, Users, Car, Map, DollarSign, Tag, MessageSquare, BarChart, Settings, Plus, X, Loader2, Plane, ChevronDown, ChevronUp, Phone, Briefcase, Clock, CreditCard, FileText, User, Send, AlertCircle, AlertTriangle, CheckCircle, XCircle, Ban, RefreshCw, Link, Wallet, Star, Gift, Building2, Pencil } from "lucide-react";
import { format } from "@/lib/formatDate";
import { API_BASE } from "@/lib/constants";
import type { StoredReceipt } from "@/lib/receipt";
import { jsonAuthHeaders } from "@/lib/authHeaders";
import { useAuth } from "@/contexts/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlacesAutocomplete } from "@/components/maps/PlacesAutocomplete";
import { FlightStatusPanel } from "@/components/booking/FlightStatusPanel";
import { AIRLINES_BY_AIRPORT } from "@/data/airlines";
import { StripePaymentForm } from "@/components/payment/StripePaymentForm";
import { adminNavItems } from "@/config/portalNav";
import { EditBookingModal } from "@/components/admin/EditBookingModal";
import { CharterBadge, CharterDetails, TripExtras, type TripExtra } from "@/components/TripExtrasAndCharter";
import { CharterTimer } from "@/components/CharterTimer";
import { FLORIDA_TIME_LABEL, floridaInputToIso, formatFlorida } from "@/lib/floridaTime";
import { useTr } from "@/lib/i18n";

type AirportCode = "FLL" | "MIA" | "PBI";
function detectAirportCode(address: string): AirportCode | null {
  const upper = address.toUpperCase();
  if (/\bFLL\b/.test(upper)) return "FLL";
  if (/\bMIA\b/.test(upper)) return "MIA";
  if (/\bPBI\b/.test(upper)) return "PBI";
  return null;
}


type BookingRow = {
  id: number;
  passengerName: string;
  passengerEmail: string;
  passengerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupAt: string;
  vehicleClass: string;
  passengers: number;
  luggageCount?: number | null;
  status: string;
  priceQuoted: number;
  tipAmount?: number | null;
  discountAmount?: number | null;
  promoCode?: string | null;
  driverId: number | null;
  flightNumber?: string | null;
  specialRequests?: string | null;
  paymentType?: string | null;
  stripePaymentIntentId?: string | null;
  userRole?: string | null;
  userId?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  existingRating?: number | null;
  extras?: TripExtra[] | null;
  charterMode?: string | null;
  charterHours?: number | null;
  maxMilesPerHour?: number | null;
  hourlyRate?: number | null;
  tripStartedAt?: string | null;
  extraCharge?: number | string | null;
  /** Recorded money breakdown; null for bookings sold before migration 0012. */
  receipt?: StoredReceipt | null;
  overageMinutes?: number | null;
};

type DriverOption = { id: number; name: string; status: string };

const STATUS_COLORS: Record<string, string> = {
  awaiting_payment: "text-orange-400 bg-orange-400/10 border-orange-400/20",
  authorized:       "text-amber-400 bg-amber-400/10 border-amber-400/20",
  pending:          "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
  confirmed:        "text-primary bg-primary/10 border-primary/20",
  on_way:           "text-sky-400 bg-sky-400/10 border-sky-400/20",
  on_location:      "text-violet-400 bg-violet-400/10 border-violet-400/20",
  in_progress:      "text-blue-400 bg-blue-400/10 border-blue-400/20",
  completed:        "text-green-400 bg-green-400/10 border-green-400/20",
  cancelled:        "text-gray-400 bg-gray-400/10 border-gray-400/20",
};

const LABEL = "text-gray-400 uppercase tracking-widest text-xs block mb-1.5";
const INPUT = "bg-white/5 border-white/10 text-white rounded-none h-10 text-sm";
const SELECT = "bg-white/5 border border-white/10 text-white rounded-none h-10 text-sm px-3 w-full";

type FormData = {
  passengerName: string;
  passengerEmail: string;
  passengerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupAt: string;
  vehicleClass: string;
  passengers: string;
  luggageCount: string;
  flightNumber: string;
  specialRequests: string;
  priceQuoted: string;
  driverId: string;
};

const EMPTY_FORM: FormData = {
  passengerName: "", passengerEmail: "", passengerPhone: "",
  pickupAddress: "", dropoffAddress: "", pickupAt: "",
  vehicleClass: "business", passengers: "1", luggageCount: "0",
  flightNumber: "", specialRequests: "", priceQuoted: "", driverId: "",
};

type ExtraService = { id: number; name: string; description?: string | null; category: string; price: number; icon?: string | null };

/** Base fare breakdown from POST /quote — everything computeFareBreakdown()
 *  needs to fold selected extras into a total that matches what the server
 *  will derive, without a second round trip per extra toggled. Mirrors the
 *  same client-side mirror math the public booking form uses. */
type QuoteBreakdown = { subtotal: number; taxRate: number; cardProcessingFeeRate: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

const VEHICLE_LIMITS = {
  business: { maxPassengers: 3, maxLuggage: 3 },
  suv:      { maxPassengers: 6, maxLuggage: 6 },
};

function Modal({ title, onClose, onSubmit, submitting, children }: {
  title: string; onClose: () => void; onSubmit: () => void;
  submitting: boolean; children: React.ReactNode;
}) {
  const tr = useTr();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-card border border-border w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-7 py-5 border-b border-border">
          <h2 className="font-serif text-xl">{tr(title)}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-7 space-y-5">{children}</div>
        <div className="px-7 py-5 border-t border-border flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} className="rounded-none border-white/20 text-white hover:bg-white/10 text-xs uppercase tracking-widest">{tr("Cancel")}</Button>
          <Button onClick={onSubmit} disabled={submitting} className="bg-primary text-black hover:bg-primary/90 rounded-none text-xs uppercase tracking-widest px-6">
            {submitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />{tr("Saving...")}</> : tr("Save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function AdminBookings() {
  const tr = useTr();
  const { token, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [assignDriverId, setAssignDriverId] = useState<string>("");
  const [assignSaving, setAssignSaving] = useState(false);
  const [createForm, setCreateForm] = useState<FormData>(EMPTY_FORM);
  const [createSaving, setCreateSaving] = useState(false);
  const [isGettingQuote, setIsGettingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteBreakdown, setQuoteBreakdown] = useState<QuoteBreakdown | null>(null);
  const [availableExtras, setAvailableExtras] = useState<ExtraService[]>([]);
  const [selectedExtras, setSelectedExtras] = useState<Record<number, number>>({});
  const [sendInvoiceOnCreate, setSendInvoiceOnCreate] = useState(true);
  const [pickupAirline, setPickupAirline] = useState("");
  const [dropoffAirline, setDropoffAirline] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingBooking, setEditingBooking] = useState<BookingRow | null>(null);
  const [bookingRatings, setBookingRatings] = useState<Record<number, number | null>>({});

  // Fetch rating for a booking when it's expanded
  useEffect(() => {
    if (expandedId == null || expandedId in bookingRatings) return;
    fetch(`${API_BASE}/reviews?bookingId=${expandedId}`)
      .then(r => r.ok ? r.json() as Promise<{ rating: number; id: number }[]> : Promise.resolve([]))
      .then(data => {
        const rating = Array.isArray(data) && data.length > 0 ? data[0]?.rating ?? null : null;
        setBookingRatings(prev => ({ ...prev, [expandedId]: rating }));
      })
      .catch(() => setBookingRatings(prev => ({ ...prev, [expandedId]: null })));
  }, [expandedId, bookingRatings]);

  // Payment collection state
  const [chargeBooking, setChargeBooking] = useState<BookingRow | null>(null);
  const [chargeClientSecret, setChargeClientSecret] = useState<string | null>(null);
  const [chargePublishableKey, setChargePublishableKey] = useState<string | null>(null);
  const [chargeLoading, setChargeLoading] = useState(false);
  const [sendingInvoiceId, setSendingInvoiceId] = useState<number | null>(null);
  const [syncingPaymentId, setSyncingPaymentId] = useState<number | null>(null);
  const [cancelAuthId, setCancelAuthId] = useState<number | null>(null);
  const [linkingUserId, setLinkingUserId] = useState<Record<number, string>>({});
  const [linkingLoading, setLinkingLoading] = useState<number | null>(null);
  const [collectingId, setCollectingId] = useState<number | null>(null);

  const authHdr = token ? `Bearer ${token}` : "";

  /**
   * Take payment for extra time that was never collected.
   *
   * The server recomputes the amount from the trip's own timestamps and frozen
   * hourly rate rather than charging the figure on screen — charters completed
   * before whole-hour billing shipped carry the old pro-rata number, and the
   * point of this button is to collect what the passenger was actually told
   * they would be charged.
   */
  const handleCollectExtraTime = async (bookingId: number) => {
    setCollectingId(bookingId);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/collect-extra-time`, {
        method: "POST",
        headers: jsonAuthHeaders(token),
      });
      const body = await res.json().catch(() => null) as
        { error?: string; invoiceUrl?: string; charge?: { fare: number; taxAmount: number; cardProcessingFee: number; total: number } } | null;
      if (!res.ok) throw new Error(body?.error || `Charge failed (HTTP ${res.status}).`);
      if (body?.invoiceUrl) {
        toast({ title: tr("Invoice sent"), description: tr("No saved card could pay the extra time, so the passenger was emailed an invoice.") });
        refetch();
        return;
      }

      const c = body?.charge;
      toast({
        title: tr("Extra time charged"),
        description: c
          ? tr("${0} taken from the card on file — ${1} fare + ${2} tax + ${3} card fee.", c.total.toFixed(2), c.fare.toFixed(2), c.taxAmount.toFixed(2), c.cardProcessingFee.toFixed(2))
          : tr("The card on file has been charged."),
      });
      refetch();
    } catch (err) {
      toast({
        title: tr("Could not charge the extra time"),
        description: err instanceof Error ? tr(err.message) : tr("Unexpected error."),
        variant: "destructive",
      });
    } finally {
      setCollectingId(null);
    }
  };

  // Handle 3DS redirect return after admin "Charge Card" — Stripe appends
  // payment_intent + redirect_status to the return URL (window.location.href).
  // We detect this on mount, confirm the booking server-side, then clean the URL.
  const handled3DS = useRef(false);
  useEffect(() => {
    // NOT gated on `token`.
    //
    // Stripe returns from 3DS by navigating the browser to this URL, which is a
    // fresh page load — so the memory-only bearer token is null at exactly this
    // moment, every time. The guard that used to be here therefore fired on
    // every single 3DS return: the effect bailed out, the booking was never
    // confirmed, and an administrator who had just watched a card clear had to
    // notice and press "Sync Payment" by hand.
    //
    // The HttpOnly session cookie survives the redirect and is what
    // authenticates; POST /payments/confirm/:bookingId does not even require a
    // session, since it verifies the PaymentIntent with Stripe directly.
    if (handled3DS.current) return;
    const params = new URLSearchParams(window.location.search);
    const pi = params.get("payment_intent");
    const redirectStatus = params.get("redirect_status");
    if (!pi || !["succeeded", "requires_capture"].includes(redirectStatus ?? "")) return;

    handled3DS.current = true;
    window.history.replaceState({}, "", window.location.pathname);

    // Find which booking this PI belongs to via its metadata, then confirm it
    fetch(`${API_BASE}/payments/find-booking?paymentIntentId=${encodeURIComponent(pi)}`, {
      credentials: "include",
    })
      .then(r => r.ok ? r.json() as Promise<{ bookingId: number }> : Promise.reject("not found"))
      .then(({ bookingId }) =>
        fetch(`${API_BASE}/payments/confirm/${bookingId}`, {
          method: "POST",
          headers: jsonAuthHeaders(token),
          body: JSON.stringify({ paymentIntentId: pi }),
        })
      )
      .then(r => {
        if (r.ok) {
          toast({ title: tr("Payment captured"), description: tr("Booking has been confirmed and moved to pending.") });
          refetch();
        } else {
          toast({ title: tr("Sync needed"), description: tr("Payment may have succeeded — use \"Sync Payment\" to confirm."), variant: "destructive" });
        }
      })
      .catch(() => {
        toast({ title: tr("Sync needed"), description: tr("Payment may have succeeded — use \"Sync Payment\" to confirm."), variant: "destructive" });
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  type PassengerUser = { id: number; email: string; name: string; role: string };
  const [passengerUsers, setPassengerUsers] = useState<PassengerUser[]>([]);
  useEffect(() => {
    fetch(`${API_BASE}/users`, { headers: { Authorization: authHdr } })
      .then(r => r.ok ? r.json() as Promise<PassengerUser[]> : Promise.resolve([]))
      .then(data => setPassengerUsers(Array.isArray(data) ? data.filter(u => u.role === "passenger" || u.role === "corporate") : []))
      .catch(() => {});
  }, [authHdr]);

  // Cancellation state
  type CancelPreview = {
    canCancel: boolean; tier: string; feePercent: number; feeAmount: number;
    netRefund: number; hoursUntilPickup: number; message: string; priceQuoted: number;
  };
  const [cancelPreview, setCancelPreview] = useState<{ booking: BookingRow; policy: CancelPreview } | null>(null);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState<number | null>(null);
  const [cancelConfirming, setCancelConfirming] = useState(false);

  const pickupAirportCode = detectAirportCode(createForm.pickupAddress);
  const dropoffAirportCode = detectAirportCode(createForm.dropoffAddress);
  const limits = VEHICLE_LIMITS[createForm.vehicleClass as keyof typeof VEHICLE_LIMITS] ?? VEHICLE_LIMITS.business;

  const refetch = useCallback(() => {
    if (!isAuthenticated) return;
    setIsLoading(true);
    fetch(`${API_BASE}/bookings`, { headers: { Authorization: authHdr } })
      .then(r => r.ok ? r.json() as Promise<BookingRow[]> : Promise.resolve([]))
      .then(data => setBookings(Array.isArray(data) ? data : []))
      .catch(() => setBookings([]))
      .finally(() => setIsLoading(false));
  }, [token, authHdr]);

  useEffect(() => {
    refetch();
    if (!isAuthenticated) return;
    fetch(`${API_BASE}/drivers`, { headers: { Authorization: authHdr } })
      .then(r => r.ok ? r.json() as Promise<DriverOption[]> : Promise.resolve([]))
      .then(data => setDrivers(Array.isArray(data) ? data : []))
      .catch(() => setDrivers([]));
  }, [refetch, token, authHdr]);

  useEffect(() => {
    fetch(`${API_BASE}/extras`)
      .then(r => r.ok ? r.json() as Promise<ExtraService[]> : Promise.resolve([]))
      .then(data => setAvailableExtras(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  // Selected add-ons, priced from the catalogue fetched above. Mirrors the
  // same layering computeFareBreakdown() does server-side (extras join the
  // taxable base, so tax and the card fee apply to them too) so the number
  // shown here matches what the server derives when the booking is created.
  const extrasTotal = round2(
    Object.entries(selectedExtras).reduce((sum, [id, qty]) => {
      const svc = availableExtras.find(e => e.id === Number(id));
      return svc && qty > 0 ? sum + svc.price * qty : sum;
    }, 0),
  );
  const taxableSubtotal = quoteBreakdown ? round2(quoteBreakdown.subtotal + extrasTotal) : 0;
  const taxAmount = quoteBreakdown ? round2(taxableSubtotal * quoteBreakdown.taxRate) : 0;
  const cardProcessingFee = quoteBreakdown ? round2((taxableSubtotal + taxAmount) * quoteBreakdown.cardProcessingFeeRate) : 0;
  const computedTotal = quoteBreakdown ? round2(taxableSubtotal + taxAmount + cardProcessingFee) : null;

  // Keep the price field in sync with the computed total whenever the base
  // quote or the selected extras change, so extras always show up in the
  // number the admin sees (and submits) rather than only affecting what the
  // server independently re-derives.
  useEffect(() => {
    if (computedTotal == null) return;
    setCreateForm(prev => prev.priceQuoted === computedTotal.toFixed(2) ? prev : { ...prev, priceQuoted: computedTotal.toFixed(2) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computedTotal]);

  const handleCreate = async () => {
    if (!createForm.passengerName || !createForm.passengerEmail || !createForm.passengerPhone || !createForm.pickupAddress || !createForm.dropoffAddress || !createForm.pickupAt || !createForm.priceQuoted) {
      toast({ title: tr("Missing fields"), description: tr("Name, email, phone, addresses, pickup time, and price are required."), variant: "destructive" });
      return;
    }
    setCreateSaving(true);
    try {
      const body = {
        passengerName: createForm.passengerName,
        passengerEmail: createForm.passengerEmail,
        passengerPhone: createForm.passengerPhone,
        pickupAddress: createForm.pickupAddress,
        dropoffAddress: createForm.dropoffAddress,
        pickupAt: floridaInputToIso(createForm.pickupAt),
        vehicleClass: createForm.vehicleClass,
        passengers: parseInt(createForm.passengers) || 1,
        luggageCount: parseInt(createForm.luggageCount) || 0,
        flightNumber: (pickupAirline || dropoffAirline || createForm.flightNumber) ? (createForm.flightNumber || null) : null,
        specialRequests: createForm.specialRequests || null,
        priceQuoted: parseFloat(createForm.priceQuoted),
        extras: Object.entries(selectedExtras)
          .filter(([, qty]) => qty > 0)
          .map(([id, quantity]) => ({ id: Number(id), quantity })),
      };
      const res = await fetch(`${API_BASE}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: authHdr },
        body: JSON.stringify(body),
      });

      const responseBody = await res.json() as BookingRow | { error?: string };
      if (!res.ok) {
        throw new Error((responseBody as { error?: string }).error ?? "Failed to create booking");
      }
      const created = responseBody as BookingRow;

      // If driver was specified, assign immediately
      if (createForm.driverId) {
        const assignRes = await fetch(`${API_BASE}/bookings/${created.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: authHdr },
          body: JSON.stringify({ driverId: parseInt(createForm.driverId), status: "confirmed" }),
        });
        if (!assignRes.ok) {
          toast({ title: tr("Booking created but driver assignment failed"), description: tr("You can assign a driver from the bookings table."), variant: "destructive" });
        }
      }

      // Send the payment invoice by default so the customer can enter their
      // card — without this, a manually-created booking sat in awaiting_payment
      // with no way for the customer to pay it unless an admin remembered to
      // click "Send Invoice" from the table afterwards. Corporate/fully-discounted
      // bookings skip payment entirely, so there's nothing to invoice.
      if (sendInvoiceOnCreate && created.status === "awaiting_payment") {
        try {
          const invRes = await fetch(`${API_BASE}/payments/create-invoice/${created.id}`, {
            method: "POST",
            headers: { Authorization: authHdr },
          });
          if (!invRes.ok) {
            const invErr = await invRes.json().catch(() => ({})) as { error?: string };
            toast({ title: tr("Booking created, but the invoice email failed"), description: tr(invErr.error) ?? tr("Use \"Send Invoice\" from the table to retry."), variant: "destructive" });
          } else {
            toast({ title: tr("Booking created"), description: tr("Invoice emailed to {0}.", created.passengerEmail) });
          }
        } catch {
          toast({ title: tr("Booking created, but the invoice email failed"), description: tr("Use \"Send Invoice\" from the table to retry."), variant: "destructive" });
        }
      } else {
        toast({ title: tr("Booking created"), description: tr("The reservation has been created.") });
      }
      setShowCreate(false);
      setCreateForm(EMPTY_FORM);
      setSelectedExtras({});
      setQuoteBreakdown(null);
      setQuoteError(null);
      setSendInvoiceOnCreate(true);
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not create booking."), variant: "destructive" });
    }
    setCreateSaving(false);
  };

  const handleAssign = async (bookingId: number) => {
    if (!assignDriverId) return;
    setAssignSaving(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: authHdr },
        body: JSON.stringify({ driverId: parseInt(assignDriverId), status: "confirmed" }),
      });
      if (!res.ok) {
        const err = await res.json() as { error?: string };
        throw new Error(err.error ?? "Failed to assign driver");
      }
      toast({ title: tr("Driver assigned"), description: tr("The driver has been assigned to this booking.") });
      setAssigningId(null);
      setAssignDriverId("");
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not assign driver."), variant: "destructive" });
    }
    setAssignSaving(false);
  };

  const handleUnassign = async (bookingId: number) => {
    if (!confirm(tr("Unassign the driver from this booking? It will return to the available pool."))) return;
    try {
      const res = await fetch(`${API_BASE}/bookings/${bookingId}/unassign`, {
        method: "POST",
        headers: { Authorization: authHdr },
      });
      if (!res.ok) {
        const err = await res.json() as { error?: string };
        throw new Error(err.error ?? "Failed to unassign driver");
      }
      toast({ title: tr("Driver unassigned"), description: tr("The booking is now back in the available pool.") });
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not unassign driver."), variant: "destructive" });
    }
  };

  const handleChargeCard = async (b: BookingRow) => {
    setChargeLoading(true);
    try {
      const configRes = await fetch(`${API_BASE}/payments/config`, { headers: { Authorization: authHdr } });
      if (!configRes.ok) {
        const cfgErr = await configRes.json().catch(() => ({})) as { error?: string };
        throw new Error(cfgErr.error ?? "Payment processing is not configured. Contact your administrator.");
      }
      const { publishableKey } = await configRes.json() as { publishableKey: string };

      let clientSecret: string;

      if (b.stripePaymentIntentId) {
        // Never create a duplicate PI when one already exists — check status first.
        const existingRes = await fetch(
          `${API_BASE}/payments/intent/${b.stripePaymentIntentId}/client-secret`,
          { headers: { Authorization: authHdr } }
        );
        if (existingRes.ok) {
          const existing = await existingRes.json() as { clientSecret: string; status: string };
          const payable = ["requires_payment_method", "requires_confirmation", "requires_action"];
          const alreadyPaid = ["succeeded", "processing", "requires_capture"];

          if (payable.includes(existing.status)) {
            // Reuse the existing PI — passenger can complete payment with it
            clientSecret = existing.clientSecret;
            setChargePublishableKey(publishableKey);
            setChargeClientSecret(clientSecret);
            setChargeBooking(b);
            return;
          }

          if (alreadyPaid.includes(existing.status)) {
            // Payment already received or in-flight — do not create a new PI
            toast({
              title: tr("Payment already processed"),
              description: tr("Stripe shows this payment as \"{0}\". Use the \"Check Payment\" action to sync the booking status.", tr(existing.status)),
              variant: "destructive",
            });
            return;
          }

          // PI is canceled — fall through to create a replacement
        } else if (existingRes.status !== 404) {
          // Transient error (5xx, network issue) — do NOT create a new PI to avoid duplicates
          const errData = await existingRes.json().catch(() => ({})) as { error?: string };
          throw new Error(errData.error ?? "Could not retrieve payment status. Please try again.");
        }
        // 404 means PI is gone from Stripe (canceled/deleted) — fall through to create new
      }

      // Create a fresh PI (only when no existing PI, or existing one is canceled/expired)
      const intentRes = await fetch(`${API_BASE}/payments/create-intent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: authHdr },
        body: JSON.stringify({ bookingId: b.id, amount: b.priceQuoted }),
      });
      if (!intentRes.ok) {
        const err = await intentRes.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? "Could not create payment intent.");
      }
      const { clientSecret: newClientSecret } = await intentRes.json() as { clientSecret: string };
      clientSecret = newClientSecret;

      setChargePublishableKey(publishableKey);
      setChargeClientSecret(clientSecret);
      setChargeBooking(b);
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not open payment form."), variant: "destructive" });
    } finally {
      setChargeLoading(false);
    }
  };

  const handlePaymentSuccess = async (paymentIntentId: string) => {
    if (!chargeBooking) return;
    try {
      const res = await fetch(`${API_BASE}/payments/confirm/${chargeBooking.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: authHdr },
        body: JSON.stringify({ paymentIntentId }),
      });
      if (!res.ok) throw new Error("Confirmation failed");
      toast({ title: tr("Payment successful"), description: tr("Booking #RM-{0} is now pending driver assignment.", String(chargeBooking.id).padStart(6, "0")) });
      setChargeBooking(null);
      setChargeClientSecret(null);
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Payment confirmed but status update failed."), variant: "destructive" });
    }
  };

  const handleSyncPayment = async (b: BookingRow) => {
    setSyncingPaymentId(b.id);
    try {
      const res = await fetch(`${API_BASE}/admin/payments/check/${b.id}`, {
        method: "POST",
        headers: { Authorization: authHdr },
      });
      const data = await res.json() as { confirmed?: boolean; alreadyPaid?: boolean; message?: string; paymentIntentId?: string };
      if (data.confirmed) {
        if (data.alreadyPaid) {
          toast({ title: tr("Already paid"), description: tr(data.message) ?? tr("This booking has already been paid.") });
        } else {
          toast({ title: tr("Payment confirmed!"), description: tr(data.message) ?? tr("Booking moved to pending.") });
        }
        void refetch();
      } else {
        toast({ title: tr("No payment found"), description: tr(data.message) ?? tr("Could not verify payment in Stripe."), variant: "destructive" });
      }
    } catch {
      toast({ title: tr("Error"), description: tr("Could not reach the server."), variant: "destructive" });
    } finally {
      setSyncingPaymentId(null);
    }
  };

  const handleSendInvoice = async (b: BookingRow) => {
    if (!confirm(tr("Send a Stripe invoice to {0} for ${1}?", b.passengerEmail, b.priceQuoted.toFixed(2)))) return;
    setSendingInvoiceId(b.id);
    try {
      const res = await fetch(`${API_BASE}/payments/create-invoice/${b.id}`, {
        method: "POST",
        headers: { Authorization: authHdr },
      });
      const data = await res.json() as { success?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to send invoice");
      toast({ title: tr("Invoice sent"), description: tr("Invoice emailed to {0}. Booking will auto-confirm when paid.", b.passengerEmail) });
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not send invoice."), variant: "destructive" });
    } finally {
      setSendingInvoiceId(null);
    }
  };

  const handleCancelAuth = async (b: BookingRow) => {
    if (!confirm(tr("Cancel the card authorization for booking #RM-{0}? The hold on the passenger's card will be released.", String(b.id).padStart(6, "0")))) return;
    setCancelAuthId(b.id);
    try {
      const res = await fetch(`${API_BASE}/admin/payments/cancel-auth/${b.id}`, {
        method: "POST",
        headers: { Authorization: authHdr },
      });
      const data = await res.json() as { success?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to cancel authorization");
      toast({ title: tr("Authorization cancelled"), description: tr("Card hold released for booking #RM-{0}.", String(b.id).padStart(6, "0")) });
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not cancel authorization."), variant: "destructive" });
    } finally {
      setCancelAuthId(null);
    }
  };

  const handleCancelPreview = async (b: BookingRow) => {
    setCancelPreviewLoading(b.id);
    try {
      const res = await fetch(`${API_BASE}/bookings/${b.id}/cancel-preview`, {
        headers: { Authorization: authHdr },
      });
      if (!res.ok) throw new Error("Could not load cancellation policy.");
      const policy = await res.json() as { canCancel: boolean; tier: string; feePercent: number; feeAmount: number; netRefund: number; hoursUntilPickup: number; message: string; priceQuoted: number };
      setCancelPreview({ booking: b, policy });
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not load cancellation policy."), variant: "destructive" });
    } finally {
      setCancelPreviewLoading(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelPreview) return;
    setCancelConfirming(true);
    try {
      const res = await fetch(`${API_BASE}/bookings/${cancelPreview.booking.id}`, {
        method: "DELETE",
        headers: { Authorization: authHdr },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(data.error || "Could not cancel booking.");
      }
      toast({
        title: tr("Booking cancelled"),
        description: cancelPreview.policy.feeAmount > 0
          ? tr("Booking #RM-{0} cancelled. A {1}% fee (${2}) applies.", String(cancelPreview.booking.id).padStart(6, "0"), cancelPreview.policy.feePercent, cancelPreview.policy.feeAmount.toFixed(2))
          : tr("Booking #RM-{0} cancelled at no charge.", String(cancelPreview.booking.id).padStart(6, "0")),
      });
      setCancelPreview(null);
      refetch();
    } catch (err: unknown) {
      toast({ title: tr("Error"), description: err instanceof Error ? tr(err.message) : tr("Could not cancel booking."), variant: "destructive" });
    } finally {
      setCancelConfirming(false);
    }
  };

  const setField = (k: keyof FormData, v: string) => setCreateForm(prev => {
    const updated = { ...prev, [k]: v };
    if (k === "vehicleClass") {
      const lim = VEHICLE_LIMITS[v as keyof typeof VEHICLE_LIMITS] ?? VEHICLE_LIMITS.business;
      if (parseInt(updated.passengers) > lim.maxPassengers) updated.passengers = String(lim.maxPassengers);
      if (parseInt(updated.luggageCount) > lim.maxLuggage) updated.luggageCount = String(lim.maxLuggage);
    }
    return updated;
  });

  // Reset airline selections when airport changes
  useEffect(() => { setPickupAirline(""); }, [pickupAirportCode]);
  useEffect(() => { setDropoffAirline(""); }, [dropoffAirportCode]);

  // Auto-fetch price quote as soon as both addresses and a vehicle are picked.
  // pickupAt is NOT required to price the route: computeQuote() only reads it
  // for the 2-hour lead-time check, which is already waived for an admin caller
  // below — so the fare itself never depends on it. Requiring a time before
  // quoting just meant the price stayed blank on the most common path (address,
  // address, THEN time) even though everything needed to price it was already
  // there. When no time has been entered yet, a safe future placeholder is sent
  // to the quote engine only — never written back into the form, and the actual
  // pickup time is still required before the booking can be submitted.
  useEffect(() => {
    if (!createForm.pickupAddress || !createForm.dropoffAddress || !createForm.vehicleClass) return;
    const pickupAtForQuote = createForm.pickupAt
      ? floridaInputToIso(createForm.pickupAt) ?? new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString()
      : new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    const timeout = setTimeout(async () => {
      setIsGettingQuote(true);
      setQuoteError(null);
      try {
        const res = await fetch(`${API_BASE}/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: authHdr },
          body: JSON.stringify({
            pickupAddress: createForm.pickupAddress,
            dropoffAddress: createForm.dropoffAddress,
            vehicleClass: createForm.vehicleClass,
            passengers: parseInt(createForm.passengers) || 1,
            pickupAt: pickupAtForQuote,
          }),
        });
        const data = await res.json().catch(() => null) as
          { subtotal?: number; taxRate?: number; cardProcessingFeeRate?: number; error?: string } | null;
        if (res.ok && data?.subtotal != null) {
          setQuoteBreakdown({ subtotal: data.subtotal, taxRate: data.taxRate ?? 0, cardProcessingFeeRate: data.cardProcessingFeeRate ?? 0 });
        } else {
          setQuoteBreakdown(null);
          setQuoteError(tr(data?.error) ?? tr("Could not price this route."));
        }
      } catch {
        setQuoteBreakdown(null);
        setQuoteError(tr("Could not reach the pricing service."));
      }
      setIsGettingQuote(false);
    }, 700);
    return () => clearTimeout(timeout);
  }, [createForm.pickupAddress, createForm.dropoffAddress, createForm.pickupAt, createForm.vehicleClass, createForm.passengers, authHdr]);

  return (
    <PortalLayout title={tr("Royal Admin")} navItems={adminNavItems}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 sm:mb-8 gap-3">
        <h1 className="font-serif text-2xl sm:text-3xl">{tr("All Bookings")}</h1>
        <Button
          onClick={() => setShowCreate(true)}
          className="bg-primary text-black hover:bg-primary/90 rounded-none text-xs uppercase tracking-widest px-5 min-h-[44px] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 mr-2" />{tr("New Booking")}
        </Button>
      </div>

      <div className="bg-card border border-border rounded-none overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[640px]">
            <thead className="bg-background/50 border-b border-border">
              <tr>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("ID")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Date")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Passenger")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs hidden md:table-cell">{tr("Route")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Status")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs hidden md:table-cell">{tr("Amount")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs">{tr("Driver")}</th>
                <th className="px-5 py-4 font-medium text-muted-foreground uppercase tracking-widest text-xs"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin inline mr-2" />{tr("Loading...")}
                </td></tr>
              ) : !bookings.length ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-muted-foreground">{tr("No bookings found.")}</td></tr>
              ) : bookings.map(b => (
                <Fragment key={b.id}>
                  <tr className="hover:bg-background/50 transition-colors">
                    <td className="px-5 py-4 font-medium text-muted-foreground">#{b.id}</td>
                    <td className="px-5 py-4">{formatFlorida(b.pickupAt, "MMM d, yyyy HH:mm")}</td>
                    <td className="px-5 py-4">
                      <div className="font-medium">{b.passengerName}</div>
                      <div className="text-xs text-muted-foreground">{b.passengerEmail}</div>
                    </td>
                    <td className="px-5 py-4 hidden md:table-cell max-w-[180px] text-muted-foreground text-xs truncate">
                      <div>{b.pickupAddress.split(",")[0]} → {b.dropoffAddress.split(",")[0]}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <CharterBadge booking={b} />
                        {(b.extras ?? []).map(e => (
                          <span key={e.id} className="inline-block px-1.5 py-0.5 text-[10px] uppercase tracking-widest border border-white/15 bg-white/5 text-gray-400">
                            {tr(e.name)}{e.quantity > 1 ? ` ×${e.quantity}` : ""}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-1 border text-xs uppercase tracking-widest ${STATUS_COLORS[b.status] ?? "text-muted-foreground"}`}>
                          {tr(b.status.replace(/_/g, " "))}
                        </span>
                        {b.stripePaymentIntentId && ["pending", "confirmed", "on_way", "on_location", "in_progress", "completed"].includes(b.status) && (
                          <span className="px-2 py-0.5 border border-green-500/30 bg-green-500/10 text-green-400 text-xs uppercase tracking-widest flex items-center gap-1">
                            <CreditCard className="w-3 h-3" />{tr(" Paid")}
                          </span>
                        )}
                        {b.stripePaymentIntentId && b.status === "authorized" && (
                          <span className="px-2 py-0.5 border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs uppercase tracking-widest flex items-center gap-1">
                            <CreditCard className="w-3 h-3" />{tr(" Auth Hold")}
                          </span>
                        )}
                        {b.userRole === "corporate" && (
                          <span className="px-2 py-0.5 border border-purple-500/30 bg-purple-500/10 text-purple-400 text-xs uppercase tracking-widest">
                            {tr("Corporate")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 hidden md:table-cell font-medium text-primary">${((b.priceQuoted ?? 0) + Number(b.extraCharge ?? 0)).toFixed(2)}</td>
                    <td className="px-5 py-4">
                      {b.status === "awaiting_payment" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => void handleChargeCard(b)}
                            disabled={chargeLoading}
                            className="flex items-center gap-1 text-xs border border-primary/40 text-primary hover:bg-primary/10 px-2.5 py-1.5 transition-colors disabled:opacity-50"
                          >
                            {chargeLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <CreditCard className="w-3 h-3" />}
                            {tr("Charge Card")}
                          </button>
                          <button
                            onClick={() => void handleSendInvoice(b)}
                            disabled={sendingInvoiceId === b.id}
                            className="flex items-center gap-1 text-xs border border-white/20 text-muted-foreground hover:text-white hover:border-white/40 px-2.5 py-1.5 transition-colors disabled:opacity-50"
                          >
                            {sendingInvoiceId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                            {tr("Send Invoice")}
                          </button>
                          <button
                            onClick={() => void handleSyncPayment(b)}
                            disabled={syncingPaymentId === b.id}
                            title={tr("Check Stripe for a completed payment or paid invoice and update status")}
                            className="flex items-center gap-1 text-xs border border-green-500/30 text-green-500 hover:bg-green-500/10 px-2.5 py-1.5 transition-colors disabled:opacity-50"
                          >
                            {syncingPaymentId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                            {tr("Sync Payment")}
                          </button>
                        </div>
                      ) : b.status === "authorized" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => void handleCancelAuth(b)}
                            disabled={cancelAuthId === b.id}
                            title={tr("Cancel the Stripe authorization and release the card hold")}
                            className="flex items-center gap-1 text-xs border border-amber-500/40 text-amber-400 hover:bg-amber-500/10 px-2.5 py-1.5 transition-colors disabled:opacity-50"
                          >
                            {cancelAuthId === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />}
                            {tr("Cancel Auth")}
                          </button>
                        </div>
                      ) : assigningId === b.id ? (
                        <div className="flex items-center gap-2">
                          <select
                            className="bg-black border border-white/20 text-white text-xs rounded-none h-8 px-2"
                            value={assignDriverId}
                            onChange={e => setAssignDriverId(e.target.value)}
                          >
                            <option value="">{tr("— Select —")}</option>
                            {drivers.filter(d => d.status === "available" || d.status === "active").map(d => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                          </select>
                          <Button size="sm" disabled={!assignDriverId || assignSaving} onClick={() => handleAssign(b.id)} className="bg-primary text-black rounded-none text-xs h-8 px-3">
                            {assignSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : tr("Assign")}
                          </Button>
                          <button onClick={() => { setAssigningId(null); setAssignDriverId(""); }} className="text-muted-foreground hover:text-white text-xs">{tr("Cancel")}</button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {b.driverId ? (
                            <span className="text-xs text-green-400">{tr("Driver #{0}", b.driverId)}</span>
                          ) : (
                            <span className="text-xs text-yellow-400">{tr("Unassigned")}</span>
                          )}
                          {!["completed", "cancelled"].includes(b.status) && (
                            <button
                              onClick={() => { setAssigningId(b.id); setAssignDriverId(b.driverId ? String(b.driverId) : ""); }}
                              className="text-xs text-muted-foreground hover:text-primary underline underline-offset-2"
                            >
                              {b.driverId ? tr("Reassign") : tr("Assign")}
                            </button>
                          )}
                          {b.driverId && !["completed", "cancelled"].includes(b.status) && (
                            <button
                              onClick={() => void handleUnassign(b.id)}
                              className="text-xs text-red-400/60 hover:text-red-400 underline underline-offset-2"
                            >
                              {tr("Unassign")}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setExpandedId(expandedId === b.id ? null : b.id)}
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors whitespace-nowrap"
                        >
                          {expandedId === b.id ? (
                            <><ChevronUp className="w-3.5 h-3.5" />{tr(" Hide")}</>
                          ) : (
                            <><ChevronDown className="w-3.5 h-3.5" />{tr(" View")}</>
                          )}
                        </button>
                        <button
                          onClick={() => setEditingBooking(b)}
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />{tr(" Edit")}
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedId === b.id && (
                    <tr className="bg-background/30">
                      <td colSpan={8} className="px-6 py-6 border-t border-border/50">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          {/* Customer Info */}
                          <div className="space-y-3">
                            <h4 className="text-[10px] uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-white/8 pb-2">
                              <User className="w-3.5 h-3.5" />{tr(" Customer")}
                            </h4>
                            <div className="space-y-2 text-sm">
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Name")}</p>
                                <p className="text-white">{b.passengerName}</p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Email")}</p>
                                <p className="text-white break-all">{b.passengerEmail}</p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Phone")}</p>
                                <p className="text-white flex items-center gap-1.5">
                                  <Phone className="w-3 h-3 text-primary" />
                                  {b.passengerPhone || "—"}
                                </p>
                              </div>
                              {b.userRole && (
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Account Type")}</p>
                                  <p className="capitalize text-white">{b.userRole}</p>
                                </div>
                              )}
                              <div className="pt-1">
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                                  {b.userId ? tr("Linked Account") : tr("Link to Account")}
                                </p>
                                {b.userId ? (
                                  <p className="text-xs text-primary">{tr("User #{0} (linked)", b.userId)}</p>
                                ) : null}
                                <div className="flex items-center gap-2 mt-1">
                                  <select
                                    className="bg-black border border-white/20 text-white text-xs rounded-none h-7 px-2 flex-1 min-w-0"
                                    value={linkingUserId[b.id] ?? ""}
                                    onChange={e => setLinkingUserId(prev => ({ ...prev, [b.id]: e.target.value }))}
                                  >
                                    <option value="">{tr("— Select passenger —")}</option>
                                    {passengerUsers.map(u => (
                                      <option key={u.id} value={u.id}>
                                        {u.name} ({u.email})
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    disabled={!linkingUserId[b.id] || linkingLoading === b.id}
                                    onClick={async () => {
                                      const uid = parseInt(linkingUserId[b.id] ?? "", 10);
                                      if (!uid) return;
                                      setLinkingLoading(b.id);
                                      try {
                                        const res = await fetch(`${API_BASE}/admin/bookings/${b.id}/link-user`, {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json", Authorization: authHdr },
                                          body: JSON.stringify({ userId: uid }),
                                        });
                                        const data = await res.json() as { ok?: boolean; userName?: string; error?: string };
                                        if (res.ok && data.ok) {
                                          toast({ title: tr("Account linked"), description: tr("Booking #{0} linked to {1}.", b.id, data.userName ?? tr("user")) });
                                          refetch();
                                        } else {
                                          toast({ title: tr("Link failed"), description: tr(data.error) ?? tr("Unknown error"), variant: "destructive" });
                                        }
                                      } catch {
                                        toast({ title: tr("Link failed"), description: tr("Network error"), variant: "destructive" });
                                      }
                                      setLinkingLoading(null);
                                    }}
                                    className="flex items-center gap-1 text-xs border border-primary/40 text-primary hover:bg-primary/10 px-2 py-1 transition-colors disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {linkingLoading === b.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link className="w-3 h-3" />}
                                    {tr("Link")}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Trip Info */}
                          <div className="space-y-3">
                            <h4 className="text-[10px] uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-white/8 pb-2">
                              <Car className="w-3.5 h-3.5" />{tr(" Trip Details")}
                            </h4>
                            <div className="space-y-2 text-sm">
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Pick-up")}</p>
                                <p className="text-white">{b.pickupAddress}</p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Drop-off")}</p>
                                <p className="text-white">{b.dropoffAddress}</p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{tr(" Pickup Time")}</p>
                                <p className="text-white">{formatFlorida(b.pickupAt, "PPP 'at' p")}</p>
                              </div>
                              <div className="flex gap-6">
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Vehicle")}</p>
                                  <p className="text-white capitalize">{b.vehicleClass === "suv" ? tr("Premium SUV") : tr("Business Sedan")}</p>
                                </div>
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1"><Users className="w-3 h-3" />{tr(" Pax")}</p>
                                  <p className="text-white">{b.passengers}</p>
                                </div>
                                {b.luggageCount != null && (
                                  <div>
                                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1"><Briefcase className="w-3 h-3" />{tr(" Bags")}</p>
                                    <p className="text-white">{b.luggageCount}</p>
                                  </div>
                                )}
                              </div>
                              {b.flightNumber && (
                                <FlightStatusPanel bookingId={b.id} flightNumber={b.flightNumber} />
                              )}
                              {b.specialRequests && (
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1"><MessageSquare className="w-3 h-3" />{tr(" Special Requests")}</p>
                                  <p className="text-muted-foreground italic">{b.specialRequests}</p>
                                </div>
                              )}
                              <CharterDetails booking={b} audience="admin" />
                              <TripExtras extras={b.extras} audience="admin" />
                              {b.status === "in_progress" && (
                                <CharterTimer
                                  startedAt={b.tripStartedAt}
                                  charterHours={b.charterHours}
                                  hourlyRate={b.hourlyRate}
                                  audience="admin"
                                />
                              )}
                              {Number(b.extraCharge ?? 0) > 0 && (() => {
                                // "Charged" was the label whether or not a card
                                // had ever been presented — and until now none
                                // ever had. Say which it is.
                                //
                                // A completed charter with no recorded
                                // PaymentIntent is outstanding whether or not it
                                // has the newer breakdown: rows from before that
                                // existed were never charged either, and they
                                // also hold the old pro-rata amount, which is why
                                // the button recomputes rather than charging what
                                // is displayed.
                                const collected = !!b.receipt?.extraChargePaymentIntentId;
                                const outstanding = b.status === "completed" && !collected;
                                return (
                                  <div className={`border px-3 py-2 ${outstanding
                                    ? "border-red-400/40 bg-red-400/10"
                                    : "border-amber-400/30 bg-amber-400/10"}`}>
                                    <p className={`text-[10px] uppercase tracking-widest ${outstanding ? "text-red-400" : "text-amber-400"}`}>
                                      {outstanding ? tr("Extra time — NOT collected") : tr("Extra time charged")}
                                    </p>
                                    <p className={`text-sm ${outstanding ? "text-red-200" : "text-amber-200"}`}>
                                      ${Number(b.extraCharge).toFixed(2)}
                                      {b.overageMinutes != null && (
                                        <span className="opacity-70 text-xs">{tr(" · ran {0} min over", b.overageMinutes)}</span>
                                      )}
                                      {b.receipt?.overageFare != null && (
                                        <span className="opacity-70 text-xs">
                                          {tr(" · ${0} fare{1}{2}", b.receipt.overageFare.toFixed(2), (b.receipt.overageTax ?? 0) > 0 && tr(" + ${0} tax", (b.receipt.overageTax ?? 0).toFixed(2)), (b.receipt.overageCardFee ?? 0) > 0 && tr(" + ${0} card fee", (b.receipt.overageCardFee ?? 0).toFixed(2)))}
                                        </span>
                                      )}
                                    </p>
                                    {outstanding && (
                                      <>
                                        <p className="text-red-300/80 text-xs mt-1">
                                          {tr("This has not been charged to the card on file.")}
                                          {b.receipt?.overageFare == null && b.overageMinutes != null && (
                                            <>{tr(" The amount shown predates whole-hour billing and will be recalculated.")}</>
                                          )}
                                        </p>
                                        <button
                                          onClick={() => void handleCollectExtraTime(b.id)}
                                          disabled={collectingId === b.id}
                                          className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-red-500/20 border border-red-400/40 text-red-100 text-[10px] uppercase tracking-widest hover:bg-red-500/30 transition-colors disabled:opacity-50"
                                        >
                                          {collectingId === b.id
                                            ? <><Loader2 className="w-3 h-3 animate-spin" />{tr(" Charging…")}</>
                                            : <><CreditCard className="w-3 h-3" />{tr(" Charge extra time to card on file")}</>}
                                        </button>
                                      </>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>

                          {/* Payment & Driver Info */}
                          <div className="space-y-3">
                            <h4 className="text-[10px] uppercase tracking-widest text-primary flex items-center gap-1.5 border-b border-white/8 pb-2">
                              <CreditCard className="w-3.5 h-3.5" />{tr(" Payment & Assignment")}
                            </h4>
                            <div className="space-y-2 text-sm">
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Amount Charged")}</p>
                                <div className="flex items-baseline gap-2 flex-wrap">
                                  {/* Extra time is money taken from the same
                                      card and belonged in this figure; the row
                                      used to show the quoted price alone, so a
                                      charter that ran long read as if nothing
                                      extra had been billed. */}
                                  <p className="text-primary font-medium text-base">
                                    ${((b.priceQuoted ?? 0) + Number(b.extraCharge ?? 0)).toFixed(2)}
                                  </p>
                                  {Number(b.extraCharge ?? 0) > 0 && (
                                    <span className="text-muted-foreground text-xs">
                                      {tr("(${0} + ${1} extra time)", (b.priceQuoted ?? 0).toFixed(2), Number(b.extraCharge).toFixed(2))}
                                    </span>
                                  )}
                                  {b.tipAmount != null && b.tipAmount > 0 && (
                                    <span className="text-amber-400 text-sm">{tr("+ ${0} gratuity", b.tipAmount.toFixed(2))}</span>
                                  )}
                                </div>
                                {(() => {
                                  const r = bookingRatings[b.id];
                                  return r != null ? (
                                    <div className="flex items-center gap-1 mt-1">
                                      {Array.from({ length: 5 }).map((_, i) => (
                                        <Star key={i} className={`w-3.5 h-3.5 ${i < r ? "text-amber-400 fill-amber-400" : "text-gray-600"}`} />
                                      ))}
                                      <span className="text-xs text-muted-foreground ml-1">{tr("Passenger rating")}</span>
                                    </div>
                                  ) : null;
                                })()}
                              </div>
                              {b.discountAmount != null && b.discountAmount > 0 && (
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Discount Applied")}</p>
                                  <p className="text-green-400">−${b.discountAmount.toFixed(2)} {b.promoCode && <span className="font-mono text-[10px] ml-1">({b.promoCode})</span>}</p>
                                </div>
                              )}
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Payment Type")}</p>
                                <p className="text-white capitalize">{tr(b.paymentType?.replace("_", " ")) || tr("Standard")}</p>
                              </div>
                              {b.stripePaymentIntentId && (
                                <div className="col-span-2">
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                    <CreditCard className={`w-3 h-3 ${
                                      b.status === "awaiting_payment" ? "text-orange-400"
                                      : b.status === "authorized" ? "text-amber-400"
                                      : b.status === "cancelled" ? "text-gray-400"
                                      : "text-green-400"
                                    }`} />
                                    {b.status === "awaiting_payment" ? tr("Payment Intent (Unpaid)")
                                      : b.status === "authorized" ? tr("Card Authorization Hold")
                                      : b.status === "cancelled" ? tr("Payment Voided / Refunded")
                                      : tr("Payment Received")}
                                  </p>
                                  <p className={`text-xs font-mono break-all ${
                                    b.status === "awaiting_payment" ? "text-orange-400"
                                    : b.status === "authorized" ? "text-amber-400"
                                    : b.status === "cancelled" ? "text-gray-400"
                                    : "text-green-400"
                                  }`}>{b.stripePaymentIntentId}</p>
                                </div>
                              )}
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Driver")}</p>
                                <p className="text-white">{b.driverId ? tr("Driver #{0}", b.driverId) : tr("Not assigned")}</p>
                              </div>
                              <div>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{tr("Status")}</p>
                                <span className={`inline-block px-2 py-0.5 border text-xs uppercase tracking-widest ${STATUS_COLORS[b.status] ?? "text-muted-foreground"}`}>
                                  {tr(b.status.replace(/_/g, " "))}
                                </span>
                              </div>
                              {b.createdAt && (
                                <div>
                                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1"><FileText className="w-3 h-3" />{tr(" Booked On")}</p>
                                  <p className="text-muted-foreground text-xs">{format(new Date(b.createdAt), "PPP 'at' p")}</p>
                                </div>
                              )}

                              {/* Cancel booking */}
                              {!["completed", "cancelled"].includes(b.status) && (
                                <div className="pt-3 border-t border-white/8 mt-2">
                                  <button
                                    onClick={() => void handleCancelPreview(b)}
                                    disabled={cancelPreviewLoading === b.id}
                                    className="flex items-center gap-1.5 text-xs text-red-400/70 hover:text-red-400 transition-colors disabled:opacity-50"
                                  >
                                    {cancelPreviewLoading === b.id
                                      ? <><Loader2 className="w-3 h-3 animate-spin" />{tr("Loading policy...")}</>
                                      : <><Ban className="w-3 h-3" />{tr("Cancel Booking")}</>}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <Modal title={tr("New Booking")} onClose={() => { setShowCreate(false); setCreateForm(EMPTY_FORM); setPickupAirline(""); setDropoffAirline(""); setSelectedExtras({}); setQuoteBreakdown(null); setQuoteError(null); setSendInvoiceOnCreate(true); }} onSubmit={handleCreate} submitting={createSaving}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Passenger info */}
            <div>
              <label className={LABEL}>{tr("Passenger Name *")}</label>
              <Input value={createForm.passengerName} onChange={e => setField("passengerName", e.target.value)} className={INPUT} placeholder={tr("Full name")} />
            </div>
            <div>
              <label className={LABEL}>{tr("Email *")}</label>
              <Input type="email" value={createForm.passengerEmail} onChange={e => setField("passengerEmail", e.target.value)} className={INPUT} placeholder="passenger@email.com" />
            </div>
            <div>
              <label className={LABEL}>{tr("Phone *")}</label>
              <Input value={createForm.passengerPhone} onChange={e => setField("passengerPhone", e.target.value)} className={INPUT} placeholder="+1 (305) 555-0000" />
            </div>
            <div>
              <label className={LABEL}>{tr("Vehicle Class *")}</label>
              <select value={createForm.vehicleClass} onChange={e => setField("vehicleClass", e.target.value)} className={SELECT}>
                <option value="business">{tr("Business Class Sedan (max 3 pax / 3 bags)")}</option>
                <option value="suv">{tr("Premium SUV (max 6 pax / 6 bags)")}</option>
              </select>
            </div>

            {/* Addresses with autocomplete */}
            <div className="md:col-span-2">
              <label className={LABEL}>{tr("Pick-up Address *")}</label>
              <PlacesAutocomplete
                value={createForm.pickupAddress}
                onChange={v => setField("pickupAddress", v)}
                placeholder={tr("Pick-up location")}
                className={`${INPUT} w-full px-3`}
              />
            </div>
            {pickupAirportCode && (
              <div className="md:col-span-2">
                <label className={LABEL}><Plane className="w-3 h-3 inline mr-1" />{tr("Airline at {0} (Pick-up)", pickupAirportCode)}</label>
                <select value={pickupAirline} onChange={e => setPickupAirline(e.target.value)} className={SELECT}>
                  <option value="">{tr("— Select airline (optional) —")}</option>
                  {AIRLINES_BY_AIRPORT[pickupAirportCode].map(a => (
                    <option key={a.code} value={a.code}>{a.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2">
              <label className={LABEL}>{tr("Drop-off Address *")}</label>
              <PlacesAutocomplete
                value={createForm.dropoffAddress}
                near={createForm.pickupAddress}
                onChange={v => setField("dropoffAddress", v)}
                placeholder={tr("Destination")}
                className={`${INPUT} w-full px-3`}
              />
            </div>
            {dropoffAirportCode && (
              <div className="md:col-span-2">
                <label className={LABEL}><Plane className="w-3 h-3 inline mr-1" />{tr("Airline at {0} (Drop-off)", dropoffAirportCode)}</label>
                <select value={dropoffAirline} onChange={e => setDropoffAirline(e.target.value)} className={SELECT}>
                  <option value="">{tr("— Select airline (optional) —")}</option>
                  {AIRLINES_BY_AIRPORT[dropoffAirportCode].map(a => (
                    <option key={a.code} value={a.code}>{a.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Date/time */}
            <div>
              <label className={LABEL}>{tr("Pickup Date & Time * · {0}", tr(FLORIDA_TIME_LABEL))}</label>
              <Input type="datetime-local" value={createForm.pickupAt} onChange={e => setField("pickupAt", e.target.value)} className={INPUT} />
            </div>

            {/* Passengers */}
            <div>
              <label className={LABEL}>{tr("Passengers (max {0})", limits.maxPassengers)}</label>
              <select value={createForm.passengers} onChange={e => setField("passengers", e.target.value)} className={SELECT}>
                {Array.from({ length: limits.maxPassengers }, (_, i) => i + 1).map(n => (
                  <option key={n} value={n}>{n} {n === 1 ? tr("passenger") : tr("passengers")}</option>
                ))}
              </select>
            </div>

            {/* Luggage */}
            <div>
              <label className={LABEL}>{tr("Luggage (max {0})", limits.maxLuggage)}</label>
              <select value={createForm.luggageCount} onChange={e => setField("luggageCount", e.target.value)} className={SELECT}>
                {Array.from({ length: limits.maxLuggage + 1 }, (_, i) => i).map(n => (
                  <option key={n} value={n}>{n} {n === 1 ? tr("bag") : tr("bags")}</option>
                ))}
              </select>
            </div>

            {/* Add-ons — same catalogue and pricing the customer-facing booking form uses */}
            {availableExtras.length > 0 && (
              <div className="md:col-span-2">
                <label className={LABEL}>{tr("Add-ons")}</label>
                <div className="border border-white/10 divide-y divide-white/10">
                  {availableExtras.map(extra => {
                    const qty = selectedExtras[extra.id] ?? 0;
                    return (
                      <div key={extra.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <label className="flex items-center gap-2.5 flex-1 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={qty > 0}
                            onChange={e => setSelectedExtras(prev => {
                              const next = { ...prev };
                              if (e.target.checked) next[extra.id] = 1; else delete next[extra.id];
                              return next;
                            })}
                            className="accent-primary shrink-0"
                          />
                          <span className="text-sm text-white truncate">{tr(extra.name)}</span>
                          <span className="text-xs text-muted-foreground shrink-0">${extra.price.toFixed(2)}</span>
                        </label>
                        {qty > 0 && (
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={qty}
                            onChange={e => setSelectedExtras(prev => ({ ...prev, [extra.id]: Math.max(1, parseInt(e.target.value) || 1) }))}
                            className="bg-white/5 border border-white/10 text-white text-xs h-8 w-14 text-center rounded-none"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Price quoted — auto-filled from quote API + selected add-ons */}
            <div>
              <label className={LABEL}>
                {tr("Price Quoted ($) *")}
                {isGettingQuote && <Loader2 className="w-3 h-3 inline-block animate-spin ml-1.5 text-primary" />}
              </label>
              <Input
                type="number"
                step="0.01"
                value={createForm.priceQuoted}
                onChange={e => setField("priceQuoted", e.target.value)}
                className={INPUT}
                placeholder={isGettingQuote ? tr("Calculating...") : "0.00"}
              />
              {quoteError && !isGettingQuote && (
                <p className="text-[10px] text-red-400 mt-1">{tr("{0} — enter the price manually.", tr(quoteError))}</p>
              )}
              {!quoteError && createForm.priceQuoted && !isGettingQuote && (
                <p className="text-[10px] text-primary mt-1 uppercase tracking-widest">
                  {tr("Auto-calculated from route{0}", extrasTotal > 0 ? tr(" + ${0} add-ons", extrasTotal.toFixed(2)) : "")}
                </p>
              )}
            </div>

            {/* Flight number */}
            <div>
              <label className={LABEL}>{tr("Flight Number")}</label>
              <Input value={createForm.flightNumber} onChange={e => setField("flightNumber", e.target.value)} className={INPUT} placeholder={tr("AA1234 (optional)")} />
            </div>

            <div>
              <label className={LABEL}>{tr("Assign Driver")}</label>
              <select value={createForm.driverId} onChange={e => setField("driverId", e.target.value)} className={SELECT}>
                <option value="">{tr("— No driver yet —")}</option>
                {drivers.filter(d => d.status === "available" || d.status === "active").map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={LABEL}>{tr("Special Requests")}</label>
              <Input value={createForm.specialRequests} onChange={e => setField("specialRequests", e.target.value)} className={INPUT} placeholder={tr("Any notes...")} />
            </div>

            <label className="md:col-span-2 flex items-start gap-3 border border-white/12 hover:border-white/25 px-4 py-3 cursor-pointer transition-colors">
              <input type="checkbox" checked={sendInvoiceOnCreate} onChange={e => setSendInvoiceOnCreate(e.target.checked)} className="accent-primary mt-0.5" />
              <span>
                <span className="text-sm text-white flex items-center gap-1.5"><Send className="w-3.5 h-3.5 text-primary" />{tr("Email the customer an invoice to pay")}</span>
                <span className="block text-xs text-gray-500 mt-0.5">
                  {tr("Sends a Stripe payment link so they can enter their card. Off means you'll collect payment another way (Charge Card / Send Invoice are still available from the table).")}
                </span>
              </span>
            </label>
          </div>
        </Modal>
      )}

      {/* Charge Card Modal */}
      {chargeBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0f0f0f] border border-white/10 w-full max-w-md max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 shrink-0">
              <div>
                <h2 className="text-sm uppercase tracking-widest font-semibold">{tr("Charge Card")}</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  {tr("Booking #RM-{0} — {1}", String(chargeBooking.id).padStart(6, "0"), chargeBooking.passengerName)}
                </p>
              </div>
              <button
                onClick={() => { setChargeBooking(null); setChargeClientSecret(null); }}
                className="text-muted-foreground hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 py-6 overflow-y-auto flex-1">
              <div className="flex items-center gap-2 text-xs text-amber-400 border border-amber-400/20 bg-amber-400/5 px-3 py-2 mb-6">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{tr("Charging ")}<strong>${chargeBooking.priceQuoted.toFixed(2)}</strong>{tr(" to the passenger's card. Booking will move to ")}<em>{tr("Pending")}</em>{tr(" on success.")}</span>
              </div>
              {chargeClientSecret && chargePublishableKey ? (
                <StripePaymentForm
                  clientSecret={chargeClientSecret}
                  publishableKey={chargePublishableKey}
                  amount={chargeBooking.priceQuoted}
                  onSuccess={(id) => void handlePaymentSuccess(id)}
                  onError={(msg) => toast({ title: tr("Payment failed"), description: tr(msg), variant: "destructive" })}
                />
              ) : (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cancel Booking Modal */}
      {cancelPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0f0f0f] border border-white/10 w-full max-h-[90vh] overflow-y-auto max-w-md">
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
              <div>
                <h2 className="text-sm uppercase tracking-widest font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />{tr(" Cancel Booking")}
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  #{tr("RM-{0}", String(cancelPreview.booking.id).padStart(6, "0"))} — {cancelPreview.booking.passengerName}
                </p>
              </div>
              <button onClick={() => setCancelPreview(null)} className="text-muted-foreground hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-6 space-y-5">
              {/* Policy message */}
              <div className={`border p-4 text-sm flex items-start gap-2 ${cancelPreview.policy.tier === "free" ? "border-green-500/30 bg-green-500/5 text-green-400" : "border-amber-500/30 bg-amber-500/5 text-amber-400"}`}>
                {cancelPreview.policy.tier === "free"
                  ? <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                <span>{tr(cancelPreview.policy.message)}</span>
              </div>

              {/* Fee breakdown */}
              <div className="space-y-2 text-sm border border-white/8 p-4">
                <div className="flex justify-between text-muted-foreground">
                  <span>{tr("Booking Total")}</span>
                  <span>${cancelPreview.policy.priceQuoted.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className={cancelPreview.policy.feeAmount > 0 ? "text-red-400" : "text-muted-foreground"}>
                    {tr("Cancellation Fee {0}", cancelPreview.policy.feePercent > 0 ? `(${cancelPreview.policy.feePercent}%)` : "")}
                  </span>
                  <span className={cancelPreview.policy.feeAmount > 0 ? "text-red-400" : "text-muted-foreground"}>
                    {cancelPreview.policy.feeAmount > 0 ? `$${cancelPreview.policy.feeAmount.toFixed(2)}` : tr("None")}
                  </span>
                </div>
                <div className="flex justify-between font-medium pt-2 border-t border-white/8 text-base">
                  <span>{tr("Passenger Refund")}</span>
                  <span className="text-primary">${cancelPreview.policy.netRefund.toFixed(2)}</span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                {tr("This will cancel the booking, notify both the admin and the passenger by email, and automatically refund ${0} to the passenger's card via Stripe, per the cancellation policy above.", cancelPreview.policy.netRefund.toFixed(2))}
              </p>
            </div>

            <div className="px-6 py-5 border-t border-white/10 flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setCancelPreview(null)}
                disabled={cancelConfirming}
                className="rounded-none border-white/20 text-white hover:bg-white/10 text-xs uppercase tracking-widest"
              >
                {tr("Keep Booking")}
              </Button>
              <Button
                onClick={() => void handleConfirmCancel()}
                disabled={cancelConfirming}
                className="bg-red-600 hover:bg-red-700 text-white rounded-none text-xs uppercase tracking-widest px-6"
              >
                {cancelConfirming
                  ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />{tr("Cancelling...")}</>
                  : <><XCircle className="w-3.5 h-3.5 mr-2" />{tr("Confirm Cancel")}</>}
              </Button>
            </div>
          </div>
        </div>
      )}
      {editingBooking && (
        <EditBookingModal
          booking={editingBooking}
          token={token ?? ""}
          onClose={() => setEditingBooking(null)}
          onSaved={refetch}
        />
      )}
    </PortalLayout>
  );
}
