import { useState } from "react";
import { Linking, Platform, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  useBooking,
  useTripChecklist,
  useTripOnWay,
  useTripOnLocation,
  useTripStart,
  useTripComplete,
} from "@/api/hooks";
import { ScreenContainer } from "@/components/ScreenContainer";
import { Card } from "@/components/Card";
import { CharterTimer } from "@/components/CharterTimer";
import { GoldButton } from "@/components/GoldButton";
import { colors } from "@/theme/colors";
import { parseStops } from "@/trip/charterClock";
import { useTr } from "@/i18n";

const STEPS = ["confirmed", "on_way", "on_location", "in_progress", "completed"] as const;
const STEP_LABELS: Record<string, string> = {
  confirmed: "Checklist",
  on_way: "On the Way",
  on_location: "Arrived",
  in_progress: "In Progress",
  completed: "Complete",
};

function callPassenger(phone: string) {
  Linking.openURL(`tel:${phone}`).catch(() => {});
}

// Platform.OS branch, not a .catch() fallback: Linking.openURL resolves for
// any https:// URL as long as some browser can open it, which is true on
// virtually every Android device -- the Apple Maps URL "succeeds" by opening
// a webpage instead of failing over to Google Maps, so the fallback never
// actually ran on the platform this app ships on.
function openNavigation(address: string) {
  const encoded = encodeURIComponent(address);
  const url =
    Platform.OS === "ios"
      ? `https://maps.apple.com/?daddr=${encoded}`
      : `https://www.google.com/maps/dir/?api=1&destination=${encoded}`;
  Linking.openURL(url).catch(() => {});
}

