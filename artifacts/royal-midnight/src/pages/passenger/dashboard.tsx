import { useGetUserBookings } from "@workspace/api-client-react";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { useAuth } from "@/contexts/auth";
import { API_BASE } from "@/lib/constants";
import { CharterBadge, TripExtras, type TripExtra } from "@/components/TripExtrasAndCharter";
import { LayoutDashboard, Car, MapPin, User, MessageSquare, Plus, BarChart2, Gift, Copy, Check } from "lucide-react";
import { Link } from "wouter";
import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { passengerNavItems } from "@/config/portalNav";
import { formatFlorida } from "@/lib/floridaTime";
import { useTr } from "@/lib/i18n";

type ReferralInfo = { referralCode: string; referralLink: string; creditAmount: number; referredCount: number; rewardedCount: number };

function ReferralCard({ userId, token }: { userId: number; token: string | null }) {
  const tr = useTr();
  const [referral, setReferral] = useState<ReferralInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    // No token gate: this is a child that receives the memory-only bearer as a
    // prop, and it is null after any reload. The same-origin session cookie is
    // what authenticates; the header is sent only when a token happens to exist.
    if (!userId) return;
    fetch(`${API_BASE}/users/${userId}/referral`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(res => (res.ok ? res.json() : null))
      .then(data => data && setReferral(data))
      .catch(() => {});
  }, [userId, token]);

  if (!referral) return null;

  function copyLink() {
    navigator.clipboard.writeText(referral!.referralLink).then(() => {
      setCopied(true);
      toast({ title: tr("Link copied"), description: tr("Your referral link is ready to share.") });
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="bg-card border border-border rounded-lg p-6 mb-8 sm:mb-12">
      <div className="flex items-start gap-3 mb-4">
        <Gift className="h-5 w-5 text-primary mt-0.5" />
        <div>
          <h3 className="font-serif text-lg sm:text-xl">{tr("Invite & Earn ${0}", referral.creditAmount.toFixed(0))}</h3>
          <p className="text-muted-foreground text-sm mt-1">
            {tr("Share your link. When a friend completes their first ride, you both get ${0} in ride credit.", referral.creditAmount.toFixed(0))}
          </p>
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 bg-white/5 border border-border rounded px-4 py-2.5 text-sm text-foreground truncate font-mono">
          {referral.referralLink}
        </div>
        <button
          onClick={copyLink}
          className="inline-flex items-center justify-center gap-2 bg-primary text-black px-4 py-2.5 text-xs font-medium hover:bg-primary/90 uppercase tracking-widest min-h-[44px]"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? tr("Copied") : tr("Copy Link")}
        </button>
      </div>
      {referral.referredCount > 0 && (
        <p className="text-muted-foreground text-xs mt-3">
          {tr("{0} friend{1} referred · {2} reward{3} earned", referral.referredCount, referral.referredCount !== 1 ? "s" : "", referral.rewardedCount, referral.rewardedCount !== 1 ? "s" : "")}
        </p>
      )}
    </div>
  );
}


function PassengerDashboardInner() {
  const tr = useTr();
  const { user, token, isAuthenticated } = useAuth();
  const userId = user?.id;
  const { data: bookings, isLoading } = useGetUserBookings(userId ?? 0, { query: { enabled: !!userId, queryKey: ["userBookings", userId ?? 0] } });

  const upcomingBookings = bookings?.filter(b => ['awaiting_payment', 'authorized', 'pending', 'confirmed', 'in_progress', 'on_way', 'on_location'].includes(b.status)) || [];

  return (
    <PortalLayout title={tr("Passenger Portal")} navItems={passengerNavItems}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 sm:mb-8 gap-3">
        <h1 className="font-serif text-2xl sm:text-3xl">{tr("Welcome Back, {0}", user?.name?.split(" ")[0] ?? tr("Guest"))}</h1>
        <Link 
          href="/book" 
          className="inline-flex items-center gap-2 bg-primary text-black px-4 py-2.5 text-xs font-medium hover:bg-primary/90 uppercase tracking-widest self-start sm:self-auto min-h-[44px]"
        >
          <Plus className="h-4 w-4" />{tr(" Book a Ride")}
        </Link>
      </div>

      {/* A third "Loyalty Status: Gold" tile used to sit here, hardcoded for
          every passenger regardless of ride history — there is no loyalty
          program behind it. Removed rather than left as a promise the product
          doesn't keep; re-add once real tiers exist. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8 sm:mb-12">
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="text-muted-foreground text-sm font-medium mb-2">{tr("Total Rides")}</h3>
          <div className="text-3xl font-serif text-foreground">{bookings?.length || 0}</div>
        </div>
        <div className="bg-card border border-border rounded-lg p-6">
          <h3 className="text-muted-foreground text-sm font-medium mb-2">{tr("Upcoming Rides")}</h3>
          <div className="text-3xl font-serif text-foreground">{upcomingBookings.length}</div>
        </div>
      </div>

      {userId && <ReferralCard userId={userId} token={token} />}

      <h2 className="font-serif text-2xl mb-6">{tr("Upcoming Rides")}</h2>
      
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map(i => (
            <div key={i} className="h-32 bg-card/50 rounded-lg animate-pulse border border-border"></div>
          ))}
        </div>
      ) : upcomingBookings.length > 0 ? (
        <div className="space-y-4">
          {upcomingBookings.map((booking) => (
            <div key={booking.id} className="bg-card border border-border rounded-lg p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm text-primary font-medium mb-1 flex flex-wrap items-center gap-2">
                  <span>{formatFlorida(booking.pickupAt, "PPP 'at' p 'ET'")}</span>
                  <CharterBadge booking={booking as never} />
                </div>
                <div className="font-medium text-base sm:text-lg mb-1 truncate">{booking.pickupAddress}</div>
                <div className="text-muted-foreground text-sm flex items-center gap-2 min-w-0">
                  <span className="w-1 h-1 rounded-full bg-muted-foreground flex-shrink-0"></span>
                  <span className="truncate">{booking.dropoffAddress}</span>
                </div>
                {/* The add-ons the passenger paid for, which appeared on no
                    passenger-facing screen at all until now. */}
                <TripExtras
                  extras={(booking as unknown as { extras?: TripExtra[] | null }).extras}
                  audience="passenger"
                />
              </div>
              <div className="flex sm:flex-col items-center sm:items-end gap-3 sm:gap-2 flex-shrink-0">
                <div className="text-xs px-2 py-1 bg-primary/10 text-primary border border-primary/20 uppercase tracking-widest">
                  {tr(booking.status.toUpperCase())}
                </div>
                <Link href={`/passenger/rides/${booking.id}`} className="text-sm text-primary hover:underline min-h-[44px] flex items-center">
                  {tr("View Details")}
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg p-12 text-center text-muted-foreground">
          <p>{tr("No upcoming rides scheduled.")}</p>
        </div>
      )}
    </PortalLayout>
  );
}

export default function PassengerDashboard() {
  return (
    <AuthGuard requiredRole="passenger">
      <PassengerDashboardInner />
    </AuthGuard>
  );
}
