import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type ClienteComAuth,
  classificarChaveDoProjeto,
  exigeJwtDoProjeto,
  extrairBearer,
  iguaisEmTempoConstante,
  MENSAGEM_JWT_INVALIDO,
  MENSAGEM_SEM_HEADER,
  resposta401,
} from "./exige-jwt-do-projeto.ts";
import { corsHeaders } from "./cors.ts";

const SERVICE = "eyJhbGciOiJIUzI1NiJ9.service.assinatura";
const ANON = "eyJhbGciOiJIUzI1NiJ9.anon.assinatura";
const TOKEN_USUARIO = "eyJhbGciOiJFUzI1NiJ9.usuario.assinatura";

// Opções sem rede e sem Deno.env: tudo explícito.
const base = { serviceKey: SERVICE, anonKey: ANON, url: "" };

function req(authorization?: string): Request {
  const headers = new Headers();
  if (authorization !== undefined) headers.set("Authorization", authorization);
  return new Request("http://localhost/functions/v1/qualquer", { method: "POST", headers });
}

/** Cliente falso: reconhece só TOKEN_USUARIO e conta as chamadas. */
function clienteFalso() {
  const chamadas: string[] = [];
  const cliente: ClienteComAuth = {
    auth: {
      getUser(jwt: string) {
        chamadas.push(jwt);
        return Promise.resolve(
          jwt === TOKEN_USUARIO
            ? { data: { user: { id: "user-1" } }, error: null }
            : { data: { user: null }, error: new Error("invalid JWT") },
        );
      },
    },
  };
  return { cliente, chamadas };
}

// ── extrairBearer ────────────────────────────────────────────────────────────

Deno.test("extrairBearer lê o token do esquema Bearer", () => {
  assertEquals(extrairBearer("Bearer abc.def.ghi"), "abc.def.ghi");
  assertEquals(extrairBearer("bearer abc"), "abc");
  assertEquals(extrairBearer("BEARER   abc  "), "abc");
  assertEquals(extrairBearer("  Bearer abc"), "abc");
});

Deno.test("extrairBearer recusa header ausente, vazio ou fora do formato", () => {
  assertEquals(extrairBearer(null), null);
  assertEquals(extrairBearer(undefined), null);
  assertEquals(extrairBearer(""), null);
  assertEquals(extrairBearer("Bearer"), null);
  assertEquals(extrairBearer("Bearer "), null);
  assertEquals(extrairBearer("Basic dXNlcjpzZW5oYQ=="), null);
  assertEquals(extrairBearer("abc.def.ghi"), null);
  assertEquals(extrairBearer("Bearer abc def"), null);
  assertEquals(extrairBearer("Bearerabc"), null);
});

// ── iguaisEmTempoConstante ───────────────────────────────────────────────────

Deno.test("iguaisEmTempoConstante compara conteúdo e tamanho", () => {
  assert(iguaisEmTempoConstante("segredo", "segredo"));
  assert(iguaisEmTempoConstante("", ""));
  assert(iguaisEmTempoConstante("ção", "ção"));
  assert(!iguaisEmTempoConstante("segredo", "segredO"));
  assert(!iguaisEmTempoConstante("segredo", "segred"));
  assert(!iguaisEmTempoConstante("segred", "segredo"));
  assert(!iguaisEmTempoConstante("", "x"));
  // Prefixo igual não basta, nos dois sentidos.
  assert(!iguaisEmTempoConstante(SERVICE, SERVICE + "x"));
  assert(!iguaisEmTempoConstante(SERVICE + "x", SERVICE));
});

// ── classificarChaveDoProjeto ────────────────────────────────────────────────

Deno.test("classificarChaveDoProjeto reconhece service e anon", () => {
  assertEquals(classificarChaveDoProjeto(SERVICE, base), "service");
  assertEquals(classificarChaveDoProjeto(ANON, base), "anon");
  assertEquals(classificarChaveDoProjeto(TOKEN_USUARIO, base), null);
});

