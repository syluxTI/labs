/**
 * Smoke test da integração pagar.me: cria UM pedido Pix e imprime o QR code.
 *
 * É o menor passo que prova que as chaves funcionam e que a base URL está certa,
 * antes de qualquer código de checkout depender disso. Não toca no banco, não
 * cria conta, não libera acesso — só fala com a pagar.me.
 *
 * Usage:
 *   npm run pagarme:smoke -- --mock      # sem chave: fetch falso, imprime a forma toda
 *   npm run pagarme:smoke                # POST real (sandbox, se a chave for sk_test_)
 *   npm run pagarme:smoke -- --amount=990 --email=eu@teste.com
 *
 *   npx tsx scripts/pagarme-smoke.ts --mock    # equivalente, sem passar pelo npm
 *
 * Env (em .env, ou inline):
 *   PAGARME_SECRET_KEY   chave secreta. `sk_test_*` = sandbox, `sk_*` = PRODUÇÃO.
 *                        Obrigatória, exceto com --mock.
 *   PAGARME_API_URL      (opcional) sobrescreve a base. Use se o host padrão der 404 —
 *                        a doc da pagar.me é ambígua sobre sdx-api vs api para /orders.
 *
 * A chave nunca é impressa. Pegue as suas em: dashboard da pagar.me → Configurações → Chaves.
 */
import "dotenv/config";
import {
  createPixOrder,
  extractPixCharge,
  isSandboxKey,
  resolveBaseUrl,
  type FetchLike,
  type PixOrderInput,
} from "../supabase/functions/_shared/pagarme.ts";

// ── Config ───────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const MOCK = args.includes("--mock");
const flag = (name: string): string | undefined =>
  args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

const SECRET_KEY = process.env.PAGARME_SECRET_KEY ?? "";
const API_URL = process.env.PAGARME_API_URL ?? null;

const AMOUNT_CENTS = Number(flag("amount") ?? 100); // R$ 1,00 por padrão
const EMAIL = flag("email") ?? "smoke.test@brllabs.com.br";
// CPF de teste com dígito verificador VÁLIDO — o sandbox recusa malformado.
const CPF = flag("cpf") ?? "390.533.447-05";

// ── Mock ─────────────────────────────────────────────────────────────────────
/** Resposta canônica da pagar.me, pra rodar o caminho inteiro sem chave. */
const MOCK_ORDER = {
  id: "or_MOCK00000000000",
  status: "pending",
  amount: AMOUNT_CENTS,
  charges: [
    {
      id: "ch_MOCK00000000000",
      status: "pending",
      payment_method: "pix",
      last_transaction: {
        qr_code:
          "00020101021226840014br.gov.bcb.pix2562pix-h.stone.com.br/pix/v2/e6157b05-4987-4635-af58-968f165f386d5204000053039865802BR5914EAD PLATAFORMA6014RIO DE JANEIRO",
        qr_code_url: "https://api.pagar.me/core/v1/transactions/tran_MOCK/qrcode?payment_method=pix",
        expires_at: "2026-08-11T23:59:59Z",
        status: "waiting_payment",
      },
    },
  ],
};

const mockFetch: FetchLike = (url, init) => {
  console.log(`  [mock] ${init?.method ?? "GET"} ${url}`);
  return Promise.resolve({
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify(MOCK_ORDER)),
  });
};

// ── Run ──────────────────────────────────────────────────────────────────────
async function main() {
  if (!MOCK && !SECRET_KEY) {
    console.error(
      [
        "",
        "✗ PAGARME_SECRET_KEY não está definida.",
        "",
        "  Pegue a chave de sandbox no dashboard da pagar.me (Configurações → Chaves).",
        "  O prefixo de sandbox é `sk_test_`; o de produção é `sk_`.",
        "  Coloque em .env:   PAGARME_SECRET_KEY=sk_test_...",
        "",
        "  Enquanto a chave não chega, rode o caminho completo com resposta falsa:",
        "      npm run pagarme:smoke -- --mock",
        "",
      ].join("\n"),
    );
    process.exit(1);
  }

  const key = MOCK ? "sk_test_mock" : SECRET_KEY;
  const baseUrl = resolveBaseUrl(key, API_URL);

  console.log("");
  console.log("── pagar.me smoke ─────────────────────────────────────────");
  console.log(`  modo:        ${MOCK ? "MOCK (nenhuma chamada real)" : "REAL"}`);
  console.log(`  base URL:    ${baseUrl}`);
  if (!MOCK) {
    console.log(
      `  ambiente:    ${isSandboxKey(key) ? "SANDBOX (sk_test_)" : "⚠  PRODUÇÃO — isto cobra de verdade"}`,
    );
  }
  console.log(`  valor:       R$ ${(AMOUNT_CENTS / 100).toFixed(2)} (${AMOUNT_CENTS} centavos)`);
  console.log(`  comprador:   ${EMAIL}`);
  console.log("");

  const input: PixOrderInput = {
    amountCents: AMOUNT_CENTS,
    description: "Smoke test BRL Labs",
    code: "smoke-test",
    customer: {
      name: "Comprador de Teste",
      email: EMAIL,
      document: CPF,
      phone: "5521998765432",
    },
    expiresIn: 3600,
    metadata: { origem: "pagarme-smoke" },
  };

  const result = await createPixOrder(key, input, { baseUrl }, MOCK ? mockFetch : undefined);

  if (!result.ok) {
    console.error("");
    console.error(`✗ falhou${result.status ? ` (HTTP ${result.status})` : ""}`);
    // O corpo cru é o que diz o que a pagar.me recusou — imprimir sempre.
    if (result.raw) console.error(`\n  resposta da pagar.me:\n  ${result.raw}`);
    if (result.error) console.error(`\n  erro: ${result.error}`);
    console.error("");
    console.error("  Se veio 404: a doc da pagar.me é ambígua sobre o host de sandbox.");
    console.error("  Tente o outro com PAGARME_API_URL=https://api.pagar.me/core/v5");
    console.error("  (ou https://sdx-api.pagar.me/core/v5), e fixe o que funcionar.");
    console.error("");
    process.exit(1);
  }

  const order = result.data!;
  const pix = extractPixCharge(order);

  console.log(`✓ pedido criado (HTTP ${result.status})`);
  console.log("");
  console.log(`  order.id:     ${order.id ?? "—"}`);
  console.log(`  order.status: ${order.status ?? "—"}`);

  if (!pix) {
    console.log("");
    console.log("⚠  o pedido foi criado mas não veio charge de Pix na resposta.");
    console.log("   Resposta completa:");
    console.log(JSON.stringify(order, null, 2));
    return;
  }

  console.log(`  charge.id:    ${pix.chargeId ?? "—"}`);
  console.log(`  charge:       ${pix.chargeStatus ?? "—"}`);
  console.log(`  expira em:    ${pix.expiresAt ?? "—"}`);
  console.log("");
  console.log(`  qr_code_url:  ${pix.qrCodeUrl ?? "—"}`);
  console.log("");
  console.log("  copia-e-cola:");
  console.log(`  ${pix.qrCode ?? "—"}`);
  console.log("");
}

main().catch((e) => {
  console.error("✗ erro inesperado:", e);
  process.exit(1);
});
