import { Router, type IRouter, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { db, usersTable, driversTable, passwordResetTokensTable, corporateAccountsTable, objectOwnersTable } from "@workspace/db";
import { RegisterBody, LoginBody, SendOtpBody, VerifyOtpBody } from "@workspace/api-zod";
import crypto from "crypto";
import { z } from "zod";
import { requireAdmin, requireAuth, LEGACY_SESSION_COOKIE, SESSION_COOKIE_NAMES, sessionCookieName } from "../middleware/auth.js";
import { hashPassword, verifyPassword, isLegacyHash } from "../lib/hash.js";
import { sendPasswordResetEmail, sendDriverApplicationReceived, sendNewDriverApplicationAdmin } from "../lib/mailer.js";
import { sendOtpSms } from "../lib/sms.js";
import { storeOtp, verifyOtp } from "../lib/otpStore.js";
import { createSession, revokeSession, revokeAllSessionsForUser, hashSessionToken, SESSION_TTL_MS } from "../lib/session.js";
import { validatePassword } from "../lib/passwordPolicy.js";
import { recordAcceptances } from "../lib/legalAcceptance.js";
import { ensureUniqueReferralCode } from "../lib/referrals.js";
import { hasPgErrorCode, UNDEFINED_TABLE } from "../lib/pgError.js";
import { canonicalObjectPath } from "./storage.js";
import { verifyRegistrationClaim } from "../lib/signedUrl.js";
import { createDriverVehicle } from "../lib/driverVehicles.js";
import { formatZodError } from "../lib/zodError.js";
import { storeFor, otpPhoneLimiter } from "../lib/rateLimit.js";

const router: IRouter = Router();

// Throttle credential-guessing / account-creation abuse. Keyed by IP (express-rate-limit default).
// store: storeFor(...) — without it this resets per Vercel instance, which
// on the login/register endpoints is the one place that matters most; see
// the comment on storeFor() in lib/rateLimit.ts.
const credentialSharedLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: storeFor("credential"),
  message: { error: "Too many attempts. Please try again later." },
});

// Tighter limit for OTP send/verify — SMS has a real per-message cost and a 6-digit
// code is brute-forceable within minutes without this.
const otpSharedLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
  store: storeFor("otp"),
  message: { error: "Too many OTP requests. Please try again later." },
});

// CN-018: the shared limiters pass requests through if the Redis store errors,
// so login and OTP were unthrottled during a Redis outage. Failing closed would
// lock every user out instead. Each shared limiter is paired with an in-memory
// one with the same budget: with Redis healthy it never binds first, and
// without Redis it still caps guessing per instance.
const credentialLocalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: false,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});
const otpLocalLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: false,
  legacyHeaders: false,
  message: { error: "Too many OTP requests. Please try again later." },
});
function chain(first: RequestHandler, second: RequestHandler): RequestHandler {
  return (req, res, next) => first(req, res, (err?: unknown) => (err ? next(err) : second(req, res, next)));
}
const credentialLimiter = chain(credentialSharedLimiter, credentialLocalLimiter);
const otpLimiter = chain(otpSharedLimiter, otpLocalLimiter);

/** A valid bcrypt hash (cost 12) of a throwaway string. Login compares against
 *  it when the email is unknown so both outcomes take the same time (CN-017). */
const TIMING_EQUALIZER_HASH = "$2b$12$Gh6PNHUhPWssMmJwpPqZyeEpHJ.on2QiLwmGSYXxej3.vZGcrPAZa";

/** Issue the session as an HttpOnly cookie.
 *
 *  The web app used to keep this token in localStorage, where any script on the
 *  origin could read it — a single XSS anywhere in the SPA exfiltrated a full
 *  30-day admin session (CN-014). As a cookie it is invisible to page
 *  JavaScript. The token is still returned in the response body because the
 *  React Native driver app has no cookie jar and stores it in expo-secure-store.
 *
 *  SameSite=Lax is correct here: the SPA calls the API on its own origin via the
 *  Vercel /api rewrite, so the cookie is never a cross-site request. */
