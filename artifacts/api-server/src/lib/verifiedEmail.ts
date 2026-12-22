import { and, eq, isNotNull } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";

/** The caller's email, or null until they have proved it is theirs. Anyone can
 *  type an address into an account, so an unverified one must never decide
 *  what that account may see. */
export async function verifiedEmail(userId: number): Promise<string | null> {
  const [user] = await db
    .select({ email: usersTable.email })
    .from(usersTable)
    .where(and(eq(usersTable.id, userId), isNotNull(usersTable.emailVerifiedAt)));
  return user?.email ?? null;
}
