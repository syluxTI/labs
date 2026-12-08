/**
 * Painel da Imersão no console de Empresas — reaproveita o MESMO corpo
 * (`ImersaoBody`) da tela do cliente (o acompanhamento), totalmente editável.
 * O consultor conduz a fase direto por aqui: agenda a entrevista, gerencia os
 * líderes e aprova os documentos, sem entrar na visão do cliente. Uma única
 * fonte de verdade, sem interface duplicada.
 *
 * `selectedView` fica em estado local (não na URL como na rota do cliente):
 * o console renderiza vários engagements e a URL é da página de Empresas.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { DOC_FOCUS_PARAMS } from "@/lib/core/doc-focus-link";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import { ImersaoBody } from "@/pages/core/engagements/fase1/ImersaoPage";
import type { ConsoleNavRequest } from "../EngagementConsole";

type ImersaoView = "leaders" | "documents" | "interview";

export function ImersaoPanel({
  engagement,
  cycle,
  navTarget,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  navTarget?: ConsoleNavRequest | null;
}) {
  // Deep-link da fila de pendências: já abre em Documentos, senão o consultor
  // cai no menu da fase e tem que escolher a visão na mão.
  const [searchParams] = useSearchParams();
  const [selectedView, setSelectedView] = useState<ImersaoView | null>(
    searchParams.get(DOC_FOCUS_PARAMS.slot) ? "documents" : null,
  );

  // Navegação dirigida (banner "Próximo passo" / gate): abre a sub-view.
  useEffect(() => {
    if (navTarget?.view) setSelectedView(navTarget.view as ImersaoView);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);

  return (
    <ImersaoBody
      engagement={engagement}
      cycle={cycle}
      selectedView={selectedView}
      onSelectView={setSelectedView}
    />
  );
}
