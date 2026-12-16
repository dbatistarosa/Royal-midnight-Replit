import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** Returns the number in E.164 (+13055550123), or null if it is not a valid phone number. */
export function normalizePhone(phone: string, country?: string): string | null {
  const parsed = parsePhoneNumberFromString(phone, country?.toUpperCase() as CountryCode | undefined);
  return parsed && parsed.isValid() ? parsed.number : null;
}
