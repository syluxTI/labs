// ─────────────────────────────────────────────────────────────────────────────
// Vanguard Supabase schema — TEMPORARY typed bridge.
//
// 26 tables were moved from `public` to the `vanguard` schema (migration
// 20260615170000_move_vanguard_tables.sql). The generated `types.ts` still
// describes those tables under `public` until it is regenerated against a DB
// that has the move applied (`supabase gen types ... --schema public,vanguard`).
//
// Until then this shim makes `supabase.schema('vanguard').from('<moved table>')`
// type-check by exposing a `vanguard` schema with the same shape as `public`.
// Mirroring `public` (rather than Pick-ing only the 26 tables) keeps embedded-
// relationship inference working — e.g. vanguard.nps_surveys → consulting_sessions
// (which stays in public) and vanguard.report_diffs → consulting_sessions.
//
// AFTER regenerating types.ts on the preview branch:
//   • delete this file,
//   • revert the client generic in `client.ts` back to `createClient<Database>`,
//   • moved tables will then live under `Database['vanguard']` natively and the
//     `Database['public']['Tables'][...]` type references for moved tables should
//     be repointed to `Database['vanguard']['Tables'][...]`.
// ─────────────────────────────────────────────────────────────────────────────
import type { Database } from './types';

export type VanguardDatabase = {
  vanguard: Database['public'];
};
