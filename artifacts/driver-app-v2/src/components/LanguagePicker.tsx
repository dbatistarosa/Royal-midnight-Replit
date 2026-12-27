import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { setLanguage, useLanguage, type Language } from "@/i18n";

/** Each language is written in itself, so nobody has to read the other one. */
const OPTIONS: { code: Language; name: string }[] = [
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
];

export function LanguagePicker() {
  const language = useLanguage();
  return (
    <View className="flex-row border border-border rounded-md overflow-hidden" accessibilityRole="radiogroup">
      {OPTIONS.map(({ code, name }) => (
        <Pressable
          key={code}
          testID={`language-${code}`}
          onPress={() => setLanguage(code)}
          accessibilityRole="radio"
          accessibilityLabel={name}
          accessibilityState={{ checked: language === code }}
          className={`flex-1 items-center justify-center py-3 ${language === code ? "bg-gold" : ""}`}
        >
          <Text className={`text-sm ${language === code ? "text-background font-sans-medium" : "text-muted"}`}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The first screen on a phone that has not picked a language yet. */
export function ChooseLanguageScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 justify-center px-8">
        <Text className="font-serif text-2xl text-white text-center">Choose your language</Text>
        <Text className="font-serif text-2xl text-gold text-center mb-8">Elige tu idioma</Text>
        {OPTIONS.map(({ code, name }) => (
          <Pressable
            key={code}
            testID={`choose-language-${code}`}
            onPress={() => setLanguage(code)}
            accessibilityRole="button"
            accessibilityLabel={name}
            className="border border-gold rounded-md py-4 mb-3 items-center"
          >
            <Text className="text-gold text-base">{name}</Text>
          </Pressable>
        ))}
        <Text className="text-muted text-xs text-center mt-4">You can change it later in Profile.</Text>
        <Text className="text-muted text-xs text-center mt-1">Puedes cambiarlo después en Perfil.</Text>
      </View>
    </SafeAreaView>
  );
}
