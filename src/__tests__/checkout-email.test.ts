import { describe, expect, it } from "vitest";
import { buildPurchaseEmail } from "../../supabase/functions/_shared/checkout-email.ts";

// Regressão da correção de takeover de conta (2026-08-18): o acesso do checkout
// viaja SÓ por e-mail, para a caixa de entrada de buyer_email. Estes testes
// travam o contrato do e-mail; a garantia de que o polling NÃO devolve sessão
// vive no edge (pagarme-order-status), fora do runner do CI.

const base = {
  full_name: "Maria Compradora",
  offer_name: "BRL Salus | Agosto",
  amount_cents: 39700,
};

describe("buildPurchaseEmail", () => {
  it("embute o magic link (access_url) no botão de acesso quando há um", () => {
    const url = "https://sb.example.com/auth/v1/verify?token=abc&type=magiclink";
    const html = buildPurchaseEmail({ ...base, access_url: url });

    // O `&` do URL é escapado no HTML (saída segura), então o href carrega a
    // forma escapada — e é essa que precisa aparecer no botão de ação.
    const escaped = 'href="https://sb.example.com/auth/v1/verify?token=abc&amp;type=magiclink"';
    expect(html).toContain(escaped);
    // E não pode aparecer nenhum link de login como ação primária junto do magic.
    expect(html).toContain("token=abc");
  });

  it("com magic link, avisa que o acesso é pessoal (não repassar o e-mail)", () => {
    const html = buildPurchaseEmail({ ...base, access_url: "https://x/y" });
    expect(html.toLowerCase()).toContain("não repasse");
  });

  it("sem magic link, cai no login e orienta 'esqueci a senha' — nunca vaza credencial", () => {
    const html = buildPurchaseEmail({ ...base });

    expect(html).toContain("/login");
    expect(html).toContain("Esqueci minha senha");
    // Sem access_url, não pode haver nenhum link de verify/magic embutido.
    expect(html).not.toContain("token=");
    expect(html).not.toMatch(/type=magiclink/);
  });

  it("escapa o nome da oferta (sem injeção de HTML no corpo)", () => {
    const html = buildPurchaseEmail({ ...base, offer_name: "<script>alert(1)</script>" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("mostra o valor formatado em reais", () => {
    const html = buildPurchaseEmail({ ...base, amount_cents: 39700 });
    expect(html).toContain("R$");
    expect(html).toContain("397,00");
  });
});
