// Vigência do contrato (TI-505): a cláusula de validade/acesso dos dois
// templates vira vigencia_meses — best-effort, nunca derruba o status.
// Rodar com: deno test supabase/functions/clicksign-extract-contract/extract.test.ts

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { extractContract, parseMeses } from "./extract.ts";
import { resolveRecipientEmail } from "./signature-match.ts";

// Trechos reais dos templates (dados de cliente fictícios), com os marcadores
// que o detectProduto exige para rotear a extração de cada produto.
const IRON_BASE = `
  IRON BUSINESS contrato de cessão.
  Nome da Empresa: ACME LTDA CNPJ Empresa: 12.345.678/0001-95
  Nome do Cessionário: Fulano de Tal CPF Cessionário: 000.000.000-00
  Telefone: (61) 98385-9034 E-mail: fulano@acme.com
`;
const IRON_VIGENCIA = `Parágrafo Sexto: A validade deste contrato e acesso do
  CESSIONÁRIO à PLATAFORMA ora contratado, será de 12 meses, a contar da cessão.`;

const VANGUARD_BASE = `
  Programa VANGUARD. de outro lado, ACME LTDA, pessoa jurídica de direito
  privado, inscrita no CNPJ sob o nº 12.345.678/0001-95, representada por
  Fulano de Tal, inscrito no CPF sob o nº 000.000.000-00, e-mail:
  fulano@acme.com, telefone: (61) 98385-9034, denominada CONTRATANTE.
`;
const VANGUARD_VIGENCIA = `3.2. O acesso ao conteúdo do PROGRAMA será
  disponibilizado pelo prazo de 12 (doze) meses, contados da efetiva liberação
  do acesso pela CONTRATADA.`;

Deno.test("IRON: vigência da cláusula de validade", () => {
  const r = extractContract(IRON_BASE + IRON_VIGENCIA);
  assertEquals(r.fields.produto, "iron");
  assertEquals(r.fields.vigencia_meses, 12);
});

Deno.test("Vanguard: vigência da cláusula 3.2 (número + extenso entre parênteses)", () => {
  const r = extractContract(VANGUARD_BASE + VANGUARD_VIGENCIA);
  assertEquals(r.fields.produto, "vanguard");
  assertEquals(r.fields.vigencia_meses, 12);
});

Deno.test("sem a cláusula: null, registrado como best-effort ausente, sem derrubar status", () => {
  const r = extractContract(IRON_BASE);
  assertEquals(r.fields.vigencia_meses, null);
  assertEquals(r.raw.info.missing.includes("vigencia_meses"), true);
  // Ausência de vigência nunca aparece nos bloqueantes.
  assertEquals(r.raw.missing.includes("vigencia_meses"), false);
});

Deno.test("parseMeses valida a faixa 1–120", () => {
  assertEquals(parseMeses("12"), 12);
  assertEquals(parseMeses("1"), 1);
  assertEquals(parseMeses("120"), 120);
  assertEquals(parseMeses("0"), null);
  assertEquals(parseMeses("121"), null);
  assertEquals(parseMeses("doze"), null);
  assertEquals(parseMeses(null), null);
});

Deno.test("resolveRecipientEmail usa o e-mail do assinante confirmado quando o PDF não tem e-mail do representante", () => {
  const resolved = resolveRecipientEmail(
    { email: null, telefone: "61999990000", nome: "Fulano de Tal" },
    [{ name: "Fulano de Tal", email: "fulano@acme.com", phone_number: "61999990000" }],
    true,
  );

  assertEquals(resolved, "fulano@acme.com");
});

Deno.test("resolveRecipientEmail preserva o e-mail extraído do contrato quando já existe", () => {
  const resolved = resolveRecipientEmail(
    { email: "extracted@acme.com", telefone: "61999990000", nome: "Fulano de Tal" },
    [{ name: "Fulano de Tal", email: "fulano@acme.com", phone_number: "61999990000" }],
    true,
  );

  assertEquals(resolved, "extracted@acme.com");
});

Deno.test("resolveRecipientEmail retorna null quando não há match válido do contratante", () => {
  const resolved = resolveRecipientEmail(
    { email: null, telefone: "61999990000", nome: "Fulano de Tal" },
    [{ name: "Outra Pessoa", email: "outra@acme.com", phone_number: "61988880000" }],
    false,
  );

  assertEquals(resolved, null);
});
