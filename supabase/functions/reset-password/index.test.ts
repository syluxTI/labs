import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/reset-password`;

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

async function getAdminToken(): Promise<string | null> {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste123" }),
  });
  const data = await resp.json();
  return data.access_token || null;
}

Deno.test("reset-password: rejects unauthenticated", async () => {
  const { status } = await callFunction({ userId: "00000000-0000-0000-0000-000000000001", password: "newpass123" });
  assertEquals(status, 401);
});

Deno.test("reset-password: rejects non-admin", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status } = await callFunction(
    { userId: "00000000-0000-0000-0000-000000000001", password: "newpass123" },
    loginData.access_token
  );
  assertEquals(status, 403);
});

Deno.test("reset-password: rejects invalid UUID", async () => {
  const token = await getAdminToken();
  if (!token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction({ userId: "not-a-uuid", password: "newpass123" }, token);
  assertEquals(status, 400);
  assertEquals(data.error, "ID de usuário inválido");
});

Deno.test("reset-password: rejects short password", async () => {
  const token = await getAdminToken();
  if (!token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { userId: "00000000-0000-0000-0000-000000000001", password: "123" },
    token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "Senha deve ter no mínimo 8 caracteres");
});
