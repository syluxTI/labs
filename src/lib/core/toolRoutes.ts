import { useParams } from "react-router-dom";

/**
 * Base das ferramentas do consultor dentro da seção Empresas.
 * As páginas-ferramenta (matrizes, editores, roteiro, …)
 * são montadas em `/core/empresas/:companyId/engagements/:engagementId/<tool>`
 * — dentro do detalhe da empresa — em vez das rotas da visão do cliente.
 */
export const empresaEngagementBase = (
  companyId: string,
  engagementId: string,
) => `/core/empresas/${companyId}/engagements/${engagementId}`;

/**
 * Contexto de navegação de uma página-ferramenta do consultor.
 *
 * - Montada sob Empresas (`companyId` presente na rota): `toolsBase` aponta
 *   para as rotas irmãs dentro da empresa e `voltarTo` volta para a aba
 *   Acompanhamentos do detalhe da empresa.
 * - Montada na rota legada do engagement (só cliente chega aqui hoje):
 *   `toolsBase`/`voltarTo` apontam para o próprio engagement.
 */
export function useToolsContext() {
  const { companyId, engagementId } = useParams<{
    companyId?: string;
    engagementId: string;
  }>();
  const inEmpresa = !!companyId;
  const toolsBase =
    inEmpresa && companyId
      ? empresaEngagementBase(companyId, engagementId!)
      : `/core/engagements/${engagementId}`;
  const voltarTo = inEmpresa
    ? `/core/empresas/${companyId}?tab=engagements`
    : `/core/engagements/${engagementId}`;
  return { inEmpresa, companyId, engagementId, toolsBase, voltarTo };
}
