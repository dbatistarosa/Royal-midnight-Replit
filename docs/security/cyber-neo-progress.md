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
