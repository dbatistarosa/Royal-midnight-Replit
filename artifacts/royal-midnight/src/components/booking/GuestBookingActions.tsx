import { useState } from "react";
import { Link } from "wouter";
import { Loader2, Lock, XCircle } from "lucide-react";
import { API_BASE } from "@/lib/constants";
import { useAuth } from "@/contexts/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export type CancellationPolicy = {
  canCancel: boolean;
  feePercent: number;
  feeAmount: number;
  netRefund: number;
  message: string;
};

/**
 * Manage a booking from its tracking link, with or without an account:
 * cancel it under the normal cancellation policy, and (for guest checkouts)
 * optionally set a password to turn the booking into an account.
 */
export function GuestBookingActions({
  token,
  cancellation,
  hasAccount,
  onChanged,
}: {
  token: string;
  cancellation?: CancellationPolicy | null;
  hasAccount?: boolean;
  onChanged: () => void;
}) {
  const { user, login } = useAuth();
  const [password, setPassword] = useState("");
  // The booking email is asked again before any change: the link alone is
  // not enough, so a forwarded or leaked link can't cancel the ride.
  const [email, setEmail] = useState("");
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const [accountState, setAccountState] = useState<"idle" | "saving" | "done" | "exists">("idle");
  const [accountError, setAccountError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const createAccount = async () => {
    setAccountState("saving");
    setAccountError("");
    try {
      const res = await fetch(`${API_BASE}/bookings/track/${encodeURIComponent(token)}/account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        login(data.user, data.token);
        setAccountState("done");
        return;
      }
      if (data.code === "ACCOUNT_EXISTS") {
        setAccountState("exists");
        return;
      }
      setAccountError(data.error || "Could not create your account.");
      setAccountState("idle");
    } catch {
      setAccountError("Network error. Please try again.");
      setAccountState("idle");
    }
  };

  const cancelBooking = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      const res = await fetch(`${API_BASE}/bookings/track/${encodeURIComponent(token)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not cancel this reservation.");
      onChanged();
    } catch (err) {
      setCancelError((err as Error).message);
    } finally {
      setCancelling(false);
    }
  };

  // Keep the card up after sign-up so the passenger sees it worked.
  const showAccount = (!user && !hasAccount) || accountState === "done";

  return (
    <div className="space-y-4 mb-8 text-left">
      {showAccount && (
        <div className="bg-[#0d0a04] border border-primary/15 p-6">
          {accountState === "done" ? (
            <p className="text-sm text-white">
              Account created. You can find this ride any time under{" "}
              <Link href="/passenger/rides" className="text-primary underline">My Rides</Link>.
            </p>
          ) : accountState === "exists" ? (
            <p className="text-sm text-gray-300">
              You already have an account with this email.{" "}
              <Link href="/auth/login" className="text-primary underline">Sign in</Link> to see this ride with your other trips.
            </p>
          ) : (
            <div className="flex items-start gap-4">
              <Lock className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
              <div className="flex-1 space-y-3">
                <div>
                  <p className="text-sm text-white font-medium">Optional: save your details for next time</p>
                  <p className="text-xs text-gray-500 mt-1">
                    You don't need an account to manage this ride — this page and your confirmation email are enough.
                    Set a password if you'd like all your trips in one place.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="Email used for this booking"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-white/4 border border-white/12 text-white rounded-none h-11 sm:max-w-xs"
                  />
                  <Input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimum 12 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="bg-white/4 border border-white/12 text-white rounded-none h-11 sm:max-w-xs"
                  />
                  <Button
                    type="button"
                    onClick={createAccount}
                    disabled={password.length < 12 || !emailLooksValid || accountState === "saving"}
                    className="bg-primary text-black hover:bg-primary/90 rounded-none uppercase tracking-widest text-xs h-11"
                  >
                    {accountState === "saving" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Account"}
                  </Button>
                </div>
                {accountError && <p className="text-xs text-red-400">{accountError}</p>}
              </div>
            </div>
          )}
        </div>
      )}

      {cancellation?.canCancel && (
        <div className="border border-white/8 p-6">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary mb-2">Need to cancel?</p>
          <p className="text-xs text-gray-400 mb-4">{cancellation.message}</p>
          <div className="mb-4">
            <Input
              type="email"
              autoComplete="email"
              placeholder="Email used for this booking"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-white/4 border border-white/12 text-white rounded-none h-11 sm:max-w-xs"
            />
            <p className="text-[11px] text-gray-600 mt-1">For your security, confirm the email you booked with.</p>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                disabled={cancelling || !emailLooksValid}
                className="border-red-900/40 text-red-400 hover:bg-red-900/20 hover:text-red-300 rounded-none uppercase tracking-widest text-xs h-11"
              >
                {cancelling ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <XCircle className="w-4 h-4 mr-2" />}
                Cancel Reservation
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-[#0d0d0d] border-white/15 text-white rounded-none">
              <AlertDialogHeader>
                <AlertDialogTitle>Cancel this reservation?</AlertDialogTitle>
                <AlertDialogDescription className="text-gray-400">
                  {cancellation.feeAmount > 0
                    ? `A cancellation fee of $${cancellation.feeAmount.toFixed(2)} applies. You will be refunded $${cancellation.netRefund.toFixed(2)}.`
                    : `No fee applies. You will be refunded $${cancellation.netRefund.toFixed(2)}.`}
                  {" "}This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-none">Keep my ride</AlertDialogCancel>
                <AlertDialogAction onClick={cancelBooking} className="rounded-none bg-red-700 hover:bg-red-600 text-white">
                  Yes, cancel
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {cancelError && <p className="text-xs text-red-400 mt-3">{cancelError}</p>}
        </div>
      )}
    </div>
  );
}
