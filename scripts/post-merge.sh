#!/bin/bash
set -e
pnpm install --frozen-lockfile
# CN-013: this used to run `pnpm --filter db push`, a script that does not
# exist. A restored `drizzle-kit push` would sync the schema straight to
# DATABASE_URL and skip the RLS/REVOKE steps in supabase/migrations, which are
# the single source of truth. Report pending migrations instead; applying them
# stays an explicit `pnpm run db:migrate`.
if [ -n "$DATABASE_URL" ]; then
  pnpm run db:check || echo "post-merge: migration check failed — run 'pnpm run db:check' manually"
fi
