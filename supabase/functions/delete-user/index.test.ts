import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/delete-user`;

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

Deno.test("delete-user: rejects unauthenticated", async () => {
  const { status, data } = await callFunction({ userIds: ["00000000-0000-0000-0000-000000000001"] });
  assertEquals(status, 401);
});

Deno.test("delete-user: rejects non-admin (client)", async () => {
  const resp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste123" }),
  });
  const loginData = await resp.json();
  if (!loginData.access_token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction(
    { userIds: ["00000000-0000-0000-0000-000000000001"] },
    loginData.access_token
  );
  assertEquals(status, 403);
});

Deno.test("delete-user: rejects empty userIds", async () => {
  const token = await getAdminToken();
  if (!token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction({ userIds: [] }, token);
  assertEquals(status, 400);
  assertEquals(data.error, "Lista de usuários inválida (1-50)");
});

Deno.test("delete-user: rejects invalid UUID in list", async () => {
  const token = await getAdminToken();
  if (!token) { console.warn("Skipping"); return; }

  const { status, data } = await callFunction({ userIds: ["not-a-uuid"] }, token);
  assertEquals(status, 400);
  assertEquals(data.error, "ID de usuário inválido na lista");
});

Deno.test("delete-user: rejects too many userIds", async () => {
  const token = await getAdminToken();
  if (!token) { console.warn("Skipping"); return; }

  const ids = Array.from({ length: 51 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`);
  const { status, data } = await callFunction({ userIds: ids }, token);
  assertEquals(status, 400);
});
