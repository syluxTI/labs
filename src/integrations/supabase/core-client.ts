import { createClient } from '@supabase/supabase-js';
import type { CoreDatabase } from './core-types';
import { supabase } from './client';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

// Core product client — queries the core schema without its own GoTrueClient.
// Borrows the JWT from the primary `supabase` client so only one GoTrueClient
// owns the auth-token storage lock. See maestro-client.ts for rationale.
export const coreClient = createClient<CoreDatabase>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: 'core' },
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
  accessToken: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  },
});

if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((_event, session) => {
    coreClient.realtime.setAuth(session?.access_token ?? null);
  });
}
