import { format as dateFnsFormat, formatDistanceToNow as dateFnsDistance } from "date-fns";
import { dateFnsLocale, type Language } from "./index";

/** "December 27, 2026" order becomes "27 de diciembre de 2026" order. */
export function spanishPattern(pattern: string): string {
  return pattern
    .replace(/MMMM d, yyyy/g, "d 'de' MMMM 'de' yyyy")
    .replace(/MMMM d\b/g, "d 'de' MMMM")
    .replace(/MMMM yyyy/g, "MMMM 'de' yyyy")
    .replace(/MMM d, yyyy/g, "d MMM yyyy")
    .replace(/MMM d yyyy/g, "d MMM yyyy")
    .replace(/MMM d\b/g, "d MMM")
    .replace(/'at'/g, "'a las'");
}

/** date-fns format() in the language on screen. */
export function format(date: Date | number | string, pattern: string, language?: Language): string {
  const locale = language === "en" ? undefined : dateFnsLocale();
  return locale ? dateFnsFormat(date, spanishPattern(pattern), { locale }) : dateFnsFormat(date, pattern);
}

/** "5 minutes" / "5 minutos". */
export function formatDistanceToNow(date: Date | number | string): string {
  return dateFnsDistance(date, { locale: dateFnsLocale() });
}
