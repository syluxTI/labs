import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/create-test-user`;

async function callFunction(token?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const resp = await fetch(FUNCTION_URL, {
    method: "POST",
    headers,
  });
  const data = await resp.json();
  return { status: resp.status, data };
}

Deno.test("create-test-user: rejects unauthenticated", async () => {
  const { status } = await callFunction();
  assertEquals(status, 401);
});

Deno.test("create-test-user: rejects non-admin (client)", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status } = await callFunction(loginData.access_token);
  assertEquals(status >= 401 && status <= 403, true);
});
