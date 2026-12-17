import { db, settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

/** Settings key for the Google "write a review" link (Admin → Settings). */
export const GOOGLE_REVIEW_URL_KEY = "google_review_url";

/**
 * The Google review link set in Admin → Settings, or null when it is not set
 * or is not an https link. Review emails to passengers without an account
 * use it: they cannot rate a trip on the site without signing in.
 */
export async function getGoogleReviewUrl(): Promise<string | null> {
  try {
    const [row] = await db
      .select({ value: settingsTable.value })
      .from(settingsTable)
      .where(eq(settingsTable.key, GOOGLE_REVIEW_URL_KEY));
    const value = row?.value?.trim() ?? "";
    return /^https:\/\/\S+$/i.test(value) ? value : null;
  } catch {
    return null;
  }
}
