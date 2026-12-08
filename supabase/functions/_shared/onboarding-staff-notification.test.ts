import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildStaffNotificationEmail,
  buildStaffNotificationSubject,
  STAFF_NOTIFICATION_RECIPIENTS,
  type StaffNotificationParams,
} from "./onboarding-staff-notification.ts";

const base: StaffNotificationParams = {
  event_type: "form_preenchido",
  event_at: "2026-08-20T18:30:00Z",
  produto: "vanguard",
  cliente_nome: "Fernando Pires",
  razao_social: "Fernando Pires Fotografia LTDA",
  cliente_email: "fernando@fotografia.com",
  document_key: "52df3142-a68e-4a11-9fda-57c8081417e2",
};

Deno.test("subject nomeia o evento e a empresa", () => {
  assertEquals(
    buildStaffNotificationSubject(base),
    "Onboarding: preencheu o formulário de onboarding — Fernando Pires Fotografia LTDA",
  );
});

Deno.test("subject cai para o nome e depois para o e-mail sem empresa", () => {
  assertStringIncludes(
    buildStaffNotificationSubject({ ...base, razao_social: null }),
    "— Fernando Pires",
  );
  assertStringIncludes(
    buildStaffNotificationSubject({
      ...base,
      razao_social: null,
      cliente_nome: null,
    }),
    "— fernando@fotografia.com",
  );
});

Deno.test("corpo traz evento, cliente, produto e horário de Brasília", () => {
  const html = buildStaffNotificationEmail(base);
  assertStringIncludes(html, "preencheu o formulário de onboarding");
  assertStringIncludes(html, "Fernando Pires");
  assertStringIncludes(html, "Programa Vanguard I.E");
  // 18:30Z = 15:30 em America/Sao_Paulo
  assertStringIncludes(html, "15:30");
  assertStringIncludes(html, "52df3142-a68e-4a11-9fda-57c8081417e2");
  assertStringIncludes(html, "<!DOCTYPE html>");
});

Deno.test("rótulos dos três eventos", () => {
  assertStringIncludes(
    buildStaffNotificationEmail({ ...base, event_type: "email_visualizado" }),
    "visualizou o e-mail de onboarding",
  );
  assertStringIncludes(
    buildStaffNotificationEmail({ ...base, event_type: "primeiro_login" }),
    "entrou na plataforma pela primeira vez",
  );
});

Deno.test("escapa HTML vindo do contrato", () => {
  const html = buildStaffNotificationEmail({
    ...base,
    razao_social: "<script>x</script>",
  });
  assert(!html.includes("<script>x</script>"));
  assertStringIncludes(html, "&lt;script&gt;");
});

Deno.test("lista de destinatários é a acordada", () => {
  assertEquals(STAFF_NOTIFICATION_RECIPIENTS, [
    "beatrizcavalcante@brleducacao.com.br",
    "julianoalves@brleducacao.com.br",
    "rafaelamaria@brleducacao.com.br",
    "nayaraalmeida@brleducacao.com.br",
    "mariaeduardasouza@brleducacao.com.br",
    "geisalopes@brleducacao.com.br",
  ]);
});
