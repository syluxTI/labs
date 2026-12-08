import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  conviteE164,
  conviteMessage,
  conviteTargetNumber,
  DEFAULT_CONVITE_TEMPLATE,
  enviarConviteWhatsApp,
  loadConviteWhatsApp,
  renderConviteTemplate,
} from "./convite-whatsapp.ts";

const VARS = {
  nome: "Maria Souza Lima",
  produtos: "Vanguard, Academia Empresarial do Gestor",
  empresa: "Padaria do Bairro",
  link: "https://exemplo.supabase.co/functions/v1/cs-invite-open?token=abc",
};

Deno.test("número do convidado vira dígitos com DDI", () => {
  assertEquals(conviteTargetNumber("(61) 99999-0000"), "5561999990000");
  assertEquals(conviteTargetNumber("+55 61 99999-0000"), "5561999990000");
  assertEquals(conviteTargetNumber("6133850000"), "556133850000");
  assertEquals(conviteE164("(61) 99999-0000"), "+5561999990000");
});

Deno.test("DDD 55 (RS) também recebe o DDI", () => {
  assertEquals(conviteTargetNumber("(55) 99999-0000"), "5555999990000");
  assertEquals(conviteTargetNumber("(55) 3222-0000"), "555532220000");
  assertEquals(conviteTargetNumber("+55 55 99999-0000"), "5555999990000");
});

Deno.test("número curto, vazio ou sujo não é enviado", () => {
  assertEquals(conviteTargetNumber("99999-0000"), null);
  assertEquals(conviteTargetNumber("   "), null);
  assertEquals(conviteTargetNumber(null), null);
  assertEquals(conviteE164("123"), null);
});

Deno.test("mensagem preenche os placeholders, inclusive o primeiro nome", () => {
  const text = conviteMessage(DEFAULT_CONVITE_TEMPLATE, VARS);
  assertStringIncludes(text, "Oi, Maria!");
  assertStringIncludes(text, VARS.produtos);
  assertStringIncludes(text, VARS.link);
  assertEquals(text.includes("{{"), false);
});

Deno.test("placeholder sem valor sai vazio e desconhecido fica como está", () => {
  assertEquals(renderConviteTemplate("a {{nome}} b", { nome: null }), "a  b");
  assertEquals(renderConviteTemplate("{{empresa}} e {{outro}}", { empresa: "X" }), "X e ");
});

function adminFake(settings: Record<string, unknown> | null, instance: Record<string, unknown> | null) {
  return {
    from(table: string) {
      const row = table === "convite_whatsapp_settings" ? settings : instance;
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: () => Promise.resolve({ data: row, error: null }),
      };
      return q;
    },
  };
}

Deno.test("sem template gravado cai no texto padrão", async () => {
  const config = await loadConviteWhatsApp(adminFake({ enabled: true, instance_id: null, template: "  " }, null));
  assertEquals(config.template, DEFAULT_CONVITE_TEMPLATE);
  assertEquals(config.instance, null);
});

Deno.test("integração desligada ou sem instância não envia", async () => {
  const desligada = await enviarConviteWhatsApp(
    adminFake({ enabled: false, instance_id: "i1", template: DEFAULT_CONVITE_TEMPLATE }, { id: "i1", name: "x", api_url: "https://u", api_key: "k" }),
    { phone: "+5561999990000", vars: VARS },
  );
  assertEquals(desligada.status, "skipped_desligado");

  const semInstancia = await enviarConviteWhatsApp(
    adminFake({ enabled: true, instance_id: null, template: DEFAULT_CONVITE_TEMPLATE }, null),
    { phone: "+5561999990000", vars: VARS },
  );
  assertEquals(semInstancia.status, "skipped_sem_instancia");

  const semNumero = await enviarConviteWhatsApp(
    adminFake({ enabled: true, instance_id: "i1", template: DEFAULT_CONVITE_TEMPLATE }, { id: "i1", name: "x", api_url: "https://u", api_key: "k" }),
    { phone: null, vars: VARS },
  );
  assertEquals(semNumero.status, "skipped_sem_whatsapp");
});

Deno.test("integração ligada manda o texto renderizado para a uazapi", async () => {
  const original = globalThis.fetch;
  let body: Record<string, unknown> = {};
  let url = "";
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    url = String(input);
    body = JSON.parse(String(init?.body ?? "{}"));
    return Promise.resolve(new Response(JSON.stringify({ id: "m1" }), { status: 200 }));
  }) as typeof fetch;
  try {
    const r = await enviarConviteWhatsApp(
      adminFake(
        { enabled: true, instance_id: "i1", template: DEFAULT_CONVITE_TEMPLATE },
        { id: "i1", name: "BRL", api_url: "https://brl.uazapi.com", api_key: "tok" },
      ),
      { phone: "(61) 99999-0000", vars: VARS, trackId: "inv1" },
    );
    assertEquals(r.status, "sent");
    assertEquals(url, "https://brl.uazapi.com/send/text");
    assertEquals(body.number, "5561999990000");
    assertEquals(body.track_id, "inv1");
    assertStringIncludes(String(body.text), VARS.link);
  } finally {
    globalThis.fetch = original;
  }
});