function cookieIsSecure(): boolean {
  return process.env.NODE_ENV === "production" || !!process.env.VERCEL_ENV;
}

function setSessionCookie(res: import("express").Response, token: string): void {
  const secure = cookieIsSecure();
  res.cookie(sessionCookieName(secure), token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: SESSION_TTL_MS,
    path: "/",
  });
  // Retire the pre-__Host- cookie so a browser never holds two sessions.
  if (secure) res.clearCookie(LEGACY_SESSION_COOKIE, { path: "/" });
}

router.post("/auth/register", credentialLimiter, async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const pwError = validatePassword(parsed.data.password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  const { name, password, phone } = parsed.data;
  // Always a passenger (third audit CN-014). RegisterBody still lists
  // "driver", but a driver made here has no driver record, agreement or
  // documents, and role-only checks would treat it as a chauffeur. Drivers
  // sign up through /auth/driver-register.
  const role = "passenger" as const;
  const email = parsed.data.email.trim().toLowerCase();
  // referralCode isn't part of the generated RegisterBody contract — read it loosely so
  // older/other clients that don't send it keep working unchanged.
  const referralCodeUsed = typeof (req.body as Record<string, unknown> | undefined)?.["referralCode"] === "string"
    ? ((req.body as Record<string, string>)["referralCode"]).trim().toUpperCase()
    : undefined;

  const [existingUser] = await db.select({ id: usersTable.id }).from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);
  if (existingUser) {
    res.status(400).json({ error: "Email already registered" });
    return;
  }
  // Prevent a driver's email from being used to open a passenger/admin account
  const [existingDriver] = await db.select({ id: driversTable.id }).from(driversTable).where(sql`lower(trim(${driversTable.email})) = ${email}`);
  if (existingDriver) {
    res.status(400).json({ error: "This email is already associated with a driver account. Each email can only be used for one portal." });
    return;
  }

  let referredByUserId: number | null = null;
  if (referralCodeUsed) {
    const [referrer] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.referralCode, referralCodeUsed));
    if (referrer) referredByUserId = referrer.id;
  }

  const newReferralCode = await ensureUniqueReferralCode(name);

  const [user] = await db
    .insert(usersTable)
    .values({
      name,
      email,
      phone: phone ?? null,
      role,
      passwordHash: await hashPassword(password),
      referralCode: newReferralCode,
      referredByUserId,
    })
    .returning();

  const token = await createSession(user.id, user.role);
  setSessionCookie(res, token);

  if (referredByUserId) {
    // The welcome credit is released by /auth/verify-email (CN-004); send the
    // link now so a referred customer is not left waiting for it.
    import("./emailVerification.js")
      .then(({ queueEmailVerification }) => queueEmailVerification(user.id))
      .catch(err => req.log.error({ err: err instanceof Error ? err.message : String(err) }, "referral verification email failed"));
  }

  res.status(201).json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      referralCode: user.referralCode,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

router.post("/auth/login", credentialLimiter, async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const { password } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();
  const [user] = await db.select().from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);

  if (!user) {
    await verifyPassword(password, TIMING_EQUALIZER_HASH);
    // Logged without the address (it may be a mistyped real one): enough to
    // see credential stuffing against non-existent accounts (CWE-778).
    req.log.warn({ ip: req.ip, reason: "unknown_account" }, "authentication_failed");
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  if (!user.passwordHash || !await verifyPassword(password, user.passwordHash)) {
    // userId, not the email: logs must not collect PII (CN-022).
    req.log.warn({ ip: req.ip, userId: user.id }, "authentication_failed");
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  // Transparently migrate a legacy SHA-256 hash to bcrypt — this is the only
  // moment the plaintext is available. Non-blocking: a write failure must not
  // stop a valid login, the account just gets upgraded on the next one (CN-012).
  if (isLegacyHash(user.passwordHash)) {
    const upgraded = await hashPassword(password);
    db.update(usersTable)
      .set({ passwordHash: upgraded })
      .where(eq(usersTable.id, user.id))
      .then(() => req.log.info({ userId: user.id }, "legacy password hash upgraded to bcrypt"))
      .catch(err => req.log.error({ err, userId: user.id }, "legacy password upgrade failed"));
  }

  const token = await createSession(user.id, user.role);
  setSessionCookie(res, token);

  let driverId: number | null = null;
  if (user.role === "driver") {
    const [driver] = await db.select({ id: driversTable.id }).from(driversTable).where(eq(driversTable.userId, user.id));
    driverId = driver?.id ?? null;
  }

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
    ...(driverId != null ? { driverId } : {}),
  });
});

