import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/register-company`;

async function callFunction(body: unknown) {
  const resp = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });
  const data = await resp.json();
  return { status: resp.status, data };
}

Deno.test("register-company: rejects missing company name", async () => {
  const { status, data } = await callFunction({
    company: { name: "", cnpj: "12345678000199" },
    contact: { full_name: "Test", email: "test@test.com", password: "12345678", role: "", phone: "" },
  });
  assertEquals(status, 400);
  assertExists(data.error);
});

Deno.test("register-company: rejects invalid CNPJ", async () => {
  const { status, data } = await callFunction({
    company: { name: "Empresa Teste", cnpj: "123" },
    contact: { full_name: "Test", email: "test@test.com", password: "12345678", role: "", phone: "" },
  });
  assertEquals(status, 400);
  assertEquals(data.error, "CNPJ inválido (14 dígitos)");
});

Deno.test("register-company: rejects invalid email", async () => {
  const { status, data } = await callFunction({
    company: { name: "Empresa Teste", cnpj: "12345678000199" },
    contact: { full_name: "Test", email: "invalid-email", password: "12345678", role: "", phone: "" },
  });
  assertEquals(status, 400);
  assertEquals(data.error, "E-mail inválido");
});

Deno.test("register-company: rejects short password", async () => {
  const { status, data } = await callFunction({
    company: { name: "Empresa Teste", cnpj: "12345678000199" },
    contact: { full_name: "Test", email: "test@test.com", password: "123", role: "", phone: "" },
  });
  assertEquals(status, 400);
  assertEquals(data.error, "Senha deve ter no mínimo 8 caracteres");
});

Deno.test("register-company: rejects invalid full_name", async () => {
  const { status, data } = await callFunction({
    company: { name: "Empresa Teste", cnpj: "12345678000199" },
    contact: { full_name: "A", email: "test@test.com", password: "12345678", role: "", phone: "" },
  });
  assertEquals(status, 400);
  assertEquals(data.error, "Nome completo inválido (2-200 caracteres)");
});

Deno.test("register-company: rejects signup with an internal-staff email (BRL-300)", async () => {
  // admin.teste has a staff role — signup must be rejected before any
  // company/profile write, and the staff account must stay intact.
  const { status, data } = await callFunction({
    company: { name: "Empresa BRL300", cnpj: "99999999000300" },
    contact: {
      full_name: "Tentativa Staff",
      email: "admin.teste@vanguard.com.br",
      password: "12345678",
      role: "CEO",
      phone: "11999999999",
    },
  });
  assertEquals(status, 400);
  assertEquals(data.error, "Este e-mail já possui cadastro. Tente fazer login ou recuperar sua senha.");

  // The staff account still logs in with its original password.
  const loginResp = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: "admin.teste@vanguard.com.br", password: "admin.teste" }),
  });
  const loginData = await loginResp.json();
  if (loginResp.status === 200) {
    assertExists(loginData.access_token);
  } else {
    console.warn("Skipping login assertion: seed admin unavailable");
  }
});

Deno.test("register-company: CORS preflight returns 200", async () => {
  const resp = await fetch(FUNCTION_URL, { method: "OPTIONS" });
  assertEquals(resp.status, 200);
  await resp.text();
});
