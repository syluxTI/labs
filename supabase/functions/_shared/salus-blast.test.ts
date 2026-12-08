import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { classifySalusButton } from "./salus-blast.ts";

// O caso caro: "Não tenho interesse" CONTÉM "tenho interesse". Se a checagem
// positiva rodar antes da negativa, toda recusa vira lead no SDR — exatamente
// quem pediu para sair da lista. Cada variação de acento/caixa é testada porque
// o texto vem do rótulo do template, que pode ser reescrito no WhatsApp Manager.
Deno.test("classifySalusButton: recusa nunca é lida como interesse", () => {
  for (
    const label of [
      "Não tenho interesse",
      "Nao tenho interesse",
      "NÃO TENHO INTERESSE",
      "não tenho interesse",
      "Não, estou interessado",
      "Não quero",
    ]
  ) {
    assertEquals(classifySalusButton(label), "not_interested", label);
  }
});

Deno.test("classifySalusButton: interesse", () => {
  for (
    const label of [
      "Tenho interesse",
      "tenho interesse",
      "TENHO INTERESSE",
      "Sim, tenho interesse!",
      "Estou interessado",
    ]
  ) {
    assertEquals(classifySalusButton(label), "interested", label);
  }
});

// null = sem resposta automática, humano assume. Melhor calar do que responder
// errado a um texto livre.
Deno.test("classifySalusButton: texto livre e vazio não disparam nada", () => {
  for (const label of ["", "   ", "Quero saber mais", "oi", "?"]) {
    assertEquals(classifySalusButton(label), null, JSON.stringify(label));
  }
  assertEquals(classifySalusButton(null), null);
  assertEquals(classifySalusButton(undefined), null);
});
