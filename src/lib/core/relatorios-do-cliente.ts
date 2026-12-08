/**
 * OS RELATÓRIOS QUE O CLIENTE RECEBE no ciclo CORE.
 *
 * O cartão "Documentos do ciclo" do Mapa do CORE mostra uma lista FIXA: os
 * seis entregáveis da jornada, sempre todos, na ordem em que o ciclo os
 * produz. Cada linha ou tem o PDF para baixar ou está "Em desenvolvimento" —
 * assim o dono sabe de antemão o que vai receber, em vez de ver uma lista que
 * cresce sozinha com nomes internos de artefato.
 *
 * O QUE LIBERA CADA UM é a mesma regra da tela dedicada daquela fase, e é por
 * isso que ela varia por relatório:
 *
 *   • Diagnóstico, Evolução e Final — `status` do artifact. O consultor
 *     aprova/assina e o documento passa a existir para o cliente
 *     (`DiagnosticoReportCard`, `RelatorioEvolucaoClienteCard`).
 *   • Mapa de Decisão — `cycles.priorizacao_published_at`.
 *   • OKR e Plano de 16 Semanas — `cycles.arquitetura_published_at`
 *     (`ArquiteturaClienteView`), e são UM POR PILAR do ciclo.
 *
 * Nada de PDF inventado: a linha só vira download quando existe artifact
 * **deste ciclo** com `content.report` gravado E a liberação da fase. Sem um
 * dos dois, "Em desenvolvimento" — nunca um botão que baixa vazio.
 *
 * Função pura: a regra é testável sem montar a tela, e o cartão só desenha o
 * que ela devolve.
 */
import {
  FASE_LABELS,
  PILAR_LABELS,
  type Fase,
  type Pilar,
} from "@/lib/core-methodology";

export type RelatorioTipo =
  | "diagnostico_estrutural_report"
  | "mapa_decisao_report"
  | "okr_report"
  | "plano_16_semanas_report"
  | "relatorio_evolucao_report"
  | "relatorio_final_report";

/** Como o relatório sai do time BRL e chega ao cliente. */
type Liberacao =
  /** `status` do artifact em `approved`/`signed`. */
  | "aprovado"
  /** `cycles.priorizacao_published_at` preenchido. */
  | "priorizacao_publicada"
  /** `cycles.arquitetura_published_at` preenchido. */
  | "arquitetura_publicada";

interface Definicao {
  tipo: RelatorioTipo;
  /** Nome que o cliente lê — não é o `title` do artifact. */
  titulo: string;
  fase: Fase;
  liberacao: Liberacao;
  /** Um relatório por pilar do ciclo (os da Arquitetura). */
  porPilar?: boolean;
}

/** Os seis, na ordem da jornada. */
export const RELATORIOS_DO_CLIENTE: readonly Definicao[] = [
  {
    tipo: "diagnostico_estrutural_report",
    titulo: "Diagnóstico Estrutural — Relatório de Inteligência",
    fase: "diagnostico",
    liberacao: "aprovado",
  },
  {
    tipo: "mapa_decisao_report",
    titulo: "Mapa de Decisão — Relatório",
    fase: "priorizacao",
    liberacao: "priorizacao_publicada",
  },
  {
    tipo: "okr_report",
    titulo: "OKR",
    fase: "arquitetura",
    liberacao: "arquitetura_publicada",
    porPilar: true,
  },
  {
    tipo: "plano_16_semanas_report",
    titulo: "Plano de 16 Semanas",
    fase: "arquitetura",
    liberacao: "arquitetura_publicada",
    porPilar: true,
  },
  {
    tipo: "relatorio_evolucao_report",
    titulo: "Relatório de Evolução Mensal",
    fase: "execucao_guiada",
    liberacao: "aprovado",
  },
  {
    tipo: "relatorio_final_report",
    titulo: "Relatório Final CORE — Parecer Executivo",
    fase: "consolidacao",
    liberacao: "aprovado",
  },
] as const;

/** Status de artifact que significam "entregue ao cliente". */
const STATUS_ENTREGUE = new Set(["approved", "signed"]);

