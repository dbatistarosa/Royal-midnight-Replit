import { businessDate, businessMidnight, addBusinessDays } from "./businessTime.js";
import { getGoogleReviewUrl } from "./googleReview.js";
import { withMailScope } from "./mailOutbox.js";
import { rows } from "./durability.js";
import { eq, and, gt, isNull, gte, or, inArray } from "drizzle-orm";
import { sql } from "drizzle-orm";
// `pool` went unused when the reminder body moved out to tripReminders.ts.
// noUnusedLocals is off, so the build tolerated it — which is exactly why it
// sat there looking like this file still opened raw connections.
import { db } from "@workspace/db";
import { logger } from "./logger";
import { JobFailures } from "./jobFailures.js";
import { safeDecryptField, lastN } from "./encrypt.js";
// Reminders and driver-confirmation enforcement live in their own module now:
// the window-based version that used to sit here matched nothing on a
// scheduler that runs late. Re-exported so routes/cron.ts keeps its import.
export { sendTripReminders } from "./tripReminders.js";

export async function sendReviewRequests(): Promise<void> {
  const failures = new JobFailures("review-requests");
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // ignore anything older than a week
  const { bookingsTable } = await import("@workspace/db");
  const { sendReviewRequestEmail } = await import("./mailer.js");

  const candidates = await db
    .select({ id: bookingsTable.id })
    .from(bookingsTable)
    .where(and(
      eq(bookingsTable.status, "completed"),
      isNull(bookingsTable.reviewRequestSentAt),
      gte(bookingsTable.updatedAt, cutoff),
    ));

  for (const { id } of candidates) {
    const [claimed] = await db
      .update(bookingsTable)
      .set({ reviewRequestSentAt: new Date() })
      .where(and(eq(bookingsTable.id, id), isNull(bookingsTable.reviewRequestSentAt)))
      .returning();

    if (!claimed) continue; // already claimed by a concurrent run

    try {
      await sendReviewRequestEmail({
        id: claimed.id,
        passengerName: claimed.passengerName,
        passengerEmail: claimed.passengerEmail,
        pickupAddress: claimed.pickupAddress,
        dropoffAddress: claimed.dropoffAddress,
        pickupAt: claimed.pickupAt.toISOString(),
        vehicleClass: claimed.vehicleClass ?? "standard",
        passengers: claimed.passengers ?? 1,
        priceQuoted: parseFloat(String(claimed.priceQuoted)),
        trackingToken: claimed.trackingToken ?? null,
        hasAccount: claimed.userId != null,
        googleReviewUrl: claimed.userId == null ? await getGoogleReviewUrl() : null,
      });
      logger.info({ bookingId: claimed.id }, "Review request sent");
    } catch (err) {
      // Give the claim back so tomorrow's run tries again.
      await db.update(bookingsTable).set({ reviewRequestSentAt: null }).where(eq(bookingsTable.id, id));
      failures.record(`booking ${id}`, err);
    }
  }
  failures.throwIfAny();
}