/**
 * GET /auth/me — who the current session belongs to, according to the server.
 *
 * The web app restored its user from localStorage and never checked whether the
 * session behind it was still alive, so an expired or revoked session produced a
 * dashboard that rendered normally and stayed empty: AuthGuard saw a user and
 * let the page through, then every data call came back 401 with nothing
 * listening for it. No error, no redirect to the login page, just blank panels.
 *
 * It also means the role the client trusts now comes from the server rather than
 * from a blob the user can edit in DevTools.
 */
router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const caller = req.currentUser!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, caller.userId));
  if (!user) {
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }

  let driverId: number | null = null;
  if (user.role === "driver") {
    const [driver] = await db.select({ id: driversTable.id }).from(driversTable).where(eq(driversTable.userId, user.id));
    driverId = driver?.id ?? null;
  }

  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
    ...(driverId != null ? { driverId } : {}),
  });
});

/** End the current session.
 *
 *  Previously there was no logout route at all, so a token could only expire,
 *  never be revoked. With an HttpOnly cookie the client cannot clear it itself,
 *  so this endpoint is required rather than optional (CN-014). */
router.post("/auth/logout", async (req, res): Promise<void> => {
  const cookies = req.cookies as Record<string, string> | undefined;
  const authHeader = req.headers.authorization;
  const tokens = new Set<string>();
  for (const name of SESSION_COOKIE_NAMES) {
    const t = cookies?.[name]?.trim();
    if (t) tokens.add(t);
  }
  if (authHeader?.startsWith("Bearer ")) {
    const t = authHeader.slice(7).trim();
    if (t) tokens.add(t);
  }

  for (const token of tokens) {
    await revokeSession(token);
  }

  const secure = cookieIsSecure();
  res.clearCookie(sessionCookieName(secure), { path: "/", secure, httpOnly: true, sameSite: "lax" });
  res.clearCookie(LEGACY_SESSION_COOKIE, { path: "/" });
  res.json({ message: "Signed out" });
});

router.post("/auth/send-otp", otpLimiter, otpPhoneLimiter("otp-send", 5), async (req, res): Promise<void> => {
  const parsed = SendOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const { phone } = parsed.data;

  // Math.random() is not a CSPRNG: V8's internal state is recoverable from a
  // handful of observed outputs, which would let an attacker who can request
  // codes to their own phone predict the code issued to anyone else — including
  // an admin (CN-011). crypto.randomInt is uniform and unpredictable.
  const otp = String(crypto.randomInt(100000, 1000000));
  // Persisted (hashed) in otp_codes rather than a per-instance Map — see
  // lib/otpStore.ts for why the Map was both a security and a functional bug.
  await storeOtp(phone, otp);

  // Log only the last 4 digits — the full number is PII and this line is not
  // covered by the redaction list (CN-050).
  req.log.info({ phone: `••••${phone.slice(-4)}` }, "OTP generated — sending via SMS");
  sendOtpSms(phone, otp).catch(err => req.log.error({ err }, "OTP SMS failed (non-fatal)"));
  res.json({ message: "OTP sent successfully" });
});

