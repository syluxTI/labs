import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildWelcomeEmail, sendWelcomeEmail } from "./welcome-email.ts";

Deno.test("buildWelcomeEmail: greets by first name and names the company", () => {
  const html = buildWelcomeEmail({
    full_name: "Maria Silva Santos",
    company_name: "Acme Ltda",
  });
  assertStringIncludes(html, "Bem-vindo(a), Maria!");
  assertStringIncludes(html, "Acme Ltda");
  // Estrutura de e-mail HTML válida.
  assertStringIncludes(html, "<!DOCTYPE html>");
});

Deno.test("buildWelcomeEmail: uses provided login_url in the CTA", () => {
  const html = buildWelcomeEmail({
    full_name: "João",
    company_name: "Foo",
    login_url: "https://app.example.com/login",
  });
  assertStringIncludes(html, 'href="https://app.example.com/login"');
});

Deno.test("buildWelcomeEmail: escapes HTML in user-provided fields", () => {
  const html = buildWelcomeEmail({
    full_name: "<script>x</script>",
    company_name: "A & B <b>Co</b>",
  });
  // Nada de tags cruas vindas do input do usuário.
  assert(!html.includes("<script>x</script>"));
  assertStringIncludes(html, "&amp;");
  assertStringIncludes(html, "&lt;b&gt;Co&lt;/b&gt;");
});

Deno.test("sendWelcomeEmail: skips when no Resend key is configured", async () => {
  // Ambiente de teste não define CONSULTORIA_RESEND_API_KEY/RESEND_API_KEY,
  // então o envio deve ser pulado sem tocar a rede.
  const res = await sendWelcomeEmail("someone@example.com", {
    full_name: "Test User",
    company_name: "Test Co",
  });
  assertEquals(res.status, "skipped");
  assertEquals(res.error, "no_resend_key");
});
