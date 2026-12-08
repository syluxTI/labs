import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { jornadaAposCancelar, PAPEIS_QUE_GERENCIAM_REUNIOES } from "./vanguard-reunioes.ts";

// Cancelar uma reunião do Vanguard desfaz o "agendada" que o assign-consultant
// gravou na jornada — e só isso.

Deno.test("consultor, CS e admin gerenciam reuniões", () => {
  assertEquals([...PAPEIS_QUE_GERENCIAM_REUNIOES], ["cs", "consultant", "admin"]);
});

Deno.test("devolutiva agendada volta a aguardar agendamento", () => {
  assertEquals(jornadaAposCancelar("devolutiva", null, "devolutiva_scheduled"), "devolutiva_awaiting_schedule");
});

Deno.test("reunião de KR agendada volta a aguardar agendamento do mesmo KR", () => {
  assertEquals(jornadaAposCancelar("followup", 1, "meeting_kr1_scheduled"), "meeting_kr1_pending_schedule");
  assertEquals(jornadaAposCancelar("followup", 5, "meeting_kr5_scheduled"), "meeting_kr5_pending_schedule");
});

Deno.test("reunião final (KR 6) volta a aguardar agendamento da final", () => {
  assertEquals(jornadaAposCancelar("followup", 6, "final_meeting_scheduled"), "final_meeting_pending_schedule");
});

Deno.test("não mexe se a jornada já andou ou está em outra reunião", () => {
  assertEquals(jornadaAposCancelar("devolutiva", null, "action_plan_kr1_doing"), null);
  assertEquals(jornadaAposCancelar("followup", 2, "meeting_kr3_scheduled"), null);
  assertEquals(jornadaAposCancelar("followup", 6, "cycle_completed"), null);
});

Deno.test("reunião fora do ciclo (estratégica, outra) não mexe na jornada", () => {
  assertEquals(jornadaAposCancelar("strategic", null, "meeting_kr1_scheduled"), null);
  assertEquals(jornadaAposCancelar("other", null, "devolutiva_scheduled"), null);
  assertEquals(jornadaAposCancelar("followup", null, "meeting_kr1_scheduled"), null);
  assertEquals(jornadaAposCancelar("devolutiva", null, null), null);
});