router.post("/auth/verify-otp", otpLimiter, otpPhoneLimiter("otp-verify", 15), async (req, res): Promise<void> => {
  const parsed = VerifyOtpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const { phone, otp } = parsed.data;

  // Burns the code after too many wrong guesses, so a single issued code cannot
  // be ground down by requests spread across many IPs, and compares in constant
  // time — a plain !== leaks the shared prefix length through timing.
  const verdict = await verifyOtp(phone, String(otp));
  if (verdict === "too_many_attempts") {
    req.log.warn({ phone: `••••${phone.slice(-4)}` }, "otp_attempts_exceeded");
  }
  if (verdict !== "ok") {
    // One message for wrong, expired and burned alike — distinguishing them
    // tells an attacker whether a code is still live.
    res.status(400).json({ error: "Invalid or expired OTP" });
    return;
  }

  // Only a phone proven by an earlier OTP identifies an account. An unverified
  // number on a profile neither grants access to that account (it may be a
  // typo of this caller's number) nor blocks this login (anyone can type
  // anyone's number into a form).
  const verifiedMatches = await db
    .select()
    .from(usersTable)
    .where(and(eq(usersTable.phone, phone), isNotNull(usersTable.phoneVerifiedAt)))
    .limit(2);
  if (verifiedMatches.length > 1) {
    req.log.warn({ userIds: verifiedMatches.map((u) => u.id) }, "otp_login_refused_ambiguous_phone");
    res.status(409).json({ error: "This phone number is linked to more than one account. Please sign in with your email and password." });
    return;
  }
  let [user] = verifiedMatches;

  // An SMS code is a weaker factor than a password, and phone numbers get
  // recycled or SIM-swapped. Privileged accounts must use the password flow.
  if (user && (user.role === "admin" || user.role === "corporate")) {
    req.log.warn({ userId: user.id, role: user.role }, "otp_login_refused_privileged_account");
    res.status(403).json({ error: "This account must sign in with its password." });
    return;
  }

  if (!user) {
    const [newUser] = await db
      .insert(usersTable)
      .values({ name: "Royal Midnight User", email: `${phone.replace(/\D/g, "")}@royalmidnight.temp`, phone, phoneVerifiedAt: new Date(), role: "passenger" })
      .returning();
    user = newUser;
  }

  const token = await createSession(user.id, user.role);
  setSessionCookie(res, token);

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

const DriverRegisterBody = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  // No .min() here on purpose — validatePassword() below is the single
  // source of truth (see passwordPolicy.ts) and returns a message a user can
  // actually act on. A schema-level .min() would reject first with Zod's raw
  // "String must contain at least 12 character(s)" issue array as the error
  // body, which is what shipped to driver applicants until this fix.
  password: z.string(),
  serviceArea: z.string().optional(),
  vehicleYear: z.string().optional(),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleColor: z.string().optional(),
  vehicleClass: z.string().optional(),
  passengerCapacity: z.coerce.number().optional(),
  luggageCapacity: z.coerce.number().optional(),
  hasCarSeat: z.boolean().optional(),
  licenseNumber: z.string().optional(),
  licenseExpiry: z.string().optional(),
  licenseDoc: z.string().optional(),
  regVin: z.string().optional(),
  regPlate: z.string().optional(),
  regExpiry: z.string().optional(),
  regDoc: z.string().optional(),
  insuranceExpiry: z.string().optional(),
  insuranceDoc: z.string().optional(),
  profilePicture: z.string().optional(),
  /** objectPath -> claim issued by POST /storage/registration/uploads/request-url (CN-006). */
  uploadClaims: z.record(z.string(), z.string()).optional(),
  /** Ticked on the final onboarding step. Required: a chauffeur who never
   *  accepted the agreement must not be able to reach the approval queue. */
  agreementAccepted: z.literal(true, {
    message: "The Chauffeur Agreement must be accepted to register.",
  }),
});

