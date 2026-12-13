# Cyber Neo remediation progress

Source audit: Cyber Neo 0.1.0, 2026-12-12 (initial score 45/100, medium risk).
Branch: `claude/gifted-sagan-gmotol`. One commit per finding.

**Before deploying:** run `pnpm run db:migrate` (applies `supabase/migrations/*`). Several fixes add columns the new code reads.

| ID | Sev | Status | Notes |
|---|---|---|---|
| CN-001 | high | done | Managed-traveler links need traveler approval; pricing uses payer; corporate bookings same-company only. Existing links grandfathered as accepted (migration 20261212230000). |
| CN-002 | med | done | encryptField throws in production without FIELD_ENCRYPTION_KEY (routes answer 503); Stripe webhook secret not persisted unencrypted. Existing plaintext rows still need re-encryption if key was ever missing. |
| CN-003 | med | done | HTTPS only. Requires a paid Aviationstack plan; on free tier lookups return null. Rotate AVIATIONSTACK_API_KEY (it was sent in cleartext). |
| CN-004 | med | done | Tokens stored as sha256; single UPDATE...RETURNING consume; other outstanding tokens invalidated. Migration 20261212231000 hashes outstanding rows: run it together with the deploy (between the two, emailed links fail). |
| CN-005 | med | done | driverId from booking, rating int 1-5, one review per booking (409). Migration 20261212232000 DELETES duplicate reviews (keeps earliest), clamps ratings, adds unique index + CHECK, recomputes driver averages. |
| CN-006 | med | done | Contact photo + compliance docs require an object_owners row owned by caller; driver-register only claims paths with an HMAC claim issued by the registration upload route (24h). |
| CN-007 | med | done | Migration 20261212233000 sets file_size_limit + allowed_mime_types on both buckets (enforced by Supabase on PUT). |
| CN-008 | med | partial | nodemailer 10.6.6, overrides body-parser>=2.4.0, qs>=6.16.1, ip-address>=10.7.4, dompurify>=3.5.0, proxy-addr>=2.0.8. DEFERRED: zod 4 (major; breaks type inference across the API — needs its own migration; exposure bounded by 100 kB body limit). Expo toolchain advisories deferred to next APK rebuild. |
| CN-009 | low | done | CRON_WORKER_SECRET only accepted on worker jobs; workflows prefer secrets.CRON_WORKER_SECRET (fallback CRON_SECRET). OWNER: create CRON_WORKER_SECRET in GitHub + Vercel, then rotate CRON_SECRET. |
| CN-010 | low | done | Preview CORS allows only VERCEL_URL / VERCEL_BRANCH_URL of the running deployment. |
| CN-011 | low | done | optionalAuth/requireAuth now run before paymentLimiter so it keys per user. |
| CN-016 | low | done | save-payment-method requires intent.customer == caller customer or metadata.paymentAccountUserId == caller. |
| CN-012 | low | done | Migration 20261212234000 revokes default + existing privileges on SEQUENCES and FUNCTIONS from anon/authenticated/PUBLIC. |
| CN-013 | low | done | post-merge.sh no longer calls a nonexistent `db push`; runs db:check. supabase/migrations is the single source of truth (Drizzle SQL files are historical). |
| CN-014 | low | partial | Single CSP constant (lib/securityHeaders.ts) + drift test vs vercel.json; img-src restricted to used hosts; Railway now includes Supabase connect-src. ACCEPTED: style-src unsafe-inline (Mapbox/framer-motion). OWNER: optional report-to with Sentry CSP endpoint. |
| CN-015 | low | done | Email-match fallbacks in driver routes require email_verified_at; by-user only links unlinked driver rows; POST /drivers duplicate check case-insensitive. |
| CN-017 | low | partial | Login runs bcrypt against a dummy hash for unknown emails (no timing oracle); managed-travelers enumeration closed in CN-001. ACCEPTED: register says "Email already registered" (generic flow would break auto-login signup; rate-limited). |
| CN-018 | low | done | Credential + OTP limiters paired with an in-memory limiter, so a Redis outage no longer means unthrottled. |
| CN-022 | low | done | Failed-login log records userId, not email. |
| CN-019 | low | done | OTP login refuses (409) when a phone matches more than one account. |
| CN-020 | low | partial | OTPs stored as HMAC with a server-derived key. OWNER DECISION: legacy unsalted SHA-256 password hashes still accepted (upgraded on login); forcing a reset would lock those users out until they reset. |
| CN-021 | low | done | All 46 `parsed/params.error.message` responses use formatZodError; admin test-email returns a fixed 502 message. The global 409 message echo is intentional (business conflicts). |
| CN-023 | info | partial | ALLOW_INSECURE_CRON ignored in production. OWNER: confirm DB_TLS_INSECURE unset and SESSION_SECRET set (DB_TLS_INSECURE kept as emergency hatch by design). |
| CN-024 | info | done | .github/dependabot.yml for github-actions. |
| CN-025 | info | done | minimumReleaseAgeExclude removed; unused root @replit/connectors-sdk dependency removed. |
| CN-026 | info | n/a | preinstall script reviewed, harmless. |

