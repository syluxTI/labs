# BRL Labs — Remediation Plan (Database, Code & Security)

> **Status:** Draft for review · **Date:** 2026-06-03 · **Owner:** TBD
> **Scope:** Database organization · Code organization · Security hardening
> **How to read this:** ranked risks first, then a phased roadmap. Phases 0–2 are sequential
> (security → reproducibility → boundaries); Phases 4–5 run in parallel once Phase 2 lands.

---

## Context — how we got here

BRL Labs started as a single product (**Vanguard**, a business‑maturity diagnostic SaaS) built largely
by "vibecoding" through Lovable. It has since grown into a **6+ product monolith** — Vanguard,
MaestroIA, Core, Atlas (Focus evento), Match, Turing — all running on **one Supabase project**
(`blrufsaciiefiujeeifn`), one React app (~237k LOC, 912 source files), one set of ~160 Deno edge
functions, and **329 SQL migrations**.

The growth happened by copy‑paste, and a schema‑per‑product database migration that was started
(documented in [`database.md`](./database.md)) was **never finished**. The result is the "chaos" this
document maps: **product boundaries are half‑drawn in the database, duplicated in the frontend, and
enforced only in the UI.**

This document was produced from a **10‑dimension audit** — schema architecture, RLS, migration health,
data model, frontend architecture, edge functions, secrets/config, code quality, auth/authz, and
observability — yielding 55 evidence‑backed findings. **Every headline number below was re‑verified
directly against the repository.** The audit's first pass over‑stated three findings; those are
corrected here and flagged inline.

---

## The one core problem

> A single‑product codebase and a single database were stretched into six products without ever
> finishing the boundaries between them. In the database, the "schema‑per‑product" split was started
> (a `shared` schema plus `maestro`, `core`, `match`) but left half‑done — companies, profiles and roles
> are duplicated across schemas, newer products were bolted on without following the playbook, and at
> least one product's schema (`atlas`) exists **only in production, not in version control**. In the app,
> each product is a near‑copy of the last. And because access between products is checked **only in the
> UI**, hand‑written Row‑Level Security (RLS) is the *single* wall protecting customer data — a wall that
> today has known holes.
>
> **The fix is less a rewrite than finishing what was started: draw the boundaries once, in the
> database, and make the server enforce them.**

---

## Top risks, ranked

| # | Severity | Risk | Evidence / status |
|---|----------|------|-------------------|
| 1 | 🔴 Critical | **Product access is UI‑only; RLS is the sole data wall — and it leaks.** A logged‑in user can call any exposed schema's REST API directly; gating lives in React components, not the server. | Verified — no route/middleware guards; `config.toml` exposes 6 schemas |
| 2 | 🔴 Critical | **`event_consultation_bookings` is world‑readable *and* world‑writable.** `USING(true)` SELECT + `WITH CHECK(true)` INSERT to `anon` exposes client name / email / phone / monthly revenue and accepts spam bookings. | Verified — `20260422160000_event_consultations.sql:31‑33` |
| 3 | 🔴 Critical | **A live Supabase key sits in pushed git history.** `.env` was committed in `ef391c1` before being removed and git‑ignored; the repo is pushed to `github.com:GitBRL/brlvanguard`. | Verified — 1 key in history; the *current* `.env` (12 secrets) is correctly ignored & was never committed |
| 4 | 🟠 High | **The database can't be rebuilt from source.** The `atlas` schema is created out‑of‑band — 14 migrations write `atlas.*` objects, **zero** create the schema. Plus 16 duplicate‑timestamp migrations, no squashed baseline, no staging env, no backup/DR docs. | Verified |
| 5 | 🟠 High | **Fragmented identity & roles.** `shared.companies` vs `maestro.business_profiles` (no FK) duplicate company data; three role models (`admin/director/consultant/cs/client` vs `student/admin` ×2); meetings (`consulting_sessions` vs `core.meetings`) and contacts (`company_contacts` vs `core.leader_contacts`) duplicated. | Verified |
| 6 | 🟠 High | **Weak / missing webhook auth.** `asaas` token is optional, `google-calendar` has no signature validation, `wavoip` device token stored plaintext. | From audit — verify, then fix |
| 7 | 🟡 Medium | **Massive code duplication.** 5 hardcoded Supabase clients, ~160 edge functions (~35‑40% copy‑paste boilerplate), a 759‑line `App.tsx`, 4 parallel product layout shells, 20 files >1000 lines. | Verified |
| 8 | 🟡 Medium | **`SECURITY DEFINER` `search_path` stragglers.** *Corrected:* 162 of 195 `SECURITY DEFINER` functions already `SET search_path` — most are safe. A minority need auditing (not "188 vulnerable" as the audit first drafted). | Verified |
| 9 | ⚪ Hygiene | Unmerged `atlas-dia-output/index.ts` conflict (`UU`), 24 committed debug scripts (~2,900 LOC), 4 lockfiles, hardcoded anon key + Sentry DSN, ~4,000 `as any`, 58% test coverage. | Verified |