router.post("/auth/driver-register", credentialLimiter, async (req, res): Promise<void> => {
  const parsed = DriverRegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const pwError = validatePassword(parsed.data.password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  const { name, email, phone, password, agreementAccepted: _accepted, uploadClaims = {}, ...driverFields } = parsed.data;

  // Only claim documents this applicant actually uploaded (CN-006). Each path
  // must be a storage key with the claim the registration upload route issued
  // for it; anything else would let a leaked path be taken over.
  for (const raw of [driverFields.licenseDoc, driverFields.regDoc, driverFields.insuranceDoc, driverFields.profilePicture]) {
    if (raw == null || raw === "") continue;
    const objectPath = canonicalObjectPath(raw);
    const claim = uploadClaims[raw] ?? (objectPath ? uploadClaims[objectPath] : undefined);
    if (!objectPath || !verifyRegistrationClaim(objectPath, claim)) {
      res.status(400).json({ error: "One of your document uploads has expired or is invalid. Please upload it again." });
      return;
    }
  }

  const [existingUser] = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);
  if (existingUser) {
    const msg = existingUser.role === "driver"
      ? "A driver account with this email already exists."
      : "This email is already registered as a passenger or admin account. Each email can only be used for one portal.";
    res.status(400).json({ error: msg });
    return;
  }
  const [existingDriverRecord] = await db.select({ id: driversTable.id }).from(driversTable).where(sql`lower(trim(${driversTable.email})) = ${email.trim().toLowerCase()}`);
  if (existingDriverRecord) {
    res.status(400).json({ error: "A driver record with this email already exists. Please contact support." });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(usersTable)
      .values({ name, email, phone, role: "driver", passwordHash: await hashPassword(password) })
      .returning();

    const [driver] = await tx
      .insert(driversTable)
      .values({
        userId: user.id,
        name,
        email,
        phone,
        approvalStatus: "pending",
        status: "pending",
        ...driverFields,
      })
      .returning();

    // Registering with vehicle info used to only write the drivers columns
    // above. Fleet (admin) and "My Vehicles" (driver portal) both read from
    // separate tables that never got a row from this handler, so a driver's
    // own vehicle was invisible everywhere except "My Profile" — the same
    // sync createDriverVehicle() does for POST /drivers/:id/vehicles keeps
    // all three in step from account creation on.
    if (driverFields.vehicleMake && driverFields.vehicleModel) {
      await createDriverVehicle(tx, driver.id, {
        year: driverFields.vehicleYear ?? null,
        make: driverFields.vehicleMake,
        model: driverFields.vehicleModel,
        color: driverFields.vehicleColor ?? null,
        vehicleClass: driverFields.vehicleClass ?? null,
        passengerCapacity: driverFields.passengerCapacity ?? null,
        luggageCapacity: driverFields.luggageCapacity ?? null,
        hasCarSeat: driverFields.hasCarSeat ?? false,
        regPlate: driverFields.regPlate ?? null,
        isDefault: true,
      });
    }

    // The license/insurance/registration/profile-photo paths above were
    // uploaded via POST /storage/registration-uploads/request-url before this
    // account existed, so nothing owns them yet — canReadObject() in
    // storage.ts denies everyone but admin until a row shows up here. Same
    // transaction as account creation: an applicant must never end up with a
    // driver record whose documents nobody can read.
    const uploadedDocPaths = [driverFields.licenseDoc, driverFields.regDoc, driverFields.insuranceDoc, driverFields.profilePicture]
      .map(canonicalObjectPath)
      .filter((p): p is string => p !== null);
    if (uploadedDocPaths.length > 0) {
      try {
        await tx
          .insert(objectOwnersTable)
          .values(uploadedDocPaths.map(objectPath => ({ objectPath, ownerUserId: user.id })))
          .onConflictDoNothing({ target: objectOwnersTable.objectPath });
      } catch (err) {
        if (!hasPgErrorCode(err, UNDEFINED_TABLE)) throw err;
        req.log.error("object_owners table is missing — run migration 0006_object_ownership.sql");
      }
    }

    const token = await createSession(user.id, user.role, tx);
    setSessionCookie(res, token);

    return { user, driver, token };
  });

  // Recorded after the account exists so the row can reference it. Outside the
  // transaction and non-blocking on purpose: the applicant has already agreed
  // and their account is created, and failing the registration because an audit
  // insert failed would be the wrong trade. See lib/legalAcceptance.ts.
  void recordAcceptances(req, ["driver_agreement", "terms", "privacy"], {
    userId: result.user.id,
    driverId: result.driver.id,
    email,
  });

  // Same non-blocking rationale as the acceptance record above: the account
  // already exists, so a mail-provider hiccup must not turn into a failed
  // registration. Previously nothing sent either of these at all — the
  // applicant's only confirmation was the in-app screen, and admin had no
  // signal a new application existed short of opening My Fleet and looking.
  void sendDriverApplicationReceived(email, name).catch(err =>
    req.log.error({ err }, "Failed to send driver application received email"),
  );
  void sendNewDriverApplicationAdmin({
    driverId: result.driver.id,
    name,
    email,
    phone,
    serviceArea: driverFields.serviceArea,
    vehicleMake: driverFields.vehicleMake,
    vehicleModel: driverFields.vehicleModel,
    vehicleYear: driverFields.vehicleYear,
  }).catch(err => req.log.error({ err }, "Failed to send new driver application admin email"));

  res.status(201).json({
    token: result.token,
    user: {
      id: result.user.id,
      name: result.user.name,
      email: result.user.email,
      phone: result.user.phone,
      role: result.user.role,
      createdAt: result.user.createdAt.toISOString(),
    },
    driverId: result.driver.id,
  });
});