## Requires owner action (not fixable in code)
- Confirm `FIELD_ENCRYPTION_KEY`, `SESSION_SECRET` set; `DB_TLS_INSECURE`, `ALLOW_INSECURE_CRON` NOT set in Vercel/Railway.
- Create `CRON_WORKER_SECRET` (GitHub repo secret + Vercel env), then rotate `CRON_SECRET` so GitHub no longer holds it (CN-009).
- CN-020: count legacy password hashes with `SELECT count(*) FROM users WHERE password_hash ~ '^[0-9a-f]{64}$';`. To force a reset for them: `UPDATE users SET password_hash = NULL WHERE password_hash ~ '^[0-9a-f]{64}$';` (they then use "Forgot password").

## Re-audit (2026-12-12, second Cyber Neo run)

Fix verification: all CN items VERIFIED except CN-012 and CN-015 (incomplete, now fixed) and CN-019 (its fix enabled a lockout, now fixed). New findings and their status:

| ID | Sev | Status | Notes |
|---|---|---|---|
| N-1 | med | done | OTP login matches only phones with `phone_verified_at` (migration 20261213000000); a phone change clears it. Fixes the lockout CN-019 introduced. |
| N-2 | low | done | Email-match fallbacks in bookings.ts and driver documents only apply to unlinked driver rows. |
| N-3 | low | done | Saved card goes only to the paying account (admin payments → passenger; signed-out payer only when nobody else booked); webhook default card requires matching metadata. |
| N-4 | low | done | Pre-existing traveler links stay accepted only within the same corporate account; others back to pending. Max 10 pending requests per assistant; notice shows requester email. |
| R-1 | low | done | CN-012 global `ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` (+ supabase_admin where permitted). |
| R-2 | info | done | Override upper bounds for dompurify, ip-address, body-parser. |
| R-3 | low | done | forgot-password returns identical text either way. |
| R-4 | low | done | Per-phone OTP send/verify budget; resend keeps the attempt count. |
| R-5 | info | done | Stripe webhook returns a fixed error. |
| R-6 | info | done | Public-objects route rejects traversal. |
| R-7 | low | owner | GitHub still holds CRON_SECRET until CRON_WORKER_SECRET is created (CN-009). docs/OPERATIONS.md updated. |

Remaining accepted/deferred: zod 3 advisory (CN-008), register enumeration (CN-017), style-src 'unsafe-inline' (CN-014), legacy SHA-256 passwords (CN-020), Expo build-toolchain advisories (not in the APK), declined-request cooldown for traveler links.

Score: 45/100 (medium) → 7/100 (low): 1 medium deferred (zod) ×3 + 4 low accepted/owner ×1.

## Third audit (2026-12-13, third Cyber Neo run)

Scored **58/100 (High)**. The run went route by route through business logic,
which the first two runs did not, and it also caught dependency advisories
published since the second run. The earlier "7/100" was an estimate, not a
full audit. The full report lives outside the repo (session scratchpad).

### Fixed in code

