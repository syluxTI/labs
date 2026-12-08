import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/create-user`;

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

Deno.test("create-user: rejects unauthenticated requests", async () => {
  const { status, data } = await callFunction({ email: "test@test.com", password: "12345678" });
  assertEquals(status, 401);
  // Local gateway forwards the apikey as Authorization, so the function may
  // answer "Token inválido" instead of "Não autorizado" — either is a reject.
  assertExists(data.error);
});

Deno.test("create-user: rejects invalid token", async () => {
  const { status, data } = await callFunction(
    { email: "test@test.com", password: "12345678" },
    "invalid-token-123"
  );
  assertEquals(status, 401);
  assertEquals(data.error, "Token inválido");
});

Deno.test("create-user: rejects invalid email with valid auth", async () => {
  // Login as admin to get a valid token
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste" }),
  });
  const loginData = await loginResp.json();

  if (!loginData.access_token) {
    console.warn("Skipping: admin login failed");
    return;
  }

  const { status, data } = await callFunction(
    { email: "not-an-email", password: "12345678" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "E-mail inválido");
});

Deno.test("create-user: rejects short password with valid auth", async () => {
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste" }),
  });
  const loginData = await loginResp.json();

  if (!loginData.access_token) {
    console.warn("Skipping: admin login failed");
    return;
  }

  const { status, data } = await callFunction(
    { email: "valid@test.com", password: "123" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "Senha deve ter no mínimo 8 caracteres");
});

Deno.test("create-user: rejects invalid role", async () => {
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste" }),
  });
  const loginData = await loginResp.json();

  if (!loginData.access_token) {
    console.warn("Skipping: admin login failed");
    return;
  }

  const { status, data } = await callFunction(
    { email: "valid@test.com", password: "12345678", role: "superadmin" },
    loginData.access_token
  );
  assertEquals(status, 400);
  assertEquals(data.error, "Papel (role) inválido");
});

Deno.test("create-user: rejects duplicate email with 409 without touching the existing account (BRL-300)", async () => {
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste" }),
  });
  const loginData = await loginResp.json();

  if (!loginData.access_token) {
    console.warn("Skipping: admin login failed");
    return;
  }

  const email = `brl300.dup.${crypto.randomUUID().slice(0, 8)}@vanguard.com.br`;
  const password = "senha.brl300.forte";

  // 1st call creates the user normally.
  const first = await callFunction(
    { email, password, full_name: "BRL300 Duplicado", role: "cs" },
    loginData.access_token
  );
  assertEquals(first.status, 200);
  assertExists(first.data.user?.id);

  // 2nd call with the same email must be rejected — the old behavior
  // deleted and recreated the account, demoting/losing the original role.
  const second = await callFunction(
    { email, password: "outra.senha.123", full_name: "Tentativa 2", role: "client" },
    loginData.access_token
  );
  assertEquals(second.status, 409);
  assertEquals(second.data.code, "email_taken");
  assertExists(second.data.error);

  // The original account must remain intact: same id, original password still works.
  const reloginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  const reloginData = await reloginResp.json();
  assertEquals(reloginData.user?.id, first.data.user.id);

  // Cleanup (best-effort): remove the throwaway user.
  await fetch(`${SUPABASE_URL}/functions/v1/delete-user`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${loginData.access_token}`,
    },
    body: JSON.stringify({ userIds: [first.data.user.id] }),
  }).then((r) => r.text()).catch(() => {});
});

Deno.test("create-user: rejects non-staff users", async () => {
  // Login as client (non-staff)
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "cliente.teste@vanguard.com.br", password: "cliente.teste" }),
  });
  const loginData = await loginResp.json();

  if (!loginData.access_token) {
    console.warn("Skipping: client login failed");
    return;
  }

  const { status, data } = await callFunction(
    { email: "new@test.com", password: "12345678" },
    loginData.access_token
  );
  assertEquals(status, 403);
  assertEquals(data.error, "Acesso negado");
});
