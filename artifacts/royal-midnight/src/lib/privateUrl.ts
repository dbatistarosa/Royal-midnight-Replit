/** A page address without the secret links carry, safe to send to analytics. */
export function withoutSecrets(url: string): string {
  return url
    .replace(/\/(booking-confirmation|track|pay)\/[^/?#]+/, "/$1/[token]")
    .replace(/([?&](?:token|payment_intent_client_secret)=)[^&#]+/g, "$1[token]");
}