export default function TripScreen() {
  const tr = useTr();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const id = Number(bookingId);
  const { data: booking, isError, refetch, isRefetching } = useBooking(id);
  const checklist = useTripChecklist(id);
  const onWay = useTripOnWay(id);
  const onLocation = useTripOnLocation(id);
  const start = useTripStart(id);
  const complete = useTripComplete(id);
  const [error, setError] = useState<string | null>(null);

  // isError, not just "!booking": without this, a failed fetch (network blip,
  // a stale bookingId) looked identical to "still loading" forever -- on the
  // one screen that advances an active, paying trip through its stages.
  if (isError) {
    return (
      <ScreenContainer scroll={false}>
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-danger text-sm mb-4 text-center">{tr("Could not load this trip. Check your connection.")}</Text>
          <GoldButton label={tr("Retry")} variant="outline" onPress={() => void refetch()} loading={isRefetching} />
        </View>
      </ScreenContainer>
    );
  }

  if (!booking) {
    return (
      <ScreenContainer scroll={false}>
        <View className="flex-1 items-center justify-center">
          <Text className="text-muted">{tr("Loading trip…")}</Text>
        </View>
      </ScreenContainer>
    );
  }

  if (booking.status === "completed") {
    const total = booking.totalPrice ?? booking.driverEarnings;
    return (
      <ScreenContainer scroll={false}>
        <View className="flex-1 items-center justify-center px-4">
          <Ionicons name="checkmark-circle" size={64} color={colors.success} />
          <Text className="font-serif text-2xl text-white mt-4 mb-1">{tr("Trip Complete")}</Text>
          <Text className="text-muted text-sm mb-6">{booking.passengerName}</Text>
          <Card className="w-full mb-6">
            <View className="flex-row justify-between mb-2">
              <Text className="text-muted text-sm">{tr("Earnings")}</Text>
              <Text className="text-white">${booking.driverEarnings.toFixed(2)}</Text>
            </View>
            {booking.tipAmount ? (
              <View className="flex-row justify-between mb-2">
                <Text className="text-muted text-sm">{tr("Tip")}</Text>
                <Text className="text-success">${booking.tipAmount.toFixed(2)}</Text>
              </View>
            ) : null}
            <View className="flex-row justify-between pt-2 border-t border-border">
              <Text className="text-white font-sans-medium">{tr("Total")}</Text>
              <Text className="font-serif text-gold text-lg">${total.toFixed(2)}</Text>
            </View>
          </Card>
          <GoldButton label={tr("Back to Home")} onPress={() => router.replace("/(app)")} />
        </View>
      </ScreenContainer>
    );
  }

  const isHourly = booking.charterMode === "hourly";
  const stops = parseStops(booking.waypoints);
  const currentStepIndex = (STEPS as readonly string[]).indexOf(booking.status);

  async function handlePrimaryAction() {
    setError(null);
    try {
      if (booking!.status === "confirmed") {
        if (!booking!.checklistCompletedAt) await checklist.mutateAsync();
        await onWay.mutateAsync();
      } else if (booking!.status === "on_way") {
        await onLocation.mutateAsync();
      } else if (booking!.status === "on_location") {
        await start.mutateAsync();
      } else if (booking!.status === "in_progress") {
        await complete.mutateAsync();
      }
    } catch {
      setError(tr("Something went wrong. Please try again."));
    }
  }

  const primaryLabel =
    booking.status === "confirmed" ? tr("Confirm Checklist & On My Way") :
    booking.status === "on_way" ? tr("Arrived at Pickup") :
    booking.status === "on_location" ? tr("Start Trip") :
    tr("Complete Trip");

  const isPending = checklist.isPending || onWay.isPending || onLocation.isPending || start.isPending || complete.isPending;

  return (
    <ScreenContainer>
      <View className="pt-4 pb-4">
        <View className="flex-row justify-between">
          {STEPS.slice(0, 4).map((step, i) => (
            <View key={step} className="flex-1 items-center">
              <View className={`h-2 w-full rounded-full ${i <= currentStepIndex ? "bg-gold" : "bg-border"}`} />
              <Text className={`text-[10px] mt-1 ${i <= currentStepIndex ? "text-gold" : "text-muted"}`}>
                {tr(STEP_LABELS[step])}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {isHourly && booking.status === "in_progress" ? (
        <CharterTimer startedAt={booking.tripStartedAt} charterHours={booking.charterHours} />
      ) : null}

      <Card className="mb-4">
        {isHourly && booking.status !== "in_progress" ? (
          <Text className="text-gold text-sm mb-3">
            {tr("Hourly service · {0} h. The clock starts when you tap Start Trip.", booking.charterHours)}
          </Text>
        ) : null}
        <View className="flex-row justify-between items-center mb-3">
          <Text className="text-white font-sans-medium">{booking.passengerName}</Text>
          <Ionicons name="call" size={20} color={colors.gold} onPress={() => callPassenger(booking.passengerPhone)} />
        </View>
        <View className="mb-2">
          <Text className="text-[11px] uppercase text-muted">{tr("Pickup")}</Text>
          <Text className="text-white" onPress={() => openNavigation(booking.pickupAddress)}>{booking.pickupAddress}</Text>
        </View>
        {stops.map((stop, i) => (
          <View key={`${i}-${stop}`} className="mb-2">
            <Text className="text-[11px] uppercase text-muted">{tr("Stop {0}", i + 1)}</Text>
            <Text className="text-white" onPress={() => openNavigation(stop)}>{stop}</Text>
          </View>
        ))}
        <View>
          <Text className="text-[11px] uppercase text-muted">{tr("Drop-off")}</Text>
          <Text className="text-white" onPress={() => openNavigation(booking.dropoffAddress)}>{booking.dropoffAddress}</Text>
        </View>
      </Card>

      {booking.flightNumber ? (
        <Card className="mb-4">
          <View className="flex-row items-center gap-2">
            <Ionicons name="airplane" size={16} color={colors.gold} />
            <Text className="text-[11px] uppercase text-muted">{tr("Flight")}</Text>
          </View>
          <Text className="text-white text-sm mt-1">{booking.flightNumber}</Text>
        </Card>
      ) : null}

      {booking.passengerPreferences ? (
        <Card className="mb-4">
          <Text className="text-[11px] uppercase text-muted mb-2">{tr("Passenger Preferences")}</Text>
          {booking.passengerPreferences.cabinTempF ? (
            <Text className="text-white text-sm mb-1">{tr("Cabin: {0}°F", booking.passengerPreferences.cabinTempF)}</Text>
          ) : null}
          {booking.passengerPreferences.musicPreference ? (
            <Text className="text-white text-sm mb-1">{tr("Music: {0}", booking.passengerPreferences.musicPreference)}</Text>
          ) : null}
          {booking.passengerPreferences.preferredBeverage ? (
            <Text className="text-white text-sm mb-1">{tr("Beverage: {0}", booking.passengerPreferences.preferredBeverage)}</Text>
          ) : null}
          {booking.passengerPreferences.vipNotes ? (
            <Text className="text-gold text-sm mt-1">{booking.passengerPreferences.vipNotes}</Text>
          ) : null}
        </Card>
      ) : null}

      {booking.specialRequests ? (
        <Card className="mb-4">
          <Text className="text-[11px] uppercase text-muted mb-1">{tr("Special Requests")}</Text>
          <Text className="text-white text-sm">{booking.specialRequests}</Text>
        </Card>
      ) : null}

      {error ? <Text className="text-danger text-sm mb-3 text-center">{tr(error)}</Text> : null}

      <GoldButton label={primaryLabel} onPress={handlePrimaryAction} loading={isPending} />
    </ScreenContainer>
  );
}
