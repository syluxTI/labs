import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/invite-user`;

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

Deno.test("invite-user: rejects unauthenticated", async () => {
  const { status } = await callFunction({
    email: "test@test.com",
    full_name: "Test User",
    company_id: "00000000-0000-0000-0000-000000000001",
  });
  assertEquals(status, 401);
});

Deno.test("invite-user: rejects invalid email with auth", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { email: "bad-email", full_name: "Test User", company_id: "00000000-0000-0000-0000-000000000001" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "E-mail inválido");
});

Deno.test("invite-user: rejects invalid company_id format", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { email: "valid@test.com", full_name: "Test User", company_id: "not-a-uuid" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "ID da empresa inválido");
});

Deno.test("invite-user: rejects short full_name", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { email: "valid@test.com", full_name: "A", company_id: "00000000-0000-0000-0000-000000000001" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "Nome inválido (2-200 caracteres)");
});
