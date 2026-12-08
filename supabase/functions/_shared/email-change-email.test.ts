import {
  assert,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildEmailChangeEmail } from "./email-change-email.ts";

Deno.test("buildEmailChangeEmail: mostra os dois emails e o CTA de confirmação", () => {
  const html = buildEmailChangeEmail({
    full_name: "Maria Silva Santos",
    old_email: "maria@antigo.com",
    new_email: "maria@novo.com",
    confirm_url: "https://brllabs.com.br/conta/confirmar-email?token=abc123",
    expires_minutes: 60,
  });
  assertStringIncludes(html, "Confirme a troca do seu email, Maria");
  assertStringIncludes(html, "maria@antigo.com");
  assertStringIncludes(html, "maria@novo.com");
  assertStringIncludes(
    html,
    "https://brllabs.com.br/conta/confirmar-email?token=abc123",
  );
  assertStringIncludes(html, "Confirmar troca de email");
  assertStringIncludes(html, "60 minutos");
  assertStringIncludes(html, "<!DOCTYPE html>");
});

Deno.test("buildEmailChangeEmail: escapa HTML nos campos do usuário", () => {
  const html = buildEmailChangeEmail({
    full_name: '<script>alert("x")</script>',
    old_email: "a@b.com",
    new_email: 'c@d.com"<img>',
    confirm_url: "https://brllabs.com.br/conta/confirmar-email?token=t",
    expires_minutes: 60,
  });
  assert(!html.includes("<script>"));
  assert(!html.includes('"<img>'));
});
