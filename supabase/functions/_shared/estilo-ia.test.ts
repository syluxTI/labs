import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { comRegrasDeEstilo, REGRA_SEM_TRAVESSAO, semTravessao, textoSemTravessao } from "./estilo-ia.ts";

Deno.test("comRegrasDeEstilo anexa a regra uma única vez", () => {
  const s = comRegrasDeEstilo("Você é um consultor.");
  assertStringIncludes(s, "Você é um consultor.");
  assertStringIncludes(s, REGRA_SEM_TRAVESSAO);
  assertEquals(comRegrasDeEstilo(s), s);
  assertEquals(comRegrasDeEstilo(""), REGRA_SEM_TRAVESSAO);
});

Deno.test("textoSemTravessao troca travessão por vírgula e intervalos por 'a'", () => {
  assertEquals(textoSemTravessao("A marca é forte — mas sem narrativa."), "A marca é forte, mas sem narrativa.");
  assertEquals(textoSemTravessao("Entre 10–20 clientes por mês"), "Entre 10 a 20 clientes por mês");
  assertEquals(textoSemTravessao("Horário: 9h — 18h"), "Horário: 9h a 18h");
  assertEquals(textoSemTravessao("Pós-venda — D+3 — D+30"), "Pós-venda, D+3, D+30");
  assertEquals(textoSemTravessao("Resultado: — nada"), "Resultado: nada");
  assertEquals(textoSemTravessao("— Oi, tudo bem?"), "- Oi, tudo bem?");
  assertEquals(textoSemTravessao("Sem travessão aqui."), "Sem travessão aqui.");
  assertEquals(textoSemTravessao(""), "");
});

Deno.test("semTravessao desce em objetos e arrays sem tocar o resto", () => {
  const out = semTravessao({
    titulo: "Marca — em desenvolvimento",
    nota: 30,
    ok: true,
    itens: ["a — b", { c: "d – e", n: null }],
  });
  assertEquals(out, {
    titulo: "Marca, em desenvolvimento",
    nota: 30,
    ok: true,
    itens: ["a, b", { c: "d, e", n: null }],
  });
});
