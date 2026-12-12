-- CN-004: password-reset and driver account-setup tokens are now stored as
-- sha256(token) hex, the same way session tokens are. Hash the outstanding
-- tokens in place so links already emailed keep working, and drop rows that
-- can never be redeemed again. Rows are told apart by a marker-free check:
-- a raw token and its hash are both 64 hex chars, so this runs exactly once
-- through the migration ledger in scripts/migrate.mjs.
DELETE FROM public."password_reset_tokens" WHERE used_at IS NOT NULL OR expires_at < now();
UPDATE public."password_reset_tokens" SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');
