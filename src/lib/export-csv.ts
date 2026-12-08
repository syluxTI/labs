import type { CheckoutBuyer } from "@/hooks/useCheckoutOffers";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import { FASE_LABELS, PLANO_EXECUCAO_WEEKS } from "@/lib/core-methodology";

/** Escapa um valor para CSV (aspas + vírgulas + quebras de linha). */
function csvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Monta o conteúdo CSV (header + linhas) para os clientes do portfólio. */
export function clientsToCsv(clients: ClientMetrics[]): string {
  const header = [
    "Empresa",
    "Status",
    "Fase",
    "Semana",
    "Execução (%)",
    "NPS",
    "Alertas",
    "CS responsável",
    "Próxima reunião",
  ];
  const lines = clients.map((c) =>
    [
      c.company_name ?? "",
      c.status,
      c.current_fase ? FASE_LABELS[c.current_fase] : "",
      c.current_week !== null ? `${c.current_week}/${PLANO_EXECUCAO_WEEKS}` : "",
      c.plan_total > 0 ? Math.round(c.execution_rate * 100) : "",
      c.nps_score ?? "",
      c.alerts.length,
      c.cs_name ?? "",
      c.next_meeting_at ?? "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.map(csvCell).join(","), ...lines].join("\n");
}

/**
 * Respostas da LP numa célula só.
 *
 * Coluna única e não uma por pergunta: cada LP pergunta uma coisa diferente, e
 * uma coluna por chave faria o cabeçalho mudar a cada exportação — planilha que
 * não dá para comparar com a da semana passada.
 */
export function lpAnswersToText(answers: Record<string, string | string[]> | null): string {
  if (!answers) return "";
  return Object.entries(answers)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
    .join(" | ");
}

/**
 * Compradores do checkout, para a planilha do comercial.
 *
 * Inclui e-mail, telefone e documento: é uma lista de contatos de clientes
 * pagantes saindo do sistema, e quem exporta passa a ser responsável por ela.
 */
export function buyersToCsv(buyers: CheckoutBuyer[], productLabel: (p: string) => string): string {
  const header = [
    "Cliente",
    "E-mail",
    "Telefone",
    "CPF/CNPJ",
    "Comprou",
    "Produtos liberados",
    "Valor",
    "Qtd",
    "Pagamento",
    "Cupom",
    "Status",
    "Pago em",
    "Acesso liberado em",
    "E-mail de acesso",
    "Empresa",
    "Respostas da LP",
  ];
  const lines = buyers.map((b) =>
    [
      b.buyer_name,
      b.buyer_email,
      b.buyer_phone ?? "",
      b.buyer_document ?? "",
      b.offer_name,
      b.products.map(productLabel).join(" + "),
      (b.amount_cents / 100).toFixed(2).replace(".", ","),
      b.quantity,
      b.payment_method,
      b.coupon_code ?? "",
      b.status,
      b.paid_at ?? "",
      b.granted_at ?? "",
      b.email_status ?? "",
      b.company_name ?? "",
      lpAnswersToText(b.lp_answers),
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.map(csvCell).join(","), ...lines].join("\n");
}

/** Dispara o download de um CSV no browser. */
export function downloadCsv(filename: string, content: string): void {
  // BOM p/ Excel reconhecer UTF-8 (acentos do PT-BR).
  const blob = new Blob(["﻿", content], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
