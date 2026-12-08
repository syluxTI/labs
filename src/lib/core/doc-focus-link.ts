/**
 * Deep-link "me leva até este documento" dentro da página de Empresas.
 *
 * O documento a avaliar mora fundo: aba Acompanhamentos → accordion do
 * engagement → console → fase Imersão → visão Documentos → card da categoria,
 * dentro da seção certa. A fila de pendências precisa cruzar tudo isso num
 * clique.
 *
 * Vai pela URL em vez de props porque são cinco componentes de distância, e
 * porque assim o link é compartilhável: dá pra mandar "olha esse documento"
 * pro consultor responsável e ele cai exatamente no card.
 *
 * Quem lê cada parâmetro:
 *  - `tab`  → CoreEmpresaDetalhe (já existia)
 *  - `eng`  → CoreEmpresaDetalhe abre o accordion daquele engagement
 *  - `doc`  → EngagementConsole abre a Imersão, ImersaoPanel abre Documentos,
 *             DocumentosFriosPage rola até o card e destaca
 */
export const DOC_FOCUS_PARAMS = {
  /** Engagement cujo accordion deve abrir. */
  engagement: "eng",
  /** Slot do documento a focar. */
  slot: "doc",
} as const;

/** URL da página de Empresas já apontando para um documento específico. */
export function buildDocFocusHref(
  companyId: string,
  engagementId: string,
  slot: string,
): string {
  const params = new URLSearchParams({
    tab: "engagements",
    [DOC_FOCUS_PARAMS.engagement]: engagementId,
    [DOC_FOCUS_PARAMS.slot]: slot,
  });
  return `/core/empresas/${companyId}?${params.toString()}`;
}