---

## Phased roadmap

**Effort legend:** **S** = days · **M** = 1–2 weeks · **L** = 2–4 weeks · **XL** = 4+ weeks.

### Phase 0 — Stop the bleeding · `S` · *closes active data exposure* — **this week**
- **Rotate the key exposed in git history** (treat as compromised); rotate all currently‑live secrets as a precaution; review Supabase + provider access logs. Then scrub `.env` from history (`git filter-repo`) and force‑push.
- **Lock down `event_consultation_bookings`**: drop `anon` from SELECT, scope reads, gate INSERT behind an edge‑function token or `auth.uid()` + rate limit.
- **Run the Supabase security advisor** (`get_advisors type=security`) and triage anything flagged *RLS‑disabled* or *policy‑permissive*.
- **Sweep the ~11 `USING(true)` policies**: keep genuinely public catalogs (trilhas, product plans); lock down tenant‑scoped ones (`match.branding` anon read, `consultant_date_overrides`).
- **Resolve the unmerged `atlas-dia-output/index.ts` conflict** and restore a clean, buildable, deployable tree.

### Phase 1 — Make the server the wall, not the UI · `M` · *real authorization*
- **Server‑side product isolation is the real fix**: every product‑schema table's RLS must check the `shared` product‑entitlement **and** company scope — not just role. Audit all ~124 policies for product isolation. Add route‑level `ProtectedRoute` guards as defense‑in‑depth (not the primary wall).
- **Centralize edge‑function auth** into one `_shared/auth.ts` verify helper; audit the ~160 functions — especially `capture-lead`, `assign-consultant`, `invite-user`, `reset-password` — for missing role/permission checks. Add rate‑limiting and an `audit_logs` table for sensitive ops (password resets, invites, user creation).
- **Harden webhooks**: require the `asaas` token, validate a Google HMAC signature, hash `wavoip` device tokens.
- **Audit `SECURITY DEFINER` stragglers** for `SET search_path`; add a CI lint requiring it on new functions.

### Phase 2 — Make the database reproducible · `L` · *enables all later work*
*You cannot safely refactor a database you can't rebuild — this is the prerequisite for Phase 3.*
- **Bring `atlas` into version control**: add `CREATE SCHEMA atlas` + every out‑of‑band object as a migration; add `atlas` to `config.toml` `api.schemas`; add the missing `db:types:atlas` script.
- **Fix the 16 duplicate‑timestamp migrations** (re‑stamp with ordered suffixes; verify `phase1 < phase2` dependency chains); add `IF NOT EXISTS` guards to the non‑idempotent CREATEs.
- **Squash to a baseline schema** (`pg_dump --schema-only`) so a fresh reset isn't 329 sequential files.
- **Stand up a staging project** (or use Supabase branching) and **enable daily backups**; write a one‑page DR/rollback runbook. Add a pre‑deploy migration‑lint step to CI.

