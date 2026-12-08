# Database Architecture — BRL Labs Hub

BRL Labs hosts multiple products (Vanguard Core, MaestroIA, and more coming) on a single Supabase project. This document defines the schema-per-product convention and how to operate it.

## Target layout

```
shared/          product_access, companies, profiles, user_roles,
                  has_product_access(), user_has_company_access(),
                  has_role() / is_internal_staff() (moved behind compat views in public)
vanguard/        (not extracted — treated as `public` for now) — diagnostics, blocks,
                  questions, diagnostic_sessions, consulting_sessions, trilhas,
                  monitorias, brand_audit, company_contacts, company_team_members, ...
maestro/         MaestroIA — user_roles, profiles, instagram_analyses,
                  website_analyses, linkedin_analyses, program_state, event_config,
                  checkins, has_access(), is_admin(), unlock_next(), ...
core/            Core product — independent schema, starts empty;
                  core.has_access() helper wraps shared.has_product_access('core').
crm/             (not created — unapplied migration file in repo; would go here if activated)
public/          Vanguard Core tables + shared/infra compatibility views for
                  companies, profiles, user_roles. Hosts the `product_name` enum,
                  the `get_my_products()` RPC, and `handle_new_user()` trigger.
```

Migration progress (see `.claude/plans/swirling-drifting-cookie.md`):
- **Phase 0** ✅ — `config.toml` schemas declared, type-gen scripts, docs.
- **Phase 1a** ✅ — `shared` schema created; `product_access` moved with compatibility view; `shared.has_product_access()` helper added.
- **Phase 1b** ✅ — `public.get_my_products()` RPC added; `useProductAccess.ts` now uses the RPC; compatibility view dropped.
- **Phase 1c.1** ✅ — `companies` moved to `shared.companies` with compatibility view in `public`; 15 inbound FKs auto-rewritten; `shared.user_has_company_access()` helper added.
- **Phase 1c.2** ✅ — `profiles` moved to `shared.profiles` with compatibility view; 2 inbound FKs auto-rewritten; `handle_new_user()` trigger continues to write via the view.
- **Phase 1c.3** ✅ — `user_roles` (Vanguard role table) moved to `shared.user_roles` with compatibility view; `has_role()` and `is_internal_staff()` helpers updated with `search_path = shared, public, pg_temp`. `maestro.user_roles` is a separate table and was not touched.
- **Phase 2** — N/A: the CRM migration (`20260330000002_crm_tables.sql`) was never applied to this project, so there are no CRM tables in the live DB to move. If CRM is ever activated, rewrite that migration to create the tables in a new `crm` schema directly (using the checklist in this doc) instead of `public`.
- **Phase 1d** pending (future cleanup) — migrate the many call sites that read through the `public.{companies,profiles,user_roles}` compat views to read from `shared.*` or dedicated RPCs; then drop the compat views.
- **Phase 3** ✅ (2026-04-16) — `core` product schema introduced (skeleton only). `'core'` added to `product_name` enum; `core.has_access(uuid)` and `core.has_access()` helpers landed; `core` exposed via `config.toml`; `coreClient` and `core-types.ts` wired into the frontend. No Core tables created yet — they will land in follow-up migrations as the product is designed.
- **Phase 4** deferred — extract Vanguard Core (diagnostics, consulting, trilhas, etc.) from `public`. Probably skip; treat `public` as the Vanguard schema in documentation.

## Cross-schema rules

1. Product schemas MAY reference `shared.*` via foreign keys.
2. Product schemas MUST NOT reference each other. Shared data belongs in `shared`.
3. `auth.users` remains the identity anchor; `shared.profiles.id` FKs to `auth.users.id`.
4. A product schema owns its own `user_roles` only if it has product-specific role semantics. Otherwise read from `shared.user_roles`.
5. RLS helpers live in the schema they serve. Cross-cutting helpers (`has_product_access`, `same_company`) live in `shared`.

## How to add a new product schema

