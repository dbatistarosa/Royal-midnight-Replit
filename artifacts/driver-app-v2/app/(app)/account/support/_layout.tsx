import { Stack } from "expo-router";
import { useTr } from "@/i18n";

export default function SupportLayout() {
  const tr = useTr();
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: "#0a0a0f" }, headerStyle: { backgroundColor: "#1a1a2e" }, headerTintColor: "#c9a84c" }}>
      <Stack.Screen name="index" options={{ title: tr("Support") }} />
      <Stack.Screen name="new" options={{ title: tr("New Ticket") }} />
      <Stack.Screen name="[ticketId]" options={{ title: tr("Ticket") }} />
    </Stack>
  );
}
