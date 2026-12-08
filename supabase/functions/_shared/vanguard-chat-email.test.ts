import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildAvisoClienteEmail,
  buildAvisoEquipeEmail,
  juntarNomes,
  MAX_PREVIAS,
  previaDaMensagem,
  type MensagemDoAviso,
} from "./vanguard-chat-email.ts";

const msg = (content: string | null, extra: Partial<MensagemDoAviso> = {}): MensagemDoAviso => ({
  content,
  attachment_type: null,
  attachment_path: null,
  created_at: "2026-10-28T13:00:00Z",
  ...extra,
});

Deno.test("juntarNomes: um, dois, três e repetidos", () => {
  assertEquals(juntarNomes(["Ana"]), "Ana");
  assertEquals(juntarNomes(["Ana", "Bruno"]), "Ana e Bruno");
  assertEquals(juntarNomes(["Ana", "Bruno", "Ana", "Carla"]), "Ana, Bruno e Carla");
  assertEquals(juntarNomes([]), "");
});

Deno.test("prévia: texto cortado ou o tipo do anexo", () => {
  assertEquals(previaDaMensagem(msg("oi")), "oi");
  assertEquals(previaDaMensagem(msg("x".repeat(400))).length, 281);
  assertEquals(previaDaMensagem(msg(null, { attachment_type: "image/png", attachment_path: "a" })), "[Imagem]");
  assertEquals(previaDaMensagem(msg(null, { attachment_type: "audio/webm", attachment_path: "a" })), "[Áudio]");
  assertEquals(previaDaMensagem(msg(null, { attachment_type: "application/pdf", attachment_path: "a" })), "[Arquivo]");
});

Deno.test("cliente: não leva o conteúdo das mensagens, leva o link do chat", () => {
  const { subject, html } = buildAvisoClienteEmail({
    nome: "Fernando",
    empresa: "Fernando Pires Fotografia",
    remetentes: ["Anderson Castro"],
    quantidade: 1,
    link: "https://brllabs.com.br/vanguard?chat=1",
  });
  assertEquals(subject, "Nova mensagem da equipe BRL no Vanguard");
  assertStringIncludes(html, "Olá, Fernando.");
  assertStringIncludes(html, "Anderson Castro");
  assertStringIncludes(html, "enviou uma mensagem");
  assertStringIncludes(html, 'href="https://brllabs.com.br/vanguard?chat=1"');
});

Deno.test("cliente: plural no assunto e no verbo", () => {
  const { subject, html } = buildAvisoClienteEmail({
    nome: "Fernando",
    empresa: "ACME",
    remetentes: ["Anderson Castro", "Beatriz"],
    quantidade: 3,
    link: "https://x",
  });
  assertEquals(subject, "Você tem 3 novas mensagens da equipe BRL no Vanguard");
  assertStringIncludes(html, "Anderson Castro e Beatriz");
  assertStringIncludes(html, "enviaram 3 mensagens");
});

Deno.test("equipe: prévias escapadas, link do Inbox da empresa", () => {
  const { subject, html } = buildAvisoEquipeEmail({
    nome: "Anderson",
    empresa: "Gomes LTDA",
    remetentes: ["Luís Gomes"],
    mensagens: [msg("<b>preciso</b> de ajuda & rápido")],
    link: "https://brllabs.com.br/vanguard/inbox?empresa=c-1",
  });
  assertEquals(subject, "Mensagem de Gomes LTDA no chat do Vanguard");
  assertStringIncludes(html, "&lt;b&gt;preciso&lt;/b&gt; de ajuda &amp; rápido");
  assert(!html.includes("<b>preciso</b>"));
  assertStringIncludes(html, 'href="https://brllabs.com.br/vanguard/inbox?empresa=c-1"');
});

Deno.test("equipe: mostra só as últimas prévias e conta as demais", () => {
  const mensagens = Array.from({ length: MAX_PREVIAS + 2 }, (_, i) => msg(`mensagem ${i + 1}`));
  const { subject, html } = buildAvisoEquipeEmail({
    nome: "Anderson",
    empresa: "Gomes LTDA",
    remetentes: ["Luís"],
    mensagens,
    link: "https://x",
  });
  assertEquals(subject, `${MAX_PREVIAS + 2} mensagens de Gomes LTDA no chat do Vanguard`);
  assert(!html.includes("mensagem 1<"));
  assertStringIncludes(html, `mensagem ${MAX_PREVIAS + 2}`);
  assertStringIncludes(html, "e mais 2 mensagens anteriores");
});
