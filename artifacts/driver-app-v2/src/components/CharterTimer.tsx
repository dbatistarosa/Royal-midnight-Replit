import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Card } from "@/components/Card";
import { charterClock, floridaClockTime, GRACE_MINUTES } from "@/trip/charterClock";
import { useTr } from "@/i18n";

const TONE = { running: "text-gold", grace: "text-warning", billing: "text-danger" } as const;

/** The live clock of an hourly trip, from the moment the chauffeur starts it. */
export function CharterTimer({ startedAt, charterHours }: { startedAt: string | null; charterHours: number | null }) {
  const tr = useTr();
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
          <Text className="text-[11px] uppercase text-muted">{tr("Hourly service · {0} h booked", charterHours)}</Text>
          <Text className={`font-serif text-3xl mt-1 ${tone}`} style={{ fontVariant: ["tabular-nums"] }}>{clock.elapsed}</Text>
        </View>
        <View className="items-end">
          <Text className="text-[11px] uppercase text-muted">{clock.state === "running" ? tr("Time left") : tr("Over by")}</Text>
          <Text className={`text-lg ${tone}`}>
            {clock.state === "running"
              ? `${Math.floor(clock.remainingMinutes / 60)}h ${clock.remainingMinutes % 60}m`
              : tr("{0} min", clock.overtimeMinutes)}
          </Text>
        </View>
      </View>
      <Text className="text-white text-sm mt-3">
        {tr("Started at {0} · ends at {1} (Florida time)", floridaClockTime(new Date(startedAt!)), floridaClockTime(clock.endsAt))}
      </Text>
      {clock.state === "grace" ? (
        <Text className="text-warning text-sm mt-2">
          {tr("{0} min of the free allowance left. After that the passenger is charged another full hour.", clock.graceLeftMinutes)}
        </Text>
      ) : null}
      {clock.state === "billing" ? (
        <Text className="text-danger text-sm mt-2">
          {tr("Past the {0}-minute allowance: {1} extra {2} will be charged when you complete the trip.", GRACE_MINUTES, clock.extraHours, clock.extraHours === 1 ? tr("hour") : tr("hours"))}
        </Text>
      ) : null}
    </Card>
  );
}
