import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { callAnthropicTool, extractJson, toWellFormedString } from "./anthropic-tool.ts";

// Este arquivo não é coberto pelo `npm run test`: tsconfig.app.json inclui só
// `src`, e o vitest roda no JSDOM. Rode com:
//
//   deno test --allow-net supabase/functions/_shared/anthropic-tool.test.ts
//
// O que ele guarda é o FORMATO DO BODY enviado à Anthropic — a única coisa que
// nem o typecheck (fora do escopo do tsc) nem um teste de integração barato
// verificam, e onde uma regressão silenciosa quebraria as 3 functions que já
// dependem deste helper em produção.

const TOOL = { name: "t", description: "d", input_schema: { type: "object" } };

/** Stub de fetch que grava o body e devolve um SSE mínimo com tool_use. */
function stubFetch(): { bodies: Array<Record<string, any>>; restore: () => void } {
  const original = globalThis.fetch;
  const bodies: Array<Record<string, any>> = [];
  globalThis.fetch = ((_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string));
    const sse = [
      `data: ${JSON.stringify({ type: "content_block_start", content_block: { type: "tool_use", name: "t" } })}`,
      `data: ${JSON.stringify({ type: "content_block_delta", delta: { type: "input_json_delta", partial_json: '{"ok":true}' } })}`,
      "",
    ].join("\n\n");
    return Promise.resolve(
      new Response(new TextEncoder().encode(sse), {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
  }) as typeof fetch;
  return { bodies, restore: () => (globalThis.fetch = original) };
}

// Os 3 callers em produção (generate-core-diagnostico, maestro-playbook,
// maestro-planejamento) passam 7 argumentos posicionais. Se `content` virasse
// array sempre, os 3 mudariam de comportamento de uma vez.
Deno.test("sem extraContent, content continua sendo string", async () => {
  const { bodies, restore } = stubFetch();
  try {
    const res = await callAnthropicTool("k", "m", "f", "sys", "oi", TOOL, 100);
    assertEquals(res.ok, true);
    assertEquals(bodies[0].messages[0].content, "oi");
  } finally {
    restore();
  }
});

Deno.test("com extraContent, o texto vem primeiro e os blocos depois", async () => {
  const { bodies, restore } = stubFetch();
  try {
    const doc = {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: "JVBERi0x" },
    };
    await callAnthropicTool("k", "m", "f", "sys", "leia", TOOL, 100, [doc]);
    const content = bodies[0].messages[0].content;
    assertEquals(Array.isArray(content), true);
    assertEquals(content[0], { type: "text", text: "leia" });
    assertEquals(content[1], doc);
  } finally {
    restore();
  }
});

// toWellFormedString substitui surrogates soltos por U+FFFD. Um base64 nunca
// contém surrogates, mas passá-lo pela função seria um convite a alguém
// "simplificar" o código depois envolvendo o array inteiro — e aí o PDF chega
// corrompido na API, com erro que não aponta para a causa.
Deno.test("o base64 do documento não passa por toWellFormedString", async () => {
  const { bodies, restore } = stubFetch();
  try {
    // '\uD800' solto: seria trocado por U+FFFD se o bloco fosse saneado.
    const data = "AAAA\uD800BBBB";
    await callAnthropicTool("k", "m", "f", "sys", "x", TOOL, 100, [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data } },
    ]);
    assertEquals(bodies[0].messages[0].content[1].source.data, data);
  } finally {
    restore();
  }
});

Deno.test("extraContent vazio não muda nada", async () => {
  const { bodies, restore } = stubFetch();
  try {
    await callAnthropicTool("k", "m", "f", "sys", "oi", TOOL, 100, []);
    assertEquals(bodies[0].messages[0].content, "oi");
  } finally {
    restore();
  }
});

Deno.test("o texto do usuário continua saneado", async () => {
  const { bodies, restore } = stubFetch();
  try {
    await callAnthropicTool("k", "m", "f", "sys", "a\uD800b", TOOL, 100, [
      { type: "document", source: { type: "base64", media_type: "application/pdf", data: "x" } },
    ]);
    assertEquals(bodies[0].messages[0].content[0].text, "a�b");
  } finally {
    restore();
  }
});

Deno.test("toWellFormedString troca surrogate solto e preserva emoji", () => {
  assertEquals(toWellFormedString("a\uD800b"), "a�b");
  assertEquals(toWellFormedString("ok 🚀"), "ok 🚀");
});

Deno.test("extractJson tira a cerca de markdown", () => {
  assertEquals(extractJson('```json\n{"a":1}\n```'), '{"a":1}');
  assertEquals(extractJson('texto antes {"a":1} depois'), '{"a":1}');
  assertEquals(extractJson("sem json"), null);
});
