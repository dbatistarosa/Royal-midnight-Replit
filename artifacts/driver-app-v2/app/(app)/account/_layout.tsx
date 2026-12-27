import { Stack } from "expo-router";
import { useTr } from "@/i18n";

export default function AccountLayout() {
  const tr = useTr();
  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: "#0a0a0f" }, headerStyle: { backgroundColor: "#1a1a2e" }, headerTintColor: "#c9a84c" }}>
      <Stack.Screen name="index" options={{ title: tr("Account") }} />
      <Stack.Screen name="payout" options={{ title: tr("Payout & Banking") }} />
      <Stack.Screen name="documents" options={{ title: tr("Documents") }} />
      <Stack.Screen name="support" options={{ headerShown: false }} />
    </Stack>
  );
}