// Admin-only: create another admin account
const CreateAdminBody = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  // No .min() here on purpose — validatePassword() below is the single
  // source of truth (see passwordPolicy.ts) and returns a message a user can
  // actually act on. A schema-level .min() would reject first with Zod's raw
  // "String must contain at least 12 character(s)" issue array as the error
  // body, which is what shipped to driver applicants until this fix.
  password: z.string(),
  phone: z.string().nullish(),
});

router.post("/auth/admin-register", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateAdminBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const pwError = validatePassword(parsed.data.password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  const { name, email, password, phone } = parsed.data;

  const [existing] = await db.select().from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);
  if (existing) {
    res.status(400).json({ error: "Email already registered" });
    return;
  }

  const [user] = await db
    .insert(usersTable)
    .values({
      name,
      email,
      phone: phone ?? null,
      role: "admin",
      passwordHash: await hashPassword(password),
    })
    .returning();

  res.status(201).json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

// Admin-only: create a corporate account
const CreateCorporateBody = z.object({
  companyName: z.string().min(1),
  contactName: z.string().min(1),
  email: z.string().email(),
  // No .min() here on purpose — validatePassword() below is the single
  // source of truth (see passwordPolicy.ts) and returns a message a user can
  // actually act on. A schema-level .min() would reject first with Zod's raw
  // "String must contain at least 12 character(s)" issue array as the error
  // body, which is what shipped to driver applicants until this fix.
  password: z.string(),
  phone: z.string().nullish(),
  // Billing terms for the new company account — all optional, sensible defaults.
  billingEmail: z.string().email().nullish(),
  netTermsDays: z.number().int().positive().nullish(),
  volumeDiscountPct: z.number().min(0).max(100).nullish(),
});

router.post("/auth/corporate-register", requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateCorporateBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const pwError = validatePassword(parsed.data.password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  const { companyName, contactName, email, password, phone, billingEmail, netTermsDays, volumeDiscountPct } = parsed.data;

  const [existing] = await db.select().from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);
  if (existing) {
    res.status(400).json({ error: "Email already registered" });
    return;
  }

  const [account] = await db
    .insert(corporateAccountsTable)
    .values({
      companyName,
      billingEmail: billingEmail ?? email,
      netTermsDays: netTermsDays ?? 30,
      volumeDiscountPct: String(volumeDiscountPct ?? 0),
    })
    .returning();

  const [user] = await db
    .insert(usersTable)
    .values({
      name: `${companyName} — ${contactName}`,
      email,
      phone: phone ?? null,
      role: "corporate",
      passwordHash: await hashPassword(password),
      corporateAccountId: account.id,
    })
    .returning();

  res.status(201).json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      corporateAccountId: user.corporateAccountId,
      createdAt: user.createdAt.toISOString(),
    },
  });
});

