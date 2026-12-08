import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/create-calendar-event`;

async function callFunction(body: unknown, token?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = await resp.json();
  return { status: resp.status, data };
}

Deno.test("create-calendar-event: rejects unauthenticated", async () => {
  const { status, data } = await callFunction({ session_id: "test" });
  assertEquals(status, 401);
});

Deno.test("create-calendar-event: rejects missing session_id", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction({}, loginData.access_token);
  assertEquals(status, 400);
  assertEquals(data.error, "session_id is required");
});

Deno.test("create-calendar-event: returns 404 for nonexistent session", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { session_id: "00000000-0000-0000-0000-000000000099" },
    loginData.access_token
  );
  assertEquals(status, 404);
});

Deno.test("create-calendar-event: CORS preflight", async () => {
  const resp = await fetch(FUNCTION_URL, { method: "OPTIONS" });
  assertEquals(resp.status, 200);
  await resp.text();
});
