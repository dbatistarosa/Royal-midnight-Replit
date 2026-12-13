import { withLock } from "./durability.js";
import { withMailScope, withMailTransaction } from "./mailOutbox.js";
import crypto from "crypto";
import { eq, and, isNull, isNotNull } from "drizzle-orm";
import { db, usersTable, bookingsTable, promoCodesTable, settingsTable } from "@workspace/db";

export async function fetchReferralCreditAmount(): Promise<number> {
  const [row] = await db
    .select({ value: settingsTable.value })
    .from(settingsTable)
    .where(eq(settingsTable.key, "referral_credit_amount"));
  const n = parseFloat(row?.value ?? "20");
  return isNaN(n) ? 20 : n;
}

function randomSuffix(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex").toUpperCase();
}

export async function ensureUniqueReferralCode(name: string): Promise<string> {
  const base = (name.split(" ")[0] ?? "RIDE").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6) || "RIDE";

  for (let i = 0; i < 5; i++) {
    const code = `${base}${randomSuffix(2)}`;
    const [existing] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.referralCode, code));
    if (!existing) return code;
  }
  return `RIDE${randomSuffix(4)}`;
}

/**
 * Releases a referee's welcome credit, once, after their email is verified.
 *
 * It used to be minted at signup, before any verification, as a code anyone
 * could redeem — so registering throwaway accounts with your own referral code
 * printed $20 credits. Now the credit waits for a verified address, the
 * `referral_welcome_issued_at` claim makes it once per account even under
 * concurrent verifications, and the code is bound to the referee
 * (`ownerUserId`, one use per user) so it cannot be handed on.
 */
export async function issueRefereeWelcomePromoOnce(userId: number): Promise<void> {
  const amount = await fetchReferralCreditAmount();
  const issued = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(usersTable)
      .set({ referralWelcomeIssuedAt: new Date() })
      .where(and(
        eq(usersTable.id, userId),
        isNotNull(usersTable.referredByUserId),
        isNotNull(usersTable.emailVerifiedAt),
        isNull(usersTable.referralWelcomeIssuedAt),
      ))
      .returning({ name: usersTable.name, email: usersTable.email });
    if (!claimed) return null;
    const code = `WELCOME-${randomSuffix(4)}`;
    await tx.insert(promoCodesTable).values({
      code,
      description: `Referral welcome credit for ${claimed.name}`,
      discountType: "fixed",
      discountValue: String(amount),
      maxUses: 1,
      maxUsesPerUser: 1,
      ownerUserId: userId,
      isActive: true,
    });
    return { ...claimed, code };
  });
  if (!issued) return;
  const { sendReferralWelcomeEmail } = await import("./mailer.js");
  await sendReferralWelcomeEmail({ name: issued.name, email: issued.email, promoCode: issued.code, amount });
}

// Call after a booking transitions to "completed". Rewards the referrer the
// first (and only the first) time their referee finishes a ride.
export async function maybeRewardReferrerForCompletedRide(userId: number): Promise<void> {
  await withLock('referral:' + userId, async tx => {
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, userId));
    if (!user?.referredByUserId || user.referralRewardedAt) return;
    const [completed] = await tx.select({ id: bookingsTable.id }).from(bookingsTable)
      .where(and(eq(bookingsTable.userId, userId), eq(bookingsTable.status, "completed"))).limit(1);
    // A delayed worker may run after a second ride; the reward marker, not the
    // current ride count, determines whether the one-time award is still owed.
    if (!completed) return;
    const [referrer] = await tx.select().from(usersTable).where(eq(usersTable.id, user.referredByUserId));
    if (!referrer) return;
    const [setting] = await tx.select({ value: settingsTable.value }).from(settingsTable)
      .where(eq(settingsTable.key, "referral_credit_amount"));
    const value = Number(setting?.value ?? 20);
    const amount = Number.isFinite(value) && value >= 0 ? value : 20;
    const code = 'REF-' + randomSuffix(4);
    // Bound to the referrer, like the welcome credit: a reward is theirs to use.
    await tx.insert(promoCodesTable).values({ code, description: 'Referral reward for inviting ' + user.name.split(' ')[0],
      discountType: 'fixed', discountValue: String(amount), maxUses: 1, maxUsesPerUser: 1, ownerUserId: referrer.id, isActive: true });
    await tx.update(usersTable).set({ referralRewardedAt: new Date() }).where(eq(usersTable.id, userId));
    const { sendReferralRewardEmail } = await import("./mailer.js");
    await withMailScope('referral:' + userId, () => withMailTransaction(tx, () => sendReferralRewardEmail({
      referrerName: referrer.name, referrerEmail: referrer.email, refereeName: user.name, promoCode: code, amount,
    })));
  });
}
