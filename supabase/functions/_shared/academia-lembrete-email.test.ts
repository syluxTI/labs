import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildLembreteEmail,
  formatarDataExtenso,
  formatarHora,
  horasAte,
  inicioDaReuniao,
  naJanelaDeLembrete,
  primeiroNome,
  rotuloDoTipo,
} from "./academia-lembrete-email.ts";

Deno.test("inicioDaReuniao lê a hora como horário de Brasília", () => {
  assertEquals(
    inicioDaReuniao("2026-12-11", "14:30:00").toISOString(),
    "2026-12-11T17:30:00.000Z",
  );
  assertEquals(
    inicioDaReuniao("2026-12-11", "14:30").toISOString(),
    "2026-12-11T17:30:00.000Z",
  );
});

Deno.test("horasAte conta a distância até o início", () => {
  const inicio = inicioDaReuniao("2026-12-11", "14:30:00");
  const agora = new Date("2026-12-10T17:30:00Z");
  assertEquals(horasAte(inicio, agora), 24);
});

Deno.test("janela: dispara entre 20h e 26h antes do início", () => {
  const inicio = inicioDaReuniao("2026-12-11", "14:30:00");
  const emHoras = (h: number) => new Date(inicio.getTime() - h * 3_600_000);

  assert(naJanelaDeLembrete(inicio, emHoras(24)));
  assert(naJanelaDeLembrete(inicio, emHoras(20)));
  assert(naJanelaDeLembrete(inicio, emHoras(26)));
  assert(!naJanelaDeLembrete(inicio, emHoras(19.5)));
  assert(!naJanelaDeLembrete(inicio, emHoras(26.5)));
  assert(!naJanelaDeLembrete(inicio, emHoras(48)));
});

Deno.test("janela: reunião que já passou nunca entra", () => {
  const inicio = inicioDaReuniao("2026-12-11", "14:30:00");
  assert(!naJanelaDeLembrete(inicio, new Date(inicio.getTime() + 3_600_000)));
  assert(!naJanelaDeLembrete(inicio, inicio));
});

Deno.test("data em extenso não depende do fuso de quem roda", () => {
  assertEquals(formatarDataExtenso("2026-12-11"), "sexta-feira, 11 de dezembro");
  assertEquals(formatarDataExtenso("2026-01-01"), "quinta-feira, 1 de janeiro");
  assertEquals(formatarDataExtenso("2026-03-31"), "terça-feira, 31 de março");
});

Deno.test("hora sai sem os segundos", () => {
  assertEquals(formatarHora("14:30:00"), "14:30");
  assertEquals(formatarHora("09:00"), "09:00");
});

Deno.test("primeiroNome", () => {
  assertEquals(primeiroNome("Thiago Valentim"), "Thiago");
  assertEquals(primeiroNome("  Ana  Paula "), "Ana");
  assertEquals(primeiroNome(""), "");
});

Deno.test("rótulo por tipo de reunião", () => {
  assertEquals(rotuloDoTipo("devolutiva"), "devolutiva do diagnóstico");
  assertEquals(rotuloDoTipo("conclusao"), "conversa de conclusão");
  assertEquals(rotuloDoTipo("cs"), "reunião de acompanhamento");
  assertEquals(rotuloDoTipo(null), "reunião");
  assertEquals(rotuloDoTipo("qualquer_outro"), "reunião");
});

Deno.test("e-mail: assunto e corpo trazem aluno, horário e link do Meet", () => {
  const { subject, html } = buildLembreteEmail({
    nome: "Thiago Valentim",
    alunoNome: "Fabiana Moura Pereira",
    empresa: "MB Saúde",
    kind: "devolutiva",
    sessionDate: "2026-12-11",
    startTime: "14:30:00",
    endTime: "15:30:00",
    meetingUrl: "https://meet.google.com/rsa-rjhv-dmb",
    linkAgenda: "https://brllabs.com.br/academia/admin/agenda",
  });

  assertEquals(
    subject,
    "Amanhã às 14:30: devolutiva do diagnóstico com Fabiana Moura Pereira",
  );
  assertStringIncludes(html, "Olá, Thiago");
  assertStringIncludes(html, "Fabiana Moura Pereira");
  assertStringIncludes(html, "MB Saúde");
  assertStringIncludes(html, "sexta-feira, 11 de dezembro, das 14:30 às 15:30");
  assertStringIncludes(html, "https://meet.google.com/rsa-rjhv-dmb");
  assertStringIncludes(html, "https://brllabs.com.br/academia/admin/agenda");
});

Deno.test("e-mail: sem link do Meet, avisa em vez de oferecer botão quebrado", () => {
  const { html } = buildLembreteEmail({
    nome: "Thiago",
    alunoNome: "Fabiana",
    empresa: "MB Saúde",
    sessionDate: "2026-12-11",
    startTime: "14:30:00",
    endTime: "15:30:00",
    meetingUrl: null,
    linkAgenda: "https://brllabs.com.br/academia/admin/agenda",
  });
  assert(!html.includes("Entrar na sala do Meet"));
  assertStringIncludes(html, "ainda não tem link do Meet");
});

Deno.test("e-mail: nome do aluno com HTML é escapado", () => {
  const { html } = buildLembreteEmail({
    nome: "Thiago",
    alunoNome: '<script>alert("x")</script>',
    empresa: "A & B",
    sessionDate: "2026-12-11",
    startTime: "14:30:00",
    endTime: "15:30:00",
    meetingUrl: null,
    linkAgenda: "https://brllabs.com.br/academia/admin/agenda",
  });
  assert(!html.includes("<script>"));
  assertStringIncludes(html, "&lt;script&gt;");
  assertStringIncludes(html, "A &amp; B");
});

Deno.test("e-mail: sem nome do aluno, o assunto cai para a empresa", () => {
  const { subject } = buildLembreteEmail({
    nome: "Thiago",
    alunoNome: "",
    empresa: "MB Saúde",
    kind: "conclusao",
    sessionDate: "2026-12-11",
    startTime: "09:00:00",
    endTime: "10:00:00",
    meetingUrl: null,
    linkAgenda: "https://brllabs.com.br/academia/admin/agenda",
  });
  assertEquals(subject, "Amanhã às 09:00: conversa de conclusão com MB Saúde");
});
