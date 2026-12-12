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
| CN-008 | med | todo | Prod-reachable dependency bumps |
| CN-009..022 | low | todo | See audit report |
| CN-023..026 | info | todo | |

## Requires owner action (not fixable in code)
- Confirm `FIELD_ENCRYPTION_KEY`, `SESSION_SECRET` set; `DB_TLS_INSECURE`, `ALLOW_INSECURE_CRON` NOT set in Vercel/Railway.