Deno.test("classificarChaveDoProjeto: chave ausente ou vazia nunca casa", () => {
  assertEquals(classificarChaveDoProjeto("", { serviceKey: "", anonKey: "" }), null);
  assertEquals(classificarChaveDoProjeto(null, base), null);
  assertEquals(classificarChaveDoProjeto(undefined, base), null);
  assertEquals(classificarChaveDoProjeto(ANON, { serviceKey: SERVICE, anonKey: null }), null);
  assertEquals(classificarChaveDoProjeto(SERVICE, { anonKey: ANON }), null);
});

// ── resposta401 ──────────────────────────────────────────────────────────────

Deno.test("resposta401 usa o corpo do gateway e o CORS do projeto", async () => {
  const r = resposta401(MENSAGEM_SEM_HEADER);
  assertEquals(r.status, 401);
  assertEquals(await r.json(), { code: 401, message: MENSAGEM_SEM_HEADER });
  assertEquals(r.headers.get("Content-Type"), "application/json");
  assertEquals(r.headers.get("Access-Control-Allow-Origin"), corsHeaders["Access-Control-Allow-Origin"]);
  assertEquals(r.headers.get("Access-Control-Allow-Headers"), corsHeaders["Access-Control-Allow-Headers"]);
});

Deno.test("resposta401 aceita outro conjunto de CORS", () => {
  const r = resposta401(MENSAGEM_JWT_INVALIDO, { "Access-Control-Allow-Origin": "https://exemplo.invalid" });
  assertEquals(r.headers.get("Access-Control-Allow-Origin"), "https://exemplo.invalid");
});

// ── exigeJwtDoProjeto (com cliente falso, sem rede) ──────────────────────────

Deno.test("exigeJwtDoProjeto: sem Authorization → 401 'Missing authorization header'", async () => {
  const { cliente, chamadas } = clienteFalso();
  const r = await exigeJwtDoProjeto(req(), { ...base, cliente });
  assert(!r.ok);
  assertEquals(r.resposta.status, 401);
  assertEquals(await r.resposta.json(), { code: 401, message: MENSAGEM_SEM_HEADER });
  assertEquals(chamadas.length, 0);
});

Deno.test("exigeJwtDoProjeto: Authorization fora do formato → 401 'Invalid JWT' sem chamar o Auth", async () => {
  const { cliente, chamadas } = clienteFalso();
  for (const h of ["", "Basic abc", "Bearer ", SERVICE]) {
    const r = await exigeJwtDoProjeto(req(h), { ...base, cliente });
    assert(!r.ok, `deveria recusar "${h}"`);
    assertEquals(r.resposta.status, 401);
  }
  assertEquals(chamadas.length, 0);
});

Deno.test("exigeJwtDoProjeto aceita a service role key sem chamar o Auth", async () => {
  const { cliente, chamadas } = clienteFalso();
  const r = await exigeJwtDoProjeto(req(`Bearer ${SERVICE}`), { ...base, cliente });
  assertEquals(r, { ok: true, quem: { tipo: "service" } });
  assertEquals(chamadas.length, 0);
});

Deno.test("exigeJwtDoProjeto aceita a anon key sem chamar o Auth", async () => {
  const { cliente, chamadas } = clienteFalso();
  const r = await exigeJwtDoProjeto(req(`Bearer ${ANON}`), { ...base, cliente });
  assertEquals(r, { ok: true, quem: { tipo: "anon" } });
  assertEquals(chamadas.length, 0);
});

Deno.test("exigeJwtDoProjeto aceita token de usuário válido e devolve o id", async () => {
  const { cliente, chamadas } = clienteFalso();
  const r = await exigeJwtDoProjeto(req(`Bearer ${TOKEN_USUARIO}`), { ...base, cliente });
  assertEquals(r, { ok: true, quem: { tipo: "usuario", userId: "user-1" } });
  assertEquals(chamadas, [TOKEN_USUARIO]);
});

Deno.test("exigeJwtDoProjeto recusa token que o Auth não reconhece", async () => {
  const { cliente } = clienteFalso();
  const r = await exigeJwtDoProjeto(req("Bearer eyJ.qualquer.coisa"), { ...base, cliente });
  assert(!r.ok);
  assertEquals(await r.resposta.json(), { code: 401, message: MENSAGEM_JWT_INVALIDO });
  assertEquals(r.resposta.headers.get("Access-Control-Allow-Origin"), "*");
});

