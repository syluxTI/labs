import { createClient } from '@supabase/supabase-js';
import type { AtlasDatabase } from './atlas-types';
import { supabase } from './client';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
  ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  ?? "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJscnVmc2FjaWllZml1amVlaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5ODYxNzAsImV4cCI6MjA4NTU2MjE3MH0.D5JzuOrXe1FxJjQjwa41BkcASl-fiGCBqGZBEuSur2A";

// Atlas client — queries the atlas schema. Mirrors maestroClient: shares the
// primary supabase client's JWT via the accessToken callback so it doesn't
// open its own GoTrueClient and contend over storage locks. Realtime auth is
// re-broadcast whenever the primary client's auth state changes.
export const atlasClient = createClient<AtlasDatabase>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: 'atlas' },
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
    atlasClient.realtime.setAuth(session?.access_token ?? null);
  });
}