// Admin-only: list all corporate accounts (one row per user; multiple users can
// share a corporateAccountId — see GET /admin/corporate-accounts for the
// company-level billing view with unbilled totals).
router.get("/auth/corporate-accounts", requireAdmin, async (req, res): Promise<void> => {
  const accounts = await db
    .select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, phone: usersTable.phone, corporateAccountId: usersTable.corporateAccountId, createdAt: usersTable.createdAt })
    .from(usersTable)
    .where(eq(usersTable.role, "corporate"));

  res.json(accounts.map(a => ({ ...a, createdAt: a.createdAt.toISOString() })));
});

// POST /auth/forgot-password — generate reset token and return link
router.post("/auth/forgot-password", credentialLimiter, async (req, res): Promise<void> => {
  const email = (req.body?.email as string | undefined)?.trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: "email is required" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(sql`lower(trim(${usersTable.email})) = ${email.trim().toLowerCase()}`);
  if (!user) {
    // Return 200 to avoid user enumeration
    res.json({ message: "If that email is registered, a password reset link has been sent." }); // same text both ways (CN-017b)
    return;
  }

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  // Only the hash is stored (CN-004): a database read must not yield a usable link.
  await db.insert(passwordResetTokensTable).values({ userId: user.id, token: hashSessionToken(token), expiresAt });

  const APP_URL = process.env.APP_URL ?? "https://royalmidnight.com";
  const resetLink = `${APP_URL}/auth/reset-password?token=${token}`;

  // Fire email non-blocking — do not expose whether the email exists in the response
  sendPasswordResetEmail(user.email, user.name, resetLink)
    .catch(err => console.error("[auth] password reset email failed:", err));

  res.json({ message: "If that email is registered, a password reset link has been sent." });
});

// POST /auth/reset-password — validate token and set new password
router.post("/auth/reset-password", credentialLimiter, async (req, res): Promise<void> => {
  const token = (req.body?.token as string | undefined)?.trim();
  const password = (req.body?.password as string | undefined);

  if (!token || typeof password !== "string") {
    res.status(400).json({ error: "token and password are required" });
    return;
  }
  const pwError = validatePassword(password);
  if (pwError) {
    res.status(400).json({ error: pwError });
    return;
  }

  // Consume the token in one statement (CN-004): the old select-then-update
  // let two concurrent requests both redeem the same link.
  const now = new Date();
  const userId = await db.transaction(async (tx) => {
    const [consumed] = await tx
      .update(passwordResetTokensTable)
      .set({ usedAt: now })
      .where(and(
        eq(passwordResetTokensTable.token, hashSessionToken(token)),
        isNull(passwordResetTokensTable.usedAt),
        gt(passwordResetTokensTable.expiresAt, now),
      ))
      .returning({ userId: passwordResetTokensTable.userId });
    if (!consumed) return null;
    await tx
      .update(usersTable)
      .set({ passwordHash: await hashPassword(password) })
      .where(eq(usersTable.id, consumed.userId));
    // Any other outstanding link for this account dies with this reset.
    await tx
      .update(passwordResetTokensTable)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokensTable.userId, consumed.userId), isNull(passwordResetTokensTable.usedAt)));
    return consumed.userId;
  });

  if (userId == null) {
    res.status(400).json({ error: "Invalid or expired reset token" });
    return;
  }

  // Recovering an account has to mean the attacker loses it. Without this, a
  // session they opened before the reset stays valid for the rest of its
  // 30-day TTL and the victim has no way to end it.
  await revokeAllSessionsForUser(userId);

  res.json({ message: "Password updated successfully. You can now sign in." });
});

export default router;