Deno.test("exigeJwtDoProjeto: erro do Auth vira 401, nunca exceção", async () => {
  const cliente: ClienteComAuth = {
    auth: { getUser: () => Promise.reject(new Error("Auth fora do ar")) },
  };
  const r = await exigeJwtDoProjeto(req(`Bearer ${TOKEN_USUARIO}`), { ...base, cliente });
  assert(!r.ok);
  assertEquals(r.resposta.status, 401);
});

Deno.test("exigeJwtDoProjeto: sem cliente e sem URL do Auth, token desconhecido é recusado sem rede", async () => {
  const r = await exigeJwtDoProjeto(req(`Bearer ${TOKEN_USUARIO}`), base);
  assert(!r.ok);
  assertEquals(r.resposta.status, 401);
});

Deno.test("exigeJwtDoProjeto: chaves vazias não deixam passar token igual a vazio nem a nada", async () => {
  const { cliente } = clienteFalso();
  const r = await exigeJwtDoProjeto(req("Bearer x"), { serviceKey: "", anonKey: "", url: "", cliente });
  assert(!r.ok);
});

// ── Sem cliente: a chamada HTTP ao Auth (fetch trocado por um falso) ─────────

async function comFetchFalso(
  responder: (url: string, init?: RequestInit) => Response,
  corpo: (chamadas: Array<{ url: string; headers: Headers }>) => Promise<void>,
) {
  const original = globalThis.fetch;
  const chamadas: Array<{ url: string; headers: Headers }> = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    chamadas.push({ url, headers: new Headers(init?.headers) });
    return Promise.resolve(responder(url, init));
  }) as typeof fetch;
  try {
    await corpo(chamadas);
  } finally {
    globalThis.fetch = original;
  }
}

Deno.test("exigeJwtDoProjeto sem cliente pergunta ao /auth/v1/user com o token e a anon key", async () => {
  await comFetchFalso(
    () => new Response(JSON.stringify({ id: "user-2", email: "x@example.invalid" }), { status: 200 }),
    async (chamadas) => {
      const r = await exigeJwtDoProjeto(req(`Bearer ${TOKEN_USUARIO}`), { ...base, url: "http://auth.local/" });
      assertEquals(r, { ok: true, quem: { tipo: "usuario", userId: "user-2" } });
      assertEquals(chamadas.length, 1);
      assertEquals(chamadas[0].url, "http://auth.local/auth/v1/user");
      assertEquals(chamadas[0].headers.get("Authorization"), `Bearer ${TOKEN_USUARIO}`);
      assertEquals(chamadas[0].headers.get("apikey"), ANON);
    },
  );
});

Deno.test("exigeJwtDoProjeto sem cliente recusa quando o Auth responde erro ou corpo sem id", async () => {
  for (const resposta of [
    () => new Response(JSON.stringify({ code: 403, error_code: "session_not_found" }), { status: 403 }),
    () => new Response(JSON.stringify({ msg: "invalid JWT" }), { status: 401 }),
    () => new Response(JSON.stringify({ email: "sem-id@example.invalid" }), { status: 200 }),
    () => new Response("não é json", { status: 200 }),
  ]) {
    await comFetchFalso(resposta, async () => {
      const r = await exigeJwtDoProjeto(req(`Bearer ${TOKEN_USUARIO}`), { ...base, url: "http://auth.local" });
      assert(!r.ok);
      assertEquals(r.resposta.status, 401);
    });
  }
});

Deno.test("exigeJwtDoProjeto sem cliente: anon e service não chamam o Auth", async () => {
  await comFetchFalso(
    () => {
      throw new Error("não deveria chamar o Auth");
    },
    async (chamadas) => {
      assertEquals((await exigeJwtDoProjeto(req(`Bearer ${ANON}`), { ...base, url: "http://auth.local" })).ok, true);
      assertEquals((await exigeJwtDoProjeto(req(`Bearer ${SERVICE}`), { ...base, url: "http://auth.local" })).ok, true);
      assertEquals(chamadas.length, 0);
    },
  );
});