export async function runWeeklyPayoutIfNeeded(): Promise<void> {
  const failures = new JobFailures("weekly-payouts");
  const now = new Date();
  const localDay=businessDate(now);
  if(new Date(localDay+'T12:00:00Z').getUTCDay()!==1)return;

  const { emailLogsTable, driversTable, bookingsTable } = await import("@workspace/db");
  const todayStart = businessMidnight(localDay);

  const recent = await db.select({ id: emailLogsTable.id })
    .from(emailLogsTable)
    .where(and(eq(emailLogsTable.type, "weekly_payout_admin_report"), gte(emailLogsTable.sentAt, todayStart)))
    .limit(1);

  if (recent.length > 0) { logger.info("Weekly payout already sent today — skipping"); return; }

  logger.info("Sending scheduled weekly payout emails...");

  // Shared with the admin board and the manual send button. This was a third
  // hand-written copy of the same arithmetic and had already drifted: it paid
  // commission on the fare base alone, with no overtime and no add-ons, and
  // it passed the whole decrypted account number into the statement instead
  // of its last four.
  const { resolvePayoutWeek, computeWeeklyEarnings, loadApprovedDrivers, emptyWeekEarnings } =
    await import("./weeklyPayouts.js");

  // The scheduled run covers the seven days ending today, not the current
  // Monday-anchored week — it fires on a Monday morning for the week just
  // finished.
  const week = resolvePayoutWeek(addBusinessDays(localDay,-7));
  const { weekLabel } = week;

  const { commissionPct, byDriver } = await computeWeeklyEarnings(week);
  const drivers = await loadApprovedDrivers();

  const { sendWeeklyDriverPayout, sendWeeklyPayoutAdminReport } = await import("./mailer.js");
  const payouts = drivers.map(d => {
    const e = byDriver.get(d.id) ?? emptyWeekEarnings(d.id);
    return {
      driverId: d.id, driverName: d.name, driverEmail: d.payoutEmail ?? d.email,
      rides: e.rides, grossEarnings: e.grossEarnings,
      commission: e.commission, extrasTotal: e.extrasTotal, tipsTotal: e.tipsTotal,
      commissionPct, driverNet: e.driverNet, weekLabel,
      bankName: d.payoutBankName ?? null,
      routingNumber: safeDecryptField(d.payoutRoutingNumber),
      accountLast4: lastN(d.payoutAccountNumber, 4),
      legalName: d.payoutLegalName ?? null,
    };
  });

  for (const p of payouts) {
    try { await withMailScope('weekly:'+week.weekStart.toISOString()+':driver:'+p.driverId,()=>sendWeeklyDriverPayout(p)); }
    catch (err) { failures.record(`driver ${p.driverId}`, err); }
  }
  await withMailScope("weekly:"+week.weekStart.toISOString()+":admin",()=>sendWeeklyPayoutAdminReport({
    weekLabel, payouts, commissionPct,
    totalGross: Math.round(payouts.reduce((s, p) => s + p.grossEarnings, 0) * 100) / 100,
    totalDriverNet: Math.round(payouts.reduce((s, p) => s + p.driverNet, 0) * 100) / 100,
  }));
  logger.info({ driverCount: drivers.length, weekLabel }, "Weekly payout emails sent");
  failures.throwIfAny();
}

