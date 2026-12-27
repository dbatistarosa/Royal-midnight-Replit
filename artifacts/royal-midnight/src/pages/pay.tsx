import { useEffect, useState } from "react";
import { useRoute, useLocation, Link } from "wouter";
import { Helmet } from "react-helmet-async";
import { Loader2, Calendar, MapPin, Car } from "lucide-react";
import { API_BASE, PHONE_DISPLAY, PHONE_TEL } from "@/lib/constants";
import { StripePaymentForm } from "@/components/payment/StripePaymentForm";
import { formatFlorida } from "@/lib/floridaTime";
import { useTr } from "@/lib/i18n";

/**
 * Payment link for an unpaid web checkout, sent by the team from Checkout
 * Leads (email or WhatsApp). Addressed by the booking's tracking token, the
 * same credential as /booking-confirmation/:token.
 *
 * It runs exactly the calls /book runs at the payment step — /payments/config,
 * /payments/create-intent (authorised by trackingToken), StripePaymentForm and
 * /payments/confirm — so the Stripe flow and webhooks are unchanged. The
 * booking only becomes a reservation once the payment succeeds.
 */
type Booking = {
  id: number;
  status: string;
  passengerName: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupAt: string;
  vehicleClass?: string | null;
  priceQuoted?: number | null;
};

// Same margin the admin link uses: no payment for a trip about to start.
const MIN_LEAD_MS = 2 * 60 * 60 * 1000;

export default function PayPage() {
  const tr = useTr();
  const [, params] = useRoute("/pay/:token");
  const [, setLocation] = useLocation();
  const token = params?.token ?? "";
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loadError, setLoadError] = useState("");
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [publishableKey, setPublishableKey] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [payError, setPayError] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE}/bookings/track/${encodeURIComponent(token)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("This payment link is not valid.");
        setBooking((await r.json()) as Booking);
      })
      .catch((e: Error) => setLoadError(tr(e.message)));
  }, [token]);

  const confirmationUrl = `/booking-confirmation/${token}`;
  const tooLate = booking ? new Date(booking.pickupAt).getTime() - Date.now() < MIN_LEAD_MS : false;
  const payable = booking?.status === "awaiting_payment" && !tooLate && (booking.priceQuoted ?? 0) > 0;

  const startPayment = async () => {
    if (!booking) return;
    setStarting(true);
    setPayError("");
    try {
      const cfg = await fetch(`${API_BASE}/payments/config`);
      if (!cfg.ok) throw new Error("Payment processing is not available. Please call us.");
      const { publishableKey: pk } = (await cfg.json()) as { publishableKey: string };
      const res = await fetch(`${API_BASE}/payments/create-intent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id, amount: booking.priceQuoted, trackingToken: token }),
      });
      const data = (await res.json().catch(() => ({}))) as { clientSecret?: string; error?: string };
      if (!res.ok || !data.clientSecret) throw new Error(data.error || "Could not start the payment. Please try again.");
      setPublishableKey(pk);
      setClientSecret(data.clientSecret);
    } catch (e) {
      setPayError(e instanceof Error ? tr(e.message) : tr("Could not start the payment."));
    } finally {
      setStarting(false);
    }
  };

  const onPaid = async (paymentIntentId: string) => {
    if (!booking) return;
    // Same as /book: confirm directly; the webhook is the safety net.
    await fetch(`${API_BASE}/payments/confirm/${booking.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId }),
    }).catch(() => undefined);
    setLocation(confirmationUrl);
  };

  const baseUrl = `${window.location.origin}${(import.meta.env.BASE_URL ?? "/").replace(/\/$/, "")}`;

  return (
    <div className="min-h-screen bg-[#050505] pt-28 pb-20 px-4">
      <Helmet>
        <title>{tr("Complete your reservation | Royal Midnight")}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="max-w-lg mx-auto border border-white/10 bg-white/[0.02] p-6 sm:p-8 space-y-6">
        <h1 className="font-serif text-2xl text-white">{tr("Complete your reservation")}</h1>

        {loadError && <p className="text-red-400 text-sm">{tr(loadError)}</p>}
        {!booking && !loadError && <Loader2 className="w-6 h-6 animate-spin text-primary" />}

        {booking && (
          <>
            <div className="space-y-3 text-sm text-gray-300">
              <p className="flex gap-2"><Calendar className="w-4 h-4 text-primary shrink-0 mt-0.5" />{formatFlorida(booking.pickupAt, "EEE, MMM d yyyy · h:mm a 'ET'")}</p>
              <p className="flex gap-2"><MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{booking.pickupAddress}<br /><span className="text-gray-400">{tr("to")}</span> {booking.dropoffAddress}</span></p>
              {booking.vehicleClass && <p className="flex gap-2"><Car className="w-4 h-4 text-primary shrink-0 mt-0.5" />{booking.vehicleClass}</p>}
            </div>
            <div className="flex justify-between items-baseline border-t border-white/10 pt-4">
              <span className="text-gray-400 text-sm uppercase tracking-widest">{tr("Total")}</span>
              <span className="text-white text-2xl font-semibold">${(booking.priceQuoted ?? 0).toFixed(2)}</span>
            </div>

            {booking.status !== "awaiting_payment" ? (
              <div className="space-y-3">
                <p className="text-gray-300 text-sm">{tr("This reservation no longer needs payment.")}</p>
                <Link href={confirmationUrl} className="text-primary text-sm underline">{tr("View your reservation")}</Link>
              </div>
            ) : !payable ? (
              <p className="text-gray-300 text-sm">
                {tr("This pickup is too close to pay online. Please call us at ")}
                <a href={`tel:${PHONE_TEL}`} className="text-primary underline">{PHONE_DISPLAY}</a>{tr(" and we'll help you.")}
              </p>
            ) : clientSecret && publishableKey ? (
              <StripePaymentForm
                clientSecret={clientSecret}
                publishableKey={publishableKey}
                amount={booking.priceQuoted ?? 0}
                returnUrl={`${baseUrl}${confirmationUrl}`}
                onSuccess={onPaid}
                onProcessing={onPaid}
                onError={(msg) => setPayError(tr(msg))}
              />
            ) : (
              <button
                type="button"
                onClick={startPayment}
                disabled={starting}
                className="w-full h-12 bg-primary text-black font-semibold uppercase tracking-widest text-sm disabled:opacity-60"
              >
                {starting ? tr("Loading…") : tr("Pay ${0}", (booking.priceQuoted ?? 0).toFixed(2))}
              </button>
            )}
            {payError && <p className="text-red-400 text-sm">{tr(payError)}</p>}
          </>
        )}
      </div>
    </div>
  );
}
