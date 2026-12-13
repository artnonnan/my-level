# Rules for agents (Claude Code, Claude Duet, others)

This repo is the owner's personal "life level" site. Production is Vercel and Supabase. A push to `main` deploys.

## How changes ship
1. Edit code on a branch. Open a pull request, or push to `main` only when the owner asked for a direct change.
2. CI (`.github/workflows/ci.yml`) runs `npm run typecheck` and `npm test`. On `main` it then runs `npm run db:migrate` against production.
3. Vercel builds and deploys `main` automatically. Every other branch gets a preview URL.

## Database rules (never break existing data)
- Every schema change is a **new** file in `supabase/migrations/`, numbered after the last one (`006_*.sql`, `007_*.sql`, …).
- Never edit or delete a migration that is already on `main`.
- Changes are additive only. You may create tables and views, `add column … default …`, and create or replace functions.
- No `drop`, no `truncate`, no rewriting rows, no `delete` of user data.
- Every new table needs: `enable row level security`; a read policy; write policies `using/with check (public.is_editor())`; the `log_change` trigger (see `001_init.sql`); and the grants (see `005_grants.sql`).
- Do not apply SQL to production by hand when a migration file can do it. The `_migrations` table must stay the single record of what ran.
- New tracks, activity types and badges are **data**, not schema. Add them through the site (⚙️ จัดการ) or the MCP tools, not through migrations.

## Code rules
- Levels are always computed from `entries` and `entry_xp` (`lib/trace.ts`). Never store Levels.
- Past `entry_xp` values are history. Do not recalculate them in bulk.
- `xp_curves` and `change_log` are append-only.
- Keep `npm test` green. Add tests in `tests/` for new logic. `tests/pg.ts` runs the real migrations on PGlite.
- Never commit secrets. `.env.local` is git-ignored.

## Secrets (owner manages them)
- Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EDIT_PIN`, `MCP_SECRET`
- GitHub Actions: `DATABASE_URL`