### Phase 3 — Unify identity & finish product boundaries · `XL` · *the big architectural call*
- **Single identity**: one canonical company + profile + *product‑scoped* roles in `shared`; products FK to `shared`. Collapse `maestro.business_profiles` / atlas profiles / the three role enums into the unified model. Add the missing `auth.users → shared.profiles` trigger so no user is profile‑less.
- **Finish the half‑done schema split**: complete the Match promotion (move `match_vanguard_*` out of `public`); formally bless `public` as the Vanguard schema (or extract it); drop the `shared.companies` compatibility views + dual‑write; consolidate `consulting_sessions` vs `core.meetings` and `company_contacts` vs `core.leader_contacts`.

### Phase 4 — De‑duplicate the code · `L` · *runs parallel to Phase 3 · velocity*
- **One Supabase client factory** + a single `constants.ts` for URL/key (kills the 5 hardcoded clients and the duplicated anon key).
- **One shared edge‑function `activity-handler` factory** to collapse the ~110 `*-activity-*` functions' boilerplate; standardize the model version, the `ANTHROPIC_API_KEY` guard, and error handling.
- **Split `App.tsx`** into per‑product route modules; extract a shared `ProductLayout` shell and shared product hooks; break up the 20 files >1000 lines incrementally.

### Phase 5 — Guardrails so it can't rot again · `M` · *ongoing*
- Wire **edge‑function Sentry** (set `SENTRY_DSN`); structured logging with PII redaction; monitor the 4 `pg_cron` jobs.
- **CI gates**: secret scanning (gitleaks), migration lint (schema prefix + `IF NOT EXISTS` + `search_path`), "every table has RLS" check, coverage floor, and blocking committed debug scripts / temp files.
- Remove the 24 debug scripts + 3 redundant lockfiles; tighten ESLint (`no-unused-vars`, `no-explicit-any`); raise tests on auth‑critical paths.
- Write the missing docs: `SCHEMA.md` (schema/ownership matrix), a security threat model, the DR runbook.

---

## The strategic decision to make in the meeting

You're open to a larger restructure. The fork:

**Option A — One Supabase project, clean schema‑per‑product** *(recommended near‑term)*
Finish the boundary work the team already started and committed to in [`database.md`](./database.md).
Cheapest path to "organized"; keeps cross‑product features (shared identity, entitlements) simple.

**Option B — Split high‑risk products into separate Supabase projects**
Maximum isolation (a Maestro outage can't touch Core data) — but multiplies ops, auth, and
cross‑product‑query cost.

**Recommendation:** do **A now** (Phases 0–3 leave you with clean, server‑enforced boundaries and a
single identity), and keep **B in your back pocket**. Once boundaries are clean, splitting a product
into its own project later is a contained migration, not a rewrite. Pull the trigger on B only if a
product's load or a compliance/residency requirement forces it.

---

## How this maps to the ask

| Goal | Covered by |
|------|------------|
| Organize the **database** | Phase 2 (reproducible) + Phase 3 (boundaries & identity) |
| Organize the **code** | Phase 4 (de‑dup) + Phase 5 (guardrails) |
| Fix the **security** | Phase 0 (stop the bleed) + Phase 1 (server‑side authz) — sequenced first, by priority |

---

## Verification & next steps

- Headline numbers were verified against the working tree. Three audit over‑statements were corrected:
  the `.env` exposure (one key in history, not all 12 secrets), the `SECURITY DEFINER` `search_path`
  count (162/195 already safe), and the `atlas` schema ("out‑of‑band", not "completely broken").
- Suggested follow‑through: turn each phase into a Linear epic; Phase 0 is same‑week.
- The full file‑level evidence (file:line for all 55 findings) exists from the audit and can be attached
  as an engineering‑detail appendix on request.
