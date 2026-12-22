import { expect, it } from "vitest";
import { withoutSecrets } from "./privateUrl";

it.each([
  ["https://x.com/booking-confirmation/abc123", "https://x.com/booking-confirmation/[token]"],
  ["https://x.com/track/abc123?utm_source=google", "https://x.com/track/[token]?utm_source=google"],
  ["https://x.com/pay/abc123#top", "https://x.com/pay/[token]#top"],
  ["https://x.com/auth/reset-password?token=abc123", "https://x.com/auth/reset-password?token=[token]"],
  ["https://x.com/auth/verify-email?a=1&token=abc123&b=2", "https://x.com/auth/verify-email?a=1&token=[token]&b=2"],
  ["https://x.com/book?payment_intent=pi_1&payment_intent_client_secret=pi_1_secret_2", "https://x.com/book?payment_intent=pi_1&payment_intent_client_secret=[token]"],
  ["https://x.com/book?pickup=Miami", "https://x.com/book?pickup=Miami"],
])("%s", (url, shown) => { expect(withoutSecrets(url)).toBe(shown); });