| ID | Finding | Fix |
|---|---|---|
| CN-001 (high) | Suspended driver could set themselves `available` | Suspended drivers cannot change status; held drivers cannot go available; trip-progress routes refuse suspended drivers |
| CN-002 | Driver views carried trackingToken, Stripe ids, user ids | Stripped in `toDriverView` |
| CN-003 | Unbounded waypoints (Mapbox cost) | Max 10 stops, 300 chars each, on /quote and /bookings; UI capped |
| CN-004 | Referral welcome credits farmable | Issued once after email verification; codes bound to their owner (`promo_codes.owner_user_id`) |
| CN-005 | Query params (PII) in logs and Sentry | Error scrubbing in pino, global handler and Sentry `beforeSend` |
| CN-006 | Cron workflows fell back to master CRON_SECRET | Workflows use only `CRON_WORKER_SECRET` |
| CN-008 | decode-uri-component in the APK | 0.5.1 decoder backported via `pnpm patch` (0.5.x is ESM-only) |
| CN-009 | orval codegen RCE advisories | orval 8.22.0; zod v3 / react-query v5 pinned in orval config |
| CN-010 | find-booking accepted a PI id as proof | Needs the PI client secret (or admin) + limiter |
| CN-011 | Tip could be charged twice | Stripe idempotency key + guarded update |
| CN-012 | Support tickets unthrottled | Limiter, field caps, owned bookingId only |
| CN-013 | Sync bcrypt | Async |
| CN-014 | Self-register as driver | Always passenger |
| CN-015 | 30-day admin sessions | 12 h, enforced on read |
| CN-016 | Payout details changeable with a session alone | Current password needed to replace details on file; account email notified |
| CN-017 | vipNotes shown to passenger | Hidden for non-admins |
| CN-018 | Sent emails kept plaintext reset links | Body cleared on delivery + migration |
| CN-019 | Verification shared the booking limiter | Own limiter |
| CN-020 | DB_TLS_INSECURE honoured in prod | Needs `DB_TLS_INSECURE_UNTIL` (≤7 days) |
| CN-021 | CSRF relied on SameSite only | `__Host-` cookie, Origin check, no urlencoded parser |
| CN-022 | Tracking token in request logs | Masked |
| CN-023 | Limiters fail open on Redis outage | In-memory fallback behind every shared limiter |
| CN-024..026 | Workflow hygiene, pnpm unpinned | stdin header, timeouts, concurrency, `packageManager`, `strictDepBuilds` |
| CN-027..029 | Stale override floors, dev tooling | Raised and bounded; pnpm audit 86 → 14 |
| CN-031 | Stripe test event dump committed | Pasted files removed and ignored |

### Not fixed, and why

| ID | Why | Who |
|---|---|---|
| CN-006 (finish) | GitHub must have `CRON_WORKER_SECRET`, and `CRON_SECRET` must be deleted there and rotated. **Until `CRON_WORKER_SECRET` exists in GitHub, the cron workflows fail once this branch is merged.** | Owner |
| CN-007 | zod 3 → 4 is a cross-cutting migration | Separate project |
| CN-008 (css-what) | Fix is ESM-only; the driver app renders no untrusted SVG, so it is unreachable | Accepted |
| CN-009 (codegen) | Generated code was **not** regenerated: it carries hand edits (for example `email()` on RegisterBody) and the OpenAPI spec is out of sync with it. Running codegen today silently drops those validations. | Separate task: sync the spec first |
| CN-015 (body token) | The web app still sends the session as a bearer header in places, so the token stays in the login response | Accepted until the web app is cookie-only |
| CN-028 (glob 14, minimatch 11) | Major versions inside Expo CLI (dev only) | Wait for Expo |
| CN-030 | Full history (594 commits) scanned: no keys; `.env.example` placeholders only. The owner's personal email is in old public commits | Owner: decide on `git filter-repo` |
| CN-032 | Forcing a reset of legacy hashes locks those users out until they reset | Owner |
| CN-033 | Generic sign-up message breaks auto-login after sign-up | Accepted (conversion) |

### Deploy notes
- Run `pnpm run db:migrate` with the deploy: 3 new migrations
  (`20261213100000_referral_credit_binding`, `20261213101000_mail_outbox_scrub_sent`,
  `20261213102000_private_bucket_not_public`).
- Web users with the old `rm_session` cookie stay signed in; their next sign-in
  moves them to `__Host-rm_session`.
- Admins are signed out after 12 hours.
