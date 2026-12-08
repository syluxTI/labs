// Originally scaffolded by the Supabase integration. Now hand-maintained
// so dev environments can point at a local Supabase stack via
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY (loaded from `.env.local`).
// Production builds without those env vars fall back to the BRL-Labs
// project, so deploys are unaffected.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
// TEMPORARY: bridges the `vanguard` schema until types.ts is regenerated. See vanguard-types.ts.
import type { VanguardDatabase } from './vanguard-types';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

export const supabase = createClient<Database & VanguardDatabase>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});