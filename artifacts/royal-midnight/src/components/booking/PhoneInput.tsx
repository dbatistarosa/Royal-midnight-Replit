import { useEffect, useMemo, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage, useTr, type Language } from "@/lib/i18n";

/**
 * Country code + national number. Emits the number in E.164 (+13055550123)
 * so the booking, the lead and any SMS/WhatsApp follow-up get one format.
 *
 * Countries our passengers come from most are listed first; the rest follow
 * alphabetically.
 */
const PRIORITY: CountryCode[] = ["US", "CA", "DO", "PR", "MX", "CO", "VE", "BR", "AR", "GB", "ES"];

function countryNamer(language: Language): (code: CountryCode) => string {
  const names =
    typeof Intl !== "undefined" && "DisplayNames" in Intl
      ? new Intl.DisplayNames([language], { type: "region" })
      : null;
  return (code) => names?.of(code) ?? code;
}

/** Split a stored number (E.164 or legacy free text) into country + national digits. */
export function splitPhone(value: string, fallback: CountryCode = "US"): { country: CountryCode; national: string } {
  if (!value) return { country: fallback, national: "" };
  const parsed = parsePhoneNumberFromString(value, fallback);
  if (parsed?.country) return { country: parsed.country, national: parsed.nationalNumber };
  return { country: fallback, national: value.replace(/[^\d]/g, "") };
}

/** Combine a country and what the passenger typed into E.164 (best effort if invalid). */
export function toE164(country: CountryCode, national: string): string {
  const digits = national.replace(/[^\d]/g, "");
  if (!digits) return "";
  const parsed = parsePhoneNumberFromString(national, country);
  return parsed ? parsed.number : `+${getCountryCallingCode(country)}${digits}`;
}

export function PhoneInput({
  value,
  country,
  onChange,
  inputClassName,
}: {
  value: string;
  country: CountryCode;
  onChange: (e164: string, country: CountryCode) => void;
  inputClassName?: string;
}) {
  const tr = useTr();
  const language = useLanguage();
  const countryName = useMemo(() => countryNamer(language), [language]);
  const [national, setNational] = useState(() => splitPhone(value, country).national);

  // Re-sync when the number is set from outside (sign-in autofill, draft restore).
  useEffect(() => {
    if (value !== toE164(country, national)) setNational(splitPhone(value, country).national);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const options = useMemo(() => {
    const rest = getCountries()
      .filter((c) => !PRIORITY.includes(c))
      .sort((a, b) => countryName(a).localeCompare(countryName(b)));
    return [...PRIORITY, ...rest];
  }, [countryName]);

  return (
    <div className="flex gap-2">
      <Select
        value={country}
        onValueChange={(c) => onChange(toE164(c as CountryCode, national), c as CountryCode)}
      >
        <SelectTrigger aria-label={tr("Country code")} className={`${inputClassName ?? ""} w-[118px] shrink-0 [&>span]:text-white`}>
          <SelectValue>
            {country} +{getCountryCallingCode(country)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className="bg-[#0d0d0d] border-white/15 text-white max-h-72">
          {options.map((c) => (
            <SelectItem key={c} value={c}>
              {countryName(c)} (+{getCountryCallingCode(c)})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={country === "US" || country === "CA" ? "(305) 555-0123" : tr("Phone number")}
        className={`${inputClassName ?? ""} flex-1`}
        value={national}
        onChange={(e) => {
          setNational(e.target.value);
          onChange(toE164(country, e.target.value), country);
        }}
      />
    </div>
  );
}