1. **Create the schema** in a migration:
   ```sql
   CREATE SCHEMA product_x;
   GRANT USAGE ON SCHEMA product_x TO authenticated, anon, service_role;
   ```
2. **Add local helpers** that mirror the Maestro pattern. `product_x.has_access(uid)` should wrap the shared entitlement check.
3. **RLS on every table.** Policies call `product_x.has_access(auth.uid())` and `shared.same_company(...)` — not ad-hoc `auth.uid() = user_id`.
4. **Only cross-schema FK allowed:** `product_x.* → shared.*`.
5. **Expose the schema** by adding it to `supabase/config.toml`:
   ```toml
   [api]
   schemas = ["public", "maestro", "product_x"]
   extra_search_path = ["public", "extensions"]
   ```
   This controls the local dev PostgREST. The remote project must also be updated via the Supabase dashboard (Settings → API → Exposed schemas).
6. **Generate types:**
   ```bash
   supabase gen types typescript --project-id blrufsaciiefiujeeifn --schema product_x \
     > src/integrations/supabase/product-x-types.ts
   ```
   Then add `db:types:product_x` to `package.json` and include it in the `db:types` aggregate.
7. **Create the client** at `src/integrations/supabase/product-x-client.ts`, copying `maestro-client.ts` and swapping the schema name. The JWT is shared across clients; auth stays in the default client.
8. **Add entitlement:** `ALTER TYPE shared.product_enum ADD VALUE 'product_x';` as its own migration (enum additions don't roll back in-transaction).

## Type generation

| Command | What it does |
|---|---|
| `npm run db:types:public` | Regenerates `src/integrations/supabase/types.ts` from the live `public` schema. |
| `npm run db:types:shared` | Regenerates `src/integrations/supabase/shared-types.ts` from the live `shared` schema. |
| `npm run db:types:maestro` | Regenerates `src/integrations/supabase/maestro-types.ts` from the live `maestro` schema. |
| `npm run db:types:core` | Regenerates `src/integrations/supabase/core-types.ts` from the live `core` schema. |
| `npm run db:types` | Runs all of the above. |

Requires the Supabase CLI (`supabase`) authenticated to the project. Run after any migration that adds/alters tables or enums. Commit the regenerated files alongside the migration.

## Performance and scalability notes

Schema separation is organizational, not performance-oriented. All schemas share the same buffer cache, WAL, and connection pool. It gives you:

- Clear ownership per product.
- Per-schema grants and RLS helpers.
- Per-schema type generation and clients.
- The ability to `DROP SCHEMA product_x CASCADE` to sunset a product.
- A much easier future migration to a separate Supabase project if one product outgrows the rest.

For real scale, reach for (in order of likely need):

1. **Indexes and query tuning** — usually solves 90% of early scaling issues.
2. **Read replicas** (Supabase higher tier) when read QPS dominates.
3. **Partitioning** for hot tables crossing roughly 50–100M rows (time-based or tenant-based).
4. **Connection pooling** via Supavisor for edge-function connection spikes.
5. **Separate Supabase projects** only when one product threatens the others' availability, or compliance/residency forces it.

## Current state reference

- Config: `supabase/config.toml` declares `schemas = ["public", "shared", "maestro", "core"]`.
- Public client: `src/integrations/supabase/client.ts` (default, used for `public`).
- Maestro client: `src/integrations/supabase/maestro-client.ts` (`db: { schema: 'maestro' }`, shares auth).
- Core client: `src/integrations/supabase/core-client.ts` (`db: { schema: 'core' }`, shares auth).
- Public types: `src/integrations/supabase/types.ts` (auto-generated; `product_access` currently appears under `Views` because of the Phase 1a compatibility view).
- Maestro types: `src/integrations/supabase/maestro-types.ts` (regenerate with `npm run db:types:maestro`).
- Core types: `src/integrations/supabase/core-types.ts` (regenerate with `npm run db:types:core`).
- Entitlement source of truth: `shared.product_access` (use `shared.has_product_access(uid, product)` in new code); `product_name` enum still in `public` until Phase 1c.