export async function runComplianceEnforcement(): Promise<void> {
  const failures = new JobFailures("compliance-check");
  // Runs once a day from the Vercel cron. It used to return early unless the
  // clock read 00:00 to 00:05 UTC, but Vercel fires daily crons anywhere in the
  // scheduled hour (the run log shows 00:25), so the check never got past that
  // line and no driver was ever warned or held. Every step below is safe to
  // repeat: the hold is only set once and each email has a dedupe key.
  const now = new Date();
  const { driversTable, bookingsTable } = await import("@workspace/db");
  const { sendComplianceLockoutAdmin, sendComplianceReminder } = await import("./mailer.js");
  const { evaluateCompliance, COMPLIANCE_HOLD_KEEP_BOOKING_IDS } = await import("./compliance.js");
  const todayStr = now.toISOString().slice(0, 10);

  const drivers = await db.select({
    id: driversTable.id, name: driversTable.name, email: driversTable.email,
    complianceHold: driversTable.complianceHold,
    licenseExpiry: driversTable.licenseExpiry,
    regExpiry: driversTable.regExpiry,
    insuranceExpiry: driversTable.insuranceExpiry,
  }).from(driversTable);

  for (const driver of drivers) {
    const docs = evaluateCompliance(driver, todayStr);

    // 30 days or less before expiry: one reminder per document and expiry
    // date, so the driver hears once and again only after a new date.
    for (const doc of docs.filter(d => d.state === "expiring")) {
      try {
        await withMailScope(`compliance:expiring:${driver.id}:${doc.label}:${doc.expiry}`, () =>
          sendComplianceReminder({
            to: driver.email, driverName: driver.name,
            docType: doc.label, expiryDate: doc.expiry, daysRemaining: doc.daysRemaining,
          }));
      } catch (emailErr) {
        failures.record(`reminder to driver ${driver.id}`, emailErr);
      }
    }

    // Expired: hold the driver. The old check skipped anyone with any
    // approved document of that type on file, even one whose own expiry had
    // passed, so a driver who once uploaded insurance was never held again.
    // Approving a renewal writes its expiry onto the driver row, so the row's
    // dates are the whole answer.
    const expired = docs.filter(d => d.state === "expired");
    if (expired.length === 0) continue;

    for (const doc of expired) {
      try {
        await withMailScope(`compliance:expired:${driver.id}:${doc.label}:${doc.expiry}`, () =>
          sendComplianceReminder({
            to: driver.email, driverName: driver.name,
            docType: doc.label, expiryDate: doc.expiry, daysRemaining: doc.daysRemaining,
          }));
      } catch (emailErr) {
        failures.record(`expired notice to driver ${driver.id}`, emailErr);
      }
    }

    if (driver.complianceHold) continue;

    const [held] = await db.update(driversTable).set({ complianceHold: true })
      .where(and(eq(driversTable.id, driver.id), eq(driversTable.complianceHold, false)))
      .returning({ id: driversTable.id });
    if (!held) continue; // a concurrent run got there first
    logger.info({ driverId: driver.id, docs: expired.map(d => d.label) }, "Driver placed on compliance_hold");

    // A held driver's upcoming rides go back to the dispatch pool so a
    // driver with an expired document carries no passenger. The only
    // exception is the owner's test booking (COMPLIANCE_HOLD_KEEP_BOOKING_IDS).
    const upcoming = await db.select({ id: bookingsTable.id })
      .from(bookingsTable)
      .where(and(
        eq(bookingsTable.driverId, driver.id),
        gt(bookingsTable.pickupAt, now),
        or(eq(bookingsTable.status, "confirmed"), eq(bookingsTable.status, "pending")),
      ));
    const keptBookings = upcoming.filter(b => COMPLIANCE_HOLD_KEEP_BOOKING_IDS.has(b.id));
    const toRelease = upcoming.filter(b => !COMPLIANCE_HOLD_KEEP_BOOKING_IDS.has(b.id));

    if (toRelease.length > 0) {
      await db.update(bookingsTable)
        .set({ driverId: null, status: "pending", updatedAt: new Date() })
        .where(and(
          eq(bookingsTable.driverId, driver.id),
          inArray(bookingsTable.id, toRelease.map(b => b.id)),
        ));
    }

    try {
      await withMailScope(`compliance:lockout:${driver.id}:${todayStr}`, () =>
        sendComplianceLockoutAdmin({
          driverName: driver.name, driverEmail: driver.email,
          docType: expired.map(d => d.label).join(", "),
          expiryDate: expired.map(d => d.expiry).join(", "),
          ridesUnassigned: toRelease.length,
          ridesKept: keptBookings.map(b => b.id),
        }));
    } catch (emailErr) {
      failures.record(`lockout alert for driver ${driver.id}`, emailErr);
    }
  }
  failures.throwIfAny();
}

/** The free database plan turns read-only at 500 MB, which stops bookings. */
const DATABASE_ALERT_MB = 350;

export async function checkDatabaseSize(): Promise<void> {
  const [row] = rows<{ mb: number }>(await db.execute(
    sql`SELECT (pg_database_size(current_database()) / 1048576)::int AS mb`,
  ));
  if (row && row.mb >= DATABASE_ALERT_MB) {
    throw new Error(`The database is at ${row.mb} MB and stops accepting bookings at 500 MB`);
  }
}
