import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { hojeEmSaoPaulo, toggleAttendee, withGestores } from "./consultoria-gestores.ts";

// Gestor(a) da consultoria: convidado(a) em toda reunião do Vanguard e do CORE.

const marcia = { user_id: "m", email: "Marcia@brl.com.br", full_name: "Marcia" };

Deno.test("withGestores: acrescenta o gestor ao fim, sem mexer em quem já está", () => {
  const lista = [{ email: "consultor@brl.com.br" }, { email: "cliente@x.com" }];
  assertEquals(withGestores(lista, [marcia]), [
    { email: "consultor@brl.com.br" },
    { email: "cliente@x.com" },
    { email: "Marcia@brl.com.br", displayName: "Marcia" },
  ]);
  assertEquals(lista.length, 2, "não muta a lista original");
});

Deno.test("withGestores: gestor que é o próprio host não aparece duas vezes (e-mail sem caixa)", () => {
  const lista = [{ email: "marcia@BRL.com.br", displayName: "Marcia" }];
  assertEquals(withGestores(lista, [marcia]), lista);
});

Deno.test("withGestores: sem gestores, a lista fica igual", () => {
  assertEquals(withGestores([{ email: "a@b.com" }], []), [{ email: "a@b.com" }]);
});

Deno.test("toggleAttendee: põe quem falta e tira quem sobra; null quando já está certo", () => {
  const pessoa = { email: "marcia@brl.com.br", displayName: "Marcia" };
  const sem = [{ email: "c@brl.com.br", responseStatus: "accepted" }];
  const com = [...sem, { email: "MARCIA@brl.com.br" }];

  assertEquals(toggleAttendee(sem, pessoa, true), [...sem, pessoa]);
  assertEquals(toggleAttendee(com, pessoa, false), sem, "preserva os outros com seus campos");
  assertEquals(toggleAttendee(com, pessoa, true), null);
  assertEquals(toggleAttendee(sem, pessoa, false), null);
  assertEquals(toggleAttendee(undefined, pessoa, true), [pessoa]);
});

Deno.test("hojeEmSaoPaulo: usa o dia de São Paulo, não o UTC", () => {
  // 01:30 UTC de 21/10 ainda é 22:30 de 20/10 em São Paulo.
  assertEquals(hojeEmSaoPaulo(new Date("2026-10-21T01:30:00Z")), "2026-10-20");
  assertEquals(hojeEmSaoPaulo(new Date("2026-10-21T03:30:00Z")), "2026-10-21");
});
