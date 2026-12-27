import { Text, View } from "react-native";
import { Card } from "@/components/Card";
import { useTr } from "@/i18n";

export function StatTile({ label, value }: { label: string; value: string }) {
  const tr = useTr();
  return (
    <Card className="flex-1 items-center">
      <Text className="font-serif text-lg text-gold">{tr(value)}</Text>
      <View className="h-1" />
      <Text className="text-[11px] uppercase tracking-wider text-muted">{tr(label)}</Text>
    </Card>
  );
}