/** O recorte das linhas de `core.artifacts` que a regra precisa ler. */
export interface ArtifactDeRelatorio {
  id: string;
  artifact_type: string;
  status?: string | null;
  pilar?: string | null;
  updated_at?: string | null;
  content?: unknown;
}

export interface RelatorioDoCliente {
  /** Chave de lista (tipo + pilar). */
  key: string;
  tipo: RelatorioTipo;
  /** Título já com o pilar, quando o relatório é por pilar. */
  titulo: string;
  /** Rótulo da fase que entrega o documento. */
  faseLabel: string;
  pilar: Pilar | null;
  /**
   * O PDF pronto, ou `null` enquanto o documento está "Em desenvolvimento".
   * `report` é o JSON que alimenta o componente de PDF do tipo.
   */
  disponivel: {
    artifactId: string;
    atualizadoEm: string | null;
    report: unknown;
  } | null;
}

/** O `report` dentro do wrapper do artifact, ou null se ainda não há. */
function extrairReport(content: unknown): unknown | null {
  if (!content || typeof content !== "object") return null;
  const report = (content as { report?: unknown }).report;
  return report ?? null;
}

/**
 * As linhas do cartão "Documentos do ciclo" — sempre as mesmas, cada uma
 * disponível ou em desenvolvimento.
 *
 * `artifacts` devem ser os artifacts DO CICLO em questão (é o que o
 * `useArtifacts(cycleId)` devolve, já sob as policies do dono): o vínculo
 * documento ↔ ciclo ↔ cliente vem daí, não desta função.
 *
 * `pilares` são os pilares do ciclo (principal e secundário, nessa ordem):
 * OKR e Plano rendem uma linha para cada. Ciclo sem pilares definidos ainda
 * rende uma linha só, sem pilar.
 */
export function relatoriosDoCliente({
  artifacts,
  pilares,
  priorizacaoPublicada,
  arquiteturaPublicada,
}: {
  artifacts: readonly ArtifactDeRelatorio[];
  pilares: readonly Pilar[];
  priorizacaoPublicada: boolean;
  arquiteturaPublicada: boolean;
}): RelatorioDoCliente[] {
  const liberado = (def: Definicao, a: ArtifactDeRelatorio): boolean => {
    switch (def.liberacao) {
      case "aprovado":
        return STATUS_ENTREGUE.has(a.status ?? "");
      case "priorizacao_publicada":
        return priorizacaoPublicada;
      case "arquitetura_publicada":
        return arquiteturaPublicada;
    }
  };

  /** O artifact mais recente do tipo (e do pilar) que já pode ser baixado. */
  const resolver = (
    def: Definicao,
    pilar: Pilar | null,
  ): RelatorioDoCliente["disponivel"] => {
    const candidatos = artifacts
      .filter((a) => a.artifact_type === def.tipo)
      .filter((a) => (pilar ? a.pilar === pilar : true))
      .filter((a) => extrairReport(a.content) !== null)
      .filter((a) => liberado(def, a))
      .sort(
        (a, b) =>
          new Date(b.updated_at ?? 0).getTime() -
          new Date(a.updated_at ?? 0).getTime(),
      );
    const escolhido = candidatos[0];
    if (!escolhido) return null;
    return {
      artifactId: escolhido.id,
      atualizadoEm: escolhido.updated_at ?? null,
      report: extrairReport(escolhido.content),
    };
  };

  const linhas: RelatorioDoCliente[] = [];
  for (const def of RELATORIOS_DO_CLIENTE) {
    const alvos: (Pilar | null)[] =
      def.porPilar && pilares.length > 0 ? [...pilares] : [null];
    for (const pilar of alvos) {
      linhas.push({
        key: pilar ? `${def.tipo}:${pilar}` : def.tipo,
        tipo: def.tipo,
        titulo: pilar ? `${def.titulo} — ${PILAR_LABELS[pilar]}` : def.titulo,
        faseLabel: FASE_LABELS[def.fase],
        pilar,
        disponivel: resolver(def, pilar),
      });
    }
  }
  return linhas;
}
