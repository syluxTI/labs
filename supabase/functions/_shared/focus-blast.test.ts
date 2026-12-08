import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { classifyFocusReply } from "./focus-blast.ts";

// Botões das mensagens interativas (msg 2 e 3): o id manda e traz a etapa.
Deno.test("classifyFocusReply: id de botão nosso tem precedência e traz a etapa", () => {
  assertEquals(classifyFocusReply({ buttonId: "focus_yes_2", buttonText: "Quero participar" }), {
    outcome: "yes",
    stage: 2,
  });
  assertEquals(classifyFocusReply({ buttonId: "focus_no_3", buttonText: "Não tenho interesse" }), {
    outcome: "no",
    stage: 3,
  });
  // Um botão de outro funil (TURBO) não é nosso — cai na classificação por texto.
  assertEquals(classifyFocusReply({ buttonId: "turbo_yes_2", buttonText: "Quero participar" }), {
    outcome: "yes",
    stage: 1,
  });
});

// Botões do TEMPLATE (msg 1) chegam sem id nosso, só com o texto → etapa 1.
Deno.test("classifyFocusReply: botão do template classifica por texto na etapa 1", () => {
  for (const label of ["Quero mais informações", "quero mais informacoes", "QUERO MAIS INFORMAÇÕES"]) {
    assertEquals(classifyFocusReply({ buttonText: label }), { outcome: "yes", stage: 1 }, label);
  }
  for (const label of ["Não tenho interesse", "Nao tenho interesse", "NÃO TENHO INTERESSE"]) {
    assertEquals(classifyFocusReply({ buttonText: label }), { outcome: "no", stage: 1 }, label);
  }
});

// O caso caro: "Não tenho interesse" CONTÉM "tenho interesse". A negativa
// precisa vencer, senão quem pediu para sair vira lead no SDR.
Deno.test("classifyFocusReply: recusa nunca vira interesse", () => {
  for (const text of ["Não tenho interesse", "não quero participar", "Nao, obrigado", "2", " 2 ", "2.", "opção 2"]) {
    assertEquals(classifyFocusReply({ text })?.outcome, "no", text);
  }
});

// "1" digitado (com variações) e as frases dos botões escritas à mão → sim,
// sem etapa (o caller usa a etapa atual da linha).
Deno.test("classifyFocusReply: texto digitado 1 / frases dos botões", () => {
  for (const text of ["1", " 1 ", "1.", "1 -", "opção 1", "Quero participar", "quero mais informações", "Tenho interesse"]) {
    assertEquals(classifyFocusReply({ text }), { outcome: "yes", stage: null }, text);
  }
});

// null = sem resposta automática, humano assume.
Deno.test("classifyFocusReply: texto livre, vazio e números soltos não disparam nada", () => {
  for (const text of ["", "   ", "oi", "?", "12", "11", "Qual o valor?", "Quem é você?"]) {
    assertEquals(classifyFocusReply({ text }), null, JSON.stringify(text));
  }
  assertEquals(classifyFocusReply({}), null);
  assertEquals(classifyFocusReply({ buttonText: "Ver site" }), null);
});
