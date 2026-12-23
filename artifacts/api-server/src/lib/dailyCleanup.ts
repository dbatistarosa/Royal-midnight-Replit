import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { businessDate } from "./businessTime.js";
import { rows } from "./durability.js";
import { JobFailures } from "./jobFailures.js";
import { sendTicketsWaitingAdmin, type WaitingTicket } from "./mailer.js";
import { withMailScope } from "./mailOutbox.js";

/** Once a day: data with no further use, so a leak has less to give away. */
export async function cleanUpOldData(): Promise<void> {
  const failures = new JobFailures("daily-cleanup");
  await failures.guard("expired sessions", () =>
    db.execute(sql`DELETE FROM sessions WHERE expires_at < now()`));
  // The route of a booked trip stays: the privacy page says trip history is
  // kept, and it answers a payment dispute.
  await failures.guard("old driver positions", () =>
    db.execute(sql`DELETE FROM driver_locations WHERE recorded_at < now() - interval '90 days' AND booking_id IS NULL`));
  // The row stays: its dedupe key is what stops the same email going out twice.
  await failures.guard("text of delivered emails", () =>
    db.execute(sql`UPDATE mail_outbox SET html='' WHERE status='sent' AND sent_at < now() - interval '7 days' AND html<>''`));
  failures.throwIfAny();
}

/** A ticket leaves "open" with the office's first reply. */
export async function remindUnansweredTickets(): Promise<void> {
  const tickets = rows<WaitingTicket>(await db.execute(sql`
    SELECT id,name,subject,created_at FROM support_tickets
    WHERE status='open' AND created_at < now() - interval '24 hours' ORDER BY created_at LIMIT 50`));
  if (tickets.length === 0) return;
  await withMailScope(`tickets-waiting:${businessDate(new Date())}`, () => sendTicketsWaitingAdmin(tickets));
}
