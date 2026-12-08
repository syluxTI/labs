import { createClient } from '@supabase/supabase-js';
import type { MaestroDatabase } from './maestro-types';
import { supabase } from './client';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

// MaestroIA client — queries the maestro schema without its own GoTrueClient.
// REST requests pull the current JWT from the primary `supabase` client via
// the `accessToken` callback; realtime auth is re-broadcast whenever the
// primary client's auth state changes. This avoids navigator.locks contention
// between multiple GoTrueClients on the same storage key, which surfaced as
// AbortError / cancelled-fetch / FunctionsHttpError cascades in Sentry.
export const maestroClient = createClient<MaestroDatabase>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: 'maestro' },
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
    maestroClient.realtime.setAuth(session?.access_token ?? null);
  });
}
