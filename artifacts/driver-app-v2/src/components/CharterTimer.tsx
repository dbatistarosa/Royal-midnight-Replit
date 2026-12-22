import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Card } from "@/components/Card";
import { charterClock, floridaClockTime, GRACE_MINUTES } from "@/trip/charterClock";

const TONE = { running: "text-gold", grace: "text-warning", billing: "text-danger" } as const;

/** The live clock of an hourly trip, from the moment the chauffeur starts it. */
export function CharterTimer({ startedAt, charterHours }: { startedAt: string | null; charterHours: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const clock = charterClock({ startedAt, charterHours, now });
  if (!clock) return null;
  const tone = TONE[clock.state];

  return (
    <Card className="mb-4">
      <View className="flex-row justify-between items-end">
        <View>
          <Text className="text-[11px] uppercase text-muted">Hourly service · {charterHours} h booked</Text>
          <Text className={`font-serif text-3xl mt-1 ${tone}`} style={{ fontVariant: ["tabular-nums"] }}>{clock.elapsed}</Text>
        </View>
        <View className="items-end">
          <Text className="text-[11px] uppercase text-muted">{clock.state === "running" ? "Time left" : "Over by"}</Text>
          <Text className={`text-lg ${tone}`}>
            {clock.state === "running"
              ? `${Math.floor(clock.remainingMinutes / 60)}h ${clock.remainingMinutes % 60}m`
              : `${clock.overtimeMinutes} min`}
          </Text>
        </View>
      </View>
      <Text className="text-white text-sm mt-3">
        Started at {floridaClockTime(new Date(startedAt!))} · ends at {floridaClockTime(clock.endsAt)} (Florida time)
      </Text>
      {clock.state === "grace" ? (
        <Text className="text-warning text-sm mt-2">
          {clock.graceLeftMinutes} min of the free allowance left. After that the passenger is charged another full hour.
        </Text>
      ) : null}
      {clock.state === "billing" ? (
        <Text className="text-danger text-sm mt-2">
          Past the {GRACE_MINUTES}-minute allowance: {clock.extraHours} extra {clock.extraHours === 1 ? "hour" : "hours"} will be charged when you complete the trip.
        </Text>
      ) : null}
    </Card>
  );
}
